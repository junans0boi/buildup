import { describe, expect, it } from "vitest";
import { parseSquad } from "../squad/squad";
import { matchSquad, nearestFormation, ovrPos, placeStarters, squadFrom, squadLink } from "./lineup";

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
    // 없는 포메이션은 자리가 가장 많이 맞는 포메이션으로
    const near = parseSquad(Object.fromEntries(new URL(squadLink("4-2-3-1-0", XI, (p) => NAMES[p])!, "http://x").searchParams));
    expect(near.formation).toBe("4-2-2-2"); // LAM·CAM·RAM 세 명이 CAM 둘 + ST 자리로
    expect(near.players.filter(Boolean)).toHaveLength(11);
    expect(squadLink(undefined, XI, (p) => NAMES[p])).toBeNull();
  });

  it("경기 기록 → 스쿼드메이커: squadLink와 같은 배치, 후보는 교체 명단 순서, 몰수(11명 아님)는 null", () => {
    const subs = [{ spId: 200000001, position: 28, grade: 5 }, { spId: 200000002, position: 28, grade: 1 }];
    const got = matchSquad([...XI, ...subs], (p) => NAMES[p])!;
    expect(got.formation).toBe("4-2-3-1");
    expect(got.squad).toEqual(squadFrom("4-2-3-1", XI, (p) => NAMES[p]));
    expect(got.bench).toEqual([{ spid: 200000001, lv: 5 }, { spid: 200000002, lv: 1 }]);
    expect(matchSquad(XI.slice(1), (p) => NAMES[p])).toBeNull();
  });

  it("가장 비슷한 포메이션: 넓은 3-5-2(3-2-2-1-2)는 CDM 2·LM·RM·CAM·ST 2가 맞는 쪽", () => {
    expect(nearestFormation(["GK", "CB", "CB", "CB", "CDM", "CDM", "LM", "RM", "CAM", "ST", "ST"], "3-2-2-1-2")).toBe("3-4-1-2");
    expect(nearestFormation(["GK", "LB", "CB", "CB", "RB", "CDM", "CDM", "LM", "RM", "CAM", "ST"], "4-2-2-1-1")).toBe("4-2-2-1-1");
  });
});
