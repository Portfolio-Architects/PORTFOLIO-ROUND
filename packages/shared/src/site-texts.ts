export type SiteTextTabGroup =
  | 'brand'
  | 'tab_home'
  | 'tab_tools'
  | 'tab_research'
  | 'features'
  | 'about_seo'
  | 'ads'
  | 'footer_legal'
  | 'tab_map'
  | 'tab_columns';

export type SiteTextValueType = 'text' | 'textarea' | 'boolean' | 'html_slot';

export interface SiteTextDefinition {
  key: string;
  tabGroup: SiteTextTabGroup;
  label: string;
  description: string;
  defaultValue: string;
  valueType: SiteTextValueType;
}

export const SITE_TEXT_TAB_GROUPS: ReadonlyArray<{
  id: SiteTextTabGroup;
  label: string;
  description: string;
}> = [
  {
    id: 'brand',
    label: '브랜드 & 공통 헤더',
    description: '서비스 이름, 로고 부제, 상단 탭 이름, 검색창 문구를 관리합니다.',
  },
  {
    id: 'tab_home',
    label: '홈: 라운드 홈',
    description: '홈 상단 안내문, 좌측 시그니처 도넛 차트 제목·부제·워터마크, 빈 화면 문구를 관리합니다.',
  },
  {
    id: 'tab_tools',
    label: '계산기: 절세·계좌 도구',
    description: '투자 계산기 허브(/tools)의 제목과 안내문을 관리합니다.',
  },
  {
    id: 'tab_research',
    label: '리서치: 주제별 아카이브',
    description: '단독 리서치 페이지(/research)의 제목, 안내문, 빈 결과 문구를 관리합니다.',
  },
  {
    id: 'features',
    label: '기능 노출 토글 (애드센스 방어)',
    description: '애드센스 승인 전까지 빈약해 보일 수 있는 연결 지도·종목 차트·칼럼 탭의 공개 노출과 검색 색인을 제어합니다.',
  },
  {
    id: 'about_seo',
    label: '사이트 안내 · 문의 · SEO',
    description: '/about 사이트 소개·편집 원칙·문의 이메일 및 네이버·구글 검색 인증 메타 태그를 설정합니다.',
  },
  {
    id: 'ads',
    label: '광고 슬롯 · 애드센스 · ads.txt',
    description: 'Google AdSense Publisher ID, 승인 전 소유권 인증/심사 스크립트, ads.txt 및 비침해 광고 슬롯을 설정합니다.',
  },
  {
    id: 'footer_legal',
    label: '면책 조항 & 푸터',
    description: '투자 유의 면책 문구, TradingView 지표 안내, 푸터 카피를 관리합니다.',
  },
  {
    id: 'tab_map',
    label: '보관 탭: 기업 연결 지도',
    description: '기능 토글로 연결 지도를 활성화했을 때 표시되는 제목과 안내문을 관리합니다.',
  },
  {
    id: 'tab_columns',
    label: '보관 탭: 별도 칼럼',
    description: '기능 토글로 별도 칼럼 탭을 활성화했을 때 표시되는 제목과 안내문을 관리합니다.',
  },
];

const DEFAULT_ABOUT_BODY = `## 이 사이트를 만든 이유

개인 투자자가 실제로 막히는 세금·계좌·ETF 비용 계산을 공식 법령 숫자로 빠르게 풀어주는 실용 도구와, 뉴스 헤드라인 뒤 산업·종목의 힘의 이동을 뜯어보는 독립 리서치 노트를 한곳에 모았습니다.

라운드는 목적과 검증 방식이 다른 두 축으로 이원화해 운영합니다.

## 이원화 운영 및 검증 원칙

1. **실용 계산기와 세금·계좌 가이드 (엔진 A):** 해외주식 양도소득세, 연금저축·ISA, 생산적금융 ISA, 국내상장 미국 ETF 실부담비용, 배당소득세·건보료, 연말정산 부양가족 판정 계산기와 상황별 시나리오·FAQ는 국세청·소득세법·금융투자협회·국민건강보험공단·국민연금공단 등 1차 공식 출처와 결정론적 수치 검산 단위 테스트, 고유성 검증 게이트를 통과한 기준으로 자동 반영되며 운영자가 실서버에서 사후 검수·정정합니다.
2. **산업·기업 리서치 노트 (엔진 B):** 미국·한국 산업 밸류체인과 거시·종목 가설 노트(\`/research\`)는 운영자가 직접 작성합니다. 본문에서 운영자의 관점을 분명히 적되, 하단에 **반대 시나리오**, **편향 점검**, **체크포인트**와 날짜별 복기 메모를 함께 공개합니다.
3. **출처 표기와 정정 루프:** 모든 계산기·시나리오·가이드에는 법령·공시 기준일과 공식 출처를 함께 표기하며, 제도 개정이나 수치 오류가 확인되면 즉시 반영하고 수정 이력을 남깁니다.
4. **투자자문 아님:** 본 사이트의 계산 결과와 리서치 노트는 정보 제공과 개인 학습·복기 목적이며, 특정 금융상품이나 종목의 매수·매도 권유나 세무 대리를 의미하지 않습니다.`;

export const SITE_TEXT_REGISTRY = [
  // Brand & Header
  {
    key: 'brand.name',
    tabGroup: 'brand',
    label: '서비스 이름',
    description: '헤더 로고와 브라우저 타이틀에 표시되는 브랜드명',
    defaultValue: '라운드',
    valueType: 'text',
  },
  {
    key: 'brand.subtitle',
    tabGroup: 'brand',
    label: '브랜드 부제',
    description: '로고 옆과 메타 설명에 노출되는 한 줄 정체성',
    defaultValue: '시장 흐름부터 절세까지 한곳에서',
    valueType: 'text',
  },
  {
    key: 'nav.tab_home',
    tabGroup: 'brand',
    label: '메인 탭 이름 (홈)',
    description: '상단 메인 탭 이름',
    defaultValue: '라운드 홈',
    valueType: 'text',
  },
  {
    key: 'nav.tab_life',
    tabGroup: 'brand',
    label: '투자 인생 탭 이름',
    description: '상단 메뉴와 모바일 하단바 2번째 위치에 표시되는 투자 인생 시뮬레이션(/investor-life) 탭 이름',
    defaultValue: '투자 인생',
    valueType: 'text',
  },
  {
    key: 'nav.tab_tools',
    tabGroup: 'brand',
    label: '계산기 탭 이름',
    description: '상단 메뉴와 모바일 하단바에 표시되는 계산기 허브(/tools) 탭 이름',
    defaultValue: '계산기',
    valueType: 'text',
  },
  {
    key: 'nav.tab_research',
    tabGroup: 'brand',
    label: '리서치 탭 이름',
    description: '라운드 홈과 나란히 표시되는 단독 리서치 페이지 탭 이름',
    defaultValue: '리서치',
    valueType: 'text',
  },
  {
    key: 'nav.tab_map',
    tabGroup: 'brand',
    label: '연결 지도 탭 이름 (토글 ON 시)',
    description: 'features.enable_map 활성화 시 상단에 표시되는 탭 이름',
    defaultValue: '기업 연결 지도',
    valueType: 'text',
  },
  {
    key: 'nav.tab_columns',
    tabGroup: 'brand',
    label: '칼럼 탭 이름 (토글 ON 시)',
    description: 'features.enable_columns_tab 활성화 시 상단에 표시되는 탭 이름',
    defaultValue: '칼럼',
    valueType: 'text',
  },
  {
    key: 'nav.search_placeholder',
    tabGroup: 'brand',
    label: '검색창 플레이스홀더',
    description: '상단 종목·키워드 검색 입력창 안내문',
    defaultValue: '키워드, 종목명, 티커(MU, 005930) 검색…',
    valueType: 'text',
  },

  // Tab 1: Home Dashboard & Signature Donut
  {
    key: 'home.hero_title',
    tabGroup: 'tab_home',
    label: '홈 상단 제목',
    description: '메인 통합 리포트 피드 상단 헤드라인',
    defaultValue: '리서치 노트',
    valueType: 'text',
  },
  {
    key: 'home.hero_description',
    tabGroup: 'tab_home',
    label: '홈 상단 안내 문구',
    description: '서비스 편집 원칙을 설명하는 짧은 소개문',
    defaultValue: '지금 돈이 몰리는 섹터를 보고 관련 기업과 리스크까지 한 번에 확인해 보세요.',
    valueType: 'textarea',
  },
  {
    key: 'home.donut_title',
    tabGroup: 'tab_home',
    label: '도넛 차트 제목',
    description: '좌측 시그니처 섹터 버블 맵 제목',
    defaultValue: '미국 섹터 자금 흐름',
    valueType: 'text',
  },
  {
    key: 'home.donut_subtitle',
    tabGroup: 'tab_home',
    label: '도넛 차트 부제',
    description: '도넛 클릭 필터링 안내 문구',
    defaultValue: '평소 대비 거래강도(RVOL) 기준 · 섹터를 누르면 관련 리포트를 모아봅니다',
    valueType: 'text',
  },
  {
    key: 'home.donut_watermark',
    tabGroup: 'tab_home',
    label: '도넛 워터마크',
    description: '스크린샷 공유 시 브랜드 각인을 위한 도넛 하단 표기',
    defaultValue: '라운드 | 시장 흐름부터 절세까지 한곳에서',
    valueType: 'text',
  },
  {
    key: 'home.empty_state',
    tabGroup: 'tab_home',
    label: '홈 빈 결과 안내문',
    description: '선택한 필터 조건에 해당하는 항목이 없을 때 표시되는 문구',
    defaultValue: '선택한 조건에 맞는 리포트가 아직 없습니다. 기간이나 섹터·가설 상태 필터를 넓혀보세요.',
    valueType: 'textarea',
  },

  // Tab: Investment Calculators (/tools)
  {
    key: 'tools.title',
    tabGroup: 'tab_tools',
    label: '계산기 페이지 제목',
    description: '투자 계산기 허브(/tools)의 상단 제목과 메타 타이틀',
    defaultValue: '투자 계산기',
    valueType: 'text',
  },
  {
    key: 'tools.description',
    tabGroup: 'tab_tools',
    label: '계산기 페이지 안내문',
    description: '투자 계산기 허브를 소개하는 짧은 한 줄 문구',
    defaultValue: '해외주식 양도세와 절세계좌 실수령액을 직접 비교해 보세요.',
    valueType: 'textarea',
  },

  // Tab: Standalone Research Page (/research)
  {
    key: 'research.title',
    tabGroup: 'tab_research',
    label: '리서치 페이지 제목',
    description: '단독 리서치 페이지(/research)의 상단 제목과 메타 타이틀',
    defaultValue: '리서치',
    valueType: 'text',
  },
  {
    key: 'research.description',
    tabGroup: 'tab_research',
    label: '리서치 페이지 안내문',
    description: '단독 리서치 페이지를 소개하는 짧은 한 줄 문구',
    defaultValue: '뉴스와 숫자 너머 힘의 이동을 읽는 라운드의 시선과 산업·기업 추적 노트입니다.',
    valueType: 'textarea',
  },
  {
    key: 'research.empty_state',
    tabGroup: 'tab_research',
    label: '리서치 빈 결과 안내문',
    description: '검색어나 주제 조건에 맞는 글이 없을 때 표시되는 문구',
    defaultValue: '조건에 맞는 리서치 글이 아직 없습니다. 검색어를 지우거나 다른 주제를 둘러보세요.',
    valueType: 'textarea',
  },

  // Feature Toggles (Thin-page shield before AdSense approval)
  {
    key: 'features.enable_map',
    tabGroup: 'features',
    label: '기업 연결 지도 (/map) 공개 노출',
    description: '꺼두면 /map 요청이 404를 반환하고 메뉴·사이트맵·글 상세 미니맵에서 숨겨집니다. (애드센스 승인 전 OFF 권장)',
    defaultValue: 'false',
    valueType: 'boolean',
  },
  {
    key: 'features.enable_company_pages',
    tabGroup: 'features',
    label: '종목별 RSI 차트 페이지 (/companies/...) 공개 노출',
    description: '켜면 종목 칩 클릭 시 TradingView RSI(14) 차트와 누적 브리핑이 담긴 /companies/... 상세 페이지로 연결됩니다. 검색·애드센스 얇은 페이지 보호를 위해 기본 noindex, follow 처리됩니다.',
    defaultValue: 'true',
    valueType: 'boolean',
  },
  {
    key: 'features.enable_columns_tab',
    tabGroup: 'features',
    label: '별도 칼럼 탭 (/columns) 공개 노출',
    description: '꺼두면 통합 피드 단일 구조로 운영되고 /columns 목록은 404, 기존 /columns/[slug] 직접 링크는 noindex 처리됩니다.',
    defaultValue: 'false',
    valueType: 'boolean',
  },

  // About & SEO Verification
  {
    key: 'about.title',
    tabGroup: 'about_seo',
    label: '사이트 안내 페이지 제목 (/about)',
    description: '하단 푸터에서 연결되는 사이트 안내·편집 원칙 페이지의 H1 제목',
    defaultValue: '사이트 안내 · 편집 원칙',
    valueType: 'text',
  },
  {
    key: 'about.body_markdown',
    tabGroup: 'about_seo',
    label: '사이트 안내 본문 (마크다운)',
    description: '신상 노출 없이 사이트 목적, 편집·검증 원칙, 사후 복기 기준을 마크다운으로 작성합니다.',
    defaultValue: DEFAULT_ABOUT_BODY,
    valueType: 'textarea',
  },
  {
    key: 'about.contact_email',
    tabGroup: 'about_seo',
    label: '운영 문의 이메일',
    description: '/about 페이지 하단에 표시될 문의 이메일 (예: contact@example.com — 애드센스 심사 전 입력 권장)',
    defaultValue: '',
    valueType: 'text',
  },
  {
    key: 'seo.naver_site_verification',
    tabGroup: 'about_seo',
    label: '네이버 서치어드바이저 인증 코드',
    description: 'content 속성 값만 입력하면 모든 공개 페이지 <head>에 naver-site-verification 메타 태그가 출력됩니다.',
    defaultValue: '',
    valueType: 'text',
  },
  {
    key: 'seo.google_site_verification',
    tabGroup: 'about_seo',
    label: '구글 서치콘솔 인증 코드',
    description: 'content 속성 값만 입력하면 모든 공개 페이지 <head>에 google-site-verification 메타 태그가 출력됩니다.',
    defaultValue: '',
    valueType: 'text',
  },
  {
    key: 'seo.ga4_measurement_id',
    tabGroup: 'about_seo',
    label: 'Google Analytics 4 측정 ID',
    description: '예: G-XXXXXXXXXX (운영 도메인에서만 로드되며, localhost·프리뷰·본인 제외 브라우저에서는 로드하지 않습니다)',
    defaultValue: '',
    valueType: 'text',
  },

  // Ad Slots & AdSense Verification
  {
    key: 'ads.enabled',
    tabGroup: 'ads',
    label: '광고 슬롯 활성화',
    description: 'Google AdSense 승인 완료 후 유효한 Publisher ID와 슬롯 ID를 입력한 뒤 켜세요. 꺼두거나 슬롯 ID가 비어 있으면 빈 박스 없이 숨겨집니다.',
    defaultValue: 'false',
    valueType: 'boolean',
  },
  {
    key: 'ads.adsense_client',
    tabGroup: 'ads',
    label: 'Google AdSense Publisher ID',
    description: '예: ca-pub-1234567890123456 (입력해 두면 광고 OFF 상태에서도 소유권 확인용 google-adsense-account 메타가 자동 출력됩니다)',
    defaultValue: '',
    valueType: 'text',
  },
  {
    key: 'ads.review_script_enabled',
    tabGroup: 'ads',
    label: '애드센스 심사 단계 <head> 스크립트 출력',
    description: '광고 슬롯은 숨긴 채 심사 확인용 adsbygoogle.js 스크립트만 <head>에 삽입해야 할 때만 켜세요.',
    defaultValue: 'false',
    valueType: 'boolean',
  },
  {
    key: 'ads.ads_txt',
    tabGroup: 'ads',
    label: '/ads.txt 내용',
    description: '예: google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0 (비어 있으면 /ads.txt는 404 반환)',
    defaultValue: '',
    valueType: 'textarea',
  },
  {
    key: 'ads.label',
    tabGroup: 'ads',
    label: '광고 영역 라벨',
    description: '네이티브 광고 슬롯 상단에 작게 표시되는 구분 표기',
    defaultValue: '광고',
    valueType: 'text',
  },
  {
    key: 'ads.slot_feed',
    tabGroup: 'ads',
    label: '피드 인라인 광고 슬롯 ID',
    description: '홈 피드 카드 사이(3~4개마다) 비침해 배치될 AdSense 숫자 슬롯 ID',
    defaultValue: '',
    valueType: 'html_slot',
  },
  {
    key: 'ads.slot_detail',
    tabGroup: 'ads',
    label: '상세 페이지 하단 광고 슬롯 ID',
    description: '글 상세 본문 하단 비침해 광고 슬롯 숫자 ID',
    defaultValue: '',
    valueType: 'html_slot',
  },

  // Footer & Legal
  {
    key: 'legal.disclaimer',
    tabGroup: 'footer_legal',
    label: '투자 유의 면책 문구',
    description: '모든 페이지 푸터와 면책 페이지에 표시되는 필수 면책 고지',
    defaultValue:
      '본 사이트의 모든 글·비교표·그래프는 공개 뉴스와 공식 공시를 바탕으로 한 개인 투자 관점 및 밸류체인 해석 기록이며, 특정 종목의 매수·매도 추천이나 목표주가 제시, 투자자문이 아닙니다. 모든 투자 판단과 책임은 투자자 본인에게 있습니다.',
    valueType: 'textarea',
  },
  {
    key: 'legal.tradingview_notice',
    tabGroup: 'footer_legal',
    label: 'TradingView 외부 지표 안내',
    description: '종목 페이지 활성화 시 기술적 분석 요약 패널 상단 표기',
    defaultValue:
      '외부 지표 참고용 (TradingView 공식 위젯) — 기술적 요약 수치는 단순 참고 자료이며 매매 권유가 아닙니다.',
    valueType: 'text',
  },
  {
    key: 'footer.copyright',
    tabGroup: 'footer_legal',
    label: '푸터 저작권 및 안내 문구',
    description: '사이트 하단 푸터 저작권 표기',
    defaultValue: '© 2026 라운드 (Round). 원문 뉴스의 저작권은 각 언론사 및 공시 기관에 있습니다.',
    valueType: 'text',
  },

  // Tab 2: Connection Map (Preserved for post-approval toggle)
  {
    key: 'map.title',
    tabGroup: 'tab_map',
    label: '연결 지도 제목',
    description: '기업 연결 지도 상단 제목',
    defaultValue: '이슈 · 기업 2차 연결 지도',
    valueType: 'text',
  },
  {
    key: 'map.description',
    tabGroup: 'tab_map',
    label: '연결 지도 안내문',
    description: '구조화 방향 흐름도 탐색 방법 안내',
    defaultValue:
      '발행된 리포트에서 검증된 공급망·원가·병목 연쇄만 누적합니다. 기업 카드를 누르면 다른 이슈로 점프하며 근거 리포트를 확인할 수 있습니다.',
    valueType: 'textarea',
  },
  {
    key: 'map.empty_state',
    tabGroup: 'tab_map',
    label: '연결 지도 빈 결과 안내문',
    description: '필터 조건에 맞는 연결 흐름이 없을 때 문구',
    defaultValue: '조건에 일치하는 연결 흐름이 없습니다. 검색어나 필터를 초기화해 보세요.',
    valueType: 'textarea',
  },

  // Tab 3: Columns (Preserved for post-approval toggle)
  {
    key: 'columns.title',
    tabGroup: 'tab_columns',
    label: '칼럼 탭 제목',
    description: '별도 칼럼 아카이브 상단 제목',
    defaultValue: '에디터 심층 칼럼',
    valueType: 'text',
  },
  {
    key: 'columns.description',
    tabGroup: 'tab_columns',
    label: '칼럼 탭 안내문',
    description: '직접 작성 칼럼 성격 소개',
    defaultValue:
      '단기 속보가 놓치는 산업 구조의 변화와 2차 연쇄 프레임워크를 에디터가 직접 정리한 아카이브입니다.',
    valueType: 'textarea',
  },
  {
    key: 'columns.empty_state',
    tabGroup: 'tab_columns',
    label: '칼럼 빈 결과 안내문',
    description: '조건에 맞는 칼럼이 없을 때 표시 문구',
    defaultValue: '아직 발행된 칼럼이 없거나 선택한 조건에 해당하는 글이 없습니다.',
    valueType: 'textarea',
  },
] as const satisfies readonly SiteTextDefinition[];

export type SiteTextKey = (typeof SITE_TEXT_REGISTRY)[number]['key'];

export type FeatureToggleKey =
  | 'features.enable_map'
  | 'features.enable_company_pages'
  | 'features.enable_columns_tab';

let cachedRegistryMap: Map<string, SiteTextDefinition> | null = null;

function getRegistryMap(): Map<string, SiteTextDefinition> {
  if (!cachedRegistryMap) {
    cachedRegistryMap = new Map<string, SiteTextDefinition>(
      SITE_TEXT_REGISTRY.map((entry) => [entry.key, entry]),
    );
  }
  return cachedRegistryMap;
}

export function getSiteTextDefinition(key: string): SiteTextDefinition | undefined {
  return getRegistryMap().get(key);
}

export function isKnownSiteTextKey(key: string): boolean {
  return getRegistryMap().has(key);
}

export type ResolvedSiteTexts = Record<SiteTextKey, string>;

export function resolveSiteTexts(
  dbRows: Array<{ key: string; custom_value?: string | null; default_value?: string }> = [],
): ResolvedSiteTexts {
  const safeRows = Array.isArray(dbRows) ? dbRows : [];
  const rowMap = new Map<string, (typeof safeRows)[number]>();
  for (const row of safeRows) {
    if (row && typeof row.key === 'string') {
      rowMap.set(row.key, row);
    }
  }
  const resolved: Record<string, string> = {};

  for (const def of SITE_TEXT_REGISTRY) {
    const row = rowMap.get(def.key);
    const rawCustom = typeof row?.custom_value === 'string' ? row.custom_value : null;
    if (def.valueType === 'boolean') {
      const normalized = rawCustom?.trim();
      resolved[def.key] =
        normalized === 'true' || normalized === 'false' ? normalized : def.defaultValue;
    } else if (rawCustom !== null && rawCustom.trim() !== '') {
      resolved[def.key] = rawCustom;
    } else {
      resolved[def.key] = def.defaultValue;
    }
  }

  return resolved as ResolvedSiteTexts;
}

export function isAdEnabled(texts: Record<string, string>): boolean {
  return texts?.['ads.enabled'] === 'true';
}

export function isAdReviewScriptEnabled(texts: Record<string, string>): boolean {
  return texts?.['ads.review_script_enabled'] === 'true';
}

export function isFeatureEnabled(
  texts: Record<string, string>,
  key: FeatureToggleKey,
): boolean {
  return texts?.[key] === 'true';
}

export const GA4_IGNORE_STORAGE_KEY = 'round-ga-ignore';

export function isValidGa4MeasurementId(value: string | undefined | null): boolean {
  return typeof value === 'string' && /^G-[A-Z0-9]{6,16}$/.test(value.trim());
}
