import { FormatError } from "../datacenter/parse";

// 현질 계산 수집기가 읽는 넥슨 페이지 세 가지의 파서(2026-12-21 응답 기준, 원본은 testdata/).
// ① 웹샵 상품 목록 GET shop.fconline.nexon.com/Shop/List?n1TabType=1  ② 확률표 iteminfo.nexon.com/probability/fco(?sn=)
// ③ 데이터센터 선수 목록 POST fconline.nexon.com/datacenter/PlayerList. 형식이 바뀌면 FormatError로 멈춘다.

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const text = (s: string) => decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const int = (s: string) => Number(s.replace(/[^\d]/g, ""));

export type ShopPart = { name: string; qty: number };
export type ShopProduct = {
  pid: number;
  name: string;
  fc: number;
  /** 구매 제한 횟수(웹 기준). per: 계정 = 계정당, 월 = 한 달에 */
  lim: number | null;
  per: "계정" | "월" | null;
  /** 판매 시작·끝(한국 시각 ISO). 끝이 없으면 null */
  starts: string | null;
  until: string | null;
  img: string | null;
  parts: ShopPart[];
};

/** "12.23(수) 08:00" → 한국 시각 ISO. 해는 year로 주고, 그 날이 after보다 앞이면 다음 해로 넘긴다. */
function kstDate(md: string, year: number, after?: string): string {
  const m = md.match(/(?:(\d{4})\.)?(\d{2})\.(\d{2})\([^)]*\)\s*(\d{2}):(\d{2})/);
  if (!m) throw new FormatError(`웹샵 날짜 형식이 다릅니다: ${md}`);
  let y = m[1] ? Number(m[1]) : year;
  const iso = (yy: number) => `${yy}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`;
  if (!m[1] && after && new Date(iso(y)) < new Date(after)) y++;
  return iso(y);
}

/** 웹샵 '일반 상품' 목록. FC로 파는 상품만 돌려준다. now는 끝 날짜에 해가 없을 때 해를 정하는 기준. */
export function parseShopList(html: string, now: Date): ShopProduct[] {
  const chunks = html.split(/<li class="[^"]*" data-order=/).slice(1);
  if (!chunks.length) throw new FormatError("웹샵 목록에서 상품을 찾지 못했습니다.");
  const kstNow = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 16) + ":00+09:00";
  const year = Number(kstNow.slice(0, 4));
  const out: ShopProduct[] = [];
  for (const li of chunks) {
    const pid = li.match(/strPid=(\d+)/)?.[1];
    const name = li.match(/<p class="text">([^<]*)</)?.[1];
    const price = li.match(/<p class="price[^"]*">([\s\S]*?)<\/p>/)?.[1];
    if (!pid || !name || !price) throw new FormatError("웹샵 상품 칸 형식이 다릅니다.");
    if (!/FC/.test(price)) continue; // 넥슨캐시·마일리지 상품
    const lim = li.match(/구매제한\s*<strong>(계정|월)<\/strong>\s*(\d+)회/);
    const date = text(li.match(/<div class="date[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? "").replace(/^기간제한\s*D(?:-?\d+|-?DAY)?\s*/i, ""); // 마감 당일은 "D0"
    const [a, b] = date.split("~").map((s) => s.trim());
    const starts = a ? kstDate(a, year) : null;
    const until = b ? kstDate(b, starts ? Number(starts.slice(0, 4)) : year, starts ?? kstNow) : null;
    const partsHtml = li.match(/<div class="tit">구성품<\/div>[\s\S]*?<div class="system">([\s\S]*?)<\/div>/)?.[1] ?? "";
    const parts = partsHtml
      .split(/<br\s*\/?>/)
      .map(text)
      .filter(Boolean)
      .map((s) => {
        const m = s.match(/^(.*?)\s*(\d+)개$/);
        return m ? { name: m[1], qty: Number(m[2]) } : { name: s, qty: 1 };
      });
    out.push({
      pid: Number(pid),
      name: decode(name.trim()),
      fc: int(text(price)),
      lim: lim ? Number(lim[2]) : null,
      per: lim ? (lim[1] as "계정" | "월") : null,
      starts,
      until,
      img: li.match(/<div class="thumb">\s*<img src="([^"]+)"/)?.[1] ?? null,
      parts,
    });
  }
  return out;
}

/** 확률 페이지 목록: [sn, 이름]. 최신이 앞에 온다. */
export function parseProbList(html: string): [number, string][] {
  const out = [...html.matchAll(/<a [^>]*href="\/probability\/fco\?sn=(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [Number(m[1]), text(m[2])] as [number, string]);
  if (!out.length) throw new FormatError("확률 목록에서 상품을 찾지 못했습니다.");
  return out;
}

/** 확률표 한 줄. grade = 등급 열(대상 시즌·BP 등, 없으면 null), pct = 한 줄 확률(%) */
export type ProbRow = { grade: string | null; item: string; count: number; pct: number };
export type ProbTable = { title: string; rows: ProbRow[] };

/** 확률표. 등급 칸은 rowspan으로 여러 줄을 덮으므로 앞 줄 값을 이어 쓴다. */
export function parseProbTable(html: string): ProbTable {
  const title = html.match(/<h3 class="name">([\s\S]*?)<\/h3>/)?.[1];
  if (!title) throw new FormatError("확률표 제목(h3.name)이 없습니다.");
  let grade: string | null = null;
  const rows: ProbRow[] = [];
  for (const tr of html.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const cell = (cls: string) => tr[0].match(new RegExp(`<td class="${cls}"[^>]*>([\\s\\S]*?)</td>`))?.[1];
    const item = cell("name");
    if (item === undefined) continue; // 머리줄
    const r = cell("rating");
    if (r !== undefined) grade = text(r);
    const count = cell("amount"), pct = cell("percent");
    if (count === undefined || pct === undefined) throw new FormatError("확률표 줄 형식이 다릅니다.");
    rows.push({ grade, item: text(item), count: int(text(count)), pct: Number(text(pct).replace("%", "")) });
  }
  if (!rows.length) throw new FormatError("확률표에 줄이 없습니다.");
  return { title: text(title), rows };
}

/** 데이터센터 선수 한 줄. vals[g] = g강 선수 가치(BP), vals[0]은 0. ovr = 받은 강화의 표시 OVR. */
export type ListRow = { spid: number; name: string; ovr: number; vals: number[] };

export function parsePlayerList(html: string): ListRow[] {
  const out: ListRow[] = [];
  for (const block of html.split(/<div class="tr" /).slice(1)) {
    const spid = Number(block.match(/^onclick="[^"]*?(\d{6,})/)?.[1]);
    const name = block.match(/<div class="name">([\s\S]*?)<\/div>/)?.[1];
    const ovr = block.match(/<div class="td td_ar ">\s*<span>\s*<span class="skillData_\d+">\s*(\d+)/)?.[1];
    if (!spid || !name || !ovr) throw new FormatError("데이터센터 선수 목록 줄 형식이 다릅니다.");
    const vals = [0];
    for (let g = 1; g <= 13; g++) vals[g] = int(block.match(new RegExp(`class="span_bp${g}"[^>]*alt="([\\d,]+)"`))?.[1] ?? "0");
    out.push({ spid, name: text(name), ovr: Number(ovr), vals });
  }
  return out; // 빈 목록은 수집기가 판단한다(팩 첫 쪽이 비면 형식 변경으로 본다)
}

/** 데이터센터 시즌 체크박스: 이름(대문자, 점·공백 없음) → 시즌 번호 */
export function parseSeasons(html: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of html.matchAll(/id="season_(\w+)" type="checkbox" class="season_check[^"]*" data-no="(\d+)"/g)) out[m[1].toUpperCase()] = Number(m[2]);
  if (!Object.keys(out).length) throw new FormatError("데이터센터 시즌 목록을 찾지 못했습니다.");
  return out;
}

/** 확률표 시즌 이름 → 데이터센터 이름. 넥슨 26HEROES = 데이터센터 26HR. */
export const seasonKey = (name: string) => name.toUpperCase().replace(/[. ]/g, "").replace("HEROES", "HR");
