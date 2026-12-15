import { FormatError } from "../datacenter/parse";

// POST /datacenter/PlayerPriceGraph 응답 파서. 브라우저 화면에서도 쓰는 상수·타입을 함께 둔다(이 파일은 DB·fetch를 모른다).
//
// 2026-12-15 실제 응답 3건으로 확인(fixtures.ts). 응답은 HTML 조각이고 단위는 BP다(화면 툴팁 "… BP").
//  - 현재가: `<strong alt="1,000" title="1,000">`(div.add_info). 강화(n1strong)마다 값이 다르다.
//  - 일별 시세: 스크립트 안 `"time": ["12.15", …]`, `"value": ["1000", …]` 365개, 마지막이 어제.
//  - 거래가 없는 카드도 마지막 값을 계속 보여 준다(예: 8.28부터 그대로). 그래서 일별 값이 변하지 않은 날 수(flatDays)도 돌려준다.
// 둘 다 없으면 형식이 바뀐 것으로 보고 FormatError를 던진다. 값을 지어내지 않는다.

export { FormatError };

export const PRICE_SOURCE = "넥슨 FC온라인 데이터센터, 하루 단위 시세";

export interface PriceGraph {
  /** 현재가(BP). 거래가 없거나 데이터센터가 0을 주면 null. */
  price: number | null;
  /** [날짜("11.16"), 값] 목록. 마지막이 어제. */
  history: [string, number][];
  /** 일별 값이 마지막 값과 같은 채로 이어진 날 수(어제 포함). 거래가 없는 카드를 가려낸다. */
  flatDays: number;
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
  let flatDays = history.length ? 1 : 0;
  while (flatDays < history.length && history[history.length - 1 - flatDays][1] === history[history.length - 1][1]) flatDays++;
  return { price: price > 0 ? price : null, history, flatDays };
}
