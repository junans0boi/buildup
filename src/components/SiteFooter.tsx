import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-rule text-sm text-mute">
      <div className="max-w-page mx-auto px-4 sm:px-5 pt-6 pb-8 grid md:grid-cols-[1fr_1.6fr] gap-x-8 gap-y-4">
        <div className="space-y-1">
          <p>
            <b className="font-num font-extrabold text-chalk tracking-[.04em]">BUILDUP</b> 막 시작한 구단주를 위한 FC온라인 도우미
          </p>
          <p>
            만든 사람 <span className="font-semibold text-chalk">SteadyToVivid Studio</span> (이준환){" "}
            <a href="https://Steady2vivid.kro.kr" className="underline underline-offset-4 hover:text-chalk">Steady2vivid.kro.kr</a>
          </p>
          <p>&copy; 2026 SteadyToVivid Studio</p>
        </div>
        <div className="space-y-1">
          <p>게임 데이터는 넥슨 FC온라인 홈페이지에 공개된 정보와 NEXON Open API 기준이에요. Data based on NEXON Open API</p>
          <p>EA Sports, NEXON과 관계없는 비공식 팬 사이트예요. FC온라인 이미지와 선수·게임 정보의 저작권은 EA Sports와 NEXON에 있어요.</p>
          <p>
            <span className="font-semibold text-chalk">데이터 무단 수집 금지</span> 미리 허락받지 않은 자동 대량 수집, 복제, 재배포와 접근 제한 우회를 금지합니다. 일반 검색엔진의 색인 수집은 허용합니다.
          </p>
          <p className="pt-1">
            <Link href="/policy" className="inline-flex items-center min-h-11 font-semibold text-chalk underline underline-offset-4 hover:text-amber">데이터 이용 정책·개인정보 처리 안내</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
