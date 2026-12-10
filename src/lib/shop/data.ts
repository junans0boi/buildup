// docs/data/shop_probability.csv에서 생성한 넥슨 공개 확률(확인 2026-12-10). CSV와 같은지는 shop.test.ts가 검증한다.
// 출처: https://iteminfo.nexon.com/probability/fco?sn={sn} (판매 기간 2026-12-03 점검 후 ~ 2027-01-07 점검 전)

export type ProbRow = {
  item: string;
  /** 같은 확률을 가진 아이템 수 */
  count: number;
  /** 아이템 1개당 확률(%) */
  percent: number;
  /** 결과가 BP로 정해져 있으면 그 BP */
  bp?: number;
  /** 결과가 다른 상품이면 그 상품의 sn */
  ref?: number;
};
export type Product = { sn: number; name: string; kind: "선수팩" | "상자" | "BP카드"; rows: ProbRow[] };

export const CHECKED = "2026-12-10";
export const SOURCE = (sn: number) => `https://iteminfo.nexon.com/probability/fco?sn=${sn}`;
export const PRODUCTS: Product[] = [{"sn": 25898, "name": "[스페셜A] 행운의 BP 카드 (1억~2억)", "kind": "BP카드", "rows": [{"item": "BP 2억", "count": 1, "percent": 27.0, "bp": 200000000}, {"item": "BP 1.4억", "count": 1, "percent": 55.0, "bp": 140000000}, {"item": "BP 1억", "count": 1, "percent": 18.0, "bp": 100000000}]}, {"sn": 25903, "name": "BP 카드 10억", "kind": "BP카드", "rows": [{"item": "BP 10억", "count": 1, "percent": 100.0, "bp": 1000000000}]}, {"sn": 25902, "name": "BP 카드 20억", "kind": "BP카드", "rows": [{"item": "BP 20억", "count": 1, "percent": 100.0, "bp": 2000000000}]}, {"sn": 25913, "name": "[11강 or BP] 반반 상자", "kind": "상자", "rows": [{"item": "26UP, DR, UC, 26KB Top Price 160 선수팩 (11강, 118+)", "count": 1, "percent": 50.0, "ref": 25894}, {"item": "BP 카드 10억", "count": 1, "percent": 50.0, "ref": 25903}]}, {"sn": 25912, "name": "[선수팩 80%] 루돌프 상자", "kind": "상자", "rows": [{"item": "[루돌프] 선수팩 상자", "count": 1, "percent": 80.0, "ref": 25922}, {"item": "BP 카드 20억", "count": 1, "percent": 20.0, "ref": 25902}]}, {"sn": 25922, "name": "[루돌프] 선수팩 상자", "kind": "상자", "rows": [{"item": "DR, 26KB 8~11강 + 30억 BP", "count": 1, "percent": 5.5}, {"item": "26UP, UC 포함 Top Price 180 선수팩 (11강, 116+)", "count": 1, "percent": 94.5}]}, {"sn": 25894, "name": "26UP, DR, UC, 26KB Top Price 160 선수팩 (11강, 118+)", "kind": "선수팩", "rows": [{"item": "개봉일 0~1시 사이 기준가 TOP 1~10위", "count": 10, "percent": 0.0002323636025653}, {"item": "개봉일 0~1시 사이 기준가 TOP 11~20위", "count": 10, "percent": 0.0004647272051306}, {"item": "개봉일 0~1시 사이 기준가 TOP 21~30위", "count": 10, "percent": 0.0006970908076959}, {"item": "개봉일 0~1시 사이 기준가 TOP 31~40위", "count": 10, "percent": 0.0009294544102612}, {"item": "개봉일 0~1시 사이 기준가 TOP 41~50위", "count": 10, "percent": 0.0011618180128265}, {"item": "개봉일 0~1시 사이 기준가 TOP 51~60위", "count": 10, "percent": 0.0013941816153918}, {"item": "개봉일 0~1시 사이 기준가 TOP 61~70위", "count": 10, "percent": 0.0016265452179571}, {"item": "개봉일 0~1시 사이 기준가 TOP 71~80위", "count": 10, "percent": 0.0018589088205224}, {"item": "개봉일 0~1시 사이 기준가 TOP 81~90위", "count": 10, "percent": 0.232363602565294}, {"item": "개봉일 0~1시 사이 기준가 TOP 91~100위", "count": 10, "percent": 0.464727205130588}, {"item": "개봉일 0~1시 사이 기준가 TOP 101~110위", "count": 10, "percent": 0.697090807695883}, {"item": "개봉일 0~1시 사이 기준가 TOP 111~120위", "count": 10, "percent": 0.929454410261177}, {"item": "개봉일 0~1시 사이 기준가 TOP 121~140위", "count": 20, "percent": 2.09127242308765}, {"item": "개봉일 0~1시 사이 기준가 TOP 141~150위", "count": 10, "percent": 1.85890882052235}, {"item": "개봉일 0~1시 사이 기준가 TOP 151~160위", "count": 10, "percent": 1.62654521795706}]}];
