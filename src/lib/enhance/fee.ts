/**
 * 이적시장 수수료. 기본 40%에 할인을 더해 뺀다: 40% x (1 - PC방 30% - TOP 20% - 쿠폰).
 * 근거: FCGG("프리미엄 PC방 30% 할인", "TOP CLASS 20% 할인")와 FC INFO 계산식이 같다(docs/reference-audit.md).
 * 비공식: 넥슨 공지를 찾지 못했다. 할인을 더하는지 곱하는지, 소수점 처리(수수료 버림)는 가정이다.
 */
export const BASE_FEE = 40;
export const DISCOUNTS = { pcbang: 30, top: 20 } as const;
export const COUPONS = [0, 10, 20, 30, 40, 50] as const;

export function sellFee(price: number, opt: { pcbang?: boolean; top?: boolean; coupon?: number } = {}) {
  const off = (opt.pcbang ? DISCOUNTS.pcbang : 0) + (opt.top ? DISCOUNTS.top : 0) + Math.min(50, Math.max(0, opt.coupon ?? 0));
  const rate = (BASE_FEE * Math.max(0, 100 - off)) / 10000;
  const fee = Math.floor(price * rate);
  return { rate, fee, receive: price - fee };
}
