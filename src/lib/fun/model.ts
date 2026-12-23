// 재미 화면 '현질 안 했다면'의 순수 로직. 숫자는 mockups/fun.html에서 정한 임의 값이다.

/** 비공식: 가짜 구매 예시. 실제 상품·가격·시세가 아니다. */
export const NOPAY_EXAMPLES = [
  { label: "선수팩 예시", fc: 9900, got: 7, ev: 12 },
  { label: "상자 예시", fc: 4950, got: 9, ev: 6 },
  { label: "스페셜 상점 예시", fc: 19800, got: 14, ev: 25 },
] as const;

/** 받은 값이 기댓값의 몇 %인지(반올림). */
export const evPercent = (got: number, ev: number) => (ev > 0 ? Math.round((got / ev) * 100) : 0);

export function nopaySummary(items: readonly { fc: number; got: number; ev: number }[]) {
  const sum = (k: "fc" | "got" | "ev") => items.reduce((a, x) => a + x[k], 0);
  const got = sum("got");
  const ev = sum("ev");
  return { fc: sum("fc"), got, ev, percent: evPercent(got, ev) };
}

/** 충전 금액(원) 환산. 1원 = 1캐시, 10캐시 = 1 FC(웹샵 99,000캐시 = 9,900 FC). 치킨 1마리 값은 비공식 가정. */
export const CASH_PER_FC = 10;
export const CHICKEN_WON = 20_000;
export const nopayFromWon = (won: number) => {
  const w = Math.max(0, Math.floor(won));
  return { cash: w, fc: Math.floor(w / CASH_PER_FC), chicken: Math.floor(w / CHICKEN_WON) };
};
