import { createNexonClient, fileStore, memoryStore, type NexonClient } from "./client";

const g = globalThis as { __buildupNexon?: NexonClient };

/**
 * 서버 전체가 하나의 클라이언트를 공유해야 호출 간격·일일 한도가 지켜진다(개발 서버 재시작에도 유지).
 * shortcut: 운영(서버리스)은 파일에 쓸 수 없어 메모리에만 센다. 인스턴스가 늘면 한도 집계가 어긋난다. 서비스 키로 바꿀 때 DB 집계로 옮긴다.
 */
export function nexon(): NexonClient {
  return (g.__buildupNexon ??= createNexonClient({ store: process.env.NODE_ENV === "production" ? memoryStore() : fileStore(".cache/nexon-usage.json") }));
}
