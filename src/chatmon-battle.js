// =========================
// 채팅 몬스터 습격 — 친구 대결 (2026-12-05)  이벤트 prefix 'cmb:*'
// · 2~50명, 방 코드로 모임. 방장이 시작하면 모두 같은 씨앗으로 각자 자기 성을 지킴 (판정은 화면, cm-core.js battle 모드)
// · 타자로 쓰러뜨린 몬스터 → 서버가 살아 있는 다른 사람 하나를 골라 그 단어를 "공격 몬스터"로 보냄 (보스 3개, 콤보 10마다 2개 더)
// · 성이 무너지면 탈락 → 마지막 1명이 우승. 순위 = 늦게 탈락할수록 위 (같으면 점수). 랭킹·DB 없음 (친구끼리 놀이)
// · 판 중 끊김: 12초 안에 돌아오면 그대로(같은 화면이 다시 붙을 때), 새로고침하면 판이 없어져 탈락
// =========================
import { cleanWord, LANGS } from "./cm-core.js";
import { addPublicList } from "./public-rooms.js";
import { typedNick } from "./nick-pref.js";

const rooms = new Map(), invites = new Map(), userRoom = new Map();
export const CMB = { maxPlayers: 50, minStart: 2, lobbyDc: 15_000, playDc: 12_000, emptyTtl: 60_000, countdown: 3_500, boardMs: 1_000, maxGameMs: 25 * 60_000, sendPerSec: 8, sendBurst: 16 };
const DIFFS = ["easy", "normal", "hard"];
const now = () => Date.now();
const chan = (id) => `cmb:${id}`;
const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };
const cleanNick = (s, d) => str(s).replace(/[\u0000-\u001f​-‏‪-‮⁠-⁯﻿<>]/g, "").trim().slice(0, 12) || d;
function genCode() { for (let i = 0; i < 50; i++) { const c = String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); if (!invites.has(c)) return c; } return String(Math.floor(Math.random() * 1e7)).padStart(7, "0"); }

const seats = (r) => r.order.map(u => r.players.get(u)).filter(Boolean);
const inGame = (r) => seats(r).filter(p => p.inGame);
const aliveOf = (r) => inGame(r).filter(p => p.alive);

function pubRoom(r, viewer) {
  return {
    code: r.code, hostId: r.hostId, me: viewer, status: r.status, round: r.round, opts: { lang: r.lang, diff: r.diff, max: r.max },
    players: seats(r).map(p => ({ id: p.id, name: p.name, conn: p.connected, inGame: p.inGame, alive: p.alive })),
    alive: aliveOf(r).length, total: inGame(r).length, result: r.result, serverNow: now(),
  };
}
function emitRoom(io, r) { for (const p of seats(r)) if (p.sockId) io.to(p.sockId).emit("cmb:room", pubRoom(r, p.id)); }
function board(r) {
  return inGame(r).map(p => ({ id: p.id, name: p.name, hp: p.hp, maxHp: p.maxHp, score: p.score, wave: p.wave, kills: p.kills, sent: p.sent, got: p.got, alive: p.alive, place: p.place || 0, conn: p.connected }))
    .sort((a, b) => (b.alive - a.alive) || (a.alive ? b.score - a.score : a.place - b.place));
}
function sendBoard(io, r) { const list = board(r); io.to(chan(r.id)).emit("cmb:board", { round: r.round, alive: list.filter(x => x.alive).length, total: list.length, list }); }

function delRoom(io, r) {
  if (r.emptyTimer) clearTimeout(r.emptyTimer);
  rooms.delete(r.id); invites.delete(r.code); r.status = "deleted";
  for (const u of r.order) if (userRoom.get(u) === r.id) userRoom.delete(u);
  io.to(chan(r.id)).emit("cmb:closed", {}); io.in(chan(r.id)).socketsLeave(chan(r.id));
}
function checkEmpty(io, r) {
  const any = seats(r).some(p => p.connected);
  if (any) { if (r.emptyTimer) { clearTimeout(r.emptyTimer); r.emptyTimer = null; } return; }
  if (r.emptyTimer) return;
  r.emptyTimer = setTimeout(() => { r.emptyTimer = null; if (rooms.get(r.id) === r && !seats(r).some(p => p.connected)) delRoom(io, r); }, CMB.emptyTtl);
}
function pickHost(r) { const h = seats(r).find(p => p.connected) || seats(r)[0]; if (h) r.hostId = h.id; }

/** 탈락 처리 — 지금 살아 있는 수 + 1 등 */
function knockOut(io, r, p, why) {
  if (r.status !== "playing" || !p.inGame || !p.alive) return;
  p.alive = false; p.place = aliveOf(r).length + 1; p.outAt = now(); p.why = why;
  io.to(chan(r.id)).emit("cmb:out", { id: p.id, name: p.name, place: p.place, why });
  checkEnd(io, r);
}
function checkEnd(io, r) {
  if (r.status !== "playing") return;
  const al = aliveOf(r), tot = inGame(r).length;
  if (al.length === 0 || (tot >= 2 && al.length <= 1) || now() - r.startsAt > CMB.maxGameMs) finish(io, r);
}
function finish(io, r) {
  if (r.status !== "playing") return;
  // 시간 다 돼서 끝나면 살아 있는 사람끼리 점수순
  const al = aliveOf(r).sort((a, b) => b.score - a.score); al.forEach((p, i) => { p.place = i + 1; p.alive = false; p.won = i === 0; });
  r.status = "lobby"; r.endedAt = now();
  r.result = inGame(r).map(p => ({ id: p.id, name: p.name, place: p.place, score: p.score, wave: p.wave, kills: p.kills, sent: p.sent, got: p.got })).sort((a, b) => a.place - b.place || b.score - a.score);
  for (const p of seats(r)) { p.inGame = false; p.alive = false; }
  io.to(chan(r.id)).emit("cmb:end", { round: r.round, result: r.result });
  // 판 중에 나간 사람 자리 정리
  for (const p of seats(r)) if (p.left || !p.connected) { r.players.delete(p.id); r.order = r.order.filter(u => u !== p.id); if (userRoom.get(p.id) === r.id) userRoom.delete(p.id); }
  if (!r.order.length) return delRoom(io, r);
  if (!r.players.has(r.hostId)) pickHost(r);
  emitRoom(io, r);
}
function leave(io, r, uid) {
  const p = r.players.get(uid); if (!p) return;
  if (p.sockId) io.sockets.sockets.get(p.sockId)?.leave(chan(r.id));
  if (userRoom.get(uid) === r.id) userRoom.delete(uid);
  if (r.status === "playing" && p.inGame) { p.left = true; p.connected = false; p.sockId = null; knockOut(io, r, p, "left"); if (r.status === "playing") { if (r.hostId === uid) pickHost(r); emitRoom(io, r); } return; }
  r.players.delete(uid); r.order = r.order.filter(u => u !== uid);
  if (!r.order.length) return delRoom(io, r);
  if (r.hostId === uid) pickHost(r);
  io.to(chan(r.id)).emit("cmb:notice", { k: "left", name: p.name });
  emitRoom(io, r); checkEmpty(io, r);
}

let ticker = null;
function ensureTicker(io) {
  if (ticker) return;
  ticker = setInterval(() => {
    for (const r of rooms.values()) {
      if (r.status !== "playing") continue;
      const t = now();
      for (const p of inGame(r)) if (p.alive && !p.connected && p.dcAt && t - p.dcAt > CMB.playDc) knockOut(io, r, p, "dc");
      if (r.status === "playing") { checkEnd(io, r); if (r.status === "playing") sendBoard(io, r); }
    }
  }, CMB.boardMs);
  ticker.unref?.();
}

async function nameOf(supa, me, nick) {
  let name = nick;
  if (!me.isGuest && supa && !typedNick(nick)) { try { const { data } = await supa.from("profiles").select("nickname").eq("id", me.id).single(); if (data?.nickname) name = data.nickname; } catch {} }
  let n = cleanNick(name, "");
  if (!n) { let h = 0; for (const ch of String(me.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; n = (me.isGuest ? "게스트" : "플레이어") + String(h % 1000).padStart(3, "0"); }
  return n;
}
const newSeat = (id, name, sockId) => ({ id, name, sockId, connected: true, dcAt: 0, inGame: false, alive: false, place: 0, hp: 0, maxHp: 0, score: 0, wave: 1, kills: 0, sent: 0, got: 0, bucket: CMB.sendBurst, bucketAt: now() });

export function registerChatMonBattle(io, supa) {
  ensureTicker(io);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const myRoom = () => { const id = userRoom.get(me.id); const r = id ? rooms.get(id) : null; return r && r.players.has(me.id) ? r : null; };
    const on = (ev, fn) => socket.on(ev, (pl, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      const fail = (e) => { console.error("[cmb]", ev, e?.message || e); try { reply({ ok: false, error: "INTERNAL" }); } catch {} };
      try { const x = fn(pl && typeof pl === "object" ? pl : {}, reply); if (x?.catch) x.catch(fail); } catch (e) { fail(e); }
    });
    const attach = (r, p) => {
      if (p.sockId && p.sockId !== socket.id) { const old = io.sockets.sockets.get(p.sockId); if (old) { old.emit("cmb:replaced", {}); old.leave(chan(r.id)); } }
      p.sockId = socket.id; p.connected = true; p.dcAt = 0; socket.join(chan(r.id)); userRoom.set(me.id, r.id); checkEmpty(io, r);
    };
    const opts = (r, pl) => {
      if (LANGS.includes(pl.lang)) r.lang = pl.lang;
      if (DIFFS.includes(pl.diff)) r.diff = pl.diff;
      const mx = num(pl.max, CMB.maxPlayers); if (mx >= 2) r.max = Math.max(mx, Math.min(r.order.length, CMB.maxPlayers));
    };

    on("cmb:create", async (pl, cb) => {
      const old = myRoom(); if (old) leave(io, old, me.id);
      const name = await nameOf(supa, me, str(pl.nick));
      const id = `cmb_${now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const r = { id, code: genCode(), hostId: me.id, status: "lobby", round: 0, lang: "ko", diff: "normal", max: 50, players: new Map(), order: [], result: null, createdAt: now() };
      opts(r, pl);
      rooms.set(id, r); invites.set(r.code, id);
      const p = newSeat(me.id, name, socket.id); r.players.set(me.id, p); r.order.push(me.id); attach(r, p);
      cb({ ok: true, code: r.code, me: me.id }); emitRoom(io, r);
    });

    on("cmb:join", async (pl, cb) => {
      const r = rooms.get(invites.get(str(pl.code).trim()));
      if (!r) return cb({ ok: false, error: "ROOM_NOT_FOUND" });
      const seat = r.players.get(me.id);
      if (seat && !seat.left) {
        attach(r, seat);
        // 판 중에 다시 붙음: 같은 화면(판을 아직 갖고 있음)이면 그대로, 아니면(새로고침) 탈락
        if (r.status === "playing" && seat.inGame && seat.alive && !(pl.resume === true && num(pl.round, 1e9) === r.round)) knockOut(io, r, seat, "reload");
        cb({ ok: true, code: r.code, me: me.id, rejoined: true });
        emitRoom(io, r); if (r.status === "playing") sendBoard(io, r);
        return;
      }
      if (r.order.length >= r.max) return cb({ ok: false, error: "ROOM_FULL" });
      const old = myRoom(); if (old && old !== r) leave(io, old, me.id);
      const name = await nameOf(supa, me, str(pl.nick));
      if (rooms.get(r.id) !== r) return cb({ ok: false, error: "ROOM_NOT_FOUND" });
      if (r.players.has(me.id)) { const q = r.players.get(me.id); q.left = false; attach(r, q); emitRoom(io, r); return cb({ ok: true, code: r.code, me: me.id, watching: r.status === "playing" }); } // 판 중에 나갔다 다시 옴 → 다음 판부터
      if (r.order.length >= r.max) return cb({ ok: false, error: "ROOM_FULL" });
      const p = newSeat(me.id, name, socket.id); r.players.set(me.id, p); r.order.push(me.id); attach(r, p);
      cb({ ok: true, code: r.code, me: me.id, watching: r.status === "playing" });
      io.to(chan(r.id)).emit("cmb:notice", { k: "join", name });
      emitRoom(io, r); if (r.status === "playing") sendBoard(io, r);
    });

    on("cmb:leave", (pl, cb) => { const r = myRoom(); if (r) leave(io, r, me.id); cb({ ok: true }); });

    on("cmb:set", (pl, cb) => {
      const r = myRoom(); if (!r) return cb({ ok: false, error: "NOT_IN_ROOM" });
      if (r.hostId !== me.id) return cb({ ok: false, error: "NOT_HOST" });
      if (r.status !== "lobby") return cb({ ok: false, error: "GAME_STARTED" });
      opts(r, pl); cb({ ok: true }); emitRoom(io, r);
    });

    on("cmb:start", (pl, cb) => {
      const r = myRoom(); if (!r) return cb({ ok: false, error: "NOT_IN_ROOM" });
      if (r.hostId !== me.id) return cb({ ok: false, error: "NOT_HOST" });
      if (r.status !== "lobby") return cb({ ok: false, error: "GAME_STARTED" });
      const ready = seats(r).filter(p => p.connected);
      if (ready.length < CMB.minStart) return cb({ ok: false, error: "NEED_2" });
      r.status = "playing"; r.round++; r.seed = (Math.random() * 0xffffffff) >>> 0; r.startsAt = now() + CMB.countdown; r.result = null;
      const maxHp = { easy: 12, normal: 8, hard: 5 }[r.diff];
      for (const p of seats(r)) {
        const go = p.connected; Object.assign(p, { inGame: go, alive: go, place: 0, hp: maxHp, maxHp, score: 0, wave: 1, kills: 0, sent: 0, got: 0, won: false });
      }
      cb({ ok: true });
      const go = { round: r.round, seed: r.seed, opts: { mode: "battle", lang: r.lang, diff: r.diff }, startsAt: r.startsAt, serverNow: now(), total: inGame(r).length };
      for (const p of inGame(r)) io.to(p.sockId).emit("cmb:go", go);
      emitRoom(io, r); sendBoard(io, r);
    });

    // 내 판 상태 (1초에 한 번쯤)
    on("cmb:st", (pl) => {
      const r = myRoom(); const p = r?.players.get(me.id); if (!p || r.status !== "playing" || !p.inGame || !p.alive || num(pl.round, 1e9) !== r.round) return;
      p.hp = num(pl.hp, 99); p.maxHp = Math.max(p.hp, num(pl.maxHp, 99)); p.score = num(pl.score, 1e9); p.wave = Math.max(1, num(pl.wave, 9999)); p.kills = num(pl.kills, 1e6);
    });

    // 공격 보내기: words = 내가 쓰러뜨린 단어들 (빈 글자면 상대 쪽에서 봇 단어로)
    on("cmb:send", (pl, cb) => {
      const r = myRoom(); const p = r?.players.get(me.id);
      if (!p || r.status !== "playing" || !p.inGame || !p.alive || num(pl.round, 1e9) !== r.round) return cb({ ok: false });
      const t = now(); p.bucket = Math.min(CMB.sendBurst, p.bucket + (t - p.bucketAt) / 1000 * CMB.sendPerSec); p.bucketAt = t;
      const words = Array.isArray(pl.words) ? pl.words.slice(0, 12) : [];
      const others = aliveOf(r).filter(o => o !== p); if (!others.length) return cb({ ok: true, to: [] });
      const per = new Map();
      for (const raw of words) {
        if (p.bucket < 1) break; p.bucket--;
        const w = cleanWord(str(raw), false, r.lang) || "";
        const o = others[Math.floor(Math.random() * others.length)];
        if (!per.has(o)) per.set(o, []); per.get(o).push(w);
        p.sent++; o.got++;
      }
      for (const [o, list] of per) if (o.sockId) io.to(o.sockId).emit("cmb:atk", { round: r.round, from: p.name, fromId: p.id, words: list });
      cb({ ok: true, to: [...per.entries()].map(([o, l]) => ({ name: o.name, n: l.length })) });
    });

    on("cmb:dead", (pl, cb) => {
      const r = myRoom(); const p = r?.players.get(me.id);
      if (!p || r.status !== "playing" || num(pl.round, 1e9) !== r.round) return cb({ ok: false });
      p.score = num(pl.score, 1e9); p.wave = Math.max(1, num(pl.wave, 9999)); p.kills = num(pl.kills, 1e6); p.hp = 0;
      knockOut(io, r, p, str(pl.why) === "giveup" ? "giveup" : "castle");
      cb({ ok: true, place: p.place }); if (r.status === "playing") sendBoard(io, r);
    });

    socket.on("disconnect", () => {
      const r = myRoom(); if (!r) return; const p = r.players.get(me.id);
      if (!p || p.sockId !== socket.id) return;
      p.connected = false; p.dcAt = now();
      if (r.status === "lobby") setTimeout(() => { if (rooms.get(r.id) !== r || r.status !== "lobby") return; const q = r.players.get(me.id); if (q && !q.connected && q.dcAt && now() - q.dcAt >= CMB.lobbyDc - 50) leave(io, r, me.id); }, CMB.lobbyDc);
      else if (r.hostId === me.id) pickHost(r);
      checkEmpty(io, r); emitRoom(io, r);
    });
  });
}
export const _cmbTest = { rooms, invites, userRoom, CMB };
// 공개방 (게임천국 "지금 열린 공개 방") — 방장이 🌐 버튼으로 켠 대기 방만
addPublicList("chatmon", () => { const out = []; for (const r of rooms.values()) { if (!r.isPublic || r.status !== "lobby") continue; const n = r.players.size; if (n >= r.max) continue; out.push({ code: r.code, host: r.players.get(r.hostId)?.name || "", n, max: r.max }); } return out; },
  { lobbyOf: (uid) => { for (const r of rooms.values()) if (r.status === "lobby" && r.hostId === uid) return r; return null; } });
