import type { Member } from "@/auth";
import { sharedPool } from "@/db/pool";
import { isAdminEmail, parseAdminEmails } from "./rules";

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
  hidden: boolean;
}

/** shortcut: 최근 글 PAGE개만 보여 준다. 글이 많아지면 쪽 나누기를 넣는다. */
export const PAGE = 30;

const POST_SELECT = `
  select p.id, p.user_id as "userId", u.nickname, p.title, p.body, p.formation, p.spids,
         p.created_at as "createdAt", p.updated_at as "updatedAt",
         (select count(*)::int from community_like l where l.post_id = p.id) as likes,
         (select count(*)::int from community_comment c where c.post_id = p.id) as comments,
         exists(select 1 from community_like l where l.post_id = p.id and l.user_id = $1) as liked,
         p.hidden_at is not null as hidden
  from community_post p join users u on u.id = p.user_id`;

export async function listPosts(viewerId: number | null, formation: string | null): Promise<PostRow[]> {
  const { rows } = await sharedPool().query(
    `${POST_SELECT} where p.hidden_at is null and ($2::text is null or p.formation = $2) order by p.created_at desc limit ${PAGE}`,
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
    "select formation, count(*)::int as count from community_post where formation is not null and hidden_at is null group by formation order by count desc, formation",
  );
  return rows;
}

export interface CommentRow {
  id: number;
  userId: number;
  nickname: string | null;
  body: string;
  createdAt: Date;
  hidden: boolean;
}

export async function listComments(postId: number): Promise<CommentRow[]> {
  const { rows } = await sharedPool().query(
    `select c.id, c.user_id as "userId", u.nickname, c.body, c.created_at as "createdAt", c.hidden_at is not null as hidden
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

/** 운영자인지. 이메일은 세션에 싣지 않으므로 DB에서 읽고, ADMIN_EMAILS와 비교한다. */
export async function isAdmin(member: Member | null): Promise<boolean> {
  const admins = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (!member || admins.length === 0) return false;
  const { rows } = await sharedPool().query("select email from users where id = $1", [member.id]);
  return isAdminEmail(rows[0]?.email, admins);
}

export interface ReportedRow {
  postId: number;
  commentId: number | null;
  userId: number;
  nickname: string | null;
  title: string;
  body: string;
  hidden: boolean;
  reports: number;
  reasons: string[];
  lastAt: Date;
}

/** 처리 안 된 신고가 있는 글·댓글. 신고 많은 순, 같으면 최근 신고 순. */
export async function listReported(): Promise<ReportedRow[]> {
  const { rows } = await sharedPool().query(
    `select r.post_id as "postId", r.comment_id as "commentId", count(*)::int as reports,
            array_agg(distinct r.reason) as reasons, max(r.created_at) as "lastAt",
            coalesce(c.user_id, p.user_id) as "userId", u.nickname, p.title,
            coalesce(c.body, p.body) as body, coalesce(c.hidden_at, p.hidden_at) is not null as hidden
     from community_report r
     join community_post p on p.id = r.post_id
     left join community_comment c on c.id = r.comment_id
     join users u on u.id = coalesce(c.user_id, p.user_id)
     where r.resolved_at is null
     group by r.post_id, r.comment_id, c.user_id, p.user_id, u.nickname, p.title, c.body, p.body, c.hidden_at, p.hidden_at
     order by reports desc, "lastAt" desc
     limit 100`,
  );
  return rows;
}

/** 로그인 쿠키 값(세션 토큰)으로 운영자인지. Proxy가 화면을 그리기 전에 404를 내려고 쓴다. */
export async function isAdminSession(token: string | undefined): Promise<boolean> {
  const admins = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (!token || admins.length === 0) return false;
  const { rows } = await sharedPool().query(
    `select u.email from sessions s join users u on u.id = s."userId" where s."sessionToken" = $1 and s.expires > now()`,
    [token],
  );
  return isAdminEmail(rows[0]?.email, admins);
}
