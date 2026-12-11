// =========================
// 2027 신년 운세 — 친구 대결 2~8명 (2026-12-11)  이벤트 'fo:grp:*'
// · 방 코드로 모여서 같은 미니게임 5개를 동시에 → 점수가 오면 모두에게 진행 상황 → 다 끝나면 결과
// · 서버 메모리만 (DB 없음). 운세 계산은 화면이 함 (방 씨앗 + 사람 id → 모두 같은 운세)
// =========================
import { addPublicList } from "./public-rooms.js";
const MAX = 8, GAMES = 5, ROOM_TTL = 40 * 60_000, PLAY_LIMIT = 6 * 60_000;
const rooms = new Map();
const now = () => Date.now();
const cleanName = (v) => String(v ?? "").replace(/[\u0000-\u001f​-‏‪-‮<>]/g, "").trim().slice(0, 12);
function code() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; for (;;) { let c = ""; for (let i = 0; i < 5; i++) c += A[Math.floor(Math.random() * A.length)]; if (!rooms.has(c)) return c; } }
function pub(r) {
  return { code: r.code, host: r.host, state: r.state, seed: r.seed, at: r.at, limit: PLAY_LIMIT,
    players: r.players.map(p => ({ id: p.id, name: p.name, year: p.year, scores: p.scores, done: p.scores.length >= GAMES, on: p.on })) };
}
export function registerFortuneGroup(io) {
  const emit = (r) => { r.touched = now(); io.to("fog:" + r.code).emit("fo:grp:state", pub(r)); };
  const finishIfDone = (r) => {
    if (r.state !== "play") return;
    const live = r.players.filter(p => p.on);
    if ((live.length && live.every(p => p.scores.length >= GAMES)) || now() - r.at > PLAY_LIMIT) { r.state = "done"; }
  };
  // 오래된 방 치우기 · 시간 초과 끝내기
  const sweep = setInterval(() => { const t = now(); for (const r of rooms.values()) { if (t - r.touched > ROOM_TTL || !r.players.some(p => p.on)) { if (t - r.touched > 60_000) rooms.delete(r.code); continue; } if (r.state === "play" && t - r.at > PLAY_LIMIT) { r.state = "done"; emit(r); } } }, 15_000);
  sweep.unref?.();
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const uid = String(me.id).slice(0, 80);
    let cur = null; // 지금 들어가 있는 방 코드
    const leave = (hard) => {
      const r = cur && rooms.get(cur); cur = null; if (!r) return;
      socket.leave("fog:" + r.code);
      const p = r.players.find(x => x.id === uid); if (!p) return;
      if (r.state === "lobby" || hard && r.state !== "play") r.players = r.players.filter(x => x.id !== uid); else p.on = false;
      if (r.host === uid) { const n = r.players.find(x => x.on); if (n) r.host = n.id; }
      finishIfDone(r); emit(r);
    };
    const enter = (r, name, year) => {
      if (cur && cur !== r.code) leave(true);
      let p = r.players.find(x => x.id === uid);
      if (!p) { p = { id: uid, name, year, scores: [], on: true }; r.players.push(p); }
      else { p.on = true; if (r.state === "lobby") { p.name = name; p.year = year; } }
      cur = r.code; socket.join("fog:" + r.code); emit(r);
    };
    const ok = (cb) => (typeof cb === "function" ? cb : () => {});
    socket.on("fo:grp:create", (pl, cb) => {
      cb = ok(cb); const name = cleanName(pl?.name); if (!name) return cb({ ok: false, error: "NAME" });
      const year = Number(pl?.year) | 0;
      const r = { code: code(), host: uid, state: "lobby", seed: (Math.random() * 0xffffffff) >>> 0, players: [], at: 0, touched: now() };
      rooms.set(r.code, r); enter(r, name, year >= 1900 && year <= 2030 ? year : 0); cb({ ok: true, room: pub(r), me: uid });
    });
    socket.on("fo:grp:join", (pl, cb) => {
      cb = ok(cb); const r = rooms.get(String(pl?.code || "").toUpperCase().slice(0, 8)); if (!r) return cb({ ok: false, error: "NO_ROOM" });
      const name = cleanName(pl?.name); if (!name) return cb({ ok: false, error: "NAME" });
      const known = r.players.some(x => x.id === uid);
      if (!known && r.state !== "lobby") return cb({ ok: false, error: "STARTED" });
      if (!known && r.players.length >= MAX) return cb({ ok: false, error: "FULL" });
      const year = Number(pl?.year) | 0;
      enter(r, name, year >= 1900 && year <= 2030 ? year : 0); cb({ ok: true, room: pub(r), me: uid });
    });
    socket.on("fo:grp:start", (pl, cb) => {
      cb = ok(cb); const r = cur && rooms.get(cur); if (!r) return cb({ ok: false, error: "NO_ROOM" });
      if (r.host !== uid) return cb({ ok: false, error: "NOT_HOST" }); if (r.state !== "lobby") return cb({ ok: false, error: "STARTED" });
      if (r.players.filter(p => p.on).length < 2) return cb({ ok: false, error: "FEW" });
      r.state = "play"; r.at = now(); r.players = r.players.filter(p => p.on); emit(r); cb({ ok: true });
    });
    socket.on("fo:grp:score", (pl, cb) => {
      cb = ok(cb); const r = cur && rooms.get(cur); if (!r || r.state !== "play") return cb({ ok: false });
      const p = r.players.find(x => x.id === uid); const i = Number(pl?.i), v = Number(pl?.score);
      if (!p || !Number.isInteger(i) || i !== p.scores.length || i >= GAMES || !Number.isFinite(v)) return cb({ ok: false });
      p.scores.push(Math.max(0, Math.min(100, Math.round(v)))); finishIfDone(r); emit(r); cb({ ok: true });
    });
    socket.on("fo:grp:leave", (pl, cb) => { leave(true); ok(cb)({ ok: true }); });
    socket.on("fo:grp:again", (pl, cb) => { // 같은 사람들끼리 한 판 더 (방장)
      cb = ok(cb); const r = cur && rooms.get(cur); if (!r || r.host !== uid || r.state !== "done") return cb({ ok: false });
      r.state = "lobby"; r.seed = (Math.random() * 0xffffffff) >>> 0; r.players = r.players.filter(p => p.on); r.players.forEach(p => { p.scores = []; }); emit(r); cb({ ok: true });
    });
    socket.on("disconnect", () => leave(false));
  });
}
// 공개방 (게임천국 "지금 열린 공개 방") — 방장이 🌐 버튼으로 켠 대기 방만
addPublicList("fortune", () => { const out = []; for (const r of rooms.values()) { if (!r.isPublic || r.state !== "lobby") continue; const on = r.players.filter(p => p.on !== false); if (on.length >= MAX) continue; out.push({ code: r.code, host: r.players.find(p => p.id === r.host)?.name || "", n: on.length, max: MAX }); } return out; },
  { lobbyOf: (uid) => { const id = String(uid).slice(0, 80); for (const r of rooms.values()) if (r.state === "lobby" && r.host === id) return r; return null; } });
