import { useState } from "react";
import { THEMES, VALUES_AT } from "@/lib/fun/special";
import { Sprite } from "./Art";
import { Board } from "./Board";
import { Box } from "./Box";
import s from "./special.module.css";

export default function SpecialShop() {
  const [id, setId] = useState(THEMES[0].id);
  const [quick, setQuick] = useState(false);
  const theme = THEMES.find((t) => t.id === id)!;
  return (
    <div className={`box ${s.root}`}>
      <Sprite />
      <div className={s.head}>
        <h2 id="h-special">스페셜 상점 연습 <span>연습용</span></h2>
        <div className={s.tabs} role="group" aria-label="상점 고르기">
          {THEMES.map((t) => <button key={t.id} type="button" className="chip" aria-pressed={t.id === id} onClick={() => setId(t.id)}>{t.name}</button>)}
        </div>
      </div>
      {/* 상점을 오가도 연 상자가 남게 둘 다 두고 숨기기만 한다. */}
      {THEMES.map((t) => (
        <div key={t.id} hidden={t.id !== id}>
          {t.kind === "board" ? <Board theme={t} quick={quick} onQuick={setQuick} /> : <Box theme={t} quick={quick} onQuick={setQuick} />}
        </div>
      ))}
      <p className={s.foot}>
        확률·가격은 넥슨 &lsquo;{theme.nexon}&rsquo; 공개값({theme.checked} 확인), 선수 가치는 데이터센터 {VALUES_AT} 기준. {theme.note} 상점 그림은 빌드업이 그렸어요.{" "}
        <a href="https://iteminfo.nexon.com/probability/fco" target="_blank" rel="noreferrer">넥슨 확률표</a>
      </p>
    </div>
  );
}
