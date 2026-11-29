// =========================
// 사과 땅따먹기 — 한 판 엔진 (2026-11-29) · 서버만 돌림 (화면은 결과만 받아 그림)
// · 모두 같은 사과밭 하나. 합이 10인 상자를 지우면 상자 안 칸이 전부 내 땅 (남의 땅도 뺏음)
// · 내 땅으로 둘러싼 안쪽(밭 가장자리와 이어지지 않은 곳)도 내 땅
// · 방금 칠한 칸은 LOCK초 동안 굳어서 다른 사람이 못 뺏음
// · 지운 자리에는 사과가 다시 자람 (밭의 사과가 일정 비율을 유지하도록)
// · 황금 사과가 들어간 상자는 상자 둘레 한 칸까지 같이 칠함
// · 판정은 도착한 순서대로. 상자 안 사과가 이미 바뀌었으면 "늦었어요"
// =========================
export const LOCK = 2, GROW_EVERY = 0.5, DENSITY = 0.62, GOLD_P = 0.035, MAX_AREA = 90, MIN_APPLES = 2;
export function sizeFor(n) { return n <= 2 ? [20, 12] : n <= 4 ? [24, 14] : n <= 6 ? [28, 15] : [30, 16]; }
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class AppleLand {
  /** players: [{ id, name, bot, level }] */
  constructor(players, o = {}) {
    this.n = players.length; [this.W, this.H] = sizeFor(this.n); this.N = this.W * this.H;
    this.rng = mulberry((o.seed >>> 0) || (Math.random() * 2 ** 32) >>> 0);
    this.dur = Math.max(30, Math.min(600, o.dur || 120)); this.t = 0; this.over = false;
    this.val = new Int8Array(this.N); this.gold = new Uint8Array(this.N); this.own = new Int8Array(this.N).fill(-1); this.lock = new Float32Array(this.N);
    this.P = players.map((p, i) => ({ i, id: p.id, name: p.name, bot: !!p.bot, level: p.level || "normal", land: 0, moves: 0, best: 0, steals: 0, encl: 0, golds: 0, think: 0 }));
    for (let k = 0; k < this.N; k++) this.val[k] = this.newVal(k);
    this.homes();
    this.growAcc = 0; this.recount();
  }
  idx(c, r) { return r * this.W + c; }
  newVal(k) { const v = 1 + Math.floor(this.rng() * 9); this.gold[k] = this.rng() < GOLD_P ? 1 : 0; return v; }
  /** 시작 땅: 밭 둘레에 고르게 3×3 */
  homes() {
    const { W, H } = this, n = this.n, cx = (W - 3) / 2, cy = (H - 3) / 2;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n + (n === 2 ? Math.PI / 2 : 0);
      const c0 = Math.round(cx + Math.cos(a) * (cx - 0.5)), r0 = Math.round(cy + Math.sin(a) * (cy - 0.5));
      for (let r = r0; r < r0 + 3; r++) for (let c = c0; c < c0 + 3; c++) if (c >= 0 && r >= 0 && c < W && r < H) this.own[this.idx(c, r)] = i;
      this.P[i].home = [c0, r0];
    }
  }
  recount() { for (const p of this.P) p.land = 0; for (let k = 0; k < this.N; k++) if (this.own[k] >= 0) this.P[this.own[k]].land++; }
  /** 상자 검사 (상태 안 바꿈) */
  check(b) {
    if (!b) return { ok: false, error: "BAD" };
    const c1 = Math.min(b.c1, b.c2) | 0, c2 = Math.max(b.c1, b.c2) | 0, r1 = Math.min(b.r1, b.r2) | 0, r2 = Math.max(b.r1, b.r2) | 0;
    if (![b.c1, b.c2, b.r1, b.r2].every(Number.isInteger) || c1 < 0 || r1 < 0 || c2 >= this.W || r2 >= this.H) return { ok: false, error: "BAD" };
    if ((c2 - c1 + 1) * (r2 - r1 + 1) > MAX_AREA) return { ok: false, error: "TOO_BIG" };
    let sum = 0, cnt = 0, gold = 0;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const k = this.idx(c, r), v = this.val[k]; if (v) { sum += v; cnt++; if (this.gold[k]) gold++; } }
    if (sum !== 10 || cnt < MIN_APPLES) return { ok: false, error: "SUM", sum, cnt };
    return { ok: true, box: { c1, c2, r1, r2 }, cnt, gold };
  }
  /** 칠하기 (굳은 남의 칸은 건너뜀) → 바뀐 칸 목록 */
  paint(pi, cells, out) {
    for (const k of cells) {
      if (this.own[k] === pi) { this.lock[k] = this.t + LOCK; continue; }
      if (this.own[k] >= 0 && this.lock[k] > this.t) continue;
      if (this.own[k] >= 0) out.stolen++;
      this.own[k] = pi; this.lock[k] = this.t + LOCK; out.cells.push(k);
    }
  }
  /** 내 땅으로 둘러싼 곳 채우기: 밭 가장자리에서 내 땅이 아닌 칸을 따라 퍼져 닿지 못한 곳 */
  enclose(pi) {
    const { W, H, N } = this, seen = new Uint8Array(N), q = new Int32Array(N); let h = 0, t = 0;
    const push = (k) => { if (!seen[k] && this.own[k] !== pi) { seen[k] = 1; q[t++] = k; } };
    for (let c = 0; c < W; c++) { push(c); push((H - 1) * W + c); }
    for (let r = 0; r < H; r++) { push(r * W); push(r * W + W - 1); }
    while (h < t) { const k = q[h++], c = k % W, r = (k / W) | 0; if (c > 0) push(k - 1); if (c < W - 1) push(k + 1); if (r > 0) push(k - W); if (r < H - 1) push(k + W); }
    const got = [];
    for (let k = 0; k < N; k++) if (!seen[k] && this.own[k] !== pi && !(this.own[k] >= 0 && this.lock[k] > this.t)) got.push(k);
    return got;
  }
  /** 한 수. 반환: { ok, d: 화면에 보낼 바뀐 것 } */
  move(pi, b) {
    if (this.over) return { ok: false, error: "OVER" };
    const p = this.P[pi]; if (!p) return { ok: false, error: "BAD" };
    const ck = this.check(b); if (!ck.ok) return ck;
    const { c1, c2, r1, r2 } = ck.box, inBox = [], removed = [];
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const k = this.idx(c, r); inBox.push(k); if (this.val[k]) { removed.push(k); this.val[k] = 0; this.gold[k] = 0; } }
    const out = { cells: [], stolen: 0 };
    this.paint(pi, inBox, out);
    if (ck.gold) { const ring = []; for (let r = r1 - 1; r <= r2 + 1; r++) for (let c = c1 - 1; c <= c2 + 1; c++) if ((r < r1 || r > r2 || c < c1 || c > c2) && c >= 0 && r >= 0 && c < this.W && r < this.H) ring.push(this.idx(c, r)); this.paint(pi, ring, out); p.golds++; }
    const before = out.cells.length, enc = this.enclose(pi);
    if (enc.length) this.paint(pi, enc, out);
    const encN = out.cells.length - before;
    this.recount();
    p.moves++; p.steals += out.stolen; p.encl += encN; p.best = Math.max(p.best, out.cells.length);
    return { ok: true, d: { p: pi, box: [c1, r1, c2, r2], rm: removed, cells: out.cells, st: out.stolen, enc: encN, gold: ck.gold ? 1 : 0, t: +this.t.toFixed(2) } };
  }
  /** 시간 흐름: 사과 다시 자람. 반환: 새로 자란 [k, v, gold] */
  step(dt) {
    if (this.over) return null;
    this.t += dt; this.growAcc += dt;
    if (this.t >= this.dur) { this.over = true; return null; }
    if (this.growAcc < GROW_EVERY) return null; this.growAcc = 0;
    let apples = 0; const empty = [];
    for (let k = 0; k < this.N; k++) if (this.val[k]) apples++; else empty.push(k);
    const want = Math.round(this.N * DENSITY) - apples; if (want <= 0 || !empty.length) return null;
    const n = Math.min(want, Math.max(2, Math.round(this.N * 0.012)), empty.length), out = [];
    for (let i = 0; i < n; i++) { const j = Math.floor(this.rng() * empty.length), k = empty[j]; empty[j] = empty[empty.length - 1]; empty.pop(); this.val[k] = this.newVal(k); out.push([k, this.val[k], this.gold[k]]); }
    return out;
  }
  ranking() { return this.P.map(p => ({ i: p.i, id: p.id, name: p.name, bot: p.bot, land: p.land, pct: +(100 * p.land / this.N).toFixed(1), moves: p.moves, best: p.best, steals: p.steals, encl: p.encl, golds: p.golds })).sort((a, b) => b.land - a.land || b.moves - a.moves); }
  full() { return { W: this.W, H: this.H, val: Array.from(this.val), gold: Array.from(this.gold), own: Array.from(this.own), lock: Array.from(this.lock, (x) => Math.max(0, +(x - this.t).toFixed(2))), t: +this.t.toFixed(2), dur: this.dur, P: this.P.map(p => ({ i: p.i, id: p.id, name: p.name, bot: p.bot, land: p.land })) }; }
}

// ---------- AI ----------
const THINK = { easy: [2.4, 3.6], normal: [1.4, 2.2], hard: [0.75, 1.25] };
/** 봇이 둘 상자 고르기: 합 10인 상자 중 얻는 칸(빈칸·남의 칸) 많은 것. 어려움일수록 잘 고름 */
export function botMove(g, pi) {
  const { W, H } = g, lvl = g.P[pi].level, maxW = lvl === "easy" ? 4 : 6, maxH = lvl === "easy" ? 3 : 5;
  // 누적합 (사과 합·개수)
  const S = new Int32Array((W + 1) * (H + 1)), C = new Int32Array((W + 1) * (H + 1)), at = (c, r) => r * (W + 1) + c;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const k = r * W + c, v = g.val[k]; S[at(c + 1, r + 1)] = v + S[at(c, r + 1)] + S[at(c + 1, r)] - S[at(c, r)]; C[at(c + 1, r + 1)] = (v ? 1 : 0) + C[at(c, r + 1)] + C[at(c + 1, r)] - C[at(c, r)]; }
  const sum = (A, c1, r1, c2, r2) => A[at(c2 + 1, r2 + 1)] - A[at(c1, r2 + 1)] - A[at(c2 + 1, r1)] + A[at(c1, r1)];
  let best = null, bestS = -1; const lead = g.P.reduce((a, p) => (p.i !== pi && (!a || p.land > a.land) ? p : a), null);
  for (let r1 = 0; r1 < H; r1++) for (let c1 = 0; c1 < W; c1++) for (let h = 1; h <= maxH && r1 + h <= H; h++) for (let w = 1; w <= maxW && c1 + w <= W; w++) {
    const c2 = c1 + w - 1, r2 = r1 + h - 1; if (sum(S, c1, r1, c2, r2) !== 10 || sum(C, c1, r1, c2, r2) < 2) continue;
    let s = 0;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const k = r * W + c, o = g.own[k]; if (o === pi) continue; if (o >= 0 && g.lock[k] > g.t) continue; s += o < 0 ? 1 : lead && o === lead.i ? 1.6 : 1.25; }
    s += g.rng() * (lvl === "easy" ? 6 : lvl === "normal" ? 2.5 : 0.6);
    if (s > bestS) { bestS = s; best = { c1, r1, c2, r2 }; }
  }
  return best;
}
export function botDelay(g, pi) { const [a, b] = THINK[g.P[pi].level] || THINK.normal; return a + g.rng() * (b - a); }
