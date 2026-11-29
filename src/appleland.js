// =========================
// 사과 땅따먹기 — 방·소켓 (2026-11-29) · 이벤트 'al:*' · 혼자(AI 상대) · 2~8인 · 빈자리 AI · 관전 · 재접속
// · 판정은 전부 서버(appleland-core.js). 화면은 상자(c1,r1,c2,r2)만 보냄
// · 수가 성공하면 방 전체에 바뀐 칸만(al:mv), 0.5초마다 새로 자란 사과(al:grow), 1초마다 점수(al:sc)
// · 처음·재접속·관전 시작 땐 전체(al:full)
// =========================
import { createFlight } from "./create-flight.js";
import { typedNick } from "./nick-pref.js";
import { addPublicRooms } from "./public-rooms.js";
import { AppleLand, botMove, botDelay } from "./appleland-core.js";

const rooms = new Map(), invites = new Map(), userRoom = new Map();
const AL = { tick: 100, durs: [90, 120, 180], levels: ["easy", "normal", "hard"], maxSpec: 40, lobbyDc: 20_000, emptyTtl: 60_000, endedTtl: 10 * 60_000, movePerSec: 8, soloPer10m: 60 };
const BOT_NAMES = ["사과농부", "꿀사과", "풋사과", "능금이", "아오리", "부사", "홍로", "감홍", "시나노", "썸머킹"];
const chan = (id) => `al:${id}`;
const now = () => Date.now();
const cleanNick = (s, d) => String(s || "").replace(/[\u0000-\u001f​-‏‪-‮⁠-⁯﻿<>]/g, "").trim().slice(0, 12) || d;
function genCode() { for (let i = 0; i < 50; i++) { const c = String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); if (!invites.has(c)) return c; } return String(Math.floor(Math.random() * 1e7)).padStart(7, "0"); }
const humans = (r) => [...r.players.values()].filter(p => !p.bot && !p.left);
const connectedCount = (r) => humans(r).filter(p => p.connected).length + [...r.spect.values()].filter(s => s.connected).length;
const pick = (a, v, d) => (a.includes(v) ? v : d);

function view(r, uid) {
  return { id: r.id, code: r.inviteCode, hostId: r.hostUserId, status: r.status, me: uid, solo: !!r.solo, isPublic: !!r.isPublic, maxPlayers: r.maxPlayers,
    opts: { ...r.opts }, spectator: r.spect.has(uid), spectators: r.spect.size,
    seats: r.order.map(u => { const p = r.players.get(u); return { id: p.id, name: p.name, avatar: p.avatar, bot: !!p.bot, level: p.level || null, connected: !!p.connected, left: !!p.left, ready: !!p.ready }; }),
    result: r.status === "ended" ? r.result : null, endsAt: r.endsAt || 0, serverNow: now() };
}
function emitRoom(io, r) { for (const p of r.players.values()) if (p.sockId && !p.left) io.to(p.sockId).emit("al:room", view(r, p.id)); for (const s of r.spect.values()) if (s.sockId) io.to(s.sockId).emit("al:room", view(r, s.id)); }
function delRoom(io, r, reason) {
  stopLoop(r); if (r.emptyTimer) clearTimeout(r.emptyTimer); if (r.endTimer) clearTimeout(r.endTimer);
  rooms.delete(r.id); invites.delete(r.inviteCode); r.status = "deleted";
  for (const u of [...r.players.keys(), ...r.spect.keys()]) if (userRoom.get(u) === r.id) userRoom.delete(u);
  io.to(chan(r.id)).emit("al:closed", { reason }); io.in(chan(r.id)).socketsLeave(chan(r.id));
}
function checkEmpty(io, r) {
  if (connectedCount(r) > 0) { if (r.emptyTimer) { clearTimeout(r.emptyTimer); r.emptyTimer = null; } return; }
  if (r.emptyTimer) return;
  r.emptyTimer = setTimeout(() => { r.emptyTimer = null; if (rooms.get(r.id) === r && connectedCount(r) === 0) delRoom(io, r, "EMPTY"); }, AL.emptyTtl);
}
function pickNewHost(r) { const h = humans(r).find(p => p.connected) || humans(r)[0]; if (h) r.hostUserId = h.id; }
function removeSeat(r, u) { r.players.delete(u); const i = r.order.indexOf(u); if (i >= 0) r.order.splice(i, 1); if (userRoom.get(u) === r.id) userRoom.delete(u); }
function attach(io, socket, r, rec) {
  if (rec.sockId && rec.sockId !== socket.id) { const old = io.sockets.sockets.get(rec.sockId); if (old) { old.emit("al:replaced", {}); old.leave(chan(r.id)); } }
  rec.sockId = socket.id; rec.connected = true; rec.dcAt = 0; socket.join(chan(r.id)); userRoom.set(rec.id, r.id); checkEmpty(io, r);
}
function leave(io, r, uid) {
  const s = r.spect.get(uid);
  if (s) { r.spect.delete(uid); if (userRoom.get(uid) === r.id) userRoom.delete(uid); if (s.sockId) io.sockets.sockets.get(s.sockId)?.leave(chan(r.id)); if (!humans(r).length && !r.spect.size) return delRoom(io, r, "EMPTY"); emitRoom(io, r); return; }
  const p = r.players.get(uid); if (!p) return;
  if (p.sockId) io.sockets.sockets.get(p.sockId)?.leave(chan(r.id));
  if (r.status === "playing") { p.left = true; p.connected = false; if (userRoom.get(uid) === r.id) userRoom.delete(uid); } else removeSeat(r, uid);
  if (!humans(r).length && !r.spect.size) return delRoom(io, r, "EMPTY");
  if (r.hostUserId === uid) pickNewHost(r);
  io.to(chan(r.id)).emit("al:notice", { k: "left", name: p.name });
  emitRoom(io, r); checkEmpty(io, r);
}
async function profileOf(supa, me, nick) {
  let name = nick, avatar = null;
  if (!me.isGuest && supa) { try { const { data } = await supa.from("profiles").select("nickname, avatar_url").eq("id", me.id).single(); if (data?.nickname && !typedNick(nick)) name = data.nickname; if (data?.avatar_url) avatar = data.avatar_url; } catch {} }
  let n = cleanNick(name, "");
  if (!n || n === "게스트") { let h = 0; for (const ch of String(me.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; n = (me.isGuest ? "게스트" : "플레이어") + String(h % 1000).padStart(3, "0"); }
  return { name: n, avatar };
}
const newSeat = (id, name, o = {}) => ({ id, name, avatar: o.avatar || null, isGuest: !!o.isGuest, bot: !!o.bot, level: o.level || null, connected: !o.bot, left: false, ready: false, sockId: o.sockId || null, dcAt: 0, mv: [] });

// ---------- 게임 진행 ----------
function stopLoop(r) { if (r.loop) { clearInterval(r.loop); r.loop = null; } }
function startGame(io, r) {
  // 빈자리 AI 채우기 (혼자 하기 = 고른 수만큼)
  for (const u of [...r.order]) { const p = r.players.get(u); if (!p.bot && (p.left || !p.connected)) removeSeat(r, u); else if (p.bot) removeSeat(r, u); }
  const want = r.solo ? 1 + r.opts.bots : r.opts.fillBots ? r.maxPlayers : r.order.length;
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; r.order.length < Math.max(2, want) && i < 10; i++) { const id = "bot_" + i + "_" + Math.random().toString(36).slice(2, 6); r.players.set(id, newSeat(id, names[i % names.length], { bot: true, level: r.opts.level })); r.order.push(id); }
  if (r.order.length < 2) return false;
  const seats = r.order.map(u => r.players.get(u));
  r.game = new AppleLand(seats.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level })), { dur: r.opts.dur });
  r.next = seats.map((p, i) => (p.bot ? 1.2 + botDelay(r.game, i) : 0));
  r.status = "playing"; r.result = null; r.startedAt = now(); r.endsAt = r.startedAt + r.game.dur * 1000; r.lastSc = 0;
  for (const p of seats) p.ready = false;
  io.to(chan(r.id)).emit("al:full", r.game.full());
  emitRoom(io, r);
  stopLoop(r); let last = now();
  r.loop = setInterval(() => { try { const t = now(), dt = Math.min(0.5, (t - last) / 1000); last = t; tick(io, r, dt); } catch (e) { console.error("[appleland] tick", e); stopLoop(r); finish(io, r, "error"); } }, AL.tick);
  return true;
}
function tick(io, r, dt) {
  const g = r.game; if (!g || r.status !== "playing") return;
  const grow = g.step(dt);
  if (grow?.length) io.to(chan(r.id)).emit("al:grow", grow);
  if (g.over) return finish(io, r, "time");
  for (let i = 0; i < g.n; i++) {
    const p = r.players.get(r.order[i]); if (!p?.bot || g.t < r.next[i]) continue;
    const b = botMove(g, i); r.next[i] = g.t + botDelay(g, i);
    if (b) { const res = g.move(i, b); if (res.ok) io.to(chan(r.id)).emit("al:mv", res.d); }
  }
  if (now() - r.lastSc > 1000) { r.lastSc = now(); io.to(chan(r.id)).emit("al:sc", { t: +g.t.toFixed(1), land: g.P.map(p => p.land) }); }
}
function finish(io, r, why) {
  if (r.status !== "playing") return; stopLoop(r);
  const g = r.game; r.status = "ended";
  r.result = { why, rank: g.ranking(), N: g.N, t: Math.round(g.t) };
  io.to(chan(r.id)).emit("al:end", r.result); emitRoom(io, r);
  if (r.endTimer) clearTimeout(r.endTimer);
  r.endTimer = setTimeout(() => { if (rooms.get(r.id) === r && r.status === "ended") delRoom(io, r, "ENDED_TTL"); }, AL.endedTtl);
}
function sendFull(r, socket) { if (r.status === "playing" && r.game) socket.emit("al:full", r.game.full()); }

export function registerAppleLand(io, supabaseAdmin) {
  // 대기실에서 끊긴 지 오래된 사람 정리
  setInterval(() => { const t = now(); for (const r of rooms.values()) { if (r.status !== "lobby") continue; let ch = false; for (const p of [...r.players.values()]) if (!p.bot && !p.connected && p.dcAt && t - p.dcAt > AL.lobbyDc) { removeSeat(r, p.id); ch = true; } if (ch) { if (!humans(r).length && !r.spect.size) delRoom(io, r, "EMPTY"); else { if (!r.players.has(r.hostUserId)) pickNewHost(r); emitRoom(io, r); } } } }, 5000).unref?.();
  const soloIp = new Map();
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const myRoom = () => { const id = userRoom.get(me.id); const r = id ? rooms.get(id) : null; return r && (r.players.has(me.id) || r.spect.has(me.id)) ? r : null; };
    const guard = (fn) => async (pl, cb) => { const reply = typeof cb === "function" ? cb : () => {}; try { await fn(pl && typeof pl === "object" ? pl : {}, reply); } catch (e) { console.error("[appleland]", e); try { reply({ ok: false, error: "INTERNAL" }); } catch {} } };
    const hostRoom = (cb) => { const r = myRoom(); if (!r) { cb({ ok: false, error: "NOT_IN_ROOM" }); return null; } if (r.hostUserId !== me.id) { cb({ ok: false, error: "NOT_HOST" }); return null; } return r; };

    const create = async (pl, cb, solo) => {
      { const f = createFlight("al", me.id, cb); if (!f) return; cb = f; }
      if (solo) { const ip = String(socket.handshake.headers["cf-connecting-ip"] || socket.handshake.address || ""), t = now(), arr = (soloIp.get(ip) || []).filter(x => t - x < 600_000); if (arr.length >= AL.soloPer10m) return cb({ ok: false, error: "RATE_LIMITED" }); arr.push(t); soloIp.set(ip, arr); if (soloIp.size > 20000) soloIp.clear(); }
      const old = myRoom(); if (old) leave(io, old, me.id);
      const { name, avatar } = await profileOf(supabaseAdmin, me, pl.nickname);
      const mp = Math.round(Number(pl.maxPlayers));
      const opts = { dur: pick(AL.durs, Number(pl.dur), 120), level: pick(AL.levels, pl.level, "normal"), bots: Math.max(1, Math.min(7, Math.round(Number(pl.bots)) || 3)), fillBots: pl.fillBots !== false };
      const id = `al_${now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const r = { id, inviteCode: genCode(), hostUserId: me.id, status: "lobby", solo: !!solo, isPublic: false, maxPlayers: solo ? 1 + opts.bots : mp >= 2 && mp <= 8 ? mp : 4, opts, players: new Map(), order: [], spect: new Map(), createdAt: now() };
      rooms.set(id, r); invites.set(r.inviteCode, id);
      const p = newSeat(me.id, name, { avatar, isGuest: me.isGuest, sockId: socket.id }); r.players.set(me.id, p); r.order.push(me.id);
      attach(io, socket, r, p); cb({ ok: true, code: r.inviteCode, me: me.id });
      if (solo) startGame(io, r); else emitRoom(io, r);
    };
    socket.on("al:solo", guard((pl, cb) => create(pl, cb, true)));
    socket.on("al:createRoom", guard((pl, cb) => create(pl, cb, false)));
    socket.on("al:joinRoom", guard(async (pl, cb) => {
      const code = String(pl.code || "").replace(/\D/g, ""); const r = rooms.get(invites.get(code));
      // 혼자 방은 본인만 다시 들어올 수 있음 (새로고침 복귀)
      if (!r || (r.solo && !(r.players.get(me.id) && !r.players.get(me.id).left))) return cb({ ok: false, error: "ROOM_NOT_FOUND" });
      const old = myRoom(); if (old && old !== r) leave(io, old, me.id);
      const mine = r.players.get(me.id);
      if (mine && !mine.left) { attach(io, socket, r, mine); cb({ ok: true, code: r.inviteCode, me: me.id }); emitRoom(io, r); sendFull(r, socket); return; }
      const watch = !!pl.watch || r.status !== "lobby" || humans(r).length >= r.maxPlayers;
      if (watch) {
        if (r.spect.size >= AL.maxSpec && !r.spect.has(me.id)) return cb({ ok: false, error: "ROOM_FULL" });
        const { name } = await profileOf(supabaseAdmin, me, pl.nickname); const s = r.spect.get(me.id) || { id: me.id, name }; r.spect.set(me.id, s);
        attach(io, socket, r, s); cb({ ok: true, code: r.inviteCode, me: me.id, watch: true }); emitRoom(io, r); sendFull(r, socket); return;
      }
      const { name, avatar } = await profileOf(supabaseAdmin, me, pl.nickname);
      if (r.status !== "lobby" || humans(r).length >= r.maxPlayers) return cb({ ok: false, error: "ROOM_FULL" });
      const p = newSeat(me.id, name, { avatar, isGuest: me.isGuest, sockId: socket.id }); r.players.set(me.id, p); r.order.push(me.id);
      attach(io, socket, r, p); cb({ ok: true, code: r.inviteCode, me: me.id }); emitRoom(io, r);
    }));
    socket.on("al:resume", guard((pl, cb) => { const r = myRoom(); if (!r) return cb({ ok: false, error: "NOT_IN_ROOM" }); const rec = r.players.get(me.id) || r.spect.get(me.id); if (!rec || rec.left) return cb({ ok: false, error: "NOT_IN_ROOM" }); attach(io, socket, r, rec); cb({ ok: true, code: r.inviteCode, me: me.id }); emitRoom(io, r); sendFull(r, socket); }));
    socket.on("al:leaveRoom", guard((pl, cb) => { const r = myRoom(); if (r) leave(io, r, me.id); cb({ ok: true }); }));
    socket.on("al:ready", guard((pl, cb) => { const r = myRoom(), p = r?.players.get(me.id); if (!p || r.status !== "lobby") return cb({ ok: false }); p.ready = !!pl.ready; emitRoom(io, r); cb({ ok: true }); }));
    socket.on("al:setOpts", guard((pl, cb) => {
      const r = hostRoom(cb); if (!r) return; if (r.status !== "lobby") return cb({ ok: false, error: "GAME_STARTED" });
      if (pl.dur != null) r.opts.dur = pick(AL.durs, Number(pl.dur), r.opts.dur);
      if (pl.level != null) r.opts.level = pick(AL.levels, pl.level, r.opts.level);
      if (pl.fillBots != null) r.opts.fillBots = !!pl.fillBots;
      if (pl.isPublic != null) r.isPublic = !!pl.isPublic;
      if (pl.maxPlayers != null) { const m = Math.round(Number(pl.maxPlayers)); if (m >= 2 && m <= 8 && m >= humans(r).length) r.maxPlayers = m; }
      emitRoom(io, r); cb({ ok: true });
    }));
    socket.on("al:kick", guard((pl, cb) => { const r = hostRoom(cb); if (!r || r.status !== "lobby") return cb({ ok: false }); const id = String(pl.id || ""); if (id === me.id || !r.players.has(id)) return cb({ ok: false }); const p = r.players.get(id); removeSeat(r, id); if (p.sockId) { io.to(p.sockId).emit("al:kicked", {}); io.sockets.sockets.get(p.sockId)?.leave(chan(r.id)); } emitRoom(io, r); cb({ ok: true }); }));
    socket.on("al:start", guard((pl, cb) => {
      const r = hostRoom(cb); if (!r) return; if (r.status === "playing") return cb({ ok: false, error: "GAME_STARTED" });
      const hs = humans(r).filter(p => p.connected);
      if (!r.opts.fillBots && hs.length < 2) return cb({ ok: false, error: "NEED_PLAYERS" });
      if (hs.some(p => !p.ready && p.id !== r.hostUserId)) return cb({ ok: false, error: "NOT_READY" });
      if (!startGame(io, r)) return cb({ ok: false, error: "NEED_PLAYERS" }); cb({ ok: true });
    }));
    socket.on("al:again", guard((pl, cb) => { const r = myRoom(); if (!r || r.hostUserId !== me.id || r.status !== "ended") return cb({ ok: false, error: "NOT_ENDED" }); if (r.solo) { cb({ ok: true }); startGame(io, r); return; } for (const u of [...r.order]) { const p = r.players.get(u); if (p.bot || p.left) removeSeat(r, u); } r.status = "lobby"; r.game = null; emitRoom(io, r); cb({ ok: true }); }));
    socket.on("al:move", guard((pl, cb) => {
      const r = myRoom(); if (!r || r.status !== "playing" || !r.game) return cb({ ok: false, error: "NOT_PLAYING" });
      const p = r.players.get(me.id); if (!p || p.left) return cb({ ok: false, error: "SPECTATOR" });
      const t = now(); p.mv = p.mv.filter(x => t - x < 1000); if (p.mv.length >= AL.movePerSec) return cb({ ok: false, error: "TOO_FAST" }); p.mv.push(t);
      const i = r.order.indexOf(me.id); const b = { c1: Number(pl.c1), r1: Number(pl.r1), c2: Number(pl.c2), r2: Number(pl.r2) };
      const res = r.game.move(i, b);
      if (!res.ok) return cb({ ok: false, error: res.error === "SUM" ? "LATE" : res.error });
      io.to(chan(r.id)).emit("al:mv", res.d); cb({ ok: true, n: res.d.cells.length, enc: res.d.enc, st: res.d.st });
    }));
    socket.on("al:sync", guard((pl, cb) => { const r = myRoom(); if (!r) return cb({ ok: false, error: "NOT_IN_ROOM" }); cb({ ok: true, room: view(r, me.id) }); sendFull(r, socket); }));
    socket.on("al:emote", guard((pl, cb) => { const r = myRoom(), p = r?.players.get(me.id); if (!p) return cb({ ok: false }); const t = now(); if (t - (p.emoAt || 0) < 1500) return cb({ ok: false, error: "TOO_FAST" }); p.emoAt = t; const e = String(pl.e || "").slice(0, 4); if (!["👍", "😂", "😱", "🔥", "😡", "🍎"].includes(e)) return cb({ ok: false }); io.to(chan(r.id)).emit("al:emote", { id: me.id, e }); cb({ ok: true }); }));
    socket.on("disconnect", () => {
      const r = myRoom(); if (!r) return; const rec = r.players.get(me.id) || r.spect.get(me.id); if (!rec || rec.sockId !== socket.id) return;
      rec.connected = false; rec.dcAt = now();
      if (r.spect.has(me.id)) { r.spect.delete(me.id); userRoom.delete(me.id); }
      if (r.status !== "playing" && r.hostUserId === me.id) { const h = humans(r).find(p => p.connected); if (h) r.hostUserId = h.id; }
      emitRoom(io, r); checkEmpty(io, r);
    });
  });
}
addPublicRooms("appleland", rooms);
export const _alTest = { rooms, invites, userRoom };
