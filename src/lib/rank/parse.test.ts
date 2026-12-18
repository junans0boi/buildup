import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FormatError } from "../datacenter/parse";
import { parsePopProfile, parseProfilePopup, parseRankPage, parseRankSearch, popupSn } from "./parse";

// 실제 응답(2026-12-17): 공식 랭킹 1위 공개 구단주 검색, 없는 구단주명 검색
const TOP1 = readFileSync(new URL("./testdata/rank_inner-top1.html", import.meta.url), "utf8");
const NONE = readFileSync(new URL("./testdata/rank_inner-none.html", import.meta.url), "utf8");

describe("parseRankSearch 실제 응답", () => {
  it("구단주 칸 엠블럼이 지금 등급, 순위·랭킹점수를 읽는다", () => {
    expect(parseRankSearch(TOP1, "KT세비어")).toEqual({ division: 800, rank: 1, points: 3963.29 });
  });
  it("대소문자는 가리지 않는다", () => {
    expect(parseRankSearch(TOP1, "kt세비어")).toMatchObject({ rank: 1 });
  });
  it("1만 위 밖이면 null", () => {
    expect(parseRankSearch(NONE, "zzqq없는구단주xx")).toBeNull();
  });
  it("돌려준 줄의 이름이 다르면 남의 등급을 주지 않는다", () => {
    expect(parseRankSearch(TOP1, "다른사람")).toBeNull();
  });
});

describe("parseRankSearch 형식 오류", () => {
  it("표가 없으면(점검·차단) FormatError", () => {
    expect(() => parseRankSearch("<html>점검 중입니다</html>", "a")).toThrow(FormatError);
  });
  it("모르는 등급 이미지면 FormatError", () => {
    expect(() => parseRankSearch(TOP1.replaceAll("ico_rank0.png", "ico_rank99.png"), "KT세비어")).toThrow(/ico_rank99/);
  });
  it("엠블럼이 없으면 등급만 null", () => {
    const html = TOP1.replace(/<span class="ico_rank"><img src="[^"]*ico_rank0\.png"><\/span>/, "");
    expect(parseRankSearch(html, "KT세비어")).toEqual({ division: null, rank: 1, points: 3963.29 });
  });
});

// 실제 응답(2026-12-17): 랭킹 밖 구단주(감독모드 엠블럼)와 1위 구단주의 프로필 팝업, 없는 구단주명의 프로필 찾기
const MANAGER = readFileSync(new URL("./testdata/profile_popup-manager.html", import.meta.url), "utf8");
const POPTOP = readFileSync(new URL("./testdata/profile_popup-top1.html", import.meta.url), "utf8");
const POPNONE = readFileSync(new URL("./testdata/PopProfile-none.html", import.meta.url), "utf8");

describe("프로필 등급", () => {
  it("302 Location에서 프로필 번호", () => {
    expect(popupSn("/profile/squad/popup/133120556")).toBe(133120556);
    expect(popupSn("https://fconline.nexon.com/profile/squad/popup/32165766")).toBe(32165766);
    expect(popupSn("/login?returnUrl=/profile/squad/popup/1")).toBeNull();
    expect(popupSn(null)).toBeNull();
  });
  it("없는 구단주면 null, 다른 본문은 FormatError", () => {
    expect(parsePopProfile(POPNONE)).toBeNull();
    expect(() => parsePopProfile("<html>점검 중</html>")).toThrow(FormatError);
  });
  it("_m은 감독모드 등급", () => {
    expect(parseProfilePopup(MANAGER)).toEqual({ division: 1100, manager: true });
    expect(parseProfilePopup(POPTOP)).toEqual({ division: 800, manager: false });
  });
  it("구단주 정보는 있는데 엠블럼만 없으면 등급 없음(null)", () => {
    expect(parseProfilePopup(MANAGER.replace(/<div class="rank">[\s\S]*?<\/div>\s*<\/div>/, ""))).toBeNull();
  });
  it("엠블럼이 없거나 모르는 번호면 FormatError", () => {
    expect(() => parseProfilePopup("<html></html>")).toThrow(FormatError);
    expect(() => parseProfilePopup(POPTOP.replace("ico_rank0.png", "ico_rank99.png"))).toThrow(/ico_rank99/);
  });
});

// 실제 응답(2026-12-18) 랭킹 첫 쪽에서 두 줄만 남기고 구단주명을 예시로 바꿈
const PAGE1 = readFileSync(new URL("./testdata/rank_inner-page1.html", import.meta.url), "utf8");
const MPAGE1 = readFileSync(new URL("./testdata/rank_inner-manager-page1.html", import.meta.url), "utf8");

describe("parseRankPage 랭킹 첫 쪽", () => {
  it("공식경기 줄마다 순위·이름·등급·점수·승률·포메이션과 기준 시각을 읽는다", () => {
    const p = parseRankPage(PAGE1);
    expect(p.rows).toHaveLength(2);
    expect(p.rows[0]).toMatchObject({ rank: 1, nickname: "KT세비어", division: 800, winRate: expect.any(Number), formation: expect.stringMatching(/^\d(-\d)+$/) });
    expect(p.rows[1]).toMatchObject({ rank: 2, nickname: "CanIrelyTrustYou" });
    expect(p.asOf).toMatch(/^2026-12-18 \d{2}:00$/);
  });
  it("감독모드 엠블럼(_m)도 같은 등급으로 읽는다", () => {
    expect(parseRankPage(MPAGE1).rows[0]).toMatchObject({ rank: 1, nickname: "CanIrelyTrustYou", division: 800, points: 4622.23, winRate: 53.7, formation: "4-1-2-3" });
  });
  it("표가 없거나 줄이 없으면 FormatError", () => {
    expect(() => parseRankPage("<html>점검</html>")).toThrow(FormatError);
    expect(() => parseRankPage(NONE)).toThrow(FormatError);
  });
});
