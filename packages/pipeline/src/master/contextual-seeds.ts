import type { CompanyMarket, EntityType, SectorCode } from '@second-order/shared';

export interface MasterCompanySeed {
  id: string;
  entityType: EntityType;
  market: CompanyMarket;
  ticker: string | null;
  tvSymbol: string | null;
  nameKo: string;
  nameEn: string;
  aliases: string[];
  /** Home-exchange tickers that should automatically normalize to a US NYSE/NASDAQ ADR (e.g. TSE:7203 -> NYSE:TM) */
  aliasTickers?: string[];
  sectorCode: SectorCode;
}

/**
 * 비상장 주체이지만 2차 연쇄 효과의 핵심 원인이 되는 참고 엔티티.
 * ticker와 tvSymbol은 반드시 null이며, 투자 종목 상세나 TradingView 위젯에 노출되지 않는다.
 */
export const CONTEXTUAL_ENTITY_SEEDS: readonly MasterCompanySeed[] = [
  {
    id: 'ctx-openai',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: 'OpenAI',
    nameEn: 'OpenAI',
    aliases: ['오픈AI', '오픈에이아이', 'ChatGPT'],
    sectorCode: 'semiconductor_ai',
  },
  {
    id: 'ctx-anthropic',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: 'Anthropic',
    nameEn: 'Anthropic',
    aliases: ['앤스로픽', '앤트로픽', 'Claude'],
    sectorCode: 'semiconductor_ai',
  },
  {
    id: 'ctx-xai',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: 'xAI',
    nameEn: 'xAI',
    aliases: ['엑스에이아이', 'Grok'],
    sectorCode: 'semiconductor_ai',
  },
  {
    id: 'ctx-deepseek',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: 'DeepSeek',
    nameEn: 'DeepSeek',
    aliases: ['딥시크'],
    sectorCode: 'semiconductor_ai',
  },
  {
    id: 'ctx-spacex',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: 'SpaceX',
    nameEn: 'SpaceX',
    aliases: ['스페이스X', '스페이스엑스', 'Starlink', '스타링크'],
    sectorCode: 'defense_shipbuilding',
  },
  {
    id: 'ctx-huawei',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: '화웨이',
    nameEn: 'Huawei',
    aliases: ['Huawei Technologies', '하이실리콘'],
    sectorCode: 'semiconductor_ai',
  },
  {
    id: 'ctx-bytedance',
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo: '바이트댄스',
    nameEn: 'ByteDance',
    aliases: ['TikTok', '틱톡'],
    sectorCode: 'consumer_platform',
  },
];

/**
 * 한·미 및 주요 제3국(일본·중국·홍콩·대만·유럽·중동) 핵심 상장사의 한국어 명칭·별칭 시드.
 * SEC / OpenDART 전체 상장사 동기화 결과와 병합해 한국어 별칭 및 글로벌 티커 매칭률을 극대화한다.
 * 원칙: 해외 상장사 중 미국 주요 거래소(NYSE·NASDAQ) 정식 ADR이 있는 기업은 본국 티커 대신
 *       미국 ADR(예: NYSE:TM, NYSE:TSM, NASDAQ:ASML, NYSE:SONY, NYSE:HMC, NYSE:NVO)을 우선한다.
 *       OTC ADR만 있는 기업(예: 무라타 제작소 TSE:6981)은 본국 정규 거래소 티커를 유지한다.
 */
export const CURATED_LISTED_STOCK_SEEDS: readonly MasterCompanySeed[] = [
  { id: 'us-dell', entityType: 'listed_stock', market: 'US', ticker: 'DELL', tvSymbol: 'NYSE:DELL', nameKo: '델 테크놀로지스', nameEn: 'Dell Technologies', aliases: ['델', 'Dell'], sectorCode: 'semiconductor_ai' },
  { id: 'us-mu', entityType: 'listed_stock', market: 'US', ticker: 'MU', tvSymbol: 'NASDAQ:MU', nameKo: '마이크론 테크놀로지', nameEn: 'Micron Technology', aliases: ['마이크론', 'Micron'], sectorCode: 'semiconductor_ai' },
  { id: 'us-nvda', entityType: 'listed_stock', market: 'US', ticker: 'NVDA', tvSymbol: 'NASDAQ:NVDA', nameKo: '엔비디아', nameEn: 'NVIDIA', aliases: ['Nvidia', '엔비디아'], sectorCode: 'semiconductor_ai' },
  { id: 'us-amd', entityType: 'listed_stock', market: 'US', ticker: 'AMD', tvSymbol: 'NASDAQ:AMD', nameKo: 'AMD', nameEn: 'Advanced Micro Devices', aliases: ['에이엠디'], sectorCode: 'semiconductor_ai' },
  { id: 'us-avgo', entityType: 'listed_stock', market: 'US', ticker: 'AVGO', tvSymbol: 'NASDAQ:AVGO', nameKo: '브로드컴', nameEn: 'Broadcom', aliases: ['Broadcom'], sectorCode: 'semiconductor_ai' },
  { id: 'us-tsm', entityType: 'listed_stock', market: 'US', ticker: 'TSM', tvSymbol: 'NYSE:TSM', nameKo: 'TSMC', nameEn: 'Taiwan Semiconductor Manufacturing', aliases: ['대만반도체', 'TSMC ADR'], aliasTickers: ['TWSE:2330', '2330'], sectorCode: 'semiconductor_ai' },
  { id: 'us-asml', entityType: 'listed_stock', market: 'US', ticker: 'ASML', tvSymbol: 'NASDAQ:ASML', nameKo: 'ASML', nameEn: 'ASML Holding', aliases: ['에이에스엠엘'], aliasTickers: ['EURONEXT:ASML'], sectorCode: 'semiconductor_ai' },
  { id: 'us-arm', entityType: 'listed_stock', market: 'US', ticker: 'ARM', tvSymbol: 'NASDAQ:ARM', nameKo: 'ARM', nameEn: 'Arm Holdings', aliases: ['암홀딩스'], sectorCode: 'semiconductor_ai' },
  { id: 'us-sap', entityType: 'listed_stock', market: 'US', ticker: 'SAP', tvSymbol: 'NYSE:SAP', nameKo: 'SAP', nameEn: 'SAP SE', aliases: ['에스에이피'], aliasTickers: ['XETR:SAP', 'XETRA:SAP'], sectorCode: 'consumer_platform' },
  { id: 'us-tm', entityType: 'listed_stock', market: 'US', ticker: 'TM', tvSymbol: 'NYSE:TM', nameKo: '토요타 자동차', nameEn: 'Toyota Motor', aliases: ['토요타', '도요타', 'Toyota', 'Toyota Motor'], aliasTickers: ['TSE:7203', '7203'], sectorCode: 'mobility_battery' },
  { id: 'us-hmc', entityType: 'listed_stock', market: 'US', ticker: 'HMC', tvSymbol: 'NYSE:HMC', nameKo: '혼다', nameEn: 'Honda Motor', aliases: ['혼다자동차', 'Honda'], aliasTickers: ['TSE:7267', '7267'], sectorCode: 'mobility_battery' },
  { id: 'us-sony', entityType: 'listed_stock', market: 'US', ticker: 'SONY', tvSymbol: 'NYSE:SONY', nameKo: '소니', nameEn: 'Sony Group', aliases: ['소니그룹', 'Sony'], aliasTickers: ['TSE:6758', '6758'], sectorCode: 'consumer_platform' },
  { id: 'us-baba', entityType: 'listed_stock', market: 'US', ticker: 'BABA', tvSymbol: 'NYSE:BABA', nameKo: '알리바바', nameEn: 'Alibaba Group', aliases: ['Alibaba'], aliasTickers: ['HKEX:9988', '9988'], sectorCode: 'consumer_platform' },
  { id: 'us-pdd', entityType: 'listed_stock', market: 'US', ticker: 'PDD', tvSymbol: 'NASDAQ:PDD', nameKo: '핀둬둬', nameEn: 'PDD Holdings', aliases: ['테무', 'Temu'], sectorCode: 'consumer_platform' },
  { id: 'us-msft', entityType: 'listed_stock', market: 'US', ticker: 'MSFT', tvSymbol: 'NASDAQ:MSFT', nameKo: '마이크로소프트', nameEn: 'Microsoft', aliases: ['MS', '마소', 'Microsoft'], sectorCode: 'semiconductor_ai' },
  { id: 'us-amzn', entityType: 'listed_stock', market: 'US', ticker: 'AMZN', tvSymbol: 'NASDAQ:AMZN', nameKo: '아마존', nameEn: 'Amazon.com', aliases: ['Amazon', 'AWS'], sectorCode: 'consumer_platform' },
  { id: 'us-googl', entityType: 'listed_stock', market: 'US', ticker: 'GOOGL', tvSymbol: 'NASDAQ:GOOGL', nameKo: '알파벳', nameEn: 'Alphabet', aliases: ['구글', 'Google'], sectorCode: 'consumer_platform' },
  { id: 'us-meta', entityType: 'listed_stock', market: 'US', ticker: 'META', tvSymbol: 'NASDAQ:META', nameKo: '메타 플랫폼스', nameEn: 'Meta Platforms', aliases: ['메타', '페이스북'], sectorCode: 'consumer_platform' },
  { id: 'us-aapl', entityType: 'listed_stock', market: 'US', ticker: 'AAPL', tvSymbol: 'NASDAQ:AAPL', nameKo: '애플', nameEn: 'Apple', aliases: ['Apple'], sectorCode: 'consumer_platform' },
  { id: 'us-smci', entityType: 'listed_stock', market: 'US', ticker: 'SMCI', tvSymbol: 'NASDAQ:SMCI', nameKo: '슈퍼마이크로컴퓨터', nameEn: 'Super Micro Computer', aliases: ['슈퍼마이크로', 'Supermicro'], sectorCode: 'semiconductor_ai' },
  { id: 'us-vrt', entityType: 'listed_stock', market: 'US', ticker: 'VRT', tvSymbol: 'NYSE:VRT', nameKo: '버티브 홀딩스', nameEn: 'Vertiv Holdings', aliases: ['버티브', 'Vertiv'], sectorCode: 'power_energy' },
  { id: 'us-etn', entityType: 'listed_stock', market: 'US', ticker: 'ETN', tvSymbol: 'NYSE:ETN', nameKo: '이튼', nameEn: 'Eaton Corporation', aliases: ['Eaton', '이튼'], sectorCode: 'power_energy' },
  { id: 'us-gev', entityType: 'listed_stock', market: 'US', ticker: 'GEV', tvSymbol: 'NYSE:GEV', nameKo: 'GE 버노바', nameEn: 'GE Vernova', aliases: ['GE버노바', 'GE Vernova'], sectorCode: 'power_energy' },
  { id: 'us-ceg', entityType: 'listed_stock', market: 'US', ticker: 'CEG', tvSymbol: 'NASDAQ:CEG', nameKo: '컨스텔레이션 에너지', nameEn: 'Constellation Energy', aliases: ['컨스텔레이션'], sectorCode: 'power_energy' },
  { id: 'us-vst', entityType: 'listed_stock', market: 'US', ticker: 'VST', tvSymbol: 'NYSE:VST', nameKo: '비스트라 에너지', nameEn: 'Vistra Corp', aliases: ['비스트라', 'Vistra'], sectorCode: 'power_energy' },
  { id: 'us-lly', entityType: 'listed_stock', market: 'US', ticker: 'LLY', tvSymbol: 'NYSE:LLY', nameKo: '일라이 릴리', nameEn: 'Eli Lilly', aliases: ['릴리', 'Eli Lilly'], sectorCode: 'bio_health' },
  { id: 'us-nvo', entityType: 'listed_stock', market: 'US', ticker: 'NVO', tvSymbol: 'NYSE:NVO', nameKo: '노보 노디스크', nameEn: 'Novo Nordisk', aliases: ['노보노디스크'], aliasTickers: ['OMX:NOVO-B', 'NOVO-B'], sectorCode: 'bio_health' },
  { id: 'us-tsla', entityType: 'listed_stock', market: 'US', ticker: 'TSLA', tvSymbol: 'NASDAQ:TSLA', nameKo: '테슬라', nameEn: 'Tesla', aliases: ['Tesla'], sectorCode: 'mobility_battery' },
  { id: 'us-fcx', entityType: 'listed_stock', market: 'US', ticker: 'FCX', tvSymbol: 'NYSE:FCX', nameKo: '프리포트 맥모란', nameEn: 'Freeport-McMoRan', aliases: ['프리포트', 'Freeport'], sectorCode: 'materials_industrial' },
  { id: 'us-cat', entityType: 'listed_stock', market: 'US', ticker: 'CAT', tvSymbol: 'NYSE:CAT', nameKo: '캐터필러', nameEn: 'Caterpillar', aliases: ['Caterpillar'], sectorCode: 'materials_industrial' },
  { id: 'us-lmt', entityType: 'listed_stock', market: 'US', ticker: 'LMT', tvSymbol: 'NYSE:LMT', nameKo: '록히드 마틴', nameEn: 'Lockheed Martin', aliases: ['록히드마틴'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-005930', entityType: 'listed_stock', market: 'KR', ticker: '005930', tvSymbol: 'KRX:005930', nameKo: '삼성전자', nameEn: 'Samsung Electronics', aliases: ['삼전', 'Samsung', '삼성'], sectorCode: 'semiconductor_ai' },
  { id: 'kr-009150', entityType: 'listed_stock', market: 'KR', ticker: '009150', tvSymbol: 'KRX:009150', nameKo: '삼성전기', nameEn: 'Samsung Electro-Mechanics', aliases: ['SEMCO', 'Samsung Electro-Mechanics'], sectorCode: 'materials_industrial' },
  { id: 'kr-000660', entityType: 'listed_stock', market: 'KR', ticker: '000660', tvSymbol: 'KRX:000660', nameKo: 'SK하이닉스', nameEn: 'SK hynix', aliases: ['하이닉스', '하닉', 'SK Hynix', '에스케이하이닉스'], sectorCode: 'semiconductor_ai' },
  { id: 'kr-042700', entityType: 'listed_stock', market: 'KR', ticker: '042700', tvSymbol: 'KRX:042700', nameKo: '한미반도체', nameEn: 'HANMI Semiconductor', aliases: ['한미반'], sectorCode: 'semiconductor_ai' },
  { id: 'kr-267260', entityType: 'listed_stock', market: 'KR', ticker: '267260', tvSymbol: 'KRX:267260', nameKo: 'HD현대일렉트릭', nameEn: 'HD Hyundai Electric', aliases: ['현대일렉트릭', 'HD현대일렉'], sectorCode: 'power_energy' },
  { id: 'kr-010120', entityType: 'listed_stock', market: 'KR', ticker: '010120', tvSymbol: 'KRX:010120', nameKo: 'LS ELECTRIC', nameEn: 'LS Electric', aliases: ['LS일렉트릭', '엘에스일렉트릭'], sectorCode: 'power_energy' },
  { id: 'kr-298040', entityType: 'listed_stock', market: 'KR', ticker: '298040', tvSymbol: 'KRX:298040', nameKo: '효성중공업', nameEn: 'Hyosung Heavy Industries', aliases: ['효성중'], sectorCode: 'power_energy' },
  { id: 'kr-034020', entityType: 'listed_stock', market: 'KR', ticker: '034020', tvSymbol: 'KRX:034020', nameKo: '두산에너빌리티', nameEn: 'Doosan Enerbility', aliases: ['두산에너빌', '두빌'], sectorCode: 'power_energy' },
  { id: 'kr-207940', entityType: 'listed_stock', market: 'KR', ticker: '207940', tvSymbol: 'KRX:207940', nameKo: '삼성바이오로직스', nameEn: 'Samsung Biologics', aliases: ['삼바', '삼성바이오'], sectorCode: 'bio_health' },
  { id: 'kr-068270', entityType: 'listed_stock', market: 'KR', ticker: '068270', tvSymbol: 'KRX:068270', nameKo: '셀트리온', nameEn: 'Celltrion', aliases: ['Celltrion'], sectorCode: 'bio_health' },
  { id: 'kr-329180', entityType: 'listed_stock', market: 'KR', ticker: '329180', tvSymbol: 'KRX:329180', nameKo: 'HD현대중공업', nameEn: 'HD Hyundai Heavy Industries', aliases: ['현대중공업'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-010140', entityType: 'listed_stock', market: 'KR', ticker: '010140', tvSymbol: 'KRX:010140', nameKo: '삼성중공업', nameEn: 'Samsung Heavy Industries', aliases: ['Samsung Heavy', 'Samsung Heavy Industries'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-042660', entityType: 'listed_stock', market: 'KR', ticker: '042660', tvSymbol: 'KRX:042660', nameKo: '한화오션', nameEn: 'Hanwha Ocean', aliases: ['대우조선해양'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-012450', entityType: 'listed_stock', market: 'KR', ticker: '012450', tvSymbol: 'KRX:012450', nameKo: '한화에어로스페이스', nameEn: 'Hanwha Aerospace', aliases: ['한화에어로'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-064350', entityType: 'listed_stock', market: 'KR', ticker: '064350', tvSymbol: 'KRX:064350', nameKo: '현대로템', nameEn: 'Hyundai Rotem', aliases: ['로템'], sectorCode: 'defense_shipbuilding' },
  { id: 'kr-373220', entityType: 'listed_stock', market: 'KR', ticker: '373220', tvSymbol: 'KRX:373220', nameKo: 'LG에너지솔루션', nameEn: 'LG Energy Solution', aliases: ['엘지엔솔', 'LG엔솔'], sectorCode: 'mobility_battery' },
  { id: 'kr-006400', entityType: 'listed_stock', market: 'KR', ticker: '006400', tvSymbol: 'KRX:006400', nameKo: '삼성SDI', nameEn: 'Samsung SDI', aliases: ['삼성에스디아이'], sectorCode: 'mobility_battery' },
  { id: 'kr-005380', entityType: 'listed_stock', market: 'KR', ticker: '005380', tvSymbol: 'KRX:005380', nameKo: '현대자동차', nameEn: 'Hyundai Motor', aliases: ['현대차'], sectorCode: 'mobility_battery' },
  { id: 'kr-000270', entityType: 'listed_stock', market: 'KR', ticker: '000270', tvSymbol: 'KRX:000270', nameKo: '기아', nameEn: 'Kia', aliases: ['기아차', 'Kia Corp'], sectorCode: 'mobility_battery' },
  { id: 'kr-035420', entityType: 'listed_stock', market: 'KR', ticker: '035420', tvSymbol: 'KRX:035420', nameKo: 'NAVER', nameEn: 'Naver', aliases: ['네이버'], sectorCode: 'consumer_platform' },
  { id: 'kr-035720', entityType: 'listed_stock', market: 'KR', ticker: '035720', tvSymbol: 'KRX:035720', nameKo: '카카오', nameEn: 'Kakao', aliases: ['Kakao'], sectorCode: 'consumer_platform' },
  { id: 'kr-005490', entityType: 'listed_stock', market: 'KR', ticker: '005490', tvSymbol: 'KRX:005490', nameKo: 'POSCO홀딩스', nameEn: 'POSCO Holdings', aliases: ['포스코', '포스코홀딩스'], sectorCode: 'materials_industrial' },
  { id: 'kr-010130', entityType: 'listed_stock', market: 'KR', ticker: '010130', tvSymbol: 'KRX:010130', nameKo: '고려아연', nameEn: 'Korea Zinc', aliases: ['Korea Zinc'], sectorCode: 'materials_industrial' },
  // Verified 3rd-country listed stocks (Japan, Taiwan, China, Hong Kong, Europe, Middle East)
  { id: 'ctx-murata', entityType: 'listed_stock', market: 'GLOBAL', ticker: '6981', tvSymbol: 'TSE:6981', nameKo: '무라타 제작소', nameEn: 'Murata Manufacturing', aliases: ['무라타', '무라타제작소', 'Murata'], sectorCode: 'materials_industrial' },
  { id: 'ctx-tel', entityType: 'listed_stock', market: 'GLOBAL', ticker: '8035', tvSymbol: 'TSE:8035', nameKo: '도쿄일렉트론', nameEn: 'Tokyo Electron', aliases: ['TEL', 'Tokyo Electron Limited'], sectorCode: 'semiconductor_ai' },
  { id: 'ctx-catl', entityType: 'listed_stock', market: 'GLOBAL', ticker: '300750', tvSymbol: 'SZSE:300750', nameKo: 'CATL', nameEn: 'Contemporary Amperex Technology', aliases: ['닝더스다이', 'CATL 배터리'], sectorCode: 'mobility_battery' },
  { id: 'ctx-byd', entityType: 'listed_stock', market: 'GLOBAL', ticker: '1211', tvSymbol: 'HKEX:1211', nameKo: 'BYD', nameEn: 'BYD Company', aliases: ['비야디'], sectorCode: 'mobility_battery' },
  { id: 'ctx-airbus', entityType: 'listed_stock', market: 'GLOBAL', ticker: 'AIR', tvSymbol: 'EURONEXT:AIR', nameKo: '에어버스', nameEn: 'Airbus', aliases: ['Airbus SE'], sectorCode: 'defense_shipbuilding' },
  { id: 'ctx-aramco', entityType: 'listed_stock', market: 'GLOBAL', ticker: '2222', tvSymbol: 'TADAWUL:2222', nameKo: '사우디 아람코', nameEn: 'Saudi Aramco', aliases: ['아람코', 'Aramco'], sectorCode: 'power_energy' },
  { id: 'global-twse-2327', entityType: 'listed_stock', market: 'GLOBAL', ticker: '2327', tvSymbol: 'TWSE:2327', nameKo: '야게오', nameEn: 'Yageo Corporation', aliases: ['야게오', 'Yageo'], sectorCode: 'materials_industrial' },
];
