// FC온라인 정기점검 판단. 공지 제목 예: "(조기 오픈, 추가) 12/17(목) 정기점검 (오전 4시 ~ 오전 11시 30분)"
// 끝나면 제목 앞에 "(완료" 또는 "(조기 오픈"이 붙는다. "정기점검 미진행 안내"처럼 시간이 없는 제목은 점검으로 보지 않는다.

export type MaintenanceState = "none" | "before" | "during" | "done";

const TITLE = /(\d{1,2})\/(\d{1,2})\([^)]*\)\s*정기점검\s*\(([^)~]+)~([^)]+)\)/;

/** "오전 4시", "낮 12시", "오후 1시 30분" → 분(0시 기준). 못 읽으면 null */
export function minutesOf(s: string): number | null {
  const m = /(오전|오후|낮|새벽|밤)?\s*(\d{1,2})시(?:\s*(\d{1,2})분)?/.exec(s);
  if (!m) return null;
  let h = Number(m[2]);
  if ((m[1] === "오후" || m[1] === "밤") && h < 12) h += 12;
  if ((m[1] === "오전" || m[1] === "새벽") && h === 12) h = 0;
  return h * 60 + Number(m[3] ?? 0);
}

/** 공지 HTML에서 제목만 뽑는다(목록의 td subject, 위쪽 중요 공지의 tit). */
export const titlesOf = (html: string) =>
  [...html.matchAll(/<span class="(?:td subject|tit)">([^<]*)<\/span>/g)].map((m) => m[1].trim());

/** 한국 시각 kst(벽시계 값을 UTC 필드에 담은 Date)에 오늘 점검이 어떤 상태인가. */
export function maintenanceState(titles: readonly string[], kst: Date): MaintenanceState {
  const month = kst.getUTCMonth() + 1, day = kst.getUTCDate();
  const now = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  for (const t of titles) {
    const m = TITLE.exec(t);
    if (!m || Number(m[1]) !== month || Number(m[2]) !== day) continue;
    if (/^\((?:[^)]*\s)?(?:완료|조기 오픈)/.test(t)) return "done";
    const start = minutesOf(m[3]), end = minutesOf(m[4]);
    if (start === null || end === null) return "during"; // 시간을 못 읽으면 직접 확인에 맡기지 않고 다음 시간에 다시 본다
    if (now < start) return "before";
    return now < end ? "during" : "done"; // 끝 시각이 지났으면 실제로 열렸는지는 직접 확인으로 본다
  }
  return "none";
}

/** 지금 한국 벽시계 값. */
export const kstNow = (ms = Date.now()) => new Date(ms + 9 * 3600_000);
