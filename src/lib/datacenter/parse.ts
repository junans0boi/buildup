import { STAT_NAMES, type StatName } from "../ovr";

// 넥슨 FC온라인 데이터센터 HTML 파서. 새 의존성 없이 정규식·문자열로 읽는다.
// 형식이 예상과 다르면 조용히 넘어가지 않고 throw한다. 수집기는 그때 즉시 멈춘다.

export class FormatError extends Error {}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const toInt = (s: string) => Number(s.replace(/,/g, ""));

export interface PlayerInfo {
  spid: number;
  name: string;
  /** 구단주 평가 평균 점수와 평가 수. 없으면 null. */
  rating: { avg: number; count: number } | null;
  clubs: { years: string; club: string; loan: boolean }[];
}

/**
 * GET /DataCenter/PlayerInfo?spid=...&n1Strong=1 페이지.
 * 2026-12-10 해리 케인 샘플로 확인: 이 페이지에는 이름·클럽 경력·구단주 평가만 있고,
 * 능력치·포지션·급여·키·몸무게·주발·특성은 PlayerAbility 응답(HTML 조각)에 있다.
 * 시즌은 spid 앞 3자리(meta_class)로 이미 안다.
 */
export function parsePlayerInfo(html: string, spid: number): PlayerInfo {
  if (!html.includes("_area_player_ability") || !html.includes(`GetPlayerAbility(${spid},`))
    throw new FormatError(`PlayerInfo(${spid}): 능력치 영역이나 GetPlayerAbility 호출이 없습니다. 페이지 형식이 바뀌었거나 점검·차단 페이지입니다.`);
  const name = /<span class="player">\s*([^<]+?)\s*<strong>/.exec(html)?.[1];
  if (!name) throw new FormatError(`PlayerInfo(${spid}): 선수 이름을 찾지 못했습니다.`);
  const r = /class="num _area_assenssment">\s*([\d.]+)\s*<span>\(([\d,]+)\)<\/span>/.exec(html);
  const clubs = [...html.matchAll(/<div class="td year">([^<]*)<\/div>\s*<div class="td club">([^<]*)<\/div>\s*<div class="td rent">([^<]*)<\/div>/g)].map((m) => ({
    years: m[1].trim(),
    club: decode(m[2].trim()),
    loan: m[3].includes("임대"),
  }));
  return { spid, name: decode(name), rating: r ? { avg: Number(r[1]), count: toInt(r[2]) } : null, clubs };
}

export interface PlayerAbility {
  /** 1강·팀컬러 없음 기준 세부 능력치 34종. 키는 src/lib/ovr의 한글 이름. */
  stats: Record<StatName, number>;
  /** 넥슨이 계산해 보여 주는 포지션별 OVR(ovr_set). 키는 ST, LW, CF … GK. */
  positionOvr: Record<string, number>;
  /** 카드 대표 포지션(예: ST). */
  position: string;
  pay: number;
  height: number | null;
  weight: number | null;
  /** 왼발·오른발 수준(1~5)과 주발. */
  foot: { left: number; right: number; main: "L" | "R" } | null;
  traits: string[];
  /** 이 카드가 속한 팀컬러(넥슨 id·이름). 소속(tdefault: 클럽·국가·단일팀 등), 관계(tspecial: 연도별·콤비). 팀컬러 영역이 없으면 null. */
  teamColors: TeamColor[] | null;
  /** 카드 정보 줄(info_etc·info_team·playerCardInfoSort). 없으면 null. */
  details: CardDetails;
}

/** 리그는 엠블럼 그림 번호(id)만 있고 이름이 응답에 없다. 클럽·국적은 그림 번호(id)와 이름이 함께 있다. */
export interface CardDetails {
  /** "1993-07-28" */
  birth: string | null;
  /** 넥슨 표기 그대로, 예: "보통(고유)". 공식 필터 값은 괄호 앞(마름·보통·건장). */
  physique: string | null;
  /** 개인기 별 수(꽉 찬 ★). */
  skillMove: number | null;
  /** 명성, 예: "레전더리". */
  reputation: string | null;
  leagueId: number | null;
  club: { id: number; name: string } | null;
  nation: { id: number; name: string } | null;
}

/** 클럽(crests/…/l21.png)·국적(smallflags/14.png) 칸: 그림 번호와 이름. */
const idName = (block: string | null) => {
  const id = block && /(\d+)\.png/.exec(block)?.[1];
  const name = block && /<span class="txt">\s*([^<]*?)\s*<\/span>/.exec(block)?.[1];
  return id && name ? { id: Number(id), name: decode(name) } : null;
};

export function parseCardDetails(html: string): CardDetails {
  const b = /<span class="etc birth">\s*(\d{4})\.(\d{2})\.(\d{2})/.exec(html);
  const stars = /<span class="etc skill">\s*<span>(★*)<\/span>/.exec(html)?.[1];
  const league = one(/<div class="league">\s*<img src="[^"]*\/league\/[^"]*?(\d+)\.png"/, html);
  return {
    birth: b ? `${b[1]}-${b[2]}-${b[3]}` : null,
    physique: one(/<span class="etc physical">([^<]+)</, html),
    skillMove: stars === undefined ? null : stars.length,
    reputation: one(/<span class="etc season">([^<]+)</, html),
    leagueId: league ? Number(league) : null,
    club: idName(one(/<div class="etc team">([\s\S]*?)<\/div>/, html)),
    nation: idName(one(/<div class="etc nation">([\s\S]*?)<\/div>/, html)),
  };
}

export interface TeamColor { id: number; name: string; kind: "belong" | "relation" }

/** `teamcolor_selector_wrap`의 소속·관계 목록. id 0은 목록 제목 줄이라 뺀다. 강화 팀컬러(en_selector)는 tdefault/tspecial이 아니라 섞이지 않는다. */
export function parseTeamColors(html: string): TeamColor[] | null {
  const i = html.indexOf("teamcolor_selector_wrap");
  if (i < 0) return null;
  const out: TeamColor[] = [];
  for (const m of html.slice(i).matchAll(/<div class="(tdefault|tspecial)">([\s\S]*?)<\/ul>/g))
    for (const it of m[2].matchAll(/class="selector_item t(?:default|special)(\d+)"[^>]*>([^<]*)</g))
      if (it[1] !== "0") out.push({ id: Number(it[1]), name: decode(it[2]).replace(/\s+/g, " ").trim(), kind: m[1] === "tdefault" ? "belong" : "relation" });
  return out;
}

const one = (re: RegExp, html: string) => re.exec(html)?.[1]?.trim() ?? null;

/**
 * POST /datacenter/PlayerAbility 응답(HTML 조각). 2026-12-10 해리 케인 probe 샘플로 구조를 확인했다.
 * 능력치는 `<li class="ab" data-positon=…><div class="txt">이름</div><div class="value …"> 값` 목록에서 읽는다.
 * (글자만 훑으면 특성 "중거리 슛 선호"가 능력치 "중거리 슛"과 겹친다.)
 * 34종이 모두 정확히 한 번씩, 1~200 정수로 나오지 않으면 형식이 다르다고 보고 throw한다.
 */
export function parsePlayerAbility(html: string, spid: number): PlayerAbility {
  const fail = (why: string) => new FormatError(`PlayerAbility(${spid}): ${why}`);
  if (/<html[\s>]/i.test(html)) throw fail("HTML 조각이 아니라 전체 페이지가 왔습니다(오류·점검·차단 페이지 가능).");
  const found = new Map<string, number[]>();
  for (const m of html.matchAll(/<li class="ab"\s+data-positon="[^"]*">\s*<div class="txt">([^<]+)<\/div>\s*<div class="value[^"]*">\s*(\d+)/g)) {
    // 넥슨은 "발리슛", "GK 반응속도"처럼 띄어쓰기가 우리 이름과 달라 공백을 빼고 맞춘다.
    const k = decode(m[1]).replace(/\s+/g, "");
    found.set(k, [...(found.get(k) ?? []), Number(m[2])]);
  }
  const stats = {} as Record<StatName, number>;
  for (const name of STAT_NAMES) {
    const v = found.get(name.replace(/\s+/g, "")) ?? [];
    if (v.length !== 1) throw fail(`'${name}'가 ${v.length}번 나옵니다(1번이어야 함).`);
    if (v[0] < 1 || v[0] > 200) throw fail(`'${name}' 값이 범위 밖입니다(${v[0]}).`);
    stats[name] = v[0];
  }
  const positionOvr = Object.fromEntries([...html.matchAll(/<div class="position (\w+) value">(\d+)<\/div>/g)].map((m) => [m[1].toUpperCase(), Number(m[2])]));
  if (Object.keys(positionOvr).length < 10) throw fail("포지션별 OVR(ovr_set)이 없습니다.");
  const position = one(/<div class="playerCardInfoSide">[\s\S]*?<div class="position">\s*([A-Z]+)\s*<\/div>/, html);
  const pay = Number(one(/<div class="pay">[\s\S]*?<span>(\d+)<\/span>/, html));
  if (!position || !Number.isInteger(pay) || pay <= 0) throw fail("대표 포지션이나 급여를 찾지 못했습니다.");
  const num = (cls: string) => {
    const v = one(new RegExp(`<span class="etc ${cls}">(\\d+)`), html);
    return v ? Number(v) : null;
  };
  const f = /<span class="etc foot">\s*(?:<strong>)?\s*L(\d)\s*(?:<\/strong>)?\s*[–-]\s*(?:<strong>)?\s*R(\d)/.exec(html);
  const footBlock = one(/<span class="etc foot">([\s\S]*?)<\/span>/, html) ?? "";
  const foot = f ? { left: Number(f[1]), right: Number(f[2]), main: (/<strong>\s*L/.test(footBlock) ? "L" : "R") as "L" | "R" } : null;
  const skill = one(/<div class="skill_wrap">([\s\S]*?)<\/div>\s*<\/div>/, html) ?? one(/<div class="skill_wrap">([\s\S]*)/, html) ?? "";
  const traits = [...skill.matchAll(/<span class="desc">([^<]+)<\/span>/g)].map((m) => decode(m[1].trim()));
  return { stats, positionOvr, position, pay, height: num("height"), weight: num("weight"), foot, traits, teamColors: parseTeamColors(html), details: parseCardDetails(html) };
}

/**
 * 응답이 차단·제한·리다이렉트·형식 변경인지 본다. 문제가 있으면 이유를, 없으면 null.
 * 이유가 나오면 수집기는 재시도하지 않고 즉시 멈춘다.
 */
export function blockReason(status: number, body: string): string | null {
  if (status === 403) return "403 Forbidden: 접근이 거부됐습니다.";
  if (status === 429) return "429 Too Many Requests: 요청 제한에 걸렸습니다.";
  if (status >= 300 && status < 400) return `${status} 리다이렉트: 로그인·점검·차단 페이지로 보내졌을 수 있습니다.`;
  if (status !== 200) return `예상 밖 상태 코드 ${status}`;
  if (/captcha|자동입력 방지|비정상적인 접근|접근이 제한|접근이 차단|access denied/i.test(body)) return "차단·캡차 페이지로 보입니다.";
  if (body.trim() === "") return "빈 응답입니다.";
  return null;
}
