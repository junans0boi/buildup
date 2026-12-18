"use client";

import { DivisionIcon } from "@/components/DivisionIcon";
import { divisionName } from "@/lib/record/division";
import { RANK_SOURCE } from "@/lib/rank/parse";
import { useCurrentRank } from "./useCurrentRank";

/**
 * 전적 머리 띠의 "공식경기 지금" 칸. 넥슨 공식 랭킹에서 이 구단주 한 명만 화면이 열린 뒤 받는다(페이지를 막지 않는다).
 * 1만 위 밖이면 프로필의 지금 등급(감독모드일 수 있음). 받는 중이면 잠시 뒤 다시 묻고(머리 엠블럼과 같은 답을 나눠 씀), 실패하면 칸을 숨겨 옆의 역대 최고만 남긴다(차단 뒤 자동 재시도 없음).
 */
export function CurrentRank({ nickname }: { nickname: string }) {
  const r = useCurrentRank(nickname);
  if (r && !r.ok) return null;
  return (
    <div className="rc-prof-now" aria-busy={!r}>
      <dt>공식경기 지금</dt>
      {!r ? (
        <dd className="text-mute">…</dd>
      ) : !r.ranked && r.profile ? (
        <dd title={`${RANK_SOURCE}은 1~10,000위만 나와요. 그 밖이라 넥슨 구단주 프로필의 등급을 보여 드려요(순위·점수 없음).`}>
          <DivisionIcon id={r.profile.division} matchType={r.profile.manager ? 52 : 50} px={36} />
          <span>
            <b>{r.profile.manager ? "감독모드 " : ""}{divisionName(r.profile.division)}</b>
            <small className="text-mute">1만 위 밖</small>
          </span>
        </dd>
      ) : !r.ranked ? (
        <dd className="text-mute" title={`${RANK_SOURCE}은 1~10,000위만 나와요. 그 밖이면 역대 최고만 보여 드려요.`}>1만 위 밖</dd>
      ) : (
        <dd title={`${RANK_SOURCE} 기준, 1시간마다 갱신`}>
          {r.data.division !== null && <DivisionIcon id={r.data.division} matchType={50} px={36} />}
          <span>
            <b>{r.data.division !== null ? divisionName(r.data.division) : "등급 정보 없음"}</b>
            <small className="num">{r.data.rank.toLocaleString("ko-KR")}위 · {r.data.points.toLocaleString("ko-KR")}점</small>
          </span>
        </dd>
      )}
    </div>
  );
}
