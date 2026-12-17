import { describe, expect, it } from "vitest";
import { activeCount, MAX_PAGES, buildSearchQuery, detailOptions, escapeLike, hasAbilityFilter, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName, sortTraits, toQuery } from "./search";

const base = parseSearchParams({});

describe("parseSearchParams", () => {
  it("기본값", () => {
    expect(base).toMatchObject({ q: "", classIds: [], page: 1, lv: 1, adapt: 1, positions: [], abilities: [], traits: [], tc: null, ovr: { min: null, max: null } });
    expect(activeCount(base)).toBe(0);
  });
  it("값 정리", () => {
    expect(parseSearchParams({ q: "  케인 ", class: ["300", "300", "abc", "814"], page: "3" })).toMatchObject({ q: "케인", classIds: [300, 814], page: 3 });
    expect(parseSearchParams({ page: "1.5", q: ["a", "b"] })).toMatchObject({ page: 1, q: "a" });
  });
  it("슬라이더 끝값은 조건이 아니다", () => {
    expect(parseSearchParams({ ovrMin: "0", ovrMax: "200", payMin: "4", payMax: "99", hMin: "140", wMax: "200" })).toEqual(base);
    expect(parseSearchParams({ ovrMin: "120", ovrMax: "300", payMax: "30" })).toMatchObject({ ovr: { min: 120, max: null }, pay: { min: null, max: 30 } });
  });
  it("포지션 칸·세부 능력·특성·주발", () => {
    const p = parseSearchParams({ pos: ["ST", "XX", "CF"], ab1: "속력", ab1Min: "120", ab2: "없는능력", ab2Min: "100", t1: "강철몸", t3: "강철몸", nt1: "유리몸", foot: "L", weak: "4", tc: "1010" });
    expect(p).toMatchObject({ positions: ["ST", "CF"], abilities: [{ stat: "속력", min: 120, max: null }], traits: ["강철몸"], notTraits: ["유리몸"], foot: "L", weak: 4, tc: 1010 });
    expect(activeCount(p)).toBe(7);
  });
});

describe("buildSearchQuery", () => {
  it("이름·클래스만: 값은 바인딩, 수집 안 된 카드도 나오고 OVR 높은 순", () => {
    expect(escapeLike("a%b_c\\")).toBe("a\\%b\\_c\\\\");
    const { sql, values } = buildSearchQuery({ ...base, q: "50%", classIds: [300, 814], page: 2 });
    expect(sql).toMatch(/limit \$4$/);
    expect(sql).toContain("p.name ilike $1");
    expect(sql).toContain("p.class_id = any($2::int[])");
    expect(sql).not.toContain("d.spid is not null");
    expect(sql).toContain("ovr desc nulls last");
    expect(values).toEqual(["%50\\%%", [300, 814], "50%", PAGE_SIZE * 2]);
  });
  it("조건이 없어도 OVR 높은 순, where 없음", () => {
    const { sql } = buildSearchQuery(base);
    expect(sql).not.toContain("where");
    expect(sql).toMatch(/order by \(p\.name = \$1\) desc, ovr desc nulls last/);
  });
  it("강화를 고르면 OVR·세부 능력 조건을 보너스만큼 옮긴다(9강 +17, 적응도 5 +4)", () => {
    const { sql, values } = buildSearchQuery(parseSearchParams({ ovrMin: "140", ovrMax: "150", ab1: "속력", ab1Min: "130", lv: "9", a: "5" }));
    expect(values.slice(0, 5)).toEqual([119, 129, "속력", 109, ""]);
    expect(sql).toContain("(d.stats ->> $3)::int >= $4");
  });
  it("범위 없이 고른 세부 능력은 조건이 아니다", () => {
    const { sql, values } = buildSearchQuery(parseSearchParams({ ab1: "속력" }));
    expect(sql).not.toContain("d.stats ->>");
    expect(values).toEqual(["", PAGE_SIZE]);
  });
  it("세부 조건은 수집된 카드만", () => {
    const { sql, values } = buildSearchQuery(parseSearchParams({ pos: ["CF", "CB"], payMax: "25", t1: "강철몸", nt1: "유리몸", foot: "R", weak: "5", tc: "1010", hMin: "185" }));
    expect(sql).toContain("d.spid is not null");
    expect(sql).toContain("d.position = any($1::text[])");
    expect(sql).toContain("d.traits @> $3::text[]");
    expect(sql).toContain("not (d.traits && $4::text[])");
    expect(sql).toContain("d.height >= $5");
    expect(sql).toContain("d.team_colors @> jsonb_build_array(jsonb_build_object('id', $8::int))");
    expect(values.slice(0, 8)).toEqual([["CF", "LF", "RF", "CB", "SW"], 25, ["강철몸"], ["유리몸"], 185, "R", 5, 1010]);
  });
});

describe("카드 정보 조건(리그·클럽·대륙·국적·출생·체격·개인기·명성)", () => {
  it("값 정리: 모르는 체격·범위 밖 대륙·별 수는 버린다, 끝값 출생년도는 조건이 아니다", () => {
    const p = parseSearchParams({ lg: "19", club: "21", ct: "9", nat: " 잉글랜드 ", byMin: "1930", byMax: "1995", bd: ["보통", "거대", "보통"], sm: "6", rep: " 레전더리 " });
    expect(p).toMatchObject({ league: 19, club: 21, continent: null, nation: "잉글랜드", birth: { min: null, max: 1995 }, physique: ["보통"], skill: null, reputation: "레전더리" });
    expect(activeCount(p)).toBe(6);
    expect(parseSearchParams({ ct: "4", sm: "3" })).toMatchObject({ continent: 4, skill: 3 });
  });
  it("고른 조건만 SQL에 들어간다(비어 있는 칼럼은 고르지 않으면 카드를 빼지 않는다)", () => {
    expect(buildSearchQuery(base).sql).not.toMatch(/league_id|nation_id|birth|physique|skill_move|reputation|team_colors @>/);
    const { sql, values } = buildSearchQuery(parseSearchParams({ lg: "19", club: "21", ct: "6", nat: "보스니아 헤르체고비나", byMin: "1990", bd: ["마름", "건장"], sm: "5", rep: "레전더리" }));
    expect(sql).toContain("d.spid is not null");
    // 리그: 팀컬러 클럽 이름 중 받은 카드로 그 리그에 이어진 것
    expect(sql).toMatch(/jsonb_array_elements\(d\.team_colors\) e where e ->> 'kind' = 'belong' and e ->> 'name' in \(select c\.name [\s\S]*mode\(\) within group \(order by x\.league_id\) = \$1\)/);
    // 클럽: 팀컬러 포함(GIN 인덱스)
    expect(sql).toContain("d.team_colors @> jsonb_build_array(jsonb_build_object('id', $2::int))");
    // 대륙·국적: 팀컬러 국적(2xxx) 이름 또는 같은 선수의 받은 카드 nation_id 이름
    expect(sql).toMatch(/between 2000 and 2999 and regexp_replace\(e ->> 'name', '\\s', '', 'g'\) = any\(\$3::text\[\]\)/);
    expect(sql).toMatch(/p\.pid in \(select x\.spid % 1000000 from datacenter_player x join datacenter_nation dn [\s\S]* = any\(\$4::text\[\]\)\)\)/);
    // 출생·체격·개인기·명성: 같은 선수의 받은 카드 한 장이 모두 맞아야
    expect(sql).toContain("p.pid in (select x.spid % 1000000 from datacenter_player x where extract(year from x.birth) >= $5 and split_part(x.physique, '(', 1) = any($6::text[]) and x.skill_move = $7 and x.reputation = $8)");
    expect(values.slice(0, 8)).toEqual([19, 21, ["뉴질랜드", "피지", "파푸아뉴기니", "뉴칼레도니아", "타히티", "솔로몬제도", "바누아투", "사모아", "통가"], ["보스니아헤르체고비나"], 1990, ["마름", "건장"], 5, "레전더리"]);
  });
});

describe("detailOptions", () => {
  const opts = detailOptions({
    belongs: [{ id: 1010, name: "FC 바이에른 뮌헨" }, { id: 40261, name: "AC 밀란" }, { id: 1099, name: "강등 클럽" }, { id: 2006, name: "잉글랜드" }, { id: 2010, name: "대한민국" }],
    nations: ["잉글랜드", "브라질", "보스니아-헤르체고비나", "보스니아 - 헤르체고비나"],
    clubLeagues: [{ name: "FC 바이에른 뮌헨", leagueId: 19 }, { name: "다른 클럽", leagueId: 77 }],
    leagues: [{ id: 19, name: null, club: "FC 바이에른 뮌헨" }, { id: 77, name: null, club: "다른 클럽" }, { id: 31, name: "세리에 A", club: null }],
    reputations: ["레전더리"],
  });
  it("클럽은 팀컬러 1xxx·40xxx, 리그는 받은 카드로 이어진 것", () => {
    expect(opts.clubs).toEqual([{ id: 1099, name: "강등 클럽", leagueId: null }, { id: 40261, name: "AC 밀란", leagueId: null }, { id: 1010, name: "FC 바이에른 뮌헨", leagueId: 19 }].sort((a, b) => a.name.localeCompare(b.name, "ko")));
    expect(opts.leagues).toEqual([{ id: 19, name: "리그 19 (FC 바이에른 뮌헨)" }]);
  });
  it("국적은 팀컬러 2xxx와 datacenter_nation을 이름(공백 무시)으로 합치고 대륙을 붙인다", () => {
    expect(opts.nations.map((n) => n.name)).toEqual(["대한민국", "보스니아-헤르체고비나", "브라질", "잉글랜드"]);
    expect(opts.nations.find((n) => n.name === "잉글랜드")?.continent).toBe(2);
  });
});

describe("정렬·더 보기", () => {
  it("정렬 값과 SQL", () => {
    expect(parseSearchParams({ sort: "pay" }).sort).toBe("pay");
    expect(parseSearchParams({ sort: "price" }).sort).toBe("ovr");
    expect(buildSearchQuery(parseSearchParams({ sort: "pay" })).sql).toContain("d.pay asc nulls last, ovr desc nulls last");
    expect(buildSearchQuery(parseSearchParams({ sort: "speed" })).sql).toContain("(d.stats ->> '속력')::int desc nulls last");
    expect(pageHref(parseSearchParams({ sort: "name" }), 1)).toBe("/player?sort=name");
  });
  it("더 보기는 상한까지만", () => {
    expect(parseSearchParams({ page: "999" }).page).toBe(MAX_PAGES);
    expect(buildSearchQuery(parseSearchParams({ page: "3" })).values.at(-1)).toBe(PAGE_SIZE * 3);
  });
});

describe("보조 함수", () => {
  it("shortClassName", () => {
    expect(shortClassName("26 LIVE (26 LIVE)")).toBe("26 LIVE");
    expect(shortClassName("BTB (Best of the Best)")).toBe("BTB (Best of the Best)");
    expect(shortClassName(null)).toBe("?");
  });
  it("pageHref·toQuery는 폼 이름 그대로, 다시 읽으면 같은 값", () => {
    expect(pageHref({ ...base, q: "케인" }, 1)).toBe("/player?q=%EC%BC%80%EC%9D%B8");
    expect(pageHref(base, 1)).toBe("/player");
    expect(pageHref({ ...base, classIds: [300] }, 2)).toBe("/player?class=300&page=2");
    const raw = { class: ["300", "814"], pos: ["ST", "GK"], lv: "9", a: "5", ovrMin: "120", ab2: "시야", ab2Max: "150", t1: "강철몸", nt2: "유리몸", hMax: "190", foot: "L", weak: "3", tc: "1010",
      lg: "19", club: "21", ct: "2", nat: "잉글랜드", byMin: "1985", byMax: "1999", bd: ["마름", "보통"], sm: "4", rep: "월드 클래스" };
    const p = parseSearchParams(raw);
    const u = new URLSearchParams(toQuery(p));
    expect(parseSearchParams(Object.fromEntries([...u.keys()].map((k) => [k, u.getAll(k)])))).toEqual(p);
  });
  it("hasAbilityFilter", () => {
    expect(hasAbilityFilter({ ...base, q: "케인", classIds: [1], lv: 5 })).toBe(false);
    expect(hasAbilityFilter(parseSearchParams({ payMax: "20" }))).toBe(true);
  });
  it("특성은 공식 목록 순서, 모르는 건 뒤로", () => expect(sortTraits(["새 특성", "유리몸", "크로스 포쳐"])).toEqual(["크로스 포쳐", "유리몸", "새 특성"]));
});

describe("playerImageUrl", () => {
  it("시즌 번호를 떼고 pid로 사진 주소를 만든다", () => {
    expect(playerImageUrl(300268438)).toMatch(/\/p268438\.png$/);
  });
});
