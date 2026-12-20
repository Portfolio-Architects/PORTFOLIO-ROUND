import {
  createInitialLifeState,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  startPlayingLife,
} from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import type { LifeEventDefinition, LifeSimState } from '../types.js';
import { AUDIT_ALL_FLAGS, type QualityViolation } from './constants.js';

const NATIVE_DECADE_BASE_MAP: Readonly<Record<string, number>> = {
  서른: 30,
  마흔: 40,
  쉰: 50,
  예순: 60,
  일흔: 70,
  여든: 80,
  아흔: 90,
  구순: 90,
  팔십: 80,
};

const EXACT_YOUNG_AGE_PATTERNS: ReadonlyArray<{ pattern: RegExp; expectedAge: number; label: string }> = [
  { pattern: /(?:^|\s)여덟\s*살(?![\s,]*아홉)/, expectedAge: 8, label: '여덟 살' },
  { pattern: /(?:^|\s)(?<!여덟\s)아홉\s*살/, expectedAge: 9, label: '아홉 살' },
  { pattern: /(?:^|\s)열\s*살(?!\s*(?:주주|무렵|전후|시절|때|설날에))/, expectedAge: 10, label: '열 살' },
  { pattern: /(?:^|\s)열한\s*살/, expectedAge: 11, label: '열한 살' },
  { pattern: /(?:^|\s)열두\s*살/, expectedAge: 12, label: '열두 살' },
  { pattern: /(?:^|\s)열세\s*살/, expectedAge: 13, label: '열세 살' },
  { pattern: /(?:^|\s)열네\s*살|(?:^|\s)열넷(?=\s|,|$)/, expectedAge: 14, label: '열넷' },
  { pattern: /(?:^|\s)열다섯(?:\s*살)?(?=\s|,|$)/, expectedAge: 15, label: '열다섯' },
  { pattern: /(?:^|\s)열여섯(?:\s*살)?(?=\s|,|$)/, expectedAge: 16, label: '열여섯' },
  { pattern: /(?:^|\s)열일곱(?:\s*살)?(?=\s|,|$)/, expectedAge: 17, label: '열일곱' },
  { pattern: /(?:^|\s)열여덟(?:\s*살)?(?!\s*(?:전후|무렵))(?=\s|,|$)/, expectedAge: 18, label: '열여덟' },
  { pattern: /(?:^|\s)열아홉(?:\s*살)?(?=\s|,|$)/, expectedAge: 19, label: '열아홉' },
  {
    pattern: /(?:^|\s)스무\s*살(?!\s*(?:앞둔|을\s*코앞|처럼|시절|기분|첫\s*(?:여행|계좌)|성인))/,
    expectedAge: 20,
    label: '스무 살',
  },
  { pattern: /(?:^|\s)스물한\s*살/, expectedAge: 21, label: '스물한 살' },
  { pattern: /(?:^|\s)스물두\s*살/, expectedAge: 22, label: '스물두 살' },
  { pattern: /(?:^|\s)쉰아홉(?=\s|,|$)/, expectedAge: 59, label: '쉰아홉' },
];

const CAREER_TITLE_HARDCODED_AGE_PATTERN =
  /(?:[1-9]0대|[0-9]{1,3}세|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔|구순)/;

const AGE_COPY_FAST_HINT =
  /(?:[0-9]0대|[0-9]{1,3}세|100년|여덟|아홉|열\s*살|열[한두세네넷다여일아]|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔|구순|팔십|백\s*(?:세|살|십)|한\s*세기)/;

function detectAgeCopyMismatchInText(
  text: string,
  age: number,
  fieldKind: 'title' | 'description' | 'label' | 'detail' | 'outcome' | 'milestone' | 'ripple' | 'careerTitle',
): string | null {
  if (typeof text !== 'string' || !text || typeof age !== 'number' || !Number.isFinite(age)) {
    return null;
  }

  if (fieldKind === 'careerTitle') {
    const m = text.match(CAREER_TITLE_HARDCODED_AGE_PATTERN);
    if (m) {
      return `Persistent careerTitle hardcodes age token "${m[0]}" ("${text}")`;
    }
    return null;
  }

  if (!AGE_COPY_FAST_HINT.test(text)) return null;

  // 1. Native Korean decade sub-bands: 서른/마흔/쉰/예순/일흔/여든/아흔 + 초반/중반/후반
  for (const m of text.matchAll(/(서른|마흔|쉰|예순|일흔|여든|아흔)\s*(초반|중반|후반)/g)) {
    const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
    const sub = m[2]!;
    const min = sub === '초반' ? base : sub === '중반' ? base + 4 : base + 7;
    const max = sub === '초반' ? base + 3 : sub === '중반' ? base + 6 : base + 9;
    if (age < min || age > max) {
      return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
    }
  }

  // 2. Digit decade sub-bands: 20대 초반, 40대 중반, 60대 초반 (skip future/past projections)
  if (fieldKind !== 'detail') {
    for (const m of text.matchAll(
      /([1-9])0대\s*(초반|중반|후반)(?!\s*(?:까지|이후|출발|충격|관심사|소득|준비|맞|열|시절|때|의\s*관심사))/g,
    )) {
      const base = Number(m[1]) * 10;
      const sub = m[2]!;
      const min =
        sub === '초반' ? base : sub === '중반' ? base + 4 : base === 10 ? 16 : base + 7;
      const max = sub === '초반' ? base + 3 : sub === '중반' ? base + 6 : base + 9;
      if (age < min || age > max) {
        return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
      }
    }
  }

  // 3. Approaching age ("50대 앞둔", "마흔 앞둔", "여든을 앞두고", "60세 은퇴를 앞둔")
  for (const m of text.matchAll(
    /([2-9])0대\s*(?:을|를)?\s*(?:앞둔|앞두고)|([2-9]0)세(?:\s*은퇴)?(?:을|를)?\s*(?:앞둔|앞두고)|(스무\s*살|마흔|쉰|예순|일흔|여든|아흔|구순)(?:을|를)?\s*(?:앞둔|앞두고|코앞에)/g,
  )) {
    let target = 0;
    if (m[1]) target = Number(m[1]) * 10;
    else if (m[2]) target = Number(m[2]);
    else if (m[3]) {
      target = m[3].startsWith('스무') ? 20 : (NATIVE_DECADE_BASE_MAP[m[3]] ?? 0);
    }
    if (target > 0 && (age >= target || age < target - 6)) {
      return `"${m[0]}" does not match live age ${age} (expected ${target - 6}..${target - 1})`;
    }
  }

  // 4. Past / over age ("일흔 너머", "구순 너머", "마흔 넘겨", "마흔을 넘기며", "115세 너머", "팔십을 훌쩍 넘기고")
  for (const m of text.matchAll(
    /(마흔|쉰|예순|일흔|여든|아흔|구순|팔십)(?:을|를)?\s*(훌쩍\s*)?(?:넘어|너머|넘겨|넘기고|넘기며)/g,
  )) {
    const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
    const isHuljjeok = Boolean(m[2]);
    const isStrictOver = /넘겨|넘기고|넘기며/.test(m[0]);
    const min = isHuljjeok ? base + 3 : isStrictOver ? base + 1 : base;
    const max = base + 9;
    if (age < min || age > max) {
      return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
    }
  }

  // 5. Centenarian / 115+ claims (excluding future-goal phrasing like "100세 너머로 늘려", "100세 시대", "120세 너머의 도전")
  const over115 = text.match(/115세\s*너머/);
  if (over115 && age < 115) {
    return `"${over115[0]}" does not match live age ${age} (expected >= 115)`;
  }
  const over110Huljjeok = text.match(/백십\s*년을\s*훌쩍/);
  if (over110Huljjeok && age < 113) {
    return `"${over110Huljjeok[0]}" does not match live age ${age} (expected >= 113)`;
  }
  const near100 = text.match(/백\s*(?:세|살)\s*가까이/);
  if (near100 && age < 93) {
    return `"${near100[0]}" does not match live age ${age} (expected >= 93)`;
  }
  const over100 = text.match(
    /백\s*살이\s*넘어도|백\s*세를\s*넘긴|백\s*세\s*너머(?!로\s*늘려|의\s*시간을\s*열어)|한\s*세기를\s*(?:훌쩍\s*넘긴|건넌)|한\s*세기\s*넘는|한\s*세기의\s*(?:기억|추억)|지난\s*100년의/,
  );
  if (over100 && age < 95) {
    return `"${over100[0]}" does not match live age ${age} (expected >= 95)`;
  }

  // 6. Explicit range claims ("80~90대에도", "팔십 년", "열 살 무렵", "열여덟 전후", "마흔 무렵")
  if (/80~90대에도/.test(text) && (age < 80 || age > 99)) {
    return `"80~90대에도" does not match live age ${age} (expected 80..99)`;
  }
  if (/지나온\s*팔십\s*년/.test(text) && (age < 80 || age > 89)) {
    return `"지나온 팔십 년" does not match live age ${age} (expected 80..89)`;
  }
  if (/열\s*살\s*무렵/.test(text) && (age < 9 || age > 11)) {
    return `"열 살 무렵" does not match live age ${age} (expected 9..11)`;
  }
  if (/열여덟\s*전후/.test(text) && (age < 17 || age > 19)) {
    return `"열여덟 전후" does not match live age ${age} (expected 17..19)`;
  }
  if (/마흔\s*무렵/.test(text) && (age < 38 || age > 43)) {
    return `"마흔 무렵" does not match live age ${age} (expected 38..43)`;
  }

  // 7. Exact age / standalone decade in title, milestone, and label
  if (fieldKind === 'title' || fieldKind === 'milestone') {
    const leadDigitAge = text.match(/^([0-9]{1,3})세(?:\s|,)(?!\s*(?:은퇴를\s*앞둔|은퇴\s*완주|너머|이후|시대|전))/);
    if (leadDigitAge) {
      const expected = Number(leadDigitAge[1]);
      if (age !== expected) {
        return `Title/milestone "${leadDigitAge[0].trim()}" does not match live age ${age}`;
      }
    }
    for (const rule of EXACT_YOUNG_AGE_PATTERNS) {
      if (rule.pattern.test(text) && age !== rule.expectedAge) {
        return `"${rule.label}" does not match live age ${age} (expected ${rule.expectedAge})`;
      }
    }
    for (const m of text.matchAll(
      /(?<!~)([2-9])0대(?!\s*(?:초반|중반|후반|앞둔|이후|까지|시절|경험|부터|맞춘|전|초|중|말))/g,
    )) {
      const decade = Number(m[1]) * 10;
      if (Math.floor(age / 10) * 10 !== decade) {
        return `"${m[0]}" does not match live age ${age} (expected ${decade}..${decade + 9})`;
      }
    }
  }

  if (fieldKind === 'title' || fieldKind === 'milestone' || fieldKind === 'label') {
    for (const m of text.matchAll(/(마흔|예순|일흔|여든|아흔)(?:의|에)(?!\s*(?:도전|기억|이후|전후))/g)) {
      const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
      if (age < base || age > base + 9) {
        return `"${m[0]}" does not match live age ${age} (expected ${base}..${base + 9})`;
      }
    }
  }

  // 8. Choice label future-age thresholds already passed
  if (fieldKind === 'label') {
    if (/55세까지\s*묶이는/.test(text) && age >= 55) {
      return `"55세까지 묶이는" is invalid at age ${age} (>= 55)`;
    }
    if (/예순\s*이후에도\s*일할/.test(text) && age >= 60) {
      return `"예순 이후에도 일할" is invalid at age ${age} (>= 60)`;
    }
  }

  // 9. Age-0 infant realism guard: newborn/first-birthday scenes must not imply solo school-age actions
  if (age === 0 && fieldKind === 'label') {
    const nonInfantAction = text.match(
      /그림책만\s*파고들|공터로\s*나가|마음껏\s*뛰놀|나가\s*뛰어놀|손님\s*흥정\s*지켜|방긋\s*손\s*흔들|조립\s*블록을\s*높이|놀이터\s*모래밭|도서관에서\s*빌려|밥\s*한\s*그릇|장난감을\s*정리|어린이집\s*또래|운동장을\s*누비|숲\s*체험|퍼즐과\s*그림\s*카드|지구본\s*앞에서|지도\s*펼쳐\s*보기/,
    );
    if (nonInfantAction) {
      return `Non-infant action "${nonInfantAction[0]}" is unrealistic at age 0`;
    }
  }

  return null;
}

/**
 * Exhaustively verifies that every event's rendered copy (title, description, choices, outcomes,
 * milestones, ripples, and persistent careerTitle) stays consistent with live `state.age` across
 * the entire `[minAge, maxAge]` range and any scheduled reachable age window.
 */
export function auditEventAgeCopyConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  if (!Array.isArray(events)) return [];
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const flagSets: readonly string[][] = [[], [...AUDIT_ALL_FLAGS]];
  const eraBoundaries = [1940, 1970, 1990, 2004, 2011, 2024, 2070];
  const marketCache = new Map<number, ReturnType<typeof resolveMarketYear>['market']>();
  const getCachedMarket = (yr: number) => {
    let m = marketCache.get(yr);
    if (!m) {
      m = resolveMarketYear(yr, 'sideways', 200 + yr).market;
      marketCache.set(yr, m);
    }
    return m;
  };

  // Collect reachable scheduled ages for events triggered via scheduleEvent
  const scheduledRanges = new Map<string, { minAge: number; maxAge: number }>();
  for (const ev of events) {
    if (
      !ev ||
      typeof ev.id !== 'string' ||
      !Array.isArray(ev.choices) ||
      !Number.isFinite(ev.minAge) ||
      !Number.isFinite(ev.maxAge)
    ) {
      continue;
    }
    const sampleYr = Math.min(ev.maxYear ?? 2024, Math.max(ev.minYear ?? 2020, 2020));
    const market = getCachedMarket(sampleYr);
    for (const ch of ev.choices) {
      const effects =
        typeof ch.effect === 'function'
          ? [
              ch.effect({ ...base, age: ev.minAge, year: sampleYr, currentMarket: market }, market, {
                forceOutcome: 'success',
              }),
              ch.effect({ ...base, age: ev.minAge, year: sampleYr, currentMarket: market }, market, {
                forceOutcome: 'failure',
              }),
            ]
          : [ch.effect];
      for (const eff of effects) {
        if (!eff.scheduleEvent) continue;
        const s = eff.scheduleEvent;
        if (!Number.isFinite(s.delayYears)) continue;
        const windowYears =
          s.windowYears !== undefined && Number.isFinite(s.windowYears) ? s.windowYears : 8;
        const tMin = ev.minAge + s.delayYears;
        const tMax = ev.maxAge + s.delayYears + windowYears;
        const prev = scheduledRanges.get(s.eventId);
        if (!prev) {
          scheduledRanges.set(s.eventId, { minAge: tMin, maxAge: tMax });
        } else {
          prev.minAge = Math.min(prev.minAge, tMin);
          prev.maxAge = Math.max(prev.maxAge, tMax);
        }
      }
    }
  }

  const seen = new Set<string>();
  const record = (eventId: string, field: string, age: number, reason: string) => {
    const key = `${eventId}|${field}|${reason.replace(/age \d+/, 'age X')}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({
      kind: 'age_copy_mismatch',
      eventId,
      field,
      detail: `Age mismatch in ${eventId}.${field} at age ${age}: ${reason}`,
    });
  };

  for (const ev of events) {
    if (
      !ev ||
      typeof ev.id !== 'string' ||
      !Array.isArray(ev.choices) ||
      !Number.isFinite(ev.minAge) ||
      !Number.isFinite(ev.maxAge)
    ) {
      continue;
    }
    const minYr = ev.minYear !== undefined && Number.isFinite(ev.minYear) ? ev.minYear : 1900;
    const maxYr = ev.maxYear !== undefined && Number.isFinite(ev.maxYear) ? ev.maxYear : 2160;
    const candidateYears = Array.from(
      new Set([
        Math.min(maxYr, Math.max(minYr, 2024)),
        ...eraBoundaries.filter((y) => y >= minYr && y <= maxYr),
      ]),
    );
    const markets = candidateYears.map((yr) => getCachedMarket(yr));

    const schedRange = scheduledRanges.get(ev.id);
    const minCheckAge = schedRange ? Math.min(ev.minAge, schedRange.minAge) : ev.minAge;
    const maxCheckAge = schedRange ? Math.max(ev.maxAge, schedRange.maxAge) : ev.maxAge;

    for (let age = minCheckAge; age <= maxCheckAge; age += 1) {
      // Respect explicit upper/lower age guards inside ev.condition when checking scheduled spillover
      const isOutsideDeclaredBounds = age < ev.minAge || age > ev.maxAge;
      const checkedPerAge = new Set<string>();
      const checkField = (
        field: string,
        text: string | undefined,
        fieldKind: 'title' | 'description' | 'label' | 'detail' | 'outcome' | 'milestone' | 'ripple' | 'careerTitle',
      ) => {
        if (!text) return;
        const dedupKey = `${fieldKind}|${text}`;
        if (checkedPerAge.has(dedupKey)) return;
        checkedPerAge.add(dedupKey);
        const err = detectAgeCopyMismatchInText(text, age, fieldKind);
        if (err) record(ev.id, field, age, err);
      };

      const hasDynamicCopy =
        typeof ev.title === 'function' ||
        typeof ev.description === 'function' ||
        ev.choices.some(
          (ch: LifeEventDefinition['choices'][number]) =>
            typeof ch.label === 'function' || typeof ch.effect === 'function',
        );

      // Check static fields once per age when inside declared bounds
      if (!isOutsideDeclaredBounds) {
        if (typeof ev.title === 'string') checkField('title', ev.title, 'title');
        if (typeof ev.description === 'string') checkField('description', ev.description, 'description');
        for (const ch of ev.choices) {
          if (typeof ch.label === 'string') checkField(`choice.${ch.id}.label`, ch.label, 'label');
          checkField(`choice.${ch.id}.detail`, ch.detail, 'detail');
          if (typeof ch.effect !== 'function') {
            checkField(`choice.${ch.id}.static.outcomeText`, ch.effect.outcomeText, 'outcome');
            checkField(`choice.${ch.id}.static.milestoneTag`, ch.effect.milestoneTag, 'milestone');
            checkField(`choice.${ch.id}.static.rippleLabel`, ch.effect.rippleLabel, 'ripple');
            checkField(`choice.${ch.id}.static.setCareerTitle`, ch.effect.setCareerTitle, 'careerTitle');
          }
        }
        if (!hasDynamicCopy) continue;
      }

      const marketsToRun = hasDynamicCopy || isOutsideDeclaredBounds ? markets : [markets[0]!];
      const flagsToRun = hasDynamicCopy || isOutsideDeclaredBounds ? flagSets : [flagSets[0]!];

      for (const market of marketsToRun) {
        for (const flags of flagsToRun) {
          const st: LifeSimState = {
            ...base,
            age,
            year: market.year,
            currentMarket: market,
            flags,
            cashMan: 12000,
            krStockMan: 4000,
            usStockMan: 4000,
          };
          if (isOutsideDeclaredBounds && ev.condition && !ev.condition(st, market)) {
            continue;
          }

          if (isOutsideDeclaredBounds || typeof ev.title === 'function') {
            checkField('title', resolveEventTitle(ev, st, market), 'title');
          }
          if (isOutsideDeclaredBounds || typeof ev.description === 'function') {
            checkField('description', resolveEventDescription(ev, st, market), 'description');
          }

          for (const ch of ev.choices) {
            if (isOutsideDeclaredBounds || typeof ch.label === 'function') {
              checkField(`choice.${ch.id}.label`, resolveChoiceLabel(ch, st, market), 'label');
            }
            if (isOutsideDeclaredBounds) {
              checkField(`choice.${ch.id}.detail`, ch.detail, 'detail');
            }

            if (typeof ch.effect === 'function') {
              const effs = [
                { tag: 'success', eff: ch.effect(st, market, { forceOutcome: 'success' }) },
                { tag: 'failure', eff: ch.effect(st, market, { forceOutcome: 'failure' }) },
              ];
              for (const { tag, eff } of effs) {
                checkField(`choice.${ch.id}.${tag}.outcomeText`, eff.outcomeText, 'outcome');
                checkField(`choice.${ch.id}.${tag}.milestoneTag`, eff.milestoneTag, 'milestone');
                checkField(`choice.${ch.id}.${tag}.rippleLabel`, eff.rippleLabel, 'ripple');
                checkField(`choice.${ch.id}.${tag}.setCareerTitle`, eff.setCareerTitle, 'careerTitle');
              }
            } else if (isOutsideDeclaredBounds) {
              checkField(`choice.${ch.id}.static.outcomeText`, ch.effect.outcomeText, 'outcome');
              checkField(`choice.${ch.id}.static.milestoneTag`, ch.effect.milestoneTag, 'milestone');
              checkField(`choice.${ch.id}.static.rippleLabel`, ch.effect.rippleLabel, 'ripple');
              checkField(`choice.${ch.id}.static.setCareerTitle`, ch.effect.setCareerTitle, 'careerTitle');
            }
          }
        }
      }
    }
  }

  return violations;
}
