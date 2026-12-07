// =========================
// 채팅 몬스터 습격 — 랭킹 (2026-12-04)
// · 표: sql/chatmon_best_20261204.sql (chatmon_best). 혼자 하기(solo)·스트리머 연동(streamer) 따로, 한 사람(방송)당 1줄
// · 점수는 서버가 같은 씨앗·입력 기록으로 판을 다시 돌려 얻은 값만 씀 (chatmon.js)
// · 표가 없거나 DB가 느려도 게임은 그대로 (조용히 건너뛰고 5분 뒤 다시 시도)
// =========================
const T = "chatmon_best";
export const TOP_N = { solo: 50, streamer: 300 }; // 볼 수 있는 순위 (스트리머는 300명까지)
const isUuid = (k) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k);

export function createCmRank(SA) {
  let down = 0, warned = false; const boards = new Map();
  const up = () => !!SA && (!down || Date.now() - down > 5 * 60_000);
  const offline = (error) => { if (/does not exist|schema cache|relation/i.test(error?.message || "")) { if (!warned) { warned = true; console.warn("[cm-rank] 표 없음 — sql/chatmon_best_20261204.sql 적용 전"); } down = Date.now(); return true; } return false; };

  const LG = (l) => (l === "ja" || l === "en" ? l : "ko");
  /** e: { key, mode, lang, userId, platform, name, score, wave, kills, combo, wpm, viewers } */
  async function record(e) {
    if (!up() || !e?.key || !(e.score > 0)) return null;
    const { data: o, error } = await SA.from(T).select("best, games").eq("player_key", e.key).maybeSingle();
    if (error) { if (!offline(error)) console.error("[cm-rank] read", error.message); return null; }
    const prev = o?.best || 0, better = e.score > prev, nowIso = new Date().toISOString();
    const row = { player_key: e.key, mode: e.mode, lang: LG(e.lang), user_id: e.userId && isUuid(e.userId) ? e.userId : null, platform: e.platform || null, nickname: String(e.name || "").slice(0, 20) || null, games: (o?.games || 0) + 1, updated_at: nowIso };
    if (better) Object.assign(row, { best: e.score, wave: e.wave | 0, kills: e.kills | 0, best_combo: e.combo | 0, wpm: e.wpm | 0, viewers: e.viewers | 0, best_at: nowIso });
    else if (!o) return null;
    const { error: e2 } = await SA.from(T).upsert(row, { onConflict: "player_key" });
    if (e2) { if (!offline(e2)) console.error("[cm-rank] write", e2.message); return null; }
    boards.delete(e.mode + ":" + LG(e.lang));
    return { best: Math.max(prev, e.score), prev, newBest: better };
  }
  async function top(mode, key, lang = "ko") {
    if (!up()) return { ok: false, error: down ? "NOT_READY" : "NO_DB" };
    lang = LG(lang); const bk = mode + ":" + lang;
    let b = boards.get(bk);
    if (!b || Date.now() - b.at > 20_000) {
      const { data, error } = await SA.from(T).select("player_key, user_id, platform, nickname, best, wave, kills, best_combo, wpm, viewers, games").eq("mode", mode).eq("lang", lang).order("best", { ascending: false }).order("best_at", { ascending: true }).limit(TOP_N[mode] || 50);
      if (error) { if (!offline(error)) console.error("[cm-rank] top", error.message); return { ok: false, error: "BUSY" }; }
      // 혼자 하기 회원은 지금 프로필 닉네임으로 (프로필 우선). 스트리머는 방송 채널 닉네임
      const ids = mode === "solo" ? (data || []).map(r => r.user_id).filter(Boolean) : [], prof = new Map();
      if (ids.length) { try { const { data: ps } = await SA.from("profiles").select("id, nickname").in("id", ids); for (const p of ps || []) prof.set(p.id, p); } catch {} }
      // 전체 인원 ("몇 명 중 몇 등") — 목록이 다 안 찼으면 목록 길이 그대로, 세기 실패하면 0(화면에서 숨김)
      let total = (data || []).length;
      if (total >= (TOP_N[mode] || 50)) { try { const { count } = await SA.from(T).select("player_key", { count: "exact", head: true }).eq("mode", mode).eq("lang", lang); total = count || 0; } catch { total = 0; } }
      b = { at: Date.now(), total, list: (data || []).map((r, i) => ({ rank: i + 1, name: String((r.user_id && prof.get(r.user_id)?.nickname) || r.nickname || "?").slice(0, 20), platform: r.platform, best: r.best, wave: r.wave, kills: r.kills, combo: r.best_combo, wpm: r.wpm, viewers: r.viewers, games: r.games, k: r.player_key })) };
      boards.set(bk, b);
    }
    let me = null;
    if (key) {
      const mine = b.list.find(r => r.k === key);
      if (mine) me = { rank: mine.rank, best: mine.best };
      else { const { data } = await SA.from(T).select("best").eq("player_key", key).maybeSingle(); if (data?.best) { const { count } = await SA.from(T).select("player_key", { count: "exact", head: true }).eq("mode", mode).eq("lang", lang).gt("best", data.best); me = { rank: (count || 0) + 1, best: data.best }; } }
    }
    return { ok: true, total: b.total, list: b.list.map(({ k, ...r }) => ({ ...r, me: k === key })), me };
  }
  return { record, top };
}
