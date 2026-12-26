export type YearEndDeadlineId = 'us-stock-tax' | 'tax-saving-accounts';
export type YearEndDeadlineTarget = YearEndDeadlineId | 'hub';

export interface YearEndDeadlineItem {
  id: YearEndDeadlineId;
  href: '/tools/us-stock-tax' | '/tools/tax-saving-accounts';
  cutoffIso: string;
  daysRemaining: number;
  isDDay: boolean;
  isUrgent: boolean;
  dDayLabel: string;
  title: string;
  hubLabel: string;
  cutoffText: string;
  hubCutoffText: string;
  note: string;
  summaryLine: string;
}

export interface YearEndDeadlineState {
  target: YearEndDeadlineTarget;
  headingLabel: string;
  items: readonly YearEndDeadlineItem[];
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 2026 US stock capital gains sell cutoff (KST, UTC+9).
 * Regular session close for T+1 settlement inside 2026: 2026-12-30 06:00:00 KST.
 * Active strictly before this instant; hidden at and after 2026-12-30 06:00:00 KST.
 */
export const US_STOCK_TAX_CUTOFF_ISO = '2026-12-30T06:00:00+09:00';
const US_STOCK_TAX_EXPIRE_MS = Date.parse(US_STOCK_TAX_CUTOFF_ISO);

/**
 * 2026 Pension / IRP / ISA deposit cutoff (KST, UTC+9).
 * Active strictly through 2026-12-31 23:59:59 KST; hidden starting 2027-01-01 00:00:00 KST.
 */
export const TAX_SAVING_ACCOUNTS_CUTOFF_ISO = '2026-12-31T23:59:59+09:00';
export const TAX_SAVING_ACCOUNTS_EXPIRE_ISO = '2027-01-01T00:00:00+09:00';
const TAX_SAVING_ACCOUNTS_CUTOFF_MS = Date.parse(TAX_SAVING_ACCOUNTS_CUTOFF_ISO);
const TAX_SAVING_ACCOUNTS_EXPIRE_MS = Date.parse(TAX_SAVING_ACCOUNTS_EXPIRE_ISO);

function getKstDayIndex(epochMs: number): number {
  return Math.floor((epochMs + KST_OFFSET_MS) / DAY_MS);
}

const US_STOCK_TAX_CUTOFF_DAY_INDEX = getKstDayIndex(US_STOCK_TAX_EXPIRE_MS);
const TAX_SAVING_ACCOUNTS_CUTOFF_DAY_INDEX = getKstDayIndex(TAX_SAVING_ACCOUNTS_CUTOFF_MS);

function formatDDayLabel(daysRemaining: number): string {
  return daysRemaining <= 0 ? 'D-Day' : `D-${daysRemaining}`;
}

function resolveNowMs(now: Date): number | null {
  if (!(now instanceof Date)) return null;
  const epochMs = now.getTime();
  return Number.isFinite(epochMs) ? epochMs : null;
}

export function getYearEndDeadlineItem(
  id: YearEndDeadlineId,
  now: Date = new Date(),
): YearEndDeadlineItem | null {
  const nowMs = resolveNowMs(now);
  if (nowMs === null) return null;

  const nowDayIndex = getKstDayIndex(nowMs);

  if (id === 'us-stock-tax') {
    if (nowMs >= US_STOCK_TAX_EXPIRE_MS) return null;

    const daysRemaining = Math.max(0, US_STOCK_TAX_CUTOFF_DAY_INDEX - nowDayIndex);
    const isDDay = daysRemaining === 0;
    const dDayLabel = formatDDayLabel(daysRemaining);
    const title = '2026 양도세 매도 마감';
    const cutoffText = isDDay ? '오늘 오전 6시 마감' : '12월 30일 오전 6시 정규장 기준';
    const hubCutoffText = isDDay ? '오늘 오전 6시 마감' : '12월 30일 오전 6시 정규장';

    return {
      id: 'us-stock-tax',
      href: '/tools/us-stock-tax',
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      daysRemaining,
      isDDay,
      isUrgent: daysRemaining <= 1,
      dDayLabel,
      title,
      hubLabel: '미국주식 양도세 매도',
      cutoffText,
      hubCutoffText,
      note: '체결 후 1영업일(T+1) 결제 기준이며 애프터마켓과 증권사별 마감 시각은 별도 공지를 확인하세요.',
      summaryLine: `${title} ${dDayLabel}, ${cutoffText}`,
    };
  }

  if (nowMs >= TAX_SAVING_ACCOUNTS_EXPIRE_MS) return null;

  const daysRemaining = Math.max(0, TAX_SAVING_ACCOUNTS_CUTOFF_DAY_INDEX - nowDayIndex);
  const isDDay = daysRemaining === 0;
  const dDayLabel = formatDDayLabel(daysRemaining);
  const title = '2026 연금저축 IRP ISA 납입 마감';
  const cutoffText = isDDay ? '오늘 12월 31일 마감' : '12월 31일 입금 기준';
  const hubCutoffText = isDDay ? '오늘 마감' : '12월 31일 입금';

  return {
    id: 'tax-saving-accounts',
    href: '/tools/tax-saving-accounts',
    cutoffIso: TAX_SAVING_ACCOUNTS_CUTOFF_ISO,
    daysRemaining,
    isDDay,
    isUrgent: daysRemaining <= 1,
    dDayLabel,
    title,
    hubLabel: '연금저축 IRP ISA 납입',
    cutoffText,
    hubCutoffText,
    note: '금융사별 당일 입금과 이체 마감 시각은 다를 수 있어 여유 있게 확인하세요.',
    summaryLine: `${title} ${dDayLabel}, ${cutoffText}`,
  };
}

export function getYearEndDeadlineState(
  target: YearEndDeadlineTarget,
  now: Date = new Date(),
): YearEndDeadlineState | null {
  if (target === 'hub') {
    const items: YearEndDeadlineItem[] = [];
    const usStockTax = getYearEndDeadlineItem('us-stock-tax', now);
    const taxSavingAccounts = getYearEndDeadlineItem('tax-saving-accounts', now);
    if (usStockTax) items.push(usStockTax);
    if (taxSavingAccounts) items.push(taxSavingAccounts);
    if (items.length === 0) return null;

    return {
      target: 'hub',
      headingLabel: '2026 연말 절세 마감',
      items,
    };
  }

  const item = getYearEndDeadlineItem(target, now);
  if (!item) return null;

  return {
    target,
    headingLabel: item.title,
    items: [item],
  };
}
