import { enhanceBonus } from "../player/ability";
import type { PlayerLine } from "../nexon/record";
import type { SquadCard } from "../squad/queries";
import { choose, effectsFor, judge } from "../teamcolor/active";
import { adaptBonus, colorDelta, OWN_ADAPT, type ColorRow } from "../teamcolor/real";
import { ovrPos, placeStarters } from "./lineup";

/**
 * 선발 11명의 자리별 OVR·급여(전적 경기장 그림과 홈 '내 구단'이 같이 쓴다).
 * OVR은 그 자리 1강 OVR + 강화 보정 + 켜지는 팀컬러 + 적응도 기본값(OWN_ADAPT). 모으지 않은 카드는 null(지어내지 않음).
 */
export function squadBoard(starters: PlayerLine[], positionNames: Map<number, string>, cards: Map<number, SquadCard>, colorRows: Map<number, ColorRow> = new Map()) {
  const choice = choose(judge(starters.map((s) => ({ spid: s.spId, grade: s.grade, teamColors: cards.get(s.spId)?.teamColors ?? null })), colorRows));
  const placed = placeStarters(starters).map((p) => {
    const posName = positionNames.get(p.position) ?? String(p.position);
    const c = cards.get(p.spId);
    const at = ovrPos(posName);
    const base = at ? c?.ability?.positionOvr[at] : undefined;
    const tc = at && c?.ability ? colorDelta(c.ability.stats, at, p.grade, effectsFor(c, p.grade, choice), OWN_ADAPT) : 0;
    return { ...p, posName, at, card: c, ovr: base === undefined ? null : base + enhanceBonus(p.grade) + adaptBonus(OWN_ADAPT) + tc };
  });
  const known = placed.filter((p) => p.ovr !== null);
  const avg = known.length ? known.reduce((a, p) => a + p.ovr!, 0) / known.length : null;
  const pays = placed.map((p) => p.card?.ability?.pay);
  const pay = pays.every((v) => typeof v === "number") ? (pays as number[]).reduce((a, v) => a + v, 0) : null;
  return { choice, placed, avg, pay };
}
