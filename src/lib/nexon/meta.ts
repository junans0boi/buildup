import type { NexonClient } from "./client";

/** DB 쿼리만 쓰므로 pg의 Pool·Client 둘 다 받는다. */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rowCount: number | null }>;
}

type Row = Record<string, unknown>;
const asRows = (name: string, data: unknown): Row[] => {
  if (!Array.isArray(data) || data.length === 0) throw new Error(`${name}: 빈 응답이거나 배열이 아닙니다.`);
  return data as Row[];
};
const num = (name: string, r: Row, k: string) => {
  const v = r[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name}: '${k}'가 숫자가 아닙니다 (${JSON.stringify(r)})`);
  return v;
};
const str = (name: string, r: Row, k: string) => {
  const v = r[k];
  if (typeof v !== "string") throw new Error(`${name}: '${k}'가 문자열이 아닙니다 (${JSON.stringify(r)})`);
  return v;
};

export const parsePlayers = (d: unknown) =>
  asRows("spid", d).map((r) => {
    const spid = num("spid", r, "id");
    // spid = 클래스 3자리 + pid 6자리 (docs/research.md 3.1-1)
    return { spid, name: str("spid", r, "name"), classId: Math.floor(spid / 1_000_000), pid: spid % 1_000_000 };
  });
export const parseClasses = (d: unknown) =>
  asRows("class", d).map((r) => ({ id: num("class", r, "class"), name: str("class", r, "className"), img: typeof r.classImg === "string" ? r.classImg : null }));
export const parsePositions = (d: unknown) =>
  asRows("spposition", d).map((r) => ({ id: num("spposition", r, "spposition"), name: str("spposition", r, "desc") }));
export const parseDivisions = (d: unknown) =>
  asRows("division", d).map((r) => ({ id: num("division", r, "divisionId"), name: str("division", r, "divisionName") }));
export const parseMatchTypes = (d: unknown) =>
  asRows("matchtype", d).map((r) => ({ id: num("matchtype", r, "matchtype"), name: str("matchtype", r, "desc") }));

const CHUNK = 5000;
async function upsert<T extends Record<string, unknown>>(db: Queryable, table: string, key: keyof T & string, cols: (keyof T & string)[], rows: T[]) {
  const sets = cols.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`).join(", ");
  const types: Record<string, string> = { spid: "int", id: "int", classId: "int", pid: "int" };
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.slice(i, i + CHUNK);
    const unnest = cols.map((c, n) => `$${n + 1}::${types[c] ?? "text"}[]`).join(", ");
    const snake = cols.map((c) => c.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()));
    await db.query(
      `insert into ${table} (${snake.join(", ")}, updated_at) select ${snake.map((c) => `u.${c}`).join(", ")}, now() from unnest(${unnest}) as u(${snake.join(", ")})
       on conflict (${key.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())}) do update set ${sets.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())}, updated_at = now()`,
      cols.map((c) => part.map((r) => r[c])),
    );
  }
}

export interface MetaResult { source: string; rows: number }

export async function collectMeta(client: NexonClient, db: Queryable): Promise<MetaResult[]> {
  const jobs: [string, (d: unknown) => Row[], string, string, string[]][] = [
    ["class", parseClasses, "meta_class", "id", ["id", "name", "img"]],
    ["spposition", parsePositions, "meta_position", "id", ["id", "name"]],
    ["division", parseDivisions, "meta_division", "id", ["id", "name"]],
    ["matchtype", parseMatchTypes, "meta_matchtype", "id", ["id", "name"]],
    ["spid", parsePlayers, "meta_player", "spid", ["spid", "name", "classId", "pid"]],
  ];
  const out: MetaResult[] = [];
  for (const [source, parse, table, key, cols] of jobs) {
    try {
      const rows = parse(await client.meta<unknown>(source));
      await upsert(db, table, key, cols, rows);
      await db.query("insert into collect_log (source, row_count, status) values ($1, $2, 'ok')", [source, rows.length]);
      out.push({ source, rows: rows.length });
    } catch (e) {
      await db.query("insert into collect_log (source, row_count, status, error) values ($1, 0, 'error', $2)", [source, String(e)]);
      throw e; // 한 종류가 실패하면 멈춘다. 같은 요청을 반복하지 않는다.
    }
  }
  return out;
}
