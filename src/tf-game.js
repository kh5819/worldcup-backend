// =========================
// 함정 제작소 — 라운드 진행·설치 검사·점수 (화면 = 서버 같은 파일, DOM 없음)
// 고르기 → 설치 → 준비 3초 → 돌파 → 결과 → 다음 라운드 (설치물은 남음)
// 서버가 이것을 돌리고, 혼자 하기는 화면이 직접 돌림
// =========================
import { TILE, DT, TRAPS, LIVE, RARITY, SCORE, ROUND, T, EVENTS, EVENT_IDS } from "./tf-data.js";
import { World, makeMap, footprint, seededRng, tileAt, SWAP, crusherReach, standCells } from "./tf-sim.js";
import { MAPS } from "./tf-maps.js";

export const PHASES = ["pick", "place", "ready", "run", "result", "end"];
// 모드: classic 기본 · survival 용암이 매 라운드 차오름 · master 한 명이 함정 3개 설치하고 나머지가 돌파 · team 두 팀 합산
export const MODES = ["classic", "survival", "master", "team"];
export function defaultOpts() { return { rounds: ROUND.rounds, place: ROUND.place, pick: ROUND.pick, run: ROUND.run, target: 0, rare: 1, events: 1, collide: false, mode: "classic" }; }
export function cleanOpts(o = {}) {
  const d = defaultOpts(), n = (v, a, b, def) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : def; };
  return { rounds: n(o.rounds, 3, 20, d.rounds), place: n(o.place, 10, 40, d.place), pick: n(o.pick, 6, 20, d.pick), run: n(o.run, 30, 120, d.run), target: n(o.target, 0, 3000, 0), rare: [0, 1, 2].includes(Number(o.rare)) ? Number(o.rare) : 1, events: [0, 1, 2].includes(Number(o.events)) ? Number(o.events) : 1, collide: !!o.collide, mode: MODES.includes(o.mode) ? o.mode : "classic" };
}

// 보호 구역 (출발·도착 주변) — 칸 단위 사각형
export function protectedZones(map) {
  const s = map.start, g = map.goal;
  const sx = Math.floor(s.x / TILE), sy = Math.floor(s.y / TILE);
  return [{ x: sx - 2, y: sy - 4, w: 5, h: 4 }, { x: Math.floor(g.x / TILE) - 1, y: Math.floor(g.y / TILE) - 1, w: Math.ceil(g.w / TILE) + 2, h: Math.ceil(g.h / TILE) + 2 }];
}
const rectHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// 설치 가능? → { ok, why } (why: out·wall·overlap·zone)
export const ZONES = new Set(["gravity", "slowz"]); // 겹쳐 놓는 구역 (벽 위에도)
export const DANGER = new Set(["spike", "saw", "arrow", "flame", "laser", "hammer", "crusher", "missile", "rlaser", "mine", "ibomb", "tbomb", "cbomb", "ball", "hole"]);
// 화면·서버에 보내는 설치물 모양
export const pubObj = (o) => { const x = { id: o.id, type: o.type, x: o.x, y: o.y, r: o.r, owner: o.owner, ph: o.ph, round: o.round }; if (o.x2 != null) { x.x2 = o.x2; x.y2 = o.y2; } if (o.reach != null) x.reach = o.reach; if (o.preset) x.preset = 1; return x; };
export function canPlace(map, objs, type, x, y, r = 0) {
  const d = TRAPS[type]; if (!d) return { ok: false, why: "type" };
  if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, why: "out" };
  const [w, h] = footprint(type, r), box = { x, y, w, h };
  if (x < 1 || y < 1 || x + w > map.w - 1 || y + h > map.h - 1) return { ok: false, why: "out" };
  for (const z of protectedZones(map)) if (rectHit(box, z) && type !== "wreck") return { ok: false, why: "zone" };
  if (d.instant) return { ok: true }; // 철거 폭탄: 아무 데나 (보호 구역만 제외)
  const zone = ZONES.has(type);
  if (!zone) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (tileAt(map, x + i, y + j) !== T.E) return { ok: false, why: "wall" };
  for (const o of objs) {
    if (zone !== ZONES.has(o.type)) continue; // 구역은 구역끼리만 안 겹치게
    const [ow, oh] = footprint(o.type, o.r); if (rectHit(box, { x: o.x, y: o.y, w: ow, h: oh })) return { ok: false, why: "overlap" };
    if (o.x2 != null && rectHit(box, { x: o.x2, y: o.y2, w: 1, h: 2 })) return { ok: false, why: "overlap" };
  }
  return { ok: true };
}

// 순간이동기 두 번째 칸: 첫 칸과 3칸 이상 떨어져야
export function canPlacePair(map, objs, x, y, x2, y2) {
  const a = canPlace(map, objs, "tele", x, y, 0); if (!a.ok) return a;
  const b = canPlace(map, objs, "tele", x2, y2, 0); if (!b.ok) return b;
  if (Math.abs(x - x2) < 3 && Math.abs(y - y2) < 3) return { ok: false, why: "near" };
  return { ok: true };
}
// 고르기 후보 (등급 가중치 + 역전 보정)
function rollOffers(rng, n, rareBoost, setting, rareOnly) {
  const ids = [...LIVE].filter(id => TRAPS[id] && (!rareOnly || TRAPS[id].rar !== "c"));
  const wOf = (id) => { const r = TRAPS[id].rar; let w = RARITY[r].w; if (setting === 0) w = r === "c" ? w * 1.6 : w * 0.6; if (setting === 2) w = r === "c" ? w * 0.6 : w * 1.5; if (r !== "c") w *= 1 + rareBoost; return w; };
  const out = [];
  while (out.length < n) {
    const pool = ids.filter(id => !out.includes(id)); if (!pool.length) break;
    let sum = 0; for (const id of pool) sum += wOf(id); let k = rng() * sum;
    for (const id of pool) { k -= wOf(id); if (k <= 0) { out.push(id); break; } }
    if (k > 0) out.push(pool[pool.length - 1]);
  }
  return out;
}

export class Game {
  constructor({ mapId = "forest", players = [], seed = 1, opts = {}, mapDef = null }) {
    this.opts = cleanOpts(opts); this.seed = seed >>> 0; this.rng = seededRng(this.seed);
    this.mapDef = mapDef || MAPS[mapId] || MAPS.forest; this.map = makeMap(this.mapDef);
    this.objs = []; this.objN = 0; this.round = 0; this.ev = null;
    this.objs = presetObjs(this.map); this.objN = this.objs.length; this.phase = "pick"; this.timer = 0;
    this.P = new Map(); for (const p of players) this.addPlayer(p);
    this.world = null; this.log = []; this.events = []; this.fails = 0; this.history = [];
    this.startRound();
  }
  addPlayer({ id, name = "", char = 0, team, bot = false, skill }) { if (team == null) team = this.P.size % 2; const P = { id, name, char, team: team ? 1 : 0, bot, skill, score: 0, streak: 0, offer: [], pick: null, placed: null, tries: 0, last: null, queue: [] }; this.P.set(id, P); return P; }
  get mode() { return this.opts.mode; }
  // 팀 점수 [0팀, 1팀]
  teamScores() { const t = [0, 0]; for (const P of this.P.values()) t[P.team] += P.score; return t; }
  emit(e) { this.events.push(e); if (this.events.length > 400) this.events.splice(0, 200); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  standings() { if (this.mode === "team") { const ts = this.teamScores(); return [...this.P.values()].sort((a, b) => (ts[b.team] - ts[a.team]) || (b.score - a.score)); } return [...this.P.values()].sort((a, b) => b.score - a.score); }

  startRound() {
    this.round++; this.phase = "pick"; this.timer = this.opts.pick;
    // 돌발 이벤트 (2라운드부터, 같은 것 연속 안 나옴)
    const evP = [0, 0.35, 0.7][this.opts.events] || 0; const prevEv = this.ev;
    this.ev = this.round >= 2 && this.rng() < evP ? EVENT_IDS.filter(e => e !== prevEv)[Math.floor(this.rng() * (EVENT_IDS.length - 1))] : null;
    const eg = this.ev ? EVENTS[this.ev].g || {} : {};
    if (eg.cleanup) { const cand = this.objs.filter(o => !o.preset); for (let i = 0; i < eg.cleanup && cand.length; i++) { const o = cand.splice(Math.floor(this.rng() * cand.length), 1)[0]; this.objs = this.objs.filter(q => q !== o); } }
    if (this.ev) this.emit({ k: "event", ev: this.ev });
    if (this.mode === "master") { const ids = [...this.P.keys()]; this.master = ids[(this.round - 1) % ids.length]; } else this.master = null;
    const st = this.standings(), lastScore = st.length ? st[st.length - 1].score : 0, topScore = st.length ? st[0].score : 0;
    for (const P of this.P.values()) {
      const behind = this.P.size > 1 && P.score === lastScore && topScore - lastScore >= 60; // 꼴찌 역전 보정
      P.offer = rollOffers(this.rng, behind ? 4 : 3, behind ? SCORE.catchupRare * 4 : 0, this.opts.rare, !!eg.rare); P.pick = null; P.placed = null; P.tries = 0; P.behind = behind;
    }
    this.emit({ k: "round", round: this.round });
    if (this.master) { const M = this.P.get(this.master); M.queue = rollOffers(this.rng, 3, 0.4, this.opts.rare, !!eg.rare); for (const P of this.P.values()) { P.offer = []; P.pick = null; } this.toPlace(); }
  }
  // 고르기
  choose(id, i) {
    const P = this.P.get(id); if (!P || this.phase !== "pick" || P.pick) return false;
    const t = P.offer[i]; if (!t) return false; P.pick = t; this.emit({ k: "picked", id, type: t });
    if ([...this.P.values()].every(Q => Q.pick)) this.toPlace();
    return true;
  }
  toPlace() {
    if (this.master) { for (const P of this.P.values()) { if (P.id === this.master) { P.pick = P.queue.shift() || null; P.placed = null; } else { P.pick = null; P.placed = { skipped: true }; } } this.phase = "place"; this.timer = Math.max(30, this.opts.place + 10); this.emit({ k: "place" }); return; }
    for (const P of this.P.values()) if (!P.pick) P.pick = P.offer[0]; this.phase = "place"; this.timer = this.opts.place; this.emit({ k: "place" });
  }
  // 설치 (서버가 최종 판단 — 거절되면 이유를 돌려주고 다시 고를 수 있음)
  place(id, x, y, r = 0, f = 0, x2, y2) {
    const P = this.P.get(id); if (!P || this.phase !== "place" || !P.pick || P.placed) return { ok: false, why: "phase" };
    r = (Number(r) | 0) & 3; x = Number(x); y = Number(y);
    if (!TRAPS[P.pick].rot) r = 0; else if (SWAP.has(P.pick)) r &= 1; else if (P.pick === "conveyor") r &= 2;
    const pair = !!TRAPS[P.pick].pair; if (pair) { x2 = Number(x2); y2 = Number(y2); if (!Number.isInteger(x2) || !Number.isInteger(y2)) return { ok: false, why: "pair" }; }
    const c = pair ? canPlacePair(this.map, this.objs, x, y, x2, y2) : canPlace(this.map, this.objs, P.pick, x, y, r); if (!c.ok) { P.tries++; return c; }
    if (TRAPS[P.pick].instant) { // 철거: 3×3 안의 설치물 지움
      const box = { x, y, w: 3, h: 3 }, gone = this.objs.filter(o => { if (o.preset) return false; const [w, h] = footprint(o.type, o.r); return rectHit(box, { x: o.x, y: o.y, w, h }) || (o.x2 != null && rectHit(box, { x: o.x2, y: o.y2, w: 1, h: 2 })); }).map(o => o.id);
      this.objs = this.objs.filter(o => !gone.includes(o.id)); P.placed = { type: P.pick, x, y, r, gone }; this.emit({ k: "wreck", id, x, y, gone });
    } else {
      const o = { id: ++this.objN, type: P.pick, x, y, r, f: f ? 1 : 0, owner: id, round: this.round, ph: this.rng() * 2 };
      if (pair) { o.x2 = x2; o.y2 = y2; }
      if (o.type === "crusher") o.reach = crusherReach(this.map, o);
      this.objs.push(o); P.placed = o; this.emit({ k: "placed", id, o });
    }
    // 트랩 마스터: 남은 것 이어서
    if (P.queue?.length && id === this.master) { P.last = P.placed; P.pick = P.queue.shift(); P.placed = null; return { ok: true, next: P.pick }; }
    if ([...this.P.values()].every(Q => Q.placed)) this.toReady();
    return { ok: true };
  }
  toReady() { this.phase = "ready"; this.timer = ROUND.ready; this.emit({ k: "ready" }); }
  toRun() {
    const eg = this.ev ? EVENTS[this.ev].g || {} : {};
    this.phase = "run"; this.timer = eg.run || this.opts.run;
    if (eg.gift) this.dropGifts(eg.gift);
    if (eg.star) { const st = standCells(this.map).filter(([x, y]) => { const s = this.map.start, g = this.map.goal; return Math.abs(x * TILE - s.x) > 6 * TILE && Math.abs(x * TILE - g.x) > 4 * TILE; }); if (st.length) { const [x, y] = st[Math.floor(this.rng() * st.length)]; this.star = { x: x * TILE + 8, y: y * TILE + 2 }; } } else this.star = null;
    const seats = [...this.P.values()].map((P, i) => ({ id: P.id, idx: i, name: P.name, char: P.char, team: P.team, bot: P.bot })).filter(s => s.id !== this.master); // 마스터는 안 뜀
    this.world = new World({ map: this.map, objs: this.objs, players: seats, seed: this.seed + this.round * 7919, auth: true, opts: this.worldOpts() });
    this.emit({ k: "run" });
  }
  // 돌파 세계 옵션 (화면 예측도 같은 값으로 만듦)
  worldOpts() { const w = this.ev ? EVENTS[this.ev].w || {} : {}; const o = { ...w, collide: this.opts.collide }; if (this.mode === "survival") o.lavaRise = 1; if (this.star) o.star = this.star; return o; }
  // 깜짝 선물: 주인 없는 함정 2개를 아무 데나
  dropGifts(n) {
    const pool = ["spike", "saw", "arrow", "spring", "fan", "mine", "ibomb", "flame", "hammer", "goo", "ice", "conveyor"];
    for (let k = 0; k < n; k++) for (let tries = 0; tries < 60; tries++) {
      const type = pool[Math.floor(this.rng() * pool.length)], x = 2 + Math.floor(this.rng() * (this.map.w - 4)), y = 2 + Math.floor(this.rng() * (this.map.h - 4)), r = TRAPS[type].rot ? Math.floor(this.rng() * 4) : 0;
      if (!canPlace(this.map, this.objs, type, x, y, r).ok) continue;
      const o = { id: ++this.objN, type, x, y, r, owner: null, round: this.round, ph: this.rng() * 2, gift: 1 }; this.objs.push(o); this.emit({ k: "gift", o }); break;
    }
  }
  // 1/60초 진행 (서버 틱마다 여러 번 불러도 됨)
  step() {
    if (this.phase === "end") return;
    if (this.phase === "run") {
      this.world.step(); this.timer -= DT;
      if (this.world.done() || this.timer <= 0) this.endRun();
      return;
    }
    this.timer -= DT;
    if (this.timer > 0) return;
    if (this.phase === "pick") this.toPlace();
    else if (this.phase === "place") { for (const P of this.P.values()) if (!P.placed) P.placed = { skipped: true }; this.toReady(); }
    else if (this.phase === "ready") this.toRun();
    else if (this.phase === "result") this.next();
  }
  endRun() {
    const W = this.world;
    for (const Q of W.P.values()) if (Q.state === "run") { Q.state = "dead"; Q.cause = "time"; Q.at = W.t; }
    const res = this.score(W);
    // 폭발로 부서진 것은 다음 라운드에도 없음
    const broke = W.objs.filter(o => o.gone).map(o => o.id); if (broke.length) { this.objs = this.objs.filter(o => !broke.includes(o.id)); res.broke = broke; }
    if (W.star?.by) res.star = W.star.by;
    this.history.push(res); this.phase = "result"; this.timer = ROUND.result; this.emit({ k: "result", res });
  }
  // ---- 점수 ----
  score(W) {
    const rows = [], all = [...W.P.values()], N = all.length, arrived = all.filter(Q => Q.state === "goal").sort((a, b) => a.rank - b.rank);
    const add = (id, k, v) => { const R = rows.find(x => x.id === id); if (R) { R.pts.push([k, v]); R.gain += v; } };
    for (const Q of all) rows.push({ id: Q.id, state: Q.state, cause: Q.cause, rank: Q.rank || 0, killer: Q.killer, gain: 0, pts: [] });
    const allClear = N > 1 && arrived.length === N && !this.master, none = arrived.length === 0;
    const sameTeam = (a, b) => this.mode === "team" && this.P.get(a)?.team === this.P.get(b)?.team;
    if (this.master) {
      // 트랩 마스터: 돌파한 사람 도착 100(+1등 30), 마스터는 탈락 1명당 20 — 아무도 못 깨면 아무도 0 (불가능한 맵 방지)
      rows.push({ id: this.master, state: "master", gain: 0, pts: [], rank: 0 });
      if (!none) { for (const Q of arrived) add(Q.id, "goal", SCORE.goal); add(arrived[0].id, "first", SCORE.first); const dead = all.filter(Q => Q.state === "dead" && Q.cause !== "time").length; if (dead) add(this.master, "kill", SCORE.kill * dead); }
    }
    else if (N === 1) { if (arrived.length) add(arrived[0].id, "goal", SCORE.goal); } // 혼자 연습은 도착 점수만
    else if (!allClear && !none) {
      for (const Q of arrived) { add(Q.id, "goal", SCORE.goal); const P = this.P.get(Q.id); if (P.streak > 0) add(Q.id, "streak", SCORE.streak); }
      add(arrived[0].id, "first", SCORE.first);
      if (arrived.length === 1) add(arrived[0].id, "solo", SCORE.solo);
      // 함정 처치: 같은 사람은 한 라운드에 한 번, 자기 함정에 자기가 당하면 없음, 탈락자만
      const paid = new Set();
      for (const Q of all) {
        if (Q.state !== "dead" || !Q.killer || Q.killer === Q.id || !this.P.has(Q.killer) || sameTeam(Q.killer, Q.id)) continue; const key = Q.killer + ">" + Q.id; if (paid.has(key)) continue; paid.add(key); add(Q.killer, "kill", SCORE.kill);
        // 콤보: 다른 장치가 엮여서 잡았으면 보너스 + 엮인 장치 주인은 도움
        const parts = (Q.combo || []).filter(c => c.owner !== Q.id);
        if (parts.length) { add(Q.killer, "combo", Math.min(SCORE.comboMax, SCORE.combo * parts.length)); const helped = new Set(); for (const c of parts) if (c.owner && c.owner !== Q.killer && this.P.has(c.owner) && !helped.has(c.owner) && !sameTeam(c.owner, Q.id)) { helped.add(c.owner); add(c.owner, "assist", SCORE.assist); } }
      }
    }
    if (N > 1 && W.star?.by && this.P.has(W.star.by) && !none) add(W.star.by, "star", SCORE.star);
    const mult = this.ev && EVENTS[this.ev].g?.mult; if (mult) for (const R of rows) { R.gain *= mult; R.pts = R.pts.map(([k, v]) => [k, v * mult]); }
    for (const R of rows) { const P = this.P.get(R.id); if (!P) continue; P.score += R.gain; const ok = R.state === "goal"; P.streak = ok && !allClear ? P.streak + 1 : ok ? P.streak : 0; R.total = P.score; R.selfKill = R.killer === R.id; }
    // 전원 탈락이 이어지면 복구 (함정 일부 철거)
    this.fails = none ? this.fails + 1 : 0;
    let recovery = null;
    if (this.fails >= 2) {
      const danger = this.objs.filter(o => !o.preset && (TRAPS[o.type].kill || DANGER.has(o.type)));
      const cut = danger.sort((a, b) => b.round - a.round).slice(0, Math.max(1, Math.ceil(danger.length * 0.35))).map(o => o.id);
      this.objs = this.objs.filter(o => !cut.includes(o.id)); recovery = { removed: cut }; this.fails = 0;
    }
    return { round: this.round, rows, allClear, none, recovery, ev: this.ev, master: this.master, teams: this.mode === "team" ? this.teamScores() : null, combos: all.filter(Q => Q.combo && Q.state === "dead").map(Q => ({ id: Q.id, killer: Q.killer, chain: [W.byId.get(Q.src)?.type, ...Q.combo.map(c => c.type)] })) };
  }
  next() {
    const target = this.opts.target, top = this.standings()[0];
    if (this.round >= this.opts.rounds || (target && top && top.score >= target)) { this.phase = "end"; this.emit({ k: "end", standings: this.standings().map(P => ({ id: P.id, score: P.score })) }); return; }
    this.world = null; this.startRound();
  }
}
export { MAPS };

// =========================
// 맵 공방 (사용자가 만든 맵) — 화면·서버 같은 검사
// · 맵: rows(글자 줄) + objs(처음부터 있는 장치) + theme + env 몇 가지만
// · 공개하려면 만든 사람이 직접 깬 "돌파 증명"(버튼 입력 기록)이 있어야 함 → 서버가 같은 물리로 다시 돌려 도착하는지 확인
// =========================
export const UGC = { wMin: 30, wMax: 80, hMin: 12, hMax: 24, objMax: 30, nameMax: 24, proofMax: 60 * 90, chars: "# =^~IPG",
  themes: ["forest", "factory", "ice", "volcano", "sky", "castle", "desert", "space"],
  decor: { forest: { leaves: 1 }, factory: { steam: 1 }, ice: { snow: 1 }, volcano: { ember: 1 }, sky: {}, castle: { ghost: 1 }, desert: { sand: 1 }, space: { stars: 1 } } };
const NO_PRESET = new Set(["wreck"]);
// 처음부터 있는 장치 (번호·상태를 화면·서버가 똑같이)
export function presetObjs(map) { let n = 0; return map.preset.map(o => ({ ...o, id: ++n, owner: null, round: 0, ph: o.ph ?? 0, preset: 1, reach: o.type === "crusher" ? crusherReach(map, o) : undefined })); }
const cleanName = (s) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, UGC.nameMax);
// 사용자 맵 검사 → { ok, def } 또는 { ok: false, why, at }
export function validateDef(raw) {
  if (!raw || typeof raw !== "object") return { ok: false, why: "bad" };
  const name = cleanName(raw.name); if (!name) return { ok: false, why: "name" };
  const theme = UGC.themes.includes(raw.theme) ? raw.theme : "forest";
  if (!Array.isArray(raw.rows)) return { ok: false, why: "bad" };
  const h = raw.rows.length; if (h < UGC.hMin || h > UGC.hMax) return { ok: false, why: "size" };
  const w = Math.max(...raw.rows.map(r => String(r).length)); if (w < UGC.wMin || w > UGC.wMax) return { ok: false, why: "size" };
  let P = 0, G = 0; const rows = [];
  for (let y = 0; y < h; y++) {
    const r = String(raw.rows[y]).padEnd(w, " ");
    for (let x = 0; x < w; x++) { const c = r[x]; if (!UGC.chars.includes(c)) return { ok: false, why: "char", at: [x, y] }; if (c === "P") P++; if (c === "G") { G++; if (y < 2 || x < 1) return { ok: false, why: "goal", at: [x, y] }; } }
    rows.push(r);
  }
  if (P !== 1) return { ok: false, why: "start" }; if (G !== 1) return { ok: false, why: "goal" };
  const env = { ...UGC.decor[theme] };
  if (raw.env?.grav) env.grav = 0.72;
  if (raw.env?.lavaRise) env.lavaRise = { start: 24, speed: 5, top: 6 };
  if (raw.env?.wind) env.wind = { per: 7, str: 45 };
  const map = makeMap({ rows, env, theme, objs: [] }), objs = [];
  const list = Array.isArray(raw.objs) ? raw.objs : []; if (list.length > UGC.objMax) return { ok: false, why: "objs" };
  for (const o of list) {
    const type = String(o?.type || ""); if (!TRAPS[type] || NO_PRESET.has(type)) return { ok: false, why: "obj" };
    const x = Math.round(Number(o.x)), y = Math.round(Number(o.y)), r = TRAPS[type].rot ? (Number(o.r) & 3) : 0;
    if (TRAPS[type].pair) { const x2 = Math.round(Number(o.x2)), y2 = Math.round(Number(o.y2)); if (!canPlacePair(map, objs, x, y, x2, y2).ok) return { ok: false, why: "place", at: [x, y] }; objs.push({ type, x, y, r: 0, x2, y2 }); continue; }
    if (!canPlace(map, objs, type, x, y, r).ok) return { ok: false, why: "place", at: [x, y] };
    objs.push({ type, x, y, r });
  }
  return { ok: true, def: { id: "custom", theme, n: [name, name, name], name, env, rows, objs, w, h } };
}
// 돌파 증명 세계 (시험 플레이 = 서버 확인이 똑같이)
export function proofWorld(def, seed = 1) { const map = makeMap(def); return new World({ map, objs: presetObjs(map), players: [{ id: "p", idx: 0 }], seed, auth: true, opts: {} }); }
// 입력 줄이기: [[비트, 횟수], ...]
export function packInputs(bits) { const out = []; for (const b of bits) { const l = out[out.length - 1]; if (l && l[0] === b) l[1]++; else out.push([b, 1]); } return out; }
// 증명 확인 → { ok, steps, t }
export function checkProof(world, packed, max = UGC.proofMax) {
  if (!Array.isArray(packed)) return { ok: false };
  const W = world, P = W.P.values().next().value; let steps = 0;
  for (const it of packed) {
    const b = Number(it?.[0]) & 31, n = Math.round(Number(it?.[1])); if (!(n > 0)) return { ok: false };
    for (let i = 0; i < n; i++) { if (++steps > max) return { ok: false }; W.setInput(P.id, b); W.step(); if (P.state === "goal") return { ok: true, steps, t: W.t }; if (P.state !== "run") return { ok: false, steps }; }
  }
  return { ok: false, steps };
}
