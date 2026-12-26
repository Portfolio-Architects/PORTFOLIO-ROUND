import type { BridgeBlogDraft, RoadmapPrimaryHub, StockCafeTopicPack } from './types.js';

export type OutreachRotationSlot = 1 | 2 | 3;

interface RotationTopicSpec {
  readonly idSuffix: string;
  readonly slug: string;
  readonly hubPath: RoadmapPrimaryHub;
  readonly targetPath: string;
  readonly presetQuery: string;
  readonly campaignSlug: string;
  readonly topicLabel: string;
  readonly asOfDate: string;
  readonly blogOfficialSource: string;
  readonly cafeOfficialSource: string;
  readonly blogTitle: string;
  readonly targetKeywords: readonly string[];
  readonly ctaLabel: string;
  readonly ctaLinkText: string;
  readonly blogIntro: string;
  readonly blogTableHeading: string;
  readonly summaryTable: string;
  readonly blogSecondHeading: string;
  readonly blogSecondBody: string;
  readonly blogSourceFooter: string;
  readonly trackATitle: string;
  readonly trackAQuestions: readonly string[];
  readonly trackAPresetSummary: string;
  readonly trackAIntro: string;
  readonly trackAFormulaHeading: string;
  readonly trackABullets: string;
  readonly trackALinkPrefix: string;
  readonly trackBTitle: string;
  readonly trackBQuestions: readonly string[];
  readonly trackBSearchKeywords: readonly string[];
  readonly trackBIntro: string;
  readonly trackBFormulaHeading: string;
  readonly trackBBullets: string;
  readonly trackBClosing: string;
}

export function buildOutreachUtmUrl(
  baseUrl: string,
  targetPath: string,
  presetQuery: string,
  source: 'bridge_blog' | 'stock_cafe' | 'threads',
  weekCode: string,
  campaignSlug: string,
): string {
  const params = new URLSearchParams(presetQuery);
  params.set('utm_source', source);
  params.set('utm_medium', source === 'threads' ? 'social' : 'post');
  params.set('utm_campaign', `${weekCode}_${campaignSlug}`);
  return `${baseUrl}${targetPath}?${params.toString()}`;
}

export function resolveOutreachRotationSlot(weekNumber: number): OutreachRotationSlot {
  const normalized = Number.isFinite(weekNumber) ? Math.max(1, Math.round(weekNumber)) : 1;
  return (((normalized - 1) % 3) + 1) as OutreachRotationSlot;
}

function toBridgeBlogDrafts(specs: readonly RotationTopicSpec[], baseUrl: string, weekCode: string): readonly BridgeBlogDraft[] {
  return specs.map((spec, idx) => {
    const utmUrl = buildOutreachUtmUrl(baseUrl, spec.targetPath, spec.presetQuery, 'bridge_blog', weekCode, spec.campaignSlug);
    return {
      id: `blog-${String(idx + 1).padStart(2, '0')}-${spec.idSuffix}`,
      slug: spec.slug,
      hubPath: spec.hubPath,
      title: spec.blogTitle,
      targetKeywords: spec.targetKeywords,
      asOfDate: spec.asOfDate,
      officialSource: spec.blogOfficialSource,
      utmUrl,
      ctaLabel: spec.ctaLabel,
      bodyMarkdown: [
        spec.blogIntro,
        '',
        `## ${spec.blogTableHeading}`,
        '',
        spec.summaryTable,
        '',
        `## ${spec.blogSecondHeading}`,
        '',
        spec.blogSecondBody,
        '',
        `- [${spec.ctaLabel} (${spec.ctaLinkText})](${utmUrl})`,
        `- ${spec.blogSourceFooter}`,
      ].join('\n'),
    };
  });
}

function toStockCafePacks(specs: readonly RotationTopicSpec[], baseUrl: string, weekCode: string): readonly StockCafeTopicPack[] {
  return specs.map((spec, idx) => {
    const utmUrl = buildOutreachUtmUrl(baseUrl, spec.targetPath, spec.presetQuery, 'stock_cafe', weekCode, spec.campaignSlug);
    return {
      id: `cafe-${String(idx + 1).padStart(2, '0')}-${spec.idSuffix}`,
      slug: spec.slug,
      topicLabel: spec.topicLabel,
      hubPath: spec.hubPath,
      asOfDate: spec.asOfDate,
      officialSource: spec.cafeOfficialSource,
      trackALinkAllowed: {
        title: spec.trackATitle,
        targetQuestions: spec.trackAQuestions,
        presetSummary: spec.trackAPresetSummary,
        utmUrl,
        bodyMarkdown: [spec.trackAIntro, '', spec.summaryTable, '', `### ${spec.trackAFormulaHeading}`, spec.trackABullets, '', `${spec.trackALinkPrefix} ${utmUrl}`].join('\n'),
      },
      trackBNoLink: {
        title: spec.trackBTitle,
        targetQuestions: spec.trackBQuestions,
        searchKeywords: spec.trackBSearchKeywords,
        bodyMarkdown: [spec.trackBIntro, '', spec.summaryTable, '', `### ${spec.trackBFormulaHeading}`, spec.trackBBullets, '', spec.trackBClosing].join('\n'),
      },
    };
  });
}

const WEEK2_SPECS: readonly RotationTopicSpec[] = [
  {
    idSuffix: 'us-stock-tax-250m',
    slug: 'us-stock-tax-250m',
    hubPath: '/tools/us-stock-tax',
    targetPath: '/tools/us-stock-tax',
    presetQuery: 'mode=reverse&limit=basic_250m&intent=profit_cap&realized=0',
    campaignSlug: 'us_stock_tax_250m',
    topicLabel: '해외주식 양도소득세 250만 원 공제와 손익통산 연말 매도 마감',
    asOfDate: '2026-12-26',
    blogOfficialSource: '국세청 및 소득세법 제118조의2 (https://www.nts.go.kr/)',
    cafeOfficialSource: '국세청·소득세법 제118조의2 (2026-12-26 확인)',
    blogTitle: '2026 해외주식 양도소득세 250만 원 공제와 연말 매도 마감 기준',
    targetKeywords: ['해외주식 양도소득세 250만원', '미국주식 연말 매도 마감일', '해외주식 손익통산'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '해외주식 양도소득세 250만 원 역산 계산기',
    blogIntro: '미국 주식을 팔아 수익을 확정하면 연간 순매매차익에서 **250만 원 기본공제**를 뺀 금액에 **22% 세율**이 붙는다. 과세 연도는 주문일이 아니라 실제 매도 대금이 계좌에 입금 처리되는 1영업일(T+1 결제) 기준이며, 12월 31일 한국 증시 휴장이 겹쳐 2026년 귀속 물량은 한국시간 **12월 30일 오전**까지 매도를 마쳐야 한다.',
    blogTableHeading: '2026년 해외주식 양도세 핵심 기준표',
    summaryTable: '| 구분 | 2026년 적용 기준 | 실전 체크 |\n|---|---|---|\n| 연간 기본공제 | 납세자 1인당 250만 원 | 본인·배우자 계좌 교차 손익통산 불가 |\n| 적용 세율 | 22% (양도세 20% + 지방세 2%) | 금융소득종합과세·건보료 합산 제외 |\n| 과세 연도 귀속 | 체결 후 1영업일(T+1) 결제일 기준 | 12월 31일 휴장으로 12월 30일 오전 마감 |\n| 손익통산과 재매수 | 같은 해 실현 이익과 손실 합산 | 한국 세법은 30일 워시세일 제한 없음 |\n| 신고와 납부 | 다음 해 5월 1일 ~ 5월 31일 | 증권사 무료 대행은 보통 4월 중 마감 |',
    blogSecondHeading: '연말 손익통산과 250만 원 역산 매도',
    blogSecondBody: '같은 해 1,000만 원 수익을 냈더라도 평가손실 500만 원 종목을 12월 30일 오전 전까지 팔아 상계하면 과세표준이 750만 원에서 250만 원으로 줄어 세금이 165만 원에서 **55만 원**으로 내려온다. 한국 세법에는 30일 재매수 제한이 없어 손절 직후 재매수도 가능하며, 아직 실현 수익이 0원이라면 250만 원 한도에 맞춰 몇 주까지 팔 수 있는지 역산해 연말·연초 분할 매도 계획을 잡는 편이 정확하다.',
    blogSourceFooter: '출처 및 기준일: 국세청·소득세법 제118조의2, 2026-12-26 기준 (증권사별 애프터마켓·소수점 마감 시각 별도 확인 필요).',
    trackATitle: '해외주식 양도소득세 250만 원 공제와 손익통산 연말 마감 기준표',
    trackAQuestions: ['12월 31일에 미국주식 팔면 올해 250만 원 공제 적용되나요?', '손실 종목 팔고 바로 다시 사도 양도세 손익통산 인정되나요?'],
    trackAPresetSummary: '역산 매도 모드 · 250만 원 기본공제 한도 · 기실현 차익 0원 프리셋',
    trackAIntro: '미국 주식 과세 연도는 주문일이 아니라 실제 대금이 정산되는 **1영업일 결제일** 기준입니다. 12월 31일 한국 증시 휴장이 겹쳐 2026년 귀속 매도는 한국시간 12월 30일 오전 마감 전까지 끝내야 하며, 핵심 기준만 표로 묶었습니다.',
    trackAFormulaHeading: '250만 원 공제와 손익통산 계산 공식',
    trackABullets: '- 예상 양도세 = (연간 실현이익 − 연간 실현손실 − 250만 원) × 22% (0원 미만이면 세금 0원)\n- 예시: 1,000만 원 수익 계좌에서 500만 원 손실 종목을 연내 결제 마감 전 매도하면 세금이 165만 원에서 **55만 원**으로 110만 원 줄어듭니다.\n- 올해 250만 원, 내년 1월 첫 영업일 결제분 250만 원으로 나누면 최대 500만 원까지 세금 없이 수익을 확정할 수 있습니다.',
    trackALinkPrefix: '250만 원 공제 한도 안에서 몇 주까지 팔 수 있는지 바로 역산해 보실 분(기실현 0원 프리셋):',
    trackBTitle: '해외주식 양도소득세 250만 원 공제와 연말 매도 마감 요약표',
    trackBQuestions: ['2026년 미국주식 양도세 마지막 매도일이 언제인가요?', '250만 원 비과세 맞춰 팔 때 환율도 포함해서 계산하나요?'],
    trackBSearchKeywords: ['라운드 해외주식 양도세 계산기', '국세청 해외주식 양도소득세 250만 원'],
    trackBIntro: '미국 주식 양도소득세는 주문 체결일이 아니라 실제 매도 대금이 입금 처리되는 **1영업일 결제일** 기준으로 연도가 갈립니다. 2026년 연말 마감과 손익통산 핵심 기준을 한눈에 볼 수 있게 모았습니다.',
    trackBFormulaHeading: '연말 손익통산과 매도 수량 자가 검산',
    trackBBullets: '- 과세 차익에는 매수·매도 결제일 각각의 서울외국환중개 기준환율이 반영되므로 환차익도 250만 원 한도에 포함됩니다.\n- 손실 종목을 팔아 수익과 상계한 뒤 즉시 재매수해도 한국 세법상 워시세일 규정이 없어 손익통산이 인정됩니다.\n- 본인 계좌와 배우자 계좌는 개인별 과세라 교차 손익통산이 불가하며, 대신 부부가 각자 250만 원씩 공제받습니다.',
    trackBClosing: '보유 단가와 현재가 기준으로 250만 원 한도 내 최대 매도 주수를 역산해 보려면 검색창에 "라운드 해외주식 양도세 계산기"를 검색해 조건을 입력해 보시면 바로 계산됩니다.',
  },
  {
    idSuffix: 'dividend-tax-nhis',
    slug: 'dividend-tax-nhis',
    hubPath: '/tools/dividend-tax',
    targetPath: '/tools/dividend-tax',
    presetQuery: 'kr=600&us=1600&int=0&other=0&ins=dependent',
    campaignSlug: 'dividend_tax_nhis',
    topicLabel: '배당소득 2,000만 원 종합과세와 건강보험료 피부양자 탈락 기준',
    asOfDate: '2026-12-26',
    blogOfficialSource: '국민건강보험공단 및 소득세법 제62조 (https://www.nhis.or.kr/)',
    cafeOfficialSource: '국민건강보험공단·소득세법 (2026-12-26 확인)',
    blogTitle: '배당소득 2,000만 원 종합과세와 2026 건강보험료 피부양자 탈락 기준',
    targetKeywords: ['배당소득 2000만원 건보료', '피부양자 배당 탈락 기준', '금융소득 1000만원 건보료 절벽'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '배당소득세와 2026 건보료 피부양자 계산기',
    blogIntro: '이자·배당 합계가 연 **2,000만 원**을 넘으면 금융소득종합과세 신고 대상이 되고 피부양자 자격도 함께 흔들린다. 특히 2026년 건강보험료율 7.19%와 장기요양보험료율(건보료의 13.14%)을 합친 실효 부담률은 **연 8.13% 안팎**이며, 금융소득은 연 **1,000만 원**을 1원이라도 넘기면 전액이 건보료 소득에 합산된다.',
    blogTableHeading: '2026년 건보 자격별 금융소득 부과 기준',
    summaryTable: '| 건보 자격 | 금융소득 합산 기준 | 2026년 부과 기준 (실효 약 8.13%) | 주의 구간 |\n|---|---|---|---|\n| 피부양자 (일반) | 연 1,000만 원 초과 시 전액 합산 | 합산 소득 연 2,000만 원 초과 시 탈락 | 지역가입 전환 시 재산보험료 별도 추가 |\n| 피부양자 (고재산) | 재산과표 5.4억 초과~9억 이하 | 합산 소득 연 1,000만 원 초과 시 탈락 | 연 1,001만 원 구간 즉시 자격 상실 |\n| 지역가입자 | 연 1,000만 원 초과 시 전액 합산 | 초과분 아닌 금융소득 전액 부과 | 연 1,010만 원 시 연 약 82만 원 급증 |\n| 직장가입자 | 보수외소득 연 2,000만 원 초과 | 2,000만 원 초과분에만 본인 100% 부과 | 연 3,000만 원 시 연 약 81만 원 추가 |',
    blogSecondHeading: '연 배당 2,200만 원 피부양자 탈락과 ISA 분산',
    blogSecondBody: '다른 소득이 없는 피부양자가 국내 배당 600만 원과 미국 배당 1,600만 원(합계 2,200만 원)을 받으면 소득세법 제62조 비교과세로 추가 종합소득세는 0원일 수 있다. 그러나 5월 종합소득세 신고 의무가 생기고 합산 소득 2,000만 원을 초과해 **피부양자에서 탈락**하며, 소득분 건보료만 연 약 **179만 원**에 재산보험료가 더해진다. 해외주식 매매차익과 중개형 ISA 수익은 건보료 소득 산정에서 빠지므로 배당 자산을 절세계좌로 미리 옮겨 모수를 줄여야 한다.',
    blogSourceFooter: '출처 및 기준일: 국민건강보험공단 2026년 요율·소득세법 제62조, 2026-12-26 기준 (2026 고배당 분리과세 특례는 국내 요건 충족 기업만 해당).',
    trackATitle: '배당소득 2,000만 원 종합과세와 2026 건보료 피부양자 탈락 기준표',
    trackAQuestions: ['은퇴 피부양자가 미국 배당 2,200만 원 받으면 건보료가 얼마나 나오나요?', '해외주식 양도차익도 건보료 피부양자 소득에 합산되나요?'],
    trackAPresetSummary: '국내 배당 600만 원 · 미국 배당 1,600만 원 · 타 소득 0원 · 피부양자 프리셋',
    trackAIntro: '배당 투자에서 세금보다 크게 체감되는 구간이 **건보료 1,000만 원 절벽**과 **피부양자 2,000만 원 탈락선**입니다. 2026년 건강보험료율 7.19%(장기요양 포함 실효 약 8.13%) 기준 핵심 수치만 표로 묶었습니다.',
    trackAFormulaHeading: '연 배당 2,200만 원 건보료 검산 공식',
    trackABullets: '- 2026년 소득분 건보료 추정 = 합산 금융소득 × 7.19% × 1.1314 (실효 약 8.13%)\n- 국내 600만 + 미국 1,600만 = 2,200만 원 피부양자: 탈락 후 소득분만 연 약 **179만 원**(월 약 14만 9,000원) + 보유 주택·토지 재산보험료 별도\n- 해외주식 매매차익(양도소득)과 중개형 ISA 수익(비과세 + 9.9% 분리과세)은 2,000만 원 합산과 건보료에서 모두 제외됩니다.',
    trackALinkPrefix: '본인 배당 구성과 건보 자격으로 세금·건보료를 바로 대조해 보실 분(피부양자 2,200만 원 프리셋):',
    trackBTitle: '배당소득 1,000만 원 건보료 절벽과 피부양자 탈락 기준 요약표',
    trackBQuestions: ['배당금이 1,000만 원 넘으면 왜 건보료가 갑자기 크게 오르나요?', '미국 배당금도 국내 배당이랑 합쳐서 2,000만 원 기준에 들어가나요?'],
    trackBSearchKeywords: ['라운드 배당소득세 건보료 계산기', '국민건강보험공단 피부양자 금융소득 기준'],
    trackBIntro: '미국 주식 배당금(현지 15% 원천징수)도 세전 원화 금액이 국내 이자·배당과 합쳐져 종합과세와 건보료 기준에 반영됩니다. 2026년 건보료율 7.19%(장기요양 포함 실효 약 8.13%) 기준 자격별 경계표입니다.',
    trackBFormulaHeading: '배당소득 건보료와 예외 항목 자가 검산',
    trackBBullets: '- 피부양자 탈락 기준: 타 소득 포함 합산 연 2,000만 원 초과(재산과세표준 5.4억 초과~9억 이하는 연 1,000만 원 초과)\n- 1,000만 원 절벽: 지역가입자는 1,000만 원 이하 0원이지만 1,010만 원이면 전액 합산되어 연 약 82만 원이 즉시 부과됩니다.\n- 제외 항목: 해외주식 양도차익(분류과세)과 중개형 ISA 수익은 건보료 소득 산정에서 0원으로 빠집니다.',
    trackBClosing: '국내·미국 배당 금액과 직장·피부양자·지역가입자 조건별 추가 세금과 건보료를 함께 계산하려면 검색창에 "라운드 배당소득세 건보료 계산기"를 검색해 확인해 보실 수 있습니다.',
  },
  {
    idSuffix: 'pension-irp-isa',
    slug: 'pension-irp-isa',
    hubPath: '/tools/tax-saving-accounts',
    targetPath: '/tools/tax-saving-accounts',
    presetQuery: 'preset=sp500&monthly=50&years=15&strategy=combo_optimal',
    campaignSlug: 'pension_irp_isa',
    topicLabel: '연금저축 600만 원과 IRP 300만 원 세액공제 순서와 미국 배당 외국납부세액공제',
    asOfDate: '2026-12-26',
    blogOfficialSource: '국세청 및 기획재정부 2026 세법개정 (https://www.moef.go.kr/)',
    cafeOfficialSource: '국세청·기획재정부 2026 세법개정 (2026-12-26 확인)',
    blogTitle: '연금저축 600만 원과 IRP 300만 원 세액공제 순서와 미국 배당 크레딧',
    targetKeywords: ['연금저축 600만원 IRP 300만원 순서', '연금계좌 외국납부세액공제 2026', '연금저축 ISA 비교'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '연금저축 IRP ISA 장기 세후 비교 계산기',
    blogIntro: '연말 세액공제 한도 **연 900만 원**을 채울 때는 주식형 ETF를 100% 담을 수 있고 인출이 유연한 **연금저축펀드 600만 원**을 먼저 채운 뒤, 나머지 **300만 원**을 개인형 IRP에 넣는 순서가 기본이다. 총급여 5,500만 원 이하는 16.5%(최대 148만 5,000원), 초과는 13.2%(최대 118만 8,000원)를 돌려받는다.',
    blogTableHeading: '연금저축과 IRP와 ISA 세액공제 한도 비교',
    summaryTable: '| 구분 | 세액공제·비과세 한도 | 환급·세율 기준 | 운용·인출 특징 |\n|---|---|---|---|\n| 연금저축펀드 | 연 600만 원 공제 | 총급여 5,500만 이하 16.5% / 초과 13.2% | 주식형 ETF 100% 가능, 부분 인출 유연 |\n| 개인형 IRP | 연금 합산 연 900만 원 | 900만 원 납입 시 148.5만 / 118.8만 환급 | 위험자산 70% 한도, 원칙적 전액 해지 |\n| 중개형 ISA | 연 2,000만 (총 1억) | 서민형 400만(5,000만 이하) / 일반형 200만 | 원금 내 중도 인출 가능, 초과분 9.9% |\n| ISA 만기 이전 | 해지 후 60일 내 연금 이체 | 이전액 10%(최대 300만 원) 추가 공제 | 최대 49.5만 원(초과 39.6만 원) 추가 환급 |',
    blogSecondHeading: '2026년 미국 배당 외국납부세액 크레딧 상계',
    blogSecondBody: '2025년 외국납부세액 선환급 폐지로 국내상장 미국 ETF 분배금은 미국 현지 15% 원천징수가 먼저 빠진 뒤 입금된다. 다만 중개형 ISA(2025년 7월 시행)는 만기 9.9% 분리과세 정산 시, 연금저축·IRP(2026년 7월 시행)는 연금 수령 시 적립된 **외국납부세액 크레딧**을 세액에서 상계해 이중과세를 줄여준다. 세액공제 받은 연금을 만 55세 전 해지하면 16.5% 기타소득세가 붙으므로 5~10년 내 쓸 자금은 중개형 ISA로 나누는 배분이 안전하다.',
    blogSourceFooter: '출처 및 기준일: 국세청·기획재정부 2026 세법개정, 2026-12-26 기준 (총급여 5,000만~5,500만 구간은 연금 16.5%·ISA 일반형 200만 적용).',
    trackATitle: '연금저축 600만 원과 IRP 300만 원 세액공제 순서와 미국 배당 비교표',
    trackAQuestions: ['연금저축 600만 원이랑 IRP 300만 원 중 뭐부터 채우는 게 유리한가요?', '선환급 폐지 이후에도 연금저축에서 미국 ETF 모으는 게 직투보다 낫나요?'],
    trackAPresetSummary: 'S&P500 적립 · 월 50만 원 · 15년 · 연금+ISA 최적 조합 프리셋',
    trackAIntro: '연말정산 900만 원 세액공제 순서와 2026년 7월 시행되는 **연금계좌 외국납부세액 크레딧** 상계 구조, 그리고 총급여 5,000만~5,500만 원 경계 조건까지 한 표로 묶었습니다.',
    trackAFormulaHeading: '급여 구간별 세액공제 환급과 납입 순서',
    trackABullets: '- 1순위 연금저축 600만 원(주식형 100%·부분 인출 유연) → 2순위 IRP 300만 원(위험자산 70% 한도·12월 31일 오후 조기 마감 주의)\n- 총급여 경계 주의: 연금 16.5% 공제는 총급여 5,500만 원 이하, 중개형 ISA 서민형(400만 비과세)은 총급여 **5,000만 원 이하**로 기준이 다릅니다.\n- 선환급 폐지 뒤에도 인출 시 외국납부세액 크레딧 상계와 매매차익 과세이연(3.3~5.5% 연금과세) 덕분에 15년 장기 적립은 절세계좌 조합이 앞섭니다.',
    trackALinkPrefix: '월 50만 원 15년 적립 기준으로 직투·ISA·연금 조합 세후 잔고를 대조해 보실 분:',
    trackBTitle: '연금저축 600만 원과 IRP 300만 원 세액공제 한도와 외국납부세액 요약표',
    trackBQuestions: ['총급여 5,200만 원이면 연금 16.5%랑 ISA 서민형 둘 다 되나요?', 'ISA 만기 자금 연금저축 옮기면 세액공제 얼마나 더 받나요?'],
    trackBSearchKeywords: ['라운드 연금저축 ISA 비교 계산기', '국세청 연금계좌 세액공제 한도 900만 원'],
    trackBIntro: '연금저축 600만 원과 IRP 300만 원 합산 900만 원 세액공제 구조와 중개형 ISA 만기 전환, 2026년 외국납부세액 크레딧 상계 기준을 요약했습니다.',
    trackBFormulaHeading: '연금계좌 납입 순서와 중도해지 손익 검산',
    trackBBullets: '- 세액공제 최대 환급: 총급여 5,500만 이하 900만 × 16.5% = 148만 5,000원 / 초과 900만 × 13.2% = 118만 8,000원 (결정세액 한도 내)\n- 중도해지 주의: 총급여 5,500만 초과 직장인은 13.2% 공제받고 만 55세 전 해지 시 16.5% 기타소득세를 물어 오히려 손해입니다.\n- 2026년 7월부터 연금 수령 시 적립된 미국 배당 외국납부세액 크레딧이 연금소득세에서 상계되어 이중과세 부담이 줄어듭니다.',
    trackBClosing: '본인 급여 구간과 월 적립금, 15년 만기 조건별 세후 실수령액을 비교하려면 검색창에 "라운드 연금저축 ISA 비교 계산기"를 검색해 바로 시뮬레이션해 보실 수 있습니다.',
  },
];

const WEEK3_SPECS: readonly RotationTopicSpec[] = [
  {
    idSuffix: 'scenario-fifo-vs-avg',
    slug: 'us-stock-tax-fifo-vs-moving-average',
    hubPath: '/tools/scenarios',
    targetPath: '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
    presetQuery: '',
    campaignSlug: 'scenario_fifo_vs_avg',
    topicLabel: '해외주식 선입선출과 이동평균 100주 부분 매도 세금 비교',
    asOfDate: '2026-12-26',
    blogOfficialSource: '소득세법 시행령 제162조의2 및 국세청 (https://www.law.go.kr/)',
    cafeOfficialSource: '소득세법 시행령 제162조의2·국세청 (2026-12-26 확인)',
    blogTitle: '해외주식 선입선출 253만 원 대 이동평균 99만 원 부분 매도 세금 차이',
    targetKeywords: ['해외주식 선입선출 이동평균 차이', '증권사별 미국주식 양도세 계산방식', '미국주식 부분매도 양도세'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '선입선출 대 이동평균 100주 부분 매도 시나리오',
    blogIntro: '같은 미국주식을 100달러, 150달러, 200달러에 각 100주씩 산 뒤 200달러에서 100주만 팔면 증권사 취득가 계산 방식에 따라 당해 양도세가 **253만 원**과 **99만 원**으로 154만 원 벌어진다.',
    blogTableHeading: '100주 부분 매도와 300주 전량 매도 세금 비교',
    summaryTable: '| 산정 방식 | 적용 매수단가 | 양도차익 (환율 1,400원) | 예상 양도세 |\n|---|---|---:|---:|\n| 선입선출법 (100주 부분) | 100달러 (최초 매수분) | 1,400만 원 | 253만 원 |\n| 이동평균법 (100주 부분) | 150달러 (전체 평균) | 700만 원 | 99만 원 |\n| 300주 한 해 전량 매도 | 총 원가 6,300만 원 | 2,100만 원 | 407만 원 (동일) |',
    blogSecondHeading: '계속성 원칙과 증권사별 기본 산정 방식',
    blogSecondBody: '300주를 한 해에 전부 팔면 두 방식 모두 세금이 407만 원으로 같아지지만, 해마다 250만 원 공제 안쪽에서 일부만 꺼내 쓰는 우상향 적립식에서는 이동평균 쪽이 당해 과세 차익을 천천히 나눠 인식한다. 다만 한 번 신고에 쓴 방식은 계속성 원칙에 따라 해마다 임의로 바꿀 수 없고, 복수 증권사 이용 시 합산 신고 기준을 통일해야 한다.',
    blogSourceFooter: '출처 및 기준일: 소득세법 시행령 제162조의2·국세청, 2026-12-26 기준 (환율 1,400원 가정).',
    trackATitle: '미국주식 선입선출 vs 이동평균 100주 부분 매도 154만 원 격차표',
    trackAQuestions: ['키움·미래에셋 선입선출이랑 삼성·토스 이동평균 세금이 얼마나 다른가요?', '전량 매도할 때도 선입선출과 이동평균 세금이 다른가요?'],
    trackAPresetSummary: '100·150·200달러 각 100주 매수 후 200달러 100주 매도 시나리오',
    trackAIntro: '같은 종목을 같은 가격에 100주 팔았는데 증권사 예상 양도세가 두 배 넘게 차이 나는 까닭은 **선입선출법**과 **이동평균법** 차이입니다. 환율 1,400원 기준 수치만 모았습니다.',
    trackAFormulaHeading: '부분 매도와 전량 매도 핵심 체크',
    trackABullets: '- 우상향 적립식 부분 매도: 선입선출은 최저가 물량이 먼저 팔려 당해 세금이 크고, 하락장 물타기 뒤 매도는 반대로 선입선출이 유리합니다.\n- 300주 전량 매도 시 총 취득원가가 같아져 두 방식의 총 세금은 **407만 원**으로 완전히 동일합니다.\n- 한 번 선택한 방식은 해마다 갈아탈 수 없으므로(계속성 원칙) 5월 복수 증권사 합산 신고 전 기준을 맞춰야 합니다.',
    trackALinkPrefix: '남은 200주 추후 매도 비교표와 계산기 연동까지 한 번에 보실 분:',
    trackBTitle: '미국주식 선입선출과 이동평균 100주 부분 매도 세금 요약표',
    trackBQuestions: ['증권사마다 미국주식 양도세 계산 방식이 다른가요?', '선입선출에서 이동평균으로 매년 바꿔 신고할 수 있나요?'],
    trackBSearchKeywords: ['라운드 선입선출 이동평균 비교', '소득세법 시행령 제162조의2 취득가액'],
    trackBIntro: '소득세법은 먼저 산 주식이 먼저 팔린다고 보는 선입선출법을 원칙으로 두되 이동평균법의 계속 적용도 인정합니다. 100·150·200달러 각 100주 매수 후 200달러 100주 매도(환율 1,400원) 비교표입니다.',
    trackBFormulaHeading: '증권사 합산 신고와 계속성 원칙 체크',
    trackBBullets: '- 100주 부분 매도 당해 세금 격차는 253만 원 대 99만 원으로 154만 원이지만, 300주 전량 매도 시 총 세금은 407만 원으로 같습니다.\n- 연말 250만 원 비과세 한도에 맞춰 팔 때 선입선출 증권사는 앱 평균단가가 아니라 최초 매수 건별 단가와 환율을 확인해야 합니다.\n- 타사 대체입고 시 원래 매수단가와 결제일 환율이 누락되지 않았는지 잔고 화면을 꼭 대조해야 합니다.',
    trackBClosing: '남은 200주 분할 매도 시나리오와 증권사별 차이까지 확인하려면 검색창에 "라운드 선입선출 이동평균 비교"를 검색해 보실 수 있습니다.',
  },
  {
    idSuffix: 'scenario-sp500-5-providers',
    slug: 'us-etf-sp500-real-cost-5-providers',
    hubPath: '/tools/scenarios',
    targetPath: '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
    presetQuery: '',
    campaignSlug: 'scenario_sp500_5_providers',
    topicLabel: '국내상장 S&P500 ETF 5사 실부담비용률과 15년 누적 비용 비교',
    asOfDate: '2026-12-26',
    blogOfficialSource: '금융투자협회 전자공시 (https://dis.kofia.or.kr/)',
    cafeOfficialSource: '금융투자협회 전자공시 (2026-12-26 확인)',
    blogTitle: '미국 S&P500 ETF 5사 실부담비용률 ACE 0.085%부터 SOL 0.141% 비교',
    targetKeywords: ['S&P500 ETF 5사 실부담비용', 'ACE TIGER KODEX S&P500 비교', 'ETF 갈아타기 손익분기'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '미국 S&P500 ETF 5사 실부담비용률 시나리오',
    blogIntro: '국내상장 미국 S&P500 ETF는 표면 총보수가 0.0047%~0.0068%로 엇비슷하지만, 기타비용과 매매중개수수료율을 더한 **실부담비용률**은 ACE 0.085%부터 SOL 0.141%까지 차이가 난다.',
    blogTableHeading: '환노출 S&P500 ETF 5사 실부담비용률 비교표',
    summaryTable: '| 상품명 | 표면 총보수 | 실부담비용률 | 특징 |\n|---|---:|---:|---|\n| ACE 미국S&P500 | 0.0047% | 0.085% | 5사 중 실부담 최저 |\n| TIGER 미국S&P500 | 0.0068% | 0.095% | 대형 순자산 유동성 |\n| RISE 미국S&P500 | 0.0047% | 0.097% | 표면 총보수 최저권 |\n| KODEX 미국S&P500 | 0.0062% | 0.108% | 매매중개수수료 반영 |\n| SOL 미국S&P500 | 0.0500% | 0.141% | 월배당 분배 구조 |',
    blogSecondHeading: '0.01%p 차이 갈아타기 손익분기와 계좌 배치',
    blogSecondBody: '신규 적립은 실부담비용률이 낮은 상품을 고르면 되지만, 일반 계좌에서 이미 수익이 쌓인 기존 S&P500 ETF를 0.01~0.02%p 아끼겠다고 전량 매도해 갈아타면 **배당소득세 15.4% 과세**와 호가 스프레드가 즉시 발생해 15년 수수료 절감액보다 손실이 커진다. 기존 보유분은 유지하고 신규 매수분부터 연금저축·ISA 계좌에 채우는 편이 세후 잔고를 더 크게 바꾼다.',
    blogSourceFooter: '출처 및 기준일: 금융투자협회 전자공시(환노출형), 2026-12-26 기준 (매매중개수수료율은 분기별 변동).',
    trackATitle: '국내상장 S&P500 ETF 5사 실부담비용률과 갈아타기 손익분기 표',
    trackAQuestions: ['TIGER S&P500 들고 있는데 ACE로 갈아타는 게 이득인가요?', 'S&P500 ETF 5사 실제 수수료 순위가 어떻게 되나요?'],
    trackAPresetSummary: 'S&P500 5사 공시 실부담비용률 · 월 50만 원 · 15년 적립 시나리오',
    trackAIntro: '표면 총보수 0.0047%만 보고 고르면 실제 비용 순위와 어긋납니다. 금융투자협회 전자공시(환노출형) 기준 S&P500 5사 실부담비용률과 갈아타기 주의점을 묶었습니다.',
    trackAFormulaHeading: '갈아타기 전 확인할 2가지 기준',
    trackABullets: '- 0.01%p 차이는 1억 원 보유 기준 연 1만 원 정도이며, 분기별 매매중개수수료율에 따라 순위가 소폭 뒤바뀝니다.\n- 일반 위탁계좌에서 국내상장 미국 ETF를 팔면 매매차익에 15.4% 배당소득세가 즉시 붙어 0.02%p 절감분보다 손실이 큽니다.\n- 기존 물량은 유지하고 신규 적립분부터 절세계좌(ISA·연금저축)에서 비교해 담는 편이 실익이 큽니다.',
    trackALinkPrefix: '월 50만 원 15년 누적 비용 차이와 계좌 비교까지 한 번에 보실 분:',
    trackBTitle: '국내상장 S&P500 ETF 5사 실부담비용률과 갈아타기 기준 요약표',
    trackBQuestions: ['ACE랑 TIGER S&P500 수수료 차이가 15년이면 얼마나 나나요?', '환헤지(H) 상품도 공시 실부담비용률만 보면 되나요?'],
    trackBSearchKeywords: ['라운드 S&P500 5사 실부담비용', '금융투자협회 ETF 실부담비용률'],
    trackBIntro: '국내상장 환노출 S&P500 ETF 5사의 표면 총보수와 금융투자협회 공시 **실부담비용률** 비교표입니다. 실부담비용률은 매일 ETF 순자산가치(NAV)에서 자동 차감됩니다.',
    trackBFormulaHeading: '실부담비용과 환헤지 체크포인트',
    trackBBullets: '- 1억 원 보유 시 연간 실부담은 ACE 8.5만 원, TIGER 9.5만 원, KODEX 10.8만 원, SOL 14.1만 원입니다.\n- 환헤지(H) 상품은 공시 실부담비용률 외에 한미 금리차에 따른 환헤지 비용이 수익률에서 매일 추가 차감됩니다.\n- 일반 계좌 보유분을 0.01~0.02%p 차이로 전량 교체하면 15.4% 과세와 스프레드 손실이 더 크므로 신규 매수분만 조정하는 편이 안전합니다.',
    trackBClosing: '월 50만 원 15년 적립 시 5사 최종 잔고 격차와 갈아타기 손익분기를 보려면 검색창에 "라운드 S&P500 5사 실부담비용"을 검색해 확인해 보실 수 있습니다.',
  },
  {
    idSuffix: 'scenario-youth-dual-isa',
    slug: 'productive-isa-youth-dual-account',
    hubPath: '/tools/scenarios',
    targetPath: '/tools/scenarios/productive-isa-youth-dual-account',
    presetQuery: '',
    campaignSlug: 'scenario_youth_dual_isa',
    topicLabel: '만 29세 청년형 생산적금융 ISA 소득공제와 기존 ISA 중복 배분',
    asOfDate: '2026-12-26',
    blogOfficialSource: '기획재정부 및 2026-12-02 국회 통과 조세특례제한법 (https://www.moef.go.kr/)',
    cafeOfficialSource: '2026-12-02 국회 통과 조세특례제한법 (2026-12-26 확인)',
    blogTitle: '만 29세 청년형 생산적금융 ISA 소득공제 200만 원과 기존 ISA 2계좌 배분',
    targetKeywords: ['청년형 생산적금융 ISA 소득공제', '만 29세 ISA 2계좌 배분', '생산적금융 ISA 미국 ETF'],
    ctaLabel: '내 조건으로 직접 계산해 보기',
    ctaLinkText: '만 29세 청년형 생산적금융 ISA 2계좌 배분 시나리오',
    blogIntro: '2027년 1월 시행되는 **청년형 생산적금융 ISA**(만 15~34세, 총급여 7,500만 원 이하)는 납입액의 10%(연 최대 200만 원) 소득공제와 이자·배당 전액 비과세를 제공한다. 다만 미국 지수 ETF를 담을 수 없어 기존 중개형 ISA와 **2계좌 중복 배분**을 따져야 한다.',
    blogTableHeading: '만 29세 연봉 5,500만 원 연 2,000만 원 배분 비교표',
    summaryTable: '| 배분 방식 | 기존 중개형 ISA (미국) | 청년형 생산적금융 (국내) | 연간 소득공제 | 연 예상 환급액 |\n|---|---:|---:|---:|---|\n| 기존 중개형 ISA 단독 | 2,000만 원 | 0원 | 0원 | 0원 (비과세 200만 초과 9.9%) |\n| 2계좌 중복 (미국 60%) | 1,200만 원 | 800만 원 | 80만 원 | 13만 2,000원 + 국내 전액 비과세 |\n| 청년형 집중 (국내 100%) | 0원 | 2,000만 원 | 200만 원 | 33만 원 (세율 26.4% 시 52만 8,000원) |',
    blogSecondHeading: '미국 ETF 60% 비중을 지키면서 공제 챙기는 순서',
    blogSecondBody: '연봉 5,500만 원(한계세율 16.5% 추정) 투자자가 미국 비중 60%를 유지하려면 기존 중개형 ISA에 1,200만 원을 넣어 미국 S&P500·나스닥100 ETF를 모으고, 국내 배당주·국내 주식형 몫 800만 원만 청년형 생산적금융 ISA에 배정해 소득공제 80만 원(연 13만 2,000원 환급)과 국내 배당 전액 비과세를 동시에 챙길 수 있다.',
    blogSourceFooter: '출처 및 기준일: 조세특례제한법 개정안(2026-12-02 국회 통과), 2026-12-26 기준 (직전 3개년 금융소득종합과세 대상자 가입 제한).',
    trackATitle: '만 29세 청년형 생산적금융 ISA와 기존 ISA 2계좌 중복 배분 계산표',
    trackAQuestions: ['청년형 생산적금융 ISA 나오면 기존 중개형 ISA 해지해야 하나요?', '미국 ETF 비중 60% 유지하면서 청년형 소득공제 받는 법 있나요?'],
    trackAPresetSummary: '만 29세 · 총급여 5,500만 원 · 연 2,000만 원 · 미국 ETF 60% 시나리오',
    trackAIntro: '2027년 시행 청년형 생산적금융 ISA는 기존 중개형 ISA를 깨지 않고 **중복 개설**이 가능합니다. 만 29세·연봉 5,500만 원·연 2,000만 원 투자 시 3가지 배분 수치입니다.',
    trackAFormulaHeading: '청년형 소득공제 환급 검산 공식',
    trackABullets: '- 청년형 요건: 만 15~34세(병역 최대 6년 차감) + 총급여 7,500만 원 이하 (직전 3개년 금융소득종합과세 대상자 제외)\n- 연 환급액 추정 = 청년형 납입액 × 10%(한도 200만 원) × 지방세 포함 한계세율 (16.5% 구간 최대 33만 원, 26.4% 구간 최대 52만 8,000원)\n- 미국 지수 ETF는 생산적금융 ISA 편입 불가하므로 기존 중개형 ISA와 투트랙으로 역할을 나누는 편이 유리합니다.',
    trackALinkPrefix: '만 29세 2계좌 중복 배분 상세표와 본인 연봉 시뮬레이션을 바로 보실 분:',
    trackBTitle: '만 29세 청년형 생산적금융 ISA 소득공제와 기존 ISA 중복 배분 요약표',
    trackBQuestions: ['만 29세 연봉 5,500만 원이면 청년형 생산적금융 ISA 환급 얼마인가요?', '청년형 생산적금융 ISA에서 미국 S&P500 살 수 있나요?'],
    trackBSearchKeywords: ['라운드 청년형 생산적금융 ISA 배분', '조세특례제한법 생산적금융 ISA 소득공제'],
    trackBIntro: '2027년 1월 시행 청년형 생산적금융 ISA는 기존 중개형 ISA와 **중복 보유**가 가능하며, 미국 ETF는 기존 ISA에 두고 국내 자산만 청년형에 배분해 공제를 챙길 수 있습니다.',
    trackBFormulaHeading: '2계좌 배분과 가입 제한 자가 검산',
    trackBBullets: '- 800만 원 청년형 배분 시 소득공제 80만 원(16.5% 구간 연 13만 2,000원 환급) + 국내 이자·배당 전액 비과세\n- 2,000만 원 전액 청년형 배분 시 최대 200만 원 소득공제(16.5% 33만 원, 26.4% 52만 8,000원)이나 미국 ETF 비중을 포기해야 합니다.\n- 병역 기간은 만 34세 기준에서 최대 6년까지 차감되며, 금융사별 출시 일정은 2027년 공지를 확인해야 합니다.',
    trackBClosing: '본인 나이와 연봉, 미국 ETF 목표 비중에 맞춘 2계좌 배분표를 확인하려면 검색창에 "라운드 청년형 생산적금융 ISA 배분"을 검색해 바로 보실 수 있습니다.',
  },
];

export function buildWeek2BridgeBlogDrafts(baseUrl: string, weekCode: string): readonly BridgeBlogDraft[] {
  return toBridgeBlogDrafts(WEEK2_SPECS, baseUrl, weekCode);
}

export function buildWeek2StockCafePacks(baseUrl: string, weekCode: string): readonly StockCafeTopicPack[] {
  return toStockCafePacks(WEEK2_SPECS, baseUrl, weekCode);
}

export function buildWeek3BridgeBlogDrafts(baseUrl: string, weekCode: string): readonly BridgeBlogDraft[] {
  return toBridgeBlogDrafts(WEEK3_SPECS, baseUrl, weekCode);
}

export function buildWeek3StockCafePacks(baseUrl: string, weekCode: string): readonly StockCafeTopicPack[] {
  return toStockCafePacks(WEEK3_SPECS, baseUrl, weekCode);
}
