// 재미 화면의 순수 로직. 상점 연습실 확률만 넥슨 공개 확률(docs/data/shop_probability.csv)이고,
// 나머지 숫자(가짜 FC, 키우기, 현질 예시)는 mockups/fun.html에서 정한 연습용 임의 값이다.
import type { Rng } from "../enhance/model";
import { bySn } from "../shop/model";
import type { ProbRow } from "../shop/data";

/* ── 상점 연습실 ── */

/** 넥슨 공개 확률을 쓰는 상품: [스페셜A] 행운의 BP 카드 (1억~2억). 결과가 BP로 정해져 있어 시세 없이 쓸 수 있다. */
export const PRACTICE_SN = 25898;
export const PRACTICE_PRODUCT = bySn(PRACTICE_SN)!;

/** 비공식: 연습용 가짜 FC. 시작 금액과 한 번 뽑는 값(실제 가격 아님). */
export const PRACTICE_START_FC = 1000;
export const PRACTICE_COST = 100;

/** 확률표에서 줄 하나를 뽑아 번호를 돌려준다. 난수를 주입받아 테스트에서 재현할 수 있다. */
export function drawRow(rows: readonly ProbRow[], rng: Rng): number {
  let r = rng() * 100;
  for (let i = 0; i < rows.length; i++) {
    r -= rows[i].count * rows[i].percent;
    if (r < 0) return i;
  }
  return rows.length - 1;
}

/* ── 선수 키우기 ── */

/** 비공식: 예시 유망주와 훈련별 OVR 상승 폭. 게임의 실제 성장과 무관. */
export const GROW_START_OVR = 52;
export const GROW_WEEKS = 5;
export const TRAININGS = [
  { name: "슛 훈련", gain: 3 },
  { name: "체력 훈련", gain: 2 },
  { name: "휴식", gain: 1 },
] as const;

/** 고른 훈련의 상승 폭 목록 → 최종 OVR. 정해진 주 수를 넘는 훈련은 무시한다. */
export const grownOvr = (gains: readonly number[]) =>
  gains.slice(0, GROW_WEEKS).reduce((a, b) => a + b, GROW_START_OVR);

/* ── 현질 안 했다면 ── */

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
