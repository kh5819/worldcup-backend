// 게임천국 성장 시스템 계산 (2026-12-14) — 서버(worldcup-backend/src/gz-core.js)와 화면(js/common/gz-core.js)이 똑같은 파일을 씀. 한쪽만 고치지 말 것
// 보상은 꾸미기(칭호·테두리)뿐. 점수·능력·확률에는 아무 영향 없음. 이긴 사람에게 더 주지 않음
export const GAMES = ["iq", "iq2", "clinic", "clinic2", "know", "lingo", "sense", "feel", "nunchi", "bungeo", "zombie", "fear", "fortune", "chatrace", "chatmon", "island", "chatstock", "duowars", "2048", "brick", "sky", "fish", "jelly", "slot", "survival", "rift", "trap", "gun", "baseball", "flick", "territory", "blockroyale", "dodge", "merge", "blockblast", "apple", "golf", "bomb", "wordchain", "omok", "othello", "chess", "yut", "yacht", "onecard", "cardgame", "suspect", "draw", "oxgame", "raising", "farm", "lifegame", "lifebc", "mafia", "dodogo"];
/** 주소 → 게임 이름 (멀티·방송용 화면도 같은 게임으로) */
export function gameOf(path) { const g = String(path || "").replace(/^\//, "").replace(/\.html$/, "").replace(/-(multi|streamer)$/, ""); return GAMES.includes(g) ? g : null; }
/** 판 끝이 없는 게임은 5분을 한 판으로 침 */
export const TICK = { farm: 300, raising: 300 };
export const minSec = (g) => TICK[g] || 25;
export const DAY_MAX = 600, MISSION_XP = 50, WEEK_XP = 200, MAX_LV = 100, GUEST_LV = 10, STAMPS = [1, 10, 30];
export const need = (lv) => 100 + 20 * lv;
export const totalFor = (lv) => { let s = 0; for (let i = 1; i < lv; i++) s += need(i); return s; };
export function levelOf(xp) { let lv = 1, r = Math.max(0, Math.floor(Number(xp) || 0)); while (lv < MAX_LV && r >= need(lv)) { r -= need(lv); lv++; } return { lv, cur: lv >= MAX_LV ? 0 : r, need: lv >= MAX_LV ? 0 : need(lv) }; }
export const kstDay = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
export const weekStart = (day) => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
export const stampOf = (n) => (n >= 30 ? 3 : n >= 10 ? 2 : n >= 1 ? 1 : 0);

// ---------- 오늘의 미션 3개 (날짜마다 모두 같음) · 이번 주 미션 1개 ----------
export const MISSIONS = {
  p2: { n: 2, ko: "아무 게임 2판", ja: "どのゲームでも2回", en: "Play 2 rounds" }, p3: { n: 3, ko: "아무 게임 3판", ja: "どのゲームでも3回", en: "Play 3 rounds" }, p4: { n: 4, ko: "아무 게임 4판", ja: "どのゲームでも4回", en: "Play 4 rounds" },
  d2: { n: 2, ko: "서로 다른 게임 2개", ja: "ちがうゲームを2つ", en: "Play 2 different games" }, n1: { n: 1, ko: "안 해 본 게임 1판", ja: "初めてのゲームを1回", en: "Try a new game" }, d3: { n: 3, ko: "서로 다른 게임 3개", ja: "ちがうゲームを3つ", en: "Play 3 different games" },
  t10: { n: 10, ko: "모두 합쳐 10분 놀기", ja: "合わせて10分遊ぶ", en: "Play 10 minutes in total" }, f1: { n: 1, ko: "친구와 같이 1판", ja: "友だちと1回", en: "Play a round with friends" }, t15: { n: 15, ko: "모두 합쳐 15분 놀기", ja: "合わせて15分遊ぶ", en: "Play 15 minutes in total" },
};
const SLOT = [["p2", "p3", "p4"], ["d2", "n1", "d3"], ["t10", "f1", "t15"]];
export const WEEK = { n: 15, ko: "이번 주 15판", ja: "今週15回", en: "15 rounds this week" };
const dayNo = (day) => Math.floor(Date.parse(day + "T00:00:00Z") / 864e5);
export const todays = (day) => { const n = dayNo(day); return [SLOT[0][n % 3], SLOT[1][(n + (n / 3 | 0)) % 3], SLOT[2][(n * 2 + (n / 9 | 0)) % 3]]; };
export const newDay = () => ({ xp: 0, g: {}, sec: 0, f: 0, nw: 0, m: {}, w: 0 });
export const dayPlays = (d) => Object.values(d?.g || {}).reduce((a, b) => a + b, 0);
export function progress(id, d) { const k = id[0], v = k === "p" ? dayPlays(d) : k === "d" ? Object.keys(d.g).length : k === "n" ? d.nw : k === "t" ? Math.floor(d.sec / 60) : d.f; return Math.min(MISSIONS[id].n, v); }

/** 한 판을 더함. me = { xp, plays }, d = 오늘, weekBefore = 이번 주 다른 날 판 수, weekDone = 이번 주 미션을 이미 받았는지. 새 값과 받은 내역을 돌려줌 */
export function addRound(me, d0, day, game, sec, { friend = false, weekBefore = 0, weekDone = false } = {}) {
  const d = { ...newDay(), ...d0, g: { ...(d0?.g || {}) }, m: { ...(d0?.m || {}) } }, plays = { ...me.plays }, got = [];
  const isNew = !plays[game], had = Object.keys(plays).length, s = Math.max(0, Math.min(3600, Math.floor(sec)));
  let x = Math.min(60, 20 + 5 * Math.floor(s / 60)); if (!dayPlays(d)) x += 50; if (isNew) x += 100;
  x = Math.max(0, Math.min(x, DAY_MAX - d.xp)); d.xp += x; got.push({ k: "round", x });
  const s0 = stampOf(plays[game] || 0); plays[game] = (plays[game] || 0) + 1; d.g[game] = (d.g[game] || 0) + 1; d.sec += s; if (friend) d.f++;
  if (isNew || had >= GAMES.length) d.nw++; // 전부(55개, 12-15 인생 방송국·마피아·도망도망 되살림) 해 본 사람은 아무 게임이나 인정
  for (const id of todays(day)) if (!d.m[id] && progress(id, d) >= MISSIONS[id].n) { d.m[id] = 1; x += MISSION_XP; got.push({ k: "mission", id, x: MISSION_XP }); }
  if (!weekDone && weekBefore + dayPlays(d) >= WEEK.n) { d.w = 1; x += WEEK_XP; got.push({ k: "week", x: WEEK_XP }); }
  const a = levelOf(me.xp).lv, xp = me.xp + x, b = levelOf(xp).lv, st = stampOf(plays[game]);
  return { me: { ...me, xp, plays }, d, got, x, up: b > a ? b : 0, stamp: st > s0 ? st : 0 };
}

// ---------- 꾸미기 ----------
const cnt = (p, n) => Object.values(p || {}).filter((v) => v >= n).length;
export const FRAMES = [[1, "f0", "기본", "基本", "Basic"], [5, "f1", "새싹", "若葉", "Sprout"], [10, "f2", "물결", "波", "Wave"], [20, "f3", "노을", "夕焼け", "Sunset"], [35, "f4", "은하", "銀河", "Galaxy"], [50, "f5", "황금", "黄金", "Golden"], [100, "f6", "무지개", "虹", "Rainbow"]].map(([lv, id, ko, ja, en]) => ({ id, lv, ko, ja, en }));
export const TITLES = [
  { id: "t0", ko: "놀러 온 손님", ja: "遊びに来たお客さん", en: "Visitor", lv: 1 }, { id: "t1", ko: "동네 단골", ja: "ご近所の常連", en: "Regular", lv: 5 }, { id: "t2", ko: "오락실 터줏대감", ja: "ゲーセンの主", en: "Arcade Veteran", lv: 20 }, { id: "t3", ko: "게임천국 주민", ja: "ゲーム天国の住民", en: "Arcade Resident", lv: 50 }, { id: "t4", ko: "게임천국의 전설", ja: "ゲーム天国の伝説", en: "Arcade Legend", lv: 100 },
  { id: "d1", ko: "구경 좋아하는 사람", ja: "寄り道好き", en: "Explorer", kind: 10 }, { id: "d2", ko: "절반은 해 봤어요", ja: "半分制覇", en: "Halfway There", kind: 26 }, { id: "d3", ko: "전부 해 본 사람", ja: "全制覇", en: "Played Them All", kind: GAMES.length }, { id: "g1", ko: "한 우물", ja: "一筋", en: "Devoted", gold: 1 }, { id: "g2", ko: "금도장 수집가", ja: "金スタンプ収集家", en: "Gold Collector", gold: 10 },
];
export const canUse = (it, me) => (it.lv ? levelOf(me.xp).lv >= it.lv : it.kind ? cnt(me.plays, 1) >= it.kind : cnt(me.plays, 30) >= it.gold);
export function unlockedOf(me) { return [...FRAMES, ...TITLES].filter((i) => canUse(i, me)).map((i) => i.id); }
export function cleanEquip(e, me) { const u = unlockedOf(me); return { f: FRAMES.some((x) => x.id === e?.f) && u.includes(e.f) ? e.f : "f0", t: TITLES.some((x) => x.id === e?.t) && u.includes(e.t) ? e.t : "t0" }; }
/** 손님 기록을 회원에게 한 번 옮길 때: 레벨 10까지, 게임마다 9판(동도장)까지 */
export function mergeGuest(me, g) { const plays = { ...me.plays }; for (const id of GAMES) { const n = Math.min(9, Math.max(0, Math.floor(Number(g?.plays?.[id]) || 0))); if (n) plays[id] = Math.max(plays[id] || 0, n); } return { ...me, plays, xp: me.xp + Math.min(totalFor(GUEST_LV), Math.max(0, Math.floor(Number(g?.xp) || 0))) }; }
