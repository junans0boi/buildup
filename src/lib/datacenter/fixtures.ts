import { STAT_NAMES } from "../ovr";

// 실제 응답 구조(2026-12-10 probe)를 줄여 옮겼다. 넥슨 표기는 "발리슛"처럼 띄어쓰기가 우리 이름과 다를 수 있다.
export const abilityHtml = (v: (i: number) => string, extra = "") =>
  `<div class="playerCardInfoSide"><div class="ovr value">90</div><div class="position"> ST </div>
<div class="pay"><svg></svg><span>34</span></div></div>
<span class="etc height">188cm</span><span class="etc weight">86kg</span><span class="etc foot"> L5 – <strong>R5</strong> </span>
<div class="skill_wrap"><div class="tit">특성</div><span><img alt="x" /><span class="desc">중거리 슛 선호</span></span></div></div>
${extra}<ul class="data_wrap">${STAT_NAMES.map((n, i) => `<li class="ab"
  data-positon=",1,"><div class="txt">${n.replace("발리 슛", "발리슛")}</div><div class="value over60"> ${v(i)} <span class="diff"></span></div></li>`).join("")}</ul>
<div class="ovr_set">${["st", "lw", "cf", "rw", "cam", "lm", "cm", "rm", "cdm", "lwb", "cb", "rwb", "lb", "sw", "rb", "gk"].map((p, i) => `<div class="position ${p} value">${80 + i}</div>`).join("")}</div>`;

