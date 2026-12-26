import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { THREADS_CARD_SPECS } from './threads-card-specs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
export const OUTPUT_DIR = path.join(ROOT_DIR, 'editorial', 'growth-reports', 'threads', 'cards');

export const CARD_RATIOS = Object.freeze({
  '4:3': Object.freeze({ width: 1200, height: 900, suffix: '4x3' }),
  '4:5': Object.freeze({ width: 1080, height: 1350, suffix: '4x5' }),
});

export const CARD_WATERMARK = 'roundfolio.net';

const FONT_STYLESHEET_LINKS = `
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" crossorigin="anonymous" />
`;

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getCardFilename(slug, ratioKey) {
  const ratio = CARD_RATIOS[ratioKey];
  if (!ratio) {
    throw new Error(`Unsupported ratio: ${ratioKey} (expected 4:3 or 4:5)`);
  }
  return `${slug}-${ratio.suffix}.png`;
}

function buildCardCss(ratioKey, rowCount) {
  const { width, height } = CARD_RATIOS[ratioKey];
  const isVertical = ratioKey === '4:5';
  const isDense = rowCount >= 6;
  const isCompact = rowCount === 5;

  const cellPadY = isVertical
    ? isDense
      ? 33
      : isCompact
        ? 41
        : 52
    : isDense
      ? 22
      : isCompact
        ? 26
        : 31;
  const cellPadX = isVertical ? 18 : 22;
  const bodyFontSize = isVertical ? (isDense ? 19.5 : 20.5) : isDense ? 18.5 : 20;
  const headFontSize = isVertical ? 18 : 17.5;
  const titleFontSize = isVertical ? 45 : 40;
  const subtitleFontSize = isVertical ? 22.5 : 20;
  const sheetPad = isVertical ? '82px 54px 56px' : '58px 66px 46px';

  return `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
  background: #F7F5EE;
  color: #1F1D1A;
  font-family: 'Pretendard Variable', 'Pretendard', 'Noto Sans CJK KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.sheet {
  width: ${width}px;
  height: ${height}px;
  background: #F7F5EE;
  padding: ${sheetPad};
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.header {
  flex-shrink: 0;
}
.title {
  font-size: ${titleFontSize}px;
  font-weight: 700;
  line-height: 1.26;
  letter-spacing: -0.03em;
  color: #1F1D1A;
  word-break: keep-all;
}
.subtitle {
  margin-top: ${isVertical ? 16 : 12}px;
  font-size: ${subtitleFontSize}px;
  font-weight: 400;
  line-height: 1.5;
  letter-spacing: -0.015em;
  color: #6B655B;
  word-break: keep-all;
}
.main {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: ${isVertical ? 'space-between' : 'center'};
  padding: ${isVertical ? '48px 0 40px' : '22px 0 18px'};
}
.table-frame {
  background: #FDFCF9;
  border: 1px solid #DDD6C8;
  border-radius: 14px;
  overflow: hidden;
}
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-variant-numeric: tabular-nums;
}
thead tr {
  background: #EFECE3;
  border-bottom: 1px solid #DDD6C8;
}
th {
  padding: ${isVertical ? '24px 18px' : '19px 22px'};
  font-size: ${headFontSize}px;
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: -0.015em;
  color: #3D3933;
  text-align: left;
  word-break: keep-all;
}
th.col-last,
td.col-last {
  text-align: right;
}
tbody tr {
  background: #FDFCF9;
  border-bottom: 1px solid #EAE4D8;
}
tbody tr:last-child {
  border-bottom: none;
}
td {
  padding: ${cellPadY}px ${cellPadX}px;
  font-size: ${bodyFontSize}px;
  font-weight: 500;
  line-height: 1.44;
  letter-spacing: -0.015em;
  color: #2B2823;
  vertical-align: middle;
  word-break: keep-all;
}
td.col-first {
  color: #1F1D1A;
  font-weight: 600;
}
tbody tr.is-highlight {
  background: #FDF1EE;
  border-top: 1px solid #F1D3CC;
  border-bottom: 1px solid #F1D3CC;
}
tbody tr.is-highlight td {
  color: #1F1D1A;
  font-weight: 600;
}
tbody tr.is-highlight td.col-first {
  font-weight: 700;
}
tbody tr.is-highlight td.col-last {
  color: #D9553B;
  font-weight: 700;
}
.takeaway-strip {
  margin-top: 28px;
  padding-top: 28px;
  border-top: 1px solid #DDD6C8;
}
.takeaway-heading {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #D9553B;
  margin-bottom: 16px;
}
.takeaway-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.takeaway-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 21px;
  font-weight: 500;
  line-height: 1.56;
  letter-spacing: -0.015em;
  color: #2E2B26;
  word-break: keep-all;
}
.takeaway-mark {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #D9553B;
  margin-top: 14px;
}
.footer {
  flex-shrink: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 24px;
  padding-top: ${isVertical ? 24 : 18}px;
  border-top: 1px solid #DDD6C8;
}
.footer-source {
  font-size: ${isVertical ? 17 : 16}px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: #7D766B;
  word-break: keep-all;
}
.footer-brand {
  flex-shrink: 0;
  font-size: ${isVertical ? 20 : 18.5}px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #D9553B;
}
`;
}

export function renderCardHtml(spec, ratioKey) {
  if (!spec || typeof spec !== 'object') {
    throw new Error('Invalid Threads card spec');
  }
  if (!CARD_RATIOS[ratioKey]) {
    throw new Error(`Unsupported ratio: ${ratioKey}`);
  }
  const isVertical = ratioKey === '4:5';
  const lastColIdx = spec.headers.length - 1;
  const colWidths = Array.isArray(spec.columnWidths) ? spec.columnWidths : [];

  const colgroupHtml =
    colWidths.length === spec.headers.length
      ? `<colgroup>${colWidths.map((w) => `<col style="width: ${w}%;" />`).join('')}</colgroup>`
      : '';

  const theadHtml = spec.headers
    .map(
      (label, idx) =>
        `<th class="${idx === lastColIdx ? 'col-last' : ''}">${escapeHtml(label)}</th>`,
    )
    .join('');

  const tbodyHtml = spec.rows
    .map((cells, rowIdx) => {
      const rowClass = rowIdx === spec.highlightRowIndex ? ' class="is-highlight"' : '';
      const cellsHtml = cells
        .map((cell, colIdx) => {
          const classes = [];
          if (colIdx === 0) classes.push('col-first');
          if (colIdx === lastColIdx) classes.push('col-last');
          const clsAttr = classes.length > 0 ? ` class="${classes.join(' ')}"` : '';
          return `<td${clsAttr}>${escapeHtml(cell)}</td>`;
        })
        .join('');
      return `<tr${rowClass}>${cellsHtml}</tr>`;
    })
    .join('');

  const takeawayHtml =
    isVertical && Array.isArray(spec.takeaways) && spec.takeaways.length > 0
      ? `
      <div class="takeaway-strip">
        <div class="takeaway-heading">핵심 체크</div>
        <ul class="takeaway-list">
          ${spec.takeaways
            .slice(0, 2)
            .map(
              (line) =>
                `<li class="takeaway-item"><span class="takeaway-mark" aria-hidden="true"></span><span>${escapeHtml(line)}</span></li>`,
            )
            .join('')}
        </ul>
      </div>`
      : '';

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  ${FONT_STYLESHEET_LINKS}
  <style>${buildCardCss(ratioKey, spec.rows.length)}</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <h1 class="title">${escapeHtml(spec.title)}</h1>
      <p class="subtitle">${escapeHtml(spec.subtitle)}</p>
    </div>
    <div class="main">
      <div class="table-frame">
        <table>
          ${colgroupHtml}
          <thead><tr>${theadHtml}</tr></thead>
          <tbody>${tbodyHtml}</tbody>
        </table>
      </div>
      ${takeawayHtml}
    </div>
    <div class="footer">
      <span class="footer-source">${escapeHtml(spec.source)}</span>
      <span class="footer-brand">${CARD_WATERMARK}</span>
    </div>
  </div>
</body>
</html>`;
}

export function parseCliArgs(argv) {
  const result = { ratio: 'all', only: null };
  if (!Array.isArray(argv)) return result;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--ratio') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --ratio (expected 4:3, 4:5, or all)');
      }
      result.ratio = next.trim();
      i += 1;
      continue;
    }
    if (typeof token === 'string' && token.startsWith('--ratio=')) {
      result.ratio = token.slice('--ratio='.length).trim();
      continue;
    }
    if (token === '--only') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --only (expected card slug)');
      }
      result.only = next.trim();
      i += 1;
      continue;
    }
    if (typeof token === 'string' && token.startsWith('--only=')) {
      result.only = token.slice('--only='.length).trim();
      continue;
    }
    throw new Error(`Unknown CLI argument: ${token}`);
  }

  if (result.ratio !== 'all' && !CARD_RATIOS[result.ratio]) {
    throw new Error(`Invalid --ratio value "${result.ratio}" (expected 4:3, 4:5, or all)`);
  }
  if (result.only !== null && result.only.length === 0) {
    throw new Error('Empty --only value (expected card slug)');
  }
  return result;
}

function isDirectCliExecution() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
}

async function waitForFonts(page, timeoutMs) {
  await page.evaluate(async (ms) => {
    const doc = globalThis.document;
    if (doc && doc.fonts && doc.fonts.ready) {
      await Promise.race([doc.fonts.ready, new Promise((resolve) => setTimeout(resolve, ms))]);
    }
  }, timeoutMs);
}

async function detectRenderedFont(page) {
  return page.evaluate(() => {
    const doc = globalThis.document;
    const loaded = [];
    if (doc && doc.fonts) {
      for (const f of doc.fonts) {
        if (f.status === 'loaded') loaded.push(f.family);
      }
    }
    const h1 = doc.querySelector('.title');
    const computed = h1 ? globalThis.getComputedStyle(h1).fontFamily : '';
    return { loaded: [...new Set(loaded)], computed };
  });
}

async function checkLayoutOverflow(page, width, height) {
  return page.evaluate(
    ({ w, h }) => {
      const sheet = globalThis.document.querySelector('.sheet');
      if (!sheet) return { overflowX: false, overflowY: false };
      return {
        overflowX: sheet.scrollWidth > w,
        overflowY: sheet.scrollHeight > h,
        scrollWidth: sheet.scrollWidth,
        scrollHeight: sheet.scrollHeight,
      };
    },
    { w: width, h: height },
  );
}

export function selectCardSpecs(specs, only) {
  if (!only) return specs;
  const trimmed = only.trim();
  if (trimmed === 'deadline') {
    return specs.filter((s) => s.slug.startsWith('deadline-'));
  }
  if (trimmed === 'jan') {
    return specs.filter((s) => s.slug.startsWith('jan-'));
  }
  if (trimmed === 'q1') {
    return specs.filter((s) => s.slug.startsWith('q1-'));
  }
  if (trimmed === 'evergreen') {
    return specs.filter(
      (s) =>
        !s.slug.startsWith('deadline-') &&
        !s.slug.startsWith('jan-') &&
        !s.slug.startsWith('q1-'),
    );
  }
  if (trimmed.includes(',')) {
    const wanted = new Set(
      trimmed
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    );
    return specs.filter((s) => wanted.has(s.slug));
  }
  return specs.filter((s) => s.slug === trimmed);
}

async function main() {
  const { ratio, only } = parseCliArgs(process.argv.slice(2));
  const specs = selectCardSpecs(THREADS_CARD_SPECS, only);
  if (specs.length === 0) {
    throw new Error(`No Threads card spec matched --only ${only}`);
  }
  const ratios = ratio === 'all' ? ['4:3', '4:5'] : [ratio];
  const totalCount = specs.length * ratios.length;
  console.log(`[threads:cards] Rendering ${totalCount} warm-stone PNG cards (${ratios.join(', ')})...`);

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  try {
    let totalBytes = 0;
    let detectedFont = null;

    for (const ratioKey of ratios) {
      const { width, height } = CARD_RATIOS[ratioKey];
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();

      // Warm up web font once with bounded timeout so offline runs fall back cleanly to Noto Sans CJK KR
      await page
        .setContent(renderCardHtml(specs[0], ratioKey), { waitUntil: 'networkidle', timeout: 4000 })
        .catch(() => {});
      await waitForFonts(page, 1200);

      if (!detectedFont) {
        detectedFont = await detectRenderedFont(page);
      }

      for (const spec of specs) {
        const filename = getCardFilename(spec.slug, ratioKey);
        const outPath = path.join(OUTPUT_DIR, filename);
        await page.setContent(renderCardHtml(spec, ratioKey), {
          waitUntil: 'domcontentloaded',
          timeout: 4000,
        });
        await waitForFonts(page, 300);

        const overflow = await checkLayoutOverflow(page, width, height);
        if (overflow.overflowX || overflow.overflowY) {
          throw new Error(
            `Layout overflow in ${filename}: scroll=${overflow.scrollWidth}x${overflow.scrollHeight} > ${width}x${height}`,
          );
        }

        await page.screenshot({
          path: outPath,
          type: 'png',
          clip: { x: 0, y: 0, width, height },
        });
        const stat = await fs.stat(outPath);
        totalBytes += stat.size;
        console.log(`  - ${filename} (${width}x${height}, ${(stat.size / 1024).toFixed(1)} KB)`);
      }

      await context.close();
    }

    const fontInfo =
      detectedFont && detectedFont.loaded.length > 0
        ? detectedFont.loaded.join(', ')
        : 'system fallback (Noto Sans CJK KR)';
    console.log(
      `[threads:cards] Done! ${totalCount} PNGs written (${(totalBytes / 1024).toFixed(1)} KB total, font: ${fontInfo}).`,
    );
  } finally {
    await browser.close();
  }
}

if (isDirectCliExecution()) {
  main().catch((err) => {
    console.error('[threads:cards] Failed:', err);
    process.exitCode = 1;
  });
}
