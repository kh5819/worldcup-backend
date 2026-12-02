// =========================
// 플듀 IQ 테스트 진단소 2탄: 지옥 난이도 — 문제 생성기 + 정답 확인 (브라우저·서버 동일 파일)
// gen(type, d, seed) → { type, d, area, kind, lim, view, key, exp, hint }
//   view = 화면에 보내는 것 · key = 정답(서버만) · exp = 해설 재료 · hint = 힌트 재료
// check(item, answer) → { ok, part }
// 서버 사본: worldcup-backend/src/iq2-gen.js ↔ 홈페이지 제작/js/iq2/iq-gen.js (시험이 같은지 검사)
// 1탄(24종)과 겹치지 않는 새 미니게임 24종 · 외부 import 금지
// =========================

export const GEN_VERSION = 1;

// ---------- 공통 ----------
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.shuffle = (arr) => { const a2 = arr.slice(); for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
  return f;
}
export function hashSeed(str) {
  let h = 2166136261;
  for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isInt = (v) => Number.isInteger(v);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const arrOf = (v, n) => (Array.isArray(v) && v.length === n ? v : null);

// =========================================================
// 유형 목록 — area: 8개 영역 · kind: mcq | input | play · lim: 난이도별 제한시간(초)
// =========================================================
export const AREAS = ["logic", "pattern", "spatial", "numeric", "verbal", "memory", "problem", "creative"];
export const TYPES = {
  latin:     { area: "logic",    kind: "play",  lim: [70, 90, 110, 130, 150] },
  nonogram:  { area: "logic",    kind: "play",  lim: [80, 100, 120, 150, 180] },
  lights:    { area: "logic",    kind: "play",  lim: [60, 75, 90, 110, 130] },
  latinfig:  { area: "pattern",  kind: "mcq",   lim: [50, 60, 75, 90, 105] },
  numgrid:   { area: "pattern",  kind: "input", lim: [50, 60, 75, 90, 105] },
  oddfig:    { area: "pattern",  kind: "mcq",   lim: [40, 50, 60, 70, 80] },
  fold:      { area: "spatial",  kind: "mcq",   lim: [45, 55, 65, 80, 95] },
  blocks:    { area: "spatial",  kind: "input", lim: [40, 50, 60, 75, 90] },
  views:     { area: "spatial",  kind: "mcq",   lim: [40, 50, 60, 70, 80] },
  dice:      { area: "spatial",  kind: "mcq",   lim: [45, 55, 65, 80, 95] },
  pyramid:   { area: "numeric",  kind: "input", lim: [45, 60, 75, 95, 115] },
  magic:     { area: "numeric",  kind: "play",  lim: [70, 85, 100, 120, 140] },
  ops:       { area: "numeric",  kind: "play",  lim: [45, 60, 75, 90, 110] },
  common:    { area: "verbal",   kind: "mcq",   lim: [30, 35, 40, 45, 50] },
  days:      { area: "verbal",   kind: "mcq",   lim: [40, 50, 60, 70, 80] },
  compass:   { area: "verbal",   kind: "mcq",   lim: [40, 50, 60, 70, 85] },
  corsi:     { area: "memory",   kind: "play",  lim: [40, 45, 50, 55, 60] },
  pairs:     { area: "memory",   kind: "play",  lim: [60, 70, 80, 90, 100] },
  change:    { area: "memory",   kind: "play",  lim: [30, 35, 40, 45, 50] },
  hanoi:     { area: "problem",  kind: "play",  lim: [60, 80, 100, 130, 160] },
  jugs:      { area: "problem",  kind: "play",  lim: [60, 75, 90, 110, 130] },
  boxes:     { area: "problem",  kind: "play",  lim: [70, 90, 110, 140, 170] },
  euler:     { area: "creative", kind: "play",  lim: [50, 60, 75, 90, 110] },
  search:    { area: "creative", kind: "play",  lim: [25, 28, 30, 32, 35] },
};

// =========================================================
// 논리
// =========================================================
// --- 라틴 방진 (가로·세로에 1~n 한 번씩) ---
function latinCount(n, g, limit = 2) {
  const rowM = new Array(n).fill(0), colM = new Array(n).fill(0), cells = [];
  for (let i = 0; i < n * n; i++) { const v = g[i]; if (v) { const b = 1 << v; if ((rowM[(i / n) | 0] & b) || (colM[i % n] & b)) return 0; rowM[(i / n) | 0] |= b; colM[i % n] |= b; } else cells.push(i); }
  let cnt = 0;
  const go = (k) => {
    if (cnt >= limit) return;
    if (k === cells.length) { cnt++; return; }
    // 후보가 가장 적은 칸부터
    let bi = k, bc = 99;
    for (let q = k; q < cells.length; q++) { const i = cells[q]; let c = 0; const used = rowM[(i / n) | 0] | colM[i % n]; for (let v = 1; v <= n; v++) if (!(used & (1 << v))) c++; if (c < bc) { bc = c; bi = q; } if (c <= 1) break; }
    [cells[k], cells[bi]] = [cells[bi], cells[k]];
    const i = cells[k], r = (i / n) | 0, c = i % n, used = rowM[r] | colM[c];
    for (let v = 1; v <= n; v++) { if (used & (1 << v)) continue; const b = 1 << v; rowM[r] |= b; colM[c] |= b; go(k + 1); rowM[r] &= ~b; colM[c] &= ~b; if (cnt >= limit) break; }
    [cells[k], cells[bi]] = [cells[bi], cells[k]];
  };
  go(0);
  return cnt;
}
function genLatin(R, d) {
  const n = [4, 4, 5, 5, 6][d - 1];
  const rows = R.shuffle(range(n)), cols = R.shuffle(range(n)), sym = R.shuffle(range(n)).map((x) => x + 1);
  const sol = []; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) sol.push(sym[(rows[r] + cols[c]) % n]);
  const g = sol.slice(), minGiven = Math.round(n * n * [0.5, 0.4, 0.42, 0.36, 0.33][d - 1]);
  let given = n * n;
  for (const i of R.shuffle(range(n * n))) {
    if (given <= minGiven) break;
    const v = g[i]; g[i] = 0;
    if (latinCount(n, g) !== 1) g[i] = v; else given--;
  }
  return { view: { n, g }, key: sol, exp: { sol }, hint: { i: g.findIndex((v) => !v), v: sol[g.findIndex((v) => !v)] } };
}
function latinOk(v, ans) {
  const n = v.n, a = arrOf(ans, n * n); if (!a) return false;
  const x = a.map(Number);
  for (let i = 0; i < n * n; i++) { if (!(x[i] >= 1 && x[i] <= n)) return false; if (v.g[i] && v.g[i] !== x[i]) return false; }
  for (let k = 0; k < n; k++) { const r = new Set(), c = new Set(); for (let j = 0; j < n; j++) { r.add(x[k * n + j]); c.add(x[j * n + k]); } if (r.size !== n || c.size !== n) return false; }
  return true;
}

// --- 네모로직 (단서와 맞게 칸 칠하기, 단서가 맞으면 정답) ---
export const runsOf = (line) => { const o = []; let k = 0; for (const b of line) { if (b) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o; };
function genNonogram(R, d) {
  const w = [5, 5, 6, 7, 7][d - 1], h = [5, 6, 6, 6, 7][d - 1];
  for (let t = 0; t < 200; t++) {
    const p = [0.62, 0.58, 0.55, 0.52, 0.5][d - 1];
    const grid = range(w * h).map(() => (R() < p ? 1 : 0));
    const rows = range(h).map((r) => runsOf(grid.slice(r * w, r * w + w)));
    const cols = range(w).map((c) => runsOf(range(h).map((r) => grid[r * w + c])));
    if (rows.some((x) => !x.length) || cols.some((x) => !x.length)) continue;   // 빈 줄 없음
    return { view: { w, h, rows, cols }, key: grid, exp: { grid }, hint: { r: 0, line: grid.slice(0, w) } };
  }
  throw new Error("nonogram gen");
}
function nonoOk(v, ans) {
  const a = arrOf(ans, v.w * v.h); if (!a) return false;
  const g = a.map((x) => (Number(x) ? 1 : 0));
  for (let r = 0; r < v.h; r++) if (!same(runsOf(g.slice(r * v.w, r * v.w + v.w)), v.rows[r])) return false;
  for (let c = 0; c < v.w; c++) if (!same(runsOf(range(v.h).map((r) => g[r * v.w + c])), v.cols[c])) return false;
  return true;
}

// --- 불 끄기 (누른 칸과 상하좌우가 뒤집힘, 횟수 제한) ---
export function lightsPress(n, on, i) { const r = (i / n) | 0, c = i % n; for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n) on[rr * n + cc] ^= 1; } return on; }
function genLights(R, d) {
  const n = [3, 4, 4, 5, 5][d - 1], k = [3, 4, 6, 7, 9][d - 1];
  for (let t = 0; t < 50; t++) {
    const press = R.shuffle(range(n * n)).slice(0, k);
    const on = new Array(n * n).fill(0); for (const i of press) lightsPress(n, on, i);
    if (on.reduce((a, b) => a + b, 0) < n) continue;
    return { view: { n, on, limit: k + [3, 2, 2, 1, 1][d - 1] }, key: press.sort((a, b) => a - b), exp: { press: press.slice() }, hint: { i: press[0] } };
  }
  throw new Error("lights gen");
}
function lightsOk(v, ans) {
  if (!Array.isArray(ans) || ans.length > v.limit) return false;
  const on = v.on.slice();
  for (const x of ans) { const i = Number(x); if (!isInt(i) || i < 0 || i >= v.n * v.n) return false; lightsPress(v.n, on, i); }
  return on.every((b) => !b);
}

// =========================================================
// 패턴
// =========================================================
// --- 라틴 도형 행렬: 줄마다 모양·색·개수·채우기가 한 번씩 ---
const FIG_ATTRS = { s: 5, c: 4, n: 3, f: 3 };   // 모양 5종 중 3 · 색 4 중 3 · 개수 1~3 · 채우기(꽉/빈/줄무늬)
function genLatinfig(R, d) {
  const attrs = [["s", "c"], ["s", "c"], ["s", "c", "n"], ["s", "c", "n", "f"], ["s", "c", "n", "f"]][d - 1];
  const spec = {};
  for (const a of ["s", "c", "n", "f"]) {
    const vals = a === "n" ? [1, 2, 3] : R.shuffle(range(FIG_ATTRS[a])).slice(0, 3);
    // 칸(r,c)의 값 = vals[(p*r + q*c + o) mod 3] (p,q는 1 또는 2 → 줄마다 한 번씩), 안 쓰는 속성은 고정
    spec[a] = attrs.includes(a) ? { vals, p: R.int(1, 2), q: R.int(1, 2), o: R.int(0, 2) } : { vals: [vals[0], vals[0], vals[0]], p: 0, q: 0, o: 0 };
  }
  const cell = (r, c) => Object.fromEntries(Object.entries(spec).map(([a, x]) => [a, x.vals[(x.p * r + x.q * c + x.o) % 3]]));
  const cells = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (r < 2 || c < 2) cells.push(cell(r, c));
  const ans = cell(2, 2);
  const nOpt = d <= 2 ? 5 : 6, opts = [ans], key = (o) => JSON.stringify(o);
  const seen = new Set([key(ans)]);
  for (let t = 0; t < 200 && opts.length < nOpt; t++) {
    const o = { ...ans };
    const ch = R.shuffle(attrs).slice(0, d >= 4 && R() < 0.5 ? 2 : 1);
    for (const a of ch) o[a] = R.pick(spec[a].vals.filter((v) => v !== ans[a]));
    if (!seen.has(key(o))) { seen.add(key(o)); opts.push(o); }
  }
  const order = R.shuffle(range(opts.length));
  return { view: { cells, opts: order.map((i) => opts[i]) }, key: order.indexOf(0), exp: { attrs }, hint: { a: attrs[attrs.length - 1] } };
}

// --- 숫자 행렬: 줄마다 같은 규칙 a ? b = c ---
const NG_RULES = {
  sum: (a, b) => a + b, diff: (a, b) => a - b, prod: (a, b) => a * b, twoab: (a, b) => 2 * a + b,
  prodA: (a, b) => a * b - a, sqB: (a, b) => a * a + b, all: (a, b) => a * b + a + b, sqd: (a, b) => a * a - b * b, dsq: (a, b) => (a - b) * (a - b), mix: (a, b) => a * b - (a + b),
};
const NG_BY_D = [["sum", "diff"], ["prod", "twoab"], ["prodA", "sqB", "twoab"], ["all", "sqd", "dsq", "sqB"], ["all", "sqd", "mix", "dsq"]];
function genNumgrid(R, d) {
  const rule = R.pick(NG_BY_D[d - 1]), nRows = d >= 4 ? 4 : 3, rows = [];
  while (rows.length < nRows) {
    const a = R.int(2, d >= 4 ? 12 : 9), b = R.int(1, a - 1 > 0 ? a - 1 : 1);
    const c = NG_RULES[rule](a, b);
    if (c < 0 || c > 300 || rows.some((x) => x[0] === a && x[1] === b)) continue;
    rows.push([a, b, c]);
  }
  const inv = rule === "sum" || rule === "diff" || rule === "twoab";   // 앞 칸을 비워도 풀리는 규칙
  const col = inv && d >= 2 && R() < 0.5 ? R.int(0, 1) : 2;
  const ans = rows[nRows - 1][col];
  const shown = rows.map((r, i) => r.map((v, j) => (i === nRows - 1 && j === col ? null : v)));
  return { view: { rows: shown }, key: ans, exp: { rule, ans }, hint: { rule, row: rows[0] } };
}

// --- 다른 도형 하나: 5개는 같은 규칙, 1개만 어김 ---
// 도형 = k각형 안에 점 m개 (+ 바깥 점 o개 — 세지 않음) · 색/회전은 함정
function genOddfig(R, d) {
  const rule = ["even", "minus2", "sum", "sum", "sumOut"][d - 1];
  const C = R.int(7, 9);
  const mk = (good) => {
    for (let t = 0; t < 100; t++) {
      const k = R.int(3, 7); let m;
      if (rule === "even") m = 2 * R.int(0, 3) + (good ? 0 : 1);
      else if (rule === "minus2") m = k - 2 + (good ? 0 : R.pick([-1, 1]));
      else m = C - k + (good ? 0 : R.pick([-1, 1, 2]));
      if (m < 0 || m > 7) continue;
      return { k, m, o: rule === "sumOut" ? R.int(0, 3) : d >= 4 ? 0 : 0, col: d >= 4 ? R.int(0, 3) : 0, rot: d >= 3 ? R.int(0, 3) : 0 };
    }
    return null;
  };
  const figs = []; for (let i = 0; i < 5; i++) figs.push(mk(true));
  const odd = mk(false);
  if (figs.some((f) => !f) || !odd) throw new Error("oddfig gen");
  const all = R.shuffle([...figs, odd]);
  return { view: { figs: all }, key: all.indexOf(odd), exp: { rule, C }, hint: { rule } };
}

// =========================================================
// 수리
// =========================================================
// --- 숫자 피라미드: 위 칸 = 아래 두 칸의 합. 일부만 보이고 ?를 구함 ---
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i; return r; };
function rankOf(rowsM) {   // 실수 가우스 소거로 계수 (작은 행렬)
  const m = rowsM.map((r) => r.slice()); let rank = 0; const cols = m[0]?.length || 0;
  for (let c = 0; c < cols && rank < m.length; c++) {
    let p = -1, best = 1e-9; for (let r = rank; r < m.length; r++) if (Math.abs(m[r][c]) > best) { best = Math.abs(m[r][c]); p = r; }
    if (p < 0) continue; [m[rank], m[p]] = [m[p], m[rank]];
    for (let r = 0; r < m.length; r++) if (r !== rank) { const f = m[r][c] / m[rank][c]; for (let k = c; k < cols; k++) m[r][k] -= f * m[rank][k]; }
    rank++;
  }
  return rank;
}
function genPyramid(R, d) {
  const n = [3, 4, 4, 5, 5][d - 1];
  const bottom = range(n).map(() => R.int(d >= 4 ? -4 : 1, d >= 3 ? 15 : 9));
  const rows = [bottom]; while (rows[0].length > 1) { const b = rows[0]; rows.unshift(range(b.length - 1).map((i) => b[i] + b[i + 1])); }
  // rows[0] = 꼭대기. 칸 (r,i)의 계수: 아래줄 b_j 에 대해 binom(n-1-r, j-i)
  const coef = (r, i) => range(n).map((j) => (j - i >= 0 && j - i <= n - 1 - r ? binom(n - 1 - r, j - i) : 0));
  const all = []; for (let r = 0; r < n; r++) for (let i = 0; i <= r; i++) all.push([r, i]);
  const q = d <= 1 ? [0, 0] : d === 2 ? [1, R.int(0, 1)] : [n - 1, R.int(0, n - 1)];
  let shown = all.filter(([r, i]) => !(r === q[0] && i === q[1]));
  const minShow = [n, n, n, n, n][d - 1];
  for (const cell of R.shuffle(shown.slice())) {
    if (shown.length <= minShow) break;
    if (d <= 1 && cell[0] === n - 1) continue;   // 쉬움: 맨 아래는 다 보여 줌
    const next = shown.filter((x) => x !== cell);
    if (rankOf(next.map(([r, i]) => coef(r, i))) === n) shown = next;
  }
  if (rankOf(shown.map(([r, i]) => coef(r, i))) !== n) throw new Error("pyramid gen");
  const set = new Set(shown.map(([r, i]) => r + ":" + i));
  const cells = rows.map((row, r) => row.map((v, i) => (set.has(r + ":" + i) ? v : null)));
  return { view: { n, cells, q }, key: rows[q[0]][q[1]], exp: { rows }, hint: { r: q[0] } };
}

// --- 마방진: 가로·세로·대각선 합이 모두 같게 남은 수를 채우기 ---
const MAGIC_BASE = [[2, 7, 6], [9, 5, 1], [4, 3, 8]];
function magicVariants() {
  const out = []; let g = MAGIC_BASE.map((r) => r.slice());
  const rot = (m) => m[0].map((_, c) => m.map((r) => r[c]).reverse());
  for (let f = 0; f < 2; f++) { for (let k = 0; k < 4; k++) { out.push(g.flat()); g = rot(g); } g = g.map((r) => r.slice().reverse()); }
  return out;
}
function genMagic(R, d) {
  const vars = magicVariants(), base = R.pick(vars);
  const s = d <= 2 ? 0 : R.int(1, 9), t = d <= 2 ? 1 : R.pick([2, 3, 4, 5]);
  const sol = base.map((v) => s + (v - 1) * t + (d <= 2 ? 1 : 0));
  const nGiven = [4, 3, 3, 2, 2][d - 1];
  for (let tries = 0; tries < 200; tries++) {
    const pos = R.shuffle(range(9)).slice(0, nGiven);
    if (d >= 4 && pos.includes(4)) continue;   // 어려움: 가운데는 안 보여 줌
    const fits = vars.filter((vv) => pos.every((p) => vv[p] === base[p]));
    if (fits.length !== 1) continue;
    const g = range(9).map((i) => (pos.includes(i) ? sol[i] : 0));
    const pool = R.shuffle(sol.filter((_, i) => !pos.includes(i)));
    return { view: { g, pool, sum: sol[0] + sol[1] + sol[2], showSum: d <= 3 }, key: sol, exp: { sol }, hint: { center: sol[4] } };
  }
  throw new Error("magic gen");
}
function magicOk(v, ans) {
  const a = arrOf(ans, 9); if (!a) return false;
  const x = a.map(Number);
  for (let i = 0; i < 9; i++) if (v.g[i] && v.g[i] !== x[i]) return false;
  const need = [...v.g.filter((y) => y), ...v.pool].sort((p, q) => p - q);
  if (!same(x.slice().sort((p, q) => p - q), need)) return false;
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const sums = L.map((l) => l.reduce((s2, i) => s2 + x[i], 0));
  return sums.every((q) => q === sums[0]);
}

// --- 연산 기호 넣기: 숫자 사이에 + − × ÷ 를 넣어 결과 맞추기 (곱셈·나눗셈 먼저) ---
export function opsEval(nums, ops) {
  if (!Array.isArray(ops) || ops.length !== nums.length - 1) return null;
  const v = [nums[0]], o = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i], b = nums[i + 1];
    if (!["+", "-", "*", "/"].includes(op)) return null;
    if (op === "*" || op === "/") { const a = v.pop(); if (op === "/" && (b === 0 || a % b !== 0)) return null; v.push(op === "*" ? a * b : a / b); }
    else { v.push(b); o.push(op); }
  }
  let r = v[0]; for (let i = 0; i < o.length; i++) r = o[i] === "+" ? r + v[i + 1] : r - v[i + 1];
  return r;
}
function genOps(R, d) {
  const n = [3, 4, 4, 5, 5][d - 1];
  const OPS = d <= 1 ? ["+", "-", "*"] : ["+", "-", "*", "/"];
  for (let t = 0; t < 500; t++) {
    const nums = range(n).map(() => R.int(1, d >= 4 ? 12 : 9));
    const ops = range(n - 1).map(() => R.pick(OPS));
    if (d >= 3 && !ops.some((o) => o === "*" || o === "/")) continue;
    if (d >= 4 && !(ops.includes("/") || ops.filter((o) => o === "*").length >= 2)) continue;
    const r = opsEval(nums, ops);
    if (r == null || !isInt(r) || r < 0 || r > 150) continue;
    // 정답 개수 세기 (너무 많으면 쉬움)
    let sols = 0; const all = (k, cur) => { if (k === n - 1) { if (opsEval(nums, cur) === r) sols++; return; } for (const op of OPS) all(k + 1, [...cur, op]); }; all(0, []);
    if (sols > [6, 4, 3, 2, 2][d - 1]) continue;
    return { view: { nums, target: r, ops: OPS }, key: ops, exp: { ops }, hint: { first: ops[0] } };
  }
  throw new Error("ops gen");
}

// =========================================================
// 공간
// =========================================================
// --- 종이 접어 구멍 뚫기 (8×8 칸 종이, 반으로 접기 1~3번 → 구멍 → 펼친 모양 고르기) ---
const FOLD_DIRS = ["L", "R", "T", "B"];   // L: 왼쪽을 오른쪽 위로 접음 …
function foldSim(folds) {
  let reg = [0, 8, 0, 8]; const regs = [reg.slice()], axes = [];
  for (const f of folds) {
    const [x0, x1, y0, y1] = reg, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (f === "L") { axes.push(["x", mx]); reg = [mx, x1, y0, y1]; }
    else if (f === "R") { axes.push(["x", mx]); reg = [x0, mx, y0, y1]; }
    else if (f === "T") { axes.push(["y", my]); reg = [x0, x1, my, y1]; }
    else { axes.push(["y", my]); reg = [x0, x1, y0, my]; }
    regs.push(reg.slice());
  }
  return { regs, axes };
}
const holeKey = (hs) => JSON.stringify(hs.map((h) => h.join(",")).sort());
function unfoldHoles(punch, axes, skip = -1, swapAxis = -1) {
  let hs = punch.map((p) => p.slice());
  for (let k = axes.length - 1; k >= 0; k--) {
    if (k === skip) continue;
    let [ax, m] = axes[k]; if (k === swapAxis) ax = ax === "x" ? "y" : "x";
    const add = hs.map(([x, y]) => (ax === "x" ? [2 * m - 1 - x, y] : [x, 2 * m - 1 - y])).filter(([x, y]) => x >= 0 && y >= 0 && x < 8 && y < 8);
    hs = [...hs, ...add];
  }
  const seen = new Set(); return hs.filter((h) => { const k = h.join(","); if (seen.has(k)) return false; seen.add(k); return true; });
}
function genFold(R, d) {
  for (let t = 0; t < 200; t++) {
    const nf = [1, 2, 2, 3, 3][d - 1], folds = [];
    for (let i = 0; i < nf; i++) folds.push(R.pick(FOLD_DIRS));
    const { regs, axes } = foldSim(folds);
    const reg = regs[regs.length - 1];
    if (reg[1] - reg[0] < 1 || reg[3] - reg[2] < 1) continue;
    const np = d >= 3 ? 2 : 1, punch = [];
    while (punch.length < np) { const p = [R.int(reg[0], reg[1] - 1), R.int(reg[2], reg[3] - 1)]; if (!punch.some((q) => q[0] === p[0] && q[1] === p[1])) punch.push(p); if (reg[1] - reg[0] === 1 && reg[3] - reg[2] === 1) break; }
    const ans = unfoldHoles(punch, axes);
    const cand = [];
    for (let k = 0; k < axes.length; k++) { cand.push(unfoldHoles(punch, axes, k)); cand.push(unfoldHoles(punch, axes, -1, k)); }
    cand.push(ans.map(([x, y]) => [7 - x, y]), ans.map(([x, y]) => [x, 7 - y]), ans.map(([x, y]) => [Math.min(7, x + 1), y]), ans.map(([x, y]) => [x, Math.max(0, y - 1)]));
    const opts = [ans], seen = new Set([holeKey(ans)]);
    for (const c of R.shuffle(cand)) { if (opts.length >= 5) break; const k = holeKey(c); if (!seen.has(k) && c.length) { seen.add(k); opts.push(c); } }
    if (opts.length < 5) continue;
    const order = R.shuffle(range(5));
    return { view: { folds, regs, punch, opts: order.map((i) => opts[i]) }, key: order.indexOf(0), exp: { n: ans.length }, hint: { last: folds[folds.length - 1] } };
  }
  throw new Error("fold gen");
}

// --- 쌓기나무 (위에서 본 높이 지도 → 보이는 그림으로 세기) ---
function genBlocks(R, d) {
  const w = [3, 3, 4, 4, 5][d - 1], h = [3, 4, 4, 4, 4][d - 1], maxH = d >= 5 ? 4 : 3;
  for (let t = 0; t < 100; t++) {
    const hts = range(w * h).map(() => (R() < 0.15 ? 0 : R.int(1, maxH)));
    const total = hts.reduce((a, b) => a + b, 0);
    if (total < w * h) continue;
    const ask = d === 4 ? "fill" : "all";
    const H = Math.max(...hts);
    const key = ask === "fill" ? w * h * H - total : total;
    return { view: { w, h, hts, ask, H }, key, exp: { total, H }, hint: { row: hts.slice(0, w) } };
  }
  throw new Error("blocks gen");
}
// --- 쌓기나무 옆모습: 앞·오른쪽·왼쪽·뒤에서 본 모양 고르기 ---
export function sideProfile(w, h, hts, side) {
  if (side === "front") return range(w).map((x) => Math.max(...range(h).map((y) => hts[y * w + x])));
  if (side === "back") return range(w).map((x) => Math.max(...range(h).map((y) => hts[y * w + x]))).reverse();
  if (side === "right") return range(h).map((y) => Math.max(...range(w).map((x) => hts[y * w + x]))).reverse();
  return range(h).map((y) => Math.max(...range(w).map((x) => hts[y * w + x])));   // left
}
function genViews(R, d) {
  const w = [3, 3, 4, 4, 4][d - 1], h = [3, 3, 3, 4, 4][d - 1];
  for (let t = 0; t < 200; t++) {
    const hts = range(w * h).map(() => (R() < 0.12 ? 0 : R.int(1, d >= 4 ? 4 : 3)));
    const side = d <= 2 ? "front" : R.pick(d >= 4 ? ["left", "back", "right"] : ["right", "front"]);
    const ans = sideProfile(w, h, hts, side);
    const cand = ["front", "back", "left", "right"].filter((s) => s !== side).map((s) => sideProfile(w, h, hts, s));
    cand.push(ans.slice().reverse());
    for (let k = 0; k < 4; k++) { const c = ans.slice(); const i = R.int(0, c.length - 1); c[i] = Math.max(0, c[i] + R.pick([-1, 1])); cand.push(c); }
    const opts = [ans], seen = new Set([JSON.stringify(ans)]);
    for (const c of cand) { if (opts.length >= 5) break; const k = JSON.stringify(c); if (!seen.has(k) && c.some((v) => v > 0)) { seen.add(k); opts.push(c); } }
    if (opts.length < 5) continue;
    const order = R.shuffle(range(5));
    return { view: { w, h, hts, side, opts: order.map((i) => opts[i]) }, key: order.indexOf(0), exp: { side }, hint: { side } };
  }
  throw new Error("views gen");
}

// --- 주사위 전개도: 접었을 때 나올 수 있는 주사위 고르기 ---
const NETS = [
  [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]], [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2]], [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]], [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [3, 2]], [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2]], [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]], [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [2, 2]], [[1, 0], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2]],
];
const neg = (v) => v.map((x) => -x);
const det3 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
export function netFold(cells) {   // 칸마다 바깥쪽 법선 (화면 x 오른쪽, 화면 위 = +y, 보는 쪽 +z, 종이는 아래로 접음)
  const key = (c) => c.join(","), at = new Map(cells.map((c, i) => [key(c), i])), out = new Array(cells.length);
  out[0] = { n: [0, 0, 1], ex: [1, 0, 0], ey: [0, 1, 0] };
  const q = [0];
  while (q.length) {
    const i = q.shift(), [x, y] = cells[i], f = out[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
      const j = at.get(key([x + dx, y + dy])); if (j == null || out[j]) continue;
      let g;
      if (dx === 1) g = { n: f.ex, ex: neg(f.n), ey: f.ey };
      else if (dx === -1) g = { n: neg(f.ex), ex: f.n, ey: f.ey };
      else if (dy === -1) g = { n: f.ey, ex: f.ex, ey: neg(f.n) };   // 화면 위쪽(행 -1)
      else g = { n: neg(f.ey), ex: f.ex, ey: f.n };
      out[j] = g; q.push(j);
    }
  }
  return out.map((o) => o.n);
}
// 접은 주사위에서 보일 수 있는 [위, 왼쪽, 오른쪽] 모든 조합
export function diceViews(normals, syms) {
  const res = [], find = (v) => normals.findIndex((n) => n[0] === v[0] && n[1] === v[1] && n[2] === v[2]);
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    let A = [sx, 0, 0], B = [0, sy, 0], C = [0, 0, sz];
    if (det3(A, B, C) < 0) [B, C] = [C, B];
    const tri = [A, B, C].map((v) => syms[find(v)]);
    res.push(tri, [tri[1], tri[2], tri[0]], [tri[2], tri[0], tri[1]]);
  }
  return res;
}
function genDice(R, d) {
  const cells = R.pick(NETS).map((c) => c.slice());
  const SY = R.shuffle(range(8)).slice(0, 6);
  const order = R.shuffle(range(6)), syms = order.map((i) => SY[i]);
  const normals = netFold(cells), valid = diceViews(normals, syms), vk = new Set(valid.map((v) => v.join(",")));
  const opp = (a, b) => { const i = syms.indexOf(a), j = syms.indexOf(b); return normals[i].every((x, k) => x === -normals[j][k]); };
  const ans = R.pick(valid);
  const wrong = [];
  for (let t = 0; t < 400 && wrong.length < 3; t++) {
    let w;
    if (d >= 3 && R() < 0.6) { const v = R.pick(valid); w = [v[0], v[2], v[1]]; }   // 거울상(순서 뒤집힘)
    else { const a = R.pick(syms); const b = syms.find((s) => s !== a && opp(a, s)); const c = R.pick(syms.filter((s) => s !== a && s !== b)); w = R.shuffle([a, b, c]); }
    const k = w.join(",");
    if (vk.has(k) || wrong.some((x) => x.join(",") === k) || k === ans.join(",")) continue;
    wrong.push(w);
  }
  if (wrong.length < 3) throw new Error("dice gen");
  const opts = [ans, ...wrong], ord = R.shuffle(range(4));
  return { view: { cells, syms, opts: ord.map((i) => opts[i]) }, key: ord.indexOf(0), exp: { opp: range(6).map((i) => syms[normals.findIndex((n) => n.every((x, k) => x === -normals[i][k]))]) }, hint: { mirror: d >= 3 } };
}

// =========================================================
// 언어 (문장은 화면이 언어별로 만듦 — 서버는 숫자만)
// =========================================================
// --- 공통점 고르기: [단어1, 단어2, 정답, 오답3, 난이도] × [ko, ja, en] ---
export const COMMON = [
  [["펭귄", "ペンギン", "penguin"], ["타조", "ダチョウ", "ostrich"], ["날지 못하는 새", "飛べない鳥", "flightless birds"], [["물에 사는 동물", "水に住む動物", "water animals"], ["추운 곳에 사는 동물", "寒い所の動物", "polar animals"], ["알을 낳지 않는 동물", "卵を産まない動物", "animals that don't lay eggs"]], 1],
  [["고래", "クジラ", "whale"], ["박쥐", "コウモリ", "bat"], ["포유류", "哺乳類", "mammals"], [["물고기", "魚", "fish"], ["새", "鳥", "birds"], ["밤에만 움직이는 동물", "夜だけ動く動物", "night-only animals"]], 1],
  [["토마토", "トマト", "tomato"], ["오이", "きゅうり", "cucumber"], ["식물의 열매", "植物の実", "fruits of a plant (botanically)"], [["뿌리채소", "根菜", "root vegetables"], ["잎채소", "葉物野菜", "leafy greens"], ["곡식", "穀物", "grains"]], 3],
  [["시계", "時計", "clock"], ["달력", "カレンダー", "calendar"], ["시간을 알려 줌", "時間を知らせる", "they tell time"], [["벽에 거는 물건", "壁に掛ける物", "things you hang on walls"], ["숫자가 적혀 있음", "数字が書いてある", "they have numbers"], ["전기가 필요함", "電気が必要", "need electricity"]], 2],
  [["지도", "地図", "map"], ["악보", "楽譜", "sheet music"], ["기호로 정보를 나타냄", "記号で情報を表す", "they encode info in symbols"], [["종이로 만듦", "紙でできている", "made of paper"], ["길을 알려 줌", "道を教える", "show the way"], ["음악과 관련", "音楽に関係", "music-related"]], 4],
  [["씨앗", "種", "seed"], ["알", "卵", "egg"], ["새 생명이 시작됨", "新しい命が始まる", "new life starts there"], [["둥근 모양", "丸い形", "round shape"], ["먹을 수 있음", "食べられる", "edible"], ["껍질이 단단함", "殻が固い", "hard shell"]], 2],
  [["거울", "鏡", "mirror"], ["메아리", "こだま", "echo"], ["되돌려 보냄(반사)", "跳ね返す（反射）", "they send things back (reflection)"], [["소리를 냄", "音を出す", "make sounds"], ["유리로 만듦", "ガラス製", "made of glass"], ["산에 있음", "山にある", "found in mountains"]], 4],
  [["뿌리", "根", "root"], ["기초", "土台", "foundation"], ["아래에서 떠받침", "下から支える", "support from below"], [["땅속에 있음", "地中にある", "underground"], ["나무로 만듦", "木製", "made of wood"], ["물을 빨아들임", "水を吸う", "absorb water"]], 4],
  [["연필", "鉛筆", "pencil"], ["분필", "チョーク", "chalk"], ["쓸수록 닳음", "使うほど減る", "wear down as you use them"], [["나무로 만듦", "木製", "made of wood"], ["흰색", "白い", "white"], ["지울 수 없음", "消せない", "can't be erased"]], 3],
  [["번개", "稲妻", "lightning"], ["천둥", "雷鳴", "thunder"], ["같은 현상의 빛과 소리", "同じ現象の光と音", "light and sound of one event"], [["비가 올 때만", "雨の時だけ", "only when raining"], ["무서운 것", "怖いもの", "scary things"], ["하늘의 색", "空の色", "sky colors"]], 3],
  [["나이테", "年輪", "tree rings"], ["주름", "しわ", "wrinkles"], ["시간(나이)이 쌓인 흔적", "時間（年齢）の跡", "marks left by time"], [["나무에 생김", "木にできる", "appear on trees"], ["둥근 무늬", "丸い模様", "round patterns"], ["피부에 생김", "肌にできる", "appear on skin"]], 4],
  [["열쇠", "鍵", "key"], ["비밀번호", "パスワード", "password"], ["허락된 사람만 열게 함", "許された人だけ開けられる", "only allow the right person in"], [["쇠로 만듦", "鉄製", "made of metal"], ["숫자로 됨", "数字でできている", "made of numbers"], ["잃어버리기 쉬움", "なくしやすい", "easy to lose"]], 3],
  [["눈", "雪", "snow"], ["소금", "塩", "salt"], ["흰 결정", "白い結晶", "white crystals"], [["바다에서 옴", "海から来る", "come from the sea"], ["차가움", "冷たい", "cold"], ["녹지 않음", "溶けない", "don't melt"]], 3],
  [["다리", "橋", "bridge"], ["통역사", "通訳者", "interpreter"], ["양쪽을 이어 줌", "両側をつなぐ", "connect two sides"], [["강 위에 있음", "川の上にある", "over rivers"], ["사람", "人", "people"], ["말을 함", "話す", "talk"]], 5],
  [["백신", "ワクチン", "vaccine"], ["소방 훈련", "避難訓練", "fire drill"], ["미리 대비함", "前もって備える", "preparing in advance"], [["병원에서 함", "病院でする", "done at hospitals"], ["아픔", "痛い", "painful"], ["학교에서 함", "学校でする", "done at school"]], 5],
  [["그림자", "影", "shadow"], ["메아리", "こだま", "echo"], ["원본을 따라 하는 것", "元をまねるもの", "copies of an original"], [["어두움", "暗い", "dark"], ["소리", "音", "sound"], ["밤에만 생김", "夜だけできる", "only at night"]], 5],
  [["화석", "化石", "fossil"], ["일기", "日記", "diary"], ["과거를 기록함", "過去を記録する", "record the past"], [["돌로 됨", "石でできている", "made of stone"], ["매일 씀", "毎日書く", "written daily"], ["박물관에 있음", "博物館にある", "kept in museums"]], 4],
  [["씨름", "相撲", "sumo"], ["줄다리기", "綱引き", "tug of war"], ["힘으로 겨룸", "力で競う", "contests of strength"], [["공을 씀", "ボールを使う", "use a ball"], ["혼자 함", "一人でする", "done alone"], ["물에서 함", "水中でする", "done in water"]], 2],
  [["벌", "ハチ", "bee"], ["개미", "アリ", "ant"], ["무리 지어 역할을 나눔", "群れで役割を分ける", "live in groups with roles"], [["날 수 있음", "飛べる", "can fly"], ["꿀을 만듦", "蜜を作る", "make honey"], ["다리가 4개", "足が4本", "four legs"]], 3],
  [["시소", "シーソー", "seesaw"], ["저울", "天秤", "balance scale"], ["가운데를 받침점으로 기울어짐", "真ん中を支点に傾く", "tilt around a center pivot"], [["놀이터에 있음", "公園にある", "found in playgrounds"], ["무게를 잼", "重さを量る", "measure weight"], ["두 사람이 필요함", "2人必要", "need two people"]], 4],
  [["사막", "砂漠", "desert"], ["남극", "南極", "Antarctica"], ["비(강수량)가 아주 적음", "雨（降水量）がとても少ない", "very little precipitation"], [["아주 더움", "とても暑い", "very hot"], ["모래가 많음", "砂が多い", "lots of sand"], ["펭귄이 삶", "ペンギンがいる", "penguins live there"]], 5],
  [["우유", "牛乳", "milk"], ["달걀", "卵", "egg"], ["동물에게서 얻는 음식", "動物から得る食べ物", "food we get from animals"], [["흰색", "白い", "white"], ["아침에 먹음", "朝食べる", "eaten at breakfast"], ["액체", "液体", "liquid"]], 1],
  [["나침반", "方位磁針", "compass"], ["북극성", "北極星", "North Star"], ["방향(북쪽)을 알려 줌", "方角（北）を教える", "show direction (north)"], [["밤에 보임", "夜に見える", "visible at night"], ["바늘이 있음", "針がある", "have a needle"], ["하늘에 있음", "空にある", "in the sky"]], 3],
  [["스펀지", "スポンジ", "sponge"], ["뇌", "脳", "brain"], ["받아들여 흡수함", "吸収する", "they absorb things"], [["부드러움", "柔らかい", "soft"], ["구멍이 많음", "穴が多い", "full of holes"], ["물에 뜸", "水に浮く", "float on water"]], 5],
];
function genCommon(R, d) {
  const pool = range(COMMON.length).filter((i) => Math.abs(COMMON[i][4] - d) <= 1);
  const i = R.pick(pool.length ? pool : range(COMMON.length));
  const ord = R.shuffle(range(4));
  return { view: { i, ord }, key: ord.indexOf(0), exp: { i }, hint: { i } };
}

// --- 요일 꼬기: 어제·내일·N일 전후가 섞인 문장 → 오늘(또는 그날) 요일 ---
// 요일: 0 월 … 6 일 · 월 길이(평년)
const MONTH_LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DAYOFF = { yday: -1, tmr: 1, dby: -2, dat: 2 };   // 어제·내일·그제·모레
function genDays(R, d) {
  const mod7 = (x) => ((x % 7) + 7) % 7;
  if (d >= 3 && R() < (d >= 4 ? 0.6 : 0.4)) {   // 날짜 → 요일
    const m1 = R.int(0, 11), d1 = R.int(1, MONTH_LEN[m1]);
    let m2 = R.int(0, 11), d2 = R.int(1, MONTH_LEN[m2]);
    if (m2 === m1) m2 = (m2 + R.int(2, 7)) % 12, d2 = Math.min(d2, MONTH_LEN[m2]);
    const doy = (m, dd) => MONTH_LEN.slice(0, m).reduce((a, b) => a + b, 0) + dd;
    const w1 = R.int(0, 6), w2 = mod7(w1 + doy(m2, d2) - doy(m1, d1));
    return { view: { k: "date", m1: m1 + 1, d1, w1, m2: m2 + 1, d2 }, key: w2, exp: { gap: doy(m2, d2) - doy(m1, d1) }, hint: { gap: doy(m2, d2) - doy(m1, d1) } };
  }
  const n = [1, 2, 3, 4, 5][d - 1], chain = [];
  for (let i = 0; i < n; i++) chain.push(R() < 0.5 ? R.pick(Object.keys(DAYOFF)) : (R() < 0.5 ? -1 : 1) * R.int(2, d >= 4 ? 20 : 9));
  const off = chain.reduce((s, c) => s + (typeof c === "string" ? DAYOFF[c] : c), 0);
  const w = R.int(0, 6);   // 문장 끝 날의 요일
  return { view: { k: "chain", chain, w }, key: mod7(w - off), exp: { off }, hint: { off } };
}

// --- 방향 감각: 돌기·걷기 지시 → 지금 보는 방향 / 출발점의 방향 (8방위 0 북 … 7 북서) ---
function genCompass(R, d) {
  const steps = [3, 4, 5, 6, 7][d - 1];
  for (let t = 0; t < 300; t++) {
    let face = R.pick([0, 2, 4, 6]), x = 0, y = 0;
    const start = face, cmds = [];
    const ask = d >= 3 && R() < 0.55 ? "home" : "face";
    for (let i = 0; i < steps; i++) {
      const r = R();
      if (ask === "home" && r < 0.5) { const n = R.int(1, 5); cmds.push(["go", n]); const dx = [0, 1, 1, 1, 0, -1, -1, -1][face], dy = [1, 1, 0, -1, -1, -1, 0, 1][face]; x += dx * n; y += dy * n; }
      else { const turns = ask === "home" ? [2, -2, 4] : d >= 3 ? [1, -1, 2, -2, 3, -3, 4] : [2, -2, 4]; const pv = cmds.length && cmds[cmds.length - 1][0] === "turn" ? cmds[cmds.length - 1][1] : 0; let tt; do tt = R.pick(turns); while (pv && (tt === -pv || (tt === 4 && pv === 4))); cmds.push(["turn", tt]); face = (((face + tt) % 8) + 8) % 8; }
    }
    if (ask === "face") return { view: { start, cmds, ask }, key: face, exp: { face }, hint: { face } };
    if (x === 0 && y === 0) continue;
    if (!(x === 0 || y === 0 || Math.abs(x) === Math.abs(y))) continue;
    const ang = Math.atan2(-x, -y);   // 지금 위치에서 출발점 쪽 (북 = +y)
    const dir = (((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8);
    if (!cmds.some((c) => c[0] === "go")) continue;
    return { view: { start, cmds, ask }, key: dir, exp: { x, y }, hint: { x, y } };
  }
  throw new Error("compass gen");
}

// =========================================================
// 기억
// =========================================================
function genCorsi(R, d) {
  const pts = []; for (let t = 0; t < 500 && pts.length < 9; t++) { const p = [R.int(5, 95), R.int(5, 95)]; if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 22)) pts.push(p); }
  const len = [4, 5, 6, 7, 8][d - 1], back = d >= 3, seq = [];
  while (seq.length < len) { const k = R.int(0, pts.length - 1); if (k !== seq[seq.length - 1]) seq.push(k); }
  return { view: { pts, seq, back, show: [700, 650, 600, 550, 500][d - 1] }, key: back ? seq.slice().reverse() : seq, exp: { seq, back }, hint: { first: (back ? seq.slice().reverse() : seq)[0] } };
}
function genPairs(R, d) {
  const np = [6, 6, 8, 8, 10][d - 1];
  const kinds = R.shuffle(range(12)).slice(0, np);
  const cards = R.shuffle([...kinds, ...kinds]);
  return { view: { cards, limit: np + [10, 8, 7, 6, 6][d - 1], peek: d <= 1 ? 1500 : d === 2 ? 1000 : 0 }, key: np, exp: { np }, hint: { np } };
}
export function pairsReplay(v, flips) {
  if (!Array.isArray(flips)) return { ok: false, moves: 0 };
  const gone = new Set(); let moves = 0;
  for (let i = 0; i + 1 < flips.length; i += 2) {
    const a = Number(flips[i]), b = Number(flips[i + 1]);
    if (!isInt(a) || !isInt(b) || a === b || gone.has(a) || gone.has(b) || a < 0 || b < 0 || a >= v.cards.length || b >= v.cards.length) return { ok: false, moves };
    moves++;
    if (moves > v.limit) return { ok: false, moves };
    if (v.cards[a] === v.cards[b]) { gone.add(a); gone.add(b); }
  }
  return { ok: gone.size === v.cards.length, moves, found: gone.size / 2 };
}
function genChange(R, d) {
  const n = [9, 12, 16, 16, 20][d - 1], cols = [3, 4, 4, 4, 5][d - 1], nc = [1, 1, 2, 2, 3][d - 1];
  const S = d >= 4 ? 10 : 8;
  const a = range(n).map(() => R.int(0, S - 1));
  const b = a.slice(), changed = R.shuffle(range(n)).slice(0, nc);
  for (const i of changed) { let v; do v = R.int(0, S - 1); while (v === a[i]); b[i] = v; }
  return { view: { a, b, cols, show: [3500, 3000, 3500, 3000, 3500][d - 1], nc }, key: changed.sort((x, y) => x - y), exp: { changed }, hint: { row: Math.floor(changed[0] / cols) } };
}

// =========================================================
// 문제 해결
// =========================================================
// --- 하노이 탑 (원판 크기 0=가장 작음, pos[i] = i번 원판이 있는 막대) ---
function hanoiOpt(pos, target) {   // 모두 target 막대로 옮기는 최소 횟수
  let moves = 0, tgt = target;
  for (let k = pos.length - 1; k >= 0; k--) { if (pos[k] !== tgt) { moves += 2 ** k; tgt = 3 - pos[k] - tgt; } }
  return moves;
}
function genHanoi(R, d) {
  const n = [3, 4, 5, 5, 6][d - 1];
  for (let t = 0; t < 50; t++) {
    const pos = d <= 3 ? new Array(n).fill(0) : range(n).map(() => R.int(0, 2));
    const opt = hanoiOpt(pos, 2);
    if (opt < [5, 10, 20, 12, 25][d - 1]) continue;
    return { view: { n, pos, limit: opt + [4, 3, 2, 2, 1][d - 1] }, key: opt, exp: { opt }, hint: { opt } };
  }
  throw new Error("hanoi gen");
}
function hanoiOk(v, moves) {
  if (!Array.isArray(moves) || moves.length > v.limit) return false;
  const pegs = [[], [], []]; for (let k = v.n - 1; k >= 0; k--) pegs[v.pos[k]].push(k);
  for (const m of moves) {
    const a = Number(m?.[0]), b = Number(m?.[1]);
    if (![0, 1, 2].includes(a) || ![0, 1, 2].includes(b) || a === b || !pegs[a].length) return false;
    const top = pegs[a][pegs[a].length - 1];
    if (pegs[b].length && pegs[b][pegs[b].length - 1] < top) return false;
    pegs[b].push(pegs[a].pop());
  }
  return pegs[2].length === v.n;
}
// --- 물통 옮겨 담기 (붓기만 가능, 한쪽이 비거나 다른 쪽이 찰 때까지) ---
export function jugPour(cap, st, a, b) { const s = st.slice(); const x = Math.min(s[a], cap[b] - s[b]); s[a] -= x; s[b] += x; return s; }
function jugGoal(goal, s) { return goal.k === "any" ? s.includes(goal.t) : s.filter((x) => x === goal.t).length >= 2; }
function jugBfs(cap, start, goal) {
  const seen = new Map([[start.join(","), 0]]), q = [start];
  while (q.length) {
    const s = q.shift(), dd = seen.get(s.join(","));
    if (jugGoal(goal, s)) return dd;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const n2 = jugPour(cap, s, a, b), k = n2.join(","); if (!seen.has(k)) { seen.set(k, dd + 1); q.push(n2); } }
  }
  return -1;
}
function genJugs(R, d) {
  for (let t = 0; t < 400; t++) {
    const A = R.int(d >= 3 ? 9 : 7, d >= 4 ? 16 : 12), B = R.int(4, A - 2), Cc = R.int(2, B - 1);
    const cap = [A, B, Cc], start = [A, 0, 0];
    const goal = d >= 4 && A % 2 === 0 ? { k: "split", t: A / 2 } : { k: "any", t: R.int(1, A - 1) };
    if (goal.k === "any" && (goal.t === B || goal.t === Cc || goal.t === A - B || goal.t === A - Cc)) continue;   // 한 번에 되는 건 빼기
    const opt = jugBfs(cap, start, goal);
    if (opt < [3, 4, 5, 6, 7][d - 1] || opt > 14) continue;
    return { view: { cap, start, goal, limit: opt + [3, 2, 2, 1, 1][d - 1] }, key: opt, exp: { opt }, hint: { opt } };
  }
  throw new Error("jugs gen");
}
function jugsOk(v, moves) {
  if (!Array.isArray(moves) || moves.length > v.limit) return false;
  let s = v.start.slice();
  for (const m of moves) { const a = Number(m?.[0]), b = Number(m?.[1]); if (![0, 1, 2].includes(a) || ![0, 1, 2].includes(b) || a === b) return false; s = jugPour(v.cap, s, a, b); }
  return jugGoal(v.goal, s);
}
// --- 상자 밀기 (거꾸로 끌어서 만든 판 → 항상 풀림) · 0 빈칸 1 벽 · 방향 U D L R ---
const DV = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
function genBoxes(R, d) {
  const W = [6, 6, 7, 7, 8][d - 1], H = [6, 6, 7, 7, 7][d - 1], nb = [1, 2, 2, 3, 3][d - 1], steps = [18, 30, 45, 60, 80][d - 1];
  for (let t = 0; t < 300; t++) {
    const map = range(W * H).map((i) => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1 || R() < 0.12 ? 1 : 0; });
    const free = range(W * H).filter((i) => !map[i]);
    if (free.length < nb + 6) continue;
    const goals = R.shuffle(free).slice(0, nb);
    let boxes = goals.slice(), pl = R.pick(free.filter((i) => !boxes.includes(i)));
    let pulls = 0, moves = 0;
    for (let s = 0; s < steps * 4 && moves < steps; s++) {
      const [dx, dy] = R.pick(Object.values(DV));
      const px = pl % W, py = (pl / W) | 0, nx = px + dx, ny = py + dy, ni = ny * W + nx;
      if (map[ni] || boxes.includes(ni)) continue;
      const bi = (py - dy) * W + (px - dx);   // 등 뒤 상자를 끌어옴
      const k = boxes.indexOf(bi);
      if (k >= 0 && R() < 0.7) { boxes = boxes.slice(); boxes[k] = pl; pulls++; }
      pl = ni; moves++;
    }
    if (pulls < nb * 2 || boxes.some((b) => goals.includes(b))) continue;
    return { view: { W, H, map, goals, boxes, pl, limit: Math.max(moves * 2, moves + 20) }, key: moves, exp: { moves }, hint: { pulls } };
  }
  throw new Error("boxes gen");
}
export function boxesReplay(v, moves) {
  if (!Array.isArray(moves) || moves.length > v.limit) return { ok: false };
  let pl = v.pl, boxes = v.boxes.slice();
  for (const m of moves) {
    const dv = DV[m]; if (!dv) return { ok: false };
    const px = pl % v.W, py = (pl / v.W) | 0, ni = (py + dv[1]) * v.W + px + dv[0];
    if (v.map[ni]) continue;
    const k = boxes.indexOf(ni);
    if (k >= 0) { const bi = (py + 2 * dv[1]) * v.W + px + 2 * dv[0]; if (v.map[bi] || boxes.includes(bi)) continue; boxes[k] = bi; }
    pl = ni;
  }
  return { ok: boxes.every((b) => v.goals.includes(b)), boxes, pl };
}

// =========================================================
// 창의·처리 속도
// =========================================================
// --- 한붓그리기: 모든 선을 한 번씩만 지나게 점을 이어 그리기 ---
function genEuler(R, d) {
  const cols = d <= 2 ? 3 : 4, rows = d <= 3 ? 3 : 4, E = [6, 8, 10, 12, 14][d - 1];
  const P = range(cols * rows).map((i) => [i % cols, (i / cols) | 0]);
  const blocked = (a, b) => P.some((p, k) => k !== a && k !== b && (p[0] - P[a][0]) * (P[b][1] - P[a][1]) === (p[1] - P[a][1]) * (P[b][0] - P[a][0]) && Math.min(P[a][0], P[b][0]) <= p[0] && p[0] <= Math.max(P[a][0], P[b][0]) && Math.min(P[a][1], P[b][1]) <= p[1] && p[1] <= Math.max(P[a][1], P[b][1]));
  const ok = (a, b) => a !== b && Math.abs(P[a][0] - P[b][0]) <= 2 && Math.abs(P[a][1] - P[b][1]) <= 2 && !blocked(a, b);
  for (let t = 0; t < 500; t++) {
    let cur = R.int(0, P.length - 1); const walk = [cur], used = new Set();
    for (let s = 0; s < E * 6 && used.size < E; s++) {
      const nxt = R.pick(range(P.length).filter((b) => ok(cur, b) && !used.has(Math.min(cur, b) + "-" + Math.max(cur, b))));
      if (nxt == null) break;
      used.add(Math.min(cur, nxt) + "-" + Math.max(cur, nxt)); walk.push(nxt); cur = nxt;
    }
    if (used.size < E) continue;
    const nodesUsed = [...new Set(walk)];
    if (nodesUsed.length < Math.min(P.length, E - 2)) continue;
    const edges = [...used].map((s) => s.split("-").map(Number));
    // 홀수 점이 2개면 출발점이 정해짐 — 어려움일수록 홀수 점 2개 판 위주
    const deg = new Map(); for (const [a, b] of edges) { deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
    const odd = [...deg].filter(([, v]) => v % 2).length;
    if (d >= 3 && odd !== 2) continue;
    return { view: { cols, rows, edges }, key: walk, exp: { odd }, hint: { start: walk[0] } };
  }
  throw new Error("euler gen");
}
function eulerOk(v, path) {
  if (!Array.isArray(path) || path.length !== v.edges.length + 1) return false;
  const left = new Set(v.edges.map(([a, b]) => Math.min(a, b) + "-" + Math.max(a, b)));
  for (let i = 1; i < path.length; i++) { const a = Number(path[i - 1]), b = Number(path[i]), k = Math.min(a, b) + "-" + Math.max(a, b); if (!left.has(k)) return false; left.delete(k); }
  return left.size === 0;
}
// --- 기호 찾기: 똑같은 방향의 기호만 빨리 모두 누르기 (돌리거나 뒤집은 건 함정) ---
function genSearch(R, d) {
  const cols = [6, 6, 7, 7, 8][d - 1], rows = [5, 6, 6, 7, 7][d - 1], n = cols * rows;
  const glyph = R.int(0, 5), tOri = R.int(0, 7);
  const k = R.int([5, 6, 7, 8, 9][d - 1], [7, 8, 9, 10, 11][d - 1]);
  const cells = range(n).map(() => { let o; do o = d <= 1 ? R.int(0, 3) * 2 : R.int(0, 7); while (o === tOri); return d <= 2 && R() < 0.4 ? [(glyph + R.int(1, 5)) % 6, R.int(0, 7)] : [glyph, o]; });
  const idx = R.shuffle(range(n)).slice(0, k).sort((a, b) => a - b);
  for (const i of idx) cells[i] = [glyph, tOri];
  return { view: { cols, rows, cells, target: [glyph, tOri] }, key: idx, exp: { k }, hint: { k } };
}

// =========================================================
// 생성·정답 확인 진입점
// =========================================================
const GEN = { latin: genLatin, nonogram: genNonogram, lights: genLights, latinfig: genLatinfig, numgrid: genNumgrid, oddfig: genOddfig, fold: genFold, blocks: genBlocks, views: genViews, dice: genDice, pyramid: genPyramid, magic: genMagic, ops: genOps, common: genCommon, days: genDays, compass: genCompass, corsi: genCorsi, pairs: genPairs, change: genChange, hanoi: genHanoi, jugs: genJugs, boxes: genBoxes, euler: genEuler, search: genSearch };

export function gen(type, d, seed) {
  const T = TYPES[type]; if (!T) throw new Error("UNKNOWN_TYPE");
  d = Math.max(1, Math.min(5, d | 0));
  const R = rng((seed >>> 0) ^ hashSeed("iq2:" + type + ":" + d));
  const g = GEN[type](R, d);
  return { type, d, area: T.area, kind: T.kind, lim: T.lim[d - 1] * 1000, view: g.view, key: g.key, exp: g.exp, hint: g.hint };
}
export function publicItem(it) {
  const v = it.type === "pairs" ? { ...it.view } : it.view;   // 카드 내용도 보내야 화면에서 뒤집을 수 있음 (1탄 기억 문항과 같은 방식)
  return { type: it.type, d: it.d, area: it.area, kind: it.kind, lim: it.lim, view: v };
}
/** 정답 확인 — ans는 화면이 보낸 것(믿지 않음) */
export function check(it, ans) {
  const v = it.view;
  try {
    switch (it.type) {
      case "latinfig": case "oddfig": case "fold": case "views": case "dice": case "common": case "days": case "compass":
        return { ok: Number(ans) === it.key, part: 0 };
      case "numgrid": case "blocks": case "pyramid":
        return { ok: String(ans ?? "").trim() !== "" && Number(ans) === it.key, part: 0 };
      case "latin": return { ok: latinOk(v, ans), part: 0 };
      case "nonogram": return { ok: nonoOk(v, ans), part: 0 };
      case "lights": return { ok: lightsOk(v, ans), part: 0 };
      case "magic": return { ok: magicOk(v, ans), part: 0 };
      case "ops": return { ok: Array.isArray(ans) && opsEval(v.nums, ans.map(String)) === v.target, part: 0 };
      case "corsi": {
        const a = (Array.isArray(ans) ? ans : []).map(Number);
        let k = 0; while (k < it.key.length && a[k] === it.key[k]) k++;
        const ok = k === it.key.length && a.length === it.key.length;
        return { ok, part: ok ? 1 : k / it.key.length };
      }
      case "pairs": { const r = pairsReplay(v, ans); return { ok: r.ok, part: r.ok ? 1 : (r.found || 0) / it.key * 0.6 }; }
      case "change": case "search": {
        const a = [...new Set((Array.isArray(ans) ? ans : []).map(Number))];
        const hit = a.filter((x) => it.key.includes(x)).length, miss = a.length - hit;
        const ok = hit === it.key.length && miss === 0;
        return { ok, part: ok ? 1 : Math.max(0, (hit - miss) / it.key.length) };
      }
      case "hanoi": return { ok: hanoiOk(v, ans), part: 0 };
      case "jugs": return { ok: jugsOk(v, ans), part: 0 };
      case "boxes": return { ok: boxesReplay(v, ans).ok, part: 0 };
      case "euler": return { ok: eulerOk(v, ans), part: 0 };
    }
  } catch { return { ok: false, part: 0 }; }
  return { ok: false, part: 0 };
}
// 해설용 정답 (제출 뒤에만 화면에 보냄)
export function revealOf(it) { return { key: it.key, exp: it.exp }; }
// 1탄 서버 코드와 맞추는 자리 (2탄은 저울·블록 은행 없음)
export function setSlideBank() {}
export function scaleWeigh() { return { ok: false, error: "BAD_ACT" }; }
