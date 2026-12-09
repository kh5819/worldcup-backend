// =========================
// 채팅 경주 — 랭킹 (2026-12-09)
// · 표: sql/chatrace_20261209.sql (chatrace_viewers·chatrace_streams + chatrace_record 함수)
// · 우리 방송 시청자 우승 순위 / 전체 시청자 우승왕 / 방송 순위(한 판 최다 참가)
// · 표가 없거나 DB가 느려도 게임은 그대로 (조용히 건너뛰고 5분 뒤 다시 시도)
// =========================
export const TOP_N = 100;
export function createCrRank(SA) {
  let down = 0, warned = false; const cache = new Map();
  const up = () => !!SA && (!down || Date.now() - down > 5 * 60_000);
  const offline = (error) => { if (/does not exist|schema cache|relation|function/i.test(error?.message || "")) { if (!warned) { warned = true; console.warn("[cr-rank] 표 없음 — sql/chatrace_20261209.sql 적용 전"); } down = Date.now(); return true; } return false; };
  /** rows: [{id, nick, place}] (시청자 순위) → 3등 안 시청자들의 누적 {id: {wins, podiums, races}} */
  async function record({ channelKey, platform, streamNick, rows }) {
    if (!up() || !channelKey || !rows?.length) return null;
    const { data, error } = await SA.rpc("chatrace_record", { p_channel: channelKey, p_platform: platform || null, p_nick: String(streamNick || "").slice(0, 30), p_rows: rows.slice(0, 600) });
    if (error) { if (!offline(error)) console.error("[cr-rank] record", error.message); return null; }
    for (const k of [...cache.keys()]) if (k === "streams" || k === "viewers" || k === "ch:" + channelKey) cache.delete(k);
    const out = {}; for (const r of Array.isArray(data) ? data : []) out[r.id] = { wins: r.wins | 0, podiums: r.podiums | 0, races: r.races | 0 };
    return out;
  }
  async function top(tab, channelKey) {
    if (!up()) return { ok: false, error: down ? "NOT_READY" : "NO_DB" };
    const ck = tab === "mine" ? "ch:" + channelKey : tab;
    if (tab === "mine" && !channelKey) return { ok: false, error: "NO_CHANNEL" };
    let b = cache.get(ck);
    if (!b || Date.now() - b.at > 20_000) {
      let q;
      if (tab === "streams") q = SA.from("chatrace_streams").select("channel_key, platform, nickname, races, best_field, total_runners").order("best_field", { ascending: false }).order("races", { ascending: false }).limit(TOP_N);
      else { q = SA.from("chatrace_viewers").select("channel_key, viewer_id, platform, nickname, stream_nick, races, wins, podiums, best_place").order("wins", { ascending: false }).order("podiums", { ascending: false }).order("races", { ascending: true }).limit(TOP_N); if (tab === "mine") q = q.eq("channel_key", channelKey); else q = q.gt("wins", 0); }
      const { data, error } = await q;
      if (error) { if (!offline(error)) console.error("[cr-rank] top", error.message); return { ok: false, error: "BUSY" }; }
      b = { at: Date.now(), list: (data || []).map((r, i) => tab === "streams"
        ? { rank: i + 1, name: String(r.nickname || "?").slice(0, 30), platform: r.platform, races: r.races, best: r.best_field, total: Number(r.total_runners) || 0, me: r.channel_key === channelKey }
        : { rank: i + 1, name: String(r.nickname || "?").slice(0, 20), stream: String(r.stream_nick || "").slice(0, 30), platform: r.platform, races: r.races, wins: r.wins, podiums: r.podiums, best: r.best_place, mine: r.channel_key === channelKey }) };
      cache.set(ck, b); if (cache.size > 300) cache.delete(cache.keys().next().value);
    }
    return { ok: true, tab, list: b.list };
  }
  return { record, top };
}
