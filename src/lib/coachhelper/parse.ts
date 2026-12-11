import { FormatError } from "../datacenter/parse";

// 넥슨 데이터센터 코치헬퍼(https://fconline.nexon.com/datacenter/coachhelper) 응답 파서. 화면에서도 쓰는 타입·상수를 함께 둔다.
// 형식은 코치헬퍼 앱 스크립트(ssl.nexon.com/s1/fc/online/obt/coachHelper/app.DA92Hv6i.js, 2026-12-11)를 읽고 맞췄다.
// 실제 응답 샘플은 아직 확인하지 않았다. 운영에서 첫 응답을 보고 고친다.
//  - 공통: { ResultCode: 1, ResultMsg, ResultData: {...} }. ResultCode는 문자열일 수도 있다.
//  - 포지션(POST /datacenter/CoachHelperRecommendCoachList, n4PositionNo):
//    GroupList [{rank, ids:[{id,name}], ratio}] 훈련코치 3개 조합, SingleList [{id,name,ratio}] 코치 하나씩,
//    TraitList_11 / TraitList_8 / TraitList_5 [{id,name,ratio}] 11강·8강·5강 획득 특성, updatedate(날짜 문자열).
//  - 선수(POST /datacenter/CoachHelperRecommendCoachListForPlayer, n8SpId + n4PositionNo):
//    PlayerInfo, TraitList_11 / TraitList_8 / TraitList_5. 조합은 없다.
//  - ratio는 0~1(화면은 ×100 해서 소수 한 자리 %).
// 값이 없거나 어긋나면 FormatError를 던진다. 값을 지어내지 않는다.

export { FormatError };

export const COACH_SOURCE = "넥슨 코치헬퍼 · 1:1 공식경기 슈챔~월클3";

/** 코치헬퍼 n4PositionNo. 넥슨 spposition 번호와 같다(앱 스크립트의 표 dy, src/lib/tier GROUPS와 같은 번호). */
export const POSITION_NO: Record<string, number> = {
  GK: 0, SW: 1, RWB: 2, RB: 3, RCB: 4, CB: 5, LCB: 6, LB: 7, LWB: 8, RDM: 9, CDM: 10, LDM: 11, RM: 12, RCM: 13, CM: 14, LCM: 15,
  LM: 16, RAM: 17, CAM: 18, LAM: 19, RF: 20, CF: 21, LF: 22, RW: 23, RS: 24, ST: 25, LS: 26, LW: 27,
};

export interface Rate { id: number; name: string; ratio: number }
export interface Combo { rank: number; names: string[]; ratio: number }
export interface CoachHelper {
  /** 훈련코치 3개 조합(포지션만). */
  combos: Combo[];
  /** 훈련코치 하나씩(포지션만). */
  coaches: Rate[];
  /** 11강 획득(훈련코치), 8강 획득(신규특성), 5강 획득(일반 특성). */
  t11: Rate[];
  t8: Rate[];
  t5: Rate[];
  /** 넥슨이 준 기준 시각 문자열. 선수 결과에는 없을 수 있다. */
  updated: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function parseCoachHelper(body: string, what: string): CoachHelper {
  const fail = (why: string) => new FormatError(`코치헬퍼(${what}): ${why}`);
  let j: unknown;
  try { j = JSON.parse(body); } catch { throw fail("JSON이 아닙니다. 점검·차단·오류 페이지일 수 있습니다."); }
  if (!isObj(j)) throw fail("응답이 객체가 아닙니다.");
  const code = Number(j.ResultCode);
  if (code !== 1) throw fail(`ResultCode ${String(j.ResultCode)} ${typeof j.ResultMsg === "string" ? j.ResultMsg : ""}`.trim());
  const d = j.ResultData;
  if (!isObj(d)) throw fail("ResultData가 없습니다.");

  const ratio = (v: unknown, at: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 1) throw fail(`${at}의 ratio가 0~1이 아닙니다(${String(v)}).`);
    return n;
  };
  const rate = (x: unknown, at: string): Rate => {
    if (!isObj(x) || typeof x.name !== "string" || !x.name.trim()) throw fail(`${at}에 이름이 없습니다.`);
    return { id: Number(x.id), name: x.name.trim(), ratio: ratio(x.ratio, at) };
  };
  const list = (k: string) => {
    const v = d[k];
    if (v === undefined || v === null) return null;
    if (!Array.isArray(v)) throw fail(`${k}가 배열이 아닙니다.`);
    return v;
  };
  const traits = ["TraitList_11", "TraitList_8", "TraitList_5"].map(list);
  if (traits.every((x) => x === null)) throw fail("TraitList_11·TraitList_8·TraitList_5가 모두 없습니다. 형식이 바뀌었을 수 있습니다.");
  const [t11, t8, t5] = traits.map((v, i) => (v ?? []).map((x, n) => rate(x, `${["TraitList_11", "TraitList_8", "TraitList_5"][i]}[${n}]`)));
  const combos = (list("GroupList") ?? []).map((x, n): Combo => {
    if (!isObj(x) || !Array.isArray(x.ids) || x.ids.length === 0) throw fail(`GroupList[${n}]에 ids가 없습니다.`);
    return { rank: Number(x.rank) || n + 1, names: x.ids.map((c, k) => rate({ ...(isObj(c) ? c : {}), ratio: 0 }, `GroupList[${n}].ids[${k}]`).name), ratio: ratio(x.ratio, `GroupList[${n}]`) };
  });
  const coaches = (list("SingleList") ?? []).map((x, n) => rate(x, `SingleList[${n}]`));
  return { combos, coaches, t11, t8, t5, updated: typeof d.updatedate === "string" ? d.updatedate : "" };
}

/** "2026.12.11" 처럼. 읽지 못하면 넥슨 문자열 그대로. */
export const updatedLabel = (s: string) => {
  const t = new Date(s.replace(" ", "T"));
  return s && !Number.isNaN(t.getTime()) ? `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, "0")}.${String(t.getDate()).padStart(2, "0")}` : s;
};
