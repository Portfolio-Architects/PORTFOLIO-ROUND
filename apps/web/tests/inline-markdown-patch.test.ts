import { describe, expect, it } from 'vitest';
import {
  alignRangeToPlainMap,
} from '../src/lib/inline-markdown-inline-map.js';
import {
  applyMarkdownRangePatch,
  buildInlinePlainMap,
  locateChartSelection,
  locateProseSelection,
  locateTableCellSelection,
  mapPlainRangeToMarkdownRange,
  parseChartBlockForEditor,
  parseMarkdownBlocks,
  parseMarkdownTableByIndex,
  patchPlainFieldText,
  sanitizeTableCellMarkdown,
  serializeChartBlockFromEditor,
  serializeMarkdownTable,
} from '../src/lib/inline-markdown-patch.js';
import { parseChartBlock, renderSafeMarkdown } from '../src/lib/markdown.js';

describe('inline-markdown-patch engine', () => {
  it('assigns deterministic data-md-table-index and data-md-chart-index in renderSafeMarkdown', () => {
    const md = [
      '## 요약',
      '',
      '| 항목 | 값 |',
      '|---|---|',
      '| A | 10 |',
      '',
      '```chart',
      'type: bar',
      'title: 첫 차트',
      'A: 10',
      '```',
      '',
      '| 기업 | 비고 |',
      '|---|---|',
      '| B | 테스트 |',
      '',
      '```chart',
      'type: line',
      'title: 둘째 차트',
      '2025: 50',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('data-md-table-index="0"');
    expect(html).toContain('data-md-table-index="1"');
    expect(html).toContain('data-md-chart-index="0"');
    expect(html).toContain('data-md-chart-index="1"');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.filter((b) => b.kind === 'table').map((b) => b.tableIndex)).toEqual([0, 1]);
    expect(blocks.filter((b) => b.kind === 'chart').map((b) => b.chartIndex)).toEqual([0, 1]);
  });

  it('maps inline markdown ranges cleanly without ever leaking unbalanced ** or == syntax', () => {
    const raw = '11월 한국은 **반도체 수출(51.8%)**이 ==**급증**==하며 흑자를 냈다.';
    const plain = buildInlinePlainMap(raw).plain;
    expect(plain).toBe('11월 한국은 반도체 수출(51.8%)이 급증하며 흑자를 냈다.');

    // 1. Sub-phrase strictly inside **...** keeps bold wrapper intact
    const subStart = plain.indexOf('반도체');
    const subMatch = mapPlainRangeToMarkdownRange(raw, subStart, subStart + '반도체'.length)!;
    expect(subMatch.rawSlice).toBe('반도체');
    expect(applyMarkdownRangePatch(raw, subMatch.start, subMatch.end, '메모리')).toBe(
      '11월 한국은 **메모리 수출(51.8%)**이 ==**급증**==하며 흑자를 냈다.',
    );

    // 2. Exact match of **...** loads wrapper so user can modify or strip bold
    const exactStart = plain.indexOf('반도체 수출(51.8%)');
    const exactMatch = mapPlainRangeToMarkdownRange(
      raw,
      exactStart,
      exactStart + '반도체 수출(51.8%)'.length,
    )!;
    expect(exactMatch.rawSlice).toBe('**반도체 수출(51.8%)**');

    // 3. Nested ==**...**== exact match includes both wrappers
    const nestedStart = plain.indexOf('급증');
    const nestedMatch = mapPlainRangeToMarkdownRange(raw, nestedStart, nestedStart + 2)!;
    expect(nestedMatch.rawSlice).toBe('==**급증**==');

    // 4. Crossing emphasis boundary (e.g. `반도체 수출(51.8%)이`) expands cleanly to balanced markdown
    const crossStart = plain.indexOf('수출(51.8%)이');
    const crossMatch = mapPlainRangeToMarkdownRange(
      raw,
      crossStart,
      crossStart + '수출(51.8%)이'.length,
    )!;
    expect(crossMatch.rawSlice).toBe('**반도체 수출(51.8%)**이');
  });

  it('disambiguates repeated paragraphs using before/after block context and handles cross-block & deletion patches', () => {
    const md = [
      '## 첫 번째 섹션',
      '',
      '같은 문장이 여기 나온다.',
      '',
      '중간 설명 문단이다.',
      '',
      '같은 문장이 여기 나온다.',
      '',
      '하단 결론 문단이다.',
    ].join('\n');

    // Selecting the second occurrence disambiguated by surrounding paragraphs
    const pText = '같은 문장이 여기 나온다.';
    const selStart = pText.indexOf('여기 나온다');
    const match = locateProseSelection(md, {
      selectedText: '여기 나온다',
      blockText: pText,
      selectionStartInBlock: selStart,
      selectionEndInBlock: selStart + '여기 나온다'.length,
      blockTag: 'p',
      beforeBlockText: '중간 설명 문단이다.',
      afterBlockText: '하단 결론 문단이다.',
    });
    expect(match).not.toBeNull();
    const patched = applyMarkdownRangePatch(md, match!.start, match!.end, '하단에 나온다');
    expect(patched).toContain('## 첫 번째 섹션\n\n같은 문장이 여기 나온다.\n\n중간 설명 문단이다.\n\n같은 문장이 하단에 나온다.');

    // Cross-block selection spanning two paragraphs
    const cross = locateProseSelection(md, {
      selectedText: '중간 설명 문단이다.\n같은 문장이',
      blockText: '중간 설명 문단이다.',
      selectionStartInBlock: 0,
      selectionEndInBlock: '중간 설명 문단이다.'.length,
      beforeBlockText: '같은 문장이 여기 나온다.',
      endBlockText: '같은 문장이 여기 나온다.',
      selectionEndInEndBlock: 6,
      afterEndBlockText: '하단 결론 문단이다.',
    });
    expect(cross).not.toBeNull();
    expect(cross!.rawSlice).toBe('중간 설명 문단이다.\n\n같은 문장이');

    // Deleting an entire heading removes empty `#` prefix cleanly
    const headingMatch = locateProseSelection(md, {
      selectedText: '첫 번째 섹션',
      blockText: '첫 번째 섹션',
      selectionStartInBlock: 0,
      selectionEndInBlock: 7,
      blockTag: 'h2',
    });
    expect(headingMatch).not.toBeNull();
    const deletedHeading = applyMarkdownRangePatch(md, headingMatch!.start, headingMatch!.end, '');
    expect(deletedHeading.startsWith('같은 문장이 여기 나온다.')).toBe(true);
  });

  it('patches GFM table cells by index while protecting pipes and newlines', () => {
    const md = [
      '| 기업명 | 변동률 | 비고 |',
      '|---|:---:|---|',
      '| **삼성전자** | +18.5% | 서버 D램 |',
      '| 델 | -4.2% | 마진 압박 |',
    ].join('\n');

    const cellMatch = locateTableCellSelection(md, {
      tableIndex: 0,
      rowIndex: 1,
      cellIndex: 2,
      selectedText: '서버 D램',
      startInCell: 0,
      endInCell: 5,
    });
    expect(cellMatch).not.toBeNull();
    expect(cellMatch!.rawSlice).toBe('서버 D램');

    const safeVal = sanitizeTableCellMarkdown('HBM | 서버 D램\n강세');
    expect(safeVal).toBe('HBM \\| 서버 D램<br>강세');
    const updated = applyMarkdownRangePatch(md, cellMatch!.start, cellMatch!.end, safeVal);
    expect(updated).toContain('| **삼성전자** | +18.5% | HBM \\| 서버 D램<br>강세 |');

    const parsedTable = parseMarkdownTableByIndex(md, 0)!;
    expect(parsedTable.headers.map((h) => h.rawText)).toEqual(['기업명', '변동률', '비고']);
    expect(parsedTable.alignments).toEqual(['---', ':---:', '---']);
    const serialized = serializeMarkdownTable(
      parsedTable.headers.map((h) => h.rawText),
      parsedTable.alignments,
      [
        ['삼성전자', '+20%', '호황'],
        ['델', '-5%', '부담'],
      ],
    );
    expect(serialized).toContain('| --- | :---: | --- |');
    expect(serialized).toContain('| 삼성전자 | +20% | 호황 |');
  });

  it('locates chart text selections across bar/multi-line/loop charts and round-trips structured chart drafts', () => {
    const barBody = [
      'type: bar',
      'title: 한·미·일 기준금리 비교',
      'unit: %',
      'note: 미국은 목표 범위 상단 기준',
      'source: 한국은행·연준·일본은행',
      '미국 (연준): 4.00 | display=3.75~4.00% | tone=muted',
      '한국 (한국은행): 3.25 | display=3.25% | tone=primary',
    ].join('\n');

    const loopBody = [
      'type: loop',
      'title: AI 자금 순환 구조',
      'center: 순환 | alt=역회전',
      'modes: 지금 (투자 유입), 투자금이 줄면',
      'external: 밖에서 들어오는 돈 | 일반 기업 결제 | status=투자비 대비 부족 | alt_status=단독 지탱 시험대',
      '1. 투자자: 본업 현금 투자 | tag=자금 공급 | tone=primary | arrow=투자금 | alt_tag=지출 축소 | alt_desc=적자 부담으로 조절 | alt_arrow=투자 감소 | alt_tone=pressure',
      '2. AI 모델: 서버 비용 지출 | tag=현금 소진 | tone=watch | arrow=사용료',
      '3. 클라우드: 매출 계상 뒤 칩 구매 | tag=매출 계상 | tone=primary | arrow=칩 구매',
      '4. 칩 공급사: 엔비디아·TSMC 집중 | tag=현금 선점 | tone=teal | arrow=증설',
      'note: 투자금이 돌며 커진다. | alt=자금이 줄면 연쇄 둔화가 온다.',
    ].join('\n');

    const md = `\`\`\`chart\n${barBody}\n\`\`\`\n\n\`\`\`chart\n${loopBody}\n\`\`\``;

    // 1. Bar chart title & display value & source with rendered prefix
    const titleHit = locateChartSelection(md, {
      chartIndex: 0,
      selectedText: '한·미·일 기준금리 비교',
      roleHint: 'title',
    })!;
    expect(titleHit.matched).toBe(true);
    expect(titleHit.rawSlice).toBe('한·미·일 기준금리 비교');

    const valHit = locateChartSelection(md, {
      chartIndex: 0,
      selectedText: '3.75~4.00%',
      roleHint: 'bar-value',
    })!;
    expect(valHit.matched).toBe(true);
    expect(valHit.rawSlice).toBe('3.75~4.00%');

    const srcHit = locateChartSelection(md, {
      chartIndex: 0,
      selectedText: '출처: 한국은행·연준·일본은행',
      roleHint: 'source',
    })!;
    expect(srcHit.matched).toBe(true);
    expect(srcHit.rawSlice).toBe('한국은행·연준·일본은행');

    // 2. Loop chart alt mode description & alt note
    const altDescHit = locateChartSelection(md, {
      chartIndex: 1,
      selectedText: '적자 부담으로 조절',
      roleHint: 'loop-node-desc',
      loopMode: 'alt',
    })!;
    expect(altDescHit.matched).toBe(true);
    expect(altDescHit.rawSlice).toBe('적자 부담으로 조절');

    const altNoteHit = locateChartSelection(md, {
      chartIndex: 1,
      selectedText: '자금이 줄면 연쇄 둔화가 온다.',
      roleHint: 'note',
      loopMode: 'alt',
    })!;
    expect(altNoteHit.matched).toBe(true);
    expect(altNoteHit.rawSlice).toBe('자금이 줄면 연쇄 둔화가 온다.');

    // 3. Round-trip parseChartBlockForEditor -> serializeChartBlockFromEditor -> parseChartBlock
    const barDraft = parseChartBlockForEditor(barBody);
    barDraft.points[0]!.value = '4.25';
    barDraft.points[0]!.display = '4.00~4.25%';
    const barSerialized = serializeChartBlockFromEditor(barDraft);
    const reparsedBar = parseChartBlock(barSerialized);
    expect(reparsedBar).not.toBeNull();
    expect(reparsedBar?.points[0]?.value).toBe(4.25);
    expect(reparsedBar?.points[0]?.display).toBe('4.00~4.25%');

    const loopDraft = parseChartBlockForEditor(loopBody);
    loopDraft.loopNodes[0]!.desc = '본업 현금 + 회사채 투자';
    const loopSerialized = serializeChartBlockFromEditor(loopDraft);
    const reparsedLoop = parseChartBlock(loopSerialized);
    expect(reparsedLoop).not.toBeNull();
    expect(reparsedLoop?.loop?.nodes).toHaveLength(4);
    expect(reparsedLoop?.loop?.nodes[0]?.desc).toBe('본업 현금 + 회사채 투자');

    const dualBody = [
      'type: multi-line',
      'title: 설비투자 vs 성장률',
      'unit: 억 달러',
      'unit_right: %',
      'series: 설비투자 | tone=primary, 성장률 | tone=pressure | axis=right',
      '2024년: 2450 | 25',
      '2025년: 4100 | 34',
      'source: 실적 공시',
    ].join('\n');
    const dualDraft = parseChartBlockForEditor(dualBody);
    expect(dualDraft.type).toBe('multi-line');
    expect(dualDraft.unit).toBe('억 달러');
    expect(dualDraft.unitRight).toBe('%');
    expect(dualDraft.series[0]?.axis).toBe('left');
    expect(dualDraft.series[1]?.axis).toBe('right');

    dualDraft.unitRight = '% YoY';
    const dualSerialized = serializeChartBlockFromEditor(dualDraft);
    expect(dualSerialized).toContain('unit_right: % YoY');
    expect(dualSerialized).toContain('axis=right');
    const reparsedDual = parseChartBlock(dualSerialized);
    expect(reparsedDual?.unitRight).toBe('% YoY');
    expect(reparsedDual?.series?.[1]?.axis).toBe('right');
  });

  it('patches plain fields cleanly including deletion space cleanup', () => {
    const title = '엔화 820원, 여행주 웃는데 현대차는 부담?';
    const idx = title.indexOf('여행주 웃는데');
    expect(patchPlainFieldText(title, idx, idx + '여행주 웃는데'.length, '면세점 웃는데')).toBe(
      '엔화 820원, 면세점 웃는데 현대차는 부담?',
    );
    const phrase = '아주 빠른 회복 흐름';
    const delIdx = phrase.indexOf('빠른');
    expect(patchPlainFieldText(phrase, delIdx, delIdx + 2, '')).toBe('아주 회복 흐름');
  });

  it('hardens fences, multi-backtick code spans, pipe escaping, range clamping, leading-ws alignment, and chart DSL newlines (RSI Cycle 40)', () => {
    // 1. CommonMark 4-backtick outer fence wrapping nested ```chart does not leak false chart block
    const nestedFenceMd = [
      '````markdown',
      '```chart',
      'type: bar',
      'A: 10',
      '```',
      '````',
      '',
      '```chart',
      'type: bar',
      'title: 실제 차트',
      'B: 20',
      '```',
    ].join('\n');
    const blocks = parseMarkdownBlocks(nestedFenceMd);
    const chartBlocks = blocks.filter((b) => b.kind === 'chart');
    expect(chartBlocks).toHaveLength(1);
    expect(chartBlocks[0]?.chartIndex).toBe(0);
    expect(chartBlocks[0]?.chartRawBody).toContain('실제 차트');

    // 2. Multi-backtick inline code preserves embedded backtick and exact wrapper bounds
    const doubleTickRaw = '예시 ``a ` b`` 끝';
    const doubleTickMap = buildInlinePlainMap(doubleTickRaw);
    expect(doubleTickMap.plain).toBe('예시 a ` b 끝');
    const codeStart = doubleTickMap.plain.indexOf('a ` b');
    const codeRange = mapPlainRangeToMarkdownRange(doubleTickRaw, codeStart, codeStart + 5)!;
    expect(codeRange.rawSlice).toBe('``a ` b``');

    // 3. alignRangeToPlainMap does not falsely match entire block when selection ends in leading whitespace
    expect(alignRangeToPlainMap('본문 문장', '   본문 문장', 0, 2, '  ')).toBeNull();
    expect(alignRangeToPlainMap('본문 문장', '본문 문장', Number.NaN, Number.NaN, '')).toBeNull();

    // 4. sanitizeTableCellMarkdown handles adjacent pipes (||) and escaped backslash + pipe (\\|)
    expect(sanitizeTableCellMarkdown('a||b')).toBe('a\\|\\|b');
    expect(sanitizeTableCellMarkdown('|||')).toBe('\\|\\|\\|');
    expect(sanitizeTableCellMarkdown('a\\\\|b')).toBe('a\\\\\\|b');
    expect(sanitizeTableCellMarkdown('a\\|b')).toBe('a\\|b');

    // 5. splitTableRowCells respects escaped backslash before trailing border pipe (`\\|`)
    const escapedBackslashTable = '| 항목 | 경로 |\n|---|---|\n| 윈도우 | C:\\\\ |';
    const parsedTbl = parseMarkdownTableByIndex(escapedBackslashTable, 0)!;
    expect(parsedTbl.rows[0]).toHaveLength(2);
    expect(parsedTbl.rows[0]?.[1]?.rawText).toBe('C:\\\\');

    // 6. applyMarkdownRangePatch clamps negative/NaN offsets instead of corrupting via negative slice wrap
    expect(applyMarkdownRangePatch('원문 유지', -5, -1, 'X')).toBe('X원문 유지');
    expect(applyMarkdownRangePatch('원문 유지', Number.NaN, Number.NaN, '')).toBe('원문 유지');

    // 7. Loop center alt-mode disambiguation and newline stripping during chart serialization
    const loopMd = [
      '```chart',
      'type: loop',
      'title: 순환\n테스트',
      'center: 투자 순환 | alt=순환',
      '1. A: 설명 | tag=태그',
      '```',
    ].join('\n');
    const altCenterHit = locateChartSelection(loopMd, {
      chartIndex: 0,
      selectedText: '순환',
      roleHint: 'loop-center',
      loopMode: 'alt',
    })!;
    expect(altCenterHit.matched).toBe(true);
    expect(altCenterHit.rangeStart).toBeGreaterThan(loopMd.indexOf('alt='));

    const draft = parseChartBlockForEditor('type: bar\ntitle: 정상\nA: 10');
    draft.title = '첫째 줄\n둘째 줄';
    draft.source = '출처1\r\n출처2';
    const serialized = serializeChartBlockFromEditor(draft);
    expect(serialized).toContain('title: 첫째 줄 둘째 줄');
    expect(serialized).toContain('source: 출처1 출처2');
    expect(serialized.split('\n')).toHaveLength(4);
  });

  it('sanitizes DSL delimiters (:, |, ,) in serializeChartBlockFromEditor so chart drafts always round-trip cleanly (RSI Cycle 66)', () => {
    const barDraft = parseChartBlockForEditor('type: bar\ntitle: 정상\nA: 10');
    barDraft.points = [
      { label: '2026:1Q | 합계', value: '42 | injected', badge: '핵심 | 태그', sub: '보조 | 메모', display: '42% | A', tone: 'primary', group: 'G1 | G2' },
    ];
    const barSerialized = serializeChartBlockFromEditor(barDraft);
    const barRoundTrip = parseChartBlockForEditor(barSerialized);
    expect(barRoundTrip.points).toHaveLength(1);
    expect(barRoundTrip.points[0]?.label).toBe('2026 1Q / 합계');
    expect(barRoundTrip.points[0]?.value).toBe('42 / injected');
    expect(barRoundTrip.points[0]?.badge).toBe('핵심 / 태그');

    const multiDraft = parseChartBlockForEditor('type: multi-line\nseries: A | tone=primary, B | tone=teal\n2026: 10 | 20');
    multiDraft.series = [
      { label: '매출, 국내 | 원화', tone: 'primary', axis: 'left' },
      { label: '이익, 해외 | 달러', tone: 'teal', axis: 'right' },
    ];
    const multiRoundTrip = parseChartBlockForEditor(serializeChartBlockFromEditor(multiDraft));
    expect(multiRoundTrip.series).toHaveLength(2);
    expect(multiRoundTrip.series[0]?.label).toBe('매출  국내 / 원화');
    expect(multiRoundTrip.series[1]?.axis).toBe('right');
  });

  it('matches markdown.ts chart fence rules strictly and treats unit_left/unit_right as chart metadata (RSI Cycle 81)', () => {
    const md = [
      '~~~chart',
      'type: bar',
      'A: 10',
      '~~~',
      '',
      '````chart',
      'type: bar',
      'B: 20',
      '````',
      '',
      '```chart extra',
      'type: bar',
      'C: 30',
      '```',
      '',
      '```chart',
      'type: multi-line',
      'title: 이중축 비교',
      'unit_left: 조 원',
      'unit_right: %',
      'series: 매출 | tone=primary, 마진 | tone=teal | axis=right',
      '2025: 10 | 20',
      '2026: 12 | 25',
      '```',
      '',
      '```chart',
      'type: bar',
      'D: 40',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    const charts = blocks.filter((b) => b.kind === 'chart');
    expect(charts).toHaveLength(1);
    expect(charts[0]?.chartIndex).toBe(0);
    expect(charts[0]?.chartRawBody).toContain('이중축 비교');

    const unitLoc = locateChartSelection(md, {
      chartIndex: 0,
      selectedText: '%',
      roleHint: 'unit',
    });
    expect(unitLoc?.matched).toBe(true);
    expect(unitLoc?.rawSlice).toBe('%');
  });

  it('handles standalone CR line endings, blocks chart DSL fence/comment/meta-key injection, and guards non-string inputs (Cycle 104)', () => {
    // 1. Standalone \r line endings split cleanly into distinct blocks with accurate offsets
    const crMd = '## 첫 소제목\r본문 첫 줄\r\r| 열1 | 열2 |\r|---|---|\r| 값1 | 값2 |';
    const crBlocks = parseMarkdownBlocks(crMd);
    expect(crBlocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'table']);
    expect(crBlocks[0]?.contentRaw).toBe('첫 소제목');
    expect(crBlocks[1]?.contentRaw).toBe('본문 첫 줄');
    expect(sanitizeTableCellMarkdown('줄1\r줄2 | 파이프')).toBe('줄1<br>줄2 \\| 파이프');

    // 2. Standalone \r inside inline map & deletion patch
    const crInline = buildInlinePlainMap('첫줄\r> 둘째줄');
    expect(crInline.plain).toBe('첫줄 둘째줄');
    const crDeleted = applyMarkdownRangePatch('## 삭제될제목\r다음 문단', 3, 8, '');
    expect(crDeleted).toBe('다음 문단');

    // 3. Chart serializer blocks ``` fence breakout, leading # comment swallow, and meta-key collision (e.g., source/title)
    const maliciousDraft = parseChartBlockForEditor('type: bar\rtitle: 정상\rA: 10');
    maliciousDraft.title = '제목 ``` breakout\r둘째줄';
    maliciousDraft.points = [
      { label: '#1 반도체', value: '80', tone: 'primary' },
      { label: 'source', value: '55', tone: 'invalid' as unknown as 'primary' },
      { label: '```', value: '30' },
    ];
    const serialized = serializeChartBlockFromEditor(maliciousDraft);
    expect(serialized).not.toContain('```');
    const roundTrip = parseChartBlockForEditor(serialized);
    expect(roundTrip.points).toHaveLength(3);
    expect(roundTrip.points[0]?.label).toBe('1 반도체');
    expect(roundTrip.points[1]?.label).toBe('source 항목');
    expect(roundTrip.points[1]?.value).toBe('55');
    expect(roundTrip.points[1]?.tone).toBe('');
    expect(roundTrip.source).toBe('');

    // 4. Non-string & non-array runtime guards never throw
    expect(parseMarkdownBlocks(null as unknown as string)).toEqual([]);
    expect(buildInlinePlainMap(null as unknown as string).plain).toBe('');
    expect(alignRangeToPlainMap(null as unknown as string, 'x', 0, 1, 'x')).toBeNull();
    expect(sanitizeTableCellMarkdown(null as unknown as string)).toBe('');
    expect(serializeMarkdownTable(null as unknown as string[], [], null as unknown as string[][])).toBe(
      '|  |\n| --- |',
    );
    expect(patchPlainFieldText(null as unknown as string, 0, 1, 'ok')).toBe('ok');
  });
});
