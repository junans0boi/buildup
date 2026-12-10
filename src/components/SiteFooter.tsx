import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="bg-navy text-white/60 text-[15px]">
      <div className="max-w-page mx-auto px-5 py-10 grid md:grid-cols-[1fr_1.6fr] gap-8">
        <div>
          <p className="font-num text-white text-2xl font-bold">
            BUILD<span className="text-lime">UP</span>
          </p>
          <p className="mt-1">FC온라인 초보 구단주를 위한 선수 키우기 도우미</p>
          <p className="mt-4 text-white/80">
            만든 사람 <span className="font-bold text-white">SteadyToVivid Studio</span> (이준환)
          </p>
          <p>
            <a href="https://Steady2vivid.kro.kr" className="underline underline-offset-4 hover:text-lime">
              https://Steady2vivid.kro.kr
            </a>
          </p>
          <p>&copy; 2026 SteadyToVivid Studio</p>
        </div>
        <div className="space-y-2">
          <p>이 사이트는 넥슨 FC온라인 홈페이지에 공개된 정보와 NEXON Open API를 사용해 만들었습니다. Data based on NEXON Open API</p>
          <p>BuildUp은 EA Sports 및 NEXON과 관련이 없는 비공식 사이트입니다. FC온라인 관련 이미지와 선수·게임 정보의 저작권은 EA Sports 및 NEXON에 있습니다.</p>
          <p>
            <span className="font-bold text-white/85">데이터 무단 수집 금지</span> 미리 허락받지 않은 자동 대량 수집, 복제, 재배포와 접근 제한 우회를 금지합니다. 일반 검색엔진의 색인 수집은 허용합니다.
          </p>
          <p className="pt-3 font-bold text-white/85">
            <Link href="/policy" className="hover:text-lime">데이터 이용 정책·개인정보 처리 안내</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
