import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";

async function playerCount() {
  await connection(); // 요청 때마다 DB를 읽는다
  const pool = createPool();
  try {
    return (await pool.query("select count(*)::int n from meta_player")).rows[0].n as number;
  } catch {
    return null; // DB가 없어도 화면은 뜬다
  } finally {
    await pool.end();
  }
}

async function PlayerCount() {
  const n = await playerCount();
  return (
    <p className="mt-6 panel p-5 max-w-md">
      {n === null ? "선수 데이터를 아직 불러오지 못했어요." : <>수집된 선수 카드 <span className="num font-bold">{n.toLocaleString()}</span>장</>}
    </p>
  );
}

export default function Home() {
  return (
    <main className="max-w-page mx-auto px-5 py-12">
      <h1 className="text-[34px] font-black tracking-tight">선수를 고르면, 키우는 법까지 한 번에.</h1>
      <p className="mt-3 text-muted max-w-[36em]">
        <Term name="OVR" />, <Term name="강화" />, <Term name="팀컬러" /> 같은 말은 마우스를 올리면 뜻이 나와요. 화면은 하나씩 만들고 있어요.
      </p>
      <Link href="/player" className="btn-go mt-6">선수 찾기</Link>
      <Suspense fallback={<p className="mt-6 panel p-5 max-w-md">불러오는 중…</p>}>
        <PlayerCount />
      </Suspense>
    </main>
  );
}
