import { cached, type CacheDb } from "./cache";
import { NexonApiError, type NexonClient } from "./client";

// 필드명은 2026-12-10에 실제 응답을 받아 확인했다. 형태가 다르면 조용히 넘어가지 않고 throw한다(meta.ts와 같은 방식).

type Obj = Record<string, unknown>;
const obj = (name: string, v: unknown): Obj => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${name}: 객체가 아닙니다.`);
  return v as Obj;
};
const arr = (name: string, v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error(`${name}: 배열이 아닙니다.`);
  return v;
};
const num = (name: string, r: Obj, k: string) => {
  const v = r[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name}: '${k}'가 숫자가 아닙니다.`);
  return v;
};
const str = (name: string, r: Obj, k: string) => {
  const v = r[k];
  if (typeof v !== "string") throw new Error(`${name}: '${k}'가 문자열이 아닙니다.`);
  return v;
};
const bool = (name: string, r: Obj, k: string) => {
  const v = r[k];
  if (typeof v !== "boolean") throw new Error(`${name}: '${k}'가 true/false가 아닙니다.`);
  return v;
};

// ── 계정 ──
export interface Profile {
  ouid: string;
  nickname: string;
  level: number;
}
export interface MaxDivision {
  matchType: number;
  division: number;
  achievementDate: string;
}
export const parseOuid = (d: unknown) => str("id", obj("id", d), "ouid");
export const parseBasic = (d: unknown): Profile => {
  const r = obj("user/basic", d);
  return { ouid: str("user/basic", r, "ouid"), nickname: str("user/basic", r, "nickname"), level: num("user/basic", r, "level") };
};
export const parseMaxDivisions = (d: unknown): MaxDivision[] =>
  arr("user/maxdivision", d).map((x) => {
    const r = obj("user/maxdivision", x);
    return { matchType: num("user/maxdivision", r, "matchType"), division: num("user/maxdivision", r, "division"), achievementDate: str("user/maxdivision", r, "achievementDate") };
  });
export const parseMatchIds = (d: unknown): string[] =>
  arr("user/match", d).map((x) => {
    if (typeof x !== "string") throw new Error("user/match: matchId가 문자열이 아닙니다.");
    return x;
  });

// ── 경기 상세 (필요한 값만 추려 저장한다) ──
export interface Shot {
  /** 원본 goalTime. 후반은 2^24가 더해져 있다. */
  time: number;
  /** 0~1. 1에 가까울수록 상대 골대 쪽. */
  x: number;
  y: number;
  type: number;
  /** 원본 result: 1 유효슛(못 넣음), 2 빗나감, 3 골 */
  result: number;
  assist: boolean;
  inPenalty: boolean;
}
export interface PlayerLine {
  spId: number;
  position: number;
  grade: number;
  rating: number;
  goal: number;
  assist: number;
  shoot: number;
  effectiveShoot: number;
  dribbleTry: number;
  dribbleSuccess: number;
  /**
   * 패스 시도·성공, 태클 성공 수. 2026-12-14에 파서에 더해서 그 전에 캐시된 경기 상세에는 없다(없으면 빠진 채로 둔다).
   * shortcut: 캐시 버전(V)을 올리지 않아 옛 캐시는 이 값 없이 30일 TTL까지 남는다. 모든 경기에 필요해지면 V를 올린다.
   */
  passTry?: number;
  passSuccess?: number;
  tackle?: number;
}
export interface PassStat {
  try: number;
  success: number;
}
export interface Side {
  ouid: string;
  nickname: string;
  result: "승" | "무" | "패";
  endType: number;
  possession: number;
  rating: number;
  controller: string;
  goals: number;
  shoot: { total: number; effective: number; inPenalty: number; goalInPenalty: number; outPenalty: number; goalOutPenalty: number; heading: number; goalHeading: number };
  shots: Shot[];
  pass: { total: PassStat; short: PassStat; long: PassStat; through: PassStat; lobbedThrough: PassStat; drivenGround: PassStat; bouncingLob: PassStat };
  defence: { blockTry: number; blockSuccess: number; tackleTry: number; tackleSuccess: number };
  players: PlayerLine[];
}
export interface MatchDetail {
  id: string;
  date: string;
  type: number;
  sides: Side[];
}

/**
 * 몰수패(matchEndType 2) 쪽은 실제 응답에서 점수 외 모든 통계가 null로 온다(2026-12-10 확인).
 * 그 경우에만 null을 0·빈 값으로 읽고, 나머지는 엄격하게 검사한다.
 */
function parseSide(x: unknown): Side {
  const r = obj("match-detail.matchInfo", x);
  const md = obj("matchDetail", r.matchDetail);
  const endType = num("matchDetail", md, "matchEndType");
  const lax = endType === 2;
  const n = (name: string, o: Obj, k: string) => (lax && o[k] == null ? 0 : num(name, o, k));
  const sub = (name: string, v: unknown): Obj => (lax && v == null ? {} : obj(name, v));
  const list = (name: string, v: unknown): unknown[] => (lax && v == null ? [] : arr(name, v));
  const ps = sub("pass", r.pass);
  const sh = sub("shoot", r.shoot);
  const df = sub("defence", r.defence);
  const passOf = (name: string): PassStat => ({ try: n("pass", ps, `${name}Try`), success: n("pass", ps, `${name}Success`) });
  const result = str("matchDetail", md, "matchResult");
  if (result !== "승" && result !== "무" && result !== "패") throw new Error(`matchDetail: 알 수 없는 matchResult '${result}'`);
  return {
    ouid: str("matchInfo", r, "ouid"),
    nickname: str("matchInfo", r, "nickname"),
    result,
    endType,
    possession: n("matchDetail", md, "possession"),
    rating: n("matchDetail", md, "averageRating"),
    controller: lax && md.controller === null ? "" : str("matchDetail", md, "controller"),
    // 화면에 보이는 점수(goalTotalDisplay). 몰수패 쪽도 0으로 들어 있다.
    goals: num("shoot", sh, "goalTotalDisplay"),
    shoot: {
      total: n("shoot", sh, "shootTotal"),
      effective: n("shoot", sh, "effectiveShootTotal"),
      inPenalty: n("shoot", sh, "shootInPenalty"),
      goalInPenalty: n("shoot", sh, "goalInPenalty"),
      outPenalty: n("shoot", sh, "shootOutPenalty"),
      goalOutPenalty: n("shoot", sh, "goalOutPenalty"),
      heading: n("shoot", sh, "shootHeading"),
      goalHeading: n("shoot", sh, "goalHeading"),
    },
    shots: list("shootDetail", r.shootDetail).map((s) => {
      const o = obj("shootDetail", s);
      return { time: num("shootDetail", o, "goalTime"), x: num("shootDetail", o, "x"), y: num("shootDetail", o, "y"), type: num("shootDetail", o, "type"), result: num("shootDetail", o, "result"), assist: bool("shootDetail", o, "assist"), inPenalty: bool("shootDetail", o, "inPenalty") };
    }),
    pass: {
      total: { try: n("pass", ps, "passTry"), success: n("pass", ps, "passSuccess") },
      short: passOf("shortPass"),
      long: passOf("longPass"),
      through: passOf("throughPass"),
      lobbedThrough: passOf("lobbedThroughPass"),
      drivenGround: passOf("drivenGroundPass"),
      bouncingLob: passOf("bouncingLobPass"),
    },
    defence: { blockTry: n("defence", df, "blockTry"), blockSuccess: n("defence", df, "blockSuccess"), tackleTry: n("defence", df, "tackleTry"), tackleSuccess: n("defence", df, "tackleSuccess") },
    players: list("player", r.player).map((p) => {
      const o = obj("player", p);
      const s = obj("player.status", o.status);
      return {
        spId: num("player", o, "spId"),
        position: num("player", o, "spPosition"),
        grade: num("player", o, "spGrade"),
        rating: n("player.status", s, "spRating"),
        goal: n("player.status", s, "goal"),
        assist: n("player.status", s, "assist"),
        shoot: n("player.status", s, "shoot"),
        effectiveShoot: n("player.status", s, "effectiveShoot"),
        dribbleTry: n("player.status", s, "dribbleTry"),
        dribbleSuccess: n("player.status", s, "dribbleSuccess"),
        ...Object.fromEntries((["passTry", "passSuccess", "tackle"] as const).flatMap((k) => (typeof s[k] === "number" && Number.isFinite(s[k]) ? [[k, s[k]]] : []))),
      };
    }),
  };
}

export function parseMatchDetail(d: unknown): MatchDetail {
  const r = obj("match-detail", d);
  const sides = arr("matchInfo", r.matchInfo).map(parseSide);
  // 실제 응답에 한 팀만 들어 있는 경기가 있었다(2026-12-10). 이런 경기는 상대가 없어 화면에서 뺀다(pickSides가 null).
  if (sides.length < 1 || sides.length > 2) throw new Error(`match-detail: matchInfo가 1~2팀이 아닙니다(${sides.length}).`);
  return { id: str("match-detail", r, "matchId"), date: str("match-detail", r, "matchDate"), type: num("match-detail", r, "matchType"), sides };
}

// ── 호출 + 캐시 ──
// TTL(초). 경기 기록은 2시간 늦게 반영되므로 목록은 짧게, 닉네임→ouid는 길게. 경기 상세는 바뀌지 않지만 SPEC(Open API 데이터 30일 안 갱신)에 맞춰 30일.
export const TTL = { ouid: 30 * 86400, profile: 3600, maxDivision: 3600, matchList: 300, matchDetail: 30 * 86400 } as const;
// 캐시 키의 v1은 저장 형태 버전. 파서 출력이 바뀌면 올린다.
const V = "v2";

export class NicknameNotFoundError extends Error {
  constructor(nickname: string) {
    super(`'${nickname}' 닉네임을 찾을 수 없습니다.`);
    this.name = "NicknameNotFoundError";
  }
}

export function createRecordApi(client: NexonClient, db: CacheDb) {
  const base = "/fconline/v1";
  const api = {
    async findOuid(nickname: string): Promise<string> {
      return cached(db, `${V}:ouid:${nickname}`, TTL.ouid, async () => {
        try {
          return parseOuid(await client.get<unknown>(`${base}/id`, { nickname }));
        } catch (e) {
          // 없는 닉네임은 400(OPENAPI00004)으로 온다.
          if (e instanceof NexonApiError && (e.status === 400 || e.status === 404)) throw new NicknameNotFoundError(nickname);
          throw e;
        }
      });
    },
    profile: (ouid: string) => cached(db, `${V}:basic:${ouid}`, TTL.profile, async () => parseBasic(await client.get<unknown>(`${base}/user/basic`, { ouid }))),
    maxDivisions: (ouid: string) => cached(db, `${V}:maxdiv:${ouid}`, TTL.maxDivision, async () => parseMaxDivisions(await client.get<unknown>(`${base}/user/maxdivision`, { ouid }))),
    matchIds: (ouid: string, matchtype: number, limit: number, offset = 0) =>
      cached(db, `${V}:matches:${ouid}:${matchtype}:${limit}${offset ? `@${offset}` : ""}`, TTL.matchList, async () => parseMatchIds(await client.get<unknown>(`${base}/user/match`, { ouid, matchtype: String(matchtype), offset: String(offset), limit: String(limit) }))),
    matchDetail: (matchid: string) => cached(db, `${V}:detail:${matchid}`, TTL.matchDetail, async () => parseMatchDetail(await client.get<unknown>(`${base}/match-detail`, { matchid }))),
    /**
     * 최근 n판(최대 100). 20 → 50 → 100판으로 늘릴 때 앞 구간의 목록 캐시를 그대로 쓰도록 offset으로 끊어 받는다.
     * 구간 사이에 새 경기가 끼면 같은 id가 겹칠 수 있어 중복을 뺀다.
     */
    async recentMatchIds(ouid: string, matchtype: number, n: number): Promise<string[]> {
      const pages = MATCH_PAGES.filter(([offset]) => offset < n);
      const lists = await Promise.all(pages.map(([offset, limit]) => api.matchIds(ouid, matchtype, Math.min(limit, n - offset), offset)));
      return [...new Set(lists.flat())].slice(0, n);
    },
  };
  return api;
}
/** [offset, limit] 구간. 전적 첫 화면 20판, 더 보기 50·100판. */
const MATCH_PAGES = [[0, 20], [20, 30], [50, 50]] as const;
export const MATCH_COUNTS = [20, 50, 100] as const;
export type RecordApi = ReturnType<typeof createRecordApi>;
