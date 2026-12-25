import {
  trackToolOptionSelect,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import {
  commitNumericDraft,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import {
  formatReverseShares,
  type ReverseLimitMode,
} from '../../lib/tools/us-stock-tax-reverse.js';

export interface UsStockReverseExtraSettingsProps {
  showExtraSettings: boolean;
  ownedShares: number | null;
  ownedSharesDraft: string;
  usdKrwRate: number;
  usdKrwDraft: string;
  defaultFx: number;
  showDependentUpgradeHint: boolean;
  numericInputClass: string;
  onToggleExtraSettings: (nextOpen: boolean) => void;
  onChangeOwnedShares: (shares: number | null, draft: string) => void;
  onChangeFxDraft: (raw: string) => void;
  onBlurFxDraft: () => void;
  onSelectLimitMode: (mode: ReverseLimitMode) => void;
  onFirstInteract: (trigger: ToolInteractTrigger) => void;
}

export function UsStockReverseExtraSettings({
  showExtraSettings,
  ownedShares,
  ownedSharesDraft,
  usdKrwRate,
  usdKrwDraft,
  defaultFx,
  showDependentUpgradeHint,
  numericInputClass,
  onToggleExtraSettings,
  onChangeOwnedShares,
  onChangeFxDraft,
  onBlurFxDraft,
  onSelectLimitMode,
  onFirstInteract,
}: UsStockReverseExtraSettingsProps) {
  return (
    <>
      {/* 5. Collapsible Optional Settings (Owned Shares + FX Rate) */}
      <div className="border-t border-[var(--border-hairline)] pt-3.5">
        <button
          type="button"
          data-testid="reverse-toggle-extra-btn"
          aria-expanded={showExtraSettings}
          onClick={() => {
            const nextOpen = !showExtraSettings;
            onToggleExtraSettings(nextOpen);
            if (nextOpen) {
              onFirstInteract('advanced_toggle');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'reverse_extra',
                optionValue: 'open',
                mode: 'reverse',
              });
            }
          }}
          className="flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 py-1 text-left sm:min-h-[32px]"
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="shrink-0 text-xs font-bold text-[var(--ink-primary)]">
              보유 수량 · 환율
            </span>
            <span className="truncate text-[11.5px] text-[var(--ink-muted)] tabular-num">
              {ownedShares !== null ? `${formatReverseShares(ownedShares)}주 보유` : '수량 제한 없음'}{' '}
              · 환율 {usdKrwRate.toLocaleString('ko-KR')}원
            </span>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[var(--accent-ink)]">
            {showExtraSettings ? '접기' : '변경'}
          </span>
        </button>

        {showExtraSettings && (
          <div
            data-testid="reverse-extra-panel"
            className="mt-3.5 grid grid-cols-1 gap-3.5 border-t border-[var(--border-hairline)] pt-3.5 sm:grid-cols-2"
          >
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="reverse-owned-shares-input"
                  className="text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  내 보유 수량 (선택)
                </label>
                <span className="text-[11px] text-[var(--ink-muted)]">비우면 제한 없음</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="reverse-owned-shares-input"
                  data-testid="reverse-owned-shares-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="50"
                  value={ownedSharesDraft}
                  onChange={(e) => {
                    const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                    if (cleaned === null) return;
                    onFirstInteract('input');
                    if (!cleaned.trim()) {
                      onChangeOwnedShares(null, cleaned);
                      return;
                    }
                    const parsed = parseNumericDraft(cleaned);
                    onChangeOwnedShares(
                      parsed !== null && parsed > 0 ? Math.min(10_000_000, parsed) : null,
                      cleaned,
                    );
                  }}
                  onBlur={() => {
                    if (!ownedSharesDraft.trim()) {
                      onChangeOwnedShares(null, '');
                      return;
                    }
                    const committed = commitNumericDraft(ownedSharesDraft, {
                      min: 0,
                      max: 10_000_000,
                      fallback: 0,
                      decimals: 4,
                    });
                    if (committed.value <= 0) {
                      onChangeOwnedShares(null, '');
                    } else {
                      onChangeOwnedShares(committed.value, committed.text);
                    }
                  }}
                  className={numericInputClass}
                />
                <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">주</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="reverse-fx-input"
                  className="text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  적용 환율
                </label>
                <span className="text-[11px] text-[var(--ink-muted)] tabular-num">
                  기준 {defaultFx.toLocaleString('ko-KR')}원
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="reverse-fx-input"
                  data-testid="reverse-fx-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={usdKrwDraft}
                  onChange={(e) => {
                    onFirstInteract('input');
                    onChangeFxDraft(e.target.value);
                  }}
                  onBlur={onBlurFxDraft}
                  className={numericInputClass}
                />
                <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">원</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 6. Hairline Dependent Deduction Warning when using 250만 limit */}
      {showDependentUpgradeHint && (
        <div
          data-testid="reverse-dependent-warning"
          className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs leading-[1.6] text-[var(--ink-secondary)]"
        >
          <p className="break-keep">
            <strong className="text-[var(--semantic-pressure)]">배우자·자녀 계좌 주의</strong> ·
            수익이 <span className="tabular-num">100</span>만 원을 넘으면 양도세는{' '}
            <span className="tabular-num">0</span>원이지만 연말정산 부양가족 공제에서 빠집니다.
          </p>
          <button
            type="button"
            data-testid="reverse-switch-dependent-btn"
            onClick={() => onSelectLimitMode('dependent_100m')}
            className="shrink-0 cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
          >
            100만 원 기준으로 바꾸기
          </button>
        </div>
      )}
    </>
  );
}
