import { mkdir, writeFile } from "node:fs/promises";
import { collect, createRequester, DEFAULT_MAX_REQUESTS, DEFAULT_PROBE_SPID, probe, realDeps, targetSpids } from "../src/lib/datacenter/collect.ts";
import { createPool } from "../src/db/pool.ts";

// 사용:
//   pnpm collect:datacenter:probe [spid ...]          spid 1~3개(기본 해리 케인)의 원본 응답을 .cache/datacenter-samples/에 저장
//   pnpm collect:datacenter [--max=300] [spid ...]    ranker_stat 카드 + 준 spid의 능력치를 DB에 저장. 하루 1회.
// 실행은 사람이 직접 한다. 막히면 즉시 멈추고, 같은 날 다시 돌리지 않는다.
const args = process.argv.slice(2);
const spids = args.filter((a) => !a.startsWith("--")).map(Number);
if (spids.some((n) => !Number.isInteger(n) || n <= 0)) throw new Error("spid는 양의 정수여야 합니다.");
const maxArg = args.find((a) => a.startsWith("--max="));
const max = maxArg ? Number(maxArg.slice(6)) : DEFAULT_MAX_REQUESTS;
if (!Number.isInteger(max) || max < 1) throw new Error("--max는 1 이상의 정수여야 합니다.");

if (args.includes("--probe")) {
  const dir = ".cache/datacenter-samples";
  await mkdir(dir, { recursive: true });
  const files = await probe(createRequester(realDeps, { maxRequests: 6 }), spids.length ? spids : [DEFAULT_PROBE_SPID], (f, body) => writeFile(`${dir}/${f}`, body));
  for (const f of files) console.log(`${dir}/${f.file}: ${f.status}, ${f.bytes}바이트${f.problem ? ` — 멈춤: ${f.problem}` : ""}`);
  if (files.some((f) => f.problem)) process.exitCode = 1;
} else {
  const pool = createPool();
  try {
    const targets = (await targetSpids(pool, spids)).slice(0, max);
    console.log(`대상 ${targets.length}장, 상한 ${max}회, 간격 3초 이상 (예상 ${Math.ceil((targets.length * 3) / 60)}분 이상)`);
    const r = await collect(createRequester(realDeps, { maxRequests: max }), pool, targets);
    if (r.skippedToday) console.log("오늘 이미 수집했습니다(collect_log). 내일 다시 실행하세요.");
    else console.log(`요청 ${r.requests}회, 저장 ${r.saved}장`);
    if (r.stopped) {
      console.error(`멈춤: ${r.stopped}\n재시도하지 마세요. README의 "멈췄을 때"를 따르세요.`);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}
