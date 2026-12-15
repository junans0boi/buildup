import { withPool } from "../player/queries";
import type { ColorRow } from "./real";

/** team_color 표에서 이 id들과 강화 팀컬러 전부(강화 팀컬러는 카드의 team_colors에 없어 늘 같이 준다). */
export const colorRows = (ids: number[]) =>
  withPool(async (query) => {
    const { rows } = await query("select id, name, category, type, min_grade, levels from team_color where id = any($1::int[]) or category = 'enhance'", [ids]);
    return new Map(rows.map((r) => [r.id as number, {
      id: r.id as number, name: r.name as string, category: r.category as ColorRow["category"], type: r.type as ColorRow["type"],
      minGrade: (r.min_grade as number | null) ?? null, levels: r.levels as ColorRow["levels"],
    } satisfies ColorRow]));
  });

