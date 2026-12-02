// =========================
// 플듀 윷놀이 — 🏙️ 윷 영토전 모드 (mode "land", 2026-12-03)
// 윷놀이 + 땅따먹기: 말이 멈춘 칸이 내 땅 → 다시 밟으면 집·빌딩·랜드마크로, 남의 땅엔 통행료(코인)
// + 🔑 황금 열쇠 칸(카드 10종) · 🏢 땅 인수(고르기) · 🎉 관광 축제(구역 통행료 2배) · 💀 하드 모드(파산 탈락)
// · yut-engine.js 가 this.x 로 부르는 훅을 같은 이름으로 가짐 (확장전 Expansion 과 같은 자리). 증강은 없음
// · 판정은 전부 서버. 화면 연출용 사건은 engine.emit("land", { e: 종류, ... })  ※ type·k 키 쓰지 말 것
// =========================
import { HOME, DONE } from "./yut-core.js";

const clone = (o) => JSON.parse(JSON.stringify(o));

// 구역 (같은 마을 4칸을 다 가지면 통행료 2배 — 독점)
export const ZONES = {
  east: { name: "동쪽 마을", icon: "🌅", nodes: [1, 2, 3, 4] },
  north: { name: "북쪽 마을", icon: "🏔️", nodes: [6, 7, 8, 9] },
  west: { name: "서쪽 마을", icon: "🌲", nodes: [11, 12, 13, 14] },
  south: { name: "남쪽 마을", icon: "🌊", nodes: [16, 17, 18, 19] },
  diagA: { name: "벚꽃 길", icon: "🌸", nodes: [20, 21, 23, 24] },
  diagB: { name: "단풍 길", icon: "🍁", nodes: [25, 26, 27, 28] },
};
export const GOLD = [5, 10, 15, 22]; // 명당(모서리·방)
export const BANK = 0;               // 참먹이 — 땅이 아니라 은행
const ZONE_OF = {}; for (const [k, z] of Object.entries(ZONES)) for (const n of z.nodes) ZONE_OF[n] = k;
// 황금 열쇠 칸 후보 (마을마다 가운데 칸 하나씩 + 대각선)
const KEY_CANDS = { east: [2, 3], north: [7, 8], west: [12, 13], south: [17, 18], diagA: [21, 23], diagB: [26, 27] };

// 황금 열쇠 카드 (무게 = 뽑힐 비율)
export const CARDS = {
  jackpot: { icon: "💰", name: "복권 당첨", desc: "코인 +8", w: 3 },
  tax: { icon: "🧾", name: "세금 고지서", desc: "코인 −4", w: 2 },
  freeUp: { icon: "🏗️", name: "무료 공사", desc: "내 땅 하나를 공짜로 한 단계 올려요", w: 2 },
  sale: { icon: "🏷️", name: "통행료 반값 세일", desc: "다음 바퀴까지 모든 통행료 반값", w: 2 },
  donate: { icon: "🎁", name: "기부 천사", desc: "꼴찌에게 코인 5를 줘요 (내가 꼴찌면 지원금 +5)", w: 2 },
  bomb: { icon: "💣", name: "건물 폭파", desc: "1등의 가장 높은 건물을 한 단계 부숴요 (랜드마크도!)", w: 2 },
  pass: { icon: "🎫", name: "통행료 면제권", desc: "다음 통행료 한 번 공짜", w: 2 },
  storm: { icon: "🌪️", name: "태풍", desc: "한 마을의 깃발 땅이 모두 날아가요", w: 1 },
  festival: { icon: "🎉", name: "축제 개최", desc: "내 땅이 가장 많은 마을에 바로 축제 (통행료 2배)", w: 1 },
  robin: { icon: "🏹", name: "로빈 후드", desc: "나보다 코인이 많은 모두에게서 2씩 가져와요", w: 2 },
};
const CARD_BAG = Object.entries(CARDS).flatMap(([id, c]) => Array(c.w).fill(id));

export const LAND = {
  startCoins: 15,
  lvName: ["", "깃발 땅", "초가집", "빌딩", "랜드마크"],
  upCost: [0, 0, 3, 6, 10],       // 그 단계로 올리는 값
  toll: [0, 2, 4, 8, 14],         // 단계별 통행료
  points: [0, 1, 3, 6, 12],       // 단계별 땅 점수
  buy: [0, 6, 12, 20, 0],         // 인수 값 (주인에게 냄, 랜드마크는 못 삼)
  goldToll: 1.5, goldPoints: 2, monoToll: 2, festToll: 2,
  bankStop: 3, finishPay: 6, roundPay: 1, landmarkPay: 1,
  festEvery: 4, festLen: 2, firstFest: 4,
  rounds: [12, 16, 20], defRounds: 16,
};
export const LAND_META = { zones: ZONES, gold: GOLD, bank: BANK, cards: CARDS, ...LAND };

export class Land {
  constructor(g, opts = {}) {
    this.g = g;
    this.rng = g.rng || Math.random;
    const r = Number(opts.rounds);
    this.limit = LAND.rounds.includes(r) ? r : LAND.defRounds;
    const n = g.teams.length;
    this.st = {
      tiles: {}, coins: Array(n).fill(LAND.startCoins), earned: Array(n).fill(0), paid: Array(n).fill(0), endBy: null,
      hard: !!opts.hard, out: Array(n).fill(false), outOrder: [], pass: Array(n).fill(0),
      keys: [], sale: 0, fest: null, festNext: null, offer: null, cards: Array(n).fill(0),
    };
    this.capNode = null;
  }
  emit(e, d = {}) { this.g.emit("land", { e, ...d }); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
  tile(n) { return this.st.tiles[n] || null; }
  isKey(n) { return this.st.keys.includes(n); }
  ownable(n) { return Number.isInteger(n) && n > 0 && n < 29 && !this.isKey(n); }
  isGold(n) { return GOLD.includes(n); }
  alive() { return this.g.teams.filter(t => !this.st.out[t.id]).map(t => t.id); }
  landsOf(team) { return Object.entries(this.st.tiles).filter(([, t]) => t.o === team).map(([n, t]) => ({ n: +n, ...t })); }
  zoneOwner(n) {
    const z = ZONE_OF[n]; if (!z) return null;
    const ts = ZONES[z].nodes.map(k => this.st.tiles[k]);
    return ts.every(t => t && t.o === ts[0].o) ? ts[0].o : null;
  }
  festOn(n) { const f = this.st.fest; return !!(f && ZONE_OF[n] === f.zone && this.g.round <= f.until); }
  saleOn() { return this.st.sale >= this.g.round; }
  tollAt(n) {
    const t = this.tile(n); if (!t) return 0;
    let v = LAND.toll[t.lv];
    if (this.isGold(n)) v = Math.ceil(v * LAND.goldToll);
    if (this.zoneOwner(n) === t.o) v *= LAND.monoToll;
    if (this.festOn(n)) v *= LAND.festToll;
    if (this.saleOn()) v = Math.ceil(v / 2);
    return v;
  }
  buyPrice(n) { const t = this.tile(n); if (!t || t.lv >= 4) return 0; return Math.ceil(LAND.buy[t.lv] * (this.isGold(n) ? 1.5 : 1)); }
  pointsOf(team) {
    let p = 0;
    for (const [n, t] of Object.entries(this.st.tiles)) if (t.o === team) p += LAND.points[t.lv] * (this.isGold(+n) ? LAND.goldPoints : 1);
    return p;
  }
  scoreOf(team) {
    const fin = this.g.pieces.filter(p => p.team === team && !p.clone && p.pos === DONE).length;
    return this.pointsOf(team) + Math.floor(this.st.coins[team] / 2) + fin * 4;
  }
  /** 점수 순위 (탈락 팀은 뒤로) */
  order() {
    return this.g.teams.map(t => t.id).sort((a, b) => (this.st.out[a] - this.st.out[b]) || this.scoreOf(b) - this.scoreOf(a));
  }
  addCoins(team, n, why, node = null) {
    if (!n) return;
    this.st.coins[team] += n; this.st.earned[team] += n;
    this.emit("bank", { team, amount: n, why, node, coins: this.st.coins[team] });
  }
  /** 코인 옮기기 (from 이 모자라면 있는 만큼). 반환: 실제로 옮긴 양 */
  transfer(from, to, n) {
    const v = Math.max(0, Math.min(this.st.coins[from], n));
    this.st.coins[from] -= v; this.st.paid[from] += v;
    if (to !== null && to !== undefined) { this.st.coins[to] += v; this.st.earned[to] += v; }
    return v;
  }

  // ---------------- 진행 훅 ----------------
  onStart() {
    // 황금 열쇠 칸 3개: 서로 다른 구역에서
    const zones = Object.keys(KEY_CANDS).sort(() => this.rng() - 0.5).slice(0, 3);
    this.st.keys = zones.map(z => this.pick(KEY_CANDS[z])).sort((a, b) => a - b);
    this.st.festNext = { zone: this.pick(Object.keys(ZONES)), at: LAND.firstFest };
    this.emit("start", { limit: this.limit, coins: LAND.startCoins, keys: this.st.keys, hard: this.st.hard });
  }
  onTurnStart() {}
  onTurnEnd() {}
  onRoundEnd(round) {
    // 지난 바퀴 수입: 기본 + 랜드마크마다 관광 수입
    for (const t of this.g.teams) {
      if (this.st.out[t.id]) continue;
      const lm = Object.values(this.st.tiles).filter(x => x.o === t.id && x.lv === 4).length;
      const pay = LAND.roundPay + lm * LAND.landmarkPay;
      this.st.coins[t.id] += pay; this.st.earned[t.id] += pay;
    }
    this.emit("income", { coins: this.st.coins.slice(), round });
    if (round > this.limit) { this.endByScore(); return; }
    // 축제: 끝남 → 시작 → 예고
    const f = this.st.fest;
    if (f && round > f.until) { this.emit("festEnd", { zone: f.zone }); this.st.fest = null; }
    const nx = this.st.festNext;
    if (nx && round === nx.at) {
      this.st.fest = { zone: nx.zone, until: round + LAND.festLen - 1 };
      this.emit("festStart", { zone: nx.zone, until: this.st.fest.until });
      const others = Object.keys(ZONES).filter(z => z !== nx.zone);
      this.st.festNext = { zone: this.pick(others), at: round + LAND.festEvery };
    } else if (nx && round === nx.at - 1 && nx.at <= this.limit) this.emit("festWarn", { zone: nx.zone, at: nx.at });
    if (this.st.sale && round === this.st.sale + 1) { this.emit("saleEnd", {}); this.st.sale = 0; }
    const left = this.limit - round + 1;
    if (left <= 3) this.emit("final", { left });
  }
  endByScore() {
    const ord = this.order();
    this.st.endBy = "score";
    this.emit("end", { reason: "score", scores: ord.map(t => ({ team: t, score: this.scoreOf(t), out: this.st.out[t] })) });
    this.g.finish(ord[0]);
  }
  /** 엔진 finish 가 부름: 영토 점수로 순위 다시 */
  rankRows(rows, winTeam) {
    for (const r of rows) { r.score = this.scoreOf(r.team); r.lands = this.landsOf(r.team).length; r.coins = this.st.coins[r.team]; r.points = this.pointsOf(r.team); r.out = this.st.out[r.team]; }
    if (!this.st.endBy) this.st.endBy = "goal";
    const outRank = (t) => this.st.outOrder.indexOf(t); // 늦게 탈락할수록 위
    rows.sort((a, b) => (b.team === winTeam) - (a.team === winTeam) || (a.out - b.out) || (a.out && b.out ? outRank(b.team) - outRank(a.team) : 0) || b.score - a.score || b.finished - a.finished || a.left - b.left);
  }
  /** 땅 인수를 고르는 중이면 엔진이 다음으로 못 넘어감 */
  blocking() { return !!this.st.offer; }

  // ---------------- 이동 훅 ----------------
  onCapture(me, attackers, victims) { this.capNode = victims[0]?.capAt ?? attackers[0]?.pos ?? null; }
  afterMove(me, group, path, pr) {
    const to = group[0].pos, team = group[0].team;
    const capAt = this.capNode; this.capNode = null;
    if (this.st.out[team]) return;
    if (to === DONE) { const n = group.filter(p => !p.clone).length; this.addCoins(team, LAND.finishPay * n, "finish"); return; }
    if (to === HOME) return;
    if (to === BANK) { this.addCoins(team, LAND.bankStop, "bank", BANK); return; }
    if (this.isKey(to)) this.drawCard(me, team, to);
    else if (this.ownable(to)) {
      const t = this.tile(to);
      if (capAt === to && t && t.o !== team) {
        // 잡으면 그 땅도 빼앗음 (랜드마크는 못 빼앗음 — 대신 통행료 면제)
        if (t.lv < 4) { const from = t.o; t.o = team; this.emit("steal", { node: to, from, to: team, lv: t.lv }); this.checkMono(to, team); }
        else this.emit("guarded", { node: to, team: t.o });
      } else if (!t) this.claim(to, team);
      else if (t.o === team) this.upgrade(to, team);
      else this.payToll(to, team, me);
    }
    if (this.st.out[team]) return;
    // 업은 말: 지나온 빈 칸도 같이 칠함 (2마리면 1칸, 3마리 2칸…)
    const extra = group.filter(p => !p.clone).length - 1;
    if (extra > 0 && path && Array.isArray(path.steps) && pr?.r !== -1) {
      const painted = [];
      for (let i = path.steps.length - 2; i >= 0 && painted.length < extra; i--) {
        const n = path.steps[i];
        if (!this.ownable(n) || this.tile(n)) continue;
        this.st.tiles[n] = { o: team, lv: 1 }; painted.push(n);
      }
      if (painted.length) { this.emit("paint", { nodes: painted, team }); for (const n of painted) this.checkMono(n, team); }
    }
  }
  claim(n, team) {
    this.st.tiles[n] = { o: team, lv: 1 };
    this.emit("claim", { node: n, team, gold: this.isGold(n) });
    this.checkMono(n, team);
  }
  upgrade(n, team, free = false) {
    const t = this.tile(n);
    if (t.lv >= 4) { this.emit("max", { node: n, team }); return false; }
    const cost = free ? 0 : LAND.upCost[t.lv + 1];
    if (this.st.coins[team] < cost) { this.emit("poor", { node: n, team, need: cost, have: this.st.coins[team] }); return false; }
    this.st.coins[team] -= cost; this.st.paid[team] += cost;
    t.lv++;
    this.emit("upgrade", { node: n, team, lv: t.lv, cost, free, coins: this.st.coins[team] });
    return true;
  }
  payToll(n, team, me) {
    const t = this.tile(n), owner = t.o, amount = this.tollAt(n);
    if (this.st.pass[team] > 0) {
      this.st.pass[team]--;
      this.emit("passUsed", { node: n, team, to: owner, amount });
    } else {
      const paid = this.transfer(team, owner, amount);
      this.emit("toll", { node: n, from: team, to: owner, amount, paid, mono: this.zoneOwner(n) === owner, gold: this.isGold(n), fest: this.festOn(n), sale: this.saleOn(), coins: this.st.coins.slice() });
      if (paid < amount) {
        // 모자라면 내 땅 하나(가장 낮은 단계, 랜드마크 제외)를 압류
        const mine = this.landsOf(team).filter(x => x.lv < 4).sort((a, b) => a.lv - b.lv || a.n - b.n);
        if (mine.length) { const x = mine[0]; this.st.tiles[x.n].o = owner; this.emit("seize", { node: x.n, from: team, to: owner, lv: x.lv }); this.checkMono(x.n, owner); }
        else this.emit("broke", { team });
      }
      if (this.checkOut(team)) return;
    }
    // 인수: 코인이 넉넉하면 웃돈 주고 살지 고름 (랜드마크 제외)
    const price = this.buyPrice(n);
    if (price && this.tile(n)?.o === owner && this.st.coins[team] >= price && me) {
      this.st.offer = { uid: me.id, team, node: n, price, owner, lv: t.lv };
      this.emit("offer", { node: n, team, uid: me.id, price, owner, lv: t.lv });
    }
  }
  /** 땅 인수 고르기 (사람 버튼·봇·시간 초과) */
  decide(uid, yes) {
    const o = this.st.offer; if (!o) return { ok: false, error: "NO_OFFER" };
    if (this.g.cur?.uid !== uid) return { ok: false, error: "NOT_YOUR_TURN" };
    this.st.offer = null;
    const t = this.tile(o.node);
    if (yes && t && t.o === o.owner && t.lv < 4 && this.st.coins[o.team] >= o.price) {
      this.transfer(o.team, o.owner, o.price);
      t.o = o.team;
      this.emit("buy", { node: o.node, team: o.team, from: o.owner, price: o.price, lv: t.lv, coins: this.st.coins.slice() });
      this.checkMono(o.node, o.team);
    } else this.emit("pass", { node: o.node, team: o.team });
    this.g.settle();
    return { ok: true };
  }
  /** AI: 인수할까? */
  aiDecide() {
    const o = this.st.offer; if (!o) return false;
    const left = this.st.coins[o.team] - o.price;
    const z = ZONE_OF[o.node], mine = z ? ZONES[z].nodes.filter(k => this.tile(k)?.o === o.team).length : 0;
    return left >= 4 && (this.isGold(o.node) || mine >= 2 || o.lv >= 2 || left >= 12);
  }
  checkMono(n, team) { const z = ZONE_OF[n]; if (z && this.zoneOwner(n) === team) this.emit("mono", { zone: z, team }); }
  /** 하드 모드: 코인 0 · 땅 0 이면 탈락 */
  checkOut(team) {
    if (!this.st.hard || this.st.out[team]) return false;
    if (this.st.coins[team] > 0 || this.landsOf(team).length) return false;
    this.st.out[team] = true; this.st.outOrder.push(team);
    this.g.teams[team].out = true;
    this.g.pieces = this.g.pieces.filter(p => p.team !== team);
    this.emit("out", { team });
    const alive = this.alive();
    if (alive.length <= 1) { this.st.endBy = "last"; this.emit("end", { reason: "last", scores: this.order().map(t => ({ team: t, score: this.scoreOf(t), out: this.st.out[t] })) }); this.g.finish(alive[0] ?? team); }
    return true;
  }

  // ---------------- 🔑 황금 열쇠 ----------------
  drawCard(me, team, node) {
    const id = this.pick(CARD_BAG);
    this.st.cards[team]++;
    const res = this.applyCard(id, team) || {};
    this.emit("card", { node, team, id, ...res });
    if (res.mono) this.checkMono(res.mono, team);
    this.checkOut(team);
  }
  applyCard(id, team) {
    const others = this.alive().filter(t => t !== team);
    const byScore = (arr) => arr.slice().sort((a, b) => this.scoreOf(b) - this.scoreOf(a));
    switch (id) {
      case "jackpot": this.st.coins[team] += 8; this.st.earned[team] += 8; return { amount: 8 };
      case "tax": return { amount: this.transfer(team, null, 4) };
      case "freeUp": {
        const c = this.landsOf(team).filter(x => x.lv < 4).sort((a, b) => b.lv - a.lv || (this.isGold(b.n) - this.isGold(a.n)));
        if (!c.length) { this.st.coins[team] += 5; return { amount: 5, none: true }; }
        const x = this.st.tiles[c[0].n]; x.lv++; return { target: c[0].n, lv: x.lv };
      }
      case "sale": this.st.sale = this.g.round + 1; return { until: this.st.sale };
      case "donate": {
        const all = byScore(this.alive());
        const last = all[all.length - 1];
        if (last === team || !others.length) { this.st.coins[team] += 5; this.st.earned[team] += 5; return { self: true, amount: 5 }; }
        return { to: last, amount: this.transfer(team, last, 5) };
      }
      case "bomb": {
        const tg = byScore(others)[0]; if (tg === undefined) return { none: true };
        const ls = this.landsOf(tg).sort((a, b) => b.lv - a.lv || this.isGold(b.n) - this.isGold(a.n));
        if (!ls.length) return { to: tg, none: true };
        const x = this.st.tiles[ls[0].n];
        if (x.lv > 1) { x.lv--; return { to: tg, target: ls[0].n, lv: x.lv }; }
        delete this.st.tiles[ls[0].n]; return { to: tg, target: ls[0].n, lv: 0 };
      }
      case "pass": this.st.pass[team] = Math.min(2, this.st.pass[team] + 1); return { left: this.st.pass[team] };
      case "storm": {
        const zs = Object.keys(ZONES).map(z => [z, ZONES[z].nodes.filter(n => this.tile(n)?.lv === 1).length]).filter(([, c]) => c > 0);
        if (!zs.length) return { none: true };
        const best = Math.max(...zs.map(z => z[1]));
        const z = this.pick(zs.filter(x => x[1] === best))[0];
        const gone = ZONES[z].nodes.filter(n => this.tile(n)?.lv === 1);
        for (const n of gone) delete this.st.tiles[n];
        return { zone: z, nodes: gone };
      }
      case "festival": {
        const cnt = (z) => ZONES[z].nodes.filter(n => this.tile(n)?.o === team).length;
        const z = Object.keys(ZONES).sort((a, b) => cnt(b) - cnt(a) || this.rng() - 0.5)[0];
        this.st.fest = { zone: z, until: this.g.round + 1 };
        return { zone: z, until: this.st.fest.until };
      }
      case "robin": {
        let got = 0; const from = [];
        for (const t of others) if (this.st.coins[t] > this.st.coins[team]) { const v = this.transfer(t, team, 2); if (v) { got += v; from.push(t); } }
        return { amount: got, from };
      }
    }
    return {};
  }

  // ---------------- 확장전 훅 (영토전에선 그대로 통과) ----------------
  needAbility() { return false; }
  autoAbilities() {}
  onPick() {}
  adjustThrow(me, t) { return t; }
  sealed() { return false; }
  bonus(pc, r, me, group, n, notes) { return { n, notes }; }
  pathFlags() { return {}; }
  filterPaths(pc, fp) { return fp; }
  hinder() {}
  onEnterFromHome() {}
  captureImmune() { return null; }
  useAug() { return { ok: false, error: "NO_AUG" }; }
  aiAug() { return null; }
  snapshot() { return clone(this.st); }
  restore(s) { this.st = s; }

  // ---------------- AI ----------------
  scoreMove(m, pc, team) {
    const to = m.to; if (to === DONE || to === HOME) return 0;
    if (to === BANK) return 4;
    if (this.isKey(to)) return 7;
    if (!this.ownable(to)) return 0;
    const t = this.tile(to), g = this.g;
    let s = 0;
    const victims = g.pieces.filter(o => o.team !== team && o.pos === to && !(o.guard > 0) && !(o.shield > 0));
    if (t && t.o !== team) {
      if (victims.length) s += t.lv < 4 ? 8 + LAND.points[t.lv] * 4 * (this.isGold(to) ? 2 : 1) : 4;
      else if (this.st.pass[team] > 0) s += 2;
      else s -= this.tollAt(to) * 2.5 + (this.st.coins[team] < this.tollAt(to) ? (this.st.hard ? 30 : 10) : 0);
    } else if (!t) s += this.isGold(to) ? 14 : 8;
    else if (t.lv < 4 && this.st.coins[team] >= LAND.upCost[t.lv + 1]) s += 5 + t.lv * 3 + (this.festOn(to) ? 3 : 0);
    else s += 1;
    const grp = g.groupOf(pc).filter(p => !p.clone).length;
    if (grp > 1) { let k = 0; for (let i = m.steps.length - 2; i >= 0 && k < grp - 1; i--) if (this.ownable(m.steps[i]) && !this.tile(m.steps[i])) { k++; s += 4; } }
    return s;
  }

  // ---------------- 공개 상태 ----------------
  publicState() {
    const mono = {}; for (const [k, z] of Object.entries(ZONES)) { const o = this.zoneOwner(z.nodes[0]); if (o !== null) mono[k] = o; }
    const s = this.st;
    return {
      limit: this.limit, tiles: s.tiles, coins: s.coins, mono, keys: s.keys, hard: s.hard, out: s.out, pass: s.pass,
      sale: this.saleOn() ? s.sale : 0, fest: s.fest && this.g.round <= s.fest.until ? s.fest : null, festNext: s.festNext && s.festNext.at <= this.limit ? s.festNext : null,
      offer: s.offer, cards: s.cards,
      scores: this.g.teams.map(t => this.scoreOf(t.id)), points: this.g.teams.map(t => this.pointsOf(t.id)),
      tolls: Object.fromEntries(Object.keys(s.tiles).map(n => [n, this.tollAt(+n)])),
      buy: Object.fromEntries(Object.keys(s.tiles).map(n => [n, this.buyPrice(+n)])),
      endBy: s.endBy,
    };
  }
}
