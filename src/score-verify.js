// 점수 확인 (2026-12-14) — 화면이 보낸 점수를 믿지 않고 "한 일"을 다시 계산
// · 사과게임·블록 퍼즐(일반 모드): 지운 칸·놓은 블록을 받아 서버가 같은 규칙으로 점수를 계산 (규칙은 js/apple*.js, js/blockblast*.js 와 같아야 함)
// · 증강 모드·수라상·피해피해: 다시 계산하기 어려워 지난 시간에 비해 나올 수 없는 점수만 막음
// · 옛 화면을 켜 둔 사람: 새 화면이 충분히 퍼질 때까지는 시간 기준으로만 막음(strict 참고)
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const MAX_MOVES = 20000;

// 새 화면을 쓰는 사람이 충분히 보이고 서버가 켜진 지 2시간이 지나면, 한 일을 안 보내는 점수는 받지 않음
const seen = new Set(), upAt = Date.now();
export function strict() { return process.env.SCORE_STRICT === "1" || (seen.size >= 20 && Date.now() - upAt > 2 * 3600_000); }

class Base {
  constructor() { this.n = 0; this.score = 0; this.combo = 1; this.maxCombo = 1; this.lastClear = -1e9; this.lastT = -1e9; this.bad = 0; }
  /** 조작 시간(ms): 뒤로 가거나 서버 시간보다 앞서면 받지 않음 */
  time(t, limit) { if (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t < this.lastT || t > limit + 2500) return false; this.lastT = t; return true; }
  bump(t, win) { this.combo = t - this.lastClear < win ? Math.min(50, this.combo + 1) : 1; this.lastClear = t; if (this.combo > this.maxCombo) this.maxCombo = this.combo; }
  /** from 번째부터의 조작 목록. 이미 받은 것은 건너뜀. limit = 시작한 뒤 지난 시간(ms) */
  apply(from, list, limit) {
    if (!Number.isInteger(from) || from < 0 || from > this.n || !Array.isArray(list)) return this.n;
    for (let i = this.n - from; i < list.length && i < 3000 && this.n < MAX_MOVES; i++) { this.n++; if (!this.move(list[i], limit)) this.bad++; }
    return this.n;
  }
}
export class AppleVerifier extends Base {
  constructor(seed) { super(); const r = mulberry32(seed); this.g = Array.from({ length: 170 }, () => 1 + Math.floor(r() * 9)); this.apples = 0; }
  move(m, limit) {
    if (!Array.isArray(m)) return false;
    const [c1, r1, c2, r2, t] = m;
    if (!int(c1, 0, 16) || !int(c2, c1, 16) || !int(r1, 0, 9) || !int(r2, r1, 9)) return false;
    let sum = 0, cnt = 0;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const v = this.g[r * 17 + c]; if (v) { sum += v; cnt++; } }
    if (sum !== 10 || !this.time(t, limit)) return false;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) this.g[r * 17 + c] = 0;
    this.bump(t, 500); this.apples += cnt; this.score += cnt * this.combo;
    return true;
  }
}
// js/blockblast.js BLOCKS 와 같은 순서 ([행,열])
const line = (n, v) => Array.from({ length: n }, (_, i) => v ? [i, 0] : [0, i]);
const SHAPES = [line(1), line(2), line(3), line(4), line(5), line(2, 1), line(3, 1), line(4, 1), line(5, 1),
  [[0, 0], [0, 1], [1, 0], [1, 1]], [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [r, c])),
  [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 1], [2, 1], [2, 0]], [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 1], [0, 2], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [1, 2]], [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]]];
export class BlockVerifier extends Base {
  /** seed 를 주면 나온 블록만 쓸 수 있음(멀티). null 이면 블록 순서는 확인하지 않음(혼자) */
  constructor(seed = null) { super(); this.g = Array.from({ length: 10 }, () => new Uint8Array(10)); this.lines = 0; this.blocks = 0; this.rng = seed == null ? null : mulberry32(seed >>> 0); this.tray = []; this.revived = false; this.fill(); }
  fill() { if (this.rng && !this.tray.length) this.tray = [0, 1, 2].map(() => Math.floor(this.rng() * SHAPES.length)); }
  move(m, limit) {
    if (m === "R") { if (this.rng || this.revived) return false; this.revived = true; for (let r = 3; r < 7; r++) this.g[r].fill(0); return true; } // 이어하기(혼자, 한 번)
    if (!Array.isArray(m)) return false;
    const [k, row, col, t] = m, sh = int(k, 0, SHAPES.length - 1) ? SHAPES[k] : null;
    if (!sh || !int(row, 0, 9) || !int(col, 0, 9)) return false;
    const at = this.rng ? this.tray.indexOf(k) : 0; if (at < 0) return false;
    for (const [r, c] of sh) if (row + r > 9 || col + c > 9 || this.g[row + r][col + c]) return false;
    if (!this.time(t, limit)) return false;
    for (const [r, c] of sh) this.g[row + r][col + c] = 1;
    if (this.rng) { this.tray.splice(at, 1); this.fill(); }
    this.blocks++; this.score += sh.length;
    const R = [], C = [];
    for (let i = 0; i < 10; i++) { if (this.g[i].every(Boolean)) R.push(i); if (this.g.every((x) => x[i])) C.push(i); }
    const L = R.length + C.length;
    if (L) { this.bump(t, 5000); this.score += 10 * L * L * this.combo; this.lines += L; for (const r of R) this.g[r].fill(0); for (const c of C) for (const x of this.g) x[c] = 0; }
    return true;
  }
}

/** 멀티: 조작 목록을 받아 p.score 등을 서버 계산으로 바꿈. 받았으면 true */
export function applyMoves(p, payload, make, startedAt, who) {
  if (!payload || !Array.isArray(payload.mv)) return false;
  p.vf ??= make();
  p.vf.apply(payload.from, payload.mv, Date.now() - startedAt);
  if (seen.size < 1000) seen.add(who);
  const v = p.vf; p.score = v.score; p.combo = v.combo; p.maxCombo = v.maxCombo;
  if (v instanceof AppleVerifier) p.applesCleared = v.apples; else { p.linesCleared = v.lines; p.blocksPlaced = v.blocks; }
  return true;
}
/** 화면이 보낸 점수를 그대로 믿어도 되는 때인지: 증강 모드이거나, 아직 옛 화면을 받아 주는 동안 */
export const claimOk = (room, p) => !p.vf && (room.aug || !strict());

/** 지난 시간에 비해 나올 수 있는 최고 점수 (넉넉하게) — 시작하자마자 큰 점수를 보내는 것 막기 */
const PACE = {
  apple: (s) => { const m = Math.min(85, s / 0.3 + 2); return m * (m + 1) + 10 * Math.min(50, m); },
  appleAug: (s) => 400 + s * 900, block: (s) => 400 + s * 1000, blockAug: (s) => 1500 + s * 5000,
  merge: (s) => 5000 + s * 200, dodge: (s) => 5000 + s * 500,
};
export function paced(kind, claimed, startedAt, prev = 0) {
  const v = Number(claimed); if (!Number.isFinite(v)) return prev;
  return Math.max(0, Math.min(v, Math.round(PACE[kind](Math.max(0, (Date.now() - startedAt) / 1000)))));
}

/** 혼자 하기 기록: 조작 목록으로 다시 계산. { ok, checked } — checked=false 는 옛 화면(목록 없음) */
export function checkSolo(kind, body, who) {
  const mv = body?.mv;
  if (!Array.isArray(mv)) return { ok: !strict(), checked: false };
  if (seen.size < 1000) seen.add(who);
  if (mv.length > MAX_MOVES) return { ok: false, checked: true };
  const v = kind === "apple" ? new AppleVerifier(Number(body.seed)) : new BlockVerifier(null);
  for (let i = 0; i < mv.length; i += 3000) v.apply(i, mv.slice(i, i + 3000), 1e9);
  return { ok: !v.bad && v.score === Math.round(Number(body.score)), checked: true, score: v.score };
}
