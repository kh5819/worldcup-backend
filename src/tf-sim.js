// =========================
// 함정 제작소 — 공용 시뮬레이션 (화면 = 서버 같은 파일). DOM 없음.
// World: 한 라운드 돌파(물리·함정 40종·투사체·폭발·콤보·탈락·도착). 60Hz 고정 스텝.
// · auth=true(서버/혼자 하기): 탈락·도착·폭발·스위치 같은 "상태 바뀜" 확정
// · auth=false(화면 예측): 내 움직임만. 상태 바뀜은 서버 스냅샷(o.st)으로 받음
// 함정 움직임은 되도록 시간 함수 (같은 t → 같은 위치) · 무한 연쇄·복제는 개수 제한
// =========================
import { TILE, DT, PHYS, TRAPS, T } from "./tf-data.js";

export const IN = { L: 1, R: 2, U: 4, D: 8, J: 16 };
// 어느 브라우저·서버에서나 똑같은 값이 나오는 삼각함수 (Math.sin 등은 엔진마다 마지막 자리가 다를 수 있음)
// → 돌파 증명·타임어택 기록을 서버가 다시 돌려도 똑같이 도착. 사칙연산과 Math.sqrt(정확히 반올림)만 씀
const PI = Math.PI, PI2 = PI * 2, HP = PI / 2;
export function dsin(x) {
  x -= Math.floor(x / PI2) * PI2; let s = 1; if (x > PI) { x -= PI; s = -1; } if (x > HP) x = PI - x;
  const q = x * x; return s * x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156 * (1 - q / 210)))))));
}
export const dcos = (x) => dsin(x + HP);
export const dhyp = (x, y) => Math.sqrt(x * x + y * y);
function datan(z) {
  let inv = false; const neg = z < 0; if (neg) z = -z; if (z > 1) { z = 1 / z; inv = true; }
  z = z / (1 + Math.sqrt(1 + z * z)); z = z / (1 + Math.sqrt(1 + z * z));
  const q = z * z; let r = 4 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q / 15)))))));
  if (inv) r = HP - r; return neg ? -r : r;
}
export function datan2(y, x) { if (x > 0) return datan(y / x); if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI; return y > 0 ? HP : y < 0 ? -HP : 0; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const tri = (t, per) => { const p = ((t / per) % 1 + 1) % 1; return p < 0.5 ? p * 2 : 2 - p * 2; };
const mod = (a, n) => ((a % n) + n) % n;
export function seededRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// 방향 r: DIR = 쏘는 방향(r=0 오른쪽), FACE = 향하는 방향(r=0 위)
export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const FACE = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// 대포 발사 방향 (r) : 오른쪽 위 · 왼쪽 위 · 위 · 오른쪽
export const CANNON = [[0.72, -0.7], [-0.72, -0.7], [0, -1], [1, -0.18]];
export const SWAP = new Set(["plank", "steel", "crusher"]);
export function footprint(type, r = 0) { const d = TRAPS[type]; let [w, h] = d.sz; if ((r & 1) && SWAP.has(type)) [w, h] = [h, w]; return [w, h]; }
export const objRect = (o) => { const [w, h] = footprint(o.type, o.r); return { x: o.x * TILE, y: o.y * TILE, w: w * TILE, h: h * TILE }; };
// 연결(압력판·반전기)이 닿는 함정
export const LINKABLE = { plate: ["door", "arrow", "flame", "laser", "crusher", "ball", "tbomb", "missile"], flip: ["conveyor", "fan", "arrow", "mover", "saw", "cannon", "flame", "laser", "rlaser", "hammer"] };
const BOMBS = new Set(["tbomb", "ibomb", "cbomb", "mine"]);
// 폭발에 부서지는 것
const FRAGILE = new Set(["plank", "brick", "ladder", "fake", "ghostp", "blink", "spring", "plate", "flip", "spike", "goo", "ice", "smoke", "arrow", "fan", "conveyor", "mover", "spinner", "door", "ball", "clone", "rportal", "tele"]);
// 유령 투표 장난 (탈락자·관전자·시청자가 고름) — 돌파 중인 사람에게 잠깐
export const GHOST = { gust: { dur: 2.5 }, slip: { dur: 3 }, rain: { dur: 0.1 }, flip: { dur: 2 } };
export const GHOST_IDS = Object.keys(GHOST);
export const LIM = { chainDepth: 6, boomsPerSec: 24, proj: 120, cloneGen: 3, touchKeep: 2.5 };

// ---- 시간 함수 (함정 하나의 시간 = 세계 시간 × 함정 속도 × 감속 구역) ----
const flip2 = (o) => (o.rev ? 2 : 0);
export function moverOff(o, t) { const k = tri(t + (o.ph || 0), 4) * 4 * TILE * (o.rev ? -1 : 1); const [dx, dy] = DIR[(o.r || 0) & 3]; return [dx * k, dy * k]; }
export function sawPos(o, t) { const k = tri(t + (o.ph || 0), 3) * 3 * TILE * (o.rev ? -1 : 1); const [dx, dy] = DIR[(o.r || 0) & 3]; return [o.x * TILE + 8 + dx * k, o.y * TILE + 8 + dy * k]; }
export const spinState = (o, t) => (mod(t + (o.ph || 0), 3) > 2.55 ? "flip" : "flat");
export const blinkOn = (o, t) => (Math.floor((t + (o.ph || 0)) / 2) % 2) === 0;
// 화염: 0~1 연기 예고, 1~2.1 불, 나머지 꺼짐 (압력판 연결이면 밟은 뒤 1초 예고 → 1.1초 불)
export function flameState(o, t) { if (o.link0) { const d = t - (o.trig ?? -99); return d < 0 ? "off" : d < 1 ? "warn" : d < 2.1 ? "fire" : "off"; } const p = mod(t + (o.ph || 0) * 1.5, 3); return p < 1 ? "warn" : p < 2.1 ? "fire" : "off"; }
export function laserState(o, t) { if (o.link0) { const d = t - (o.trig ?? -99); return d < 0 ? "off" : d < 1.3 ? "charge" : d < 1.9 ? "fire" : "off"; } const p = mod(t + (o.ph || 0) * 2, 4); return p < 1.3 ? "charge" : p < 1.9 ? "fire" : "off"; }
export const rlaserAng = (o, t) => (t * 0.7 + (o.ph || 0)) * (o.rev ? -1 : 1);
export const hammerAng = (o, t) => dsin((t + (o.ph || 0)) * 1.7) * 1.25 * (o.rev ? -1 : 1);
// 압축기: 0~1.6 대기, 1.6~2.2 흔들 예고, 2.2~2.35 쾅, ~2.9 누름, ~3.2 올라감 → 머리가 내려온 정도 0..1
export function crusherK(o, t) { let p; if (o.link0) { const d = t - (o.trig ?? -99); if (d < 0 || d > 1.6) return [0, false]; p = d + 1.6; } else p = mod(t + (o.ph || 0), 3.2); if (p < 1.6) return [0, false]; if (p < 2.2) return [0, true]; if (p < 2.35) return [(p - 2.2) / 0.15, true]; if (p < 2.9) return [1, true]; return [1 - (p - 2.9) / 0.3, false]; }
// 빔 길이 (벽까지) · 망치 머리 위치 · 연결 대상 — 그림도 같이 씀
export function beamLen(map, x, y, dx, dy, max = 30 * TILE, rects) { for (let d = 8; d < max; d += 4) { const px = x + dx * d, py = y + dy * d, c = tileAt(map, Math.floor(px / TILE), Math.floor(py / TILE)); if (isSolidTile(c)) return d; if (rects) for (const r of rects) if (px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.h) return d; } return max; }
// 빔을 막는 설치물 (벽돌·강철·나무 판·닫힌 문·압축기) — 그림은 이걸로, 서버는 지금 상태로
export const BLOCKERS = new Set(["brick", "steel", "plank", "door", "crusher"]);
export function hammerHead(o, t) { const a = hammerAng(o, t) + (o.r & 3) * Math.PI / 2, L = 3 * TILE; return [o.x * TILE + 8 + dsin(a) * L, o.y * TILE + 8 + dcos(a) * L]; }
export function linkTargets(objs) { const out = new Map(); for (const o of objs) { const kinds = LINKABLE[o.type]; if (!kinds) continue; let best = null, bd = 8.5 * 8.5; for (const q of objs) { if (q === o || q.gone || !kinds.includes(q.type)) continue; const d = (q.x - o.x) ** 2 + (q.y - o.y) ** 2; if (d < bd) { bd = d; best = q; } } out.set(o.id, best ? best.id : null); } return out; }
export function doorOpen(o, t) { if (o.link0) return t - (o.trig ?? -99) < 1.4; return Math.floor((t + (o.ph || 0)) / 3) % 2 === 1; }

// ---- 맵 ----
export function makeMap(def) {
  const rows = def.rows, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const tiles = new Uint8Array(w * h); let start = null, goal = null;
  const code = { "#": T.S, "=": T.O, "^": T.K, "~": T.L, "I": T.I };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] || " ";
    if (code[c] != null) tiles[y * w + x] = code[c];
    if (c === "P") start = { x: x * TILE + TILE / 2, y: (y + 1) * TILE };
    if (c === "G") goal = { x: x * TILE - TILE / 2, y: (y - 1) * TILE, w: TILE * 2, h: TILE * 2 };
  }
  return { id: def.id || "custom", w, h, tiles, start: start || { x: 24, y: 32 }, goal: goal || { x: (w - 3) * TILE, y: 0, w: 32, h: 32 }, env: def.env || {}, theme: def.theme || "forest", preset: def.objs || [] };
}
export const tileAt = (m, tx, ty) => (tx < 0 || tx >= m.w ? T.S : ty < 0 ? T.E : ty >= m.h ? T.E : m.tiles[ty * m.w + tx]);
const isSolidTile = (c) => c === T.S || c === T.I;
// 서 있을 수 있는 칸 (랜덤 포털 도착지·길 찾기용)
export function standCells(m) { const out = []; for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) { const c = tileAt(m, x, y), dn = tileAt(m, x, y + 1); if (c === T.E && tileAt(m, x, y - 1) === T.E && (isSolidTile(dn) || dn === T.O)) out.push([x, y]); } return out; }

// =========================
export class World {
  constructor({ map, objs = [], players = [], seed = 1, auth = true, opts = {} }) {
    this.map = map; this.auth = auth; this.opts = opts; this.rng = seededRng(seed); this.seed = seed;
    this.t = 0; this.tick = 0; this.objs = []; this.byId = new Map(); this.proj = []; this.fx = []; this.P = new Map();
    this.order = 0; this.projN = 0; this.booms = []; this.boomBudget = LIM.boomsPerSec; this.lava = null; this.dirty = new Set(); this.combos = [];
    this.ts = opts.trapSpeed || 1;
    for (const o of objs) this.addObj(o);
    this.link(); this.markSlow();
    const env = map.env || {}; if (env.lavaRise || opts.lavaRise) this.lava = { y: map.h * TILE + 8, start: (opts.lavaRise ? 6 : env.lavaRise.start), speed: (opts.lavaRise ? 9 : env.lavaRise.speed), top: (env.lavaRise?.top ?? 5) * TILE };
    this.stands = null; this.star = opts.star ? { x: opts.star.x, y: opts.star.y, by: null } : null;
    for (const p of players) this.addPlayer(p);
  }
  // ---- 설치물 ----
  addObj(o) { const x = { ...o }; x.id = x.id ?? (this.byId.size + 1); x.ph = x.ph ?? 0; this.objs.push(x); this.byId.set(x.id, x); return x; }
  removeObj(id) { const o = this.byId.get(id); if (!o) return; this.byId.delete(id); this.objs.splice(this.objs.indexOf(o), 1); }
  setSt(o, k, v) { if (o[k] === v) return; o[k] = v; if (this.auth) { (o.st || (o.st = {}))[k] = v; this.dirty.add(o.id); } }
  setStar() { this.dirty.add(0); }
  // 유령 장난 걸기 (서버만) — 시간은 세계 시간이라 화면 예측도 같은 값
  ghost(k) {
    if (!GHOST[k] || !this.auth) return;
    this.gfx = { k, from: this.t, until: this.t + GHOST[k].dur, dir: this.rng() < 0.5 ? -1 : 1 }; this.dirty.add(-2);
    this.fx.push({ k: "ghost", g: k, t: this.t, dir: this.gfx.dir });
    if (k === "rain") { const alive = [...this.P.values()].filter(P => P.state === "run"); for (let i = 0; i < Math.min(6, alive.length * 2); i++) { const P = alive[i % alive.length], x = P.x + P.w / 2 + (this.rng() - 0.5) * 70; this.spawnProj({ k: "arrow", x, y: Math.max(4, P.y - 7 * TILE), vx: 0, vy: 200, owner: null, src: -2, life: 3, gen: LIM.cloneGen }); } }
  }
  gfxOn(k) { const g = this.gfx; return g && g.k === k && this.t >= g.from && this.t < g.until; }
  takeDirty() { if (this.dirty.has(-2)) { this.dirty.delete(-2); const out = this.takeDirty(); out.push([-2, { gfx: this.gfx }]); return out; } if (this.dirty.has(0) && this.star) { this.dirty.delete(0); const out = this.takeDirty(); out.push([0, { by: this.star.by }]); return out; } const out = []; for (const id of this.dirty) { const o = this.byId.get(id); if (o?.st) { out.push([id, o.st]); o.st = null; } } this.dirty.clear(); return out; }
  applySt(list) { for (const [id, st] of list) { if (id === -2) { this.gfx = st.gfx; continue; } if (id === 0) { if (this.star) Object.assign(this.star, st); continue; } const o = this.byId.get(id); if (o) Object.assign(o, st); } }
  // 압력판·반전기 → 가장 가까운 연결 가능한 함정 (8칸 안)
  link() { const L = linkTargets(this.objs); for (const [id, to] of L) { const o = this.byId.get(id); o.link = to; if (to != null && o.type === "plate") this.byId.get(to).link0 = true; } }
  markSlow() { const zones = this.objs.filter(o => o.type === "slowz").map(objRect); for (const o of this.objs) { if (o.type === "slowz") continue; const R = objRect(o), cx = R.x + R.w / 2, cy = R.y + R.h / 2; o.slow = zones.some(z => cx > z.x && cx < z.x + z.w && cy > z.y && cy < z.y + z.h) ? 1 : 0; } }
  // 함정 하나의 시간 (이벤트 함정 속도·감속 구역)
  tt(o, t = this.t) { return t * this.ts * (o.slow ? 0.5 : 1); }
  calm() { return this.t < (this.opts.calm || 0); }
  // 지금 밟을 수 있는 판들
  solidsNear(x0, y0, x1, y1, out) {
    out.length = 0; const m = this.map;
    const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor((x1 - 0.001) / TILE), ty0 = Math.floor(y0 / TILE), ty1 = Math.floor((y1 - 0.001) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const c = tileAt(m, tx, ty); if (c === T.S || c === T.I) out.push({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE, o: null, one: 0, ice: c === T.I }); else if (c === T.O) out.push({ x: tx * TILE, y: ty * TILE, w: TILE, h: 4, o: null, one: 1 }); }
    const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    for (const o of this.objs) { if (!TRAPS[o.type].solid) continue; const r = this.solidOf(o); if (r && hit(r, box)) out.push(r); }
    return out;
  }
  solidOf(o) {
    if (o.gone) return null;
    const R = objRect(o), t = this.tt(o);
    switch (o.type) {
      case "mover": { const [dx, dy] = moverOff(o, t); R.x += dx; R.y += dy; R.h = 8; break; }
      case "spinner": if (spinState(o, t) === "flip") return null; R.h = 6; break;
      case "blink": if (!blinkOn(o, t)) return null; R.h = 8; break;
      case "fake": if (o.cr != null && this.t >= o.cr) return null; R.h = 8; break;
      case "ghostp": R.h = 8; break;
      case "door": if (doorOpen(o, t)) return null; break;
      case "crusher": { const [k] = crusherK(o, t); R.y += k * (o.reach || 0); break; }
      case "plank": case "steel": if (!(o.r & 1)) R.h = 8; break;
      case "conveyor": case "ice": case "goo": R.h = 8; break;
    }
    R.o = o; R.one = 0; return R;
  }
  // ---- 사람 ----
  addPlayer({ id, idx = 0, name = "", char = 0, team = 0, bot = false }) {
    const s = this.map.start, sz = this.opts.size || 1;
    const P = { id, idx, name, char, team, bot, w: Math.round(PHYS.w * sz), h: Math.round(PHYS.h * sz), x: 0, y: 0, vx: 0, vy: 0, ex: 0, g: 1, face: 1,
      ground: null, coyote: 0, buf: 0, held: false, uheld: false, cut: true, wall: 0, wallT: 0, lockT: 0, stickT: 0, climb: false, kb: 0, spring: 0,
      state: "run", at: 0, cause: null, killer: null, src: null, in: 0, seq: 0, land: 0, can: null, tpCd: 0, touch: [] };
    P.x = s.x - P.w / 2; P.y = s.y - P.h;
    this.P.set(id, P); return P;
  }
  setInput(id, bits, seq) { const P = this.P.get(id); if (!P) return; P.in = bits & 31; if (seq != null) P.seq = seq; }
  touch(P, o, k) { if (!o) return; const tt = P.touch; for (let i = tt.length - 1; i >= 0; i--) if (tt[i].o === o.id) { tt[i].t = this.t; return; } tt.push({ o: o.id, type: o.type, owner: o.owner ?? null, t: this.t, k }); if (tt.length > 8) tt.shift(); }

  // ---- 한 칸 진행 ----
  step() {
    const t0 = this.t; this.t += DT; this.tick++;
    if (this.tick % 60 === 0) this.boomBudget = LIM.boomsPerSec;
    if (this.lava && this.t > this.lava.start) this.lava.y = Math.max(this.lava.top, this.lava.y - this.lava.speed * DT);
    if (this.auth) for (const o of this.objs) this.objTick(o, t0);
    for (const P of this.P.values()) if (P.state === "run") this.playerStep(P, t0);
    this.projStep();
    if (this.auth && this.booms.length) this.runBooms();
    if (this.fx.length > 300) this.fx.splice(0, this.fx.length - 300);
  }
  // 한 사람만 한 스텝 (예측 보정 다시 돌리기 — 효과 안 남김)
  replayStep(id) { const t0 = this.t; this.t += DT; this.tick++; const P = this.P.get(id); const n = this.fx.length; if (P && P.state === "run") this.playerStep(P, t0); this.fx.length = n; }

  // 서버만: 스위치·폭탄·발사 (상태가 바뀌는 것)
  objTick(o, t0) {
    if (o.gone) return;
    const t = this.t, a = this.tt(o, t0), b = this.tt(o, t), calm = this.calm();
    switch (o.type) {
      case "arrow": {
        if (o.link0) { if (o.fire != null && t >= o.fire) { this.setSt(o, "fire", null); this.shoot(o); } break; }
        const per = 2, ph = o.ph || 0; if (!calm && Math.floor((b + ph) / per) !== Math.floor((a + ph) / per)) this.shoot(o); break;
      }
      case "tbomb": if (o.arm != null && t >= o.arm + 3) this.boom(o, 0); break;
      case "mine": if (o.arm != null && t >= o.arm + 0.6) this.boom(o, 0); break;
      case "missile": {
        if (calm || (o.cd != null && t < o.cd)) break;
        if (o.link0 && o.fire == null) break;
        const R = objRect(o), cx = R.x + 8, cy = R.y + 8; let tg = null, bd = 9 * TILE;
        for (const P of this.P.values()) if (P.state === "run") { const d = dhyp(P.x + P.w / 2 - cx, P.y + P.h / 2 - cy); if (d < bd) { bd = d; tg = P; } }
        if (tg || o.fire != null) { const [dx, dy] = DIR[(o.r + flip2(o)) & 3]; this.spawnProj({ k: "missile", x: cx + dx * 10, y: cy + dy * 10, vx: dx * 90, vy: dy * 90, owner: o.owner, src: o.id, life: 4, tgt: tg?.id ?? null, gen: 0 }); this.setSt(o, "cd", t + 5); this.setSt(o, "fire", null); this.fx.push({ k: "launch", o: o.id, t }); }
        break;
      }
      case "ball": {
        if (o.drop != null) { if (t > o.drop + 4) this.setSt(o, "drop", null); break; }
        if (calm) break;
        const R = objRect(o); let go = o.fire != null;
        if (!go) for (const P of this.P.values()) if (P.state === "run" && P.y > R.y && P.y - R.y < 9 * TILE && Math.abs(P.x + P.w / 2 - (R.x + 8)) < 14) { go = true; break; }
        if (go) { this.setSt(o, "drop", t); this.setSt(o, "fire", null); this.spawnProj({ k: "ball", x: R.x + 8, y: R.y + 8, vx: 0, vy: 30, owner: o.owner, src: o.id, life: 5, gen: 0 }); this.fx.push({ k: "drop", o: o.id, t }); }
        break;
      }
    }
  }
  shoot(o) { const [dx, dy] = DIR[(o.r + flip2(o)) & 3], R = objRect(o); this.spawnProj({ k: "arrow", x: R.x + 8 + dx * 9, y: R.y + 8 + dy * 9, vx: dx * 230, vy: dy * 230, owner: o.owner, src: o.id, life: 6, gen: 0 }); this.fx.push({ k: "shot", o: o.id, t: this.t }); }
  spawnProj(p) { if (this.proj.length >= LIM.proj) return null; p.id = ++this.projN; p.clonedBy = p.clonedBy || []; this.proj.push(p); return p; }
  projStep() {
    const keep = [], holes = this.objs.filter(o => o.type === "hole" && !o.gone);
    for (const p of this.proj) {
      p.life -= DT;
      const sl = this.inSlow(p.x, p.y) ? 0.5 : 1;
      if (p.k === "ball") p.vy = Math.min(420, p.vy + 900 * DT);
      if (p.k === "missile") { const T0 = p.tgt != null ? this.P.get(p.tgt) : null; if (T0 && T0.state === "run") { const want = datan2(T0.y + T0.h / 2 - p.y, T0.x + T0.w / 2 - p.x), cur = datan2(p.vy, p.vx); let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; const na = cur + clamp(d, -2.4 * DT, 2.4 * DT), sp = Math.min(150, dhyp(p.vx, p.vy) + 120 * DT); p.vx = dcos(na) * sp; p.vy = dsin(na) * sp; } }
      // 블랙홀: 투사체 궤도 휨 (콤보)
      for (const h of holes) { const R = objRect(h), cx = R.x + 8, cy = R.y + 8, dx = cx - p.x, dy = cy - p.y, d = dhyp(dx, dy); if (d < 6 * TILE && d > 4) { const f = 1100 * (1 - d / (6 * TILE)); p.vx += dx / d * f * DT; p.vy += dy / d * f * DT; p.bent = h.id; } if (d < 6) p.life = 0; }
      p.x += p.vx * DT * sl; p.y += p.vy * DT * sl;
      if (p.life <= 0) { if (p.k === "missile" && this.auth) this.queueBoom(p.x, p.y, 20, p.owner, p.src, 1); continue; }
      const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE), c = tileAt(this.map, tx, ty);
      let stop = isSolidTile(c) || p.y > this.map.h * TILE + 40 || p.x < -40 || p.x > this.map.w * TILE + 40;
      if (!stop) for (const o of this.objs) { if (o.id === p.src || o.gone || !TRAPS[o.type].solid) continue; const r = this.solidOf(o); if (r && p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) { stop = true; break; } }
      if (stop) { this.fx.push({ k: p.k === "ball" ? "smash" : "thunk", x: p.x, y: p.y, t: this.t }); if (p.k === "missile" && this.auth) this.queueBoom(p.x, p.y, 22, p.owner, p.src, 1); continue; }
      // 복제 장치: 지나가는 투사체를 두 갈래로 (세대 제한)
      if (this.auth) for (const o of this.objs) { if (o.type !== "clone" || o.gone || p.gen >= LIM.cloneGen || p.clonedBy.includes(o.id)) continue; const R = objRect(o); if (p.x > R.x && p.x < R.x + 16 && p.y > R.y && p.y < R.y + 16) { p.clonedBy.push(o.id); const a = datan2(p.vy, p.vx), sp = dhyp(p.vx, p.vy); p.vx = dcos(a - 0.32) * sp; p.vy = dsin(a - 0.32) * sp; p.gen++; const q = this.spawnProj({ ...p, vx: dcos(a + 0.32) * sp, vy: dsin(a + 0.32) * sp, clonedBy: [...p.clonedBy], cloneOwner: o.owner, cloneSrc: o.id }); p.cloneOwner = o.owner; p.cloneSrc = o.id; if (q) this.fx.push({ k: "clone", o: o.id, t: this.t }); } }
      if (this.auth) { let hp = null; for (const P of this.P.values()) if (P.state === "run" && p.x > P.x - 2 && p.x < P.x + P.w + 2 && p.y > P.y - 2 && p.y < P.y + P.h + 2) { hp = P; break; }
        if (hp) { if (p.bent) this.touch(hp, this.byId.get(p.bent), "bend"); if (p.cloneSrc) this.touch(hp, this.byId.get(p.cloneSrc), "clone"); if (p.k === "missile") { this.queueBoom(p.x, p.y, 22, p.owner, p.src, 1); continue; } this.kill(hp, p.k, p.owner, p.src); continue; } }
      // 투사체가 폭탄에 닿으면 터짐
      if (this.auth) for (const o of this.objs) { if (!BOMBS.has(o.type) || o.gone) continue; const R = objRect(o); if (p.x > R.x && p.x < R.x + 16 && p.y > R.y && p.y < R.y + 16) { this.boom(o, 1); stop = true; break; } }
      if (stop) continue;
      keep.push(p);
    }
    this.proj = keep;
  }
  inSlow(x, y) { for (const o of this.objs) if (o.type === "slowz" && !o.gone) { const R = objRect(o); if (x > R.x && x < R.x + R.w && y > R.y && y < R.y + R.h) return true; } return false; }

  // ---- 폭발 (연쇄 깊이·초당 개수 제한) ----
  boom(o, depth) { if (o.gone) return; this.setSt(o, "gone", 1); const R = objRect(o); this.queueBoom(R.x + 8, R.y + 8, o.type === "cbomb" ? 30 : 28, o.owner, o.id, depth, o.type); }
  queueBoom(x, y, r, owner, src, depth, type) { this.booms.push({ x, y, r, owner, src, depth, type }); }
  runBooms() {
    let guard = 0;
    while (this.booms.length && guard++ < 40) {
      const b = this.booms.shift(); if (this.boomBudget-- <= 0) { this.booms.length = 0; break; }
      this.fx.push({ k: "boom", x: b.x, y: b.y, r: b.r, t: this.t, chain: b.depth });
      for (const P of this.P.values()) { if (P.state !== "run") continue; const dx = P.x + P.w / 2 - b.x, dy = P.y + P.h / 2 - b.y, d = dhyp(dx, dy);
        if (d < b.r) this.kill(P, "boom", b.owner, b.src);
        else if (d < b.r * 2) { const k = 1 - (d - b.r) / b.r; P.vx += (dx / (d || 1)) * 360 * k; P.vy += (dy / (d || 1)) * 300 * k - 120 * k; P.kb = 0.35; P.ground = null; this.touch(P, this.byId.get(b.src), "blast"); } }
      for (const o of this.objs) {
        if (o.gone || o.id === b.src) continue; const R = objRect(o), cx = Math.max(R.x, Math.min(b.x, R.x + R.w)), cy = Math.max(R.y, Math.min(b.y, R.y + R.h)), d = dhyp(cx - b.x, cy - b.y);
        if (BOMBS.has(o.type)) { const reach = o.type === "cbomb" ? b.r * 1.6 : b.r; if (d < reach && b.depth < LIM.chainDepth) { this.setSt(o, "gone", 1); this.queueBoom(R.x + 8, R.y + 8, o.type === "cbomb" ? 30 : 28, o.owner, o.id, b.depth + 1, o.type); } }
        else if (FRAGILE.has(o.type) && d < b.r * 0.8 && !o.preset) { this.setSt(o, "gone", 1); this.fx.push({ k: "break", o: o.id, t: this.t }); }
      }
    }
  }

  // ---- 이 사람 주변 환경 ----
  sense(P) {
    const box = { x: P.x, y: P.y, w: P.w, h: P.h }, cx = P.x + P.w / 2, cy = P.y + P.h / 2;
    const env = { ice: false, goo: false, conv: 0, ladder: false, wx: 0, wy: 0, grav: 1, slow: 1, ax: 0, ay: 0 };
    const gr = P.ground;
    if (gr) { const g = gr.o; if (gr.ice || g?.type === "ice") env.ice = true; else if (g?.type === "goo") env.goo = true; else if (g?.type === "conveyor") { env.conv = ((g.r + flip2(g)) & 2) ? -1 : 1; this.touch(P, g, "conv"); } if (g && (g.type === "ice" || g.type === "goo" || g.type === "mover" || g.type === "spinner")) this.touch(P, g, "floor"); }
    if ((this.opts.iceAll || this.gfxOn("slip")) && gr) env.ice = true;
    if (this.gfxOn("gust")) env.wx += this.gfx.dir * 110;
    const wind = this.map.env?.wind; if (wind) { const s = dsin(this.t * Math.PI * 2 / wind.per); if (Math.abs(s) > 0.55) env.wx += Math.sign(s) * wind.str; }
    if (this.opts.wind) env.wx += this.opts.wind;
    for (const o of this.objs) {
      if (o.gone) continue;
      switch (o.type) {
        case "ladder": { const R = objRect(o); R.x += 4; R.w -= 8; if (hit(R, box)) env.ladder = true; break; }
        case "fan": {
          const R = objRect(o), [dx, dy] = DIR[(o.r + flip2(o)) & 3];
          let len = 6; for (let k = 1; k <= 6; k++) if (isSolidTile(tileAt(this.map, o.x + dx * k, o.y + dy * k))) { len = k - 1; break; }
          if (len <= 0) break;
          const Z = { x: R.x + (dx > 0 ? TILE : dx < 0 ? -len * TILE : 0), y: R.y + (dy > 0 ? TILE : dy < 0 ? -len * TILE : 0), w: dx ? len * TILE : TILE, h: dy ? len * TILE : TILE };
          if (hit(Z, box)) { const near = 1 - 0.5 * Math.min(1, dhyp(cx - (R.x + 8), cy - (R.y + 8)) / (len * TILE + 1)); env.wx += dx * 120 * near; env.wy += dy * 1500 * near; this.touch(P, o, "wind"); }
          break;
        }
        case "gravity": { const R = objRect(o); if (cx > R.x && cx < R.x + R.w && cy > R.y && cy < R.y + R.h) { env.grav = -1; this.touch(P, o, "grav"); } break; }
        case "slowz": { const R = objRect(o); if (cx > R.x && cx < R.x + R.w && cy > R.y && cy < R.y + R.h) env.slow = 0.55; break; }
        case "hole": { const R = objRect(o), hx = R.x + 8, hy = R.y + 8, dx = hx - cx, dy = hy - cy, d = dhyp(dx, dy); if (d < 5 * TILE) { const k = Math.sqrt(1 - d / (5 * TILE)); env.wx += dx / (d || 1) * 150 * k; env.ay += dy / (d || 1) * 900 * k; this.touch(P, o, "pull"); } break; }
      }
    }
    return env;
  }

  playerStep(P, t0) {
    const H = PHYS; let inp = P.in;
    if (this.opts.rev || this.gfxOn("flip")) inp = (inp & ~3) | ((inp & 1) << 1) | ((inp & 2) >> 1); // 좌우 반전 이벤트
    const L = !!(inp & IN.L), R = !!(inp & IN.R), U = !!(inp & IN.U), D = !!(inp & IN.D), J = !!(inp & IN.J);
    // 대포 안: 잠깐 들어가 있다가 발사
    if (P.can) { const o = this.byId.get(P.can.id); if (!o || o.gone) P.can = null; else { const Rr = objRect(o); P.x = Rr.x + 16 - P.w / 2; P.y = Rr.y + 16 - P.h / 2; P.vx = P.vy = 0; if (this.t >= P.can.at) { const [dx, dy] = CANNON[(o.r + flip2(o)) & 3]; P.vx = dx * 470; P.vy = dy * 470; P.x += dx * 18; P.y += dy * 18; P.can = null; P.spring = 0.3; P.kb = 0.45; P.cut = true; P.ground = null; P.canCd = this.t + 0.6; this.fx.push({ k: "cannon", o: o.id, t: this.t, p: P.idx }); } return; } }
    const env = this.sense(P), g = env.grav; P.g = g;
    const spd = (this.opts.speed || 1) * env.slow;
    // 이동 발판에 올라타 있으면 같이 움직임
    if (P.ground?.o?.type === "mover") { const o = P.ground.o, [ax, ay] = moverOff(o, this.tt(o, t0)), [bx, by] = moverOff(o, this.tt(o)); this.moveX(P, bx - ax); this.moveY(P, by - ay, true); }
    const uj = U && !env.ladder && !P.climb, pressed = (J && !P.held) || (uj && !P.uheld); P.held = J; P.uheld = U;
    const jHeld = J || uj;
    if (pressed) P.buf = H.buffer; else P.buf = Math.max(0, P.buf - DT);
    if (env.ladder && (U || D) && !P.climb && P.spring <= 0) { P.climb = true; P.vx *= 0.3; }
    if (P.climb && (!env.ladder || pressed)) { P.climb = false; if (pressed && env.ladder) { P.vy = -H.jump * 0.85 * g; P.buf = 0; P.cut = false; } }
    let dir = (R ? 1 : 0) - (L ? 1 : 0);
    if (P.lockT > 0) { P.lockT -= DT; if (dir === -Math.sign(P.vx)) dir = 0; }
    if (dir) P.face = dir;
    const onG = !!P.ground, goo = env.goo ? H.goo : 1;
    let max = H.run * goo * spd, acc, dec;
    if (onG) { acc = H.accG; dec = H.decG; if (env.ice) { acc *= H.iceAcc; dec *= H.iceDec; } if (dir && Math.sign(P.vx) === -dir && !env.ice) acc *= H.turnG; }
    else { acc = H.accA; dec = H.decA; }
    if (P.kb > 0) { P.kb -= DT; acc *= H.knock; dec *= H.knock; }
    if (P.spring > 0) { P.spring -= DT; dec *= 0.15; }
    if (P.climb) P.vx = approach(P.vx, dir * 60, 900 * DT);
    else if (dir) P.vx = approach(P.vx, dir * max, acc * DT); else P.vx = approach(P.vx, 0, dec * DT);
    if (env.ax) P.vx += env.ax * DT;
    P.vx = clamp(P.vx, -480, 480);
    P.wall = 0; if (!onG && !P.climb) { if (this.touching(P, -1)) P.wall = -1; else if (this.touching(P, 1)) P.wall = 1; }
    if (P.wall && dir === -P.wall) { if (P.stickT < H.stick) { P.stickT += DT; P.vx = 0; } } else P.stickT = 0;
    if (onG) P.coyote = H.coyote; else P.coyote = Math.max(0, P.coyote - DT);
    const jv = H.jump * (env.goo ? H.gooJump : 1) * (this.opts.jump || 1);
    if (P.buf > 0 && !P.climb) {
      if (onG || P.coyote > 0) { P.vy = -jv * g; P.buf = 0; P.coyote = 0; P.ground = null; P.cut = false; this.fx.push({ k: "jump", x: P.x + P.w / 2, y: P.y + (g > 0 ? P.h : 0), t: this.t, p: P.idx }); }
      else if (P.wall) { P.vy = -H.wallJy * g * (this.opts.jump || 1); P.vx = -P.wall * H.wallJx; P.lockT = H.wallLock; P.buf = 0; P.cut = false; P.face = -P.wall; this.fx.push({ k: "wjump", x: P.x + (P.wall > 0 ? P.w : 0), y: P.y + P.h / 2, t: this.t, p: P.idx }); P.wall = 0; }
    }
    if (!jHeld && !P.cut && P.vy * g < 0 && P.spring <= 0) { P.vy *= H.cut; P.cut = true; }
    if (P.vy * g >= 0) P.cut = true;
    if (P.climb) P.vy = ((D ? 1 : 0) - (U ? 1 : 0)) * H.ladder;
    else {
      let gr = H.grav * (this.opts.grav || 1) * (this.map.env?.grav || 1);
      if (jHeld && Math.abs(P.vy) < H.apexV && !onG) gr *= H.apex;
      P.vy += gr * g * DT;
      if (env.wy) P.vy += env.wy * DT;
      if (env.ay) P.vy += env.ay * DT;
      const cap = (P.wall && P.vy * g > 0 && dir === P.wall) ? H.slide : P.wall && P.vy * g > 0 ? H.slide * 1.6 : H.fall;
      if (P.vy * g > cap) P.vy = cap * g;
      if (P.vy * g < -600) P.vy = -600 * g;
    }
    P.ex = env.conv * 64 + env.wx;
    const wasG = onG, vyBefore = P.vy;
    this.moveX(P, (P.vx + P.ex) * DT * env.slow);
    P.ground = null;
    this.moveY(P, P.vy * DT * env.slow, false);
    if (P.ground && !wasG && P.buf > 0 && !P.climb) { P.vy = -jv * g; P.buf = 0; P.coyote = 0; P.ground = null; P.cut = false; this.fx.push({ k: "jump", x: P.x + P.w / 2, y: P.y + P.h, t: this.t, p: P.idx }); }
    if (P.ground && !wasG) { P.land = this.t; if (vyBefore * g > 200) this.fx.push({ k: "land", x: P.x + P.w / 2, y: P.y + (g > 0 ? P.h : 0), t: this.t, p: P.idx, v: vyBefore }); }
    this.movers(P);
    if (P.y > this.map.h * TILE + 32 || P.y < -260) { if (this.auth) this.kill(P, "fall", null, null); }
    if (this.auth && P.state === "run") this.hazards(P);
    if (this.auth && this.star && !this.star.by && P.state === "run" && hit({ x: P.x, y: P.y, w: P.w, h: P.h }, { x: this.star.x - 6, y: this.star.y - 6, w: 12, h: 12 })) { this.star.by = P.id; this.setStar(); this.fx.push({ k: "star", x: this.star.x, y: this.star.y, t: this.t, p: P.idx }); }
    if (this.auth && P.state === "run") { const G = this.map.goal; if (hit({ x: P.x, y: P.y, w: P.w, h: P.h }, G)) { P.state = "goal"; P.at = this.t; P.rank = ++this.order; this.fx.push({ k: "goal", x: P.x + P.w / 2, y: P.y + P.h / 2, t: this.t, p: P.idx }); } }
  }
  touching(P, side) { const box = side > 0 ? [P.x + P.w, P.y + 2, P.x + P.w + 1, P.y + P.h - 2] : [P.x - 1, P.y + 2, P.x, P.y + P.h - 2]; const s = this.solidsNear(box[0], box[1], box[2], box[3], this._t2 || (this._t2 = [])); return s.some(r => !r.one); }
  moveX(P, dx) {
    if (!dx) return;
    P.x += dx;
    const s = this.solidsNear(P.x, P.y, P.x + P.w, P.y + P.h, this._tmp || (this._tmp = []));
    for (const r of s) { if (r.one) continue; if (!hit({ x: P.x, y: P.y, w: P.w, h: P.h }, r)) continue; if (dx > 0) P.x = r.x - P.w; else P.x = r.x + r.w; P.vx = 0; }
  }
  moveY(P, dy, carry) {
    if (!dy) return;
    const prevBot = P.y + P.h, prevTop = P.y; P.y += dy;
    const s = this.solidsNear(P.x, P.y, P.x + P.w, P.y + P.h, this._tmp || (this._tmp = []));
    for (const r of s) {
      if (!hit({ x: P.x, y: P.y, w: P.w, h: P.h }, r)) continue;
      if (r.one) { if (P.g > 0 && dy > 0 && prevBot <= r.y + 0.01 && !(P.in & IN.D)) { P.y = r.y - P.h; P.ground = r; P.vy = 0; } continue; }
      if (dy > 0) { P.y = r.y - P.h; if (!carry) { if (P.g > 0) P.ground = r; P.vy = 0; } }
      else { P.y = r.y + r.h; if (!carry) { if (P.g < 0) P.ground = r; P.vy = 0; } }
      if (r.o && r.o.type === "fake" && r.o.cr == null && P.ground === r) { r.o.cr = this.t + 0.4; if (this.auth) this.setSt(r.o, "cr", r.o.cr); this.touch(P, r.o, "fake"); this.fx.push({ k: "crack", o: r.o.id, t: this.t }); }
    }
  }
  // 몸을 움직이는 장치 (화면 예측도 같이): 스프링·대포·순간이동·랜덤 포털·망치·압력판(밟기 표시만)
  movers(P) {
    const box = { x: P.x, y: P.y, w: P.w, h: P.h }, cx = P.x + P.w / 2, cy = P.y + P.h / 2;
    if (P.tpCd > 0) P.tpCd -= DT;
    for (const o of this.objs) {
      if (o.gone) continue;
      switch (o.type) {
        case "spring": {
          const R = objRect(o), f = FACE[o.r & 3];
          const Z = f[0] ? { x: R.x + (f[0] > 0 ? 8 : 0), y: R.y + 1, w: 8, h: 14 } : { x: R.x + 2, y: R.y + (f[1] < 0 ? 8 : 0), w: 12, h: 8 };
          if (!hit(Z, box) || (o.cdP?.[P.idx] && this.t < o.cdP[P.idx])) break;
          if (f[1] < 0 && P.vy < -50) break;
          (o.cdP || (o.cdP = {}))[P.idx] = this.t + 0.15;
          if (f[1]) { P.vy = f[1] * 470; P.ground = null; P.cut = true; P.spring = 0.12; } else { P.vx = f[0] * 400; P.vy = -230; P.ground = null; P.kb = 0.25; P.spring = 0.25; }
          P.climb = false; P.coyote = 0; this.touch(P, o, "spring"); o.bounceT = this.t;
          this.fx.push({ k: "spring", o: o.id, t: this.t, p: P.idx }); break;
        }
        case "cannon": { if (P.canCd && this.t < P.canCd) break; const R = objRect(o); if (cx > R.x + 4 && cx < R.x + 28 && cy > R.y + 4 && cy < R.y + 28) { P.can = { id: o.id, at: this.t + 0.35 }; P.climb = false; this.touch(P, o, "cannon"); this.fx.push({ k: "load", o: o.id, t: this.t, p: P.idx }); } break; }
        case "tele": { if (P.tpCd > 0 || o.x2 == null) break; const R = objRect(o), R2 = { x: o.x2 * TILE, y: o.y2 * TILE, w: TILE, h: 2 * TILE }; let to = null; if (hit(R, box)) to = R2; else if (hit(R2, box)) to = R; if (to) { this.fx.push({ k: "tp", x: cx, y: cy, t: this.t, p: P.idx }); P.x = to.x + 8 - P.w / 2; P.y = to.y + to.h - P.h - 0.01; P.tpCd = 0.5; P.ground = null; this.touch(P, o, "tele"); this.fx.push({ k: "tp", x: P.x + P.w / 2, y: P.y + P.h / 2, t: this.t, p: P.idx }); } break; }
        case "rportal": { if (P.tpCd > 0) break; const R = objRect(o); if (!hit(R, box)) break; const st = this.stands || (this.stands = standCells(this.map).filter(([x, y]) => { const g = this.map.goal; return Math.abs(x * TILE - g.x) > 5 * TILE || Math.abs(y * TILE - g.y) > 4 * TILE; })); if (!st.length) break; const [sx, sy] = st[Math.floor(hash2(o.id * 131 + P.idx, this.tick) * st.length)]; this.fx.push({ k: "tp", x: cx, y: cy, t: this.t, p: P.idx }); P.x = sx * TILE + 8 - P.w / 2; P.y = (sy + 1) * TILE - P.h - 0.01; P.vx = P.vy = 0; P.tpCd = 0.8; P.ground = null; this.touch(P, o, "rportal"); this.fx.push({ k: "tp", x: P.x + P.w / 2, y: P.y + P.h / 2, t: this.t, p: P.idx }); break; }
        case "hammer": { const [hx, hy] = this.hammerHead(o); if ((hx - cx) ** 2 + (hy - cy) ** 2 < 12 * 12 && !(P.hamCd && this.t < P.hamCd)) { const s = Math.sign(cx - (objRect(o).x + 8)) || 1; P.vx = s * 430; P.vy = -280; P.kb = 0.45; P.spring = 0.25; P.ground = null; P.hamCd = this.t + 0.5; this.touch(P, o, "hammer"); this.fx.push({ k: "bonk", x: hx, y: hy, t: this.t, p: P.idx }); } break; }
      }
    }
  }
  hammerHead(o) { return hammerHead(o, this.tt(o)); }
  beamLen(x, y, dx, dy, max) { if (this._blkT !== this.tick) { this._blkT = this.tick; const b = this._blk || (this._blk = []); b.length = 0; for (const o of this.objs) if (BLOCKERS.has(o.type)) { const r = this.solidOf(o); if (r) b.push(r); } } return beamLen(this.map, x, y, dx, dy, max, this._blk); }
  // 서버만: 닿으면 탈락·스위치
  hazards(P) {
    const box = { x: P.x + 1, y: P.y + 1, w: P.w - 2, h: P.h - 2 }, cx = P.x + P.w / 2, cy = P.y + P.h / 2, calm = this.calm();
    const tx0 = Math.floor(box.x / TILE), tx1 = Math.floor((box.x + box.w) / TILE), ty0 = Math.floor(box.y / TILE), ty1 = Math.floor((box.y + box.h) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const c = tileAt(this.map, tx, ty); if (c === T.K) { if (hit(box, { x: tx * TILE + 2, y: ty * TILE + 8, w: 12, h: 8 })) return this.kill(P, "spike", null, null); } else if (c === T.L) { if (hit(box, { x: tx * TILE, y: ty * TILE + 4, w: 16, h: 12 })) return this.kill(P, "lava", null, null); } }
    if (this.lava && P.y + P.h > this.lava.y + 3) return this.kill(P, "lava", null, null);
    for (const o of this.objs) {
      if (o.gone) continue;
      const t = this.tt(o);
      switch (o.type) {
        case "spike": { if (calm) break; const R = objRect(o), f = FACE[o.r & 3]; const Z = f[1] < 0 ? { x: R.x + 2, y: R.y + 7, w: 12, h: 9 } : f[1] > 0 ? { x: R.x + 2, y: R.y, w: 12, h: 9 } : f[0] > 0 ? { x: R.x, y: R.y + 2, w: 9, h: 12 } : { x: R.x + 7, y: R.y + 2, w: 9, h: 12 }; if (hit(box, Z)) return this.kill(P, "spike", o.owner, o.id); break; }
        case "saw": { if (calm) break; const [sx, sy] = sawPos(o, t), nx = clamp(sx, box.x, box.x + box.w), ny = clamp(sy, box.y, box.y + box.h); if ((nx - sx) ** 2 + (ny - sy) ** 2 < 49) return this.kill(P, "saw", o.owner, o.id); break; }
        case "flame": { if (calm || flameState(o, t) !== "fire") break; const R = objRect(o), [dx, dy] = DIR[(o.r + flip2(o)) & 3], len = Math.min(3 * TILE, this.beamLen(R.x + 8, R.y + 8, dx, dy, 3 * TILE + 8) - 8); const Z = { x: R.x + 8 + Math.min(0, dx * (len + 8)) + (dx ? (dx > 0 ? 8 : 0) : -5), y: R.y + 8 + Math.min(0, dy * (len + 8)) + (dy ? (dy > 0 ? 8 : 0) : -5), w: dx ? len : 10, h: dy ? len : 10 }; if (hit(box, Z)) return this.kill(P, "flame", o.owner, o.id); break; }
        case "laser": { if (calm || laserState(o, t) !== "fire") break; const R = objRect(o), [dx, dy] = DIR[(o.r + flip2(o)) & 3], len = this.beamLen(R.x + 8, R.y + 8, dx, dy); const Z = { x: R.x + 8 + Math.min(0, dx * len) - (dx ? 0 : 2), y: R.y + 8 + Math.min(0, dy * len) - (dy ? 0 : 2), w: dx ? len : 4, h: dy ? len : 4 }; if (hit(box, Z)) return this.kill(P, "laser", o.owner, o.id); break; }
        case "rlaser": { if (calm) break; const R = objRect(o), a = rlaserAng(o, t), dx = dcos(a), dy = dsin(a), ox = R.x + 8, oy = R.y + 8, len = this.beamLen(ox, oy, dx, dy, 9 * TILE); const px = cx - ox, py = cy - oy, along = px * dx + py * dy; if (along > 6 && along < len && Math.abs(px * dy - py * dx) < P.w / 2 + 1.5) return this.kill(P, "laser", o.owner, o.id); break; }
        case "crusher": { if (calm) break; const [k, danger] = crusherK(o, t); if (!danger || k < 0.5) break; const R = objRect(o); const head = { x: R.x, y: R.y + k * (o.reach || 0), w: R.w, h: R.h }; const below = { x: head.x + 2, y: head.y + head.h - 2, w: head.w - 4, h: 4 }; if (hit(box, head) || (hit(box, below) && P.ground)) return this.kill(P, "crush", o.owner, o.id); break; }
        case "hole": { const R = objRect(o); if ((R.x + 8 - cx) ** 2 + (R.y + 8 - cy) ** 2 < 36) return this.kill(P, "hole", o.owner, o.id); break; }
        case "ibomb": case "cbomb": { const R = objRect(o); if (hit(box, { x: R.x + 3, y: R.y + 4, w: 10, h: 12 })) { this.boom(o, 0); return; } break; }
        case "tbomb": { if (o.arm != null) break; const R = objRect(o); if (Math.abs(R.x + 8 - cx) < 20 && Math.abs(R.y + 8 - cy) < 20) { this.setSt(o, "arm", this.t); this.fx.push({ k: "arm", o: o.id, t: this.t }); } break; }
        case "mine": { if (o.arm != null || calm) break; const R = objRect(o); if (Math.abs(R.x + 8 - cx) < 22 && Math.abs(R.y + 8 - cy) < 18) { this.setSt(o, "arm", this.t); this.fx.push({ k: "beep", o: o.id, t: this.t }); } break; }
        case "plate": case "flip": {
          const R = objRect(o), on = hit(box, { x: R.x + 1, y: R.y + 10, w: 14, h: 6 });
          if (on && !(o.pressP && o.pressP[P.idx])) { (o.pressP || (o.pressP = {}))[P.idx] = 1; this.press(o, P); }
          else if (!on && o.pressP?.[P.idx]) o.pressP[P.idx] = 0;
          break;
        }
      }
      if (P.state !== "run") return;
    }
  }
  // 압력판·반전기 밟음 (사람마다 한 번 들어갈 때)
  press(o, P) {
    this.setSt(o, "pt", this.t); this.fx.push({ k: "click", o: o.id, t: this.t, p: P.idx });
    const q = o.link != null ? this.byId.get(o.link) : null; if (!q || q.gone) return;
    this.touch(P, o, "press");
    if (o.type === "flip") { this.setSt(q, "rev", q.rev ? 0 : 1); this.fx.push({ k: "rev", o: q.id, t: this.t }); return; }
    // 압력판: 연결된 함정 작동 (시간 함수는 trig 시각 기준)
    const now = this.tt(q);
    if (q.type === "door" || q.type === "flame" || q.type === "laser" || q.type === "crusher") { if (q.type === "door" || q.trig == null || now - q.trig > 2.2) this.setSt(q, "trig", now); }
    else if (q.type === "arrow") this.setSt(q, "fire", this.t + 0.15);
    else if (q.type === "ball" && q.drop == null) this.setSt(q, "fire", this.t);
    else if (q.type === "missile") this.setSt(q, "fire", this.t);
    else if (q.type === "tbomb" && q.arm == null) this.setSt(q, "arm", this.t - 2);
  }
  kill(P, cause, owner, src) {
    if (P.state !== "run") return;
    P.state = "dead"; P.at = this.t; P.cause = cause; P.killer = owner ?? null; P.src = src ?? null;
    let recent = P.touch.filter(x => this.t - x.t <= LIM.touchKeep && x.o !== src);
    if (src == null && recent.length) { const by = [...recent].reverse().find(x => x.owner != null && x.owner !== P.id); if (by) { P.killer = by.owner; P.src = src = by.o; P.push = 1; recent = recent.filter(x => x !== by); } }
    // 콤보: 죽기 전 2.5초 안에 나를 움직인 다른 설치물들
    P.combo = recent.length && src != null ? recent.map(x => ({ o: x.o, type: x.type, owner: x.owner })) : null;
    this.fx.push({ k: "die", x: P.x + P.w / 2, y: P.y + P.h / 2, t: this.t, p: P.idx, cause, combo: P.combo ? [this.byId.get(src)?.type || cause, ...P.combo.map(c => c.type)] : null, killer: P.killer });
  }
  done() { for (const P of this.P.values()) if (P.state === "run") return false; return true; }
}

// 크러셔가 내려올 거리 (아래 벽까지, 최대 5칸) — 설치 때 한 번 계산
export function crusherReach(map, o) { const [w] = footprint(o.type, o.r); let k = 0; outer: for (k = 1; k <= 5; k++) for (let i = 0; i < w; i++) if (isSolidTile(tileAt(map, o.x + i, o.y + k))) break outer; return (k - 1) * TILE; }

// ---- 네트워크: 내 캐릭터 상태 저장·복원, 남의 캐릭터 요약 ----
const OWN_KEYS = ["x", "y", "vx", "vy", "ex", "g", "face", "coyote", "buf", "held", "uheld", "cut", "wall", "wallT", "lockT", "stickT", "climb", "kb", "spring", "state", "land", "tpCd", "canCd", "hamCd"];
export function ownState(P) { const o = {}; for (const k of OWN_KEYS) o[k] = P[k]; o.gr = P.ground ? (P.ground.o ? P.ground.o.id : -1) : 0; o.can = P.can; return o; }
export function setOwnState(W, P, o) { for (const k of OWN_KEYS) if (o[k] !== undefined) P[k] = o[k]; P.can = o.can || null; P.ground = null; if (o.gr) { if (o.gr === -1) { const up = P.g < 0, sv = W.solidsNear(P.x, up ? P.y - 1 : P.y + P.h, P.x + P.w, up ? P.y : P.y + P.h + 1, []); P.ground = sv.find(r => !r.o) || { x: 0, y: 0, w: 0, h: 0, o: null, one: 0 }; } /* 밟은 지형 칸 그대로 (얼음이면 얼음) */ else { const ob = W.byId.get(o.gr); P.ground = ob ? (W.solidOf(ob) || { o: ob }) : null; } } }
export function packOther(P) { const st = P.state === "run" ? 0 : P.state === "goal" ? 1 : 2; return [P.idx, Math.round(P.x * 8), Math.round(P.y * 8), Math.round(P.vx), Math.round(P.vy), st | (P.face < 0 ? 4 : 0) | (P.ground ? 8 : 0) | (P.wall < 0 ? 16 : P.wall > 0 ? 32 : 0) | (P.climb ? 64 : 0) | (P.g < 0 ? 128 : 0) | (P.can ? 256 : 0)]; }
export function unpackOther(a) { const b = a[5]; return { idx: a[0], x: a[1] / 8, y: a[2] / 8, vx: a[3], vy: a[4], state: ["run", "goal", "dead"][b & 3], face: b & 4 ? -1 : 1, ground: !!(b & 8), wall: b & 16 ? -1 : b & 32 ? 1 : 0, climb: !!(b & 64), g: b & 128 ? -1 : 1, can: !!(b & 256) }; }

// ---- 맵 검사: 출발에서 도착까지 실제 물리로 갈 수 있나 (벽 점프 없이, 달리기·점프만) ----
// 서 있는 칸마다 "방향 × 점프 길이" 동작을 실제로 돌려서 어디에 내리는지 → 너비 우선 탐색
const MACROS = []; for (const d of [-1, 0, 1]) for (const j of [0, 3, 7, 12, 22, 40]) if (d || j) MACROS.push([d, j]);
export function checkMap(map, objs = []) {
  const still = objs.filter(o => ["plank", "steel", "brick", "ladder", "ice", "goo", "spring", "conveyor"].includes(o.type) || ((o.preset || o.owner == null) && TRAPS[o.type]?.solid));
  const W = new World({ map: { ...map, env: { ...map.env, lavaRise: null } }, objs: still, players: [], seed: 1, auth: true, opts: {} });
  const key = (x, y) => y * map.w + x, seen = new Set(), q = [];
  const s = map.start, sx = Math.floor(s.x / TILE), sy = Math.floor((s.y - 1) / TILE);
  q.push([sx, sy, s.x - PHYS.w / 2]); seen.add(key(sx, sy));
  let steps = 0;
  while (q.length) {
    const [cx, cy, px] = q.shift();
    for (const [d, j] of MACROS) {
      for (const run of d ? [0, 1] : [0]) {
        W.P.clear(); const P = W.addPlayer({ id: "c", idx: 0 }); P.x = px; P.y = (cy + 1) * TILE - P.h - 0.01; P.vx = run ? d * PHYS.run : 0; P.ground = { x: 0, y: 0, w: 0, h: 0, o: null, one: 0 };
        W.t = 0; W.tick = 0; W.fx.length = 0; let landed = null;
        for (let k = 0; k < 150; k++) {
          W.setInput("c", (d < 0 ? IN.L : d > 0 ? IN.R : 0) | (k < j ? IN.J : 0)); W.step(); steps++;
          if (P.state === "goal") return { ok: true, steps, cells: seen.size };
          if (P.state !== "run") break;
          if (k > 2 && P.ground && (j === 0 ? k >= 7 : P.vy >= 0)) { landed = P; break; }
        }
        if (!landed) continue;
        const nx = Math.floor((P.x + P.w / 2) / TILE), ny = Math.floor((P.y + P.h - 1) / TILE), kk = key(nx, ny);
        if (!seen.has(kk)) { seen.add(kk); q.push([nx, ny, P.x]); }
      }
    }
  }
  return { ok: false, steps, cells: seen.size };
}
