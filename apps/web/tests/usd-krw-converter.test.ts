import { describe, expect, it } from 'vitest';
import {
  findKoreanUsdMatches,
  formatExchangeRateMeta,
  formatKrwAmount,
  formatUsdMatchToKrw,
} from '../src/lib/usd-krw-converter.js';

const RATE = 1322.7;

describe('usd-krw-converter', () => {
  it('parses single, signed, decimal, and band Korean USD expressions', () => {
    const text =
      '올해 7,400억 달러를 쓰고 아마존은 -424억 달러, 마이크로소프트는 +186억 달러, 메타는 -21억 달러, 가트너는 2.7조 달러, 400억 달러대 흑자, 150달러 제품이다.';
    const matches = findKoreanUsdMatches(text);
    expect(matches.map((m) => m.raw)).toEqual([
      '7,400억 달러',
      '-424억 달러',
      '+186억 달러',
      '-21억 달러',
      '2.7조 달러',
      '400억 달러대',
      '150달러',
    ]);

    expect(matches.map((m) => formatUsdMatchToKrw(m, RATE))).toEqual([
      '약 979조 원',
      '약 -56조 원',
      '약 +25조 원',
      '약 -2.8조 원',
      '약 3,571조 원',
      '약 53조 원대',
      '약 20만 원',
    ]);
  });

  it('parses compound 조+억 and 억+만 expressions', () => {
    const text = '수주잔고 1조 8,000억 달러와 무역흑자 486억 1,000만 달러다.';
    const matches = findKoreanUsdMatches(text);
    expect(matches.map((m) => m.raw)).toEqual(['1조 8,000억 달러', '486억 1,000만 달러']);
    expect(matches.map((m) => formatUsdMatchToKrw(m, RATE))).toEqual([
      '약 2,381조 원',
      '약 64조 원',
    ]);
  });

  it('parses both range styles cleanly (shared unit and per-endpoint units)', () => {
    const text =
      '알파벳 1,950~2,050억 달러, 회사채 5,000억~6,000억 달러, 소규모 5억~15억 달러 구간이다.';
    const matches = findKoreanUsdMatches(text);
    expect(matches.map((m) => m.raw)).toEqual([
      '1,950~2,050억 달러',
      '5,000억~6,000억 달러',
      '5억~15억 달러',
    ]);
    expect(matches.map((m) => formatUsdMatchToKrw(m, RATE))).toEqual([
      '약 258~271조 원',
      '약 661~794조 원',
      '약 6,610억~2조 원',
    ]);
  });

  it('skips dollar expressions already followed by an explicit KRW anchor', () => {
    const inlineAnchor = '설비투자 전망은 약 7,400억 달러(약 980조 원)이고 2023년은 1,500억 달러였다.';
    const inlineMatches = findKoreanUsdMatches(inlineAnchor);
    expect(inlineMatches.map((m) => m.raw)).toEqual(['1,500억 달러']);

    // Across closing inline tag boundary (e.g. `<strong>7,400억 달러</strong>(약 980조 원)`)
    const splitMatches = findKoreanUsdMatches('7,400억 달러', '(약 980조 원)다.');
    expect(splitMatches).toEqual([]);
  });

  it('ignores non-amount dollar phrases and exchange-rate definitions', () => {
    const text = '원달러 환율은 1,320원대이며 1달러 = 1,323원, 1달러당 1,320원 기준, 달러 결제 비중이 높다.';
    expect(findKoreanUsdMatches(text)).toEqual([]);
  });

  it('formats smaller amounts and exchange-rate meta cleanly', () => {
    const text = '1억 달러, 1,000만 달러, 10만 달러, 1만 달러, 5달러';
    const matches = findKoreanUsdMatches(text);
    expect(matches.map((m) => formatUsdMatchToKrw(m, RATE))).toEqual([
      '약 1,320억 원',
      '약 132억 원',
      '약 1.3억 원',
      '약 1,320만 원',
      '약 6,600원',
    ]);
    expect(formatExchangeRateMeta(RATE)).toBe('1달러 = 1,323원 기준');
  });

  it('handles non-finite values, -0/+0 rounding, and 9,950~9,999 KRW carry-over to 1만 원 cleanly', () => {
    expect(formatKrwAmount(Number.NaN)).toBe('약 0원');
    expect(formatKrwAmount(Number.POSITIVE_INFINITY)).toBe('약 0원');
    expect(formatKrwAmount(-0.1)).toBe('약 0원');
    expect(formatKrwAmount(0, true)).toBe('약 0원');
    expect(formatKrwAmount(9_960)).toBe('약 1만 원');
    expect(formatKrwAmount(-9_960)).toBe('약 -1만 원');
    expect(formatKrwAmount(9_940)).toBe('약 9,900원');

    // RSI Cycle 107: non-string text / trailingContext and nullish match inputs degrade safely
    expect(findKoreanUsdMatches(null as unknown as string)).toEqual([]);
    expect(
      findKoreanUsdMatches('7,400억 달러', null as unknown as string).map((m) => m.raw),
    ).toEqual(['7,400억 달러']);
    expect(
      formatUsdMatchToKrw(
        null as unknown as Parameters<typeof formatUsdMatchToKrw>[0],
        RATE,
      ),
    ).toBe('약 0원');
  });
});
