import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'apps', 'web', 'public', 'og');

const FONT_STYLESHEET_LINKS = `
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" crossorigin="anonymous" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Noto+Serif+KR:wght@600;700&display=swap" />
`;

const BASE_CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 1200px;
  height: 630px;
  overflow: hidden;
  background: #FAF9F5;
  color: #141413;
  font-family: 'Pretendard Variable', 'Pretendard', 'Noto Sans CJK KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif;
  -webkit-font-smoothing: antialiased;
}
.sheet {
  position: relative;
  width: 1200px;
  height: 630px;
  background: #FAF9F5;
  padding: 54px 72px 46px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 22px;
  border-bottom: 1.5px solid #141413;
}
.brand {
  display: flex;
  align-items: center;
  gap: 14px;
}
.brand-name {
  font-family: 'Noto Serif KR', 'Noto Serif CJK KR', 'Malgun Gothic', serif;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: #141413;
}
.brand-sep {
  width: 1px;
  height: 18px;
  background: #C9C3B6;
}
.brand-section {
  font-size: 19px;
  font-weight: 600;
  color: #545049;
}
.header-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 600;
  color: var(--accent-text, var(--accent, #B84D33));
}
.header-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--accent, #D96B4F);
  flex-shrink: 0;
}
.body {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 56px;
  padding: 28px 0;
}
.copy {
  flex: 1;
  min-width: 0;
}
.eyebrow {
  font-size: 18px;
  font-weight: 700;
  color: var(--accent-text, var(--accent, #B84D33));
  margin-bottom: 16px;
  letter-spacing: -0.01em;
}
.title {
  font-family: 'Noto Serif KR', 'Noto Serif CJK KR', 'Malgun Gothic', serif;
  font-size: 56px;
  font-weight: 700;
  line-height: 1.24;
  letter-spacing: -0.035em;
  color: #141413;
  word-break: keep-all;
}
.subtitle {
  margin-top: 22px;
  font-size: 24px;
  font-weight: 500;
  line-height: 1.54;
  color: #545049;
  word-break: keep-all;
}
.visual {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.footer {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-top: 20px;
  border-top: 1px solid #DCD7CA;
}
.footer-tagline {
  font-size: 17.5px;
  font-weight: 500;
  color: #706B62;
}
.footer-domain {
  font-family: 'JetBrains Mono', monospace;
  font-size: 18.5px;
  font-weight: 700;
  color: #141413;
  letter-spacing: -0.01em;
}
.mono {
  font-family: 'JetBrains Mono', monospace;
}
`;

const ROUND_MARK_SVG = `
<svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M 27.17 24.42 A 11.2 11.2 0 1 1 25.20 9.42" stroke="#D96B4F" stroke-width="5.2" stroke-linecap="round" />
  <circle cx="27.6" cy="16.4" r="3.4" fill="#141413" />
</svg>
`;

export function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOrbitGraphic(accentHex, centerMain, centerSub) {
  const safeMain = String(centerMain ?? '');
  const mainFontSize =
    safeMain.length > 4 ? '28' : /[\uAC00-\uD7A3]/.test(safeMain) && safeMain.length >= 4 ? '30' : '40';
  return `
  <svg width="248" height="248" viewBox="0 0 248 248" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="124" cy="124" r="108" fill="#F4F2EB" stroke="#DCD7CA" stroke-width="2" />
    <path d="M 192 174 A 86 86 0 1 1 180 62" stroke="${accentHex}" stroke-width="14" stroke-linecap="round" />
    <circle cx="195" cy="116" r="11" fill="#141413" />
    <text x="124" y="${centerSub ? '118' : '132'}" text-anchor="middle" fill="#141413" font-size="${mainFontSize}" font-weight="700" font-family="'JetBrains Mono', 'Pretendard Variable', 'Noto Sans CJK KR', sans-serif">${escapeHtml(safeMain)}</text>
    ${centerSub ? `<text x="124" y="150" text-anchor="middle" fill="#545049" font-size="18" font-weight="600" font-family="'Pretendard Variable', 'Noto Sans CJK KR', 'Malgun Gothic', sans-serif">${escapeHtml(centerSub)}</text>` : ''}
  </svg>
  `;
}

function buildLifeCurveGraphic(accentHex) {
  return `
  <svg width="276" height="224" viewBox="0 0 276 224" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="272" height="220" rx="18" fill="#F4F2EB" stroke="#DCD7CA" stroke-width="2" />
    <line x1="28" y1="60" x2="248" y2="60" stroke="#E0DBD0" stroke-width="1.5" />
    <line x1="28" y1="114" x2="248" y2="114" stroke="#E0DBD0" stroke-width="1.5" />
    <line x1="28" y1="168" x2="248" y2="168" stroke="#E0DBD0" stroke-width="1.5" />
    <path d="M 32 164 C 78 158, 114 136, 152 122 C 188 108, 214 96, 244 84" stroke="#9B9488" stroke-width="3" stroke-dasharray="7 6" fill="none" />
    <path d="M 32 168 C 72 162, 102 146, 134 118 C 166 90, 200 66, 244 44" stroke="${accentHex}" stroke-width="6" stroke-linecap="round" fill="none" />
    <circle cx="134" cy="118" r="7" fill="#FAF9F5" stroke="#141413" stroke-width="4" />
    <circle cx="244" cy="44" r="8" fill="#141413" />
    <text x="32" y="198" fill="#706B62" font-size="15" font-weight="700" font-family="'JetBrains Mono', monospace">0</text>
    <text x="220" y="198" fill="#141413" font-size="15" font-weight="700" font-family="'JetBrains Mono', monospace">100</text>
  </svg>
  `;
}

function buildGradeGraphic(grade, bgHex, caption) {
  return `
  <div style="display:flex;flex-direction:column;align-items:center;gap:16px;">
    <div style="width:196px;height:196px;border-radius:999px;background:${bgHex};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:108px;font-weight:700;line-height:1;">
      ${escapeHtml(grade)}
    </div>
    <div style="font-size:19px;font-weight:700;color:#545049;">${escapeHtml(caption)}</div>
  </div>
  `;
}

function buildSectorBarsGraphic(accentHex, ticker) {
  return `
  <svg width="268" height="224" viewBox="0 0 268 224" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="264" height="220" rx="18" fill="#F4F2EB" stroke="#DCD7CA" stroke-width="2" />
    <text x="26" y="42" fill="#545049" font-size="15" font-weight="700" font-family="'JetBrains Mono', monospace">${escapeHtml(ticker)}</text>
    <rect x="26" y="58" width="216" height="22" rx="6" fill="#E6E1D6" />
    <rect x="26" y="58" width="184" height="22" rx="6" fill="${accentHex}" />
    <rect x="26" y="96" width="216" height="22" rx="6" fill="#E6E1D6" />
    <rect x="26" y="96" width="136" height="22" rx="6" fill="#B6AFA2" />
    <rect x="26" y="134" width="216" height="22" rx="6" fill="#E6E1D6" />
    <rect x="26" y="134" width="98" height="22" rx="6" fill="#C9C3B6" />
    <rect x="26" y="172" width="216" height="22" rx="6" fill="#E6E1D6" />
    <rect x="26" y="172" width="66" height="22" rx="6" fill="#DCD7CA" />
  </svg>
  `;
}

function buildResearchNodesGraphic(accentHex) {
  return `
  <svg width="252" height="224" viewBox="0 0 252 224" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="248" height="220" rx="18" fill="#F4F2EB" stroke="#DCD7CA" stroke-width="2" />
    <line x1="68" y1="74" x2="184" y2="66" stroke="#C9C3B6" stroke-width="3" />
    <line x1="68" y1="74" x2="128" y2="154" stroke="${accentHex}" stroke-width="4" />
    <line x1="184" y1="66" x2="128" y2="154" stroke="#C9C3B6" stroke-width="3" />
    <circle cx="68" cy="74" r="22" fill="${accentHex}" />
    <circle cx="184" cy="66" r="16" fill="#141413" />
    <circle cx="128" cy="154" r="28" fill="#FAF9F5" stroke="${accentHex}" stroke-width="6" />
    <circle cx="128" cy="154" r="8" fill="#141413" />
  </svg>
  `;
}

const SHEET_BG_HEX = '#FAF9F5';
const MIN_TEXT_CONTRAST = 4.6;
const BRAND_TEXT_OVERRIDES = {
  '#D96B4F': '#B84D33',
};

export function parseHexRgb(hex) {
  const clean = String(hex).trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(fgHex, bgHex = SHEET_BG_HEX) {
  const l1 = relativeLuminance(parseHexRgb(fgHex));
  const l2 = relativeLuminance(parseHexRgb(bgHex));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function ensureAccessibleTextHex(hex, bgHex = SHEET_BG_HEX, minContrast = MIN_TEXT_CONTRAST) {
  const rgb = parseHexRgb(hex);
  const norm = rgbToHex(rgb);
  const safeMinContrast =
    typeof minContrast === 'number' && Number.isFinite(minContrast) && minContrast > 1 && minContrast <= 21
      ? minContrast
      : MIN_TEXT_CONTRAST;
  const override = BRAND_TEXT_OVERRIDES[norm];
  if (override && getContrastRatio(override, bgHex) >= safeMinContrast) {
    return override;
  }
  if (getContrastRatio(norm, bgHex) >= safeMinContrast) {
    return norm;
  }
  const [r, g, b] = rgb;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    const candidate = rgbToHex([r * mid, g * mid, b * mid]);
    if (getContrastRatio(candidate, bgHex) >= safeMinContrast) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return rgbToHex([r * lo, g * lo, b * lo]);
}

export function renderHtml(card) {
  if (!card || typeof card !== 'object') {
    throw new Error('Invalid OG card specification');
  }
  const accentHex = rgbToHex(parseHexRgb(card.accentHex));
  const accentTextHex = ensureAccessibleTextHex(accentHex, SHEET_BG_HEX);
  if (getContrastRatio(accentTextHex, SHEET_BG_HEX) < 4.5) {
    throw new Error(`OG card ${card.relPath} failed WCAG AA text contrast for ${accentTextHex}`);
  }
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  ${FONT_STYLESHEET_LINKS}
  <style>${BASE_CSS}</style>
</head>
<body>
  <div class="sheet" style="--accent: ${accentHex}; --accent-text: ${accentTextHex};">
    <div class="header">
      <div class="brand">
        ${ROUND_MARK_SVG}
        <span class="brand-name">라운드</span>
        <span class="brand-sep"></span>
        <span class="brand-section">${escapeHtml(card.section)}</span>
      </div>
      <div class="header-meta"><span class="header-dot"></span>${escapeHtml(card.headerMeta)}</div>
    </div>
    <div class="body">
      <div class="copy">
        <div class="eyebrow">${escapeHtml(card.eyebrow)}</div>
        <h1 class="title">${card.titleHtml}</h1>
        <p class="subtitle">${escapeHtml(card.subtitle)}</p>
      </div>
      <div class="visual">${card.visualHtml}</div>
    </div>
    <div class="footer">
      <span class="footer-tagline">${escapeHtml(card.footerLeft)}</span>
      <span class="footer-domain">${escapeHtml(card.domain)}</span>
    </div>
  </div>
</body>
</html>`;
}

const GRADE_SPECS = [
  { grade: 'S', bg: '#1F8A5B', caption: '최상위 절세 구간' },
  { grade: 'A', bg: '#2B5CE6', caption: '우수 절세 구간' },
  { grade: 'B', bg: '#D96B4F', caption: '표준 절세 구간' },
  { grade: 'C', bg: '#B66E12', caption: '개선 여지 구간' },
  { grade: 'D', bg: '#57534E', caption: '기본 점검 구간' },
];

const HOME_SECTORS = [
  { ticker: 'XLK', label: '기술·반도체', accentHex: '#2B5CE6', holdings: '엔비디아, 애플, 마이크로소프트' },
  { ticker: 'XLV', label: '바이오·헬스', accentHex: '#1E8A7A', holdings: '일라이 릴리, 유나이티드헬스, J&J' },
  { ticker: 'XLF', label: '금융', accentHex: '#8C5A3C', holdings: '버크셔 해서웨이, JP모건, 비자' },
  { ticker: 'XLE', label: '에너지', accentHex: '#C87D18', holdings: '엑슨모빌, 셰브론, 코노코필립스' },
  { ticker: 'XLI', label: '산업·방산', accentHex: '#475569', holdings: 'GE 에어로스페이스, 캐터필러, RTX' },
  { ticker: 'XLY', label: '경기소비', accentHex: '#C95248', holdings: '아마존, 테슬라, 홈디포' },
  { ticker: 'XLU', label: '전력·유틸', accentHex: '#2A8C58', holdings: '넥스트에라, 컨스텔레이션, 듀크 에너지' },
  { ticker: 'XLC', label: '플랫폼·통신', accentHex: '#6B58B8', holdings: '메타, 알파벳(구글), 넷플릭스' },
  { ticker: 'XLB', label: '소재', accentHex: '#5C677D', holdings: '린데, 프리포트 맥모란, 뉴몬트' },
];

const LIFE_AXES = [
  { id: 'ordinary_steady', label: '평범한 일상 완주', sub: '같은 출발선에서 나만의 선택을 비교해 보세요', accentHex: '#D96B4F' },
  { id: 'family_warmth', label: '가족과 시간 중심', sub: '자산과 일상의 균형, 같은 조건으로 도전하기', accentHex: '#C87D18' },
  { id: 'home_roots', label: '내 집과 정착 중심', sub: '주거와 자산 선택의 갈림길, 같은 출발선 도전', accentHex: '#8C5A3C' },
  { id: 'career_craft', label: '일과 실력 중심', sub: '소득 역량과 커리어 선택, 같은 조건으로 비교', accentHex: '#475569' },
  { id: 'compound_investor', label: '장기 복리 투자', sub: '시간과 복리의 결과, 같은 출발선에서 도전하기', accentHex: '#1F8A5B' },
  { id: 'entrepreneur_builder', label: '창업과 사업 도전', sub: '위험과 기회의 갈림길, 같은 출발선에서 비교', accentHex: '#2B5CE6' },
  { id: 'crisis_survivor', label: '격변과 재기 돌파', sub: '폭락장과 위기를 건넌 기록, 같은 조건 도전', accentHex: '#C95248' },
  { id: 'minimal_freedom', label: '소박한 자립과 여유', sub: '생활비와 자유의 균형, 같은 출발선에서 비교', accentHex: '#1E8A7A' },
  { id: 'late_care_giver', label: '돌봄과 책임의 삶', sub: '가족과 노후의 선택, 같은 조건으로 도전하기', accentHex: '#6B58B8' },
  { id: 'bio_longevity', label: '초장수 바이오 시대', sub: '100세 너머의 생애 선택, 같은 출발선 도전', accentHex: '#2A8C58' },
];

const RESEARCH_SECTORS = [
  { code: 'semiconductor_ai', label: '반도체·AI', accentHex: '#2B5CE6', sub: '공급망 병목이 관련 상장사 실적으로 이어지는 지점을 봅니다' },
  { code: 'power_energy', label: '전력·에너지', accentHex: '#C87D18', sub: '전력망 투자와 에너지 가격, 관련 기업 실적을 함께 읽습니다' },
  { code: 'bio_health', label: '바이오·헬스', accentHex: '#1E8A7A', sub: '신약 임상 일정과 헬스케어 기업 매출을 숫자로 확인합니다' },
  { code: 'defense_shipbuilding', label: '방산·조선', accentHex: '#475569', sub: '방산, 조선 기업 수주 잔고와 이익 추이를 나란히 비교합니다' },
  { code: 'mobility_battery', label: '모빌리티·배터리', accentHex: '#2A8C58', sub: '전기차 공급망과 배터리 원가, 관련 기업 마진을 함께 봅니다' },
  { code: 'consumer_platform', label: '소비·플랫폼', accentHex: '#C95248', sub: '소비 움직임과 플랫폼 기업 매출, 이익을 숫자로 확인합니다' },
  { code: 'materials_industrial', label: '소재·산업재', accentHex: '#6B58B8', sub: '원자재 가격과 산업재 기업 원가 부담을 나란히 봅니다' },
  { code: 'macro_shift', label: '거시·금융', accentHex: '#8C5A3C', sub: '금리와 환율이 금융 업종 실적에 주는 영향을 확인합니다' },
  { code: 'other', label: '리서치 노트', accentHex: '#D96B4F', sub: '관련 상장사와 핵심 숫자, 체크포인트를 이어서 읽습니다' },
];

export function buildAllCardSpecs() {
  const cards = [];

  // 1. Base & Hub pages (10)
  cards.push(
    {
      relPath: 'home.png',
      section: '라운드 홈',
      headerMeta: '시장 자금 흐름',
      eyebrow: '다르게 보는 주식과 세상',
      titleHtml: '오늘 미국 섹터 흐름과<br/>연결 기업 리서치',
      subtitle: '9개 미국 섹터 자금 이동부터 절세 계산기, 투자 인생까지 한곳에서 봅니다',
      accentHex: '#D96B4F',
      visualHtml: buildOrbitGraphic('#D96B4F', 'ROUND', '9개 섹터'),
      footerLeft: '다르게 보는 주식과 세상',
      domain: 'roundfolio.net',
    },
    {
      relPath: 'investor-life.png',
      section: '투자 인생 시뮬레이션',
      headerMeta: '0세부터 한 평생',
      eyebrow: '같은 출발선, 다른 선택',
      titleHtml: '이번 생은 몇 년도,<br/>어느 동네에서 시작될까',
      subtitle: '출생 조건은 고를 수 없지만 투자와 삶의 선택은 내 몫입니다',
      accentHex: '#D96B4F',
      visualHtml: buildLifeCurveGraphic('#D96B4F'),
      footerLeft: '통계 기반 가상 생애 시뮬레이션',
      domain: 'roundfolio.net/investor-life',
    },
    {
      relPath: 'tools.png',
      section: '투자 계산기',
      headerMeta: '2026년 세법 기준',
      eyebrow: '원금 노출 없는 절세 비교',
      titleHtml: '해외주식 양도세와 절세계좌<br/>배당 건보료 한 번에 비교',
      subtitle: '손익통산, 연금저축과 ISA, 금융소득 2,000만 원과 건보료까지 바로 계산합니다',
      accentHex: '#2B5CE6',
      visualHtml: buildOrbitGraphic('#2B5CE6', 'TAX', '절세 계산기'),
      footerLeft: '참고용 지표이며 매매 권유가 아닙니다',
      domain: 'roundfolio.net/tools',
    },
    {
      relPath: 'tools-us-stock-tax.png',
      section: '해외주식 양도소득세 계산기',
      headerMeta: '2026년 세법 기준',
      eyebrow: '손익통산, 분할 익절, 배우자 증여',
      titleHtml: '올해 해외주식 양도세,<br/>얼마나 줄일 수 있을까',
      subtitle: '전략 스위치를 켜고 세금 방어율과 내 절세 등급을 확인합니다',
      accentHex: '#D96B4F',
      visualHtml: buildGradeGraphic('S', '#1F8A5B', '세금 방어 성적표'),
      footerLeft: '원금과 종목은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/us-stock-tax',
    },
    {
      relPath: 'tools-tax-saving-accounts.png',
      section: '연금저축 ISA 비교 계산기',
      headerMeta: '연금저축, ISA, 직투',
      eyebrow: '세후 실수령액 장기 비교',
      titleHtml: '연금저축과 ISA, 미국 직투<br/>15년 뒤 세후 차이는',
      subtitle: '총급여 구간과 투자 기간별 4가지 계좌 전략을 나란히 비교합니다',
      accentHex: '#1F8A5B',
      visualHtml: buildGradeGraphic('S', '#1F8A5B', '계좌 전략 성적표'),
      footerLeft: '원금과 종목은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/tax-saving-accounts',
    },
    {
      relPath: 'tools-dividend-tax.png',
      section: '배당소득세 건보료 계산기',
      headerMeta: '2026년 세법·건보 기준',
      eyebrow: '금융소득 2,000만 · 건보 7.19%',
      titleHtml: '배당금 2,000만 원 넘으면<br/>세금과 건보료 얼마나 뛸까',
      subtitle: '국내·미국 배당 종합과세, 2026 고배당 분리과세, 피부양자 탈락 여부를 한 번에 계산합니다',
      accentHex: '#2B5CE6',
      visualHtml: buildOrbitGraphic('#2B5CE6', 'DIV', '배당세·건보료'),
      footerLeft: '입력 금액은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/dividend-tax',
    },
    {
      relPath: 'tools-us-etf-real-cost.png',
      section: '국내상장 미국 ETF 실부담비용 비교기',
      headerMeta: '금융투자협회 공시 기준',
      eyebrow: 'S&P500, 나스닥100, 배당 5사 실부담비용률',
      titleHtml: '미국 ETF 총보수 말고<br/>실부담비용 얼마나 다를까',
      subtitle: '운용사 5곳 실부담비용률과 직투, ISA, 연금저축 15년 세후 차이를 비교합니다',
      accentHex: '#1E8A7A',
      visualHtml: buildOrbitGraphic('#1E8A7A', 'ETF', '실부담비용률'),
      footerLeft: '입력 금액은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/us-etf-real-cost',
    },
    {
      relPath: 'tools-productive-isa.png',
      section: '2027 생산적금융 ISA 비교기',
      headerMeta: '2027년 시행 세법 기준',
      eyebrow: '전액 비과세, 청년 소득공제, 중복 배분',
      titleHtml: '생산적금융 ISA와 중개형<br/>어떻게 나눠 담을까',
      subtitle: '중개형 ISA 중복 보유 시 전액 비과세와 청년 소득공제, 세후 잔고를 비교합니다',
      accentHex: '#1F8A5B',
      visualHtml: buildOrbitGraphic('#1F8A5B', 'ISA', '2계좌 배분'),
      footerLeft: '입력 금액은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/productive-isa',
    },
    {
      relPath: 'tools-dependent-1m-check.png',
      section: '연말정산 부양가족 100만 판정기',
      headerMeta: '소득세법 제50조 기준',
      eyebrow: '기본공제, 자녀공제, 예외 항목 판정',
      titleHtml: '해외주식 100만 원 넘으면<br/>부양가족 공제 얼마나 빠질까',
      subtitle: '배우자와 자녀 해외주식 차익, 배당 합산, 의료비와 등록금 예외까지 판정합니다',
      accentHex: '#D96B4F',
      visualHtml: buildOrbitGraphic('#D96B4F', '100만', '부양가족 기준'),
      footerLeft: '입력 금액은 외부로 전송되지 않습니다',
      domain: 'roundfolio.net/tools/dependent-1m-check',
    },
    {
      relPath: 'research.png',
      section: '리서치 노트',
      headerMeta: '연결 기업 분석',
      eyebrow: '표면 뉴스 다음의 흐름',
      titleHtml: '산업 변화와 연결 기업,<br/>체크포인트까지 한눈에',
      subtitle: '관심 주제를 골라 관련 상장사와 핵심 숫자를 이어서 읽습니다',
      accentHex: '#D96B4F',
      visualHtml: buildResearchNodesGraphic('#D96B4F'),
      footerLeft: '다르게 보는 주식과 세상',
      domain: 'roundfolio.net/research',
    },
  );

  // 2. Home Sector Flow cards (9)
  for (const s of HOME_SECTORS) {
    cards.push({
      relPath: `home-sector-${s.ticker.toLowerCase()}.png`,
      section: '미국 섹터 자금 흐름',
      headerMeta: `${s.ticker} 섹터 리더`,
      eyebrow: '오늘 미국 시장 자금 이동',
      titleHtml: `${escapeHtml(s.label)} 섹터 중심<br/>미국 자금 흐름 보기`,
      subtitle: `대표 종목 ${s.holdings}`,
      accentHex: s.accentHex,
      visualHtml: buildSectorBarsGraphic(s.accentHex, s.ticker),
      footerLeft: '참고용 지표이며 매매 권유가 아닙니다',
      domain: 'roundfolio.net',
    });
  }

  // 3. Investor Life 10 life axes (10)
  for (const axis of LIFE_AXES) {
    cards.push({
      relPath: `life/${axis.id}.png`,
      section: '투자 인생 도전장',
      headerMeta: '같은 출발선 비교',
      eyebrow: '친구의 투자 인생 기록',
      titleHtml: `${escapeHtml(axis.label)}<br/>같은 출발선 도전하기`,
      subtitle: axis.sub,
      accentHex: axis.accentHex,
      visualHtml: buildLifeCurveGraphic(axis.accentHex),
      footerLeft: '같은 출생 조건으로 내 선택과 비교해 보세요',
      domain: 'roundfolio.net/investor-life',
    });
  }

  // 4. Calculator Grades: us-stock-tax (5) + tax-saving-accounts (5) = 10
  for (const g of GRADE_SPECS) {
    cards.push({
      relPath: `tools/us-stock-tax-${g.grade.toLowerCase()}.png`,
      section: '해외주식 양도소득세 성적표',
      headerMeta: '원금 비노출 공유',
      eyebrow: '양도세 방어 전략 결과',
      titleHtml: `해외주식 양도세<br/>방어 ${g.grade}등급 성적표`,
      subtitle: '원금과 금액 없이 세금 방어율과 전략만 비교해 보세요',
      accentHex: g.bg,
      visualHtml: buildGradeGraphic(g.grade, g.bg, g.caption),
      footerLeft: '실제 원금과 차익은 링크에 포함되지 않습니다',
      domain: 'roundfolio.net/tools/us-stock-tax',
    });

    cards.push({
      relPath: `tools/tax-saving-accounts-${g.grade.toLowerCase()}.png`,
      section: '절세계좌 전략 성적표',
      headerMeta: '원금 비노출 공유',
      eyebrow: '연금저축, ISA, 미국 직투 비교',
      titleHtml: `절세계좌 전략<br/>효율 ${g.grade}등급 성적표`,
      subtitle: '월 투자금 노출 없이 직투 대비 세후 우위 비율만 비교해 보세요',
      accentHex: g.bg,
      visualHtml: buildGradeGraphic(g.grade, g.bg, g.caption),
      footerLeft: '실제 투자 원금은 링크에 포함되지 않습니다',
      domain: 'roundfolio.net/tools/tax-saving-accounts',
    });
  }

  // 5. Research Sector cards (9)
  for (const r of RESEARCH_SECTORS) {
    const isOther = r.code === 'other';
    cards.push({
      relPath: `research-${r.code}.png`,
      section: '라운드 리서치',
      headerMeta: r.label,
      eyebrow: isOther ? '라운드 리서치 노트' : `${r.label} 리서치 노트`,
      titleHtml: isOther
        ? '표면 뉴스 너머<br/>연결 기업과 시장 흐름'
        : `표면 뉴스 너머<br/>${escapeHtml(r.label)} 연결 흐름`,
      subtitle: r.sub,
      accentHex: r.accentHex,
      visualHtml: buildResearchNodesGraphic(r.accentHex),
      footerLeft: '다르게 보는 주식과 세상',
      domain: 'roundfolio.net/research',
    });
  }

  return cards;
}

export function parseOnlyArg(argv) {
  if (!Array.isArray(argv)) return null;
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--only') {
      const next = argv[i + 1];
      if (typeof next !== 'string' || !next.trim() || next.startsWith('--') || next.includes('\0')) {
        throw new Error('Missing value for --only (expected relative OG asset path, e.g. home.png)');
      }
      return next.trim().replace(/\\/g, '/');
    }
    if (typeof token === 'string' && token.startsWith('--only=')) {
      const value = token.slice('--only='.length).trim();
      if (!value || value.includes('\0')) {
        throw new Error('Missing value for --only= (expected relative OG asset path, e.g. home.png)');
      }
      return value.replace(/\\/g, '/');
    }
  }
  return null;
}

function isDirectCliExecution() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
}

async function main() {
  const onlyRelPath = parseOnlyArg(process.argv.slice(2));
  const allCards = buildAllCardSpecs();
  const cards = onlyRelPath ? allCards.filter((c) => c.relPath === onlyRelPath) : allCards;
  if (cards.length === 0) {
    throw new Error(`No OG card matched --only ${onlyRelPath}`);
  }
  console.log(`[og:generate] Rendering ${cards.length} static 1200x630 PNG assets...`);

  await fs.mkdir(path.join(OUTPUT_DIR, 'life'), { recursive: true });
  await fs.mkdir(path.join(OUTPUT_DIR, 'tools'), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    // Warm up web fonts once with a 3s timeout so offline runs never hang
    await page
      .setContent(renderHtml(cards[0]), { waitUntil: 'networkidle', timeout: 5000 })
      .catch(() => {});
    await page.evaluate(async () => {
      const doc = globalThis.document;
      if (doc && doc.fonts && doc.fonts.ready) {
        await Promise.race([
          doc.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 1200)),
        ]);
      }
    });

    for (const card of cards) {
      const outPath = path.join(OUTPUT_DIR, card.relPath);
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await page.setContent(renderHtml(card), { waitUntil: 'domcontentloaded', timeout: 5000 });
      await page.evaluate(async () => {
        const doc = globalThis.document;
        if (doc && doc.fonts && doc.fonts.ready) {
          await Promise.race([
            doc.fonts.ready,
            new Promise((resolve) => setTimeout(resolve, 250)),
          ]);
        }
      });
      await page.screenshot({
        path: outPath,
        type: 'png',
        clip: { x: 0, y: 0, width: 1200, height: 630 },
      });
    }

    let totalBytes = 0;
    for (const card of cards) {
      const stat = await fs.stat(path.join(OUTPUT_DIR, card.relPath));
      totalBytes += stat.size;
    }
    console.log(
      `[og:generate] Done! ${cards.length} PNGs written to apps/web/public/og (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total).`,
    );
  } finally {
    await browser.close();
  }
}

if (isDirectCliExecution()) {
  main().catch((err) => {
    console.error('[og:generate] Failed:', err);
    process.exitCode = 1;
  });
}
