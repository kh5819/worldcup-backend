// =========================
// 에이징 커브 진단소 2탄 — 공용 핵심 (브라우저·서버 동일 파일)
// 문제 생성(시드) · 채점(입력 기록 재생) · 부정 탐지 · 능력치 · 피지컬 나이 · 진단문
// 서버 사본: worldcup-backend/src/clinic2-core.js (scripts/test-clinic2.mjs가 같은지 검사)
// 외부 import 금지 — 이 파일 하나로 돌아가야 서버에서도 그대로 씀
// =========================

export const CORE_VERSION = 6;   // 2탄 1: 병맛 검사 13종 · 2: 홀인 금지 = 홀을 움직여 공 피하기 · 3: 한 가닥 입혼 = 도는 머리에 꽂기, 코털·치킨무·대나무 어렵게, 라면 그릇 4종·출렁 수도 (12-03) · 4: 라면 → 휴지 뽑기 러시 (12-03) · 5: 대나무 썰기 → 대나무 오르기 · 6: 대나무 오르기 어렵게 (가지 촘촘·체력 빨리 줄고·만점 160마디, 12-03)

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
  return f;
}
export function hashSeed(str) {
  let h = 2166136261;
  for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// 꺾은선 보간: pts = [[x,y],...] (x 오름차순 또는 내림차순 모두 가능)
export function curve(x, pts) {
  const p = pts[0][0] <= pts[pts.length - 1][0] ? pts : [...pts].reverse();
  if (x <= p[0][0]) return p[0][1];
  if (x >= p[p.length - 1][0]) return p[p.length - 1][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [x0, y0] = p[i - 1], [x1, y1] = p[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return p[p.length - 1][1];
}
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const std = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const r1 = (v) => Math.round(v * 10) / 10;
// 터치 입력 지연 보정(ms) — 반응 측정 종목에만 적용
export const TOUCH_LAG = 20;

// ---------- 능력치 ----------
export const ABILITIES = {
  reaction: { name: "반응속도", short: "반응" },
  memory: { name: "기억력", short: "기억" },
  dexterity: { name: "손가락 민첩성", short: "손놀림" },
  judgment: { name: "판단력", short: "판단" },
  focus: { name: "집중력", short: "집중" },
  aim: { name: "에임 정확도", short: "에임" },
  rhythm: { name: "리듬감", short: "리듬" },
  evasion: { name: "회피 능력", short: "회피" },
  sense: { name: "감각", short: "감각" },
};
export const ABILITY_IDS = Object.keys(ABILITIES);

// ---------- 검사 13종 (2탄: 병맛 편) ----------
// dur = 실제 검사 최대 길이(ms, 멀티 라운드 마감 계산용) · room = 검사실 배경 · icon = 아틀라스 이름
export const TESTS = {
  spotlight: {
    name: "스포트라이트 장인", sub: "조명 추적", room: "music", icon: "e_star", dur: 21000,
    abil: { aim: 0.5, focus: 0.5 },
    how: ["무대 위 막춤 아저씨에게 조명을 계속 비추세요", "아저씨는 가끔 순간이동합니다 (왜?)", "PC: 마우스 · 모바일: 손가락으로 조명 끌기"],
    unit: "%",
  },
  butter: {
    name: "프라이팬 버터 칠", sub: "기울기 조작", room: "kitchen", icon: "e_drop", dur: 16500,
    abil: { dexterity: 0.5, sense: 0.5 },
    how: ["프라이팬을 기울여 녹는 버터를 굴리세요", "팬을 빈틈없이 칠할수록 고득점, 떨어뜨리면 감점", "PC: 마우스 방향·방향키 · 모바일: 화면을 끌어서 기울이기"],
    unit: "%",
  },
  hair: {
    name: "한 가닥 입혼", sub: "회전 타이밍", room: "ward", icon: "e_heart", dur: 62000,
    abil: { rhythm: 0.5, judgment: 0.5 },
    how: ["빙글빙글 도는 대머리에 머리카락을 한 가닥씩 쏴서 심으세요", "이미 꽂힌 머리카락에 맞으면 그 단계 실패!", "5단계 — 갈수록 빨라지고 방향도 바뀌어요"],
    unit: "가닥",
  },
  chikuwa: {
    name: "치쿠와 구멍 탐색", sub: "좁은 시야 탐색", room: "optic", icon: "e_question", dur: 58000,
    abil: { focus: 0.5, judgment: 0.5 },
    how: ["치쿠와 구멍으로만 세상이 보여요", "콧수염 난 슬라임을 찾아서 터치! (5번)", "엉뚱한 걸 누르면 1초 벌칙"],
    unit: "ms",
  },
  nohole: {
    name: "홀인 금지 골프", sub: "홀 피하기", room: "lobby", icon: "e_circle", dur: 31000,
    abil: { evasion: 0.5, sense: 0.5 },
    how: ["당신은 홀(구멍)입니다. 굴러오는 골프공을 피하세요!", "멈춘 공도 가끔 다시 굴러가요 ('!' 표시 주의)", "PC: 마우스·방향키 · 모바일: 끌어서 이동 · 공 3개 들어가면 끝"],
    unit: "초",
  },
  lever: {
    name: "지하 100층 레버", sub: "순서 기억", room: "xray", icon: "e_idea", dur: 80000,
    abil: { memory: 1 },
    how: ["레버가 내려가는 순서를 기억했다가", "같은 순서로 당기세요 (기회 2번)", "'거꾸로!'가 뜨면 반대 순서로!"],
    unit: "칸",
  },
  burger: {
    name: "버거 탑 쌓기", sub: "낙하 정렬", room: "reception", icon: "chest", dur: 68000,
    abil: { focus: 0.5, rhythm: 0.5 },
    how: ["좌우로 흔들리는 재료를 터치해서 떨어뜨리세요", "삐져나온 부분은 잘려 나가요", "다 잘려 없어지면 끝 — 최대 16층"],
    unit: "층",
  },
  bamboo: {
    name: "무한 대나무 오르기", sub: "좌우 판단", room: "rehab", icon: "sword", dur: 26000,
    abil: { reaction: 0.5, judgment: 0.5 },
    how: ["판다가 끝없는 대나무를 오릅니다 — 왼쪽·오른쪽을 눌러 그쪽으로 한 마디씩!", "가지가 있는 쪽으로 오르면 쿵! (목숨 3개)", "체력이 점점 빨리 줄어요 — 계속 올라야 채워져요 · PC: ← → 또는 A D"],
    unit: "m",
  },
  nosehair: {
    name: "흰 코털 뽑기", sub: "골라 누르기", room: "er", icon: "e_alert", dur: 21000,
    abil: { judgment: 0.5, dexterity: 0.5 },
    how: ["콧구멍에서 삐져나온 흰 코털만 쏙쏙!", "검은 코털을 뽑으면 '아야!' 감점", "20초 동안 최대한 많이"],
    unit: "가닥",
  },
  library: {
    name: "도서관 방귀", sub: "눈치 반응", room: "neuro", icon: "e_dots3", dur: 36000,
    abil: { judgment: 0.5, reaction: 0.5 },
    how: ["사서 선생님이 뒤돌면 바로 터치해서 뿡!", "쳐다보고 있을 때 뀌면 들킵니다", "고개만 까딱하는 '페이크'에 속지 마세요"],
    unit: "ms",
  },
  elevator: {
    name: "엘리베이터 광클", sub: "순서 찾기", room: "lab", icon: "e_exclamation", dur: 68000,
    abil: { focus: 0.5, dexterity: 0.5 },
    how: ["아저씨가 뛰어온다! 문 닫히기 전에", "층 버튼을 1부터 순서대로 누르세요 (3판)", "틀린 버튼은 0.5초 벌칙"],
    unit: "ms",
  },
  tissue: {
    name: "휴지 뽑기 러시", sub: "연타 속도", room: "eye", icon: "spark", dur: 10500,
    abil: { dexterity: 1 },
    how: ["10초 동안 휴지를 최대한 많이 뽑으세요!", "한 상자에 40장 — 다 뽑으면 새 상자로 바뀌는 동안 잠깐 멈춰요", "PC: 스페이스바·클릭 · 모바일: 큰 버튼 두 개를 번갈아"],
    unit: "장",
  },

  radish: {
    name: "치킨무 받기", sub: "받고 피하기", room: "furnace", icon: "potW", dur: 21000,
    abil: { evasion: 0.6, aim: 0.4 },
    how: ["떨어지는 치킨무를 그릇으로 받으세요", "뼈다귀·청양고추는 피하기!", "PC: 마우스·방향키 · 모바일: 끌어서 이동"],
    unit: "개",
  },
};
export const TEST_IDS = Object.keys(TESTS);
export const MODES = {
  full: { name: "정밀검사", tests: ["library", "nosehair", "spotlight", "hair", "lever", "butter", "bamboo", "chikuwa", "nohole", "burger", "elevator", "tissue", "radish"], min: "7~10분" },
  quick: { name: "빠른검사", tests: ["library", "nosehair", "lever", "elevator", "burger"], min: "약 3분" },
};

// =========================================================
// 1) 문제 생성 (같은 시드 = 같은 문제 — 멀티 공정성)
// =========================================================
const rr = (v, d = 1000) => Math.round(v * d) / d;
const GEN = {
  // 막춤 아저씨: 사인파 3개 + 순간이동(오프셋 점프)
  spotlight: (R) => {
    const ax = [], ay = [];
    for (let k = 0; k < 3; k++) {
      ax.push([rr(0.16 / (k + 1.3)), rr(0.0011 * (k + 1) * (0.8 + R() * 0.5), 1e6), rr(R() * 6.28)]);
      ay.push([rr(0.12 / (k + 1.3)), rr(0.0012 * (k + 1) * (0.8 + R() * 0.5), 1e6), rr(R() * 6.28)]);
    }
    const jumps = [];
    let t = 2600 + R.int(0, 800), ox = 0, oy = 0;
    while (t < 19000) {
      let nx, ny, n = 0;
      do { nx = (R() - 0.5) * 0.44; ny = (R() - 0.5) * 0.36; n++; } while (n < 20 && Math.hypot(nx - ox, ny - oy) < 0.2);
      ox = rr(nx); oy = rr(ny); jumps.push([t, ox, oy]);
      t += R.int(2300, 3600);
    }
    return { dur: 20000, tick: 50, r: 0.13, r1: 0.065, ax, ay, jumps };   // 12-03: 조명이 시간 지나며 작아짐(r → r1)
  },

  butter: (R) => ({ dur: 15000, tick: 50, grid: 14, rim: 0.42, acc: 1.6, fric: 0.9, paint0: 0.105, paint1: 0.06, respawn: 700, drift: [rr((R() - 0.5) * 0.3), rr((R() - 0.5) * 0.3)] }),

  // 단계마다: 꽂아야 할 개수 · 회전(구간별 각속도 rad/s, 반복) · 처음부터 꽂혀 있는 털
  hair: (R) => ({
    travel: 130, gap: 0.21, timeout: 11000,
    stages: Array.from({ length: 5 }, (_, i) => {
      const segs = []; let tot = 0, dir = R() < 0.5 ? 1 : -1;
      while (tot < 12000) {
        const d = R.int(900, 2400) - i * 120, base = 1.5 + i * 0.42 + R() * 0.4;
        if (i >= 2 && R() < 0.35 + i * 0.08) dir = -dir;                     // 방향 바꾸기
        const w = dir * base * (i >= 3 && R() < 0.4 ? 1.8 : 1);              // 갑자기 빨라지기
        segs.push([Math.max(500, d), rr(w, 100)]); tot += Math.max(500, d);
      }
      const pre = []; const np = i < 2 ? 0 : i === 2 ? 2 : i === 3 ? 3 : 4;
      while (pre.length < np) { const a = rr(R() * Math.PI * 2); if (pre.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.6)) pre.push(a); }
      return { need: 5 + i, segs, pre };
    }),
  }),

  chikuwa: (R) => {
    const rounds = [];
    for (let i = 0; i < 5; i++) {
      const n = 14 + i * 3, items = [];
      let guard = 0;
      while (items.length < n && guard++ < 4000) {
        const x = 0.07 + R() * 0.86, y = 0.07 + R() * 0.86;
        if (items.every((o) => Math.hypot(o.x - x, o.y - y) > 0.11)) items.push({ x: rr(x), y: rr(y), k: R.int(0, 5) });
      }
      const target = R.int(0, items.length - 1);
      items[target].k = 9;   // 9 = 콧수염 슬라임 (정답)
      rounds.push({ items, target, view: rr(0.14 - i * 0.008) });
    }
    return { timeout: 9000, hitR: 0.06, penalty: 1000, rounds };
  },

  // 골프공: 가장자리에서 굴러 들어와 감속·정지 → 일부는 나중에 다시 굴러감(경고 후). 공 움직임은 미리 정해 둠(서버 재생 = 화면)
  nohole: (R) => {
    const dur = 30000, k = 1.7, B = [];
    const inside = () => [rr(0.1 + R() * 0.8), rr(0.1 + R() * 0.8)];
    let t = 900;
    while (t < dur - 1200) {
      const prog = t / dur, side = R.int(0, 3), a = R();
      const p0 = side === 0 ? [rr(a), -0.04] : side === 1 ? [1.04, rr(a)] : side === 2 ? [rr(a), 1.04] : [-0.04, rr(a)];
      const segs = [{ t: Math.round(t), p: p0, r: inside() }];
      let tt = t + 1800 + R.int(400, 2600);   // 다시 굴러가기: 진행될수록 자주
      while (tt < dur - 800 && R() < 0.35 + prog * 0.4) { const last = segs[segs.length - 1]; segs.push({ t: Math.round(tt), p: last.r, r: inside() }); tt += 1700 + R.int(400, 2400); }
      B.push({ segs });
      t += Math.max(260, 1150 - prog * 950) + R.int(0, 220);
    }
    return { dur, tick: 50, k, hr: 0.052, br: 0.017, speed: 0.6, hp: 3, inv: 800, warn: 900, start: [0.5, 0.5], B };
  },

  lever: (R) => {
    const lens = [3, 4, 5, 5, 6, 7, 8, 9];
    const seqs = lens.map((L, i) => {
      const s = [];
      while (s.length < L) { const t = R.int(0, 5); if (t !== s[s.length - 1]) s.push(t); }
      return { s, rev: i >= 3 && R() < 0.5 ? 1 : 0 };
    });
    return { n: 6, lives: 2, flash: 480, gap: 190, seqs };
  },

  burger: (R) => ({
    first: 900, next: 520, timeout: 3500, tol: 0.012, w0: 0.36,
    layers: Array.from({ length: 16 }, (_, i) => ({ sp: rr(0.35 + i * 0.03 + R() * 0.06), ph: rr(R()), amp: 0.3, k: i === 0 ? 0 : R.int(1, 6) })),
  }),

  // 마디마다 가지: 0 없음 · -1 왼쪽 · 1 오른쪽 (판다는 처음에 왼쪽)
  bamboo: (R) => {
    const br = [0, 0, 0];
    let last = 0, run = 0;
    while (br.length < 400) {
      const k = br.length / 400;
      let b = R() < 0.55 + k * 0.3 ? (R() < 0.5 ? -1 : 1) : 0;   // 6: 가지 더 촘촘
      if (b && b === last) run++; else run = 0;
      if (run >= 4) b = 0;                                  // 같은 쪽 가지가 너무 길게 이어지지 않게
      br.push(b); last = b;
    }
    return { dur: 25000, br, e0: 1, drain0: 0.14, drainK: 0.022, gain: 0.06, lives: 3, stun: 520 };   // 6: 체력 더 빨리 줄고 쿵 멈춤 길게
  },
  bambooOld: (R) => {
    const nodes = [];
    let t = 1800, gap = 820, lastPanda = -9;
    for (let i = 0; i < 30; i++) {
      const panda = i >= 3 && i - lastPanda > 1 && R() < 0.28 ? 1 : 0;
      if (panda) lastPanda = i;
      nodes.push({ t: Math.round(t), p: panda });
      gap = Math.max(330, gap * 0.94);
      t += gap * (0.7 + R() * 0.6);
    }
    return { nodes, win: 140, dur: Math.round(t + 600) };
  },

  nosehair: (R) => {
    const hairs = [], busy = new Array(8).fill(0);
    let t = 700;
    while (t < 19300) {
      const k = t / 20000;
      const life = Math.round(1000 - k * 420 + R.int(-60, 60));
      const free = [];
      for (let s = 0; s < 8; s++) if (busy[s] <= t) free.push(s);
      if (free.length) {
        const slot = R.pick(free);
        hairs.push({ at: Math.round(t), slot, w: R() < 0.55 ? 1 : 0, life });
        busy[slot] = t + life + 120;
      }
      t += 430 - k * 220 + R.int(0, 100);
    }
    return { dur: 20000, hairs };
  },

  library: (R) => {
    const trials = [];
    let t = 1800, noRun = 0;
    for (let i = 0; i < 14; i++) {
      let go = i < 2 ? true : R() > 0.34;
      if (!go && noRun >= 2) go = true;
      noRun = go ? 0 : noRun + 1;
      trials.push({ at: t, go: go ? 1 : 0 });
      t += 1000 + R.int(400, 1300);
    }
    return { win: 1000, back: 1100, trials, dur: t };
  },

  elevator: (R) => {
    const rounds = [[9, 3], [12, 3], [16, 4]].map(([n, cols]) => {
      const nums = Array.from({ length: n }, (_, i) => i + 1);
      for (let i = n - 1; i > 0; i--) { const j = R.int(0, i); [nums[i], nums[j]] = [nums[j], nums[i]]; }
      return { n, cols, nums };
    });
    return { limit: 20000, penalty: 500, rounds };
  },

  tissue: (R) => ({ dur: 10000, box: 40, reload: 650, first: R.int(36, 44) }),
  // 그릇 4종(모양마다 물 차오르는 속도 다름) · 수도꼭지 세기 출렁임(wob, f) · 뗀 뒤에도 조금 더 흐름(lag)
  ramen: (R) => {
    const shapes = ["pot", "cup", "boot", "basin"];
    return {
      timeout: 8000, maxHold: 7000,
      rounds: shapes.map((shape, i) => ({ shape, L: rr(0.42 + R() * 0.38), rate: rr(0.17 + R() * 0.12), lag: R.int(250, 550), wob: rr(0.25 + i * 0.12 + R() * 0.15), f: rr(0.45 + R() * 0.5), ph: rr(R() * 6.28), hide: i >= 2 ? rr(0.32 + R() * 0.1) : 1 })),
    };
  },

  radish: (R) => {
    const items = [];
    let t = 600;
    while (t < 18800) {
      const k = t / 20000;
      const bad = R() < 0.22 + k * 0.3;
      items.push({ t0: Math.round(t), x: rr(0.06 + R() * 0.88), vy: rr(0.42 + k * 0.42 + R() * 0.16), k: bad ? (R() < 0.5 ? 1 : 2) : 0 });
      t += 470 - k * 270 + R.int(0, 110);
    }
    return { dur: 20000, tick: 50, by: 0.86, hw: 0.072, ir: 0.026, maxStep: 0.048, items };
  },
};

export function genSpec(testId, seed) {
  const g = GEN[testId];
  if (!g) throw new Error("UNKNOWN_TEST");
  return { id: testId, seed: seed >>> 0, ...g(rng(hashSeed(testId) ^ (seed >>> 0))) };
}

// ---------- 화면·채점이 함께 쓰는 계산 ----------
// 스포트라이트: t 시점 아저씨 위치 (0~1)
export function spotPos(spec, t) {
  let x = 0.5, y = 0.52;
  for (const [a, f, p] of spec.ax) x += a * Math.sin(t * f + p);
  for (const [a, f, p] of spec.ay) y += a * Math.sin(t * f + p);
  let ox = 0, oy = 0;
  for (const j of spec.jumps) { if (j[0] > t) break; ox = j[1]; oy = j[2]; }
  return [clamp(x + ox, 0.08, 0.92), clamp(y + oy, 0.12, 0.9)];
}
// 조명 반지름: 시간이 지날수록 작아짐 (옛 문제는 r1 없음 = 그대로)
export function spotR(spec, t) { return spec.r1 ? spec.r + (spec.r1 - spec.r) * clamp(t / spec.dur, 0, 1) : spec.r; }
export function spotJudge(spec, p) {
  const n = Math.min(p.length, Math.floor(spec.dur / spec.tick));
  let on = 0, dsum = 0, cnt = 0, lockAt = null;
  const rec = [];
  let ji = 0, waitFrom = null;
  for (let i = 0; i < n; i++) {
    const t = i * spec.tick;
    while (ji < spec.jumps.length && spec.jumps[ji][0] <= t) { waitFrom = spec.jumps[ji][0]; ji++; }
    const e = p[i];
    const x = num(e?.[0]), y = num(e?.[1]);
    if (!Number.isFinite(x) || x < 0) continue;
    cnt++;
    const [dx, dy] = spotPos(spec, t);
    const d = Math.hypot(x - dx, y - dy);
    if (d <= spotR(spec, t)) { on++; dsum += d; if (waitFrom != null) { rec.push(t - waitFrom); waitFrom = null; } }
  }
  void lockAt;
  return { on, n, cnt, dmean: on ? dsum / on : 1, rec };
}

// 버터: 입력 기록(틱마다 기울기)으로 물리 재생
export function butterInit(spec) {
  const g = spec.grid, cells = [];
  let total = 0;
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
    const cx = (i + 0.5) / g, cy = (j + 0.5) / g;
    const inside = Math.hypot(cx - 0.5, cy - 0.5) <= spec.rim - 0.01;
    cells.push(inside ? 0 : -1); if (inside) total++;
  }
  return { x: 0.5, y: 0.5, vx: 0, vy: 0, cells, total, painted: 0, drops: 0, dead: 0, i: 0 };
}
export function butterStep(spec, S, tx, ty) {
  const dt = spec.tick / 1000, t = S.i * spec.tick;
  S.i++;
  if (S.dead > t) return S;
  let ax = Number.isFinite(tx) ? clamp(tx, -1, 1) : 0, ay = Number.isFinite(ty) ? clamp(ty, -1, 1) : 0;
  const m = Math.hypot(ax, ay); if (m > 1) { ax /= m; ay /= m; }
  S.vx = (S.vx + (ax * spec.acc + spec.drift[0] * 0.3) * dt) * spec.fric;
  S.vy = (S.vy + (ay * spec.acc + spec.drift[1] * 0.3) * dt) * spec.fric;
  S.x += S.vx * dt; S.y += S.vy * dt;
  if (Math.hypot(S.x - 0.5, S.y - 0.5) > spec.rim) {   // 팬 밖으로 떨어짐
    S.drops++; S.dead = t + spec.respawn; S.x = 0.5; S.y = 0.5; S.vx = 0; S.vy = 0;
    return S;
  }
  const pr = butterPaintR(spec, t), g = spec.grid;
  const i0 = Math.max(0, Math.floor((S.x - pr) * g)), i1 = Math.min(g - 1, Math.floor((S.x + pr) * g));
  const j0 = Math.max(0, Math.floor((S.y - pr) * g)), j1 = Math.min(g - 1, Math.floor((S.y + pr) * g));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * g + i;
    if (S.cells[k] === 0 && Math.hypot((i + 0.5) / g - S.x, (j + 0.5) / g - S.y) <= pr) { S.cells[k] = 1; S.painted++; }
  }
  return S;
}
export function butterPaintR(spec, t) { return spec.paint0 + (spec.paint1 - spec.paint0) * clamp(t / spec.dur, 0, 1); }

// 한 가닥 입혼: 단계 시작 후 ms일 때 머리 회전각(rad) — 구간별 각속도를 반복
export function hairTheta(stg, ms) {
  let th = 0, t = Math.max(0, ms), k = 0;
  const cyc = stg.segs.reduce((a, g) => a + g[0], 0);
  const full = Math.floor(t / cyc); if (full) { th += full * stg.segs.reduce((a, g) => a + g[0] * g[1] / 1000, 0); t -= full * cyc; }
  while (t > 0 && k < stg.segs.length) { const [d, w] = stg.segs[k]; const u = Math.min(d, t); th += w * u / 1000; t -= u; k++; }
  return th;
}
const angD = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// 쏜 시각들(단계 시작 기준 ms) → 꽂힌 털(머리 기준 각도) · 성공/실패
export function hairStage(spec, i, throws) {
  const stg = spec.stages[i], stuck = [...stg.pre], mine = [];
  let fail = null, prev = -1e9;
  for (const t0 of throws) {
    if (!Number.isFinite(t0) || t0 < 0 || t0 > spec.timeout || t0 < prev + spec.travel) continue;   // 날아가는 중엔 못 쏨
    prev = t0;
    const ht = t0 + spec.travel, a = Math.PI / 2 - hairTheta(stg, ht);                              // 아래쪽(π/2)으로 꽂힘
    if (stuck.some((b) => angD(a, b) < spec.gap)) { fail = { at: ht, a }; break; }
    stuck.push(a); mine.push({ a, at: ht });
    if (mine.length >= stg.need) break;
  }
  return { stuck, mine, n: mine.length, clear: mine.length >= stg.need, fail };
}

// 홀인 금지: 누른 시간 → 힘(0→1→0 삼각파) / 굴러간 거리 = 힘
// 홀인 금지: t 시점 공 위치 (없으면 null) · 움직이는 중인지 · 다시 출발까지 남은 시간(경고 표시용)
export function golfBallPos(spec, b, t) {
  let sg = null;
  for (const g of b.segs) { if (g.t > t) break; sg = g; }
  if (!sg) return null;
  const e = 1 - Math.exp(-spec.k * (t - sg.t) / 1000);
  return [sg.p[0] + (sg.r[0] - sg.p[0]) * e, sg.p[1] + (sg.r[1] - sg.p[1]) * e];
}
export function golfBallMoving(spec, b, t) { let sg = null; for (const g of b.segs) { if (g.t > t) break; sg = g; } return !!sg && t - sg.t < 1800; }
export function golfBallWarn(spec, b, t) { const k = b.segs.findIndex((g) => g.t > t); return k > 0 && b.segs[k].t - t <= spec.warn ? b.segs[k].t - t : 0; }
export function golfInit(spec) { return { x: spec.start[0], y: spec.start[1], hp: spec.hp, hits: 0, inv: 0, dead: false, deadAt: 0, gone: new Set(), last: null, near: 0 }; }
// 틱 하나: 홀 위치 반영 → 공이 홀에 닿으면 홀인(목숨 -1, 잠깐 무적)
export function golfStep(spec, S, i, x, y) {
  const t = i * spec.tick;
  S.last = null;
  if (S.dead) return S;
  S.x = x; S.y = y;
  const thr = spec.hr * 0.85 + spec.br;
  for (let j = 0; j < spec.B.length; j++) {
    if (S.gone.has(j)) continue;
    const p = golfBallPos(spec, spec.B[j], t); if (!p) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < thr) {
      if (t < S.inv) continue;
      S.gone.add(j); S.hits++; S.hp--; S.inv = t + spec.inv; S.last = { hit: j };
      if (S.hp <= 0) { S.dead = true; S.deadAt = t; }
      break;
    } else if (d < thr + 0.03 && golfBallMoving(spec, spec.B[j], t)) S.near++;
  }
  return S;
}

// 버거: 떨어뜨린 시각들(ms, 검사 시작 기준) → 탑 상태
export function burgerSim(spec, drops) {
  let top = { x: 0.5, w: spec.w0 }, at = spec.first, n = 0, perfect = 0, fail = false;
  const layers = [];
  for (let i = 0; i < spec.layers.length; i++) {
    const L = spec.layers[i];
    let d = num(drops[i]);
    if (!Number.isFinite(d)) break;
    if (d < at) d = at;
    if (d > at + spec.timeout) d = at + spec.timeout;
    let x = 0.5 + L.amp * Math.sin(2 * Math.PI * (L.sp * (d - at) / 1000 + L.ph));
    const dx = x - top.x;
    let pf = false;
    if (Math.abs(dx) <= spec.tol) { x = top.x; pf = true; perfect++; }
    const lo = Math.max(x - top.w / 2, top.x - top.w / 2), hi = Math.min(x + top.w / 2, top.x + top.w / 2);
    if (hi - lo <= 0.004) { fail = true; layers.push({ x, w: top.w, fail: true, d }); break; }
    top = { x: (lo + hi) / 2, w: hi - lo };
    layers.push({ x: top.x, w: top.w, cut: x, pf, d });
    n++;
    at = d + spec.next;
  }
  return { n, perfect, fail, top, layers, nextAt: at };
}
export function burgerSwingX(spec, i, ms) { const L = spec.layers[i]; return L ? 0.5 + L.amp * Math.sin(2 * Math.PI * (L.sp * ms / 1000 + L.ph)) : 0.5; }

// 대나무: 터치 시각 → 마디 판정
export function bambooJudge(spec, taps) {
  const res = spec.nodes.map(() => null);   // null | {g: 0~3, dt}
  let extra = 0, panda = 0;
  for (const t of taps) {
    let best = -1, bd = 1e9;
    spec.nodes.forEach((nd, i) => { if (res[i]) return; const d = Math.abs(t - nd.t); if (d < bd) { bd = d; best = i; } });
    if (best < 0 || bd > spec.win) { extra++; continue; }
    const g = bd <= 35 ? 3 : bd <= 75 ? 2 : 1;
    res[best] = { g, dt: Math.round(t - spec.nodes[best].t) };
    if (spec.nodes[best].p) panda++;
  }
  let pts = 0, max = 0, pf = 0, miss = 0;
  spec.nodes.forEach((nd, i) => {
    if (nd.p) return;
    max += 3;
    if (res[i]) { pts += res[i].g; if (res[i].g === 3) pf++; } else miss++;
  });
  return { res, pts, max, pf, miss, extra, panda };
}
// 대나무 오르기: [시각, 방향] 기록 → 높이·부딪힘·끝난 시각 (체력: 시간이 갈수록 빨리 줄고 오르면 참)
export function climbDrain(spec, t) { return spec.drain0 + spec.drainK * t / 1000; }
export function climbEnergy(spec, e, t0, t1) {   // t0→t1 동안 줄어든 체력 (적분)
  const a = t0 / 1000, b = t1 / 1000; return e - (spec.drain0 * (b - a) + spec.drainK * (b * b - a * a) / 2);
}
export function climbReplay(spec, c) {
  let h = 0, side = -1, hits = 0, e = spec.e0, t = 0, stunUntil = -1, out = null;
  const okT = [];
  for (const [ti, sd] of c) {
    if (ti < t) continue;
    const e2 = climbEnergy(spec, e, t, ti);
    if (e2 <= 0) { out = "energy"; t = t + (e / Math.max(0.01, climbDrain(spec, t))) * 1000; e = 0; break; }
    e = e2; t = ti;
    if (ti < stunUntil) continue;
    side = sd;
    if (spec.br[h + 1] === sd) { hits++; stunUntil = ti + spec.stun; if (hits >= spec.lives) { out = "hit"; break; } continue; }
    h++; okT.push(ti); e = Math.min(1, e + spec.gain);
  }
  if (!out) { const e2 = climbEnergy(spec, e, t, spec.dur); if (e2 <= 0) { out = "energy"; t = Math.min(spec.dur, t + (e / Math.max(0.01, climbDrain(spec, t))) * 1000); } else t = spec.dur; }
  return { h, hits, side, end: Math.round(t), out, okT, e };
}
export function bambooGrade(d) { return d <= 35 ? 3 : d <= 75 ? 2 : d <= 140 ? 1 : 0; }

// 코털: 터치 [[ms, slot]] 재생
export function nosehairReplay(spec, taps) {
  const got = new Array(spec.hairs.length).fill(0);
  let hit = 0, ouch = 0, whiff = 0;
  const rts = [];
  for (const [t, slot] of taps) {
    const i = spec.hairs.findIndex((h, k) => !got[k] && h.slot === slot && t >= h.at && t < h.at + h.life);
    if (i < 0) { whiff++; continue; }
    got[i] = 1;
    if (spec.hairs[i].w) { hit++; rts.push(t - spec.hairs[i].at); } else ouch++;
  }
  const whites = spec.hairs.filter((h) => h.w).length;
  return { got, hit, ouch, whiff, whites, rts };
}

// 도서관: 터치 시각 → 판정
export function libraryJudge(spec, taps, lag = 0) {
  const out = spec.trials.map(() => null);
  let caught = 0;
  for (const t0 of taps) {
    const t = t0 - lag;
    const i = spec.trials.findIndex((tr) => t0 >= tr.at && t0 < tr.at + spec.win);
    if (i < 0) { caught++; continue; }          // 쳐다볼 때 뀜
    if (out[i]) continue;                       // 같은 신호 두 번째 터치는 무시
    out[i] = { rt: t - spec.trials[i].at, go: spec.trials[i].go };
  }
  const rts = [], anti = [];
  let comm = caught, omit = 0;
  spec.trials.forEach((tr, i) => {
    const o = out[i];
    if (tr.go) { if (!o) omit++; else if (o.rt < 100) anti.push(o.rt); else rts.push(o.rt); }
    else if (o) comm++;
  });
  return { out, rts, anti, comm, omit, caught };
}

// 엘리베이터: 판 하나 재생 — presses [[ms, cell]]
export function elevatorRound(spec, rd, presses) {
  let next = 1, wrong = 0, doneAt = null;
  for (const [t, cell] of presses) {
    if (next > rd.n) break;
    if (t > spec.limit) break;
    if (rd.nums[cell] === next) { next++; if (next > rd.n) doneAt = t; }
    else wrong++;
  }
  const T = doneAt != null ? doneAt + wrong * spec.penalty : null;
  return { next, wrong, doneAt, T };
}

// 라면: 누른 시간 → 물 높이
// 휴지: 터치 시각들 → 뽑힌 장수 (상자가 비면 reload ms 동안 교체, 그동안 터치 무효)
export function tissueReplay(spec, taps) {
  let pulled = 0, left = spec.first, until = -1, boxes = 1;
  const got = [];
  for (const t of taps) {
    if (t < until) continue;
    pulled++; left--; got.push(t);
    if (left <= 0) { until = t + spec.reload; left = spec.box; boxes++; }
  }
  return { pulled, boxes, got };
}
// 부은 물의 양(0~1+): 세기가 출렁이는 수도꼭지를 h ms 동안 틀었을 때
export function ramenVol(rd, h) {
  const t = Math.max(0, h) / 1000, wob = rd.wob || 0, w = 2 * Math.PI * (rd.f || 1);
  return rd.rate * (t - (wob / w) * (Math.cos(w * t + (rd.ph || 0)) - Math.cos(rd.ph || 0)));
}
export function ramenFlow(rd, h) { return rd.rate * (1 + (rd.wob || 0) * Math.sin(2 * Math.PI * (rd.f || 1) * Math.max(0, h) / 1000 + (rd.ph || 0))); }
// 그릇 모양: 물의 양 → 높이 (냄비 = 그대로, 컵라면 = 위가 넓어 갈수록 천천히, 장화 = 목이 좁아 위에서 확, 세숫대야 = 살짝 넓어짐)
export function ramenShapeLevel(shape, v) {
  if (v <= 0) return 0;
  if (v > 1) return 1 + (v - 1);
  return shape === "cup" ? Math.sqrt(v) : shape === "boot" ? 1 - Math.sqrt(1 - v) : shape === "basin" ? Math.pow(v, 0.7) : v;
}
// 그릇 폭(높이 l에서, 0~1) — 화면 그리기용
export function ramenWidth(shape, l) { return shape === "cup" ? 0.35 + 0.65 * l : shape === "boot" ? 1 - 0.62 * l : shape === "basin" ? 0.55 + 0.45 * Math.pow(l, 0.43) : 1; }
export function ramenPour(rd, holdMs) { return ramenShapeLevel(rd.shape, ramenVol(rd, holdMs)); }
export function ramenLevel(rd, holdMs) { return ramenShapeLevel(rd.shape, ramenVol(rd, holdMs) + rd.rate * rd.lag / 2000); }
const ramenPts = (e) => curve(e, [[0, 100], [0.01, 97], [0.025, 88], [0.05, 70], [0.09, 45], [0.15, 20], [0.25, 0]]);

// 치킨무: 틱마다 목표 x → 그릇 이동(속도 제한) + 받기 판정
export function radishInit() { return { x: 0.5, got: 0, bad: 0, i: 0, done: new Set(), log: [] }; }
export function radishItemY(it, t) { return -0.05 + it.vy * (t - it.t0) / 1000; }
export function radishStep(spec, S, tx) {
  const t = S.i * spec.tick;
  S.i++;
  const target = Number.isFinite(tx) ? clamp(tx, 0.04, 0.96) : S.x;
  S.x += clamp(target - S.x, -spec.maxStep, spec.maxStep);
  const t1 = t + spec.tick;
  spec.items.forEach((it, k) => {
    if (S.done.has(k) || it.t0 > t1) return;
    const y0 = radishItemY(it, t), y1 = radishItemY(it, t1);
    if (y0 <= spec.by && y1 > spec.by) {
      S.done.add(k);
      if (Math.abs(it.x - S.x) <= spec.hw + spec.ir) { if (it.k === 0) S.got++; else S.bad++; S.log.push([k, 1]); }
      else S.log.push([k, 0]);
    }
  });
  return S;
}

// 기록 안의 가장 늦은 시각(ms) — 서버 경과 시간보다 길면 시간 조작 (서버 judgeSubmit이 씀)
export function logSpan(tid, spec, log) {
  const mx = (a) => a.reduce((m, v) => (Number.isFinite(v) && v > m ? v : m), 0);
  const sum = (a) => a.reduce((s, v) => s + (Number(v) > 0 ? Number(v) : 0), 0);
  try {
    switch (tid) {
      case "spotlight": return (log.p || []).length * spec.tick;
      case "butter": return (log.k || []).length * spec.tick;
      case "radish": return (log.x || []).length * spec.tick;
      case "bamboo": return mx((log.c || []).map((e) => e?.[0]));
      case "library": case "burger": return mx(log.t || []);
      case "nosehair": return mx((log.t || []).map((e) => e?.[0]));
      case "hair": { const per = []; for (const e of log.s || []) { const r = e?.[0] | 0; per[r] = Math.max(per[r] || 0, Number(e?.[1]) || 0); } return sum(per); }
      case "lever": return (log.r || []).reduce((s, r) => s + (Number(r?.ms) || 0), 0);
      case "chikuwa": { const per = []; for (const e of log.c || []) { const r = e?.[0] | 0; per[r] = Math.max(per[r] || 0, Number(e?.[1]) || 0); } return sum(per); }
      case "elevator": { const per = []; for (const e of log.p || []) { const r = e?.[0] | 0; per[r] = Math.max(per[r] || 0, Number(e?.[1]) || 0); } return sum(per); }
      case "nohole": return (log.p || []).length * spec.tick;
      case "tissue": return mx(log.t || []);
      case "ramen": return sum((log.s || []).map((e) => Number(e?.[0]) + Number(e?.[1])));
    }
  } catch {}
  return 0;
}

// =========================================================
// 2) 채점 — 입력 기록 재생, 0~100점 · flags(의심) · m(표시용 수치)
// =========================================================
const SCORE = {
  spotlight(spec, log) {
    const p = arr(log?.p, Math.ceil(spec.dur / spec.tick) + 2);
    const r = spotJudge(spec, p);
    const ratio = r.on / Math.max(1, Math.max(r.cnt, r.n * 0.7, spec.dur / spec.tick * 0.7));
    const rec = r.rec.length ? Math.round(median(r.rec)) : 0;
    const flags = r.on > 150 && r.dmean < 0.004 ? ["BOT_TRACK"] : [];
    const sc = curve(ratio, [[0, 0], [0.2, 14], [0.4, 33], [0.55, 50], [0.7, 66], [0.8, 78], [0.9, 91], [0.97, 100]]);
    return { score: sc, m: { ratio: Math.round(ratio * 100), rec }, flags };
  },

  butter(spec, log) {
    const k = arr(log?.k, Math.ceil(spec.dur / spec.tick) + 2);
    const S = butterInit(spec);
    for (const e of k) { if (S.i * spec.tick >= spec.dur) break; butterStep(spec, S, num(e?.[0]), num(e?.[1])); }
    const cov = S.painted / Math.max(1, S.total);
    const sc = curve(cov, [[0, 0], [0.15, 12], [0.3, 30], [0.45, 52], [0.6, 74], [0.72, 90], [0.82, 100]]) - S.drops * 6;
    return { score: sc, m: { cov: Math.round(cov * 100), drops: S.drops }, flags: [] };
  },

  hair(spec, log) {
    const s = arr(log?.s, 200).map((e) => [e?.[0] | 0, num(e?.[1])]);
    let n = 0, of = 0, clear = 0, fails = 0;
    spec.stages.forEach((stg, i) => {
      const r = hairStage(spec, i, s.filter((e) => e[0] === i).map((e) => e[1]));
      n += r.n; of += stg.need; if (r.clear) clear++; if (r.fail) fails++;
    });
    const score = 78 * n / Math.max(1, of) + clear * 4.4;
    return { score, m: { n, of, clear, fails }, flags: [] };
  },

  chikuwa(spec, log) {
    const c = arr(log?.c, 200).map((e) => [e?.[0] | 0, num(e?.[1]), num(e?.[2]), num(e?.[3])]);
    let sum = 0, found = 0, wrongs = 0, fast = 0;
    const times = [];
    spec.rounds.forEach((rd, ri) => {
      const tg = rd.items[rd.target];
      let wrong = 0, T = null, prev = -1;
      for (const [r, ms, x, y] of c) {
        if (r !== ri || !Number.isFinite(ms) || ms < prev || ms > spec.timeout) continue;
        prev = ms;
        if (Math.hypot(x - tg.x, y - tg.y) <= spec.hitR) { T = ms + wrong * spec.penalty; if (ms < 350) fast++; break; }
        wrong++;
      }
      wrongs += wrong;
      if (T != null) { found++; times.push(T); sum += curve(T, [[600, 100], [1500, 90], [3000, 70], [5000, 45], [7500, 20], [10000, 5], [14000, 0]]); }
    });
    const flags = fast >= 3 ? ["BOT_SEARCH"] : [];
    return { score: sum / spec.rounds.length, m: { found, of: spec.rounds.length, avg: times.length ? Math.round(mean(times)) : 0, wrong: wrongs }, flags };
  },

  nohole(spec, log) {
    const p = arr(log?.p, Math.ceil(spec.dur / spec.tick) + 2);
    const S = golfInit(spec), lim = spec.speed * spec.tick / 1000 + 1e-6;
    let px = spec.start[0], py = spec.start[1], n = 0, cheat = 0;
    for (let i = 0; i < p.length; i++) {
      if (S.dead || i * spec.tick > spec.dur) break;
      let x = num(p[i]?.[0]), y = num(p[i]?.[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { x = px; y = py; }
      x = clamp(x, 0.02, 0.98); y = clamp(y, 0.02, 0.98);
      const d = Math.hypot(x - px, y - py);
      if (d > lim * 1.05) { cheat++; x = px + (x - px) / d * lim; y = py + (y - py) / d * lim; }   // 순간이동 금지(속도 제한)
      golfStep(spec, S, i, x, y); px = x; py = y; n++;
    }
    const full = Math.floor(spec.dur / spec.tick);
    const sec = S.dead ? S.deadAt / 1000 : Math.min(n, full) * spec.tick / 1000;
    const score = !S.dead && n >= full * 0.98 ? 100 - S.hits * 20 : 55 * Math.min(1, sec / (spec.dur / 1000));
    const flags = cheat > 20 ? ["SPEED_HACK"] : [];
    return { score, m: { sec: Math.round(sec * 10) / 10, hits: S.hits, dead: S.dead ? 1 : 0, near: S.near }, flags };
  },

  lever(spec, log) {
    const rounds = arr(log?.r, 20);
    let lives = spec.lives, span = 0, fails = 0, ri = 0, revOk = 0;
    const msPer = [];
    for (const r of rounds) {
      if (lives <= 0 || ri >= spec.seqs.length) break;
      const q = spec.seqs[ri], want = q.rev ? [...q.s].reverse() : q.s;
      const k = arr(r?.k, 20).map((v) => v | 0);
      const ok = k.length === want.length && k.every((v, i) => v === want[i]);
      const ms = num(r?.ms);
      if (Number.isFinite(ms) && k.length) msPer.push(ms / k.length);
      if (ok) { span = want.length; if (q.rev) revOk++; } else { fails++; lives--; }
      ri++;
    }
    const avg = mean(msPer);
    const flags = span >= 6 && avg > 0 && avg < 95 ? ["BOT_MEMORY"] : [];
    const score = curve(span, [[0, 0], [2, 10], [3, 22], [4, 36], [5, 50], [6, 64], [7, 78], [8, 90], [9, 100]]) + revOk * 2 - fails * 5;
    return { score, m: { span, fails, rev: revOk, msPer: Math.round(avg) }, flags };
  },

  burger(spec, log) {
    const t = arr(log?.t, spec.layers.length).map(num);
    const r = burgerSim(spec, t);
    const wr = r.n ? r.top.w / spec.w0 : 0;
    const score = r.n ? 60 * (r.n / spec.layers.length) + 40 * wr : 0;
    return { score, m: { n: r.n, perfect: r.perfect, w: Math.round(wr * 100) }, flags: [] };
  },

  bamboo(spec, log) {
    const c = arr(log?.c, 600).map((e) => [num(e?.[0]), e?.[1] < 0 ? -1 : 1]).filter((e) => Number.isFinite(e[0]) && e[0] >= 0 && e[0] <= spec.dur + 60);
    const r = climbReplay(spec, c);
    let fast = 0; for (let i = 1; i < r.okT.length; i++) if (r.okT[i] - r.okT[i - 1] < 45) fast++;
    const flags = fast > 15 ? ["MACRO_SPEED"] : [];
    const score = curve(r.h, [[0, 0], [15, 12], [35, 32], [55, 50], [75, 66], [95, 80], [120, 91], [160, 100]]);   // 6: 만점 160마디
    return { score, m: { h: r.h, hits: r.hits, sec: Math.round(r.end / 100) / 10, out: r.out }, flags };
  },

  nosehair(spec, log) {
    const taps = arr(log?.t, 300).map((e) => [num(e?.[0]), e?.[1] | 0]).filter((e) => Number.isFinite(e[0]) && e[0] >= 0 && e[0] <= spec.dur + 60 && e[1] >= 0 && e[1] < 8).sort((a, b) => a[0] - b[0]);
    const r = nosehairReplay(spec, taps);
    const rate = r.hit / Math.max(1, r.whites);
    const med = r.rts.length ? median(r.rts) : 0;
    const speed = r.rts.length ? curve(med, [[250, 100], [350, 90], [450, 76], [600, 55], [800, 30], [1100, 10]]) : 0;
    const flags = r.hit >= 10 && med < 150 ? ["BOT_RT"] : [];
    const score = rate * (55 + 0.45 * speed) - r.ouch * 7 - Math.min(20, r.whiff * 2);
    return { score, m: { hit: r.hit, of: r.whites, ouch: r.ouch, med: Math.round(med) }, flags };
  },

  library(spec, log, ctx) {
    const taps = arr(log?.t, 200).map(num).filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
    const j = libraryJudge(spec, taps, ctx?.device === "mobile" ? TOUCH_LAG : 0);
    const flags = [];
    if (j.anti.length >= 2) flags.push("ANTICIPATE");
    if (j.rts.length >= 6 && std(j.rts) < 4) flags.push("BOT_RT");
    if (j.rts.length < 2) return { score: Math.max(0, 8 - j.comm * 3 - j.omit * 2), m: { med: 0, comm: j.comm, omit: j.omit }, flags };
    const med = median(j.rts);
    const speed = curve(med, [[180, 100], [230, 93], [280, 82], [340, 68], [420, 50], [520, 32], [700, 12], [1000, 0]]);
    return { score: speed - j.comm * 9 - j.omit * 7 - j.anti.length * 5, m: { med: Math.round(med), comm: j.comm, omit: j.omit }, flags };
  },

  elevator(spec, log) {
    const p = arr(log?.p, 400).map((e) => [e?.[0] | 0, num(e?.[1]), e?.[2] | 0]);
    let sum = 0, done = 0, wrong = 0, fast = 0;
    const per = [];
    spec.rounds.forEach((rd, ri) => {
      const pr = p.filter((e) => e[0] === ri && Number.isFinite(e[1]) && e[1] >= 0).map((e) => [e[1], e[2]]).sort((a, b) => a[0] - b[0]);
      const r = elevatorRound(spec, rd, pr);
      wrong += r.wrong;
      if (r.T != null) {
        done++;
        const pb = r.T / rd.n; per.push(pb); if (pb < 160) fast++;
        sum += curve(pb, [[280, 100], [380, 92], [520, 76], [700, 56], [950, 34], [1300, 14], [2000, 0]]);
      } else sum += Math.min(20, (r.next - 1) / rd.n * 20);
    });
    const flags = fast >= 2 ? ["MACRO_SPEED"] : [];
    return { score: sum / spec.rounds.length, m: { done, avg: per.length ? Math.round(mean(per)) : 0, wrong }, flags };
  },

  tissue(spec, log) {
    const t = arr(log?.t, 500).map(num).filter((v) => Number.isFinite(v) && v >= 0 && v <= spec.dur + 60).sort((a, b) => a - b);
    const r = tissueReplay(spec, t);
    const iv = []; for (let i = 1; i < r.got.length; i++) iv.push(r.got[i] - r.got[i - 1]);
    const cv = iv.length > 4 ? std(iv) / (mean(iv) || 1) : 1;
    let peak = 0; for (let i = 0, j = 0; i < t.length; i++) { while (t[i] - t[j] > 1000) j++; peak = Math.max(peak, i - j + 1); }
    const flags = [];
    if (t.length / (spec.dur / 1000) > 22 || peak > 28) flags.push("MACRO_SPEED");
    if (r.got.length >= 40 && cv < 0.035) flags.push("MACRO_RHYTHM");
    const tps = r.pulled / (spec.dur / 1000);
    const score = curve(tps, [[0, 0], [3, 10], [5, 32], [6.5, 52], [8, 70], [9.5, 84], [11, 94], [12.5, 100]]);
    return { score, m: { n: r.pulled, tps: r1(tps), boxes: r.boxes }, flags };
  },

  ramen(spec, log) {
    const s = arr(log?.s, spec.rounds.length).map((e) => [num(e?.[0]), num(e?.[1])]);
    let sum = 0, perfect = 0, over = 0, best = 1;
    spec.rounds.forEach((rd, i) => {
      const [down, hold] = s[i] || [];
      if (!Number.isFinite(hold) || hold < 0 || !Number.isFinite(down) || down < 0) return;
      const lv = ramenLevel(rd, Math.min(hold, spec.maxHold));
      if (lv > 1) over++;
      const e = Math.abs(lv - rd.L);
      best = Math.min(best, e); if (e <= 0.01) perfect++;
      sum += ramenPts(e);
    });
    return { score: sum / spec.rounds.length, m: { perfect, over, best: best >= 1 ? 0 : Math.round(best * 1000) }, flags: [] };
  },

  radish(spec, log) {
    const x = arr(log?.x, Math.ceil(spec.dur / spec.tick) + 2).map(num);
    const S = radishInit();
    for (const v of x) { if (S.i * spec.tick >= spec.dur) break; radishStep(spec, S, v); }
    const of = spec.items.filter((it) => it.k === 0).length;
    const score = 100 * S.got / Math.max(1, of) - S.bad * 9;
    return { score, m: { got: S.got, of, bad: S.bad }, flags: [] };
  },
};

export function scoreTest(testId, spec, log, ctx = {}) {
  const f = SCORE[testId];
  if (!f) throw new Error("UNKNOWN_TEST");
  let r;
  try { r = f(spec, log || {}, ctx); } catch { r = { score: 0, m: {}, flags: ["BAD_LOG"], line: "기록 오류" }; }
  let score = Math.round(clamp(Number.isFinite(r.score) ? r.score : 0, 0, 100));
  if (r.flags.length) score = Math.min(score, 40);   // 의심 기록은 40점 상한 + 랭킹 제외
  return { id: testId, score, m: r.m, flags: r.flags, line: r.flags.includes("BAD_LOG") ? r.line : lineOf(testId, r.m, "ko") };
}

// =========================================================
// 3) 종합: 능력치 · 피지컬 나이 · 판정
// =========================================================
export function abilities(scores) {
  const out = {};
  for (const a of ABILITY_IDS) {
    let s = 0, w = 0;
    for (const [tid, sc] of Object.entries(scores)) {
      const ww = TESTS[tid]?.abil?.[a];
      if (ww && Number.isFinite(sc)) { s += sc * ww; w += ww; }
    }
    out[a] = w ? Math.round(s / w) : null;
  }
  return out;
}
export function totalScore(scores) {
  const v = Object.values(scores).filter(Number.isFinite);
  return v.length ? Math.round(mean(v)) : 0;
}
// 오락용 추정치 — 실제 연령대 기준 데이터 없음
// 2026-11-01 조정: 실제 기록 557건 기준으로 너무 후했음(PC 평균 실제보다 2~5살 젊게, 회춘 29%) → PC 평균 +3살·회춘 10%
// 휴대폰은 터치 조작이라 점수가 평균 4~5점 낮게 나와서, 나이 계산할 때만 +5점 보정 (점수·순위는 그대로)
export function physicalAge(total, device) {   // 11-01 v2: 실제 기록 분포(최고 87점·중간 69점·하위 5% 50점 안팎)에 맞춰 15~79세를 넓게 씀
  const t = device === "mobile" ? Math.min(100, total + 5) : total;
  return Math.round(curve(t, [[0, 79], [20, 70], [30, 64], [40, 57], [45, 53], [50, 48], [55, 43], [60, 38], [65, 34], [69, 31], [74, 27], [78, 24], [82, 21], [86, 18], [89, 16], [92, 15], [100, 15]]));
}
export function verdictOf(diff) {
  if (diff <= -8) return { key: "young", name: "회춘 판정", color: "#2fae58", stamp: "회춘" };
  if (diff <= 3) return { key: "ok", name: "현역 판정", color: "#3c7ce8", stamp: "현역" };
  if (diff <= 12) return { key: "warn", name: "에이징 주의", color: "#e8a23c", stamp: "주의" };
  return { key: "care", name: "집중 관리 필요", color: "#e8463c", stamp: "관리" };
}
export function ageGroup(age) {
  if (age < 20) return "10대 이하";
  if (age >= 60) return "60대 이상";
  return `${Math.floor(age / 10) * 10}대`;
}

// ---------- 프로필 검증 (닉네임·성별·나이·캐릭터) ----------
export const AVATAR = {
  skins: [[0, 0], [0, 1], [0, 2], [0, 3]],
  skinNames: ["밝은", "중간", "짙은", "초록(외계인)"],
  hairColors: [[19, 0], [23, 0], [19, 4], [23, 4], [19, 8]],
  hairColorNames: ["갈색", "주황", "금발", "검정", "은발"],
  hairStyles: [[0, 0], [0, 1], [2, 1], [1, 1], [3, 1], [1, 2], [2, 2], [2, 0], [3, 0], null],
  hairStyleNames: ["짧은", "단정", "긴", "땋은", "양갈래", "상투", "부스스", "콧수염", "턱수염", "민머리"],
  shirts: [[10, 0], [14, 0], [6, 0], [6, 5], [10, 5], [14, 5], [6, 9], [10, 9], [14, 9], [6, 4], [14, 4], [7, 1]],
  pants: [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 6], [3, 8]],
  hats: [null, [28, 2], [29, 3], [30, 4], [31, 5], [28, 7], [28, 8], [28, 0], [28, 6]],
  hatNames: ["없음", "머리띠", "청록 모자", "보라 모자", "초록 모자", "챙 모자", "마법사 모자", "투구", "바이킹"],
};
export function defaultAvatar(gender, seed = 1) {
  const R = rng(seed);
  return { skin: R.int(0, 2), hc: R.int(0, 4), hs: gender === "f" ? R.pick([2, 3, 4, 5]) : R.pick([0, 1, 6]), shirt: R.int(0, 11), pants: R.int(0, 6), hat: 0 };
}
export function sanitizeProfile(p) {
  const nick = String(p?.nick ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 12);
  const gender = p?.gender === "f" ? "f" : p?.gender === "m" ? "m" : null;
  const age = Math.round(Number(p?.age));
  if (!nick || !gender || !(age >= 7 && age <= 99)) return null;
  const a = p?.avatar || {};
  const pickI = (v, n) => { const k = Math.round(Number(v)); return k >= 0 && k < n ? k : 0; };
  const avatar = {
    skin: pickI(a.skin, AVATAR.skins.length), hc: pickI(a.hc, AVATAR.hairColors.length), hs: pickI(a.hs, AVATAR.hairStyles.length),
    shirt: pickI(a.shirt, AVATAR.shirts.length), pants: pickI(a.pants, AVATAR.pants.length), hat: pickI(a.hat, AVATAR.hats.length),
  };
  return { nick, gender, age, avatar };
}
// 캐릭터 부품 → chars.png 칸 좌표 목록(그리는 순서)
export function avatarParts(av) {
  const P = [AVATAR.skins[av.skin], AVATAR.pants[av.pants], [4, AVATAR.pants[av.pants][1]], AVATAR.shirts[av.shirt]];
  const hs = AVATAR.hairStyles[av.hs];
  if (hs) { const [c, r] = AVATAR.hairColors[av.hc]; P.push([c + hs[0], r + hs[1]]); }
  const hat = AVATAR.hats[av.hat];
  if (hat) P.push(hat);
  return P;
}

// =========================================================
// 4) 다국어 글자 (ko 원문 · ja · en) — 목록은 세 언어가 같은 순서·같은 길이 (같은 시드 = 같은 선택)
// =========================================================
export const LANGS = ["ko", "ja", "en"];
const lg = (lang) => (lang === "ja" || lang === "en" ? lang : "ko");
const pk = (pool, lang) => pool[lg(lang)] || pool.ko;
function fill(tpl, m) { return String(tpl).replace(/\{(\w+)\}/g, (_, k) => (m?.[k] ?? "?")); }

const TEST_TX = {
  spotlight: { ja: ["スポットライト職人", "照明追跡", ["ステージで変な踊りをするおじさんに照明を当て続けて", "おじさんはときどき瞬間移動します（なぜ？）", "PC: マウス・モバイル: 指で照明をドラッグ"]], en: ["Spotlight Master", "Light tracking", ["Keep the spotlight on the uncle dancing badly on stage", "He teleports now and then (why?)", "PC: mouse · Mobile: drag the light with your finger"]] },
  butter: { ja: ["フライパンバター塗り", "傾き操作", ["フライパンを傾けて溶けるバターを転がそう", "すき間なく塗るほど高得点、落とすと減点", "PC: マウスの方向・矢印キー・モバイル: 画面をドラッグして傾ける"]], en: ["Frying Pan Butter", "Tilt control", ["Tilt the pan to roll the melting butter around", "Cover more of the pan for points — dropping it costs you", "PC: mouse direction or arrow keys · Mobile: drag to tilt"]] },
  hair: { ja: ["一毛入魂", "回転タイミング", ["くるくる回るハゲ頭に髪の毛を1本ずつ撃って植えよう", "すでに刺さった毛に当たるとその段階は失敗！", "5段階 — だんだん速く、向きも変わります"]], en: ["One Hair, Full Soul", "Spin timing", ["Shoot hairs one by one into the spinning bald head", "Hit a hair that's already planted and the stage fails!", "5 stages — faster each time, and it changes direction"]] },
  chikuwa: { ja: ["ちくわの穴探索", "狭い視野で探索", ["ちくわの穴からしか世界が見えません", "ヒゲのスライムを見つけてタッチ！（5回）", "違うものを押すと1秒ペナルティ"]], en: ["Chikuwa Peephole", "Tunnel-vision search", ["You can only see the world through a chikuwa tube", "Find the slime with a mustache and tap it! (5 rounds)", "Wrong taps cost a 1-second penalty"]] },
  nohole: { ja: ["ホールイン禁止ゴルフ", "ホールよけ", ["あなたはホール（穴）です。転がってくるゴルフボールをよけて！", "止まったボールもときどき再び転がります（「！」に注意）", "PC: マウス・矢印キー・モバイル: ドラッグで移動・3球入ったら終了"]], en: ["No Hole-in-One Golf", "Dodge as the hole", ["You ARE the hole. Dodge the rolling golf balls!", "Stopped balls sometimes start rolling again (watch for the \"!\")", "PC: mouse or arrow keys · Mobile: drag to move · 3 balls in and you're done"]] },
  lever: { ja: ["地下100階レバー", "順番記憶", ["レバーが下がる順番を覚えて", "同じ順番で引いてください（チャンス2回）", "「逆！」が出たら反対の順番で！"]], en: ["Basement-100 Levers", "Sequence memory", ["Watch the order the levers drop", "Pull them in the same order (2 lives)", "When it says \"REVERSE!\", go backward!"]] },
  burger: { ja: ["バーガータワー", "落下そろえ", ["左右に揺れる具材をタッチで落として積もう", "はみ出た部分は切り落とされます", "全部なくなったら終了 — 最大16段"]], en: ["Burger Tower", "Drop & align", ["Tap to drop the swinging ingredients", "Overhanging parts get chopped off", "Run out of width and it's over — up to 16 layers"]] },
  bamboo: { ja: ["無限竹のぼり", "左右判断", ["パンダが終わりのない竹を登ります — 左・右を押してその側へ1節ずつ！", "枝がある側に登るとゴツン！（ライフ3）", "体力はだんだん速く減ります — 登り続けて回復 · PC: ← → または A D"]], en: ["Endless Bamboo Climb", "Left/right decisions", ["The panda climbs endless bamboo — tap left or right to climb one joint on that side!", "Climb into a branch and BONK! (3 lives)", "Stamina drains faster and faster — keep climbing to refill · PC: ← → or A D"]] },
  nosehair: { ja: ["白い鼻毛抜き", "選んで押す", ["鼻の穴から出てきた白い鼻毛だけをスポッと！", "黒い鼻毛を抜くと「痛っ！」で減点", "20秒間でできるだけたくさん"]], en: ["White Nose-Hair Pluck", "Pick & press", ["Pluck only the WHITE nose hairs poking out!", "Pull a black one and it's \"OUCH!\" — penalty", "As many as you can in 20 seconds"]] },
  library: { ja: ["図書館でおなら", "空気読み反応", ["司書さんが後ろを向いたらすぐタッチでプッ！", "見られている時にすると、バレます", "首だけピクッとする「フェイント」にだまされないで"]], en: ["Library Toot", "Read-the-room reaction", ["When the librarian turns away, tap — TOOT!", "Do it while she's watching and you're busted", "Don't fall for the little head-twitch fake"]] },
  elevator: { ja: ["エレベーター連打", "順番探し", ["おじさんが走ってくる！ドアが閉まる前に", "階ボタンを1から順番に押して（3回）", "間違えると0.5秒ペナルティ"]], en: ["Elevator Panic", "Number hunt", ["A guy is running for the elevator! Before the doors close,", "press the floor buttons from 1 in order (3 rounds)", "Wrong button = 0.5s penalty"]] },
  tissue: { ja: ["ティッシュ引きラッシュ", "連打速度", ["10秒間でティッシュをできるだけたくさん引こう！", "1箱40枚 — なくなると新しい箱に替わる間ちょっと止まります", "PC: スペースキー・クリック・モバイル: 大きなボタン2つを交互に"]], en: ["Tissue Rush", "Tap speed", ["Pull out as many tissues as you can in 10 seconds!", "40 per box — when it's empty you pause briefly for a new box", "PC: Space bar or click · Mobile: alternate the two big buttons"]] },
  ramen: { ja: ["ラーメンの水加減", "量の調節", ["押している間、水が出ます — 蛇口の勢いがドバドバ・チョロチョロ変わります", "鍋・カップ麺・長靴・洗面器、器ごとに水位の上がり方が違います", "離しても少し流れます — 線ぴったりで高得点（4回）"]], en: ["Ramen Water Line", "Amount control", ["Water pours while you hold — the tap gushes and trickles", "Pot, cup noodles, rubber boot, washbasin: each fills differently", "A little more flows after you let go — hit the line for top points (4 rounds)"]] },
  radish: { ja: ["チキン大根キャッチ", "受けてよける", ["落ちてくるチキン大根をお皿で受けよう", "骨・青唐辛子はよけて！", "PC: マウス・矢印キー・モバイル: ドラッグで移動"]], en: ["Pickled Radish Catch", "Catch & dodge", ["Catch the falling pickled radish cubes in your bowl", "Dodge the bones and hot peppers!", "PC: mouse or arrow keys · Mobile: drag to move"]] },
};
export function testName(tid, lang) { const t = TESTS[tid]; const x = TEST_TX[tid]?.[lg(lang)]; return x ? x[0] : t?.name || tid; }
export function testSub(tid, lang) { const t = TESTS[tid]; const x = TEST_TX[tid]?.[lg(lang)]; return x ? x[1] : t?.sub || ""; }
export function testHow(tid, lang) { const t = TESTS[tid]; const x = TEST_TX[tid]?.[lg(lang)]; return x ? x[2] : t?.how || []; }
const MODE_TX = { full: { ko: ["정밀검사", "7~10분"], ja: ["精密検査", "7〜10分"], en: ["Full Checkup", "7-10 min"] }, quick: { ko: ["빠른검사", "약 3분"], ja: ["クイック検査", "約3分"], en: ["Quick Checkup", "~3 min"] } };
export function modeName(mode, lang) { return MODE_TX[mode]?.[lg(lang)]?.[0] || mode; }
const AB_TX = {
  reaction: { ja: ["反応速度", "反応"], en: ["Reaction", "React"] }, memory: { ja: ["記憶力", "記憶"], en: ["Memory", "Memory"] },
  dexterity: { ja: ["指の器用さ", "指先"], en: ["Finger dexterity", "Fingers"] }, judgment: { ja: ["判断力", "判断"], en: ["Judgment", "Judge"] },
  focus: { ja: ["集中力", "集中"], en: ["Focus", "Focus"] }, aim: { ja: ["エイム精度", "エイム"], en: ["Aim accuracy", "Aim"] },
  rhythm: { ja: ["リズム感", "リズム"], en: ["Rhythm", "Rhythm"] }, evasion: { ja: ["回避能力", "回避"], en: ["Evasion", "Evade"] },
  sense: { ja: ["感覚", "感覚"], en: ["Senses", "Senses"] },
};
export function abilityName(a, lang, short = false) { const x = AB_TX[a]?.[lg(lang)]; return x ? x[short ? 1 : 0] : ABILITIES[a]?.[short ? "short" : "name"] || a; }
export const AVATAR_TX = {
  ja: { skin: ["明るい", "中間", "濃い", "緑（宇宙人）"], hc: ["茶色", "オレンジ", "金髪", "黒", "銀髪"], hs: ["ショート", "きっちり", "ロング", "三つ編み", "ツインテール", "ちょんまげ", "ぼさぼさ", "口ひげ", "あごひげ", "スキンヘッド"], hat: ["なし", "ヘアバンド", "青緑の帽子", "紫の帽子", "緑の帽子", "つば帽子", "魔法使いの帽子", "かぶと", "バイキング"] },
  en: { skin: ["Light", "Medium", "Dark", "Green (alien)"], hc: ["Brown", "Orange", "Blond", "Black", "Silver"], hs: ["Short", "Neat", "Long", "Braid", "Pigtails", "Topknot", "Messy", "Mustache", "Beard", "Bald"], hat: ["None", "Headband", "Teal cap", "Purple cap", "Green cap", "Brim hat", "Wizard hat", "Helmet", "Viking"] },
};
const VERDICT_TX = {
  young: { ko: ["회춘 판정", "회춘"], ja: ["若返り判定", "若返"], en: ["Rejuvenated", "YOUNG"] },
  ok: { ko: ["현역 판정", "현역"], ja: ["現役判定", "現役"], en: ["Still in prime", "PRIME"] },
  warn: { ko: ["에이징 주의", "주의"], ja: ["エイジング注意", "注意"], en: ["Aging alert", "ALERT"] },
  care: { ko: ["집중 관리 필요", "관리"], ja: ["要集中ケア", "要ケア"], en: ["Needs intensive care", "CARE"] },
};
export function verdictText(key, lang) { const x = VERDICT_TX[key]?.[lg(lang)] || VERDICT_TX[key]?.ko; return { name: x[0], stamp: x[1] }; }
export function ageGroupText(age, lang) {
  const L = lg(lang);
  if (age < 20) return { ko: "10대 이하", ja: "10代以下", en: "Teens & under" }[L];
  if (age >= 60) return { ko: "60대 이상", ja: "60代以上", en: "60+" }[L];
  const d = Math.floor(age / 10) * 10;
  return { ko: `${d}대`, ja: `${d}代`, en: `${d}s` }[L];
}

// 검사 한 줄 요약 (서버는 ko로 저장, 화면은 보는 사람 언어로 다시 만듦)
export function lineOf(tid, m = {}, lang = "ko") {
  const L = lg(lang);
  const T = {
    spotlight: { ko: `조명 유지 ${m.ratio}%`, ja: `照明キープ${m.ratio}%`, en: `Spotlight kept ${m.ratio}%` },
    butter: { ko: `팬 ${m.cov}% 칠함 · 낙하 ${m.drops}번`, ja: `フライパン${m.cov}%塗り・落下${m.drops}回`, en: `${m.cov}% buttered · ${m.drops} drops` },
    hair: m.n == null ? { ko: `옛 규칙 기록`, ja: `旧ルールの記録`, en: `Old-rules record` } : { ko: `${m.n}/${m.of}가닥 · ${m.clear}단계 성공`, ja: `${m.n}/${m.of}本・${m.clear}段階クリア`, en: `${m.n}/${m.of} hairs · ${m.clear} stages cleared` },
    chikuwa: { ko: `${m.found}/${m.of} 발견 · 평균 ${m.avg}ms`, ja: `${m.found}/${m.of}発見・平均${m.avg}ms`, en: `${m.found}/${m.of} found · avg ${m.avg}ms` },
    nohole: m.sec == null ? { ko: `옛 규칙 기록 · 홀인 ${m.holein ?? 0}번`, ja: `旧ルールの記録・ホールイン${m.holein ?? 0}回`, en: `Old-rules record · ${m.holein ?? 0} hole-ins` } : m.dead ? { ko: `${m.sec}초 만에 홀인 3번`, ja: `${m.sec}秒でホールイン3回`, en: `3 hole-ins at ${m.sec}s` } : m.sec >= 29.5 ? { ko: `30초 완주 · 홀인 ${m.hits}번`, ja: `30秒完走・ホールイン${m.hits}回`, en: `Survived 30s · ${m.hits} hole-ins` } : { ko: `${m.sec}초에서 중단`, ja: `${m.sec}秒で中断`, en: `Stopped at ${m.sec}s` },
    lever: m.span ? { ko: `${m.span}개까지 기억`, ja: `${m.span}本まで記憶`, en: `Remembered ${m.span} levers` } : { ko: "기억 실패", ja: "記憶失敗", en: "Memory failed" },
    burger: { ko: `${m.n}층 · 퍼펙트 ${m.perfect}번`, ja: `${m.n}段・パーフェクト${m.perfect}回`, en: `${m.n} layers · ${m.perfect} perfect` },
    bamboo: m.h == null ? { ko: `옛 규칙 기록`, ja: `旧ルールの記録`, en: `Old-rules record` } : { ko: `${m.h}마디 · 쿵 ${m.hits}번`, ja: `${m.h}節・ゴツン${m.hits}回`, en: `${m.h} joints · ${m.hits} bonks` },
    nosehair: { ko: `흰 코털 ${m.hit}/${m.of} · 아야 ${m.ouch}번`, ja: `白い鼻毛${m.hit}/${m.of}・痛っ${m.ouch}回`, en: `${m.hit}/${m.of} white hairs · ${m.ouch} ouch` },
    library: m.med ? { ko: `평균 ${m.med}ms · 들킴 ${m.comm}번`, ja: `平均${m.med}ms・バレた${m.comm}回`, en: `Avg ${m.med}ms · busted ${m.comm}x` } : { ko: "측정 불가", ja: "測定不能", en: "No reading" },
    elevator: m.done ? { ko: `${m.done}/3판 · 버튼당 ${m.avg}ms`, ja: `${m.done}/3回・1ボタン${m.avg}ms`, en: `${m.done}/3 rounds · ${m.avg}ms per button` } : { ko: "문이 닫혔습니다", ja: "ドアが閉まりました", en: "The doors closed" },
    tissue: { ko: `휴지 ${m.n}장 · 초당 ${m.tps}장`, ja: `ティッシュ${m.n}枚・毎秒${m.tps}枚`, en: `${m.n} tissues · ${m.tps}/s` },
    ramen: { ko: `딱 맞춤 ${m.perfect}번 · 넘침 ${m.over}번`, ja: `ぴったり${m.perfect}回・あふれ${m.over}回`, en: `${m.perfect} perfect · ${m.over} overflow` },
    radish: { ko: `치킨무 ${m.got}/${m.of} · 꽝 ${m.bad}`, ja: `チキン大根${m.got}/${m.of}・ハズレ${m.bad}`, en: `${m.got}/${m.of} radish · ${m.bad} bad` },
  }[tid];
  if (!T || m == null || !Object.keys(m).length) return { ko: "기록 없음", ja: "記録なし", en: "No record" }[L];
  return T[L];
}

// ---------- 진단문 (웃음 대상은 게임 속 피지컬과 기록만 — 성별·나이 비하 금지) ----------
const TYPE_NOUN = {
  reaction: { ko: ["번개 돌격대장", "반응이 먼저 나가고 생각이 따라오는 타입. 한타 첫 진입은 늘 당신 몫입니다."], ja: ["稲妻の突撃隊長", "考えるより先に体が動くタイプ。集団戦の一番槍はいつもあなた。"], en: ["Lightning Vanguard", "Reflexes first, thinking later. You're always the first one into the team fight."] },
  memory: { ko: ["전략 사령관", "보고 들은 건 잊지 않는 타입. 상대 쿨타임을 머릿속 엑셀로 관리합니다."], ja: ["戦略司令官", "見聞きしたことは忘れないタイプ。相手のクールタイムを頭の中のエクセルで管理しています。"], en: ["Strategy Commander", "Never forgets a thing. You track enemy cooldowns in a spreadsheet inside your head."] },
  dexterity: { ko: ["손가락 피아니스트", "손이 머리보다 빠른 타입. 키보드가 당신을 무서워합니다."], ja: ["指先ピアニスト", "頭より手が速いタイプ。キーボードがあなたを怖がっています。"], en: ["Finger Pianist", "Your hands outrun your brain. Your keyboard is scared of you."] },
  judgment: { ko: ["냉철한 심판관", "누를 때와 참을 때를 아는 타입. 무리한 다이브는 하지 않습니다."], ja: ["冷徹な審判官", "押す時と我慢する時を知っているタイプ。無謀な突っ込みはしません。"], en: ["Cool-headed Judge", "Knows when to press and when to wait. Never takes a reckless dive."] },
  focus: { ko: ["집중력 수도승", "한 번 몰입하면 주변 소리가 꺼지는 타입. 밥 먹으라는 소리도 꺼집니다."], ja: ["集中の修行僧", "没頭すると周りの音が消えるタイプ。「ご飯よ」の声も消えます。"], en: ["Focus Monk", "Once locked in, the world goes silent — including \"dinner's ready.\""] },
  aim: { ko: ["저격수", "보이는 순간 이미 맞힌 타입. 마우스 감도에 진심입니다."], ja: ["スナイパー", "見えた瞬間にもう当てているタイプ。マウス感度にはガチです。"], en: ["Sniper", "Already hit it the moment it appeared. Dead serious about mouse sensitivity."] },
  rhythm: { ko: ["리듬 무희", "몸속에 메트로놈이 있는 타입. 스킬도 박자에 맞춰 씁니다."], ja: ["リズムの踊り子", "体内にメトロノームがあるタイプ。スキルもビートに合わせて撃ちます。"], en: ["Rhythm Dancer", "There's a metronome inside you. Even your skills land on the beat."] },
  evasion: { ko: ["무빙 장인", "맞기 전에 이미 피해 있는 타입. 체력바가 늘 가득 차 있습니다."], ja: ["ムーブ職人", "当たる前にもう避けているタイプ。体力バーはいつも満タン。"], en: ["Movement Master", "Already gone before the hit lands. Your HP bar is always full."] },
  sense: { ko: ["광시야 레이더", "화면 구석의 적도 놓치지 않는 타입. 싸우면서 미니맵까지 봅니다."], ja: ["広視野レーダー", "画面の隅の敵も見逃さないタイプ。戦いながらミニマップまで見ています。"], en: ["Wide-view Radar", "Nothing in the corner of the screen gets past you. You watch the minimap mid-fight."] },
};
const TYPE_ADJ = {
  reaction: { ko: "번개같은", ja: "稲妻の", en: "Lightning" }, memory: { ko: "계산적인", ja: "計算高い", en: "Calculating" },
  dexterity: { ko: "손 빠른", ja: "手の速い", en: "Quick-handed" }, judgment: { ko: "신중한", ja: "慎重な", en: "Careful" },
  focus: { ko: "끈질긴", ja: "粘り強い", en: "Relentless" }, aim: { ko: "정밀한", ja: "精密な", en: "Precise" },
  rhythm: { ko: "박자 타는", ja: "ノリのいい", en: "Groovy" }, evasion: { ko: "잘 피하는", ja: "よけ上手な", en: "Slippery" },
  sense: { ko: "예민한", ja: "鋭敏な", en: "Sharp-sensed" },
};
const TYPE_LOW = { ko: ["느긋한 관광객", "급할 것 없는 타입. 게임도 인생도 천천히 즐기는 여유파입니다."], ja: ["のんびり観光客", "急ぐ必要なしのタイプ。ゲームも人生もゆっくり楽しむ余裕派です。"], en: ["Laid-back Tourist", "No rush, ever. You enjoy games — and life — at your own pace."] };

const DX_TEST = {
  spotlight: { hi: { ko: ["조명감독 빙의 증후군", "주인공 집착형 시선", "무대 위 스토커 체질"], ja: ["照明監督憑依症候群", "主役執着型の視線", "ステージ上ストーカー体質"], en: ["Possessed-by-a-Lighting-Director Syndrome", "Protagonist-obsessed Gaze", "Onstage Stalker Constitution"] }, lo: { ko: ["엉뚱한 데 조명 증후군", "관객석 비추기 장인", "주인공 실종 사건"], ja: ["的外れ照明症候群", "客席照らし職人", "主役失踪事件"], en: ["Spotlight-on-Nothing Syndrome", "Audience-lighting Artisan", "The Case of the Missing Star"] } },
  butter: { hi: { ko: ["버터 소믈리에 증후군", "프라이팬 물아일체", "기름칠 완벽주의"], ja: ["バターソムリエ症候群", "フライパンと一心同体", "油引き完璧主義"], en: ["Butter Sommelier Syndrome", "One with the Frying Pan", "Greasing Perfectionism"] }, lo: { ko: ["버터 투척 증후군", "가스레인지 청소 유발자", "팬 기울기 방향치"], ja: ["バター投てき症候群", "コンロ掃除誘発者", "フライパン傾き方向音痴"], en: ["Butter Hurling Syndrome", "Stovetop Mess Generator", "Pan-tilt Directional Disorder"] } },
  hair: { hi: { ko: ["모발 이식 명의 증후군", "한 가닥의 기적", "모공 저격수 체질"], ja: ["植毛の名医症候群", "一本の奇跡", "毛穴スナイパー体質"], en: ["Hair Transplant Virtuoso", "The One-Strand Miracle", "Pore Sniper Constitution"] }, lo: { ko: ["머리카락 낭비 증후군", "두피 빗나감 체질", "대머리 아저씨 울리기"], ja: ["髪の毛浪費症候群", "頭皮ハズし体質", "ハゲおじさん泣かせ"], en: ["Hair Wasting Syndrome", "Scalp-missing Constitution", "Made the Bald Uncle Cry"] } },
  chikuwa: { hi: { ko: ["치쿠와 투시 능력자", "숨은그림찾기 고인물", "콧수염 레이더 탑재"], ja: ["ちくわ透視能力者", "隠し絵探しのベテラン", "ヒゲレーダー搭載"], en: ["Chikuwa X-ray Vision", "Hidden-object Veteran", "Mustache Radar Installed"] }, lo: { ko: ["치쿠와 속 길 잃음", "콧수염 안면인식 장애", "슬라임 다 똑같아 보임증"], ja: ["ちくわの中で迷子", "ヒゲ顔認識障害", "スライム全部同じに見える症"], en: ["Lost Inside a Chikuwa", "Mustache Face-blindness", "All-Slimes-Look-Alike Disorder"] } },
  nohole: { hi: { ko: ["골프공 회피 달인", "도망치는 구멍 증후군", "그린 위의 닌자 체질"], ja: ["ゴルフボール回避の達人", "逃げる穴症候群", "グリーン上の忍者体質"], en: ["Golf Ball Dodging Master", "Runaway Hole Syndrome", "Ninja-on-the-Green Constitution"] }, lo: { ko: ["골프공 자석 홀 증후군", "본능적 홀인원 체질", "공 수집형 구멍"], ja: ["ゴルフボール磁石ホール症候群", "本能的ホールインワン体質", "ボール収集型の穴"], en: ["Golf Ball Magnet Hole", "Instinctive Hole-in-One Constitution", "Ball-collecting Hole"] } },
  lever: { hi: { ko: ["지하 미궁 내비게이션", "레버 순서 사진 기억", "거꾸로도 외우는 뇌"], ja: ["地下迷宮ナビゲーション", "レバー順の写真記憶", "逆からでも覚える脳"], en: ["Underground Maze Navigator", "Photographic Lever Memory", "Remembers It Backward Too"] }, lo: { ko: ["지하 3층 미아 증후군", "레버 아무거나 당김증", "거꾸로 모드 대혼란"], ja: ["地下3階迷子症候群", "レバー適当に引く症", "逆モード大混乱"], en: ["Lost-on-B3 Syndrome", "Pull-Any-Lever Disorder", "Reverse-mode Meltdown"] } },
  burger: { hi: { ko: ["수제버거 장인 체질", "피사의 사탑 교정사", "패티 수직 정렬 강박"], ja: ["手作りバーガー職人体質", "ピサの斜塔矯正師", "パティ垂直整列強迫"], en: ["Artisan Burger Constitution", "Leaning-Tower Corrector", "Patty Alignment Compulsion"] }, lo: { ko: ["버거 붕괴 유발자", "양상추 낙하 증후군", "삐뚤빼뚤 탑 건축가"], ja: ["バーガー崩壊誘発者", "レタス落下症候群", "ガタガタタワー建築家"], en: ["Burger Collapse Instigator", "Falling Lettuce Syndrome", "Wobbly Tower Architect"] } },
  bamboo: { hi: { ko: ["판다 등반 국가대표", "대나무 꼭대기 정복자", "가지 회피 본능 체질"], ja: ["パンダ登攀日本代表級", "竹のてっぺん征服者", "枝よけ本能体質"], en: ["National Panda Climbing Team", "Bamboo Summit Conqueror", "Branch-dodging Instinct"] }, lo: { ko: ["가지 박치기 상습범", "대나무 1층 거주자", "판다 혹 증후군"], ja: ["枝に頭突きの常習犯", "竹の1階住まい", "パンダたんこぶ症候群"], en: ["Serial Branch Headbutter", "Bamboo Ground-floor Resident", "Panda Bump Syndrome"] } },
  nosehair: { hi: { ko: ["코털 감별사 1급", "흰 털 저격 본능", "족집게 신의 손"], ja: ["鼻毛鑑定士1級", "白毛スナイプ本能", "毛抜きの神の手"], en: ["Certified Nose-hair Appraiser", "White-hair Sniping Instinct", "Tweezers of God"] }, lo: { ko: ["아무 털이나 뽑음증", "코털 색맹 증후군", "아야 유발 상습범"], ja: ["どの毛でも抜く症", "鼻毛色覚異常症候群", "痛っ誘発の常習犯"], en: ["Plucks-Any-Hair Disorder", "Nose-hair Color Blindness", "Repeat OUCH Offender"] } },
  library: { hi: { ko: ["눈치 9단 방귀 장인", "무소음 타이밍 천재", "사서 뒷모습 감지 센서"], ja: ["空気読み9段おなら職人", "無音タイミングの天才", "司書の背中センサー"], en: ["9th-dan Stealth Tooter", "Silent Timing Genius", "Librarian-back Sensor"] }, lo: { ko: ["방귀 들킴 상습범", "눈치 로딩 지연증", "페이크에 속는 엉덩이"], ja: ["おならバレ常習犯", "空気読みロード遅延症", "フェイントにだまされるお尻"], en: ["Serial Toot Getter-caught", "Room-reading Lag", "Fooled-by-the-Fake Rear End"] } },
  elevator: { hi: { ko: ["엘리베이터 지배자", "닫힘 버튼 학살자", "숫자 찾기 레이더"], ja: ["エレベーター支配者", "閉ボタン虐殺者", "数字探しレーダー"], en: ["Elevator Overlord", "Door-close Button Destroyer", "Number-hunting Radar"] }, lo: { ko: ["문 닫혀서 계단행 증후군", "층 버튼 미아증", "아저씨 기다려주기 체질"], ja: ["ドアが閉まって階段行き症候群", "階ボタン迷子症", "おじさんを待ってあげる体質"], en: ["Doors-closed-take-the-stairs Syndrome", "Lost-among-Floor-Buttons", "Holds-the-Door-for-Uncles Constitution"] } },
  tissue: { hi: { ko: ["휴지 공장 폐업 유발자", "광속 콧물 대비 체질", "티슈 상자 파괴 증후군"], ja: ["ティッシュ工場倒産誘発者", "光速鼻水対策体質", "ティッシュ箱破壊症候群"], en: ["Tissue Factory Bankrupter", "Lightning Runny-Nose Responder", "Tissue Box Destruction Syndrome"] }, lo: { ko: ["한 장씩 아껴 쓰는 체질", "휴지 뽑기 절전 모드", "콧물보다 느린 손"], ja: ["1枚ずつ大事に使う体質", "ティッシュ引き省電力モード", "鼻水より遅い手"], en: ["One-Sheet-at-a-Time Saver", "Tissue-pulling Power-save Mode", "Hands Slower Than a Runny Nose"] } },
  ramen: { hi: { ko: ["라면 물 계량컵 인간", "550ml 절대 감각", "분식집 사장 체질"], ja: ["ラーメン水の計量カップ人間", "550ml絶対感覚", "屋台の店主体質"], en: ["Human Measuring Cup", "Perfect 550ml Sense", "Snack-bar Owner Constitution"] }, lo: { ko: ["한강 라면 증후군", "짜디짠 라면 체질", "물 조절 포기 선언"], ja: ["スープ大洪水症候群", "しょっぱすぎラーメン体質", "水加減あきらめ宣言"], en: ["Ramen Flood Syndrome", "Way-too-salty Constitution", "Gave Up on Water Levels"] } },
  radish: { hi: { ko: ["치킨무 수호천사", "그릇 무빙 장인", "뼈다귀 회피 본능"], ja: ["チキン大根の守護天使", "お皿ムーブ職人", "骨よけ本能"], en: ["Guardian Angel of Radish", "Bowl Movement Artisan", "Bone-dodging Instinct"] }, lo: { ko: ["청양고추 수집가", "치킨무 바닥 투하범", "뼈다귀 자석 그릇"], ja: ["青唐辛子コレクター", "チキン大根床落とし犯", "骨マグネット皿"], en: ["Hot Pepper Collector", "Radish-on-the-Floor Offender", "Bone-magnet Bowl"] } },
};
const DX_COMBO = [
  [(c) => c.has("library", "nosehair") && c.s.library >= 78 && c.s.nosehair <= 45, 70, { ko: ["눈치는 빠른데 손은 느린 증후군"], ja: ["空気は読めるのに手が遅い症候群"], en: ["Fast Read, Slow Hands Syndrome"] }],
  [(c) => c.has("library", "nosehair") && c.s.nosehair >= 78 && c.s.library <= 45, 70, { ko: ["손은 빠른데 눈치 없는 증후군"], ja: ["手は速いのに空気が読めない症候群"], en: ["Fast Hands, Zero Room-reading"] }],
  [(c) => c.has("tissue", "nosehair") && c.s.tissue >= 80 && c.s.nosehair >= 80, 70, { ko: ["코 관리 풀코스 증후군"], ja: ["鼻ケアフルコース症候群"], en: ["Full-course Nose Care Syndrome"] }],
  [(c) => c.has("hair", "ramen") && c.s.hair >= 78 && c.s.ramen >= 78, 72, { ko: ["인간 정밀 저울 증후군"], ja: ["人間精密はかり症候群"], en: ["Human Precision Scale Syndrome"] }],
  [(c) => c.has("nohole", "radish") && c.s.nohole >= 80 && c.s.radish >= 80, 70, { ko: ["피할 건 피하고 받을 건 받는 체질"], ja: ["よけるものはよけ、受けるものは受ける体質"], en: ["Dodge-What-You-Must, Catch-What-You-Can"] }],
  [(c) => c.has("burger", "bamboo") && c.s.burger >= 80 && c.s.bamboo >= 80, 68, { ko: ["주방 타이밍 귀신"], ja: ["キッチンのタイミングの鬼"], en: ["Kitchen Timing Demon"] }],
  [(c) => c.has("spotlight", "radish") && c.s.spotlight >= 80 && c.s.radish >= 80, 68, { ko: ["따라가기 집착 증후군"], ja: ["追いかけ執着症候群"], en: ["Chase Obsession Syndrome"] }],
  [(c) => c.has("butter", "radish") && c.s.butter <= 40 && c.s.radish <= 40, 68, { ko: ["주방 출입 금지 판정"], ja: ["キッチン立入禁止判定"], en: ["Banned From the Kitchen"] }],
  [(c) => c.has("lever", "chikuwa") && c.s.lever >= 80 && c.s.chikuwa >= 80, 68, { ko: ["지하 탐험가 체질"], ja: ["地下探検家体質"], en: ["Born Underground Explorer"] }],
];
const DX_AGE = [
  [-99, -15, { ko: ["피지컬 회춘 현상", "역노화 프로게이머 증후군", "시간 역행성 손놀림", "벤자민 버튼형 반사신경"], ja: ["フィジカル若返り現象", "逆老化プロゲーマー症候群", "時間逆行型の手さばき", "ベンジャミン・バトン型反射神経"], en: ["Physical Rejuvenation Phenomenon", "Reverse-aging Pro Gamer Syndrome", "Time-reversing Hands", "Benjamin Button Reflexes"] }],
  [-14, -6, { ko: ["손가락 현역 유지증", "만성 청춘 피지컬", "전성기 연장 증후군", "나이 착각 유발 반사신경"], ja: ["指先現役維持症", "慢性青春フィジカル", "全盛期延長症候群", "年齢詐称疑惑の反射神経"], en: ["Fingers Still in Prime", "Chronic Youthful Physique", "Extended Prime Syndrome", "Age-confusing Reflexes"] }],
  [-5, 5, { ko: ["연식 정상 운행증", "나이값 정확 피지컬", "표준 규격 게이머 증후군", "정시 출근형 반사신경"], ja: ["年式どおり正常運行症", "年相応ジャスト体質", "標準規格ゲーマー症候群", "定時出勤型反射神経"], en: ["Running Exactly to Spec", "Age-accurate Physique", "Standard-issue Gamer Syndrome", "Clock-in-on-time Reflexes"] }],
  [6, 14, { ko: ["초기 에이징 커브", "주말 한정 피지컬", "손목 워밍업 부족증", "프레임 드랍성 반응지연"], ja: ["初期エイジングカーブ", "週末限定フィジカル", "手首ウォームアップ不足症", "フレーム落ち型反応遅延"], en: ["Early Aging Curve", "Weekend-only Physique", "Wrist Warm-up Deficiency", "Frame-drop Reaction Lag"] }],
  [15, 99, { ko: ["급성 에이징 커브", "레트로 감성 피지컬", "슬로우 모션 생활증", "로딩 중 증후군", "추억 보정 필요 피지컬"], ja: ["急性エイジングカーブ", "レトロ感性フィジカル", "スローモーション生活症", "ローディング中症候群", "思い出補正が必要なフィジカル"], en: ["Acute Aging Curve", "Retro-vibe Physique", "Slow-motion Lifestyle Disorder", "Now-Loading Syndrome", "Nostalgia-filter-required Physique"] }],
];
const DX_SPECIAL = [
  [(c) => c.flags, 99, { ko: ["매크로 의심 손가락 (재검사 요망)"], ja: ["マクロ疑惑の指（要再検査）"], en: ["Suspected Macro Fingers (retest required)"] }],
  [(c) => c.total >= 90, 90, { ko: ["프로게이머 오인 증후군", "현역 국가대표 의심증"], ja: ["プロゲーマー誤認症候群", "現役代表選手疑惑症"], en: ["Mistaken-for-a-Pro Syndrome", "Suspected National Team Player"] }],
  [(c) => c.total <= 22, 88, { ko: ["절전 모드 게이머 증후군", "튜토리얼 재수강 권장증"], ja: ["省電力モードゲーマー症候群", "チュートリアル再受講推奨症"], en: ["Power-saving Gamer Syndrome", "Tutorial Retake Recommended"] }],
  [(c) => c.rank === 1 && c.of >= 3, 86, { ko: ["왕좌 고정 증후군", "단톡방 자랑 예정증"], ja: ["王座固定症候群", "グループチャット自慢予定症"], en: ["Throne-lock Syndrome", "Group-chat Bragging Imminent"] }],
  [(c) => c.rank && c.rank === c.of && c.of >= 3, 85, { ko: ["꼴찌 전용 특별 처방 대상", "분위기 메이커 과다증"], ja: ["最下位専用特別処方対象", "ムードメーカー過多症"], en: ["Last-place Special Prescription", "Mood-maker Overdose"] }],
  [(c) => c.delta >= 8, 84, { ko: ["급성 회복 기적 증후군", "재검사 각성 현상"], ja: ["急性回復ミラクル症候群", "再検査覚醒現象"], en: ["Miracle Recovery Syndrome", "Retest Awakening"] }],
  [(c) => c.delta <= -8, 83, { ko: ["컨디션 난조성 일시 퇴화", "어제의 나에게 패배증"], ja: ["コンディション不良型一時退化", "昨日の自分に負けた症"], en: ["Bad-day Temporary Regression", "Lost-to-Yesterday's-Me Disorder"] }],
  [(c) => c.n >= 5 && c.spread <= 16, 66, { ko: ["완벽 밸런스형 육각형 증후군", "평균의 신 강림증"], ja: ["完璧バランス六角形症候群", "平均の神降臨症"], en: ["Perfect Hexagon Syndrome", "Avatar of the Average"] }],
  [(c) => c.n >= 5 && c.spread >= 62, 66, { ko: ["극단적 편식 피지컬", "롤러코스터형 재능 분포"], ja: ["極端な偏食フィジカル", "ジェットコースター型の才能分布"], en: ["Extreme Picky-eater Physique", "Roller-coaster Talent Curve"] }],
];
DX_SPECIAL.push(...DX_COMBO);
const OPEN = [
  [85, { ko: ["검사 장비가 고장 난 줄 알았습니다. 다시 봐도 정상 수치를 넘었네요.", "측정 결과를 본 간호사가 사인을 받아 갔습니다.", "이 정도면 진단서가 아니라 추천서를 써 드려야 할 것 같습니다."], ja: ["検査機器が壊れたのかと思いました。見直しても正常値を超えています。", "測定結果を見た看護師がサインをもらっていきました。", "これは診断書ではなく推薦状を書くべきかもしれません。"], en: ["I thought the equipment was broken. Checked twice — you're off the charts.", "The nurse who saw your results asked for an autograph.", "Honestly, I should be writing you a recommendation letter, not a diagnosis."] }],
  [70, { ko: ["전반적으로 매우 건강한 게임 피지컬입니다.", "손가락과 눈이 서로 사이좋게 협업하고 있습니다.", "현역 게이머의 기운이 진료실까지 느껴집니다."], ja: ["全体的にとても健康なゲームフィジカルです。", "指と目が仲良く連携しています。", "現役ゲーマーのオーラが診察室まで伝わってきます。"], en: ["Overall, a very healthy gaming physique.", "Your fingers and eyes are collaborating beautifully.", "I can feel active-gamer energy from across the exam room."] }],
  [55, { ko: ["무난하게 잘 굴러가는 게임 피지컬입니다.", "큰 고장 없이 정상 운행 중인 손가락입니다.", "평균을 살짝 웃도는 안정적인 수치입니다."], ja: ["無難にしっかり動いているゲームフィジカルです。", "大きな故障もなく正常運行中の指です。", "平均を少し上回る安定した数値です。"], en: ["A gaming physique that's chugging along just fine.", "Fingers running normally, no major breakdowns.", "Stable numbers, slightly above average."] }],
  [40, { ko: ["몇몇 부품에서 삐걱거리는 소리가 들립니다.", "전원은 켜져 있으나 절전 모드가 의심됩니다.", "기본기는 있으나 예열이 조금 더 필요해 보입니다."], ja: ["いくつかの部品からきしむ音が聞こえます。", "電源は入っていますが省電力モードの疑いがあります。", "基礎はありますが、もう少しウォームアップが必要そうです。"], en: ["I'm hearing a few parts creak.", "The power is on, but I suspect power-saving mode.", "The fundamentals are there — you just need more warm-up."] }],
  [25, { ko: ["손가락이 아직 출근하지 않은 것 같습니다.", "검사실 기계가 조용히 걱정 섞인 효과음을 냈습니다.", "피지컬이 잠시 휴가 중인 것으로 보입니다."], ja: ["指がまだ出勤していないようです。", "検査室の機械が心配そうな効果音を小さく鳴らしました。", "フィジカルが少し休暇中のようです。"], en: ["Your fingers don't seem to have clocked in yet.", "The exam machine made a quietly worried beep.", "Your physique appears to be on vacation."] }],
  [0, { ko: ["측정기가 '다시 해 보세요'라고 속삭였습니다.", "오늘은 손가락이 파업을 선언한 날로 기록하겠습니다.", "이번 결과는 리허설로 치기로 합시다."], ja: ["測定器が「もう一度やってみて」とささやきました。", "今日は指がストライキを宣言した日として記録します。", "今回の結果はリハーサルということにしましょう。"], en: ["The meter whispered, \"Try again.\"", "I'll record today as the day your fingers went on strike.", "Let's call this one a rehearsal."] }],
];
const BEST_TXT = {
  spotlight: { ko: ["조명 유지율 {ratio}%. 막춤 아저씨가 감동해서 앵콜을 요청했습니다.", "순간이동한 아저씨를 평균 {rec}ms 만에 다시 찾았습니다. 무대 감독이 스카우트 제의를 했습니다."], ja: ["照明キープ率{ratio}%。変な踊りのおじさんが感動してアンコールを要求しました。", "瞬間移動したおじさんを平均{rec}msで再発見。舞台監督がスカウトしてきました。"], en: ["Spotlight kept {ratio}% of the time. The dancing uncle was so moved he asked for an encore.", "Found the teleporting uncle again in {rec}ms on average. A stage director wants to hire you."] },
  butter: { ko: ["프라이팬 {cov}%를 버터로 코팅. 이 팬에 부친 계란은 미슐랭 별을 받을 겁니다.", "버터를 {drops}번만 떨어뜨렸습니다. 손목에 수평계가 들어 있습니다."], ja: ["フライパンの{cov}%をバターでコーティング。このフライパンの目玉焼きはミシュランの星を取るでしょう。", "バターを落としたのは{drops}回だけ。手首に水平器が入っています。"], en: ["You coated {cov}% of the pan. Eggs fried in it will earn a Michelin star.", "Only {drops} butter drops. There's a spirit level in your wrist."] },
  hair: { ko: ["머리카락 {n}가닥을 도는 머리에 꽂았습니다. 아저씨가 거울 앞에서 울었습니다.", "{clear}단계 성공. 회전하는 두피도 당신 앞에선 멈춘 것 같습니다."], ja: ["回る頭に髪の毛を{n}本植えました。おじさんが鏡の前で泣きました。", "{clear}段階クリア。回る頭皮もあなたの前では止まって見えるようです。"], en: ["You planted {n} hairs on a spinning head. The uncle cried in front of the mirror.", "{clear} stages cleared. Even a spinning scalp looks still to you."] },
  chikuwa: { ko: ["치쿠와 구멍으로 {found}마리를 평균 {avg}ms 만에 찾아냈습니다. 어묵계의 셜록 홈즈입니다.", "좁은 시야에서도 콧수염을 놓치지 않습니다. 망원경 없이 별자리도 찾으실 듯합니다."], ja: ["ちくわの穴から{found}匹を平均{avg}msで発見。練り物界のシャーロック・ホームズです。", "狭い視野でもヒゲを見逃しません。望遠鏡なしで星座も見つけられそうです。"], en: ["Spotted {found} through a chikuwa in {avg}ms on average. The Sherlock Holmes of fish cakes.", "Even with tunnel vision, no mustache escapes you."] },
  nohole: { ko: ["30초 동안 홀인 {hits}번. 골프공들이 당신을 찾다가 지쳤습니다.", "아슬아슬하게 스친 공이 {near}번. 골프장 관리인이 기절했습니다."], ja: ["30秒間でホールイン{hits}回。ゴルフボールたちはあなたを探し疲れました。", "ギリギリでかすめたボール{near}回。グリーンキーパーが気絶しました。"], en: ["Only {hits} hole-ins in 30 seconds. The balls got tired of chasing you.", "{near} close shaves. The greenskeeper fainted."] },
  lever: { ko: ["레버 {span}개 순서를 기억했습니다. 지하 100층에서도 길을 잃지 않겠습니다.", "거꾸로 모드도 {rev}번 성공. 뇌가 되감기 기능을 지원합니다."], ja: ["レバー{span}本の順番を記憶。地下100階でも迷わないでしょう。", "逆モードも{rev}回成功。脳が巻き戻し機能に対応しています。"], en: ["Remembered {span} levers in order. You won't get lost even on B100.", "{rev} reverse rounds cleared. Your brain supports rewind."] },
  burger: { ko: ["버거 {n}층 완성. 입이 안 들어가는 건 손님 사정입니다.", "퍼펙트 정렬 {perfect}번. 패티들이 자로 잰 듯 줄을 섰습니다."], ja: ["バーガー{n}段完成。口に入らないのはお客様の事情です。", "パーフェクト整列{perfect}回。パティが定規で測ったように並びました。"], en: ["A {n}-layer burger. Whether it fits in a mouth is the customer's problem.", "{perfect} perfect drops. The patties lined up like they were measured with a ruler."] },
  bamboo: { ko: ["대나무 {h}마디 등반. 판다들이 당신을 우러러봅니다.", "쿵 {hits}번만으로 {h}마디. 가지가 당신을 피해 자랐습니다."], ja: ["竹を{h}節登りました。パンダたちが見上げています。", "ゴツン{hits}回だけで{h}節。枝のほうがよけて生えました。"], en: ["You climbed {h} joints. The pandas look up to you.", "{h} joints with only {hits} bonks. The branches grew around you."] },
  nosehair: { ko: ["흰 코털 {hit}가닥 제거. 코가 10년 젊어졌습니다.", "평균 {med}ms 만에 쏙. 족집게가 손의 일부입니다."], ja: ["白い鼻毛を{hit}本除去。鼻が10歳若返りました。", "平均{med}msでスポッ。毛抜きが手の一部です。"], en: ["{hit} white nose hairs removed. Your nose is 10 years younger.", "Plucked in {med}ms on average. The tweezers are part of your hand."] },
  library: { ko: ["사서가 돌아선 지 {med}ms 만에 뿡. 아무도 눈치채지 못했습니다.", "들킨 횟수 {comm}번. 도서관의 조용한 암살자입니다."], ja: ["司書が振り向いて{med}msでプッ。誰も気づきませんでした。", "バレた回数{comm}回。図書館の静かな暗殺者です。"], en: ["Tooted {med}ms after she turned. No one suspected a thing.", "Busted only {comm} times. The silent assassin of the library."] },
  elevator: { ko: ["버튼 하나에 {avg}ms. 엘리베이터 문이 당신을 기다렸습니다.", "숫자 버튼 찾기 {done}판 성공. 아저씨가 계단으로 갔습니다."], ja: ["ボタン1つに{avg}ms。エレベーターのドアがあなたを待ちました。", "数字ボタン探し{done}回成功。おじさんは階段で行きました。"], en: ["{avg}ms per button. The elevator doors waited for YOU.", "{done} rounds cleared. The running uncle had to take the stairs."] },
  tissue: { ko: ["10초에 휴지 {n}장. 휴지 회사 주가가 올랐습니다.", "초당 {tps}장 — 감기 걸려도 걱정 없는 손입니다."], ja: ["10秒でティッシュ{n}枚。ティッシュ会社の株価が上がりました。", "毎秒{tps}枚 — 風邪をひいても安心の手です。"], en: ["{n} tissues in 10 seconds. Tissue company stocks just went up.", "{tps} per second — your hands are ready for any cold."] },
  ramen: { ko: ["물 높이 딱 맞춤 {perfect}번. 계량컵이 실직했습니다.", "눈대중이 저울보다 정확합니다. 라면 맛이 보장된 손입니다."], ja: ["水位ぴったり{perfect}回。計量カップが失業しました。", "目分量がはかりより正確。ラーメンの味が保証された手です。"], en: ["{perfect} perfect water lines. Measuring cups are out of a job.", "Your eyeball beats a scale. Your ramen is guaranteed delicious."] },
  radish: { ko: ["치킨무 {got}개 구출. 치킨 먹을 자격이 충분합니다.", "꽝은 {bad}개뿐. 그릇이 뼈다귀를 알아서 피합니다."], ja: ["チキン大根{got}個救出。チキンを食べる資格は十分です。", "ハズレは{bad}個だけ。お皿が勝手に骨をよけます。"], en: ["Rescued {got} radish cubes. You've earned your fried chicken.", "Only {bad} bad catches. Your bowl dodges bones on its own."] },
};
const WORST_TXT = {
  spotlight: { ko: ["다만 조명 유지율 {ratio}%로, 관객들은 주로 어둠을 감상했습니다.", "스포트라이트가 아저씨 대신 바닥을 열심히 비췄습니다."], ja: ["ただし照明キープ率{ratio}%で、観客は主に暗闇を鑑賞しました。", "スポットライトがおじさんの代わりに床を熱心に照らしました。"], en: ["That said, only {ratio}% spotlight — the audience mostly enjoyed darkness.", "The spotlight lovingly lit up the floor instead of the uncle."] },
  butter: { ko: ["다만 버터가 {drops}번 탈출했습니다. 가스레인지 청소는 셀프입니다.", "프라이팬 {cov}%만 칠해져, 계란이 팬에 눌어붙을 예정입니다."], ja: ["ただしバターが{drops}回脱走しました。コンロ掃除はセルフです。", "フライパンは{cov}%しか塗れず、目玉焼きがこびりつく予定です。"], en: ["That said, the butter escaped {drops} times. Stove cleanup is self-service.", "Only {cov}% buttered — your eggs are going to stick."] },
  hair: { ko: ["다만 머리카락끼리 {fails}번 부딪혔습니다. 아저씨 머리에서 털싸움이 났습니다.", "한 가닥 입혼에서 혼은 담겼으나 자리는 이미 차 있었습니다."], ja: ["ただし髪の毛同士が{fails}回ぶつかりました。おじさんの頭で毛の喧嘩が起きました。", "一毛入魂で、魂は込もりましたが場所はもう埋まっていました。"], en: ["That said, hairs collided {fails} times. A hair fight broke out on his head.", "Plenty of soul, but the spot was already taken."] },
  chikuwa: { ko: ["다만 치쿠와 속에서 {wrong}번 엉뚱한 걸 눌렀습니다. 어묵 냄새에 취한 것 같습니다.", "콧수염 슬라임이 치쿠와 밖에서 손을 흔들었지만 못 보셨습니다."], ja: ["ただしちくわの中で{wrong}回違うものを押しました。練り物の香りに酔ったようです。", "ヒゲのスライムがちくわの外で手を振っていましたが、見えませんでした。"], en: ["That said, you tapped the wrong thing {wrong} times — fish-cake fumes, perhaps.", "The mustache slime waved at you from outside the tube. You missed it."] },
  nohole: { ko: ["다만 {sec}초 만에 공 3개가 쏙쏙쏙. 홀이 공을 너무 좋아합니다.", "홀인 금지 골프에서 홀인을 너무 많이 하셨습니다."], ja: ["ただし{sec}秒でボールが3つスポスポスポ。ホールがボールを好きすぎます。", "ホールイン禁止ゴルフで、ホールインしすぎました。"], en: ["That said, three balls dropped in by {sec}s. Your hole loves balls a little too much.", "Too many hole-ins in No Hole-in-One Golf."] },
  lever: { ko: ["다만 레버 기억은 {span}개에서 멈췄습니다. 지하 3층에서 구조 요청이 왔습니다.", "거꾸로 모드에서 뇌가 잠시 역주행했습니다."], ja: ["ただしレバー記憶は{span}本で止まりました。地下3階から救助要請が来ています。", "逆モードで脳が一時逆走しました。"], en: ["That said, your lever memory stopped at {span}. A rescue call came from B3.", "Your brain briefly drove the wrong way in reverse mode."] },
  burger: { ko: ["다만 버거가 {n}층에서 무너졌습니다. 소스가 바닥을 장식했습니다.", "버거 탑이 피사의 사탑보다 더 기울었습니다."], ja: ["ただしバーガーは{n}段で崩れました。ソースが床を飾りました。", "バーガータワーがピサの斜塔より傾きました。"], en: ["That said, the burger collapsed at {n} layers. The sauce decorated the floor.", "Your burger tower leaned harder than Pisa."] },
  bamboo: { ko: ["다만 {h}마디에서 멈췄습니다. 판다는 아직 땅이 그립습니다.", "대나무 오르기에서 가지에 {hits}번 박치기했습니다."], ja: ["ただし{h}節で止まりました。パンダはまだ地面が恋しいようです。", "竹のぼりで枝に{hits}回頭突きしました。"], en: ["That said, you stopped at {h} joints. The panda still misses the ground.", "You headbutted branches {hits} times on the climb."] },
  nosehair: { ko: ["다만 검은 코털을 {ouch}번 뽑아 '아야!'가 울려 퍼졌습니다.", "흰 코털이 {of}가닥 중 {hit}가닥만 뽑혔습니다. 코가 여전히 할아버지입니다."], ja: ["ただし黒い鼻毛を{ouch}回抜き、「痛っ！」が響き渡りました。", "白い鼻毛は{of}本中{hit}本だけ。鼻はまだおじいちゃんです。"], en: ["That said, you yanked {ouch} black hairs — the OUCHes echoed.", "Only {hit} of {of} white hairs. Your nose is still a grandpa."] },
  library: { ko: ["다만 {comm}번 들켜서 도서관 출입 정지 위기입니다.", "사서가 돌아선 걸 {med}ms 뒤에야 알아챘습니다. 기회가 이미 지나갔습니다."], ja: ["ただし{comm}回バレて、図書館出入り禁止の危機です。", "司書が振り向いたことに気づいたのは{med}ms後。チャンスはもう過ぎました。"], en: ["That said, you got caught {comm} times — library ban incoming.", "You noticed she turned only {med}ms later. The moment had passed."] },
  elevator: { ko: ["다만 틀린 버튼 {wrong}번. 엘리베이터가 모든 층에 섭니다.", "엘리베이터 문이 아저씨 얼굴 앞에서 다시 열렸습니다."], ja: ["ただし間違いボタン{wrong}回。エレベーターが全階に止まります。", "エレベーターのドアがおじさんの目の前で再び開きました。"], en: ["That said, {wrong} wrong buttons. The elevator now stops at every floor.", "The doors reopened right in front of the uncle's face."] },
  tissue: { ko: ["다만 휴지는 {n}장뿐. 콧물이 먼저 떨어지겠습니다.", "휴지 뽑기에서 손가락이 아직 잠에서 덜 깼습니다."], ja: ["ただしティッシュは{n}枚だけ。鼻水が先に垂れそうです。", "ティッシュ引きで指がまだ寝ぼけていました。"], en: ["That said, only {n} tissues — the drip will win this race.", "Your fingers were still half asleep for the tissue rush."] },
  ramen: { ko: ["다만 라면이 {over}번 넘쳤습니다. 오늘 메뉴는 라면 수프 국입니다.", "물 조절 검사에서 한강 라면이 탄생했습니다."], ja: ["ただしラーメンが{over}回あふれました。今日のメニューはラーメンスープ鍋です。", "水加減検査で、スープの海ラーメンが誕生しました。"], en: ["That said, the pot overflowed {over} times. Today's special: ramen soup lake.", "The water test produced a ramen swimming pool."] },
  radish: { ko: ["다만 뼈다귀·고추를 {bad}개 받았습니다. 치킨무 그릇이 위험물 보관함이 됐습니다.", "치킨무가 {of}개 중 {got}개만 살아남았습니다."], ja: ["ただし骨・唐辛子を{bad}個受けました。チキン大根の皿が危険物入れになりました。", "チキン大根は{of}個中{got}個しか生き残れませんでした。"], en: ["That said, you caught {bad} bones and peppers. Your radish bowl is now a hazmat bin.", "Only {got} of {of} radish cubes survived."] },
};
const AGE_TXT = [
  [-99, -8, { ko: ["실제 나이보다 {gap}살 젊은 손가락을 갖고 계십니다.", "피지컬 시계가 {gap}년 거꾸로 돌고 있습니다."], ja: ["実年齢より{gap}歳若い指をお持ちです。", "フィジカル時計が{gap}年逆回転しています。"], en: ["Your fingers are {gap} years younger than you are.", "Your physical clock is running {gap} years backward."] }],
  [-7, 3, { ko: ["실제 나이와 피지컬 나이가 거의 같습니다. 정직한 손가락입니다.", "나이와 피지컬이 사이좋게 발맞춰 걷고 있습니다."], ja: ["実年齢とフィジカル年齢がほぼ同じです。正直な指です。", "年齢とフィジカルが仲良く足並みをそろえています。"], en: ["Your real age and physical age almost match. Honest fingers.", "Your age and your physique are walking in step."] }],
  [4, 12, { ko: ["피지컬이 실제보다 {gap}살 정도 먼저 달려갔습니다. 스트레칭이 필요합니다.", "손가락 연식이 {gap}년쯤 앞서 있습니다. 예열 후 재검사를 권합니다."], ja: ["フィジカルが実年齢より{gap}歳ほど先を走っています。ストレッチが必要です。", "指の年式が{gap}年ほど先行しています。ウォームアップ後の再検査をおすすめします。"], en: ["Your physique ran about {gap} years ahead. Time to stretch.", "Your fingers are about {gap} years ahead. Warm up and retest."] }],
  [13, 99, { ko: ["피지컬 나이가 {gap}살 앞서 있지만, 오늘 컨디션 탓일 가능성이 큽니다.", "검사 수치가 {gap}년 먼저 나이를 먹었습니다. 충분한 휴식 후 다시 오세요."], ja: ["フィジカル年齢が{gap}歳先行していますが、今日の体調のせいの可能性が高いです。", "検査数値が{gap}年先に年をとりました。十分休んでからまたどうぞ。"], en: ["Your physical age is {gap} years ahead, but today's condition is likely to blame.", "Your numbers aged {gap} years early. Rest up and come back."] }],
];
const RANK_TXT = {
  first: { ko: "함께 검사한 {of}명 중 1위. 오늘 이 병동의 주인공입니다.", ja: "一緒に検査した{of}人中1位。今日のこの病棟の主役です。", en: "#1 of {of}. You're the star of this ward today." },
  last: { ko: "함께 검사한 {of}명 중 {rank}위. 다음 회진 때 역전을 노려 봅시다.", ja: "一緒に検査した{of}人中{rank}位。次の回診で逆転を狙いましょう。", en: "#{rank} of {of}. Let's aim for a comeback at the next rounds." },
  mid: { ko: "함께 검사한 {of}명 중 {rank}위로 중간 이상의 존재감을 보였습니다.", ja: "一緒に検査した{of}人中{rank}位で、しっかり存在感を見せました。", en: "Placed #{rank} of {of} — a solid showing." },
  up: { ko: "지난 검사보다 {d}점 올랐습니다. 회복세가 뚜렷합니다.", ja: "前回より{d}点アップ。回復傾向がはっきりしています。", en: "Up {d} points from last time. Clear signs of recovery." },
  down: { ko: "지난 검사보다 {d}점 내려갔습니다. 컨디션 탓으로 보입니다.", ja: "前回より{d}点ダウン。コンディションのせいでしょう。", en: "Down {d} points from last time. Probably just an off day." },
};
const RX = {
  reaction: { ko: ["처방: 하루 3번 '기다렸다 누르기' 훈련, 식후 30분.", "처방: 신호등 앞에서 마음속으로 반응 연습하기."], ja: ["処方：1日3回「待ってから押す」訓練、食後30分。", "処方：信号待ちの間に心の中で反応練習。"], en: ["Rx: \"wait, then press\" drills, 3 times a day, 30 min after meals.", "Rx: practice reacting in your head at every traffic light."] },
  memory: { ko: ["처방: 매일 아침 전화번호 하나 외우기.", "처방: 상대 스킬 쿨타임을 소리 내어 세어 보기."], ja: ["処方：毎朝電話番号を1つ覚える。", "処方：相手のスキルのクールタイムを声に出して数える。"], en: ["Rx: memorize one phone number every morning.", "Rx: count enemy cooldowns out loud."] },
  dexterity: { ko: ["처방: 손가락 스트레칭 10회 후 연타 복용.", "처방: 키보드와 친해지는 시간 하루 10분."], ja: ["処方：指ストレッチ10回の後に連打を服用。", "処方：キーボードと仲良くなる時間を1日10分。"], en: ["Rx: 10 finger stretches, then take one dose of tapping.", "Rx: 10 minutes a day getting friendly with your keyboard."] },
  judgment: { ko: ["처방: 누르기 전에 반 박자 참기, 하루 20회.", "처방: '지금 들어가도 되나?' 세 번 묻고 진입하기."], ja: ["処方：押す前に半拍我慢、1日20回。", "処方：「今入っていい？」と3回自問してから突入。"], en: ["Rx: wait half a beat before pressing, 20 times a day.", "Rx: ask \"should I go in?\" three times before diving."] },
  focus: { ko: ["처방: 알림 끄고 한 판에만 집중하기.", "처방: 게임 중 간식 섭취 금지 (집중력 보호)."], ja: ["処方：通知をオフにして1試合に集中。", "処方：ゲーム中のおやつ禁止（集中力保護のため）。"], en: ["Rx: turn off notifications and focus on one match.", "Rx: no snacks during games (to protect your focus)."] },
  aim: { ko: ["처방: 마우스 감도 점검 및 패드 청소.", "처방: 에임 연습장 하루 5분 복용."], ja: ["処方：マウス感度の点検とマウスパッドの掃除。", "処方：エイム練習場を1日5分服用。"], en: ["Rx: check your mouse sensitivity and clean your pad.", "Rx: one 5-minute dose of aim training daily."] },
  rhythm: { ko: ["처방: 좋아하는 노래에 맞춰 책상 두드리기.", "처방: 메트로놈과 화해하기."], ja: ["処方：好きな曲に合わせて机をたたく。", "処方：メトロノームと仲直りする。"], en: ["Rx: drum on your desk to your favorite song.", "Rx: make peace with the metronome."] },
  evasion: { ko: ["처방: 날아오는 것은 일단 피하고 보기.", "처방: 무빙 연습 — 제자리 서 있기 금지."], ja: ["処方：飛んでくるものはとりあえず避ける。", "処方：ムーブ練習 — その場に立ち止まるの禁止。"], en: ["Rx: if it's flying at you, dodge first, ask later.", "Rx: movement practice — no standing still."] },
  sense: { ko: ["처방: 30초마다 미니맵 한 번씩 보기.", "처방: 화면 가운데만 보지 말고 가장자리도 훑기."], ja: ["処方：30秒ごとにミニマップを1回見る。", "処方：画面の中央だけでなく端も見渡す。"], en: ["Rx: glance at the minimap every 30 seconds.", "Rx: scan the screen edges, not just the center."] },
};
const GENRE = {
  reaction: { ko: ["격투 게임", "FPS"], ja: ["格闘ゲーム", "FPS"], en: ["Fighting games", "FPS"] },
  memory: { ko: ["퍼즐", "실시간 전략"], ja: ["パズル", "リアルタイムストラテジー"], en: ["Puzzle", "Real-time strategy"] },
  dexterity: { ko: ["MOBA", "리듬 게임"], ja: ["MOBA", "リズムゲーム"], en: ["MOBA", "Rhythm games"] },
  judgment: { ko: ["카드 전략", "턴제 전략"], ja: ["カードゲーム", "ターン制ストラテジー"], en: ["Card strategy", "Turn-based strategy"] },
  focus: { ko: ["로그라이크", "퍼즐"], ja: ["ローグライク", "パズル"], en: ["Roguelike", "Puzzle"] },
  aim: { ko: ["FPS", "슈팅"], ja: ["FPS", "シューティング"], en: ["FPS", "Shooters"] },
  rhythm: { ko: ["리듬 게임", "댄스"], ja: ["リズムゲーム", "ダンス"], en: ["Rhythm games", "Dance"] },
  evasion: { ko: ["탄막 슈팅", "액션 RPG"], ja: ["弾幕シューティング", "アクションRPG"], en: ["Bullet hell", "Action RPG"] },
  sense: { ko: ["배틀로얄", "FPS"], ja: ["バトロワ", "FPS"], en: ["Battle royale", "FPS"] },
};
const RETEST = {
  ko: ["충분히 자고 일어난 뒤 재검사하면 수치가 달라질 수 있습니다.", "따뜻한 손으로 다시 검사하면 숨은 피지컬이 깨어날 수 있습니다.", "1주일 뒤 같은 시간에 재검사를 권장합니다.", "친구와 함께 검사하면 승부욕 때문에 수치가 오르는 경향이 있습니다.", "커피 한 잔 후 재검사 시 반응속도 변화를 관찰해 보세요.", "오늘 기록을 기억해 두고 한 달 뒤 변화를 비교해 보세요.", "모바일과 PC 결과는 따로 비교하는 것이 정확합니다.", "기록 갱신은 보통 세 번째 검사에서 일어납니다."],
  ja: ["ぐっすり眠った後に再検査すると数値が変わるかもしれません。", "温かい手で再検査すると眠っていたフィジカルが目覚めるかもしれません。", "1週間後の同じ時間に再検査をおすすめします。", "友達と一緒に検査すると負けず嫌いで数値が上がる傾向があります。", "コーヒーを1杯飲んでから再検査して、反応速度の変化を観察してみてください。", "今日の記録を覚えておいて、1か月後と比べてみてください。", "モバイルとPCの結果は別々に比べるのが正確です。", "記録更新はたいてい3回目の検査で起こります。"],
  en: ["Retesting after a good night's sleep may change your numbers.", "Warm hands may awaken your hidden physique — try again.", "We recommend a retest one week from now, same time of day.", "Testing with friends tends to boost scores out of pure competitiveness.", "Try retesting after a cup of coffee and watch your reaction time.", "Remember today's record and compare it a month from now.", "Compare mobile and PC results separately for accuracy.", "Personal bests usually happen on the third try."],
};
const FLAG_RETEST = { ko: "일부 기록이 비정상 입력으로 감지되어 재검사를 권장합니다.", ja: "一部の記録が異常な入力として検出されたため、再検査をおすすめします。", en: "Some records were flagged as abnormal input — a retest is recommended." };
// 특이 기록: [템플릿 번호, 세기] — 글자는 HL_TX에서 언어별로
const HIGHLIGHT = {
  spotlight: (m) => m.ratio >= 90 ? [0, m.ratio - 70] : m.ratio <= 30 ? [1, -(40 - m.ratio) / 2] : null,
  butter: (m) => m.cov >= 85 ? [0, m.cov - 65] : m.drops >= 3 ? [1, -m.drops * 3] : null,
  hair: (m) => m.clear >= 5 ? [0, 26] : m.clear === 0 && m.n != null ? [1, -8] : null,
  chikuwa: (m) => m.found === m.of && m.avg && m.avg <= 1800 ? [0, (2500 - m.avg) / 60] : m.found <= 2 ? [1, -(5 - m.found) * 3] : null,
  nohole: (m) => !m.dead && m.hits === 0 ? [0, 25] : m.dead && m.sec < 12 ? [1, -(12 - m.sec)] : null,
  lever: (m) => m.span >= 8 ? [0, m.span * 2] : m.span <= 3 ? [1, -6] : null,
  burger: (m) => m.n >= 16 ? [0, 22 + m.perfect] : m.n <= 4 ? [1, -(6 - m.n) * 3] : null,
  bamboo: (m) => m.h >= 110 ? [0, m.h / 5] : m.h != null && m.h <= 20 ? [1, -8] : null,
  nosehair: (m) => m.of && m.hit >= m.of * 0.9 ? [0, m.hit] : m.ouch >= 4 ? [1, -m.ouch * 3] : null,
  library: (m) => m.comm === 0 && m.omit === 0 && m.med ? [0, 15 + Math.max(0, (400 - m.med) / 20)] : m.comm >= 3 ? [1, -m.comm * 4] : null,
  elevator: (m) => m.avg && m.avg <= 450 && m.done === 3 ? [0, (700 - m.avg) / 12] : m.done === 0 ? [1, -12] : null,
  tissue: (m) => m.tps >= 10 ? [0, m.tps * 2] : m.tps && m.tps <= 4 ? [1, -m.tps] : null,
  ramen: (m) => m.perfect >= 2 ? [0, m.perfect * 7] : m.over >= 1 ? [1, -m.over * 6] : null,
  radish: (m) => m.of && m.got >= m.of * 0.9 && m.bad === 0 ? [0, 22] : m.bad >= 4 ? [1, -m.bad * 3] : null,
};
const HL_TX = {
  spotlight: { ko: ["조명 유지 {ratio}% (조명감독급)", "조명 유지 {ratio}% (관객석 비춤)"], ja: ["照明キープ{ratio}%（照明監督級）", "照明キープ{ratio}%（客席を照らした）"], en: ["Spotlight kept {ratio}% (director-level)", "Spotlight kept {ratio}% (lit the audience)"] },
  butter: { ko: ["프라이팬 {cov}% 버터 코팅", "버터 {drops}번 투척"], ja: ["フライパン{cov}%バターコーティング", "バター{drops}回投てき"], en: ["{cov}% of the pan buttered", "Butter thrown overboard {drops}x"] },
  hair: { ko: ["도는 머리 5단계 전부 성공", "머리카락 {n}가닥에서 털싸움 발생"], ja: ["回る頭5段階すべてクリア", "髪の毛{n}本で毛の喧嘩発生"], en: ["All 5 spinning-head stages cleared", "Hair fight after {n} hairs"] },
  chikuwa: { ko: ["치쿠와 속 5마리 평균 {avg}ms 발견", "콧수염 슬라임 {found}/{of}만 발견"], ja: ["ちくわの中で5匹を平均{avg}msで発見", "ヒゲのスライム{found}/{of}しか発見できず"], en: ["All 5 found in {avg}ms on average", "Only {found}/{of} mustache slimes found"] },
  nohole: { ko: ["골프공 30초 무피격 완주", "{sec}초 만에 홀인 3번"], ja: ["ゴルフボール30秒ノーダメージ完走", "{sec}秒でホールイン3回"], en: ["30s with zero hole-ins", "3 hole-ins by {sec}s"] },
  lever: { ko: ["레버 {span}개 순서 완벽 기억", "레버 {span}개에서 길 잃음"], ja: ["レバー{span}本の順番を完璧に記憶", "レバー{span}本で迷子"], en: ["Perfectly recalled {span} levers", "Got lost at {span} levers"] },
  burger: { ko: ["버거 16층 완공 (퍼펙트 {perfect})", "버거 {n}층에서 붕괴"], ja: ["バーガー16段完成（パーフェクト{perfect}）", "バーガー{n}段で崩壊"], en: ["16-layer burger complete ({perfect} perfect)", "Burger collapsed at {n} layers"] },
  bamboo: { ko: ["대나무 {h}마디 등반", "{h}마디에서 추락"], ja: ["竹{h}節登頂", "{h}節で落下"], en: ["Climbed {h} bamboo joints", "Fell at {h} joints"] },
  nosehair: { ko: ["흰 코털 {hit}/{of} 싹쓸이", "검은 코털 {ouch}번 '아야!'"], ja: ["白い鼻毛{hit}/{of}を一掃", "黒い鼻毛で{ouch}回「痛っ！」"], en: ["Swept {hit}/{of} white nose hairs", "{ouch} black-hair OUCHes"] },
  library: { ko: ["방귀 한 번도 안 들킴 ({med}ms)", "도서관에서 {comm}번 들킴"], ja: ["おなら一度もバレず（{med}ms）", "図書館で{comm}回バレた"], en: ["Never caught tooting ({med}ms)", "Caught {comm} times in the library"] },
  elevator: { ko: ["버튼당 {avg}ms 광클", "엘리베이터 문 3번 다 닫힘"], ja: ["1ボタン{avg}msの連打", "エレベーターのドアが3回とも閉まった"], en: ["{avg}ms per button", "The doors closed all 3 times"] },
  tissue: { ko: ["10초에 휴지 {n}장 (초당 {tps}장)", "휴지 {n}장 (절전 모드)"], ja: ["10秒でティッシュ{n}枚（毎秒{tps}枚）", "ティッシュ{n}枚（省電力モード）"], en: ["{n} tissues in 10s ({tps}/s)", "Only {n} tissues (power-save mode)"] },
  ramen: { ko: ["라면 물 딱 맞춤 {perfect}번", "라면 {over}번 넘침"], ja: ["ラーメンの水ぴったり{perfect}回", "ラーメン{over}回あふれ"], en: ["{perfect} perfect ramen water lines", "Ramen overflowed {over}x"] },
  radish: { ko: ["치킨무 {got}/{of} 무사 구출", "뼈다귀·고추 {bad}개 수집"], ja: ["チキン大根{got}/{of}を無事救出", "骨・唐辛子を{bad}個コレクション"], en: ["Rescued {got}/{of} radish cubes", "Collected {bad} bones & peppers"] },
};
export function hlText(h, lang) { return fill(pk(HL_TX[h.test], lang)[h.k], h.m); }

export function highlights(results, lang = "ko") {
  const out = [];
  for (const [tid, r] of Object.entries(results)) {
    const m = r.m || {};
    const h = HIGHLIGHT[tid]?.(m);
    if (h) out.push({ test: tid, k: h[0], m, power: h[1], text: fill(pk(HL_TX[tid], lang)[h[0]], m) });
  }
  return out.sort((a, b) => Math.abs(b.power) - Math.abs(a.power));
}

const pickI = (R, n) => Math.floor(R() * n);
/**
 * 진단 생성 — 같은 입력·같은 seed면 언어만 달라도 같은 선택(목록 순서가 세 언어 동일)
 * @param {object} o { results: {tid:{score,m,flags}}, age, gender, seed, rank?, of?, prev?: {total, phys}, lang? }
 */
export function diagnose(o) {
  const lang = lg(o.lang);
  const R = rng((o.seed >>> 0) ^ 0x9e3779b9);
  const res = o.results || {};
  const s = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.score]));
  const ids = Object.keys(s);
  const total = totalScore(s);
  const phys = Number.isFinite(o.phys) ? o.phys : physicalAge(total, o.device);   // 저장된 결과 다시 그릴 땐 저장된 나이 그대로
  const age = o.age;
  const diff = phys - age;
  const ab = abilities(s);
  const abSorted = ABILITY_IDS.filter((a) => ab[a] !== null).sort((a, b) => ab[b] - ab[a]);
  const sorted = [...ids].sort((a, b) => s[b] - s[a]);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const flags = ids.some((k) => res[k].flags?.length);
  const ctx = {
    s, total, n: ids.length, flags, rank: o.rank || 0, of: o.of || 0,
    delta: o.prev ? total - o.prev.total : 0,
    spread: ids.length ? s[best] - s[worst] : 0,
    has: (...k) => k.every((x) => Number.isFinite(s[x])),
  };
  // 진단명 후보
  const cand = [];
  for (const [cond, pr, names] of DX_SPECIAL) if (cond(ctx)) cand.push({ pr: pr + R() * 3, names });
  if (best && s[best] >= 82) cand.push({ pr: 60 + (s[best] - 82) + R() * 6, names: DX_TEST[best].hi });
  if (worst && s[worst] <= 42) cand.push({ pr: 58 + (42 - s[worst]) * 0.6 + R() * 6, names: DX_TEST[worst].lo });
  const ageRow = DX_AGE.find(([lo, hi]) => diff >= lo && diff <= hi);
  cand.push({ pr: 55 + Math.min(25, Math.abs(diff)) + R() * 6, names: ageRow[2] });
  cand.sort((a, b) => b.pr - a.pr);
  const ti = pickI(R, cand[0].names.ko.length);
  const title = pk(cand[0].names, lang)[ti];
  const titleKo = cand[0].names.ko[ti];
  let sub = null;
  if (cand[1]) {
    let si = pickI(R, cand[1].names.ko.length);
    if (cand[1].names === cand[0].names && si === ti) si = (si + 1) % cand[1].names.ko.length;
    sub = pk(cand[1].names, lang)[si];
  }
  const code = `G-${(hashSeed(titleKo) % 90 + 10)}.${Math.abs(diff) % 10}`;
  // 게이머 유형
  let type;
  if (total < 30 || !abSorted.length) { const t = pk(TYPE_LOW, lang); type = { name: t[0], desc: t[1], main: abSorted[0] || null }; }
  else {
    const a1 = abSorted[0], a2 = abSorted[1] || abSorted[0];
    const noun = pk(TYPE_NOUN[a1], lang), adj = TYPE_ADJ[a2][lang];
    type = { name: `${a1 === a2 ? "" : adj + (lang === "ja" ? "" : " ")}${noun[0]}`, desc: noun[1], main: a1 };
  }
  // 의사 소견
  const op = [];
  const openRow = OPEN.find(([lo]) => total >= lo)[1];
  op.push(pk(openRow, lang)[pickI(R, openRow.ko.length)]);
  if (best && s[best] >= 55) op.push(fill(pk(BEST_TXT[best], lang)[pickI(R, BEST_TXT[best].ko.length)], res[best].m));
  if (worst && worst !== best && s[worst] < 62) op.push(fill(pk(WORST_TXT[worst], lang)[pickI(R, WORST_TXT[worst].ko.length)], res[worst].m));
  const gap = Math.abs(diff);
  const ageTx = AGE_TXT.find(([lo, hi]) => diff >= lo && diff <= hi)[2];
  const ageLine = op.length;
  op.push(fill(pk(ageTx, lang)[pickI(R, ageTx.ko.length)], { gap }));
  if (o.rank && o.of >= 2) op.push(fill(RANK_TXT[o.rank === 1 ? "first" : o.rank === o.of ? "last" : "mid"][lang], { rank: o.rank, of: o.of }));
  if (o.prev && Math.abs(ctx.delta) >= 3) op.push(fill(RANK_TXT[ctx.delta > 0 ? "up" : "down"][lang], { d: Math.abs(ctx.delta) }));
  const weakAb = abSorted[abSorted.length - 1];
  if (weakAb) op.push(pk(RX[weakAb], lang)[pickI(R, RX[weakAb].ko.length)]);
  const genres = [];
  for (const a of abSorted.slice(0, 3)) for (const g of pk(GENRE[a], lang)) if (!genres.includes(g) && genres.length < 3) genres.push(g);
  const rIdx = pickI(R, RETEST.ko.length);
  const v = verdictOf(diff);
  return {
    total, phys, age, diff, verdict: { ...v, ...verdictText(v.key, lang) }, ab, scores: s,
    best: best ? { id: best, name: testName(best, lang), score: s[best] } : null,
    worst: worst ? { id: worst, name: testName(worst, lang), score: s[worst] } : null,
    title, sub, code, type, opinion: op, genres,
    retest: flags ? FLAG_RETEST[lang] : pk(RETEST, lang)[rIdx],
    highlights: highlights(res, lang).slice(0, 3).map((h) => h.text),
    flagged: flags, lang, ageLine,
    // 다른 언어로 다시 만들 때 필요한 값
    seed: o.seed >>> 0, rank: o.rank || 0, of: o.of || 0, prevTotal: o.prev ? o.prev.total : null,
  };
}

// 저장된 결과(row) → 보는 사람 언어의 진단문으로 다시 만들기 (숫자는 그대로)
export function localizeResult(r, lang) {
  if (!r?.diag || lg(lang) === (r.diag.lang || "ko")) return r;
  if (r.age == null || r.diag.seed == null) {   // 나이 비공개 등으로 다시 못 만들면 저장된 진단명·유형만 바꿈
    const t = r.diag.i18n?.[lg(lang)];
    return t ? { ...r, diag: { ...r.diag, title: t.title, sub: t.sub, type: { ...r.diag.type, name: t.type } } } : r;
  }
  const results = {};
  for (const [t, sc] of Object.entries(r.scores || {})) results[t] = { score: sc, m: r.metrics?.[t]?.m || {}, flags: r.metrics?.[t]?.flags || [] };
  const d = diagnose({ results, age: r.age, gender: r.gender, seed: r.diag.seed, rank: r.diag.rank, of: r.diag.of, prev: r.diag.prevTotal != null ? { total: r.diag.prevTotal } : null, lang, device: r.device, phys: Number.isFinite(r.phys) ? r.phys : undefined });
  return { ...r, diag: d };
}

// =========================================================
// 5) 멀티 단체 분석 — players: [{id, nick, age, results:{tid:{score,m}}, total, phys}]
// =========================================================
const LAST_RX = {
  ko: ["꼴찌 특별 처방: 오늘 밤은 손가락에게 휴가를 주세요.", "꼴찌 특별 처방: 1위에게 비법을 전수받는 수업료는 음료 한 잔입니다.", "꼴찌 특별 처방: 다음 판은 '컨디션 핑계 쿠폰' 1장 사용 가능.", "꼴찌 특별 처방: 이 결과는 실력이 아니라 겸손함의 표현으로 기록합니다.", "꼴찌 특별 처방: 재검사 시 응원단 2명 동행을 허가합니다.", "꼴찌 특별 처방: 분위기 메이커 수당이 지급됩니다."],
  ja: ["最下位特別処方：今夜は指に休暇をあげてください。", "最下位特別処方：1位に秘訣を教わる授業料はジュース1杯です。", "最下位特別処方：次の試合は「体調のせいクーポン」を1枚使えます。", "最下位特別処方：この結果は実力ではなく謙虚さの表れとして記録します。", "最下位特別処方：再検査時、応援団2名の同行を許可します。", "最下位特別処方：ムードメーカー手当を支給します。"],
  en: ["Last-place Rx: give your fingers the night off.", "Last-place Rx: tuition for the winner's secrets is one drink.", "Last-place Rx: you get one \"bad day\" excuse coupon for the next round.", "Last-place Rx: we'll record this as humility, not skill.", "Last-place Rx: you may bring two cheerleaders to your retest.", "Last-place Rx: a mood-maker bonus has been issued."],
};
const WARD = [
  [80, { ko: ["프로게이머 특별 병동", "국가대표 훈련 병동"], ja: ["プロゲーマー特別病棟", "代表選手トレーニング病棟"], en: ["Pro Gamer Special Ward", "National Team Training Ward"] }],
  [60, { ko: ["현역 게이머 병동", "건강 피지컬 병동"], ja: ["現役ゲーマー病棟", "健康フィジカル病棟"], en: ["Active Gamer Ward", "Healthy Physique Ward"] }],
  [45, { ko: ["평균의 신 병동", "무난 운행 병동"], ja: ["平均の神病棟", "無難運行病棟"], en: ["Ward of the Average", "Smooth Operation Ward"] }],
  [0, { ko: ["예열 필요 병동", "절전 모드 병동"], ja: ["ウォームアップ必要病棟", "省電力モード病棟"], en: ["Warm-up Needed Ward", "Power-saving Ward"] }],
];
const soleLast = (ranking) => { const l = ranking[ranking.length - 1]; return ranking.length >= 2 && l.rank > 1 ? l.id : null; }; // 모두 같은 점수면 최하위 특별 진단 안 줌 (바닥 동점은 기존 순서 기준)
export function groupReport(players, tests, seed = 1, lang = "ko") {
  const R = rng(seed ^ 0x51ed27);
  const perTest = {};
  for (const tid of tests) {
    const rows = players.map((p) => ({ id: p.id, score: p.results?.[tid]?.score ?? 0 })).sort((a, b) => b.score - a.score);
    let rank = 0, prev = null;
    rows.forEach((r, i) => { if (r.score !== prev) rank = i + 1; r.rank = rank; prev = r.score; });
    perTest[tid] = { rows, mvp: rows[0] && rows[0].score > 0 && !(rows.length >= 2 && rows.every((x) => x.score === rows[0].score)) ? rows[0].id : null };
  }
  const order = [...players].sort((a, b) => b.total - a.total || a.phys - b.phys);
  let rank = 0, prev = null;
  const ranking = order.map((p, i) => { if (p.total !== prev) rank = i + 1; prev = p.total; return { id: p.id, rank, total: p.total }; });
  let drama = null;
  for (const p of players) for (const h of highlights(p.results || {}, lang)) if (!drama || Math.abs(h.power) > Math.abs(drama.power)) drama = { ...h, id: p.id };
  let crush = null;
  for (const tid of tests) {
    const r = perTest[tid].rows;
    if (r.length >= 2 && r[0].score - r[1].score > (crush?.gap ?? 14)) crush = { test: tid, id: r[0].id, gap: r[0].score - r[1].score };
  }
  const avgTotal = Math.round(mean(players.map((p) => p.total)));
  const avgPhys = Math.round(mean(players.map((p) => p.phys)));
  const wardRow = WARD.find(([lo]) => avgTotal >= lo)[1];
  const wardIdx = pickI(R, wardRow.ko.length);
  const lastIdx = pickI(R, LAST_RX.ko.length);
  return {
    perTest, ranking, drama, crush, avgTotal, avgPhys, ward: pk(wardRow, lang)[wardIdx], wardIdx,
    lastRx: players.length >= 2 ? pk(LAST_RX, lang)[lastIdx] : null, lastIdx,
    lastId: soleLast(ranking),
  };
}
// 저장된 단체 보고서 글자만 보는 사람 언어로
export function localizeReport(rep, lang) {
  if (!rep) return rep;
  const L = lg(lang);
  const wardRow = WARD.find(([lo]) => rep.avgTotal >= lo)[1];
  return {
    ...rep,
    ward: rep.wardIdx != null ? pk(wardRow, L)[rep.wardIdx] : rep.ward,
    lastRx: rep.lastRx && rep.lastIdx != null ? pk(LAST_RX, L)[rep.lastIdx] : rep.lastRx,
    drama: rep.drama && rep.drama.k != null ? { ...rep.drama, text: hlText(rep.drama, L) } : rep.drama,
  };
}

// 유머 문구 개수 (검수용, 한국어 기준)
export function phraseCount() {
  let n = 0;
  for (const v of Object.values(DX_TEST)) n += v.hi.ko.length + v.lo.ko.length;
  for (const r of DX_AGE) n += r[2].ko.length;
  for (const r of DX_SPECIAL) n += r[2].ko.length;
  for (const r of OPEN) n += r[1].ko.length;
  for (const v of Object.values(BEST_TXT)) n += v.ko.length;
  for (const v of Object.values(WORST_TXT)) n += v.ko.length;
  for (const r of AGE_TXT) n += r[2].ko.length;
  for (const v of Object.values(RX)) n += v.ko.length;
  n += RETEST.ko.length + LAST_RX.ko.length + Object.keys(TYPE_NOUN).length;
  return n;
}
// 세 언어 목록 길이가 같은지 (같은 시드 = 같은 선택 보장) — 시험용
export function checkLangParity() {
  const bad = [];
  const chk = (name, o) => { const n = o.ko.length; for (const l of ["ja", "en"]) if (!Array.isArray(o[l]) || o[l].length !== n) bad.push(`${name}.${l}`); };
  for (const [k, v] of Object.entries(DX_TEST)) { chk(`DX_TEST.${k}.hi`, v.hi); chk(`DX_TEST.${k}.lo`, v.lo); }
  DX_AGE.forEach((r, i) => chk(`DX_AGE.${i}`, r[2]));
  DX_SPECIAL.forEach((r, i) => chk(`DX_SPECIAL.${i}`, r[2]));
  OPEN.forEach((r, i) => chk(`OPEN.${i}`, r[1]));
  for (const [k, v] of Object.entries(BEST_TXT)) chk(`BEST.${k}`, v);
  for (const [k, v] of Object.entries(WORST_TXT)) chk(`WORST.${k}`, v);
  AGE_TXT.forEach((r, i) => chk(`AGE.${i}`, r[2]));
  for (const [k, v] of Object.entries(RX)) chk(`RX.${k}`, v);
  for (const [k, v] of Object.entries(GENRE)) chk(`GENRE.${k}`, v);
  for (const [k, v] of Object.entries(TYPE_NOUN)) chk(`TYPE.${k}`, v);
  for (const [k, v] of Object.entries(HL_TX)) chk(`HL.${k}`, v);
  chk("RETEST", RETEST); chk("LAST_RX", LAST_RX); chk("TYPE_LOW", TYPE_LOW);
  WARD.forEach((r, i) => chk(`WARD.${i}`, r[1]));
  return bad;
}
