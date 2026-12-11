import Link from "next/link";
import { MATCH_COUNTS } from "@/lib/nexon/record";

/** 닉네임 찾는 법. 전적 검색 첫 화면과 못 찾았을 때 함께 쓴다. */
export const NICK_HOWTO = "닉네임은 게임에 보이는 내 구단주 이름이에요. 대소문자와 띄어쓰기까지 똑같이 넣고, 닉네임을 바꿨다면 바뀐 이름으로 찾아 주세요.";

/** 처음 여는 닉네임은 경기 상세를 0.25초 간격으로 한 판씩 받는다(client.ts minIntervalMs). */
export const loadSeconds = (n: number) => Math.ceil(n * 0.25) + 2;
export const LOAD_NOTE = `처음 여는 닉네임은 경기 기록을 한 판씩 차례로 불러와서 ${MATCH_COUNTS.map((n) => `${n}판 약 ${loadSeconds(n)}초`).join(", ")} 걸려요. 한 번 불러온 경기는 저장해 두어 다음부터는 바로 보여요.`;

/** 불러오지 못했을 때: 다시 시도하는 법과 닉네임 없이 쓸 수 있는 화면. */
export function LookupHelp({ notFound, retryHref }: { notFound: boolean; retryHref: string }) {
  return (
    <div className="mt-4 space-y-3 text-mute max-w-2xl">
      {notFound ? <p>{NICK_HOWTO}</p> : <p><a href={retryHref} className="btn ghost text-chalk">다시 시도</a></p>}
      <p>
        닉네임 없이도 볼 수 있어요:{" "}
        <Link href="/tier" className="underline underline-offset-4 hover:text-amber text-chalk">선수 티어</Link>,{" "}
        <Link href="/player" className="underline underline-offset-4 hover:text-amber text-chalk">선수 검색</Link>,{" "}
        <Link href="/enhance" className="underline underline-offset-4 hover:text-amber text-chalk">육성 계산기</Link>
      </p>
    </div>
  );
}
