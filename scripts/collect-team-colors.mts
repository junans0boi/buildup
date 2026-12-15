// 팀컬러 효과 표 수집(src/lib/datacenter/team-color.ts). 분산 수집기(collect:dc:worker)와 따로, 터미널 하나에서 사람이 돌린다.
//   pnpm collect:teamcolor     목록 8장 + 아직 없는 팀컬러 상세(약 850건, 3초 간격 → 45분쯤). 끊기면 다시 돌리면 이어 받는다
// 막히면(리다이렉트·403·429·시간 초과·형식 변경) 이 스크립트만 멈춘다. 전역 중지 플래그는 켜지 않는다.
import { createRequester, realDeps } from "../src/lib/datacenter/collect.ts";
import { collectTeamColors } from "../src/lib/datacenter/team-color.ts";
import { activeStop } from "../src/lib/datacenter/worker.ts";
import { createPool } from "../src/db/pool.ts";

const pool = createPool();
try {
  // 다른 기기가 막혀 전역 중지가 켜져 있으면 같은 사이트에 보내지 않는다(읽기만 한다).
  const flag = await activeStop(pool);
  if (flag) throw new Error(`데이터센터 중지 플래그가 켜져 있습니다(${flag.collector}: ${flag.reason}). 원인을 확인한 뒤 다시 돌리세요.`);
  // 여러 기기에서 동시에 돌려 같은 요청이 겹치지 않게. shortcut: 같은 순간에 시작한 두 대는 못 막는다, 그런 일이 잦으면 advisory lock으로.
  const recent = await pool.query("select count(*)::int as n from datacenter_request_log where collector = 'team-color' and at > now() - interval '1 minute'");
  if (recent.rows[0].n) throw new Error("최근 1분 안에 다른 곳에서 팀컬러 수집 요청이 있었습니다. 다른 터미널·기기에서 돌고 있지 않은지 확인하고 1분 뒤 다시 돌리세요.");
  const r = await collectTeamColors(pool, createRequester(realDeps, { maxRequests: 1000 }));
  const { rows } = await pool.query("select count(*)::int as n from team_color");
  console.log(`저장 ${r.saved}건, 요청 ${r.requests}회, 표 전체 ${rows[0].n}건`);
  if (r.stopped) {
    console.error(`멈춤: ${r.stopped}`);
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
