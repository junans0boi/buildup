/** 처음 온 사람을 위한 도움말. 접어 두고, 열면 순서와 자주 묻는 질문을 보여 준다. */
function HelpBox({ title, steps, faq }: { title: string; steps: React.ReactNode[]; faq: [string, React.ReactNode][] }) {
  return (
    <details className="box p-5 group">
      <summary className="cursor-pointer font-bold text-lg min-h-[44px] flex items-center gap-2">
        <span aria-hidden className="grid place-items-center w-7 h-7 rounded-md bg-amber text-[#1A1204] font-black">?</span>
        {title}
        <span className="ml-auto text-[15px] font-semibold text-mute group-open:hidden">열기</span>
      </summary>
      <ol className="mt-3 space-y-2 list-decimal pl-6 text-[15px]">
        {steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
      <div className="mt-4 divide-y divide-rule border-y border-rule">
        {faq.map(([q, a]) => (
          <details key={q} className="py-2">
            <summary className="cursor-pointer font-semibold min-h-[40px] flex items-center">{q}</summary>
            <p className="pb-2 text-[15px] text-mute">{a}</p>
          </details>
        ))}
      </div>
    </details>
  );
}

export function EnhanceHelp() {
  return (
    <HelpBox
      title="처음이세요? 이렇게 보면 돼요"
      steps={[
        <>지금 선수의 강화(카드 오른쪽 아래 숫자)와 올리고 싶은 강화를 고르세요.</>,
        <>재료 1장 값을 넣으세요. 이적시장에서 재료로 쓸 선수를 사는 값이에요. 비워 두면 횟수만 알려 드려요.</>,
        <>강화 부스트 게이지는 게임 강화 화면에서 재료를 넣었을 때 찬 칸 수(5칸이 가득)를 그대로 고르면 돼요.</>,
        <>맨 위 결론 문장에서 평균 횟수와 비용을 보고, &lsquo;목표까지 강화&rsquo;로 실제처럼 돌려 보세요.</>,
      ]}
      faq={[
        ["강화가 뭐예요?", "같은 선수나 다른 선수 카드를 재료로 넣어 내 선수의 강화 단계를 올리는 거예요. 강화가 오를수록 능력치가 올라요."],
        ["실패하면 카드가 사라지나요?", "아니요. 카드는 남고 강화 단계가 내려가요. 몇 강으로 내려갈지는 공식 확률표대로 정해져요. 재료로 넣은 카드는 사라져요."],
        ["평균 횟수와 제가 해 본 결과가 왜 달라요?", "강화는 운이라 매번 달라요. 평균은 아주 여러 번 했을 때의 가운데 값이에요. 그래서 '운이 보통이면', '운이 나쁘면' 횟수도 함께 보여 드려요."],
        ["보호는 언제 쓰나요?", "BP를 더 내고 실패해도 강화가 떨어지지 않게 막는 기능이에요. 높은 강화일수록 떨어지면 다시 올리기 어려워서 많이 써요. 공지의 대상 클래스는 5→6강, 그 밖의 선수는 8→9강 시도부터 쓸 수 있어요."],
        ["게이지를 어디서 보나요?", "게임의 강화 화면이나 넥슨 홈페이지의 '강화 부스트 도우미'에서 재료를 넣으면 보여요. 덜 차면 성공 확률이 그만큼 줄어요."],
        ["여기 숫자는 믿을 만한가요?", "성공·복구 확률은 넥슨 공식 공지 표 그대로예요. '비공식'이라고 쓴 부분은 공지로 확인되지 않아 다른 사이트 방식을 따른 거예요."],
      ]}
    />
  );
}

export function FeeHelp() {
  return (
    <HelpBox
      title="수수료가 처음이세요?"
      steps={[
        <>이적시장에 선수를 팔면 게임이 판매 값의 일부(기본 40%)를 수수료로 떼어 가요.</>,
        <>팔 값을 넣고, 해당되는 할인(PC방, TOP CLASS, 쿠폰)을 고르세요.</>,
        <>&lsquo;받아요&rsquo; 옆 숫자가 실제로 내 손에 들어오는 BP예요.</>,
      ]}
      faq={[
        ["할인은 어떻게 받나요?", "프리미엄 PC방에서 팔면 30%, TOP CLASS 혜택이 있으면 20%, 수수료 쿠폰은 쿠폰에 적힌 만큼 할인돼요. 여러 개면 더해서 빼요(비공식)."],
        ["강화하고 팔면 이득인가요?", "강화 탭에서 드는 BP를 계산한 뒤, 여기서 판 값의 받는 돈과 비교해 보세요. 받는 돈이 더 커야 이득이에요."],
      ]}
    />
  );
}
