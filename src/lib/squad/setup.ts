import { OVR_WEIGHTS, type OvrPosition, type StatName } from "../ovr";
import { enhanceBonus } from "../player/ability";
import { MAX_ADD, trainingSlots } from "./training";

/**
 * 선수 한 명의 세팅. 게임 선수 정보의 세 줄과 같다.
 * 훈련 코치 = coach(3칸), 획득 특성 = c11(11강 훈련코치) + gold(신규특성) + trait(일반 특성).
 * train은 집중훈련(능력치 → +1/+2), face는 미니페이스로 쓸 spid.
 */
export interface Setup {
  coach: (string | null)[];
  c11: string | null;
  gold: string | null;
  trait: string | null;
  train: Partial<Record<StatName, number>>;
  face: number | null;
}
export const blankSetup = (): Setup => ({ coach: [null, null, null], c11: null, gold: null, trait: null, train: {}, face: null });

/**
 * 사용자 확인 2026-12-11: 훈련코치 3칸·신규특성·일반 특성은 강화와 무관하게 언제든 고른다.
 * 11강부터 열리는 건 11강 특성(c11) 한 칸뿐이고, 3칸에 없는 훈련코치 중에서만 고른다.
 */
export const unlock11 = (lv: number) => lv >= 11;
export const setMax = (lv: number) => 5 + (unlock11(lv) ? 1 : 0);
/** 훈련코치 3칸을 바꾼다. 11강 칸에 있던 코치를 3칸에 넣으면 11강 칸은 비운다. */
export const coachPatch = (s: Setup, coach: Setup["coach"]): Pick<Setup, "coach" | "c11"> => ({ coach, c11: s.c11 && coach.includes(s.c11) ? null : s.c11 });
export const setCount = (s: Setup) => s.coach.filter(Boolean).length + [s.c11, s.gold, s.trait].filter(Boolean).length;
export const usedSlots = (train: Setup["train"]) => Object.values(train).filter((v) => (v ?? 0) > 0).length;

const weightsOf = (pos: OvrPosition) => OVR_WEIGHTS[pos] as Partial<Record<StatName, number>>;
/** 가중치 큰 순. 같으면 OVR_WEIGHTS 순서(안정 정렬). */
const byWeight = (pos: OvrPosition) => (Object.entries(weightsOf(pos)) as [StatName, number][]).sort((a, b) => b[1] - a[1]).map(([k]) => k);

/** 강화를 내렸을 때 규칙을 넘는 세팅을 정리한다. 집중훈련은 OVR 비중이 낮은 능력치부터 뺀다. 무엇을 뺐는지 문장으로 돌려준다. */
export function enforce(s: Setup, lv: number, pos: OvrPosition): { setup: Setup; notes: string[] } {
  const notes: string[] = [];
  const next: Setup = { ...s, coach: [...s.coach], train: { ...s.train } };
  if (!unlock11(lv) && next.c11) {
    notes.push("11강 특성 칸을 비웠어요");
    next.c11 = null;
  }
  const w = weightsOf(pos);
  while (usedSlots(next.train) > trainingSlots(lv)) {
    const k = (Object.keys(next.train) as StatName[]).filter((x) => next.train[x]).sort((a, b) => (w[a] ?? 0) - (w[b] ?? 0))[0];
    delete next.train[k];
    notes.push(`집중훈련에서 ${k} 칸을 뺐어요(칸 ${trainingSlots(lv)}개)`);
  }
  return { setup: next, notes };
}

/** 능력치 하나를 d(+1/-1)만큼. 칸 수(5/6)와 +2 한도를 넘으면 그대로 돌려준다. */
export function stepTrain(train: Setup["train"], stat: StatName, d: number, lv: number): Setup["train"] {
  const cur = train[stat] ?? 0, v = cur + d;
  if (v < 0 || v > MAX_ADD) return train;
  if (cur === 0 && v > 0 && usedSlots(train) >= trainingSlots(lv)) return train;
  const next = { ...train };
  if (v === 0) delete next[stat];
  else next[stat] = v;
  return next;
}

/**
 * 집중훈련으로 오르는 OVR. 1강 능력치 + 강화 보정 + 훈련으로 가중합을 다시 계산해 내림 차이만 본다.
 * 화면 OVR은 넥슨 1강 포지션 OVR + 강화 보정 + 이 값(넥슨 값과 우리 공식의 반올림 차이를 피한다).
 */
export function trainDelta(stats: Partial<Record<StatName, number>>, pos: OvrPosition, lv: number, train: Setup["train"]): number {
  const b = enhanceBonus(lv);
  const sum = (t: Setup["train"]) => (Object.entries(weightsOf(pos)) as [StatName, number][]).reduce((s, [k, w]) => s + ((stats[k] ?? 0) + b + (t[k] ?? 0)) * w, 0);
  return Math.floor(sum(train) / 100) - Math.floor(sum({}) / 100);
}

export type TrainMode = "ovr" | "mgr" | "pub";
/** 집중훈련 기준 세 가지. 감독모드·공식경기 기준은 빌드업이 정한 규칙이다(넥슨 공식 아님). */
export const TRAIN_MODES: Record<TrainMode, { name: string; why: string }> = {
  ovr: { name: "OVR 집중", why: "OVR 숫자만 높이면 될 때. 그 자리 OVR 비중이 큰 능력치부터 +2씩 넣어요." },
  mgr: { name: "감독모드 집중", why: "AI가 대신 뛰는 감독모드용. 자리를 잡고 먼저 반응하는 능력치(위치 선정, 반응 속도 등)를 먼저 넣고, 남은 칸은 OVR 비중 순이에요." },
  pub: { name: "공식경기 집중", why: "내가 직접 조작하는 공식경기용. 속력, 가속력처럼 손으로 바로 느끼는 능력치를 먼저 넣고, 남은 칸은 OVR 비중 순이에요." },
};
const FW = ["ST", "CF", "LF", "RF", "LW", "RW"];
const MGR_FIRST = (pos: OvrPosition): StatName[] =>
  pos === "GK" ? ["GK 반응속도", "GK 위치 선정"]
  : FW.includes(pos) ? ["위치 선정", "반응 속도"]
  : pos === "CDM" ? ["가로채기", "반응 속도"]
  : pos === "CB" ? ["가로채기", "대인 수비", "반응 속도"]
  : ["LB", "RB", "LWB", "RWB"].includes(pos) ? ["가로채기", "반응 속도"]
  : ["시야", "반응 속도"];
const PUB_FIRST = (pos: OvrPosition): StatName[] => (pos === "GK" ? [] : ["속력", "가속력"]);

/** 기준대로 칸 수만큼 골라 +2씩 넣은 배분. */
export function planFor(pos: OvrPosition, lv: number, mode: TrainMode): Setup["train"] {
  const w = byWeight(pos);
  const first = mode === "mgr" ? MGR_FIRST(pos) : mode === "pub" ? PUB_FIRST(pos) : [];
  const order = [...first, ...w.filter((k) => !first.includes(k))];
  return Object.fromEntries(order.slice(0, trainingSlots(lv)).map((k) => [k, MAX_ADD]));
}
export const sameTrain = (a: Setup["train"], b: Setup["train"]) => {
  const ka = (Object.keys(a) as StatName[]).filter((k) => a[k]), kb = (Object.keys(b) as StatName[]).filter((k) => b[k]);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};

/**
 * 특성·훈련코치 목록과 넥슨 CDN 아이콘 번호(2026-12-10, FC INFO 전술 페이지·넥슨 데이터센터 화면에서 이름과 짝지음. 2026-12-15 데이터센터 PlayerAbility로 특성 48개 모두 확인).
 * 특성 파일 이름은 두 자리(trait_icon_05.png)다.
 * t = traits/trait_icon_N, c = trainingTrait/training_trait_icon_NNN. 번호 50 이상 특성은 신규특성으로 본다.
 */
const RAW = "c000 근거리 슛 향상|c001 근거리 슛 방어 (GK 전용)|c002 중거리 슛 향상|c003 중거리 슛 방어 (GK 전용)|c005 낮은 슛 방어 (GK 전용)|c006 감아차기 향상|c007 감아차기 방어 (GK 전용)|c009 프리킥 방어 (GK 전용)|c012 능숙한 몸 싸움|c013 스탠딩 태클 향상|c015 슬라이딩 태클 향상|c019 크로스 향상|c020 로빙 쓰루 패스 향상|c021 쓰루 패스 향상|c026 스로우 향상 (GK 전용)|c028 침투 요청에 즉각 반응|c030 퍼스트 터치 후 바로 이동|c032 페이스 업 드리블 향상|c034 능숙한 압박|c036 안정적인 빌드업|c038 티키타카 패스 전술 이해|c041 침착하게 골 찬스 만들기|c042 빠른 템포 공격|c044 재정비|c049 가로채기 노리기|c050 좌측 수비 강화|c051 우측 수비 강화|t00 선호 포지션 고집|t01 장거리 스로잉|t03 파울 유도 선호|t04 유리몸|t06 주발 선호|t07 슬라이딩 태클 선호|t09 개인 플레이 선호|t11 트러블 메이커|t14 화려한 개인기|t17 스피드 드리블러|t19 GK 공격 가담|t24 초 장거리 스로인|t41 칩슛 선호|t42 테크니컬 드리블러|t48 GK 소극적 크로스 수비|t05 강철몸|t12 얼리 크로스 선호|t13 예리한 감아차기|t15 긴 패스 선호|t16 중거리 슛 선호|t18 플레이 메이커|t20 GK 능숙한 펀칭|t21 GK 멀리 던지기|t22 파워 헤더|t23 GK 침착한 1:1 수비|t25 아웃사이드 슈팅/크로스|t27 패스 마스터|t28 승부욕|t29 화려한 걷어내기|t43 스위퍼 키퍼|t49 GK 적극적 크로스 수비|t50 아크로바틱 피니셔|t51 크로스 포쳐|t52 라인 브레이커|t53 와일드 태클러|t54 체이서|t55 2개의 심장|t56 파이터|t57 GK 빠른 반응|t59 커맨더|t60 GK 공중볼 장악|t62 블로커|t63 스피드스터|t64 타이탄|t65 트릭스터|t66 레이저 슈터|t67 프레데터|t68 GK 데드아이";

export type TraitKind = "coach" | "gold" | "trait";
export interface TraitItem { name: string; kind: TraitKind; icon: string | null; gk: boolean }
const isGk = (n: string) => n.startsWith("GK ") || n.includes("(GK 전용)") || n === "스위퍼 키퍼";
export const TRAITS: TraitItem[] = [
  ...RAW.split("|").map((x) => {
    const id = x.slice(0, x.indexOf(" ")), name = x.slice(x.indexOf(" ") + 1);
    const kind: TraitKind = id[0] === "c" ? "coach" : Number(id.slice(1)) >= 50 ? "gold" : "trait";
    return { name, kind, icon: id, gk: isGk(name) };
  }),
];
const BY_NAME = new Map(TRAITS.map((t) => [t.name, t]));
export const traitIcon = (name: string) => {
  const id = BY_NAME.get(name)?.icon;
  if (!id) return null;
  return `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/${id[0] === "t" ? `traits/trait_icon_${id.slice(1)}` : `trainingTrait/training_trait_icon_${id.slice(1)}`}.png`;
};
const BY_KEY = new Map(TRAITS.map((t) => [t.name.replace(/\s/g, ""), t.name]));
/** 넥슨이 준 이름을 우리 목록 이름으로(띄어쓰기만 다른 경우). 없으면 그대로. */
export const canonTrait = (name: string) => BY_KEY.get(name.replace(/\s/g, "")) ?? name;
/** 그 자리에서 고를 수 있는 목록. GK는 GK 전용만, 필드 선수는 GK 전용을 뺀다. */
export const traitsFor = (kind: TraitKind, pos: OvrPosition) => TRAITS.filter((t) => t.kind === kind && t.gk === (pos === "GK"));

/** 쉬운 설명(초안, 게임 안 설명과 대조 전). [무엇이 바뀌나, 누구에게 맞나]. */
export const TRAIT_DESC: Record<string, [string, string]> = {
  "아크로바틱 피니셔": ["발리, 시저스킥처럼 어려운 자세에서 차는 슛이 더 정확해져요.", "크로스를 바로 차는 일이 많은 ST에게 잘 맞아요."],
  "크로스 포쳐": ["크로스가 올 때 공이 떨어질 자리에 먼저 들어가요.", "헤더가 좋은 선수일수록 효과가 커요."],
  "라인 브레이커": ["수비 뒷공간으로 빠져 들어가는 움직임이 좋아져요.", "스루패스를 자주 쓰면 체감이 커요."],
  "트릭스터": ["개인기 동작이 더 빠르고 매끄러워져요.", "개인기로 수비를 벗기는 사람에게 맞아요."],
  "스피드스터": ["공 없이 빈 공간으로 달릴 때 더 빨라져요.", "역습을 많이 하면 좋아요."],
  "2개의 심장": ["체력이 덜 떨어져서 경기 끝까지 많이 뛰어요.", "AI가 90분을 뛰는 감독모드에서 특히 많이 골라요."],
  "예리한 감아차기": ["감아차기 슛이 더 크게 휘고 정확해져요.", "박스 밖에서 감아 차는 골이 늘어요."],
  "파워 헤더": ["헤더 슛을 더 세게 때려요.", "크로스와 코너킥 득점에 좋아요."],
  "승부욕": ["지고 있을 때 더 적극적으로 뛰어요.", "AI가 뛰는 감독모드에서 많이 골라요."],
  "아웃사이드 슈팅/크로스": ["발 바깥쪽으로 차는 슛과 크로스를 써요.", "몸을 돌리지 않고 바로 찰 수 있어요."],
  "칩슛 선호": ["AI가 조작할 때 칩슛을 더 자주 골라요.", "직접 조작할 때는 효과가 작아요."],
  "중거리 슛 선호": ["AI가 조작할 때 박스 밖에서 슛을 더 자주 쏴요.", "감독모드에서 득점 경로가 늘어요."],
  "스피드 드리블러": ["AI가 조작할 때 공을 몰고 빠르게 치고 나가요.", ""],
  "침투 요청에 즉각 반응": ["침투를 요청하면 바로 뒷공간으로 뛰어요.", "스루패스를 받는 ST에게 많이 써요."],
  "퍼스트 터치 후 바로 이동": ["공을 받은 뒤 다음 동작으로 빨리 넘어가요.", "원터치 플레이가 매끄러워져요."],
  "빠른 템포 공격": ["공격 전개가 빨라지게 움직여요.", ""],
  "근거리 슛 향상": ["박스 안 가까운 거리 슛이 더 정확해져요.", "ST가 가장 많이 쏘는 거리예요."],
  "능숙한 몸 싸움": ["몸싸움에서 덜 밀려요.", "등지는 플레이가 많은 ST에게 좋아요."],
  "침착하게 골 찬스 만들기": ["골 앞에서 서두르지 않고 기회를 만들어요.", ""],
  "중거리 슛 향상": ["먼 거리 슛이 더 정확해져요.", ""],
  "감아차기 향상": ["감아차기 슛과 패스가 더 정확해져요.", ""],
};
