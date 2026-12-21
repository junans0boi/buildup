import type { Db } from "../datacenter/collect";
import { isCoin, nameIndex } from "./pack";
import type { ShopPart } from "./parse";
import type { Item } from "./recommend";
import { poolMean, type Pool } from "./value";

// 화면용: 수집기가 채운 표(db/migrations/280_shop.sql)에서 웹샵 상품마다 1개 평균과 구성품을 모은다. 넥슨에 묻지 않는다.

export type ProductRow = { pid: number; name: string; fc: number; lim: number | null; per: "계정" | "월" | null; until: string | null; img: string | null; parts: ShopPart[] };
export type ValueRow = { sn: number; at: string; mean: number; q: number[] | null; pool: Pool | null; est: boolean; low: boolean };
/** 값을 못 매긴 상품(순위 표 맨 아래 '값 없음') */
export type NoValue = { pid: number; name: string; fc: number; img: string | null };

export function itemsFrom(products: ProductRow[], titles: [number, string][], values: ValueRow[]) {
  const names = nameIndex(titles);
  const bySn = new Map(values.map((v) => [v.sn, v]));
  const items: Item[] = [], na: NoValue[] = [];
  for (const p of products) {
    const parts = p.parts.filter((x) => !isCoin(x.name)).map((x) => ({ x, v: bySn.get(names.snOf(x.name) ?? -1) }));
    const pools = parts.filter(({ v }) => v?.pool);
    // shortcut: 묶음 구성품은 그것 하나만 든 상품만 다룬다(지금 흥부 하우스·설탕 단지가 그렇다) — 섞인 상품이 나오면 recommend에 더한다.
    if (!parts.length || parts.some(({ v }) => !v) || (pools.length && parts.length > 1)) {
      na.push({ pid: p.pid, name: p.name, fc: p.fc, img: p.img });
      continue;
    }
    const at = parts.map(({ v }) => v!.at).sort()[0];
    const base = { pid: p.pid, name: p.name, fc: p.fc, lim: p.lim, per: p.per, until: p.until, img: p.img, at, est: parts.some(({ v }) => v!.est), low: parts.some(({ v }) => v!.low) };
    if (pools.length) {
      const { x, v } = pools[0];
      items.push({ ...base, mean: poolMean(v!.pool!, x.qty), parts: [], pool: { key: v!.sn, pool: v!.pool!, n: x.qty } });
    } else items.push({ ...base, mean: parts.reduce((s, { x, v }) => s + x.qty * v!.mean, 0), parts: parts.map(({ x, v }) => ({ q: v!.q, mean: v!.mean, k: x.qty })), pool: null });
  }
  return { items, na };
}

/** 판매 중 상품 전체. 표가 아직 없으면(마이그레이션 전) 빈 목록. */
export async function loadShop(db: Db) {
  const [p, t, v] = await Promise.all([
    db.query("select pid, name, fc, lim, per, until, img, parts from shop_product where on_sale order by fc desc, pid"),
    db.query("select sn, title from shop_part"),
    db.query("select sn, at, mean, q, pool, est, low from pack_value"),
  ]);
  const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : (d as string | null));
  return itemsFrom(
    p.rows.map((r) => ({ ...(r as ProductRow), until: iso(r.until) })),
    t.rows.map((r) => [r.sn as number, r.title as string]),
    v.rows.map((r) => ({ ...(r as ValueRow), at: iso(r.at)! })),
  );
}
