import { describe, expect, it } from "vitest";
import { buildSearchQuery, escapeLike, hasAbilityFilter, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName, type SearchParams } from "./search";

const NONE = { pos: null, ovrMin: null, ovrMax: null, payMin: null, payMax: null, foot: null, trait: null };
const sp = (p: Partial<SearchParams>): SearchParams => ({ q: "", classId: null, page: 1, lv: 1, adapt: 1, ...NONE, ...p });

describe("parseSearchParams", () => {
  it("기본값", () => expect(parseSearchParams({})).toEqual(sp({})));
  it("값 정리", () => expect(parseSearchParams({ q: "  케인 ", class: "300", page: "3" })).toEqual(sp({ q: "케인", classId: 300, page: 3 })));
  it("이상한 값은 기본값", () => {
    expect(parseSearchParams({ class: "abc", page: "-2" })).toMatchObject({ classId: null, page: 1 });
    expect(parseSearchParams({ page: "1.5" }).page).toBe(1);
    expect(parseSearchParams({ q: ["a", "b"] }).q).toBe("a");
  });
  it("능력치 필터", () => {
    expect(parseSearchParams({ pos: "ST", ovrMin: "110", ovrMax: "130", payMin: "20", payMax: "30", foot: "L", trait: " 파워 헤더 " }))
      .toEqual(sp({ pos: "ST", ovrMin: 110, ovrMax: 130, payMin: 20, payMax: 30, foot: "L", trait: "파워 헤더" }));
    expect(parseSearchParams({ pos: "XX", ovrMin: "0", payMax: "100", foot: "B", trait: "" })).toEqual(sp({}));
  });
});

describe("buildSearchQuery", () => {
  it("와일드카드를 이스케이프하고 값은 바인딩한다", () => {
    expect(escapeLike("a%b_c\\")).toBe("a\\%b\\_c\\\\");
    const { sql, values } = buildSearchQuery(sp({ q: "50%", classId: 300, page: 2 }));
    expect(sql).toContain("p.name ilike $2");
    expect(sql).toContain("p.class_id = $3");
    expect(values).toEqual([null, "%50\\%%", 300, "50%", PAGE_SIZE, PAGE_SIZE]);
    expect(sql).not.toContain("ovr desc");
  });
  it("강화·적응도를 고르면 OVR 필터를 그만큼 옮긴다(9강 +17, 적응도 5 +4)", () => {
    expect(parseSearchParams({ lv: "9", a: "5" })).toMatchObject({ lv: 9, adapt: 5 });
    expect(parseSearchParams({ lv: "14", a: "0" })).toMatchObject({ lv: 1, adapt: 1 });
    expect(buildSearchQuery(sp({ ovrMin: 140, ovrMax: 150, lv: 9, adapt: 5 })).values.slice(1, 3)).toEqual([119, 129]);
    expect(pageHref(sp({ lv: 9, adapt: 5 }), 2)).toBe("/player?lv=9&a=5&page=2");
  });
  it("조건이 없으면 where 없음", () => expect(buildSearchQuery(sp({})).sql).not.toContain("where"));
  it("능력치 필터는 수집된 카드만, OVR 높은 순", () => {
    const { sql, values } = buildSearchQuery(sp({ pos: "CB", ovrMin: 100, payMax: 25, foot: "R", trait: "강철몸" }));
    expect(sql).toContain("d.spid is not null");
    expect(sql).toContain("d.position = $1");
    expect(sql).toContain("(d.position_ovr ->> coalesce($1::text, d.position))::int >= $2");
    expect(sql).toContain("d.pay <= $3");
    expect(sql).toContain("d.foot = $4");
    expect(sql).toContain("$5 = any(d.traits)");
    expect(sql).toContain("ovr desc nulls last");
    expect(values).toEqual(["CB", 100, 25, "R", "강철몸", "", PAGE_SIZE, 0]);
  });
});

describe("보조 함수", () => {
  it("shortClassName", () => {
    expect(shortClassName("26 LIVE (26 LIVE)")).toBe("26 LIVE");
    expect(shortClassName("BTB (Best of the Best)")).toBe("BTB (Best of the Best)");
    expect(shortClassName(null)).toBe("?");
  });
  it("pageHref", () => {
    expect(pageHref(sp({ q: "케인" }), 1)).toBe("/player?q=%EC%BC%80%EC%9D%B8");
    expect(pageHref(sp({ classId: 300 }), 2)).toBe("/player?class=300&page=2");
    expect(pageHref(sp({}), 1)).toBe("/player");
    expect(pageHref(sp({ pos: "ST", ovrMin: 120, foot: "L" }), 2)).toBe("/player?pos=ST&ovrMin=120&foot=L&page=2");
  });
  it("hasAbilityFilter", () => {
    expect(hasAbilityFilter(sp({ q: "케인" }))).toBe(false);
    expect(hasAbilityFilter(sp({ payMax: 20 }))).toBe(true);
  });
});

describe("playerImageUrl", () => {
  it("시즌 번호를 떼고 pid로 사진 주소를 만든다", () => {
    expect(playerImageUrl(300268438)).toMatch(/\/p268438\.png$/);
  });
});
