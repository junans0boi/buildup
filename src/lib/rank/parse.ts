import { FormatError } from "../datacenter/parse";
import { DIVISIONS } from "../record/division";

// 넥슨 공식 랭킹 검색(GET /datacenter/rank_inner?rt=1vs1&strCharacterName=…) 응답 HTML 읽기. 공식경기(1vs1)만.
// 구단주명이 정확히 같은 줄만 준다(2026-12-17 확인). 랭킹은 1~10,000위까지라 그 밖이면 "tr empty" 한 줄.

export const RANK_SOURCE = "넥슨 공식 랭킹";

/** division은 지금 등급(division.json id). 엠블럼이 없으면 null. points는 랭킹점수(ELO). */
export interface OfficialRank { division: number | null; rank: number; points: number }

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** 순위 안이면 그 줄, 1만 위 밖이면 null. 표가 없거나 줄을 못 읽으면 FormatError. */
export function parseRankSearch(html: string, nickname: string): OfficialRank | null {
  const body = html.split('<div class="tbody">')[1];
  if (!html.includes("datacenter_rank_list") || body === undefined) throw new FormatError("랭킹 표(tbody)가 없음");
  const want = nickname.trim().toLowerCase();
  for (const row of body.split('<div class="tr">').slice(1)) {
    const name = row.match(/class="name profile_pointer"[^>]*>([^<]*)</)?.[1];
    if (name === undefined) throw new FormatError("랭킹 줄에 구단주명이 없음");
    if (decode(name).toLowerCase() !== want) continue;
    const rank = Number(row.match(/class="td rank_no">\s*([\d,]+)\s*</)?.[1]?.replace(/,/g, ""));
    const points = Number(row.match(/class="td rank_r_win_point">\s*([\d.,]+)\s*</)?.[1]?.replace(/,/g, ""));
    if (!(rank >= 1) || !Number.isFinite(points)) throw new FormatError("랭킹 줄에 순위·점수가 없음");
    // 구단주 칸의 엠블럼이 지금 등급. 뒤쪽 rank_best 칸은 역대/이전 최고라 쓰지 않는다
    const coach = row.split('class="td rank_r_win_point"')[0];
    const n = coach.match(/ico_rank(\d+)\.png/)?.[1];
    if (n !== undefined && !DIVISIONS[Number(n)]) throw new FormatError(`모르는 등급 이미지 ico_rank${n}`);
    return { division: n === undefined ? null : DIVISIONS[Number(n)][0], rank, points };
  }
  if (body.includes('class="tr empty"')) return null;
  // 줄은 있는데 이름이 다르면 검색 규칙이 바뀐 것: 남의 등급을 보여 주지 않는다
  if (body.includes('class="name profile_pointer"')) return null;
  throw new FormatError("랭킹 결과도, 순위 밖 안내도 없음");
}

// 랭킹 첫 쪽(GET /datacenter/rank_inner?rt=1vs1|manager&n4seasonno=0&n4pageno=1, 20줄. 2026-12-18 확인).
// 감독모드(rt=manager)도 같은 표이고 엠블럼만 ico_rank{n}_m.png다.

export interface TopRow { rank: number; nickname: string; division: number | null; points: number; winRate: number | null; formation: string | null }
/** 줄들과 넥슨이 밝힌 기준 시각("2026-12-18 15:00:00", 못 읽으면 null). */
export interface RankPage { rows: TopRow[]; asOf: string | null }

export function parseRankPage(html: string): RankPage {
  const body = html.split('<div class="tbody">')[1];
  if (!html.includes("datacenter_rank_list") || body === undefined) throw new FormatError("랭킹 표(tbody)가 없음");
  const rows = body.split('<div class="tr">').slice(1).map((row): TopRow => {
    const name = row.match(/class="name profile_pointer"[^>]*>([^<]*)</)?.[1];
    const rank = Number(row.match(/class="td rank_no">\s*([\d,]+)\s*</)?.[1]?.replace(/,/g, ""));
    const points = Number(row.match(/class="td rank_r_win_point">\s*([\d.,]+)\s*</)?.[1]?.replace(/,/g, ""));
    if (name === undefined || !(rank >= 1) || !Number.isFinite(points)) throw new FormatError("랭킹 줄에 구단주명·순위·점수가 없음");
    const n = row.split('class="td rank_r_win_point"')[0].match(/ico_rank(\d+)(?:_m)?\.png/)?.[1];
    if (n !== undefined && !DIVISIONS[Number(n)]) throw new FormatError(`모르는 등급 이미지 ico_rank${n}`);
    const wr = row.match(/class="td rank_before">\s*<span class="top">\s*([\d.]+)%/)?.[1];
    const formation = row.match(/class="td formation">\s*([\d-]+)\s*</)?.[1] ?? null;
    return { rank, nickname: decode(name), division: n === undefined ? null : DIVISIONS[Number(n)][0], points, winRate: wr === undefined ? null : Number(wr), formation };
  });
  if (rows.length === 0) throw new FormatError("랭킹 첫 쪽에 줄이 없음");
  return { rows, asOf: html.match(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}):\d{2} 기준/)?.[1] ?? null };
}

// 랭킹 밖 구단주는 프로필 팝업에서 지금 등급만 읽는다(2026-12-17 확인, 로그인 불필요).
// GET /profile/common/PopProfile?strCharacterName=… → 있으면 302 Location /profile/squad/popup/{번호}, 없으면 200 + alert.
// GET /profile/squad/popup/{번호} → 머리 <div class="rank"> 안 ico_rank{n}[_m].png 하나. _m은 감독모드 엠블럼.

/** 프로필의 지금 등급. manager면 감독모드 등급. 순위·점수는 없다. */
export interface ProfileRank { division: number; manager: boolean }

/** PopProfile 302의 Location에서 프로필 번호. 팝업 주소가 아니면(로그인·점검) null. */
export const popupSn = (location: string | null) => {
  const n = location?.match(/^(?:https:\/\/fconline\.nexon\.com)?\/profile\/squad\/popup\/(\d{1,12})$/)?.[1];
  return n === undefined ? null : Number(n);
};

/** 200 응답: 없는 구단주면 null. 그 밖의 본문은 FormatError. (302는 popupSn으로 읽는다) */
export function parsePopProfile(body: string): null {
  if (body.includes("구단주 정보가 존재하지 않습니다")) return null;
  throw new FormatError("프로필 찾기 응답이 리다이렉트도, 없는 구단주 안내도 아님");
}

export function parseProfilePopup(html: string): ProfileRank | null {
  const box = html.match(/<div class="rank">\s*<div class="img"><img src="[^"]*\/ico_rank(\d+)(_m)?\.png"/);
  // 구단주 정보 머리(coach_info)는 있는데 엠블럼만 없으면 이번 시즌 등급이 없는 구단주다(형식이 바뀐 게 아님).
  if (!box && html.includes('class="coach_info"')) return null;
  if (!box) throw new FormatError("프로필에 등급 엠블럼(div.rank)이 없음");
  const d = DIVISIONS[Number(box[1])];
  if (!d) throw new FormatError(`모르는 등급 이미지 ico_rank${box[1]}`);
  return { division: d[0], manager: box[2] === "_m" };
}
