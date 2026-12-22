import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { PlayerCard } from "@/components/PlayerCard";
import { Term } from "@/components/Term";
import { playerImageUrl } from "@/lib/player/search";
import { listRankerStats, type TierRow } from "@/lib/tier/queries";
import { DEFAULT_LV, FULL_SAMPLE, GROUPS, isGroupKey, LEVELS, lvOf, ovrAt, rankRows, rate, SCORE, teamColorId, TIER_TOP, type GroupKey } from "@/lib/tier/tier";
import s from "./tier.module.css";

export const metadata = { title: "랭커 선수 티어 - 빌드업" };

const fmt = (v: number) => v.toFixed(2);
/** 한 화면에 보여 줄 줄 수. */
const LIMIT = 30;

/** PlayerCard(고른 강화의 OVR). 데이터센터에 OVR이 아직 없으면 얼굴 사진만. */
function Card({ p, lv, size, href }: { p: TierRow; lv: number; size?: "xs"; href?: string }) {
  const ovr = ovrAt(p.positionOvr, p.positionName, lv);
  if (ovr === null) {
    // eslint-disable-next-line @next/next/no-img-element
    const face = <img className="w-[10em] h-[10em] rounded-full bg-stand2 border-2 border-rule object-cover object-top" src={playerImageUrl(p.spid)} alt={href ? p.name : ""} loading="lazy" />;
    return href ? <Link href={href} className="pc block !h-auto">{face}</Link> : <span className="pc !h-auto" aria-hidden="true">{face}</span>;
  }
  return <PlayerCard spid={p.spid} name={p.name} pos={p.positionName} ovr={ovr} lv={lv} pay={p.pay} season={{ name: p.className, img: p.classImg }} size={size} href={href} decorative={!href} />;
}

async function TierTable({ searchParams }: { searchParams: PageProps<"/tier">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const group: GroupKey = isGroupKey(sp.pos) ? sp.pos : "fw";
  const tc = teamColorId(sp.tc);
  const lv = lvOf(sp.lv);
  // 기본 강화면 주소에서 뺀다
  const q = lv === DEFAULT_LV ? "" : `&lv=${lv}`;
  // 팀컬러 보기: ?view=team(아직 안 고름) 또는 ?tc=id(고름)
  const teamView = tc !== null || sp.view === "team";
  const tabs = (
    <nav aria-label="보기" className={s.tabs}>
      <Link href={`/tier?pos=${group}${q}`} aria-current={!teamView ? "page" : undefined}>포지션별 전체</Link>
      <Link href={`/tier?view=team&pos=${group}${q}`} aria-current={teamView ? "page" : undefined}>팀컬러 → 포지션</Link>
    </nav>
  );
  let data;
  try {
    data = await listRankerStats(group, tc);
  } catch {
    return <><div className="mt-5">{tabs}</div><p className="box p-5 mt-6">랭커 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p></>;
  }
  const score = SCORE[group];
  const rows = rankRows(data.rows, group).slice(0, LIMIT);
  const top = rows[0];
  // 시상대는 점수로 줄 세운 카드(표본 충분)만. 골키퍼는 점수가 없어 표만.
  const podium = score ? rows.filter((r) => !r.few).slice(0, 3) : [];
  const color = data.teamColors.find((c) => c.id === tc) ?? null;
  const base = (g: GroupKey) => (tc !== null ? `/tier?tc=${tc}&pos=${g}` : teamView ? `/tier?view=team&pos=${g}` : `/tier?pos=${g}`);
  const href = (g: GroupKey) => base(g) + q;
  const belong = data.teamColors.filter((c) => c.kind === "belong");
  const relation = data.teamColors.filter((c) => c.kind === "relation");
  const main = score ? score.label : "경기";
  return (
    <>
      <section className="box mt-5 p-4 sm:p-5">
        <p className="max-w-[48em]">
          <b>빌드업이 정한 비공식 티어</b>예요. 전적 검색에 나온 선수 <span className="num">{data.total.toLocaleString()}</span>명(자리 포함)만 조사해서, 여기 없는 선수도 랭커가 쓸 수 있어요.
        </p>
        <details className="mt-1 max-w-[48em]">
          <summary className="cursor-pointer font-semibold min-h-11 flex items-center">티어를 매기는 법</summary>
          <p className="text-mute">
            넥슨이 매긴 등급이 아니에요. 랭커가 그 선수를 쓴 최근 {FULL_SAMPLE}경기의 한 경기 평균 기록으로 줄을 세워,{" "}
            <b className="text-chalk">위에서 {TIER_TOP.S * 100}%</b> 안이면 S, <b className="text-chalk">{TIER_TOP.A * 100}%</b> 안이면 A, 그 아래는 B예요. {FULL_SAMPLE}경기를 못 채운 카드는 티어 없이 뒤에 둬요. 얼마나 많은 랭커가 쓰는지는 반영하지 못했어요.
          </p>
        </details>
      </section>
      <h2 id="t-h" className="mt-8 text-[19px] font-extrabold">{color ? `${color.name} 팀컬러 티어표` : teamView ? "팀컬러별 티어표" : "포지션별 티어표"}</h2>
      <div className="mt-3">{tabs}</div>
      {teamView && (
        data.teamColors.length === 0 ? (
          <p className="box mt-4 p-4 max-w-[48em] text-mute">
            선수별 팀컬러를 아직 모으는 중이에요. 다 모이면 여기서 팀컬러를 골라 그 팀컬러 선수만 줄 세워 볼 수 있어요.
            그동안은 <Link href={`/tier?pos=${group}`} className="text-chalk underline underline-offset-4">포지션별 전체</Link>를 봐 주세요.
          </p>
        ) : (
          <form action="/tier" className="mt-4 flex flex-wrap gap-2 max-w-full">
            <input type="hidden" name="pos" value={group} />
            {q && <input type="hidden" name="lv" value={lv} />}
            <label className="sr-only" htmlFor="tc">팀컬러</label>
            <span className="field min-w-0 max-w-full flex-1 sm:flex-none sm:min-w-[320px]">
              <select id="tc" name="tc" defaultValue={tc ?? ""} required className="min-h-11 w-full min-w-0 bg-transparent text-chalk outline-none">
                <option value="" disabled>팀컬러 고르기</option>
                {([["소속 팀컬러(클럽·국가)", belong], ["관계 팀컬러", relation]] as const).map(([label, list]) => list.length > 0 && (
                  <optgroup key={label} label={label}>
                    {list.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.cards}장)</option>)}
                  </optgroup>
                ))}
              </select>
            </span>
            <button className="btn pri">보기</button>
          </form>
        )
      )}
      <nav aria-label="포지션" className="mt-3.5 flex flex-wrap gap-2">
        {(Object.keys(GROUPS) as GroupKey[]).map((k) => (
          <Link key={k} href={href(k)} className="chip" aria-current={k === group ? "page" : undefined}>{GROUPS[k].label}</Link>
        ))}
      </nav>
      <nav aria-label="카드 강화" className="mt-2 flex flex-wrap gap-2">
        {LEVELS.map((n) => (
          <Link key={n} href={base(group) + (n === DEFAULT_LV ? "" : `&lv=${n}`)} className="chip" aria-current={n === lv ? "page" : undefined}>{n}강</Link>
        ))}
      </nav>

      {teamView && !color ? (
        data.teamColors.length > 0 && <p className="mt-5 text-mute">{tc !== null ? "이 팀컬러를 가진 랭커 카드가 없어요. 다른 팀컬러를 골라 주세요." : "팀컬러를 고르면 그 팀컬러 선수만 이 자리에서 줄 세워 보여 드려요."}</p>
      ) : top ? (
        <div className="mt-5">
          <p className="text-[17px] font-semibold">
            {score && top.score !== null
              ? <>{color ? `${color.name} ` : ""}{GROUPS[group].label} 1위는 <span className="text-amber">{top.name}</span>({top.positionName}). 랭커가 쓰면 한 경기에 {score.label} <span className="num">{fmt(top.score)}</span>개를 올렸어요.</>
              : <>골키퍼는 선방 기록이 Open API에 없어서 티어를 매기지 않았어요. 랭커가 쓴 기록이 있는 골키퍼만 보여 드려요.</>}
          </p>
          {podium.length > 0 && (
            <div className={s.podium}>
              {[podium[1], podium[0], podium[2]].map((p, i) => p ? (
                <div key={`${p.spid}-${p.positionName}`}>
                  <Card p={p} lv={lv} href={`/player/${p.spid}`} />
                  <div className={s.stand}>
                    <span className={s.rk}>{[2, 1, 3][i]}위</span>
                    <span className="block text-[15px] text-mute"><span className="sr-only">{score?.label} </span><span className="num text-chalk">{fmt(p.score ?? 0)}</span></span>
                  </div>
                </div>
              ) : <div key={i} />)}
            </div>
          )}
          <ol className={s.list}>
            <li className={s.head} aria-hidden="true">
              <span className="text-center">순위</span><span /><span>선수</span><span>티어</span>
              <span className="text-right">{main}</span><span className={`text-right ${s.hideM}`}>골</span><span className={`text-right ${s.hideM}`}>도움</span><span className={`text-right ${s.hideM}`}>패스 성공</span>
            </li>
            {rows.map((p, i) => {
              const pass = rate(p.stats.passSuccess, p.stats.passTry);
              const cells: [string, string, boolean][] = [
                [main, score && p.score !== null ? fmt(p.score) : String(p.matchCount), false],
                ["골", fmt(p.stats.goal), true],
                ["도움", fmt(p.stats.assist), true],
                ["패스 성공", pass === null ? "–" : `${pass}%`, true],
              ];
              return (
                <li key={`${p.spid}-${p.positionName}`} className={`${i === 0 && p.tier ? s.first : ""} ${p.few ? s.few : ""}`}>
                  <span className={s.rk} style={i === 0 && p.tier ? { color: "var(--amber)" } : undefined}>{i + 1}</span>
                  <Card p={p} lv={lv} size="xs" />
                  <div className="min-w-0">
                    <Link href={`/player/${p.spid}`} className="block min-h-11 hover:underline underline-offset-4">
                      <b className="block font-bold truncate">{p.name}</b>
                      <span className="flex flex-wrap items-center gap-x-2 text-[15px] text-mute">
                        <ClassBadge name={p.className} img={p.classImg} className="text-chalk" />
                        <span className={`pos ${group}`}>{p.positionName}</span>
                        <span>랭커 <span className="num">{p.matchCount}</span>경기 평균{p.few ? ", 표본이 적어 티어를 매기지 않았어요" : ""}</span>
                      </span>
                    </Link>
                    {/* 좁은 화면은 골·도움·패스 열을 숨기니 이름 아래에 한 줄로 */}
                    <p className="sm:hidden text-[15px] text-mute">
                      {cells.slice(1).map(([k, v]) => <span key={k} className="mr-3">{k} <span className="num text-chalk">{v}</span></span>)}
                    </p>
                    {!color && p.teamColors && (
                      <p className="mt-1 flex flex-wrap gap-x-3 text-[15px]">
                        <span className="sr-only">소속 팀컬러:</span>
                        {p.teamColors.filter((c) => c.kind === "belong").map((c) => (
                          <Link key={c.id} href={`/tier?tc=${c.id}&pos=${group}${q}`} className="inline-flex items-center min-h-11 text-mute underline underline-offset-4 hover:text-chalk">{c.name}</Link>
                        ))}
                      </p>
                    )}
                  </div>
                  {p.tier
                    ? <span className={`tier ${p.tier}`} aria-label={`${p.tier} 티어`}>{p.tier}</span>
                    : <span className="tier B" aria-label={p.few ? "표본이 적어 티어 없음" : "티어 없음"}>–</span>}
                  {cells.map(([k, v, hide]) => (
                    <span key={k} className={`${s.v} ${hide ? s.hideM : ""}`}><span className="sr-only">{k} </span>{v}</span>
                  ))}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[15px] text-mute">
            숫자는 모두 한 경기 평균이에요. 위에서 <span className="num">{LIMIT}</span>명까지 보여 드려요. 카드의 OVR은 <span className="num">{lv}</span>강 기준이에요.
          </p>
          <p className="mt-1 text-[15px] text-mute">
            출처는 NEXON Open API의 <Term name="공식경기" /> 상위 1만 명 <Term name="랭커" /> 통계예요.
            {data.createDate && <> 넥슨 집계 시각 <span className="num">{data.createDate.slice(0, 16).replace("T", " ")}</span>.</>}
          </p>
        </div>
      ) : (
        <p className="mt-5 text-mute">{color ? `${color.name} 팀컬러 ${GROUPS[group].label} 중 랭커가 쓴 카드가 없어요.` : "아직 모은 랭커 기록이 없어요."}</p>
      )}

      <section className="box mt-10 p-5" aria-labelledby="t-todo">
        <h2 id="t-todo" className="text-[19px] font-extrabold">아직 준비 중인 것</h2>
        <p className="mt-2 max-w-[48em] text-mute">
          &quot;랭커 100명 중 몇 명이 쓰는지&quot;, <Term name="강화" /> 단계 분포, <Term name="포메이션" /> 사용률, 두 선수 능력치 비교는 아직 보여 드리지 못해요.
          NEXON Open API에는 이 값이 없어서, 근거 없는 숫자를 넣지 않았어요.
        </p>
      </section>
    </>
  );
}

export default function TierPage(props: PageProps<"/tier">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-8 pb-16">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">랭커 선수 티어</h1>
      <p className="mt-1.5 text-mute max-w-[40em]">랭커가 자리마다 쓴 선수가 경기에서 어땠는지, 한 경기 평균 기록으로 줄 세웠어요.</p>
      <Suspense fallback={<p className="mt-5 text-mute">불러오는 중…</p>}>
        <TierTable searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
