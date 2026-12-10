import { STAT_NAMES, type StatName } from "../ovr";

// 넥슨 FC온라인 데이터센터 HTML 파서. 새 의존성 없이 정규식·문자열로 읽는다.
// 형식이 예상과 다르면 조용히 넘어가지 않고 throw한다. 수집기는 그때 즉시 멈춘다.

export class FormatError extends Error {}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
/** 태그를 지우고 공백으로 나눈 글 조각. */
const tokens = (html: string) =>
  decode(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ")).split(/\s+/).filter(Boolean);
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
  /** 1강 기준 세부 능력치 34종. 키는 src/lib/ovr의 한글 이름. */
  stats: Record<StatName, number>;
  // shortcut: 아래 항목은 PlayerAbility 샘플이 없어 아직 null이다. probe 뒤 README의 "probe 다음 할 일"대로 채운다.
  positions: string[] | null;
  pay: number | null;
  height: number | null;
  weight: number | null;
  foot: string | null;
  traits: string[] | null;
}

/**
 * POST /datacenter/PlayerAbility 응답(HTML 조각).
 * shortcut: 실제 응답 샘플 없이 "능력치 이름 바로 뒤의 숫자"로 읽는다. probe 샘플로 확인하고 맞지 않으면 고친다.
 * 34종이 모두 정확히 한 번씩, 1~200 정수로 나오지 않으면 형식이 다르다고 보고 throw한다.
 */
export function parsePlayerAbility(html: string, spid: number): PlayerAbility {
  if (/<html[\s>]/i.test(html)) throw new FormatError(`PlayerAbility(${spid}): HTML 조각이 아니라 전체 페이지가 왔습니다(오류·점검·차단 페이지 가능).`);
  const t = tokens(html);
  const stats = {} as Record<StatName, number>;
  for (const name of STAT_NAMES) {
    const parts = name.split(" ");
    const hits: number[] = [];
    for (let i = 0; i + parts.length < t.length; i++) {
      // 'GK 위치 선정' 안의 '위치 선정', '슬라이딩 태클' 안의 '태클'은 세지 않는다.
      if (!(STAT_NAMES as readonly string[]).includes(`${t[i - 1]} ${name}`) && parts.every((p, k) => t[i + k] === p)) hits.push(i + parts.length);
    }
    if (hits.length !== 1) throw new FormatError(`PlayerAbility(${spid}): '${name}'가 ${hits.length}번 나옵니다(1번이어야 함).`);
    const v = Number(t[hits[0]]);
    if (!Number.isInteger(v) || v < 1 || v > 200) throw new FormatError(`PlayerAbility(${spid}): '${name}' 값이 숫자가 아닙니다(${t[hits[0]]}).`);
    stats[name] = v;
  }
  return { stats, positions: null, pay: null, height: null, weight: null, foot: null, traits: null };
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
