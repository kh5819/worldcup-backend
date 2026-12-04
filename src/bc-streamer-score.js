// =========================
// 방송 대항전 랭킹: 스트리머 본인 점수 붙이기 (IQ·에이징 커브 1·2탄·붕어빵·눈치·좀비·공포·상식·언어 공용)
// - cfg.entTable 없으면(상식·언어 퀴즈쇼: 스트리머는 진행만) 개인 기록만 봄
// - cfg.same(기록, 줄): 개인 기록이 이 방송과 같은 조건인지 (없으면 mode 같음), cfg.resCols: 조건 확인용 칸 더 읽기
// 1) 그 방송에 스트리머가 직접 참여한 기록 (src "bc")
// 2) 없으면 같은 모드의 스트리머 개인 기록 중 방송 시각에 가장 가까운 것 — 공개(is_public)·정상 기록만 (src "self")
// 3) 그래도 없으면 null → 화면에 「미응시」
// - 스트리머 것만 골라 읽음 (owner_key·user_id로 거름 → 1000행 잘림 걱정 없음), 1분 캐시
// - 실패해도 랭킹은 그대로 나감 (점수만 빠짐)
// =========================
const CACHE = new Map(); // key → { at, map }
const TTL = 60000;

/**
 * @param SB supabase client
 * @param cfg { key, entTable?, resTable, fields: ["total","iq"], same?, resCols? }
 * @param rows 랭킹 줄 (id, _owner, _uid, _mode, at)
 */
export async function attachStreamerScores(SB, cfg, rows) {
  if (!SB || !rows.length) return rows;
  const ck = cfg.key + ":" + rows.map((r) => r.id).join(",");
  const c = CACHE.get(ck);
  let map = c && Date.now() - c.at < TTL ? c.map : null;
  if (!map) {
    try { map = await lookup(SB, cfg, rows); CACHE.set(ck, { at: Date.now(), map }); if (CACHE.size > 50) CACHE.delete(CACHE.keys().next().value); }
    catch (e) { console.error(`[${cfg.key} streamer score]`, e?.message || e); map = new Map(); }
  }
  for (const r of rows) { r.streamerScore = map.get(r.id) || null; delete r._owner; delete r._uid; delete r._mode; }
  return rows;
}

async function lookup(SB, cfg, rows) {
  const F = cfg.fields.join(", "), ids = rows.map((r) => r.id);
  const keys = [...new Set(rows.map((r) => r._owner).filter(Boolean))], uids = [...new Set(rows.map((r) => r._uid).filter(Boolean))];
  const val = (v) => v == null ? null : typeof v === "number" || typeof v === "boolean" ? v : Number.isFinite(+v) ? +v : String(v);
  const pickF = (x) => Object.fromEntries(cfg.fields.map((f) => [f, val(x[f])]));
  const same = cfg.same || ((x, r) => x.mode === r._mode);
  const out = new Map();
  // 1) 방송 안 직접 참여
  const ent = [];
  if (cfg.entTable && keys.length) { const { data } = await SB.from(cfg.entTable).select(`bc_id, owner_key, user_id, flagged, created_at, ${F}`).in("bc_id", ids).in("owner_key", keys).limit(1000); ent.push(...(data || [])); }
  if (cfg.entTable && uids.length) { const { data } = await SB.from(cfg.entTable).select(`bc_id, owner_key, user_id, flagged, created_at, ${F}`).in("bc_id", ids).in("user_id", uids).limit(1000); ent.push(...(data || [])); }
  for (const r of rows) {
    const mine = ent.filter((e) => e.bc_id === r.id && !e.flagged && ((r._owner && e.owner_key === r._owner) || (r._uid && e.user_id === r._uid)));
    if (mine.length) { const e = mine.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0]; out.set(r.id, { ...pickF(e), src: "bc" }); }
  }
  // 2) 개인 기록 (공개·정상·같은 모드)
  const need = rows.filter((r) => !out.has(r.id));
  if (!need.length) return out;
  const nk = [...new Set(need.map((r) => r._owner).filter(Boolean))], nu = [...new Set(need.map((r) => r._uid).filter(Boolean))];
  const res = [];
  if (nk.length) { const { data } = await SB.from(cfg.resTable).select(`owner_key, user_id, mode, created_at, ${F}${cfg.resCols ? ", " + cfg.resCols : ""}`).in("owner_key", nk).eq("is_public", true).eq("flagged", false).order("created_at", { ascending: false }).limit(1000); res.push(...(data || [])); }
  if (nu.length) { const { data } = await SB.from(cfg.resTable).select(`owner_key, user_id, mode, created_at, ${F}${cfg.resCols ? ", " + cfg.resCols : ""}`).in("user_id", nu).eq("is_public", true).eq("flagged", false).order("created_at", { ascending: false }).limit(1000); res.push(...(data || [])); }
  for (const r of need) {
    const at = Date.parse(r.at || "") || Date.now();
    const mine = res.filter((x) => same(x, r) && ((r._owner && x.owner_key === r._owner) || (r._uid && x.user_id === r._uid)));
    if (!mine.length) continue;
    const best = mine.sort((a, b) => Math.abs(Date.parse(a.created_at) - at) - Math.abs(Date.parse(b.created_at) - at))[0];
    out.set(r.id, { ...pickF(best), src: "self" });
  }
  return out;
}
