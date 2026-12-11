"use client";

import { useActionState, useId } from "react";
import { addComment, report, saveNickname, savePost, type FormState } from "./actions";
import { LIMITS, REPORT_REASONS } from "@/lib/community/rules";

const input = "mt-1 w-full p-3 rounded-lg border border-[#33445C] bg-stand2 text-base placeholder:text-[#8493A6] focus:border-amber";
const submit = "btn pri disabled:opacity-60";

function FormError({ state }: { state: FormState }) {
  return state.error ? <p role="alert" className="mt-3 font-bold text-warn">{state.error}</p> : null;
}

export interface PostDraft {
  id?: number;
  title: string;
  body: string;
  formation: string;
  spids: string;
}

export function PostForm({ draft, formations }: { draft: PostDraft; formations: string[] }) {
  const [state, action, pending] = useActionState(savePost, {});
  const v = state.values ?? draft;
  return (
    <form action={action} className="space-y-5">
      {draft.id && <input type="hidden" name="id" value={draft.id} />}
      <div>
        <label htmlFor="p-title" className="block font-semibold">제목</label>
        <input id="p-title" name="title" required maxLength={LIMITS.title} defaultValue={v.title} className={input} />
      </div>
      <div>
        <label htmlFor="p-body" className="block font-semibold">내 스쿼드 소개</label>
        <textarea id="p-body" name="body" required rows={8} maxLength={LIMITS.body} defaultValue={v.body} className={input} aria-describedby="p-body-h" />
        <p id="p-body-h" className="text-[15px] text-mute">{LIMITS.body}자까지. 어떤 평가를 받고 싶은지 적으면 답이 잘 달려요.</p>
      </div>
      <fieldset className="rounded-lg border border-rule p-4">
        <legend className="px-1 font-semibold">첨부할 스쿼드(선택)</legend>
        <label htmlFor="p-form" className="block font-semibold">포메이션</label>
        <input id="p-form" name="formation" list="p-form-list" placeholder="4-2-3-1" defaultValue={v.formation} className={`${input} num max-w-48`} />
        <datalist id="p-form-list">{formations.map((f) => <option key={f} value={f} />)}</datalist>
        <label htmlFor="p-spids" className="mt-4 block font-semibold">선수 번호(spid), 쉼표로 최대 {LIMITS.players}명</label>
        <textarea id="p-spids" name="spids" rows={2} defaultValue={v.spids} className={`${input} num`} aria-describedby="p-spids-h" />
        <p id="p-spids-h" className="text-[15px] text-mute">선수 상세 주소(/player/번호)의 번호예요. 플레이 분석 → 스쿼드 히스토리의 &quot;커뮤니티에 공유&quot;를 누르면 지금 선발이 채워져요.</p>
      </fieldset>
      <FormError state={state} />
      <button disabled={pending} className={submit}>{draft.id ? "고친 내용 저장" : "스쿼드 공유하기"}</button>
    </form>
  );
}

export function CommentForm({ postId }: { postId: number }) {
  const [state, action, pending] = useActionState(addComment, {});
  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="postId" value={postId} />
      <label htmlFor="c-body" className="block font-semibold">댓글</label>
      <textarea id="c-body" name="body" required rows={3} maxLength={LIMITS.comment} defaultValue={state.values?.body ?? ""} className={input} />
      <FormError state={state} />
      <button disabled={pending} className={`${submit} mt-2`}>댓글 달기</button>
    </form>
  );
}

export function NicknameForm() {
  const [state, action, pending] = useActionState(saveNickname, {});
  return (
    <form action={action} className="mt-4">
      <label htmlFor="nick" className="block font-semibold">빌드업에서 쓸 닉네임</label>
      <input id="nick" name="nickname" required minLength={2} maxLength={12} defaultValue={state.values?.nickname ?? ""} className={input} aria-describedby="nick-h" />
      <p id="nick-h" className="text-[15px] text-mute">한글·영문·숫자·밑줄 2~12자. 글과 댓글에 이 이름만 보여요.</p>
      <FormError state={state} />
      <button disabled={pending} className={`${submit} mt-2`}>닉네임 정하기</button>
    </form>
  );
}

/** 글·댓글 신고. 접힌 "신고" 버튼을 열어 사유를 고른다. */
export function ReportForm({ postId, commentId }: { postId: number; commentId?: number }) {
  const [state, action, pending] = useActionState(report, {});
  const id = useId();
  const what = commentId ? "댓글" : "글";
  if (state.done) return <p role="status" className="text-[15px] font-semibold text-mute">{state.done}</p>;
  return (
    <details>
      <summary className="cursor-pointer min-h-11 inline-flex items-center text-[15px] font-semibold text-mute underline underline-offset-4 hover:text-chalk">{what} 신고</summary>
      <form action={action} className="mt-2 rounded-lg border border-rule p-4 bg-stand2">
        <input type="hidden" name="postId" value={postId} />
        {commentId && <input type="hidden" name="commentId" value={commentId} />}
        <fieldset>
          <legend className="font-semibold">이 {what}을 신고하는 이유</legend>
          <div className="mt-2 grid gap-1">
            {Object.entries(REPORT_REASONS).map(([k, label]) => (
              <label key={k} htmlFor={`${id}-${k}`} className="flex items-center gap-2 min-h-11">
                <input id={`${id}-${k}`} type="radio" name="reason" value={k} required className="size-4 accent-amber" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-2 text-[15px] text-mute">같은 {what}은 한 번만 신고할 수 있어요. 기준은 데이터 이용 정책의 게시판 규칙에 적었어요.</p>
        <FormError state={state} />
        <button disabled={pending} className="mt-3 btn border-warn! text-warn disabled:opacity-60">신고하기</button>
      </form>
    </details>
  );
}
