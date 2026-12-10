import { CRITICAL, CUM_OVR, MAX_LEVEL, RECOVERY_NONE, RECOVERY_SAME, SUCCESS } from "./data";

export type EnhanceConfig = {
  /** 동일 선수 재료의 강화. 0이면 다른 선수 재료(일반 복구표) */
  material: number;
  /** 재료로 채운 강화 부스트 게이지 1~100(%). 성공 확률 = 표 값 x 게이지 */
  gauge: number;
  /**
   * BP 강화 등급 보호 확률 0~1. 실패했을 때 이 확률로 강화가 그대로 남는다(넥슨 공지 n4ArticleSN=5083: 보호 확률 0~100% 직접 설정).
   * PROTECT_FROM강 미만 시도에는 적용되지 않는다.
   */
  protect: number;
  /**
   * 이벤트 부스트(%). 비공식: 재료 게이지에 (1 + event/100)을 곱한다(FCGG "재료 2.4칸 + 이벤트 0.6칸"과 같은 방식).
   * 넥슨 공지는 "게이지 25% 증가"라고만 써서 곱인지 합인지 확인되지 않는다.
   */
  event?: number;
};

/** 보호를 쓸 수 있는 첫 시도 = 5강->6강. 넥슨 공지 n4ArticleSN=6028(대상 클래스 5->6~7->8 확대), 그 밖의 선수는 8->9부터(5083). */
export const PROTECT_FROM = 5;

export type Transition = { to: number; p: number };

const clampGauge = (g: number) => Math.min(100, Math.max(1, g));

/** 실제 적용 게이지(%) = 재료 게이지 x (1 + 이벤트%), 100 상한 */
export const effectiveGauge = (cfg: EnhanceConfig) => clampGauge(clampGauge(cfg.gauge) * (1 + (cfg.event ?? 0) / 100));

/** i강 시도에 실제로 걸리는 보호 확률 */
export const protectAt = (i: number, cfg: EnhanceConfig) => (i >= PROTECT_FROM ? Math.min(1, Math.max(0, cfg.protect)) : 0);

/** i강 시도 1회의 결과 분포. to는 도착 강화(13 상한). 확률 합은 1. */
export function transitions(i: number, cfg: EnhanceConfig): Transition[] {
  const p = (SUCCESS[i] * effectiveGauge(cfg)) / 10000;
  const q = protectAt(i, cfg);
  // 공지 5083: 보호를 쓰면 같은 선수를 재료로 넣을 수 없다
  const material = q > 0 ? 0 : cfg.material;
  const c = (material > 0 ? (CRITICAL[`${i},${material}`] ?? 0) : 0) / 100;
  const out: Transition[] = [{ to: i + 1, p: p * (1 - c) }];
  if (c > 0) out.push({ to: Math.min(MAX_LEVEL, i + 2), p: p * c });
  if (q > 0) out.push({ to: i, p: (1 - p) * q });
  if (q < 1) {
    const rec = (material > 0 && RECOVERY_SAME[`${i},${material}`]) || RECOVERY_NONE[i];
    rec.forEach((v, j) => v > 0 && out.push({ to: j + 1, p: ((1 - p) * (1 - q) * v) / 100 }));
  }
  return out;
}

/** start강에서 goal강까지 평균 시도 횟수 */
export const expectedAttempts = (start: number, goal: number, cfg: EnhanceConfig) => expectedCost(start, goal, cfg, () => 1);

/** start강에서 goal강까지 평균 비용. costAt(i) = i강 시도 1회 비용. (I-Q)E=c 를 가우스 소거로 푼다. */
export function expectedCost(start: number, goal: number, cfg: EnhanceConfig, costAt: (i: number) => number): number {
  if (goal <= start) return 0;
  const n = goal - 1;
  const A = Array.from({ length: n }, () => Array<number>(n + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    A[i - 1][i - 1] += 1;
    A[i - 1][n] = costAt(i);
    for (const t of transitions(i, cfg)) if (t.to <= n) A[i - 1][t.to - 1] -= t.p;
  }
  for (let c = 0; c < n; c++) {
    let m = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let q = c; q <= n; q++) A[r][q] -= f * A[c][q];
    }
  }
  return A[start - 1][n] / A[start - 1][start - 1];
}

/**
 * 시도 횟수 분포의 분위수. qs 각각에 대해 "이 횟수 안에 목표 도달 확률 >= q"인 최소 횟수.
 * shortcut: 20만 번까지만 따진다. 못 구하면 null, 필요하면 상한을 올린다.
 */
export function attemptQuantiles(start: number, goal: number, cfg: EnhanceConfig, qs: number[], maxSteps = 200000): (number | null)[] {
  if (goal <= start) return qs.map(() => 0);
  const n = goal - 1;
  let v = Array<number>(n + 1).fill(0);
  v[start] = 1;
  const trans = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? [] : transitions(i, cfg)));
  const res: (number | null)[] = qs.map(() => null);
  const maxQ = Math.max(...qs);
  let done = 0;
  for (let s = 1; s <= maxSteps && done < maxQ; s++) {
    const nv = Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      if (!v[i]) continue;
      for (const t of trans[i]) {
        if (t.to >= goal) done += v[i] * t.p;
        else nv[t.to] += v[i] * t.p;
      }
    }
    v = nv;
    qs.forEach((q, k) => res[k] === null && done >= q && (res[k] = s));
  }
  return res;
}

/** i강 시도 1회 비용 = 재료값 + 100% 보호 비용 x 보호 확률. 보호 비용은 확률에 비례(공지 5083: 50%면 절반). */
export const costPerAttempt = (i: number, materialPrice: number, protectPrice: number, cfg: EnhanceConfig) =>
  materialPrice + protectPrice * protectAt(i, cfg);

export const cumOvr = (level: number) => CUM_OVR[level] ?? 0;

/** 난수 주입용: 0 이상 1 미만을 돌려주는 함수 */
export type Rng = () => number;

/** 시드 고정 난수(mulberry32). 테스트와 재현용. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** i강에서 1회 시도한 결과 강화를 뽑는다. */
export function step(i: number, cfg: EnhanceConfig, rng: Rng): number {
  let x = rng();
  const ts = transitions(i, cfg);
  for (const t of ts) {
    if (x < t.p) return t.to;
    x -= t.p;
  }
  return ts[ts.length - 1].to; // 부동소수 오차 대비
}

/** start강에서 goal강에 닿을 때까지 시도한 횟수 */
export function simulate(start: number, goal: number, cfg: EnhanceConfig, rng: Rng): number {
  let cur = start;
  let n = 0;
  while (cur < goal) {
    cur = step(cur, cfg, rng);
    n++;
  }
  return n;
}

/** 강화 배지 색 구간: 1강 무색, 2~4 동, 5~7 은, 8~10 금, 11강 이상 백금. FCGG·FC INFO 배지 색과 같다(docs/reference-audit.md). */
export const gradeTone = (level: number) =>
  level >= 11 ? "plat" : level >= 8 ? "gold" : level >= 5 ? "silver" : level >= 2 ? "bronze" : "";

/** 강화 기록: i번째 시도의 출발·도착 강화 */
export type Path = { from: number[]; to: number[] };

/** start강에서 goal강까지 한 번 강화해 본 기록. maxSteps에서 멈춘다(도착 못 하면 마지막 to < goal). */
export function simulatePath(start: number, goal: number, cfg: EnhanceConfig, rng: Rng, maxSteps = 1_000_000): Path {
  const path: Path = { from: [], to: [] };
  for (let cur = start; cur < goal && path.from.length < maxSteps; ) {
    const to = step(cur, cfg, rng);
    path.from.push(cur);
    path.to.push(to);
    cur = to;
  }
  return path;
}

/**
 * 긴 강화 기록에서 보여 줄 장면(시도 번호, 0부터)을 max개 이하로 고른다.
 * 마지막으로 떨어진 뒤 목표까지 오른 성공(최종 등반)은 모두 넣고, 남는 자리는 실패를 고르게 뽑아 채운다.
 */
export function highlights({ from, to }: Path, max = 10): number[] {
  const n = from.length;
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  let lastDrop = -1;
  for (let i = n - 1; i >= 0; i--) if (to[i] < from[i]) { lastDrop = i; break; }
  const key: number[] = [];
  for (let i = lastDrop + 1; i < n; i++) if (to[i] > from[i]) key.push(i);
  const keep = new Set(key.slice(-max));
  const fails: number[] = [];
  const others: number[] = [];
  for (let i = 0; i < n; i++) if (!keep.has(i)) (to[i] <= from[i] ? fails : others).push(i);
  const pick = (pool: number[], k: number) => {
    for (let j = 0; j < k && j < pool.length; j++) keep.add(pool[Math.floor(((j + 0.5) * pool.length) / Math.min(k, pool.length))]);
  };
  pick(fails, max - keep.size);
  pick(others, max - keep.size);
  return [...keep].sort((a, b) => a - b);
}
