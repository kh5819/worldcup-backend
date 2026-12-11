// =========================
// 채팅 주식시장 — 방송별 부자 랭킹 (2026-12-11)
// · 판이 끝나면 스트리머 화면이 sk:result 로 TOP 20을 보냄 → chat-relay 가 "그 채널에서 진짜 채팅한 시청자"만 남겨 saveResult 호출
// · 표: public.chatstock_records (RLS 켜짐, 정책 없음 = 서버 service role 만 읽고 씀)
// · GET /chatstock/top?p=chzzk&ch=채널ID → 그 방송 명예의 전당 (한 판 최고 부자 10 · 1등 많이 한 사람 10)
// =========================
const PLATS = new Set(["chzzk", "cime", "soop"]);
export function registerChatstockRank(app, db) {
  let tableMissing = false;
  const cache = new Map(); // key → {at, data}
  async function saveResult({ platform, channelId, channelNick, minutes, players, rows }) {
    if (tableMissing) return { ok: false, error: "NO_TABLE" };
    const ins = rows.map(r => ({ platform, channel_id: channelId, channel_nick: channelNick, viewer_id: r.id, viewer_nick: r.nick, worth: r.worth, pct: Math.round(r.pct * 10) / 10, rank: r.rank, players, minutes }));
    const { error } = await db.from("chatstock_records").insert(ins);
    if (error) { if (/does not exist|relation/i.test(error.message || "")) tableMissing = true; console.warn("[chatstock] save", error.message); return { ok: false, error: "DB" }; }
    cache.delete(platform + ":" + channelId);
    return { ok: true };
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
  return { saveResult };
}
