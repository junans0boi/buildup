import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { blockReason, FormatError, parsePlayerAbility, parsePlayerInfo } from "./parse";

// 실제 샘플(.cache/datacenter-samples/PlayerInfo-866202126.html, 저장소에 넣지 않음)에서 필요한 부분만 옮겼다.
const INFO = `<script>DataCenter.GetPlayerAbility(866202126, 1, 0, 0, 0, 0, 0, 0, 0);</script>
<div class="wrap _area_player_ability"></div>
<li><div class="td year">2023 ~ </div>
    <div class="td club">바이에른 뮌헨</div>
    <div class="td rent"></div></li>
<li><div class="td year">2013 ~ 2013</div>
    <div class="td club">레스터 시티</div>
    <div class="td rent">임대</div></li>
<div class="num _area_assenssment">
    7.5<span>(220)</span>
</div>
<p><span class="player">해리 케인 <strong>0</strong>강 선수</span>(이)가</p>`;

describe("parsePlayerInfo", () => {
  it("이름·클럽 경력·구단주 평가를 읽는다", () => {
    expect(parsePlayerInfo(INFO, 866202126)).toEqual({
      spid: 866202126,
      name: "해리 케인",
      rating: { avg: 7.5, count: 220 },
      clubs: [
        { years: "2023 ~", club: "바이에른 뮌헨", loan: false },
        { years: "2013 ~ 2013", club: "레스터 시티", loan: true },
      ],
    });
  });
  it("능력치 영역이 없으면(점검·차단·형식 변경) throw", () => {
    expect(() => parsePlayerInfo("<html>점검 중입니다</html>", 866202126)).toThrow(FormatError);
    expect(() => parsePlayerInfo(INFO, 101000001)).toThrow(FormatError); // 다른 선수 페이지
  });
  const real = "/Volumes/WorkSpace/Project/buildup/.cache/datacenter-samples/PlayerInfo-866202126.html";
  it.skipIf(!existsSync(real))("로컬 원본 샘플도 읽는다", () => {
    const p = parsePlayerInfo(readFileSync(real, "utf8"), 866202126);
    expect(p.name).toBe("해리 케인");
    expect(p.clubs).toHaveLength(8);
  });
});

const abilityHtml = (v: (i: number) => string) =>
  `<ul>${STAT_NAMES.map((n, i) => `<li><span class="txt">${n}</span><span class="value">${v(i)}</span></li>`).join("")}</ul>`;

describe("parsePlayerAbility (샘플 전 임시 형식)", () => {
  it("능력치 이름 뒤 숫자를 34종 모두 읽는다", () => {
    const a = parsePlayerAbility(abilityHtml((i) => String(60 + i)), 1);
    expect(a.stats["속력"]).toBe(60);
    expect(a.stats["가속력"]).toBe(61); // '속력'과 섞이지 않는다
    expect(a.stats["GK 위치 선정"]).toBe(60 + STAT_NAMES.length - 1);
    expect(a.pay).toBeNull();
  });
  it("항목이 빠지거나 숫자가 아니거나 전체 페이지면 throw", () => {
    expect(() => parsePlayerAbility("<div>헤더</div>", 1)).toThrow(FormatError);
    expect(() => parsePlayerAbility(abilityHtml(() => "-"), 1)).toThrow(FormatError);
    expect(() => parsePlayerAbility(`<html>${abilityHtml(() => "70")}</html>`, 1)).toThrow(FormatError);
  });
});

describe("blockReason", () => {
  it("403·429·리다이렉트·다른 상태·캡차·빈 응답을 잡는다", () => {
    expect(blockReason(403, "")).toMatch("403");
    expect(blockReason(429, "")).toMatch("429");
    expect(blockReason(302, "")).toMatch("리다이렉트");
    expect(blockReason(500, "x")).toMatch("500");
    expect(blockReason(200, "<div>reCAPTCHA</div>")).toMatch("캡차");
    expect(blockReason(200, " ")).toMatch("빈");
    expect(blockReason(200, INFO)).toBeNull();
  });
});
