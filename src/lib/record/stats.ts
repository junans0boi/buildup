import type { MatchDetail, Shot, Side } from "@/lib/nexon/record";

/** 화면에서 다루는 경기 종류(matchtype). 전적·플레이 분석이 함께 쓴다. */
export const MATCH_TYPES = [
  { id: 50, label: "공식경기" },
  { id: 52, label: "감독모드" },
  { id: 40, label: "클래식 1on1" },
  { id: 60, label: "공식 친선" },
  { id: 30, label: "리그 친선" },
];

/** shootDetail.result 값. 실제 응답 경기 17개의 슛·유효슛·골 합계와 맞춰 확인했다(문서에는 없음). */
export const SHOT = { onTarget: 1, off: 2, goal: 3 } as const;

/** 슛 지도 필터에 쓰는 자주 나오는 슛 종류. 나머지는 필터에서 "그 밖의 슛"으로 묶는다. */
export const SHOT_TYPES: Record<number, string> = { 1: "일반", 2: "감아차기", 3: "헤더", 6: "낮은 슛" };
/** 슛 종류(type) 전체 이름. 출처: NEXON Open API match-detail 스키마 shootDetail.type 설명. */
const SHOT_TYPE_NAMES: Record<number, string> = {
  1: "일반", 2: "감아차기", 3: "헤더", 4: "로빙 슛", 5: "플레어 슛", 6: "낮은 슛",
  7: "발리", 8: "프리킥", 9: "페널티킥", 10: "무회전 슛", 11: "바이시클 킥", 12: "파워 샷",
};
export const shotTypeLabel = (type: number) => SHOT_TYPE_NAMES[type] ?? "그 밖의 슛";

const PERIOD = 2 ** 24;
/** 구간별 시작 분: 전반, 후반, 연장 전반, 연장 후반, 승부차기 */
const PERIOD_START = [0, 45, 90, 105, 120];
/**
 * goalTime → 경기 분. 출처: NEXON Open API match-detail 스키마 goalTime 설명.
 * 2^24 x k 구간이 시간대(k=0 전반 ~ 4 승부차기)이고, 그만큼 뺀 나머지 초에 시작 분을 더한다.
 */
export function goalMinute(time: number): number {
  const k = Math.min(PERIOD_START.length - 1, Math.floor(time / PERIOD));
  return PERIOD_START[k] + Math.floor((time - k * PERIOD) / 60);
}

export interface Played {
  match: MatchDetail;
  me: Side;
  opp: Side;
}
/** 내 쪽·상대 쪽을 가른다. 내 ouid가 없거나 상대 기록이 없으면 null. */
export function pickSides(match: MatchDetail, ouid: string): Played | null {
  const me = match.sides.find((s) => s.ouid === ouid);
  const opp = match.sides.find((s) => s.ouid !== ouid);
  return me && opp ? { match, me, opp } : null;
}

const pct = (a: number, b: number) => (b === 0 ? null : Math.round((a / b) * 100));

export function summarize(list: Played[]) {
  const n = list.length;
  const w = list.filter((p) => p.me.result === "승").length;
  const d = list.filter((p) => p.me.result === "무").length;
  // 몰수승·몰수패(matchEndType 1, 2)는 점수가 실제 경기가 아니라서 골·슛 평균에서 뺀다.
  const real = list.filter((p) => p.me.endType === 0 && p.opp.endType === 0);
  const avg = (f: (p: Played) => number) => (real.length === 0 ? null : Math.round((real.reduce((a, p) => a + f(p), 0) / real.length) * 10) / 10);
  return {
    total: n,
    win: w,
    draw: d,
    lose: n - w - d,
    winRate: pct(w, n),
    avgFor: avg((p) => p.me.goals),
    avgAgainst: avg((p) => p.opp.goals),
    realCount: real.length,
  };
}

/** 내 슛 전부(몰수 경기 제외)와 박스 안·밖, 헤더 골 집계. 합계는 응답의 shoot 요약값을 쓴다. */
export function summarizeShots(list: Played[]) {
  const real = list.filter((p) => p.me.endType === 0 && p.opp.endType === 0);
  const sum = (f: (s: Side["shoot"]) => number) => real.reduce((a, p) => a + f(p.me.shoot), 0);
  const total = sum((s) => s.total);
  const goals = real.reduce((a, p) => a + p.me.goals, 0);
  const inShots = sum((s) => s.inPenalty);
  const inGoals = sum((s) => s.goalInPenalty);
  const outShots = sum((s) => s.outPenalty);
  const outGoals = sum((s) => s.goalOutPenalty);
  return {
    shots: real.flatMap((p) => p.me.shots),
    total,
    goals,
    inRate: pct(inGoals, inShots),
    inShots,
    outRate: pct(outGoals, outShots),
    outShots,
    headerGoals: sum((s) => s.goalHeading),
  };
}

/** 득점 유형 집계: 골이 된 슛을 종류별로 센다. 많은 순. */
export function goalTypes(shots: Shot[]): { label: string; count: number }[] {
  const m = new Map<string, number>();
  for (const s of shots) if (s.result === SHOT.goal) m.set(shotTypeLabel(s.type), (m.get(shotTypeLabel(s.type)) ?? 0) + 1);
  return [...m].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

/** 가장 많이 쓴 컨트롤러. 몰라서 그 밖이면 null. */
export function mainController(list: Played[]): "keyboard" | "pad" | null {
  const c = { keyboard: 0, pad: 0 };
  // 응답 값은 "keyboard" | "gamepad" | "etc" (실제 확인)
  for (const p of list) if (p.me.controller === "keyboard") c.keyboard++;
  else if (p.me.controller === "gamepad") c.pad++;
  if (c.keyboard === 0 && c.pad === 0) return null;
  return c.keyboard >= c.pad ? "keyboard" : "pad";
}

/** 패스 성공률(%). 시도가 없으면 null. */
export const passRate = (p: { try: number; success: number }) => pct(p.success, p.try);

/** 경기 날짜 문자열(2026-12-05T18:14:13)을 "12월 5일 18:14"로. 시간대 변환은 하지 않고 응답 그대로 쓴다. */
/** 넥슨 matchDate는 시간대 없는 UTC다(2026-12-21 확인: 오전 8:54 경기가 "…20T23:54"). 한국 시각 문자열로 바꾼다. */
export function toKst(iso: string): string {
  const t = Date.parse(`${iso.slice(0, 19)}Z`);
  return Number.isNaN(t) ? iso : new Date(t + 9 * 3600_000).toISOString().slice(0, 19);
}
export function formatMatchDate(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(toKst(iso));
  return m ? `${Number(m[1])}월 ${Number(m[2])}일 ${m[3]}:${m[4]}` : iso;
}

/** 타임라인 끝(분). 연장 골이 있으면 연장 후반 끝(120분)까지 늘린다. 승부차기는 120분에 놓인다. */
export const timelineEnd = (minutes: number[]) => (minutes.some((m) => m >= 90) ? 120 : 90);

export interface PlayerStat {
  spId: number;
  /** 가장 많이 선 자리(교체로 들어와 자리가 28로 남으면 교체로 센다) */
  position: number;
  apps: number;
  win: number;
  draw: number;
  lose: number;
  winRate: number;
  goals: number;
  assists: number;
  /** 출전 경기 평균 평점(소수 첫째 자리) */
  rating: number;
  shots: number;
  effective: number;
}

/**
 * 내 선수별 성적표. 몰수 경기는 뺀다(선수 기록이 비거나 중간에 끊긴 경기).
 * 출전 = 선발(자리 28이 아님) 또는 교체로 들어와 평점이 있는 경우. 같은 카드(spId)는 강화가 달라도 한 줄로 합친다.
 * 출전 많은 순, 같으면 평점 높은 순.
 */
export function playerStats(list: Played[]): PlayerStat[] {
  const m = new Map<number, { pos: Map<number, number>; apps: number; win: number; draw: number; goals: number; assists: number; rating: number; shots: number; effective: number }>();
  for (const p of list) {
    if (p.me.endType !== 0 || p.opp.endType !== 0) continue;
    for (const x of p.me.players) {
      if (x.position === 28 && x.rating <= 0) continue;
      const s = m.get(x.spId) ?? { pos: new Map(), apps: 0, win: 0, draw: 0, goals: 0, assists: 0, rating: 0, shots: 0, effective: 0 };
      s.pos.set(x.position, (s.pos.get(x.position) ?? 0) + 1);
      s.apps++;
      if (p.me.result === "승") s.win++;
      else if (p.me.result === "무") s.draw++;
      s.goals += x.goal;
      s.assists += x.assist;
      s.rating += x.rating;
      s.shots += x.shoot;
      s.effective += x.effectiveShoot;
      m.set(x.spId, s);
    }
  }
  return [...m]
    .map(([spId, s]) => ({
      spId,
      position: [...s.pos].sort((a, b) => b[1] - a[1])[0][0],
      apps: s.apps,
      win: s.win,
      draw: s.draw,
      lose: s.apps - s.win - s.draw,
      winRate: Math.round((s.win / s.apps) * 100),
      goals: s.goals,
      assists: s.assists,
      rating: Math.round((s.rating / s.apps) * 10) / 10,
      shots: s.shots,
      effective: s.effective,
    }))
    .sort((a, b) => b.apps - a.apps || b.rating - a.rating);
}

/** 슛 종류별 시도·유효(골 포함)·골. 시도 많은 순. 비중(share)은 전체 시도 대비 %. */
export function shotTypeShare(shots: Shot[]): { label: string; tries: number; on: number; goals: number; share: number; rate: number }[] {
  const m = new Map<string, { tries: number; on: number; goals: number }>();
  for (const s of shots) {
    const r = m.get(shotTypeLabel(s.type)) ?? { tries: 0, on: 0, goals: 0 };
    r.tries++;
    if (s.result === SHOT.goal || s.result === SHOT.onTarget) r.on++;
    if (s.result === SHOT.goal) r.goals++;
    m.set(shotTypeLabel(s.type), r);
  }
  return [...m]
    .map(([label, r]) => ({ label, ...r, share: Math.round((r.tries / shots.length) * 1000) / 10, rate: Math.round((r.goals / r.tries) * 1000) / 10 }))
    .sort((a, b) => b.tries - a.tries);
}
