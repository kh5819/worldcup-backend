// =========================
// 채팅 주식시장 — 방송별 부자 랭킹 (2026-12-11)
// · 판이 끝나면 스트리머 화면이 sk:result 로 TOP 20을 보냄 → chat-relay 가 "그 채널에서 진짜 채팅한 시청자"만 남겨 saveResult 호출
// · 표: public.chatstock_records (RLS 켜짐, 정책 없음 = 서버 service role 만 읽고 씀)
// · GET /chatstock/top?p=chzzk&ch=채널ID → 그 방송 명예의 전당 (한 판 최고 부자 10 · 1등 많이 한 사람 10)
// =========================
const PLATS = new Set(["chzzk", "cime", "soop", "twitch"]);
// 12-11 3차: 업적 (화면이 판 끝에 계산해 보냄, 여기 있는 것만 받음)
export const SK_ACHS = new Set(["win", "x3", "comeback", "shortk", "levsurv", "rich100k", "lambo", "space", "jackpot", "oracle", "ttasang", "team", "tug3"]);
const TV = "chatstock_viewers";
export function registerChatstockRank(app, db) {
  let tableMissing = false, vMissing = false;
  const cache = new Map(); // key → {at, data}
  // 시청자 누적 (판 수·1등·최고·누적 수익·업적) — 읽고 합쳐서 씀. 표가 없으면 조용히 끔
  async function saveViewers(platform, channelId, list) {
    if (vMissing || !list?.length) return false;
    try {
      const ids = list.map(r => r.id);
      const { data, error } = await db.from(TV).select("viewer_id,games,wins,best_worth,best_pct,profit_sum,ach").eq("platform", platform).eq("channel_id", channelId).in("viewer_id", ids);
      if (error) { if (/does not exist|relation|schema cache/i.test(error.message || "")) vMissing = true; return false; }
      const old = new Map((data || []).map(r => [r.viewer_id, r]));
      const up = list.map(r => { const o = old.get(r.id) || {}; const ach = [...new Set([...(Array.isArray(o.ach) ? o.ach : []), ...(r.ach || [])])].filter(a => SK_ACHS.has(a));
        return { platform, channel_id: channelId, viewer_id: r.id, nickname: r.nick, games: (o.games || 0) + 1, wins: (o.wins || 0) + (r.rank === 1 ? 1 : 0), best_worth: Math.max(o.best_worth || 0, r.worth), best_pct: Math.max(Number(o.best_pct ?? -100), Math.round(r.pct * 10) / 10),
          profit_sum: Math.max(-1e12, Math.min(1e12, Number(o.profit_sum || 0) + Math.round(r.worth - 10000))), ach, updated_at: new Date().toISOString() }; });
      const { error: e2 } = await db.from(TV).upsert(up, { onConflict: "platform,channel_id,viewer_id" });
      if (e2) { if (/does not exist|relation|schema cache/i.test(e2.message || "")) vMissing = true; console.warn("[chatstock] viewers", e2.message); return false; }
      return true;
    } catch (e) { console.warn("[chatstock] viewers", e?.message); return false; }
  }
  async function profiles(platform, channelId, ids) {
    if (vMissing) return { ok: false, error: "NO_DB" };
    const { data, error } = await db.from(TV).select("viewer_id,games,wins,best_worth,profit_sum,ach").eq("platform", platform).eq("channel_id", channelId).in("viewer_id", ids);
    if (error) { if (/does not exist|relation|schema cache/i.test(error.message || "")) vMissing = true; return { ok: false, error: "NO_DB" }; }
    const list = {}; for (const r of data || []) list[r.viewer_id] = { games: r.games, wins: r.wins, best: r.best_worth, profit: Number(r.profit_sum || 0), ach: Array.isArray(r.ach) ? r.ach : [] };
    return { ok: true, list };
  }
  async function saveResult({ platform, channelId, channelNick, minutes, players, rows, everyone }) {
    const vSaved = await saveViewers(platform, channelId, everyone || rows);
    if (tableMissing) return { ok: false, error: "NO_TABLE" };
    const ins = rows.map(r => ({ platform, channel_id: channelId, channel_nick: channelNick, viewer_id: r.id, viewer_nick: r.nick, worth: r.worth, pct: Math.round(r.pct * 10) / 10, rank: r.rank, players, minutes }));
    const { error } = await db.from("chatstock_records").insert(ins);
    if (error) { if (/does not exist|relation/i.test(error.message || "")) tableMissing = true; console.warn("[chatstock] save", error.message); return { ok: false, error: "DB" }; }
    cache.delete(platform + ":" + channelId);
    return { ok: true, vSaved };
  }
  app.get("/chatstock/top", async (req, res) => {
    try {
      const p = String(req.query.p || ""), ch = String(req.query.ch || "").slice(0, 100);
      if (!PLATS.has(p) || !ch) return res.status(400).json({ ok: false, error: "BAD" });
      if (tableMissing) return res.json({ ok: true, best: [], kings: [], games: 0 });
      const key = p + ":" + ch, c = cache.get(key); if (c && Date.now() - c.at < 60_000) return res.json(c.data);
      const { data, error } = await db.from("chatstock_records").select("viewer_id,viewer_nick,worth,pct,rank,created_at").eq("platform", p).eq("channel_id", ch).order("created_at", { ascending: false }).limit(1000);
      if (error) { if (/does not exist|relation/i.test(error.message || "")) tableMissing = true; return res.json({ ok: true, best: [], kings: [], games: 0 }); }
      const best = [...data].sort((a, b) => b.worth - a.worth).slice(0, 10).map(r => ({ nick: r.viewer_nick, worth: r.worth, pct: r.pct, at: r.created_at }));
      const k = new Map(); for (const r of data) if (r.rank === 1) { const o = k.get(r.viewer_id) || { nick: r.viewer_nick, wins: 0 }; o.wins++; k.set(r.viewer_id, o); }
      const kings = [...k.values()].sort((a, b) => b.wins - a.wins).slice(0, 10);
      const out = { ok: true, best, kings, games: data.filter(r => r.rank === 1).length };
      cache.set(key, { at: Date.now(), data: out }); if (cache.size > 2000) cache.clear();
      res.json(out);
    } catch (e) { res.status(500).json({ ok: false }); }
  });
  return { saveResult, profiles };
}
