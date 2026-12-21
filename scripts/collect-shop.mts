import { readFile } from "node:fs/promises";
import { realDeps } from "../src/lib/datacenter/collect.ts";
import { SQL } from "../src/lib/datacenter/worker.ts";
import { collectShop, COLLECTOR, importTables } from "../src/lib/shop/collect.ts";
import { createPool } from "../src/db/pool.ts";

// 사용:
//   pnpm collect:shop                       웹샵 목록 → 확률표 → 데이터센터 선수 가치 → pack_value. 매일 00:10 KST(scripts/buildup-shop.timer)
//   pnpm collect:shop --import <file.json>  브라우저에서 내보낸 확률표를 shop_part에 넣는다(넥슨에 요청 안 함). iteminfo가 서버를 막을 때
// 막히면 멈추고 재시도하지 않는다. 결과는 collect_log(source = 'shop').
const args = process.argv.slice(2);
const pool = createPool();
const db = await pool.connect(); // 웹샵 목록 저장을 한 트랜잭션으로 묶으므로 연결 하나로
try {
  const i = args.indexOf("--import");
  if (i >= 0) {
    const file = args[i + 1];
    if (!file) throw new Error("사용: --import <file.json>");
    console.log(`확률표 ${await importTables(db, JSON.parse(await readFile(file, "utf8")))}개를 넣었습니다.`);
  } else {
    try {
      const r = await collectShop(db, realDeps);
      if (!r.saved) process.exitCode = 1;
    } catch (e) {
      console.error(`멈춤: ${(e as Error).message}`);
      await db.query(SQL.collectLog, ["shop", 0, "error", (e as Error).message.slice(0, 4000), COLLECTOR]);
      process.exitCode = 1;
    }
  }
} finally {
  db.release();
  await pool.end();
}
