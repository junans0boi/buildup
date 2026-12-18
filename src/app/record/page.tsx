import type { Metadata } from "next";
import { NICK_HOWTO } from "./LookupHelp";
import { SearchForm } from "./SearchForm";

export const metadata: Metadata = { title: "전적·분석 - 빌드업" };

// 검색 전: 닉네임을 넣으면 무엇을 볼 수 있는지 세 칸으로 미리 보여 준다(.claude/mockups/record-merge.html #empty).
const PREVIEW = [
  { n: "01", title: "한눈에 보기", desc: "최근 20판 승률, 연승·연패, 지금 등급을 맨 위에서 바로.", sample: <><b className="font-num text-[22px] text-amber">55%</b> · 11승 2무 7패 · 3연승</> },
  { n: "02", title: "약점과 고치는 방법", desc: "비슷한 실력의 상대, 같은 선수를 쓴 랭커와 비교해서 고칠 점 3개를 문장으로.", sample: <><span className="rounded-md px-2 py-0.5 text-[12px] font-extrabold bg-[#3A1416] text-warn">고칠 점</span> 슛이 골대로 잘 안 가요</> },
  { n: "03", title: "경기별 기록", desc: "경기마다 슛 위치, 골 나온 시간, 패스 종류별 성공률.", sample: <><span className="inline-grid place-items-center w-6 h-6 rounded bg-amber text-[#1A1204] font-extrabold text-[12px]">승</span> 3 : 1 · 슛 14개 중 유효슛 6개</> },
];

export default function RecordSearchPage() {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">닉네임 하나로 <em className="not-italic text-amber">지난 경기</em>와 <em className="not-italic text-amber">고칠 점</em>을 한 번에</h1>
      <p className="mt-1.5 mb-6 text-mute max-w-[44em]">최근 경기 결과, 슛·패스 기록, 그리고 같은 경기 상대·같은 선수를 쓴 랭커와 비교한 약점과 고치는 방법까지 한 화면에서 보여 드려요.</p>
      <SearchForm recent />
      <p className="mt-2 text-mute">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>

      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {PREVIEW.map((p) => (
          <li key={p.n} className="box p-5">
            <span className="font-num text-xl text-amber leading-none">{p.n}</span>
            <h2 className="mt-1.5 text-[17px] font-extrabold">{p.title}</h2>
            <p className="mt-1 text-mute">{p.desc}</p>
            <p className="mt-4 p-3 rounded-lg bg-night border border-rule text-[14px]">{p.sample}</p>
          </li>
        ))}
      </ul>
      <details className="box mt-4">
        <summary className="cursor-pointer font-bold min-h-12 flex items-center px-5">닉네임은 어디서 보나요?</summary>
        <p className="px-5 pb-4 text-mute">{NICK_HOWTO}</p>
      </details>
    </main>
  );
}
