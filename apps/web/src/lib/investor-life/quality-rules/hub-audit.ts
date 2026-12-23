import {
  canTriggerHubEvent,
  computeNetWorthMan,
  createInitialLifeState,
  getAvailableHubActions,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  startPlayingLife,
} from '../engine.js';
import { HUB_AXIS_LIST, resolveHubAction } from '../hub-actions.js';
import {
  buildCuratedHubDeck,
  buildHubMarketPulseLine,
  decorateHubActionTile,
  reconcileFrozenHubDeck,
} from '../hub-deck.js';
import { resolveMarketYear } from '../market-timeline.js';
import { deriveStageReactionFromHubAction } from '../stage-reaction.js';
import type { LifeSimState } from '../types.js';
import {
  ERA_ANACHRONISM_RULES,
  findForbiddenAiPhrases,
  GRADE_RANK_PATTERN,
  hasDecorativePunctuation,
  type QualityViolation,
} from './constants.js';
import { buildHubAuditProbeStates } from './hub-audit-probes.js';
import { detectNamedEntityParticleMismatch } from './immersion.js';
import { detectKoreanParticleRoMismatch, detectOutcomeContextMismatch } from './outcome.js';

/**
 * Audits every adult 4-axis Hub action (label, subtitle, feedTitle, outcomeText, rippleLabel)
 * across historical and future years (1920..2070) and diverse character states for:
 * - Era anachronisms (ERA_ANACHRONISM_RULES)
 * - AGENTS.md forbidden phrases & decorative punctuation
 * - Raw markdown (** / ==) and S~D grade ranks
 * - Korean particle agreement (`와/과`, `을/를`, `이/가`, `은/는`, `으로/로`) for batchim & non-batchim names/titles
 */
export const HUB_ACTION_CATALOG_IDS = [
  'career_work_hard',
  'career_first_job',
  'career_negotiate_raise',
  'career_pivot_corporate',
  'career_pivot_independent',
  'career_side_hustle',
  'career_rest',
  'career_retire_now',
  'assets_repay_debt',
  'assets_sell_home',
  'assets_buy_home',
  'assets_yeonkkeul_home',
  'assets_move_independent',
  'assets_upgrade_jeonse',
  'assets_move_seoul',
  'assets_move_rural',
  'assets_trim_budget',
  'assets_reverse_mortgage',
  'assets_pension_plan',
  'rel_date_partner',
  'rel_propose_marriage',
  'rel_plan_child',
  'rel_find_partner',
  'rel_care_child',
  'rel_hangout_friend',
  'rel_meet_mentor',
  'rel_care_mother',
  'rel_care_father',
  'growth_exercise_health',
  'growth_study_finance',
  'growth_skill_cert',
  'growth_bold_bet',
  'growth_leverage_bet',
  'growth_bio_clinic',
  'growth_legacy_share',
  'growth_open_arc',
] as const;

export function auditHubActionsQuality(): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const enabledCatalogIds = new Set<string>();
  const seenDecoratedTileSigs = new Set<string>();
  const probeYears = [1920, 1952, 1968, 1982, 1995, 2005, 2014, 2025, 2045, 2070];
  const base = startPlayingLife(createInitialLifeState(20261211));

  const checkText = (
    id: string,
    field: string,
    text: string,
    year: number,
    entityNames: readonly string[] = [],
  ) => {
    if (typeof text !== 'string' || !text) return;
    if (hasDecorativePunctuation(text)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId: id,
        field,
        year,
        detail: `Decorative punctuation in hub ${id}.${field}: "${text}"`,
      });
    }
    if (text.includes('**') || text.includes('==')) {
      violations.push({
        kind: 'raw_markdown',
        eventId: id,
        field,
        year,
        detail: `Raw markdown in hub ${id}.${field}: "${text}"`,
      });
    }
    if (GRADE_RANK_PATTERN.test(text)) {
      violations.push({
        kind: 'grade_rank',
        eventId: id,
        field,
        year,
        detail: `Grade rank in hub ${id}.${field}: "${text}"`,
      });
    }
    for (const bad of findForbiddenAiPhrases(text)) {
      violations.push({
        kind: 'forbidden_phrase',
        eventId: id,
        field,
        year,
        detail: `Forbidden AI phrase "${bad}" in hub ${id}.${field}: "${text}"`,
      });
    }
    for (const rule of ERA_ANACHRONISM_RULES) {
      if (year < rule.minYear && rule.term.test(text)) {
        violations.push({
          kind: 'era_anachronism',
          eventId: id,
          field,
          year,
          detail: `Anachronism at ${year} (< ${rule.minYear}) in hub ${id}.${field}: "${text}"`,
        });
      }
    }
    if (year < 1960 && /데이트/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1960) in hub ${id}.${field}: "${text}"`,
      });
    }
    if (year < 1975 && /연봉|멘토|커리어|성과급/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1975) in hub ${id}.${field}: "${text}"`,
      });
    }
    if (year < 1988 && /연금/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1988) in hub ${id}.${field}: "${text}"`,
      });
    }
    if (year < 1998 && /레버리지/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1998) in hub ${id}.${field}: "${text}"`,
      });
    }
    const roMismatch = detectKoreanParticleRoMismatch(text);
    if (roMismatch) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: id,
        field,
        year,
        detail: `${roMismatch} in hub ${id}.${field}: "${text}"`,
      });
    }
    const entityMismatch = detectNamedEntityParticleMismatch(text, entityNames);
    if (entityMismatch) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: id,
        field,
        year,
        detail: `${entityMismatch} in hub ${id}.${field}: "${text}"`,
      });
    }
  };

  for (const axis of HUB_AXIS_LIST) {
    checkText(`axis_${axis.id}`, 'label', axis.label, 1900);
    checkText(`axis_${axis.id}`, 'summary', axis.summary, 1900);
  }

  for (const year of probeYears) {
    const market = resolveMarketYear(year, 'sideways', year * 31).market;
    const probeStates = buildHubAuditProbeStates(base, year, market);

    const stochasticHubActionIds = new Set([
      'career_work_hard',
      'career_negotiate_raise',
      'career_pivot_corporate',
      'career_pivot_independent',
      'rel_hangout_friend',
      'growth_bold_bet',
      'growth_leverage_bet',
    ]);
    const stochasticRngProbes = [11, 137, 997, 4099] as const;

    for (const st of probeStates) {
      const views = getAvailableHubActions(st);
      const deck = buildCuratedHubDeck(st);
      const pulse = buildHubMarketPulseLine(st);
      checkText('hub_market_pulse', 'regimeLabel', pulse.regimeLabel, year);
      checkText('hub_market_pulse', 'detail', pulse.detail, year);
      if (pulse.dangerWarning) {
        checkText('hub_market_pulse', 'dangerWarning', pulse.dangerWarning, year);
      }
      if (year < 1975 && /폭락장|호황장|조정장|보합장/.test(pulse.regimeLabel)) {
        violations.push({
          kind: 'era_anachronism',
          eventId: 'hub_market_pulse',
          field: 'regimeLabel',
          year,
          detail: `Pre-1975 market slang in hub market pulse (${year}): "${pulse.regimeLabel}"`,
        });
      }
      const primaryTileIds = new Set<string>();
      if (deck.primaryTiles.length !== 3) {
        violations.push({
          kind: 'choice_label_bloat',
          eventId: 'hub_deck',
          field: 'primaryTiles.length',
          year,
          detail: `buildCuratedHubDeck returned ${deck.primaryTiles.length} primary tiles (expected 3) at age ${st.age}/${year}`,
        });
      }
      for (const tile of deck.primaryTiles) {
        if (tile.action.disabled) {
          violations.push({
            kind: 'preview_dishonesty',
            eventId: tile.action.id,
            field: 'hub_deck.disabled_in_primary',
            year,
            detail: `buildCuratedHubDeck exposed disabled action "${tile.action.id}" in primaryTiles at age ${st.age}/${year}`,
          });
        }
        if (primaryTileIds.has(tile.action.id)) {
          violations.push({
            kind: 'preview_dishonesty',
            eventId: tile.action.id,
            field: 'hub_deck.duplicate_primary',
            year,
            detail: `buildCuratedHubDeck duplicated action "${tile.action.id}" in primaryTiles at age ${st.age}/${year}`,
          });
        }
        primaryTileIds.add(tile.action.id);
      }
      const canTrig = (eventId: string) => canTriggerHubEvent(st, eventId);
      const baseEntityNames = [
        st.profile.characterName,
        st.careerTitle,
        ...st.relationships.map((m) => m.name),
      ];
      for (const view of views) {
        checkText(view.id, 'label', view.label, year, baseEntityNames);
        checkText(view.id, 'subtitle', view.subtitle, year, baseEntityNames);
        const regimeVariants: readonly LifeSimState[] = [
          st,
          { ...st, currentMarket: { ...st.currentMarket, regime: 'crash', housingPct: -6 } },
          { ...st, currentMarket: { ...st.currentMarket, regime: 'expansion', housingPct: 9 } },
          {
            ...st,
            currentMarket: {
              ...st.currentMarket,
              regime: 'rate_shock',
              loanRatePct: 10.5,
              inflationPct: 7.5,
            },
          },
        ];
        for (const variantSt of regimeVariants) {
          const decoratedTile = decorateHubActionTile(view, variantSt);
          const tileSig = `${view.id}|${year}|${variantSt.age}|${decoratedTile.shortTitle}|${decoratedTile.shortSub}|${decoratedTile.shortTag}|${decoratedTile.riskHint}`;
          if (seenDecoratedTileSigs.has(tileSig)) continue;
          seenDecoratedTileSigs.add(tileSig);
          checkText(view.id, 'tile.shortTitle', decoratedTile.shortTitle, year, baseEntityNames);
          checkText(view.id, 'tile.shortSub', decoratedTile.shortSub, year, baseEntityNames);
          checkText(view.id, 'tile.shortTag', decoratedTile.shortTag, year, baseEntityNames);
          checkText(view.id, 'tile.riskHint', decoratedTile.riskHint, year, baseEntityNames);
          if (decoratedTile.shortTag) {
            const shortTagWords = decoratedTile.shortTag.match(/[가-힣]{2,}/g) ?? [];
            const overlappingWord = shortTagWords.find((word) =>
              decoratedTile.riskHint.includes(word),
            );
            if (decoratedTile.shortTag === decoratedTile.riskHint || overlappingWord) {
              violations.push({
                kind: 'choice_label_bloat',
                eventId: view.id,
                field: 'tile.shortTag.duplicate_riskHint',
                year,
                detail: `Hub tile ${view.id} duplicates riskHint "${decoratedTile.riskHint}" in shortTag "${decoratedTile.shortTag}" at age ${variantSt.age}/${year}`,
              });
            }
          }
          if (decoratedTile.shortTitle.length > 14) {
            violations.push({
              kind: 'choice_label_bloat',
              eventId: view.id,
              field: 'tile.shortTitle',
              year,
              detail: `Hub tile shortTitle exceeds 14 chars (${decoratedTile.shortTitle.length}): "${decoratedTile.shortTitle}"`,
            });
          }
          if (
            (decoratedTile.shortTitle.includes('30대') && (variantSt.age < 30 || variantSt.age >= 40)) ||
            (decoratedTile.shortTitle.includes('중년') && variantSt.age < 40) ||
            (decoratedTile.shortTitle.includes('노년') && variantSt.age < 55)
          ) {
            violations.push({
              kind: 'preview_dishonesty',
              eventId: view.id,
              field: 'tile.shortTitle.age_band',
              year,
              detail: `Hub tile age band mismatch at age ${variantSt.age}: "${decoratedTile.shortTitle}"`,
            });
          }
          if (
            year < 1975 &&
            (/폭락장|장세|소식을 끄고/.test(decoratedTile.shortTitle) ||
              /폭락장|장세|소식을 끄고/.test(decoratedTile.shortSub))
          ) {
            violations.push({
              kind: 'era_anachronism',
              eventId: view.id,
              field: 'tile.era',
              year,
              detail: `Pre-1975 market slang anachronism in hub tile (${year}): "${decoratedTile.shortTitle}" / "${decoratedTile.shortSub}"`,
            });
          }
        }
        if (view.disabled) continue;
        enabledCatalogIds.add(view.id);
        const rngSeeds = stochasticHubActionIds.has(view.id)
          ? stochasticRngProbes
          : ([st.rngState] as const);
        for (let seedIdx = 0; seedIdx < rngSeeds.length; seedIdx += 1) {
          const probeRng = rngSeeds[seedIdx]!;
          const probeSt = probeRng === st.rngState ? st : { ...st, rngState: probeRng };
          const res = resolveHubAction(probeSt, view.id, canTrig);
          if (!res) continue;
          const afterExec = performHubAction(probeSt, view.id);
          if (afterExec === probeSt) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'performHubAction',
              year,
              detail: `Enabled hub action ${view.id} silently no-oped in performHubAction at age ${probeSt.age}/${year}`,
            });
          } else {
            const allocSum =
              afterExec.allocation.cashPct +
              afterExec.allocation.krStockPct +
              afterExec.allocation.usStockPct +
              afterExec.allocation.highRiskPct;
            const nwAfter = computeNetWorthMan(afterExec);
            if (
              allocSum !== 100 ||
              afterExec.cashMan < 0 ||
              afterExec.krStockMan < 0 ||
              afterExec.usStockMan < 0 ||
              afterExec.highRiskMan < 0 ||
              !Number.isFinite(nwAfter)
            ) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'invariants',
                year,
                detail: `Hub action ${view.id} broke state invariants (cash=${afterExec.cashMan}, alloc=${allocSum}, nw=${nwAfter}) at age ${probeSt.age}/${year}`,
              });
            }
            const allowsDebtIncrease =
              view.id === 'assets_buy_home' ||
              view.id === 'assets_yeonkkeul_home' ||
              view.id === 'growth_leverage_bet' ||
              Boolean(
                res.effect.sellHome &&
                  Math.round(probeSt.homeValueMan * 0.97) < probeSt.mortgageDebtMan,
              );
            if (
              !allowsDebtIncrease &&
              (afterExec.otherDebtMan > probeSt.otherDebtMan ||
                afterExec.mortgageDebtMan > probeSt.mortgageDebtMan)
            ) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'unintended_debt',
                year,
                detail: `Hub action ${view.id} created unintended debt (otherDebt ${probeSt.otherDebtMan}->${afterExec.otherDebtMan}, mortgage ${probeSt.mortgageDebtMan}->${afterExec.mortgageDebtMan}) at cashMan=${probeSt.cashMan}, age ${probeSt.age}/${year}`,
              });
            }
            if (seedIdx === 0) {
              const rx = deriveStageReactionFromHubAction(probeSt, afterExec, view.id, 1);
              const rxEntityNames = [
                ...baseEntityNames,
                ...(res.effect.setCareerTitle ? [res.effect.setCareerTitle] : []),
                ...(res.activateRelation?.name ? [res.activateRelation.name] : []),
              ];
              if (!rx.summaryTitle || !rx.summaryDetail) {
                violations.push({
                  kind: 'outcome_text_mismatch',
                  eventId: view.id,
                  field: 'stageReaction.summary',
                  year,
                  detail: `deriveStageReactionFromHubAction returned empty summary for ${view.id} at age ${probeSt.age}/${year}`,
                });
              } else {
                checkText(view.id, 'reaction.summaryTitle', rx.summaryTitle, year, rxEntityNames);
                checkText(view.id, 'reaction.summaryDetail', rx.summaryDetail, year, rxEntityNames);
              }
              const beforePrimary = deck.primaryTiles.find((t) => t.action.id === view.id);
              if (beforePrimary && afterExec.turnMode === 'hub') {
                const reconciled = reconcileFrozenHubDeck(deck.primaryTiles, afterExec);
                const afterPrimary = reconciled.primaryTiles.find((t) => t.action.id === view.id);
                if (
                  reconciled.primaryTiles.length !== deck.primaryTiles.length ||
                  !afterPrimary ||
                  !afterPrimary.action.alreadyUsed ||
                  afterPrimary.action.disabled ||
                  Boolean(afterPrimary.action.disabledReason) ||
                  afterPrimary.shortTitle !== beforePrimary.shortTitle ||
                  (view.id === 'growth_bio_clinic' && afterPrimary.action.label !== view.label) ||
                  afterPrimary.shortTag !== '완료' ||
                  afterPrimary.highlighted
                ) {
                  violations.push({
                    kind: 'outcome_text_mismatch',
                    eventId: view.id,
                    field: 'hub_deck.reconcile',
                    year,
                    detail: `reconcileFrozenHubDeck mutated completed tile ${view.id} ("${beforePrimary.shortTitle}" -> "${afterPrimary?.shortTitle ?? 'missing'}", tag="${afterPrimary?.shortTag ?? ''}", disabled=${String(afterPrimary?.action.disabled)}, reason="${afterPrimary?.action.disabledReason ?? ''}") at age ${probeSt.age}/${year}`,
                  });
                }
              } else if (
                afterExec.turnMode === 'hub' &&
                (view.id === 'growth_bio_clinic' ||
                  view.id === 'assets_pension_plan' ||
                  view.id === 'growth_bold_bet' ||
                  view.id === 'assets_repay_debt')
              ) {
                const afterView = getAvailableHubActions(afterExec).find((a) => a.id === view.id);
                if (
                  afterView &&
                  (!afterView.alreadyUsed ||
                    afterView.disabled ||
                    Boolean(afterView.disabledReason) ||
                    (view.id === 'growth_bio_clinic' && afterView.label !== view.label))
                ) {
                  violations.push({
                    kind: 'outcome_text_mismatch',
                    eventId: view.id,
                    field: 'hub_view.completed_state',
                    year,
                    detail: `Completed hub action ${view.id} degraded in getAvailableHubActions (alreadyUsed=${String(afterView.alreadyUsed)}, disabled=${String(afterView.disabled)}, reason="${afterView.disabledReason ?? ''}", label="${afterView.label}") at age ${probeSt.age}/${year}`,
                  });
                }
              }
            }
          }
          const resolvedEntityNames = [
            ...baseEntityNames,
            ...(res.effect.setCareerTitle ? [res.effect.setCareerTitle] : []),
            ...(res.activateRelation?.name ? [res.activateRelation.name] : []),
          ];
          checkText(view.id, 'feedTitle', res.feedTitle, year, resolvedEntityNames);
          if (res.effect.outcomeText) {
            checkText(view.id, 'outcomeText', res.effect.outcomeText, year, resolvedEntityNames);
            const outcomeMismatch = detectOutcomeContextMismatch(
              res.effect.outcomeText,
              res.effect,
              probeSt,
            );
            if (outcomeMismatch) {
              violations.push({
                kind: 'outcome_text_mismatch',
                eventId: view.id,
                field: `outcomeContext.${outcomeMismatch}`,
                year,
                detail: `Hub action ${view.id} outcome mismatch (${outcomeMismatch}) at age ${probeSt.age}/${year}: "${res.effect.outcomeText}"`,
              });
            }
          }
          if (res.effect.rippleLabel) {
            checkText(view.id, 'rippleLabel', res.effect.rippleLabel, year, resolvedEntityNames);
          }
          if (res.effect.milestoneTag) {
            checkText(view.id, 'milestoneTag', res.effect.milestoneTag, year, resolvedEntityNames);
          }
          // Every triggerEventId returned by a Hub action must point to a real eligible event
          if (res.triggerEventId && !canTrig(res.triggerEventId)) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'triggerEventId',
              year,
              detail: `Hub action ${view.id} returned ineligible/missing triggerEventId "${res.triggerEventId}" at age ${probeSt.age}/${year}`,
            });
          }
          // Numeric costLabel (-N만) must honestly match actual cashDeltaMan, and deterministic cash costs must not hide
          if (res.effect.cashDeltaMan !== undefined && !Number.isFinite(res.effect.cashDeltaMan)) {
            violations.push({
              kind: 'preview_dishonesty',
              eventId: view.id,
              field: 'cashDeltaMan.nonFinite',
              year,
              detail: `Hub action ${view.id} produced non-finite cashDeltaMan=${res.effect.cashDeltaMan} at age ${probeSt.age}/${year}`,
            });
          }
          const actualCost =
            res.effect.cashDeltaMan && Number.isFinite(res.effect.cashDeltaMan) && res.effect.cashDeltaMan < 0
              ? Math.round(-res.effect.cashDeltaMan)
              : 0;
          const costMatch = view.costLabel?.match(/^-([\d,]+)만$/);
          if (costMatch) {
            const displayedCost = Number.parseInt(costMatch[1]!.replace(/,/g, ''), 10);
            if (displayedCost !== actualCost) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'costLabel',
                year,
                detail: `Hub action ${view.id} displayed costLabel "${view.costLabel}" but deducted ${actualCost}만 at cashMan=${probeSt.cashMan}`,
              });
            }
          } else if (
            actualCost > 0 &&
            view.id !== 'assets_repay_debt' &&
            view.id !== 'growth_bold_bet' &&
            view.id !== 'growth_leverage_bet'
          ) {
            violations.push({
              kind: 'preview_dishonesty',
              eventId: view.id,
              field: 'costLabel',
              year,
              detail: `Hub action ${view.id} deducted ${actualCost}만 without a numeric costLabel (got "${view.costLabel ?? ''}")`,
            });
          }
        }
        // Divorced rel_find_partner must keep partner active after full performHubAction sync
        if (view.id === 'rel_find_partner' && st.flags.includes('divorced')) {
          const afterFind = performHubAction(st, 'rel_find_partner');
          const nextPartner = afterFind.relationships.find((m) => m.id === 'partner');
          if (!nextPartner || nextPartner.status !== 'active') {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'relationships',
              year,
              detail: `Hub action rel_find_partner failed to keep partner active for divorced player (status=${nextPartner?.status})`,
            });
          }
        }
      }

      // Audit sidebar quickBuyHome / quickSellHome truthfulness, particles, and era compliance
      if (st.housing !== 'owner') {
        const bought = quickBuyHome(st);
        if (bought !== st && bought.lastFeedback) {
          checkText('quick_buy_home', 'outcomeText', bought.lastFeedback, year, baseEntityNames);
          if (bought.chronicle[0]?.rippleLabel) {
            checkText(
              'quick_buy_home',
              'rippleLabel',
              bought.chronicle[0].rippleLabel,
              year,
              baseEntityNames,
            );
          }
        }
      } else if (st.homeValueMan > 0) {
        const sold = quickSellHome(st);
        if (sold !== st && sold.lastFeedback) {
          checkText('quick_sell_home', 'outcomeText', sold.lastFeedback, year, baseEntityNames);
          if (sold.chronicle[0]?.rippleLabel) {
            checkText(
              'quick_sell_home',
              'rippleLabel',
              sold.chronicle[0].rippleLabel,
              year,
              baseEntityNames,
            );
          }
          const sellMismatch = detectOutcomeContextMismatch(
            sold.lastFeedback,
            { sellHome: true, setHousing: 'jeonse' },
            st,
          );
          if (sellMismatch) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: 'quick_sell_home',
              field: `outcomeContext.${sellMismatch}`,
              year,
              detail: `quickSellHome outcome mismatch (${sellMismatch}) at mortgage=${st.mortgageDebtMan}, home=${st.homeValueMan}: "${sold.lastFeedback}"`,
            });
          }
        }
      }
    }
  }

  for (const catalogId of HUB_ACTION_CATALOG_IDS) {
    if (!enabledCatalogIds.has(catalogId)) {
      violations.push({
        kind: 'outcome_text_mismatch',
        eventId: catalogId,
        field: 'catalog_reachability',
        year: 2025,
        detail: `Hub action catalog entry "${catalogId}" was never enabled across audit probe states`,
      });
    }
  }

  return violations;
}
