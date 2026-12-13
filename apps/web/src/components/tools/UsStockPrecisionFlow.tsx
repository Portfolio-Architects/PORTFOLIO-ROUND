import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  trackToolOptionSelect,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import {
  calculatePrecisionUsStockTax,
  PRECISION_ACCOUNT_LABELS,
  type PrecisionAccountType,
  type PrecisionTaxLotInput,
  type PrecisionUsStockTaxResult,
  type ToolGrade,
} from '../../lib/tools/us-stock-tax.js';
import {
  commitNumericDraft,
  formatPlainDecimal,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';

type PrecisionLotNumericField = 'buyPrice' | 'currentPrice' | 'sellShares';

const LOT_FIELD_MAX: Record<PrecisionLotNumericField, number> = {
  buyPrice: 100_000_000,
  currentPrice: 100_000_000,
  sellShares: 10_000_000,
};

interface UsStockPrecisionFlowProps {
  usdKrwRate: number;
  usdKrwDraft: string;
  onChangeFxDraft: (rawValue: string) => void;
  onBlurFxDraft: () => void;
  lots: PrecisionTaxLotInput[];
  setLots: Dispatch<SetStateAction<PrecisionTaxLotInput[]>>;
  precisionSplit: boolean;
  setPrecisionSplit: Dispatch<SetStateAction<boolean>>;
  precisionSpouseGift: boolean;
  setPrecisionSpouseGift: Dispatch<SetStateAction<boolean>>;
  precisionResult: PrecisionUsStockTaxResult;
  spouseDependentWarningLevel: string;
  onFirstInteract: (trigger: ToolInteractTrigger) => void;
  onMarkInteracted: (nextGrade: ToolGrade) => void;
}

export function UsStockPrecisionFlow({
  usdKrwRate,
  usdKrwDraft,
  onChangeFxDraft,
  onBlurFxDraft,
  lots,
  setLots,
  precisionSplit,
  setPrecisionSplit,
  precisionSpouseGift,
  setPrecisionSpouseGift,
  precisionResult,
  spouseDependentWarningLevel,
  onFirstInteract,
  onMarkInteracted,
}: UsStockPrecisionFlowProps) {
  const [lotDrafts, setLotDrafts] = useState<Record<string, string>>({});
  const nextLotSeqRef = useRef<number>(1);

  const handleAddLot = () => {
    onFirstInteract('lot_edit');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'precision_lot',
      optionValue: 'add',
      mode: 'precision',
    });
    const seq = nextLotSeqRef.current;
    nextLotSeqRef.current += 1;
    setLots((prev) => [
      ...prev,
      {
        id: `lot-${Date.now()}-${seq}`,
        ticker: 'TSLA',
        accountType: 'self_overseas',
        buyPrice: 200,
        currentPrice: 260,
        sellShares: 30,
      },
    ]);
  };

  const handleUpdateLot = <K extends keyof PrecisionTaxLotInput>(
    id: string,
    field: K,
    value: PrecisionTaxLotInput[K],
  ) => {
    onFirstInteract('lot_edit');
    setLots((prev) => prev.map((lot) => (lot.id === id ? { ...lot, [field]: value } : lot)));
  };

  const getLotDraftValue = (
    lot: PrecisionTaxLotInput,
    field: PrecisionLotNumericField,
  ): string => lotDrafts[`${lot.id}:${field}`] ?? formatPlainDecimal(lot[field], 6);

  const handleLotNumericChange = (
    lotId: string,
    field: PrecisionLotNumericField,
    rawValue: string,
  ) => {
    const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: true });
    if (cleaned === null) return;
    const key = `${lotId}:${field}`;
    setLotDrafts((prev) => ({ ...prev, [key]: cleaned }));
    const parsed = parseNumericDraft(cleaned);
    const nextVal = parsed === null ? 0 : Math.min(LOT_FIELD_MAX[field], Math.max(0, parsed));
    handleUpdateLot(lotId, field, nextVal);
  };

  const handleLotNumericBlur = (lotId: string, field: PrecisionLotNumericField) => {
    const key = `${lotId}:${field}`;
    const draft = lotDrafts[key];
    if (draft === undefined) return;
    const committed = commitNumericDraft(draft, {
      min: 0,
      max: LOT_FIELD_MAX[field],
      fallback: 0,
      decimals: 6,
    });
    handleUpdateLot(lotId, field, committed.value);
    setLotDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleRemoveLot = (id: string) => {
    if (lots.length <= 1) return;
    setLots((prev) => (prev.length > 1 ? prev.filter((lot) => lot.id !== id) : prev));
    setLotDrafts((prev) => {
      const prefix = `${id}:`;
      let changed = false;
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k.startsWith(prefix)) {
          changed = true;
        } else {
          next[k] = v;
        }
      }
      return changed ? next : prev;
    });
  };

  return (
    <>
      <div data-testid="precision-mode-panel" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs leading-[1.55] text-[var(--ink-secondary)]">
            본인 해외, 배우자 해외, 국내 계좌를 분리 계산하며{' '}
            <strong className="text-[var(--ink-primary)]">
              본인과 배우자 계좌는 절대 교차 손익통산하지 않습니다.
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="precision-fx-input"
              className="text-xs font-semibold text-[var(--ink-secondary)]"
            >
              적용 환율
            </label>
            <input
              id="precision-fx-input"
              data-testid="precision-fx-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={usdKrwDraft}
              onChange={(e) => onChangeFxDraft(e.target.value)}
              onBlur={onBlurFxDraft}
              className="font-mono-num w-24 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1 text-right text-xs font-semibold text-[var(--ink-primary)]"
            />
            <span className="text-xs text-[var(--ink-muted)]">원</span>
          </div>
        </div>

        <div className="space-y-3">
          {lots.map((lot, index) => {
            const evalLot = precisionResult.lots[index];
            const isDomestic = lot.accountType === 'domestic_krw';
            const unitLabel = isDomestic ? '원' : 'USD';
            return (
              <div
                key={lot.id}
                data-testid="precision-lot-row"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                      계좌 구분
                    </label>
                    <select
                      aria-label="계좌 구분"
                      value={lot.accountType}
                      onChange={(e) =>
                        handleUpdateLot(
                          lot.id,
                          'accountType',
                          e.target.value as PrecisionAccountType,
                        )
                      }
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      <option value="self_overseas">본인 해외 (22%)</option>
                      <option value="spouse_overseas">배우자 해외 (22%)</option>
                      <option value="domestic_krw">국내 주식 (0%)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                      티커
                    </label>
                    <input
                      type="text"
                      value={lot.ticker}
                      onChange={(e) => handleUpdateLot(lot.id, 'ticker', e.target.value)}
                      className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs font-semibold uppercase text-[var(--ink-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:col-span-6">
                    <div>
                      <label
                        htmlFor={`${lot.id}-buy-price`}
                        className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                      >
                        매수가 ({unitLabel})
                      </label>
                      <input
                        id={`${lot.id}-buy-price`}
                        data-testid="precision-lot-buy-price"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={getLotDraftValue(lot, 'buyPrice')}
                        onChange={(e) =>
                          handleLotNumericChange(lot.id, 'buyPrice', e.target.value)
                        }
                        onBlur={() => handleLotNumericBlur(lot.id, 'buyPrice')}
                        className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${lot.id}-current-price`}
                        className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                      >
                        매도가 ({unitLabel})
                      </label>
                      <input
                        id={`${lot.id}-current-price`}
                        data-testid="precision-lot-current-price"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={getLotDraftValue(lot, 'currentPrice')}
                        onChange={(e) =>
                          handleLotNumericChange(lot.id, 'currentPrice', e.target.value)
                        }
                        onBlur={() => handleLotNumericBlur(lot.id, 'currentPrice')}
                        className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${lot.id}-sell-shares`}
                        className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                      >
                        매도 수량
                      </label>
                      <input
                        id={`${lot.id}-sell-shares`}
                        data-testid="precision-lot-sell-shares"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={getLotDraftValue(lot, 'sellShares')}
                        onChange={(e) =>
                          handleLotNumericChange(lot.id, 'sellShares', e.target.value)
                        }
                        onBlur={() => handleLotNumericBlur(lot.id, 'sellShares')}
                        className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs">
                  <span className="text-[var(--ink-secondary)]">
                    원화 손익{' '}
                    <strong
                      className="tabular-num"
                      style={{
                        color:
                          (evalLot?.pnlKrw ?? 0) > 0
                            ? 'var(--semantic-pressure)'
                            : (evalLot?.pnlKrw ?? 0) < 0
                              ? 'var(--sector-cobalt)'
                              : 'var(--ink-primary)',
                      }}
                    >
                      {(evalLot?.pnlKrw ?? 0) > 0 ? '+' : ''}
                      {formatKrwKorean(evalLot?.pnlKrw ?? 0)}
                    </strong>
                  </span>
                  {lots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLot(lot.id)}
                      className="text-[11.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                    >
                      삭제
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="add-lot-btn"
            onClick={handleAddLot}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
          >
            + 매도 종목 추가
          </button>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={precisionSplit}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPrecisionSplit(checked);
                  onFirstInteract('strategy_toggle');
                  trackToolOptionSelect({
                    toolId: 'us-stock-tax',
                    optionGroup: 'strategy_switch',
                    optionValue: 'two_year_split',
                    enabled: checked,
                    mode: 'precision',
                  });
                  const nextRes = calculatePrecisionUsStockTax({
                    lots,
                    usdKrwRate,
                    enableTwoYearSplit: checked,
                    enableSpouseGift: precisionSpouseGift,
                  });
                  onMarkInteracted(nextRes.grade);
                }}
                className="h-3.5 w-3.5 accent-[var(--brand-coral)]"
              />
              <span>2년 분할 익절</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={precisionSpouseGift}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPrecisionSpouseGift(checked);
                  onFirstInteract('strategy_toggle');
                  trackToolOptionSelect({
                    toolId: 'us-stock-tax',
                    optionGroup: 'strategy_switch',
                    optionValue: 'spouse_gift',
                    enabled: checked,
                    mode: 'precision',
                  });
                  const nextRes = calculatePrecisionUsStockTax({
                    lots,
                    usdKrwRate,
                    enableTwoYearSplit: precisionSplit,
                    enableSpouseGift: checked,
                  });
                  onMarkInteracted(nextRes.grade);
                }}
                className="h-3.5 w-3.5 accent-[var(--brand-coral)]"
              />
              <span>본인 수익분 배우자 증여 (1년 보유)</span>
            </label>
          </div>
        </div>

        {/* Per-account isolated tax breakdown */}
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <h3 className="mb-2.5 text-xs font-bold text-[var(--ink-primary)]">
            계좌별 분리 정산 결과
          </h3>
          <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
            {[
              precisionResult.selfSummary,
              precisionResult.spouseSummary,
              precisionResult.domesticSummary,
            ].map((acc) => (
              <div
                key={acc.accountType}
                data-testid={`precision-summary-${acc.accountType}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[var(--ink-primary)]">
                    {PRECISION_ACCOUNT_LABELS[acc.accountType]}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)] tabular-num">
                    수익 {formatKrwKorean(acc.positiveGainKrw)} · 손실 상계{' '}
                    {formatKrwKorean(acc.harvestedLossKrw)}
                  </div>
                  {acc.accountType === 'spouse_overseas' &&
                    spouseDependentWarningLevel !== 'none' && (
                      <div
                        data-testid="precision-spouse-dependent-note"
                        className="mt-1 break-keep text-[11px] font-medium text-[var(--semantic-pressure)] tabular-num"
                      >
                        수익 100만 원 초과 · 연말정산 배우자 공제에서 빠질 수 있음
                      </div>
                    )}
                </div>
                <div className="text-right tabular-num">
                  <div className="font-bold text-[var(--ink-primary)]">
                    세금 {formatKrwKorean(acc.finalTaxKrw)}
                  </div>
                  {acc.taxSavedKrw > 0 && (
                    <div className="text-[11px] font-semibold text-[var(--semantic-benefit)]">
                      {formatKrwKorean(acc.taxSavedKrw)} 절감
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Before -> After Tax Summary Strip (Precision mode) */}
      <div className="border-t border-[var(--border-hairline)] pt-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
            예상 세금 요약
          </h2>
          <span
            data-testid="tax-rule-basis"
            className="tabular-num text-[11.5px] font-medium text-[var(--ink-secondary)]"
          >
            연 250만 원 공제 후 22% 적용
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
            <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
              전략 미적용 시 예상 세금
            </div>
            <div
              data-testid="us-tax-naive"
              className="mt-1 text-[17px] font-extrabold text-[var(--ink-secondary)] tabular-num"
            >
              {formatKrwKorean(precisionResult.naiveTaxKrw)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
            <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
              {precisionResult.requiresOneYearHold
                ? '최종 예상 세금 (1년 보유 포함)'
                : '최종 예상 양도세'}
            </div>
            <div
              data-testid="us-tax-final"
              className="mt-1 text-[17px] font-extrabold text-[var(--ink-primary)] tabular-num"
            >
              {formatKrwKorean(precisionResult.finalOptimizedTaxKrw)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
            <div className="text-[11.5px] font-semibold text-[var(--semantic-benefit)]">
              총 절세 방어 금액
            </div>
            <div
              data-testid="us-tax-saved"
              className="mt-1 text-[17px] font-extrabold text-[var(--semantic-benefit)] tabular-num"
            >
              {formatKrwKorean(precisionResult.taxSavedKrw)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
