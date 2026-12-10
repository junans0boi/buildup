import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { canModify, parseFormation, parseId, parseSpids, validateComment, validateNickname, validatePost, waitSeconds, writerError } from "./rules";

describe("권한", () => {
  it("본인만 고치거나 지울 수 있다", () => {
    expect(canModify(3, 3)).toBe(true);
    expect(canModify(4, 3)).toBe(false);
    expect(canModify(null, 3)).toBe(false);
    expect(canModify(undefined, 3)).toBe(false);
  });
  it("로그인과 닉네임이 있어야 쓸 수 있다", () => {
    expect(writerError(null)).toBe("로그인이 필요해요.");
    expect(writerError({ id: 1, nickname: null })).toBe("닉네임을 먼저 정해 주세요.");
    expect(writerError({ id: 1, nickname: "구단주" })).toBeNull();
  });
});

describe("검증", () => {
  const ok = { title: "  첫  스쿼드 ", body: "평가 부탁해요\r\n고마워요", formation: "4-2-3-1", spids: "101000001, 101000002 101000001" };
  it("앞뒤 공백·줄바꿈을 정리하고 겹친 선수는 하나로", () => {
    expect(validatePost(ok)).toEqual({ ok: true, value: { title: "첫 스쿼드", body: "평가 부탁해요\n고마워요", formation: "4-2-3-1", spids: [101000001, 101000002] } });
  });
  it("빈 제목·내용, 너무 긴 글을 막는다", () => {
    expect(validatePost({ ...ok, title: "   " }).ok).toBe(false);
    expect(validatePost({ ...ok, body: "\u0000\u0007" }).ok).toBe(false);
    expect(validatePost({ ...ok, title: "가".repeat(61) }).ok).toBe(false);
    expect(validatePost({ ...ok, body: "가".repeat(2001) }).ok).toBe(false);
    expect(validatePost({ ...ok, body: "가".repeat(2000) }).ok).toBe(true);
  });
  it("포메이션은 합이 10인 형식만", () => {
    expect(parseFormation("")).toEqual({ ok: true, value: null });
    expect(parseFormation("4-4-2").ok).toBe(true);
    expect(parseFormation("4-4-3").ok).toBe(false);
    expect(parseFormation("442").ok).toBe(false);
    expect(parseFormation("<script>").ok).toBe(false);
  });
  it("선수 번호는 숫자만, 11명까지", () => {
    expect(parseSpids("abc").ok).toBe(false);
    expect(parseSpids("1; drop table users").ok).toBe(false);
    expect(parseSpids(Array.from({ length: 12 }, (_, i) => 101000000 + i).join(",")).ok).toBe(false);
    expect(parseSpids(Array.from({ length: 11 }, (_, i) => 101000000 + i).join(",")).ok).toBe(true);
  });
  it("선수만 있고 포메이션이 없으면 막는다", () => {
    expect(validatePost({ ...ok, formation: "" }).ok).toBe(false);
    expect(validatePost({ ...ok, formation: "", spids: "" }).ok).toBe(true);
  });
  it("댓글·닉네임", () => {
    expect(validateComment(" 좋아요 ")).toEqual({ ok: true, value: "좋아요" });
    expect(validateComment("가".repeat(501)).ok).toBe(false);
    expect(validateNickname("빌드업_1").ok).toBe(true);
    expect(validateNickname("a").ok).toBe(false);
    expect(validateNickname("<b>hi</b>").ok).toBe(false);
  });
  it("글 번호는 양의 정수 문자열만", () => {
    expect(parseId("12")).toBe(12);
    expect(parseId("0")).toBeNull();
    expect(parseId("1 or 1=1")).toBeNull();
    expect(parseId(null)).toBeNull();
  });
  it("마크업은 화면에 글자 그대로 나간다(React 이스케이프)", () => {
    const v = validatePost({ ...ok, body: '<img src=x onerror="alert(1)">' });
    expect(v.ok).toBe(true);
    const html = renderToStaticMarkup(createElement("p", null, v.ok ? v.value.body : ""));
    expect(html).toBe("<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>");
  });
});

describe("작성 빈도 제한", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("처음 쓰면 기다리지 않는다", () => expect(waitSeconds(null, now, 60)).toBe(0));
  it("간격 안이면 남은 초", () => expect(waitSeconds(new Date("2026-12-10T11:59:20Z"), now, 60)).toBe(20));
  it("간격이 지나면 0", () => expect(waitSeconds(new Date("2026-12-10T11:59:00Z"), now, 60)).toBe(0));
});
