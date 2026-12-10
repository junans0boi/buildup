import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { Term } from "@/components/Term";
import { enhanceBonus, gradeClass, MAX_LV, positionOvrAt, posKind } from "@/lib/player/ability";
import { searchPlayers } from "@/lib/player/queries";
import { parseSearchParams, playerImageUrl } from "@/lib/player/search";
import { positionTraits, squadCards, type SquadCard } from "@/lib/squad/queries";
import { communityHref, DEFAULT_FORMATION, FORMATIONS, nexonPositions, parseSquad, PAY_CAP, playersParam, squadHref, withFormation, withSlot, type Slot, type Squad } from "@/lib/squad/squad";
import { bestTraining, trainingReason } from "@/lib/squad/training";

export const metadata = { title: "스쿼드메이커 - 빌드업" };

type Sp = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const link = "font-bold text-lime-ink underline underline-offset-4";

/** 추천 근거 수준. 공식 = 넥슨 값·공지, 집계 = 우리가 모은 데이터를 센 값, 비공식 = 공식 확인 전, 데이터 없음 = 아직 못 모음. */
const BASIS = { 공식: "bg-navy text-white", 집계: "bg-[#D6F1FB] text-navy", 비공식: "bg-[#FFF2CC] text-ink", "데이터 없음": "bg-[#EEF1F5] text-muted" } as const;
function Basis({ kind }: { kind: keyof typeof BASIS }) {
  return <span className={`ml-2 align-middle text-[13px] font-bold px-1.5 py-0.5 ${BASIS[kind]}`}>{kind}</span>;
}

/** 그 자리 OVR(강화 반영). 넥슨이 계산한 1강 포지션 OVR에 강화 보정을 더한다. */
const slotOvr = (c: SquadCard, slot: Slot, lv: number) => {
  const v = c.ability?.positionOvr[slot.pos];
  return v === undefined ? null : v + enhanceBonus(lv);
};

function Pitch({ sq, cards, sel }: { sq: Squad; cards: Map<number, SquadCard>; sel: number }) {
  return (
    <div className="pitch relative mt-4 h-[600px] max-sm:h-[520px]">
      {FORMATIONS[sq.formation].map((slot, i) => {
        const p = sq.players[i];
        const c = p ? cards.get(p.spid) : undefined;
        const ovr = c && p ? slotOvr(c, slot, p.lv) : null;
        return (
          <Link key={i} href={`${squadHref(sq, { s: i })}#slot-panel`} aria-current={i === sel ? "true" : undefined}
            aria-label={`${slot.pos} ${c ? c.name : "빈 자리"}`}
            className={`slot absolute -translate-x-1/2 w-[76px] ${i === sel ? "is-active" : ""}`} style={{ top: `${slot.y}%`, left: `${slot.x}%` }}>
            <span className="face">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c ? <img src={playerImageUrl(c.spid)} alt="" loading="lazy" /> : "+"}
            </span>
            <span className="text-center leading-tight">
              {slot.pos}{ovr !== null && <span className="num"> {ovr}</span>}
              {c && <span className="block truncate max-w-[76px] font-medium">{c.name}</span>}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

async function Totals({ sq, cards }: { sq: Squad; cards: Map<number, SquadCard> }) {
  const placed = sq.players.flatMap((p) => (p && cards.get(p.spid) ? [cards.get(p.spid)!] : []));
  const known = placed.filter((c) => c.ability?.pay != null);
  const pay = known.reduce((s, c) => s + c.ability!.pay!, 0);
  const community = communityHref(sq);
  return (
    <dl className="panel px-6 divide-y divide-line">
      <div className="py-5 grid sm:grid-cols-[150px_1fr] gap-x-6 gap-y-1">
        <dt className="font-bold"><Term name="급여" /> 합계</dt>
        <dd>
          <p className="num text-xl font-bold">{pay} <span className="text-base font-semibold text-muted">/ 한도 {PAY_CAP}</span><Basis kind="비공식" /></p>
          <span className="bar block mt-1 max-w-sm"><i style={{ width: `${Math.min(100, (pay / PAY_CAP) * 100)}%` }} /></span>
          <p className="mt-1 text-[15px] text-muted">
            선발 {placed.length}명 중 급여를 아는 {known.length}명의 합이에요. 후보 선수는 넣지 않았어요.
            {pay > PAY_CAP ? " 한도를 넘었어요." : placed.length < 11 && ` 빈 자리 ${11 - placed.length}곳에 평균 ${Math.floor((PAY_CAP - pay) / (11 - placed.length))}씩 쓸 수 있어요.`}
            {" "}한도 {PAY_CAP}은 다른 스쿼드메이커들이 쓰는 값이고, 넥슨 공식 문서로는 확인하지 못했어요.
          </p>
        </dd>
      </div>
      <div className="py-5 grid sm:grid-cols-[150px_1fr] gap-x-6 gap-y-1">
        <dt className="font-bold"><Term name="구단가치" /></dt>
        <dd><p className="text-xl font-bold text-muted">시세 수집 전<Basis kind="데이터 없음" /></p></dd>
      </div>
      <div className="py-5 grid sm:grid-cols-[150px_1fr] gap-x-6 gap-y-1">
        <dt className="font-bold">공유</dt>
        <dd className="text-[15px]">
          <p>지금 주소에 포메이션, 선수, 강화가 모두 들어 있어요. 주소를 그대로 보내면 같은 스쿼드가 열려요.</p>
          {community && <p className="mt-1"><Link href={community} className={link}>커뮤니티에 공유</Link> <span className="text-muted">(강화 단계는 커뮤니티 글에 담기지 않아요)</span></p>}
        </dd>
      </div>
    </dl>
  );
}

async function SearchPanel({ sq, i, q }: { sq: Squad; i: number; q: string }) {
  const slot = FORMATIONS[sq.formation][i];
  const found = q ? await searchPlayers({ ...parseSearchParams({}), q }) : null;
  return (
    <div>
      <h2 className="text-2xl font-extrabold"><span className={`pos ${posKind(slot.pos)} mr-2 align-middle`}>{slot.pos}</span>자리에 놓을 선수</h2>
      <form action="/squad" role="search" className="mt-4 flex gap-2">
        {sq.formation !== DEFAULT_FORMATION && <input type="hidden" name="f" value={sq.formation} />}
        <input type="hidden" name="p" value={playersParam(sq)} />
        <input type="hidden" name="s" value={i} />
        <label className="sr-only" htmlFor="sq-q">선수 이름</label>
        <input id="sq-q" name="q" defaultValue={q} placeholder="예: 케인" className="flex-1 min-w-0 h-12 px-4 border-2 border-line bg-white" />
        <button className="h-12 px-5 bg-sky text-navy font-black">검색</button>
      </form>
      {found && (
        found.rows.length === 0 ? <p className="mt-4 text-muted">&ldquo;{q}&rdquo; 이름의 선수가 없어요.</p> : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {/* 능력치를 모은 카드부터. sort는 안정 정렬이라 나머지 순서는 검색 결과 그대로 */}
            {[...found.rows].sort((x, y) => Number(y.position !== null) - Number(x.position !== null)).map((r) => (
              <li key={r.spid}>
                <Link href={`${squadHref(withSlot(sq, i, { spid: r.spid, lv: 1 }), { s: i })}#slot-panel`}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 py-3 px-1 hover:bg-bg min-h-[44px]">
                  <span><span className="font-bold">{r.name}</span> <ClassBadge name={r.className} img={r.classImg} /></span>
                  <span className="text-[15px] text-muted whitespace-nowrap">
                    {r.position ? <><span className={`pos ${posKind(r.position)}`}>{r.position}</span> <span className="num font-bold text-ink">{r.ovr}</span> · 급여 <span className="num">{r.pay}</span></> : "능력치 수집 전"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
      {found && found.total > found.rows.length && <p className="mt-2 text-[15px] text-muted">{found.total}장 중 {found.rows.length}장만 보여요. 이름을 더 길게 적어 좁혀 보세요.</p>}
      <p className="mt-4 text-[15px] text-muted">능력치를 모은 카드(넥슨 데이터센터)만 OVR, 급여, 추천이 나와요.</p>
    </div>
  );
}

async function PlayerPanel({ sq, i, c }: { sq: Squad; i: number; c: SquadCard }) {
  const slot = FORMATIONS[sq.formation][i];
  const lv = sq.players[i]!.lv;
  const a = c.ability;
  const ovr = slotOvr(c, slot, lv);
  const best = a ? positionOvrAt(a.positionOvr, lv).filter((o) => o.position !== "SW")[0] : undefined;
  const plan = a ? bestTraining(a.stats, slot.pos, lv) : null;
  const ranker = a ? await positionTraits(nexonPositions(slot.pos)) : null;
  return (
    <div>
      <div className="flex items-center gap-4">
        <span className="w-16 h-16 rounded-full bg-bg border-2 border-line overflow-hidden shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="w-full h-full object-cover object-top" src={playerImageUrl(c.spid)} alt="" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] text-muted"><span className={`pos ${posKind(slot.pos)}`}>{slot.pos}</span>에 놓은 선수</p>
          <h2 className="text-2xl font-extrabold leading-tight"><Link href={`/player/${c.spid}${lv > 1 ? `?lv=${lv}` : ""}`} className="hover:underline">{c.name}</Link> <ClassBadge name={c.className} img={c.classImg} className="text-[16px]" /></h2>
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="font-semibold"><Term name="강화" /> 단계</legend>
        <nav aria-label="강화 단계" className="mt-2 flex flex-wrap gap-1.5">
          {Array.from({ length: MAX_LV }, (_, k) => k + 1).map((n) => (
            <Link key={n} href={`${squadHref(withSlot(sq, i, { spid: c.spid, lv: n }), { s: i })}#slot-panel`} aria-current={n === lv ? "page" : undefined}
              className={`grade ${gradeClass(n)} !min-w-10 !h-10 !text-[15px] ${n === lv ? "ring-4 ring-navy ring-offset-2" : ""}`}>{n}</Link>
          ))}
        </nav>
      </fieldset>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Link href={`${squadHref(withSlot(sq, i, null), { s: i })}#slot-panel`} className={link}>다른 선수로 바꾸기</Link>
      </p>

      {!a ? (
        <p className="mt-6 tipbox">이 카드는 넥슨 데이터센터에서 능력치를 아직 모으지 않았어요. OVR, 급여, 추천은 수집한 뒤에 나와요.</p>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="border border-line p-3">
              <dt className="text-[15px] text-muted">{slot.pos} <Term name="OVR" /> ({lv}강)</dt>
              <dd className="num text-3xl font-bold">{ovr ?? "–"}</dd>
            </div>
            <div className="border border-line p-3"><dt className="text-[15px] text-muted"><Term name="급여" /></dt><dd className="num text-3xl font-bold">{a.pay ?? "–"}</dd></div>
          </dl>
          <p className="mt-2 text-[15px] text-muted">
            OVR은 넥슨 데이터센터의 1강 값에 강화 보정(+{enhanceBonus(lv)})을 더했어요.<Basis kind="공식" />
          </p>
          {best && ovr !== null && best.ovr > ovr && (
            <p className="mt-2 tipbox text-[15px]">
              이 선수는 <span className={`pos ${posKind(best.position)}`}>{best.position}</span>에서 OVR이 <span className="num font-bold">{best.ovr}</span>로 {best.ovr - ovr} 더 높아요. 그 자리에 놓는 걸 생각해 보세요.
            </p>
          )}

          <section className="mt-6 pt-5 border-t border-line">
            <h3 className="text-lg font-bold">1. <Term name="특성" /></h3>
            <p className="mt-2 font-semibold">이 카드가 가진 특성<Basis kind="공식" /></p>
            {a.traits.length ? (
              <ul className="mt-1 flex flex-wrap gap-1.5">{a.traits.map((t) => <li key={t} className="px-2 py-1 border border-line text-[15px]">{t}</li>)}</ul>
            ) : <p className="mt-1 text-[15px] text-muted">기본 특성이 없어요.</p>}
            <p className="mt-4 font-semibold">{slot.pos}에 쓰인 랭커 카드들이 많이 가진 특성<Basis kind="집계" /></p>
            {ranker && ranker.total > 0 ? (
              <>
                <ul className="mt-2 space-y-2">
                  {ranker.traits.map((t) => (
                    <li key={t.trait} className="grid grid-cols-[1fr_auto] gap-x-3 items-center text-[15px]">
                      <span className={a.traits.includes(t.trait) ? "font-bold" : ""}>{t.trait}{a.traits.includes(t.trait) && <span className="text-lime-ink"> (보유)</span>}</span>
                      <span className="num text-muted whitespace-nowrap">{t.n} / {ranker.total}장</span>
                      <span className="bar col-span-2"><i style={{ width: `${(t.n / ranker.total) * 100}%` }} /></span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[15px] text-muted">
                  표본: 공식경기 랭커가 {slot.pos}에 쓴 카드 중 능력치를 모은 <span className="num">{ranker.total}</span>장. 카드가 원래 가진 특성을 센 것이라, 랭커가 5·8·11강에 고른 특성과는 달라요.
                </p>
              </>
            ) : <p className="mt-1 text-[15px] text-muted">이 자리 랭커 카드 중 능력치를 모은 카드가 없어요.</p>}
          </section>

          <section className="mt-6 pt-5 border-t border-line">
            <h3 className="text-lg font-bold">2. <Term name="신규특성" /> · 3. <Term name="훈련코치" /><Basis kind="데이터 없음" /></h3>
            <p className="mt-2 text-[15px]">
              랭커가 무엇을 골랐는지는 넥슨 공식 코치헬퍼에만 있어요. 아직 모으지 않아서 숫자를 지어내지 않고 비워 둘게요.
              그전에는 게임 안 코치헬퍼나 <a href="https://fconline.nexon.com/datacenter" target="_blank" rel="noreferrer" className={link}>넥슨 데이터센터</a>를 봐 주세요.
            </p>
          </section>

          <section className="mt-6 pt-5 border-t border-line">
            <h3 className="text-lg font-bold">4. <Term name="집중훈련" /> OVR 최대 배분<Basis kind="비공식" /></h3>
            {plan ? (
              <>
                <p className="mt-2 font-semibold">
                  {slot.pos} OVR <span className="num text-2xl font-extrabold">{ovr}</span> → <span className="num text-2xl font-extrabold text-lime-ink">{(ovr ?? 0) + plan.after - plan.before}</span>
                  <span className="ml-2 num text-[15px] text-muted">{plan.picks.length}칸 사용</span>
                </p>
                <table className="mt-3 w-full text-[15px]">
                  <thead className="text-muted text-left"><tr><th className="font-semibold pb-1">능력치</th><th className="font-semibold pb-1 text-right">OVR 가중치</th><th className="font-semibold pb-1 text-right">지금</th><th className="font-semibold pb-1 text-right">훈련</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {plan.picks.map((p) => (
                      <tr key={p.stat}>
                        <td className="py-1.5 font-semibold">{p.stat}</td>
                        <td className="num text-right text-muted">{p.weight}</td>
                        <td className="num text-right">{a.stats[p.stat] + enhanceBonus(lv)}</td>
                        <td className="num text-right font-bold text-lime-ink">+{p.add}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="mt-3 space-y-1 text-[15px]">{trainingReason(plan, slot.pos).map((l) => <li key={l}>{l}</li>)}</ul>
                <p className="mt-3 text-[15px] text-muted">
                  규칙: {lv >= 11 ? "11강 이상이라 6칸" : "10강 이하라 5칸"}, 칸마다 +1이나 +2(FCGG 계산기와 게임 가이드로 확인했고 넥슨 공지는 못 찾았어요).
                  OVR 가중치는 넥슨 데이터센터 OVR과 맞춰 본 값이에요. 훈련 비용, 몇 강부터 되는지, 능력치 최대치는 확인하지 못했어요.
                </p>
              </>
            ) : <p className="mt-2 text-[15px] text-muted">이 자리({slot.pos}) OVR을 계산할 수 없어요.</p>}
          </section>
        </>
      )}
    </div>
  );
}

async function Maker({ searchParams }: { searchParams: Promise<Sp> }) {
  await connection();
  const raw = await searchParams;
  const sq = parseSquad(raw);
  const slots = FORMATIONS[sq.formation];
  const s = Number(first(raw.s));
  const sel = Number.isInteger(s) && s >= 0 && s < slots.length ? s : Math.max(0, sq.players.findIndex((p) => p !== null));
  const q = first(raw.q).trim().slice(0, 40);
  let cards: Map<number, SquadCard>;
  try {
    cards = await squadCards(sq.players.flatMap((p) => (p ? [p.spid] : [])));
  } catch {
    return <p className="mt-6 panel p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  const cur = sq.players[sel];
  const c = cur ? cards.get(cur.spid) : undefined;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_460px] lg:grid-rows-[auto_1fr] gap-8 items-start">
      <section aria-label="내 스쿼드">
        <nav aria-label="포메이션" className="flex flex-wrap items-center gap-2">
          <span className="font-semibold mr-1"><Term name="포메이션" /></span>
          {Object.keys(FORMATIONS).map((f) => (
            <Link key={f} href={squadHref(withFormation(sq, f), { s: sel })} scroll={false} aria-current={f === sq.formation ? "page" : undefined}
              className={`num inline-flex items-center min-h-[44px] px-3 border font-bold ${f === sq.formation ? "bg-navy border-navy text-white" : "border-line bg-white hover:bg-bg"}`}>{f}</Link>
          ))}
        </nav>
        <p className="mt-2 text-[15px] text-muted">자리를 누르면 오른쪽(휴대폰은 아래)에서 선수를 찾아 놓을 수 있어요. 포메이션을 바꾸면 같은 번호 자리로 옮겨져요.</p>
        <Pitch sq={sq} cards={cards} sel={sel} />
      </section>
      {/* 휴대폰에서는 피치 바로 아래, PC에서는 오른쪽 열 */}
      <aside id="slot-panel" aria-label="고른 자리" className="lg:col-start-2 lg:row-start-1 lg:row-span-2 panel border-t-4 border-t-lime p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto scroll-mt-20">
        {c ? <PlayerPanel sq={sq} i={sel} c={c} /> : <SearchPanel sq={withSlot(sq, sel, null)} i={sel} q={q} />}
      </aside>
      <div><Totals sq={sq} cards={cards} /></div>
    </div>
  );
}

export default function SquadPage({ searchParams }: PageProps<"/squad">) {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">스쿼드메이커</h1>
          <p className="mt-2 text-white/75 max-w-[40em]">자리에 선수를 놓으면 그 자리 OVR, 급여, 특성, 집중훈련을 한 화면에 보여 드려요. 추천마다 근거가 공식인지, 우리가 센 값인지 표시해요.</p>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pt-8 pb-16">
        <Suspense fallback={<p className="text-muted">불러오는 중이에요.</p>}>
          <Maker searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
