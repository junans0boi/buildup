import { Suspense } from "react";
import Link from "next/link";
import { LinkPending } from "@/components/LinkPending";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare, CompareTray } from "@/components/CompareBasket";
import { Term } from "@/components/Term";
import { TraitIcon } from "@/components/TraitIcon";
import { gbClass, MAX_LV, parseLv, POSITIONS, posKind, STAT_GROUPS, STAT_TONES, statTone } from "@/lib/player/ability";
import { colorsOf, detailHref, MAX_ADAPT, noColors, parseTab, settingOf, slotOvr, type DetailTab, type SlotColors } from "@/lib/player/compare";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import { breakdown, flatBonus, realStats, statBreakdown, type ColorRow, type Setting } from "@/lib/teamcolor/real";
import { cheaperBetter, getPlayer, type Ability } from "@/lib/player/queries";
import { playerImageUrl } from "@/lib/player/search";
import { OVR_WEIGHTS, type OvrPosition, type StatName } from "@/lib/ovr";
import type { Position } from "@/lib/player/ability";
import { classAbbr } from "@/lib/player/season";
import { rate } from "@/lib/tier/tier";
import s from "../player.module.css";
import { AbilityControls } from "./AbilityControls";
import { CardPrice } from "./CardPrice";
import { Shot } from "./Shot";
import { PosTab, type PosCell } from "./PosTab";

const fmt = (v: number) => v.toFixed(2);
const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

const when = (d: Date) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(d);

const signed = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "");

/** 능력치 한 줄: 이름 …… 값 +N(1강·팀컬러 없음보다 오른 만큼). w는 포지션 탭의 가중치(%). */
function StatRow({ n, v, base, set, w }: { n: StatName; v: number; base: number; set: Setting; w?: number }) {
  return (
    <div className={s.st}>
      <dt className="mute">{n}{w !== undefined && <small className="num"> {w}%</small>}</dt>
      <dd><b className={`${s.v} ${statTone(v).cls}`} title={statBreakdown(base, n, set)}>{v}</b>{v !== base && <small className={v > base ? s.plus : "down"}>{signed(v - base)}</small>}</dd>
    </div>
  );
}


async function TabBody({ tab, spid, a, lv, adapt, tc, rows }: { tab: DetailTab; spid: number; a: Ability; lv: number; adapt: number; tc: SlotColors; rows: Map<number, ColorRow> }) {
  const set = settingOf({ lv, adapt, tc }, rows);
  const real = realStats(a.stats, set) as Record<StatName, number>;
  const pos = a.position && a.positionOvr[a.position] !== undefined ? (a.position as Position) : null;
  const mainOvr = pos ? slotOvr(a.stats, a.positionOvr, pos, set) : null;

  if (tab === "pos") {
    const ovrs = POSITIONS.filter((p) => typeof a.positionOvr[p] === "number")
      .map((p) => ({ position: p, base: a.positionOvr[p], ovr: slotOvr(a.stats, a.positionOvr, p, set) ?? a.positionOvr[p] + flatBonus(set) }))
      .sort((x, y) => y.ovr - x.ovr);
    const best = ovrs[0]?.ovr;
    const positions = ovrs.filter((o) => Object.hasOwn(OVR_WEIGHTS, o.position)).map((o) => {
      const ws = Object.entries(OVR_WEIGHTS[o.position as OvrPosition]).sort((x, y) => y[1] - x[1]) as [StatName, number][];
      return { pos: o.position, ovr: o.ovr, body: <div className={s.stats}><dl className={s.wide}>{ws.map(([n, w]) => <StatRow key={n} n={n} v={real[n]} base={a.stats[n]} set={set} w={w} />)}</dl></div> };
    });
    const cells: PosCell[] = ovrs.map((o) => ({ pos: o.position, ovr: o.ovr, up: signed(o.ovr - o.base), title: breakdown(o.base, set), cls: statTone(o.ovr).cls, kind: posKind(o.position), best: o.ovr === best }));
    return <PosTab cells={cells} positions={positions} />;
  }

  if (tab === "pay") {
    if (a.pay === null || !pos || mainOvr === null) return <p className="mute">이 카드는 급여나 대표 포지션 값이 없어요.</p>;
    const bonus = flatBonus({ lv, adapt, effects: [] });
    let better: Awaited<ReturnType<typeof cheaperBetter>> = [];
    try {
      better = await cheaperBetter(spid, pos, a.pay, a.positionOvr[pos]);
    } catch {
      // 목록을 못 읽어도 급여 값은 보여 준다
    }
    return (
      <div className="grid gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <div><dt className="mute text-[14px]"><Term name="급여" /></dt><dd className="num text-[28px] font-extrabold">{a.pay}</dd></div>
          <div><dt className="mute text-[14px]">급여 1당 {pos} OVR</dt><dd className="num text-[28px] font-extrabold">{(mainOvr / a.pay).toFixed(1)}</dd></div>
        </dl>
        <div>
          <h3 className="font-bold">급여 {a.pay} 이하인데 {pos} OVR이 더 높은 카드 <span className="mute text-[14px] font-medium">팀컬러 빼고 같은 {lv}강·적응도 {adapt} 기준</span></h3>
          {better.length === 0 ? <p className="mute mt-1">없어요. 이 급여에서는 가장 높은 편이에요.</p> : (
            <ul className={`${s.results} mt-2`}>
              {better.map((c) => (
                <li key={c.spid}>
                  <Link href={detailHref(c.spid, lv, adapt, noColors(), "pay")} className={s.res}>
                    <span className={s.face}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={playerImageUrl(c.spid)} alt="" loading="lazy" />
                    </span>
                    <span className="min-w-0"><span className={s.t}><ClassBadge name={c.className} img={c.classImg} />{c.name}</span><span className={s.sub}>급여 {c.pay}</span></span>
                    <span className={`${s.o} ${statTone(c.ovr + bonus).cls}`}>{c.ovr + bonus}<small style={{ color: `var(--${posKind(pos)})` }}>{pos}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (tab === "enh") {
    if (!pos) return <p className="mute">이 카드는 대표 포지션 값이 없어요.</p>;
    const byLv = Array.from({ length: MAX_LV }, (_, i) => ({ lv: i + 1, ovr: slotOvr(a.stats, a.positionOvr, pos, settingOf({ lv: i + 1, adapt, tc }, rows)) }));
    return (
      <div className="grid gap-3">
        <h3 className="font-bold"><Term name="강화" />별 {pos} OVR <span className="mute text-[14px] font-medium">적응도 {adapt}{set.effects.length ? "·고른 팀컬러" : ""} 그대로</span></h3>
        <table className="w-full text-center num text-[15px]">
          <thead><tr className="border-b border-rule mute"><th scope="col" className="py-1.5">강화</th><th scope="col" className="py-1.5">{pos} OVR</th></tr></thead>
          <tbody>{byLv.map((r) => (
            <tr key={r.lv} className={`border-b border-rule/50 ${r.lv === lv ? "outline outline-2 outline-amber -outline-offset-2" : ""}`}>
              <th scope="row" className="py-1.5 font-medium"><span className={`grade gb ${gbClass(r.lv)}`}>{r.lv}강</span></th>
              <td className={`py-1.5 font-bold ${r.ovr !== null ? statTone(r.ovr).cls : ""}`}>{r.ovr ?? "–"}</td>
            </tr>
          ))}</tbody>
        </table>
        <p><Link href="/enhance" className={s.link}>강화 계산기에서 몇 강까지 BP가 얼마나 드는지 보기</Link></p>
      </div>
    );
  }

  const isGk = a.position === "GK";
  const gkGroup = STAT_GROUPS[STAT_GROUPS.length - 1];
  // 필드 선수는 GK 능력치를 접어 둔다(개편 전과 같음)
  const groups = isGk ? STAT_GROUPS : STAT_GROUPS.slice(0, -1);
  return (
    <>
      {a.traits.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[14px]"><span className="mute"><Term name="특성" /></span>
          {a.traits.map((t) => <Link key={t} href={`/player?trait=${encodeURIComponent(t)}`} className={s.trait} title={`${t} 특성이 있는 선수 찾기`}><TraitIcon name={t} px={26} tile={false} /><span>{t}</span></Link>)}
        </div>
      )}
      <div className={s.stats}>
        {groups.map((g) => {
          const avg = Math.round(g.stats.reduce((x, n) => x + real[n], 0) / g.stats.length);
          return (
            <div key={g.label} className={s.grp}>
              <h3>{g.label}<span className={`num ${statTone(avg).cls}`} aria-label={`평균 ${avg}`}>{avg}</span></h3>
              <dl>{g.stats.map((n) => <StatRow key={n} n={n} v={real[n]} base={a.stats[n]} set={set} />)}</dl>
            </div>
          );
        })}
        {!isGk && (
          <details className={s.grp}>
            <summary className="min-h-[44px] flex items-center cursor-pointer font-bold mute">골키퍼 능력치 5개</summary>
            <dl>{gkGroup.stats.map((n) => <StatRow key={n} n={n} v={real[n]} base={a.stats[n]} set={set} />)}</dl>
          </details>
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-label="색 구간">
        {STAT_TONES.map((t) => <li key={t.label} className={`num ${t.cls}`}><span aria-hidden>■ </span>{t.label}</li>)}
        <li className={s.plus}>+N 1강·팀컬러 없음보다 오른 만큼(숫자에 마우스를 올리면 내역)</li>
      </ul>
    </>
  );
}

async function Detail({ params, searchParams }: { params: PageProps<"/player/[spid]">["params"]; searchParams: PageProps<"/player/[spid]">["searchParams"] }) {
  await connection();
  const { spid: raw } = await params;
  const q = await searchParams;
  const lv = parseLv(q.lv);
  const adaptRaw = Number(Array.isArray(q.a) ? q.a[0] : q.a);
  const adapt = Number.isInteger(adaptRaw) && adaptRaw >= 1 && adaptRaw <= MAX_ADAPT ? adaptRaw : 1;
  const tc = colorsOf(Array.isArray(q.t) ? q.t[0] : q.t);
  const tab = parseTab(q.tab);
  const spid = Number(raw);
  if (!Number.isInteger(spid) || spid <= 0) notFound();
  let found;
  let rows: Map<number, ColorRow> = new Map();
  try {
    found = await getPlayer(spid);
    if (found?.ability) rows = await colorRows(colorIdsOf([found]));
  } catch {
    return <p className="box p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  if (!found) notFound();
  const { player, cards, ranker, ability: a } = found;
  const own = (found.teamColors ?? []).flatMap((t) => rows.get(t.id) ?? []);
  const enhanceRows = [...rows.values()].filter((r) => r.category === "enhance" && r.minGrade !== null);
  const set = settingOf({ lv, adapt, tc }, rows);
  const ovr = a?.position && a.positionOvr[a.position] !== undefined ? slotOvr(a.stats, a.positionOvr, a.position as Position, set) ?? undefined : undefined;
  return (
    <div className="space-y-6">
      <article className={`box ${s.detail} ${s.tones}`} aria-labelledby="p-name">
        <div className={s.dtop}>
          <div className={s.shot}><Shot spid={player.spid} alt={`${player.name} ${classAbbr(player.className)} 카드 사진`} /></div>
          <div className="min-w-0 grid gap-2.5 content-start">
            {a && ovr !== undefined && a.position && (
              <div className="flex items-end gap-3.5">
                <div className={`${s.big} ${statTone(ovr).cls}`}>{ovr}</div>
                <div className="pb-1.5"><span className={`pos ${posKind(a.position)}`}>{a.position}</span><span className={`grade gb ${gbClass(lv)} ml-1.5`}>{lv}강</span>{a.pay !== null && <span className="ml-1.5 inline-flex items-center rounded border border-line px-1.5 text-[13px] font-bold">급여 <span className="num ml-1">{a.pay}</span></span>}<div className="mute text-[14px] mt-1">주 포지션 <Term name="OVR" />, {lv}강·적응도 {adapt}{set.effects.length ? "·팀컬러" : ""}</div></div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <h1 id="p-name"><ClassBadge name={player.className} img={player.classImg} />{player.name}</h1>
              {a && <span className={s.meta}><CardPrice spid={player.spid} lv={lv} /></span>}
            </div>
            {a && (
              <div className={s.meta}>
                <span>키·몸무게 <b>{a.height ?? "–"}</b>cm <b>{a.weight ?? "–"}</b>kg</span>
                <span>양발 <b>L{a.footLeft ?? "–"} / R{a.footRight ?? "–"}</b>{a.foot && <> (주발 {a.foot === "L" ? "왼발" : "오른발"})</>}</span>
              </div>
            )}
            {a && <AbilityControls spid={spid} lv={lv} adapt={adapt} tc={tc} own={own} enhance={enhanceRows} tab={tab} />}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
              <AddToCompare spid={player.spid} lv={lv} className="btn ghost min-h-[36px] text-[14px]" /><CompareTray className="mute" />
            </div>
          </div>
        </div>
        {a ? (
          <>
            <div className={`${s.sec} pt-4 border-t border-rule`}>
              {/* 사용자 스케치: 탭 없이 능력치·포지션·강화를 한 화면에 이어서 */}
              <div className="pb-6"><TabBody tab="ability" spid={spid} a={a} lv={lv} adapt={adapt} tc={tc} rows={rows} /></div>
              <div className="pb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] items-start">
                <div className="min-w-0"><TabBody tab="pos" spid={spid} a={a} lv={lv} adapt={adapt} tc={tc} rows={rows} /></div>
                <div className="min-w-0"><TabBody tab="enh" spid={spid} a={a} lv={lv} adapt={adapt} tc={tc} rows={rows} /></div>
              </div>
            </div>
            <p className={`${s.sec} mute text-[14px]`}>
              출처: 넥슨 FC온라인 데이터센터, {when(a.collectedAt)} 수집. 데이터센터와 같은 방식(1강 값 + 강화·적응도·<Term name="팀컬러" /> 보너스, 포지션 가중치)으로 계산했어요.
            </p>
          </>
        ) : (
          <p className={`${s.sec} pt-5 mute`}>
            <Term name="OVR" />·능력치, <Term name="급여" />, <Term name="특성" />은 수집 예정이에요. 넥슨 데이터센터에서 이 카드를 아직 모으지 않았어요.
          </p>
        )}
      </article>

      <details className={`box ${s.panel}`}>
        <summary className="min-h-[44px] flex items-center cursor-pointer"><h2 className="text-[19px] font-extrabold">이 카드의 <Term name="랭커" /> 경기 기록 <span className="mute text-[15px] font-medium num">{ranker.length}자리</span></h2></summary>
        {ranker.length === 0 ? (
          <p className="mt-2 mute">
            아직 모은 랭커 기록이 없어요. 전적 검색에 나온 카드만 조사해서 빠진 카드가 많아요.{" "}
            <Link href="/tier" className={s.link}>랭커가 쓴 다른 카드 보기</Link>
          </p>
        ) : (
          <>
            <p className="mt-1 mute">
              <Term name="공식경기" /> 상위 랭커가 이 카드를 그 자리에 썼을 때의 한 경기 평균이에요(NEXON Open API, 최근 최대 20경기).
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[34em] text-[15px] text-right">
                <thead className="mute">
                  <tr className="border-b border-rule">
                    <th scope="col" className="py-2 text-left">자리</th>
                    <th scope="col">경기</th>
                    <th scope="col">골</th>
                    <th scope="col">도움</th>
                    <th scope="col"><Term name="유효슛" /></th>
                    <th scope="col">패스 성공</th>
                    <th scope="col">드리블 성공</th>
                    <th scope="col">태클+차단</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {ranker.map((r) => (
                    <tr key={r.positionName} className="border-b border-rule">
                      <th scope="row" className="py-2 text-left font-bold">{r.positionName}</th>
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
      </details>

      <details className={`box ${s.panel}`}>
        <summary className="min-h-[44px] flex items-center cursor-pointer"><h2 className="text-[19px] font-extrabold">같은 선수의 다른 시즌 카드 <span className="num">{cards.length}</span>장</h2></summary>
        <p className="mt-1 mute">최근에 나온 시즌부터, 스페셜 → 라이브 → 아이콘 순이에요.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {cards.map((c) => (
            <li key={c.spid}>
              <Link href={`/player/${c.spid}`} aria-current={c.spid === player.spid ? "page" : undefined} className="chip">
                <ClassBadge name={c.className} img={c.classImg} />
                <LinkPending />
              </Link>
            </li>
          ))}
        </ul>
      </details>

      <details className={`box ${s.panel}`}>
        <summary className="min-h-[44px] flex items-center cursor-pointer"><h2 className="text-[19px] font-extrabold">이 카드로 다음에 할 일</h2></summary>
        <ul className="mt-3 grid sm:grid-cols-3 gap-3">
          <li>
            <Link href={`/squad?p=${player.spid}${lv > 1 ? `.${lv}` : ""}`} className={s.cell}>
              <span className="font-bold">스쿼드에 넣기</span>
              <span className="block text-[15px] mute">4-2-3-1 첫 자리(ST)에 놓고 OVR·집중훈련 추천을 봐요.</span>
            </Link>
          </li>
          <li>
            <Link href="/enhance" className={s.cell}>
              <span className="font-bold">육성 계산기</span>
              <span className="block text-[15px] mute">몇 강까지 올리면 BP가 얼마나 드는지 계산해요.</span>
            </Link>
          </li>
          <li>
            <Link href="/community" className={s.cell}>
              <span className="font-bold">커뮤니티</span>
              <span className="block text-[15px] mute">다른 구단주가 올린 스쿼드와 후기를 봐요.</span>
            </Link>
          </li>
        </ul>
      </details>
    </div>
  );
}

export default function PlayerDetailPage(props: PageProps<"/player/[spid]">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-6 pb-16">
      <Link href="/player" className="inline-flex items-center min-h-[44px] mb-2 mute underline underline-offset-4 hover:text-chalk">&larr; 선수 찾기</Link>
      <Suspense fallback={<p className="mute">불러오는 중…</p>}>
        <Detail params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
