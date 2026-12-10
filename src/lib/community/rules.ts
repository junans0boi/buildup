// 커뮤니티 입력 검증·권한·작성 빈도. DB와 인증 없이 테스트할 수 있게 순수 함수로 둔다.
// 화면에 그릴 때는 React가 글자를 이스케이프한다(dangerouslySetInnerHTML을 쓰지 않는다). 여기서는 길이와 형식만 본다.

export const LIMITS = { title: 60, body: 2000, comment: 500, players: 11 } as const;
/** 같은 사람이 다음 글·댓글을 쓰기까지 기다릴 초. 빌드업이 정한 값. */
export const GAP_SECONDS = { post: 60, comment: 15 } as const;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

// 줄바꿈·탭 말고 보이지 않는 제어 문자는 지운다.
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim() : "");

export interface PostInput {
  title: string;
  body: string;
  formation: string | null;
  spids: number[];
}

/** 포메이션은 줄마다 인원을 "-"로 이은 꼴. 필드 선수 합이 10이어야 한다(골키퍼 제외). */
export function parseFormation(raw: unknown): Result<string | null> {
  const s = clean(raw);
  if (!s) return { ok: true, value: null };
  if (!/^[1-6](-[1-6]){2,4}$/.test(s)) return { ok: false, error: "포메이션은 4-2-3-1처럼 숫자와 -로 적어 주세요." };
  if (s.split("-").reduce((a, b) => a + Number(b), 0) !== 10) return { ok: false, error: "포메이션 숫자의 합이 10(골키퍼 뺀 인원)이어야 해요." };
  return { ok: true, value: s };
}

/** 선수 고유번호(spid)를 쉼표·띄어쓰기로 받는다. 겹치면 하나만 남긴다. */
export function parseSpids(raw: unknown): Result<number[]> {
  const parts = clean(raw).split(/[\s,]+/).filter(Boolean);
  if (parts.some((p) => !/^\d{6,10}$/.test(p))) return { ok: false, error: "선수 번호는 숫자(6~10자리)만 쉼표로 이어 적어 주세요." };
  const ids = [...new Set(parts.map(Number))];
  if (ids.length > LIMITS.players) return { ok: false, error: `선수는 ${LIMITS.players}명까지 첨부할 수 있어요.` };
  return { ok: true, value: ids };
}

export function validatePost(raw: { title?: unknown; body?: unknown; formation?: unknown; spids?: unknown }): Result<PostInput> {
  const title = clean(raw.title).replace(/\s+/g, " ");
  const body = clean(raw.body);
  if (!title) return { ok: false, error: "제목을 적어 주세요." };
  if ([...title].length > LIMITS.title) return { ok: false, error: `제목은 ${LIMITS.title}자까지예요.` };
  if (!body) return { ok: false, error: "내용을 적어 주세요." };
  if ([...body].length > LIMITS.body) return { ok: false, error: `내용은 ${LIMITS.body}자까지예요.` };
  const formation = parseFormation(raw.formation);
  if (!formation.ok) return formation;
  const spids = parseSpids(raw.spids);
  if (!spids.ok) return spids;
  if (spids.value.length > 0 && !formation.value) return { ok: false, error: "선수를 첨부하려면 포메이션도 골라 주세요." };
  return { ok: true, value: { title, body, formation: formation.value, spids: spids.value } };
}

export function validateComment(raw: unknown): Result<string> {
  const body = clean(raw);
  if (!body) return { ok: false, error: "댓글 내용을 적어 주세요." };
  if ([...body].length > LIMITS.comment) return { ok: false, error: `댓글은 ${LIMITS.comment}자까지예요.` };
  return { ok: true, value: body };
}

/** 닉네임: 2~12자, 한글·영문·숫자·밑줄만. */
export function validateNickname(raw: unknown): Result<string> {
  const s = clean(raw);
  if (!/^[가-힣a-zA-Z0-9_]{2,12}$/.test(s)) return { ok: false, error: "닉네임은 한글·영문·숫자·밑줄로 2~12자예요." };
  return { ok: true, value: s };
}

/** 글·댓글을 고치거나 지울 수 있는지. 본인 것만. 로그인하지 않았으면 안 된다. */
export const canModify = (userId: number | null | undefined, ownerId: number) => userId != null && userId === ownerId;

/** 마지막으로 쓴 뒤 gap초가 안 지났으면 더 기다려야 할 초, 아니면 0. */
export function waitSeconds(last: Date | null, now: Date, gap: number): number {
  if (!last) return 0;
  const left = gap - Math.floor((now.getTime() - last.getTime()) / 1000);
  return left > 0 ? left : 0;
}

/** 폼 숨은 칸의 글 번호. */
export function parseId(raw: unknown): number | null {
  const n = typeof raw === "string" && /^\d{1,9}$/.test(raw) ? Number(raw) : NaN;
  return n > 0 ? n : null;
}

/** 글·댓글·추천을 할 수 없는 이유. 할 수 있으면 null. */
export function writerError(member: { id: number; nickname: string | null } | null): string | null {
  if (!member) return "로그인이 필요해요.";
  if (!member.nickname) return "닉네임을 먼저 정해 주세요.";
  return null;
}

// ── 신고와 운영자 ──

export const REPORT_REASONS = {
  spam: "광고·도배",
  abuse: "욕설·비방",
  adult: "음란·불법",
  privacy: "개인정보 노출",
  etc: "그 밖의 규칙 위반",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export const isReportReason = (s: unknown): s is ReportReason => typeof s === "string" && Object.hasOwn(REPORT_REASONS, s);

/** shortcut: 비공식 임의값. 처리 안 된 신고가 이만큼 쌓이면 운영자 확인 전에 자동으로 숨긴다. 회원이 늘면 신고자 신뢰도·비율로 바꾼다. */
export const AUTO_HIDE_REPORTS = 3;
/** 같은 사람이 다음 신고를 하기까지 기다릴 초. 빌드업이 정한 값. */
export const REPORT_GAP_SECONDS = 30;

export const shouldAutoHide = (openReports: number) => openReports >= AUTO_HIDE_REPORTS;

/** 신고할 수 없는 이유. 할 수 있으면 null. 중복은 DB unique로도 막는다. */
export function reportError(
  member: { id: number; nickname: string | null } | null,
  t: { ownerId: number | null; alreadyReported: boolean; lastReportAt: Date | null; now: Date },
): string | null {
  const denied = writerError(member);
  if (denied) return denied;
  if (t.ownerId === null) return "글이나 댓글을 찾을 수 없어요.";
  if (t.ownerId === member!.id) return "내가 쓴 글·댓글은 신고할 수 없어요.";
  if (t.alreadyReported) return "이미 신고했어요. 운영자가 확인할게요.";
  const wait = waitSeconds(t.lastReportAt, t.now, REPORT_GAP_SECONDS);
  if (wait) return `신고는 ${REPORT_GAP_SECONDS}초에 한 번 할 수 있어요. ${wait}초 뒤에 다시 해 주세요.`;
  return null;
}

/** .env의 ADMIN_EMAILS("a@x.com, b@y.com")를 소문자 목록으로. */
export const parseAdminEmails = (raw: string | undefined) =>
  (raw ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

/** 운영자인지. 이메일이 없거나 목록이 비면 아무도 운영자가 아니다. */
export const isAdminEmail = (email: string | null | undefined, admins: string[]) =>
  Boolean(email) && admins.includes(email!.trim().toLowerCase());
