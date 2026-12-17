import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequester, DEFAULT_PROBE_SPID, MIN_GAP_MS, ORIGIN, probe, realDeps, USER_AGENT } from "../src/lib/datacenter/collect.ts";
import { blockReason } from "../src/lib/datacenter/parse.ts";
import { parsePriceGraph } from "../src/lib/price/parse.ts";
import { priceRequest } from "../src/lib/price/price.ts";
import { activeStop, clearStop, collectorName, DEFAULT_DAILY_CAP, runWorker, seed, status, todayCount } from "../src/lib/datacenter/worker.ts";
import { createPool } from "../src/db/pool.ts";

// 사용(docs/distributed-collect.md):
//   pnpm collect:datacenter:probe [spid ...]   spid 1~3개(기본 해리 케인)의 원본 응답을 .cache/datacenter-samples/에 저장. DB 안 씀
//   pnpm collect:datacenter:probe --price [spid] [강화]  시세(PlayerPriceGraph)와 그 강화의 PlayerInfo 원본 저장. DB 안 씀
//   pnpm collect:dc:seed                       큐 채우기(A에서 1회). 카드 정보가 빈 옛 카드는 우선순위 4로 다시 넣음. 넥슨에 요청하지 않음
//   pnpm collect:dc:worker [--max=2000]        큐에서 가져와 수집. COLLECTOR_NAME 필요. --max는 이 기기의 하루 상한
//   pnpm collect:dc:status                     기기별 오늘 처리 수, 큐, 중지 플래그, 최근 오류. 넥슨에 요청하지 않음
//   pnpm collect:dc:clear-stop                 전역 중지 플래그 끄기. 원인을 확인한 사람만
// 실행은 사람이 직접 한다. 막히면 모든 기기가 멈추고 자동으로 다시 돌지 않는다.
const args = process.argv.slice(2);
const PRIORITY_LABEL = ["랭커", "최신 시즌", "나머지", "팀컬러 대표", "카드 정보 다시"];
const has = (flag: string) => args.includes(flag);

if (has("--probe") && has("--price")) {
  // 시세 원본 확인용: PlayerPriceGraph POST 1회, 3초 뒤 같은 강화의 PlayerInfo GET 1회. DB 안 씀
  const [spid = DEFAULT_PROBE_SPID, grade = 1] = args.filter((a) => !a.startsWith("--")).map(Number);
  if (!Number.isInteger(spid) || spid <= 0 || !Number.isInteger(grade) || grade < 1 || grade > 13) throw new Error("사용: --price [spid] [강화 1~13]");
  const dir = join(".cache", "datacenter-samples");
  await mkdir(dir, { recursive: true });
  const show = (file: string, status: number, body: string, problem: string | null) =>
    console.log(`${join(dir, file)}: ${status}, ${Buffer.byteLength(body)}바이트${problem ? ` — ${problem}` : ""}`);
  const res = await fetch(...priceRequest(spid, grade));
  const body = await res.text();
  await writeFile(join(dir, `PlayerPriceGraph-${spid}-${grade}.html`), body);
  let problem = blockReason(res.status, body);
  if (!problem) {
    try {
      const g = parsePriceGraph(body, spid, grade);
      console.log(`추정 파서 결과: 현재가 ${g.price ?? "없음"}, 일별 ${g.history.length}일 (${g.history.at(0)?.join("=") ?? "-"} … ${g.history.at(-1)?.join("=") ?? "-"})`);
    } catch (e) {
      problem = `추정 파서 실패: ${(e as Error).message}`;
    }
  }
  show(`PlayerPriceGraph-${spid}-${grade}.html`, res.status, body, problem);
  if (blockReason(res.status, body)) process.exitCode = 1;
  else {
    await realDeps.sleep(MIN_GAP_MS);
    const info = await realDeps.fetch(`${ORIGIN}/DataCenter/PlayerInfo?spid=${spid}&n1Strong=${grade}`, { redirect: "manual", headers: { "User-Agent": USER_AGENT } });
    const html = await info.text();
    await writeFile(join(dir, `PlayerInfo-${spid}-${grade}.html`), html);
    show(`PlayerInfo-${spid}-${grade}.html`, info.status, html, blockReason(info.status, html));
  }
} else if (has("--probe")) {
  const spids = args.filter((a) => !a.startsWith("--")).map(Number);
  if (spids.some((n) => !Number.isInteger(n) || n <= 0)) throw new Error("spid는 양의 정수여야 합니다.");
  const dir = join(".cache", "datacenter-samples");
  await mkdir(dir, { recursive: true });
  const files = await probe(createRequester(realDeps, { maxRequests: 6 }), spids.length ? spids : [DEFAULT_PROBE_SPID], (f, body) => writeFile(join(dir, f), body));
  for (const f of files) console.log(`${join(dir, f.file)}: ${f.status}, ${f.bytes}바이트${f.problem ? ` — 멈춤: ${f.problem}` : ""}`);
  if (files.some((f) => f.problem)) process.exitCode = 1;
} else {
  const pool = createPool();
  try {
    if (has("--seed")) {
      const LABEL = PRIORITY_LABEL;
      for (const r of await seed(pool)) console.log(`${LABEL[r.priority]}\t${r.status}\t${r.n}장`);
    } else if (has("--clear-stop")) {
      const rows = await clearStop(pool);
      console.log(rows.length ? "중지 플래그를 껐습니다. 원인을 확인했는지 다시 보세요. 막힌 기기의 네트워크에서 바로 다시 돌리지 마세요." : "켜진 중지 플래그가 없습니다.");
    } else if (has("--status")) {
      const s = await status(pool);
      console.log(s.stop ? `중지 플래그: 켜짐 — ${s.stop.collector}, ${s.stop.stopped_at.toISOString()}, ${s.stop.reason}` : "중지 플래그: 꺼짐");
      console.log("\n오늘(한국 시간) 기기별 요청");
      for (const r of s.today) console.log(`  ${r.collector}\t요청 ${r.requests}\t저장 ${r.ok}\t마지막 ${(r.last_at as Date).toISOString()}`);
      if (!s.today.length) console.log("  없음");
      console.log("\n큐");
      for (const r of s.queue) console.log(`  ${r.status}\t${r.n}장`);
      console.log(`  대기 우선순위별: ${s.pendingByPriority.map((r) => `${PRIORITY_LABEL[r.priority as number]} ${r.n}`).join(", ") || "없음"}`);
      console.log("\n최근 오류");
      for (const r of s.errors) console.log(`  ${(r.at as Date).toISOString()}\t${r.collector}\tspid ${r.spid}\t${r.status ?? "-"}\t${r.result}\t${r.detail ?? ""}`);
      if (!s.errors.length) console.log("  없음");
    } else {
      const name = collectorName(process.env.COLLECTOR_NAME);
      const capArg = args.find((a) => a.startsWith("--max="));
      const cap = capArg ? Number(capArg.slice(6)) : DEFAULT_DAILY_CAP;
      if (!Number.isInteger(cap) || cap < 1) throw new Error("--max는 1 이상의 정수여야 합니다.");
      const flag = await activeStop(pool);
      if (flag) {
        console.error(`중지 플래그가 켜져 있습니다(${flag.collector}, ${flag.stopped_at.toISOString()}): ${flag.reason}\n원인을 확인한 뒤 사람이 pnpm collect:dc:clear-stop으로 끕니다.`);
        process.exitCode = 1;
      } else {
        const limit = cap - (await todayCount(pool, name));
        if (limit <= 0) console.log(`${name}: 오늘 하루 상한 ${cap}회를 다 썼습니다. 내일 다시 실행하세요.`);
        else {
          const dir = join(".cache", "logs");
          await mkdir(dir, { recursive: true });
          const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 한국 날짜
          const file = join(dir, `datacenter-${name}-${day}.log`);
          console.log(`${name}: 오늘 남은 요청 ${limit}회, 간격 3초 이상 (예상 ${Math.ceil((limit * 3) / 60)}분 이상). 로그 ${file}`);
          const r = await runWorker({ db: pool, req: createRequester(realDeps, { maxRequests: limit }), name, limit, writeLine: (line) => appendFile(file, line + "\n") });
          console.log(`요청 ${r.requests}회, 저장 ${r.saved}장`);
          if (r.stopped) {
            console.error(`멈춤: ${r.stopped}\n재시도하지 마세요. docs/distributed-collect.md의 "멈췄을 때"를 따르세요.`);
            process.exitCode = 1;
          }
        }
      }
    }
  } finally {
    await pool.end();
  }
}
