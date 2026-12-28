import { describe, expect, it } from "vitest";
import { maintenanceState, minutesOf, titlesOf } from "./maintenance";

const at = (iso: string) => new Date(`${iso}Z`); // 한국 벽시계 값
const PLANNED = "12/17(목) 정기점검 (오전 4시 ~ 오전 11시 30분)";

describe("정기점검 판단", () => {
  it("시각 읽기", () => {
    expect(minutesOf("오전 4시")).toBe(240);
    expect(minutesOf("낮 12시")).toBe(720);
    expect(minutesOf("오후 1시 30분")).toBe(810);
    expect(minutesOf("오전 2시 30분 ")).toBe(150);
    expect(minutesOf("곧")).toBeNull();
  });

  it("오늘 점검 전·중·끝", () => {
    expect(maintenanceState([PLANNED], at("2026-12-17T03:00"))).toBe("before");
    expect(maintenanceState([PLANNED], at("2026-12-17T10:00"))).toBe("during");
    expect(maintenanceState([PLANNED], at("2026-12-17T11:30"))).toBe("done");
  });

  it("완료·조기 오픈 표시면 끝난 것", () => {
    expect(maintenanceState([`(조기 오픈, 추가) ${PLANNED}`], at("2026-12-17T09:00"))).toBe("done");
    expect(maintenanceState([`(완료, 10번 추가) ${PLANNED}`], at("2026-12-17T09:00"))).toBe("done");
    expect(maintenanceState([`(14번 추가) ${PLANNED}`], at("2026-12-17T09:00"))).toBe("during");
  });

  it("다른 날이거나 미진행 안내면 점검 없음", () => {
    expect(maintenanceState([PLANNED], at("2026-12-18T09:00"))).toBe("none");
    expect(maintenanceState(["9/24(목) 정기점검 미진행 안내"], at("2026-09-24T09:00"))).toBe("none");
  });

  it("공지 HTML에서 제목 뽑기", () => {
    const html = `<span class="tit">(완료, 수정) 12/23(수) 정기점검 (오전 5시 ~ 낮 12시)</span><span class="td subject">공지 제목  </span>`;
    expect(titlesOf(html)).toEqual(["(완료, 수정) 12/23(수) 정기점검 (오전 5시 ~ 낮 12시)", "공지 제목"]);
  });
});
