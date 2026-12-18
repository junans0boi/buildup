// 홈 '최근 본 구단주' 칩. 이 브라우저에만 두고 서버로 보내지 않는다.
export const RECENT_NICKS = "buildup:recent-nicks";
const MAX = 5;

export function rememberNick(nick: string) {
  try {
    const list = [nick, ...readNicks().filter((n) => n !== nick)].slice(0, MAX);
    localStorage.setItem(RECENT_NICKS, JSON.stringify(list));
  } catch { /* 저장소를 못 쓰는 브라우저는 기억하지 않는다 */ }
}

export function readNicks(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_NICKS) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
