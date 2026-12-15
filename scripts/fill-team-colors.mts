// 팀컬러가 빈 카드를 같은 선수의 실제 카드로 추정해 채운다(src/lib/datacenter/infer-team-colors.ts).
//   pnpm collect:dc:fill-tc            몇 장 채울지, 몇 명을 받아야 할지만 보여 준다
//   pnpm collect:dc:fill-tc --apply    빈 카드만 채운다(항목마다 inferred: true)
//   pnpm collect:dc:fill-tc --queue    실제 카드가 없는 선수마다 대표 카드 1장을 큐에 다시 넣는다(우선순위 3)
// 대표 카드를 받은 뒤 --apply를 한 번 더 돌리면 나머지가 채워진다.
import { createPool } from "../src/db/pool.ts";
import { inferTeamColors } from "../src/lib/datacenter/infer-team-colors.ts";
import type { TeamColor } from "../src/lib/datacenter/parse.ts";

const args = process.argv.slice(2);
const pool = createPool();
try {
  const rows = (await pool.query("select spid, team_colors from datacenter_player")).rows as { spid: number; team_colors: (TeamColor & { inferred?: true })[] | null }[];
  // 이미 추정한 카드는 근거로도, 다시 채울 대상으로도 쓰지 않는다.
  const cards = rows.filter((r) => !r.team_colors?.some((t) => t.inferred)).map((r) => ({ spid: Number(r.spid), teamColors: r.team_colors }));
  const { fills, needPids } = inferTeamColors(cards);
  console.log(`빈 카드 ${cards.filter((c) => !c.teamColors).length}장: 추정으로 채움 ${fills.size}장, 실제 카드가 없는 선수 ${needPids.size}명`);

  if (args.includes("--apply") && fills.size) {
    const r = await pool.query(
      `update datacenter_player d set team_colors = v.tc
       from unnest($1::int[], $2::jsonb[]) as v(spid, tc)
       where d.spid = v.spid and d.team_colors is null`,
      [[...fills.keys()], [...fills.values()].map((v) => JSON.stringify(v))],
    );
    console.log(`채움 ${r.rowCount}장`);
  }
  if (args.includes("--queue") && needPids.size) {
    // 선수마다 spid가 가장 작은 카드 1장. 끝난 카드만 대기로 돌린다.
    const r = await pool.query(
      `update datacenter_queue q set status = 'pending', priority = 3, collector = null, attempted_at = null, error = null
       from (select min(spid) as spid from datacenter_player where spid % 1000000 = any($1::int[]) and team_colors is null group by spid % 1000000) p
       where q.spid = p.spid and q.status = 'done'`,
      [[...needPids]],
    );
    console.log(`대표 카드 ${r.rowCount}장을 큐에 다시 넣음`);
  }
} finally {
  await pool.end();
}
