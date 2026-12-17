import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { abilityHtml } from "./fixtures";
import { blockReason, FormatError, parseCardDetails, parsePlayerAbility, parsePlayerInfo, parseTeamColors } from "./parse";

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

describe("parsePlayerAbility", () => {
  it("능력치 34종, 포지션별 OVR, 포지션·급여·체격·발·특성을 읽는다", () => {
    const a = parsePlayerAbility(abilityHtml((i) => String(60 + i)), 1);
    expect(a.stats["속력"]).toBe(60);
    expect(a.stats["가속력"]).toBe(61);
    expect(a.stats["중거리 슛"]).toBe(60 + STAT_NAMES.indexOf("중거리 슛")); // 특성 "중거리 슛 선호"와 섞이지 않는다
    expect(a.stats["발리 슛"]).toBe(60 + STAT_NAMES.indexOf("발리 슛"));
    expect(a.positionOvr).toMatchObject({ ST: 80, SW: 93, GK: 95 });
    expect(a).toMatchObject({ position: "ST", pay: 34, height: 188, weight: 86, foot: { left: 5, right: 5, main: "R" }, traits: ["중거리 슛 선호"] });
  });
  it("항목이 빠지거나 두 번 나오거나 전체 페이지면 throw", () => {
    expect(() => parsePlayerAbility("<div>헤더</div>", 1)).toThrow(FormatError);
    expect(() => parsePlayerAbility(abilityHtml((i) => String(60 + i), abilityHtml(() => "70")), 1)).toThrow(FormatError);
    expect(() => parsePlayerAbility(`<html>${abilityHtml(() => "70")}</html>`, 1)).toThrow(FormatError);
  });
  it("팀컬러: 소속·관계를 읽고 제목 줄(0)과 강화 팀컬러는 뺀다. 영역이 없으면 null", () => {
    // 케인 샘플(2026-12-10)의 구조를 줄였다.
    const item = (k: string, id: number, name: string) => `<li><a class="selector_item ${k}${id}" data-no="${id}" onclick="x(1, 0, ${id});">${name}</a></li>`;
    const tc = `<div class="teamcolor_selector_wrap"><div class="en_selector"><div class="tit">팀컬러</div>
<div class="en"><div class="en_wrap selector_wrap"><ul>${item("tdefault", 0, "강화 팀컬러")}</ul></div></div>
<div class="tdefault"><div class="tdefault_wrap selector_wrap"><ul>${item("tdefault", 0, "소속 팀컬러")}${item("tdefault", 2006, "잉글랜드")}${item("tdefault", 1010, "바이에른 뮌헨")}</ul></div></div>
<div class="tspecial"><div class="tspecial_wrap selector_wrap"><ul>${item("tspecial", 0, "관계 팀컬러")}${item("tspecial", 40731, "바이에른 뮌헨 뉴 공격  트리오")}</ul></div></div></div></div>`;
    expect(parsePlayerAbility(abilityHtml((i) => String(60 + i), tc), 1).teamColors).toEqual([
      { id: 2006, name: "잉글랜드", kind: "belong" },
      { id: 1010, name: "바이에른 뮌헨", kind: "belong" },
      { id: 40731, name: "바이에른 뮌헨 뉴 공격 트리오", kind: "relation" },
    ]);
    expect(parseTeamColors(abilityHtml(() => "70"))).toBeNull();
  });
  it("카드 정보: 출생·체격·개인기·명성·리그·클럽·국적. 없으면 null", () => {
    // 케인 샘플(2026-12-10)에서 그대로 옮겼다.
    const info = `<div class="playerCardInfoSort">
  <div class="nation">
<img src="https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/countries/smallflags/14.png" alt=""></div>
<div class="league">
<img src="https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/league/dark/ca/d19.png" alt=""></div>
<div class="team">
<img src="https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/crests/dark/small/d21.png" alt=""></div>
</div>
<div class="info_line info_etc">
    <span class="etc birth">1993.07.28</span>
    <span class="etc physical">보통(고유)</span>
    <span class="etc skill">
        <span>★★★</span>☆☆☆
    </span>
    <span class="etc season">레전더리</span>
</div>
<div class="info_line info_team">
    <div class="etc team">
            <span class="img">
                <img src="https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/crests/light/small/l21.png"
                     alt="">
            </span>
        <span class="txt">바이에른 뮌헨</span>
    </div>
    <div class="etc nation">
        <span class="img">
            <img src="https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/countries/smallflags/14.png"
                 alt="">
        </span>
        <span class="txt">
            잉글랜드
        </span>
    </div>
</div>`;
    const want = { birth: "1993-07-28", physique: "보통(고유)", skillMove: 3, reputation: "레전더리", leagueId: 19, club: { id: 21, name: "바이에른 뮌헨" }, nation: { id: 14, name: "잉글랜드" } };
    expect(parsePlayerAbility(abilityHtml((i) => String(60 + i), info), 1).details).toEqual(want);
    expect(parseCardDetails(abilityHtml(() => "70"))).toEqual({ birth: null, physique: null, skillMove: null, reputation: null, leagueId: null, club: null, nation: null });
  });
  const real = "/Volumes/WorkSpace/Project/buildup/.cache/datacenter-samples/PlayerAbility-866202126.html";
  it.skipIf(!existsSync(real))("로컬 원본 샘플: 팀컬러 소속 6개·관계 13개", () => {
    const t = parseTeamColors(readFileSync(real, "utf8"))!;
    expect(t.filter((x) => x.kind === "belong").map((x) => x.id)).toEqual([2006, 1010, 90000000, 1002, 1007, 30018]);
    expect(t.filter((x) => x.kind === "relation")).toHaveLength(13);
  });
  it.skipIf(!existsSync(real))("로컬 원본 샘플: 카드 정보", () => {
    expect(parseCardDetails(readFileSync(real, "utf8"))).toEqual({
      birth: "1993-07-28", physique: "보통(고유)", skillMove: 3, reputation: "레전더리", leagueId: 19, club: { id: 21, name: "바이에른 뮌헨" }, nation: { id: 14, name: "잉글랜드" },
    });
  });
  it.skipIf(!existsSync(real))("로컬 원본 샘플: 우리 OVR 공식이 넥슨 포지션별 OVR과 같다(SW 제외)", async () => {
    const { calcOvr, VERIFIED_POSITIONS } = await import("../ovr");
    const a = parsePlayerAbility(readFileSync(real, "utf8"), 866202126);
    for (const p of VERIFIED_POSITIONS) {
      const key = ({ LF: "CF", RF: "CF" } as Record<string, string>)[p] ?? p;
      expect([p, calcOvr(a.stats, p)]).toEqual([p, a.positionOvr[key]]);
    }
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
