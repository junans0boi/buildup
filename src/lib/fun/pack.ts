/** 팩까기 가림판의 순수 계산. 구획은 게임 화면(영상·이미지 표시 영역) 기준 0~1 비율. */

export type Rect = { x: number; y: number; w: number; h: number };
export type Zone = Rect & { id: string; label: string };

/**
 * FC온라인 팩 결과 화면 기준 기본 구획(복권 칸). 위치는 사용자가 끌어서 맞춘다.
 * 겹치면 뒤에 있는 칸이 클릭을 먼저 받으므로 큰 선수 모델을 맨 앞에 둔다.
 */
export const DEFAULT_ZONES: readonly Zone[] = [
  { id: "model", label: "선수 모델", x: 0.14, y: 0.33, w: 0.15, h: 0.55 },
  { id: "ovr", label: "카드 OVR", x: 0.388, y: 0.2, w: 0.06, h: 0.056 },
  { id: "pos", label: "포지션", x: 0.398, y: 0.268, w: 0.038, h: 0.036 },
  { id: "pay", label: "급여", x: 0.398, y: 0.322, w: 0.038, h: 0.042 },
  { id: "grade", label: "강화", x: 0.38, y: 0.442, w: 0.07, h: 0.062 },
  { id: "season-logo", label: "시즌", x: 0.41, y: 0.52, w: 0.04, h: 0.046 },
  { id: "name", label: "이름", x: 0.452, y: 0.52, w: 0.124, h: 0.046 },
  { id: "nation", label: "국적", x: 0.438, y: 0.582, w: 0.034, h: 0.034 },
  { id: "league", label: "리그", x: 0.48, y: 0.572, w: 0.03, h: 0.06 },
  { id: "club", label: "클럽", x: 0.52, y: 0.58, w: 0.033, h: 0.042 },
  { id: "left-ovr", label: "왼쪽 OVR", x: 0.245, y: 0.45, w: 0.09, h: 0.07 },
  { id: "speed", label: "스피드", x: 0.105, y: 0.535, w: 0.065, h: 0.09 },
  { id: "pass", label: "패스", x: 0.27, y: 0.555, w: 0.065, h: 0.075 },
  { id: "dribble", label: "드리블", x: 0.1, y: 0.64, w: 0.07, h: 0.085 },
  { id: "physical", label: "피지컬", x: 0.27, y: 0.645, w: 0.065, h: 0.08 },
  { id: "right-ovr", label: "오른쪽 OVR", x: 0.655, y: 0.445, w: 0.095, h: 0.085 },
  { id: "value", label: "선수 가치", x: 0.66, y: 0.56, w: 0.2, h: 0.08 },
  { id: "season", label: "시즌 띠", x: 0.265, y: 0.745, w: 0.475, h: 0.06 },
];

export const MIN_ZONE = 0.02;
export const BLOCK_MIN = 32;
export const BLOCK_MAX = 128;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 무대(stage) 안에서 영상이 object-fit: contain으로 그려지는 영역. 매체 크기를 모르면 무대 전체. */
export function contentRect(stageW: number, stageH: number, mediaW: number, mediaH: number): Rect {
  if (!(mediaW > 0 && mediaH > 0 && stageW > 0 && stageH > 0)) return { x: 0, y: 0, w: stageW, h: stageH };
  const s = Math.min(stageW / mediaW, stageH / mediaH);
  const w = mediaW * s;
  const h = mediaH * s;
  return { x: (stageW - w) / 2, y: (stageH - h) / 2, w, h };
}

/** 비율 구획 → 무대 픽셀. */
export function toPx(z: Rect, r: Rect): Rect {
  return { x: r.x + z.x * r.w, y: r.y + z.y * r.h, w: z.w * r.w, h: z.h * r.h };
}

/** 무대 픽셀 점이 들어 있는 구획(나중 것이 위). 없으면 null. */
export function zoneAt<Z extends Rect>(zones: readonly Z[], r: Rect, px: number, py: number): Z | null {
  for (let i = zones.length - 1; i >= 0; i--) {
    const p = toPx(zones[i], r);
    if (px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h) return zones[i];
  }
  return null;
}

/** 픽셀만큼 옮긴 구획. 화면 밖으로 나가지 않게 막는다. */
export function moveZone<Z extends Rect>(z: Z, dxPx: number, dyPx: number, r: Rect): Z {
  return { ...z, x: clamp(z.x + dxPx / r.w, 0, 1 - z.w), y: clamp(z.y + dyPx / r.h, 0, 1 - z.h) };
}

/** 오른쪽 아래 모서리를 픽셀만큼 끈 구획. 최소 크기와 화면 끝을 지킨다. */
export function resizeZone<Z extends Rect>(z: Z, dwPx: number, dhPx: number, r: Rect): Z {
  return { ...z, w: clamp(z.w + dwPx / r.w, MIN_ZONE, 1 - z.x), h: clamp(z.h + dhPx / r.h, MIN_ZONE, 1 - z.y) };
}

/** 저장된 구획을 검증해 읽는다. 깨졌거나 기본 구획과 id가 다르면 기본값. */
export function parseZones(raw: string | null): Zone[] {
  const fallback = DEFAULT_ZONES.map((z) => ({ ...z }));
  if (!raw) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return fallback;
    return DEFAULT_ZONES.map((d) => {
      const s = v.find((x: Partial<Zone> | null) => x?.id === d.id) as Partial<Zone> | undefined;
      const ok = s && [s.x, s.y, s.w, s.h].every((n) => typeof n === "number" && Number.isFinite(n));
      if (!ok) return { ...d };
      const w = clamp(s.w!, MIN_ZONE, 1);
      const h = clamp(s.h!, MIN_ZONE, 1);
      return { ...d, w, h, x: clamp(s.x!, 0, 1 - w), y: clamp(s.y!, 0, 1 - h) };
    });
  } catch {
    return fallback;
  }
}

/** 블록 격자에서 점이 속한 칸. */
export function cellAt(px: number, py: number, size: number): { col: number; row: number } {
  return { col: Math.floor(px / size), row: Math.floor(py / size) };
}

/** 칸의 픽셀 사각형. */
export function cellRect(col: number, row: number, size: number): Rect {
  return { x: col * size, y: row * size, w: size, h: size };
}

/** 선분 위의 점을 step 간격으로 찍는다(빠르게 끌어도 빈틈이 없게). 시작·끝 포함. */
export function dabs(x0: number, y0: number, x1: number, y1: number, step: number): { x: number; y: number }[] {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, step)));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }));
}

/** 선분이 지나가는 블록 칸(중복 없이). */
export function cellsOnSegment(x0: number, y0: number, x1: number, y1: number, size: number) {
  const seen = new Map<string, { col: number; row: number }>();
  for (const p of dabs(x0, y0, x1, y1, size / 4)) {
    const c = cellAt(p.x, p.y, size);
    seen.set(`${c.col},${c.row}`, c);
  }
  return [...seen.values()];
}
