import { useMemo, useState } from 'react';
import {
  trackToolOptionSelect,
  trackToolReverseShare,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import {
  commitNumericDraft,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  buildReversePlanShareText,
  calculateReverseSellPlan,
  formatReverseShares,
  type ReverseLimitMode,
  type UsStockYearEndCutoff,
} from '../../lib/tools/us-stock-tax-reverse.js';
import { UsStockReverseExtraSettings } from './UsStockReverseExtraSettings.tsx';
import {
  runToolShareText,
  TOOL_NUMERIC_INPUT_CLASS,
  useTransientStatus,
} from './ToolSharedUi.js';

export interface UsStockReversePlannerProps {
  usdKrwRate: number;
  usdKrwDraft: string;
  defaultFx: number;
  shareUrl: string;
  yearEndCutoff: UsStockYearEndCutoff;
  initialLimitMode?: ReverseLimitMode;
  initialIntent?: ReverseIntent;
  initialRealizedMan?: number;
  initialBuyPriceUsd?: number;
  initialCurrentPriceUsd?: number;
  onChangeFxDraft: (raw: string) => void;
  onBlurFxDraft: () => void;
  onFirstInteract: (trigger: ToolInteractTrigger) => void;
}

type ReverseIntent = 'profit_cap' | 'loss_offset';

const QUICK_REALIZED_MAN_PRESETS: Record<ReverseIntent, readonly number[]> = {
  profit_cap: [0, 100, 200],
  loss_offset: [300, 500, 1_000, 2_000],
};

const NUMERIC_INPUT_CLASS = `${TOOL_NUMERIC_INPUT_CLASS} focus:border-[var(--accent-ink)] focus:outline-none`;

export function UsStockReversePlanner({
  usdKrwRate,
  usdKrwDraft,
  defaultFx,
  shareUrl,
  yearEndCutoff,
  initialLimitMode = 'basic_250m',
  initialIntent = 'profit_cap',
  initialRealizedMan = 0,
  initialBuyPriceUsd = 100,
  initialCurrentPriceUsd,
  onChangeFxDraft,
  onBlurFxDraft,
  onFirstInteract,
}: UsStockReversePlannerProps) {
  const defaultCurrentPrice =
    initialCurrentPriceUsd ?? (initialIntent === 'loss_offset' ? 70 : 150);
  const [intent, setIntent] = useState<ReverseIntent>(initialIntent);
  const [limitMode, setLimitMode] = useState<ReverseLimitMode>(initialLimitMode);
  const [realizedSign, setRealizedSign] = useState<'gain' | 'loss'>('gain');
  const [realizedMan, setRealizedMan] = useState<number>(initialRealizedMan);
  const [realizedDraft, setRealizedDraft] = useState<string>(String(initialRealizedMan));

  const [buyPriceUsd, setBuyPriceUsd] = useState<number>(initialBuyPriceUsd);
  const [buyPriceDraft, setBuyPriceDraft] = useState<string>(String(initialBuyPriceUsd));
  const [currentPriceUsd, setCurrentPriceUsd] = useState<number>(defaultCurrentPrice);
  const [currentPriceDraft, setCurrentPriceDraft] = useState<string>(String(defaultCurrentPrice));
  const [ownedShares, setOwnedShares] = useState<number | null>(null);
  const [ownedSharesDraft, setOwnedSharesDraft] = useState<string>('');
  const [showExtraSettings, setShowExtraSettings] = useState<boolean>(false);
  const { status: copyStatus, flash: flashCopyStatus } = useTransientStatus<
    'idle' | 'copied' | 'shared'
  >('idle', 2000);

  const realizedNetPnlKrw = (realizedSign === 'loss' ? -1 : 1) * realizedMan * 10_000;

  const plan = useMemo(
    () =>
      calculateReverseSellPlan({
        realizedNetPnlKrw,
        limitMode,
        buyPriceUsd,
        currentPriceUsd,
        usdKrwRate,
        ownedShares,
      }),
    [realizedNetPnlKrw, limitMode, buyPriceUsd, currentPriceUsd, usdKrwRate, ownedShares],
  );

  const handleSelectIntent = (nextIntent: ReverseIntent) => {
    if (intent === nextIntent) return;
    setIntent(nextIntent);
    onFirstInteract('preset');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'reverse_intent',
      optionValue: nextIntent,
      mode: 'reverse',
    });

    const targetLimitMan = limitMode === 'dependent_100m' ? 100 : 250;
    if (nextIntent === 'loss_offset') {
      // Switch smoothly into a realistic loss-harvesting setup if current values wouldn't trigger it
      if (realizedSign === 'loss' || realizedMan <= targetLimitMan) {
        setRealizedSign('gain');
        setRealizedMan(600);
        setRealizedDraft('600');
      }
      if (currentPriceUsd >= buyPriceUsd) {
        setBuyPriceUsd(100);
        setBuyPriceDraft('100');
        setCurrentPriceUsd(70);
        setCurrentPriceDraft('70');
      }
    } else {
      // Switch smoothly into a realistic tax-free profit-taking setup
      if (realizedSign === 'gain' && realizedMan >= targetLimitMan) {
        setRealizedMan(0);
        setRealizedDraft('0');
      }
      if (currentPriceUsd <= buyPriceUsd) {
        setBuyPriceUsd(100);
        setBuyPriceDraft('100');
        setCurrentPriceUsd(150);
        setCurrentPriceDraft('150');
      }
    }
  };

  const handleSelectLimitMode = (nextMode: ReverseLimitMode) => {
    if (limitMode === nextMode) return;
    setLimitMode(nextMode);
    onFirstInteract('mode_switch');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'reverse_limit',
      optionValue: nextMode,
      mode: 'reverse',
    });
  };

  const handleSelectRealizedSign = (nextSign: 'gain' | 'loss') => {
    if (realizedSign === nextSign) return;
    setRealizedSign(nextSign);
    onFirstInteract('input');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'reverse_realized_sign',
      optionValue: nextSign,
      mode: 'reverse',
    });
  };

  const handlePickQuickRealizedMan = (amountMan: number) => {
    onFirstInteract('preset');
    setRealizedSign('gain');
    setRealizedMan(amountMan);
    setRealizedDraft(String(amountMan));
  };

  const handlePriceDraftChange = (
    raw: string,
    setDraft: (v: string) => void,
    setNum: (v: number) => void,
  ) => {
    const cleaned = sanitizeNumericDraft(raw, { allowDecimal: true });
    if (cleaned === null) return;
    onFirstInteract('input');
    setDraft(cleaned);
    const parsed = parseNumericDraft(cleaned);
    setNum(parsed === null ? 0 : Math.min(100_000_000, parsed));
  };

  const handlePriceDraftBlur = (
    draft: string,
    setDraft: (v: string) => void,
    setNum: (v: number) => void,
  ) => {
    const committed = commitNumericDraft(draft, { min: 0, max: 100_000_000, fallback: 0, decimals: 4 });
    setNum(committed.value);
    setDraft(committed.text);
  };

  const handleCopyPlan = async () => {
    const shareOrigin = shareUrl.replace(/[?#].*$/, '').replace(/\/+$/, '');
    const reverseShareUrl = `${shareOrigin}?sh=1&mode=reverse`;
    const clipboardText = buildReversePlanShareText({
      plan,
      yearEndCutoff,
      shareUrl: reverseShareUrl,
    });
    const outcome = await runToolShareText({
      title: '미국주식 세금 0원 매도 수량 계산 | 라운드',
      text: clipboardText,
      url: reverseShareUrl,
      clipboardText,
      fallbackMethod: 'copy_text',
    });
    if (outcome === 'cancelled' || outcome === 'failed') return;
    trackToolReverseShare({ limitMode: plan.limitMode, scenario: plan.scenario });
    flashCopyStatus(outcome === 'native_share' ? 'shared' : 'copied');
  };

  const perShareAbsKrw = Math.round(Math.abs(plan.perSharePnlKrw));
  const returnPct =
    buyPriceUsd > 0 && currentPriceUsd > 0
      ? ((currentPriceUsd - buyPriceUsd) / buyPriceUsd) * 100
      : null;
  const targetLimitLabel = limitMode === 'dependent_100m' ? '100만 원' : '250만 원';
  const showDependentUpgradeHint =
    limitMode === 'basic_250m' &&
    (plan.scenario === 'profit_within_limit' || plan.scenario === 'loss_offset_needed') &&
    plan.dependentWarning.level === 'tax_free_trap';

  const quickPresets = QUICK_REALIZED_MAN_PRESETS[intent];

  return (
    <div data-testid="reverse-mode-panel" className="space-y-5">
      {/* 1. 2-Situation Intent Selector (Immediate Purpose Clarity) */}
      <div
        role="group"
        aria-label="계산 상황 선택"
        className="grid grid-cols-2 gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
      >
        <button
          type="button"
          data-testid="reverse-intent-profit"
          aria-pressed={intent === 'profit_cap'}
          onClick={() => handleSelectIntent('profit_cap')}
          className={`cursor-pointer rounded-[4px] px-2.5 py-2 text-center transition-colors duration-150 ${
            intent === 'profit_cap'
              ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <div className="text-xs font-bold">수익 난 종목 팔기</div>
          <div
            className={`mt-0.5 text-[11px] ${
              intent === 'profit_cap' ? 'opacity-80' : 'text-[var(--ink-muted)]'
            }`}
          >
            세금 0원으로 몇 주까지?
          </div>
        </button>
        <button
          type="button"
          data-testid="reverse-intent-loss"
          aria-pressed={intent === 'loss_offset'}
          onClick={() => handleSelectIntent('loss_offset')}
          className={`cursor-pointer rounded-[4px] px-2.5 py-2 text-center transition-colors duration-150 ${
            intent === 'loss_offset'
              ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <div className="text-xs font-bold">손실 난 종목 팔기</div>
          <div
            className={`mt-0.5 text-[11px] ${
              intent === 'loss_offset' ? 'opacity-80' : 'text-[var(--ink-muted)]'
            }`}
          >
            번 세금 줄이려면 몇 주?
          </div>
        </button>
      </div>

      {/* 2. Result-First Summary Card */}
      <div
        data-testid="reverse-hero-summary"
        aria-live="polite"
        className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] text-[var(--ink-muted)] tabular-num">
          <span>
            {limitMode === 'dependent_100m'
              ? '배우자·자녀 계좌 · 100만 원 기준'
              : '내 계좌 · 250만 원 기준'}
          </span>
          <button
            type="button"
            data-testid="reverse-copy-plan-btn"
            onClick={() => void handleCopyPlan()}
            className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
          >
            {copyStatus === 'copied'
              ? '복사됨'
              : copyStatus === 'shared'
                ? '공유 완료'
                : '결과 공유'}
          </button>
        </div>

        <div
          data-testid="reverse-hero-verdict"
          className="mt-2 break-keep text-[20px] font-extrabold leading-[1.32] tracking-[-0.025em] text-[var(--ink-primary)] tabular-num sm:text-[23px]"
        >
          {plan.scenario === 'profit_within_limit' &&
            (plan.recommendedWholeShares > 0 ? (
              <>
                최대{' '}
                <span data-testid="reverse-target-shares" className="text-[var(--semantic-benefit)]">
                  {plan.recommendedWholeShares.toLocaleString('ko-KR')}주
                </span>
                까지 팔면{' '}
                {limitMode === 'dependent_100m' ? '가족 공제 유지 · 세금 0원' : '양도세 0원'}
              </>
            ) : (
              <>
                1주 수익이 커서 소수점{' '}
                <span data-testid="reverse-target-shares" className="text-[var(--semantic-benefit)]">
                  {formatReverseShares(plan.recommendedFractionalShares)}주
                </span>
                까지 세금 0원
              </>
            ))}

          {plan.scenario === 'loss_offset_needed' &&
            (plan.cappedByOwnedShares && plan.ownedShares !== null ? (
              <>
                가진{' '}
                <span data-testid="reverse-target-shares" className="text-[var(--sector-cobalt)]">
                  {formatReverseShares(plan.ownedShares)}주
                </span>{' '}
                다 팔면{' '}
                {plan.estimatedTaxSavedKrw > 0 ? (
                  <>
                    세금{' '}
                    <span className="text-[var(--semantic-benefit)]">
                      {formatKrwKorean(plan.estimatedTaxSavedKrw)}
                    </span>{' '}
                    절약
                  </>
                ) : (
                  '수익 일부 줄임'
                )}
              </>
            ) : (
              <>
                최소{' '}
                {plan.recommendedWholeShares > 0 ? (
                  <span data-testid="reverse-target-shares" className="text-[var(--sector-cobalt)]">
                    {plan.recommendedWholeShares.toLocaleString('ko-KR')}주
                  </span>
                ) : (
                  <>
                    소수점{' '}
                    <span data-testid="reverse-target-shares" className="text-[var(--sector-cobalt)]">
                      {formatReverseShares(plan.recommendedFractionalShares)}주
                    </span>
                  </>
                )}{' '}
                팔면{' '}
                {plan.estimatedTaxSavedKrw > 0 ? (
                  <>
                    세금{' '}
                    <span className="text-[var(--semantic-benefit)]">
                      {formatKrwKorean(plan.estimatedTaxSavedKrw)}
                    </span>{' '}
                    절약
                  </>
                ) : (
                  '가족 공제 100만 원 기준 충족'
                )}
              </>
            ))}

          {plan.scenario === 'profit_limit_exceeded' && (
            <>올해 세금 없는 한도({targetLimitLabel})를 이미 다 썼습니다</>
          )}

          {plan.scenario === 'loss_not_needed' && (
            <>아직 세금이 안 나와 손실 종목을 팔 필요 없습니다</>
          )}

          {plan.scenario === 'flat_or_invalid' && (
            <>내 평균 매수가와 지금 주가를 다르게 입력해 주세요</>
          )}
        </div>

        {/* Supporting 3-Metric Plain-Korean Strip */}
        {(plan.scenario === 'profit_within_limit' || plan.scenario === 'loss_offset_needed') && (
          <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-3.5 text-xs sm:grid-cols-3 tabular-num">
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                {plan.scenario === 'profit_within_limit' ? '소수점으로 팔면' : '줄여야 할 수익'}
              </div>
              <div className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {plan.scenario === 'profit_within_limit'
                  ? `최대 ${formatReverseShares(plan.recommendedFractionalShares)}주${plan.cappedByOwnedShares ? ' (보유 전량)' : ''}`
                  : formatKrwKorean(plan.excessGainKrw)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                예상 매도 금액 (1주당 {plan.perSharePnlKrw >= 0 ? '+' : '−'}
                {formatKrwKorean(perShareAbsKrw)})
              </div>
              <div className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {formatKrwKorean(plan.expectedSellProceedsKrw)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                팔고 난 뒤 올해 총 수익
              </div>
              <div className="mt-0.5 font-bold text-[var(--ink-primary)]">
                {plan.projectedNetPnlKrw < 0 ? '−' : ''}
                {formatKrwKorean(Math.abs(plan.projectedNetPnlKrw))}
                <span className="ml-1.5 font-semibold text-[var(--ink-secondary)]">
                  (세금 {formatKrwKorean(plan.projectedTaxKrw)})
                </span>
              </div>
            </div>
          </div>
        )}

        {plan.scenario === 'loss_offset_needed' && (
          <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 break-keep text-[11.5px] leading-[1.6] text-[var(--ink-secondary)] tabular-num">
            팔고 바로 다시 사면 수수료·환전 비용(약 0.3% 기준)이{' '}
            <strong className="text-[var(--ink-primary)]">
              약 {formatKrwKorean(plan.estimatedRoundTripCostKrw)}
            </strong>{' '}
            듭니다.{' '}
            {plan.estimatedTaxSavedKrw > 0
              ? plan.netBenefitAfterFeeKrw > 0
                ? `비용을 빼고도 약 ${formatKrwKorean(plan.netBenefitAfterFeeKrw)} 이득입니다.`
                : '아끼는 세금과 비용 차이가 작으니 증권사 수수료를 먼저 확인하세요.'
              : '양도세보다 연말정산 가족 공제(100만 원 기준)를 지키는 구간입니다.'}
          </p>
        )}

        {plan.scenario === 'profit_limit_exceeded' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--ink-secondary)]">
            <span className="break-keep">
              여기서 수익 종목을 더 팔면 22% 세금이 붙습니다. 손실 난 종목을 같이 팔아 세금을 줄이려면 아래 버튼으로 바꿔 보세요.
            </span>
            <button
              type="button"
              data-testid="reverse-fill-loss-example-btn"
              onClick={() => handleSelectIntent('loss_offset')}
              className="shrink-0 cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
            >
              손실 난 종목 팔기로 바꾸기
            </button>
          </div>
        )}

        {plan.scenario === 'loss_not_needed' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs leading-[1.6] text-[var(--ink-secondary)] tabular-num">
            <span className="break-keep">
              세금 없는 한도({targetLimitLabel})까지{' '}
              <strong className="text-[var(--ink-primary)]">
                {formatKrwKorean(plan.remainingAllowanceKrw)}
              </strong>{' '}
              여유가 남아 있습니다.
            </span>
            <button
              type="button"
              onClick={() => handleSelectIntent('profit_cap')}
              className="shrink-0 cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
            >
              수익 난 종목 팔기로 바꾸기
            </button>
          </div>
        )}
      </div>

      {/* 3. Account Owner Selector (Plain Everyday Terms) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-bold text-[var(--ink-primary)]">누구 계좌인가요</span>
          <span className="text-[11px] text-[var(--ink-muted)]">
            연말정산에 올리는 배우자·자녀는 100만 원 기준
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="reverse-limit-basic"
            aria-pressed={limitMode === 'basic_250m'}
            onClick={() => handleSelectLimitMode('basic_250m')}
            className={`min-h-[40px] cursor-pointer rounded-[4px] border px-3 py-2 text-center text-xs transition-colors duration-150 sm:min-h-[36px] ${
              limitMode === 'basic_250m'
                ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            내 계좌 (250만 원)
          </button>
          <button
            type="button"
            data-testid="reverse-limit-dependent"
            aria-pressed={limitMode === 'dependent_100m'}
            onClick={() => handleSelectLimitMode('dependent_100m')}
            className={`min-h-[40px] cursor-pointer rounded-[4px] border px-3 py-2 text-center text-xs transition-colors duration-150 sm:min-h-[36px] ${
              limitMode === 'dependent_100m'
                ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            배우자·자녀 계좌 (100만 원)
          </button>
        </div>
      </div>

      {/* 4. Focused 3 Core Inputs: YTD Realized Money + Buy Avg + Current Price */}
      <div className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="reverse-realized-input"
              className="text-xs font-bold text-[var(--ink-primary)]"
            >
              {realizedSign === 'loss' ? '올해 이미 팔아서 잃은 돈' : '올해 이미 팔아서 번 돈'}
            </label>
            <div className="inline-flex rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
              <button
                type="button"
                data-testid="reverse-realized-gain-btn"
                aria-pressed={realizedSign === 'gain'}
                onClick={() => handleSelectRealizedSign('gain')}
                className={`min-h-[36px] cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors sm:min-h-[30px] ${
                  realizedSign === 'gain'
                    ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                이미 번 돈 (+)
              </button>
              <button
                type="button"
                data-testid="reverse-realized-loss-btn"
                aria-pressed={realizedSign === 'loss'}
                onClick={() => handleSelectRealizedSign('loss')}
                className={`min-h-[36px] cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors sm:min-h-[30px] ${
                  realizedSign === 'loss'
                    ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                이미 잃은 돈 (−)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="reverse-realized-input"
              data-testid="reverse-realized-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={realizedDraft}
              onChange={(e) => {
                const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: false });
                if (cleaned === null) return;
                onFirstInteract('input');
                setRealizedDraft(cleaned);
                const parsed = parseNumericDraft(cleaned);
                setRealizedMan(parsed === null ? 0 : Math.min(200_000, Math.round(parsed)));
              }}
              onBlur={() => {
                const committed = commitNumericDraft(realizedDraft, { min: 0, max: 200_000, fallback: 0, decimals: 0 });
                setRealizedMan(committed.value);
                setRealizedDraft(committed.text);
              }}
              className={NUMERIC_INPUT_CLASS}
            />
            <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">만 원</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {quickPresets.map((amt) => {
                const isActive = realizedSign === 'gain' && realizedMan === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handlePickQuickRealizedMan(amt)}
                    className={`min-h-[36px] cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-semibold tabular-num transition-colors sm:min-h-0 sm:px-2 sm:py-0.5 sm:text-[11px] ${
                      isActive
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {amt === 0 ? '아직 안 팜 (0원)' : `${amt.toLocaleString('ko-KR')}만`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="reverse-buy-price-input" className="text-xs font-bold text-[var(--ink-primary)]">
                내 평균 매수가 ($)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="reverse-buy-price-input"
                  data-testid="reverse-buy-price-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={buyPriceDraft}
                  onChange={(e) => handlePriceDraftChange(e.target.value, setBuyPriceDraft, setBuyPriceUsd)}
                  onBlur={() => handlePriceDraftBlur(buyPriceDraft, setBuyPriceDraft, setBuyPriceUsd)}
                  className={NUMERIC_INPUT_CLASS}
                />
                <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">달러</span>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="reverse-current-price-input" className="text-xs font-bold text-[var(--ink-primary)]">
                지금 주가 ($)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="reverse-current-price-input"
                  data-testid="reverse-current-price-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={currentPriceDraft}
                  onChange={(e) => handlePriceDraftChange(e.target.value, setCurrentPriceDraft, setCurrentPriceUsd)}
                  onBlur={() => handlePriceDraftBlur(currentPriceDraft, setCurrentPriceDraft, setCurrentPriceUsd)}
                  className={NUMERIC_INPUT_CLASS}
                />
                <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">달러</span>
              </div>
            </div>
          </div>

          {returnPct !== null && (
            <div className="text-[11.5px] text-[var(--ink-secondary)] tabular-num">
              현재 수익률{' '}
              <strong
                className={
                  returnPct > 0
                    ? 'text-[var(--semantic-pressure)]'
                    : returnPct < 0
                      ? 'text-[var(--sector-cobalt)]'
                      : 'text-[var(--ink-primary)]'
                }
              >
                {returnPct > 0 ? '+' : returnPct < 0 ? '−' : ''}
                {Math.abs(returnPct).toFixed(1)}%
              </strong>
              {perShareAbsKrw > 0 && (
                <>
                  {' '}
                  · 1주당 약 {plan.perSharePnlKrw > 0 ? '+' : '−'}
                  {formatKrwKorean(perShareAbsKrw)}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <UsStockReverseExtraSettings
        showExtraSettings={showExtraSettings}
        ownedShares={ownedShares}
        ownedSharesDraft={ownedSharesDraft}
        usdKrwRate={usdKrwRate}
        usdKrwDraft={usdKrwDraft}
        defaultFx={defaultFx}
        showDependentUpgradeHint={showDependentUpgradeHint}
        numericInputClass={NUMERIC_INPUT_CLASS}
        onToggleExtraSettings={setShowExtraSettings}
        onChangeOwnedShares={(shares, draft) => {
          setOwnedShares(shares);
          setOwnedSharesDraft(draft);
        }}
        onChangeFxDraft={onChangeFxDraft}
        onBlurFxDraft={onBlurFxDraft}
        onSelectLimitMode={handleSelectLimitMode}
        onFirstInteract={onFirstInteract}
      />
    </div>
  );
}
