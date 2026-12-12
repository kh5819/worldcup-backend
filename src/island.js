// =========================
// 채팅 무인도 생존 투표 (2026-12-09)  이벤트 prefix 'is:*'
// · 시청자 "!1"~"!5" 투표, "!요리사" 같은 직업 고르기, "!제안" (직업 선택지) → 스트리머 화면에 is:chat {id, nick, key}
// · 게임 계산은 화면이 함. 채팅 연결은 채팅 몬스터와 같은 함수(linkChat) — 키 "dw_is_소켓번호", admin 기록 contentMode "island"
// · 랭킹: is:start 때 씨앗 → 끝나면 화면이 기록(받은 채팅·마감·다음 턴)을 보냄 → 서버가 is-core.js로 다시 돌려 버틴 턴 수만 기록
//   시청자 3명 이상 투표한 판, 방송 채널을 토큰으로 확인한 경우만. 턴마다 최소 4초 (빨리 넘기기 막기)
// =========================
import { replay, parseIsle, cmdKey, donTier, PERKS } from "./is-core.js";
import { parseAmount } from "./duowars-stream.js";
const SOOP_BALLOON_KRW = 100, TV = "island_viewers";
const LINK_MAX_PER_SEC = 200, GAP = 900, MIN_TURN_MS = 4000, T = "island_best", TOP_N = 100;
const now = () => Date.now();
function pickText(m) { return [m?.content, m?.message, m?.msg, m?.text, m?.content?.message, m?.content?.content].find(v => typeof v === "string"); }
const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const cleanNick = (s, d) => str(s).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e<>]/g, "").trim().slice(0, 14) || d;
export const ISS = { minVoters: 3, maxLog: 300000, maxTurns: 3000 };

export function createIsRank(SA) {
  let down = 0, warned = false, board = null;
  const up = () => !!SA && (!down || Date.now() - down > 5 * 60_000);
  const offline = (error) => { if (/does not exist|schema cache|relation/i.test(error?.message || "")) { if (!warned) { warned = true; console.warn("[is-rank] 표 없음 — sql/island_best_20261209.sql 적용 전"); } down = Date.now(); return true; } return false; };
  async function record(e) {
    if (!up() || !e?.key || !(e.turns > 0)) return null;
    const { data: o, error } = await SA.from(T).select("best_turns, runs").eq("player_key", e.key).maybeSingle();
    if (error) { if (!offline(error)) console.error("[is-rank] read", error.message); return null; }
    const prev = o?.best_turns || 0, better = e.turns > prev, nowIso = new Date().toISOString();
    const row = { player_key: e.key, platform: e.platform || null, nickname: String(e.name || "").slice(0, 30) || null, runs: (o?.runs || 0) + 1, updated_at: nowIso };
    if (better) Object.assign(row, { best_turns: e.turns, escaped: !!e.escaped, voters: e.voters | 0, best_at: nowIso });
    const { error: e2 } = await SA.from(T).upsert(row, { onConflict: "player_key" });
    if (e2) { if (!offline(e2)) console.error("[is-rank] write", e2.message); return null; }
    board = null;
    return { best: Math.max(prev, e.turns), prev, newBest: better };
  }
  async function top(key) {
    if (!up()) return { ok: false, error: down ? "NOT_READY" : "NO_DB" };
    if (!board || Date.now() - board.at > 20_000) {
      const { data, error } = await SA.from(T).select("player_key, platform, nickname, best_turns, escaped, voters, runs").order("best_turns", { ascending: false }).order("best_at", { ascending: true }).limit(TOP_N);
      if (error) { if (!offline(error)) console.error("[is-rank] top", error.message); return { ok: false, error: "BUSY" }; }
      board = { at: Date.now(), list: (data || []).map((r, i) => ({ rank: i + 1, name: String(r.nickname || "?").slice(0, 30), platform: r.platform, turns: r.best_turns, escaped: !!r.escaped, voters: r.voters, runs: r.runs, k: r.player_key })) };
    }
    return { ok: true, list: board.list.map(({ k, ...r }) => ({ ...r, me: !!key && k === key })) };
  }
  // 12-11 4차: 시청자 공로 순위 (방송별) — 표 island_viewers (RLS 켜짐·정책 없음)
  let vdown = 0; const vboard = new Map();
  const vup = () => !!SA && (!vdown || Date.now() - vdown > 5 * 60_000);
  const voff = (error) => { if (/does not exist|schema cache|relation/i.test(error?.message || "")) { vdown = Date.now(); return true; } return false; };
  async function viewers({ platform, channelId, rows, mvp }) {
    if (!vup() || !platform || !channelId || !rows?.length) return false;
    const ids = rows.map(r => r.id);
    const { data: old, error } = await SA.from(TV).select("viewer_id, points, games, mvp, best").eq("platform", platform).eq("channel_id", channelId).in("viewer_id", ids);
    if (error) { if (!voff(error)) console.error("[is-viewers] read", error.message); return false; }
    const om = new Map((old || []).map(o => [o.viewer_id, o])), nowIso = new Date().toISOString();
    const up = rows.map(r => { const o = om.get(r.id) || {}; return { platform, channel_id: channelId, viewer_id: r.id, nickname: r.nick, points: (o.points || 0) + r.pts, games: (o.games || 0) + 1, mvp: (o.mvp || 0) + (r.id === mvp ? 1 : 0), best: Math.max(o.best || 0, r.pts), updated_at: nowIso }; });
    const { error: e2 } = await SA.from(TV).upsert(up, { onConflict: "platform,channel_id,viewer_id" });
    if (e2) { if (!voff(e2)) console.error("[is-viewers] write", e2.message); return false; }
    vboard.delete(platform + ":" + channelId); return true;
  }
  async function vtop(platform, channelId) {
    if (!vup() || !platform || !channelId) return { ok: false, error: "NO_DB" };
    const key = platform + ":" + channelId, c = vboard.get(key); if (c && Date.now() - c.at < 20_000) return { ok: true, list: c.list };
    const { data, error } = await SA.from(TV).select("nickname, points, games, mvp, best").eq("platform", platform).eq("channel_id", channelId).order("points", { ascending: false }).limit(20);
    if (error) { if (!voff(error)) console.error("[is-viewers] top", error.message); return { ok: false, error: "BUSY" }; }
    const list = (data || []).map((r, i) => ({ rank: i + 1, name: String(r.nickname || "?").slice(0, 30), points: r.points, games: r.games, mvp: r.mvp, best: r.best }));
    vboard.set(key, { at: Date.now(), list }); if (vboard.size > 2000) vboard.clear();
    return { ok: true, list };
  }
  return { record, top, viewers, vtop };
}

export function registerIsland(io, hooks = {}) {
  const RANK = hooks.rank || createIsRank(hooks.supabase || null);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = "dw_is_" + String(socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    let linked = false, linking = 0, tries = new Map(), sec = 0, secCount = 0, link = null, game = null, startAt = 0, rankAt = 0, linkPlat = null;
    const donSeen = new Map();
    // 12-11 후원 → 보급품: 플랫폼 후원을 원으로 바꿔 등급만 화면에 보냄 (판이 진행 중이면 서버도 기록 → 끝날 때 확인)
    const onDonation = (raw) => {
      try {
        let data = raw; if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } } if (!data || typeof data !== "object") return;
        const p = linkPlat; let amount = null;
        if (p === "chzzk" || p === "twitch") amount = parseAmount(String(data.payAmount ?? "").replace(/[,\s]/g, ""));
        else if (p === "soop") { const n = Number(data.balloons); amount = Number.isSafeInteger(n) && n > 0 ? parseAmount(n * SOOP_BALLOON_KRW) : null; }
        else if (p === "cime") { const n = Number(String(data.payAmountNumber ?? data.payAmount ?? "").replace(/[,\s]/g, "")); amount = Number.isSafeInteger(n) ? parseAmount(n) : null; }
        if (amount === null) return;
        const t = now(), uidKey = data.donationId || data.id || data.eventId || data.msgId || null;
        const k = uidKey ? "id:" + uidKey : "h:" + [data.donatorChannelId || "anon", amount, String(data.donationText || "").slice(0, 60)].join("|");
        const prev = donSeen.get(k); if (prev != null && (uidKey || (p !== "soop" && t - prev < 3000))) return;
        donSeen.set(k, t); if (donSeen.size > 500) for (const [kk, v] of donSeen) if (t - v > 600000) donSeen.delete(kk);
        const nick = cleanNick(data.donatorNickname || data.nickname, "익명 후원자"), tier = donTier(amount);
        if (tier && game && !game.done && game.dons.length < 2000) game.dons.push({ tier, nick });
        socket.emit("is:don", { nick, amount, tier });
      } catch (e) { console.warn("[is] donation", e?.message || e); }
    };
    const unlink = () => { if (linked || linking) { try { hooks.unlinkChat?.(key); } catch {} } linked = false; };
    const onChat = (m) => {
      const c = parseIsle(pickText(m)); if (!c) return;
      let prof = m?.profile; if (typeof prof === "string") { try { prof = JSON.parse(prof); } catch { prof = null; } }
      const id = String(m?.senderChannelId ?? m?.uid ?? prof?.nickname ?? "").slice(0, 64); if (!id) return;
      const nick = cleanNick(prof?.nickname ?? m?.nickname ?? m?.nick, "시청자");
      const k = cmdKey(c), t = now(), tk = id + "\u0001" + k; if (t - (tries.get(tk) || 0) < GAP) return;
      const s = Math.floor(t / 1000); if (s !== sec) { sec = s; secCount = 0; } if (secCount >= LINK_MAX_PER_SEC) return; secCount++;
      tries.set(tk, t); if (tries.size > 20000) tries.clear();
      if (game && !game.done && game.sent.size < 100000) { game.sent.set(tk, (game.sent.get(tk) || 0) + 1); if (!game.nicks.has(id)) game.nicks.set(id, nick); }
      socket.emit("is:chat", { id, nick, key: k });
    };
    socket.on("is:link", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        if (!hooks.linkChat) return cb({ ok: false, error: "NO_LINKER" });
        if (linking && now() - linking < 30000) return cb({ ok: false, error: "BUSY" });
        const platform = ["chzzk", "cime", "soop", "twitch"].includes(pl.platform) ? pl.platform : null;
        if (!platform || (platform !== "soop" && platform !== "twitch" && !str(pl.accessToken)) || ((platform === "soop" || platform === "twitch") && !str(pl.url))) return cb({ ok: false, error: "BAD_LINK" });
        if (linked) unlink();
        linking = now();
        const res = await hooks.linkChat({ platform, key, accessToken: (platform === "soop" || platform === "twitch") ? null : str(pl.accessToken).slice(0, 2000), soopUrl: (platform === "soop" || platform === "twitch") ? str(pl.url).slice(0, 200) : null,
          channelId: str(pl.channelId).slice(0, 100) || null, nickname: str(pl.nickname).slice(0, 30) || null, hostUserId: me.isGuest ? null : me.id, roomCode: key, contentMode: "island",
          onDonation, onChat, onClose: () => { linked = false; socket.emit("is:linkLost", {}); } });
        linking = 0; linkPlat = platform;
        if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        linked = !!res?.ok; link = null;
        if (linked) {
          if (platform === "soop" || platform === "twitch") link = { platform, channelId: String(res.channelId || "").slice(0, 100), nick: String(res.nickname || "").slice(0, 30), verified: !!res.channelId };
          else { const who = hooks.whoAmI ? await hooks.whoAmI(platform, str(pl.accessToken)).catch(() => null) : null; link = { platform, channelId: who?.channelId || "", nick: who?.nickname || str(pl.nickname).slice(0, 30), verified: !!who?.channelId }; }
          if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        }
        cb(res?.ok ? { ok: true, nickname: link?.nick || str(res.nickname).slice(0, 30), ranked: !!link?.verified, donation: !!res.donationSubscribed } : { ok: false, error: String(res?.error || "연결 실패").slice(0, 120) });
      } catch (e) { linking = 0; cb({ ok: false, error: String(e?.message || e).slice(0, 120) }); }
    });
    socket.on("is:unlink", (pl, cb) => { unlink(); link = null; linking = 0; if (typeof cb === "function") cb({ ok: true }); });
    socket.on("is:start", (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const t = now(); if (t - startAt < 1200) return cb({ ok: false, error: "TOO_FAST" }); startAt = t;
        if (!linked) return cb({ ok: false, error: "NOT_LINKED" });
        if (!link?.verified) return cb({ ok: false, error: "UNVERIFIED" });
        const opts = { mode: "streamer", nick: cleanNick(link.nick || pl.nick, "스트리머") };
        game = { seed: (Math.floor(Math.random() * 0xffffffff) >>> 0) || 7, opts, at: t, sent: new Map(), nicks: new Map(), done: false, link: { ...link }, dons: [] };
        cb({ ok: true, seed: game.seed, opts });
      } catch (e) { console.error("[is] start", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("is:finish", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const gm = game; if (!gm || gm.done) return cb({ ok: false, error: "NO_GAME" }); gm.done = true;
        const log = Array.isArray(pl.log) ? pl.log : null;
        if (!log || log.length > ISS.maxLog) return cb({ ok: false, error: "BAD_LOG" });
        const left = new Map(gm.sent), clean = [], donLeft = gm.dons.slice();
        for (const e of log) {
          if (!Array.isArray(e) || !Number.isInteger(e[1]) || e[1] < 0) return cb({ ok: false, error: "BAD_LOG" });
          if (e[0] === "c") {
            if (typeof e[2] !== "string" || typeof e[3] !== "string") return cb({ ok: false, error: "BAD_LOG" });
            const k = e[2] + "\u0001" + e[3], n = left.get(k) || 0; if (n <= 0) return cb({ ok: false, error: "BAD_CHAT" }); left.set(k, n - 1);
            clean.push(["c", e[1], e[2], e[3], gm.nicks.get(e[2]) || "시청자"]);
          } else if (e[0] === "x" || e[0] === "n" || e[0] === "q") clean.push([e[0], e[1]]);
          else if (e[0] === "d") { const i = donLeft.findIndex(d => d.tier === e[2]); if (i < 0) return cb({ ok: false, error: "BAD_DON" }); const d = donLeft.splice(i, 1)[0]; clean.push(["d", e[1], d.tier, d.nick]); }
          else if (e[0] === "k") { if (!PERKS[e[2]]) return cb({ ok: false, error: "BAD_LOG" }); clean.push(["k", e[1], e[2]]); }
          else return cb({ ok: false, error: "BAD_LOG" });
        }
        const g = replay({ seed: gm.seed, opts: gm.opts, log: clean, maxTurns: ISS.maxTurns });
        if (!g) return cb({ ok: false, error: "BAD_LOG" });
        if (!g.over) return cb({ ok: false, error: "NOT_OVER" });
        if (g.turn * MIN_TURN_MS > now() - gm.at + 5000) return cb({ ok: false, error: "BAD_TIME" }); // 턴을 너무 빨리 넘긴 판
        const out = { ok: true, ranked: false, turns: g.score, days: g.daysLived, escaped: g.escaped, ending: g.ending || null, voters: g.voters.size };
        if (g.voters.size < ISS.minVoters) { out.why = "FEW_VIEWERS"; return cb(out); }
        if (!gm.link?.channelId) { out.why = "UNVERIFIED"; return cb(out); }
        const r = await RANK.record({ key: "st:" + gm.link.platform + ":" + gm.link.channelId, platform: gm.link.platform, name: gm.link.nick, turns: g.score, escaped: g.escaped, voters: g.voters.size }).catch(() => null);
        if (r) { out.ranked = true; out.best = r.best; out.newBest = r.newBest; }
        // 시청자 공로 점수 (서버가 다시 돌린 값만)
        const vrows = g.topPts(200).filter(x => x.pts > 0).map(x => ({ id: String(x.id).slice(0, 64), nick: cleanNick(gm.nicks.get(x.id) || x.nick, "시청자"), pts: Math.min(100000, x.pts | 0) }));
        if (vrows.length && RANK.viewers) out.viewersSaved = await RANK.viewers({ platform: gm.link.platform, channelId: gm.link.channelId, rows: vrows, mvp: vrows[0].id }).catch(() => false);
        cb(out);
      } catch (e) { console.error("[is] finish", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("is:rank", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; const t = now(); if (t - rankAt < 700) return cb({ ok: false, error: "TOO_FAST" }); rankAt = t;
      const k = link?.channelId ? "st:" + link.platform + ":" + link.channelId : null;
      try { cb(await RANK.top(k)); } catch { cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("is:vrank", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; const t = now(); if (t - rankAt < 700) return cb({ ok: false, error: "TOO_FAST" }); rankAt = t;
      if (!link?.channelId || !RANK.vtop) return cb({ ok: false, error: "NOT_LINKED" });
      try { cb(await RANK.vtop(link.platform, link.channelId)); } catch { cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("disconnect", () => { unlink(); tries.clear(); game = null; });
  });
}
