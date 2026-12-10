import type { OvrPosition } from "../ovr";
import { MAX_LV } from "../player/ability";

/** 자리 하나. x·y는 피치 위 중심(%), 위쪽이 상대 골문. */
export interface Slot { pos: OvrPosition; x: number; y: number }

const BACK4: Slot[] = [{ pos: "LB", x: 12, y: 66 }, { pos: "CB", x: 37, y: 71 }, { pos: "CB", x: 63, y: 71 }, { pos: "RB", x: 88, y: 66 }];
const GK: Slot = { pos: "GK", x: 50, y: 89 };

/** 고를 수 있는 포메이션. 문자열은 커뮤니티 첨부 형식(src/lib/community/rules.ts parseFormation)과 같다. */
export const FORMATIONS: Record<string, Slot[]> = {
  "4-2-3-1": [
    { pos: "ST", x: 50, y: 5 }, { pos: "LW", x: 15, y: 20 }, { pos: "CAM", x: 50, y: 26 }, { pos: "RW", x: 85, y: 20 },
    { pos: "CDM", x: 34, y: 46 }, { pos: "CDM", x: 66, y: 46 }, ...BACK4, GK,
  ],
  "4-3-3": [
    { pos: "LW", x: 15, y: 10 }, { pos: "ST", x: 50, y: 5 }, { pos: "RW", x: 85, y: 10 },
    { pos: "CM", x: 25, y: 38 }, { pos: "CDM", x: 50, y: 46 }, { pos: "CM", x: 75, y: 38 }, ...BACK4, GK,
  ],
  "4-4-2": [
    { pos: "ST", x: 34, y: 6 }, { pos: "ST", x: 66, y: 6 },
    { pos: "LM", x: 12, y: 34 }, { pos: "CM", x: 37, y: 42 }, { pos: "CM", x: 63, y: 42 }, { pos: "RM", x: 88, y: 34 }, ...BACK4, GK,
  ],
  "4-1-2-1-2": [
    { pos: "ST", x: 34, y: 5 }, { pos: "ST", x: 66, y: 5 }, { pos: "CAM", x: 50, y: 22 },
    { pos: "CM", x: 25, y: 38 }, { pos: "CM", x: 75, y: 38 }, { pos: "CDM", x: 50, y: 50 }, ...BACK4, GK,
  ],
  "3-4-3": [
    { pos: "LW", x: 15, y: 10 }, { pos: "ST", x: 50, y: 5 }, { pos: "RW", x: 85, y: 10 },
    { pos: "LM", x: 12, y: 38 }, { pos: "CM", x: 37, y: 44 }, { pos: "CM", x: 63, y: 44 }, { pos: "RM", x: 88, y: 38 },
    { pos: "CB", x: 25, y: 69 }, { pos: "CB", x: 50, y: 72 }, { pos: "CB", x: 75, y: 69 }, GK,
  ],
};
export const DEFAULT_FORMATION = "4-2-3-1";

export interface Placed { spid: number; lv: number }
export interface Squad { formation: string; players: (Placed | null)[] }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * URL → 스쿼드. f=포메이션, p=자리 순서대로 "spid" 또는 "spid.강화"를 쉼표로(빈 자리는 비움).
 * 틀린 값은 버리고, 자리 수보다 많은 값은 자른다.
 */
export function parseSquad(raw: Record<string, string | string[] | undefined>): Squad {
  const f = first(raw.f);
  const formation = Object.hasOwn(FORMATIONS, f) ? f : DEFAULT_FORMATION;
  const parts = first(raw.p).split(",");
  const players = FORMATIONS[formation].map((_, i) => {
    const m = /^(\d{6,10})(?:\.(\d{1,2}))?$/.exec(parts[i]?.trim() ?? "");
    if (!m) return null;
    const lv = m[2] ? Number(m[2]) : 1;
    return { spid: Number(m[1]), lv: lv >= 1 && lv <= MAX_LV ? lv : 1 };
  });
  return { formation, players };
}

/** URL의 p 값. 끝의 빈 자리는 지운다. */
export const playersParam = (sq: Squad) =>
  sq.players.map((x) => (x ? (x.lv > 1 ? `${x.spid}.${x.lv}` : `${x.spid}`) : "")).join(",").replace(/,+$/, "");

/** 스쿼드 → /squad 주소. s는 고른 자리 번호, q는 검색어. 빈 값은 넣지 않는다. */
export function squadHref(sq: Squad, extra: { s?: number | null; q?: string } = {}) {
  const u = new URLSearchParams();
  if (sq.formation !== DEFAULT_FORMATION) u.set("f", sq.formation);
  const p = playersParam(sq);
  if (p) u.set("p", p);
  if (extra.s !== undefined && extra.s !== null) u.set("s", String(extra.s));
  if (extra.q) u.set("q", extra.q);
  const s = u.toString();
  return s ? `/squad?${s}` : "/squad";
}

/** i번 자리를 바꾼 새 스쿼드. */
export const withSlot = (sq: Squad, i: number, v: Placed | null): Squad => ({ ...sq, players: sq.players.map((x, j) => (j === i ? v : x)) });

/** 포메이션만 바꾼 스쿼드. 선수는 자리 번호 그대로 옮긴다. */
export const withFormation = (sq: Squad, formation: string): Squad => ({
  formation,
  players: FORMATIONS[formation].map((_, i) => sq.players[i] ?? null),
});

/** 커뮤니티 글쓰기 주소(/community/new?f=&spids=). 선수가 없으면 null. 강화는 커뮤니티 형식에 없어 뺀다. */
export function communityHref(sq: Squad) {
  const spids = sq.players.filter((x): x is Placed => x !== null).map((x) => x.spid);
  return spids.length ? `/community/new?${new URLSearchParams({ f: sq.formation, spids: spids.join(",") })}` : null;
}

/** 우리 자리(OvrPosition) → 랭커 통계의 넥슨 포지션 이름들(LCB·RCB 등 좌우 구분 포함). */
const SIDES: Partial<Record<OvrPosition, string[]>> = {
  CB: ["CB", "LCB", "RCB"], CDM: ["CDM", "LDM", "RDM"], CM: ["CM", "LCM", "RCM"], CAM: ["CAM", "LAM", "RAM"], ST: ["ST", "LS", "RS"],
};
export const nexonPositions = (p: OvrPosition) => SIDES[p] ?? [p];

/** 급여 한도. FC INFO·FCGG·토마스 스쿼드메이커가 모두 315로 표시(2026-12-10). 넥슨 공식 문서로는 확인 못 해 화면에 "비공식"으로 표시한다. */
export const PAY_CAP = 315;
