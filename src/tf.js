// =========================
// 함정 제작소 TRAP FACTORY — 방·소켓 (2026-12-11)  이벤트 prefix 'tf:*'
// · 방: 게스트 가능, 초대 코드, 공개방, 방장 권한·이탈 시 넘김, 관전, 재접속(같은 아이디), 강퇴
// · 서버 권위: 라운드 진행·설치 검사·물리·탈락·도착·점수 = tf-game.js / tf-sim.js (화면과 같은 파일)
// · 입력: 화면은 1/60초마다 버튼 비트를 모아 보냄(겹쳐서 보내 손실 대비) → 서버는 한 스텝에 하나씩만 씀 (속도 조작 불가)
// · 보내기: 20Hz 스냅샷 — 남은 요약 배열, 나에겐 전체 상태 + 마지막으로 쓴 입력 번호(ack)
// =========================
import { createFlight } from "./create-flight.js";
import { logGameStreamer } from "./stream-log.js";
import { typedNick } from "./nick-pref.js";
import { addPublicList } from "./public-rooms.js";
import { Game, cleanOpts, pubObj, validateDef, proofWorld, checkProof } from "./tf-game.js";
import { ownState, packOther, GHOST_IDS, World, makeMap } from "./tf-sim.js";
import { BotCtl, BOT_NAMES, taBuild, taDay, taMapId } from "./tf-bot.js";
import { createStore, CODE_RE } from "./tf-store.js";
import { MAPS } from "./tf-maps.js";
import { TRAPS } from "./tf-data.js";

export const TF = { tickMs: 50, steps: 3, maxPlayers: 16, streamMax: 50, maxBots: 15, botMs: 8, ghostEvery: 6, maxSpect: 60, emptyTtl: 60_000, endedTtl: 10 * 60_000, lobbyDc: 20_000, inRate: 40, qMax: 8, backlog: 40, cursorHz: 8 };
const rooms = new Map(), invites = new Map(), userRoom = new Map();
const chan = (id) => `tf:${id}`;
const now = () => Date.now();
const MAX_NICK = 12;
const cleanNick = (s, d) => String(s || "").replace(/[\u0000-\u001f​-‏‪-‮⁠-⁯﻿<>]/g, "").trim().slice(0, MAX_NICK) || d;
const seated = (r) => [...r.players.values()].filter(p => !p.left);
const humans = (r) => seated(r).filter(p => !p.bot);
const capOf = (r) => (r.stream?.on ? TF.streamMax : TF.maxPlayers);
const connectedCount = (r) => humans(r).filter(p => p.connected).length + [...r.spect.values()].filter(s => s.connected).length;
const playing = (r) => r.status === "playing";
let HOOKS = {}, STORE = null;
// ---------- 타임어택 오늘의 코스 (서버가 만들어 모두에게 같은 것) — 조금씩 만들어 다른 게임에 영향 없게 ----------
const taCache = new Map();
function taCourse(day) {
  let p = taCache.get(day); if (p) return p;
  p = new Promise((res) => {
    const mapId = taMapId(day, Object.keys(MAPS)), map = makeMap(MAPS[mapId]), gen = taBuild(map, day);
    const run = () => { const t0 = Date.now(); try { while (Date.now() - t0 < 4) { const r = gen.next(); if (r.done) return res({ day, mapId, map, objs: r.value.objs, par: r.value.par }); } } catch (e) { console.error("[tf] ta course", e?.message || e); taCache.delete(day); return res(null); } setTimeout(run, 4); };
    run();
  });
  taCache.set(day, p); while (taCache.size > 3) taCache.delete(taCache.keys().next().value);
  return p;
}
const okDay = (d) => { const t = Date.now(); return [taDay(new Date(t - 86400_000)), taDay(new Date(t)), taDay(new Date(t + 86400_000))].includes(d); };
// 맵 공방 맵을 방에 쓰기 ("u:코드")
async function loadCustom(mapId, key) {
  const code = String(mapId || "").slice(2); if (!String(mapId).startsWith("u:") || !CODE_RE.test(code) || !STORE) return null;
  const r = await STORE.get(code, key); return r.ok ? { mapId: "u:" + code, def: r.def, name: r.map.name } : null;
}
function genCode() { for (let i = 0; i < 50; i++) { const c = String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); if (!invites.has(c)) return c; } return String(Math.floor(Math.random() * 1e7)).padStart(7, "0"); }

function pubRoom(r, viewer) {
  const G = r.game;
  return {
    id: r.id, code: r.inviteCode, hostId: r.hostUserId, status: r.status, me: viewer, spectator: !r.players.has(viewer) || !!r.players.get(viewer)?.left,
    mapId: r.mapId, mapDef: r.mapDef || null, opts: r.opts, maxPlayers: r.maxPlayers, isPublic: !!r.isPublic, cap: capOf(r),
    stream: { on: !!r.stream?.on, link: viewer === r.hostUserId ? r.stream?.link : { status: r.stream?.link?.status, platform: r.stream?.link?.platform } },
    seats: r.order.map(u => { const p = r.players.get(u); return { id: p.id, idx: p.idx, name: p.name, avatar: p.avatar, isGuest: p.isGuest, connected: p.connected, left: !!p.left, char: p.char, bot: !!p.bot, team: G?.P.get(p.id)?.team ?? p.team ?? 0, score: G?.P.get(p.id)?.score ?? 0 }; }),
    spectators: r.spect.size, result: r.status === "ended" ? r.result : null, serverNow: now(),
  };
}
function emitRoom(io, r) {
  for (const p of r.players.values()) if (!p.left && p.sockId) io.to(p.sockId).emit("tf:room", pubRoom(r, p.id));
  for (const s of r.spect.values()) if (s.sockId) io.to(s.sockId).emit("tf:room", pubRoom(r, s.id));
}
// 라운드 상태 (단계가 바뀔 때·들어올 때) — 고르기 후보는 그 사람 것만
function gameState(r, viewer) {
  const G = r.game; if (!G) return null;
  const mine = G.P.get(viewer);
  return {
    round: G.round, rounds: G.opts.rounds, phase: G.phase, timer: Math.max(0, G.timer), objs: G.objs.map(pubObj), ev: G.ev || null, wopts: G.world ? G.world.opts : null,
    mode: G.mode, master: G.master || null, queue: mine ? mine.queue?.length || 0 : 0, teams: G.mode === "team" ? G.teamScores() : null, team: [...G.P.values()].map(P => P.team),
    offer: mine ? mine.offer : null, pick: mine ? mine.pick : null, placed: mine ? !!mine.placed : null,
    picked: [...G.P.values()].map(P => [P.id, !!P.pick, !!P.placed]),
    scores: [...G.P.values()].map(P => [P.id, P.score]), last: G.history[G.history.length - 1] || null,
    idx: [...G.P.keys()], wseed: G.world ? G.seed + G.round * 7919 : null, wt: G.world ? G.world.tick : 0,
  };
}
function emitGame(io, r) {
  for (const rec of [...r.players.values(), ...r.spect.values()]) if (rec.sockId && rec.connected && !rec.left) io.to(rec.sockId).emit("tf:g", gameState(r, rec.id));
}
// 스냅샷 (돌파 중) — 점프·착지 먼지는 각자 화면이 그림
const FX_SKIP = new Set(["jump", "wjump", "land"]);
function sendSnaps(io, r) {
  const G = r.game, W = G?.world; if (!W || G.phase !== "run") return;
  const others = []; for (const P of W.P.values()) others.push(packOther(P));
  const pj = W.proj.map(p => [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), p.k === "arrow" ? 0 : p.k === "ball" ? 1 : 2]);
  // 함정 상태 바뀜 (무너짐·폭발·스위치·별): 바뀐 것만, 늦게 온 사람용으로 모아 둠
  const st = W.takeDirty(); for (const [id, v] of st) r.stAll.set(id, { ...(r.stAll.get(id) || {}), ...v });
  const fx = W.fx.slice(r.fxSent || 0).filter(e => !FX_SKIP.has(e.k)).map(e => (e.combo ? e : { ...e, combo: undefined })); r.fxSent = W.fx.length;
  const base = { t: W.tick, tm: Math.max(0, G.timer), p: others, pj, st, fx, gv: r.gv ? [...ghostCounts(r), Math.max(0, Math.ceil(r.gv.next - W.t))] : null };
  for (const rec of [...r.players.values(), ...r.spect.values()]) {
    if (!rec.sockId || !rec.connected || rec.left) continue;
    const sock = io.sockets.sockets.get(rec.sockId); if (!sock) continue;
    if ((sock.conn?.writeBuffer?.length || 0) > TF.backlog) { r.skipped = (r.skipped || 0) + 1; continue; }
    const P = W.P.get(rec.id);
    if (P) sock.emit("tf:s", { ...base, me: ownState(P), ack: P.seq, at: rec.ackTick || 0 });
    else sock.emit("tf:s", base);
  }
}

// ---------- 유령 투표 (탈락·도착한 사람, 마스터, 관전자, 방송 채팅) ----------
function ghostCounts(r) { const c = GHOST_IDS.map(() => 0); for (const k of r.gv.votes.values()) c[k]++; for (const k of r.gv.chat.values()) c[k]++; return c; }
function canGhost(r, uid) { const G = r.game, W = G?.world; if (!W || G.phase !== "run") return false; if (r.spect.has(uid)) return true; const P = W.P.get(uid); return !P || P.state !== "run"; }
function ghostTick(io, r) {
  const G = r.game, W = G.world; if (!W || G.phase !== "run") return;
  if (!r.gv || r.gv.round !== G.round) r.gv = { round: G.round, votes: new Map(), chat: new Map(), next: TF.ghostEvery };
  if (W.t < r.gv.next) return;
  const c = ghostCounts(r); let best = -1, bc = 0; c.forEach((v, i) => { if (v > bc) { bc = v; best = i; } });
  r.gv.next = W.t + TF.ghostEvery; r.gv.votes.clear(); r.gv.chat.clear();
  if (best >= 0) { W.ghost(GHOST_IDS[best]); io.to(chan(r.id)).emit("tf:ghost", { k: GHOST_IDS[best], n: bc }); }
}
// 봇이 고르고 설치한 것도 다른 사람 화면에 알림
function botEvents(io, r) {
  for (const e of r.game.takeEvents()) {
    if (!String(e.id || "").startsWith("bot_")) continue;
    if (e.k === "picked") io.to(chan(r.id)).emit("tf:prog", { id: e.id, k: "pick" });
    else if (e.k === "placed") io.to(chan(r.id)).emit("tf:placed", { id: e.id, o: pubObj(e.o) });
    else if (e.k === "wreck") io.to(chan(r.id)).emit("tf:placed", { id: e.id, o: { type: "wreck", x: e.x, y: e.y, gone: e.gone } });
  }
}

// ---------- 진행 ----------
function startGame(io, r) {
  for (const u of [...r.order]) { const p = r.players.get(u); if (!p || p.left || !p.connected) removeSeat(r, u); }
  if (!r.order.length) return false;
  r.order.forEach((u, i) => { const p = r.players.get(u); p.idx = i; p.q = []; p.lastIn = 0; p.lastSeq = 0; });
  // 팀전: 사람은 고른 팀, 봇은 모자란 팀으로
  const tc = [0, 0]; for (const u of r.order) { const p = r.players.get(u); if (!p.bot) tc[p.team ? 1 : 0]++; }
  for (const u of r.order) { const p = r.players.get(u); if (p.bot) { p.team = tc[0] <= tc[1] ? 0 : 1; tc[p.team]++; } }
  r.game = new Game({ mapId: r.mapId, mapDef: r.mapDef || null, players: r.order.map(u => { const p = r.players.get(u); return { id: p.id, name: p.name, char: p.char, team: p.team ? 1 : 0, bot: !!p.bot, skill: p.skill }; }), seed: (Math.random() * 2 ** 32) >>> 0, opts: r.opts });
  r.botCtl = seated(r).some(p => p.bot) ? new BotCtl(r.game, { budgetMs: 2, per: 2 }) : null; r.gv = null;
  r.status = "playing"; r.result = null; r.lastPhase = r.game.phase; r.stAll = new Map(); r.fxSent = 0; r.startedAt = now();
  if (r.endTimer) { clearTimeout(r.endTimer); r.endTimer = null; }
  io.to(chan(r.id)).emit("tf:start", { mapId: r.mapId });
  emitRoom(io, r); emitGame(io, r);
  return true;
}
function finish(io, r) {
  const G = r.game; const st = G.standings();
  r.result = { rows: st.map((P, i) => ({ id: P.id, name: P.name, char: P.char, score: P.score, rank: i + 1 - 0 })), rounds: G.round, history: G.history.map(h => ({ round: h.round, none: h.none, allClear: h.allClear, rows: h.rows.map(x => ({ id: x.id, state: x.state, gain: x.gain })) })) };
  // 동점은 같은 순위
  r.result.rows.forEach((x, i, a) => { x.rank = i && a[i - 1].score === x.score ? a[i - 1].rank : i + 1; });
  r.status = "ended"; r.endedAt = now();
  io.to(chan(r.id)).emit("tf:end", r.result); emitRoom(io, r);
  // 맵 공방 맵: 플레이 수(사람)·도착 수
  if (r.mapDef && STORE) { const hum = new Set(humans(r).map(p => p.id)); let clears = 0; for (const h of G.history) clears += h.rows.filter(x => x.state === "goal" && hum.has(x.id)).length; STORE.addPlays(r.mapId.slice(2), hum.size, clears); }
  if (r.endTimer) clearTimeout(r.endTimer);
  r.endTimer = setTimeout(() => { if (rooms.get(r.id) === r && r.status === "ended") delRoom(io, r, "ENDED_TTL"); }, TF.endedTtl);
}
let ticker = null;
function ensureTicker(io) {
  if (ticker) return;
  let next = Date.now();
  const loop = () => { next += TF.tickMs; if (Date.now() - next > 250) next = Date.now(); tickAll(io); ticker = setTimeout(loop, Math.max(0, next - Date.now())); ticker.unref?.(); };
  ticker = setTimeout(loop, TF.tickMs); ticker.unref?.();
}
// AI 생각 시간은 서버 전체 합쳐 틱마다 TF.botMs까지 (다른 게임에 영향 없게). 넘으면 AI가 잠깐 기다림. 방 순서는 틱마다 돌려 공평하게
let botTurn = 0;
const msNow = () => Number(process.hrtime.bigint()) / 1e6;
function tickAll(io) {
  let botLeft = TF.botMs; const list = [...rooms.values()], off = list.length ? (botTurn++ % list.length) : 0;
  for (let ri = 0; ri < list.length; ri++) {
    const r = list[(ri + off) % list.length];
    if (!playing(r) || !r.game) continue;
    try {
      const G = r.game, t0 = process.hrtime.bigint();
      for (let k = 0; k < TF.steps; k++) {
        if (r.botCtl) { const a = msNow(); r.botCtl.budgetMs = Math.max(0, Math.min(2, botLeft - 0.5)); r.botCtl.step(); botLeft -= msNow() - a; }
        if (G.phase === "run" && G.world) {
          // 한 스텝에 입력 하나씩 (밀려 있으면 오래된 것 버려 지연 줄임). 끊긴 사람은 아무 입력 없음
          for (const p of r.players.values()) {
            const P = G.world.P.get(p.id); if (!P) continue;
            if ((!p.connected || p.left) && !p.bot) { G.world.setInput(p.id, 0); continue; }
            while (p.q.length > TF.qMax) p.q.shift();
            if (p.bot) continue;
            const it = p.q.shift(); if (it) { G.world.setInput(p.id, it[1], it[0]); p.ackTick = G.world.tick + 1; } // 이번 스텝에 적용됨
          }
          if (r.botCtl) { const a = msNow(); r.botCtl.thinkers = botLeft > 1.5 ? 2 : 0; r.botCtl.inputs(G.world); botLeft -= msNow() - a; }
          ghostTick(io, r);
        }
        G.step();
        if (G.phase !== r.lastPhase) { r.lastPhase = G.phase; if (G.phase === "run") { r.stAll = new Map(); r.fxSent = 0; for (const p of r.players.values()) p.q = []; } if (G.phase === "end") { finish(io, r); break; } emitGame(io, r); emitRoom(io, r); }
      }
      if (r.botCtl && r.status === "playing") { botEvents(io, r); if (G.phase !== r.lastPhase) { r.lastPhase = G.phase; emitGame(io, r); } } else G.events.length = 0;
      r.simMs = Number(process.hrtime.bigint() - t0) / 1e6;
      if (r.status === "playing") sendSnaps(io, r);
    } catch (e) { console.error("[tf] tick", e); }
  }
}
function delRoom(io, r, reason) {
  if (r.emptyTimer) clearTimeout(r.emptyTimer); if (r.endTimer) clearTimeout(r.endTimer);
  rooms.delete(r.id); invites.delete(r.inviteCode); r.status = "deleted"; r.game = null; r.botCtl = null;
  if (r.stream?.link?.status && r.stream.link.status !== "off") { try { HOOKS.unlinkChat?.("dw_tf_" + r.inviteCode); } catch {} }
  for (const u of [...r.order, ...r.spect.keys()]) if (userRoom.get(u) === r.id) userRoom.delete(u);
  io.to(chan(r.id)).emit("tf:closed", { reason }); io.in(chan(r.id)).socketsLeave(chan(r.id));
}
function checkEmpty(io, r) {
  if (connectedCount(r) > 0) { if (r.emptyTimer) { clearTimeout(r.emptyTimer); r.emptyTimer = null; } return; }
  if (r.emptyTimer) return;
  r.emptyTimer = setTimeout(() => { r.emptyTimer = null; if (rooms.get(r.id) === r && connectedCount(r) === 0) delRoom(io, r, "EMPTY"); }, TF.emptyTtl);
}
function removeSeat(r, u) { r.players.delete(u); const i = r.order.indexOf(u); if (i >= 0) r.order.splice(i, 1); if (userRoom.get(u) === r.id && !r.spect.has(u)) userRoom.delete(u); }
function pickNewHost(r) { const h = humans(r).find(p => p.connected) || humans(r)[0]; if (h) r.hostUserId = h.id; else { const s = [...r.spect.values()][0]; if (s) r.hostUserId = s.id; } }
function leave(io, r, uid) {
  const s = r.spect.get(uid);
  if (s) { r.spect.delete(uid); if (userRoom.get(uid) === r.id) userRoom.delete(uid); if (s.sockId) io.sockets.sockets.get(s.sockId)?.leave(chan(r.id)); if (!humans(r).length && !r.spect.size) return delRoom(io, r, "EMPTY"); if (r.hostUserId === uid) pickNewHost(r); checkEmpty(io, r); emitRoom(io, r); return; }
  const p = r.players.get(uid); if (!p) return;
  if (p.sockId) io.sockets.sockets.get(p.sockId)?.leave(chan(r.id));
  if (playing(r)) { p.left = true; p.connected = false; if (userRoom.get(uid) === r.id) userRoom.delete(uid); const G = r.game; const GP = G?.P.get(uid); if (GP && G.phase === "pick" && !GP.pick) G.choose(uid, 0); if (GP && G.phase === "place" && !GP.placed) { GP.placed = { skipped: true }; if ([...G.P.values()].every(Q => Q.placed)) G.toReady(); } }
  else removeSeat(r, uid);
  io.to(chan(r.id)).emit("tf:notice", { k: "left", name: p.name });
  if (!humans(r).length && !r.spect.size) return delRoom(io, r, "EMPTY");
  if (r.hostUserId === uid) { pickNewHost(r); io.to(chan(r.id)).emit("tf:notice", { k: "host", name: r.players.get(r.hostUserId)?.name || "" }); }
  emitRoom(io, r); checkEmpty(io, r);
}
async function profileOf(supa, me, nick) {
  let name = nick, avatar = null;
  if (!me.isGuest && supa) { try { const { data } = await supa.from("profiles").select("nickname, avatar_url").eq("id", me.id).single(); if (data?.nickname && !typedNick(nick)) name = data.nickname; if (data?.avatar_url) avatar = data.avatar_url; } catch {} }
  let n = cleanNick(name, "");
  if (!n || n === "게스트") { let h = 0; for (const ch of String(me.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; n = (me.isGuest ? "게스트" : "플레이어") + String(h % 1000).padStart(3, "0"); }
  return { name: n, avatar };
}
function attach(io, socket, r, rec) {
  if (rec.sockId && rec.sockId !== socket.id) { const old = io.sockets.sockets.get(rec.sockId); if (old) { old.emit("tf:replaced", {}); old.leave(chan(r.id)); } }
  rec.sockId = socket.id; rec.connected = true; rec.dcAt = 0; socket.join(chan(r.id)); userRoom.set(rec.id, r.id); checkEmpty(io, r);
}
const charOk = (c) => Number.isInteger(Number(c)) && Number(c) >= 0 && Number(c) < 12;
const newSeat = (id, name, o = {}) => ({ id, name, avatar: o.avatar || null, isGuest: !!o.isGuest, connected: true, left: false, sockId: o.sockId || null, dcAt: 0, idx: 0, char: charOk(o.char) ? Number(o.char) : 0, q: [], inN: 0, inWin: 0, curN: 0, curWin: 0 });
// 들어오거나 다시 붙었을 때 지금 판 상태 전부
function sendCatchup(r, socket, uid) {
  if (!playing(r) || !r.game) return;
  socket.emit("tf:start", { mapId: r.mapId, rejoin: true }); socket.emit("tf:g", gameState(r, uid));
  if (r.stAll?.size) socket.emit("tf:s", { t: r.game.world?.tick || 0, p: [], pj: [], st: [...r.stAll], fx: [] });
}

export function registerTrap(io, supabaseAdmin, hooks = {}) {
  HOOKS = hooks; STORE = createStore(supabaseAdmin); _tfTest.store = STORE; ensureTicker(io);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const myRoom = () => { const id = userRoom.get(me.id); const r = id ? rooms.get(id) : null; return r && (r.players.has(me.id) || r.spect.has(me.id)) ? r : null; };
    let inCount = 0, inWin = 0;
    const guard = (fn, o = {}) => (payload, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      const t = now(); if (t - inWin > 1000) { inWin = t; inCount = 0; } if (++inCount > (o.rate || 20)) return reply({ ok: false, error: "TOO_FAST" });
      const fail = (e) => { console.error("[tf]", e); try { reply({ ok: false, error: "INTERNAL" }); } catch {} };
      try { const x = fn(payload && typeof payload === "object" ? payload : {}, reply); if (x && typeof x.catch === "function") x.catch(fail); } catch (e) { fail(e); }
    };
    const hostRoom = (cb, o = {}) => {
      const r = myRoom(); if (!r) { cb({ ok: false, error: "NOT_IN_ROOM" }); return null; }
      if (r.hostUserId !== me.id) { cb({ ok: false, error: "NOT_HOST" }); return null; }
      if (!o.allowPlaying && playing(r)) { cb({ ok: false, error: "GAME_STARTED" }); return null; }
      return r;
    };
    socket.on("tf:ping", guard((pl, cb) => cb({ ok: true, s: now(), c: pl.c })));
    socket.on("tf:createRoom", guard(async (pl, cb) => {
      { const f = createFlight("tf", me.id, cb); if (!f) return; cb = f; }
      const old = myRoom(); if (old) leave(io, old, me.id);
      const { name, avatar } = await profileOf(supabaseAdmin, me, pl.nickname);
      const id = `tf_${now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const mp = Math.round(Number(pl.maxPlayers));
      const cm = MAPS[pl.mapId] ? null : await loadCustom(pl.mapId, me.id);
      const r = { id, mapDef: cm?.def || null, inviteCode: genCode(), hostUserId: me.id, status: "lobby", mapId: cm ? cm.mapId : MAPS[pl.mapId] ? pl.mapId : "forest", maxPlayers: mp >= 2 && mp <= TF.maxPlayers ? mp : 8, opts: cleanOpts(pl.opts || {}), isPublic: pl.isPublic === true, players: new Map(), order: [], spect: new Map(), createdAt: now(), game: null, stream: { on: false, link: { status: "off", platform: null, nickname: null, error: null } }, botN: 0 };
      rooms.set(id, r); invites.set(r.inviteCode, id);
      const p = newSeat(me.id, name, { avatar, isGuest: me.isGuest, sockId: socket.id, char: pl.char }); r.players.set(me.id, p); r.order.push(me.id);
      attach(io, socket, r, p); cb({ ok: true, code: r.inviteCode, me: me.id }); emitRoom(io, r);
    }));
    socket.on("tf:joinRoom", guard(async (pl, cb) => {
      const code = String(pl.code || "").trim().slice(0, 10); const r = rooms.get(invites.get(code));
      if (!r) return cb({ ok: false, error: "ROOM_NOT_FOUND" });
      const seat = r.players.get(me.id);
      if (seat && !seat.left) { attach(io, socket, r, seat); cb({ ok: true, code: r.inviteCode, me: me.id, rejoined: true }); io.to(chan(r.id)).emit("tf:notice", { k: "back", name: seat.name }); emitRoom(io, r); sendCatchup(r, socket, me.id); return; }
      const sp = r.spect.get(me.id);
      if (sp) { attach(io, socket, r, sp); cb({ ok: true, code: r.inviteCode, me: me.id, spectator: true }); emitRoom(io, r); sendCatchup(r, socket, me.id); return; }
      const old = myRoom(); if (old && old !== r) leave(io, old, me.id);
      const { name, avatar } = await profileOf(supabaseAdmin, me, pl.nickname);
      if (rooms.get(r.id) !== r) return cb({ ok: false, error: "ROOM_NOT_FOUND" });
      if (pl.watch === true || playing(r) || seated(r).length >= r.maxPlayers || r.players.get(me.id)?.left) {
        if (r.spect.size >= TF.maxSpect) return cb({ ok: false, error: "ROOM_FULL" });
        const s = { id: me.id, name, sockId: socket.id, connected: true, dcAt: 0 }; r.spect.set(me.id, s); attach(io, socket, r, s);
        cb({ ok: true, code: r.inviteCode, me: me.id, spectator: true }); emitRoom(io, r); sendCatchup(r, socket, me.id); return;
      }
      if (r.status === "ended") for (const u of [...r.order]) { const q = r.players.get(u); if (!q || q.left) removeSeat(r, u); }
      const p = newSeat(me.id, name, { avatar, isGuest: me.isGuest, sockId: socket.id, char: pl.char }); r.players.set(me.id, p); r.order.push(me.id);
      attach(io, socket, r, p); cb({ ok: true, code: r.inviteCode, me: me.id }); io.to(chan(r.id)).emit("tf:notice", { k: "join", name }); emitRoom(io, r);
    }));
    socket.on("tf:char", guard((pl, cb) => { const r = myRoom(), p = r?.players.get(me.id); if (!p) return cb({ ok: false, error: "NOT_IN_ROOM" }); if (playing(r)) return cb({ ok: false, error: "GAME_STARTED" }); if (!charOk(pl.char)) return cb({ ok: false, error: "BAD_VALUE" }); p.char = Number(pl.char); cb({ ok: true }); emitRoom(io, r); }));
    socket.on("tf:setOpts", guard(async (pl, cb) => {
      const r = hostRoom(cb); if (!r) return;
      if (pl.mapId !== undefined) { if (MAPS[pl.mapId]) { r.mapId = pl.mapId; r.mapDef = null; } else { const c = await loadCustom(pl.mapId, me.id); if (!c || rooms.get(r.id) !== r || playing(r)) return cb({ ok: false, error: "MAP_NOT_FOUND" }); r.mapId = c.mapId; r.mapDef = c.def; } }
      if (pl.maxPlayers !== undefined) { const n = Math.round(Number(pl.maxPlayers)); if (!(n >= 2 && n <= capOf(r))) return cb({ ok: false, error: "BAD_VALUE" }); if (n < seated(r).length) return cb({ ok: false, error: "BELOW_CURRENT" }); r.maxPlayers = n; }
      if (pl.opts) r.opts = cleanOpts({ ...r.opts, ...pl.opts });
      if (typeof pl.isPublic === "boolean") r.isPublic = pl.isPublic;
      cb({ ok: true }); emitRoom(io, r);
    }));
    // AI 자리 (방장, 대기실)
    socket.on("tf:addBot", guard((pl, cb) => {
      const r = hostRoom(cb); if (!r) return;
      if (seated(r).length >= r.maxPlayers) return cb({ ok: false, error: "ROOM_FULL" });
      if (seated(r).filter(p => p.bot).length >= TF.maxBots) return cb({ ok: false, error: "BOT_MAX" });
      const n = r.botN++, id = "bot_" + n, nm = BOT_NAMES[n % BOT_NAMES.length][0] + (n >= BOT_NAMES.length ? Math.floor(n / BOT_NAMES.length) + 1 : "");
      const sk = [0.35, 0.6, 0.85][Math.max(0, Math.min(2, Number(pl.lv) | 0))];
      const used = new Set(seated(r).map(q => q.char)); let ch = (n * 5 + 3) % 12; for (let k = 0; k < 12 && used.has(ch); k++) ch = (ch + 1) % 12; // 안 쓴 캐릭터부터
      const p = newSeat(id, nm, { char: ch }); p.bot = true; p.skill = sk; p.connected = true; r.players.set(id, p); r.order.push(id);
      cb({ ok: true, id }); emitRoom(io, r);
    }));
    socket.on("tf:removeBot", guard((pl, cb) => { const r = hostRoom(cb); if (!r) return; const p = r.players.get(String(pl.uid || "")); if (!p?.bot) return cb({ ok: false, error: "BAD_TARGET" }); removeSeat(r, p.id); cb({ ok: true }); emitRoom(io, r); }));
    // 팀 고르기 (대기실, 내 자리)
    socket.on("tf:team", guard((pl, cb) => { const r = myRoom(), p = r?.players.get(me.id); if (!p) return cb({ ok: false, error: "NOT_IN_ROOM" }); if (playing(r)) return cb({ ok: false, error: "GAME_STARTED" }); p.team = Number(pl.team) ? 1 : 0; cb({ ok: true }); emitRoom(io, r); }));
    // 유령 투표 (탈락·도착한 사람·관전자)
    socket.on("tf:gvote", guard((pl, cb) => { const r = myRoom(); if (!r || !canGhost(r, me.id)) return cb({ ok: false }); const k = Number(pl.k) | 0; if (k < 0 || k >= GHOST_IDS.length) return cb({ ok: false }); if (!r.gv) return cb({ ok: false }); r.gv.votes.set(me.id, k); cb({ ok: true }); }, { rate: 6 }));
    // 스트리머 모드 (방장): 켜면 admin 기록·최대 50명·방송 채팅 !1~!4 = 유령 투표
    socket.on("tf:stream", guard((pl, cb) => {
      const r = hostRoom(cb, { allowPlaying: true }); if (!r) return;
      if (typeof pl.on === "boolean") { r.stream.on = pl.on; if (!pl.on && r.maxPlayers > TF.maxPlayers && !playing(r)) r.maxPlayers = TF.maxPlayers; if (pl.on) { logGameStreamer("trap", r); if (!playing(r)) r.isPublic = true; } }
      cb({ ok: true }); emitRoom(io, r);
    }));
    socket.on("tf:streamLink", guard(async (pl, cb) => {
      const r = hostRoom(cb, { allowPlaying: true }); if (!r) return; if (!HOOKS.linkChat) return cb({ ok: false, error: "NO_LINKER" });
      const platform = ["chzzk", "cime", "soop", "twitch"].includes(pl.platform) ? pl.platform : null;
      if (!platform || (platform !== "soop" && platform !== "twitch" && !pl.accessToken) || ((platform === "soop" || platform === "twitch") && !pl.url)) return cb({ ok: false, error: "BAD_LINK" });
      if (r.stream.link.status === "connecting" && now() - (r.linkAt || 0) < 30000) return cb({ ok: false, error: "BUSY" });
      r.linkAt = now(); r.stream.link = { status: "connecting", platform, nickname: null, error: null }; emitRoom(io, r);
      const key = "dw_tf_" + r.inviteCode;
      const onChat = (m) => { try { let text = [m?.content, m?.message, m?.msg, m?.text].find(v => typeof v === "string"); if (!text) return; text = text.trim().replace(/^！/, "!"); const mm = /^!([1-4])$/.exec(text); if (!mm || !r.gv || r.game?.phase !== "run") return; let prof = m?.profile; if (typeof prof === "string") { try { prof = JSON.parse(prof); } catch { prof = null; } } const id = String(m?.senderChannelId ?? m?.uid ?? prof?.nickname ?? "").slice(0, 64); if (!id || r.gv.chat.size > 5000) return; r.gv.chat.set(id, Number(mm[1]) - 1); } catch {} };
      try {
        const res = await HOOKS.linkChat({ platform, key, accessToken: (platform === "soop" || platform === "twitch") ? null : String(pl.accessToken), soopUrl: (platform === "soop" || platform === "twitch") ? String(pl.url).slice(0, 200) : null, channelId: pl.channelId ? String(pl.channelId) : null, nickname: pl.nickname ? String(pl.nickname).slice(0, 30) : null, hostUserId: me.id, roomCode: r.inviteCode, contentMode: "trap",
          onDonation: () => {}, onChat, onClose: () => { if (rooms.get(r.id) !== r) return; r.stream.link = { ...r.stream.link, status: "error", error: "연결이 끊겼어요 — 다시 연결해 주세요" }; emitRoom(io, r); } });
        if (rooms.get(r.id) !== r) { try { HOOKS.unlinkChat?.(key); } catch {} return cb({ ok: false, error: "ROOM_CLOSED" }); }
        r.stream.link = { status: res.ok ? "connected" : "error", platform, nickname: String(res.nickname || pl.nickname || "").slice(0, 30) || null, error: res.ok ? null : String(res.error || "연결 실패").slice(0, 120) };
      } catch (e) { r.stream.link = { status: "error", platform, nickname: null, error: String(e.message || e).slice(0, 120) }; }
      emitRoom(io, r); cb({ ok: r.stream.link.status === "connected", link: r.stream.link });
    }));
    socket.on("tf:streamUnlink", guard((pl, cb) => { const r = hostRoom(cb, { allowPlaying: true }); if (!r) return; try { HOOKS.unlinkChat?.("dw_tf_" + r.inviteCode); } catch {} r.stream.link = { status: "off", platform: null, nickname: null, error: null }; emitRoom(io, r); cb({ ok: true }); }));
    // ---------- 맵 공방 ----------
    let pubAt = 0, taAt = 0; const lw = new Map();
    // 이벤트마다 따로 세는 제한 (n번 / ms)
    const lim = (k, n, ms = 1000) => { const t = now(), w = lw.get(k); if (!w || t - w.t > ms) { lw.set(k, { t, n: 1 }); return true; } return ++w.n <= n; };
    socket.on("tf:mapList", guard(async (pl, cb) => { if (!lim("tf:mapList", 6)) return cb({ ok: false, error: "TOO_FAST" }); cb(await STORE.list({ sort: ["hot", "new", "played", "mine"].includes(pl.sort) ? pl.sort : "hot", key: me.id, page: Number(pl.page) | 0 })); }));
    socket.on("tf:mapGet", guard(async (pl, cb) => { if (!lim("tf:mapGet", 8)) return cb({ ok: false, error: "TOO_FAST" }); const code = String(pl.code || "").toUpperCase(); if (!CODE_RE.test(code)) return cb({ ok: false, error: "NOT_FOUND" }); cb(await STORE.get(code, me.id)); }));
    // 공개: 서버가 맵 검사 + 만든 사람의 돌파 기록을 같은 물리로 다시 돌려 도착하는지 확인
    socket.on("tf:mapPublish", guard(async (pl, cb) => { if (!lim("tf:mapPublish", 3)) return cb({ ok: false, error: "TOO_FAST" });
      if (now() - pubAt < 15_000) return cb({ ok: false, error: "TOO_FAST" }); pubAt = now();
      const v = validateDef(pl.def); if (!v.ok) return cb({ ok: false, error: "BAD_MAP", why: v.why, at: v.at });
      const pr = checkProof(proofWorld(v.def, 1), pl.proof); if (!pr.ok) return cb({ ok: false, error: "PROOF" });
      const { name } = await profileOf(supabaseAdmin, me, pl.nickname);
      cb(await STORE.publish({ key: me.id, isGuest: me.isGuest, nick: name, def: v.def, clearMs: Math.round(pr.t * 1000) }));
    }));
    socket.on("tf:mapLike", guard(async (pl, cb) => { if (!lim("tf:mapLike", 4)) return cb({ ok: false, error: "TOO_FAST" }); const code = String(pl.code || "").toUpperCase(); if (!CODE_RE.test(code)) return cb({ ok: false }); cb(await STORE.like(code, me.id, pl.on !== false)); }));
    socket.on("tf:mapReport", guard(async (pl, cb) => { if (!lim("tf:mapReport", 3)) return cb({ ok: false, error: "TOO_FAST" }); const code = String(pl.code || "").toUpperCase(); if (!CODE_RE.test(code)) return cb({ ok: false }); cb(await STORE.report(code, me.id, pl.reason)); }));
    socket.on("tf:mapDelete", guard(async (pl, cb) => { if (!lim("tf:mapDelete", 3)) return cb({ ok: false, error: "TOO_FAST" }); const code = String(pl.code || "").toUpperCase(); if (!CODE_RE.test(code)) return cb({ ok: false }); cb(await STORE.remove(code, me.id)); }));
    // 혼자 해 본 것도 플레이 수 +1 (맵마다 10분에 한 번)
    const played = new Map();
    socket.on("tf:mapPlay", guard((pl, cb) => { if (!lim("tf:mapPlay", 4)) return cb({ ok: false, error: "TOO_FAST" }); const code = String(pl.code || "").toUpperCase(); if (!CODE_RE.test(code)) return cb({ ok: false }); if (now() - (played.get(code) || 0) < 600_000) return cb({ ok: true }); played.set(code, now()); STORE.addPlays(code, 1, 0); cb({ ok: true }); }));
    // ---------- 타임어택 ----------
    socket.on("tf:taCourse", guard(async (pl, cb) => { if (!lim("tf:taCourse", 4)) return cb({ ok: false, error: "TOO_FAST" }); const day = Number(pl.day) | 0; if (!okDay(day)) return cb({ ok: false, error: "OLD_DAY" }); const c = await taCourse(day); if (!c) return cb({ ok: false, error: "BUSY" }); cb({ ok: true, day, mapId: c.mapId, objs: c.objs, par: c.par }); }));
    socket.on("tf:taSubmit", guard(async (pl, cb) => { if (!lim("tf:taSubmit", 3)) return cb({ ok: false, error: "TOO_FAST" });
      if (now() - taAt < 1500) return cb({ ok: false, error: "TOO_FAST" }); taAt = now();
      const day = Number(pl.day) | 0, seed = Number(pl.seed) | 0; if (!okDay(day)) return cb({ ok: false, error: "OLD_DAY" }); if (seed < 0 || seed > 100000) return cb({ ok: false });
      const c = await taCourse(day); if (!c) return cb({ ok: false, error: "BUSY" });
      const W = new World({ map: c.map, objs: c.objs.map(o => ({ ...o })), players: [{ id: "me", idx: 0 }], seed: day + seed, auth: true, opts: {} });
      const pr = checkProof(W, pl.inputs, 90 * 60); if (!pr.ok) return cb({ ok: false, error: "PROOF" });
      const ms = Math.round(pr.t * 1000), { name } = await profileOf(supabaseAdmin, me, pl.nickname);
      const res = await STORE.taRecord({ day, key: me.id, isGuest: me.isGuest, nick: name, ms, tries: Number(pl.tries) | 0 });
      cb({ ...res, ms });
    }));
    socket.on("tf:taTop", guard(async (pl, cb) => { if (!lim("tf:taTop", 4)) return cb({ ok: false, error: "TOO_FAST" }); const day = Number(pl.day) | 0; if (!okDay(day)) return cb({ ok: false, error: "OLD_DAY" }); cb(await STORE.taTop(day, me.id)); }));
    socket.on("tf:kick", guard((pl, cb) => {
      const r = hostRoom(cb, { allowPlaying: true }); if (!r) return;
      const uid = String(pl.uid || ""); if (uid === me.id || (!r.players.has(uid) && !r.spect.has(uid))) return cb({ ok: false, error: "BAD_TARGET" });
      const p = r.players.get(uid) || r.spect.get(uid); if (p.sockId) io.to(p.sockId).emit("tf:kicked", {}); leave(io, r, uid); cb({ ok: true });
    }));
    socket.on("tf:start", guard((pl, cb) => {
      const r = hostRoom(cb); if (!r) return;
      if (r.status === "playing") return cb({ ok: false, error: "GAME_STARTED" });
      for (const u of [...r.order]) { const p = r.players.get(u); if (!p || p.left) removeSeat(r, u); }
      if (r.order.filter(u => r.players.get(u)?.connected).length < 2 && !pl.allowOne) return cb({ ok: false, error: "NEED_2" });
      if (r.opts.mode === "master" && r.order.length < 3) return cb({ ok: false, error: "NEED_3" });
      cb({ ok: true }); startGame(io, r);
    }));
    socket.on("tf:toLobby", guard((pl, cb) => {
      const r = hostRoom(cb); if (!r) return; if (r.status !== "ended") return cb({ ok: false, error: "NOT_ENDED" });
      for (const u of [...r.order]) { const p = r.players.get(u); if (!p || p.left) removeSeat(r, u); }
      r.status = "lobby"; r.result = null; r.game = null; if (r.endTimer) { clearTimeout(r.endTimer); r.endTimer = null; }
      cb({ ok: true }); emitRoom(io, r);
    }));
    // ---------- 경기 ----------
    const inGame = () => { const r = myRoom(); const p = r?.players.get(me.id); if (!r || !p || p.left || !playing(r) || !r.game) return null; return { r, p, G: r.game }; };
    socket.on("tf:pick", guard((pl, cb) => { const x = inGame(); if (x?.p?.bot) return cb({ ok: false }); if (!x) return cb({ ok: false, error: "NOT_PLAYING" }); const ok = x.G.choose(me.id, Number(pl.i) | 0); cb({ ok }); if (ok) { io.to(chan(x.r.id)).emit("tf:prog", { id: me.id, k: "pick" }); if (x.G.phase !== x.r.lastPhase) { x.r.lastPhase = x.G.phase; emitGame(io, x.r); } else socket.emit("tf:g", gameState(x.r, me.id)); } }));
    socket.on("tf:place", guard((pl, cb) => {
      const x = inGame(); if (!x) return cb({ ok: false, error: "NOT_PLAYING" });
      const res = x.G.place(me.id, Number(pl.x), Number(pl.y), Number(pl.r) | 0, pl.f ? 1 : 0, pl.x2 == null ? undefined : Number(pl.x2), pl.y2 == null ? undefined : Number(pl.y2));
      cb(res); if (!res.ok) return;
      const P = x.G.P.get(me.id), done = res.next ? P.last : P.placed; io.to(chan(x.r.id)).emit("tf:placed", { id: me.id, next: !!res.next, o: done && done.type ? (done.gone ? { type: done.type, x: done.x, y: done.y, gone: done.gone } : pubObj(done)) : null });
      if (res.next) socket.emit("tf:g", gameState(x.r, me.id)); // 트랩 마스터: 다음 설치물
      if (x.G.phase !== x.r.lastPhase) { x.r.lastPhase = x.G.phase; emitGame(io, x.r); }
    }, { rate: 12 }));
    // 설치 중인 커서 (남에게 실시간 표시) — 초당 8번까지만 전달
    socket.on("tf:cur", (d) => { const x = inGame(); if (!x || x.G.phase !== "place" || !d || typeof d !== "object") return; const p = x.p, t = now(); if (t - p.curWin > 1000) { p.curWin = t; p.curN = 0; } if (++p.curN > TF.cursorHz) return; const cx = Number(d.x) | 0, cy = Number(d.y) | 0, cr = Number(d.r) & 3; if (cx < -5 || cy < -5 || cx > 400 || cy > 200) return; socket.to(chan(x.r.id)).volatile.emit("tf:cur", { id: me.id, x: cx, y: cy, r: cr }); });
    // 입력: [[번호, 비트], ...] 최근 몇 개를 겹쳐 보냄 → 처음 보는 번호만 줄에 넣음
    socket.on("tf:in", (d) => {
      const x = inGame(); if (!x || x.G.phase !== "run" || !Array.isArray(d)) return;
      const p = x.p, t = now(); if (t - p.inWin > 1000) { p.inWin = t; p.inN = 0; } if (++p.inN > TF.inRate) return;
      for (const it of d.slice(-12)) { if (!Array.isArray(it)) continue; const s = Number(it[0]) | 0, b = Number(it[1]) & 31; if (s <= p.lastSeq || s > p.lastSeq + 120) { if (s > p.lastSeq + 120) p.lastSeq = s; continue; } p.lastSeq = s; p.q.push([s, b]); }
    });
    socket.on("tf:sync", guard((pl, cb) => { const r = myRoom(); if (!r) return cb({ ok: false, error: "NOT_IN_ROOM" }); cb({ ok: true, room: pubRoom(r, me.id) }); sendCatchup(r, socket, me.id); }));
    socket.on("tf:emote", guard((pl, cb) => { if (!lim("tf:emote", 1, 900)) return cb({ ok: false, error: "TOO_FAST" }); const r = myRoom(), p = r?.players.get(me.id); if (!p) return cb({ ok: false }); const e = Number(pl.e) | 0; if (e < 0 || e > 11) return cb({ ok: false }); io.to(chan(r.id)).emit("tf:emote", { id: me.id, e }); cb({ ok: true }); }, { rate: 4 }));
    socket.on("tf:leaveRoom", guard((pl, cb) => { const r = myRoom(); if (r) leave(io, r, me.id); cb({ ok: true }); }));
    socket.on("disconnect", () => {
      const r = myRoom(); if (!r) return;
      const rec = r.players.get(me.id) || r.spect.get(me.id); if (!rec || rec.sockId !== socket.id) return;
      rec.connected = false; rec.dcAt = now();
      if (!playing(r)) setTimeout(() => { if (rooms.get(r.id) === r && !rec.connected && !playing(r)) leave(io, r, me.id); }, TF.lobbyDc);
      else if (r.hostUserId === me.id) { const h = humans(r).find(q => q.connected); if (h) { r.hostUserId = h.id; io.to(chan(r.id)).emit("tf:notice", { k: "host", name: h.name }); } }
      emitRoom(io, r); checkEmpty(io, r);
    });
  });
}
addPublicList("trap", () => { const out = []; for (const r of rooms.values()) { if (!r.isPublic || r.status !== "lobby") continue; const n = seated(r).length; if (n >= r.maxPlayers) continue; out.push({ code: r.inviteCode, host: r.players.get(r.hostUserId)?.name || "", n, max: r.maxPlayers, map: r.mapId, mode: r.opts.mode, stream: !!r.stream?.on }); } return out; }, { lobbyOf: (uid) => { for (const r of rooms.values()) if (r.hostUserId === uid && r.status === "lobby") return r; return null; } });
export const _tfTest = { rooms, invites, userRoom, TF };
