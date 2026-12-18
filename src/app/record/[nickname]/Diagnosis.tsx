import { Term } from "@/components/Term";
import { TeamColorPicker } from "@/components/TeamColorPicker";
import { concededPatterns, concededTip } from "@/lib/analysis/conceded";
import { diagnose, formationOf, GAP, MIN_CONCEDED, MIN_GAMES, MIN_RANKER_APPEARANCES, MIN_SAMPLE, rankerMetrics, strengthText, teamMetrics, weaknessText, type Metric, type RankerMap } from "@/lib/analysis/diagnose";
import { alternatives, MAX_REPLACE, metricValue, MIN_PLAYER_GAMES, reasonText, type candidatesFor, type PlayerCheck } from "@/lib/analysis/improve";
import type { PlayerLine } from "@/lib/nexon/record";
import { ovrPos } from "@/lib/record/lineup";
import { summarize, type Played } from "@/lib/record/stats";
import type { SquadCard } from "@/lib/squad/queries";
import type { Choice, Judged } from "@/lib/teamcolor/active";
import type { ColorRow } from "@/lib/teamcolor/real";
import { FULL_SAMPLE } from "@/lib/tier/tier";
import { NowCard, SwapCandidates } from "./SwapCandidates";

// 플레이 분석(5·15·17단계)을 전적 화면 안에서 그린다. 계산은 lib/analysis, 여기는 화면만.

export type ImproveData = {
  lineup: PlayerLine[];
  swaps: ({ check: PlayerCheck } & ReturnType<typeof candidatesFor>)[];
  held: PlayerCheck[];
  cards: Map<number, SquadCard>;
  color: { judged: Judged; choice: Choice; row: ColorRow | null; inUrl: boolean };
};

/** 진단 결과. 요약 카드와 약점 탭이 같이 쓴다. */
export function diagnosis(played: Played[], ranker: RankerMap, label: string) {
  const sum = summarize(played);
  const enough = sum.realCount >= MIN_GAMES;
  const team = teamMetrics(played);
  const rk = rankerMetrics(played, ranker);
  const { weak, strong } = diagnose([...team, ...rk.metrics]);
  const headline = !enough
    ? `끝까지 한 ${label}가 ${sum.realCount}판이라 진단하기엔 적어요. ${MIN_GAMES}판 이상 쌓이면 약점을 찾아 드려요.`
    : weak.length === 0
      ? "비교한 지표에서 뚜렷한 약점이 보이지 않아요."
      : `'${weak[0].label}'부터 고쳐 보세요.`;
  return { sum, enough, team, rk, weak, strong, headline };
}
type Diag = ReturnType<typeof diagnosis>;

const vs = (m: Metric) => `${fmt(m, m.me)}, ${m.basis} ${fmt(m, m.base)}`;

/** 한눈에 보기의 진단 카드: 한 줄 + 고칠 점 3개 + 잘하는 점 1개. */
export function DiagnosisCard({ d }: { d: Diag }) {
  return (
    <section className="box rc-card" aria-labelledby="dx-h">
      <h2 id="dx-h">한 줄 진단 <small className="rc-meta">상대·<Term name="랭커" />와 비교</small></h2>
      <div className="p-4">
        <p className="text-lg font-extrabold leading-snug">
          {d.enough && d.weak.length > 0 ? <><em className="not-italic text-amber">&lsquo;{d.weak[0].label}&rsquo;</em>부터 고쳐 보세요.</> : d.headline}
        </p>
        {d.enough && (
          <>
            <ul className="mt-3">
              {d.weak.map((m) => <li key={m.key} className="rc-pill"><b className="bad">고칠 점</b><span>{weaknessText(m).headline} <span className="text-mute num">({vs(m)})</span></span></li>)}
              {d.strong.slice(0, 1).map((m) => <li key={m.key} className="rc-pill"><b>잘하는 점</b><span>{strengthText(m)}</span></li>)}
            </ul>
            {d.weak.length > 0 && <p className="mt-3"><a href="#fix" className="btn pri">고치는 방법 보기 ↓</a></p>}
          </>
        )}
      </div>
    </section>
  );
}

/** 약점·처방 탭: 약점과 고치는 방법 → (바꿔 볼 선수 | 먼저 막아야 할 실점) → 비공식 기준. */
export function FixTab({ d, played, label, tcKey, improve, name, positionNames }: { d: Diag; played: Played[]; label: string; tcKey: string; improve: ImproveData; name: (spId: number) => string; positionNames: Map<number, string> }) {
  const { sum, enough, team, rk, weak, strong } = d;
  const conceded = concededPatterns(played);
  return (
    <div className="space-y-4">
      {!enough ? (
        <p className="box p-5 font-bold">{d.headline}</p>
      ) : (
        <section className="box rc-card" aria-labelledby="w-h">
          <h2 id="w-h">{weak.length > 0 ? `약점 ${weak.length}개와 고치는 방법` : "약점"} <small className="rc-meta">{weak.length > 0 ? "차이가 큰 순서" : `${label} ${sum.realCount}판`}</small></h2>
          {weak.length === 0 ? (
            <p className="p-4 text-mute">비교한 지표에서 기준보다 뚜렷하게 나쁜 것이 없어요.</p>
          ) : (
            <ol className="divide-y divide-rule px-4">
              {weak.map((m, i) => {
                const t = weaknessText(m);
                return (
                  <li key={m.key} className="py-4 grid md:grid-cols-[40px_1fr_1fr] grid-cols-[40px_1fr] gap-x-5 gap-y-3">
                    <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                    <div>
                      <p className="text-lg font-extrabold">{t.headline}</p>
                      {m.mild && <p className="text-mute">기준과 차이가 {GAP * 100}%보다 작아 우연일 수 있어요.</p>}
                      <p className="text-mute">{t.evidence}</p>
                      <dl className="mt-2 max-w-md"><Bars m={m} bad /></dl>
                    </div>
                    <div className="rc-tip self-start max-md:col-start-2">
                      <p className="font-bold text-amber text-[14px]">이렇게 해 보세요</p>
                      <p className="mt-1">{t.tip}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {weak.length > 0 && <p className="px-4 py-3 border-t border-rule text-mute">다음 10판 목표는 &lsquo;{weak[0].label}&rsquo; <span className="num text-chalk">{fmt(weak[0], weak[0].base)}</span>(비교 기준의 값)예요. 처방은 일반적인 조작 요령이라 효과를 검증하지 않았어요.</p>}
          <details className="border-t border-rule px-4">
            <summary className="cursor-pointer font-bold text-amber min-h-11 flex items-center">잘하는 점과 비교한 지표 모두 보기 ({team.length + rk.metrics.length}개)</summary>
            <div className="pb-4 space-y-5">
              <p className="text-mute">
                최근 {label} <span className="num">{sum.total}</span>판 중 끝까지 한 <span className="num">{sum.realCount}</span>판을 봤어요. 기준은 <b className="text-chalk">같은 경기에서 만난 상대들</b>의 합계(비슷한 실력끼리 붙으니까요)와 <b className="text-chalk">같은 선수를 같은 포지션에 쓴 <Term name="랭커" /></b>의 경기당 평균이에요.
                {" "}내 선수 출전 <span className="num">{rk.appearances}</span>번 중 <span className="num">{rk.covered}</span>번에 랭커 기록이 있었어요{rk.covered < MIN_RANKER_APPEARANCES ? `. ${MIN_RANKER_APPEARANCES}번보다 적어 랭커 비교는 뺐어요.` : "."}
              </p>
              <div>
                <h3 className="font-bold text-amber">잘하는 점</h3>
                {strong.length === 0 ? <p className="mt-2 text-mute">기준보다 {GAP * 100}% 넘게 좋은 지표는 없었어요.</p> : <dl className="mt-2 space-y-4 max-w-xl">{strong.map((m) => <Bars key={m.key} m={m} note={strengthText(m)} />)}</dl>}
              </div>
              <table className="w-full text-left">
                <thead className="text-mute"><tr><th className="py-1 font-semibold">지표</th><th className="font-semibold">나</th><th className="font-semibold">기준</th><th className="font-semibold">표본</th></tr></thead>
                <tbody>
                  {[...team, ...rk.metrics].map((m) => (
                    <tr key={m.key} className="border-t border-rule">
                      <td className="py-1.5">{m.label} <span className="text-mute">({m.basis === "랭커" ? "랭커" : "상대"}{m.higherBetter ? "" : ", 낮을수록 좋음"})</span></td>
                      <td className="num">{fmt(m, m.me)}</td>
                      <td className="num">{fmt(m, m.base)}</td>
                      <td className="num text-mute">{m.sample}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}

      <div className="grid gap-4 items-start lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {enough ? <Improve label={label} storageKey={tcKey} data={improve} name={name} positionNames={positionNames} /> : <div className="max-lg:hidden" />}

        <section className="box rc-card" aria-labelledby="g-h">
          <h2 id="g-h">먼저 막아야 할 실점 <small className="rc-meta">먹은 골 {conceded.total}골</small></h2>
          <div className="p-4">
            <p className="text-mute">끝까지 한 {label}에서 먹은 골을 시간대(15분), 슛 유형, 위치로 묶어 가장 많은 것부터 보여 드려요.</p>
            {conceded.top.length === 0 ? (
              <p className="mt-3 text-mute">먹은 골이 {MIN_CONCEDED}골보다 적어 묶어 보기엔 적어요.</p>
            ) : (
              <>
                <ol className="mt-2 divide-y divide-rule">
                  {conceded.top.map((g, i) => (
                    <li key={g.dim} className="py-3 grid grid-cols-[40px_1fr] gap-x-4">
                      <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                      <div>
                        <p className="font-extrabold">{g.dim}: {g.key}</p>
                        <p className="text-mute"><span className="num">{g.count}</span>골(<span className="num">{g.share}%</span>) · {concededTip(g)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <details className="border-t border-rule">
                  <summary className="cursor-pointer font-bold text-amber min-h-11 flex items-center">묶음별 실점 모두 보기</summary>
                  <dl className="mt-1 grid sm:grid-cols-3 gap-4">
                    {([["시간대", conceded.byTime], ["유형", conceded.byType], ["위치", conceded.byZone]] as const).map(([dim, rows]) => (
                      <div key={dim}>
                        <dt className="font-bold">{dim}</dt>
                        {rows.map((r) => <dd key={r.key} className="flex justify-between gap-2"><span>{r.key}</span><span className="num">{r.count}골 ({r.share}%)</span></dd>)}
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-mute">시간은 경기 기록의 시간값을 분으로 바꾼 추정이고, 위치의 &ldquo;정면&rdquo;은 골 에어리어 폭 안쪽이에요(비공식). 15분 묶음은 6개라 고르게 먹으면 한 묶음이 17% 안팎이에요.</p>
                </details>
              </>
            )}
          </div>
        </section>
      </div>

      <details className="box">
        <summary className="cursor-pointer font-bold min-h-12 flex items-center px-4">비공식 기준 보기</summary>
        <div className="px-4 pb-4 text-mute">
          <p>아래 값은 공식 근거 없이 빌드업이 정한 값이에요. 표본이 쌓이면 바꿀 수 있어요.</p>
          <ul className="mt-1 list-disc pl-5">
            <li>기준보다 {GAP * 100}% 넘게 좋으면 잘하는 점, 나쁘면 뚜렷한 약점으로 봐요. 그보다 작은 차이는 &ldquo;차이는 작지만&rdquo;으로 표시해요.</li>
            <li>슛·패스·태클·드리블은 {MIN_SAMPLE}번, 실점 비율은 먹은 골 {MIN_CONCEDED}골, 경기는 {MIN_GAMES}판, 랭커 비교는 선수 출전 {MIN_RANKER_APPEARANCES}번보다 적으면 판단하지 않아요.</li>
            <li>포메이션은 선발 포지션으로 센 추정이에요.</li>
            <li>골 시간(75분 이후)은 경기 기록의 시간값을 분으로 바꾼 추정이라 몇 분 어긋날 수 있어요.</li>
            <li>고치는 방법은 일반적인 조작 요령이고, 효과를 검증하지 않았어요.</li>
          </ul>
        </div>
      </details>
    </div>
  );
}

/** 교체 추천: 교체할 선수 1~3명과 근거, 대체 후보 3명(시세는 누른 카드만), 교체 말고 해 볼 것. */
function Improve({ label, storageKey, data, name, positionNames }: { label: string; storageKey: string; data: ImproveData; name: (spId: number) => string; positionNames: Map<number, string> }) {
  const { lineup, swaps, held, cards, color } = data;
  const posName = (p: number) => positionNames.get(p) ?? String(p);
  const formation = formationOf(lineup) ?? undefined;
  return (
    <section className="box rc-card" aria-labelledby="x-h">
      <h2 id="x-h">바꿔 볼 선수{swaps.length > 0 && ` ${swaps.length}명`} <small className="rc-meta">마지막 선발 기준</small></h2>
      <div className="px-4 pt-4">
        {lineup.length > 0 && <TeamColorPicker storageKey={storageKey} judged={color.judged} chosen={{ affiliation: color.choice.affiliation?.id ?? null, feature: color.choice.feature?.id ?? null }} inUrl={color.inUrl} />}
        <p className="mt-3 text-mute">마지막 {label} 선발(골키퍼 제외)을 최근 경기 기록으로 봤어요. 같은 카드를 같은 포지션에 쓴 <Term name="랭커" /> 기록이 있는 출전이 {MIN_PLAYER_GAMES}경기 이상이면 랭커 평균과, 아니면 우리 팀 같은 줄(공격·미드·수비) 다른 선수 평균과 비교해요. 평점은 랭커 기록에 없어 늘 팀 평균과 비교해요. 기준보다 {GAP * 100}% 넘게 밀리는 선수만 차이가 큰 순서로 {MAX_REPLACE}명까지 보여 드려요.</p>
      </div>
      {swaps.length === 0 ? (
        <p className="px-4 py-4 text-mute">기준보다 뚜렷하게 밀리는 선발 선수가 없어요.</p>
      ) : (
        <ol className="mt-4 divide-y divide-rule border-t border-rule">
          {swaps.map(({ check: c, by, list }, i) => {
            const nm = name(c.spId);
            const others = c.metrics.filter((m) => m.gap < 0 && m !== c.worst).sort((a, b) => a.gap - b.gap).slice(0, 2);
            return (
              <li key={c.spId} className="px-4 py-5 grid grid-cols-[40px_minmax(0,1fr)] sm:grid-cols-[40px_auto_minmax(0,1fr)] gap-x-5 gap-y-4">
                <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                <div className="max-sm:col-start-2">
                  <NowCard player={{ spid: c.spId, grade: c.grade, name: nm, stats: cards.get(c.spId)?.ability?.stats ?? null, ovr1: ovr1(cards.get(c.spId), posName(c.position)), teamColors: cards.get(c.spId)?.teamColors ?? null }}
                    pos={ovrPos(posName(c.position))} posName={posName(c.position)} choice={color.choice} pay={cards.get(c.spId)?.ability?.pay ?? null}
                    season={cards.get(c.spId) ? { name: cards.get(c.spId)!.className, img: cards.get(c.spId)!.classImg } : undefined} />
                </div>
                <div className="col-span-full sm:col-span-1 sm:col-start-3 sm:row-start-1">
                  <p className="text-lg font-extrabold">{reasonText(nm, c.worst!)}</p>
                  {others.map((m) => <p key={m.key} className="text-mute">{reasonText(nm, m)}</p>)}
                  <p className="text-mute">선발 <span className="num">{c.games}</span>경기, 그중 랭커 기록이 있는 출전 <span className="num">{c.rankerGames}</span>경기예요.</p>

                  <h3 className="mt-5 font-bold">대체 후보{by.label && ` (${by.label} 높은 순)`}</h3>
                  {list.length === 0 ? (
                    <p className="mt-2 text-mute">같은 포지션({posName(c.position)}){color.choice.affiliation && `·${color.choice.affiliation.name} 소속`}에서 랭커가 {FULL_SAMPLE}경기를 채워 쓴 카드 중 {by.me !== null ? `${by.label}이 ${metricValue(by, by.me)}보다 높은 ` : ""}카드를 아직 찾지 못했어요.</p>
                  ) : (
                    <SwapCandidates
                      player={{ spid: c.spId, grade: c.grade, name: nm, stats: cards.get(c.spId)?.ability?.stats ?? null, ovr1: ovr1(cards.get(c.spId), posName(c.position)), teamColors: cards.get(c.spId)?.teamColors ?? null }}
                      pos={ovrPos(posName(c.position))}
                      choice={color.choice}
                      colorRow={color.row}
                      cards={list.map((x) => {
                        const card = cards.get(x.spid);
                        return {
                          spid: x.spid, name: card?.name ?? `선수 ${x.spid}`, stats: card?.ability?.stats ?? null, ovr1: ovr1(card, posName(x.position)), pay: card?.ability?.pay ?? null,
                          teamColors: card?.teamColors ?? null, season: card ? { name: card.className, img: card.classImg } : undefined,
                          note: `${by.label} ${metricValue(by, x.value)} (랭커 ${x.matchCount}경기 평균${by.me !== null ? `, ${nm} ${metricValue(by, by.me)}·${by.games}경기` : ""})`,
                        };
                      })}
                      lineup={lineup.map(({ spId, position, grade }) => ({ spId, position, grade }))}
                      formation={formation}
                      positionNames={Object.fromEntries(positionNames)}
                    />
                  )}

                  <h3 className="mt-5 font-bold">교체 말고 해 볼 것</h3>
                  <ul className="mt-2 list-disc pl-5 space-y-1">{alternatives(c, posName).map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="px-4 py-4 border-t border-rule text-mute space-y-1">
        {held.length > 0 && <p>판단 보류: {held.map((c) => `${name(c.spId)}(선발 ${c.games}경기)`).join(", ")}. 선발 {MIN_PLAYER_GAMES}경기보다 적어 아직 판단하지 않았어요.</p>}
        <p>랭커 사용률은 Open API에 없어서 랭커가 {FULL_SAMPLE}경기를 채워 쓴 카드를 후보로 봐요. 적용 소속 팀컬러가 있으면 그 소속 카드만 후보로 봐요(단일팀·단일국가는 클럽·국가가 달라도 같은 이름이라 세지 않아요). 실제 OVR은 데이터센터 계산과 같은 방식(1강 능력치 + 강화 + 적응도 + 소속·특성·강화 팀컬러)이에요. 기준·처방은 비공식이에요.</p>
      </div>
    </section>
  );
}

const ovr1 = (card: SquadCard | undefined, posName: string) => { const at = ovrPos(posName); return (at && card?.ability?.positionOvr[at]) ?? null; };

const fmt = (m: Metric, v: number) => (m.unit === "%" ? `${v}%` : `${v}개`);

function Bars({ m, bad = false, note }: { m: Metric; bad?: boolean; note?: string }) {
  // %는 그대로, 개수는 둘 중 큰 값을 100으로 놓는다.
  const scale = m.unit === "%" ? 100 : Math.max(m.me, m.base);
  const w = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <div>
      <dt className="font-bold">{m.label}{!m.higherBetter && <span className="text-mute font-normal"> (낮을수록 좋아요)</span>}</dt>
      <dd className="mt-1 grid grid-cols-[52px_1fr_64px] items-center gap-x-3 gap-y-1">
        <span className="font-bold">나</span><span className={`rc-bar ${bad ? "bad" : "me"}`}><i style={{ width: w(m.me) }} /></span><span className={`num text-right font-bold ${bad ? "text-warn" : "text-amber"}`}>{fmt(m, m.me)}</span>
        <span className="text-mute">{m.basis}</span><span className="rc-bar"><i style={{ width: w(m.base) }} /></span><span className="num text-right text-mute">{fmt(m, m.base)}</span>
      </dd>
      {note && <dd className="mt-1 text-mute">{note}</dd>}
    </div>
  );
}

/** 묶음별 승무패 막대. 5판 미만은 흐리게. */
export function Groups({ rows }: { rows: { key: string; total: number; win: number; draw: number; lose: number; winRate: number | null }[] }) {
  if (rows.length === 0) return <p className="mt-3 text-mute">경기 기록이 없어요.</p>;
  const ok = rows.filter((r) => r.total >= 5);
  const best = ok.length > 0 ? Math.max(...ok.map((r) => r.winRate ?? 0)) : null;
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => {
        const few = r.total < 5;
        return (
          <li key={r.key} className={few ? "opacity-60" : ""}>
            <div className="flex justify-between gap-3">
              <span className="font-semibold">{r.key} <span className="num text-mute">({r.total}판, {r.win}승 {r.draw}무 {r.lose}패)</span></span>
              <span className={`num font-bold ${!few && r.winRate === best ? "text-amber" : ""}`}>{r.winRate}%</span>
            </div>
            <span className={`rc-bar mt-1 ${!few && r.winRate === best ? "me" : ""}`}><i style={{ width: `${r.winRate ?? 0}%` }} /></span>
            {few && <p className="text-mute">경기가 적어 참고만 하세요.</p>}
          </li>
        );
      })}
    </ul>
  );
}
