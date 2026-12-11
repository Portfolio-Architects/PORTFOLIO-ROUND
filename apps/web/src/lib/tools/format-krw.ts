export function formatKrwKorean(amount: number): string {
  if (!Number.isFinite(amount)) return '0원';
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (abs === 0) return '0원';
  if (abs >= 10_000) {
    const totalMan = Math.round(abs / 10_000);
    if (totalMan >= 10_000) {
      const eok = Math.floor(totalMan / 10_000);
      const man = totalMan % 10_000;
      return man > 0
        ? `${sign}${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만 원`
        : `${sign}${eok.toLocaleString('ko-KR')}억 원`;
    }
    return `${sign}${totalMan.toLocaleString('ko-KR')}만 원`;
  }
  return `${sign}${abs.toLocaleString('ko-KR')}원`;
}
