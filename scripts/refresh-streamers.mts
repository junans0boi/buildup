// 스트리머 등급 갱신(src/lib/streamer). 서버 systemd timer로 하루 1회 돌린다: pnpm collect:streamer [최대 인원=60]
// 20시간 넘은 캐시만, 오래된 것부터 한 명씩 넥슨 랭킹 검색(1만 위 밖이면 프로필 2번 더)을 시세와 같은 순번·하루 상한으로 묻는다.
// 상한·차단·중지에 닿으면 멈추고, 다음 실행이 남은 사람부터 잇는다.
import { createPool } from "../src/db/pool.ts";
import { createRankService, pgStore } from "../src/lib/rank/rank.ts";
import { dueQuery, refreshStreamers } from "../src/lib/streamer/streamer.ts";

const limit = Number(process.argv[2] ?? 60);
if (!Number.isInteger(limit) || limit < 1) throw new Error("최대 인원은 1 이상의 정수여야 합니다.");

const pool = createPool();
try {
  const svc = createRankService({ store: pgStore(pool), fetch: (url, init) => fetch(url, init), now: () => Date.now() });
  const r = await refreshStreamers({ due: dueQuery(pool), get: svc.get, now: () => Date.now(), sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) }, limit);
  await pool.query("insert into collect_log (source, row_count, status, error) values ('streamer-rank', $1, $2, $3)",
    [r.done, r.stopped ? "error" : "ok", r.stopped ?? null]);
  console.log(`갱신 ${r.done}명${r.stopped ? `, 멈춤: ${r.stopped}` : ""}`);
} finally {
  await pool.end();
}
