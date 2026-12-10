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

/** 슛 종류(type) 이름. 응답에 이름이 없어 자주 나오는 것만 이름을 붙이고 나머지는 "그 밖의 슛"으로 묶는다. */
export const SHOT_TYPES: Record<number, string> = { 1: "일반", 2: "감아차기", 3: "헤더", 6: "낮은 슛" };
export const shotTypeLabel = (type: number) => SHOT_TYPES[type] ?? "그 밖의 슛";

const HALF2 = 2 ** 24;
/**
 * goalTime → 경기 분. 후반은 2^24가 더해져 있고 남은 값은 후반 시작부터 센 초라고 가정했다.
 * shortcut: 비공식 추정(문서에 설명 없음, 실제 응답 값으로만 맞춰 봄). 전·후반 추가시간·연장은 따로 구분하지 않는다.
 */
export function goalMinute(time: number): number {
  const second = time >= HALF2;
  const sec = second ? time - HALF2 : time;
  return (second ? 45 : 0) + Math.floor(sec / 60);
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
export function formatMatchDate(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${Number(m[1])}월 ${Number(m[2])}일 ${m[3]}:${m[4]}` : iso;
}
export function formatAchieved(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일 달성` : iso;
}
