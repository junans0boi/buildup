import { createNexonClient, fileStore } from "../src/lib/nexon/client.ts";
import { candidatePairs, collectRanker } from "../src/lib/nexon/ranker.ts";
import { createPool } from "../src/db/pool.ts";

// 사용: pnpm collect:ranker [최대 호출 수=40] [matchtype=50]. 50 = 공식경기, 52 = 감독모드. 예: pnpm collect:ranker 40 52
const maxCalls = Number(process.argv[2] ?? 40);
if (!Number.isInteger(maxCalls) || maxCalls < 1) throw new Error("최대 호출 수는 1 이상의 정수여야 합니다.");
const matchType = Number(process.argv[3] ?? 50);
if (matchType !== 50 && matchType !== 52) throw new Error("matchtype은 50(공식경기) 또는 52(감독모드)여야 합니다.");

const client = createNexonClient({ store: fileStore(".cache/nexon-usage.json") });
const pool = createPool();
try {
  const pairs = await candidatePairs(pool);
  try {
    const r = await collectRanker(client, pool, { matchType, pairs, maxCalls });
    await pool.query("insert into collect_log (source, row_count, status) values ('ranker-stats', $1, 'ok')", [r.saved]);
    console.log(`matchtype ${matchType}: 후보 ${pairs.length}쌍, 호출 ${r.calls}회, 저장 ${r.saved}줄${r.skipped ? `, 한도로 못 받은 후보 ${r.skipped}쌍` : ""}`);
  } catch (e) {
    await pool.query("insert into collect_log (source, row_count, status, error) values ('ranker-stats', 0, 'error', $1)", [String(e)]);
    throw e;
  }
  console.log(`오늘 호출 ${client.usedToday()}회`);
} finally {
  await pool.end();
}
