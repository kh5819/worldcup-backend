import { AppleVerifier, applyMoves, claimOk, paced } from "./score-verify.js";
import { createFlight } from "./create-flight.js";
import { addPublicRooms } from "./public-rooms.js";
// =========================
// 사과게임 (DUO Apple / Fruit Box) — 멀티 2분 점수 대결 서버
// 핵심: 모든 플레이어 같은 격자 (서버가 seed 1개 broadcast)
//       서버는 점수/사과제거상태 sync만, 사과 합 판정 로직은 클라가 결정
//       2분 타이머 만료 시 게임 종료, 점수 1위 우승
//       랭킹 등록 X (솔로 전용)
// 이벤트 prefix: 'apple:*', socket room name: `apple:${roomId}`
// =========================

const appleRooms = new Map();
const appleInvites = new Map();
const appleUserRoom = new Map();

const ALLOWED_MAX_PLAYERS = [2, 4, 6, 8, 12, 16, 20, 30, 40, 50];
// 대규모 방(9명 이상): 점수·미니보드를 전원에게 그대로 전달하지 않고(인원² 증가),
// 서버가 1초마다 순위표 1장 + 상위 3명 미니보드만 뿌림. 각자 고른 1명(관전)은 그 사람에게만.
const BIG_ROOM_MIN = 9;
const BOARD_TICK_MS = 1000;
const BIG_SNAP_TOP = 3;
const isBig = (room) => (room?.maxPlayers || 0) >= BIG_ROOM_MIN;
const ALLOWED_TIME_LIMIT_SEC = [60, 120, 180]; // 1분/2분/3분
const EMPTY_ROOM_TTL_MS = 30_000;
const PROGRESS_THROTTLE_MS = 600; // 진척 emit 최소 간격
const SNAPSHOT_THROTTLE_MS = 1500; // 보드 스냅샷 (관전용 미니보드)
const MAX_NICK_LEN = 14;
const COLS = 17;
const ROWS = 10;
// 증강 모드(2026-11-16): 판정·증강은 각자 브라우저(혼자 하기와 같음). 고르는 동안·시간 정지 중엔 그 사람 시계만 멈추고
// 추가 시간(+40초까지)도 있어 사람마다 끝나는 때가 다름 → 각자 시간이 끝나면 giveUp(timeUp)으로 알리고, 모두 끝나면 결과.
// 끊긴 사람 때문에 무한정 기다리지 않게 최대 시간 = 제한 + 40초(추가) + 60초(고르기 5번) + 15초(여유)
const AUG_EXTRA_SEC = 40 + 60 + 15;
const scoreCap = (room) => (room.aug ? 99999 : 9999);
const cleanAugs = (v) => (Array.isArray(v) ? v.slice(0, 6).map((x) => String(x).slice(0, 24)) : null);
function checkAllDone(io, room) {
  if (!room.aug || room.status !== "playing") return;
  const still = [...room.players.values()].some((p) => p.status === "playing" && p.connected);
  if (!still) finishGame(io, room, "ALL_DONE");
}

// ===== util =====
function genInviteCode() {
  for (let i = 0; i < 50; i++) {
    const c = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
    if (!appleInvites.has(c)) return c;
  }
  return String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0");
}
function socketRoomName(roomId) { return `apple:${roomId}`; }
function clearEmptyRoomTimer(room) {
  if (room?.emptyRoomTimer) { clearTimeout(room.emptyRoomTimer); room.emptyRoomTimer = null; }
}
function clearGameTimer(room) {
  if (room?.finalTimer) { clearTimeout(room.finalTimer); room.finalTimer = null; }
  if (room?.gameTimer) { clearTimeout(room.gameTimer); room.gameTimer = null; }
  if (room?.boardTimer) { clearInterval(room.boardTimer); room.boardTimer = null; }
}
const payload_ok = (v) => !!v && typeof v === "object";
// 화면이 보낸 점수: 증강 모드(와 옛 화면)만. 지난 시간에 비해 나올 수 없는 점수는 깎음
function takeClaim(room, p, payload) {
  p.score = Math.max(0, Math.min(scoreCap(room), paced(room.aug ? "appleAug" : "apple", payload?.score, room.startedAt, p.score)));
  p.applesCleared = Math.max(0, Math.min(170, safeNumber(payload?.applesCleared, p.applesCleared)));
  p.combo = Math.max(1, Math.min(50, safeNumber(payload?.combo, p.combo)));
  p.maxCombo = Math.max(p.maxCombo, Math.min(50, safeNumber(payload?.maxCombo, p.maxCombo)));
  if (room.aug) { const a = cleanAugs(payload?.augs); if (a) p.augs = a; }
}
function safeNumber(v, dflt = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
}
function genSeed() {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

// ===== state shapes =====
function newPlayerState(name, isGuest, avatarUrl, socketId) {
  return {
    name: String(name || "익명").slice(0, MAX_NICK_LEN),
    isGuest: !!isGuest,
    avatar_url: avatarUrl || null,
    joinedAt: Date.now(),
    connected: true,
    socketId,
    // 진척
    score: 0,
    applesCleared: 0,
    combo: 1,
    maxCombo: 1,
    removedMask: [],   // boolean[170] — true=제거됨 (관전 미니보드용)
    augs: [],          // 증강 모드: 고른 증강 id (결과 표시용)
    // 결과
    status: "playing",        // playing | finished | left
    finishedAt: 0,
    lastActionMs: 0,
    lastProgressEmit: 0,
    lastSnapshotEmit: 0,
    // 대규모 방 전용
    snapVer: 0,          // 미니보드가 바뀔 때마다 +1
    watch: null,         // 내가 관전 중인 사람
    watchSentVer: -1,    // 관전 대상 미니보드를 마지막으로 보낸 버전
  };
}

function publicPlayer(userId, p, lite = false) {
  if (!p) return null;
  if (lite) return {
    playerId: userId, nickname: p.name, isGuest: p.isGuest, avatar_url: p.avatar_url || null,
    connected: p.connected, score: p.score, applesCleared: p.applesCleared, combo: p.combo,
    maxCombo: p.maxCombo, status: p.status, finishedAt: p.finishedAt, lastActionMs: p.lastActionMs, augs: p.augs || [],
  };
  return {
    playerId: userId,
    nickname: p.name,
    isGuest: p.isGuest,
    avatar_url: p.avatar_url || null,
    connected: p.connected,
    score: p.score,
    applesCleared: p.applesCleared,
    combo: p.combo,
    maxCombo: p.maxCombo,
    removedMask: p.removedMask || [],
    status: p.status,
    finishedAt: p.finishedAt,
    lastActionMs: p.lastActionMs,
    augs: p.augs || [],
  };
}

function publicRoom(room) {
  return {
    id: room.id,
    inviteCode: room.inviteCode,
    hostUserId: room.hostUserId,
    status: room.status,
    maxPlayers: room.maxPlayers,
    timeLimitSec: room.timeLimitSec || 120,
    aug: !!room.aug,
    seed: room.seed || null,
    startedAt: room.startedAt || null,
    endedAt: room.endedAt || null,
    players: room.playerOrder.map(uid => publicPlayer(uid, room.players.get(uid), isBig(room))),
  };
}

// 대규모 방: 1초마다 순위표 1장 + 상위 3명 미니보드(바뀐 것만) + 각자 관전 대상(바뀐 것만, 그 사람에게만)
function rankedIds(room) {
  return [...room.playerOrder].sort((a, b) => {
    const pa = room.players.get(a), pb = room.players.get(b);
    if ((pb?.score || 0) !== (pa?.score || 0)) return (pb?.score || 0) - (pa?.score || 0);
    return (pb?.applesCleared || 0) - (pa?.applesCleared || 0);
  });
}
function boardTick(io, room) {
  if (room.status !== "playing") return;
  const sr = socketRoomName(room.id);
  const order = rankedIds(room);
  io.to(sr).emit("apple:board", {
    players: order.map(uid => {
      const p = room.players.get(uid);
      return p && { playerId: uid, score: p.score, applesCleared: p.applesCleared, combo: p.combo,
        maxCombo: p.maxCombo, connected: p.connected, status: p.status };
    }).filter(Boolean),
  });
  room.topSent = room.topSent || new Map();
  const top = order.slice(0, BIG_SNAP_TOP);
  for (const uid of top) {
    const p = room.players.get(uid);
    if (!p || room.topSent.get(uid) === p.snapVer) continue;
    room.topSent.set(uid, p.snapVer);
    io.to(sr).emit("apple:peerSnapshot", { playerId: uid, removedMask: p.removedMask });
  }
  for (const [, w] of room.players) {
    if (!w.connected || !w.socketId || !w.watch || top.includes(w.watch)) continue;
    const t = room.players.get(w.watch);
    if (!t || w.watchSentVer === t.snapVer) continue;
    w.watchSentVer = t.snapVer;
    io.to(w.socketId).emit("apple:peerSnapshot", { playerId: w.watch, removedMask: t.removedMask });
  }
}

function broadcastRoomState(io, room) {
  io.to(socketRoomName(room.id)).emit("apple:roomState", publicRoom(room));
}

function deleteRoom(io, room, reason) {
  clearEmptyRoomTimer(room);
  clearGameTimer(room);
  appleRooms.delete(room.id);
  appleInvites.delete(room.inviteCode);
  for (const uid of room.playerOrder) {
    if (appleUserRoom.get(uid) === room.id) appleUserRoom.delete(uid);
  }
  io.to(socketRoomName(room.id)).emit("apple:roomClosed", { reason });
  io.in(socketRoomName(room.id)).socketsLeave(socketRoomName(room.id));
  console.log(`[apple] room ${room.id} deleted: ${reason}`);
}

function maybeScheduleEmptyRoomDelete(io, room) {
  const connected = [...room.players.values()].filter(p => p.connected).length;
  if (connected === 0 && !room.emptyRoomTimer) {
    room.emptyRoomTimer = setTimeout(() => {
      const r = appleRooms.get(room.id);
      if (!r) return;
      const stillEmpty = [...r.players.values()].every(p => !p.connected);
      if (stillEmpty) deleteRoom(io, r, "EMPTY");
    }, EMPTY_ROOM_TTL_MS);
  }
}

function leavePlayer(io, room, userId) {
  if (!room.players.has(userId)) return;
  const wasHost = room.hostUserId === userId;
  const p = room.players.get(userId);
  if (p && room.status === "playing" && p.status === "playing") {
    p.status = "left";
    p.connected = false;
  }
  room.players.delete(userId);
  const idx = room.playerOrder.indexOf(userId);
  if (idx >= 0) room.playerOrder.splice(idx, 1);
  if (appleUserRoom.get(userId) === room.id) appleUserRoom.delete(userId);
  if (wasHost && room.playerOrder.length > 0) room.hostUserId = room.playerOrder[0];
  io.to(socketRoomName(room.id)).emit("apple:peerLeave", { playerId: userId });
  if (room.playerOrder.length === 0) {
    deleteRoom(io, room, "ALL_LEFT");
    return;
  }
  broadcastRoomState(io, room);
  checkAllDone(io, room);
}


// 끝내기 전 마지막 점수 받기 (2026-11-16): 점수는 0.6~0.7초 간격으로만 받아서 끝나는 순간 딴 점수가 결과에서 빠질 수 있었음.
// → 끝날 때 "apple:finalCall" 을 보내 모두 멈추고 마지막 점수를 받은 뒤(최대 0.9초) 결과를 냄
const FINAL_WAIT_MS = 900;
function beginFinish(io, room, reason) {
  if (room.status !== "playing" || room.finalTimer) return;
  room.finalWait = new Set([...room.players.entries()].filter(([, p]) => p.status === "playing" && p.connected).map(([u]) => u));
  if (!room.finalWait.size) return finishGame(io, room, reason);
  room.finalReason = reason;
  io.to(socketRoomName(room.id)).emit("apple:finalCall", {});
  room.finalTimer = setTimeout(() => { room.finalTimer = null; const r = appleRooms.get(room.id); if (r && r.status === "playing") finishGame(io, r, reason); }, FINAL_WAIT_MS);
}
function finishGame(io, room, reason) {
  if (room.status === "ended") return;
  room.status = "ended";
  room.endedAt = Date.now();
  clearGameTimer(room);

  // 미완료 모두 finished 처리
  for (const p of room.players.values()) {
    if (p.status === "playing") p.status = "finished";
  }

  // 순위: score 내림차순 > applesCleared 내림차순 > lastActionMs 오름차순
  const ranking = room.playerOrder.map(uid => {
    const p = room.players.get(uid);
    return p ? { playerId: uid, ...publicPlayer(uid, p, isBig(room)) } : null;
  }).filter(Boolean);

  ranking.sort((a, b) => {
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    if ((b.applesCleared || 0) !== (a.applesCleared || 0)) return (b.applesCleared || 0) - (a.applesCleared || 0);
    return (a.lastActionMs || 0) - (b.lastActionMs || 0);
  });

  io.to(socketRoomName(room.id)).emit("apple:gameEnded", { reason, ranking });
  broadcastRoomState(io, room);
  console.log(`[apple] room ${room.id} game ended: ${reason}`);
}

// =========================
// 등록
// =========================
export function registerAppleMulti(io, supabaseAdmin) {
  io.on("connection", (socket) => {
    const me = socket.user;
    if (!me) return;

    // ----- 방 만들기 -----
    socket.on("apple:createRoom", async (payload, cb) => {
      { const _f = createFlight("apple", me?.id, cb); if (!_f) return; cb = _f; } // 방 중복 생성 막기
      try {
        // (2026-11-12) 게스트도 방 만들기 가능 — 도배는 index.js 소켓 가드가 막음
        if (appleUserRoom.has(me.id)) {
          const old = appleRooms.get(appleUserRoom.get(me.id));
          if (old) leavePlayer(io, old, me.id);
        }
        const maxPlayers = ALLOWED_MAX_PLAYERS.includes(Number(payload?.maxPlayers))
          ? Number(payload.maxPlayers) : 4;
        const requestedTL = Number(payload?.timeLimitSec);
        const timeLimitSec = ALLOWED_TIME_LIMIT_SEC.includes(requestedTL)
          ? requestedTL : 120; // 기본 2분
        const aug = payload?.aug === true;

        const roomId = `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const inviteCode = genInviteCode();
        const room = {
          id: roomId, inviteCode, hostUserId: me.id,
          status: "lobby", maxPlayers, timeLimitSec, aug,
          seed: null,
          createdAt: Date.now(), startedAt: null, endedAt: null,
          players: new Map(), playerOrder: [],
          emptyRoomTimer: null, gameTimer: null,
        };
        appleRooms.set(roomId, room);
        appleInvites.set(inviteCode, roomId);

        let avatar = null, nick = payload?.nickname;
        try {
          const { data } = await supabaseAdmin.from("profiles").select("nickname, avatar_url").eq("id", me.id).single();
          if (data?.avatar_url) avatar = data.avatar_url;
          if (!nick && data?.nickname) nick = data.nickname;
        } catch {}
        room.players.set(me.id, newPlayerState(nick || "방장", false, avatar, socket.id));
        room.playerOrder.push(me.id);
        appleUserRoom.set(me.id, roomId);
        socket.join(socketRoomName(roomId));

        cb?.({ ok: true, roomId, inviteCode, playerId: me.id, room: publicRoom(room) });
        broadcastRoomState(io, room);
        console.log(`[apple] created room ${roomId} by ${me.id} inv=${inviteCode}`);
      } catch (e) {
        console.error("[apple:createRoom]", e);
        cb?.({ ok: false, error: "INTERNAL" });
      }
    });

    // ----- 입장 -----
    socket.on("apple:joinRoom", async (payload, cb) => {
      try {
        const code = String(payload?.inviteCode || "").trim();
        const roomId = appleInvites.get(code);
        const room = roomId ? appleRooms.get(roomId) : null;
        if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
        if (room.status === "ended") return cb?.({ ok: false, error: "GAME_ENDED" });

        if (room.players.has(me.id)) {
          const p = room.players.get(me.id);
          p.connected = true; p.socketId = socket.id;
          socket.join(socketRoomName(roomId));
          appleUserRoom.set(me.id, roomId);
          clearEmptyRoomTimer(room);
          // 증강 게임 도중 새로고침: 화면은 대기실로 돌아가 이어서 못 하므로 지금 점수로 끝남 처리 (남은 사람이 끝나면 바로 결과)
          if (room.aug && room.status === "playing" && p.status === "playing") { p.status = "finished"; p.finishedAt = Date.now(); io.to(socketRoomName(room.id)).emit("apple:peerFinish", { playerId: me.id }); setTimeout(() => checkAllDone(io, room), 0); }
          cb?.({ ok: true, roomId, inviteCode: room.inviteCode, playerId: me.id, room: publicRoom(room), rejoined: true });
          broadcastRoomState(io, room);
          return;
        }
        if (room.status === "playing") return cb?.({ ok: false, error: "GAME_ALREADY_STARTED" });
        if (room.players.size >= room.maxPlayers) return cb?.({ ok: false, error: "ROOM_FULL" });

        let avatar = null, nick = payload?.nickname;
        if (!me.isGuest) {
          try {
            const { data } = await supabaseAdmin.from("profiles").select("nickname, avatar_url").eq("id", me.id).single();
            if (data?.avatar_url) avatar = data.avatar_url;
            if (!nick && data?.nickname) nick = data.nickname;
          } catch {}
        }
        const playerName = nick || (me.isGuest ? "게스트" : "유저");
        if (appleRooms.get(roomId) !== room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" }); if (room.players.has(me.id)) return cb?.({ ok: true, roomId, inviteCode: room.inviteCode, playerId: me.id, room: publicRoom(room), rejoined: true }); if (room.status !== "lobby") return cb?.({ ok: false, error: "GAME_ALREADY_STARTED" }); if (room.players.size >= room.maxPlayers) return cb?.({ ok: false, error: "ROOM_FULL" }); // 프로필 읽는 사이 동시에 들어온 사람 다시 확인
        room.players.set(me.id, newPlayerState(playerName, !!me.isGuest, avatar, socket.id));
        room.playerOrder.push(me.id);
        appleUserRoom.set(me.id, roomId);
        socket.join(socketRoomName(roomId));
        clearEmptyRoomTimer(room);

        cb?.({ ok: true, roomId, inviteCode: room.inviteCode, playerId: me.id, room: publicRoom(room) });
        broadcastRoomState(io, room);
      } catch (e) {
        console.error("[apple:joinRoom]", e);
        cb?.({ ok: false, error: "INTERNAL" });
      }
    });

    // ----- 호스트 옵션 -----
    socket.on("apple:setMaxPlayers", (payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "NOT_HOST" });
      if (room.status !== "lobby") return cb?.({ ok: false, error: "NOT_LOBBY" });
      const n = Number(payload?.maxPlayers);
      if (!ALLOWED_MAX_PLAYERS.includes(n)) return cb?.({ ok: false, error: "INVALID_MAX" });
      if (n < room.players.size) return cb?.({ ok: false, error: "BELOW_CURRENT" });
      room.maxPlayers = n;
      broadcastRoomState(io, room);
      cb?.({ ok: true });
    });

    socket.on("apple:setRoomOptions", (payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "NOT_HOST" });
      if (room.status !== "lobby") return cb?.({ ok: false, error: "NOT_LOBBY" });
      if (payload?.timeLimitSec !== undefined) {
        const t = Number(payload.timeLimitSec);
        if (ALLOWED_TIME_LIMIT_SEC.includes(t)) room.timeLimitSec = t;
      }
      if (typeof payload?.aug === "boolean") room.aug = payload.aug;
      broadcastRoomState(io, room);
      cb?.({ ok: true });
    });

    // ----- 게임 시작 -----
    socket.on("apple:startGame", (_payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "NOT_HOST" });
      if (room.status === "playing") return cb?.({ ok: false, error: "ALREADY_PLAYING" });
      if (room.status === "ended") { clearGameTimer(room); room.endedAt = null; }
      if (room.players.size < 2) return cb?.({ ok: false, error: "NEED_AT_LEAST_2" });

      const seed = genSeed();
      room.seed = seed;
      room.status = "playing";
      room.startedAt = Date.now();

      for (const p of room.players.values()) {
        p.score = 0;
        p.applesCleared = 0;
        p.combo = 1;
        p.maxCombo = 1;
        p.removedMask = [];
        p.augs = [];
        p.vf = null;
        p.status = "playing";
        p.finishedAt = 0;
        p.lastActionMs = Date.now();
        p.lastProgressEmit = 0;
        p.lastSnapshotEmit = 0;
        p.snapVer = 0;
        p.watchSentVer = -1;
      }
      room.topSent = new Map();

      io.to(socketRoomName(room.id)).emit("apple:gameStart", {
        startedAt: room.startedAt,
        timeLimitSec: room.timeLimitSec,
        aug: !!room.aug,
        seed: room.seed,
        cols: COLS,
        rows: ROWS,
        players: room.playerOrder.map(uid => publicPlayer(uid, room.players.get(uid), isBig(room))),
        big: isBig(room),
      });
      broadcastRoomState(io, room);

      clearGameTimer(room);
      if (isBig(room)) room.boardTimer = setInterval(() => boardTick(io, room), BOARD_TICK_MS);
      room.gameTimer = setTimeout(() => {
        const r = appleRooms.get(room.id);
        if (r && r.status === "playing") beginFinish(io, r, "TIME_UP");
      }, (room.timeLimitSec + (room.aug ? AUG_EXTRA_SEC : 0)) * 1000);

      cb?.({ ok: true, startedAt: room.startedAt, seed: room.seed });
    });

    // ----- 점수 업데이트 (throttle) -----
    // payload: { score, applesCleared, combo, maxCombo }
    // ----- 지운 칸 목록 → 서버가 점수 계산 (일반 모드) -----
    socket.on("apple:mv", (payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      const p = room?.players.get(me.id);
      if (!room || room.status !== "playing" || room.aug || !p || p.status !== "playing") return cb?.({});
      applyMoves(p, payload, () => new AppleVerifier(room.seed), room.startedAt, me.id);
      p.lastActionMs = Date.now();
      cb?.({ n: p.vf?.n || 0 });
    });

    socket.on("apple:scoreUpdate", (payload) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room || room.status !== "playing") return;
      const p = room.players.get(me.id);
      if (!p || p.status !== "playing") return;
      const now = Date.now();
      if (now - p.lastProgressEmit < PROGRESS_THROTTLE_MS) return;
      p.lastProgressEmit = now;

      if (claimOk(room, p)) takeClaim(room, p, payload); // 일반 모드는 apple:mv 로 서버가 계산한 점수를 씀
      p.lastActionMs = now;
      if (isBig(room)) return;   // 대규모 방: 1초마다 순위표로 모아서 보냄

      socket.to(socketRoomName(room.id)).emit("apple:peerUpdate", {
        playerId: me.id,
        score: p.score,
        applesCleared: p.applesCleared,
        combo: p.combo,
        maxCombo: p.maxCombo,
        lastActionMs: p.lastActionMs,
      });
    });

    // ----- 끝날 때 마지막 점수 (간격 제한 없음, 끝내는 중에만) -----
    socket.on("apple:finalScore", (payload) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room || room.status !== "playing" || !room.finalTimer) return;
      const p = room.players.get(me.id);
      if (!p || p.status !== "playing" || p.socketId !== socket.id) return;
      if (!room.aug) applyMoves(p, payload, () => new AppleVerifier(room.seed), room.startedAt, me.id);
      if (claimOk(room, p)) takeClaim(room, p, payload);
      room.finalWait?.delete(me.id);
      if (room.finalWait && !room.finalWait.size) { clearTimeout(room.finalTimer); room.finalTimer = null; finishGame(io, room, room.finalReason || "TIME_UP"); }
    });

    // ----- 보드 스냅샷 (관전 미니보드, 더 느린 throttle) -----
    // payload: { removedMask: boolean[170] }
    socket.on("apple:snapshot", (payload) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room || room.status !== "playing") return;
      const p = room.players.get(me.id);
      if (!p || p.status !== "playing") return;
      const now = Date.now();
      if (now - p.lastSnapshotEmit < SNAPSHOT_THROTTLE_MS) return;
      p.lastSnapshotEmit = now;

      const mask = Array.isArray(payload?.removedMask) ? payload.removedMask : null;
      if (mask && mask.length === COLS * ROWS) {
        // boolean[170]만 허용
        p.removedMask = mask.map(v => !!v);
        p.snapVer++;
      }
      if (isBig(room)) return;   // 대규모 방: 상위 3명·관전자에게만 (boardTick)

      socket.to(socketRoomName(room.id)).emit("apple:peerSnapshot", {
        playerId: me.id,
        removedMask: p.removedMask,
      });
    });

    // ----- 관전 대상 고르기 (대규모 방) -----
    socket.on("apple:watch", (payload) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return;
      const p = room.players.get(me.id);
      if (!p) return;
      const target = String(payload?.playerId || "");
      p.watch = target && target !== me.id && room.players.has(target) ? target : null;
      p.watchSentVer = -1;
      if (p.watch && isBig(room) && room.status === "playing") {
        const t = room.players.get(p.watch);
        p.watchSentVer = t.snapVer;
        socket.emit("apple:peerSnapshot", { playerId: p.watch, removedMask: t.removedMask });
      }
    });

    // ----- 자발 종료 (포기) -----
    socket.on("apple:giveUp", (_payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room || room.status !== "playing") return cb?.({ ok: false, error: "NOT_PLAYING" });
      const p = room.players.get(me.id);
      if (!p) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      // 증강: 내 시간이 끝나 마지막 점수를 같이 보냄 (점수 간격 제한에 걸려 빠지지 않게)
      if (room.aug && payload_ok(_payload)) {
        p.score = Math.max(p.score, Math.min(scoreCap(room), paced("appleAug", _payload.score, room.startedAt, p.score)));
        p.applesCleared = Math.max(p.applesCleared, Math.min(170, safeNumber(_payload.applesCleared, p.applesCleared)));
        p.maxCombo = Math.max(p.maxCombo, Math.min(50, safeNumber(_payload.maxCombo, p.maxCombo)));
        const a = cleanAugs(_payload.augs); if (a) p.augs = a;
        socket.to(socketRoomName(room.id)).emit("apple:peerUpdate", { playerId: me.id, score: p.score, applesCleared: p.applesCleared, combo: p.combo, maxCombo: p.maxCombo, lastActionMs: p.lastActionMs });
      }
      p.status = "finished";
      p.finishedAt = Date.now();
      io.to(socketRoomName(room.id)).emit("apple:peerFinish", { playerId: me.id });
      cb?.({ ok: true });
      checkAllDone(io, room);
    });

    // ----- 자발 퇴장 -----
    socket.on("apple:leaveRoom", (_payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: true });
      leavePlayer(io, room, me.id);
      socket.leave(socketRoomName(room.id));
      cb?.({ ok: true });
    });

    // ----- 호스트 강퇴 (로비 한정) -----
    socket.on("apple:kickPlayer", (payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "NOT_HOST" });
      if (room.status !== "lobby") return cb?.({ ok: false, error: "NOT_LOBBY" });
      const targetId = String(payload?.targetUserId || "");
      if (!targetId || targetId === me.id) return cb?.({ ok: false, error: "INVALID_TARGET" });
      if (!room.players.has(targetId)) return cb?.({ ok: false, error: "TARGET_NOT_IN_ROOM" });
      const target = room.players.get(targetId);
      if (target?.socketId) io.to(target.socketId).emit("apple:kicked", { reason: "KICKED_BY_HOST" });
      leavePlayer(io, room, targetId);
      cb?.({ ok: true });
    });

    // ----- 상태 재요청 -----
    socket.on("apple:requestState", (_payload, cb) => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
      cb?.({ ok: true, room: publicRoom(room) });
    });

    // ----- 연결 해제 -----
    socket.on("disconnect", () => {
      const roomId = appleUserRoom.get(me.id);
      const room = roomId ? appleRooms.get(roomId) : null;
      if (!room) return;
      const p = room.players.get(me.id);
      if (!p) return;
      if (p.socketId !== socket.id) return;
      p.connected = false;
      if (room.status === "lobby") {
        leavePlayer(io, room, me.id);
      } else {
        io.to(socketRoomName(room.id)).emit("apple:peerUpdate", { playerId: me.id, connected: false });
        maybeScheduleEmptyRoomDelete(io, room);
        checkAllDone(io, room);
      }
    });
  });
}
// 게임천국 공개 방 목록
addPublicRooms("apple", appleRooms);
