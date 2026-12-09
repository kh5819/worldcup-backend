// =========================
// 채팅 무인도 생존 투표 (2026-12-09)  이벤트 prefix 'is:*'
// · 시청자 "!1"~"!5" 투표, "!요리사" 같은 직업 고르기, "!제안" (직업 선택지) → 스트리머 화면에 is:chat {id, nick, key}
// · 게임 계산은 화면이 함. 채팅 연결은 채팅 몬스터와 같은 함수(linkChat) — 키 "dw_is_소켓번호", admin 기록 contentMode "island"
// · 랭킹: is:start 때 씨앗 → 끝나면 화면이 기록(받은 채팅·마감·다음 턴)을 보냄 → 서버가 is-core.js로 다시 돌려 버틴 턴 수만 기록
//   시청자 3명 이상 투표한 판, 방송 채널을 토큰으로 확인한 경우만. 턴마다 최소 4초 (빨리 넘기기 막기)
// =========================
import { replay, parseIsle, cmdKey } from "./is-core.js";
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
  return { record, top };
}

export function registerIsland(io, hooks = {}) {
  const RANK = hooks.rank || createIsRank(hooks.supabase || null);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = "dw_is_" + String(socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    let linked = false, linking = 0, tries = new Map(), sec = 0, secCount = 0, link = null, game = null, startAt = 0, rankAt = 0;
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
        const platform = ["chzzk", "cime", "soop"].includes(pl.platform) ? pl.platform : null;
        if (!platform || (platform !== "soop" && !str(pl.accessToken)) || (platform === "soop" && !str(pl.url))) return cb({ ok: false, error: "BAD_LINK" });
        if (linked) unlink();
        linking = now();
        const res = await hooks.linkChat({ platform, key, accessToken: platform === "soop" ? null : str(pl.accessToken).slice(0, 2000), soopUrl: platform === "soop" ? str(pl.url).slice(0, 200) : null,
          channelId: str(pl.channelId).slice(0, 100) || null, nickname: str(pl.nickname).slice(0, 30) || null, hostUserId: me.isGuest ? null : me.id, roomCode: key, contentMode: "island",
          onDonation: () => {}, onChat, onClose: () => { linked = false; socket.emit("is:linkLost", {}); } });
        linking = 0;
        if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        linked = !!res?.ok; link = null;
        if (linked) {
          if (platform === "soop") link = { platform, channelId: String(res.channelId || "").slice(0, 100), nick: String(res.nickname || "").slice(0, 30), verified: !!res.channelId };
          else { const who = hooks.whoAmI ? await hooks.whoAmI(platform, str(pl.accessToken)).catch(() => null) : null; link = { platform, channelId: who?.channelId || "", nick: who?.nickname || str(pl.nickname).slice(0, 30), verified: !!who?.channelId }; }
          if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        }
        cb(res?.ok ? { ok: true, nickname: link?.nick || str(res.nickname).slice(0, 30), ranked: !!link?.verified } : { ok: false, error: String(res?.error || "연결 실패").slice(0, 120) });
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
        game = { seed: (Math.floor(Math.random() * 0xffffffff) >>> 0) || 7, opts, at: t, sent: new Map(), nicks: new Map(), done: false, link: { ...link } };
        cb({ ok: true, seed: game.seed, opts });
      } catch (e) { console.error("[is] start", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("is:finish", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const gm = game; if (!gm || gm.done) return cb({ ok: false, error: "NO_GAME" }); gm.done = true;
        const log = Array.isArray(pl.log) ? pl.log : null;
        if (!log || log.length > ISS.maxLog) return cb({ ok: false, error: "BAD_LOG" });
        const left = new Map(gm.sent), clean = [];
        for (const e of log) {
          if (!Array.isArray(e) || !Number.isInteger(e[1]) || e[1] < 0) return cb({ ok: false, error: "BAD_LOG" });
          if (e[0] === "c") {
            if (typeof e[2] !== "string" || typeof e[3] !== "string") return cb({ ok: false, error: "BAD_LOG" });
            const k = e[2] + "\u0001" + e[3], n = left.get(k) || 0; if (n <= 0) return cb({ ok: false, error: "BAD_CHAT" }); left.set(k, n - 1);
            clean.push(["c", e[1], e[2], e[3], gm.nicks.get(e[2]) || "시청자"]);
          } else if (e[0] === "x" || e[0] === "n" || e[0] === "q") clean.push([e[0], e[1]]);
          else return cb({ ok: false, error: "BAD_LOG" });
        }
        const g = replay({ seed: gm.seed, opts: gm.opts, log: clean, maxTurns: ISS.maxTurns });
        if (!g) return cb({ ok: false, error: "BAD_LOG" });
        if (!g.over) return cb({ ok: false, error: "NOT_OVER" });
        if (g.turn * MIN_TURN_MS > now() - gm.at + 5000) return cb({ ok: false, error: "BAD_TIME" }); // 턴을 너무 빨리 넘긴 판
        const out = { ok: true, ranked: false, turns: g.score, days: g.daysLived, escaped: g.escaped, voters: g.voters.size };
        if (g.voters.size < ISS.minVoters) { out.why = "FEW_VIEWERS"; return cb(out); }
        if (!gm.link?.channelId) { out.why = "UNVERIFIED"; return cb(out); }
        const r = await RANK.record({ key: "st:" + gm.link.platform + ":" + gm.link.channelId, platform: gm.link.platform, name: gm.link.nick, turns: g.score, escaped: g.escaped, voters: g.voters.size }).catch(() => null);
        if (r) { out.ranked = true; out.best = r.best; out.newBest = r.newBest; }
        cb(out);
      } catch (e) { console.error("[is] finish", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("is:rank", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; const t = now(); if (t - rankAt < 700) return cb({ ok: false, error: "TOO_FAST" }); rankAt = t;
      const k = link?.channelId ? "st:" + link.platform + ":" + link.channelId : null;
      try { cb(await RANK.top(k)); } catch { cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("disconnect", () => { unlink(); tries.clear(); game = null; });
  });
}
