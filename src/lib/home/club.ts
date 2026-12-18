import type { MaxDivision } from "../nexon/record";
import type { Found } from "../rank/rank";
import type { Played } from "../record/stats";

// 홈 '내 구단' 카드의 요약. 등록할 때와 '새로 받기'를 눌렀을 때만 만들어 user_fc_account.summary에 저장한다.
// 이 파일은 계산만 한다(넥슨 호출·DB는 src/app/clubs/actions.ts).

export const MAX_CLUBS = 3;
/** '새로 받기'를 이 시간 안에 다시 누르면 넥슨에 묻지 않고 저장된 요약을 둔다. */
export const REFRESH_GAP_MS = 5 * 60_000;
export const FORM_GAMES = 20;

export type Mark = "w" | "d" | "l";
export interface ClubForm { win: number; draw: number; lose: number; strip: Mark[]; streak: { mark: Mark; n: number } | null }
export interface ClubRank {
  /** 공식경기 지금 등급. 랭킹 1만 위 안이면 rank가 있다. 모르면 null. */
  official: { division: number | null; rank: number | null } | null;
  /** 감독모드 등급. now면 지금 등급(프로필), 아니면 Open API 역대 최고. 모르면 null. */
  manager: { division: number; now: boolean } | null;
}
export interface ClubSquad { formation: string | null; avgOvr: number | null; pay: number | null; value: number | null; priced: number; total: number }
export interface ClubSummary {
  rank: ClubRank;
  form: ClubForm | null;
  squad: ClubSquad | null;
  weak: { headline: string; tip: string } | null;
}

const MARK = { 승: "w", 무: "d", 패: "l" } as const;

/** 최근 경기(최근이 앞) 승무패와 지금 연속 기록. */
export function recentForm(played: Played[]): ClubForm | null {
  const strip = played.slice(0, FORM_GAMES).map((p) => MARK[p.me.result]);
  if (strip.length === 0) return null;
  const n = strip.findIndex((m) => m !== strip[0]);
  const run = n < 0 ? strip.length : n;
  return {
    win: strip.filter((m) => m === "w").length,
    draw: strip.filter((m) => m === "d").length,
    lose: strip.filter((m) => m === "l").length,
    strip,
    streak: run >= 2 ? { mark: strip[0], n: run } : null,
  };
}

/** 지금 등급 조회 결과(없으면 null)와 Open API 역대 최고 등급으로 두 모드 줄을 만든다. */
export function clubRank(found: Found | null, maxDivisions: MaxDivision[]): ClubRank {
  const best52 = maxDivisions.find((d) => d.matchType === 52)?.division;
  let official: ClubRank["official"] = null;
  let manager: ClubRank["manager"] = best52 === undefined ? null : { division: best52, now: false };
  if (found?.ranked) official = { division: found.data.division, rank: found.data.rank };
  else if (found?.profile?.manager) manager = { division: found.profile.division, now: true };
  else if (found?.profile) official = { division: found.profile.division, rank: null };
  return { official, manager };
}

/** 비어 있는 가장 앞 순서. 다 찼으면 null. */
export const freeSort = (used: number[], max: number) => Array.from({ length: max }, (_, i) => i).find((i) => !used.includes(i)) ?? null;
