import { FormatError } from "../datacenter/parse";

// POST /datacenter/PlayerPriceGraph 응답 파서. 브라우저 화면에서도 쓰는 상수·타입을 함께 둔다(이 파일은 DB·fetch를 모른다).
//
// 주의: 실제 응답 샘플을 아직 확인하지 않았다(2026-12-10). 참고 저장소 Donghary/fco-trading이 읽는 방식
// (docs/research.md 6-7)으로 추정한 파서다. 사용자가 `pnpm collect:datacenter:probe --price`로 받은 샘플로 확인한 뒤 고친다.
//  - 현재가: 본문 안 `alt="1,234"`. 거래 없는 카드나 없는 spid는 없거나 0이다.
//  - 일별 시세: 본문 안 `"value": ["…", …]`와 `"time": ["11.16", …]` 배열. 최대 365일, 마지막이 어제.
// 둘 다 없으면 형식이 바뀐 것으로 보고 FormatError를 던진다. 값을 지어내지 않는다.

export { FormatError };

export const PRICE_SOURCE = "넥슨 FC온라인 데이터센터, 하루 단위 시세";

export interface PriceGraph {
  /** 현재가(BP). 거래가 없거나 데이터센터가 0을 주면 null. */
  price: number | null;
  /** [날짜("11.16"), 값] 목록. 마지막이 어제. */
  history: [string, number][];
}

const series = (html: string, key: string) => {
  const m = new RegExp(`"${key}"\\s*:\\s*\\[([^\\]]*)\\]`).exec(html);
  return m ? [...m[1].matchAll(/"([^"]*)"|(-?[\d.]+)/g)].map((x) => x[1] ?? x[2]) : null;
};

export function parsePriceGraph(html: string, spid: number, grade: number): PriceGraph {
  const fail = (why: string) => new FormatError(`PlayerPriceGraph(${spid}, ${grade}강): ${why}`);
  const values = series(html, "value");
  const times = series(html, "time");
  if (!values || !times) throw fail('일별 시세 배열("value", "time")이 없습니다. 형식이 바뀌었거나 점검·차단 페이지입니다.');
  if (values.length !== times.length) throw fail(`"value"(${values.length}개)와 "time"(${times.length}개) 길이가 다릅니다.`);
  const history = values.map((v, i): [string, number] => {
    const n = Number(v.replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0) throw fail(`일별 시세에 숫자가 아닌 값이 있습니다(${v}).`);
    return [times[i], Math.round(n)];
  });
  const alt = /alt="([\d,]+)"/.exec(html)?.[1];
  const price = alt ? Number(alt.replace(/,/g, "")) : 0;
  if (!Number.isSafeInteger(price)) throw fail(`현재가를 읽지 못했습니다(${alt}).`);
  return { price: price > 0 ? price : null, history };
}
