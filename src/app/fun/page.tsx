import type { Metadata } from "next";
import Link from "next/link";
import { Term } from "@/components/Term";
import { NOPAY_EXAMPLES, evPercent, nopaySummary } from "@/lib/fun/model";
import { Grow } from "./Grow";
import { NoPay } from "./NoPay";
import { Practice } from "./Practice";
import { Reaction } from "./Reaction";
import { SpecialLoader } from "./special/SpecialLoader";

export const metadata: Metadata = { title: "재미 - 빌드업" };

const fmt = (n: number) => n.toLocaleString("ko-KR");
const LINKS = [
  ["#special", "스페셜 상점"],
  ["#practice", "상점 연습실"],
  ["#mini", "미니게임"],
  ["#grow", "선수 키우기"],
  ["#nopay", "현질 안 했다면"],
];

export default function FunPage() {
  const sum = nopaySummary(NOPAY_EXAMPLES);
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">재미</h1>
      <p className="mt-1.5 text-mute max-w-[40em]">가짜 돈으로 뽑기를 연습하고, 가볍게 놀다 가는 곳이에요.</p>
      <div className="mt-6 space-y-8">
        <div className="box border-l-2 border-l-amber px-4 py-3">
          <p className="font-semibold">여기 결과는 실제 게임과 아무 상관이 없어요.</p>
          <p className="text-[15px]">스페셜 상점의 확률·가격·선수 가치와 상점 연습실의 확률은 넥슨 공개값이고, 나머지 숫자는 연습용으로 지어낸 값이에요. 진짜 돈이나 게임 재화가 쓰이지 않아요.</p>
        </div>
        <nav aria-label="재미 바로가기">
          <ul className="flex flex-wrap gap-2">
            {LINKS.map(([href, label]) => (
              <li key={href}>
                <a href={href} className="chip">{label}</a>
              </li>
            ))}
            <li>
              <Link href="/fun/pack" className="chip">팩까기 가림판 (방송용)</Link>
            </li>
          </ul>
        </nav>

        <section id="special" className="scroll-mt-28 sm:scroll-mt-20" aria-label="스페셜 상점 연습">
          <SpecialLoader />
        </section>
        <Practice />
        <Reaction />
        <Grow />

        <section id="nopay" className="box scroll-mt-20" aria-labelledby="h-nopay">
          <h2 id="h-nopay" className="text-[19px] font-bold mx-5 sm:mx-6 mt-5">현질 안 했다면</h2>
          <div className="p-5 sm:p-6">
            <NoPay />
            <h3 className="mt-8 font-bold text-lg">받은 선수와 기댓값 비교 <span className="text-[15px] text-warn">예시</span></h3>
            <p className="mt-1 font-semibold">
              예시 {NOPAY_EXAMPLES.length}건에 {fmt(sum.fc)} FC를 썼고, 받은 선수는 기댓값의 {sum.percent}%였어요.
            </p>
            <p className="mt-1 text-[15px] text-mute">
              풀이: <Term name="기댓값" />이 {sum.ev} <Term name="BP" />인데 실제로는 {sum.got} BP어치를 받았다는 뜻이에요. FC와 BP는 단위가 달라서 서로 바꾸지 않고, 같은 상품의 기댓값과만 비교해요.
            </p>
            <ul className="mt-4 grid md:grid-cols-3 gap-4">
              {NOPAY_EXAMPLES.map((x) => {
                const p = evPercent(x.got, x.ev);
                return (
                  <li key={x.label} className="rounded-lg border border-rule bg-stand2 p-5">
                    <p className="text-[15px] text-mute">{x.label}</p>
                    <p className="num text-[22px]">{fmt(x.fc)} FC</p>
                    <p className="mt-1">
                      받은 카드 <span className="num font-bold">{x.got}</span> BP, 기댓값 <span className="num">{x.ev}</span> BP
                    </p>
                    <p className={`mt-1 font-bold ${p >= 100 ? "text-pos-mf" : "text-warn"}`}>기댓값의 {p}%</p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-[15px] text-mute">
              상품, 가격, 기댓값 모두 지어낸 가짜 예시예요. 내 구매 기록을 불러오는 기능은 없어요.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
