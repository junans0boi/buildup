import type { OvrPosition } from "../ovr";
import type { PlayerLine } from "../nexon/record";
import { formationOf } from "../analysis/diagnose";
import { SUB } from "../analysis/history";
import { FORMATIONS, squadHref, type Placed, type Squad } from "../squad/squad";

// 줄은 formationOf와 같은 구분(공격 20~27, 공격형 미드 17~19, 미드 12~16, 수비형 미드 9~11, 수비 1~8, GK 0). 줄 안에서는 왼쪽부터.
const LINES: [number, number][] = [[20, 27], [17, 19], [12, 16], [9, 11], [1, 8], [0, 0]];
// 스쿼드메이커 자리 좌표(%)와 같은 척도: 위쪽이 상대 골문. 줄별 높이.
const LINE_Y = [3, 24, 37, 47, 70, 90];
const LEFT_TO_RIGHT = [8, 7, 6, 5, 4, 3, 2, 1, 11, 10, 9, 16, 15, 14, 13, 12, 19, 18, 17, 27, 22, 26, 25, 21, 24, 20, 23, 0];

/** 선발을 실제 포지션 번호대로 경기장 좌표에 놓는다. 줄 안에서는 왼쪽부터 고르게. */
export function placeStarters<T extends Pick<PlayerLine, "position">>(starters: T[]): (T & { x: number; y: number })[] {
  return LINES.flatMap(([lo, hi], li) => {
    const row = starters.filter((p) => p.position >= lo && p.position <= hi).sort((a, b) => LEFT_TO_RIGHT.indexOf(a.position) - LEFT_TO_RIGHT.indexOf(b.position));
    const width = Math.min(76, (row.length - 1) * 25);
    return row.map((p, i) => ({ ...p, x: row.length === 1 ? 50 : 50 - width / 2 + (i * width) / (row.length - 1), y: LINE_Y[li] }));
  });
}

/** 넥슨 포지션 이름(LCB, RDM, LS…) → OVR 계산 자리. 모르면 null. */
export function ovrPos(name: string): OvrPosition | null {
  const known: OvrPosition[] = ["ST", "CF", "LF", "RF", "LW", "RW", "CAM", "LM", "RM", "CM", "CDM", "LWB", "RWB", "LB", "RB", "CB", "GK"];
  if ((known as string[]).includes(name)) return name as OvrPosition;
  if (name === "SW") return "CB";
  const m = /^[LR](CB|CM|CF|DM|AM|S)$/.exec(name);
  if (!m) return null;
  return ({ CB: "CB", CM: "CM", CF: "CF", DM: "CDM", AM: "CAM", S: "ST" } as const)[m[1] as "CB"];
}

/**
 * 이 선발을 스쿼드메이커 주소로. 스쿼드메이커에 있는 포메이션일 때만.
 * 같은 OVR 자리끼리 먼저 맞추고, 남은 선수는 남은 자리에 위에서 아래·왼쪽에서 오른쪽 순서로 넣는다.
 */
export function squadLink(formation: string | undefined, starters: Pick<PlayerLine, "spId" | "position" | "grade">[], positionName: (p: number) => string): string | null {
  const sq = squadFrom(formation, starters, positionName);
  return sq && squadHref(sq);
}

/** squadLink의 스쿼드 자체. 스쿼드메이커 닉네임 불러오기도 같은 배치를 쓴다. */
export function squadFrom(formation: string | undefined, starters: Pick<PlayerLine, "spId" | "position" | "grade">[], positionName: (p: number) => string): Squad | null {
  if (!formation || !Object.hasOwn(FORMATIONS, formation)) return null;
  const slots = FORMATIONS[formation];
  const placed = placeStarters(starters);
  if (placed.length !== slots.length) return null;
  const out: (typeof placed[number] | null)[] = slots.map(() => null);
  const left = new Set(placed);
  slots.forEach((s, i) => {
    // 같은 자리 후보가 여럿이면(LAM·CAM·RAM 모두 CAM) 좌우 위치가 가장 가까운 선수
    const hit = [...left].filter((p) => ovrPos(positionName(p.position)) === s.pos).sort((p, q) => Math.abs(p.x - s.x) - Math.abs(q.x - s.x))[0];
    if (hit) { out[i] = hit; left.delete(hit); }
  });
  const order = (a: { x: number; y: number }, b: { x: number; y: number }) => a.y - b.y || a.x - b.x;
  const rest = [...left].sort(order);
  slots.map((s, i) => ({ ...s, i })).filter((s) => !out[s.i]).sort(order).forEach((s, k) => { out[s.i] = rest[k]; });
  return { formation, players: out.map((p) => (p ? { spid: p.spId, lv: p.grade } : null)) };
}

/**
 * 경기 한 판의 내 선수 기록 → 스쿼드메이커에 채울 포메이션·선발·후보. 선발이 11명이 아니면(몰수 등) null.
 * squad가 null이면 스쿼드메이커에 없는 포메이션이다. 후보는 교체 명단 순서 그대로.
 */
export function matchSquad(players: Pick<PlayerLine, "spId" | "position" | "grade">[], positionName: (p: number) => string): { formation: string | null; squad: Squad | null; bench: Placed[] } | null {
  const starters = players.filter((p) => p.position !== SUB);
  if (starters.length !== 11) return null;
  const formation = formationOf(starters);
  return { formation, squad: squadFrom(formation ?? undefined, starters, positionName), bench: players.filter((p) => p.position === SUB).map((p) => ({ spid: p.spId, lv: p.grade })) };
}
