// 스페셜 상점 연습의 그림. 모두 직접 그린 SVG다(넥슨 그림 아님). id는 sp-로 시작한다.
import type { GradeName } from "@/lib/fun/special";
import s from "./special.module.css";

/** 상자·등급·열쇠 아이콘 모음. 화면에 한 번만 넣는다. */
export function Sprite() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
    <symbol id="sp-g-body" viewBox="0 0 100 100"><path d="M13 46h74v40a7 7 0 0 1-7 7H20a7 7 0 0 1-7-7z" fill="var(--c)"/><path d="M66 46h21v40a7 7 0 0 1-7 7H66z" fill="#000" opacity=".16"/><g fill="#fff" opacity=".3"><circle cx="25" cy="60" r="2.4"/><circle cx="34" cy="77" r="2.4"/><circle cx="23" cy="86" r="1.7"/><circle cx="77" cy="62" r="2.4"/><circle cx="69" cy="82" r="2.4"/></g><path d="M43 46h14v47H43z" fill="var(--r)"/><path d="M13 46h74v6H13z" fill="#000" opacity=".22"/></symbol>
    <symbol id="sp-g-lid" viewBox="0 0 100 100"><path d="M50 30C40 6 16 8 20 20c3 9 20 10 30 10zM50 30C60 6 84 8 80 20c-3 9-20 10-30 10z" fill="var(--r)"/><path d="M48 28C40 15 26 13 27 19c2 6 13 8 21 9zM52 28c8-13 22-15 21-9-2 6-13 8-21 9z" fill="#000" opacity=".25"/><rect x="8" y="30" width="84" height="18" rx="5" fill="var(--c)"/><rect x="8" y="30" width="84" height="6" rx="3" fill="#fff" opacity=".22"/><path d="M42 30h16v18H42z" fill="var(--r)"/><rect x="43" y="22" width="14" height="12" rx="5" fill="var(--r)"/><rect x="43" y="22" width="14" height="5" rx="2.5" fill="#fff" opacity=".35"/></symbol>
    <symbol id="sp-i-SSS" viewBox="0 0 48 48"><path d="M24 2l5.6 12.2L43 9.800l-4.700 12.700L46 28l-12.200 3.800L31 45l-7-10-7 10-2.800-13.200L2 28l7.700-5.500L5 9.800l13.400 4.400z" fill="#FFC83D"/><path d="M24 13l3 7 7.500.700-5.600 5 1.700 7.300L24 29l-6.600 4 1.700-7.300-5.600-5L21 20z" fill="#FFF3CF"/></symbol>
    <symbol id="sp-i-SS" viewBox="0 0 48 48"><path d="M13 7h22l10 13-21 23L3 20z" fill="#C58BFF"/><path d="M13 7l5 13h12l5-13zM18 20l6 23 6-23z" fill="#fff" opacity=".45"/><path d="M3 20h15l6 23z" fill="#000" opacity=".15"/></symbol>
    <symbol id="sp-i-S" viewBox="0 0 48 48"><g stroke="#7FD8FF" strokeWidth="3.400" strokeLinecap="round" fill="none"><path id="sp-fl" d="M24 24V4M24 11l-5-5M24 11l5-5M24 18l-6-5M24 18l6-5"/><use href="#sp-fl" transform="rotate(60 24 24)"/><use href="#sp-fl" transform="rotate(120 24 24)"/><use href="#sp-fl" transform="rotate(180 24 24)"/><use href="#sp-fl" transform="rotate(240 24 24)"/><use href="#sp-fl" transform="rotate(300 24 24)"/></g></symbol>
    <symbol id="sp-i-A" viewBox="0 0 48 48"><path d="M21 38h6v7h-6z" fill="#8A6040"/><path d="M24 3l10 13h-5l8 11h-6l9 12H8l9-12h-6l8-11h-5z" fill="#5BD68E"/><path d="M24 3l10 13h-5l8 11h-6l9 12H24z" fill="#000" opacity=".16"/></symbol>
    <symbol id="sp-i-B" viewBox="0 0 48 48"><path d="M24 6c9 0 13 7 13 15v9l4 6H7l4-6v-9c0-8 4-15 13-15z" fill="#93A3B8"/><circle cx="24" cy="40" r="5" fill="#6F8096"/><path d="M17 14c2-3 5-4 7-4" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".5"/></symbol>
    <symbol id="sp-i-key" viewBox="0 0 48 48"><path fillRule="evenodd" d="M15 4a12 12 0 0 1 11.300 16L45 38.500V45h-8v-5h-5v-5h-5l-4-6.500A12 12 0 1 1 15 4zm-2.500 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="var(--g)"/></symbol>
    </svg>
  );
}
export const GradeIcon = ({ k }: { k: GradeName }) => <svg aria-hidden="true"><use href={`#sp-i-${k}`} /></svg>;
export const KeyIcon = () => <svg aria-hidden="true"><use href="#sp-i-key" /></svg>;
export const BoxBody = ({ className }: { className?: string }) => <svg className={className} aria-hidden="true"><use href="#sp-g-body" /></svg>;
export const BoxLid = ({ className }: { className?: string }) => <svg className={className} aria-hidden="true"><use href="#sp-g-lid" /></svg>;

const PAPER = [["#E5484D", "#FFE3A3"], ["#2F9E77", "#FFD9DC"], ["#3E7BFA", "#FFFFFF"], ["#F0A429", "#8C2F39"], ["#8B5CF6", "#CFFAEA"], ["#E9EEF5", "#E5484D"], ["#1F6F8B", "#FFC83D"]];
/** i번 상자의 포장지·리본 색 */
export const paper = (i: number) => {
  const [c, r] = PAPER[(i * 5 + Math.floor(i / 7) * 3) % PAPER.length];
  return { "--c": c, "--r": r } as React.CSSProperties;
};

const BULB = ["#FFC83D", "#FF6B6B", "#5BD68E", "#7FD8FF"];
const WIRE = Array.from({ length: 8 }, (_, i) => `M${i * 145} 2Q${i * 145 + 72} 40 ${i * 145 + 145} 2`).join("");
const BULBS = Array.from({ length: 24 }, (_, i) => {
  const u = ((i % 3) + 0.5) / 3;
  return { left: `${(Math.floor(i / 3) + u) * 12.5}%`, top: 2 + 76 * u * (1 - u), background: BULB[i % 4], boxShadow: `0 0 12px 2px ${BULB[i % 4]}99` };
});
export function WinterScene() {
  return (
    <>
    <svg className={s.scene} viewBox="0 0 1160 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sp-sky" x2="0" y2="1"><stop stopColor="#0B1A3A"/><stop offset=".6" stopColor="#173B5C"/><stop offset="1" stopColor="#2B6377"/></linearGradient><filter id="sp-bl" x="-20%" y="-60%" width="140%" height="240%"><feGaussianBlur stdDeviation="34"/></filter></defs>
    <rect width="1160" height="720" fill="url(#sp-sky)"/>
    <g filter="url(#sp-bl)" opacity=".5"><path d="M-40 190C200 60 420 260 640 130S1010 60 1220 170v70C1010 150 860 230 640 220S200 170-40 290z" fill="#3FE0B0"/><path d="M200 110C420 40 700 170 1220 50v60C800 210 460 130 200 180z" fill="#7C8BFF"/></g>
    <path d="M0 560l70-60 60 44 90-96 90 92 80-54 110 84 100-110 120 116 90-66 100 70 110-90 140 90v140H0z" fill="#143349" opacity=".75"/>
    <path d="M0 620c190-60 360-20 560 6s390-46 600-10v110H0z" fill="#D7ECF5" opacity=".28"/><path d="M0 672c240-44 420 16 650-6s340-36 510-4v60H0z" fill="#EAF6FB" opacity=".4"/>
    </svg>
      <svg className={`${s.scene} ${s.lights}`} viewBox="0 0 1160 44" preserveAspectRatio="none" aria-hidden="true">
        <path d={WIRE} fill="none" stroke="#08111F" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      {BULBS.map((b, i) => <i key={i} className={s.bulb} style={b} />)}
    </>
  );
}

export function VaultScene() {
  return (
    <svg className={s.scene} viewBox="0 0 1160 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="sp-room" cx=".36" cy=".45" r=".8"><stop stopColor="#2F4A44"/><stop offset=".5" stopColor="#162723"/><stop offset="1" stopColor="#0A1311"/></radialGradient><pattern id="sp-plate" width="145" height="120" patternUnits="userSpaceOnUse"><path d="M0 0h145v120H0z" fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="3"/><path d="M2 118V2h141" fill="none" stroke="#fff" strokeOpacity=".06" strokeWidth="2"/><g fill="#fff" fillOpacity=".12"><circle cx="11" cy="11" r="3"/><circle cx="134" cy="11" r="3"/><circle cx="11" cy="109" r="3"/><circle cx="134" cy="109" r="3"/></g></pattern></defs>
    <rect width="1160" height="720" fill="url(#sp-room)"/><rect width="1160" height="720" fill="url(#sp-plate)"/><path d="M0 660h1160v60H0z" fill="#07100E" opacity=".7"/></svg>
  );
}

const around = (n: number, radius: number, angle: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => ({ cx: 200 + radius * Math.cos(angle(i)), cy: 200 + radius * Math.sin(angle(i)) }));
const LAMPS = around(11, 162, (i) => ((i * 30 - 240) * Math.PI) / 180);
const BOLTS = around(12, 120, (i) => (i * Math.PI) / 6 + 0.26).map((p, i) => <circle key={i} r="6.5" {...p} />);

/** 금고 몸통. 켜진 램프 수 = 부스트 게이지 */
export function SafeBody({ on }: { on: number }) {
  const lamps = LAMPS.map((p, i) => <circle key={i} className={`${s.lamp} ${i < on ? s.on : ""}`} r="10" strokeWidth="3" {...p} />);
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="sp-brass" x2="1" y2="1"><stop stopColor="#F6D98C"/><stop offset=".5" stopColor="#B58A3A"/><stop offset="1" stopColor="#6C4E1B"/></linearGradient><linearGradient id="sp-steel" x2="1" y2="1"><stop stopColor="#8FA39D"/><stop offset=".5" stopColor="#50625D"/><stop offset="1" stopColor="#2C3936"/></linearGradient><radialGradient id="sp-gold"><stop stopColor="#FFF6D8"/><stop offset=".45" stopColor="#FFCB55"/><stop offset="1" stopColor="#7A4B08"/></radialGradient></defs>
    <circle cx="200" cy="200" r="184" fill="url(#sp-steel)"/><circle cx="200" cy="200" r="184" fill="none" stroke="#0008" strokeWidth="4"/>{lamps}<circle cx="200" cy="200" r="140" fill="#0A0F0D"/><circle className={s.glow} cx="200" cy="200" r="137" fill="url(#sp-gold)"/><circle cx="200" cy="200" r="140" fill="none" stroke="url(#sp-brass)" strokeWidth="7"/></svg>
  );
}
export function SafeDoor({ turn }: { turn: number }) {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="134" fill="url(#sp-steel)" stroke="#1b2522" strokeWidth="3"/><circle cx="200" cy="200" r="106" fill="none" stroke="#0005" strokeWidth="5"/><circle cx="200" cy="200" r="103" fill="none" stroke="#fff3" strokeWidth="2"/><g fill="url(#sp-brass)">{BOLTS}</g><g className={s.wheel} style={{ transform: `rotate(${turn}deg)` }}><g stroke="url(#sp-brass)" strokeWidth="15" strokeLinecap="round"><path d="M200 128v144.010M137.600 164l124.800 72M137.600 236l124.800-72"/></g><circle cx="200" cy="200" r="50" fill="none" stroke="url(#sp-brass)" strokeWidth="13"/><g fill="#F6D98C"><circle cx="200" cy="126" r="11"/><circle cx="200" cy="274" r="11"/><circle cx="136" cy="163" r="11"/><circle cx="264" cy="237" r="11"/><circle cx="136" cy="237" r="11"/><circle cx="264" cy="163" r="11"/></g><circle cx="200" cy="200" r="21" fill="url(#sp-brass)" stroke="#5a4014" strokeWidth="2"/></g></svg>
  );
}
