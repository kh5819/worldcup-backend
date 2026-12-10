// =========================
// 채팅 경주 — 게임 규칙 (화면 없이 동작, 시험 가능) 2026-12-09
// · 시청자 "!참가" → 닉네임 단 말이 출발선에. 경주 중 "!달려" = 잠깐 빨라짐, "!부스터"·"!바나나" = 한 판에 한 번
// · 스트리머는 진행자: 번개·역주행·구덩이 같은 사건을 터뜨림 (자동 사건도 가능)
// · 이 파일은 서버(src/cr-core.js)와 같은 파일 — 고치면 반드시 복사. 서버가 같은 씨앗·기록으로 다시 돌려 랭킹 확인
// =========================
export const DT = 1 / 30; // 한 칸 시간 (고정)
export const CR = {
  TRACK: 1000,          // 결승선까지 거리
  maxHorses: 500,       // 한 판 최대 말 수
  runGap: 0.9,          // 같은 말 !달려 간격 (초) — 서버도 시청자 채팅을 1초에 한 번만 보냄
  soloGap: 0.22,        // 혼자 하기: 키 연타 간격
  dash: 0.9, dashMax: 1.6, dashMul: 1.45,
  boost: 2.5, boostMul: 2.1,
  stunBanana: 1.4, stunBolt: 1.6, stunPit: 1.2,
  raceMax: 150,         // 경주 최대 시간 (초)
  afterWin: 12,         // 1등 들어오고 이만큼 지나면 끝
  count: 3,             // 출발 카운트다운
  lobbyMax: 600,        // 참가 받는 최대 시간 (초)
};
// 시청자 명령 (한국어·일본어·영어 + 줄임말)
const CMD_ALIAS = {
  join: ["참가", "참여", "ㅊㄱ", "join", "参加", "さんか", "サンカ"],
  run: ["달려", "ㄷㄹ", "달", "run", "go", "走れ", "はしれ", "ハシレ", "走"],
  boost: ["부스터", "부스트", "ㅂㅅㅌ", "boost", "ブースト", "ぶーすと"],
  banana: ["바나나", "ㅂㄴㄴ", "banana", "バナナ", "ばなな"],
  // 12-10 ⌨️ 빨리 치기 단어 (화면에 뜬 단어만 정답 — 어느 언어로 쳐도 같은 단어)
  q0: ["당근", "にんじん", "ニンジン", "人参", "carrot"],
  q1: ["히힝", "ひひーん", "ヒヒーン", "neigh"],
  q2: ["우승", "ゆうしょう", "優勝", "win"],
  q3: ["질주", "しっそう", "疾走", "dash"],
  q4: ["파이팅", "ふぁいと", "ファイト", "fight"],
  q5: ["골인", "ごーる", "ゴール", "goal"],
};
/** 빨리 치기 단어: [한국어, 일본어, 영어] */
export const QWORDS = [["당근", "にんじん", "carrot"], ["히힝", "ヒヒーン", "neigh"], ["우승", "優勝", "win"], ["질주", "疾走", "dash"], ["파이팅", "ファイト", "fight"], ["골인", "ゴール", "goal"]];
const CMD_MAP = new Map(); for (const k in CMD_ALIAS) for (const w of CMD_ALIAS[k]) CMD_MAP.set(w.toLowerCase(), k);
export const CMDS = Object.keys(CMD_ALIAS);
/** "!달려" → "run" (아니면 null) */
export function parseCmd(raw) {
  if (typeof raw !== "string" || raw.length > 40 || !/^\s*[!！]/.test(raw)) return null;
  const w = raw.replace(/^\s*[!！]+/, "").normalize("NFKC").trim().split(/\s+/)[0].toLowerCase();
  return CMD_MAP.get(w) || null;
}
// 스트리머 사건 (진행자 버튼 1~8)
export const EVENTS = [
  { id: "bolt", ico: "⚡", name: "번개", desc: "1~3등이 맞아서 잠깐 멈춰요", cd: 10 },
  { id: "reverse", ico: "⏪", name: "역주행 구간", desc: "5초 동안 !달려 치면 뒤로 가요", cd: 14, dur: 5 },
  { id: "pit", ico: "🕳️", name: "구덩이", desc: "아무나 셋 중 하나가 빠져요", cd: 10 },
  { id: "bananas", ico: "🍌", name: "바나나 비", desc: "선두 앞에 바나나가 쏟아져요", cd: 12 },
  { id: "rocket", ico: "🚀", name: "꼴찌 로켓", desc: "뒤쪽 1/4이 3초 동안 날아가요", cd: 12, dur: 3 },
  { id: "slow", ico: "🐢", name: "슬로모션", desc: "3초 동안 모두 느려져요", cd: 12, dur: 3 },
  { id: "swap", ico: "🌪️", name: "회오리", desc: "아무나 열 쌍의 자리가 바뀌어요", cd: 14 },
  { id: "fever", ico: "🔥", name: "질주 타임", desc: "4초 동안 !달려 효과 두 배", cd: 14, dur: 4 },
  // 12-10 재미 사건 5종 (버튼 9·0·Q·W·E)
  { id: "quick", ico: "⌨️", name: "빨리 치기", desc: "화면에 뜬 단어를 먼저 친 20명이 부스터!", cd: 16, dur: 6, solo: false },
  { id: "carrot", ico: "🥕", name: "황금 당근", desc: "트랙에 황금 당근! 먼저 먹은 말이 4초 동안 날아가요", cd: 14 },
  { id: "bull", ico: "🐂", name: "성난 황소", desc: "황소가 거꾸로 달려와 부딪힌 말을 뒤로 날려요", cd: 16, dur: 6 },
  { id: "dragon", ico: "🐉", name: "드래곤", desc: "드래곤이 1등을 낚아채 꼴찌 근처에 떨어뜨려요", cd: 20 },
  { id: "shortcut", ico: "🌉", name: "지름길", desc: "4초 동안 열린 문을 지나는 말은 100m 앞으로 순간이동", cd: 16, dur: 4 },
];
export const QUICK = { n: 20, botWait: 1.5 }; // 빨리 치기: 선착순 인원, 봇은 이만큼 늦게 시작
export const BULL = { spd: 50, knock: 50, band: 0.17 }; // 황소: 거꾸로 달리는 속도, 밀려나는 거리
export const GATE = { jump: 100 };
// 12-10 트랙 날씨: 속도·미끄러짐이 달라짐
export const TRACKS = {
  sun: { ico: "☀️", name: "맑은 날", desc: "기본 트랙", spd: 1 },
  mud: { ico: "🌧️", name: "진흙탕", desc: "느려지고 가끔 진흙에 발이 빠져요 · 바나나 더 오래", spd: 0.9, stuck: 0.05, banana: 1.3 },
  snow: { ico: "❄️", name: "눈밭", desc: "!달려 치다가 가끔 미끄러져요", spd: 0.95, runSlip: 0.06 },
  night: { ico: "🌙", name: "밤 경주", desc: "뒤쪽 절반이 조금 빨라져 역전이 잘 나요", spd: 1, comeback: 1.1 },
};
export const TRACK_IDS = Object.keys(TRACKS);
export const EV = Object.fromEntries(EVENTS.map(e => [e.id, e]));
export const EV_GAP = 2; // 사건끼리 최소 간격 (초)

export function seededRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const BOT_NAMES = ("번개발굽 바람돌이 당근러버 질풍마 느림보 천둥이 구름빵 해피런 돌진왕 꼬마말 은빛갈기 흑마왕 별똥별 초코말 우유말 모찌 콩떡 밤톨이 " +
  "호두 땅콩 감자칩 붕어빵 호떡 왕눈이 깡총이 뚜벅이 날쌘돌이 털보 갈기왕 바니 라떼 쿠키 젤리 망고 키위 레몬 자몽 포도알 " +
  "질주본능 막판스퍼트 역전의명수 출발천재 결승선 꼴찌탈출 슬로우스타터 바나나장인 부스터중독 달려라하니 말랑이 뭉치 보리 콩이 두부").split(" ");
export const MODES = ["solo", "streamer"];

export class RaceGame {
  /** opts: { mode, bots(봇 수), carry:[{id,nick}], autoEv, solo:{nick} } */
  constructor({ seed = 1, mode = "solo", bots = 0, carry = [], autoEv = false, nick = "나", track = "sun" } = {}) {
    this.track = TRACKS[track] ? track : "sun"; this.tk = TRACKS[this.track];
    this.seed = seed >>> 0 || 1; this.rng = seededRng(this.seed); this.mode = MODES.includes(mode) ? mode : "solo";
    this.botN = Math.max(0, Math.min(200, bots | 0)); this.autoEv = !!autoEv || this.mode === "solo";
    this.phase = "lobby"; this.frame = 0; this.t = 0; this.raceT = 0; this.countT = 0;
    this.horses = []; this.byId = new Map(); this.bananas = []; this.events = []; // 화면 연출용 사건 알림 큐
    this.fx = { reverse: 0, rocket: 0, slow: 0, fever: 0, quick: 0, bull: 0, shortcut: 0 };
    this.quick = null; this.quickN = 0; this.carrots = []; this.bull = null; this.gate = null; this.evCd = {}; this.evLast = -99; this.autoNext = 9;
    this.finN = 0; this.firstFinT = 0; this.log = []; this.over = false; this.condT = 0; this.lastEv = null;
    if (this.mode === "solo") this._add("me", String(nick || "나").slice(0, 14), false, true);
    for (const c of Array.isArray(carry) ? carry.slice(0, CR.maxHorses) : []) if (c && typeof c.id === "string" && !this.byId.has(c.id)) this._add(c.id, String(c.nick || "시청자").slice(0, 14), false);
  }
  _add(id, nick, bot, me = false) {
    const i = this.horses.length;
    const h = { i, id, nick, bot, me, x: 0, px: 0, y: (i * 0.6180339887 + 0.13) % 1, base: 15.8 + this.rng() * 3.4, cond: 1, dash: 0, boost: 0, stun: 0, slip: 0, rocket: 0, gold: 0,
      usedBoost: false, usedBanana: false, lastRun: -99, runs: 0, fin: 0, place: 0, hue: hashStr(id) % 360, act: 0, actK: "" , ai: bot ? { p: 0.25 + this.rng() * 0.6, bAt: 8 + this.rng() * 40, nAt: 5 + this.rng() * 50 } : null };
    this.horses.push(h); this.byId.set(id, h); return h;
  }
  get viewers() { return this.horses.filter(h => !h.bot && !h.me).length; }
  // ===== 입력 (모두 기록됨 → 서버가 같은 순서로 다시 돌림) =====
  /** 시청자 채팅 명령 (참가 중이 아니면 대기 때만 자동 참가) */
  chat(id, cmd, nick) {
    if (typeof id !== "string" || !id || !CMDS.includes(cmd) || this.phase === "over") return "bad";
    this.log.push(["c", this.frame, id, cmd, String(nick || "").slice(0, 14)]);
    return this._chat(id, cmd, nick);
  }
  _chat(id, cmd, nick) {
    let h = this.byId.get(id);
    if (!h) {
      if (this.phase !== "lobby") return "late";
      if (this.horses.length >= CR.maxHorses) return "full";
      h = this._add(id, String(nick || "시청자").slice(0, 14) || "시청자", false); h.act = 1.2; h.actK = "join"; return "join";
    }
    if (this.phase !== "race") return cmd === "join" ? "dup" : "wait";
    return this._cmd(h, cmd);
  }
  _cmd(h, cmd) {
    if (h.fin) return "fin";
    if (cmd[0] === "q") { // ⌨️ 빨리 치기: 한 사람 한 번만, 틀리면 끝
      const Q = this.quick; if (!Q || this.fx.quick <= 0) return "noq"; if (Q.done.has(h.i)) return "dup"; Q.done.add(h.i);
      if (cmd !== "q" + Q.w) return "wrong"; if (Q.left <= 0) return "late";
      Q.left--; h.boost = CR.boost; h.act = 1.4; h.actK = "quick"; this._note("quick", h); return "ok";
    }
    if (cmd === "run") {
      const gap = h.me ? CR.soloGap : CR.runGap; if (this.raceT - h.lastRun < gap - 1e-9) return "fast";
      h.lastRun = this.raceT; h.runs++; h.dash = Math.min(CR.dashMax, h.dash + (h.me ? 0.35 : CR.dash)); h.act = 0.5; h.actK = this.fx.reverse > 0 ? "rev" : "run";
      if (this.tk.runSlip && h.stun <= 0 && this.rng() < this.tk.runSlip * (h.me ? 0.3 : 1)) { h.stun = 0.8; h.slip = 0.8; h.dash = 0; this._note("ice", h); }
      return "ok";
    }
    if (cmd === "boost") { if (h.usedBoost) return "used"; h.usedBoost = true; h.boost = CR.boost; h.act = 1.4; h.actK = "boost"; this._note("boost", h); return "ok"; }
    if (cmd === "banana") { if (h.usedBanana) return "used"; h.usedBanana = true; this.bananas.push({ x: Math.max(0, h.x - 4), y: h.y, own: h.i, t: 0 }); h.act = 1.2; h.actK = "banana"; this._note("banana", h); return "ok"; }
    return "dup";
  }
  /** 혼자 하기: 내 말 조작 */
  press(cmd) { if (this.mode !== "solo" || this.phase !== "race" || !CMDS.includes(cmd)) return "bad"; this.log.push(["p", this.frame, cmd]); return this._cmd(this.byId.get("me"), cmd); }
  /** 스트리머: 출발 (대기 → 카운트다운) */
  go() { if (this.phase !== "lobby") return false; this.log.push(["g", this.frame]); return this._go(); }
  _go() {
    if (this.phase !== "lobby") return false;
    // 봇 채우기 (혼자 하기는 정한 수만큼, 스트리머는 사람이 적을 때 최소 인원까지)
    const need = this.mode === "solo" ? this.botN : Math.max(0, Math.min(this.botN, CR.maxHorses) - this.horses.length);
    const used = new Set(this.horses.map(h => h.nick)); let k = 0;
    for (let n = 0; n < need && this.horses.length < CR.maxHorses; n++) {
      let nm = BOT_NAMES[Math.floor(this.rng() * BOT_NAMES.length)]; if (used.has(nm)) nm = nm + (++k); used.add(nm);
      this._add("bot" + n, nm, true);
    }
    if (!this.horses.length) return false;
    this.phase = "count"; this.countT = CR.count; return true;
  }
  /** 스트리머(또는 자동): 사건 터뜨리기 */
  event(id) { if (this.mode !== "streamer" || !this.canEvent(id)) return false; this.log.push(["e", this.frame, id]); return this._event(id); }
  canEvent(id) { const e = EV[id]; return !!e && this.phase === "race" && this.raceT - this.evLast >= EV_GAP && (this.evCd[id] || 0) <= 0; }
  _event(id) {
    if (!this.canEvent(id)) return false;
    const e = EV[id], live = this.horses.filter(h => !h.fin);
    this.evCd[id] = e.cd; this.evLast = this.raceT; this.lastEv = { id, t: this.raceT };
    const hit = [], ex = {};
    if (id === "bolt") { for (const h of this._order().filter(h => !h.fin).slice(0, 3)) { h.stun = Math.max(h.stun, CR.stunBolt); h.slip = 0; hit.push(h.i); } }
    else if (id === "pit") { for (const h of live) if (this.rng() < 1 / 3) { h.stun = Math.max(h.stun, CR.stunPit); hit.push(h.i); } }
    else if (id === "bananas") { const lead = this._order().find(h => !h.fin); const lx = lead ? lead.x : 0; const n = Math.min(40, 6 + Math.ceil(live.length / 8)); for (let k = 0; k < n; k++) this.bananas.push({ x: Math.min(CR.TRACK - 5, lx + 15 + this.rng() * 190), y: this.rng(), own: -1, t: 0 }); }
    else if (id === "rocket") { const o = this._order().filter(h => !h.fin); for (const h of o.slice(Math.floor(o.length * 0.75))) { h.rocket = e.dur; hit.push(h.i); } }
    else if (id === "swap") { const n = Math.min(10, Math.floor(live.length / 2)); for (let k = 0; k < n; k++) { const a = live[Math.floor(this.rng() * live.length)], b = live[Math.floor(this.rng() * live.length)]; if (a === b) continue; const t = a.x; a.x = b.x; b.x = t; a.px = a.x; b.px = b.x; hit.push(a.i, b.i); } }
    else if (id === "quick") { this.quick = { w: Math.floor(this.rng() * QWORDS.length), left: QUICK.n, done: new Set(), n: ++this.quickN }; ex.w = this.quick.w; }
    else if (id === "carrot") {
      const o = this._order().filter(h => !h.fin); if (!o.length) return false;
      const tg = o[Math.min(o.length - 1, Math.floor(o.length * (0.25 + this.rng() * 0.45)))], band = Math.min(0.5, Math.max(0.1, 1.2 / o.length));
      // 그 줄 근처 맨 앞 말보다 30~60m 앞에 → 바로 먹히지 않고 몇 초 동안 경쟁
      let front = tg.x; for (const h of o) if (Math.abs(h.y - tg.y) <= band && h.x > front) front = h.x;
      const c = { x: Math.min(CR.TRACK - 40, front + 30 + this.rng() * 30), y: tg.y, band, t: 0 };
      this.carrots.push(c); ex.x = c.x; ex.y = c.y;
    }
    else if (id === "bull") { const lead = this._order().find(h => !h.fin); const y0 = 0.15 + this.rng() * 0.7; this.bull = { x: Math.min(CR.TRACK, (lead ? lead.x : 0) + 40), y: y0, y0, ph: this.rng() * 6, hit: new Set() }; ex.x = this.bull.x; ex.y = y0; }
    else if (id === "dragon") {
      const o = this._order().filter(h => !h.fin); if (!o.length) return false; const L = o[0], last = o[o.length - 1];
      const to = o.length > 1 ? Math.min(L.x, Math.max(0, last.x + 10 + this.rng() * 20)) : Math.max(0, L.x - 200);
      ex.from = L.x; ex.to = to; L.x = L.px = to; L.stun = Math.max(L.stun, 1.2); L.dash = 0; L.boost = 0; L.rocket = 0; L.gold = 0; hit.push(L.i);
    }
    else if (id === "shortcut") {
      const xs = live.map(h => h.x).sort((a, b) => a - b), mid = xs.length ? xs[Math.floor(xs.length / 2)] : 0;
      this.gate = { x: Math.max(80, Math.min(CR.TRACK - 160, mid + 25)), hit: new Set() }; ex.x = this.gate.x;
    }
    if (e.dur) this.fx[id] = e.dur;
    this.events.push({ k: "ev", id, t: this.raceT, hit, ...ex });
    return true;
  }
  _note(k, h) { if (this.events.length < 400) this.events.push({ k, i: h.i, t: this.raceT }); }
  _order() { return [...this.horses].sort((a, b) => (a.fin && b.fin ? a.place - b.place : a.fin ? -1 : b.fin ? 1 : b.x - a.x || a.i - b.i)); }
  /** 지금 순위 (1등부터) */
  order() { return this._order(); }
  // ===== 한 칸 진행 =====
  step() {
    if (this.over) return;
    const dt = DT; this.frame++; this.t += dt;
    if (this.phase === "lobby") { if (this.t >= CR.lobbyMax) this._go(); return; }
    if (this.phase === "count") { this.countT -= dt; if (this.countT <= 0) { this.phase = "race"; this.raceT = 0; } return; }
    if (this.phase !== "race") return;
    this.raceT += dt;
    for (const k in this.fx) if (this.fx[k] > 0) this.fx[k] = Math.max(0, this.fx[k] - dt);
    if (this.fx.quick <= 0) this.quick = null; if (this.fx.shortcut <= 0) this.gate = null;
    // 🐂 황소: 결승 쪽에서 거꾸로 달려오며 지그재그, 부딪힌 말은 뒤로 밀리고 잠깐 멈춤
    if (this.bull) {
      const B = this.bull; B.x -= BULL.spd * dt; B.y = Math.max(0.02, Math.min(0.98, B.y0 + Math.sin(this.raceT * 1.3 + B.ph) * 0.28));
      if (this.fx.bull <= 0 || B.x < -10) this.bull = null;
      else for (const h of this.horses) { if (h.fin || B.hit.has(h.i) || Math.abs(h.y - B.y) > BULL.band || Math.abs(h.x - B.x) > 8) continue; B.hit.add(h.i); h.x = h.px = Math.max(0, h.x - BULL.knock); h.stun = Math.max(h.stun, 1); h.slip = 1; h.dash = 0; this._note("bull", h); }
    }
    for (const k in this.evCd) if (this.evCd[k] > 0) this.evCd[k] = Math.max(0, this.evCd[k] - dt);
    // 자동 사건 (혼자 하기 또는 스트리머가 켰을 때) — 스트리머가 최근에 터뜨렸으면 미룸
    if (this.autoEv && this.raceT >= this.autoNext) {
      if (this.raceT - this.evLast < 8) this.autoNext = this.evLast + 8 + this.rng() * 3;
      else { const ok = EVENTS.filter(e => this.canEvent(e.id) && (this.mode !== "solo" || e.solo !== false)); if (ok.length) { const e = ok[Math.floor(this.rng() * ok.length)]; this._event(e.id); } this.autoNext = this.raceT + 9 + this.rng() * 5; }
    }
    // 컨디션 (2초마다 조금씩 바뀜 — 운도 실력)
    this.condT -= dt; const reroll = this.condT <= 0; if (reroll) this.condT = 2;
    const slow = this.fx.slow > 0 ? 0.4 : 1, rev = this.fx.reverse > 0, fever = this.fx.fever > 0, tk = this.tk;
    let midX = 0; if (tk.comeback) { const live = this.horses.filter(h => !h.fin); if (live.length > 1) { let mn = Infinity, mx = -Infinity; for (const h of live) { if (h.x < mn) mn = h.x; if (h.x > mx) mx = h.x; } midX = (mn + mx) / 2; } }
    for (const h of this.horses) {
      if (reroll) h.cond = 0.86 + this.rng() * 0.28;
      if (h.act > 0) h.act -= dt;
      if (h.fin) { h.px = h.x; if (h.x < CR.TRACK + 26) h.x += 18 * dt; continue; }
      // 봇: 확률로 달려·부스터·바나나
      if (h.ai) {
        if (this.rng() < h.ai.p * dt * 1.1 && !(rev && this.rng() < 0.7)) this._cmd(h, "run");
        if (!h.usedBoost && this.raceT >= h.ai.bAt) this._cmd(h, "boost");
        if (!h.usedBanana && this.raceT >= h.ai.nAt) this._cmd(h, "banana");
        if (this.quick && !this.quick.done.has(h.i) && EV.quick.dur - this.fx.quick > QUICK.botWait && this.rng() < h.ai.p * dt * 0.3) this._cmd(h, "q" + this.quick.w);
      }
      h.px = h.x;
      if (h.stun > 0) { h.stun -= dt; if (h.slip > 0) h.slip -= dt; if (h.mud > 0) h.mud -= dt; continue; }
      if (tk.stuck && reroll && this.rng() < tk.stuck * 2) { h.stun = 0.7; h.mud = 0.7; continue; }
      let v = h.base * h.cond * tk.spd; if (tk.comeback && h.x < midX) v *= tk.comeback;
      if (h.dash > 0) { h.dash -= dt; v *= rev ? -0.55 : fever ? 1 + (CR.dashMul - 1) * 2 : CR.dashMul; }
      if (h.boost > 0) { h.boost -= dt; v = Math.abs(v) * CR.boostMul; }
      if (h.rocket > 0) { h.rocket -= dt; v = Math.abs(v) * 2; }
      if (h.gold > 0) { h.gold -= dt; v = Math.abs(v) * 2.2; }
      h.x = Math.max(0, h.x + v * slow * dt);
      // 바나나 밟기 (내가 버린 건 안 밟음)
      if (h.x > h.px) for (let b = 0; b < this.bananas.length; b++) {
        const bn = this.bananas[b]; if (bn.own === h.i || bn.x <= h.px || bn.x > h.x) continue;
        h.stun = CR.stunBanana * (tk.banana || 1); h.slip = h.stun; h.x = bn.x; this.bananas.splice(b, 1); this._note("slip", h); break;
      }
      // 🥕 황금 당근: 같은 줄 근처에서 먼저 지나간 말이 먹음
      if (h.x > h.px) for (let c = 0; c < this.carrots.length; c++) {
        const cr = this.carrots[c]; if (cr.x <= h.px || cr.x > h.x || Math.abs(h.y - cr.y) > cr.band) continue;
        h.gold = 4; h.stun = 0; this.carrots.splice(c, 1); this._note("carrot", h); break;
      }
      // 🌉 지름길: 열린 문을 지나면 앞으로 순간이동 (한 번만)
      if (this.gate && h.x > h.px && h.px < this.gate.x && h.x >= this.gate.x && !this.gate.hit.has(h.i)) { this.gate.hit.add(h.i); h.x = h.px = Math.min(CR.TRACK - 15, h.x + GATE.jump); this._note("warp", h); }
      if (h.x >= CR.TRACK) { h.x = CR.TRACK; h.fin = this.frame; h.place = ++this.finN; if (h.place === 1) { this.firstFinT = this.raceT; this._note("win", h); } else if (h.place <= 3) this._note("podium", h); }
    }
    for (const b of this.bananas) b.t += dt;
    for (const c of this.carrots) c.t += dt; if (this.carrots.length) this.carrots = this.carrots.filter(c => c.t < 15);
    const all = this.finN >= this.horses.length;
    if (all || (this.finN && this.raceT - this.firstFinT >= CR.afterWin) || this.raceT >= CR.raceMax) this._end();
  }
  _end() {
    if (this.over) return; this.over = true; this.phase = "over";
    const o = this._order(); o.forEach((h, k) => { if (!h.place) h.place = k + 1; });
  }
  /** 결과 (1등부터) — viewer: 시청자만 따로 순위 */
  result() {
    const o = this._order(); let vr = 0;
    return o.map((h, k) => ({ i: h.i, id: h.id, nick: h.nick, bot: h.bot, me: h.me, place: k + 1, fin: !!h.fin, x: Math.round(h.x), runs: h.runs, vplace: !h.bot && !h.me ? ++vr : 0 }));
  }
}

/** 서버용: 기록대로 다시 돌리기. 이상한 기록이면 null */
export function replay({ seed, opts = {}, log = [], endFrame = Infinity, maxFrames = 30 * 60 * 15 }) {
  const g = new RaceGame({ ...opts, seed }); let k = 0;
  const end = Math.min(endFrame, maxFrames);
  while (g.frame < end && !g.over) {
    while (k < log.length && log[k][1] === g.frame) {
      const e = log[k++];
      if (e[0] === "c") g._chat(e[2], e[3], e[4]);
      else if (e[0] === "p") { if (g.mode === "solo" && g.phase === "race") g._cmd(g.byId.get("me"), e[2]); }
      else if (e[0] === "g") g._go();
      else if (e[0] === "e") { if (g.mode === "streamer") g._event(e[2]); }
    }
    if (k < log.length && log[k][1] < g.frame) return null;
    g.step();
  }
  return g;
}
