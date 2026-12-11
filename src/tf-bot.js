// =========================
// 함정 제작소 — AI 봇 (화면 = 서버 같은 파일)
// · 길 지도: 서 있는 칸마다 "방향 × 달리기 × 점프 길이" 동작을 실제 물리로 돌려 어디 내리는지 기록 → 도착까지 가장 싼 길
//   (위험한 함정 근처를 지나는 동작은 비싸게) · 한 번에 다 안 하고 조금씩 (서버·화면이 멈칫하지 않게)
// · 실행: 땅에 서면 지금 칸에서 다음 동작을 고름 → 버튼 비트를 만듦. 막히면 아무 동작
// · 고르기·설치: 잠깐 생각하는 척 기다렸다가, 길 위 가운데쯤에 설치
// =========================
import { TILE, TRAPS, PHYS } from "./tf-data.js";
import { World, IN, objRect, footprint, seededRng, standCells, tileAt, ownState, setOwnState, crusherReach } from "./tf-sim.js";
import { canPlace, canPlacePair, DANGER, ZONES, presetObjs } from "./tf-game.js";

// 동작: [방향, 달리기 스텝, 점프 스텝] (점프 0 = 걷기)
export const MACROS = [];
for (const d of [-1, 1]) { MACROS.push([d, 10, 0]); for (const j of [4, 9, 16, 40]) { MACROS.push([d, 0, j]); MACROS.push([d, 8, j]); } }
for (const j of [9, 40]) MACROS.push([0, 0, j]);
export const WAIT = MACROS.length; MACROS.push([0, 24, 0]); // 기다리기 (톱·불꽃 타이밍 맞추기)
const SKIP = new Set([...DANGER, "rportal", "smoke", "plate", "flip"]); // 길 지도에 안 넣는 것 (위험물은 따로 비용)
const key = (x, y) => y * 1000 + x;
// 생각하는 동안 미끄러지지 않게 브레이크 (실제·미리보기 같은 규칙)
const brake = (P) => (P.vx > 20 ? IN.L : P.vx < -20 ? IN.R : 0);

// 위험 상자 (이 근처를 지나면 비쌈)
function dangerBoxes(map, objs) {
  const out = [];
  for (const o of objs) {
    if (!DANGER.has(o.type) || o.gone) continue; const R = objRect(o);
    switch (o.type) {
      case "saw": out.push({ x: R.x - 3 * TILE - 4, y: R.y - 3 * TILE - 4, w: 7 * TILE + 8, h: 7 * TILE + 8, c: 250 }); break;
      case "flame": out.push({ x: R.x - 3 * TILE, y: R.y - 3 * TILE, w: 7 * TILE, h: 7 * TILE, c: 150 }); break;
      case "hammer": out.push({ x: R.x - 4 * TILE, y: R.y - 4 * TILE, w: 9 * TILE, h: 9 * TILE, c: 120 }); break;
      case "crusher": out.push({ x: R.x, y: R.y, w: R.w, h: R.h + (o.reach || 0), c: 160 }); break;
      case "hole": out.push({ x: R.x - 2 * TILE, y: R.y - 2 * TILE, w: 5 * TILE, h: 5 * TILE, c: 400 }); break;
      case "laser": case "arrow": case "rlaser": case "missile": case "ball": out.push({ x: R.x - 4, y: R.y - 4, w: R.w + 8, h: R.h + 8, c: 60 }); break;
      default: out.push({ x: R.x - 3, y: R.y - 3, w: R.w + 6, h: R.h + 6, c: 500 });
    }
  }
  return out;
}

// 동작 하나 시험: → [도착 "G" | [칸x, 칸y] | null(죽음·못 내림), 위험 비용, 스텝]
function simMacro(W, N, [d, walk, j], dx, dvx, dz, t0 = 0) {
  W.P.clear(); const P = W.addPlayer({ id: "b", idx: 0 }); P.x = N.x * TILE + 8 - P.w / 2 + dx; P.y = (N.y + 1) * TILE - P.h - 0.01; P.vx = dvx; P.ground = { x: 0, y: 0, w: 0, h: 0, o: null, one: 0 };
  W.t = t0; W.tick = 0; W.fx.length = 0; W.proj.length = 0;
  let cost = 0, steps = 0, landed = -1;
  for (let i = 0; i < 170; i++) {
    const jumping = i >= walk && i < walk + j;
    W.setInput("b", landed >= 0 ? 0 : (d < 0 ? IN.L : d > 0 ? IN.R : 0) | (jumping ? IN.J : 0)); W.step(); steps++;
    for (const b of dz) if (P.x + P.w > b.x && P.x < b.x + b.w && P.y + P.h > b.y && P.y < b.y + b.h) cost += b.c / 10;
    if (P.state === "goal") return ["G", cost, steps];
    if (P.state !== "run") return [null, cost, steps];
    if (landed < 0 && i > walk + 2 && P.ground && (j === 0 ? i >= walk : P.vy * P.g >= 0)) landed = i;
    // 내린 뒤 잠깐 손 떼고 미끄러져도 서 있나
    if (landed >= 0 && i - landed >= 10) { if (!P.ground) return [null, cost, steps]; return [[Math.floor((P.x + P.w / 2) / TILE), Math.floor((P.y + P.h - 1) / TILE)], cost, steps]; }
  }
  return [null, cost, steps];
}
// 길 지도 만들기 (발전기: 조금씩 돌리고 멈춤). 끝나면 { nodes: Map(칸 → { x, y, px, edges: [{ m, to, c }] }), dist: Map }
export function* buildGraph(map, objs) {
  const keep = objs.filter(o => !SKIP.has(o.type) && !o.gone);
  const W = new World({ map: { ...map, env: { ...map.env, lavaRise: null } }, objs: keep, players: [], seed: 1, auth: true, opts: {} });
  const dz = dangerBoxes(map, objs), wper = map.env?.wind?.per || 0; // 돌풍 맵: 어긋난 출발은 바람 센 때로 시험
  const nodes = new Map(), q = [];
  const s = map.start, sx = Math.floor(s.x / TILE), sy = Math.floor((s.y - 1) / TILE);
  const add = (x, y) => { const k = key(x, y); if (!nodes.has(k)) { nodes.set(k, { x, y, edges: [] }); q.push(k); } return k; };
  add(sx, sy);
  let work = 0;
  while (q.length) {
    const k = q.shift(), N = nodes.get(k);
    for (let mi = 0; mi < WAIT; mi++) {
      // 가운데에서 한 번 + 조금 어긋난 출발 두 번 (실제로는 딱 가운데서 출발 못 함) → 다 같은 곳에 안전히 내리면 믿을 만한 길
      let end0 = null, cost0 = 0, steps0 = 0, risky = 0;
      for (let v = 0; v < 3; v++) {
        const [res, c, st] = simMacro(W, N, MACROS[mi], v === 0 ? 0 : v === 1 ? -3 : 3, v === 0 ? 0 : v === 1 ? -25 : 25, dz, v === 0 ? 0 : wper * (v === 1 ? 0.75 : 0.25));
        work += st; if (work > 300) { work = 0; yield false; }
        if (v === 0) { if (res == null) break; end0 = res; cost0 = c; steps0 = st; }
        else if (res !== end0) risky++;
      }
      if (end0 == null) continue;
      const to = end0 === "G" ? "G" : add(end0[0], end0[1]);
      if (to !== k) N.edges.push({ m: mi, to, c: steps0 + cost0 + 6 + risky * 120 });
      if (work > 300) { work = 0; yield false; }
    }
  }
  // 도착까지 비용 (거꾸로 다익스트라, 칸 수가 적어 단순하게)
  const dist = new Map([["G", 0]]), rev = new Map();
  for (const [k, N] of nodes) for (const e of N.edges) { if (!rev.has(e.to)) rev.set(e.to, []); rev.get(e.to).push([k, e.c]); }
  const open = new Set(["G"]);
  while (open.size) {
    let best = null, bd = Infinity; for (const k of open) { const v = dist.get(k); if (v < bd) { bd = v; best = k; } }
    open.delete(best);
    for (const [from, c] of rev.get(best) || []) { const nd = bd + c; if (nd < (dist.get(from) ?? Infinity)) { dist.set(from, nd); open.add(from); } }
  }
  // 미리보기 세계: 진짜 함정 전부 (톱·불꽃이 지금 어디 있는지까지) — 봇이 "지금 뛰면 죽나"를 봄
  const PW = new World({ map, objs: objs.filter(o => !o.gone), players: [], seed: 1, auth: true, opts: {} });
  return { nodes, dist, ok: dist.has(key(sx, sy)), W, PW, dz };
}
// 한 번에 끝까지 (시험·혼자 하기 준비)
export function buildGraphNow(map, objs) { const g = buildGraph(map, objs); let r; do r = g.next(); while (!r.done); return r.value; }

// ---- 돌파 중 한 봇 ----
// 땅에 서면: 지금 상태 그대로 "6스텝 생각한 뒤 출발"을 동작마다 미리 돌려 봄 → 도착에 가장 가까운 곳에 안전히 내리는 동작
// 생각은 스텝마다 4개씩 나눠서 (한 프레임이 길어지지 않게), 동시에 생각하는 봇 수는 BotCtl이 제한
export const THINK = 8, PER = 3;
export class BotBrain {
  constructor(id, skill = 0.6, seed = 1, per = PER) { this.id = id; this.skill = skill; this.rng = seededRng(seed); this.mac = null; this.wait = 0; this.lastCell = null; this.stuck = 0; this.th = null; this.thinks = 0; this.per = per; this.think = Math.max(THINK, Math.ceil(MACROS.length / per)); }
  // slot: 이번 스텝에 생각해도 되나 (BotCtl이 정함) — 생각 중이면 계속
  wants(P) { return !this.mac && !this.th && this.wait <= 0 && P && P.state === "run" && (P.ground || P.climb); }
  input(W, P, graph, slot) {
    if (!P || P.state !== "run") { this.th = null; this.mac = null; return 0; }
    if (this.mac) return this.runMacro(P);
    if (this.th) return this.thinkStep(W, P, graph);
    if (this.wait > 0) { this.wait--; return 0; }
    if (!P.ground && !P.climb) return 0; // 공중에선 그대로
    if (!slot) return 0;
    const cx = Math.floor((P.x + P.w / 2) / TILE), cy = Math.floor((P.y + P.h - 1) / TILE), here = key(cx, cy);
    if (here === this.lastCell) this.stuck++; else { this.lastCell = here; this.stuck = 0; }
    if (!graph?.PW || this.stuck > 6) { this.stuck = 0; this.start(Math.floor(this.rng() * MACROS.length)); return this.runMacro(P); }
    this.thinks++;
    this.th = { st: ownState(P), w: P.w, h: P.h, t: W.t, tick: W.tick, proj: W.proj.map(p => ({ ...p })), opts: W.opts, here, hereD: graph.dist.get(here) ?? 1e5, mi: 0, n: 0, res: [] };
    const b = this.thinkStep(W, P, graph); return b;
  }
  thinkStep(W, P, graph) {
    const T = this.th; T.n++;
    for (let c = 0; c < this.per && T.mi < MACROS.length; c++, T.mi++) { const v = this.evalMacro(W, graph, T, T.mi); if (v != null) T.res.push([v, T.mi]); }
    if (T.mi < MACROS.length || T.n <= this.think) return brake(P); // 다 봤어도 6스텝은 채움 (미리보기와 같은 시점에 출발)
    this.th = null;
    const res = T.res; if (!res.length) { this.start(Math.floor(this.rng() * MACROS.length)); return this.runMacro(P); }
    res.sort((a, b) => a[0] - b[0]);
    const k = this.rng() < 0.7 + this.skill * 0.28 ? 0 : Math.min(res.length - 1, 1 + Math.floor(this.rng() * 2)); // 실력: 가끔 둘째·셋째 길
    this.start(res[k][1]); return this.runMacro(P);
  }
  evalMacro(W, graph, T, mi) {
    const [d, walk, j] = MACROS[mi], gW = graph.PW;
    syncObjs(gW, W);
    gW.P.clear(); const Q = gW.addPlayer({ id: "s", idx: 0 }); setOwnState(gW, Q, T.st); Q.w = T.w; Q.h = T.h; gW.t = T.t; gW.tick = T.tick; gW.fx.length = 0; gW.opts = T.opts; gW.proj = T.proj.map(p => ({ ...p })); gW.booms.length = 0; gW.dirty.clear();
    let cost = 0, out = null, landed = -1;
    for (let i = -this.think; i < 120; i++) {
      const jumping = i >= walk && i < walk + j;
      gW.setInput("s", i < 0 ? brake(Q) : landed >= 0 ? 0 : (d < 0 ? IN.L : d > 0 ? IN.R : 0) | (jumping ? IN.J : 0)); gW.step();
      if (i < 0) { if (Q.state !== "run") break; continue; }
      for (const b of graph.dz) if (Q.x + Q.w > b.x && Q.x < b.x + b.w && Q.y + Q.h > b.y && Q.y < b.y + b.h) cost += b.c / 10;
      if (Q.state === "goal") { out = -1e6 + i; break; }
      if (Q.state !== "run") break;
      if (landed < 0 && i > walk + 2 && (Q.ground || Q.climb) && (j === 0 ? i >= walk : Q.vy * Q.g >= 0)) landed = i;
      if (landed >= 0 && i - landed >= 6) { if (!Q.ground && !Q.climb) break; const k = key(Math.floor((Q.x + Q.w / 2) / TILE), Math.floor((Q.y + Q.h - 1) / TILE)); out = (graph.dist.get(k) ?? T.hereD + 400) + i + cost * 0.3 + (k === T.here ? (mi === WAIT ? 30 : 260) : 0); break; }
    }
    gW.opts = {}; gW.proj = [];
    return out;
  }
  start(mi) { const [d, walk, j] = MACROS[mi]; this.mac = { d, walk, j, i: 0 }; }
  runMacro(P) {
    const M = this.mac; const i = M.i++;
    if ((i > M.walk + 2 && (P.ground || P.climb) && (M.j === 0 ? i >= M.walk : P.vy * P.g >= 0)) || i > 170) { this.mac = null; this.wait = Math.floor((1 - this.skill) * 10 + this.rng() * 4); return 0; }
    const jumping = i >= M.walk && i < M.walk + M.j;
    return (M.d < 0 ? IN.L : M.d > 0 ? IN.R : 0) | (jumping ? IN.J : 0);
  }
}

// 미리보기 세계의 함정 상태를 진짜와 같게 (무너짐·폭발·스위치·발사)
const ST_KEYS = ["cr", "gone", "arm", "rev", "trig", "fire", "drop", "cd", "pt", "link", "link0", "slow"];
function syncObjs(gW, W) { for (const o of gW.objs) { const r = W.byId.get(o.id); if (!r) { o.gone = 1; continue; } for (const k of ST_KEYS) o[k] = r[k]; o.cdP = null; o.pressP = null; } }

// ---- 고르기·설치 (봇) ----
const ATTACK = new Set(["spike", "saw", "arrow", "flame", "laser", "hammer", "crusher", "missile", "rlaser", "mine", "ibomb", "tbomb", "cbomb", "ball", "hole"]);
export function botChoose(G, id, rng) {
  const P = G.P.get(id); const offer = P.offer || []; if (!offer.length) return 0;
  // 앞서면 공격 함정, 뒤처지면 발판·이동도 고루
  const lead = G.standings()[0]?.id === id;
  let best = 0, bs = -1; offer.forEach((t, i) => { const s = (ATTACK.has(t) ? (lead ? 2 : 1.2) : 1) * (0.6 + rng()); if (s > bs) { bs = s; best = i; } });
  return best;
}
// 길 위 가운데쯤 (출발·도착 사이) 서 있는 칸 근처에 설치
export function botPlace(G, id, rng, graph) {
  const P = G.P.get(id), type = P.pick; if (!type) return { ok: false };
  const m = G.map, cells = graph ? [...graph.nodes.values()].filter(n => graph.dist.has(key(n.x, n.y))) : standCells(m).map(([x, y]) => ({ x, y }));
  const sx = m.start.x / TILE, gx = m.goal.x / TILE, lo = Math.min(sx, gx), hi = Math.max(sx, gx);
  const mid = cells.filter(c => c.x > lo + (hi - lo) * 0.18 && c.x < lo + (hi - lo) * 0.85);
  const pool = mid.length ? mid : cells;
  const [w, h] = footprint(type, 0);
  for (let tries = 0; tries < 60 && pool.length; tries++) {
    const c = pool[Math.floor(rng() * pool.length)];
    const r = TRAPS[type].rot ? (type === "spike" || type === "spring" ? (rng() < 0.75 ? 0 : 1 + Math.floor(rng() * 3)) : Math.floor(rng() * 4)) : 0;
    let x = c.x - Math.floor(rng() * w), y;
    if (ATTACK.has(type)) y = c.y - Math.floor(rng() * 2) - (type === "crusher" || type === "ball" || type === "hammer" ? 3 : 0);
    else if (type === "plank" || type === "steel" || type === "mover" || type === "spinner" || type === "blink" || type === "fake" || type === "ghostp" || type === "ice" || type === "goo" || type === "conveyor") y = c.y - 2 - Math.floor(rng() * 3);
    else if (ZONES.has(type)) { x = c.x - 1; y = c.y - 2; }
    else y = c.y - Math.floor(rng() * 2);
    y = Math.min(y, c.y - h + 1);
    if (type === "tele") { const o = pool[Math.floor(rng() * pool.length)]; if (canPlacePair(m, G.objs, x, c.y - 1, o.x, o.y - 1).ok) return G.place(id, x, c.y - 1, 0, 0, o.x, o.y - 1); continue; }
    if (type === "wreck") { const t = G.objs.filter(o => !o.preset)[Math.floor(rng() * Math.max(1, G.objs.length))]; if (t) { const res = G.place(id, t.x - 1, t.y - 1, 0); if (res.ok) return res; } continue; }
    if (canPlace(m, G.objs, type, x, y, r).ok) return G.place(id, x, y, r);
  }
  return { ok: false };
}

// ---- 봇 지휘 (Game 하나에 하나) — 매 스텝 부름 ----
export const BOT_NAMES = [["삐약봇", "ピヨボット", "Peepbot"], ["두더지봇", "モグラボット", "Molebot"], ["점프봇", "ジャンプボット", "Hopbot"], ["꼬마봇", "チビボット", "Tinybot"], ["번개봇", "イナズマボット", "Boltbot"], ["느긋봇", "のんびりボット", "Lazybot"], ["함정봇", "ワナボット", "Trapbot"], ["깡총봇", "ピョンボット", "Bouncebot"], ["찍찍봇", "チュウボット", "Squeakbot"], ["뚝딱봇", "トンカチボット", "Fixbot"], ["말랑봇", "プニボット", "Squishbot"], ["씽씽봇", "スイスイボット", "Zoombot"]];
export class BotCtl {
  constructor(G, opts = {}) { this.G = G; this.rng = seededRng((G.seed ^ 0x5bd1e995) >>> 0); this.brains = new Map(); this.graph = null; this.gen = null; this.graphRound = -1; this.lastGraph = null; this.skill = opts.skill ?? 0.6; this.phase = null; this.budgetMs = opts.budgetMs ?? 6; this.thinkers = opts.thinkers ?? 2; this.per = opts.per ?? PER; }
  bots() { const out = []; for (const P of this.G.P.values()) if (P.bot) out.push(P); return out; }
  // 단계별 할 일 (스텝마다)
  step() {
    const G = this.G; if (G.phase !== this.phase) { this.phase = G.phase; for (const P of this.bots()) P.botT = null; if (G.phase === "ready" || (G.phase === "run" && this.graphRound !== G.round)) this.startGraph(); if (G.phase === "run") this.brains.clear(); }
    if (this.gen) this.grow();
    for (const P of this.bots()) {
      if (G.phase === "pick" && !P.pick && P.offer?.length) { if (P.botT == null) P.botT = 40 + Math.floor(this.rng() * 150); if (--P.botT <= 0) { P.botT = null; G.choose(P.id, botChoose(G, P.id, this.rng)); } }
      else if (G.phase === "place" && P.pick && !P.placed) { if (P.botT == null) P.botT = 60 + Math.floor(this.rng() * 300); if (--P.botT <= 0) { P.botT = null; const r = botPlace(G, P.id, this.rng, this.lastGraph); if (!r.ok) P.placed = { skipped: true }; if (G.phase === "place" && [...G.P.values()].every(Q => Q.placed)) G.toReady(); } }
    }
  }
  startGraph() { this.gen = buildGraph(this.G.map, this.G.objs); this.graphRound = this.G.round; this.graph = null; }
  grow() { const t0 = (globalThis.performance || Date).now(); while ((globalThis.performance || Date).now() - t0 < this.budgetMs) { const r = this.gen.next(); if (r.done) { this.graph = this.lastGraph = r.value; this.gen = null; return; } } }
  // 돌파: 봇 입력 넣기 (G.step 앞에)
  inputs(W) {
    if (this.G.phase !== "run" || !W) return;
    let slots = this.thinkers - [...this.brains.values()].filter(B => B.th).length; // 새로 생각 시작할 수 있는 수
    const list = this.bots(); const off = this.rr = ((this.rr || 0) + 1) % Math.max(1, list.length); // 돌아가며 기회
    for (let n = 0; n < list.length; n++) { const P = list[(n + off) % list.length];
      const Q = W.P.get(P.id); if (!Q) continue;
      let B = this.brains.get(P.id); if (!B) { B = new BotBrain(P.id, P.skill ?? this.skill, (this.G.seed + P.id.length * 977 + this.G.round) >>> 0, this.per); B.wait = 10 + Math.floor(this.rng() * 30); this.brains.set(P.id, B); }
      const want = this.graph && B.wants(Q); const bits = this.graph ? B.input(W, Q, this.graph, want && slots > 0) : 0; if (want && B.th) slots--;
      W.setInput(P.id, bits);
    }
  }
}

// ---- 타임어택: 오늘의 코스 (날짜로 정해진 함정 배치, 모두 같은 코스) — 서버가 만들어 나눠 줌 ----
// 코스는 AI가 실제로 돌파해 본 것만 씀 (못 깨면 함정을 줄여 다시) — 만드는 건 프레임마다 조금씩
export const TA_POOL = ["spike", "saw", "arrow", "flame", "hammer", "blink", "fake", "spinner", "mover", "spring", "plank", "ice", "conveyor", "mine", "crusher", "laser"];
export function* taBuild(map, seed) {
  const rng = seededRng(seed), base = presetObjs(map);
  const sx = map.start.x / TILE, gx = map.goal.x / TILE, lo = Math.min(sx, gx), hi = Math.max(sx, gx);
  const cells = standCells(map).filter(([x]) => x > lo + (hi - lo) * 0.12 && x < lo + (hi - lo) * 0.9);
  let want = 12, objs = base.slice(), id = 100;
  for (let pass = 0; pass < 4; pass++) {
    for (let tries = 0; objs.length - base.length < want && tries < 500; tries++) {
      const type = TA_POOL[Math.floor(rng() * TA_POOL.length)]; if (!TRAPS[type]) continue;
      const [cx, cy] = cells[Math.floor(rng() * cells.length)], r = TRAPS[type].rot ? (type === "spike" ? (rng() < 0.8 ? 0 : 2) : Math.floor(rng() * 4)) : 0, [w, h] = footprint(type, r);
      const solidish = ["plank", "blink", "fake", "spinner", "mover", "ice", "conveyor"].includes(type);
      const x = cx - Math.floor(rng() * w), y = Math.min(cy - h + 1, solidish ? cy - 2 - Math.floor(rng() * 3) : type === "crusher" || type === "hammer" ? cy - 3 : cy - Math.floor(rng() * 2));
      if (canPlace(map, objs, type, x, y, r).ok) { const o = { id: ++id, type, x, y, r, owner: null, ph: rng() * 2, round: 0 }; if (type === "crusher") o.reach = crusherReach(map, o); objs.push(o); }
    }
    // 검증: AI가 실제로 깨나 (3번 중 1번)
    const g = yield* buildGraph(map, objs);
    for (let k = 0; k < 3; k++) {
      const W = new World({ map, objs: objs.map(o => ({ ...o })), players: [{ id: "b", idx: 0 }], seed: seed + k, auth: true, opts: {} });
      const br = new BotBrain("b", 0.9, seed + k), P = W.P.get("b");
      for (let i = 0; i < 60 * 60 && P.state === "run"; i++) { W.setInput("b", br.input(W, P, g, true)); W.step(); if (i % 40 === 39) yield false; }
      if (P.state === "goal") return { objs, par: W.t };
    }
    objs = objs.slice(0, Math.max(base.length, objs.length - 4)); want = objs.length - base.length;
  }
  return { objs: base, par: 0 };
}
export const taDay = (d = new Date()) => { const k = new Date(d.getTime() + 9 * 3600_000); return k.getUTCFullYear() * 10000 + (k.getUTCMonth() + 1) * 100 + k.getUTCDate(); }; // 한국 시간 날짜 (화면·서버 같게)
export const taMapId = (day, ids) => ids[day % ids.length];
