import {
  createInitialLifeState,
  resolveEventDescription,
  startPlayingLife,
} from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import {
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  deriveLifeCast,
  hasHangulBatchim,
  SCHEDULED_FORESHADOW_KEYS,
} from '../story-immersion.js';
import type { LifeEventDefinition, LifeSimState } from '../types.js';
import {
  ERA_ANACHRONISM_RULES,
  findForbiddenAiPhrases,
  GRADE_RANK_PATTERN,
  hasDecorativePunctuation,
  type QualityViolation,
} from './constants.js';
import { detectKoreanParticleRoMismatch } from './outcome.js';

const NON_FRIEND_SPEAKER_DESC_RE = /(?:대학\s*선배|은행\s*PB|증권사\s*직원|재무이사)/;

/**
 * Exhaustive meta-audit of story immersion devices (`deriveLifeCast`, `deriveEventMemoryLine`,
 * and `deriveActiveForeshadowing`) across all events, birth eras, career titles, and scheduled arcs:
 * - Zero AGENTS.md forbidden phrases, decorative punctuation, raw markdown, or grade ranks
 * - Zero era anachronisms (including pre-1975 `주식 1주` memory callbacks and foreshadowing)
 * - Zero Korean `으로/로` particle errors across batchim and non-batchim career titles
 * - Zero `수십 년` age exaggeration at age < 35, zero retired workplace/career prose bugs,
 *   and zero speaker contradictions between `event.description` and `deriveEventMemoryLine`
 */
export function auditStoryImmersionConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  if (!Array.isArray(events)) return [];
  const violations: QualityViolation[] = [];
  const seen = new Set<string>();
  const push = (
    kind: QualityViolation['kind'],
    eventId: string,
    field: string,
    detail: string,
    year?: number,
  ) => {
    const key = `${kind}|${eventId}|${field}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ kind, eventId, field, ...(year !== undefined ? { year } : {}), detail });
  };

  // 1. Recurring cast determinism, distinctness, and Korean vocative hygiene
  for (const birthYear of [1925, 1962, 1988, 2008]) {
    for (let seed = 101; seed <= 125; seed += 1) {
      const cast = deriveLifeCast({ seed, birthYear });
      if (cast.friend === cast.partner) {
        push(
          'story_immersion_mismatch',
          `cast:${birthYear}:${seed}`,
          'deriveLifeCast.collision',
          `Cast friend and partner share identical name "${cast.friend}"`,
        );
      }
      const expectedCall = hasHangulBatchim(cast.friend) ? `${cast.friend}이` : cast.friend;
      if (cast.friendCall !== expectedCall) {
        push(
          'story_immersion_mismatch',
          `cast:${birthYear}:${seed}`,
          'deriveLifeCast.friendCall',
          `Unexpected friendCall "${cast.friendCall}" for "${cast.friend}"`,
        );
      }
      for (const token of [cast.friend, cast.friendCall, cast.mentor, cast.partner, cast.partnerTitle]) {
        if (hasDecorativePunctuation(token) || findForbiddenAiPhrases(token).length > 0) {
          push(
            'story_immersion_mismatch',
            `cast:${birthYear}:${seed}`,
            'deriveLifeCast.writing',
            `Editorial violation in cast token "${token}"`,
          );
        }
      }
    }
  }

  // 2. Memory line consistency across all events x diverse states & career titles
  const base = startPlayingLife(createInitialLifeState(20261210));
  const careerTitleProbes: ReadonlyArray<{ career: LifeSimState['career']; title: string }> = [
    { career: 'conglomerate', title: '대기업 과장' },
    { career: 'public_servant', title: '공기업 직원' },
    { career: 'sme_office', title: '경력직 직장인' },
    { career: 'freelancer', title: '독립 프리랜서' },
    { career: 'startup_founder', title: '자영업 사장님' },
    { career: 'retired', title: '조기 은퇴자' },
  ];

  const probeYearPairs: ReadonlyArray<{ birthYear: number; year: number; regime: 'sideways' | 'crash' }> = [
    { birthYear: 1920, year: 1955, regime: 'crash' },
    { birthYear: 1960, year: 1995, regime: 'sideways' },
    { birthYear: 1986, year: 2022, regime: 'crash' },
    { birthYear: 2005, year: 2065, regime: 'sideways' },
  ];

  for (const ev of events) {
    if (!ev || typeof ev.id !== 'string' || !Number.isFinite(ev.minAge) || !Number.isFinite(ev.maxAge)) continue;
    for (const { birthYear, year, regime } of probeYearPairs) {
      if (ev.minYear !== undefined && year < ev.minYear) continue;
      if (ev.maxYear !== undefined && year > ev.maxYear) continue;
      const age = Math.min(ev.maxAge, Math.max(ev.minAge, year - birthYear));
      const market = { ...resolveMarketYear(year, regime, 300 + year).market, regime };

      const statesToProbe: LifeSimState[] =
        ev.id === 'life_60_retirement_crossroad'
          ? careerTitleProbes.map((cp) => ({
              ...base,
              profile: { ...base.profile, birthYear: year - 60 },
              age: 60,
              year,
              career: cp.career,
              careerTitle: cp.title,
              currentMarket: market,
              flags: ['married', 'has_child', 'moved_to_seoul'],
            }))
          : [
              {
                ...base,
                profile: { ...base.profile, birthYear: year - age },
                age,
                year,
                career: age >= 61 ? 'retired' : 'conglomerate',
                careerTitle: age >= 61 ? '은퇴자' : '대기업 과장',
                currentMarket: market,
                flags: ['married', 'has_child', 'moved_to_seoul', 'childhood_shareholder', 'scam_cautious'],
                crashesSurvived: 0,
                lowestNetWorthMan: -3000,
                childhoodHabits: ['allowance_ledger'],
              },
              {
                ...base,
                profile: { ...base.profile, birthYear: year - ev.minAge },
                age: ev.minAge,
                year,
                career: 'sme_office',
                careerTitle: '직장인',
                currentMarket: market,
                flags: ['married'],
                crashesSurvived: 2,
                childhoodHabits: ['allowance_ledger'],
              },
              {
                ...base,
                profile: { ...base.profile, birthYear: year - age },
                age,
                year,
                career: 'retired',
                careerTitle: '조기 은퇴자',
                currentMarket: market,
                flags: [],
                crashesSurvived: 0,
              },
            ];

      for (const st of statesToProbe) {
        const mem = deriveEventMemoryLine(st, ev, market);
        if (!mem) continue;
        if (hasDecorativePunctuation(mem)) {
          push(
            'decorative_punctuation',
            ev.id,
            'memoryLine.punct',
            `Decorative punctuation in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (mem.includes('**') || mem.includes('==')) {
          push(
            'raw_markdown',
            ev.id,
            'memoryLine.markdown',
            `Raw markdown in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (GRADE_RANK_PATTERN.test(mem)) {
          push(
            'grade_rank',
            ev.id,
            'memoryLine.grade',
            `Grade rank in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        for (const bad of findForbiddenAiPhrases(mem)) {
          push(
            'forbidden_phrase',
            ev.id,
            `memoryLine.forbidden.${bad}`,
            `Forbidden AI phrase "${bad}" in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        for (const rule of ERA_ANACHRONISM_RULES) {
          if (st.year < rule.minYear && rule.term.test(mem)) {
            push(
              'era_anachronism',
              ev.id,
              `memoryLine.era.${rule.minYear}`,
              `MemoryLine anachronism at ${st.year} (< ${rule.minYear}) for ${ev.id}: "${mem}"`,
              st.year,
            );
          }
        }
        if (mem.includes('주식 1주') && st.profile.birthYear + 10 < 1975) {
          push(
            'era_anachronism',
            ev.id,
            'memoryLine.childhoodStock1975',
            `Childhood stock-1-share memoryLine used for birthYear=${st.profile.birthYear} (${ev.id}): "${mem}"`,
            st.year,
          );
        }
        const particleErr = detectKoreanParticleRoMismatch(mem);
        if (particleErr) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.particle',
            `${particleErr} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        const memCast = deriveLifeCast(st.profile);
        const memEntityErr = detectNamedEntityParticleMismatch(mem, [
          st.profile.characterName,
          st.careerTitle,
          memCast.friend,
          memCast.mentor,
          memCast.partner,
          memCast.partnerTitle,
          ...st.relationships.map((m) => m.name),
        ]);
        if (memEntityErr) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.entityParticle',
            `${memEntityErr} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (/수십\s*년/.test(mem) && st.age < 35) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.ageExaggeration',
            `Exaggerated "수십 년" tenure at age ${st.age} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (st.career === 'retired' && /(?:은퇴자로\s*달려온|일터에서\s*오랫동안)/.test(mem)) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.retiredProse',
            `Retired-state prose bug in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        const desc = resolveEventDescription(ev, st, market);
        if (NON_FRIEND_SPEAKER_DESC_RE.test(desc) && /단짝\s+\S+[이가]\s+먼저\s+말을\s+꺼냈/.test(mem)) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.speakerConflict',
            `Speaker contradiction between description and memoryLine for ${ev.id}: desc="${desc}" vs mem="${mem}"`,
            st.year,
          );
        }
      }
    }
  }

  // 2b. Arc follow-up memory callbacks must reference the same arc's immediately preceding chronicle age
  //     (even under crash/volatile markets), never leaking an earlier stage, another arc, or childhood activeRipples (age 10).
  for (const ev of events) {
    if (!ev || typeof ev.id !== 'string' || !ev.isScheduledOnly || !ev.id.startsWith('arc_')) continue;
    const arcPrefix = ev.id.match(/^(arc_[a-z]+_)/)?.[1];
    if (!arcPrefix) continue;
    const otherArcId = arcPrefix === 'arc_startup_' ? 'arc_div_s1_blueprint' : 'arc_startup_s1_founding';
    const probeAge = Math.min(ev.maxAge, Math.max(ev.minAge, 38));
    const prevArcAge = Math.max(23, probeAge - 3);
    const earlierArcAge = Math.max(20, prevArcAge - 3);
    const otherArcAge = Math.max(21, probeAge - 1);
    const probeYear = Math.max(ev.minYear ?? 1995, 2020);
    const makeChronicleEntry = (eventId: string, age: number) => ({
      age,
      year: probeYear - (probeAge - age),
      yearsElapsed: 1,
      eventId,
      eventTitle: '이전 기록',
      choiceLabel: '선택',
      outcomeText: '진행했습니다.',
      netWorthMan: 5000,
      netWorthDeltaMan: 0,
      isMilestone: false,
      statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    });

    for (const regime of ['sideways', 'crash'] as const) {
      const probeMarket = { ...resolveMarketYear(probeYear, regime, 400 + probeYear).market, regime };
      const sharedArcBase: LifeSimState = {
        ...base,
        profile: { ...base.profile, birthYear: probeYear - probeAge },
        age: probeAge,
        year: probeYear,
        career: 'sme_office',
        careerTitle: '직장인',
        currentMarket: probeMarket,
        flags: regime === 'crash' ? ['childhood_shareholder'] : [],
        crashesSurvived: regime === 'crash' ? 2 : 0,
        lowestNetWorthMan: regime === 'crash' ? -3000 : 0,
        ledger: {
          ...base.ledger,
          activeRipples: [
            { age: otherArcAge, year: probeYear - (probeAge - otherArcAge), label: '다른 흐름 흔적', category: 'finance' },
            { age: 10, year: probeYear - (probeAge - 10), label: '열 살 세뱃돈 습관', category: 'habit' },
          ],
        },
      };

      const withSameArcChronicle: LifeSimState = {
        ...sharedArcBase,
        chronicle: [
          makeChronicleEntry(otherArcId, otherArcAge),
          makeChronicleEntry(`${arcPrefix}s2_probe`, prevArcAge),
          makeChronicleEntry(`${arcPrefix}s1_probe`, earlierArcAge),
          makeChronicleEntry('youth_10_sebaetdon_stock', 10),
        ],
      };
      const memWithArc = deriveEventMemoryLine(withSameArcChronicle, ev, probeMarket);
      if (!memWithArc || !memWithArc.includes(`${prevArcAge}세`)) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcChronicleAge.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) failed to reference immediately preceding same-arc age ${prevArcAge}세: "${memWithArc ?? 'null'}"`,
          probeYear,
        );
      }
      if (
        memWithArc &&
        (memWithArc.includes('10세') ||
          memWithArc.includes(`${otherArcAge}세`) ||
          (earlierArcAge !== prevArcAge && memWithArc.includes(`${earlierArcAge}세`)))
      ) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcUnrelatedAgeLeak.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) leaked earlier/childhood/other-arc age: "${memWithArc}"`,
          probeYear,
        );
      }

      const withoutSameArcChronicle: LifeSimState = {
        ...sharedArcBase,
        chronicle: [
          makeChronicleEntry(otherArcId, otherArcAge),
          makeChronicleEntry('youth_10_sebaetdon_stock', 10),
        ],
      };
      const memFallback = deriveEventMemoryLine(withoutSameArcChronicle, ev, probeMarket);
      if (memFallback && /(?:10세|\d+세에\s*내린\s*결정)/.test(memFallback)) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcFallbackRippleLeak.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) leaked unrelated activeRipples/chronicle age without same-arc history: "${memFallback}"`,
          probeYear,
        );
      }
    }
  }

  // 3. Active foreshadowing audit across ALL scheduled event IDs (isScheduledOnly + SCHEDULED_FORESHADOW_KEYS + all scheduleEvent targets)
  const evById = new Map<string, LifeEventDefinition>();
  const scheduledIds = new Set<string>(SCHEDULED_FORESHADOW_KEYS);
  const schedProbeMarkets = [1965, 2020].map((yr) => ({
    year: yr,
    market: { ...resolveMarketYear(yr, 'sideways', 500 + yr).market, regime: 'sideways' as const },
  }));
  for (const ev of events) {
    if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
    evById.set(ev.id, ev);
    if (ev.isScheduledOnly) scheduledIds.add(ev.id);
    for (const ch of ev.choices) {
      if (typeof ch.effect === 'function') {
        for (const { year: yr, market } of schedProbeMarkets) {
          const probeSt: LifeSimState = {
            ...base,
            age: Math.min(ev.maxAge, Math.max(ev.minAge, 30)),
            year: yr,
            currentMarket: market,
            cashMan: 15000,
            krStockMan: 10000,
            usStockMan: 10000,
            flags: ['married', 'has_child'],
          };
          for (const forceOutcome of ['success', 'failure'] as const) {
            const eff = ch.effect(probeSt, market, { forceOutcome });
            if (eff.scheduleEvent?.eventId) scheduledIds.add(eff.scheduleEvent.eventId);
          }
        }
      } else if (ch.effect.scheduleEvent?.eventId) {
        scheduledIds.add(ch.effect.scheduleEvent.eventId);
      }
    }
  }
  for (const schedId of scheduledIds) {
    const evDef = evById.get(schedId);
    if (!evDef) {
      push(
        'story_immersion_mismatch',
        schedId,
        'foreshadow.orphanKey',
        `Foreshadowing target ${schedId} does not exist in ALL_LIFE_EVENTS`,
      );
      continue;
    }
    for (const yr of [1960, 1974, 1995, 2015, 2024]) {
      const st: LifeSimState = {
        ...base,
        age: 34,
        year: yr,
        currentEvent: null,
        seenEventIds: [],
        scheduledEvents: [{ eventId: schedId, arcId: 'arc_test', targetAge: 35, maxAge: 40 }],
      };
      const fore = deriveActiveForeshadowing(st);
      if (evDef.maxYear !== undefined && yr > evDef.maxYear) {
        if (fore !== null) {
          push(
            'story_immersion_mismatch',
            schedId,
            'foreshadow.maxYearLeak',
            `Foreshadowing leaked past maxYear (${evDef.maxYear}) at ${yr} for ${schedId}: "${fore}"`,
            yr,
          );
        }
        continue;
      }
      if (!fore) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.missing',
          `Scheduled event ${schedId} has no foreshadowing entry in SCHEDULED_FORESHADOW_MAP`,
          yr,
        );
        continue;
      }
      if (hasDecorativePunctuation(fore) || findForbiddenAiPhrases(fore).length > 0) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.writing',
          `Writing violation in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      if (fore.includes('**') || fore.includes('==') || GRADE_RANK_PATTERN.test(fore)) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.format',
          `Raw markdown or grade rank in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      const foreParticleErr = detectKoreanParticleRoMismatch(fore);
      if (foreParticleErr) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.particle',
          `${foreParticleErr} in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      for (const rule of ERA_ANACHRONISM_RULES) {
        if (yr < rule.minYear && rule.term.test(fore)) {
          push(
            'era_anachronism',
            schedId,
            `foreshadow.era.${rule.minYear}`,
            `Foreshadowing anachronism at ${yr} (< ${rule.minYear}) for ${schedId}: "${fore}"`,
            yr,
          );
        }
      }
      // Must never foreshadow an already-expired, already-seen, or currently-displayed event
      const expired = deriveActiveForeshadowing({
        ...st,
        age: 45,
      });
      if (expired !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.expiredLeak',
          `Foreshadowing leaked expired scheduled event ${schedId}: "${expired}"`,
          yr,
        );
      }
      const alreadySeen = deriveActiveForeshadowing({
        ...st,
        seenEventIds: [schedId],
      });
      if (alreadySeen !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.seenLeak',
          `Foreshadowing leaked already-seen scheduled event ${schedId}: "${alreadySeen}"`,
          yr,
        );
      }
      const whileCurrent = deriveActiveForeshadowing({
        ...st,
        currentEvent: evDef,
      });
      if (whileCurrent !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.currentLeak',
          `Foreshadowing leaked currently-displayed scheduled event ${schedId}: "${whileCurrent}"`,
          yr,
        );
      }
    }
  }

  return violations;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Verifies that Korean postpositions immediately attached to dynamic entity names or titles
 * (`와/과`, `을/를`, `이/가`, `은/는`, `으로/로`) match the final Hangul syllable's batchim.
 */
export function detectNamedEntityParticleMismatch(
  text: string,
  entityNames: readonly string[],
): string | null {
  if (typeof text !== 'string' || !text || !Array.isArray(entityNames) || entityNames.length === 0) {
    return null;
  }
  const uniqueNames = Array.from(
    new Set(
      entityNames
        .filter((n): n is string => typeof n === 'string')
        .map((n) => n.trim())
        .filter((n) => n.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length);

  for (const name of uniqueNames) {
    if (!text.includes(name)) continue;
    const lastCode = name.charCodeAt(name.length - 1);
    if (lastCode < 0xac00 || lastCode > 0xd7a3) continue;
    const jong = (lastCode - 0xac00) % 28;
    const hasBatchim = jong !== 0;
    const isRieul = jong === 8;
    const escaped = escapeRegExp(name);

    const waGwaRe = new RegExp(
      `(?<![가-힣])${escaped}(와|과)(?=(?:의|는|도|만)?(?:\\s|$|[,.!?]))`,
      'g',
    );
    for (const m of text.matchAll(waGwaRe)) {
      const part = m[1]!;
      if (hasBatchim && part === '와') {
        return `Invalid Korean particle "${name}와" (expected "${name}과")`;
      }
      if (!hasBatchim && part === '과') {
        return `Invalid Korean particle "${name}과" (expected "${name}와")`;
      }
    }

    const basicRe = new RegExp(
      `(?<![가-힣])${escaped}(을|를|이|가|은|는)(?=\\s|$|[,.!?])`,
      'g',
    );
    for (const m of text.matchAll(basicRe)) {
      const part = m[1]!;
      if (hasBatchim && (part === '를' || part === '가' || part === '는')) {
        const expected = part === '를' ? '을' : part === '가' ? '이' : '은';
        return `Invalid Korean particle "${name}${part}" (expected "${name}${expected}")`;
      }
      if (!hasBatchim && (part === '을' || part === '이' || part === '은')) {
        const expected = part === '을' ? '를' : part === '이' ? '가' : '는';
        return `Invalid Korean particle "${name}${part}" (expected "${name}${expected}")`;
      }
    }

    const euroRoRe = new RegExp(
      `(?<![가-힣])${escaped}(으로|로)(?=(?:는|도|만|서|써|부터|까지)?(?:\\s|$|[,.!?]))`,
      'g',
    );
    for (const m of text.matchAll(euroRoRe)) {
      const part = m[1]!;
      if (part === '으로' && (!hasBatchim || isRieul)) {
        return `Invalid Korean particle "${name}으로" (expected "${name}로")`;
      }
      if (part === '로' && hasBatchim && !isRieul) {
        return `Invalid Korean particle "${name}로" (expected "${name}으로")`;
      }
    }
  }
  return null;
}
