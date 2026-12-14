import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZONES, MIN_ZONE, cellAt, cellRect, cellsOnSegment, contentRect, dabs, moveZone, parseZones, resizeZone, toPx, zoneAt,
} from "./pack";

describe("contentRect", () => {
  it("16:9 영상을 더 넓은 무대에 넣으면 좌우 여백", () => {
    expect(contentRect(2000, 900, 1920, 1080)).toEqual({ x: 200, y: 0, w: 1600, h: 900 });
  });
  it("더 높은 무대면 위아래 여백", () => {
    expect(contentRect(1600, 1000, 1600, 900)).toEqual({ x: 0, y: 50, w: 1600, h: 900 });
  });
  it("매체 크기를 모르면 무대 전체", () => {
    expect(contentRect(800, 600, 0, 0)).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });
});

describe("구획 좌표", () => {
  const r = { x: 100, y: 50, w: 1000, h: 500 };
  it("비율 → 픽셀", () => {
    expect(toPx({ x: 0.5, y: 0.2, w: 0.1, h: 0.4 }, r)).toEqual({ x: 600, y: 150, w: 100, h: 200 });
  });
  it("점이 든 구획을 찾고, 겹치면 나중 것", () => {
    const zs = [{ id: "a", x: 0, y: 0, w: 0.5, h: 0.5 }, { id: "b", x: 0.25, y: 0.25, w: 0.5, h: 0.5 }];
    expect(zoneAt(zs, r, 150, 60)?.id).toBe("a");
    expect(zoneAt(zs, r, 400, 200)?.id).toBe("b");
    expect(zoneAt(zs, r, 1090, 540)).toBeNull();
  });
  it("옮겨도 화면 밖으로 안 나감", () => {
    const z = { x: 0.8, y: 0.1, w: 0.1, h: 0.1 };
    const a = moveZone(z, 500, -500, r);
    expect(a.x).toBeCloseTo(0.9);
    expect(a.y).toBe(0);
    const b = moveZone(z, -100, 50, r);
    expect(b.x).toBeCloseTo(0.7);
    expect(b.y).toBeCloseTo(0.2);
  });
  it("크기 조절은 최소 크기와 화면 끝을 지킴", () => {
    const z = { x: 0.8, y: 0.5, w: 0.1, h: 0.1 };
    const a = resizeZone(z, 1000, -1000, r);
    expect(a.w).toBeCloseTo(0.2);
    expect(a.h).toBe(MIN_ZONE);
  });
});

describe("parseZones", () => {
  it("없거나 깨지면 기본값", () => {
    expect(parseZones(null)).toEqual(DEFAULT_ZONES);
    expect(parseZones("{oops")).toEqual(DEFAULT_ZONES);
    expect(parseZones('{"a":1}')).toEqual(DEFAULT_ZONES);
  });
  it("저장값은 id로 맞추고 이름은 기본값, 범위는 다시 자름", () => {
    const zs = parseZones(JSON.stringify([{ id: "season", label: "x", x: 0.9, y: 0.1, w: 0.3, h: 0.2 }, { id: "ovr", x: "a" }]));
    expect(zs).toHaveLength(DEFAULT_ZONES.length);
    expect(zs[0]).toMatchObject({ id: "season", label: "시즌 띠", y: 0.1, w: 0.3, h: 0.2 });
    expect(zs[0].x).toBeCloseTo(0.7);
    expect(zs[1]).toEqual(DEFAULT_ZONES[1]);
  });
});

describe("블록 격자", () => {
  it("칸 인덱스와 사각형", () => {
    expect(cellAt(63.9, 64, 64)).toEqual({ col: 0, row: 1 });
    expect(cellRect(2, 3, 32)).toEqual({ x: 64, y: 96, w: 32, h: 32 });
  });
  it("빠르게 끌어도 지나간 칸을 빠짐없이", () => {
    const cs = cellsOnSegment(10, 10, 300, 10, 64);
    expect(cs.map((c) => c.col)).toEqual([0, 1, 2, 3, 4]);
    expect(cs.every((c) => c.row === 0)).toBe(true);
  });
  it("dabs는 시작과 끝을 포함", () => {
    const d = dabs(0, 0, 10, 0, 4);
    expect(d[0]).toEqual({ x: 0, y: 0 });
    expect(d.at(-1)).toEqual({ x: 10, y: 0 });
    expect(d).toHaveLength(4);
  });
});
