// =========================================================
// 플듀 대전쟁 — 전투 엔진 (화면·서버 공용, DOM 없음)
// · 싱글(브라우저)과 멀티(서버 권한형)가 같은 파일을 씀
//   서버 사본: worldcup-backend/src/duowars-core.js (내용 같아야 함)
// · 고정 틱(기본 20틱/초). 무작위는 시드 난수만 사용
// · 전장 3종: lane(좌우 2기지: 싱글·협동·팀전) / arena(여러 기지: 개인전)
// =========================================================

export const TICK_HZ = 20;
export const DT = 1 / TICK_HZ;
const ST = { walk: 0, windup: 1, recover: 2, knock: 3, dead: 4, dash: 5, idle: 6, spawn: 7 };
export const STATE = ST;
export const STATE_NAMES = Object.keys(ST);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 에너지 업그레이드 표 (레벨 1~8)
export function energyStats(lv) {
  lv = clamp(lv | 0, 1, 8);
  return { rate: 24 + 10 * (lv - 1), max: 500 + 260 * (lv - 1), upCost: lv >= 8 ? null : 60 * lv + 20 * (lv - 1) * (lv - 1) };
}
// 유닛 레벨 배율 (1~30, 슬롯 강화 보너스로 최대 40)
export function levelMul(lv) { return 1 + 0.12 * (clamp(lv | 0, 1, 40) - 1); }
function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// 슬롯: 같은 그림 개수 → 출동 수·등급·레벨 보너스
export const SLOT_TIER = [null, null, null, "강화", "희귀", "전설", "전설"];
export const SLOT_LV = [0, 0, 2, 5, 8, 11, 13];
// 증강 효과 합치는 법
const AUG_MUL = new Set(["wildW", "coinW", "favW", "cheapW", "costMul", "cdMul", "eRate", "killMul", "hpMul", "atkMul", "bombW", "skullW"]);

export class DuoWarsGame {
  /**
   * @param {object} data   dw-data.json 내용
   * @param {object} cfg    { mode: 'solo'|'coop'|'team'|'ffa', stageId, seed, players:[{id,name,team,deck,levels}], difficulty, levelFlat }
   */
  constructor(data, cfg) {
    this.data = data;
    this.cfg = cfg;
    this.mode = cfg.mode || "solo";
    this.rng = mulberry32((cfg.seed >>> 0) || 12345);
    this.tick = 0;
    this.time = 0;
    this.units = [];
    this.unitMap = new Map();
    this.projs = [];
    this.bases = [];
    this.players = new Map();
    this.events = [];
    this.nextId = 1;
    this.over = false;
    this.winner = null;      // 팀 번호
    this.teamBuffs = new Map(); // team → [{key, stat, mul, until}]
    this.teamEnergyMul = new Map();
    this.speedMul = 1;
    this.triggers = {};
    this.stats = { kills: {}, dmg: {}, summons: {}, donorSpawns: 0, spins: {}, jackpots: {} };
    this.unitCapPerPlayer = this.mode === "ffa" ? 20 : 25;
    this.aiCap = 70;
    const D = data;
    this.stage = D.stages.find((s) => s.id === cfg.stageId) || D.stages[0];
    this.diff = D.difficulty[cfg.difficulty || "normal"] || D.difficulty.normal;
    this.lane = this.mode !== "ffa";
    this._buildField();
    for (const p of cfg.players || []) this._addPlayer(p);
    this._balanceTeams();
    this._slotInit();
    this.wave = { idx: 0, timers: [], boss: [], fired: new Set() };
    if (this.hasAI) this._initWaves();
  }

  // ---------- 전장 ----------
  _buildField() {
    const S = this.stage;
    const D = this.data;
    if (this.lane) {
      this.L = S.length || 2400;
      this.depth = 64;          // 줄 깊이 (위아래로 겹침 방지)
      this.rows = 7;
      const pHp = (S.playerBaseHp || 3000);
      let eHp = (S.enemyBaseHp || 3000) * this.diff.baseHp;
      const np = (this.cfg.players || []).length || 1;
      if (this.mode === "coop") eHp *= 1 + 0.55 * (np - 1);
      if (this.mode === "team") {
        const hp = D.rules.teamBaseHp;
        this.bases.push(this._mkBase(0, 70, hp, "left"));
        this.bases.push(this._mkBase(1, this.L - 70, hp, "right"));
        this.hasAI = false;
      } else {
        this.bases.push(this._mkBase(0, 70, pHp, "left"));
        this.bases.push(this._mkBase(1, this.L - 70, eHp, "right"));
        this.hasAI = true;   // 팀 1 = 적 AI
      }
    } else {
      const n = Math.max(3, (this.cfg.players || []).length);
      this.R = 460 + 70 * n;
      this.hasAI = false;
      const hp = D.rules.ffaBaseHp;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const b = this._mkBase(i, Math.cos(a) * this.R, Math.sin(a) * this.R, "arena");
        b.hp = b.maxHp = hp;
        this.bases.push(b);
      }
    }
  }
  _mkBase(team, x, y, side) {
    const b = { id: "b" + team, team, x, y: side === "arena" ? y : this.depth / 2, hp: 0, maxHp: 0, side, r: 46, alive: true, hitT: 0, owner: null };
    if (side !== "arena") { b.hp = b.maxHp = y; b.y = (this.depth || 64) / 2; }
    return b;
  }
  baseOf(team) { return this.bases.find((b) => b.team === team); }

  _addPlayer(p) {
    const es = energyStats(1);
    const pl = {
      id: p.id, name: String(p.name || "플레이어").slice(0, 12),
      // 팀 번호 정리: 싱글·협동은 0, 팀전은 0/1, 개인전은 기지 번호
      team: this.mode === "team" ? (p.team === 1 ? 1 : 0) : this.mode === "ffa" ? clamp(p.team | 0, 0, this.bases.length - 1) : 0,
      deck: (p.deck || []).filter((u) => this.data.units[u]).slice(0, 8),
      levels: p.levels || {}, eLv: 1, energy: 0, eMax: es.max, eRate: es.rate,
      cd: new Array(8).fill(0), alive: true, live: 0, color: p.color || null, target: null, isAI: !!p.isAI, left: false,
    };
    if (this.cfg.levelFlat) pl.levels = {};
    if (!pl.deck.length) pl.deck = ["malang"];
    if (this.mode === "ffa") { pl.target = null; }
    this.players.set(p.id, pl);
    this.stats.kills[p.id] = 0; this.stats.dmg[p.id] = 0; this.stats.summons[p.id] = 0;
    return pl;
  }
  // 팀 인원 차이 보정: 적은 팀은 에너지 생산 ↑
  _balanceTeams() {
    if (this.mode !== "team") return;
    const cnt = [0, 0];
    for (const p of this.players.values()) cnt[p.team === 1 ? 1 : 0]++;
    const mx = Math.max(cnt[0], cnt[1], 1);
    for (const t of [0, 1]) this.teamEnergyMul.set(t, cnt[t] ? Math.pow(mx / cnt[t], 0.75) : 1);
  }
  energyMulOf(pl) { return (this.teamEnergyMul.get(pl.team) || 1) * (this.suddenDeath ? 1.6 : 1); }

  // ---------- 명령 (서버가 검증) ----------
  summon(pid, slot) {
    const pl = this.players.get(pid);
    if (!pl || !pl.alive || this.over) return { ok: false, error: "NO_PLAYER" };
    slot |= 0;
    const uid = pl.deck[slot];
    const def = uid && this.data.units[uid];
    if (!def) return { ok: false, error: "BAD_SLOT" };
    if (pl.cd[slot] > this.time + 1e-6) return { ok: false, error: "COOLDOWN" };
    const cost = def.cost;
    if (pl.energy + 1e-6 < cost) return { ok: false, error: "NO_ENERGY" };
    if (pl.live >= this.unitCapPerPlayer) return { ok: false, error: "UNIT_CAP" };
    pl.energy -= cost;
    pl.cd[slot] = this.time + def.cd;
    const lv = this.cfg.levelFlat ? (this.cfg.flatLevel || 10) : clamp(pl.levels[uid] || 1, 1, 30);
    const b = this.mode === "ffa" ? this.bases[pl.team] : this.baseOf(pl.team);
    if (!b || !b.alive) { pl.energy += cost; pl.cd[slot] = 0; return { ok: false, error: "NO_BASE" }; }
    const u = this._spawn(uid, pl.team, { owner: pid, lv, base: b, isAlly: true });
    this.stats.summons[pid] = (this.stats.summons[pid] || 0) + 1;
    return { ok: true, id: u.id };
  }
  upgradeEnergy(pid) {
    const pl = this.players.get(pid);
    if (!pl || !pl.alive || this.over) return { ok: false, error: "NO_PLAYER" };
    const s = energyStats(pl.eLv);
    if (s.upCost == null) return { ok: false, error: "MAX" };
    if (pl.energy + 1e-6 < s.upCost) return { ok: false, error: "NO_ENERGY" };
    pl.energy -= s.upCost; pl.eLv++;
    const n = energyStats(pl.eLv); pl.eMax = n.max + (pl.mods?.eMax || 0); pl.eRate = n.rate;
    this.events.push({ k: "up", p: pid, lv: pl.eLv });
    return { ok: true, lv: pl.eLv };
  }
  // =========================================================
  // 운빨 슬롯 (증강 슬롯 타워에서 합쳐 옴)
  // · 레버를 당기면 릴에 덱 유닛 그림이 나옴 → 같은 그림끼리 출동 (3·4·5개면 강화·희귀·전설)
  // · 와일드·동전·폭탄(도화선)·해골(저주) · 증강 40·시너지 10·아이템 9·방송 거래 12
  // =========================================================
  _slotInit() {
    const SL = this.data.slot; this.SL = SL;
    const sid = this.stage.id;
    this.skullBase = this.hasAI && sid >= SL.skullFrom ? SL.w.skull * (this.diff.skull || 1) * (1 + 0.07 * (sid - SL.skullFrom)) : 0;
    this.bombBase = sid >= SL.bombFrom || !this.hasAI ? SL.w.bomb : 0;
    for (const p of this.players.values()) this._slotSetup(p);
  }
  _slotSetup(pl) {
    const SL = this.SL, U = this.data.units;
    Object.assign(pl, { mods: {}, augs: [], augLv: {}, syns: [], offer: null, offerKind: null, reroll: 0, augIdx: 0, deal: null, dealIdx: 0, dealT: 0, items: [], timed: [],
      reel: null, spinT: 0, spins: 0, free: 0, autoT: 0, fuse: 0, chain: 0, luckWave: 0, wardT: 0, retryT: 0, nextMul: 1, nextWild: 0, noSkullN: 0, forceRare: false, unitLv: {}, best: 0, slotVer: 1 });
    pl.srng = mulberry32((((this.cfg.seed >>> 0) ^ hashStr(pl.id)) >>> 0) || 7);
    const deck = pl.deck, costs = deck.map((u) => U[u].cost);
    const maxC = Math.max(...costs), minC = Math.min(...costs);
    pl.ace = deck[costs.indexOf(maxC)]; pl.cheap = deck[costs.indexOf(minC)];
    pl.cheap2 = deck.slice().sort((a, b) => U[a].cost - U[b].cost).slice(0, 2);
    const w = costs.map((c) => Math.pow(SL.refCost / c, SL.costExp)), tot = w.reduce((a, b) => a + b, 0);
    pl.symW = w.map((x) => (x / tot) * SL.unitTotal);
    pl.symHi = costs.map((c) => c >= (maxC + minC) / 2);
    // 레버 기본 값 = 기본 상태 기대 출동 가치 / 목표 비율 (고정 씨앗 → 서버·화면 같은 값)
    const r = mulberry32(99991); let sum = 0; const N = 500;
    for (let i = 0; i < N; i++) sum += this._slotValue(pl, this._slotEval(pl, this._slotRoll(pl, r, true), true), true);
    pl.baseCost = Math.max(SL.minCost, Math.round(sum / N / SL.valueRatio / 5) * 5);
    pl.energy = Math.max(pl.energy, pl.baseCost); // 첫 레버는 바로
  }
  timedSum(pl, k) { let v = 0; for (const t of pl.timed) if (t.k === k && t.until > this.time) v += t.v; return v; }
  _addTimed(pl, k, v, dur) { pl.timed.push({ k, v, until: this.time + dur }); pl.slotVer++; }
  luckOf(pl) { return (pl.mods.luck || 0) + Math.min(6, pl.luckWave) + this.timedSum(pl, "luck"); }
  spinCostOf(pl) { return Math.max(5, Math.round(pl.baseCost * (pl.mods.costMul || 1) * (1 + this.timedSum(pl, "costAdd")))); }
  spinCdOf(pl) { return this.SL.cd * (pl.mods.cdMul || 1) * (1 + this.timedSum(pl, "cdAdd")); }
  _slotWeights(pl, sim) {
    const SL = this.SL, m = sim ? {} : pl.mods, luck = sim ? 0 : this.luckOf(pl);
    const syms = [], w = [];
    for (let i = 0; i < pl.deck.length; i++) {
      const u = pl.deck[i]; let x = pl.symW[i];
      if (pl.deck.length > 1) { if (u === pl.ace) x *= m.favW || 1; if (u === pl.cheap) x *= m.cheapW || 1; }
      if (pl.symHi[i]) x *= 1 + 0.09 * luck;
      syms.push(u); w.push(x);
    }
    syms.push("wild"); w.push(SL.w.wild * (m.wildW || 1) * (1 + 0.09 * luck));
    syms.push("coin"); w.push(SL.w.coin * (m.coinW || 1));
    if (!sim) {
      const peace = this.timedSum(pl, "peace") > 0;
      const bw = peace ? 0 : this.bombBase * (m.bombW || 1);
      if (bw > 0) { syms.push("bomb"); w.push(bw); }
      const sk = peace || pl.noSkullN > 0 ? 0 : this.skullBase * (m.skullW || 1) * (1 + this.timedSum(pl, "skullFest"));
      if (sk > 0) { syms.push("skull"); w.push(sk); }
    }
    return [syms, w];
  }
  _slotRoll(pl, rng, sim) {
    const [syms, w] = this._slotWeights(pl, sim);
    let tot = 0; for (const x of w) tot += x;
    const n = this.SL.reels + (sim ? 0 : pl.mods.reels || 0);
    const out = [];
    for (let i = 0; i < n; i++) { let r = rng() * tot, j = 0; while (j < w.length - 1 && (r -= w[j]) > 0) j++; out.push(syms[j]); }
    if (!sim) {
      const wild = Math.min(n, (pl.mods.catWild || 0) + pl.nextWild); pl.nextWild = 0;
      for (let i = 0; i < wild; i++) { let idx = Math.floor(rng() * n), tries = 0; while (out[idx] === "wild" && tries++ < n) idx = (idx + 1) % n; out[idx] = "wild"; }
      if (pl.noSkullN > 0) pl.noSkullN--;
    }
    return out;
  }
  _slotEval(pl, res, sim) {
    const m = sim ? {} : pl.mods, U = this.data.units;
    const cnt = new Map(); let wild = 0, coin = 0, skull = 0, bomb = 0;
    for (const s of res) { if (s === "wild") wild++; else if (s === "coin") coin++; else if (s === "skull") skull++; else if (s === "bomb") bomb++; else cnt.set(s, (cnt.get(s) || 0) + 1); }
    // 한 지붕: 가장 싼 두 유닛은 서로 같은 그림 (비싼 쪽으로 출동)
    if (m.merge2 && pl.cheap2.length === 2) { const [a, b] = pl.cheap2; const ca = cnt.get(a) || 0, cb = cnt.get(b) || 0; if (ca && cb) { const hi = U[a].cost >= U[b].cost ? a : b; cnt.delete(a); cnt.delete(b); cnt.set(hi, ca + cb); } }
    const groups = [...cnt].map(([u, k]) => ({ u, k }));
    groups.sort((a, b) => b.k - a.k || U[b.u].cost - U[a.u].cost);
    if (wild) { if (groups.length) groups[0].k += wild; else groups.push({ u: pl.ace, k: wild }); }
    const out = groups.filter((g, i) => i === 0 || g.k >= 2);
    return { groups: out, wild, coin, skull, bomb, curse: skull >= 3, best: out.length ? out[0].k : 0 };
  }
  _slotCount(pl, g, sim) {
    const m = sim ? {} : pl.mods; let n;
    if (g.k <= 2) n = 1 + (g.k === 2 ? m.pairBonus || 0 : 0); else n = g.k - 1;
    if (g.k >= 5) n *= m.fiveMul || 1;
    if (g.k >= 3 && g.u === pl.ace && m.aceExtra) n += m.aceExtra;
    if (g.k >= 2 && g.u === pl.cheap && m.cheapExtra) n += m.cheapExtra;
    return n;
  }
  _slotValue(pl, ev, sim) {
    if (ev.curse) return 0;
    let v = 0;
    for (const g of ev.groups) v += this._slotCount(pl, g, sim) * this.data.units[g.u].cost * (1 + 0.085 * SLOT_LV[Math.min(6, g.k)]);
    return v;
  }
  _myBase(pl) { return this.mode === "ffa" ? this.bases[pl.team] : this.baseOf(pl.team); }
  _foeTeam(pl) { return this.mode === "team" ? (pl.team === 0 ? 1 : 0) : 1; }
  // 적 맨 앞줄 x (내 기지에서 가장 가까운 적)
  _enemyFrontX(pl) {
    const b = this._myBase(pl); if (!b || !this.lane) return null;
    let best = null, bd = 1e9;
    for (const u of this.units) if (u.alive && u.team !== pl.team) { const d = Math.abs(u.x - b.x); if (d < bd) { bd = d; best = u.x; } }
    if (best == null) { const eb = this.bases.find((x) => x.team !== pl.team && x.alive); best = eb ? eb.x : null; }
    return best;
  }
  _strikeFront(pl, n, dmg) {
    if (!this.lane) { // 개인전: 노리는 기지에 피해
      const t = pl.target ?? this._defaultTarget(pl.team); const eb = t != null ? this.bases[t] : null;
      if (eb && eb.alive) this._hitBase(eb, dmg * n * 0.6, null);
      return;
    }
    const x = this._enemyFrontX(pl); if (x == null) return;
    const dir = this._myBase(pl)?.side === "right" ? -1 : 1;
    for (let i = 0; i < n; i++) this.meteor(x + dir * i * 60, dmg, 90, this._foeTeam(pl));
  }
  _spawnMine(pl, uid, b, lvB, tier, scale, atkAdd) {
    const m = pl.mods;
    const baseLv = this.cfg.levelFlat ? (this.cfg.flatLevel || 10) : clamp(pl.levels[uid] || 1, 1, 30);
    const hpMul = (m.hpMul || 1) * (1 + (m.collector ? 0.02 * pl.augs.length : 0));
    return this._spawn(uid, pl.team, { owner: pl.id, lv: clamp(baseLv + lvB, 1, 40), base: b, isAlly: true, tier, scale, hpMul, atkMul: (m.atkMul || 1) * (1 + atkAdd) });
  }
  /** 레버 당기기 */
  spin(pid) {
    const pl = this.players.get(pid);
    if (!pl || !pl.alive || this.over || !pl.mods) return { ok: false, error: "NO_PLAYER" };
    if (pl.spinT > this.time + 1e-6) return { ok: false, error: "COOLDOWN" };
    if (pl.live >= this.unitCapPerPlayer) return { ok: false, error: "UNIT_CAP" };
    const free = pl.free > 0;
    const cost = free ? 0 : this.spinCostOf(pl);
    if (pl.energy + 1e-6 < cost) return { ok: false, error: "NO_ENERGY" };
    pl.energy -= cost; if (free) pl.free--;
    pl.spinT = this.time + this.spinCdOf(pl);
    return this._doSpin(pl, cost, free ? "free" : "");
  }
  _doSpin(pl, cost, kind, isRetry) {
    const SL = this.SL, m = pl.mods;
    const res = this._slotRoll(pl, pl.srng);
    const ev = this._slotEval(pl, res);
    pl.spins++; this.stats.spins[pl.id] = (this.stats.spins[pl.id] || 0) + 1;
    // 다시 한 번: 꽝(1마리)이면 30초마다 한 번 저절로 다시
    if (m.retry && ev.best <= 1 && !ev.curse && this.time >= pl.retryT && !isRetry) {
      pl.retryT = this.time + 30;
      this.events.push({ k: "spin", p: pl.id, r: res, b: ev.best, retry: 1 });
      const o2 = this._doSpin(pl, cost, "retry", true); o2.first = res; return o2;
    }
    const out = { ok: true, r: res, g: [], best: ev.best, kind };
    const addE = (v) => { pl.energy = clamp(pl.energy + v, 0, pl.eMax); };
    if (ev.coin) { const ref = Math.round(pl.baseCost * (SL.coinRef + (m.coinRefAdd || 0)) * ev.coin); addE(ref); out.coinE = ref; }
    if (ev.skull && m.skullE) addE(m.skullE * ev.skull);
    if (ev.bomb) {
      if (m.bombE) addE(m.bombE * ev.bomb);
      pl.fuse += ev.bomb;
      if (pl.fuse >= this.fuseMaxOf(pl)) { pl.fuse = 0; out.boom = 1; this._slotBoom(pl); }
    }
    let curse = ev.curse;
    if (curse && m.noCurse) { curse = false; out.saved = "rainbow"; }
    if (curse && m.ward && this.time >= pl.wardT) { curse = false; pl.wardT = this.time + 60; out.saved = "ward"; }
    if (curse) {
      out.curse = 1; pl.chain = 0;
      if (m.priest) addE(200);
      else if (this.hasAI) {
        const ids = (this.stage.waves || []).map((w) => w.unit);
        for (let i = 0; i < SL.curseElites && ids.length; i++) this._aiSpawn(ids[Math.floor(pl.srng() * ids.length)], this._eliteOpts(1));
      }
      this.events.push({ k: "curse", p: pl.id });
    } else {
      const b = this._myBase(pl);
      let mul = pl.nextMul; pl.nextMul = 1;
      if (m.tenth && pl.spins % 10 === 0) { mul *= 3; out.tenth = 1; }
      if (ev.best >= 2) pl.chain++; else pl.chain = 0;
      const atkAdd = m.chain ? Math.min(0.6, pl.chain * (0.08 + (m.chainStep || 0))) : 0;
      let spawned = 0, refund = 0;
      const lvAll = this.timedSum(pl, "lvAdd") + (m.wildLv ? ev.wild * m.wildLv : 0);
      for (const g of ev.groups) {
        const n = this._slotCount(pl, g) * mul, k = Math.min(6, g.k);
        const lvB = SLOT_LV[k] + (pl.unitLv[g.u] || 0) + (g.u === pl.cheap ? m.cheapLv || 0 : 0) + lvAll;
        for (let i = 0; i < n; i++) {
          if (pl.live >= this.unitCapPerPlayer + 6 || !b || !b.alive) { refund += Math.round(this.data.units[g.u].cost * 0.5); continue; }
          this._spawnMine(pl, g.u, b, lvB, SLOT_TIER[k], k >= 5 ? 1.25 : k >= 4 ? 1.1 : 1, atkAdd); spawned++;
        }
        out.g.push([g.u, g.k, n]);
      }
      if (refund) addE(refund);
      this.stats.summons[pl.id] = (this.stats.summons[pl.id] || 0) + spawned;
      const best = ev.best;
      if (best >= 3 && m.roar) this.addTeamBuff(pl.team, "atk", 1.15, 6, "roar");
      if (best >= 3 && m.luckWave) pl.luckWave = Math.min(6, pl.luckWave + 1);
      if (best >= 4) { this.addTeamBuff(pl.team, "atk", 1.12, 8, "jack4"); if (m.fourE) addE(m.fourE); if (pl.srng() < 0.3) this._giveItem(pl); }
      if (best >= 5) {
        this.stats.jackpots[pl.id] = (this.stats.jackpots[pl.id] || 0) + 1;
        this.addTeamBuff(pl.team, "atk", 1.25, 10, "jack5"); this.addTeamBuff(pl.team, "spd", 1.15, 10, "jack5s");
        this._giveItem(pl);
        if (m.jackpot) { this._strikeFront(pl, 3, 420); this.giantTeam(pl.team, 1.25, 6); }
      }
      if (ev.groups.length >= 2 && m.combo) addE(60);
      if (best <= 1 && m.missRef && cost) addE(Math.round(cost * m.missRef));
      if (best > pl.best) pl.best = best;
    }
    pl.reel = res; pl.slotVer++;
    out.fuse = pl.fuse;
    this.events.push({ k: "spin", p: pl.id, r: res, b: out.curse ? -1 : ev.best, u: ev.groups[0]?.u || null, boom: out.boom || 0, kind });
    return out;
  }
  fuseMaxOf(pl) { return this.SL.fuseMax + (pl.mods.fuse || 0); }
  _slotBoom(pl) {
    const m = pl.mods;
    if (m.fireworks) this._strikeFront(pl, m.fireworks2 ? 6 : 3, 300);
    else { const b = this._myBase(pl); if (b && b.alive) this._hitBase(b, b.maxHp * this.SL.boomBase, null); }
    this.events.push({ k: "boom", p: pl.id, fw: m.fireworks ? 1 : 0 });
  }
  _slotStepPlayer(p) {
    if (!p.mods || !p.alive || p.left) return;
    const SL = this.SL, m = p.mods;
    if (!p.offer && p.augIdx < SL.augAt.length && this.time >= SL.augAt[p.augIdx] && p.augs.length < SL.maxAugs) this._offerAugs(p, { kind: "aug", high: p.forceRare });
    if (!p.deal && p.dealIdx < SL.dealAt.length && this.time >= SL.dealAt[p.dealIdx]) this._offerDeal(p);
    if (p.deal && this.time >= p.dealT) { p.deal = null; p.slotVer++; }
    if (m.interest && this.tick % (TICK_HZ * 10) === 0) p.energy = Math.min(p.eMax, p.energy * (1 + m.interest));
    const er = this.timedSum(p, "eRate"); if (er) p.energy = clamp(p.energy + p.eRate * DT * er, 0, p.eMax);
    if (m.auto) {
      p.autoT += DT;
      const iv = SL.autoEvery / Math.pow(m.auto, 0.6) / (m.autoFast ? 2 : 1);
      if (p.autoT >= iv && p.live < this.unitCapPerPlayer) { p.autoT = 0; this._doSpin(p, 0, "auto"); }
    }
    if (p.timed.length && this.tick % TICK_HZ === 0) { const n0 = p.timed.length; p.timed = p.timed.filter((t) => t.until > this.time); if (p.timed.length !== n0) p.slotVer++; }
  }
  // ---- 증강 ----
  _offerAugs(p, o = {}) {
    const A = this.SL.augs, t = this.time;
    const rw = { common: Math.max(12, 60 - t / 7), rare: 32, epic: 8 + t / 25, legend: 2 + t / 70 };
    if (o.high) { rw.common = 0; rw.rare = 0; p.forceRare = false; }
    if (o.low) { rw.epic = 0; rw.legend = 0; }
    const pool = Object.keys(A).filter((id) => {
      const a = A[id];
      if (p.augs.includes(id) && (a.once || (p.augLv[id] || 1) >= 2)) return false;
      if (a.ai && !this.hasAI) return false;
      return rw[a.r] > 0;
    });
    const pick = [];
    for (let k = 0; k < 3 && pool.length; k++) {
      let tot = 0; for (const id of pool) tot += rw[A[id].r];
      let r = p.srng() * tot, j = 0; while (j < pool.length - 1 && (r -= rw[A[pool[j]].r]) > 0) j++;
      pick.push(pool.splice(j, 1)[0]);
    }
    if (!pick.length) { if (o.kind === "aug") p.augIdx++; return; }
    p.offer = pick; p.offerKind = o.kind || "aug"; p.offerHigh = !!o.high; p.offerLow = !!o.low; p.slotVer++;
    this.events.push({ k: "augOffer", p: p.id });
  }
  pickAug(pid, i) {
    const p = this.players.get(pid);
    if (!p || !p.offer || this.over) return { ok: false, error: "NO_OFFER" };
    const id = p.offer[i | 0]; if (!id) return { ok: false, error: "BAD" };
    const kind = p.offerKind; p.offer = null; p.reroll = 0;
    if (kind === "aug") p.augIdx++;
    this._applyAug(p, id);
    if (p.mods.itemOnAug) this._giveItem(p);
    return { ok: true, id, lv: p.augLv[id] };
  }
  rerollCostOf(p) { return Math.round(this.SL.rerollCost * (1 + p.reroll)); }
  rerollAug(pid) {
    const p = this.players.get(pid);
    if (!p || !p.offer || this.over) return { ok: false, error: "NO_OFFER" };
    const c = this.rerollCostOf(p);
    if (p.energy + 1e-6 < c) return { ok: false, error: "NO_ENERGY" };
    p.energy -= c; p.reroll++;
    const o = { kind: p.offerKind, high: p.offerHigh, low: p.offerLow }; p.offer = null;
    this._offerAugs(p, o);
    return { ok: true };
  }
  _applyAug(p, id) {
    const a = this.SL.augs[id];
    if (p.augs.includes(id)) p.augLv[id] = (p.augLv[id] || 1) + 1; else { p.augs.push(id); p.augLv[id] = 1; }
    this._applyFx(p, a.fx);
    for (const y of this.SL.syns) if (!p.syns.includes(y.id) && y.req.every((r) => p.augs.includes(r))) { p.syns.push(y.id); this._applyFx(p, y.fx); this.events.push({ k: "syn", p: p.id, id: y.id }); }
    this.events.push({ k: "aug", p: p.id, id, lv: p.augLv[id] });
    p.slotVer++;
  }
  _applyFx(p, fx) {
    const m = p.mods;
    for (const [k, v] of Object.entries(fx || {})) {
      if (k === "baseHp") { const b = this._myBase(p); if (b && b.alive) { const add = Math.round(b.maxHp * v); b.maxHp += add; b.hp = Math.min(b.maxHp, b.hp + add); this.events.push({ k: "baseHeal", b: b.team }); } }
      else if (k === "eMax") { m.eMax = (m.eMax || 0) + v; p.eMax += v; }
      else if (k === "items") { for (let i = 0; i < v; i++) this._giveItem(p); }
      else if (AUG_MUL.has(k)) m[k] = (m[k] || 1) * v;
      else if (typeof v === "number") m[k] = (m[k] || 0) + v;
      else m[k] = v;
    }
  }
  // ---- 아이템 ----
  itemSlotsOf(p) { return this.SL.maxItems + (p.mods.itemSlots || 0); }
  _giveItem(p, id) {
    if (p.items.length >= this.itemSlotsOf(p)) return null;
    const ids = Object.keys(this.SL.items);
    id = id || ids[Math.floor(p.srng() * ids.length)];
    p.items.push(id); p.slotVer++;
    this.events.push({ k: "item", p: p.id, id });
    return id;
  }
  useItem(pid, idx) {
    const p = this.players.get(pid);
    if (!p || !p.alive || this.over || !p.items) return { ok: false, error: "NO_PLAYER" };
    const id = p.items[idx | 0]; if (!id) return { ok: false, error: "BAD" };
    p.items.splice(idx | 0, 1);
    const b = this._myBase(p);
    switch (id) {
      case "i1": p.nextMul = 2; break;
      case "i2": p.fuse = 0; break;
      case "i3": this._addTimed(p, "luck", 4, 30); break;
      case "i4": p.nextWild += 3; break;
      case "i5": p.free += 2; break;
      case "i6": p.noSkullN = 5; break;
      case "i7": if (b && b.alive) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.15); this.events.push({ k: "baseHeal", b: b.team }); } break;
      case "i8": p.energy = Math.min(p.eMax, p.energy + 300); break;
      case "i9": this._strikeFront(p, 2, 380); break;
    }
    p.slotVer++;
    this.events.push({ k: "useItem", p: p.id, id });
    return { ok: true, id };
  }
  // ---- 방송 거래 ----
  _offerDeal(p) {
    const D = this.SL.deals;
    const ids = Object.keys(D).filter((id) => !(D[id].ai && !this.hasAI));
    const a = ids.splice(Math.floor(p.srng() * ids.length), 1)[0], b = ids[Math.floor(p.srng() * ids.length)];
    p.deal = [a, b]; p.dealIdx++; p.dealT = this.time + this.SL.dealSec; p.slotVer++;
    this.events.push({ k: "dealOffer", p: p.id });
  }
  takeDeal(pid, i) {
    const p = this.players.get(pid);
    if (!p || !p.deal || this.over) return { ok: false, error: "NO_DEAL" };
    i = i | 0;
    const id = i >= 0 ? p.deal[i] : null; p.deal = null; p.slotVer++;
    if (!id) return { ok: true, id: null };
    const b = this._myBase(p); let note = null;
    switch (id) {
      case "d1": p.energy = p.eMax; p.free += 2; this._addTimed(p, "eRate", -0.4, 30); break;
      case "d2": this._giveItem(p); this._giveItem(p); p.fuse += 3; if (p.fuse >= this.fuseMaxOf(p)) { p.fuse = 0; this._slotBoom(p); } break;
      case "d3": p.mods.luck = (p.mods.luck || 0) + 2; p.mods.costMul = (p.mods.costMul || 1) * 1.1; break;
      case "d4": if (b && b.alive) this._hitBase(b, b.maxHp * 0.12, null); p.offer = null; this._offerAugs(p, { kind: "extra", high: true }); break;
      case "d5": this._addTimed(p, "skullFest", 1, 60); this._addTimed(p, "lvAdd", 4, 60); break;
      case "d6": if (p.srng() < 0.5) { p.energy = p.eMax; this._giveItem(p); note = "win"; } else { p.energy = 0; note = "lose"; } break;
      case "d7": p.mods.costMul = (p.mods.costMul || 1) * 1.08; p.offer = null; this._offerAugs(p, { kind: "extra", low: true }); break;
      case "d8": p.energy = Math.min(p.eMax, p.energy + p.eMax * 0.6); this._addTimed(p, "cdAdd", 0.4, 60); break;
      case "d9": if (b && b.alive) this._hitBase(b, b.hp * 0.2, null); p.forceRare = true; break;
      case "d10": { const u = p.deck[Math.floor(p.srng() * p.deck.length)]; p.unitLv[u] = (p.unitLv[u] || 0) + 3; note = u; break; }
      case "d11": this._giveItem(p); this._giveItem(p); p.mods.costMul = (p.mods.costMul || 1) * 1.06; break;
      case "d12": this._addTimed(p, "peace", 1, 60); this._addTimed(p, "eRate", -0.15, 60); break;
    }
    this.events.push({ k: "deal", p: p.id, id, note });
    return { ok: true, id, note };
  }
  /** 화면·서버 전송용 내 슬롯 상태 (작게) */
  slotState(p) {
    return { c: this.spinCostOf(p), cd: +this.spinCdOf(p).toFixed(2), f: p.free, fu: p.fuse, fm: this.fuseMaxOf(p), lk: this.luckOf(p), ch: p.chain,
      a: p.augs.map((id) => (p.augLv[id] > 1 ? id + ":" + p.augLv[id] : id)), y: p.syns, o: p.offer, ok: p.offerKind, rr: p.offer ? this.rerollCostOf(p) : 0,
      dl: p.deal, dt: p.deal ? Math.max(0, Math.round(p.dealT - this.time)) : 0, it: p.items, is: this.itemSlotsOf(p), r: p.reel,
      tm: p.timed.filter((t) => t.until > this.time).map((t) => [t.k, t.v, Math.round(t.until - this.time)]) };
  }
  _eliteOpts(rm) { return { hpMul: 2.6 * (rm || 1), atkMul: 1.5, scale: 1.22, tier: "희귀" }; }
  setTarget(pid, team) {
    const pl = this.players.get(pid);
    if (!pl || this.mode !== "ffa" || !pl.alive) return { ok: false };
    const b = this.bases[team | 0];
    if (!b || !b.alive || b.team === pl.team) return { ok: false, error: "BAD_TARGET" };
    pl.target = b.team;
    for (const u of this.units) if (u.owner === pid && u.alive) u.goal = b.team;
    return { ok: true };
  }
  /** 특별 소환(후원 몬스터 등) — 같은 전투 엔진 사용 */
  spawnSpecial(defId, team, o = {}) {
    const def = this._defOf(defId);
    if (!def || this.over) return null;
    const base = this.mode === "ffa" ? this.bases[team] : this.baseOf(team);
    if (!base || !base.alive) return null;
    const u = this._spawn(defId, team, { owner: o.owner || "special", lv: o.lv || 1, base, label: o.label, donationId: o.donationId, hpMul: o.hpMul, atkMul: o.atkMul, scale: o.scale, tier: o.tier, isAlly: false, special: true });
    this.stats.donorSpawns++;
    return u;
  }
  addTeamBuff(team, stat, mul, durSec, key) {
    const arr = this.teamBuffs.get(team) || [];
    const k = key || stat + ":" + mul;
    const ex = arr.find((b) => b.key === k);
    if (ex) ex.until = Math.max(ex.until, this.time + durSec); // 같은 효과는 시간만 연장 (중첩 X)
    else arr.push({ key: k, stat, mul, until: this.time + durSec });
    this.teamBuffs.set(team, arr);
    this.events.push({ k: "buff", team, stat, mul, dur: durSec });
  }
  buffMul(team, stat) {
    const arr = this.teamBuffs.get(team);
    if (!arr) return 1;
    let m = 1;
    for (const b of arr) if (b.stat === stat && b.until > this.time) m *= b.mul;
    return clamp(m, 0.3, 3);
  }
  healTeam(team, pct) {
    for (const u of this.units) if (u.alive && u.team === team) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * pct); }
    this.events.push({ k: "teamHeal", team });
  }
  healBase(team, pct) { const b = this.baseOf(team); if (b && b.alive) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * pct); this.events.push({ k: "baseHeal", b: b.team }); } }
  damageBase(team, pct) { const b = this.baseOf(team); if (b && b.alive) this._hitBase(b, b.maxHp * pct, null); }
  addEnergyAll(team, amt) { for (const p of this.players.values()) if (p.team === team || team == null) p.energy = Math.min(p.eMax, Math.max(0, p.energy + amt)); }
  // ---- 후원·투표 효과 (서버가 검증 후 호출) ----
  aliveOf(team, noBoss) { return this.units.filter((u) => u.alive && (team == null || u.team === team) && !(noBoss && u.boss)); }
  giantTeam(team, mul, dur) {
    for (const u of this.aliveOf(team)) {
      if (u.giantUntil > this.time) { u.giantUntil = this.time + dur; continue; }
      u.giantUntil = this.time + dur; u.giantMul = mul; u.scale *= mul; u.r *= mul; u.atk *= mul; const add = u.maxHp * (mul - 1); u.maxHp += add; u.hp += add;
    }
    this.events.push({ k: "giant", team });
  }
  transformTeam(team, n) {
    const list = this.aliveOf(team, true); const pool = team === 0 || this.mode !== "solo" ? Object.keys(this.data.units) : Object.keys(this.data.enemies);
    for (let i = 0; i < n && list.length; i++) {
      const u = list.splice(Math.floor(this.rng() * list.length), 1)[0];
      const nd = pool[Math.floor(this.rng() * pool.length)], def = this._defOf(nd); const ratio = u.hp / u.maxHp;
      u.def = nd; u.maxHp = Math.round(def.hp * levelMul(u.lv)); u.hp = Math.max(1, Math.round(u.maxHp * ratio)); u.atk = def.atk * levelMul(u.lv); u.r = def.r || 16; u.kbLeft = def.kb || 1; u.dashReady = def.special === "dash";
      this.events.push({ k: "morph", id: u.id, def: nd });
    }
  }
  stunTeam(team, dur) { for (const u of this.aliveOf(team, true)) u.stunT = Math.max(u.stunT, dur); this.events.push({ k: "stun", team, dur }); }
  knockTeam(team) { for (const u of this.aliveOf(team, true)) this._knock(u, null); this.events.push({ k: "knockAll", team }); }
  energyTeam(team, amt) { for (const p of this.players.values()) if (p.team === team) p.energy = clamp(p.energy + amt, 0, p.eMax); }
  spawnWave(defId, team, n, o = {}) { const out = []; for (let i = 0; i < n; i++) { const u = this.spawnSpecial(defId, team, o); if (u) out.push(u); } return out; }
  meteor(x, dmg, r, team) { // team: 맞는 쪽(null=전체)
    this.events.push({ k: "meteor", x, y: this.lane ? this.depth / 2 : 0, r });
    for (const u of this.units) if (u.alive && (team == null || u.team === team) && Math.abs(u.x - x) <= r) { this._damage(null, u, dmg, true); }
  }

  // ---------- 유닛 ----------
  _defOf(id) { return this.data.units[id] || this.data.enemies[id] || this.data.bosses[id] || this.data.donor?.[id]; }
  _spawn(defId, team, o) {
    const def = this._defOf(defId);
    const base = o.base;
    const lvm = levelMul(o.lv || 1);
    let hpMul = (o.hpMul || 1) * lvm, atkMul = (o.atkMul || 1) * lvm;
    if (o.enemyScale) { hpMul *= o.enemyScale.hp; atkMul *= o.enemyScale.atk; }
    const u = {
      id: this.nextId++, def: defId, team, owner: o.owner || "ai", lv: o.lv || 1,
      x: base.x, y: base.y, vx: 0, vy: 0,
      hp: Math.round(def.hp * hpMul), maxHp: Math.round(def.hp * hpMul), atk: def.atk * atkMul,
      st: ST.spawn, stT: 0, cdT: 0, tgt: null, slowT: 0, slowMul: 1, stunT: 0,
      kbLeft: def.kb || 1, kbNext: 0, alive: true, r: (def.r || 16) * (o.scale || 1), scale: o.scale || def.scale || 1,
      label: o.label ? String(o.label).slice(0, 16) : null, donationId: o.donationId || null, tier: o.tier || null,
      boss: !!(this.data.bosses[defId] || def.isBoss), dashReady: def.special === "dash", specT: def.specEvery || 0, enraged: false,
      goal: null, row: 0, deadT: 0, leapUsed: false, hitFlash: 0,
    };
    u.kbNext = u.maxHp * (1 - 1 / Math.max(1, def.kb || 1));
    if (this.lane) {
      u.dir = base.side === "left" ? 1 : -1;
      u.x = base.x + u.dir * (base.r + 4);
      // 덜 붐비는 줄 고르기 (겹침 줄이기)
      const rowsCnt = new Array(this.rows).fill(0);
      for (const v of this.units) if (v.alive && v.team === team && Math.abs(v.x - u.x) < 120) rowsCnt[v.row]++;
      let best = 0, bestScore = 1e9;
      for (let i = 0; i < this.rows; i++) { const s = rowsCnt[i] * 10 + Math.abs(i - (this.rows >> 1)) + this.rng() * 2; if (s < bestScore) { bestScore = s; best = i; } }
      u.row = best;
      u.y = (this.depth / (this.rows - 1)) * best;
      if (u.boss) { u.row = this.rows >> 1; u.y = this.depth / 2; }
    } else {
      const pl = this.players.get(o.owner);
      u.goal = pl?.target ?? this._defaultTarget(team);
      const ang = this.rng() * Math.PI * 2;
      u.x = base.x + Math.cos(ang) * 20; u.y = base.y + Math.sin(ang) * 20;
    }
    this.units.push(u); this.unitMap.set(u.id, u);
    const pl = this.players.get(u.owner); if (pl) pl.live++;
    this.events.push({ k: "spawn", id: u.id });
    if (u.boss) this.events.push({ k: "boss", id: u.id, def: defId });
    return u;
  }
  _defaultTarget(team) {
    const n = this.bases.length;
    for (let i = 1; i < n; i++) { const b = this.bases[(team + i) % n]; if (b.alive) return b.team; }
    return null;
  }
  hostile(a, b) { return a.team !== b.team; }

  // ---------- 진행 ----------
  step() {
    if (this.over) return;
    this.tick++;
    this.time = this.tick * DT;
    this.events.length = 0;
    // 에너지
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      p.energy = Math.min(p.eMax, p.energy + p.eRate * DT * this.energyMulOf(p) * (p.mods?.eRate || 1));
      this._slotStepPlayer(p);
    }
    if (this.hasAI) this._stepWaves();
    // 서든데스 (팀전·개인전 6분)
    if (!this.hasAI && !this.suddenDeath && this.time >= this.data.rules.suddenDeathSec) { this.suddenDeath = true; this.events.push({ k: "sudden" }); }
    for (const u of this.units) if (u.alive) this._stepUnit(u);
    this._stepProjs();
    // 죽은 유닛 정리 (사망 연출 시간 뒤)
    if (this.tick % 10 === 0) {
      let w = 0;
      for (const u of this.units) {
        if (!u.alive && this.time - u.deadT > 1.2) { this.unitMap.delete(u.id); continue; }
        this.units[w++] = u;
      }
      this.units.length = w;
    }
    for (const b of this.bases) if (b.hitT > 0) b.hitT -= DT;
    this._checkEnd();
  }

  _stepUnit(u) {
    const def = this._defOf(u.def);
    const dt = DT;
    if (u.giantUntil && u.giantUntil <= this.time) { const m = u.giantMul || 1; u.scale /= m; u.r /= m; u.atk /= m; u.giantUntil = 0; }
    if (u.hitFlash > 0) u.hitFlash -= dt;
    if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowMul = 1; }
    u.stT += dt;
    if (u.st === ST.spawn) { if (u.stT >= 0.35) this._setSt(u, ST.walk); return; }
    if (u.st === ST.knock) {
      // 넉백: 뒤로 밀림 (감속)
      const back = this.lane ? -u.dir : 0;
      const sp = 260 * Math.max(0, 1 - u.stT / 0.5);
      if (this.lane) { u.x = clamp(u.x + back * sp * dt, 20, this.L - 20); }
      else { u.x += u.kx * sp * dt; u.y += u.ky * sp * dt; }
      if (u.stT >= 0.5) this._setSt(u, ST.walk);
      return;
    }
    if (u.stunT > 0) { u.stunT -= dt; return; }
    // 보스·특수 주기 스킬
    if (def.specEvery) { u.specT -= dt; if (u.specT <= 0) { u.specT = def.specEvery * (u.enraged ? 0.65 : 1); this._special(u, def); } }
    const spdMul = this.buffMul(u.team, "spd") * u.slowMul;
    const asMul = this.buffMul(u.team, "aspd") * (u.enraged ? 1.4 : 1);

    if (u.st === ST.windup) {
      const wind = def.windup / asMul;
      if (u.stT >= wind) { this._strike(u, def); this._setSt(u, ST.recover); }
      return;
    }
    if (u.st === ST.recover) {
      const rec = Math.max(0.05, (def.aspd - def.windup) / asMul);
      if (u.stT >= rec) this._setSt(u, ST.walk);
      return;
    }
    if (u.st === ST.dash) {
      const t = this.unitMap.get(u.tgt);
      if (!t || !t.alive) { this._setSt(u, ST.walk); return; }
      const step = 520 * dt;
      if (this.lane) {
        const gap = Math.abs(t.x - u.x) - t.r - u.r;
        u.x += u.dir * Math.min(step, Math.max(0, gap));
        if (gap <= def.range || u.stT > 0.5) { u.crit = true; this._setSt(u, ST.windup); u.stT = def.windup * 0.6; }
      } else {
        const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1, gap = d - t.r - u.r;
        const mv = Math.min(step, Math.max(0, gap)); u.x += (dx / d) * mv; u.y += (dy / d) * mv;
        if (gap <= def.range || u.stT > 0.5) { u.crit = true; this._setSt(u, ST.windup); u.stT = def.windup * 0.6; }
      }
      return;
    }
    // 회복형: 다친 아군이 가까이 있으면 적이 없어도 회복
    if (def.special === "heal" && u.cdT <= this.time && this.tick % 4 === u.id % 4) {
      for (const v of this.units) if (v.alive && v !== u && v.team === u.team && v.hp < v.maxHp * 0.95 && this._dist(u, v) <= def.healRange) { u.tgt = null; this._setSt(u, ST.windup); u.cdT = this.time + def.aspd / asMul; return; }
    }
    // walk: 대상 찾기
    const tg = this._findTarget(u, def);
    if (tg) {
      if (def.special === "dash" && u.dashReady && tg.kind === "u") {
        const d = this._dist(u, tg.o);
        if (d > def.range + 20 && d < 230) { u.dashReady = false; u.tgt = tg.o.id; this._setSt(u, ST.dash); this.events.push({ k: "dash", id: u.id }); return; }
      }
      if (tg.inRange) {
        u.tgt = tg.kind === "u" ? tg.o.id : "b" + tg.o.team;
        if (u.cdT <= this.time) { this._setSt(u, ST.windup); u.cdT = this.time + def.aspd / asMul; return; }
        this._idle(u); return;
      }
    }
    // 지원형: 아군 앞줄 뒤에 머묾
    if (def.support && this.lane) {
      const front = this._allyFront(u);
      if (front != null && (front - u.x) * u.dir < def.keepBack) { this._idle(u); return; }
    }
    this._move(u, def, def.speed * spdMul * dt, tg);
  }
  _idle(u) { if (u.st !== ST.idle) { u.st = ST.idle; u.stT = 0; } }
  _setSt(u, s) { u.st = s; u.stT = 0; }

  _allyFront(u) {
    let f = null;
    for (const v of this.units) if (v.alive && v !== u && v.team === u.team && !this._defOf(v.def).support) {
      if (f == null || (v.x - f) * u.dir > 0) f = v.x;
    }
    return f;
  }
  _dist(a, b) { return this.lane ? Math.abs(a.x - b.x) : Math.hypot(a.x - b.x, a.y - b.y); }

  _findTarget(u, def) {
    // 가장 가까운 적 유닛 (lane: 앞쪽만), 기지는 사거리 안일 때
    let best = null, bd = 1e9;
    const aggro = this.lane ? def.range : def.range + 90;
    for (const v of this.units) {
      if (!v.alive || v.team === u.team || v.st === ST.dead) continue;
      if (this._defOf(v.def).flying && def.ground) continue; // 지상 전용은 날아다니는 적 못 침
      let d;
      if (this.lane) { const dx = (v.x - u.x) * u.dir; if (dx < -v.r - 6) continue; d = Math.max(0, dx - v.r); }
      else d = Math.hypot(v.x - u.x, v.y - u.y) - v.r;
      if (d < bd) { bd = d; best = v; }
    }
    if (best && bd <= def.range) return { kind: "u", o: best, inRange: true };
    // 기지
    for (const b of this.bases) {
      if (!b.alive || b.team === u.team) continue;
      if (!this.lane && u.goal != null && b.team !== u.goal) {
        const dd = Math.hypot(b.x - u.x, b.y - u.y) - b.r; if (dd > def.range) continue; // 목표 아닌 기지는 바로 옆일 때만
      }
      let d;
      if (this.lane) { const dx = (b.x - u.x) * u.dir; if (dx < -b.r) continue; d = Math.max(0, dx - b.r); }
      else d = Math.hypot(b.x - u.x, b.y - u.y) - b.r;
      if (d <= def.range) return { kind: "b", o: b, inRange: true };
    }
    if (best && !this.lane && bd <= aggro) return { kind: "u", o: best, inRange: false };
    return null;
  }

  _move(u, def, step, tg) {
    if (u.st !== ST.walk) { u.st = ST.walk; u.stT = 0; }
    if (this.lane) {
      // 가장 가까운 적(유닛·기지) 앞에서 멈춤 → 통과 불가
      let limit = null;
      for (const v of this.units) {
        if (!v.alive || v.team === u.team) continue;
        if (this._defOf(v.def).flying || def.flying) continue;
        const dx = (v.x - u.x) * u.dir; if (dx < -2) continue;
        const stop = dx - v.r - u.r * 0.6; if (limit == null || stop < limit) limit = stop;
      }
      for (const b of this.bases) {
        if (!b.alive || b.team === u.team) continue;
        const dx = (b.x - u.x) * u.dir; if (dx < -b.r) continue;
        const stop = dx - b.r - u.r * 0.4; if (limit == null || stop < limit) limit = stop;
      }
      let mv = step;
      if (limit != null) mv = Math.max(0, Math.min(mv, limit));
      // 날개 적: 막히면 한 번 뛰어넘기
      if (def.special === "leap" && !u.leapUsed && limit != null && limit < 4) { u.leapUsed = true; u.x += u.dir * 140; this.events.push({ k: "leap", id: u.id }); return; }
      u.x = clamp(u.x + u.dir * mv, 10, this.L - 10);
      // 같은 줄 아군 겹침: 앞이 멈춰 있으면 옆 줄로
      if (mv < step * 0.3) this._shiftRow(u);
      const ty = (this.depth / (this.rows - 1)) * u.row;
      u.y += clamp(ty - u.y, -40 * DT, 40 * DT);
    } else {
      let tx, ty;
      if (tg && tg.kind === "u") { tx = tg.o.x; ty = tg.o.y; }
      else {
        const b = this.bases.find((x) => x.team === u.goal && x.alive) || this.bases.find((x) => x.alive && x.team !== u.team);
        if (!b) return; tx = b.x; ty = b.y;
      }
      const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
      u.x += (dx / d) * step; u.y += (dy / d) * step;
      // 아군끼리 살짝 밀어내기
      for (const v of this.units) {
        if (v === u || !v.alive || v.team !== u.team) continue;
        const ex = u.x - v.x, ey = u.y - v.y, dd = ex * ex + ey * ey, rr = (u.r + v.r) * 0.8;
        if (dd > 0.01 && dd < rr * rr) { const k = (rr - Math.sqrt(dd)) * 0.3 / Math.sqrt(dd); u.x += ex * k; u.y += ey * k; }
      }
    }
  }
  _shiftRow(u) {
    if (this.tick % 5 !== u.id % 5) return;
    const near = (row) => this.units.some((v) => v !== u && v.alive && v.team === u.team && v.row === row && (v.x - u.x) * u.dir > 0 && (v.x - u.x) * u.dir < v.r + u.r);
    if (!near(u.row)) return;
    for (const d of [1, -1, 2, -2]) { const r = u.row + d; if (r >= 0 && r < this.rows && !near(r)) { u.row = r; return; } }
  }

  // ---------- 공격 ----------
  _strike(u, def) {
    const atkMul = this.buffMul(u.team, "atk") * (u.enraged ? 1.3 : 1);
    let dmg = u.atk * atkMul * (u.crit ? 2 : 1);
    u.crit = false;
    let t = null, tb = null;
    if (typeof u.tgt === "number") t = this.unitMap.get(u.tgt);
    else if (typeof u.tgt === "string") tb = this.bases.find((b) => "b" + b.team === u.tgt);
    if (t && !t.alive) t = null;
    if (!t && !tb) { const f = this._findTarget(u, def); if (f) { if (f.kind === "u") t = f.o; else tb = f.o; } }
    if (def.special === "heal") { this._healPulse(u, def); if (!t && !tb) return; dmg = u.atk * atkMul; }
    if (!t && !tb) return;
    const tx = t ? t.x : tb.x, ty = t ? t.y : tb.y;
    if (def.proj) {
      const d = this.lane ? Math.abs(tx - u.x) : Math.hypot(tx - u.x, ty - u.y);
      const dur = Math.max(0.12, d / def.proj.speed);
      const p = { from: u.id, owner: u.owner, team: u.team, tid: t ? t.id : null, tb: tb ? tb.team : null, x0: u.x, y0: u.y, tx, ty, t: 0, dur, dmg, def: u.def, kind: def.proj.kind, aoe: def.aoe || 0 };
      this.projs.push(p);
      this.events.push({ k: "proj", id: u.id, kind: def.proj.kind, x: u.x, y: u.y, tx, ty, dur: +dur.toFixed(2), arc: def.proj.arc ? 1 : 0 });
      return;
    }
    this._impact(u, def, t, tb, tx, ty, dmg);
  }
  _impact(u, def, t, tb, x, y, dmg) {
    const ownerId = u ? u.owner : null;
    const team = u ? u.team : -1;
    if (def.chain && t) {
      const pts = [[t.x, t.y]];
      let cur = t, hit = new Set([t.id]), d = dmg;
      this._damage(u, t, d, false, def);
      for (let i = 1; i < def.chain; i++) {
        d *= 0.7;
        let nx = null, nd = 1e9;
        for (const v of this.units) { if (!v.alive || v.team === team || hit.has(v.id)) continue; const dd = this._dist(cur, v); if (dd < 130 && dd < nd) { nd = dd; nx = v; } }
        if (!nx) break;
        hit.add(nx.id); pts.push([nx.x, nx.y]); this._damage(u, nx, d, false, def); cur = nx;
      }
      this.events.push({ k: "chain", id: u ? u.id : 0, pts: pts.map((p) => [Math.round(p[0]), Math.round(p[1])]) });
      return;
    }
    if (def.aoe) {
      this.events.push({ k: "aoe", x: Math.round(x), y: Math.round(y), r: def.aoe, kind: def.fx || "boom" });
      for (const v of this.units) {
        if (!v.alive || v.team === team) continue;
        if (this._defOf(v.def).flying && def.ground) continue;
        const dd = this.lane ? Math.abs(v.x - x) : Math.hypot(v.x - x, v.y - y);
        if (dd <= def.aoe + v.r) this._damage(u, v, dmg, !!def.knockAll, def);
      }
      for (const b of this.bases) if (b.alive && b.team !== team && (this.lane ? Math.abs(b.x - x) : Math.hypot(b.x - x, b.y - y)) <= def.aoe + b.r) this._hitBase(b, dmg, u);
      return;
    }
    if (t && t.alive) this._damage(u, t, dmg, false, def);
    else if (tb && tb.alive) this._hitBase(tb, dmg, u);
  }
  _damage(src, v, dmg, forceKnock, def) {
    if (!v.alive) return;
    const vd = this._defOf(v.def);
    const armor = (vd.armor || 0);
    const defMul = this.buffMul(v.team, "def");
    let d = dmg * (1 - armor) / defMul;
    d = Math.max(1, Math.round(d));
    v.hp -= d; v.hitFlash = 0.12;
    if (src) { const o = src.owner; if (this.stats.dmg[o] != null) this.stats.dmg[o] += d; }
    this.events.push({ k: "hit", id: v.id, d, c: src && src.crit ? 1 : 0 });
    if (def && def.slow && v.alive) { v.slowT = def.slow.dur; v.slowMul = 1 - def.slow.pct; }
    if (def && def.stun && v.alive && this.rng() < def.stun.chance) v.stunT = def.stun.dur;
    if (v.hp <= 0) { this._kill(v, src); return; }
    // 넉백: 체력 구간을 넘을 때 (보스는 저항)
    if ((v.kbLeft > 1 && v.hp <= v.kbNext) || (forceKnock && !v.boss)) {
      if (vd.kbRes && this.rng() < vd.kbRes && !forceKnock) { v.kbNext -= v.maxHp / (vd.kb || 1); return; }
      if (!forceKnock) { v.kbLeft--; v.kbNext = v.maxHp * ((v.kbLeft - 1) / Math.max(1, vd.kb || 1)); }
      this._knock(v, src);
    }
  }
  _knock(v, src) {
    v.st = ST.knock; v.stT = 0;
    if (!this.lane) { const dx = v.x - (src ? src.x : v.x - 1), dy = v.y - (src ? src.y : v.y), d = Math.hypot(dx, dy) || 1; v.kx = dx / d; v.ky = dy / d; }
    this.events.push({ k: "knock", id: v.id });
  }
  _kill(v, src) {
    v.alive = false; v.hp = 0; v.st = ST.dead; v.stT = 0; v.deadT = this.time;
    const pl = this.players.get(v.owner); if (pl) pl.live = Math.max(0, pl.live - 1);
    this.events.push({ k: "death", id: v.id });
    if (src) {
      const kp = this.players.get(src.owner);
      if (kp) {
        this.stats.kills[kp.id] = (this.stats.kills[kp.id] || 0) + 1;
        const vd = this._defOf(v.def);
        const gain = (vd.reward != null ? vd.reward : Math.round((vd.cost || 60) * 0.15)) * (kp.mods?.killMul || 1);
        kp.energy = Math.min(kp.eMax, kp.energy + gain);
      } else if (this.hasAI && src.team === 0) {
        // 후원 아군 등 주인 없는 유닛이 잡아도 아군 전원 소량 보상
        const vd = this._defOf(v.def); const g = Math.round((vd.reward || 10) * 0.5);
        for (const p of this.players.values()) if (p.team === 0) p.energy = Math.min(p.eMax, p.energy + g);
      }
    }
  }
  _hitBase(b, dmg, src) {
    if (!b.alive) return;
    const d = Math.max(1, Math.round(dmg * (this.suddenDeath ? 1.5 : 1)));
    b.hp -= d; b.hitT = 0.15;
    if (src && this.stats.dmg[src.owner] != null) this.stats.dmg[src.owner] += d;
    this.events.push({ k: "baseHit", b: b.team, d });
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false;
      this.events.push({ k: "baseDown", b: b.team });
      if (this.mode === "ffa") {
        for (const p of this.players.values()) if (p.team === b.team) { p.alive = false; p.outAt = this.time; }
        for (const u of this.units) if (u.alive && u.team === b.team) this._kill(u, null);
        for (const p of this.players.values()) if (p.alive && p.target === b.team) p.target = this._defaultTarget(p.team);
        for (const u of this.units) if (u.alive && u.goal === b.team) u.goal = this.players.get(u.owner)?.target ?? this._defaultTarget(u.team);
      }
    }
  }
  _healPulse(u, def) {
    let n = 0;
    for (const v of this.units) {
      if (!v.alive || v.team !== u.team || v.hp >= v.maxHp) continue;
      if (this._dist(u, v) <= def.healRange) { const h = Math.round(def.heal * levelMul(u.lv)); v.hp = Math.min(v.maxHp, v.hp + h); this.events.push({ k: "heal", id: v.id, h }); if (++n >= 6) break; }
    }
    this.events.push({ k: "pulse", id: u.id, r: def.healRange });
  }
  _stepProjs() {
    let w = 0;
    for (const p of this.projs) {
      p.t += DT;
      const t = p.tid ? this.unitMap.get(p.tid) : null;
      if (t && t.alive) { p.tx = t.x; p.ty = t.y; }
      if (p.t >= p.dur) {
        const src = this.unitMap.get(p.from) || { owner: p.owner, team: p.team, x: p.x0, y: p.y0, crit: false, id: p.from };
        const def = this._defOf(p.def);
        const tb = p.tb != null ? this.bases.find((b) => b.team === p.tb) : null;
        this._impact(src, def, t && t.alive ? t : null, tb, p.tx, p.ty, p.dmg);
        continue;
      }
      this.projs[w++] = p;
    }
    this.projs.length = w;
  }

  // ---------- 보스·특수 ----------
  _special(u, def) {
    const sp = def.spec;
    if (!sp) return;
    if (!u.enraged && def.enrageAt && u.hp <= u.maxHp * def.enrageAt) { u.enraged = true; this.events.push({ k: "enrage", id: u.id }); }
    if (sp.type === "summon") {
      const base = { x: u.x, y: u.y, side: u.dir === 1 ? "left" : "right", r: u.r * 0.5 };
      for (let i = 0; i < sp.count; i++) {
        if (this._aiLive() >= this.aiCap) break;
        const m = this._spawn(sp.unit, u.team, { owner: u.owner, base, enemyScale: this.enemyScale });
        m.x = u.x - (u.dir || 1) * (10 + i * 14);
      }
      this.events.push({ k: "bossSkill", id: u.id, s: "summon" });
    } else if (sp.type === "slam" || sp.type === "quake") {
      const x = u.x + (u.dir || 1) * (sp.offset || 60);
      this.events.push({ k: "aoe", x: Math.round(x), y: Math.round(u.y), r: sp.r, kind: sp.type });
      for (const v of this.units) if (v.alive && v.team !== u.team && Math.abs(v.x - x) <= sp.r + v.r) this._damage(u, v, u.atk * sp.mul, true);
      this.events.push({ k: "bossSkill", id: u.id, s: sp.type });
    } else if (sp.type === "laser") {
      const x0 = u.x, x1 = u.x + (u.dir || 1) * sp.len;
      this.events.push({ k: "laser", id: u.id, x0: Math.round(x0), x1: Math.round(x1), y: Math.round(u.y) });
      for (const v of this.units) if (v.alive && v.team !== u.team && (v.x - x0) * (u.dir || 1) >= 0 && Math.abs(v.x - x0) <= sp.len) this._damage(u, v, u.atk * sp.mul, false);
      this.events.push({ k: "bossSkill", id: u.id, s: "laser" });
    } else if (sp.type === "multi") {
      // 마왕: 순서대로 돌아가며 사용
      u._si = ((u._si || 0) + 1) % sp.list.length;
      this._special(u, { spec: sp.list[u._si], enrageAt: def.enrageAt });
    }
  }

  // ---------- 적 웨이브 (싱글·협동) ----------
  _aiLive() { let n = 0; for (const u of this.units) if (u.alive && u.owner === "ai") n++; return n; }
  _initWaves() {
    const np = Math.max(1, [...this.players.values()].filter((p) => p.team === 0).length);
    const coop = this.mode === "coop" ? 1 + 0.45 * (np - 1) : 1;
    // 스테이지가 오를수록 적도 강해짐 (유닛 레벨 성장보다 조금 빠르게)
    const sg = Math.max(0, (this.stage.id || 1) - 1);
    this.enemyScale = { hp: this.diff.hp * coop * (1 + 0.13 * sg), atk: this.diff.atk * (1 + 0.1 * sg) };
    this.spawnRate = this.diff.rate * (this.mode === "coop" ? 1 + 0.3 * (np - 1) : 1) * (this.cfg.aiScale || 1);
    const W = this.stage.waves || [];
    this.wave.timers = W.map((w) => ({ w, next: w.at, left: w.count == null ? Infinity : Math.ceil(w.count * (w.scaleCount === false ? 1 : this.spawnRate)) }));
    this.wave.boss = (this.stage.bosses || []).map((b) => ({ ...b, warned: false, done: false }));
  }
  _aiSpawn(id, extra) {
    if (this._aiLive() >= this.aiCap && !this.data.bosses[id]) return null;
    const b = this.baseOf(1); if (!b || !b.alive) return null;
    return this._spawn(id, 1, { owner: "ai", base: b, enemyScale: this.enemyScale, ...extra });
  }
  _stepWaves() {
    const t = this.time;
    // 시간이 지날수록 점점 강해짐 (전투가 끝없이 늘어지지 않게)
    const ramp = 1 + Math.max(0, t - (this.diff.rampAt || 75)) / (this.diff.rampLen || 130);
    for (const T of this.wave.timers) {
      const w = T.w;
      if (T.left <= 0 || t < T.next) continue;
      if (w.until && t > w.until) { T.left = 0; continue; }
      const n = w.batch || 1;
      const rm = Math.min(this.diff.rampCap || 2.6, ramp);
      for (let i = 0; i < n; i++) this._aiSpawn(w.unit, w.elite ? this._eliteOpts(rm) : rm > 1.01 ? { hpMul: rm } : undefined);
      T.left -= 1;
      T.next = t + (w.every || 5) / Math.min(2.5, this.spawnRate * (w.ramp === false ? 1 : Math.sqrt(ramp)));
    }
    for (const B of this.wave.boss) {
      if (B.done) continue;
      if (!B.warned && t >= B.at - 3) { B.warned = true; this.events.push({ k: "warn", def: B.id, in: 3 }); }
      if (t >= B.at) { B.done = true; this._aiSpawn(B.id, B.mul ? { hpMul: B.mul, atkMul: Math.sqrt(B.mul) } : undefined); }
    }
    // 기지 체력 트리거 (긴급 방어)
    const eb = this.baseOf(1);
    for (const tr of this.stage.emergency || []) {
      const key = "em" + tr.pct;
      if (!this.wave.fired.has(key) && eb.hp <= eb.maxHp * tr.pct) {
        this.wave.fired.add(key);
        this.events.push({ k: "emergency", pct: tr.pct });
        for (const s of tr.spawn) for (let i = 0; i < s.n; i++) this._aiSpawn(s.unit, s.elite ? this._eliteOpts(1) : undefined);
        if (tr.boss) { this.events.push({ k: "warn", def: tr.boss, in: 0 }); this._aiSpawn(tr.boss); }
      }
    }
    // 전진 트리거: 아군이 전장 깊숙이 들어오면 추가 웨이브
    const adv = this.stage.advance;
    if (adv && !this.wave.fired.has("adv") && this.tick % 10 === 0) {
      for (const u of this.units) if (u.alive && u.team === 0 && u.x >= this.L * adv.at) {
        this.wave.fired.add("adv"); this.events.push({ k: "advance" });
        for (const s of adv.spawn) for (let i = 0; i < s.n; i++) this._aiSpawn(s.unit, s.elite ? this._eliteOpts(1) : undefined);
        break;
      }
    }
  }

  _checkEnd() {
    if (this.over) return;
    if (this.lane) {
      const b0 = this.baseOf(0), b1 = this.baseOf(1);
      if (!b0.alive || !b1.alive) {
        this.over = true;
        this.winner = b0.alive ? 0 : b1.alive ? 1 : -1;
      } else if (this.cfg.timeLimit && this.time >= this.cfg.timeLimit) {
        this.over = true; this.winner = 0; this.timeUp = true;
      } else if (this.mode === "team") {
        // 팀 전원이 나가면 상대 승리
        const alive = [0, 1].map((t) => [...this.players.values()].some((p) => p.team === t && !p.left));
        if (!alive[0] || !alive[1]) { this.over = true; this.winner = alive[0] ? 0 : alive[1] ? 1 : -1; }
      }
    } else {
      const alive = this.bases.filter((b) => b.alive);
      if (alive.length <= 1) { this.over = true; this.winner = alive[0] ? alive[0].team : -1; }
    }
    if (this.over) this.events.push({ k: "end", winner: this.winner, t: Math.round(this.time) });
  }
  removePlayer(pid) {
    const p = this.players.get(pid); if (!p) return;
    p.left = true;
    if (this.mode === "ffa" && p.alive) { const b = this.bases[p.team]; if (b && b.alive) this._hitBase(b, b.hp + 1, null); }
  }
}
