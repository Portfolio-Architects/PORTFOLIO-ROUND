export type YearEndDeadlineId =
  | 'us-stock-tax'
  | 'tax-saving-accounts'
  | 'dependent-1m-check'
  | 'dividend-tax';
export type YearEndDeadlineTarget = YearEndDeadlineId | 'hub';

export interface YearEndDeadlineItem {
  id: YearEndDeadlineId;
  href:
    | '/tools/us-stock-tax'
    | '/tools/tax-saving-accounts'
    | '/tools/dependent-1m-check'
    | '/tools/dividend-tax';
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
 * Active strictly through 2026-12-31 23:59:59 KST; at 2027-01-01 00:00:00 KST
 * switches automatically into the Jan-2027 fresh contribution limit window.
 */
export const TAX_SAVING_ACCOUNTS_CUTOFF_ISO = '2026-12-31T23:59:59+09:00';
export const TAX_SAVING_ACCOUNTS_EXPIRE_ISO = '2027-01-01T00:00:00+09:00';
const TAX_SAVING_ACCOUNTS_CUTOFF_MS = Date.parse(TAX_SAVING_ACCOUNTS_CUTOFF_ISO);
const TAX_SAVING_ACCOUNTS_EXPIRE_MS = Date.parse(TAX_SAVING_ACCOUNTS_EXPIRE_ISO);

/**
 * Jan-2027 post-year-end seasonal schedule (KST, UTC+9).
 * Active from 2027-01-01 00:00:00 KST through 2027-01-31 23:59:59 KST;
 * auto-hides cleanly starting 2027-02-01 00:00:00 KST.
 */
export const JAN_2027_SCHEDULE_START_ISO = '2027-01-01T00:00:00+09:00';
export const TAX_SAVING_ACCOUNTS_2027_CUTOFF_ISO = '2027-01-31T23:59:59+09:00';
export const TAX_SAVING_ACCOUNTS_2027_EXPIRE_ISO = '2027-02-01T00:00:00+09:00';
const JAN_2027_SCHEDULE_START_MS = Date.parse(JAN_2027_SCHEDULE_START_ISO);
const TAX_SAVING_ACCOUNTS_2027_CUTOFF_MS = Date.parse(TAX_SAVING_ACCOUNTS_2027_CUTOFF_ISO);
const TAX_SAVING_ACCOUNTS_2027_EXPIRE_MS = Date.parse(TAX_SAVING_ACCOUNTS_2027_EXPIRE_ISO);

/**
 * 2026 financial income 20M KRW payment cutoff (KST, UTC+9).
 * Active strictly through 2026-12-31 23:59:59 KST; hidden starting 2027-01-01 00:00:00 KST.
 */
export const DIVIDEND_TAX_CUTOFF_ISO = '2026-12-31T23:59:59+09:00';
export const DIVIDEND_TAX_EXPIRE_ISO = '2027-01-01T00:00:00+09:00';
const DIVIDEND_TAX_CUTOFF_MS = Date.parse(DIVIDEND_TAX_CUTOFF_ISO);
const DIVIDEND_TAX_EXPIRE_MS = Date.parse(DIVIDEND_TAX_EXPIRE_ISO);

/**
 * 2026 attribution year-end tax settlement dependent 1M KRW checkpoints (KST, UTC+9).
 * - Phase 1 (< 2026-12-30 06:00 KST): 2026 year-end 1M KRW cutoff
 * - Phase 2 (2026-12-30 06:00 KST ~ 2027-01-15 23:59:59 KST): Jan 15 NTS simplified data launch
 * - Phase 3 (2027-01-16 00:00 KST ~ 2027-01-31 23:59:59 KST): pre-submission deduction check
 * - Hidden at and after 2027-02-01 00:00:00 KST.
 */
export const DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO = '2027-01-15T23:59:59+09:00';
export const DEPENDENT_1M_SIMPLIFICATION_EXPIRE_ISO = '2027-01-16T00:00:00+09:00';
export const DEPENDENT_1M_FILING_CUTOFF_ISO = '2027-01-31T23:59:59+09:00';
export const DEPENDENT_1M_EXPIRE_ISO = '2027-02-01T00:00:00+09:00';
const DEPENDENT_1M_SIMPLIFICATION_CUTOFF_MS = Date.parse(DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO);
const DEPENDENT_1M_SIMPLIFICATION_EXPIRE_MS = Date.parse(DEPENDENT_1M_SIMPLIFICATION_EXPIRE_ISO);
const DEPENDENT_1M_FILING_CUTOFF_MS = Date.parse(DEPENDENT_1M_FILING_CUTOFF_ISO);
const DEPENDENT_1M_EXPIRE_MS = Date.parse(DEPENDENT_1M_EXPIRE_ISO);

function getKstDayIndex(epochMs: number): number {
  return Math.floor((epochMs + KST_OFFSET_MS) / DAY_MS);
}

const US_STOCK_TAX_CUTOFF_DAY_INDEX = getKstDayIndex(US_STOCK_TAX_EXPIRE_MS);
const TAX_SAVING_ACCOUNTS_CUTOFF_DAY_INDEX = getKstDayIndex(TAX_SAVING_ACCOUNTS_CUTOFF_MS);
const TAX_SAVING_ACCOUNTS_2027_CUTOFF_DAY_INDEX = getKstDayIndex(
  TAX_SAVING_ACCOUNTS_2027_CUTOFF_MS,
);
const DIVIDEND_TAX_CUTOFF_DAY_INDEX = getKstDayIndex(DIVIDEND_TAX_CUTOFF_MS);
const DEPENDENT_1M_SIMPLIFICATION_CUTOFF_DAY_INDEX = getKstDayIndex(
  DEPENDENT_1M_SIMPLIFICATION_CUTOFF_MS,
);
const DEPENDENT_1M_FILING_CUTOFF_DAY_INDEX = getKstDayIndex(DEPENDENT_1M_FILING_CUTOFF_MS);

const ASCII_DDAY_LABEL_RE = /^D-(?:\d+|Day)$/;

/**
 * Returns true strictly for ASCII countdown badges (`D-4`, `D-Day`) that may use `font-mono-num`.
 * Hangul seasonal badges (e.g. `1월 시작`) must render with `tabular-num` instead of monospace.
 */
export function isAsciiDDayLabel(label: string): boolean {
  return ASCII_DDAY_LABEL_RE.test(label);
}

function formatDDayLabel(daysRemaining: number): string {
  return daysRemaining <= 0 ? 'D-Day' : `D-${daysRemaining}`;
}

function resolveNowMs(now: Date): number | null {
  if (!(now instanceof Date)) return null;
  const epochMs = now.getTime();
  return Number.isFinite(epochMs) ? epochMs : null;
}

function buildDeadlineItem(params: {
  id: YearEndDeadlineId;
  href: YearEndDeadlineItem['href'];
  cutoffIso: string;
  cutoffDayIndex: number;
  nowDayIndex: number;
  title: string;
  hubLabel: string;
  cutoffText: string;
  hubCutoffText: string;
  note: string;
}): YearEndDeadlineItem {
  const daysRemaining = Math.max(0, params.cutoffDayIndex - params.nowDayIndex);
  const isDDay = daysRemaining === 0;
  const dDayLabel = formatDDayLabel(daysRemaining);

  return {
    id: params.id,
    href: params.href,
    cutoffIso: params.cutoffIso,
    daysRemaining,
    isDDay,
    isUrgent: daysRemaining <= 1,
    dDayLabel,
    title: params.title,
    hubLabel: params.hubLabel,
    cutoffText: params.cutoffText,
    hubCutoffText: params.hubCutoffText,
    note: params.note,
    summaryLine: `${params.title} ${dDayLabel}, ${params.cutoffText}`,
  };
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
    const isDDay = US_STOCK_TAX_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

    return buildDeadlineItem({
      id: 'us-stock-tax',
      href: '/tools/us-stock-tax',
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      cutoffDayIndex: US_STOCK_TAX_CUTOFF_DAY_INDEX,
      nowDayIndex,
      title: '2026 양도세 매도 마감',
      hubLabel: '미국주식 양도세 매도',
      cutoffText: isDDay ? '오늘 오전 6시 마감' : '12월 30일 오전 6시 정규장 기준',
      hubCutoffText: isDDay ? '오늘 오전 6시 마감' : '12월 30일 오전 6시 정규장',
      note: '체결 후 1영업일(T+1) 결제 기준이며 애프터마켓과 증권사별 마감 시각은 별도 공지를 확인하세요.',
    });
  }

  if (id === 'tax-saving-accounts') {
    if (nowMs < TAX_SAVING_ACCOUNTS_EXPIRE_MS) {
      const isDDay = TAX_SAVING_ACCOUNTS_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

      return buildDeadlineItem({
        id: 'tax-saving-accounts',
        href: '/tools/tax-saving-accounts',
        cutoffIso: TAX_SAVING_ACCOUNTS_CUTOFF_ISO,
        cutoffDayIndex: TAX_SAVING_ACCOUNTS_CUTOFF_DAY_INDEX,
        nowDayIndex,
        title: '2026 연금저축 IRP ISA 납입 마감',
        hubLabel: '연금저축 IRP ISA 납입',
        cutoffText: isDDay ? '오늘 12월 31일 마감' : '12월 31일 입금 기준',
        hubCutoffText: isDDay ? '오늘 마감' : '12월 31일 입금',
        note: '금융사별 당일 입금과 이체 마감 시각은 다를 수 있어 여유 있게 확인하세요.',
      });
    }

    if (nowMs >= TAX_SAVING_ACCOUNTS_2027_EXPIRE_MS) return null;

    const daysRemaining = Math.max(0, TAX_SAVING_ACCOUNTS_2027_CUTOFF_DAY_INDEX - nowDayIndex);
    const title = '2027 연금저축 IRP ISA 한도 시작';
    const cutoffText = '연금 900만과 ISA 2,000만 새 납입 한도';

    return {
      id: 'tax-saving-accounts',
      href: '/tools/tax-saving-accounts',
      cutoffIso: TAX_SAVING_ACCOUNTS_2027_CUTOFF_ISO,
      daysRemaining,
      isDDay: false,
      isUrgent: false,
      dDayLabel: '1월 시작',
      title,
      hubLabel: '연금저축 IRP ISA 한도',
      cutoffText,
      hubCutoffText: '새 납입 한도 시작',
      note: '연금저축과 IRP 세액공제 연 900만 원과 중개형 ISA 연 2,000만 원 한도가 새해부터 다시 열립니다.',
      summaryLine: `${title}, ${cutoffText}`,
    };
  }

  if (id === 'dividend-tax') {
    if (nowMs >= DIVIDEND_TAX_EXPIRE_MS) return null;
    const isDDay = DIVIDEND_TAX_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

    return buildDeadlineItem({
      id: 'dividend-tax',
      href: '/tools/dividend-tax',
      cutoffIso: DIVIDEND_TAX_CUTOFF_ISO,
      cutoffDayIndex: DIVIDEND_TAX_CUTOFF_DAY_INDEX,
      nowDayIndex,
      title: '2026 금융소득 2,000만 원 기준 마감',
      hubLabel: '금융소득 2,000만 원 마감',
      cutoffText: isDDay ? '오늘 12월 31일 지급 마감' : '12월 31일 배당과 이자 지급 기준',
      hubCutoffText: isDDay ? '오늘 마감' : '12월 31일 지급 기준',
      note: '배당과 이자는 실제 지급일 기준으로 귀속 연도가 정해지며 금융사별 지급 명세를 함께 확인하세요.',
    });
  }

  if (nowMs >= DEPENDENT_1M_EXPIRE_MS) return null;

  if (nowMs < US_STOCK_TAX_EXPIRE_MS) {
    const isDDay = US_STOCK_TAX_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

    return buildDeadlineItem({
      id: 'dependent-1m-check',
      href: '/tools/dependent-1m-check',
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      cutoffDayIndex: US_STOCK_TAX_CUTOFF_DAY_INDEX,
      nowDayIndex,
      title: '2026 부양가족 100만 원 기준',
      hubLabel: '부양가족 100만 원 기준',
      cutoffText: isDDay ? '오늘 오전 6시 해외주식 매도 마감' : '12월 30일 오전 6시 정규장 기준',
      hubCutoffText: isDDay ? '오늘 오전 6시 마감' : '12월 30일 오전 6시 기준',
      note: '연간 소득금액 100만 원을 넘으면 기본공제가 빠지므로 연말 매도와 배당 합산을 미리 확인하세요.',
    });
  }

  if (nowMs < DEPENDENT_1M_SIMPLIFICATION_EXPIRE_MS) {
    const isDDay = DEPENDENT_1M_SIMPLIFICATION_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

    return buildDeadlineItem({
      id: 'dependent-1m-check',
      href: '/tools/dependent-1m-check',
      cutoffIso: DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO,
      cutoffDayIndex: DEPENDENT_1M_SIMPLIFICATION_CUTOFF_DAY_INDEX,
      nowDayIndex,
      title: '1월 15일 연말정산 간소화',
      hubLabel: '1월 15일 연말정산 간소화',
      cutoffText: isDDay ? '오늘 간소화 자료 개통' : '홈택스 개통 전 100만 원 점검',
      hubCutoffText: isDDay ? '오늘 개통' : '1월 15일 개통',
      note: '부양가족 소득금액 100만 원 초과 여부는 간소화 자료가 자동으로 걸러주지 않아 제출 전 직접 확인해야 합니다.',
    });
  }

  const isDDay = DEPENDENT_1M_FILING_CUTOFF_DAY_INDEX - nowDayIndex <= 0;

  return buildDeadlineItem({
    id: 'dependent-1m-check',
    href: '/tools/dependent-1m-check',
    cutoffIso: DEPENDENT_1M_FILING_CUTOFF_ISO,
    cutoffDayIndex: DEPENDENT_1M_FILING_CUTOFF_DAY_INDEX,
    nowDayIndex,
    title: '연말정산 제출 전 공제 점검',
    hubLabel: '연말정산 제출 전 공제 점검',
    cutoffText: isDDay ? '오늘 1월 마감 전 최종 확인' : '1월 31일 제출 전 100만 원 확인',
    hubCutoffText: isDDay ? '오늘 마감' : '1월 31일 마감',
    note: '회사별 서류 제출 마감일은 다를 수 있어 부양가족 제외 여부와 의료비 예외 공제를 미리 확인하세요.',
  });
}

export function getYearEndDeadlineState(
  target: YearEndDeadlineTarget,
  now: Date = new Date(),
): YearEndDeadlineState | null {
  if (target === 'hub') {
    const nowMs = resolveNowMs(now);
    if (nowMs === null) return null;

    const items: YearEndDeadlineItem[] = [];
    if (nowMs < JAN_2027_SCHEDULE_START_MS) {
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

    const dependent1m = getYearEndDeadlineItem('dependent-1m-check', now);
    const taxSavingAccounts = getYearEndDeadlineItem('tax-saving-accounts', now);
    if (dependent1m) items.push(dependent1m);
    if (taxSavingAccounts) items.push(taxSavingAccounts);
    if (items.length === 0) return null;

    return {
      target: 'hub',
      headingLabel: '2027년 1월 연말정산과 절세 체크',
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
