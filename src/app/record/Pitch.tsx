import Link from "next/link";
import { PlayerCard } from "@/components/PlayerCard";
import { enhanceBonus } from "@/lib/player/ability";
import type { PlayerLine } from "@/lib/nexon/record";
import { ovrPos, placeStarters, squadLink } from "@/lib/record/lineup";
import type { SquadCard } from "@/lib/squad/queries";
import { choose, effectsFor, judge } from "@/lib/teamcolor/active";
import { adaptBonus, colorDelta, OWN_ADAPT, type ColorRow } from "@/lib/teamcolor/real";

/** 포지션 번호 → 색 계열. 0 GK, 1~8 수비, 9~19 미드, 20~27 공격. */
export const posClass = (p: number) => (p === 0 ? "gk" : p <= 8 ? "df" : p <= 19 ? "mf" : "fw");

// 스쿼드메이커와 같은 원근: 화면 위치와 먼 쪽(위) 카드 크기
const disp = (y: number) => 20 + y * 0.72;
const depth = (y: number) => 0.84 + disp(y) * 0.002;
const short = (n: string) => (n.length > 6 ? n.split(" ").slice(-1)[0] : n);

/**
 * 선발 11명을 스쿼드메이커처럼 조명 경기장 위 카드로. 자리는 경기 기록의 실제 포지션 번호.
 * OVR은 데이터센터에 모은 카드의 그 자리 1강 OVR + 강화 보정 + 켜지는 팀컬러(가장 높은 단계의 소속, 강화. 특성은 끔).
 * 모으지 않은 카드는 OVR을 비운다(지어내지 않음). 적응도는 Open API에 없어 지금 쓰는 선수 기본값(OWN_ADAPT, 5단계)으로 본다.
 */
export function Pitch({ starters, name, positionNames, cards, formation, colorRows = new Map() }: { starters: PlayerLine[]; name: (spId: number) => string; positionNames: Map<number, string>; cards: Map<number, SquadCard>; formation?: string; colorRows?: Map<number, ColorRow> }) {
  const choice = choose(judge(starters.map((s) => ({ spid: s.spId, grade: s.grade, teamColors: cards.get(s.spId)?.teamColors ?? null })), colorRows));
  const colors = [choice.affiliation, choice.enhance].flatMap((a) => (a ? [`${a.name} ${a.effect.level}단계`] : []));
  const placed = placeStarters(starters).map((p) => {
    const posName = positionNames.get(p.position) ?? String(p.position);
    const c = cards.get(p.spId);
    const at = ovrPos(posName);
    const base = at ? c?.ability?.positionOvr[at] : undefined;
    const tc = at && c?.ability ? colorDelta(c.ability.stats, at, p.grade, effectsFor(c, p.grade, choice), OWN_ADAPT) : 0;
    return { ...p, posName, at, card: c, ovr: base === undefined ? null : base + enhanceBonus(p.grade) + adaptBonus(OWN_ADAPT) + tc };
  });
  const known = placed.filter((p) => p.ovr !== null);
  const avg = known.length ? (known.reduce((a, p) => a + p.ovr!, 0) / known.length).toFixed(1) : "-";
  const pays = placed.map((p) => p.card?.ability?.pay);
  const pay = pays.every((v) => typeof v === "number") ? pays.reduce((a, v) => a! + v!, 0) : null;
  return (
    <div className="rc-stadium">
      <div className="rc-turf" aria-hidden="true">
        <svg viewBox="0 0 680 1050" preserveAspectRatio="none" fill="none" stroke="rgba(242,245,247,.62)" strokeWidth="4">
          <rect x="2" y="2" width="676" height="1046" /><path d="M2 525h676" />
          <circle cx="340" cy="525" r="91.5" /><circle cx="340" cy="525" r="5" fill="rgba(242,245,247,.62)" />
          <rect x="138.5" y="2" width="403" height="165" /><rect x="248.5" y="2" width="183" height="55" /><path d="M267 167a91.5 91.5 0 0 0 146 0" />
          <rect x="138.5" y="883" width="403" height="165" /><rect x="248.5" y="993" width="183" height="55" /><path d="M267 883a91.5 91.5 0 0 1 146 0" />
        </svg>
      </div>
      <div className="rc-lamps l" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
      <div className="rc-lamps r" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
      <dl className="rc-board">
        {formation && <div><dt>포메이션</dt><dd className="w">{formation}</dd></div>}
        <div><dt>평균 OVR</dt><dd>{avg}</dd></div>
        {pay !== null && <div><dt>급여</dt><dd className="w">{pay}</dd></div>}
        {colors.length > 0 && <div><dt>팀컬러</dt><dd className="w">{colors.join(" · ")}</dd></div>}
      </dl>
      <ul className="rc-slots" aria-label="선발 배치, 위가 공격">
        {placed.map((p) => {
          const style = { left: `${p.x}%`, top: `${disp(p.y)}%`, zIndex: 100 - Math.round(disp(p.y)), "--s": depth(p.y) } as React.CSSProperties;
          const nm = p.card?.name ?? name(p.spId);
          return (
            <li key={p.spId} style={style} className="rc-slot">
              <Link href={`/player/${p.spId}`} aria-label={`${p.posName} ${nm} ${p.grade}강${p.ovr !== null ? ` OVR ${p.ovr}` : ""}, 선수 정보 보기`}>
                <PlayerCard decorative spid={p.spId} name={nm} pos={p.at ?? p.posName} ovr={p.ovr ?? 0} lv={p.grade} pay={p.card?.ability?.pay ?? null}
                  season={p.card ? { name: p.card.className, img: p.card.classImg } : undefined} className={p.ovr === null ? "rc-noovr" : ""} />
                <span className="rc-slot-name">{p.at !== p.posName && <b className="text-mute">{p.posName} </b>}{short(nm)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 지금 선발을 스쿼드메이커로 여는 링크와, 카드 정보가 빠진 선수 안내. */
export function LineupLinks({ now, positionNames }: { now: { starters: PlayerLine[]; formations: { name: string }[] }; positionNames: Map<number, string> }) {
  const formation = now.formations[0]?.name;
  const href = squadLink(formation, now.starters, (p) => positionNames.get(p) ?? "");
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      {href ? <Link href={href} className="btn pri">이 선발을 스쿼드메이커에서 열기</Link> : <span className="text-mute">{formation ?? "이"} 포메이션은 스쿼드메이커에 없어 바로 열 수 없어요.</span>}
      <span className="text-mute">OVR은 그 자리 OVR에 강화 보정과 켜지는 팀컬러(가장 높은 단계의 소속 팀컬러와 강화 팀컬러) 보너스를 더한 값이에요. 적응도는 경기 기록에 없어 오래 쓴 선수 기준 {OWN_ADAPT}단계(+{adaptBonus(OWN_ADAPT)})로 넣었어요. 빌드업이 아직 능력치를 모으지 않은 카드는 OVR을 비워 둬요.</span>
    </p>
  );
}
