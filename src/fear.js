// =========================
// 플듀 공포 진단소 — 서버 (2026-12-03)
// fr:* 혼자 진단 · fr:bc:* 방송 진단소(현황판) + /fr/* REST
// · 판(시드)은 서버가 정함. 방 하나를 끝낼 때마다 기록을 보내면 서버가 fear-core.js로 다시 채점 (순서·시간 확인)
// · 방송 진단소를 만들면 admin 「📺 스트리머」 기록(platform "fear")
// · 결과는 숫자·아이디만 저장 (글자는 화면이 한국어·日本語·English로)
// DB: fr_results · fr_broadcasts · fr_bc_entries · fr_bc_predictions (sql/fear_tables_20261203.sql)
// =========================
import { addPublicList } from "./public-rooms.js";
import { attachStreamerScores } from "./bc-streamer-score.js";
import * as C from "./fear-core.js";
import { memberProfile, sanitizeProfile, sanitizePrefs, resultId, userKey, device } from "./iq.js";
import { liveBcStats } from "./bc-live-rank.js";

const SESS = new Map(), SESS_TTL = 3 * 3600e3, MAX_SESS = 3;
const BC = new Map(), BC_STATS_MS = 2000, BC_GRACE = 30 * 60e3, BC_MAX_MIN = 24 * 60, BC_PLAY_TTL = 8 * 60e3;
const GUEST_MAX_OPEN = 1, MEMBER_MAX_OPEN = 3, GUEST_IP_WIN = 10 * 60e3, GUEST_IP_MAX = 5;
const RL = Math.max(1, Number(process.env.FR_RL) || 1), FAST = process.env.FR_TEST_FAST === "1";
const ipMakes = new Map();
let SB = null, IO = null;
const now = () => Date.now();
const newSeed = () => (Math.floor(Math.random() * 0xffffffff) >>> 0) || 7;
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const idNew = (n = 8) => { const a = "abcdefghijkmnpqrstuvwxyz23456789"; let s = ""; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
function sockIp(socket) { const h = socket.handshake?.headers || {}; const cf = String(h["cf-connecting-ip"] || "").trim(); if (cf) return cf; const x = String(h["x-forwarded-for"] || "").split(",").map((v) => v.trim()).filter(Boolean); return x[0] || String(socket.handshake?.address || "").replace(/^::ffff:/, ""); }
function sweep() { const n = now(); for (const [k, s] of SESS) if (n - s.createdAt > SESS_TTL) SESS.delete(k); for (const [c, g] of GRP) if (n - g.createdAt > GRP_TTL) GRP.delete(c); }

// ---------- 친구 대결 (2~8명, 같은 연구소를 각자 플레이 → 결과 비교) — 메모리에만, 결과는 fr_results에 보통 기록으로 저장 ----------
const GRP = new Map(), GRP_TTL = 4 * 3600e3, GRP_MAX = 8, GRP_CAP = 3000;
const GCH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const grpCode = () => { for (let k = 0; k < 20; k++) { let c = ""; for (let i = 0; i < 5; i++) c += GCH[Math.floor(Math.random() * GCH.length)]; if (!GRP.has(c)) return c; } return null; };
const memId = (key) => { let h = 2166136261; for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
function grpState(g) {
  return { code: g.code, state: g.state, intensity: g.intensity, host: memId(g.host), startedAt: g.startedAt || null,
    members: [...g.members.entries()].map(([k, m]) => ({ id: memId(k), nick: m.nick, av: m.av, host: k === g.host, online: m.online > 0, room: m.room, quits: m.quits, done: !!m.res, res: m.res })) };
}
function grpEmit(g) { if (g.t) return; g.t = setTimeout(() => { g.t = null; IO?.to(`fr:grp:${g.code}`).emit("fr:grp:state", grpState(g)); }, 250); }

// ---------- 결과 ----------
function publicRow(row, { owner = false } = {}) {
  if (!row) return null;
  return { id: row.id, nick: row.nickname, avatar: row.avatar, avatarUrl: row.avatar_url || null, mode: row.mode, intensity: row.intensity, device: row.device, total: row.total, level: row.level, typeId: row.type_id, fears: row.fears, traits: row.traits, diag: row.diag, isPublic: row.is_public, flagged: row.flagged, isGuest: !row.user_id, mine: owner, isStreamer: !!row.is_streamer, bcId: row.bc_id || null, createdAt: row.created_at, subject: row.subject_no, age: owner || row.show_age ? row.age : null };
}
async function percentile(intensity, total) {
  if (!SB) return null;
  try { const { count: all } = await SB.from("fr_results").select("id", { count: "exact", head: true }).eq("intensity", intensity).eq("flagged", false); if (!all || all < 20) return null;
    const { count: better } = await SB.from("fr_results").select("id", { count: "exact", head: true }).eq("intensity", intensity).eq("flagged", false).gt("total", total); return Math.max(1, Math.round(((better || 0) / all) * 100)); } catch { return null; }
}
async function fearAverages() { // 전체 평균 (진단서 비교용, 10분 캐시)
  if (!SB) return null; if (fearAverages.c && now() - fearAverages.at < 600e3) return fearAverages.c;
  try { const { data } = await SB.from("fr_results").select("fears, traits, total").eq("flagged", false).order("created_at", { ascending: false }).limit(1000);
    if (!data || data.length < 10) return null; const f = {}, t = {}; for (const k of C.FEARS) f[k] = Math.round(avg(data.map((r) => r.fears?.[k] ?? 50))); for (const k of C.TRAITS) t[k] = Math.round(avg(data.map((r) => r.traits?.[k] ?? 50)));
    fearAverages.c = { fears: f, traits: t, total: Math.round(avg(data.map((r) => r.total))), n: data.length }; fearAverages.at = now(); return fearAverages.c; } catch { return null; }
}

// ---------- 방송 진단소 ----------
async function loadBc(id) {
  id = String(id || "").slice(0, 16);
  if (BC.has(id)) return BC.get(id);
  if (!SB) return null;
  const { data: row } = await SB.from("fr_broadcasts").select("*").eq("id", id).maybeSingle(); if (!row) return null;
  const { data: ents } = await SB.from("fr_bc_entries").select("*").eq("bc_id", id).limit(20000);
  const { data: preds } = await SB.from("fr_bc_predictions").select("*").eq("bc_id", id).limit(20000);
  const b = newBc(row); for (const e of ents || []) b.entries.set(e.owner_key, e); for (const x of preds || []) b.preds.set(x.owner_key, x);
  BC.set(id, b); if (BC.size > 300) { const old = [...BC.entries()].sort((a, c) => a[1].at - c[1].at)[0]; if (old && old[0] !== id) BC.delete(old[0]); }
  return b;
}
const newBc = (row) => ({ row, entries: new Map(), preds: new Map(), playing: new Map(), feed: [], live: { picks: {}, quits: {}, reps: {}, done: {} }, stats: null, dirty: true, at: 0, timer: null, starts: new Set() });
const bcOpen = (b) => b.row.status === "open" && now() < new Date(b.row.closes_at).getTime();
const bcUntil = (b) => new Date(b.row.closes_at).getTime() + BC_GRACE;
const nameOf = (e) => (e.show_name ? e.nickname : "익명");
function bcStats(b) {
  const all = [...b.entries.values()], valid = all.filter((e) => !e.flagged && !e.is_streamer), streamer = all.find((e) => e.is_streamer) || null;
  const sorted = [...valid].sort((x, y) => y.total - x.total || new Date(x.created_at) - new Date(y.created_at));
  const types = {}, levels = {}; for (const e of valid) { types[e.type_id] = (types[e.type_id] || 0) + 1; levels[e.level] = (levels[e.level] || 0) + 1; }
  const fears = {}; for (const k of C.FEARS) { const v = valid.map((e) => e.fears?.[k]).filter((x) => x != null); fears[k] = v.length ? Math.round(avg(v)) : null; }
  const traits = {}; for (const k of C.TRAITS) { const v = valid.map((e) => e.traits?.[k]).filter((x) => x != null); traits[k] = v.length ? Math.round(avg(v)) : null; }
  const play = [...b.playing.values()].filter((x) => now() - x.at < BC_PLAY_TTL), L = b.live;
  const rooms = C.ROOMS.map((r) => ({ id: r.id, done: L.done[r.id] || 0, quits: L.quits[r.id] || 0, rep: L.reps[r.id]?.length ? r1(avg(L.reps[r.id])) : null }));
  const picks = Object.fromEntries(Object.entries(L.picks).map(([k, a]) => { const tot = a.reduce((s, x) => s + x, 0); return [k, { n: tot, pct: a.map((x) => (tot ? Math.round((x / tot) * 100) : 0)) }]; }));
  const s = {
    id: b.row.id, title: b.row.title, streamer: b.row.streamer_nick, status: b.row.status, closesAt: b.row.closes_at, open: bcOpen(b), intensity: b.row.intensity || "hot",
    count: valid.length, avgTotal: valid.length ? r1(avg(valid.map((e) => e.total))) : null, best: valid.length ? Math.max(...valid.map((e) => e.total)) : null,
    top10: sorted.slice(0, 10).map((e, i) => ({ rank: i + 1, nick: nameOf(e), total: e.total, level: e.level, typeId: e.type_id })),
    bottom3: sorted.slice(-3).reverse().filter((e) => sorted.length >= 6).map((e) => ({ nick: nameOf(e), total: e.total, typeId: e.type_id })),
    types: Object.entries(types).sort((a, c) => c[1] - a[1]).map(([k, n]) => ({ typeId: k, n })), levels, fears, traits, rooms, picks,
    streamerRes: streamer ? { total: streamer.total, level: streamer.level, typeId: streamer.type_id, fears: streamer.fears } : null,
    beatStreamer: streamer && valid.length ? Math.round((valid.filter((e) => e.total > streamer.total).length / valid.length) * 100) : null,
    predictions: b.preds.size, playing: b.row.status === "final" ? 0 : play.length,
    playingList: b.row.status === "final" ? [] : [...play].sort((x, y) => y.room - x.room).slice(0, 60).map((x) => ({ nick: x.streamer || x.showName ? x.nick : "익명", room: x.room, streamer: !!x.streamer })),
    feed: b.feed.slice(-14), updatedAt: new Date().toISOString(),
  };
  if (b.row.status === "final" && s.avgTotal != null) s.predictWinners = [...b.preds.values()].map((x) => ({ nick: x.nickname, guess: Number(x.guess), gap: r1(Math.abs(Number(x.guess) - s.avgTotal)) })).sort((x, y) => x.gap - y.gap).slice(0, 5);
  return s;
}
function bcDirty(b) { b.dirty = true; if (b.timer) return; b.timer = setTimeout(() => { b.timer = null; b.stats = bcStats(b); b.dirty = false; b.at = now(); IO?.to(`fr:bc:${b.row.id}`).emit("fr:bc:stats", b.stats); }, Math.max(0, BC_STATS_MS - (now() - b.at))); }
function bcGet(b) { if (b.row.final_stats) return b.row.final_stats; if (!b.stats || b.dirty || b.stats.open !== bcOpen(b)) { b.stats = bcStats(b); b.dirty = false; b.at = now(); } return b.stats; }
async function bcFinalize(b, force = false) {
  if (b.row.status === "final" || (!force && now() < bcUntil(b))) return;
  b.row.status = "final"; const st = bcStats(b); st.status = "final"; st.open = false; st.finalAt = new Date().toISOString(); b.row.final_stats = st;
  if (SB) await SB.from("fr_broadcasts").update({ status: "final", final_stats: st, finalized_at: st.finalAt }).eq("id", b.row.id);
  IO?.to(`fr:bc:${b.row.id}`).emit("fr:bc:stats", st);
}

export function registerFear(io, supabaseAdmin, app, { getOptionalUser } = {}) {
  SB = supabaseAdmin; IO = io;
  setInterval(sweep, 5 * 60e3).unref?.();
  setInterval(() => { for (const b of BC.values()) { bcFinalize(b).catch(() => {}); let gone = false; for (const [k, x] of b.playing) if (now() - x.at >= BC_PLAY_TTL) { b.playing.delete(k); gone = true; } if (gone) bcDirty(b); } }, 30000).unref?.();

  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = userKey(me);
    let win = now(), cnt = 0;
    const on = (ev, fn, lim = 40) => socket.on(ev, async (p, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      const n = now(); if (n - win > 10000) { win = n; cnt = 0; } if (++cnt > lim * RL) return reply({ ok: false, error: "RATE_LIMITED" });
      try { await fn(p && typeof p === "object" ? p : {}, reply); } catch (e) { console.error(`[${ev}]`, e); reply({ ok: false, error: "INTERNAL" }); }
    });
    const mySess = (sid) => { const s = SESS.get(String(sid || "")); return s && s.key === key ? s : null; };
    const live = (s) => { if (!s.bc) return; const b = BC.get(s.bc); if (!b || b.row.status === "final") return; b.playing.set(key, { nick: s.bcNick || "피험자", showName: s.bcShow, room: s.rooms.length, at: now(), streamer: b.row.owner_key === key }); bcDirty(b); };

    on("fr:begin", async (p, reply) => {
      let mode = "normal", seed = newSeed(), bc = null, preview = false, intensity = p.intensity === "mild" ? "mild" : "hot";
      let grp = null;
      if (p.grp) { const g = GRP.get(String(p.grp).toUpperCase()); if (!g || g.state === "lobby" || !g.members.has(key)) return reply({ ok: false, error: "GRP_NOT_FOUND" }); seed = g.seed; intensity = g.intensity; grp = g.code; const m = g.members.get(key); if (!m.res) { m.room = 0; m.quits = 0; grpEmit(g); } }
      else if (p.bc) { const b = await loadBc(p.bc); if (!b) return reply({ ok: false, error: "BC_NOT_FOUND" }); if (!bcOpen(b)) return reply({ ok: false, error: "BC_CLOSED" }); mode = "bc"; seed = Number(b.row.seed) >>> 0; bc = b.row.id; intensity = b.row.intensity || "hot"; if (b.starts.has(key)) preview = true; else b.starts.add(key); }
      const mine = [...SESS.entries()].filter(([, s]) => s.key === key).sort((a, b) => a[1].createdAt - b[1].createdAt); while (mine.length >= MAX_SESS) SESS.delete(mine.shift()[0]);
      const sid = "f" + now().toString(36) + Math.random().toString(36).slice(2, 8);
      const s = { key, mode, bc, preview, intensity, seed, plan: C.makePlan(seed, intensity), device: device(p.device), createdAt: now(), lastAt: now(), rooms: [], slow: 0, finished: null, bcNick: clean(p.bcNick, 12), bcShow: p.bcShowName !== false, subject: 100 + Math.floor(Math.random() * 9800), grp };
      SESS.set(sid, s); live(s);
      reply({ ok: true, sid, mode, seed, intensity, subject: s.subject, core: C.CORE_VERSION, grp });
    });
    on("fr:resume", (p, reply) => { const s = mySess(p.sid); if (!s || s.finished) return reply({ ok: false, error: "NO_SESSION" }); reply({ ok: true, mode: s.mode, bc: s.bc, seed: s.seed, intensity: s.intensity, subject: s.subject, done: s.rooms.length }); });
    // 방 하나 끝 — 순서대로만
    on("fr:room", (p, reply) => {
      const s = mySess(p.sid); if (!s) return reply({ ok: false, error: "NO_SESSION" });
      if (s.finished) return reply({ ok: false, error: "ALREADY" });
      const idx = s.rooms.length, room = idx < C.ROOMS.length ? C.ROOMS[idx] : idx === C.ROOMS.length && C.secretUnlocked(s.rooms) ? C.SECRET : null; if (!room) return reply({ ok: false, error: "ALL_DONE" });
      if (p.room !== room.id) { if (s.rooms.some((r) => r.id === p.room)) return reply({ ok: true, done: s.rooms.length, dup: true }); return reply({ ok: false, error: "BAD_ORDER", want: room.id }); }
      const r = C.checkRoom(room.id, s.plan, p.log); if (!r.ok) return reply({ ok: false, error: "BAD_LOG" });
      const need = FAST ? 0 : C.minRoomMs(room.id, s.plan, r.room); if (now() - s.lastAt < need * 0.85) s.slow++;
      s.rooms.push(r.room); s.lastAt = now();
      if (s.bc) { const b = BC.get(s.bc); if (b && b.row.status !== "final") { const L = b.live; L.done[room.id] = (L.done[room.id] || 0) + 1; if (r.room.quit != null) L.quits[room.id] = (L.quits[room.id] || 0) + 1;
        for (const bt of room.beats) { const m = r.room.beats[bt.id]; if (!m) continue; if (bt.t === "choice" && m.pick >= 0) { const a = L.picks[bt.id] || Array(bt.opts.length).fill(0); a[m.pick]++; L.picks[bt.id] = a; } if (bt.t === "report") (L.reps[room.id] = L.reps[room.id] || []).push(m.rep); } } }
      live(s);
      if (s.grp) { const g = GRP.get(s.grp), m = g?.members.get(key); if (m && !m.res) { m.room = s.rooms.length; if (r.room.quit != null) m.quits++; grpEmit(g); } }
      reply({ ok: true, done: s.rooms.length });
    }, 30);
    on("fr:finish", async (p, reply) => {
      const s = mySess(p.sid); if (!s) return reply({ ok: false, error: "NO_SESSION" });
      if (s.finished) return reply({ ok: true, ...s.finished });
      if (s.rooms.length < C.ROOMS.length) return reply({ ok: false, error: "NOT_OVER" });
      const prof = sanitizeProfile(p.profile); if (!prof) return reply({ ok: false, error: "BAD_PROFILE" });
      const mp = await memberProfile(SB, me); if (mp?.nickname) prof.nick = String(mp.nickname).slice(0, 12);
      const prefs = sanitizePrefs(p.prefs);
      const dg = C.diagnose(s.rooms); dg.subject = s.subject; dg.intensity = s.intensity;
      const flagged = !!s.preview || s.slow >= 3;
      const row = { id: resultId(), owner_key: key, user_id: me.isGuest ? null : me.id, nickname: prof.nick, age: prof.age, avatar: prof.avatar, avatar_url: mp?.avatar_url || null, mode: s.mode, intensity: s.intensity, device: s.device, core_ver: C.CORE_VERSION, seed: s.seed, subject_no: s.subject, total: dg.total, level: dg.level, type_id: dg.typeId, fears: dg.fears, traits: dg.traits, diag: dg, is_public: p.isPublic !== false, flagged, show_age: !!prefs.showAge, is_streamer: !!prefs.streamer, bc_id: s.bc || null, created_at: new Date().toISOString() };
      let saved = null; if (SB) { const { error } = await SB.from("fr_results").insert(row); if (error) console.error("[fr] save", error.message); else saved = row.id; }
      const pct = flagged ? null : await percentile(s.intensity, row.total);
      s.finished = { id: saved, result: publicRow(row, { owner: true }), pct, avgAll: await fearAverages() };
      if (s.grp) { const g = GRP.get(s.grp), m = g?.members.get(key); if (m && !m.res) { m.nick = prof.nick; m.av = prof.avatar; m.room = s.rooms.length; m.res = { id: saved, total: row.total, level: row.level, typeId: row.type_id, fears: row.fears, traits: row.traits, ending: dg.ending, quits: m.quits, met: { helped: dg.met?.helped || 0, helpN: dg.met?.helpN || 0 } }; if ([...g.members.values()].every((x) => x.res)) g.state = "done"; grpEmit(g); s.finished.grp = g.code; } }
      if (s.bc) {
        const b = await loadBc(s.bc);
        if (b && b.row.status !== "final" && s.createdAt <= new Date(b.row.closes_at).getTime() && now() <= bcUntil(b) && !b.entries.has(key)) {
          const isStreamer = b.row.owner_key === key;
          const e = { bc_id: b.row.id, owner_key: key, user_id: me.isGuest ? null : me.id, result_id: saved, nickname: s.bcNick || prof.nick, show_name: s.bcShow || isStreamer, is_member: !me.isGuest, is_streamer: isStreamer, device: s.device, total: row.total, level: row.level, type_id: row.type_id, fears: row.fears, traits: row.traits, flagged, created_at: new Date().toISOString() };
          b.entries.set(key, e); let ok = true;
          if (SB) { const { error } = await SB.from("fr_bc_entries").insert(e); if (error && String(error.code) !== "23505") { b.entries.delete(key); ok = false; console.error("[fr bc] entry", error.message); } }
          b.playing.delete(key); b.feed.push({ nick: e.show_name ? e.nickname : "익명", total: e.total, typeId: e.type_id, top: dg.fearRank[0], at: now() }); if (b.feed.length > 40) b.feed.shift(); bcDirty(b);
          s.finished.bc = { id: b.row.id, counted: ok && !isStreamer && !flagged, streamer: isStreamer, preview: !!s.preview };
        } else s.finished.bc = { id: s.bc, counted: false };
      }
      reply({ ok: true, ...s.finished });
    });
    on("fr:history", async (_p, reply) => { if (!SB) return reply({ ok: true, rows: [] }); const { data } = await SB.from("fr_results").select("id, total, level, type_id, created_at").eq("owner_key", key).order("created_at", { ascending: false }).limit(30); reply({ ok: true, rows: data || [] }); });

    // ----- 친구 대결 -----
    const myGroups = new Set();
    const grpJoin = (g, p) => { const prof = sanitizeProfile(p.profile) || { nick: "피험자", avatar: {} }; const m = g.members.get(key) || { nick: prof.nick, av: prof.avatar, online: 0, room: 0, quits: 0, res: null, at: now() }; m.nick = prof.nick; m.av = prof.avatar; if (!myGroups.has(g.code)) m.online++; g.members.set(key, m); myGroups.add(g.code); socket.join(`fr:grp:${g.code}`); grpEmit(g); };
    on("fr:grp:create", (p, reply) => {
      if (GRP.size >= GRP_CAP) return reply({ ok: false, error: "BUSY" });
      if ([...GRP.values()].filter((g) => g.host === key && g.state === "lobby").length >= 2) return reply({ ok: false, error: "TOO_MANY_OPEN" });
      const code = grpCode(); if (!code) return reply({ ok: false, error: "BUSY" });
      const g = { code, host: key, intensity: p.intensity === "mild" ? "mild" : "hot", state: "lobby", seed: null, createdAt: now(), members: new Map() };
      GRP.set(code, g); grpJoin(g, p); reply({ ok: true, me: memId(key), state: grpState(g) });
    }, 10);
    on("fr:grp:join", (p, reply) => {
      const g = GRP.get(String(p.code || "").toUpperCase().trim()); if (!g) return reply({ ok: false, error: "GRP_NOT_FOUND" });
      if (!g.members.has(key)) { if (g.state !== "lobby") return reply({ ok: false, error: "GRP_STARTED" }); if (g.members.size >= GRP_MAX) return reply({ ok: false, error: "GRP_FULL" }); }
      grpJoin(g, p); reply({ ok: true, me: memId(key), state: grpState(g) });
    }, 20);
    on("fr:grp:leave", (p, reply) => {
      const g = GRP.get(String(p.code || "").toUpperCase()); if (!g || !g.members.has(key)) return reply({ ok: true });
      socket.leave(`fr:grp:${g.code}`); myGroups.delete(g.code);
      if (g.state === "lobby") { g.members.delete(key); if (g.host === key) { const next = [...g.members.keys()][0]; if (next) g.host = next; else { GRP.delete(g.code); return reply({ ok: true }); } } }
      grpEmit(g); reply({ ok: true });
    });
    on("fr:grp:start", (p, reply) => {
      const g = GRP.get(String(p.code || "").toUpperCase()); if (!g) return reply({ ok: false, error: "GRP_NOT_FOUND" });
      if (g.host !== key) return reply({ ok: false, error: "NOT_HOST" }); if (g.state !== "lobby") return reply({ ok: false, error: "GRP_STARTED" });
      for (const [k, m] of g.members) if (m.online <= 0 && k !== key) g.members.delete(k);
      if (g.members.size < 2) return reply({ ok: false, error: "NEED_2" });
      g.state = "play"; g.seed = newSeed(); g.startedAt = new Date().toISOString();
      IO.to(`fr:grp:${g.code}`).emit("fr:grp:go", { code: g.code, intensity: g.intensity }); grpEmit(g); reply({ ok: true });
    }, 10);
    on("fr:grp:int", (p, reply) => { const g = GRP.get(String(p.code || "").toUpperCase()); if (!g) return reply({ ok: false, error: "GRP_NOT_FOUND" }); if (g.host !== key) return reply({ ok: false, error: "NOT_HOST" }); if (g.state !== "lobby") return reply({ ok: false, error: "GRP_STARTED" }); g.intensity = p.intensity === "mild" ? "mild" : "hot"; grpEmit(g); reply({ ok: true }); }, 30);
    on("fr:grp:watch", (p, reply) => { const g = GRP.get(String(p.code || "").toUpperCase()); if (!g) return reply({ ok: false, error: "GRP_NOT_FOUND" }); if (!g.members.has(key)) return reply({ ok: false, error: "NOT_MEMBER" }); socket.join(`fr:grp:${g.code}`); if (!myGroups.has(g.code)) { myGroups.add(g.code); g.members.get(key).online++; grpEmit(g); } reply({ ok: true, me: memId(key), state: grpState(g) }); });
    socket.on("disconnect", () => { for (const c of myGroups) { const g = GRP.get(c), m = g?.members.get(key); if (m) { m.online = Math.max(0, m.online - 1); grpEmit(g); } } });

    // ----- 방송 진단소 -----
    on("fr:bc:create", async (p, reply) => {
      if (!SB) return reply({ ok: false, error: "NO_DB" });
      if (me.isGuest) { if (!clean(p.streamerNick, 16)) return reply({ ok: false, error: "NEED_NICK" }); const ip = sockIp(socket), arr = (ipMakes.get(ip) || []).filter((t) => now() - t < GUEST_IP_WIN); if (arr.length >= GUEST_IP_MAX) return reply({ ok: false, error: "RATE_LIMITED" }); ipMakes.set(ip, arr); }
      const mins = Math.min(BC_MAX_MIN, Math.max(5, Math.round(Number(p.minutes) || 40)));
      const mp = !me.isGuest ? await memberProfile(SB, me) : null;
      const nick = clean(p.streamerNick, 16) || clean(mp?.nickname, 16) || "스트리머", title = clean(p.title, 40) || `${nick} 방송 공포 실험`;
      const { count } = await SB.from("fr_broadcasts").select("id", { count: "exact", head: true }).eq("owner_key", key).eq("status", "open").gt("closes_at", new Date().toISOString());
      if ((count || 0) >= (me.isGuest ? GUEST_MAX_OPEN : MEMBER_MAX_OPEN)) return reply({ ok: false, error: "TOO_MANY_OPEN" });
      const row = { id: idNew(), owner_key: key, user_id: me.isGuest ? null : me.id, title, streamer_nick: nick, avatar_url: mp?.avatar_url || null, seed: newSeed(), intensity: p.intensity === "mild" ? "mild" : "hot", core_ver: C.CORE_VERSION, status: "open", closes_at: new Date(now() + mins * 60000).toISOString(), created_at: new Date().toISOString() };
      const { error } = await SB.from("fr_broadcasts").insert(row);
      if (error) { console.error("[fr bc] create", error.message); return reply({ ok: false, error: "SAVE_FAIL" }); }
      if (me.isGuest) { const ip = sockIp(socket); ipMakes.set(ip, [...(ipMakes.get(ip) || []), now()]); if (ipMakes.size > 5000) ipMakes.clear(); }
      SB.from("streamer_chat_log").insert({ platform: "fear", channel_id: row.id, nickname: nick, content_id: null, content_title: title, content_mode: null, room_code: row.id, host_user_id: me.isGuest ? null : me.id, host_nick: me.isGuest ? null : (mp?.nickname || null) }).then(({ error: le }) => { if (le) console.error("[fr bc] streamer log", le.message); }, () => {});
      BC.set(row.id, newBc(row));
      reply({ ok: true, bc: { id: row.id, title, streamer_nick: nick, closes_at: row.closes_at } });
    }, 20);
    on("fr:bc:mine", async (_p, reply) => { if (!SB) return reply({ ok: true, rows: [] }); const { data } = await SB.from("fr_broadcasts").select("id, title, status, closes_at, created_at").eq("owner_key", key).order("created_at", { ascending: false }).limit(20); reply({ ok: true, rows: data || [] }); });
    on("fr:bc:watch", async (p, reply) => { const b = await loadBc(p.id); if (!b) return reply({ ok: false, error: "BC_NOT_FOUND" }); await bcFinalize(b); socket.join(`fr:bc:${b.row.id}`); const pred = b.preds.get(key) || null; reply({ ok: true, stats: bcGet(b), owner: b.row.owner_key === key, myGuess: pred ? Number(pred.guess) : null }); });
    on("fr:bc:predict", async (p, reply) => {
      const b = await loadBc(p.id); if (!b) return reply({ ok: false, error: "BC_NOT_FOUND" }); if (!bcOpen(b)) return reply({ ok: false, error: "BC_CLOSED" }); if (b.preds.has(key)) return reply({ ok: false, error: "ALREADY" });
      const guess = Math.round(Number(p.guess) * 10) / 10; if (!(guess >= 0 && guess <= 100)) return reply({ ok: false, error: "BAD_GUESS" });
      const mp = !me.isGuest ? await memberProfile(SB, me) : null;
      const x = { bc_id: b.row.id, owner_key: key, nickname: clean(mp?.nickname || p.nick, 12) || "시청자", guess, created_at: new Date().toISOString() };
      b.preds.set(key, x); if (SB) { const { error } = await SB.from("fr_bc_predictions").insert(x); if (error && String(error.code) !== "23505") { b.preds.delete(key); return reply({ ok: false, error: "SAVE_FAIL" }); } }
      bcDirty(b); reply({ ok: true, guess });
    }, 20);
    on("fr:bc:control", async (p, reply) => {
      const b = await loadBc(p.id); if (!b) return reply({ ok: false, error: "BC_NOT_FOUND" }); if (b.row.owner_key !== key) return reply({ ok: false, error: "NOT_OWNER" }); if (b.row.status === "final") return reply({ ok: false, error: "BC_FINAL" });
      if (p.action === "extend") { const mins = Math.min(BC_MAX_MIN, Math.max(1, Math.round(Number(p.minutes) || 10))); b.row.closes_at = new Date(Math.max(now(), new Date(b.row.closes_at).getTime()) + mins * 60000).toISOString(); if (SB) await SB.from("fr_broadcasts").update({ closes_at: b.row.closes_at }).eq("id", b.row.id); }
      else if (p.action === "close") { b.row.closes_at = new Date(Math.min(now(), new Date(b.row.closes_at).getTime())).toISOString(); if (SB) await SB.from("fr_broadcasts").update({ closes_at: b.row.closes_at }).eq("id", b.row.id); }
      else if (p.action === "finalize") { if (bcOpen(b)) return reply({ ok: false, error: "STILL_OPEN" }); await bcFinalize(b, true); }
      else return reply({ ok: false, error: "BAD_ACTION" });
      bcDirty(b); reply({ ok: true, stats: bcGet(b) });
    }, 20);
  });

  if (!app) return;
  const isMine = async (req, row) => { const user = getOptionalUser ? await getOptionalUser(req).catch(() => null) : null; const g = String(req.headers["x-fr-guest"] || ""); return (user && row.owner_key === `u:${user.id}`) || (g.startsWith("guest_") && row.owner_key === `g:${g}`); };
  app.get("/fr/result/:id", async (req, res) => {
    try {
      if (!SB) return res.status(503).json({ ok: false, error: "NO_DB" });
      const { data: row, error } = await SB.from("fr_results").select("*").eq("id", String(req.params.id || "").slice(0, 16)).maybeSingle();
      if (error) return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); if (!row) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
      const mine = await isMine(req, row); if (!row.is_public && !mine) return res.status(403).json({ ok: false, error: "PRIVATE" });
      res.json({ ok: true, result: publicRow(row, { owner: mine }), avgAll: await fearAverages() });
    } catch (e) { console.error("[fr/result]", e); res.status(500).json({ ok: false, error: "INTERNAL" }); }
  });
  const rankCache = new Map();
  app.get("/fr/ranking", async (req, res) => {
    try {
      if (!SB) return res.json({ ok: true, rows: [] });
      const intensity = req.query.intensity === "mild" ? "mild" : "hot", board = req.query.board === "streamer" ? "streamer" : "all";
      const ck = intensity + board; const hit = rankCache.get(ck); if (hit && now() - hit.at < 30000) return res.json(hit.body);
      let q = SB.from("fr_results").select("id, owner_key, user_id, nickname, avatar, avatar_url, total, level, type_id, is_streamer, fears").eq("intensity", intensity).eq("is_public", true).eq("flagged", false);
      if (board === "streamer") q = q.eq("is_streamer", true);
      const { data, error } = await q.order("total", { ascending: false }).limit(500); if (error) return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
      const seen = new Set(), rows = [];
      for (const r of data || []) { if (seen.has(r.owner_key)) continue; seen.add(r.owner_key); const top = Object.entries(r.fears || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null; rows.push({ id: r.id, nick: r.nickname, avatar: r.avatar, avatarUrl: r.avatar_url || null, total: r.total, level: r.level, typeId: r.type_id, top, isGuest: !r.user_id, streamer: !!r.is_streamer }); if (rows.length >= 50) break; }
      const body = { ok: true, intensity, board, rows }; rankCache.set(ck, { at: now(), body }); res.json(body);
    } catch (e) { console.error("[fr/ranking]", e); res.status(500).json({ ok: false, error: "INTERNAL" }); }
  });
  app.get("/fr/bc-ranking", async (req, res) => {
    try {
      if (!SB) return res.json({ ok: true, minCount: 3, rows: [] });
      const { data, error } = await SB.from("fr_broadcasts").select("id, owner_key, user_id, title, streamer_nick, final_stats, finalized_at").eq("status", "final").order("finalized_at", { ascending: false }).limit(300);
      if (error) return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
      const liveIds = new Set(), src = [...(data || [])]; { const have = new Set(src.map((r) => r.id)); for (const { s, row } of liveBcStats("fr", BC, bcGet)) { if (have.has(row.id)) continue; liveIds.add(row.id); src.push({ id: row.id, owner_key: row.owner_key, user_id: row.user_id, title: row.title, streamer_nick: row.streamer_nick, final_stats: s, finalized_at: row.closes_at }); } }
      const rows = src.map((r) => ({ id: r.id, _owner: r.owner_key, _uid: r.user_id, title: r.title || r.final_stats?.title || "", streamer: r.streamer_nick, count: r.final_stats?.count || 0, score: r.final_stats?.avgTotal, at: r.finalized_at }))
        .filter((r) => r.count >= 3 && Number.isFinite(Number(r.score))).sort((a, b) => b.score - a.score || b.count - a.count).slice(0, 50);
      rows.forEach((r) => { if (liveIds.has(r.id)) r.live = true; });
      await attachStreamerScores(SB, { key: "fr", entTable: "fr_bc_entries", resTable: "fr_results", fields: ["total", "level"], same: () => true }, rows);
      res.json({ ok: true, minCount: 3, rows });
    } catch (e) { console.error("[fr bc-ranking]", e); res.status(500).json({ ok: false, error: "INTERNAL" }); }
  });
  app.get("/fr/bc/:id", async (req, res) => { try { const b = await loadBc(req.params.id); if (!b) return res.status(404).json({ ok: false, error: "BC_NOT_FOUND" }); await bcFinalize(b); res.json({ ok: true, stats: bcGet(b) }); } catch { res.status(500).json({ ok: false, error: "INTERNAL" }); } });
}
export const _frTest = { SESS, BC, GRP };
// 공개방 (게임천국 "지금 열린 공개 방") — 방장이 🌐 버튼으로 켠 대기 모임만
addPublicList("fear", () => { const out = []; for (const g of GRP.values()) { if (!g.isPublic || g.state !== "lobby" || g.members.size >= GRP_MAX) continue; out.push({ code: g.code, host: g.members.get(g.host)?.nick || "", n: g.members.size, max: GRP_MAX }); } return out; },
  { lobbyOf: (uid) => { for (const g of GRP.values()) if (g.state === "lobby" && (g.host === "g:" + uid || g.host === "u:" + uid)) return g; return null; } });
