"use client";

import { useActionState } from "react";
import { addClub } from "./actions";

export function AddClub() {
  const [state, action, pending] = useActionState(addClub, {});
  return (
    <form action={action} className="mt-4 max-w-lg">
      <label htmlFor="club-nick" className="block font-bold">구단주명</label>
      <div className="mt-1 flex gap-2">
        <span className="field flex-1 min-w-0"><input id="club-nick" name="nickname" required maxLength={30} autoComplete="off" placeholder="예: CanIrelyTrustYou" /></span>
        <button className="btn pri" disabled={pending}>{pending ? "받는 중…" : "등록"}</button>
      </div>
      <p className="mt-2 text-[15px] text-mute" role="status">
        {pending ? "넥슨에서 최근 경기와 등급을 받고 있어요. 20초쯤 걸릴 수 있어요." : state.error ?? state.done ?? "게임 안 이름과 똑같이 넣어 주세요. 본인 확인은 하지 않아요."}
      </p>
    </form>
  );
}
