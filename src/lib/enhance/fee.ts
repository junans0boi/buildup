/**
 * 이적시장 수수료. 비공식: 등급별 수수료율과 쿠폰(최대 50% 할인)은 FCGG 화면에서 본 값이고
 * 넥슨 공식 출처를 확인하지 못했다. 쿠폰은 "수수료율 x (1 - 할인)"으로 가정했고
 * shortcut: 소수점은 수수료를 버림 처리했다. 공식 규칙 확인되면 교체.
 */
export const FEE_GRADES = [
  { id: "basic", label: "기본", rate: 40 },
  { id: "pcbang", label: "프리미엄 PC방", rate: 30 },
  { id: "top", label: "TOP CLASS", rate: 20 },
] as const;
export const COUPON_MAX = 50;

export function sellFee(price: number, ratePct: number, couponPct = 0) {
  const rate = (ratePct * (1 - Math.min(COUPON_MAX, Math.max(0, couponPct)) / 100)) / 100;
  const fee = Math.floor(price * rate);
  return { rate, fee, receive: price - fee };
}
