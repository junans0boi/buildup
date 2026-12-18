import { sharedPool } from "@/db/pool";
import { createCreatorService, pgCreatorStore, pgPeople, type CreatorList } from "./nexon";

const g = globalThis as { __buildupCreator?: ReturnType<typeof createCreatorService>; __buildupCreatorBusy?: boolean };
const service = () => (g.__buildupCreator ??= createCreatorService({
  store: pgCreatorStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now(), sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
}));

/** 홈 스트리머 탭에 쓸 인플루언서 랭킹과 사람별 닉네임·방송국. 처음 한 번만 넥슨을 기다리고, 그 뒤엔 캐시(지난 값)를 바로 준다. */
export async function creatorBoard() {
  const r = await service().get();
  const people = r.ok ? await pgPeople(sharedPool()).read([...r.list.creator, ...r.list.pro].map((c) => c.key)) : new Map();
  return { r, people };
}

/** 응답 뒤(after)에: 10분 지났으면 새로 받고, 닉네임 찾기 한 걸음. 한 프로세스에서 한 번에 하나만. */
export async function creatorChores(list: CreatorList | null, due: boolean) {
  if (g.__buildupCreatorBusy) return;
  g.__buildupCreatorBusy = true;
  try {
    if (due) {
      const r = await service().refresh();
      if (r.ok) list = r.list;
    }
    if (list) await service().findStep(pgPeople(sharedPool()), list);
  } catch {
    // 화면은 이미 나갔다. 실패는 요청 로그(datacenter_request_log)에 남는다
  } finally {
    g.__buildupCreatorBusy = false;
  }
}
