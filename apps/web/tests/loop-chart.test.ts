import { describe, expect, it } from 'vitest';
import { parseChartBlock, renderSafeMarkdown } from '../src/lib/markdown.js';

describe('editorial loop diagram (```chart type: loop)', () => {
  const sampleLoopBlock = `type: loop
title: AI 자금 순환 구조
center: 순환 | alt=역회전
modes: 지금 (투자 유입), 투자금이 줄면
external: 밖에서 들어오는 돈 | 일반 기업·소비자 AI 결제 | status=투자비 대비 부족 | alt_status=단독 지탱 시험대
1. 투자자 · 빅테크: 본업 현금 + 회사채 조달로 AI 기업 투자 | tag=자금 공급 | tone=primary | arrow=투자금 | alt_tag=지출 축소 | alt_desc=현금흐름 적자 부담으로 투자 조절 | alt_arrow=투자 감소 | alt_tone=pressure
2. AI 모델 기업: 오픈AI 연 450억 달러 소진 · 앤트로픽 매출 58% 연산비 | tag=현금 소진 | tone=watch | arrow=서버 사용료 | alt_tag=예산 긴축 | alt_desc=고비용 서버 사용 축소 | alt_arrow=사용료 축소 | alt_tone=pressure
3. 빅테크 클라우드: AWS·Azure·구글 클라우드 매출 계상 뒤 칩 재구매 | tag=매출 계상 | tone=primary | arrow=칩 구매 | alt_tag=성장 둔화 | alt_desc=클라우드 매출 둔화 → 설비투자 하향 | alt_arrow=발주 둔화 | alt_tone=pressure
4. 칩 공급사: 엔비디아·브로드컴·TSMC·HBM에 매출 집중 | tag=현금 선점 | tone=teal | arrow=서버 증설 · 재투자 | alt_tag=주문 조정 | alt_desc=빅테크 발주 둔화 시 공급망 영향 | alt_arrow=감가상각 누적 | alt_tone=watch
note: 투자금이 1→2→3→4로 돌며 매출과 칩 주문이 커진다. | alt=1번 자금이 줄면 2→3→4로 연쇄 둔화가 온다.`;

  it('parses a 4-node interactive loop chart with modes, external strip, and alt states', () => {
    const parsed = parseChartBlock(sampleLoopBlock);
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('loop');
    expect(parsed?.loop?.modes).toEqual(['지금 (투자 유입)', '투자금이 줄면']);
    expect(parsed?.loop?.center).toBe('순환');
    expect(parsed?.loop?.altCenter).toBe('역회전');
    expect(parsed?.loop?.external).toEqual({
      label: '밖에서 들어오는 돈',
      desc: '일반 기업·소비자 AI 결제',
      status: '투자비 대비 부족',
      altStatus: '단독 지탱 시험대',
    });
    expect(parsed?.loop?.nodes).toHaveLength(4);
    expect(parsed?.loop?.nodes[0]?.altTone).toBe('pressure');
    expect(parsed?.loop?.altNote).toBe('1번 자금이 줄면 2→3→4로 연쇄 둔화가 온다.');
  });

  it('renders trusted loop markup with dual base/alt spans and escapes HTML safely', () => {
    const md = `\`\`\`chart\n${sampleLoopBlock}\n\`\`\``;
    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('data-editorial-chart="loop"');
    expect(html).toContain('data-loop-interactive="true"');
    expect(html).toContain('data-loop-tab="base"');
    expect(html).toContain('data-loop-tab="alt"');
    expect(html).toContain('data-has-external="true"');
    expect(html).toContain('data-loop-area="ext"');
    expect(html).toContain('data-loop-area="aext"');
    expect(html).toContain('외부 유입');
    expect(html).toContain('class="loop-base"');
    expect(html).toContain('class="loop-alt"');
    expect(html).not.toContain('data-editorial-chart="fallback"');

    const xssMd = `\`\`\`chart
type: loop
title: <script>alert(1)</script>
1. A: <img src=x onerror=alert(1)> | tag=<b>t</b> | arrow=a
2. B: desc2 | arrow=b
3. C: desc3 | arrow=c
4. D: desc4 | arrow=d
\`\`\``;
    const xssOut = renderSafeMarkdown(xssMd).html;
    expect(xssOut).toContain('data-editorial-chart="loop"');
    expect(xssOut).not.toContain('<script>');
    expect(xssOut).not.toContain('<img');
  });

  it('falls back cleanly when fewer than 4 nodes are provided', () => {
    const badMd = `\`\`\`chart
type: loop
title: 부족한 노드
1. 하나: 설명
2. 둘: 설명
\`\`\``;
    const { html } = renderSafeMarkdown(badMd);
    expect(html).toContain('data-editorial-chart="fallback"');
  });
});
