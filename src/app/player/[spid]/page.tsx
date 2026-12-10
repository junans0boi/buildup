import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { Term } from "@/components/Term";
import { enhanceBonus, gradeClass, MAX_LV, ovrByLevel, parseLv, positionOvrAt, posKind, STAT_GROUPS, STAT_TONES, statTone } from "@/lib/player/ability";
import { getPlayer, type Ability } from "@/lib/player/queries";
import { playerImageUrl } from "@/lib/player/search";
import { rate } from "@/lib/tier/tier";

const fmt = (v: number) => v.toFixed(2);
const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

const when = (d: Date) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(d);

function AbilitySection({ a, spid, lv }: { a: Ability; spid: number; lv: number }) {
  const bonus = enhanceBonus(lv);
  const ovrs = positionOvrAt(a.positionOvr, lv);
  const best = ovrs[0]?.ovr;
  const isGk = a.position === "GK";
  const byLv = ovrByLevel(a.position ? a.positionOvr[a.position] : undefined);
  return (
    <section className="panel p-5 space-y-8" aria-labelledby="ability">
      <div>
        <h2 id="ability" className="panel-head text-lg">능력치</h2>
        <p className="mt-1 text-[15px] text-muted">
          출처: 넥슨 FC온라인 데이터센터, {when(a.collectedAt)} 수집. 1강·<Term name="팀컬러" /> 없음 기준 값에 고른 <Term name="강화" /> 단계만큼 더했어요.
        </p>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="border border-line p-3"><dt className="text-[15px] text-muted"><Term name="급여" /></dt><dd className="num text-2xl font-bold">{a.pay ?? "–"}</dd></div>
        <div className="border border-line p-3"><dt className="text-[15px] text-muted">키·몸무게</dt><dd className="num text-2xl font-bold">{a.height ?? "–"}<span className="text-[15px]">cm</span> {a.weight ?? "–"}<span className="text-[15px]">kg</span></dd></div>
        <div className="border border-line p-3"><dt className="text-[15px] text-muted">주발</dt><dd className="text-2xl font-bold">{a.foot === "L" ? "왼발" : a.foot === "R" ? "오른발" : "–"}</dd></div>
        <div className="border border-line p-3">
          <dt className="text-[15px] text-muted">양발 수준(1~5)</dt>
          <dd className="num text-2xl font-bold">L{a.footLeft ?? "–"} <span className="text-muted">/</span> R{a.footRight ?? "–"}</dd>
        </div>
      </dl>

      <fieldset>
        <legend className="panel-head text-lg"><Term name="강화" /> 단계</legend>
        <p className="mt-1 text-[15px] text-muted">
          {lv === 1 ? "1강은 강화하지 않은 기본 카드예요." : `${lv}강은 1강보다 모든 능력치와 OVR이 +${bonus} 높아요.`} 보정 값은 넥슨 강화 공지(26.4 기준)의 누적 OVR이에요.
        </p>
        <nav aria-label="강화 단계" className="mt-3 flex flex-wrap gap-2">
          {Array.from({ length: MAX_LV }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={n === 1 ? `/player/${spid}` : `/player/${spid}?lv=${n}`} scroll={false} aria-current={n === lv ? "page" : undefined}
              className={`grade ${gradeClass(n)} !min-w-11 !h-11 !text-[16px] ${n === lv ? "ring-4 ring-navy ring-offset-2" : ""}`}>
              {n}
            </Link>
          ))}
        </nav>
      </fieldset>

      <div>
        <h3 className="panel-head text-lg">포지션별 <Term name="OVR" /> <span className="text-[15px] text-muted font-normal">{lv}강</span></h3>
        <p className="mt-1 text-[15px] text-muted">넥슨 데이터센터가 계산한 값이에요. 대표 포지션은 {a.position ?? "–"}이에요.</p>
        <ul className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
          {ovrs.map((o) => (
            <li key={o.position} className={`px-3 py-2 ${o.ovr === best ? "border-2 border-lime bg-[#CFF5E1]/40" : "border border-line"}`}>
              <span className={`pos ${posKind(o.position)}`}>{o.position}</span>
              <span className="block num text-2xl font-bold">{o.ovr}</span>
            </li>
          ))}
        </ul>
      </div>

      {byLv.length > 0 && (
        <details>
          <summary className="min-h-[44px] flex items-center cursor-pointer font-bold">강화별 {a.position} OVR 표 (1~13강)</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[36em] text-center num text-[15px]">
              <thead><tr className="border-b border-line text-muted">{byLv.map((r) => <th key={r.lv} scope="col" className="py-2 font-bold">{r.lv}강</th>)}</tr></thead>
              <tbody><tr>{byLv.map((r) => <td key={r.lv} className={`py-2 font-bold ${r.lv === lv ? "bg-[#CFF5E1]" : ""}`}>{r.ovr}</td>)}</tr></tbody>
            </table>
          </div>
        </details>
      )}

      <div>
        <h3 className="panel-head text-lg">세부 능력치 34개 <span className="text-[15px] text-muted font-normal">{lv}강</span></h3>
        <ul className="mt-2 flex flex-wrap gap-2 text-[14px]" aria-label="색 구간">
          {STAT_TONES.map((t) => <li key={t.label} className={`num px-2 py-0.5 ${t.cls}`}>{t.label}</li>)}
        </ul>
        <div className="mt-4 columns-1 min-[480px]:columns-2 xl:columns-3 gap-8 text-[15px]">
          {STAT_GROUPS.filter((g) => isGk || g.label !== "GK").map((g) => <StatGroup key={g.label} a={a} g={g} bonus={bonus} />)}
        </div>
        {!isGk && (
          <details className="mt-2 text-[15px]">
            <summary className="min-h-[44px] flex items-center cursor-pointer font-bold text-muted">골키퍼 능력치 5개 보기 (필드 선수는 신경 쓰지 않아도 돼요)</summary>
            <div className="mt-2 max-w-sm"><StatGroup a={a} g={STAT_GROUPS[STAT_GROUPS.length - 1]} bonus={bonus} /></div>
          </details>
        )}
      </div>

      <div>
        <h3 className="panel-head text-lg"><Term name="특성" /> {a.traits.length}개</h3>
        {a.traits.length === 0 ? (
          <p className="mt-2 text-muted">이 카드에는 기본 특성이 없어요.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.traits.map((t) => (
              <li key={t}><Link href={`/player?trait=${encodeURIComponent(t)}`} className="inline-flex items-center min-h-[44px] px-3 border border-line hover:bg-bg">{t}</Link></li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function StatGroup({ a, g, bonus }: { a: Ability; g: (typeof STAT_GROUPS)[number]; bonus: number }) {
  return (
    <div className="break-inside-avoid mb-5">
      <h4 className="font-black border-b-2 border-navy pb-1">{g.label}</h4>
      <ul>
        {g.stats.map((n) => {
          const v = a.stats[n] + bonus;
          return (
            <li key={n} className="min-h-[40px] flex items-center justify-between gap-2 border-b border-line">
              <span>{n}</span>
              <span className={`num font-bold min-w-12 text-center px-2 py-0.5 ${statTone(v).cls}`}>{v}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function Detail({ params, searchParams }: { params: PageProps<"/player/[spid]">["params"]; searchParams: PageProps<"/player/[spid]">["searchParams"] }) {
  await connection();
  const { spid: raw } = await params;
  const lv = parseLv((await searchParams).lv);
  const spid = Number(raw);
  if (!Number.isInteger(spid) || spid <= 0) notFound();
  let found;
  try {
    found = await getPlayer(spid);
  } catch {
    return <p className="max-w-page mx-auto px-5 py-12">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  if (!found) notFound();
  const { player, cards, ranker, ability } = found;
  const headOvr = ability?.position ? ability.positionOvr[ability.position] : undefined;
  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-8 pb-14">
          <Link href="/player" className="text-white/75 underline underline-offset-4">&larr; 선수 찾기</Link>
          <div className="mt-5 flex gap-6 items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="w-32 h-32 bg-navy-2 object-cover object-top shrink-0" src={playerImageUrl(player.spid)} alt="" />
            <div>
              <h1 className="text-[30px] sm:text-[38px] font-black tracking-tight">
                {player.name} <ClassBadge name={player.className} img={player.classImg} className="text-lime text-[20px]" />
              </h1>
              {ability && (
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-white/85">
                  {ability.position && <span className={`pos ${posKind(ability.position)}`}>{ability.position}</span>}
                  {headOvr !== undefined && <span><span className="num text-2xl font-bold text-white">{headOvr + enhanceBonus(lv)}</span> OVR</span>}
                  {lv > 1 && <span className={`grade ${gradeClass(lv)}`}>{lv}강</span>}
                  <span>급여 <span className="num font-bold text-white">{ability.pay ?? "–"}</span></span>
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pb-16 -mt-6 relative space-y-6">
        {ability && <AbilitySection a={ability} spid={player.spid} lv={lv} />}
        <section className="panel p-5" aria-labelledby="ranker">
          <h2 id="ranker" className="panel-head text-lg">이 카드의 <Term name="랭커" /> 경기 기록</h2>
          {ranker.length === 0 ? (
            <p className="mt-2 text-muted">
              아직 모은 랭커 기록이 없어요. 전적 검색에 나온 카드만 조사해서 빠진 카드가 많아요.{" "}
              <Link href="/tier" className="font-bold text-lime-ink underline underline-offset-4">랭커가 쓴 다른 카드 보기</Link>
            </p>
          ) : (
            <>
              <p className="mt-1 text-[15px] text-muted">
                <Term name="공식경기" /> 상위 랭커가 이 카드를 그 자리에 썼을 때의 한 경기 평균이에요(NEXON Open API, 최근 최대 20경기).
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[34em] text-[15px] text-right">
                  <thead className="text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 text-left font-bold">자리</th>
                      <th scope="col" className="font-bold">경기</th>
                      <th scope="col" className="font-bold">골</th>
                      <th scope="col" className="font-bold">도움</th>
                      <th scope="col" className="font-bold"><Term name="유효슛" /></th>
                      <th scope="col" className="font-bold">패스 성공</th>
                      <th scope="col" className="font-bold">드리블 성공</th>
                      <th scope="col" className="font-bold">태클+차단</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {ranker.map((r) => (
                      <tr key={r.positionName} className="border-b border-line">
                        <th scope="row" className="py-2 text-left font-num font-bold">{r.positionName}</th>
                        <td>{r.matchCount}</td>
                        <td>{fmt(r.stats.goal)}</td>
                        <td>{fmt(r.stats.assist)}</td>
                        <td>{fmt(r.stats.effectiveShoot)}</td>
                        <td>{pct(rate(r.stats.passSuccess, r.stats.passTry))}</td>
                        <td>{pct(rate(r.stats.dribbleSuccess, r.stats.dribbleTry))}</td>
                        <td>{fmt(r.stats.tackle + r.stats.block)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
        <section className="panel p-5" aria-labelledby="cards">
          <h2 id="cards" className="panel-head text-lg">같은 선수의 다른 시즌 카드 <span className="num">{cards.length}</span>장</h2>
          <p className="mt-1 text-[15px] text-muted">최근에 나온 시즌부터, 스페셜 → 라이브 → 아이콘 순이에요.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cards.map((c) => (
              <li key={c.spid}>
                <Link
                  href={`/player/${c.spid}`}
                  aria-current={c.spid === player.spid ? "page" : undefined}
                  className={`inline-flex items-center min-h-[44px] px-3 border ${c.spid === player.spid ? "border-lime bg-navy text-white" : "border-line hover:bg-bg"}`}
                >
                  <ClassBadge name={c.className} img={c.classImg} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel p-5" aria-labelledby="next">
          <h2 id="next" className="panel-head text-lg">이 카드로 다음에 할 일</h2>
          <ul className="mt-3 grid sm:grid-cols-2 gap-3">
            <li>
              <Link href={`/squad?p=${player.spid}${lv > 1 ? `.${lv}` : ""}`} className="block h-full p-4 border border-line hover:bg-bg">
                <span className="font-bold">스쿼드에 넣기</span>
                <span className="block text-[15px] text-muted">4-2-3-1 첫 자리(ST)에 놓고 OVR·집중훈련 추천을 봐요.</span>
              </Link>
            </li>
            <li>
              <Link href="/enhance" className="block h-full p-4 border border-line hover:bg-bg">
                <span className="font-bold">육성 계산기</span>
                <span className="block text-[15px] text-muted">몇 강까지 올리면 BP가 얼마나 드는지 계산해요.</span>
              </Link>
            </li>
            <li>
              <Link href="/community" className="block h-full p-4 border border-line hover:bg-bg">
                <span className="font-bold">커뮤니티</span>
                <span className="block text-[15px] text-muted">다른 구단주가 올린 스쿼드와 후기를 봐요.</span>
              </Link>
            </li>
          </ul>
        </section>
        <p className="text-[15px] text-muted">
          {ability
            ? <>시세(<Term name="BP" />)는 아직 수집 전이라 나중에 채울게요.</>
            : <><Term name="OVR" />·능력치, <Term name="급여" />, <Term name="특성" />, 시세(<Term name="BP" />)는 수집 예정이에요. 넥슨 데이터센터에서 이 카드를 아직 모으지 않았어요.</>}
        </p>
      </div>
    </>
  );
}

export default function PlayerDetailPage(props: PageProps<"/player/[spid]">) {
  return (
    <main>
      <Suspense fallback={<p className="max-w-page mx-auto px-5 py-12">불러오는 중…</p>}>
        <Detail params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
