// 화면 공용 표기: 큰 BP 금액 줄이기, 억·만 입력 읽기, 조사 고르기.

const loc = (n: number, d = 0) => n.toLocaleString("ko-KR", { maximumFractionDigits: d });
const JO = 1e12;
const EOK = 1e8;
const MAN = 1e4;

/** 큰 금액을 줄인다. 2052 → "2,052", 74500000 → "7,450만", 149000000 → "1.49억", 1472800000 → "14.7억", 3594353000000000 → "3,594조 3,530억". */
export function bigNum(n: number): string {
  if (n < 0) return `-${bigNum(-n)}`;
  if (Math.round(n) < MAN) return loc(n);
  if (Math.round(n / MAN) < MAN) return `${loc(n / MAN)}만`;
  const e = n / EOK;
  const d = e < 10 ? 2 : e < 100 ? 1 : 0; // 유효숫자 3자리(토마스 스튜디오 표기와 같음): 1.49억, 14.7억, 145억
  if (+e.toFixed(d) < MAN) return `${loc(e, d)}억`;
  let jo = Math.floor(n / JO);
  let eok = Math.round((n - jo * JO) / EOK);
  if (eok === MAN) [jo, eok] = [jo + 1, 0];
  return eok ? `${loc(jo)}조 ${loc(eok)}억` : `${loc(jo)}조`;
}

/** bigNum + " BP" */
export const bp = (n: number) => `${bigNum(n)} BP`;

/** "1억 4,240만", "1.5억", "3420", "2조" 같은 입력을 숫자로. 못 읽으면 null. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[,\s]/g, "").replace(/bp$/i, "");
  const m = /^(?:(\d+(?:\.\d+)?)조)?(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)만)?(\d+(?:\.\d+)?)?$/.exec(t);
  if (!t || !m) return null;
  const [, jo, eok, man, one] = m.map((x) => (x === undefined ? 0 : +x));
  return Math.round(jo * JO + eok * EOK + man * MAN + one);
}

type Coda = "none" | "rieul" | "other";
const DIGIT: Coda[] = ["other", "rieul", "none", "other", "none", "none", "other", "rieul", "rieul", "none"]; // 영 일 이 삼 사 오 육 칠 팔 구

/** 단어 끝소리의 받침. 한글, 숫자(읽는 소리), 영문자(이름 소리), %만 판단하고 나머지는 받침 없음으로 본다. */
function coda(word: string): Coda {
  const w = word.trim();
  const c = w.at(-1) ?? "";
  const code = c.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) return code % 28 === 0 ? "none" : code % 28 === 8 ? "rieul" : "other";
  if (/\d/.test(c)) {
    const int = (/[\d,]+(?:\.\d+)?$/.exec(w)?.[0] ?? c).replace(/,/g, "");
    if (c !== "0" || /\./.test(int)) return DIGIT[+c];
    if (+int === 0) return "other"; // 영
    const zeros = /0*$/.exec(int)![0].length;
    return zeros >= 12 ? "none" : "other"; // 십 백 천 만 억은 받침, 조는 없음
  }
  if (/[a-z]/i.test(c)) return /[lr]/i.test(c) ? "rieul" : /[mn]/i.test(c) ? "other" : "none";
  return "none";
}

/** 앞말에 맞는 조사를 붙인다. pair는 "받침 있을 때/없을 때": "을/를", "이/가", "은/는", "으로/로", "이에요/예요". */
export function josa(word: string, pair: `${string}/${string}`): string {
  const [yes, no] = pair.split("/");
  const k = coda(word);
  const useNo = k === "none" || (k === "rieul" && yes === "으로");
  return word + (useNo ? no : yes);
}
