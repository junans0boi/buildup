import { sharedPool } from "@/db/pool";

export interface PostRow {
  id: number;
  userId: number;
  nickname: string | null;
  title: string;
  body: string;
  formation: string | null;
  spids: number[];
  createdAt: Date;
  updatedAt: Date | null;
  likes: number;
  comments: number;
  liked: boolean;
}

/** shortcut: 최근 글 PAGE개만 보여 준다. 글이 많아지면 쪽 나누기를 넣는다. */
export const PAGE = 30;

const POST_SELECT = `
  select p.id, p.user_id as "userId", u.nickname, p.title, p.body, p.formation, p.spids,
         p.created_at as "createdAt", p.updated_at as "updatedAt",
         (select count(*)::int from community_like l where l.post_id = p.id) as likes,
         (select count(*)::int from community_comment c where c.post_id = p.id) as comments,
         exists(select 1 from community_like l where l.post_id = p.id and l.user_id = $1) as liked
  from community_post p join users u on u.id = p.user_id`;

export async function listPosts(viewerId: number | null, formation: string | null): Promise<PostRow[]> {
  const { rows } = await sharedPool().query(
    `${POST_SELECT} where ($2::text is null or p.formation = $2) order by p.created_at desc limit ${PAGE}`,
    [viewerId ?? 0, formation],
  );
  return rows;
}

export async function getPost(id: number, viewerId: number | null): Promise<PostRow | null> {
  const { rows } = await sharedPool().query(`${POST_SELECT} where p.id = $2`, [viewerId ?? 0, id]);
  return rows[0] ?? null;
}

/** 글에 쓰인 포메이션과 글 수. 많은 순. */
export async function formationCounts(): Promise<{ formation: string; count: number }[]> {
  const { rows } = await sharedPool().query(
    "select formation, count(*)::int as count from community_post where formation is not null group by formation order by count desc, formation",
  );
  return rows;
}

export interface CommentRow {
  id: number;
  userId: number;
  nickname: string | null;
  body: string;
  createdAt: Date;
}

export async function listComments(postId: number): Promise<CommentRow[]> {
  const { rows } = await sharedPool().query(
    `select c.id, c.user_id as "userId", u.nickname, c.body, c.created_at as "createdAt"
     from community_comment c join users u on u.id = c.user_id where c.post_id = $1 order by c.created_at`,
    [postId],
  );
  return rows;
}

/** 첨부 선수 이름("이름 클래스"). 메타에 없는 번호는 빠진다. */
export async function playerNames(spids: number[]): Promise<Map<number, string>> {
  if (spids.length === 0) return new Map();
  const { rows } = await sharedPool().query(
    "select p.spid, p.name, c.name as class from meta_player p left join meta_class c on c.id = p.class_id where p.spid = any($1::int[])",
    [spids],
  );
  return new Map(rows.map((r) => [r.spid as number, `${r.name} ${String(r.class ?? "").split(" ")[0]}`.trim()]));
}

export async function lastWrittenAt(table: "community_post" | "community_comment", userId: number): Promise<Date | null> {
  const { rows } = await sharedPool().query(`select max(created_at) as at from ${table} where user_id = $1`, [userId]);
  return rows[0]?.at ?? null;
}
