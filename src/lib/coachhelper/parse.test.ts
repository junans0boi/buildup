import { describe, expect, it } from "vitest";
import { FormatError, parseCoachHelper, updatedLabel } from "./parse";

// 앱 스크립트가 읽는 구조로 만든 예시(실제 응답 샘플 아님)
const POS = JSON.stringify({
  ResultCode: 1, ResultMsg: "성공",
  ResultData: {
    GroupList: [{ rank: 1, ids: [{ id: 0, name: "근거리 슛 향상" }, { id: 28, name: "침투 요청에 즉각 반응" }, { id: 30, name: "퍼스트 터치 후 바로 이동" }], ratio: 0.214 }],
    SingleList: [{ id: 0, name: "근거리 슛 향상", ratio: 0.61 }],
    TraitList_11: [{ id: 12, name: "능숙한 몸 싸움", ratio: 0.33 }],
    TraitList_8: [{ id: 52, name: "라인 브레이커", ratio: 0.4 }],
    TraitList_5: [{ id: 13, name: "예리한 감아차기", ratio: 0.25 }, { id: 27, name: "패스 마스터", ratio: 0.1 }],
    updatedate: "2026-12-11 10:00:00",
  },
});

describe("코치헬퍼 파서", () => {
  it("포지션 응답을 읽는다", () => {
    const r = parseCoachHelper(POS, "ST");
    expect(r.combos).toEqual([{ rank: 1, names: ["근거리 슛 향상", "침투 요청에 즉각 반응", "퍼스트 터치 후 바로 이동"], ratio: 0.214 }]);
    expect(r.coaches[0]).toEqual({ id: 0, name: "근거리 슛 향상", ratio: 0.61 });
    expect(r.t11[0].name).toBe("능숙한 몸 싸움");
    expect(r.t8[0].name).toBe("라인 브레이커");
    expect(r.t5.map((x) => x.name)).toEqual(["예리한 감아차기", "패스 마스터"]);
    expect(updatedLabel(r.updated)).toBe("2026.12.11");
  });
  it("선수 응답은 조합 없이 특성만, ResultCode 문자열도 받는다", () => {
    const r = parseCoachHelper(JSON.stringify({ ResultCode: "1", ResultData: { PlayerInfo: { spid: 1 }, TraitList_11: [], TraitList_8: [], TraitList_5: [{ id: 5, name: "강철몸", ratio: 0.5 }] } }), "선수");
    expect(r.combos).toEqual([]);
    expect(r.t5).toHaveLength(1);
  });
  it("HTML·실패 코드·목록 없음·이상한 비율은 FormatError", () => {
    expect(() => parseCoachHelper("<html>점검</html>", "ST")).toThrow(FormatError);
    expect(() => parseCoachHelper(JSON.stringify({ ResultCode: -1, ResultMsg: "데이터가 없습니다." }), "ST")).toThrow(/ResultCode -1/);
    expect(() => parseCoachHelper(JSON.stringify({ ResultCode: 1, ResultData: { foo: 1 } }), "ST")).toThrow(/모두 없습니다/);
    expect(() => parseCoachHelper(JSON.stringify({ ResultCode: 1, ResultData: { TraitList_5: [{ name: "x", ratio: 30 }] } }), "ST")).toThrow(/0~1/);
  });
});
