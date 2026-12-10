import { readdirSync, readFileSync } from "node:fs";
import { createPool } from "../src/db/pool.ts";

const dir = new URL("../db/migrations/", import.meta.url);
const pool = createPool();
try {
  await pool.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await pool.query("select name from schema_migrations")).rows.map((r) => r.name as string));
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query(readFileSync(new URL(f, dir), "utf8"));
      await c.query("insert into schema_migrations (name) values ($1)", [f]);
      await c.query("commit");
      console.log("적용:", f);
    } catch (e) {
      await c.query("rollback");
      throw e;
    } finally {
      c.release();
    }
  }
  console.log("마이그레이션 완료");
} finally {
  await pool.end();
}
