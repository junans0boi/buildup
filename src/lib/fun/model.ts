// 재미 화면의 순수 로직. 여기 숫자는 모두 비공식, mockups/fun.html에서 정한 연습용 임의 값이다.
// 실제 게임 확률·가격·시세와 아무 관계가 없다.
import type { Rng } from "../enhance/model";

/* ── 상점 연습실 ── */

/** 비공식: 연습용 임의 확률. 합은 1. */
export const PRACTICE_GRADES = [
  { name: "최고", p: 0.05 },
  { name: "희귀", p: 0.25 },
  { name: "일반", p: 0.7 },
] as const;
export type PracticeGrade = (typeof PRACTICE_GRADES)[number]["name"];

/** 비공식: 연습용 가짜 FC. 시작 금액과 한 번 뽑는 값. */
export const PRACTICE_START_FC = 1000;
export const PRACTICE_COST = 100;

/** 등급 하나를 뽑는다. 난수를 주입받아 테스트에서 재현할 수 있다. */
export function drawGrade(rng: Rng): PracticeGrade {
  let r = rng();
  for (const g of PRACTICE_GRADES) {
    if (r < g.p) return g.name;
    r -= g.p;
  }
  return "일반";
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
