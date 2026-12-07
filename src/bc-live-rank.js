// =========================
// 방송 대항전 랭킹: 아직 확정 안 된(집계 중) 방송도 참여 3명 이상이면 같이 보여 주기
// - 메모리에 올라와 있는 진행 중 방송만 봄 (DB를 따로 읽지 않음 → 부담·부작용 없음)
// - 확정된 방송과 id가 겹치면 확정 쪽이 이김
// =========================
const CACHE = new Map();   // key → { at, list: [stats] }

/** BC 안의 진행 중(확정 전) 방송 통계 목록. stats는 각 진단소 getStats 결과 그대로 */
export function liveBcStats(key, BC, getStats, ttl = 5000) {
  const c = CACHE.get(key), t = Date.now();
  if (c && t - c.at < ttl) return c.list;
  const list = [];
  for (const b of BC.values()) {
    try {
      if (!b?.row || b.row.status === "final" || b.row.final_stats) continue;
      const s = getStats(b);
      if (s && s.status !== "final") list.push({ s, row: b.row });
    } catch { /* 한 방송이 이상해도 랭킹은 계속 */ }
  }
  CACHE.set(key, { at: t, list });
  return list;
}

/** 확정 rows + 집계 중 rows 합치기 (id 겹치면 확정 우선) */
export function mergeLive(finalRows, liveRows) {
  const seen = new Set(finalRows.map((r) => r.id));
  return [...finalRows, ...liveRows.filter((r) => !seen.has(r.id)).map((r) => ({ ...r, live: true }))];
}
