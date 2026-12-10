/** 시즌(클래스) 정렬과 묶음. meta_class에는 출시일이 없어 이름과 번호로 순서를 짐작한다. */
export interface ClassLike { id: number; name: string | null }

export type ClassKind = "special" | "live" | "icon";
export const KIND_LABEL: Record<ClassKind, string> = { special: "스페셜 시즌", live: "라이브·K리그", icon: "아이콘" };
const KIND_ORDER: ClassKind[] = ["special", "live", "icon"];

/** 이름 앞 두 자리 연도("26 LIVE", "26KLeague", "19 PLS"). 없으면 null. */
export const classYear = (name: string | null) => {
  const m = name?.match(/^(\d{2})(?!\d)/);
  return m ? Number(m[1]) : null;
};

/** 100번대는 아이콘, 이름에 LIVE·Premium Live·KLeague가 있으면 해마다 나오는 라이브, 나머지는 스페셜. */
export function classKind({ id, name }: ClassLike): ClassKind {
  if (id < 200) return "icon";
  if (/LIVE|Premium Live|KLeague/i.test(name ?? "")) return "live";
  return "special";
}

/**
 * 최신 시즌이 앞으로 오는 비교 함수. 종류(스페셜 → 라이브 → 아이콘)로 먼저 나눈다.
 * shortcut: 스페셜·아이콘은 번호가 클수록 나중에 나왔다고 본다(넥슨이 차례로 번호를 매김). 출시일이 수집되면 그 값으로 바꾼다.
 * 라이브는 번호가 연도와 맞지 않아(26 LIVE가 300, 25 LIVE가 325) 이름의 연도로 세운다.
 */
export function byRelease(a: ClassLike, b: ClassLike) {
  const ka = classKind(a), kb = classKind(b);
  if (ka !== kb) return KIND_ORDER.indexOf(ka) - KIND_ORDER.indexOf(kb);
  if (ka === "live") {
    const ya = classYear(a.name) ?? 0, yb = classYear(b.name) ?? 0;
    if (ya !== yb) return yb - ya;
  }
  return b.id - a.id;
}

/** 시즌 고르기 목록용. 종류별로 묶고 묶음 안은 최신순. 빈 묶음은 뺀다. */
export function groupClasses<T extends ClassLike>(classes: T[]) {
  const sorted = [...classes].sort(byRelease);
  return KIND_ORDER.map((kind) => ({ kind, label: KIND_LABEL[kind], items: sorted.filter((c) => classKind(c) === kind) })).filter((g) => g.items.length);
}

/** "24 UCL (24 UEFA Champions League)" → "24 UCL". 배지 옆에 짧게 쓴다(풀 이름은 title로). */
export const classAbbr = (name: string | null) => (name ? name.replace(/ \([^()]*\)$/, "") : "?");
