// iteminfo.nexon.com이 서버 요청을 막을 때(Cloudflare 보안 검사, 12-21 확인) 쓰는 확률표 내보내기.
// 1) 브라우저로 https://iteminfo.nexon.com/probability/fco 를 연다  2) 개발자 도구 콘솔에 이 파일 내용을 붙여 넣는다
// 3) 끝나면 콘솔에 나온 JSON을 shop-tables.json으로 저장  4) 서버에서 pnpm collect:shop --import shop-tables.json
// 판매 중 웹샵 구성품 이름(NAMES)에서 시작해 표 안의 이름을 따라 내려간다. 요청은 하나씩 2초 간격, 최대 120개.
(async () => {
  // 웹샵 '구성품' 이름 그대로. 웹샵 목록이 바뀌면 고친다(서버 DB: select distinct p->>'name' from shop_product, jsonb_array_elements(parts) p where on_sale).
  const NAMES = window.SHOP_NAMES || prompt("웹샵 구성품 이름(줄바꿈 대신 | 로 구분)").split("|");
  const norm = (s) => s.replace(/^(\[★+\]\s*)+/, "").replace(/\s+/g, " ").trim();
  const doc = (h) => new DOMParser().parseFromString(h, "text/html");
  const list = [...doc(await (await fetch("/probability/fco")).text()).querySelectorAll('a[href*="sn="]')]
    .map((a) => [+a.getAttribute("href").match(/sn=(\d+)/)[1], a.textContent.trim().replace(/\s+/g, " ")])
    .sort((a, b) => b[0] - a[0]);
  const snOf = (n) => (list.find(([, t]) => norm(t) === norm(n)) || [])[0];
  const out = new Map();
  let last = 0;
  async function get(sn) {
    if (!sn || out.has(sn) || out.size >= 120) return;
    const w = last + 2000 - Date.now();
    if (w > 0) await new Promise((r) => setTimeout(r, w));
    last = Date.now();
    const d = doc(await (await fetch("/probability/fco?sn=" + sn)).text());
    let grade = null;
    const rows = [...d.querySelectorAll("tbody tr")].map((tr) => {
      const c = (k) => tr.querySelector("td." + k)?.textContent.trim().replace(/\s+/g, " ");
      if (c("rating") !== undefined) grade = c("rating");
      return { grade, item: c("name"), count: +c("amount").replace(/\D/g, ""), pct: +c("percent").replace("%", "") };
    });
    const title = d.querySelector("h3.name").textContent.trim().replace(/\s+/g, " ");
    out.set(sn, { sn, title, rows });
    console.log(out.size, sn, title);
    for (const r of rows) await get(snOf(r.item));
    if (rows.every((r) => r.item.startsWith("눈꽃 설탕"))) for (const [s, t] of list) if (/^\[클래식\] [123]★/.test(norm(t))) await get(s);
    if (rows.some((r) => /박씨/.test(r.item))) for (const [s, t] of list) if (/\[박씨 2개\].*대박/.test(t)) { await get(s); break; }
  }
  for (const n of NAMES) await get(snOf(n));
  const json = JSON.stringify([...out.values()]);
  console.log(json);
  window.SHOP_TABLES = json;
})();
