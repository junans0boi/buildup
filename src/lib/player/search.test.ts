import { describe, expect, it } from "vitest";
import { buildSearchQuery, escapeLike, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName } from "./search";

describe("parseSearchParams", () => {
  it("기본값", () => expect(parseSearchParams({})).toEqual({ q: "", classId: null, page: 1 }));
  it("값 정리", () => expect(parseSearchParams({ q: "  케인 ", class: "300", page: "3" })).toEqual({ q: "케인", classId: 300, page: 3 }));
  it("이상한 값은 기본값", () => {
    expect(parseSearchParams({ class: "abc", page: "-2" })).toMatchObject({ classId: null, page: 1 });
    expect(parseSearchParams({ page: "1.5" }).page).toBe(1);
    expect(parseSearchParams({ q: ["a", "b"] }).q).toBe("a");
  });
});

describe("buildSearchQuery", () => {
  it("와일드카드를 이스케이프하고 값은 바인딩한다", () => {
    expect(escapeLike("a%b_c\\")).toBe("a\\%b\\_c\\\\");
    const { sql, values } = buildSearchQuery({ q: "50%", classId: 300, page: 2 });
    expect(sql).toContain("p.name ilike $1");
    expect(sql).toContain("p.class_id = $2");
    expect(values).toEqual(["%50\\%%", 300, "50%", PAGE_SIZE, PAGE_SIZE]);
  });
  it("조건이 없으면 where 없음", () => expect(buildSearchQuery({ q: "", classId: null, page: 1 }).sql).not.toContain("where"));
});

describe("보조 함수", () => {
  it("shortClassName", () => {
    expect(shortClassName("26 LIVE (26 LIVE)")).toBe("26 LIVE");
    expect(shortClassName("BTB (Best of the Best)")).toBe("BTB (Best of the Best)");
    expect(shortClassName(null)).toBe("?");
  });
  it("pageHref", () => {
    expect(pageHref({ q: "케인", classId: null, page: 1 }, 1)).toBe("/player?q=%EC%BC%80%EC%9D%B8");
    expect(pageHref({ q: "", classId: 300, page: 1 }, 2)).toBe("/player?class=300&page=2");
    expect(pageHref({ q: "", classId: null, page: 1 }, 1)).toBe("/player");
  });
});

describe("playerImageUrl", () => {
  it("시즌 번호를 떼고 pid로 사진 주소를 만든다", () => {
    expect(playerImageUrl(300268438)).toMatch(/\/p268438\.png$/);
  });
});
