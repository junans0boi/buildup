import { describe, expect, it } from "vitest";
import { AUTO_HIDE_REPORTS, isAdminEmail, isReportReason, parseAdminEmails, REPORT_GAP_SECONDS, reportError, shouldAutoHide } from "./rules";

const me = { id: 1, nickname: "구단주" };
const now = new Date("2026-12-10T12:00:00Z");
const ok = { ownerId: 2, alreadyReported: false, lastReportAt: null, now };

describe("신고 권한", () => {
  it("로그인하고 닉네임이 있어야 신고할 수 있다", () => {
    expect(reportError(null, ok)).toBe("로그인이 필요해요.");
    expect(reportError({ id: 1, nickname: null }, ok)).toBe("닉네임을 먼저 정해 주세요.");
    expect(reportError(me, ok)).toBeNull();
  });
  it("내 글·댓글과 없는 대상은 신고할 수 없다", () => {
    expect(reportError(me, { ...ok, ownerId: 1 })).toMatch("내가 쓴");
    expect(reportError(me, { ...ok, ownerId: null })).toMatch("찾을 수 없어요");
  });
  it("같은 대상을 두 번 신고할 수 없다", () => {
    expect(reportError(me, { ...ok, alreadyReported: true })).toMatch("이미 신고");
  });
  it("신고 사이 간격을 지켜야 한다", () => {
    const at = (s: number) => new Date(now.getTime() - s * 1000);
    expect(reportError(me, { ...ok, lastReportAt: at(5) })).toMatch(`${REPORT_GAP_SECONDS - 5}초 뒤`);
    expect(reportError(me, { ...ok, lastReportAt: at(REPORT_GAP_SECONDS) })).toBeNull();
  });
  it("사유는 정해진 것만", () => {
    expect(isReportReason("spam")).toBe(true);
    expect(isReportReason("toString")).toBe(false);
    expect(isReportReason(null)).toBe(false);
  });
});

describe("자동 숨김", () => {
  it(`처리 안 된 신고 ${AUTO_HIDE_REPORTS}건부터 숨긴다`, () => {
    expect(shouldAutoHide(AUTO_HIDE_REPORTS - 1)).toBe(false);
    expect(shouldAutoHide(AUTO_HIDE_REPORTS)).toBe(true);
    expect(shouldAutoHide(AUTO_HIDE_REPORTS + 5)).toBe(true);
  });
});

describe("운영자", () => {
  const admins = parseAdminEmails(" Boss@Example.com, ,mod@x.kr ");
  it("ADMIN_EMAILS를 쉼표로 나누고 대소문자·공백을 무시한다", () => {
    expect(admins).toEqual(["boss@example.com", "mod@x.kr"]);
    expect(isAdminEmail("boss@example.com", admins)).toBe(true);
    expect(isAdminEmail(" MOD@X.KR", admins)).toBe(true);
  });
  it("목록에 없거나 이메일이 없거나 목록이 비면 운영자가 아니다", () => {
    expect(isAdminEmail("other@example.com", admins)).toBe(false);
    expect(isAdminEmail(null, admins)).toBe(false);
    expect(isAdminEmail("", [""])).toBe(false);
    expect(isAdminEmail("boss@example.com", parseAdminEmails(undefined))).toBe(false);
    expect(isAdminEmail("boss@example.com", parseAdminEmails(""))).toBe(false);
  });
});
