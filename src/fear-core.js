// =========================
// 플듀 공포 진단소 — 공용 규칙 (2026-12-03)
// ※ 서버(worldcup-backend/src/fear-core.js)와 화면(홈페이지 제작/js/fear/core.js)이 '같은 파일'. 고치면 둘 다 복사.
// 「공포 게임을 끝까지 하면 나에 대한 진단서가 나온다」
// · 피험자가 연구소의 방 8개를 지나감 — 방마다 공포 하나(암흑·심해·폐쇄·고립·시선·미지·고소·불쾌한 골짜기)
// · 방 안의 장면(beat): 선택(choice) · 둘러보기(look) · 행동(act: 손전등 흔들림 steady / 숨 참기·버티기 hold / 진짜 찾기 real / 소리 ear) · 체감(report)
// · 재는 것: 고른 선택·망설인 시간·조사한 위험한 물체·주변 확인 횟수·다른 피험자 돕기·정보가 부족할 때의 선택·실험 중단·무서웠던 정도
//   → 성향 8가지 + 공포 종류 8가지 (0~100) + 담력 지수
// · 장면 순서·무서운 일이 생기는 시각은 시드로 정해짐 → 화면과 서버가 같은 판. 점수는 서버가 기록으로 다시 계산
// · 결과는 숫자·아이디만 (글자는 화면이 3개 언어로) · 외부 의존 없음
// =========================

export const CORE_VERSION = 1;
export const FEARS = ["dark", "deep", "closed", "alone", "gaze", "unknown", "height", "uncanny"];
export const TRAITS = ["sens", "curio", "avoid", "alert", "decide", "risk", "coop", "unc"];
export const TYPES = ["analyst", "numb", "explorer", "guardian", "runner", "freezer", "gambler", "sentinel", "chicken"];
export const TITLES = ["still", "jumpbox", "breath", "owl", "ear", "flash", "trigger", "hero", "loner", "quitter", "allin", "nofake", "curious", "frozen"];
export const VW = 320, VH = 180; // 화면 픽셀 해상도 (도트)

// 선택지 tags: s 안전한 길 · a 피함 · r 위험 감수 · g 정보 없이 나아감 · w 기다림/정보 모음 · l 살핌 · h 도움 · fw = 그 선택이 보여 주는 '두려움' (0~1)
const O = (tags, fw) => ({ tags, fw });
export const ROOMS = [
  { id: "dark", fear: "dark", beats: [
    { id: "d1", t: "act", k: "steady", dur: 15000, n: 2 },
    { id: "d2", t: "look", spots: [{ id: "crack", r: 1, x: 70, y: 70 }, { id: "steps", r: 1, x: 168, y: 150 }, { id: "exit", r: 0, x: 262, y: 44 }, { id: "ext", r: 0, x: 34, y: 112 }], looks: 3 },
    { id: "d3", t: "choice", unc: 1, opts: [O("gr", 0.2), O("wl", 0.4), O("sa", 0.7), O("rg", 0.1)] },
    { id: "d4", t: "choice", timed: 6000, opts: [O("lr", 0.2), O("w", 0.6), O("a", 0.9)] },
    { id: "d5", t: "report" }] },
  { id: "deep", fear: "deep", beats: [
    { id: "w1", t: "look", spots: [{ id: "shadow", r: 1, x: 200, y: 140 }, { id: "gauge", r: 0, x: 40, y: 60 }, { id: "glint", r: 1, x: 120, y: 160 }, { id: "pipe", r: 0, x: 286, y: 52 }], looks: 3 },
    { id: "w2", t: "choice", opts: [O("rg", 0.1), O("sl", 0.4), O("as", 0.75), O("w", 0.5)] },
    { id: "w3", t: "act", k: "hold", dur: 16000 },
    { id: "w4", t: "choice", timed: 5000, opts: [O("r", 0.1), O("rl", 0.35), O("a", 0.9)] },
    { id: "w5", t: "report" }] },
  { id: "closed", fear: "closed", beats: [
    { id: "c1", t: "choice", unc: 1, opts: [O("ws", 0.5), O("gr", 0.2), O("r", 0.3), O("w", 0.7)] },
    { id: "c2", t: "act", k: "hold", dur: 15000 },
    { id: "c3", t: "act", k: "ear", n: 2, ek: "dir" },
    { id: "c4", t: "choice", help: 1, opts: [O("hr", 0.2), O("hs", 0.5), O("a", 0.75)] },
    { id: "c5", t: "report" }] },
  { id: "alone", fear: "alone", beats: [
    { id: "a1", t: "look", spots: [{ id: "radio", r: 1, x: 70, y: 112 }, { id: "log", r: 0, x: 150, y: 128 }, { id: "cctv", r: 1, x: 236, y: 60 }, { id: "mug", r: 0, x: 196, y: 120 }], looks: 4 },
    { id: "a2", t: "choice", unc: 1, opts: [O("gr", 0.2), O("wl", 0.5), O("a", 0.75), O("lw", 0.4)] },
    { id: "a3", t: "act", k: "ear", n: 3, ek: "count" },
    { id: "a4", t: "choice", help: 1, timed: 7000, opts: [O("hr", 0.2), O("hr", 0.1), O("a", 0.9)] },
    { id: "a5", t: "report" }] },
  { id: "gaze", fear: "gaze", beats: [
    { id: "g1", t: "act", k: "real", n: 12, set: "eyes" },
    { id: "g2", t: "choice", opts: [O("l", 0.3), O("a", 0.7), O("lw", 0.4), O("r", 0.2)] },
    { id: "g3", t: "look", spots: [{ id: "holes", r: 1, x: 96, y: 66 }, { id: "plate", r: 0, x: 96, y: 118 }, { id: "cam", r: 1, x: 280, y: 22 }, { id: "glass", r: 0, x: 228, y: 80 }], looks: 3 },
    { id: "g4", t: "report" }] },
  { id: "unknown", fear: "unknown", beats: [
    { id: "u1", t: "choice", unc: 1, opts: [O("gr", 0.1), O("g", 0.35), O("g", 0.25), O("wl", 0.5)] },
    { id: "u2", t: "act", k: "ear", n: 3, ek: "dir" },
    { id: "u3", t: "look", spots: [{ id: "jar", r: 1, x: 66, y: 100 }, { id: "monitor", r: 1, x: 250, y: 84 }, { id: "coat", r: 0, x: 150, y: 70 }, { id: "prints", r: 1, x: 176, y: 160 }], looks: 3 },
    { id: "u4", t: "choice", unc: 1, timed: 6000, opts: [O("gr", 0.2), O("w", 0.6), O("a", 0.85)] },
    { id: "u5", t: "report" }] },
  { id: "height", fear: "height", beats: [
    { id: "h1", t: "choice", opts: [O("rg", 0.1), O("sa", 0.7), O("l", 0.45)] },
    { id: "h2", t: "act", k: "steady", dur: 14000, n: 2 },
    { id: "h3", t: "choice", help: 1, timed: 6000, opts: [O("hr", 0.15), O("hs", 0.4), O("a", 0.85)] },
    { id: "h4", t: "report" }] },
  { id: "uncanny", fear: "uncanny", beats: [
    { id: "n1", t: "look", spots: [{ id: "face", r: 1, x: 118, y: 74 }, { id: "robot", r: 1, x: 232, y: 92 }, { id: "tags", r: 0, x: 60, y: 140 }, { id: "box", r: 0, x: 292, y: 150 }], looks: 3 },
    { id: "n2", t: "act", k: "real", n: 12, set: "dolls" },
    { id: "n3", t: "choice", unc: 1, opts: [O("gr", 0.2), O("as", 0.6), O("rl", 0.3), O("wl", 0.4)] },
    { id: "n4", t: "report" }] },
];
// 비밀 실험 09 「거울 방」 — 아래 조합을 한 사람에게만 열림 (CCTV 조사 + 시선 방에서 뒤돌아봄 + 미지 방 모니터 조사)
export const SECRET = { id: "mirror", fear: null, beats: [
  { id: "m1", t: "look", spots: [{ id: "mirror", r: 1, x: 160, y: 80 }, { id: "files", r: 1, x: 56, y: 132 }, { id: "door", r: 0, x: 282, y: 96 }, { id: "chair", r: 0, x: 210, y: 140 }], looks: 3 },
  { id: "m2", t: "act", k: "steady", dur: 12000, n: 2 },
  { id: "m3", t: "choice", unc: 1, opts: [O("rg", 0.15), O("l", 0.4), O("g", 0.3), O("a", 0.8)] },
  { id: "m4", t: "report" }] };
export const ROOM = Object.fromEntries([...ROOMS, SECRET].map((r) => [r.id, r]));
export const ENDINGS = ["escape", "rescue", "observer", "waiting", "mirror"];
/** 비밀 실험 09가 열리는지 (방 기록 8개로) */
export function secretUnlocked(rooms) {
  const by = Object.fromEntries((rooms || []).map((r) => [r.id, r]));
  const ins = (rid, bid, spot) => (by[rid]?.beats?.[bid]?.ins || []).includes(spot);
  return ins("alone", "a1", "cctv") && by.gaze?.beats?.g2?.pick === 0 && ins("unknown", "u3", "monitor");
}

// ---------- 난수 ----------
export function rng(seed) {
  let a = (seed >>> 0) || 7;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashSeed(s) { let h = 2166136261 >>> 0; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0 || 7; }
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const int = (v) => Number.isInteger(v);
const spread = (r, n, lo, hi, gap) => {
  for (let k = 0; k < 400; k++) { const t = Array.from({ length: n }, () => Math.round(lo + r() * (hi - lo))).sort((x, y) => x - y); if (t.every((x, i) => !i || x - t[i - 1] >= gap)) return t; }
  return Array.from({ length: n }, (_, i) => Math.round(lo + ((hi - lo) * i) / Math.max(1, n - 1)));
};

// ---------- 판 만들기 (시드 → 모든 방의 세부) ----------
export function makePlan(seed, intensity = "hot") {
  const hot = intensity !== "mild", plan = { hot, beats: {} };
  [...ROOMS, SECRET].forEach((room, ri) => room.beats.forEach((b, bi) => {
    const r = rng((seed ^ Math.imul(ri * 16 + bi + 1, 0x9e3779b1)) >>> 0), P = {};
    if (b.t === "choice") P.order = shuffle(r, b.opts.map((_, i) => i));
    if (b.t === "act" && b.k === "steady") {
      const keys = []; for (let t = 0; t <= b.dur + 2000; t += 1800) keys.push([Math.round((0.3 + r() * 0.4) * 1000) / 1000, Math.round((0.36 + r() * 0.3) * 1000) / 1000]);
      const ts = spread(r, b.n + 1, 3500, b.dur - 2500, 3800), fake = Math.floor(r() * ts.length);
      P.keys = keys; P.ev = ts.map((t, i) => ({ t, fake: i === fake ? 1 : 0, v: Math.floor(r() * 4), side: r() < 0.5 ? 0 : 1 }));
    }
    if (b.t === "act" && b.k === "hold") {
      const ev = []; let t = 2600; while (t < b.dur - 1200) { ev.push({ t: Math.round(t), v: Math.floor(r() * 6), lvl: t / b.dur }); t += 2600 - (t / b.dur) * 1200 + r() * 1300; }
      P.ev = ev;
    }
    if (b.t === "act" && b.k === "ear") P.rounds = Array.from({ length: b.n }, () => {
      if (b.ek === "dir") return { k: "dir", a: r() < 0.5 ? 0 : 1, opts: [0, 1], v: Math.floor(r() * 3) };
      const c = 3 + Math.floor(r() * 4), lo = Math.max(2, c - 1 - Math.floor(r() * 2)), opts = [lo, lo + 1, lo + 2, lo + 3];
      return { k: "count", c, a: opts.indexOf(c), opts, gaps: Array.from({ length: c - 1 }, () => Math.round(280 + r() * 360)), v: Math.floor(r() * 3) };
    });
    if (b.t === "act" && b.k === "real") {
      const nReal = Math.round(b.n * 0.6), kinds = shuffle(r, [...Array(nReal).fill(1), ...Array(b.n - nReal).fill(0)]);
      const trials = []; let t = 1500;
      kinds.forEach((g, i) => { const win = Math.round((hot ? 1050 : 1200) - i * 22); trials.push({ t: Math.round(t), slot: Math.floor(r() * 5), g, v: Math.floor(r() * 4), win }); t += win + 420 + r() * 820; });
      P.trials = trials; P.dur = Math.round(t + 500);
    }
    plan.beats[b.id] = P;
  }));
  // 방 변형 (그림·소리·대사만 달라짐 — 채점과 무관, 기존 난수 흐름은 그대로)
  plan.vars = Object.fromEntries(ROOMS.map((room, ri) => [room.id, Math.floor(rng((seed ^ Math.imul(ri + 101, 0x85ebca6b)) >>> 0)() * 3)]));
  return plan;
}
export function steadyTarget(P, ms) {
  const i = Math.max(0, Math.min(P.keys.length - 2, Math.floor(ms / 1800))), f = clamp01((ms - i * 1800) / 1800), e = (1 - Math.cos(f * Math.PI)) / 2;
  const a = P.keys[i], b = P.keys[i + 1]; return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
}

// ---------- 방 하나의 기록 검사 + 채점 ----------
// 방 기록 log = { quit: 중단한 장면 번호|null, beats: { [beatId]: 장면 기록 } }
//  choice [보기 번호(원래 순서), ms]  (-1 = 시간 초과로 굳음)
//  look   { ins: [조사한 물체 id], looks: 둘러본 횟수, ms }
//  act steady { d: [0.1초마다 목표와 손 거리 최댓값(화면 높이=1000)], rel: [손 뗀 시각] }
//  act hold   { held: ms }
//  act ear    { ans: [[보기, 반응 ms]] }
//  act real   { taps: [[ms, 칸]] }
//  report     0~10
export function checkRoom(roomId, plan, log) {
  const room = ROOM[roomId]; if (!room || !log || typeof log !== "object") return { ok: false, error: "BAD_LOG" };
  const B = log.beats && typeof log.beats === "object" ? log.beats : null; if (!B) return { ok: false, error: "BAD_LOG" };
  const quit = log.quit == null ? null : Number(log.quit);
  if (quit != null && !(int(quit) && quit >= 0 && quit < room.beats.length)) return { ok: false, error: "BAD_LOG" };
  const out = { id: roomId, quit, beats: {} };
  for (let i = 0; i < room.beats.length; i++) {
    const b = room.beats[i]; if (quit != null && i >= quit) break;
    const v = B[b.id], P = plan.beats[b.id] || {};
    const r = scoreBeat(b, P, v); if (!r.ok) return { ok: false, error: "BAD_LOG", beat: b.id };
    out.beats[b.id] = r.m;
  }
  return { ok: true, room: out };
}
function scoreBeat(b, P, v) {
  try {
    if (b.t === "choice") {
      if (!Array.isArray(v) || !int(v[0]) || v[0] < -1 || v[0] >= b.opts.length || !Number.isFinite(v[1]) || v[1] < 0) return { ok: false };
      const ms = Math.min(120000, Math.round(v[1])), pick = v[0];
      return { ok: true, m: { pick, ms: b.timed && pick === -1 ? b.timed : ms } };
    }
    if (b.t === "report") { if (!int(v) || v < 0 || v > 10) return { ok: false }; return { ok: true, m: { rep: v } }; }
    if (b.t === "look") {
      if (!v || !Array.isArray(v.ins) || !int(v.looks) || v.looks < 0) return { ok: false };
      const ids = new Set(b.spots.map((s) => s.id)), ins = [...new Set(v.ins)].filter((x) => ids.has(x));
      return { ok: true, m: { ins, risky: ins.filter((x) => b.spots.find((s) => s.id === x).r).length, nRisky: b.spots.filter((s) => s.r).length, looks: Math.min(b.looks, v.looks), maxLooks: b.looks, ms: Math.min(300000, Math.max(0, Number(v.ms) || 0)) } };
    }
    if (b.k === "steady") return steady(b, P, v);
    if (b.k === "hold") { if (!v || !int(v.held) || v.held < 0 || v.held > b.dur + 600) return { ok: false }; const held = Math.min(b.dur, v.held); return { ok: true, m: { held, full: held >= b.dur, f: 1 - clamp01(held / b.dur), sc: Math.round(100 * clamp01(held / b.dur)) } }; }
    if (b.k === "ear") {
      const a = v?.ans; if (!Array.isArray(a) || a.length !== P.rounds.length) return { ok: false };
      let ok = 0, s = 0; a.forEach((x, i) => { const R = P.rounds[i], pk = Array.isArray(x) ? x[0] : -1, rt = Array.isArray(x) && Number.isFinite(x[1]) ? Math.max(0, x[1]) : 9999; if (int(pk) && pk === R.a) { ok++; s += 0.75 + 0.25 * clamp01(1 - (rt - 600) / 5000); } });
      return { ok: true, m: { ok, n: P.rounds.length, f: 1 - s / P.rounds.length, sc: Math.round((100 * s) / P.rounds.length) } };
    }
    if (b.k === "real") return real(b, P, v);
  } catch { /* 아래로 */ }
  return { ok: false };
}
function steady(b, P, v) {
  const d = v?.d, rel = Array.isArray(v?.rel) ? v.rel.slice(0, 40) : [], n = Math.ceil(b.dur / 100);
  if (!Array.isArray(d) || d.length < n - 15 || d.length > n + 8 || !d.every((x) => int(x) && x >= 0 && x <= 3000)) return { ok: false };
  if (!rel.every((x) => int(x) && x >= 0 && x <= b.dur + 2000)) return { ok: false };
  const real = P.ev.filter((e) => !e.fake), near = (i) => real.some((e) => i * 100 >= e.t - 300 && i * 100 <= e.t + 2200);
  const base = median(d.filter((_, i) => i >= 10 && !near(i)));
  const jumps = real.map((e) => { const a = Math.floor(e.t / 100), z = Math.min(d.length - 1, Math.floor((e.t + 1300) / 100)); let pk = 0; for (let i = a; i <= z; i++) pk = Math.max(pk, d[i]); return rel.some((x) => x >= e.t - 100 && x <= e.t + 1500) ? 999 : Math.max(0, Math.round(pk - base - 18)); });
  const calm = avg(jumps.map((j) => (j >= 999 ? 0 : clamp01(1 - j / 230)))), track = clamp01(1 - (base - 25) / 170);
  const sc = Math.round(100 * (0.82 * calm + 0.18 * track));
  return { ok: true, m: { jumps, base: Math.round(base), f: 1 - calm, sc, flat: Math.max(...d) - Math.min(...d) < 3 } };
}
function real(b, P, v) {
  const taps = v?.taps; if (!Array.isArray(taps) || taps.length > 80) return { ok: false };
  let prev = -1; for (const x of taps) { if (!Array.isArray(x) || !int(x[0]) || !int(x[1]) || x[1] < 0 || x[1] > 4 || x[0] < prev || x[0] > P.dur + 1500) return { ok: false }; prev = x[0]; }
  const used = new Set(); let hp = 0, hits = 0, fa = 0; const rts = [];
  const nReal = P.trials.filter((t) => t.g).length, nFake = P.trials.length - nReal;
  for (const tr of P.trials) {
    const i = taps.findIndex((x, j) => !used.has(j) && x[1] === tr.slot && x[0] >= tr.t && x[0] <= tr.t + tr.win + 120); if (i < 0) continue; used.add(i);
    const rt = taps[i][0] - tr.t; if (!tr.g) { fa++; continue; } if (rt < 110) continue;
    hits++; rts.push(rt); hp += 0.5 + 0.5 * clamp01((tr.win - rt) / (tr.win - 220));
  }
  const stray = taps.length - used.size, sc = Math.round(100 * clamp01(hp / nReal - 0.45 * (fa / Math.max(1, nFake)) - 0.03 * stray));
  return { ok: true, m: { hits, nReal, fa, nFake, stray, rt: rts.length ? Math.round(avg(rts)) : null, f: 1 - sc / 100, sc } };
}

// 서버 시간 확인: 방 하나를 이보다 빨리 끝낼 수는 없음 (ms, 중단한 방은 0)
export function minRoomMs(roomId, plan, room) {
  if (room.quit != null) return 0;
  let ms = 0; for (const b of ROOM[roomId].beats) { const m = room.beats[b.id]; if (!m) continue;
    if (b.t === "act" && b.k === "steady") ms += b.dur - 1500; else if (b.t === "act" && b.k === "hold") ms += m.held - 1500; else if (b.t === "act" && b.k === "real") ms += plan.beats[b.id].dur - 2500; else if (b.t === "act" && b.k === "ear") ms += b.n * 1800; else ms += 400; }
  return Math.max(0, ms);
}

// ---------- 진단 ----------
// rooms: [checkRoom().room ×8] (빠진 방은 중단으로 봄)  →  숫자·아이디만
export function diagnose(rooms) {
  const mirror = (rooms || []).find((r) => r.id === "mirror") || null;
  rooms = (rooms || []).filter((r) => r.id !== "mirror");
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const allMs = []; for (const r of Object.values(byId)) for (const b of ROOM[r.id].beats) { const m = r.beats[b.id]; if (b.t === "choice" && m && m.pick >= 0) allMs.push(m.ms); }
  const gMed = Math.max(900, median(allMs) || 3000);
  const T = { curio: [0, 0], avoid: [0, 0], alert: [0, 0], risk: [0, 0], coop: [0, 0], unc: [0, 0] }, reps = [], roomOut = [];
  let quits = 0, timeouts = 0;
  const fears = {};
  for (const room of ROOMS) {
    const r = byId[room.id] || { id: room.id, quit: 0, beats: {} };
    const q = r.quit != null; if (q) quits++;
    let rep = null, fw = [], act = [], ms = [], picks = {};
    for (const b of room.beats) {
      const m = r.beats[b.id]; if (!m) continue;
      if (b.t === "report") { rep = m.rep; reps.push(m.rep); }
      if (b.t === "choice") {
        picks[b.id] = m.pick;
        if (m.pick === -1) { timeouts++; fw.push(1); ms.push(b.timed || gMed * 2); continue; }
        const o = b.opts[m.pick], tg = o.tags; fw.push(o.fw); ms.push(m.ms);
        const hasSafe = b.opts.some((x) => /[sa]/.test(x.tags)), hasRisk = b.opts.some((x) => /r/.test(x.tags));
        if (hasSafe) { T.avoid[1]++; if (/[sa]/.test(tg)) T.avoid[0]++; }
        if (hasRisk) { T.risk[1]++; if (/r/.test(tg)) T.risk[0]++; }
        if (b.help) { T.coop[1]++; if (/h/.test(tg)) T.coop[0] += /r/.test(tg) ? 1 : 0.7; }
        if (b.unc) { T.unc[1]++; if (/g/.test(tg)) T.unc[0]++; else if (/r/.test(tg)) T.unc[0] += 0.5; }
        if (/l/.test(tg)) T.alert[0] += 0.5, T.alert[1] += 0.5; else T.alert[1] += 0.25;
      }
      if (b.t === "look") { T.curio[0] += m.risky; T.curio[1] += m.nRisky; T.alert[0] += m.looks; T.alert[1] += m.maxLooks; }
      if (b.t === "act") act.push(m.f);
    }
    const hes = ms.length ? clamp01((median(ms) / gMed - 0.8) / 1.4) : 0.5;
    let f = 0.45 * ((rep ?? 6) / 10) + 0.2 * (fw.length ? avg(fw) : 0.5) + 0.2 * (act.length ? avg(act) : 0.5) + 0.15 * hes;
    if (q) f = Math.max(f, 0.86 + 0.1 * clamp01(1 - (r.quit || 0) / room.beats.length));
    fears[room.fear] = Math.round(100 * clamp01(f));
    roomOut.push({ id: room.id, f: fears[room.fear], rep, quit: q ? r.quit : null, picks });
  }
  const pct = (k, def = 50) => (T[k][1] ? Math.round((100 * T[k][0]) / T[k][1]) : def);
  const fAvg = avg(Object.values(fears));
  const traits = {
    sens: Math.round(clamp01(0.55 * (fAvg / 100) + 0.35 * (avg(reps.length ? reps : [5]) / 10) + 0.06 * quits) * 100),
    curio: pct("curio"), avoid: pct("avoid"), alert: Math.round(clamp01(T.alert[1] ? T.alert[0] / T.alert[1] : 0.5) * 100),
    decide: Math.round(clamp01(1 - (gMed - 1500) / 6500 - timeouts * 0.07) * 100), risk: pct("risk"), coop: pct("coop"), unc: pct("unc"),
  };
  const total = Math.round(clamp01(1 - (fAvg / 100) * 0.9 - quits * 0.025 + traits.risk / 2000) * 100);
  const level = Math.max(0, Math.min(9, Math.floor(total / 10)));
  // 유형: 성향과 가장 잘 맞는 것
  const t = traits, P = (v) => v / 100, N = (v) => 1 - v / 100;
  const fit = {
    analyst: P(t.alert) * 1.2 + N(t.unc) * 0.6 + P(t.decide) * 0.3 + (1 - Math.abs(P(t.sens) - 0.5)) * 0.5,
    numb: N(t.sens) * 2 + P(t.risk) * 0.4,
    explorer: P(t.curio) * 1.3 + P(t.risk) * 0.7 + P(t.unc) * 0.3,
    guardian: P(t.coop) * 1.6 + P(t.risk) * 0.3,
    runner: P(t.avoid) * 1.2 + P(t.decide) * 0.9 + P(t.sens) * 0.2,
    freezer: N(t.decide) * 1.7 + P(t.sens) * 0.6,
    gambler: P(t.risk) * 1.1 + P(t.unc) * 0.9 + N(t.alert) * 0.5,
    sentinel: P(t.alert) * 1.25 + P(t.sens) * 1.0 + N(t.risk) * 0.35,
    chicken: P(t.sens) * 1.5 + P(t.avoid) * 0.6 + quits * 0.12,
  };
  const typeId = Object.entries(fit).sort((a, b) => b[1] - a[1])[0][0];
  const fearRank = [...FEARS].sort((a, b) => fears[b] - fears[a]);
  const traitRank = [...TRAITS].filter((k) => k !== "sens").sort((a, b) => Math.abs(traits[b] - 50) - Math.abs(traits[a] - 50));
  // 칭호
  const titles = [], acts = (k) => rooms.flatMap((r) => ROOM[r.id].beats.filter((b) => b.t === "act" && b.k === k).map((b) => r.beats[b.id]).filter(Boolean));
  const st = acts("steady"), ho = acts("hold"), ea = acts("ear"), re = acts("real");
  if (st.length === 2 && st.every((m) => m.jumps.every((j) => j < 70))) titles.push("still");
  if (st.some((m) => m.jumps.some((j) => j >= 280))) titles.push("jumpbox");
  if (ho.length === 2 && ho.every((m) => m.full)) titles.push("breath");
  if (traits.alert >= 85) titles.push("owl");
  if (ea.length && ea.every((m) => m.ok === m.n)) titles.push("ear");
  if (re.length && re.every((m) => m.rt != null && m.rt < 450)) titles.push("flash");
  if (re.reduce((s, m) => s + m.fa, 0) >= 4) titles.push("trigger");
  if (traits.coop >= 99 && T.coop[1] >= 3) titles.push("hero");
  if (T.coop[1] >= 3 && traits.coop === 0) titles.push("loner");
  if (quits >= 2) titles.push("quitter");
  if (traits.risk >= 80) titles.push("allin");
  if (re.length === 2 && re.every((m) => !m.fa)) titles.push("nofake");
  if (traits.curio >= 99) titles.push("curious");
  if (timeouts >= 2) titles.push("frozen");
  // 엔딩 5종: 거울(비밀 실험 09 완료) > 끝나지 않는 대기실(전부 회피) > 구조자 > 진단관 > 정상 탈출
  let fwAll = []; for (const r of rooms) for (const b of ROOM[r.id].beats) { const m = r.beats[b.id]; if (b.t === "choice" && m) fwAll.push(m.pick === -1 ? 1 : b.opts[m.pick].fw); }
  const avoidedAll = quits >= 6 || (traits.risk === 0 && fwAll.length > 0 && avg(fwAll) >= 0.7) || (quits >= 4 && traits.risk <= 10);
  const ending = mirror && mirror.quit == null ? "mirror" : avoidedAll ? "waiting" : (T.coop[1] >= 3 && traits.coop >= 85) ? "rescue" : (traits.curio >= 70 && traits.unc >= 55) ? "observer" : "escape";
  const mirrorPick = mirror?.beats?.m3?.pick ?? null;
  return {
    total, level, typeId, fears, traits, rooms: roomOut, titles, fearRank, traitRank, ending, secret: !!mirror, mirrorPick,
    met: { quits, timeouts, decMs: Math.round(gMed), reps, jumps: st.flatMap((m) => m.jumps), held: ho.map((m) => m.held), earOk: ea.reduce((s, m) => s + m.ok, 0), earN: ea.reduce((s, m) => s + m.n, 0), hits: re.reduce((s, m) => s + m.hits, 0), nReal: re.reduce((s, m) => s + m.nReal, 0), fa: re.reduce((s, m) => s + m.fa, 0), rt: re.length && re.every((m) => m.rt != null) ? Math.round(avg(re.map((m) => m.rt))) : null, helped: T.coop[0], helpN: T.coop[1], curioN: T.curio[0], curioAll: T.curio[1] },
  };
}

export const dayKey = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const roomIndex = (id) => ROOMS.findIndex((r) => r.id === id);
