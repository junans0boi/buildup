// 스페셜 상점 연습의 그림. 모두 직접 그린 SVG다(넥슨 그림 아님). id는 sp-로 시작한다.
import s from "./special.module.css";

/** 상자·등급·열쇠 아이콘 모음. 화면에 한 번만 넣는다. */
export function Sprite() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
    <symbol id="sp-flake" viewBox="0 0 48 48"><g stroke="currentColor" strokeWidth="3.400" strokeLinecap="round" fill="none"><path id="sp-fl" d="M24 24V4M24 11l-5-5M24 11l5-5M24 18l-6-5M24 18l6-5"/><use href="#sp-fl" transform="rotate(60 24 24)"/><use href="#sp-fl" transform="rotate(120 24 24)"/><use href="#sp-fl" transform="rotate(180 24 24)"/><use href="#sp-fl" transform="rotate(240 24 24)"/><use href="#sp-fl" transform="rotate(300 24 24)"/></g></symbol>
    <symbol id="sp-g-body" viewBox="0 0 100 100"><path d="M13 46h74v42a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5z" fill="#D3202B"/><path d="M68 46h19v42a5 5 0 0 1-5 5H68z" fill="#000" opacity=".16"/><g color="#fff"><use href="#sp-flake" x="18" y="54" width="13" height="13"/><use href="#sp-flake" x="27" y="75" width="13" height="13"/><use href="#sp-flake" x="70" y="55" width="13" height="13"/><use href="#sp-flake" x="60" y="76" width="13" height="13"/></g><path d="M43 46h14v47H43z" fill="#F2A71B"/><path d="M43 46h5v47h-5z" fill="#fff" opacity=".25"/><path d="M13 46h74v5H13z" fill="#000" opacity=".25"/></symbol>
    <symbol id="sp-g-lid" viewBox="0 0 100 100"><path d="M50 30C40 6 16 8 20 20c3 9 20 10 30 10zM50 30C60 6 84 8 80 20c-3 9-20 10-30 10z" fill="#F2A71B"/><path d="M48 28C40 15 26 13 27 19c2 6 13 8 21 9zM52 28c8-13 22-15 21-9-2 6-13 8-21 9z" fill="#7A3E05" opacity=".55"/><rect x="8" y="30" width="84" height="18" rx="4" fill="#E22C36"/><rect x="8" y="30" width="84" height="5" rx="2.5" fill="#fff" opacity=".25"/><path d="M42 30h16v18H42z" fill="#F2A71B"/><rect x="43" y="22" width="14" height="12" rx="5" fill="#FFC546"/></symbol>
    <symbol id="sp-i-key" viewBox="0 0 48 48"><path transform="rotate(-45 24 24)" fillRule="evenodd" d="M-2 11l23 10.500H50V34h-4.500v-7H42v5h-4.500v-5H21L-2 37zM3 19v10l10-5z" fill="var(--g)" /></symbol>
    <symbol id="sp-i-coin" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#B9791B"/><circle cx="50" cy="48" r="42" fill="#F2B93B"/><circle cx="50" cy="48" r="33" fill="#E0A02A"/><path d="M50 15a33 33 0 0 1 33 33" fill="none" stroke="#FFE9A8" strokeWidth="4" strokeLinecap="round"/><g color="#FFF3C9"><use href="#sp-flake" x="28" y="26" width="44" height="44"/></g></symbol>
    <symbol id="sp-i-bp" viewBox="0 0 100 100"><path d="M22 10h56v72L50 92 22 82z" fill="#fff" stroke="#B9BEC7" strokeWidth="2"/><g fill="#E8AE35" stroke="#A86F14" strokeWidth="1.5"><ellipse cx="41" cy="72" rx="14" ry="5"/><ellipse cx="41" cy="66" rx="14" ry="5"/><ellipse cx="41" cy="60" rx="14" ry="5"/><ellipse cx="41" cy="54" rx="14" ry="5"/><ellipse cx="60" cy="73" rx="13" ry="5"/><ellipse cx="60" cy="67" rx="13" ry="5"/></g><text x="50" y="38" textAnchor="middle" fontSize="22" fontWeight="900" fill="#111">BP</text></symbol>
    <symbol id="sp-i-pack" viewBox="0 0 100 100"><path d="M24 10h52v80H24z" fill="#1F2A44"/><path d="M24 10h52v10H24zM24 80h52v10H24z" fill="#E8AE35"/><circle cx="50" cy="42" r="10" fill="#E8AE35"/><path d="M32 72c2-14 10-18 18-18s16 4 18 18z" fill="#E8AE35"/></symbol>
    <symbol id="sp-i-coupon" viewBox="0 0 100 100"><path d="M10 28h80v14a8 8 0 0 0 0 16v14H10V58a8 8 0 0 0 0-16z" fill="#12402F"/><text x="50" y="60" textAnchor="middle" fontSize="30" fontWeight="900" fill="#08DE68">%</text></symbol>
    <symbol id="sp-i-box" viewBox="0 0 100 100"><use href="#sp-g-body"/><use href="#sp-g-lid"/></symbol>
    </svg>
  );
}
export type ItemKind = "box" | "bp" | "coin" | "pack" | "coupon" | "key";
/** 회색 칸에 담긴 아이템 그림 */
export const ItemImg = ({ kind }: { kind: ItemKind }) => <span className={s.img}><svg aria-hidden="true"><use href={`#sp-i-${kind}`} /></svg></span>;
export const KeyIcon = () => <svg aria-hidden="true"><use href="#sp-i-key" /></svg>;
export const BoxBody = ({ className }: { className?: string }) => <svg className={className} aria-hidden="true"><use href="#sp-g-body" /></svg>;
export const BoxLid = ({ className }: { className?: string }) => <svg className={className} aria-hidden="true"><use href="#sp-g-lid" /></svg>;

export const Flake = ({ style }: { style?: React.CSSProperties }) => <svg className={s.flake} style={style} aria-hidden="true"><use href="#sp-flake" /></svg>;
/** 뚜껑이 열릴 때 양옆으로 풀리는 리본 */
export const Ribbons = () => (
  <svg className={s.ribbons} viewBox="0 0 200 100" aria-hidden="true"><g fill="none" stroke="#F2A71B" strokeWidth="7" strokeLinecap="round"><path d="M76 40C52 20 56 74 34 58S16 40 4 58" /><path d="M124 40c24-20 20 34 42 18s18-18 30 0" /></g></svg>
);

const BULB = ["#FFC83D", "#FF6B4A", "#FFE3A3"];
const WIRE = Array.from({ length: 8 }, (_, i) => `M${i * 145} 2Q${i * 145 + 72} 40 ${i * 145 + 145} 2`).join("");
const BULBS = Array.from({ length: 24 }, (_, i) => {
  const u = ((i % 3) + 0.5) / 3;
  return { left: `${(Math.floor(i / 3) + u) * 12.5}%`, top: 2 + 76 * u * (1 - u), background: BULB[i % 3], boxShadow: `0 0 12px 2px ${BULB[i % 3]}99` };
});
/** 책장 한 칸에 놓인 선물과 책: [x, 폭, 높이, 색] */
const SHELF = [[14, 70, 62, "#7E2A22"], [92, 46, 84, "#2F4A3A"], [146, 16, 92, "#8A6A3A"], [165, 14, 84, "#5A2B22"], [182, 18, 96, "#3B4A4A"], [212, 64, 50, "#A8853F"]] as const;
export function WinterScene() {
  return (
    <>
    <svg className={s.scene} viewBox="0 0 1160 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="sp-shelf" width="290" height="180" patternUnits="userSpaceOnUse">
          <rect width="290" height="180" fill="#2A1510" />
          {SHELF.map(([x, w, h, c]) => <g key={x}><rect x={x} y={164 - h} width={w} height={h} rx="2" fill={c} />{w > 40 && <path d={`M${x + w / 2 - 4} ${164 - h}h8v${h}h-8z`} fill="#D9A441" opacity=".7" />}</g>)}
          <path d="M0 164h290v16H0zM280 0h10v180h-10z" fill="#4A2618" /><path d="M0 164h290v3H0z" fill="#8A5230" />
        </pattern>
        <radialGradient id="sp-candle" cx=".5" cy=".42" r=".75"><stop stopColor="#7A3A18" stopOpacity=".55" /><stop offset=".55" stopColor="#3A180C" stopOpacity=".65" /><stop offset="1" stopColor="#0D0503" stopOpacity=".85" /></radialGradient>
      </defs>
      <rect width="1160" height="720" fill="url(#sp-shelf)" /><rect width="1160" height="720" fill="url(#sp-candle)" />
    </svg>
      <svg className={`${s.scene} ${s.lights}`} viewBox="0 0 1160 44" preserveAspectRatio="none" aria-hidden="true">
        <path d={WIRE} fill="none" stroke="#1E3A22" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      {BULBS.map((b, i) => <i key={i} className={s.bulb} style={b} />)}
    </>
  );
}

/** 상점 배경의 금빛 결 */
const HAIR = Array.from({ length: 34 }, (_, i) => `M${-60 + ((i * 97) % 520)} ${760 - ((i * 53) % 300)}C${260 + ((i * 71) % 300)} ${520 - ((i * 37) % 260)} ${620 + ((i * 43) % 260)} ${430 - ((i * 61) % 330)} 1220 ${((i * 89) % 520) - 60}`);
export function DerbyScene() {
  return (
    <svg className={s.scene} viewBox="0 0 1160 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="sp-room" cx=".7" cy=".2" r=".95"><stop stopColor="#6B4524" /><stop offset=".45" stopColor="#2E1A0D" /><stop offset="1" stopColor="#120904" /></radialGradient>
        <linearGradient id="sp-hair"><stop stopColor="#C98A45" stopOpacity="0" /><stop offset=".6" stopColor="#E3A765" /><stop offset="1" stopColor="#FFE0B0" /></linearGradient>
      </defs>
      <rect width="1160" height="720" fill="url(#sp-room)" />
      <g fill="none" stroke="url(#sp-hair)" opacity=".3">{HAIR.map((d, i) => <path key={i} d={d} strokeWidth={1 + (i % 4) * 1.6} />)}</g>
    </svg>
  );
}

const BAND = "PREMIUM KEY SHOP ".repeat(2);
/** 상자 안 6자리, 넘치면 바깥 바닥: [x, z, 바닥 높이] */
const SPOTS = [...[-3, 0, 3].flatMap((x) => [[x, -1.9, 2], [x, 1.9, 2]]), ...[-8, -11, -14].flatMap((x) => [[x, 1, 2], [x, -4, 2]]), ...[8, 11].flatMap((x) => [[x, 1, 2], [x, -4, 2]]), [-6, 7, 2], [-2, 7, 2]];
/** 열쇠 상자. CSS 3D 상자라 뚜껑이 실제로 열린다. 크기는 글자 크기(1em)로 정한다. */
export function KeyBox({ className = "", keys = 0 }: { className?: string; keys?: number }) {
  const cards = keys <= 6 ? keys : 0; // 몇 개 안 되면 카드로 세우고, 많으면 묶음으로 쌓는다
  const n = cards ? 0 : !keys ? 0 : keys < 100 ? 6 : keys < 1600 ? 13 : 18;
  const tall = keys < 100 ? 2.6 : 4;
  return (
    <span className={`${s.kbv} ${className}`} aria-hidden="true">
      <span className={s.kb}>
        <i className={s.kfl} /><i className={s.kba} /><i className={s.kle} />
        {SPOTS.slice(0, n).map(([x, z, y], i) => (
          <span key={i} className={s.stack} style={{ transform: `translate3d(${x}em,${y}em,${z}em)`, "--h": `${tall}em` } as React.CSSProperties}><i /><i /><i><KeyIcon /></i></span>
        ))}
        {Array.from({ length: cards }, (_, i) => (
          <i key={i} className={s.keycard} style={{ transform: `translate3d(${(i - (cards - 1) / 2) * Math.min(3, 7 / cards)}em,0,${1 - i * 0.4}em)` }}><KeyIcon /></i>
        ))}
        <i className={s.kfr}><b>{BAND}</b></i><i className={s.kri}><KeyIcon /></i>
        <span className={s.klid}><i className={s.kun} /><i className={s.kto}><b>{BAND}</b><b>{BAND}</b></i></span>
      </span>
    </span>
  );
}
/** 등급 글자 둘레의 전기 */
export const Bolt = () => (
  <svg className={s.bolt} viewBox="0 0 200 60" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round"><path d="M6 34l12-9 9 13 16-7 10 12 19-11 14 9 21-13 13 12 18-9 16 10 12-14 15 9 13-8" /><path d="M14 44l15-6 14 9 20-12 13 10 24-5 17 8 21-12 19 9 16-10 13 7" /></g></svg>
);
