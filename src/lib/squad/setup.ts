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
 * 특성·훈련코치 목록과 넥슨 CDN 아이콘 번호(2026-12-10, FC INFO 전술 페이지·넥슨 데이터센터 화면에서 이름과 짝지음).
 * t = traits/trait_icon_N, c = trainingTrait/training_trait_icon_NNN. 번호 50 이상 특성은 신규특성으로 본다.
 * 번호를 못 찾은 특성은 icon 없이 둔다(화면에서 첫 글자 타일).
 */
const RAW = "c000 근거리 슛 향상|c001 근거리 슛 방어 (GK 전용)|c002 중거리 슛 향상|c003 중거리 슛 방어 (GK 전용)|c005 낮은 슛 방어 (GK 전용)|c006 감아차기 향상|c007 감아차기 방어 (GK 전용)|c009 프리킥 방어 (GK 전용)|c012 능숙한 몸 싸움|c013 스탠딩 태클 향상|c015 슬라이딩 태클 향상|c019 크로스 향상|c020 로빙 쓰루 패스 향상|c021 쓰루 패스 향상|c026 스로우 향상 (GK 전용)|c028 침투 요청에 즉각 반응|c030 퍼스트 터치 후 바로 이동|c032 페이스 업 드리블 향상|c034 능숙한 압박|c036 안정적인 빌드업|c038 티키타카 패스 전술 이해|c041 침착하게 골 찬스 만들기|c042 빠른 템포 공격|c044 재정비|c049 가로채기 노리기|c050 좌측 수비 강화|c051 우측 수비 강화|t05 강철몸|t12 얼리 크로스 선호|t13 예리한 감아차기|t15 긴 패스 선호|t16 중거리 슛 선호|t18 플레이 메이커|t20 GK 능숙한 펀칭|t21 GK 멀리 던지기|t22 파워 헤더|t23 GK 침착한 1:1 수비|t25 아웃사이드 슈팅/크로스|t27 패스 마스터|t28 승부욕|t29 화려한 걷어내기|t43 스위퍼 키퍼|t49 GK 적극적 크로스 수비|t50 아크로바틱 피니셔|t51 크로스 포쳐|t52 라인 브레이커|t53 와일드 태클러|t54 체이서|t55 2개의 심장|t56 파이터|t57 GK 빠른 반응|t59 커맨더|t60 GK 공중볼 장악|t62 블로커|t63 스피드스터|t64 타이탄|t65 트릭스터|t66 레이저 슈터|t67 프레데터|t68 GK 데드아이";
const NO_ICON = ["칩슛 선호", "화려한 개인기", "테크니컬 드리블러", "스피드 드리블러", "슬라이딩 태클 선호", "주발 선호"];

export type TraitKind = "coach" | "gold" | "trait";
export interface TraitItem { name: string; kind: TraitKind; icon: string | null; gk: boolean }
const isGk = (n: string) => n.startsWith("GK ") || n.includes("(GK 전용)") || n === "스위퍼 키퍼";
export const TRAITS: TraitItem[] = [
  ...RAW.split("|").map((x) => {
    const id = x.slice(0, x.indexOf(" ")), name = x.slice(x.indexOf(" ") + 1);
    const kind: TraitKind = id[0] === "c" ? "coach" : Number(id.slice(1)) >= 50 ? "gold" : "trait";
    return { name, kind, icon: id, gk: isGk(name) };
  }),
  ...NO_ICON.map((name) => ({ name, kind: "trait" as const, icon: null, gk: false })),
];
const BY_NAME = new Map(TRAITS.map((t) => [t.name, t]));
export const traitIcon = (name: string) => {
  const id = BY_NAME.get(name)?.icon;
  if (!id) return null;
  return `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/${id[0] === "t" ? `traits/trait_icon_${Number(id.slice(1))}` : `trainingTrait/training_trait_icon_${id.slice(1)}`}.png`;
};
/** 그 자리에서 고를 수 있는 목록. GK는 GK 전용만, 필드 선수는 GK 전용을 뺀다. */
export const traitsFor = (kind: TraitKind, pos: OvrPosition) => TRAITS.filter((t) => t.kind === kind && t.gk === (pos === "GK"));

/**
 * 빌드업 기준 비공식 추천(랭커 선택 데이터를 모으기 전까지). 넥슨·랭커 순위가 아니다.
 * 공식경기 = 직접 조작할 때 손으로 느끼는 것, 감독모드 = AI가 90분 뛰는 데 유리한 것(TRAIN_MODES와 같은 방식).
 * 이름은 traitsFor에 있는 것만 쓴다(테스트로 확인). "SIDE"는 자리에 따라 좌측/우측 수비 강화로 바뀐다.
 */
export type PlayMode = "pub" | "mgr";
export type RecoGroup = "ST" | "윙" | "CAM" | "CM" | "CDM" | "풀백" | "CB" | "GK";
export const recoGroup = (pos: OvrPosition): RecoGroup =>
  pos === "ST" || pos === "CF" ? "ST"
  : ["LW", "RW", "LF", "RF", "LM", "RM"].includes(pos) ? "윙"
  : ["LB", "RB", "LWB", "RWB"].includes(pos) ? "풀백"
  : (pos as RecoGroup);
type Pick2 = [string, string];
interface RecoRule { coach: Pick2[]; gold: Pick2[] }
const GK_GOLD: Pick2[] = [["GK 빠른 반응", "골문 앞 슛에 먼저 반응하는 키퍼용 특성이라 골랐어요."], ["GK 공중볼 장악", "크로스·코너킥 공중볼을 처리하는 키퍼용 특성이에요."], ["GK 데드아이", "남은 키퍼 전용 신규특성이에요."]];
export const RECO_RULES: Record<RecoGroup, Record<PlayMode, RecoRule>> = {
  ST: {
    pub: {
      coach: [["근거리 슛 향상", "ST가 가장 많이 쏘는 박스 안 슛이 정확해져요."], ["침투 요청에 즉각 반응", "침투 요청을 누르면 바로 뒷공간으로 뛰어요."], ["퍼스트 터치 후 바로 이동", "받자마자 슛·돌파로 넘어가 조작이 매끄러워요."], ["능숙한 몸 싸움", "등지고 버틸 때 덜 밀려요."], ["중거리 슛 향상", "박스 밖에서 직접 때릴 때 좋아요."]],
      gold: [["라인 브레이커", "뒷공간 침투가 좋아져 스루패스 공격에 체감이 커요."], ["스피드스터", "공 없이 달릴 때 빨라져 역습에 좋아요."], ["아크로바틱 피니셔", "크로스를 바로 차는 슛이 정확해져요."], ["크로스 포쳐", "크로스 떨어질 자리에 먼저 들어가요."]],
    },
    mgr: {
      coach: [["침착하게 골 찬스 만들기", "AI가 골 앞에서 서두르지 않게 해요."], ["근거리 슛 향상", "AI도 가장 많이 쏘는 거리예요."], ["능숙한 몸 싸움", "90분 내내 몸싸움에서 덜 밀려요."], ["빠른 템포 공격", "AI 공격 전개가 빨라져요."], ["중거리 슛 향상", "AI가 박스 밖에서 쏠 때 정확해져요."]],
      gold: [["크로스 포쳐", "AI가 크로스 자리에 먼저 들어가 득점 경로가 늘어요."], ["라인 브레이커", "AI가 알아서 뒷공간으로 빠져요."], ["2개의 심장", "체력이 덜 떨어져 90분 끝까지 뛰어요."], ["아크로바틱 피니셔", "어려운 자세 슛이 정확해져요."]],
    },
  },
  윙: {
    pub: {
      coach: [["페이스 업 드리블 향상", "직접 치고 나가는 드리블이 좋아져요."], ["크로스 향상", "측면에서 올리는 크로스가 정확해져요."], ["퍼스트 터치 후 바로 이동", "받고 바로 돌파로 넘어가요."], ["감아차기 향상", "안쪽으로 접고 감아 차는 슛에 좋아요."], ["침투 요청에 즉각 반응", "침투 요청에 바로 뛰어요."]],
      gold: [["스피드스터", "측면 돌파와 역습에서 빨라져요."], ["트릭스터", "개인기로 수비를 벗길 때 체감이 커요."], ["라인 브레이커", "뒷공간으로 빠지는 움직임이 좋아져요."], ["아크로바틱 피니셔", "반대편 크로스를 바로 차는 슛에 좋아요."]],
    },
    mgr: {
      coach: [["크로스 향상", "AI가 측면에서 자주 크로스를 올려요."], ["빠른 템포 공격", "AI 공격 전개가 빨라져요."], ["침착하게 골 찬스 만들기", "AI가 서두르지 않고 기회를 만들어요."], ["페이스 업 드리블 향상", "AI 드리블 전진이 좋아져요."], ["감아차기 향상", "AI 감아차기가 정확해져요."]],
      gold: [["2개의 심장", "측면을 오가며 많이 뛰는 자리라 체력이 중요해요."], ["스피드스터", "AI 역습 속도가 빨라져요."], ["라인 브레이커", "AI가 알아서 뒷공간으로 빠져요."], ["크로스 포쳐", "반대편 크로스에 먼저 들어가요."]],
    },
  },
  CAM: {
    pub: {
      coach: [["쓰루 패스 향상", "직접 넣는 스루패스가 정확해져요."], ["중거리 슛 향상", "박스 밖 슛을 자주 쏘는 자리예요."], ["퍼스트 터치 후 바로 이동", "받고 바로 패스·슛으로 넘어가요."], ["감아차기 향상", "감아 차는 슛과 패스가 정확해져요."], ["로빙 쓰루 패스 향상", "띄워 넣는 스루패스가 정확해져요."]],
      gold: [["트릭스터", "좁은 공간에서 개인기를 쓸 때 좋아요."], ["스피드스터", "공 없이 달릴 때 빨라져요."], ["라인 브레이커", "2선에서 뒷공간으로 들어갈 때 좋아요."], ["2개의 심장", "많이 뛰는 자리라 체력이 도움 돼요."]],
    },
    mgr: {
      coach: [["티키타카 패스 전술 이해", "AI가 짧은 패스로 풀어 가요."], ["침착하게 골 찬스 만들기", "AI가 서두르지 않고 기회를 만들어요."], ["쓰루 패스 향상", "AI 스루패스가 정확해져요."], ["중거리 슛 향상", "AI가 박스 밖에서 쏠 때 정확해져요."], ["빠른 템포 공격", "AI 공격 전개가 빨라져요."]],
      gold: [["2개의 심장", "체력이 덜 떨어져 90분 끝까지 뛰어요."], ["라인 브레이커", "AI가 알아서 뒷공간으로 빠져요."], ["트릭스터", "AI 개인기가 매끄러워져요."], ["스피드스터", "AI 역습 속도가 빨라져요."]],
    },
  },
  CM: {
    pub: {
      coach: [["쓰루 패스 향상", "중원에서 직접 넣는 스루패스가 정확해져요."], ["안정적인 빌드업", "뒤에서부터 풀어 나갈 때 좋아요."], ["중거리 슛 향상", "박스 밖 슛에 좋아요."], ["능숙한 압박", "직접 압박할 때 공을 뺏기 좋아요."], ["퍼스트 터치 후 바로 이동", "받고 바로 다음 패스로 넘어가요."]],
      gold: [["2개의 심장", "공수를 오가는 자리라 체력이 중요해요."], ["파이터", "중원 경합용으로 골랐어요."], ["체이서", "공을 쫓는 수비 가담용으로 골랐어요."], ["트릭스터", "탈압박 개인기에 좋아요."]],
    },
    mgr: {
      coach: [["티키타카 패스 전술 이해", "AI가 짧은 패스로 점유해요."], ["안정적인 빌드업", "AI 빌드업이 안정돼요."], ["능숙한 압박", "AI 압박이 좋아져요."], ["재정비", "공을 잃은 뒤 AI가 자리로 빨리 돌아가요."], ["쓰루 패스 향상", "AI 스루패스가 정확해져요."]],
      gold: [["2개의 심장", "AI가 90분 공수를 오가려면 체력이 먼저예요."], ["체이서", "AI 수비 가담용으로 골랐어요."], ["파이터", "중원 경합용으로 골랐어요."], ["커맨더", "중원 조율용으로 골랐어요."]],
    },
  },
  CDM: {
    pub: {
      coach: [["가로채기 노리기", "패스 길목에서 직접 끊을 때 좋아요."], ["스탠딩 태클 향상", "직접 태클할 때 성공이 늘어요."], ["안정적인 빌드업", "끊고 바로 풀어 나가요."], ["능숙한 압박", "직접 압박할 때 좋아요."], ["능숙한 몸 싸움", "몸싸움에서 덜 밀려요."]],
      gold: [["블로커", "슛·패스를 막는 수비 특성이라 골랐어요."], ["와일드 태클러", "태클 쪽 수비 특성이라 골랐어요."], ["파이터", "중원 경합용으로 골랐어요."], ["2개의 심장", "많이 뛰는 자리라 체력이 도움 돼요."]],
    },
    mgr: {
      coach: [["재정비", "공을 잃은 뒤 AI가 자리로 빨리 돌아가요."], ["가로채기 노리기", "AI가 패스 길목을 끊어요."], ["능숙한 압박", "AI 압박이 좋아져요."], ["안정적인 빌드업", "AI 빌드업이 안정돼요."], ["스탠딩 태클 향상", "AI 태클이 좋아져요."]],
      gold: [["2개의 심장", "AI가 90분 버티려면 체력이 먼저예요."], ["블로커", "슛·패스를 막는 수비 특성이라 골랐어요."], ["체이서", "AI 수비 가담용으로 골랐어요."], ["커맨더", "수비 조율용으로 골랐어요."]],
    },
  },
  풀백: {
    pub: {
      coach: [["SIDE", "자기 쪽 측면 수비가 좋아져요."], ["크로스 향상", "오버래핑 뒤 크로스가 정확해져요."], ["스탠딩 태클 향상", "직접 태클할 때 성공이 늘어요."], ["가로채기 노리기", "측면 패스를 끊을 때 좋아요."], ["페이스 업 드리블 향상", "치고 올라갈 때 좋아요."]],
      gold: [["스피드스터", "측면 오버래핑과 복귀가 빨라져요."], ["체이서", "공격수를 쫓는 수비용으로 골랐어요."], ["2개의 심장", "측면을 오르내리는 자리라 체력이 중요해요."], ["와일드 태클러", "태클 쪽 수비 특성이라 골랐어요."]],
    },
    mgr: {
      coach: [["SIDE", "자기 쪽 측면 수비가 좋아져요."], ["재정비", "공격 뒤 AI가 자리로 빨리 돌아가요."], ["가로채기 노리기", "AI가 측면 패스를 끊어요."], ["크로스 향상", "AI 크로스가 정확해져요."], ["능숙한 압박", "AI 압박이 좋아져요."]],
      gold: [["2개의 심장", "AI가 90분 측면을 오르내리려면 체력이 먼저예요."], ["체이서", "AI 수비 가담용으로 골랐어요."], ["스피드스터", "AI 복귀 속도가 빨라져요."], ["블로커", "크로스·슛을 막는 수비 특성이라 골랐어요."]],
    },
  },
  CB: {
    pub: {
      coach: [["스탠딩 태클 향상", "직접 태클할 때 성공이 늘어요."], ["능숙한 몸 싸움", "공격수와 몸싸움에서 덜 밀려요."], ["가로채기 노리기", "패스 길목을 직접 끊을 때 좋아요."], ["슬라이딩 태클 향상", "마지막 순간 슬라이딩이 정확해져요."], ["안정적인 빌드업", "뒤에서부터 풀어 나갈 때 좋아요."]],
      gold: [["블로커", "슛·패스를 막는 수비 특성이라 골랐어요."], ["타이탄", "몸싸움 쪽 수비 특성이라 골랐어요."], ["와일드 태클러", "태클 쪽 수비 특성이라 골랐어요."], ["커맨더", "수비 조율용으로 골랐어요."]],
    },
    mgr: {
      coach: [["가로채기 노리기", "AI가 패스 길목을 끊어요."], ["재정비", "AI가 수비 자리로 빨리 돌아가요."], ["능숙한 몸 싸움", "90분 내내 몸싸움에서 덜 밀려요."], ["스탠딩 태클 향상", "AI 태클이 좋아져요."], ["안정적인 빌드업", "AI 빌드업이 안정돼요."]],
      gold: [["커맨더", "AI 수비 조율용으로 골랐어요."], ["블로커", "슛·패스를 막는 수비 특성이라 골랐어요."], ["타이탄", "몸싸움 쪽 수비 특성이라 골랐어요."], ["2개의 심장", "체력이 덜 떨어져 90분 끝까지 버텨요."]],
    },
  },
  GK: {
    pub: {
      coach: [["근거리 슛 방어 (GK 전용)", "가장 많이 맞는 박스 안 슛을 막아요."], ["낮은 슛 방어 (GK 전용)", "땅볼 슛을 막을 때 좋아요."], ["감아차기 방어 (GK 전용)", "감아차기 슛을 막아요."], ["중거리 슛 방어 (GK 전용)", "박스 밖 슛을 막아요."], ["스로우 향상 (GK 전용)", "직접 던져 역습을 시작할 때 좋아요."]],
      gold: GK_GOLD,
    },
    mgr: {
      coach: [["근거리 슛 방어 (GK 전용)", "가장 많이 맞는 박스 안 슛을 막아요."], ["중거리 슛 방어 (GK 전용)", "AI 경기에서 자주 나오는 중거리 슛을 막아요."], ["감아차기 방어 (GK 전용)", "감아차기 슛을 막아요."], ["낮은 슛 방어 (GK 전용)", "땅볼 슛을 막아요."], ["프리킥 방어 (GK 전용)", "프리킥 슛을 막아요."]],
      gold: GK_GOLD,
    },
  },
};
/** 그 자리·경기 종류의 추천 3개. skip(이미 가진 특성, 3칸에 넣은 코치 등)은 건너뛰고 다음 순위를 고른다. */
export function recoFor(pos: OvrPosition, mode: PlayMode, kind: "coach" | "gold", skip: (string | null)[], n = 3): { name: string; why: string }[] {
  const side = pos.startsWith("L") ? "좌측 수비 강화" : "우측 수비 강화";
  return RECO_RULES[recoGroup(pos)][mode][kind].map(([name, why]) => ({ name: name === "SIDE" ? side : name, why })).filter((r) => !skip.includes(r.name)).slice(0, n);
}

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
