import type { OvrPosition } from "../ovr";
import { MAX_LV } from "../player/ability";

/** 자리 하나. x·y는 피치 위 중심(%), 위쪽이 상대 골문. */
export interface Slot { pos: OvrPosition; x: number; y: number }

const BACK4: Slot[] = [{ pos: "LB", x: 12, y: 66 }, { pos: "CB", x: 37, y: 71 }, { pos: "CB", x: 63, y: 71 }, { pos: "RB", x: 88, y: 66 }];
const GK: Slot = { pos: "GK", x: 50, y: 89 };
const BACK3: Slot[] = [{ pos: "CB", x: 25, y: 69 }, { pos: "CB", x: 50, y: 72 }, { pos: "CB", x: 75, y: 69 }];
const BACK5: Slot[] = [{ pos: "LWB", x: 10, y: 60 }, { pos: "CB", x: 30, y: 70 }, { pos: "CB", x: 50, y: 72 }, { pos: "CB", x: 70, y: 70 }, { pos: "RWB", x: 90, y: 60 }];
const ST2: Slot[] = [{ pos: "ST", x: 34, y: 5 }, { pos: "ST", x: 66, y: 5 }];
const FRONT3: Slot[] = [{ pos: "LW", x: 15, y: 10 }, { pos: "ST", x: 50, y: 5 }, { pos: "RW", x: 85, y: 10 }];
const MID4: Slot[] = [{ pos: "LM", x: 12, y: 34 }, { pos: "CM", x: 37, y: 40 }, { pos: "CM", x: 63, y: 40 }, { pos: "RM", x: 88, y: 34 }];
const CM3: Slot[] = [{ pos: "CM", x: 25, y: 40 }, { pos: "CM", x: 50, y: 42 }, { pos: "CM", x: 75, y: 40 }];
const CDM2: Slot[] = [{ pos: "CDM", x: 34, y: 50 }, { pos: "CDM", x: 66, y: 50 }];
const CDM1: Slot = { pos: "CDM", x: 50, y: 52 };

/**
 * 고를 수 있는 포메이션. 문자열은 커뮤니티 첨부 형식(src/lib/community/rules.ts parseFormation)과 같다.
 * 이름은 전적 추정(src/lib/analysis/diagnose.ts formationOf)과 같은 줄 구분(수비-수비형 미드-미드-공격형 미드-공격)을 따른다.
 * 그래서 CDM 1명 + CM 2명 + 공격 3명은 4-3-3이 아니라 4-1-2-3이다.
 */
export const FORMATIONS: Record<string, Slot[]> = {
  "4-2-3-1": [
    { pos: "ST", x: 50, y: 5 }, { pos: "LW", x: 15, y: 20 }, { pos: "CAM", x: 50, y: 26 }, { pos: "RW", x: 85, y: 20 },
    { pos: "CDM", x: 34, y: 46 }, { pos: "CDM", x: 66, y: 46 }, ...BACK4, GK,
  ],
  // 게임의 넓은 4-2-3-1(LM·CAM·RM). 줄 구분으로는 4-2-2-1-1이라 없으면 전적·닉네임 불러오기가 막힌다
  "4-2-2-1-1": [{ pos: "ST", x: 50, y: 5 }, { pos: "LM", x: 12, y: 30 }, { pos: "CAM", x: 50, y: 24 }, { pos: "RM", x: 88, y: 30 }, ...CDM2, ...BACK4, GK],
  "4-1-2-3": [...FRONT3, { pos: "CM", x: 25, y: 38 }, { pos: "CM", x: 75, y: 38 }, { pos: "CDM", x: 50, y: 48 }, ...BACK4, GK],
  "4-3-3": [...FRONT3, ...CM3, ...BACK4, GK],
  "4-4-2": [...ST2, ...MID4, ...BACK4, GK],
  "4-1-4-1": [{ pos: "ST", x: 50, y: 5 }, ...MID4, CDM1, ...BACK4, GK],
  "4-2-2-2": [...ST2, { pos: "CAM", x: 25, y: 24 }, { pos: "CAM", x: 75, y: 24 }, ...CDM2, ...BACK4, GK],
  "4-2-1-3": [...FRONT3, { pos: "CAM", x: 50, y: 26 }, ...CDM2, ...BACK4, GK],
  "4-2-1-1-2": [...ST2, { pos: "CAM", x: 50, y: 22 }, { pos: "CM", x: 50, y: 37 }, ...CDM2, ...BACK4, GK],
  "4-2-4": [{ pos: "LW", x: 12, y: 12 }, ...ST2, { pos: "RW", x: 88, y: 12 }, { pos: "CM", x: 34, y: 42 }, { pos: "CM", x: 66, y: 42 }, ...BACK4, GK],
  "4-1-2-1-2": [...ST2, { pos: "CAM", x: 50, y: 22 }, { pos: "CM", x: 25, y: 38 }, { pos: "CM", x: 75, y: 38 }, { pos: "CDM", x: 50, y: 50 }, ...BACK4, GK],
  "4-3-1-2": [...ST2, { pos: "CAM", x: 50, y: 22 }, ...CM3, ...BACK4, GK],
  "4-4-1-1": [{ pos: "ST", x: 50, y: 5 }, { pos: "CAM", x: 50, y: 22 }, ...MID4, ...BACK4, GK],
  "4-5-1": [{ pos: "ST", x: 50, y: 5 }, { pos: "LM", x: 10, y: 34 }, ...CM3, { pos: "RM", x: 90, y: 34 }, ...BACK4, GK],
  "4-1-3-2": [...ST2, { pos: "LM", x: 15, y: 34 }, { pos: "CM", x: 50, y: 38 }, { pos: "RM", x: 85, y: 34 }, CDM1, ...BACK4, GK],
  "3-4-3": [...FRONT3, { pos: "LM", x: 12, y: 38 }, { pos: "CM", x: 37, y: 44 }, { pos: "CM", x: 63, y: 44 }, { pos: "RM", x: 88, y: 38 }, ...BACK3, GK],
  "3-4-1-2": [...ST2, { pos: "CAM", x: 50, y: 22 }, ...MID4, ...BACK3, GK],
  "3-1-4-2": [...ST2, ...MID4, CDM1, ...BACK3, GK],
  "5-3-2": [...ST2, ...CM3, ...BACK5, GK],
  "5-2-1-2": [...ST2, { pos: "CAM", x: 50, y: 22 }, { pos: "CM", x: 34, y: 40 }, { pos: "CM", x: 66, y: 40 }, ...BACK5, GK],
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

/**
 * 이 브라우저의 마지막 스쿼드(쿠키). 주소에 스쿼드가 없으면 스쿼드메이커는 이 브라우저에 남은 스쿼드를 되살리는데,
 * 서버가 그걸 알아야 이름·카드·시세를 첫 화면에 같이 내려 준다. 값은 주소 꼴(f, p, b = 후보 spid).
 */
export const SQUAD_COOKIE = "buildup_squad";
export const squadCookie = (sq: Squad, bench: (Placed | null)[]) => {
  const u = new URLSearchParams({ f: sq.formation, p: playersParam(sq) });
  const b = bench.flatMap((x) => (x ? [x.spid] : [])).join(",");
  if (b) u.set("b", b);
  return u.toString();
};
export function readSquadCookie(v: string | undefined): { squad: Squad; bench: number[] } | null {
  if (!v) return null;
  const u = new URLSearchParams(v);
  return {
    squad: parseSquad({ f: u.get("f") ?? "", p: u.get("p") ?? "" }),
    bench: (u.get("b") ?? "").split(",").filter((s) => /^\d{6,10}$/.test(s)).slice(0, 7).map(Number),
  };
}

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

/** 급여 한도. 넥슨 공식 스쿼드메이커와 FC INFO·FCGG·토마스가 모두 315로 표시(2026-12-10)해 화면에 "공식"으로 표시한다. */
export const PAY_CAP = 315;
