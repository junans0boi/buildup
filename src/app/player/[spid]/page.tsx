import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare, CompareTray } from "@/components/CompareBasket";
import { Term } from "@/components/Term";
import { enhanceBonus, gbClass, MAX_LV, ovrByLevel, parseLv, positionOvrAt, posKind, STAT_GROUPS, STAT_TONES, statTone } from "@/lib/player/ability";
import { getPlayer, type Ability } from "@/lib/player/queries";
import { classAbbr } from "@/lib/player/season";
import { rate } from "@/lib/tier/tier";
import s from "../player.module.css";
import { CardPrice } from "./CardPrice";
import { Shot } from "./Shot";

const fmt = (v: number) => v.toFixed(2);
const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

const when = (d: Date) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(d);

// 강화 단계 버튼 테두리 금속색(목업 ENC, PlayerCard metalOf와 같은 구간)

function AbilitySection({ a, lv }: { a: Ability; lv: number }) {
  const bonus = enhanceBonus(lv);
  const ovrs = positionOvrAt(a.positionOvr, lv);
  const best = ovrs[0]?.ovr;
  const byLv = ovrByLevel(a.position ? a.positionOvr[a.position] : undefined);
  const isGk = a.position === "GK";
  const gkGroup = STAT_GROUPS[STAT_GROUPS.length - 1];
  // 필드 선수는 GK 능력치를 접어 둔다(개편 전과 같음)
  const groups = isGk ? STAT_GROUPS : STAT_GROUPS.slice(0, -1);
  return (
    <>
      <div className={`${s.sec} pt-5 border-t border-rule`}>
        <h2 id="posovr">포지션별 <Term name="OVR" /> <span className="mute text-[15px] font-medium">{lv}강</span></h2>
        <p className="mute text-[15px]">넥슨 데이터센터가 계산한 값이에요. 대표 포지션은 {a.position ?? "–"}이에요. 노란 밑줄이 가장 높은 포지션이에요.</p>
      </div>
      <ul className={s.posovr} aria-labelledby="posovr">
        {ovrs.map((o) => (
          <li key={o.position} className={o.ovr === best ? s.best : undefined}>
            <span style={{ color: `var(--${posKind(o.position)})` }}>{o.position}</span>
            <b className={statTone(o.ovr).cls}>{o.ovr}</b>
          </li>
        ))}
      </ul>
      <div className={`${s.sec} pt-5`}>
        <h2>세부 능력치 34개 <span className="mute text-[15px] font-medium">{lv}강</span></h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[15px]" aria-label="색 구간">
          {STAT_TONES.map((t) => <li key={t.label} className={`num ${t.cls}`}><span aria-hidden>■ </span>{t.label}</li>)}
        </ul>
      </div>
      <div className={`${s.stats} !pt-0`}>
        {groups.map((g) => {
          const vals = g.stats.map((n) => a.stats[n] + bonus);
          const avg = Math.round(vals.reduce((x, y) => x + y, 0) / vals.length);
          return (
            <div key={g.label} className={s.grp}>
              <h3>{g.label}<span className={`num ${statTone(avg).cls}`} aria-label={`평균 ${avg}`}>{avg}</span></h3>
              <dl>
                {g.stats.map((n, i) => (
                  <div key={n} className={s.st}><dt className="mute">{n}</dt><dd className={`${s.v} ${statTone(vals[i]).cls}`}>{vals[i]}</dd></div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
      {!isGk && (
        <details className={s.sec}>
          <summary className="min-h-[44px] flex items-center cursor-pointer font-bold mute">골키퍼 능력치 5개 보기 (필드 선수는 신경 쓰지 않아도 돼요)</summary>
          <dl className="max-w-sm">
            {gkGroup.stats.map((n) => (
              <div key={n} className={s.st}><dt className="mute">{n}</dt><dd className={`${s.v} ${statTone(a.stats[n] + bonus).cls}`}>{a.stats[n] + bonus}</dd></div>
            ))}
          </dl>
        </details>
      )}
      <section className={s.sec} aria-labelledby="traits">
        <h2 id="traits"><Term name="특성" /> {a.traits.length}개 <span className="mute text-[15px] font-medium">경기에서 자동으로 나오는 버릇이에요</span></h2>
        {a.traits.length === 0 ? (
          <p className="mute">이 카드에는 기본 특성이 없어요.</p>
        ) : (
          <ul className={s.traits}>
            {a.traits.map((t) => (
              <li key={t}><Link href={`/player?trait=${encodeURIComponent(t)}`} className={s.trait}><i aria-hidden />{t}</Link></li>
            ))}
          </ul>
        )}
      </section>
      {byLv.length > 0 && (
        <details className={s.sec}>
          <summary className="min-h-[44px] flex items-center cursor-pointer font-bold">강화별 {a.position} OVR 표 (1~13강)</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[36em] text-center num text-[15px]">
              <thead><tr className="border-b border-rule mute">{byLv.map((r) => <th key={r.lv} scope="col" className="py-2">{r.lv}강</th>)}</tr></thead>
              <tbody><tr>{byLv.map((r) => <td key={r.lv} className={`py-2 font-bold ${r.lv === lv ? "bg-amber text-night" : ""}`}>{r.ovr}</td>)}</tr></tbody>
            </table>
          </div>
        </details>
      )}
      <p className={`${s.sec} mute text-[15px]`}>
        출처: 넥슨 FC온라인 데이터센터, {when(a.collectedAt)} 수집. 1강·<Term name="팀컬러" /> 없음 기준 값에 고른 <Term name="강화" /> 단계만큼 더했어요.
      </p>
    </>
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
    return <p className="box p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  if (!found) notFound();
  const { player, cards, ranker, ability: a } = found;
  const headOvr = a?.position ? a.positionOvr[a.position] : undefined;
  const ovr = headOvr === undefined ? undefined : headOvr + enhanceBonus(lv);
  return (
    <div className="space-y-6">
      <article className={`box ${s.detail}`} aria-labelledby="p-name">
        <div className={s.dtop}>
          <div className={s.shot}><Shot spid={player.spid} alt={`${player.name} ${classAbbr(player.className)} 카드 사진`} /></div>
          <div className="min-w-0">
            {a && ovr !== undefined && a.position && (
              <div className="flex items-end gap-3.5">
                <div className={`${s.big} ${statTone(ovr).cls}`}>{ovr}</div>
                <div className="pb-1.5"><span className={`pos ${posKind(a.position)}`}>{a.position}</span>{lv > 1 && <span className={`grade gb ${gbClass(lv)} ml-1.5`}>{lv}강</span>}<div className="mute text-[14px] mt-1">주 포지션 OVR, {lv}강</div></div>
              </div>
            )}
            <h1 id="p-name"><ClassBadge name={player.className} img={player.classImg} />{player.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3"><AddToCompare spid={player.spid} lv={lv} /><CompareTray className="text-[15px] mute" /></div>
            <div className={s.meta}>
              <span>{player.className ?? "시즌 모름"}</span>
              {a && (
                <>
                  <span><Term name="급여" /> <b>{a.pay ?? "–"}</b></span>
                  <CardPrice spid={player.spid} lv={lv} />
                  <span>키·몸무게 {a.height ?? "–"}cm {a.weight ?? "–"}kg</span>
                  <span>주발 {a.foot === "L" ? "왼발" : a.foot === "R" ? "오른발" : "–"}</span>
                  <span>양발 수준(1~5) <b>L{a.footLeft ?? "–"} / R{a.footRight ?? "–"}</b></span>
                </>
              )}
            </div>
            {a && (
              <>
                <p className="mt-3.5 font-bold"><Term name="강화" /> 단계 <span className="mute text-[14px] font-medium">누르면 아래 숫자가 바뀌어요</span></p>
                <nav aria-label="강화 단계" className={s.ens}>
                  {Array.from({ length: MAX_LV }, (_, i) => i + 1).map((n) => (
                    <Link key={n} href={n === 1 ? `/player/${spid}` : `/player/${spid}?lv=${n}`} scroll={false} aria-current={n === lv ? "page" : undefined}
                      className={`${s.en} gb ${gbClass(n)}`}>
                      {n}강
                    </Link>
                  ))}
                </nav>
                <p className="mt-2 mute text-[15px]">
                  {lv === 1 ? "1강은 강화하지 않은 기본 카드예요." : `${lv}강은 1강보다 모든 능력치와 OVR이 +${enhanceBonus(lv)} 높아요.`} 보정 값은 넥슨 강화 공지(26.4 기준)의 누적 OVR이에요.
                </p>
              </>
            )}
          </div>
        </div>
        {a ? (
          <AbilitySection a={a} lv={lv} />
        ) : (
          <p className={`${s.sec} pt-5 mute`}>
            <Term name="OVR" />·능력치, <Term name="급여" />, <Term name="특성" />은 수집 예정이에요. 넥슨 데이터센터에서 이 카드를 아직 모으지 않았어요.
          </p>
        )}
      </article>

      <section className={`box ${s.panel}`} aria-labelledby="ranker">
        <h2 id="ranker">이 카드의 <Term name="랭커" /> 경기 기록</h2>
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
      </section>

      <section className={`box ${s.panel}`} aria-labelledby="cards">
        <h2 id="cards">같은 선수의 다른 시즌 카드 <span className="num">{cards.length}</span>장</h2>
        <p className="mt-1 mute">최근에 나온 시즌부터, 스페셜 → 라이브 → 아이콘 순이에요.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {cards.map((c) => (
            <li key={c.spid}>
              <Link href={`/player/${c.spid}`} aria-current={c.spid === player.spid ? "page" : undefined} className="chip">
                <ClassBadge name={c.className} img={c.classImg} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`box ${s.panel}`} aria-labelledby="next">
        <h2 id="next">이 카드로 다음에 할 일</h2>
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
      </section>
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
