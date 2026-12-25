import { describe, expect, it } from 'vitest';
import {
  buildNaverEntryKit,
  buildNonDuplicateNaverTitle,
  detectSuggestedNaverLinkTarget,
} from '../src/lib/editorial/naver-entry-kit.js';

describe('에디터 네이버 2분 컷 요약+카드 패키지 생성기', () => {
  it('비복붙 제목, 3문단 자체 완결 요약, 단일 하단 링크(1개), 원시 마크다운 0건을 생성한다', () => {
    const kit = buildNaverEntryKit({
      slug: 'sk-hynix-samsung-micron-hbm4-rubin-share',
      title: '삼성전자 HBM 점유율 35% 추격, 엔비디아 루빈 HBM4는 SK하이닉스가 지킬까',
      summary:
        '삼성전자가 2026년 3분기 HBM 매출 점유율을 35%까지 끌어올리며 SK하이닉스와의 격차를 9%포인트로 좁혔다.',
      sourceName: 'JEDEC JESD270-4·Counterpoint Research',
      surfaceNews:
        '삼성전자가 2026년 3분기 글로벌 HBM 매출 점유율 35%를 기록하며 1위 SK하이닉스(44%)와의 격차를 9%포인트로 좁혔다.',
      hiddenMechanism:
        'HBM4는 인터페이스 폭이 2,048비트로 두 배 넓어지고 베이스 다이가 선단 파운드리 로직 공정으로 넘어간다.',
      secondOrderImpact:
        '엔비디아 루빈 초기 물량은 TSMC와 협업한 SK하이닉스가 60~70%를 쥐고, 한미반도체 TC 본더 수명이 연장된다.',
      counterScenario:
        '삼성전자의 1c D램과 자체 4나노 베이스 다이 수율이 빠르게 안정되면 SK하이닉스 프리미엄이 줄어들 수 있다.',
      checkpoints: [
        { label: '루빈 양산 시점 3사 HBM4 실제 배정 비율', status: 'watch', note: '' },
        { label: '삼성전자 4나노 베이스 다이 수율', status: 'watch', note: '' },
      ],
      bodyMarkdown: `## 2026년 HBM 점유율 9%포인트 격차

==**전체 HBM 매출 격차는 9%포인트까지 줄었지만 엔비디아 루빈 초기 배정은 여전히 SK하이닉스가 60% 이상을 쥐는 구도다.**==

## 2,048비트 HBM4와 파운드리 베이스 다이

==**HBM4부터는 D램 미세화에 더해 파운드리 베이스 다이와 패키징 정렬이 공급 순위를 가른다.**==`,
    });

    expect(kit.naverTitle).not.toBe(
      '삼성전자 HBM 점유율 35% 추격, 엔비디아 루빈 HBM4는 SK하이닉스가 지킬까',
    );
    expect(kit.naverTitle).not.toMatch(/[—:·'‘’]/);
    expect(kit.paragraphCount).toBe(3);
    expect(kit.urlCount).toBe(1);
    expect(kit.hasRawMarkdown).toBe(false);
    expect(kit.linkUrl).toBe(
      'https://roundfolio.net/briefings/sk-hynix-samsung-micron-hbm4-rubin-share',
    );
    expect(kit.proseCharCount).toBeGreaterThanOrEqual(250);
    expect(kit.tags.length).toBeGreaterThanOrEqual(3);
    expect(kit.tags.length).toBeLessThanOrEqual(7);
  });

  it('세금·절세·배당 글에서는 알맞은 계산기를 자동 추천하고 링크 전환 시 단일 URL을 교체한다', () => {
    expect(
      detectSuggestedNaverLinkTarget(
        '12월 31일 밤에 넣은 IRP는 세액공제 탈락? 연금저축 ISA 막차 마감 시간',
        '연금저축과 IRP 900만 원 세액공제 마감 시간 정리',
        '',
      ),
    ).toBe('tax-saving-accounts');

    expect(
      detectSuggestedNaverLinkTarget(
        '해외주식 배당금 2,000만 원 넘으면 건강보험료 피부양자 탈락할까',
        '금융소득종합과세와 건보료 비교',
        '',
      ),
    ).toBe('dividend-tax');

    expect(
      detectSuggestedNaverLinkTarget(
        '미국주식 양도소득세 250만 원 공제와 손익통산 매도 마감일',
        '해외주식 양도세 계산',
        '',
      ),
    ).toBe('us-stock-tax');

    const taxKit = buildNaverEntryKit({
      slug: 'year-end-pension-irp-deposit-deadline-isa-carryover',
      title: '12월 31일 밤에 넣은 IRP는 세액공제 탈락? 연금저축 ISA 막차 마감 시간',
      summary: '연말정산 세액공제는 12월 31일 입금 완료 시점으로 판정한다.',
      bodyMarkdown:
        '## 입금 완료 기준\n\n==**연말정산 세액공제는 ETF 매수가 아니라 12월 31일 현금 입금 완료로 판정한다.**==',
      linkTarget: 'tax-saving-accounts',
    });
    expect(taxKit.suggestedLinkTarget).toBe('tax-saving-accounts');
    expect(taxKit.linkUrl).toBe('https://roundfolio.net/tools/tax-saving-accounts');
    expect(taxKit.urlCount).toBe(1);
    expect(taxKit.bodyText).toContain('연금저축 ISA 비교 계산기');
  });

  it('Q1 신규 계산기 3종과 시나리오 허브를 정확히 추천하고 단일 링크와 태그를 생성한다', () => {
    expect(
      detectSuggestedNaverLinkTarget(
        '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?',
        '부양가족 100만 원 기준과 예외 공제',
        '',
      ),
    ).toBe('dependent-1m-check');

    expect(
      detectSuggestedNaverLinkTarget(
        '총보수 0.0047%인데 실부담은 20배? 국내상장 미국 ETF 비용 비교',
        'S&P500 나스닥100 실부담비용률 비교',
        '',
      ),
    ).toBe('us-etf-real-cost');

    expect(
      detectSuggestedNaverLinkTarget(
        '2027년 생산적금융 ISA 전액 비과세, 기존 중개형과 둘 다 열까',
        '청년형 ISA 소득공제와 중복 보유 조건',
        '',
      ),
    ).toBe('productive-isa');

    expect(
      detectSuggestedNaverLinkTarget(
        '수익 구간별 세금 계산 시나리오 모음',
        '상황별 세금 시나리오 비교',
        '',
      ),
    ).toBe('scenarios');

    const etfKit = buildNaverEntryKit({
      slug: 'korea-listed-us-etf-real-expense-ratio-comparison',
      title: '총보수 0.0047%인데 실부담은 20배? 국내상장 미국 ETF 비용 비교',
      summary: '금융투자협회 실부담비용률과 15년 세후 비교',
      bodyMarkdown: '## 실부담비용률 비교\n\n==**표면 총보수보다 실부담비용률과 절세계좌 선택이 15년 세후 수익률을 더 크게 가른다.**==',
      linkTarget: 'us-etf-real-cost',
    });
    expect(etfKit.suggestedLinkTarget).toBe('us-etf-real-cost');
    expect(etfKit.linkUrl).toBe('https://roundfolio.net/tools/us-etf-real-cost');
    expect(etfKit.urlCount).toBe(1);
    expect(etfKit.hasRawMarkdown).toBe(false);
    expect(etfKit.tags).toContain('미국ETF실부담비용');

    const scenarioKit = buildNaverEntryKit({
      slug: 'scenarios',
      title: '해외주식 수익 구간별 세금 계산 시나리오',
      summary: '수익 500만 원부터 3,000만 원까지 세금 경계선을 미리 계산했다.',
      linkTarget: 'scenarios',
    });
    expect(scenarioKit.linkUrl).toBe('https://roundfolio.net/tools/scenarios');
    expect(scenarioKit.bodyText).toContain('상황별 투자 세금 계산 시나리오');
    expect(scenarioKit.urlCount).toBe(1);
  });

  it('장식 기호를 제거한 비복붙 제목을 만들고 빈 입력에도 안전하게 동작한다', () => {
    expect(buildNonDuplicateNaverTitle('엔화 820원 — 여행주·현대차: 비교')).not.toMatch(
      /[—–·•:'‘’]/,
    );
    const empty = buildNaverEntryKit({ slug: '', title: '' });
    expect(empty.urlCount).toBe(1);
    expect(empty.hasRawMarkdown).toBe(false);
    expect(empty.linkUrl).toBe('https://roundfolio.net/research');
  });
});
