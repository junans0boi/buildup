/** 경기장 선(68×105m 비율, 위가 상대 골문). 크기는 부모가 정한다. 전적 선발 배치·선수 상세 모든 포지션에서 같이 쓴다. */
export function PitchLines({ stroke = "rgba(242,245,247,.62)", className }: { stroke?: string; className?: string }) {
  return (
    <svg viewBox="0 0 680 1050" preserveAspectRatio="none" fill="none" stroke={stroke} strokeWidth="4" className={className} aria-hidden="true">
      <rect x="2" y="2" width="676" height="1046" /><path d="M2 525h676" />
      <circle cx="340" cy="525" r="91.5" /><circle cx="340" cy="525" r="5" fill={stroke} />
      <rect x="138.5" y="2" width="403" height="165" /><rect x="248.5" y="2" width="183" height="55" /><path d="M267 167a91.5 91.5 0 0 0 146 0" />
      <rect x="138.5" y="883" width="403" height="165" /><rect x="248.5" y="993" width="183" height="55" /><path d="M267 883a91.5 91.5 0 0 1 146 0" />
    </svg>
  );
}
