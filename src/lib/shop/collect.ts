import { StopError, USER_AGENT, ORIGIN, TIMEOUT_MS, type Db, type Deps } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL } from "../datacenter/worker";
import { isCoin, nameIndex, packValue, stored, type Leaf } from "./pack";
import { parsePlayerList, parseProbList, parseProbTable, parseSeasons, parseShopList, seasonKey, type ListRow, type ProbTable } from "./parse";
import { CUM, kindOf, listNeed, namedDist, rankDist, topValues } from "./value";

// 현질 계산 수집기. 매일 00:10 KST에 운영 서버에서 한 번(scripts/buildup-shop.timer).
// ① 웹샵 판매 목록 ② 판매 중 상품의 확률표(iteminfo) ③ 데이터센터 선수 목록. 요청은 하나씩 2.5초 간격.
// 데이터센터는 하루 DAILY_CAP회에서 멈추고, 막히면 분산 수집기와 같은 중지 플래그(datacenter_stop)를 켠다. 재시도·우회 없음.

export const SHOP = "https://shop.fconline.nexon.com";
export const ITEMINFO = "https://iteminfo.nexon.com";
export const COLLECTOR = "shop";
export const GAP_MS = 2500;
/** 데이터센터 하루 상한(이 수집기 몫). 12-21 실측으로 판매 중 상품 전체가 약 100회. */
export const DAILY_CAP = 120;
/** 확률표는 이보다 오래되면 다시 받는다(넥슨이 바꿀 수 있음). */
export const TABLE_DAYS = 7;
/** 한 번에 받는 확률표 상한 */
export const TABLE_CAP = 80;
/** 팩 하나에 받는 목록 쪽 수 상한(200명씩). TP6530은 1강 1,000 BP에서 목록이 끝나 7쪽이면 된다. */
export const MAX_PAGES = 10;

class CapError extends Error {}

type Log = (line: string) => void;

export async function collectShop(db: Db, deps: Deps, log: Log = console.log) {
  const notes: string[] = [];
  let last = -Infinity, dcLeft = 0;
  async function send(url: string, init: RequestInit = {}) {
    const wait = last + GAP_MS - deps.now();
    if (wait > 0) await deps.sleep(wait);
    last = deps.now();
    const res = await deps.fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": USER_AGENT, ...init.headers } });
    return { status: res.status, body: await res.text(), ms: deps.now() - last };
  }

  // ① 웹샵 목록
  const shop = await send(`${SHOP}/Shop/List?n1TabType=1&n1OrderType=1&n1PageNo=1&strSType=%5B%5D`, { headers: { "X-Requested-With": "XMLHttpRequest" } });
  const shopBlock = blockReason(shop.status, shop.body);
  if (shopBlock) throw new StopError(`웹샵 목록: ${shopBlock}`);
  const products = parseShopList(shop.body, new Date(deps.now()));
  await db.query("begin");
  try {
    await db.query("update shop_product set on_sale = false where on_sale");
    for (const p of products)
      await db.query(
        `insert into shop_product (pid, name, fc, lim, per, starts_at, until, img, parts, on_sale, seen_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, now())
         on conflict (pid) do update set name = excluded.name, fc = excluded.fc, lim = excluded.lim, per = excluded.per, starts_at = excluded.starts_at,
           until = excluded.until, img = excluded.img, parts = excluded.parts, on_sale = true, seen_at = now()`,
        [p.pid, p.name, p.fc, p.lim, p.per, p.starts, p.until, p.img, JSON.stringify(p.parts)],
      );
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
  log(`웹샵 상품 ${products.length}개`);

  // ② 확률표: 저장된 표 + (막히지 않았으면) iteminfo에서 새로 받기
  const tables = new Map<number, ProbTable & { at: number }>();
  for (const r of (await db.query("select sn, title, rows, fetched_at from shop_part")).rows)
    tables.set(r.sn as number, { title: r.title as string, rows: r.rows as ProbTable["rows"], at: (r.fetched_at as Date).getTime() });
  let names = nameIndex([...tables].map(([sn, t]) => [sn, t.title]));
  let iteminfo = true, fetched = 0;
  const list = await send(`${ITEMINFO}/probability/fco`);
  const listBlock = blockReason(list.status, list.body);
  if (listBlock) {
    iteminfo = false;
    notes.push(`iteminfo 막힘(${listBlock}) — 저장된 확률표로 계산`);
  } else names = nameIndex([...parseProbList(list.body), ...[...tables].map(([sn, t]) => [sn, t.title] as [number, string])]);

  async function ensure(sn: number) {
    const have = tables.get(sn);
    if (!iteminfo || fetched >= TABLE_CAP || (have && deps.now() - have.at < TABLE_DAYS * 864e5)) return have;
    const r = await send(`${ITEMINFO}/probability/fco?sn=${sn}`);
    fetched++;
    const why = blockReason(r.status, r.body);
    if (why) {
      iteminfo = false;
      notes.push(`iteminfo 막힘(${why}) — 남은 표는 저장된 것으로`);
      return have;
    }
    const t = parseProbTable(r.body);
    await db.query(
      "insert into shop_part (sn, title, rows, fetched_at) values ($1, $2, $3, now()) on conflict (sn) do update set title = excluded.title, rows = excluded.rows, fetched_at = now()",
      [sn, t.title, JSON.stringify(t.rows)],
    );
    const v = { ...t, at: deps.now() };
    tables.set(sn, v);
    return v;
  }
  // 판매 중 구성품에서 시작해 표 안의 이름을 따라 내려간다(공방 케이크·박씨 대박도).
  const seen = new Set<number>();
  async function visit(sn: number) {
    if (seen.has(sn)) return;
    seen.add(sn);
    const t = await ensure(sn);
    if (!t) return;
    for (const r of t.rows) {
      const c = names.snOf(r.item);
      if (c !== null) await visit(c);
    }
    const k = kindOf(t);
    if (k === "jar") for (const c of names.find(/^\[클래식\] [123]★/)) await visit(c);
    if (k === "house") for (const c of names.find(/\[박씨 2개\].*대박/)) await visit(c);
  }
  const roots = new Set<number>();
  for (const p of products)
    for (const part of p.parts) {
      if (isCoin(part.name)) continue;
      const sn = names.snOf(part.name);
      if (sn === null) notes.push(`구성품 sn 모름: ${part.name} (${p.name})`);
      else roots.add(sn);
    }
  for (const sn of roots) await visit(sn);
  log(`확률표 ${seen.size}개 (새로 받음 ${fetched})`);

  // ③ 데이터센터: 선수 팩마다 가장 높은 강화 목록을 가치순으로 200명씩
  const leaves = new Map<number, Leaf>();
  const stop = (await db.query(SQL.activeStop)).rows[0];
  if (stop) notes.push(`데이터센터 중지 플래그가 켜져 있어 선수 가치를 받지 않음: ${stop.reason}`);
  else {
    dcLeft = DAILY_CAP - ((await db.query(SQL.todayCount, [COLLECTOR])).rows[0].n as number);
    try {
      await collectLeaves();
    } catch (e) {
      if (e instanceof CapError) notes.push(`데이터센터 하루 상한 ${DAILY_CAP}회에 닿아 멈춤 — 나머지는 어제 값`);
      else throw e;
    }
  }

  async function dc(path: string, body?: string) {
    if (dcLeft <= 0) throw new CapError();
    dcLeft--;
    let r;
    try {
      r = await send(ORIGIN + path, body ? { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" } } : {});
    } catch (e) {
      await db.query(SQL.log, [COLLECTOR, null, null, null, null, "error", (e as Error).message]);
      throw e;
    }
    const why = blockReason(r.status, r.body);
    await db.query(SQL.log, [COLLECTOR, null, r.status, Buffer.byteLength(r.body), r.ms, why ? "block" : "ok", why ? path : null]);
    if (why) {
      await db.query(SQL.setStop, [COLLECTOR, `${path}: ${why}`]);
      throw new StopError(`데이터센터 ${path}: ${why}`);
    }
    return r.body;
  }

  async function collectLeaves() {
    const packs = [...seen].map((sn) => [sn, tables.get(sn)] as const).filter(([, t]) => t && ["top", "named"].includes(kindOf(t)));
    if (!packs.length) return;
    const seasons = parseSeasons(await dc("/datacenter/index"));
    const nameOfSid = new Map(Object.entries(seasons).map(([k, v]) => [v, k]));
    const lists = new Map<string, { rows: ListRow[]; done: boolean }>();
    const sidsOf = (names: string[]) => {
      const out = names.map((n) => seasons[seasonKey(n)]);
      const miss = names.filter((_, i) => !out[i]);
      if (miss.length) notes.push(`데이터센터에 없는 시즌 이름: ${miss.join(", ")}`);
      return out.filter(Boolean);
    };
    // 가치 상한을 직전 쪽 마지막 값으로 두고 다음 200명. 경계 중복은 spid로 뺀다.
    async function listTo(sids: number[], grade: number, ovrMin: number, depth: number) {
      const key = `${sids.join(".")}@${grade}>${ovrMin}`;
      const cur = lists.get(key) ?? { rows: [], done: false };
      lists.set(key, cur);
      while (!cur.done && cur.rows.length < depth) {
        const max = cur.rows.length ? Math.floor(cur.rows.at(-1)!.vals[grade] / 1000) : "";
        const got = parsePlayerList(await dc("/datacenter/PlayerList", listBody(sids, grade, ovrMin, max)));
        if (!cur.rows.length && !got.length) throw new FormatError(`데이터센터 목록이 비었습니다(${key}).`);
        const have = new Set(cur.rows.map((r) => r.spid));
        const fresh = got.filter((r) => !have.has(r.spid));
        cur.rows.push(...fresh);
        if (got.length < 200 || !fresh.length) cur.done = true;
      }
      return cur;
    }
    for (const [sn, t] of packs) {
      if (kindOf(t!) === "top") {
        const need = listNeed(t!);
        if (!need) continue;
        const sids = sidsOf(need.seasons);
        // 데이터센터 OVR 거르기는 그 강화의 표시 OVR이다. 1강 하한을 그대로 넣어 넓게 받고 topValues가 1강 OVR로 다시 거른다(참조 구현과 같음).
        let l = await listTo(sids, need.grade, need.ovr, 200);
        let tv = topValues(l.rows, need, l.done);
        while (!tv.enough && l.rows.length < MAX_PAGES * 200) {
          l = await listTo(sids, need.grade, need.ovr, l.rows.length + 200);
          tv = topValues(l.rows, need, l.done);
        }
        leaves.set(sn, { dist: rankDist(t!, tv.vals), low: tv.short > 0 });
      } else {
        // 이름 목록(최종 OVR 134+ 등): 11강 목록 하나에서 시즌·이름으로 찾는다.
        const final = Number(t!.title.match(/OVR (\d+)\+/)?.[1] ?? 0);
        const top = Math.max(...t!.rows.map((r) => Number(r.item.match(/\((\d+)강\)$/)![1])));
        const sids = sidsOf([...new Set(t!.rows.map((r) => r.grade!))]);
        const ovrMin = final ? final - CUM[top] : 0; // 최종 OVR 하한보다 넓게(참조 구현과 같음)
        let l = await listTo(sids, top, ovrMin, 200);
        const rowsOf = () => l.rows.map((row) => ({ season: nameOfSid.get(Math.floor(row.spid / 1e6)) ?? "", row }));
        const pick = () => namedDist({ ...t!, rows: t!.rows.map((r) => ({ ...r, grade: seasonKey(r.grade!) })) }, rowsOf());
        let nd = pick();
        while (nd.miss.length && !l.done && l.rows.length < 4 * 200) {
          l = await listTo(sids, top, ovrMin, l.rows.length + 200);
          nd = pick();
        }
        leaves.set(sn, { dist: nd.dist, low: nd.miss.length > 0 });
        if (nd.miss.length) notes.push(`${t!.title}: 목록에서 못 찾은 카드 ${nd.miss.length}줄(하한으로 표시)`);
      }
    }
  }
  log(`선수 팩 ${leaves.size}개 계산`);

  // ④ 구성품 가치 저장. 선수 가치를 새로 못 받은 구성품은 어제 줄을 그대로 둔다.
  const ctx = { table: (sn: number) => tables.get(sn), snOf: names.snOf, find: names.find, leaf: (sn: number) => leaves.get(sn) };
  let saved = 0;
  for (const sn of roots) {
    const v = packValue(sn, ctx);
    const s = stored(v);
    if (!s) {
      notes.push(`값 못 냄 ${tables.get(sn)?.title ?? sn}: ${[...new Set(v.missing)].slice(0, 3).join(" / ")}`);
      continue;
    }
    await db.query(
      `insert into pack_value (sn, at, mean, q, pool, est, low) values ($1, now(), $2, $3, $4, $5, $6)
       on conflict (sn) do update set at = now(), mean = excluded.mean, q = excluded.q, pool = excluded.pool, est = excluded.est, low = excluded.low`,
      [sn, s.mean, s.q, s.pool && JSON.stringify(s.pool), v.est, v.low],
    );
    saved++;
  }
  log(`구성품 가치 저장 ${saved}/${roots.size}`);
  for (const n of notes) log(`  - ${n}`);
  await db.query(SQL.collectLog, ["shop", saved, "ok", notes.join("\n").slice(0, 4000) || null, COLLECTOR]);
  return { products: products.length, tables: seen.size, fetched, leaves: leaves.size, saved, notes };
}

/** 데이터센터 선수 검색 폼(#form1) 기본값 + 시즌·강화·OVR 하한·가치 상한(천 BP), 가치 내림차순 */
export function listBody(sids: number[], grade: number, ovrMin: number, maxThousand: number | "") {
  const f = new URLSearchParams({
    strPlayerName: "", strTeamName: "", strNationName: "", strTeamColorName: "", n4OvrMin: ovrMin ? String(ovrMin) : "", n4OvrMax: "",
    n4SalaryMin: "", n4SalaryMax: "", n1Ability1Min: "", n1Ability1Max: "", n1Ability2Min: "", n1Ability2Max: "", n1Ability3Min: "", n1Ability3Max: "",
    n4BirthYearMin: "", n4BirthYearMax: "", n4HeightMin: "", n4HeightMax: "", n4WeightMin: "", n4WeightMax: "", n4AvgPointMin: "", n4AvgPointMax: "",
    n8PlayerGrade1Min: "", n8PlayerGrade1Max: String(maxThousand), n1Confederation: "0", n4LeagueId: "0", strSeason: `,${sids.join(",")},`,
    strPosition: "", strPhysical: "", preferredfoot: "0", n1FootAblity: "0", n1SkillMove: "0", n1InterationalRep: "0", n4BirthMonth: "0", n4BirthDay: "0",
    n4TeamId: "0", n4NationId: "0", strAbility1: "", strAbility2: "", strAbility3: "", strTrait1: "", strTrait2: "", strTrait3: "",
    strTraitNon1: "", strTraitNon2: "", strTraitNon3: "", n1Strong: String(grade), n1Grow: "0", n1TeamColor: "0",
    strSkill1: "sprintspeed", strSkill2: "acceleration", strSkill3: "strength", strSkill4: "stamina", strSearchStatus: "off",
    strOrderby: " n8playergrade1 descending", teamcolorid: "0", strTeamColorCategory: "", n1History: "0", n4PlayYear: "0", IsSummaryPlayer: "0", n4PageNo: "1",
  });
  return f.toString();
}

/** 브라우저에서 내보낸 확률표(scripts/shop-tables.browser.js 결과)를 넣는다. iteminfo가 서버를 막을 때 쓴다. */
export async function importTables(db: Db, json: { sn: number; html?: string; title?: string; rows?: ProbTable["rows"] }[]) {
  let n = 0;
  for (const x of json) {
    const t = x.html ? parseProbTable(x.html) : { title: x.title!, rows: x.rows! };
    if (!Number.isInteger(x.sn) || !t.title || !t.rows?.length) throw new FormatError(`확률표 형식이 다릅니다: ${x.sn}`);
    await db.query(
      "insert into shop_part (sn, title, rows, fetched_at) values ($1, $2, $3, now()) on conflict (sn) do update set title = excluded.title, rows = excluded.rows, fetched_at = now()",
      [x.sn, t.title, JSON.stringify(t.rows)],
    );
    n++;
  }
  return n;
}
