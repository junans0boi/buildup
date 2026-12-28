// 매일 갱신(scripts/buildup-daily.service)의 관문. 종료 코드 0이면 갱신을 돌리고, 1이면 이번 시각은 건너뛴다(systemd ExecCondition).
//   pnpm daily:gate         오늘 이미 돌았나 → 공지로 점검 중인가 → 데이터센터 1회로 실제로 열렸나
//   pnpm daily:gate --done  오늘 갱신을 마쳤다고 남긴다(collect_log source = 'daily')
// 점검 중 응답(리다이렉트 등)은 전역 중지 플래그를 켜지 않고 다음 시각에 다시 본다.
import { DEFAULT_PROBE_SPID, ORIGIN, realDeps, USER_AGENT } from "../src/lib/datacenter/collect.ts";
import { blockReason } from "../src/lib/datacenter/parse.ts";
import { SQL } from "../src/lib/datacenter/worker.ts";
import { kstNow, maintenanceState, titlesOf } from "../src/lib/maintenance.ts";
import { createPool } from "../src/db/pool.ts";

const pool = createPool();
const skip = (why: string) => {
  console.log(`건너뜀: ${why}`);
  process.exitCode = 1;
};
const get = (path: string) => realDeps.fetch(`${ORIGIN}${path}`, { redirect: "manual", headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });

try {
  if (process.argv.includes("--done")) {
    await pool.query(SQL.collectLog, ["daily", 0, "ok", null, "server"]);
    console.log("오늘 갱신 완료로 남김");
  } else {
    const { rows } = await pool.query("select 1 from collect_log where source = 'daily' and status = 'ok' and (fetched_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date limit 1");
    if (rows.length) skip("오늘 이미 갱신함");
    else {
      let state = "none";
      try {
        const res = await get("/news/notice/list");
        if (res.ok) state = maintenanceState(titlesOf(await res.text()), kstNow());
        else console.log(`공지 응답 ${res.status} — 직접 확인으로 판단`);
      } catch (e) {
        console.log(`공지 못 받음(${(e as Error).message}) — 직접 확인으로 판단`);
      }
      console.log(`공지 기준 오늘 점검: ${state}`);
      if (state === "before" || state === "during") skip("점검 중(공지)");
      else {
        await realDeps.sleep(3000);
        const res = await get(`/DataCenter/PlayerInfo?spid=${DEFAULT_PROBE_SPID}&n1Strong=1`);
        const why = blockReason(res.status, await res.text());
        if (why) skip(`데이터센터가 아직 안 열림: ${why}`);
        else console.log("열림 — 갱신 시작");
      }
    }
  }
} finally {
  await pool.end();
}
