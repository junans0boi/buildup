import { createNexonClient, fileStore } from "../src/lib/nexon/client.ts";
import { collectMeta } from "../src/lib/nexon/meta.ts";
import { createPool } from "../src/db/pool.ts";

const client = createNexonClient({ store: fileStore(".cache/nexon-usage.json") });
const pool = createPool();
try {
  for (const r of await collectMeta(client, pool)) console.log(`${r.source}: ${r.rows}건`);
  console.log(`오늘 호출 ${client.usedToday()}회`);
} finally {
  await pool.end();
}
