import { describe, expect, it } from "vitest";
import { parseSquad } from "../squad/squad";
import { ovrPos, placeStarters, squadLink } from "./lineup";

// 4-2-3-1: GK, LB LCB RCB RB, LDM RDM, LAM CAM RAM, ST (meta_position 번호)
const NAMES: Record<number, string> = { 0: "GK", 3: "RB", 4: "RCB", 6: "LCB", 7: "LB", 9: "RDM", 11: "LDM", 17: "RAM", 18: "CAM", 19: "LAM", 25: "ST" };
const XI = Object.keys(NAMES).map((p, i) => ({ spId: 100000000 + i, position: Number(p), grade: i + 1 }));

describe("lineup", () => {
  it("넥슨 포지션 이름을 OVR 자리로", () => {
    expect(ovrPos("LCB")).toBe("CB");
    expect(ovrPos("RDM")).toBe("CDM");
    expect(ovrPos("LAM")).toBe("CAM");
    expect(ovrPos("RS")).toBe("ST");
    expect(ovrPos("LW")).toBe("LW");
    expect(ovrPos("SUB")).toBeNull();
  });

  it("줄별로 위에서 아래, 왼쪽에서 오른쪽", () => {
    const at = new Map(placeStarters(XI).map((p) => [NAMES[p.position], p]));
    expect(at.get("ST")!.y).toBeLessThan(at.get("CAM")!.y);
    expect(at.get("GK")).toMatchObject({ x: 50, y: 90 });
    expect(at.get("LB")!.x).toBeLessThan(at.get("RB")!.x);
    expect(at.get("LAM")!.x).toBeLessThan(at.get("RAM")!.x);
  });

  it("스쿼드메이커 주소: 지원 포메이션만, 11명 모두 강화 그대로", () => {
    const href = squadLink("4-2-3-1", XI, (p) => NAMES[p])!;
    const sq = parseSquad(Object.fromEntries(new URL(href, "http://x").searchParams));
    expect(sq.formation).toBe("4-2-3-1");
    expect(sq.players.filter(Boolean)).toHaveLength(11);
    // GK 자리(마지막)에 GK, ST 자리(처음)에 ST
    expect(sq.players[10]).toEqual({ spid: XI[0].spId, lv: XI[0].grade });
    expect(sq.players[0]?.spid).toBe(XI.find((p) => p.position === 25)!.spId);
    // CAM 자리(2번)에는 가운데 CAM, LW·RW 자리에는 LAM·RAM
    const at = (pos: number) => XI.find((p) => p.position === pos)!.spId;
    expect([sq.players[1]?.spid, sq.players[2]?.spid, sq.players[3]?.spid]).toEqual([at(19), at(18), at(17)]);
    expect(squadLink("3-3-3-1", XI, (p) => NAMES[p])).toBeNull();
  });
});
