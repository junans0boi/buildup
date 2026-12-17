"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gbClass, MAX_LV } from "@/lib/player/ability";
import { classAbbr } from "@/lib/player/season";
import { CONTINENTS } from "@/lib/player/continent";
import { ABILITY_OPTIONS, activeCount, parseSearchParams, PHYSIQUES, POSITION_ROWS, RANGES, toQuery, type SearchParams } from "@/lib/player/search";
import s from "./search.module.css";

export interface ClassOption { id: number; name: string | null; img: string | null }
export interface ColorOption { id: number; name: string; category: "affiliation" | "feature" }
/** 리그·클럽·국적·명성 목록(queries.ts cardDetailMeta). 카드 정보를 아직 못 모았으면 모두 빈 배열. */
export interface DetailOptions {
  leagues: { id: number; name: string }[];
  clubs: { id: number; name: string; leagueId: number | null }[];
  nations: { id: number; name: string; continent: number | null }[];
  reputations: string[];
}

/**
 * 공식 데이터센터 선수 검색 필터와 같은 순서·이름·종류. 데이터가 없는 조건(클럽 경력·선수 가치)은 빼고 아래 한 줄로 알린다.
 * 보내기는 폼 값을 parseSearchParams → toQuery로 한 번 거쳐 기본값을 빼고 /player?… 로 옮긴다(공유·뒤로가기).
 */
export function SearchForm({ init, classes, traits, colors, details }: { init: SearchParams; classes: ClassOption[]; traits: string[]; colors: ColorOption[]; details: DetailOptions }) {
  const router = useRouter();
  const count = activeCount(init);
  // 처음엔 펼쳐 두고(공식), 검색한 뒤에는 접어서 결과가 바로 보이게 한다(fc-info 결과 화면·fcgg·토마스 스튜디오)
  const [open, setOpen] = useState(count === 0 && !init.q);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw: Record<string, string[]> = {};
    for (const [k, v] of new FormData(e.currentTarget)) if (typeof v === "string" && v !== "") (raw[k] ??= []).push(v);
    const q = toQuery(parseSearchParams(raw));
    router.push(q ? `/player?${q}` : "/player");
  };
  const toggle = (
    <button type="button" className={s.more} aria-expanded={open} aria-controls="detail" onClick={() => setOpen(!open)}>
      상세 검색 <span className="num">+{count}</span><span aria-hidden="true" className={s.caret} data-open={open} />
    </button>
  );
  const clearDetail = init.q ? `/player?q=${encodeURIComponent(init.q)}` : "/player";
  return (
    <form role="search" onSubmit={submit} className={s.form}>
      {init.sort !== "ovr" && <input type="hidden" name="sort" value={init.sort} />}
      <div className={s.bar}>
        <label className={s.name}>
          <span className="sr-only">선수명</span>
          <input name="q" type="search" defaultValue={init.q} placeholder="선수명을 입력해주세요." />
        </label>
        <button className={s.go}>검색</button>
        <Link href="/player" className={s.reset}>초기화</Link>
        {toggle}
      </div>

      <div id="detail" hidden={!open} className={s.detail}>
        <LeagueClub details={details} init={init} />
        <ContinentNation nations={details.nations} init={init} />

        <Row label="팀컬러"><TeamColor colors={colors} init={init.tc} /></Row>

        <Row label="클래스">
          <ul className={s.classes}>
            {classes.map((c) => (
              <li key={c.id}>
                <label className={s.cls} title={c.name ?? undefined}>
                  <input type="checkbox" name="class" value={c.id} aria-label={c.name ?? String(c.id)} defaultChecked={init.classIds.includes(c.id)} className="sr-only" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.img ? <img src={c.img} alt={classAbbr(c.name)} width={30} height={24} loading="lazy" /> : <span>{classAbbr(c.name)}</span>}
                </label>
              </li>
            ))}
          </ul>
        </Row>

        <Row label="포지션"><Positions init={init.positions} /></Row>

        <Row label="강화">
          <div role="radiogroup" aria-label="강화" className={s.grades}>
            {Array.from({ length: MAX_LV + 1 }, (_, i) => (
              <label key={i} className={`${s.grade} ${i ? `gb ${gbClass(i)}` : ""}`}>
                <input type="radio" name="lv" value={i || 1} defaultChecked={i ? init.lv === i && i > 1 : init.lv === 1} className="sr-only" />
                {i || "-"}
              </label>
            ))}
          </div>
        </Row>

        <div className={s.pair}>
          <Row label="OVR"><RangeInput name="ovr" bounds={RANGES.ovr} init={init.ovr} label="OVR" /></Row>
          <Row label="급여"><RangeInput name="pay" bounds={RANGES.pay} init={init.pay} label="급여" /></Row>
        </div>

        <Row label="세부 능력">
          <div className={s.three}>
            {[0, 1, 2].map((i) => {
              const a = init.abilities[i];
              return (
                <div key={i} className="grid gap-2">
                  <label>
                    <span className="sr-only">세부 능력{i + 1}</span>
                    <select name={`ab${i + 1}`} defaultValue={a?.stat ?? ""} className={s.sel}>
                      <option value="">세부 능력{i + 1}</option>
                      {ABILITY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                  <RangeInput name={`ab${i + 1}`} bounds={RANGES.ab} init={a ?? { min: null, max: null }} label={`세부 능력${i + 1}`} />
                </div>
              );
            })}
          </div>
        </Row>

        {(["t", "nt"] as const).map((k) => (
          <Row key={k} label={k === "t" ? "보유 특성" : "제외 특성"}>
            <div className={s.three}>
              {[0, 1, 2].map((i) => {
                const label = `${k === "t" ? "보유" : "제외"} 특성${i + 1}`;
                return (
                  <label key={i}>
                    <span className="sr-only">{label}</span>
                    <select name={`${k}${i + 1}`} defaultValue={(k === "t" ? init.traits : init.notTraits)[i] ?? ""} className={s.sel}>
                      <option value="">{label}</option>
                      {traits.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                );
              })}
            </div>
          </Row>
        ))}

        <Row label="출생년도"><RangeInput name="by" bounds={RANGES.by} init={init.birth} label="출생년도" /></Row>

        <div className={s.pair}>
          <Row label="키"><RangeInput name="h" bounds={RANGES.h} init={init.height} label="키" /></Row>
          <Row label="몸무게"><RangeInput name="w" bounds={RANGES.w} init={init.weight} label="몸무게" /></Row>
        </div>

        <Row label="체격">
          <div className={s.posrow}>
            {PHYSIQUES.map((x) => (
              <label key={x} className={s.chk}><input type="checkbox" name="bd" value={x} defaultChecked={init.physique.includes(x)} />{x}</label>
            ))}
          </div>
        </Row>

        <Row label="주발">
          <div className={s.two}>
            <label><span className="sr-only">주발</span>
              <select name="foot" defaultValue={init.foot ?? ""} className={s.sel}>
                <option value="">주발</option><option value="R">오른발</option><option value="L">왼발</option>
              </select>
            </label>
            <label><span className="sr-only">약발</span>
              <select name="weak" defaultValue={init.weak ?? ""} className={s.sel}>
                <option value="">약발</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
        </Row>

        <Row label="개인기">
          <div role="radiogroup" aria-label="개인기" className={s.grades}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={`${s.grade} ${n ? s.stars : ""}`}>
                <input type="radio" name="sm" value={n || ""} defaultChecked={(init.skill ?? 0) === n} className="sr-only" />
                {n ? <><span aria-hidden="true">{"★".repeat(n)}</span><span className="sr-only">별 {n}개</span></> : "-"}
              </label>
            ))}
          </div>
        </Row>

        <Row label="명성">
          <div className={s.two}>
            <label><span className="sr-only">명성</span>
              <select name="rep" defaultValue={init.reputation ?? ""} className={s.sel}>
                <option value="">명성 전체</option>
                {(init.reputation && !details.reputations.includes(init.reputation) ? [init.reputation, ...details.reputations] : details.reputations)
                  .map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>
        </Row>

        <p className={s.missing}>
          클럽 경력·선수 가치(BP) 조건은 아직 그 데이터를 모으지 않아 뺐어요. 리그·클럽·국적·출생년도·체격·개인기·명성은 모으는 중이라 아직 빠진 카드가 있어요.
          세부 조건은 데이터센터에서 능력치를 모은 카드에만 걸려요.
        </p>

        <div className={s.foot}>
          <button className={s.go}>검색</button>
          <Link href={clearDetail} className={s.reset}>상세 조건 초기화</Link>
          {toggle}
        </div>
      </div>
    </form>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.row}>
      <div className={s.th}>{label}</div>
      <div className={s.td}>{children}</div>
    </div>
  );
}

/** 팀컬러 종류(소속/특성) → 팀컬러 전체 목록을 좁히고, 이름 입력으로 한 번 더 좁힌다. 보내는 값은 고른 팀컬러 id(tc) 하나. */
function TeamColor({ colors, init }: { colors: ColorOption[]; init: number | null }) {
  const [cat, setCat] = useState(colors.find((c) => c.id === init)?.category ?? "");
  const [name, setName] = useState("");
  const [tc, setTc] = useState(init ? String(init) : "");
  const list = colors.filter((c) => (!cat || c.category === cat) && (!name || c.name.includes(name.trim())) || String(c.id) === tc);
  return (
    <div className={s.tcolor}>
      <label><span className="sr-only">팀컬러 종류</span>
        <select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} className={s.sel}>
          <option value="">팀컬러 종류</option><option value="affiliation">소속 팀컬러</option><option value="feature">특성 팀컬러</option>
        </select>
      </label>
      <label><span className="sr-only">팀컬러 전체</span>
        <select name="tc" value={tc} onChange={(e) => setTc(e.target.value)} className={s.sel}>
          <option value="">팀컬러 전체 ({list.length.toLocaleString()})</option>
          {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label><span className="sr-only">팀컬러명</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="팀컬러명을 입력해주세요." className={s.sel} />
      </label>
    </div>
  );
}

/** 리그를 고르면 클럽 목록을 그 리그로 좁힌다(공식 SetTeamOption). 보내는 값은 lg·club. */
function LeagueClub({ details, init }: { details: DetailOptions; init: SearchParams }) {
  const [lg, setLg] = useState(init.league !== null ? String(init.league) : "");
  const [club, setClub] = useState(init.club !== null ? String(init.club) : "");
  const clubs = details.clubs.filter((c) => !lg || String(c.leagueId) === lg || String(c.id) === club);
  return (
    <div className={s.pair}>
      <Row label="리그">
        <label><span className="sr-only">리그</span>
          <select name="lg" value={lg} onChange={(e) => { setLg(e.target.value); setClub(""); }} className={s.sel} disabled={!details.leagues.length}>
            <option value="">{details.leagues.length ? "리그 전체" : "리그 정보 수집 전"}</option>
            {details.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </label>
      </Row>
      <Row label="클럽">
        <label><span className="sr-only">클럽</span>
          <select name="club" value={club} onChange={(e) => setClub(e.target.value)} className={s.sel} disabled={!details.clubs.length}>
            <option value="">클럽 전체 ({clubs.length.toLocaleString()})</option>
            {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </Row>
    </div>
  );
}

/** 대륙을 고르면 국적 목록을 그 대륙으로 좁힌다(공식 SetNationOption). 보내는 값은 ct·nat. */
function ContinentNation({ nations, init }: { nations: DetailOptions["nations"]; init: SearchParams }) {
  const [ct, setCt] = useState(init.continent ? String(init.continent) : "");
  const [nat, setNat] = useState(init.nation !== null ? String(init.nation) : "");
  const list = nations.filter((n) => !ct || String(n.continent) === ct || String(n.id) === nat);
  return (
    <div className={s.pair}>
      <Row label="대륙">
        <label><span className="sr-only">대륙</span>
          <select name="ct" value={ct} onChange={(e) => { setCt(e.target.value); setNat(""); }} className={s.sel}>
            <option value="">대륙 전체</option>
            {Object.entries(CONTINENTS).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select>
        </label>
      </Row>
      <Row label="국적">
        <label><span className="sr-only">국적</span>
          <select name="nat" value={nat} onChange={(e) => setNat(e.target.value)} className={s.sel} disabled={!nations.length}>
            <option value="">국적 전체 ({list.length.toLocaleString()})</option>
            {list.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </label>
      </Row>
    </div>
  );
}

/** FW·MF·DF·GK 줄. 줄의 "전체"는 그 줄 칸을 모두 켜고 끈다. 보내는 값은 칸 이름(pos=ST&pos=CF…). */
function Positions({ init }: { init: string[] }) {
  const [on, setOn] = useState(new Set(init));
  const flip = (cells: string[], v: boolean) => setOn((o) => {
    const n = new Set(o);
    for (const c of cells) if (v) n.add(c); else n.delete(c);
    return n;
  });
  return (
    <div className={s.positions}>
      {POSITION_ROWS.map((r) => {
        const cells = Object.keys(r.cells);
        const allOn = cells.every((c) => on.has(c));
        return (
          <div key={r.label} className={s.posrow} data-kind={r.label.toLowerCase()}>
            <span className={s.posk}>{r.label}</span>
            <label className={s.chk}>
              <input type="checkbox" checked={allOn} onChange={(e) => flip(cells, e.target.checked)} />전체
            </label>
            {cells.length > 1 && cells.map((c) => (
              <label key={c} className={s.chk}>
                <input type="checkbox" name="pos" value={c} checked={on.has(c)} onChange={(e) => flip([c], e.target.checked)} />{c}
              </label>
            ))}
            {cells.length === 1 && allOn && <input type="hidden" name="pos" value={cells[0]} />}
          </div>
        );
      })}
    </div>
  );
}

/** 숫자 입력 + 두 손잡이 슬라이더 + 숫자 입력. 이름은 {name}Min·{name}Max(숫자 칸만 보낸다). */
function RangeInput({ name, bounds: [lo, hi], init, label }: { name: string; bounds: readonly [number, number]; init: { min: number | null; max: number | null }; label: string }) {
  const [v, setV] = useState<[number, number]>([init.min ?? lo, init.max ?? hi]);
  const set = (i: 0 | 1, n: number) => setV((p) => {
    const x: [number, number] = [...p];
    x[i] = Number.isFinite(n) ? n : i ? hi : lo;
    return x;
  });
  const clamp = () => setV(([a, b]) => {
    const c = (n: number) => Math.min(hi, Math.max(lo, Math.round(n)));
    return [Math.min(c(a), c(b)), Math.max(c(a), c(b))];
  });
  const pct = (n: number) => `${((Math.min(hi, Math.max(lo, n)) - lo) / (hi - lo)) * 100}%`;
  return (
    <div className={s.range}>
      <input type="number" inputMode="numeric" name={`${name}Min`} aria-label={`${label} 최소`} min={lo} max={hi} value={v[0]} onChange={(e) => set(0, e.target.valueAsNumber)} onBlur={clamp} className={s.num} />
      <div className={s.dual} style={{ "--a": pct(v[0]), "--b": pct(v[1]) } as React.CSSProperties}>
        <input type="range" aria-label={`${label} 최소`} min={lo} max={hi} value={v[0]} onChange={(e) => set(0, Math.min(e.target.valueAsNumber, v[1]))} />
        <input type="range" aria-label={`${label} 최대`} min={lo} max={hi} value={v[1]} onChange={(e) => set(1, Math.max(e.target.valueAsNumber, v[0]))} />
      </div>
      <input type="number" inputMode="numeric" name={`${name}Max`} aria-label={`${label} 최대`} min={lo} max={hi} value={v[1]} onChange={(e) => set(1, e.target.valueAsNumber)} onBlur={clamp} className={s.num} />
    </div>
  );
}
