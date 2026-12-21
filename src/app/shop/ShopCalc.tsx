"use client";

import { useMemo, useState } from "react";
import type { NoValue } from "@/lib/shop/load";
import { badLuck, buyable, onSale, recommend, type Item } from "@/lib/shop/recommend";
import s from "./shop.module.css";

const SHOP = "https://shop.fconline.nexon.com/Shop/View?strPid=";
const QUICK = [1_000, 10_000, 30_000];
const fcs = (n: number) => n.toLocaleString("ko-KR");
/** BP → "3.64억" / "24.7만" */
const eok = (v: number) => (v >= 1e8 ? `${(v / 1e8).toFixed(v >= 1e9 ? 1 : 2)}억` : v >= 1e4 ? `${fcs(Math.round(v / 1e4))}만` : fcs(Math.round(v)));
const man = (bpPerFc: number) => (bpPerFc / 1e4).toFixed(1);
const kst = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hourCycle: "h23", ...o }).format(new Date(iso));
const at = (iso: string) => `${kst(iso, { month: "numeric", day: "numeric" }).replace(/\.\s?/g, "-").replace(/-$/, "")} ${kst(iso, { hour: "2-digit", minute: "2-digit" })}`;
const ends = (iso: string | null) => (iso ? `~${kst(iso, { month: "numeric", day: "numeric" }).replace(/\.\s?/g, ".").replace(/\.$/, "")}` : "상시");
const limText = (it: Item) => (it.lim ? `${it.per ?? "계정"} ${it.lim}회` : null);

function Tags({ it }: { it: Item }) {
  return (
    <>
      {it.est && <span className={s.est} title="넥슨이 공개하지 않은 확률을 같은 확률로 가정한 값">추정</span>}
      {it.low && <span className={`${s.est} ${s.low}`} title="목록을 끝까지 받지 못해 모자란 순위를 마지막 값으로 채운 값">하한</span>}
    </>
  );
}

function Pic({ src, cls }: { src: string | null; cls: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className={cls} src={src} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /> : <span className={cls} />;
}

export function ShopCalc({ items, na, now }: { items: Item[]; na: NoValue[]; now: string | null }) {
  const [raw, setRaw] = useState("4,300");
  const fc = Number(raw.replace(/\D/g, "")) || 0;
  const today = useMemo(() => (now ? new Date(now) : null), [now]);
  const live = useMemo(() => (today ? onSale(items, today) : []), [items, today]);
  const can = useMemo(() => (today ? buyable(items, today) : []), [items, today]);
  const r = useMemo(() => (today ? recommend(fc, can) : null), [fc, can, today]);
  const bad = useMemo(() => (r?.picks.length ? badLuck(r.picks) : 0), [r]);
  // 순위 표: 1 FC당 평균 순. 운 나쁠 때는 상품 1개 기준.
  const rank = useMemo(() => {
    const rows = live.map((it) => ({ it, per: it.mean / it.fc, low: badLuck([{ it, k: 1 }]) })).sort((a, b) => b.per - a.per);
    return rows;
  }, [live]);
  // 기준 시각: 화면에 쓰는 값 중 가장 오래된 것. 쓸 값이 없으면 받은 값 중 가장 최근(얼마나 묵었는지 보여 주려고).
  const asof = live.length ? live.map((it) => it.at).sort()[0] : items.map((it) => it.at).sort().at(-1) ?? null;
  const stale = !!today && !live.length;
  const max = rank[0]?.per || 1;

  return (
    <>
      <header className={s.head}>
        <h1>현질 계산기</h1>
        {asof && (
          <p className={stale ? s.old : undefined}>
            선수 가치 <b>{at(asof)}</b> 기준
          </p>
        )}
      </header>

      <section className={`${s.box} ${s.in}`}>
        <label htmlFor="fc">가진 FC</label>
        <div className={s.field}>
          <input id="fc" inputMode="numeric" autoComplete="off" value={raw} onChange={(e) => setRaw(e.target.value.replace(/\D/g, "") ? fcs(Number(e.target.value.replace(/\D/g, ""))) : "")} />
          <span>FC</span>
        </div>
        <div className={s.quick} role="group" aria-label="금액">
          {QUICK.map((v) => (
            <button key={v} type="button" aria-pressed={fc === v} onClick={() => setRaw(fcs(v))}>
              {v >= 10_000 ? `${v / 10_000}만` : fcs(v)}
            </button>
          ))}
        </div>
      </section>

      <section className={`${s.box} ${s.cart}`} aria-live="polite">
        <h2>
          이대로 사면 돼요 <small>웹샵 이름 그대로</small>
        </h2>
        {!today ? (
          <div className={s.empty}>불러오는 중…</div>
        ) : stale ? (
          <div className={s.wait}>
            <b>값을 새로 받는 중</b>
            <span>{asof ? `마지막 ${at(asof)} · ${Math.floor((today.getTime() - new Date(asof).getTime()) / 864e5)}일 전` : "아직 받은 값이 없어요"}</span>
          </div>
        ) : !r?.picks.length ? (
          <div className={s.empty}>살 수 있는 상품이 없어요{can.length ? ` · 최소 ${fcs(Math.min(...can.map((it) => it.fc)))} FC` : ""}</div>
        ) : (
          <>
            <ul className={s.items}>
              {r.picks.map(({ it, k, mean }) => (
                <li key={it.pid}>
                  <a className={s.item} href={SHOP + it.pid} target="_blank" rel="noopener" aria-label={`${it.name} ${k}개, 웹샵에서 열기`}>
                    <Pic src={it.img} cls={s.pic} />
                    <span className={s.nm}>
                      {it.name} <Tags it={it} />
                    </span>
                    <span className={s.sub}>
                      <span>{fcs(it.fc)} FC</span>
                      <span className={s.k}>× {k}</span>
                      <span>{fcs(it.fc * k)} FC</span>
                      {limText(it) && <span>{limText(it)}</span>}
                    </span>
                    <span className={s.ev}>
                      <b>{eok(mean)}</b>
                      <small>평균{k > 1 && !it.pool ? ` (${eok(it.mean)} × ${k})` : it.pool ? (it.pool.pool.kind === "houses" ? " (대박 포함)" : " (공방 포함)") : ""}</small>
                    </span>
                    <span className={s.go} aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className={s.total}>
              <div>
                <div className={s.kk}>쓰는 FC</div>
                <div className={s.v}>{fcs(r.used)}<small>FC</small></div>
              </div>
              <div>
                <div className={s.kk}>남는 FC</div>
                <div className={s.v}>{fcs(r.left)}<small>FC</small></div>
              </div>
            </div>
            <div className={s.get}>
              <div>
                <div className={s.kk}>평균 받는 BP {r.picks.some((p) => p.it.est) && <span className={s.est}>추정</span>}</div>
                <div className={s.big}>{eok(r.mean).replace(/(억|만)$/, "")}<small>{eok(r.mean).match(/(억|만)$/)?.[1]}</small></div>
              </div>
              <div className={s.side}>
                운 나쁠 때 (10번 중 1번) <b>{eok(bad)}</b>
              </div>
            </div>
          </>
        )}
      </section>
      {r && r.picks.length > 0 && !stale && (
        <p className={s.why}>
          {fcs(fc)} FC로 살 수 있는 조합 중 평균이 가장 큼 · 1 FC당 <b>{man(r.mean / r.used)}만</b> BP
        </p>
      )}

      {!stale && today && (rank.length > 0 || na.length > 0) && (
        <details className={s.rank}>
          <summary>
            <span>
              상품별 1 FC당 평균<small>만 BP</small>
            </span>
          </summary>
          <div className={s.box}>
            {rank.map(({ it, per, low }, i) => {
              const one = !it.pool && it.parts.length === 1 && it.parts[0].k === 1 ? it.parts[0].q : null;
              return (
                <details key={it.pid} className={s.row}>
                  <summary>
                    <span className={s.rk}>{i + 1}</span>
                    <Pic src={it.img} cls={s.thumb} />
                    <span>
                      <span className={s.rnm}>
                        {it.name} <Tags it={it} />
                      </span>
                      <br />
                      <span className={s.rsub}>
                        {fcs(it.fc)} FC{limText(it) ? ` · ${limText(it)}` : ""} · {ends(it.until)}
                      </span>
                    </span>
                    <span className={s.meter}>
                      <i style={{ width: `${(per / max) * 100}%` }} />
                    </span>
                    <span className={s.per}>{man(per)}</span>
                  </summary>
                  <div className={s.more}>
                    <div>
                      <div className={s.kk}>평균</div>
                      <div className={s.mv}>{eok(it.mean)}</div>
                    </div>
                    <div>
                      <div className={s.kk}>보통</div>
                      <div className={s.mv} title={one ? undefined : "구성품이 여럿이라 보통값을 따로 내지 않아요"}>{one ? eok((one[9] + one[10]) / 2) : "-"}</div>
                    </div>
                    <div>
                      <div className={s.kk}>운 나쁠 때</div>
                      <div className={s.mv}>{eok(low)}</div>
                    </div>
                    <a className={s.shop} href={SHOP + it.pid} target="_blank" rel="noopener">
                      웹샵에서 보기 ↗
                    </a>
                  </div>
                </details>
              );
            })}
            {na.map((n) => (
              <div key={n.pid} className={`${s.row} ${s.na}`}>
                <div className={s.naRow}>
                  <span className={s.rk}>-</span>
                  <Pic src={n.img} cls={s.thumb} />
                  <span>
                    <span className={s.rnm}>{n.name}</span>
                    <br />
                    <span className={s.rsub}>{fcs(n.fc)} FC · 값 없음</span>
                  </span>
                  <span className={s.per}>-</span>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
