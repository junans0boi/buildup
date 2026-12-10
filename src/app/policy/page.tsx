import type { Metadata } from "next";
import { AUTO_HIDE_REPORTS, REPORT_GAP_SECONDS } from "@/lib/community/rules";

export const metadata: Metadata = { title: "데이터 이용 정책 - 빌드업" };

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "source",
    title: "어디서 가져온 정보인가요",
    body: (
      <>
        <p>넥슨 FC온라인 홈페이지에 공개된 정보와 NEXON Open API로 만들었어요. 다른 사이트의 데이터는 가져오지 않아요.</p>
        <p className="text-[15px] text-muted">모든 화면 하단에 아래 문구를 적어요.</p>
        <blockquote className="border-l-4 border-sky bg-bg p-4 text-[15px]">이 사이트는 넥슨 FC온라인 홈페이지에 공개된 정보 및 NEXON Open API를 사용합니다. Data based on NEXON Open API</blockquote>
        <blockquote className="border-l-4 border-sky bg-bg p-4 text-[15px]">BuildUp은 EA Sports 및 NEXON과 관련 없는 비공식 사이트이며, FC온라인 관련 이미지와 선수·게임 정보의 저작권은 EA Sports 및 NEXON에 있습니다.</blockquote>
      </>
    ),
  },
  {
    id: "how",
    title: "어떻게 가져오나요",
    body: (
      <ul className="list-disc pl-5 space-y-1">
        <li>공식 홈페이지는 하루 1회, 필요한 페이지만, 요청 사이에 간격을 두고 가져와요.</li>
        <li>넥슨이 중단을 요청하면 즉시 수집을 멈추고, 그 데이터를 쓰는 화면도 내려요.</li>
        <li>접근이 막히면 우회하지 않고 멈춰요. 그때는 Open API로 가능한 기능만 남겨요.</li>
        <li>Open API 데이터는 30일 안에 새로 갱신해요.</li>
      </ul>
    ),
  },
  {
    id: "member",
    title: "회원 정보는 무엇을 저장하나요",
    body: (
      <>
        <p>커뮤니티에 글을 쓰려면 구글 계정으로 로그인해요. 로그인 없이도 모든 화면을 볼 수 있어요.</p>
        <table className="w-full text-[15px]">
          <caption className="sr-only">저장하는 회원 정보</caption>
          <thead>
            <tr className="border-b border-line text-left"><th className="py-2 pr-3">항목</th><th className="py-2">쓰는 곳</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr><td className="py-2 pr-3 font-semibold">구글 계정 고유번호</td><td className="py-2">다음 로그인 때 같은 사람인지 알아보는 데만 써요.</td></tr>
            <tr><td className="py-2 pr-3 font-semibold">이메일 주소</td><td className="py-2">구글이 로그인할 때 함께 보내요. 화면에 보여 주지 않고, 메일도 보내지 않아요.</td></tr>
            <tr><td className="py-2 pr-3 font-semibold">닉네임</td><td className="py-2">직접 정한 이름이에요. 글과 댓글에 이것만 보여요.</td></tr>
            <tr><td className="py-2 pr-3 font-semibold">쓴 글·댓글·추천</td><td className="py-2">게시판에 보여 줘요. 언제 썼는지도 저장해 너무 잦은 글쓰기를 막아요.</td></tr>
            <tr><td className="py-2 pr-3 font-semibold">로그인 쿠키</td><td className="py-2">로그인 상태를 기억해요. 광고·분석 쿠키는 쓰지 않아요.</td></tr>
          </tbody>
        </table>
        <ul className="list-disc pl-5 space-y-1">
          <li>구글 이름·프로필 사진·구글 접근 토큰은 받지도 저장하지도 않아요.</li>
          <li><b>탈퇴하면 바로 지워요.</b> 커뮤니티 화면의 &quot;회원 탈퇴&quot;를 누르면 위 항목과 내가 쓴 글·댓글·추천이 모두 지워지고 되돌릴 수 없어요.</li>
          <li>회원 정보를 다른 곳에 팔거나 넘기지 않아요.</li>
        </ul>
      </>
    ),
  },
  {
    id: "rules",
    title: "게시판 규칙",
    body: (
      <ul className="list-disc pl-5 space-y-1">
        <li>욕설·비방, 음란물, 다른 사람의 개인정보, 광고·도배 글은 쓰지 말아 주세요.</li>
        <li>이런 글과 닉네임은 운영자가 알리지 않고 지울 수 있어요.</li>
        <li>글은 60초, 댓글은 15초에 한 번 쓸 수 있어요.</li>
        <li><b>신고:</b> 로그인한 회원은 남의 글·댓글을 사유(광고·도배, 욕설·비방, 음란·불법, 개인정보 노출, 그 밖의 규칙 위반)를 골라 신고할 수 있어요. 같은 글·댓글은 한 사람이 한 번만, 신고는 {REPORT_GAP_SECONDS}초에 한 번 할 수 있어요.</li>
        <li><b>자동 숨김:</b> 처리 안 된 신고가 {AUTO_HIDE_REPORTS}건 쌓이면 운영자가 보기 전에 자동으로 숨겨요. {AUTO_HIDE_REPORTS}건은 빌드업이 정한 임시 기준이라 회원 수에 따라 바뀔 수 있어요.</li>
        <li><b>운영자 처리:</b> 운영자는 신고된 글·댓글을 보고 숨기거나, 지우거나, 신고를 기각해 다시 보이게 해요. 지운 글·댓글은 되돌릴 수 없어요. 신고한 사람은 다른 회원에게 알리지 않아요.</li>
      </ul>
    ),
  },
  {
    id: "no",
    title: "하지 않는 일",
    body: (
      <ul className="list-disc pl-5 space-y-1">
        <li>다른 경쟁 사이트의 데이터를 가져오지 않아요.</li>
        <li>원본 경기 기록을 쌓지 않아요. 집계한 결과만 저장해요.</li>
        <li>API 키를 공개 저장소에 올리지 않아요.</li>
      </ul>
    ),
  },
  {
    id: "scrape",
    title: "이 사이트의 데이터를 가져가려면",
    body: (
      <>
        <p><span className="font-bold">데이터 무단 수집 금지.</span> 미리 허락받지 않은 자동 대량 수집, 복제, 재배포와 접근 제한 우회를 금지합니다.</p>
        <p>일반 검색엔진의 색인 수집은 허용합니다.</p>
      </>
    ),
  },
  {
    id: "money",
    title: "영리와 보관",
    body: (
      <ul className="list-disc pl-5 space-y-1">
        <li>비영리로 운영해요. 넥슨의 승낙을 받기 전에는 광고도 유료 기능도 붙이지 않아요.</li>
        <li>아직 넥슨의 허락은 받지 않은 상태예요. 그래서 위 약속을 먼저 지켜요.</li>
      </ul>
    ),
  },
  {
    id: "contact",
    title: "문의",
    body: (
      <>
        <p>넥슨 고객센터(help.nexon.com)에 비영리 이용 문의를 함께 하고 있어요.</p>
        <p>빌드업 쪽 문의 방법은 아직 정하지 않았어요. 정해지면 여기에 적어요.</p>
      </>
    ),
  },
];

export default function PolicyPage() {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">데이터 이용 정책</h1>
          <p className="mt-2 text-white/75 max-w-[40em]">빌드업이 어떤 데이터를 어떻게 쓰는지 쉬운 말로 적었어요. 법률 문서가 아니라 우리가 지키려는 약속이에요.</p>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pt-8 pb-16">
        <div className="panel p-6 border-t-4 border-t-lime">
          <p className="text-xl font-bold">한 줄 결론: 공개된 정보만, 하루 한 번만, 요청이 오면 바로 멈춰요. 회원 정보는 최소로 받고 탈퇴하면 바로 지워요. 돈은 받지 않아요.</p>
        </div>
        <div className="mt-8 grid lg:grid-cols-2 gap-6 items-start">
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className="panel scroll-mt-20" aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`} className="panel-head text-xl px-6 pt-5">{s.title}</h2>
              <div className="p-6 space-y-2">{s.body}</div>
            </section>
          ))}
        </div>
        <p className="mt-8 text-[15px] text-muted">마지막으로 고친 날 2026-12-10.</p>
      </div>
    </main>
  );
}
