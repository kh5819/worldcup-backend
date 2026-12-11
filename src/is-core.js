// =========================
// 채팅 무인도 생존 투표 — 게임 규칙 (화면 없이 동작, 시험 가능) 2026-12-09
// · 하루 = 아침·오후·밤 3턴. 턴마다 사건 카드 1장 + 선택지 4개 → 시청자 !1~!4 투표 → 많이 나온 것 실행
// · 시청자는 직업(!요리사 등)을 골라 둘 수 있고, 투표 중 "!제안" 을 치면 그 직업만 낼 수 있는 5번 선택지가 생김
// · 시간(투표 마감)은 화면이 정해서 close() 를 부름 — 규칙은 입력 순서만 봄
// · 이 파일은 서버(src/is-core.js)와 같은 파일 — 고치면 반드시 복사. 서버가 같은 씨앗·기록으로 다시 돌려 날수 확인
// =========================
export function seededRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TIMES = ["am", "pm", "night"];
export const TIME_NAME = { am: "아침", pm: "오후", night: "밤" };
export const STAT_MAX = 100;
// 직업 (시청자가 하나 고름) — 같은 직업이 여럿이어도 됨
export const JOBS = {
  cook: { ico: "🍳", name: "요리사", alias: ["요리사", "요리", "cook", "chef", "料理人", "りょうりにん"] },
  hunter: { ico: "🏹", name: "사냥꾼", alias: ["사냥꾼", "사냥", "hunter", "狩人", "かりゅうど", "ハンター"] },
  doctor: { ico: "🩺", name: "의사", alias: ["의사", "doctor", "medic", "医者", "いしゃ"] },
  builder: { ico: "🔨", name: "목수", alias: ["목수", "builder", "carpenter", "大工", "だいく"] },
  scout: { ico: "🧭", name: "탐험가", alias: ["탐험가", "탐험", "explorer", "scout", "探検家", "たんけんか"] },
  fisher: { ico: "🎣", name: "어부", alias: ["어부", "낚시꾼", "fisher", "fisherman", "漁師", "りょうし"] },
};
const JOB_MAP = new Map(); for (const k in JOBS) for (const a of JOBS[k].alias) JOB_MAP.set(a.toLowerCase(), k);
/** "!2" → {t:"v",n:2} · "!요리사" "!직업 요리사" → {t:"job",k:"cook"} · "!제안" → {t:"prop"} · 아니면 null */
export function parseIsle(raw) {
  if (typeof raw !== "string" || raw.length > 40 || !/^\s*[!！]/.test(raw)) return null;
  const parts = raw.replace(/^\s*[!！]+/, "").normalize("NFKC").trim().toLowerCase().split(/\s+/);
  let w = parts[0] || "";
  if (/^[1-5]$/.test(w)) return { t: "v", n: +w };
  if (["직업", "job", "職業"].includes(w)) w = parts[1] || "";
  if (JOB_MAP.has(w)) return { t: "job", k: JOB_MAP.get(w) };
  if (["제안", "스킬", "propose", "skill", "提案", "ていあん", "スキル"].includes(w)) return { t: "prop" };
  return null;
}
export const cmdKey = (c) => (c.t === "v" ? "v" + c.n : c.t === "job" ? "job:" + c.k : c.t);

// ===== 사건 카드 =====
// 선택지: { t:이름, d:설명, need:{자원:수}, p:성공 확률, ok:{효과}, no:{실패 효과}, okT, noT }
// 효과 키: hp 체력 · hun 배부름 · thi 수분 · mind 정신력 · food 음식 · water 물 · wood 나무 · med 약 · tool 도구 · shel 쉼터 · fire 불(턴) · raft 뗏목
const C = (k, txt, opts, o = {}) => ({ k, txt, opts, when: o.when || TIMES, min: o.min || 1, cond: o.cond || null, w: o.w || 1, place: o.place || "", chain: o.chain || "", boss: o.boss || "", boss2: o.boss2 || "", end: !!o.end });
// 12-10 섬 탐험: 날이 지나면 장소가 하나씩 열리고, 장소마다 사건이 따로 있음 (탐험가 정찰로 미리 열 수도)
export const PLACES = [
  { k: "beach", ico: "🏖️", name: "해변", day: 1 }, { k: "jungle", ico: "🌴", name: "정글", day: 2 }, { k: "falls", ico: "💧", name: "폭포", day: 3 },
  { k: "cave", ico: "🕳️", name: "동굴", day: 4 }, { k: "wreck", ico: "⛵", name: "난파선", day: 6 }, { k: "volcano", ico: "🌋", name: "화산", day: 8 },
];
// 12-10 동물 친구 (최대 4) — 밤마다 또는 턴마다 작은 도움
export const PETS = {
  monkey: { ico: "🐒", name: "원숭이", desc: "밤마다 음식 +1" }, crab: { ico: "🦀", name: "게", desc: "밤마다 나무 +1" },
  dog: { ico: "🐕", name: "강아지", desc: "턴마다 정신력 +2 · 밤 추위 덜함" }, parrot: { ico: "🦜", name: "앵무새", desc: "밤마다 뗏목 +3" },
};
// 12-10 보스 사건: 5일마다 아침에 오고, 오후에 2단계가 이어짐. 둘 다 성공하면 큰 보상
export const BOSSES = { tsunami: { ico: "🌊", name: "쓰나미" }, pirates: { ico: "🏴‍☠️", name: "해적" }, typhoon: { ico: "🌀", name: "태풍" } };
export const BOSS_DAY = 5;
const BOSS_PRIZE = { raft: 20, mind: 15, med: 1 };
// ===== 12-11 4차: 날씨·계절 · 섬 기지 · 이야기 퀘스트·엔딩 · 후원 보급품 · 스트리머 특권 카드 · 시청자 공로 점수 =====
// 날씨: 3일째부터 1~3일씩 바뀜. 계절(여름 1~7일 · 가을 8~14일 · 겨울 15일~)마다 잘 나오는 날씨가 다름
export const WEATHER = {
  sunny: { ico: "☀️", name: "맑음", desc: "턴마다 정신력 +1" },
  heat: { ico: "🥵", name: "폭염", desc: "목이 더 빨리 말라요 (수분 −5)" },
  rain: { ico: "🌧️", name: "장마", desc: "아침마다 물 +1 · 불이 빨리 꺼짐" },
  cold: { ico: "❄️", name: "한파", desc: "불 없는 밤 더 추움 · 배가 더 고픔" },
  fog: { ico: "🌫️", name: "안개", desc: "모든 선택 성공률 −8% (망루 있으면 괜찮아요)" },
};
export const SEASONS = [{ k: "summer", ico: "🌞", name: "여름", from: 1 }, { k: "autumn", ico: "🍁", name: "가을", from: 8 }, { k: "winter", ico: "⛄", name: "겨울", from: 15 }];
const WX_ODDS = { summer: { sunny: 3, heat: 3, rain: 3, fog: 1 }, autumn: { sunny: 3, rain: 2, fog: 3, cold: 1 }, winter: { sunny: 2, cold: 4, fog: 2, rain: 1 } };
export const seasonOf = (day) => (day >= 15 ? SEASONS[2] : day >= 8 ? SEASONS[1] : SEASONS[0]);
// 섬 기지: 「🏗️ 기지 짓기」 카드에서 하나씩 지음 (지으면 계속 도움)
export const BUILD = {
  well: { ico: "🪣", name: "우물", need: { wood: 2 }, desc: "아침마다 물 +1" },
  garden: { ico: "🌱", name: "텃밭", need: { wood: 2 }, desc: "밤마다 음식 +1 (장마엔 +2)" },
  hut: { ico: "🛖", name: "오두막", need: { wood: 3 }, desc: "턴마다 정신력 +1 · 밤 추위 −1" },
  tower: { ico: "🗼", name: "망루", need: { wood: 3, tool: 1 }, desc: "모든 선택 성공률 +5% · 안개 무시" },
  fence: { ico: "🪵", name: "울타리", need: { wood: 3 }, desc: "보스 사건 성공률 +12% · 밤 추위 −1" },
  beacon: { ico: "🏮", name: "구조 신호탑", need: { wood: 4, tool: 1 }, desc: "아침마다 구조 신호 +2" },
};
export const BUILD_ORDER = ["well", "garden", "hut", "tower", "fence", "beacon"];
// 엔딩: 사망 말고 6가지
export const ENDINGS = {
  raft: { ico: "🛶", name: "뗏목 탈출" }, pirate: { ico: "🏴‍☠️", name: "해적선 밀항" }, rescue: { ico: "🚢", name: "구조선 구조" },
  secret: { ico: "🗝️", name: "보물섬의 비밀 통로" }, village: { ico: "🏘️", name: "섬마을 정착" }, king: { ico: "👑", name: "화산 신전의 왕" },
};
export const SIGNAL_GOAL = 8, MAP_GOAL = 3;
// 후원 보급품: 원 단위 금액 → 등급 (서버가 플랫폼 후원을 원으로 바꿔 등급만 넘김)
export const DON_TIERS = [
  { min: 1000, ico: "📦", name: "작은 보급품", fx: { food: 1, water: 1, mind: 5 } },
  { min: 5000, ico: "🎁", name: "보급 상자", fx: { food: 2, water: 2, med: 1, mind: 8 } },
  { min: 10000, ico: "🪂", name: "낙하산 보급", fx: { food: 3, water: 3, med: 2, wood: 3, hp: 15, mind: 10 } },
  { min: 50000, ico: "🚁", name: "헬기 대형 보급", fx: { food: 5, water: 5, med: 3, wood: 5, tool: 1, hp: 30, mind: 20, raft: 15 } },
];
export const donTier = (krw) => { const n = Number(krw); if (!Number.isFinite(n)) return 0; let t = 0; DON_TIERS.forEach((d, i) => { if (n >= d.min) t = i + 1; }); return t; };
export const DON_MAX = 40; // 한 판 보급품 최대 (넘으면 고맙다는 말만)
// 스트리머 특권 카드 (한 판에 하나씩, 투표 중에만)
export const PERKS = {
  veto: { ico: "🙅", name: "거부권", desc: "이번 투표 1등 대신 2등을 실행" },
  luck: { ico: "🍀", name: "행운", desc: "이번 선택 성공률 +30%" },
  aid: { ico: "🚑", name: "긴급 구호", desc: "체력 +25 · 배부름·수분 +20 · 정신력 +10" },
};

const O = (t, d, ok, o = {}) => ({ t, d, ok, p: o.p ?? 1, no: o.no || {}, need: o.need || {}, okT: o.okT || "", noT: o.noT || "" });
export const CARDS = [
  C("beach", "파도에 떠밀려 온 나무 상자가 해변에 걸려 있어요.", [
    O("상자 열기", "뭐가 들었을까?", { food: 2, water: 1 }, { p: 0.7, no: { hp: -8 }, okT: "통조림과 물병이 들어 있었어요!", noT: "녹슨 못에 손을 다쳤어요." }),
    O("상자 부숴서 땔감", "나무 +3", { wood: 3 }, { okT: "단단한 나무판을 얻었어요." }),
    O("그냥 두고 물 찾기", "물 +2", { water: 2, thi: 5 }, { okT: "바위 틈에서 맑은 물을 찾았어요." }),
    O("상자 위에서 낮잠", "정신력 +12", { mind: 12, hp: 4 }, { okT: "파도 소리에 푹 잤어요." }),
  ], { when: ["am", "pm"] }),
  C("coconut", "높은 야자나무에 코코넛이 주렁주렁 달려 있어요.", [
    O("나무 타고 올라가기", "음식·물 많이, 떨어질 수도", { food: 2, water: 2 }, { p: 0.6, no: { hp: -15 }, okT: "코코넛을 잔뜩 땄어요!", noT: "미끄러져 떨어졌어요… 아야." }),
    O("돌 던져서 떨구기", "안전하지만 조금", { food: 1, water: 1 }, { p: 0.8, no: { mind: -5 }, okT: "하나 떨어졌어요!", noT: "팔만 아파요." }),
    O("나무를 흔들기", "운에 맡기기", { food: 1, water: 2 }, { p: 0.5, no: { hp: -6 }, okT: "후두둑! 코코넛 비!", noT: "코코넛이 머리에 떨어졌어요." }),
    O("떨어진 것 줍기", "땅에 굴러다니는 것", { food: 1 }, { okT: "조금 상했지만 먹을 만해요." }),
  ], { when: ["am", "pm"] }),
  C("rain", "먹구름이 몰려오더니 비가 쏟아지기 시작해요.", [
    O("빗물 받기", "물 +3", { water: 3, thi: 10 }, { okT: "통마다 빗물이 가득!" }),
    O("쉼터로 피하기", "쉼터가 있으면 안전", { mind: 6 }, { okT: "비 오는 소리를 들으며 쉬었어요." }),
    O("비 맞으며 샤워", "기분 전환, 감기 조심", { mind: 15 }, { p: 0.65, no: { hp: -10, mind: 5 }, okT: "상쾌해요!", noT: "으슬으슬… 감기 기운이 있어요." }),
    O("불 지키기", "불이 꺼지지 않게", { fire: 2 }, { need: { wood: 1 }, okT: "불씨를 지켜냈어요." }),
  ]),
  C("crab", "커다란 게 한 마리가 집게를 들고 노려보고 있어요.", [
    O("맨손으로 잡기", "음식 +2, 물릴 수도", { food: 2 }, { p: 0.55, no: { hp: -10 }, okT: "잡았다! 오늘 저녁은 게!", noT: "집게에 물렸어요!" }),
    O("막대기로 잡기", "나무 1 필요", { food: 2 }, { p: 0.8, need: { wood: 1 }, no: { mind: -4 }, okT: "능숙하게 잡았어요.", noT: "도망가 버렸어요." }),
    O("친구 하기", "🦀 동물 친구 · 정신력 +10", { mind: 10, pet: "crab" }, { okT: "게에게 '집게'라는 이름을 지어 줬어요. 이제 친구예요!" }),
    O("무시하고 지나가기", "아무 일도 없음", {}, { okT: "게가 옆으로 걸어갔어요." }),
  ]),
  C("fish", "얕은 바다에 물고기 떼가 반짝거려요.", [
    O("손으로 잡기", "운이 좋으면", { food: 2 }, { p: 0.45, no: { thi: -6 }, okT: "한 마리 잡았어요!", noT: "물만 실컷 먹었어요." }),
    O("창 만들어 잡기", "나무 1", { food: 3 }, { p: 0.75, need: { wood: 1 }, no: { mind: -3 }, okT: "창 솜씨가 늘었어요!", noT: "다 놓쳤어요." }),
    O("그물 만들기", "나무 2 → 도구 +1", { tool: 1 }, { need: { wood: 2 }, okT: "튼튼한 그물이 생겼어요. 이제 뭐든 더 많이 얻어요." }),
    O("바닷가 산책", "정신력 +8", { mind: 8 }, { okT: "노을이 예뻐요." }),
  ], { when: ["am", "pm"] }),
  C("forest", "섬 안쪽 숲에서 이상한 소리가 들려요.", [
    O("숲 탐험", "뭔가 있을지도", { food: 2, wood: 2, med: 1 }, { p: 0.55, no: { hp: -14, mind: -6 }, okT: "버섯·나무·약초를 잔뜩 찾았어요!", noT: "덤불에 긁히고 길을 잃었다 돌아왔어요." }),
    O("나무만 베기", "나무 +3", { wood: 3 }, { okT: "땔감이 넉넉해요." }),
    O("소리 나는 쪽 피하기", "안전 제일", { mind: -3 }, { okT: "괜히 무서워요." }),
    O("소리 따라 노래하기", "정신력 +12", { mind: 12 }, { okT: "새들이 같이 노래해요!" }),
  ], { when: ["am", "pm"], place: "jungle" }),
  C("storm", "⛈️ 폭풍이 다가와요! 바람이 점점 거세져요.", [
    O("쉼터 단단히 묶기", "나무 2, 쉼터 지킴", { shel: 0, mind: 4 }, { need: { wood: 2 }, okT: "쉼터가 버텨 냈어요!" }),
    O("동굴로 대피", "안전하지만 젖음", { mind: -4 }, { p: 0.8, no: { hp: -12 }, okT: "동굴에서 폭풍을 버텼어요.", noT: "가는 길에 넘어졌어요." }),
    O("그냥 버티기", "쉼터 없으면 위험", { hp: -6 }, { p: 0.5, no: { hp: -18, shel: -1 }, okT: "어찌어찌 버텼어요.", noT: "쉼터가 날아갔어요!" }),
    O("폭풍 속 물 모으기", "물 +4, 위험", { water: 4 }, { p: 0.6, no: { hp: -15 }, okT: "물통이 가득!", noT: "파도에 휩쓸릴 뻔했어요." }),
  ], { min: 2, w: 0.8 }),
  C("fireplace", "해가 지고 있어요. 밤은 춥고 어두워요.", [
    O("모닥불 피우기", "나무 2 → 불 3턴", { fire: 3, mind: 6 }, { need: { wood: 2 }, okT: "따뜻한 불이 타올라요." }),
    O("나무 모으고 자기", "나무 +2", { wood: 2, mind: -4 }, { okT: "춥지만 내일을 준비했어요." }),
    O("별 보며 생각하기", "정신력 +10", { mind: 10 }, { okT: "별이 쏟아질 것 같아요." }),
    O("일찍 자기", "체력 +8", { hp: 8 }, { okT: "푹 잤어요." }),
  ], { when: ["night"] }),
  C("noise", "🌙 어둠 속에서 무언가 쉼터 쪽으로 다가와요…", [
    O("불붙은 막대로 쫓기", "불이 있어야 해요", { mind: 8 }, { p: 0.85, no: { hp: -12, food: -1 }, okT: "멧돼지가 도망갔어요!", noT: "멧돼지가 음식을 훔쳐 갔어요!" }),
    O("숨죽이고 숨기", "운에 맡기기", {}, { p: 0.55, no: { food: -2, mind: -8 }, okT: "지나갔어요… 휴.", noT: "음식을 빼앗겼어요." }),
    O("큰 소리로 노래", "정신력 +", { mind: 6 }, { p: 0.6, no: { mind: -10 }, okT: "놀라서 도망갔어요!", noT: "더 가까이 왔어요… 밤새 못 잤어요." }),
    O("덫 놓기", "나무 1, 성공하면 고기", { food: 3 }, { p: 0.5, need: { wood: 1 }, no: { mind: -5 }, okT: "덫에 걸렸어요! 고기다!", noT: "덫만 부서졌어요." }),
  ], { when: ["night"], min: 2 }),
  C("cold", "🌙 밤바람이 차가워요. 몸이 덜덜 떨려요.", [
    O("불 더 키우기", "나무 2 → 불 +3", { fire: 3, hp: 4 }, { need: { wood: 2 }, okT: "몸이 녹았어요." }),
    O("나뭇잎 이불 덮기", "정신력 +5", { mind: 5, hp: 2 }, { okT: "바스락바스락 따뜻해요." }),
    O("뜀뛰기 운동", "배고파져요", { hp: 4, hun: -8 }, { okT: "땀이 날 정도예요." }),
    O("참고 자기", "체력 -", { hp: -6 }, { okT: "추위에 잠을 설쳤어요." }),
  ], { when: ["night"] }),
  C("bottle", "유리병 하나가 해변에 밀려왔어요. 안에 쪽지가 있어요!", [
    O("쪽지 읽기", "뭐라고 써 있을까", { mind: 15 }, { p: 0.7, no: { mind: -8 }, okT: "\"포기하지 마!\" 힘이 나요.", noT: "\"여기도 무인도야…\" 슬퍼요." }),
    O("병에 물 담기", "물 +2", { water: 2 }, { okT: "물통이 하나 더 생겼어요." }),
    O("구조 쪽지 띄우기", "정신력 +6", { mind: 6 }, { okT: "누군가 읽어 주길…" }),
    O("병 깨서 칼 만들기", "도구 +1, 다칠 수도", { tool: 1 }, { p: 0.7, no: { hp: -10 }, okT: "날카로운 칼이 생겼어요!", noT: "손을 베였어요." }),
  ], { when: ["am", "pm"] }),
  C("well", "바위 사이에서 물이 졸졸 새어 나와요.", [
    O("마시기", "수분 +30, 배탈 조심", { thi: 30 }, { p: 0.75, no: { hp: -12, thi: 10 }, okT: "시원해요!", noT: "배가 아파요…" }),
    O("끓여서 마시기", "불 필요, 안전", { thi: 30, water: 2 }, { need: { fire: 1 }, okT: "깨끗한 물을 넉넉히 만들었어요." }),
    O("물통에 담기", "물 +2", { water: 2 }, { okT: "나중을 위해 챙겼어요." }),
    O("물길 파기", "물 +1, 다음에도 쓸 수 있게", { water: 1, mind: 4 }, { okT: "작은 샘이 생겼어요." }),
  ]),
  C("shelter", "지금 쉼터는 바람이 숭숭 들어와요.", [
    O("벽 세우기", "나무 3 → 쉼터 +1", { shel: 1 }, { need: { wood: 3 }, okT: "쉼터가 튼튼해졌어요!" }),
    O("지붕에 잎 덮기", "나무 1, 정신력 +", { mind: 8 }, { need: { wood: 1 }, okT: "비가 새지 않아요." }),
    O("나무 모으러 가기", "나무 +2", { wood: 2 }, { okT: "다음에 짓자!" }),
    O("꾸미기", "정신력 +12", { mind: 12 }, { okT: "조개껍데기로 문패를 만들었어요." }),
  ], { when: ["am", "pm"] }),
  C("fruit", "처음 보는 빨간 열매가 열린 덤불을 찾았어요.", [
    O("먹어 보기", "독이 있을 수도", { hun: 30, mind: 6 }, { p: 0.55, no: { hp: -18, hun: 10 }, okT: "달콤해요!", noT: "독이 있었어요… 속이 뒤집혀요." }),
    O("조금만 맛보기", "안전하게", { hun: 10 }, { p: 0.85, no: { hp: -5 }, okT: "괜찮은 것 같아요.", noT: "혀가 얼얼해요." }),
    O("따서 보관", "음식 +2 (나중에)", { food: 2 }, { okT: "가방에 챙겼어요." }),
    O("새가 먹는지 보기", "정신력 +", { mind: 5, food: 1 }, { okT: "새들이 먹는 걸 보니 괜찮아요. 하나 챙겼어요." }),
  ], { when: ["am", "pm"] }),
  C("turtle", "바다거북이 알을 낳으러 해변에 올라왔어요.", [
    O("알 조금 가져가기", "음식 +2", { food: 2, mind: -4 }, { okT: "미안해 거북아…" }),
    O("지켜 주기", "정신력 +15", { mind: 15 }, { okT: "새끼 거북들이 바다로 갔어요. 뭉클해요." }),
    O("거북 등에 타기", "😂", { mind: 18 }, { p: 0.4, no: { hp: -8, mind: 6 }, okT: "바다를 한 바퀴 돌았어요!", noT: "물에 빠졌어요. 그래도 웃겨요." }),
    O("사진 찍는 척", "정신력 +6", { mind: 6 }, { okT: "찰칵! (마음속으로)" }),
  ], { when: ["am", "pm", "night"], min: 2 }),
  C("ship", "🚢 저 멀리 배가 지나가요!", [
    O("불 피워 신호", "나무 3, 구조 기대", { mind: 20, raft: 25 }, { need: { wood: 3 }, p: 0.6, no: { mind: -10 }, okT: "배가 경적을 울렸어요! 누군가 봤어요! 🛟", noT: "연기가 바람에 흩어졌어요…" }),
    O("소리치며 손 흔들기", "목이 말라요", { mind: 6, thi: -10 }, { p: 0.25, no: { mind: -12 }, okT: "손을 흔들어 줬어요!", noT: "못 봤나 봐요…" }),
    O("해변에 SOS 쓰기", "나무 2", { raft: 15, mind: 8 }, { need: { wood: 2 }, okT: "커다란 SOS 글자를 만들었어요." }),
    O("그냥 바라보기", "정신력 -", { mind: -8 }, { okT: "점점 작아지는 배…" }),
  ], { when: ["am", "pm"], min: 3, w: 0.7 }),
  C("sick", "😷 몸이 으슬으슬하고 열이 나요.", [
    O("약 먹기", "약 1 → 체력 +25", { hp: 25 }, { need: { med: 1 }, okT: "열이 내렸어요." }),
    O("푹 쉬기", "음식 1, 체력 +12", { hp: 12 }, { need: { food: 1 }, okT: "한숨 자고 나니 나아요." }),
    O("약초 찾으러 가기", "아픈 몸으로", { med: 2 }, { p: 0.6, no: { hp: -10 }, okT: "약초를 찾았어요!", noT: "쓰러질 뻔했어요." }),
    O("참고 일하기", "나무 +2, 체력 -", { wood: 2, hp: -10 }, { okT: "억지로 일했어요." }),
  ], { min: 3, w: 0.8 }),
  C("cave", "절벽 아래 어두운 동굴 입구를 발견했어요.", [
    O("들어가 보기", "보물? 위험?", { food: 2, med: 2, tool: 1 }, { p: 0.45, no: { hp: -16, mind: -10 }, okT: "옛날 조난자의 짐을 찾았어요!", noT: "박쥐 떼에 쫓겨 나왔어요!" }),
    O("횃불 들고 들어가기", "불 필요, 더 안전", { food: 2, med: 1, tool: 1 }, { need: { fire: 1 }, p: 0.75, no: { hp: -8 }, okT: "환하게 비추며 보물을 찾았어요!", noT: "미끄러져 무릎을 다쳤어요." }),
    O("입구에서 물 받기", "물 +2", { water: 2 }, { okT: "동굴 물이 시원해요." }),
    O("표시만 해 두기", "정신력 +4", { mind: 4 }, { okT: "다음에 오자." }),
  ], { when: ["am", "pm"], min: 2, place: "cave" }),
  C("lonely", "😶 아무도 없는 섬… 갑자기 외로워졌어요.", [
    O("배구공 친구 만들기", "정신력 +20", { mind: 20 }, { okT: "윌슨… 아니, 새 친구가 생겼어요." }),
    O("일기 쓰기", "정신력 +12", { mind: 12 }, { okT: "시청자들한테 편지 쓰듯 썼어요." }),
    O("일에 집중", "나무 +2", { wood: 2, mind: -2 }, { okT: "바쁘면 잊혀져요." }),
    O("모래성 쌓기", "정신력 +15, 배고파져요", { mind: 15, hun: -6 }, { okT: "멋진 모래성이 생겼어요!" }),
  ], { min: 2 }),
  C("heat", "☀️ 햇볕이 너무 뜨거워요. 목이 바짝 타요.", [
    O("그늘에서 쉬기", "수분 덜 줄어요", { thi: 8, mind: 4 }, { okT: "바람이 솔솔." }),
    O("물 마시기", "물 1 → 수분 +35", { thi: 35 }, { need: { water: 1 }, okT: "살 것 같아요!" }),
    O("바다에 뛰어들기", "시원하지만 짠물", { mind: 12, thi: -6 }, { okT: "첨벙! 시원해요." }),
    O("그래도 일하기", "나무 +3, 수분 -", { wood: 3, thi: -15 }, { okT: "땀이 비 오듯 흘러요." }),
  ], { when: ["pm"] }),
  C("bird", "갈매기 떼가 바위 위에 둥지를 틀었어요.", [
    O("알 줍기", "음식 +2, 쪼일 수도", { food: 2 }, { p: 0.65, no: { hp: -8 }, okT: "알을 몇 개 주웠어요.", noT: "갈매기한테 쪼였어요!" }),
    O("깃털 모으기", "정신력 +6, 쉼터 꾸미기", { mind: 6 }, { okT: "푹신한 베개를 만들었어요." }),
    O("갈매기 따라 물고기 찾기", "음식 +2", { food: 2 }, { p: 0.7, no: { mind: -3 }, okT: "물고기 떼가 있는 곳을 찾았어요!", noT: "갈매기는 그냥 놀고 있었어요." }),
    O("갈매기 흉내 내기", "😂 정신력 +10", { mind: 10 }, { okT: "끼룩끼룩!" }),
  ], { when: ["am", "pm"] }),
  C("wreck", "모래에 반쯤 묻힌 오래된 배 조각을 찾았어요.", [
    O("파내기", "나무 +4, 힘들어요", { wood: 4, hun: -8 }, { okT: "튼튼한 판자가 많아요!" }),
    O("뗏목 재료로 쓰기", "나무 2 → 뗏목 +20", { raft: 20 }, { need: { wood: 2 }, okT: "뗏목 뼈대가 생겼어요." }),
    O("안에 뭐 있나 뒤지기", "운", { med: 1, food: 1, tool: 1 }, { p: 0.5, no: { hp: -6 }, okT: "구급상자와 칼을 찾았어요!", noT: "녹슨 못에 찔렸어요." }),
    O("그냥 둔다", "정신력 -3", { mind: -3 }, { okT: "괜히 불길해요." }),
  ], { when: ["am", "pm"], min: 2, place: "wreck" }),
  C("raft", "🛶 뗏목을 만들면 섬을 탈출할 수 있을지도 몰라요.", [
    O("뗏목 만들기", "나무 3 → 뗏목 +25", { raft: 25, hun: -6 }, { need: { wood: 3 }, okT: "뗏목이 점점 모양을 갖춰요!" }),
    O("돛 만들기", "나무 1 → 뗏목 +10", { raft: 10 }, { need: { wood: 1 }, okT: "나뭇잎 돛을 달았어요." }),
    O("나무부터 모으기", "나무 +3", { wood: 3 }, { okT: "재료를 모았어요." }),
    O("탈출은 아직…", "정신력 +6", { mind: 6 }, { okT: "섬 생활도 나쁘지 않아요." }),
  ], { when: ["am", "pm"], min: 2 }),
  C("escape", "🛶 뗏목이 다 만들어졌어요! 지금 바다로 나갈까요?", [
    O("지금 출발!", "성공하면 탈출 엔딩", { escape: 1 }, { p: 0.55, no: { hp: -25, raft: -60 }, okT: "🎉 수평선 너머 육지가 보여요! 탈출 성공!", noT: "큰 파도에 뗏목이 부서졌어요…" }),
    O("날씨 좋을 때까지 기다리기", "다음에 다시", { mind: 4 }, { okT: "조금 더 준비하기로 했어요." }),
    O("뗏목 보강", "나무 2 → 성공률 ↑", { raft: 20 }, { need: { wood: 2 }, okT: "더 튼튼해졌어요. (뗏목 100 넘으면 출발이 쉬워져요)" }),
    O("섬에 남기", "끝까지 버티기", { mind: 10 }, { okT: "이 섬이 내 집이야!" }),
  ], { when: ["am", "pm"], cond: (g) => g.s.raft >= 100, w: 3 }),
  C("snake", "🐍 풀숲에서 뱀이 쉬익 소리를 내요!", [
    O("천천히 물러나기", "안전", { mind: -3 }, { p: 0.9, no: { hp: -14 }, okT: "무사히 빠져나왔어요.", noT: "물렸어요! 빨리 치료해야 해요." }),
    O("막대로 쫓기", "나무 1", { mind: 4 }, { need: { wood: 1 }, p: 0.8, no: { hp: -12 }, okT: "뱀이 도망갔어요.", noT: "물렸어요!" }),
    O("잡아서 먹기", "음식 +3, 위험!", { food: 3 }, { p: 0.4, no: { hp: -22 }, okT: "의외로 닭고기 맛!", noT: "독사였어요!!" }),
    O("뱀이랑 눈싸움", "😐", { mind: 8 }, { p: 0.6, no: { hp: -10 }, okT: "뱀이 먼저 눈을 피했어요!", noT: "뱀이 이겼어요… 물렸어요." }),
  ], { min: 3, place: "jungle" }),
  C("tide", "🌊 밤사이 물이 많이 들어왔어요. 짐이 젖을 것 같아요!", [
    O("짐 옮기기", "힘들지만 안전", { hun: -8 }, { okT: "다 높은 곳으로 옮겼어요." }),
    O("음식부터 챙기기", "나무가 젖어요", { wood: -2 }, { okT: "음식은 지켰지만 나무가 젖었어요." }),
    O("나무부터 챙기기", "음식이 젖어요", { food: -1 }, { okT: "땔감은 지켰어요." }),
    O("그냥 자기", "운에 맡기기", { hp: 4 }, { p: 0.5, no: { food: -2, wood: -2 }, okT: "다행히 짐까지 안 왔어요.", noT: "짐이 다 떠내려갔어요…" }),
  ], { when: ["night"], min: 2 }),
  C("dream", "🌙 꿈에서 집 밥 냄새가 나요…", [
    O("벌떡 일어나 요리", "음식 1 → 배부름 +35", { hun: 35, mind: 8 }, { need: { food: 1 }, okT: "섬 요리도 맛있어요!" }),
    O("계속 자기", "체력 +10", { hp: 10 }, { okT: "꿈에서라도 배불렀어요." }),
    O("시청자들 생각하기", "정신력 +15", { mind: 15 }, { okT: "다들 보고 있겠지? 힘내자!" }),
    O("별똥별에 소원 빌기", "정신력 +8", { mind: 8, raft: 5 }, { okT: "\"집에 가게 해 주세요!\"" }),
  ], { when: ["night"] }),
  C("monkey", "🐒 원숭이가 음식 근처를 기웃거려요.", [
    O("음식 지키기", "정신력 -4", { mind: -4 }, { okT: "원숭이가 포기했어요." }),
    O("바나나로 꾀기", "음식 1 → 🐒 친구 되면 매일 열매", { mind: 10, food: 2, pet: "monkey" }, { need: { food: 1 }, p: 0.6, no: { food: -1 }, okT: "원숭이가 친구가 됐어요! 열매 숲도 알려 줬어요!", noT: "먹고 튀었어요!" }),
    O("소리 질러 쫓기", "정신력 +", { mind: 4 }, { p: 0.7, no: { food: -2 }, okT: "도망갔어요!", noT: "음식을 들고 도망갔어요!" }),
    O("원숭이 따라가기", "탐험", { food: 2, water: 1 }, { p: 0.5, no: { hp: -10 }, okT: "숨은 샘을 찾았어요!", noT: "나무에서 떨어졌어요." }),
  ], { when: ["am", "pm"], min: 2, place: "jungle" }),
  // ===== 12-10 새 사건: 동물 친구 =====
  C("dog", "🐕 난파선에서 살아남은 강아지가 꼬리를 흔들어요.", [
    O("먹이 주기", "음식 1 → 🐕 친구", { mind: 8, pet: "dog" }, { need: { food: 1 }, okT: "강아지가 졸졸 따라와요! 이름은 '모래'." }),
    O("쓰다듬기", "운이 좋으면 친구", { mind: 10, pet: "dog" }, { p: 0.55, no: { hp: -6 }, okT: "배를 보여 줘요! 친구가 됐어요.", noT: "놀라서 물었어요… 아야." }),
    O("같이 놀기", "정신력 +15, 배고파져요", { mind: 15, hun: -6 }, { okT: "막대기 던지기 놀이!" }),
    O("멀리서 지켜보기", "정신력 +4", { mind: 4 }, { okT: "강아지가 숲으로 갔어요." }),
  ], { min: 2, w: 0.9 }),
  C("parrot", "🦜 화려한 앵무새가 내 말을 따라 해요!", [
    O("말 가르치기", "🦜 친구가 될지도", { mind: 12, pet: "parrot" }, { p: 0.6, no: { mind: -4 }, okT: "\"살려 줘!\" 를 외치는 앵무새 친구가 생겼어요.", noT: "\"바보!\" 만 배웠어요…" }),
    O("과일 나눠 주기", "음식 1 → 🦜 친구", { mind: 6, pet: "parrot" }, { need: { food: 1 }, okT: "어깨에 앉았어요! 친구가 됐어요." }),
    O("깃털 줍기", "정신력 +6", { mind: 6 }, { okT: "예쁜 깃털을 모자에 꽂았어요." }),
    O("따라 날갯짓", "😂 정신력 +10", { mind: 10 }, { okT: "앵무새가 웃는 것 같아요." }),
  ], { when: ["am", "pm"], place: "jungle" }),
  // ===== 12-10 새 사건: 장소 =====
  C("ruin", "🗿 정글 깊은 곳에서 덩굴에 덮인 옛 유적을 찾았어요.", [
    O("안으로 들어가기", "보물? 함정?", { tool: 1, med: 2, mind: 10 }, { p: 0.5, no: { hp: -18 }, okT: "옛 사람들의 도구 상자를 찾았어요!", noT: "바닥이 꺼지는 함정이었어요!" }),
    O("벽화 읽기", "정신력 +15, 뗏목 힌트", { mind: 15, raft: 10 }, { okT: "배를 만드는 그림이 그려져 있어요!" }),
    O("덩굴 베어 쓰기", "나무 +3", { wood: 3 }, { okT: "튼튼한 덩굴 밧줄이 생겼어요." }),
    O("기도하기", "정신력 +8", { mind: 8 }, { okT: "마음이 차분해졌어요." }),
  ], { when: ["am", "pm"], place: "jungle", min: 3 }),
  C("falls", "💧 시원한 폭포 아래 맑은 웅덩이가 있어요.", [
    O("물 가득 담기", "물 +4", { water: 4, thi: 15 }, { okT: "물통이 다 찼어요!" }),
    O("폭포 뒤 살펴보기", "숨은 곳이 있을지도", { food: 2, med: 1, mind: 10 }, { p: 0.6, no: { hp: -10 }, okT: "폭포 뒤에 작은 굴과 약초가 있었어요!", noT: "미끄러운 바위에서 넘어졌어요." }),
    O("물고기 잡기", "음식 +2", { food: 2 }, { p: 0.75, no: { mind: -3 }, okT: "웅덩이 물고기는 순해요.", noT: "다 숨어 버렸어요." }),
    O("폭포 샤워", "정신력 +18", { mind: 18, hp: 4 }, { okT: "온몸이 개운해요!" }),
  ], { when: ["am", "pm"], place: "falls" }),
  C("rainbow", "🌈 폭포 물보라에 커다란 무지개가 떴어요.", [
    O("소원 빌기", "정신력 +12, 뗏목 +5", { mind: 12, raft: 5 }, { okT: "\"꼭 집에 가게 해 주세요!\"" }),
    O("무지개 끝 찾기", "운", { food: 2, tool: 1 }, { p: 0.45, no: { hun: -10 }, okT: "무지개 끝에 진짜 상자가 있었어요!", noT: "무지개가 사라졌어요… 배만 고파요." }),
    O("시청자에게 자랑", "정신력 +10", { mind: 10 }, { okT: "다들 보고 있나요? 🌈" }),
    O("낮잠", "체력 +8", { hp: 8 }, { okT: "물소리 들으며 푹 잤어요." }),
  ], { when: ["am", "pm"], place: "falls", w: 0.7 }),
  C("crystal", "💎 동굴 안쪽 벽이 수정으로 반짝여요.", [
    O("수정 캐기", "도구 +1, 무너질 수도", { tool: 1, mind: 6 }, { p: 0.6, no: { hp: -14 }, okT: "날카로운 수정 칼이 생겼어요!", noT: "돌이 무너졌어요!" }),
    O("수정 물 마시기", "수분 +25", { thi: 25, mind: 5 }, { okT: "차갑고 달아요." }),
    O("박쥐 똥 모으기", "😅 약 +1", { med: 1, mind: -3 }, { okT: "냄새나지만 약초 거름으로 좋아요." }),
    O("구경만 하기", "정신력 +12", { mind: 12 }, { okT: "별이 땅속에 있는 것 같아요." }),
  ], { when: ["am", "pm"], place: "cave" }),
  C("chest", "⛵ 난파선 선장실에서 잠긴 상자를 찾았어요.", [
    O("도구로 따기", "도구 1개 있어야 해요", { raft: 25, med: 2 }, { need: { tool: 1 }, okT: "항해 지도와 구급상자!" }),
    O("돌로 부수기", "운", { raft: 15, food: 2 }, { p: 0.55, no: { hp: -8 }, okT: "나침반과 통조림이 나왔어요!", noT: "손가락을 찧었어요." }),
    O("선장 일기 읽기", "정신력 +12", { mind: 12, raft: 5 }, { okT: "\"남쪽으로 가면 섬이 있다…\"" }),
    O("돛천 뜯어 가기", "뗏목 +12", { raft: 12 }, { okT: "커다란 돛천이 생겼어요." }),
  ], { when: ["am", "pm"], place: "wreck" }),
  C("hotspring", "♨️ 화산 기슭에 김이 모락모락 나는 온천이 있어요.", [
    O("온천욕", "체력 +20, 정신력 +15", { hp: 20, mind: 15 }, { okT: "아아~ 살 것 같아요." }),
    O("온천물로 요리", "음식 1 → 배부름 +40", { hun: 40 }, { need: { food: 1 }, okT: "온천 달걀처럼 맛있어요!" }),
    O("뜨거운 물 담기", "물 +2", { water: 2 }, { okT: "식혀서 마시면 돼요." }),
    O("유황 모으기", "약 +2, 냄새", { med: 2, mind: -4 }, { okT: "소독약으로 쓸 수 있어요." }),
  ], { place: "volcano" }),
  C("eruption", "🌋 화산이 우르릉거리며 연기를 뿜어요!", [
    O("멀리 피하기", "안전", { mind: -4 }, { p: 0.9, no: { hp: -12 }, okT: "무사히 피했어요.", noT: "뜨거운 재가 떨어졌어요!" }),
    O("흑요석 줍기", "도구 +2, 위험!", { tool: 2 }, { p: 0.5, no: { hp: -20 }, okT: "새까만 흑요석 칼날을 얻었어요!", noT: "용암 근처에서 화상을 입었어요!" }),
    O("불씨 얻기", "불 +4", { fire: 4, mind: 4 }, { p: 0.75, no: { hp: -10 }, okT: "꺼지지 않는 불씨!", noT: "너무 뜨거워요!" }),
    O("연기로 구조 신호", "뗏목 +15", { raft: 15, mind: 6 }, { okT: "멀리서도 보이는 큰 연기!" }),
  ], { place: "volcano", w: 0.8 }),
  // ===== 12-10 보스 사건 (5일마다 아침 → 오후에 이어짐) =====
  C("tsunami", "🌊 바닷물이 갑자기 쭉 빠져나가요… 쓰나미가 와요!", [
    O("높은 곳으로 대피", "체력 지킴", { mind: -4 }, { p: 0.8, no: { hp: -18 }, okT: "언덕 위로 피했어요!", noT: "오르다 미끄러졌어요!" }),
    O("짐부터 챙기기", "욕심 내면 위험", { food: 1, water: 1 }, { p: 0.45, no: { hp: -25 }, okT: "짐을 들고 겨우 피했어요!", noT: "파도에 휩쓸렸어요!" }),
    O("나무에 몸 묶기", "나무 2", {}, { need: { wood: 2 }, p: 0.9, no: { hp: -12 }, okT: "꽉 붙잡고 버텼어요!", noT: "밧줄이 풀렸어요!" }),
    O("쉼터 지키기", "무모한 선택", { mind: 10 }, { p: 0.3, no: { hp: -22, shel: -1 }, okT: "기적처럼 쉼터가 버텼어요!", noT: "쉼터와 함께 떠밀려 갔어요!" }),
  ], { when: [], boss: "tsunami", chain: "tsunami2" }),
  C("tsunami2", "🌊 거대한 파도가 지나갔어요. 섬이 엉망이에요…", [
    O("떠밀려 온 물건 줍기", "운", { food: 2, wood: 3, tool: 1 }, { p: 0.7, no: { hp: -8 }, okT: "바다가 선물을 두고 갔어요!", noT: "날카로운 잔해에 베였어요." }),
    O("쉼터 다시 짓기", "나무 2 → 쉼터 +1", { shel: 1, mind: 6 }, { need: { wood: 2 }, okT: "더 튼튼하게 다시 지었어요!" }),
    O("다친 곳 치료", "약 1 → 체력 +30", { hp: 30 }, { need: { med: 1 }, okT: "붕대를 감았어요." }),
    O("바다에 소리치기", "정신력 +15", { mind: 15 }, { p: 0.7, no: { mind: -8 }, okT: "\"난 안 져!\"", noT: "목만 쉬었어요…" }),
  ], { when: [], boss2: "tsunami" }),
  C("pirates", "🏴‍☠️ 해적선이 섬에 닻을 내렸어요!", [
    O("숨기", "들키면 털려요", { mind: -4 }, { p: 0.7, no: { food: -2, water: -2 }, okT: "덤불 속에서 숨죽였어요.", noT: "들켜서 음식을 빼앗겼어요!" }),
    O("협상하기", "말빨 승부", { food: 2, raft: 10 }, { p: 0.5, no: { food: -2, mind: -10 }, okT: "해적 선장이 웃으며 선물을 줬어요!", noT: "비웃음만 샀어요…" }),
    O("함정 파기", "나무 2", { mind: 8 }, { need: { wood: 2 }, p: 0.75, no: { hp: -15 }, okT: "해적 둘이 구덩이에 빠졌어요!", noT: "함정이 들켰어요!" }),
    O("맞서 싸우기", "아주 위험!", { tool: 1, food: 3 }, { p: 0.4, no: { hp: -30 }, okT: "해적들이 도망갔어요! 칼을 주웠어요!", noT: "크게 다쳤어요…" }),
  ], { when: [], boss: "pirates", chain: "pirates2" }),
  C("pirates2", "🏴‍☠️ 해적들이 떠나려고 해요. 마지막 기회!", [
    O("배에 몰래 타기", "성공하면 탈출!", { escape: 1, end: "pirate" }, { p: 0.25, no: { hp: -20, mind: -10 }, okT: "🎉 해적선 짐칸에 숨어 섬을 빠져나왔어요!", noT: "들켜서 바다에 던져졌어요!" }),
    O("보물 훔치기", "운", { med: 2, food: 2, tool: 1 }, { p: 0.5, no: { hp: -18 }, okT: "보물 상자를 들고 튀었어요!", noT: "붙잡혀 혼났어요…" }),
    O("지도 빼앗기", "뗏목 +35", { raft: 35 }, { p: 0.6, no: { hp: -12 }, okT: "육지로 가는 지도를 손에 넣었어요!", noT: "지도가 찢어졌어요…" }),
    O("손 흔들어 보내기", "정신력 +6", { mind: 6 }, { okT: "다신 오지 마…" }),
  ], { when: [], boss2: "pirates" }),
  C("typhoon", "🌀 태풍이 다가와요! 하늘이 새까매졌어요.", [
    O("쉼터 보강", "나무 3 → 쉼터 +1", { shel: 1, mind: 5 }, { need: { wood: 3 }, okT: "쉼터를 단단히 묶었어요!" }),
    O("동굴로 피신", "안전한 편", { mind: -4 }, { p: 0.75, no: { hp: -15 }, okT: "동굴에서 바람을 피했어요.", noT: "가다가 나뭇가지에 맞았어요!" }),
    O("물·음식 모으기", "물 +3, 음식 +1, 위험", { water: 3, food: 1 }, { p: 0.55, no: { hp: -18 }, okT: "비바람 속에서 챙겼어요!", noT: "바람에 날아갈 뻔했어요!" }),
    O("불 지키기", "나무 1 → 불 +3", { fire: 3 }, { need: { wood: 1 }, p: 0.6, no: { hp: -10 }, okT: "불씨를 지켜냈어요!", noT: "불이 꺼지고 감기에 걸렸어요." }),
  ], { when: [], boss: "typhoon", chain: "typhoon2" }),
  C("typhoon2", "🌀 태풍의 눈! 잠깐 조용해졌어요. 곧 반대쪽 바람이 와요.", [
    O("무너진 곳 고치기", "나무 2 → 쉼터 +1", { shel: 1 }, { need: { wood: 2 }, okT: "제때 고쳤어요!" }),
    O("빗물 받기", "물 +4", { water: 4, thi: 20 }, { okT: "통마다 빗물!" }),
    O("꼭 붙어 버티기", "정신력 승부", { mind: 15 }, { p: 0.6, no: { hp: -20, mind: -10 }, okT: "태풍이 지나갔어요! 살았다!", noT: "밤새 무서웠어요…" }),
    O("날아온 물건 줍기", "나무 +4, 도구 +1", { wood: 4, tool: 1 }, { p: 0.6, no: { hp: -15 }, okT: "태풍이 재료를 잔뜩 몰고 왔어요!", noT: "날아온 판자에 맞았어요!" }),
  ], { when: [], boss2: "typhoon" }),
  // ===== 12-11 4차 카드: 기지 · 퀘스트 · 엔딩 =====
  C("build", "🏗️ 오늘은 기지를 넓힐 기회! 무엇을 지을까요?", [
    O("나무 모으기", "나무 +2 (다음에 짓기)", { wood: 2 }, { okT: "다음 공사를 위해 나무를 쌓아 뒀어요." }),
  ], { when: ["am", "pm"], min: 2, cond: (g) => BUILD_ORDER.some(k => !g.base.includes(k)) && g.s.wood >= 2, w: 3 }),
  C("letter", "🍾 코르크로 꽉 막힌 오래된 병이 떠밀려 왔어요. 안에 누런 종이가!", [
    O("편지 펼쳐 보기", "🗺️ 지도 조각일지도?", { map: 1, mind: 6 }, { okT: "낡은 보물 지도의 한 조각이에요! (1/3)" }),
    O("병에 물 담기", "물 +2", { water: 2 }, { okT: "튼튼한 물병이 생겼어요." }),
    O("구조 편지 써서 띄우기", "구조 신호 +3", { signal: 3, mind: 5 }, { okT: "누군가 읽어 주길…" }),
  ], { when: ["am", "pm"], min: 2, cond: (g) => g.q.map === 0, w: 1.4 }),
  C("map2", "🗺️ 지도 조각에 그려진 폭포 뒤쪽… 뭔가 반짝여요!", [
    O("폭포 뒤로 들어가기", "미끄러우면 다쳐요", { map: 1 }, { p: 0.7, no: { hp: -12 }, okT: "바위 틈에서 두 번째 지도 조각! (2/3)", noT: "미끄러져 물에 빠졌어요." }),
    O("밧줄 걸고 들어가기", "나무 1", { map: 1 }, { need: { wood: 1 }, okT: "안전하게 두 번째 조각을 찾았어요! (2/3)" }),
    O("다음에 오기", "정신력 +5", { mind: 5 }, { okT: "오늘은 쉬어요." }),
  ], { when: ["am", "pm"], place: "falls", cond: (g) => g.q.map === 1, w: 2 }),
  C("map3", "🗺️ 동굴 벽에 지도와 같은 무늬가 새겨져 있어요!", [
    O("무늬 따라 파 보기", "도구가 있으면 쉬워요", { map: 1 }, { p: 0.65, no: { hp: -10, mind: -5 }, okT: "마지막 지도 조각! 보물 위치가 보여요! (3/3)", noT: "돌이 무너졌어요!" }),
    O("횃불 들고 천천히", "불 필요", { map: 1, mind: 5 }, { need: { fire: 1 }, okT: "불빛에 숨은 조각이 드러났어요! (3/3)" }),
    O("무서워서 나가기", "정신력 −3", { mind: -3 }, { okT: "다음에 다시 와요…" }),
  ], { when: ["am", "pm"], place: "cave", cond: (g) => g.q.map === 2, w: 2 }),
  C("treasure", "🗝️ 지도가 가리킨 곳에 오래된 문이 있어요. 바다로 이어진 비밀 통로!", [
    O("비밀 통로로 탈출", "성공하면 보물섬 엔딩", { escape: 1, end: "secret" }, { p: 0.7, no: { hp: -20, mind: -10 }, okT: "🎉 통로 끝에 작은 배와 금화가! 보물을 싣고 섬을 떠났어요!", noT: "물이 차올라 겨우 빠져나왔어요…" }),
    O("보물만 챙기기", "음식·약·뗏목", { food: 3, med: 2, raft: 30 }, { okT: "금화 대신 쓸모 있는 것들을 챙겼어요." }),
  ], { when: ["am", "pm"], cond: (g) => g.q.map >= MAP_GOAL && !g.q.trDone, w: 3, end: 1 }),
  C("smoke", "💨 높은 바위에 올라가면 멀리서도 보일 것 같아요.", [
    O("연기 신호 올리기", "불 필요 → 구조 신호 +3", { signal: 3 }, { need: { fire: 1 }, okT: "검은 연기가 하늘 높이 올라가요!" }),
    O("돌로 SOS 쓰기", "구조 신호 +2", { signal: 2, hun: -6 }, { okT: "모래밭에 커다란 SOS!" }),
    O("거울로 반짝반짝", "운 좋으면 +4", { signal: 4 }, { p: 0.5, no: { mind: -4 }, okT: "멀리서 뭔가 반짝 대답했어요!", noT: "구름이 해를 가렸어요." }),
  ], { when: ["am", "pm"], min: 3, w: 1.4 }),
  C("rescue", "🚢 수평선에 배가 보여요! 구조 신호를 보고 온 걸까요?", [
    O("불 크게 피우기", "나무 2 → 구조 엔딩", { escape: 1, end: "rescue" }, { need: { wood: 2 }, p: 0.8, no: { mind: -15 }, okT: "🎉 배가 방향을 틀었어요! 구조됐어요!", noT: "배가 그냥 지나갔어요…" }),
    O("헤엄쳐서 다가가기", "위험!", { escape: 1, end: "rescue" }, { p: 0.4, no: { hp: -25 }, okT: "🎉 선원이 밧줄을 던져 줬어요! 구조 성공!", noT: "파도에 휩쓸려 돌아왔어요…" }),
    O("옷 흔들며 소리치기", "운", { escape: 1, end: "rescue" }, { p: 0.5, no: { mind: -10, signal: -4 }, okT: "🎉 망원경으로 우리를 봤대요! 구조 성공!", noT: "못 봤나 봐요…" }),
  ], { cond: (g) => g.q.signal >= SIGNAL_GOAL, w: 3, end: 1 }),
  C("stranger", "🧔 섬 반대편에서 다른 조난자가 걸어와요!", [
    O("동료로 받아들이기", "정신력 크게 + · 음식을 나눠 먹어요", { friend: 1, mind: 20, food: -1 }, { okT: "\"고마워요! 같이 살아남아요!\"" }),
    O("물건만 바꾸기", "음식 1 → 도구 +1", { tool: 1 }, { need: { food: 1 }, okT: "칼을 받았어요." }),
    O("경계하며 지켜보기", "정신력 −5", { mind: -5 }, { okT: "그는 다시 숲으로 사라졌어요." }),
  ], { when: ["am", "pm"], min: 4, cond: (g) => !g.q.friend && !g.q.strangerSeen, w: 1.3 }),
  C("idol", "🗿 동굴 깊은 곳 제단에 황금 우상이 놓여 있어요.", [
    O("우상 가져가기", "저주일까 보물일까", { idol: 1 }, { p: 0.55, no: { hp: -15, mind: -10 }, okT: "묵직한 황금 우상! 화산 쪽을 가리키는 것 같아요.", noT: "함정이 발동했어요! 우상은 놓쳤어요." }),
    O("절만 하고 나오기", "정신력 +10", { mind: 10 }, { okT: "마음이 편안해졌어요." }),
  ], { when: ["am", "pm"], place: "cave", min: 4, cond: (g) => !g.q.idol, w: 1.2 }),
  C("temple", "🌋 화산 꼭대기에 우상을 놓을 자리가 있는 신전이 있어요!", [
    O("우상을 바치기", "성공하면 왕 엔딩", { escape: 1, end: "king" }, { p: 0.45, no: { hp: -30 }, okT: "🎉 신전이 빛나고 원주민들이 나타나 당신을 섬의 왕으로 모셨어요!", noT: "용암이 끓어올라 겨우 도망쳤어요!" }),
    O("우상을 팔 거리로 남기기", "뗏목 +25", { raft: 25 }, { okT: "황금으로 뗏목을 튼튼하게 보강했어요." }),
  ], { when: ["am", "pm"], place: "volcano", cond: (g) => g.q.idol && !g.q.tmDone && g.day >= 10, w: 2, end: 1 }),
  C("village", "🏘️ 기지가 꽤 마을 같아졌어요. 동료가 \"여기서 살자\"고 해요.", [
    O("섬에 정착하기", "섬마을 엔딩", { escape: 1, end: "village" }, { p: 0.9, no: { mind: -10 }, okT: "🎉 오늘부터 여기가 우리 마을! 섬마을 정착 엔딩!", noT: "아직은 집이 그리워요…" }),
    O("조금 더 지내 보기", "정신력 +10", { mind: 10 }, { okT: "천천히 결정해요." }),
  ], { cond: (g) => g.base.length >= 4 && g.q.friend && g.day >= 9, w: 3, end: 1 }),
];
export const CARD = Object.fromEntries(CARDS.map(c => [c.k, c]));
// 직업 제안 (5번 선택지) — 직업마다 2~3개 중 하나
export const PROPS = {
  cook: [O("특제 생선 스튜", "음식 1 → 배부름 +45, 정신력 +12", { hun: 45, mind: 12 }, { need: { food: 1 }, okT: "요리사의 손맛! 기운이 펄펄 나요." }),
    O("야자 수프", "물 1 → 배부름 +25, 수분 +20", { hun: 25, thi: 20 }, { need: { water: 1 }, okT: "따끈한 수프 한 그릇." }),
    O("남은 재료로 간식", "음식 +2", { food: 2, mind: 5 }, { okT: "버릴 게 하나도 없어요!" })],
  hunter: [O("멧돼지 사냥", "음식 +5, 다칠 수도", { food: 5 }, { p: 0.7, no: { hp: -14 }, okT: "커다란 멧돼지를 잡았어요!", noT: "멧돼지 박치기에 맞았어요." }),
    O("덫 여러 개 놓기", "나무 1 → 음식 +3", { food: 3 }, { need: { wood: 1 }, okT: "덫마다 뭔가 걸렸어요." })],
  doctor: [O("응급 치료", "체력 +30", { hp: 30, mind: 5 }, { okT: "붕대를 감고 나니 한결 나아요." }),
    O("약초 찾기", "약 +2", { med: 2 }, { p: 0.85, no: { mind: -3 }, okT: "약초를 한 아름 땄어요.", noT: "비슷한 풀뿐이었어요." }),
    O("마음 상담", "정신력 +25", { mind: 25 }, { okT: "속 얘기를 하니 후련해요." })],
  builder: [O("쉼터 크게 짓기", "나무 3 → 쉼터 +1, 정신력 +", { shel: 1, mind: 8 }, { need: { wood: 3 }, okT: "2층 오두막 완성!" }),
    O("도구 만들기", "나무 2 → 도구 +1", { tool: 1 }, { need: { wood: 2 }, okT: "도끼와 망치가 생겼어요." }),
    O("뗏목 작업", "나무 2 → 뗏목 +30", { raft: 30 }, { need: { wood: 2 }, okT: "전문가의 뗏목 솜씨!" })],
  scout: [O("섬 꼭대기 정찰", "정신력 +15, 물 +2, 🗺️ 새 장소", { mind: 15, water: 2, place: 1 }, { p: 0.8, no: { hp: -8 }, okT: "섬 전체가 보여요! 샘을 찾았어요.", noT: "미끄러졌어요." }),
    O("숨은 보급품 찾기", "운이 좋으면 대박", { food: 3, med: 1, wood: 2 }, { p: 0.6, no: { hun: -10 }, okT: "옛 조난자의 보급품!", noT: "하루 종일 헛걸음했어요." })],
  fisher: [O("작살 낚시", "음식 +4", { food: 4 }, { p: 0.8, no: { thi: -8 }, okT: "팔뚝만 한 물고기!", noT: "오늘은 입질이 없어요." }),
    O("바닷물 증류", "불 필요 → 물 +4", { water: 4 }, { need: { fire: 1 }, okT: "짠물을 끓여 맑은 물을 만들었어요." })],
};
const RES = ["food", "water", "wood", "med"];
export const PER_DAY = 3;

export class IslandGame {
  /** opts: { mode: solo|streamer, nick(스트리머/나), job(혼자 하기 직업) } */
  constructor({ seed = 1, mode = "streamer", nick = "스트리머", job = null } = {}) {
    this.seed = seed >>> 0 || 1; this.rng = seededRng(this.seed); this.mode = mode === "solo" ? "solo" : "streamer"; this.nick = String(nick || "").slice(0, 14) || "스트리머";
    this.s = { hp: 100, hun: 80, thi: 80, mind: 80, food: 2, water: 2, wood: 1, med: 0, tool: 0, shel: 0, fire: 0, raft: 0 };
    this.turn = 0; this.phase = "vote"; this.over = false; this.escaped = false; this.cause = "";
    this.jobs = new Map(); this.nicks = new Map(); this.votes = new Map(); this.prop = null; this.propUsed = new Map();
    this.recent = []; this.last = null; this.log = []; this.voters = new Set(); this.hist = [];
    this.soloJob = JOBS[job] ? job : null;
    this.places = ["beach"]; this.placeLog = []; this.pets = []; this.petLog = []; this.chain = ""; this.bossDays = []; this.bosses = []; this.bossS1 = false;
    this.wx = "sunny"; this.wxUntil = 3; this.wxLog = []; this.base = []; this.baseLog = []; this.q = { map: 0, signal: 0, idol: false, friend: false }; this.ending = "";
    this.perks = { veto: 1, luck: 1, aid: 1 }; this.vetoOn = false; this.luckOn = false; this.dons = []; this.pts = new Map();
    this._deal();
  }
  get day() { return Math.floor(this.turn / PER_DAY) + 1; }
  get time() { return TIMES[this.turn % PER_DAY]; }
  /** 버틴 날수 (소수 1자리: 턴 단위) */
  get days() { return Math.round((this.turn / PER_DAY) * 10) / 10; }
  _unlockPlace(force = false) {
    const nx = PLACES[this.places.length]; if (!nx || (!force && this.day < nx.day)) return false;
    this.places.push(nx.k); this.placeLog.push({ k: nx.k, turn: this.turn }); return true;
  }
  _deal() {
    const time = this.time, day = this.day;
    if (time === "am") { while (this._unlockPlace()) {} this._weather(); }
    this.vetoOn = false; this.luckOn = false;
    let card = null;
    if (this.chain) { card = CARD[this.chain]; this.chain = ""; }
    else if (time === "am" && day % BOSS_DAY === 0 && !this.bossDays.includes(day)) {
      this.bossDays.push(day); const seen = this.bosses.map(b => b.k), keys = Object.keys(BOSSES), fresh = keys.filter(k => !seen.includes(k)), list = fresh.length ? fresh : keys;
      card = CARD[list[Math.floor(this.rng() * list.length)]];
    }
    const pool = CARDS.filter(c => c.when.includes(time) && day >= c.min && (!c.cond || c.cond(this)) && (!c.place || this.places.includes(c.place)) && !this.recent.includes(c.k));
    const ends = pool.filter(c => c.k === "escape" || c.end);
    if (!card && ends.length && this.rng() < 0.6) card = ends[Math.floor(this.rng() * ends.length)];
    if (!card) { const tot = pool.reduce((a, c) => a + c.w, 0); let r = this.rng() * tot; for (const c of pool) { r -= c.w; if (r <= 0) { card = c; break; } } card = card || pool[0] || CARDS[0]; }
    if (card.k === "build") card = { ...card, opts: this._buildOpts() };
    if (card.k === "stranger") this.q.strangerSeen = true;
    this.card = card; this.recent.push(card.k); if (this.recent.length > 9) this.recent.shift();
    this.votes = new Map(); this.prop = null; this.phase = "vote"; this.last = null;
    if (this.mode === "solo" && this.soloJob && (this.propUsed.get("me") || -1) < day) this._mkProp("me", this.soloJob, this.nick, true);
  }
  /** 지금 고를 수 있는 선택지 (5번 = 직업 제안) */
  options() { const o = this.card.opts.slice(); if (this.prop) o.push(this.prop.opt); return o; }
  can(opt) { for (const k in opt.need) { if (k === "fire") { if (this.s.fire <= 0) return false; } else if ((this.s[k] || 0) < opt.need[k]) return false; } return true; }
  // ===== 입력 (기록됨) =====
  chat(id, c, nick) {
    if (this.over || typeof id !== "string" || !id || !c) return "bad";
    this.log.push(["c", this.turn, id, cmdKey(c), String(nick || "").slice(0, 14)]);
    return this._chat(id, cmdKey(c), nick);
  }
  _chat(id, key, nick) {
    if (nick && !this.nicks.has(id)) this.nicks.set(id, String(nick).slice(0, 14));
    if (key.startsWith("job:")) { const k = key.slice(4); if (!JOBS[k]) return "bad"; const had = this.jobs.get(id); if (had === k) return "same"; this.jobs.set(id, k); return had ? "change" : "job"; }
    if (this.phase !== "vote") return "closed";
    if (key === "prop") { const k = this.jobs.get(id); if (!k) return "nojob"; if (this.prop) return "taken"; if ((this.propUsed.get(id) || 0) >= this.day) return "used"; this._mkProp(id, k, this.nicks.get(id) || nick); return "prop"; }
    if (/^v[1-5]$/.test(key)) {
      const n = +key[1]; if (n > this.options().length) return "range";
      if (this.votes.has(id)) return "dup"; // 한 턴에 한 번 (처음 표만)
      this.votes.set(id, n); this.voters.add(id); return "vote";
    }
    return "bad";
  }
  _mkProp(id, k, nick, solo = false) {
    const list = PROPS[k], opt = list[Math.floor(this.rng() * list.length)];
    this.prop = { id, k, nick: nick || "시청자", opt: { ...opt, job: k, by: nick || "시청자" } }; this.propUsed.set(id, this.day);
    return solo;
  }
  /** 혼자 하기: 내가 고르기 = 투표 + 마감 */
  pick(n) { if (this.mode !== "solo" || this.phase !== "vote") return false; const o = this.options()[n - 1]; if (!o || !this.can(o)) return false; this.log.push(["p", this.turn, n]); return this._pick(n); }
  _pick(n) { this.votes = new Map([["me", n]]); return this._close(); }
  /** 투표 마감 → 실행 (화면이 시간 다 되면 부름) */
  close() { if (this.phase !== "vote" || this.over) return false; this.log.push(["x", this.turn]); return this._close(); }
  tally() { const n = this.options().length, t = new Array(n).fill(0); for (const v of this.votes.values()) if (v <= n) t[v - 1]++; return t; }
  _close() {
    if (this.phase !== "vote") return false;
    const opts = this.options(), t = this.tally();
    // 할 수 있는 것 중 표가 가장 많은 것 (같으면 무작위, 표가 없으면 할 수 있는 것 중 무작위)
    const okIdx = opts.map((o, i) => i).filter(i => this.can(opts[i]));
    let best = -1, cand = [];
    for (const i of okIdx) { if (t[i] > best) { best = t[i]; cand = [i]; } else if (t[i] === best) cand.push(i); }
    let pickI = cand.length ? cand[Math.floor(this.rng() * cand.length)] : 0;
    let vetoed = -1;
    if (this.vetoOn && okIdx.length > 1) { vetoed = pickI; const rest = okIdx.filter(i => i !== pickI); let b2 = -1, c2 = []; for (const i of rest) { if (t[i] > b2) { b2 = t[i]; c2 = [i]; } else if (t[i] === b2) c2.push(i); } pickI = c2[Math.floor(this.rng() * c2.length)]; }
    this.vetoOn = false;
    const opt = opts[pickI], blocked = opts.map((o, i) => (!this.can(o) && t[i] > 0 ? i : -1)).filter(i => i >= 0);
    // 실행
    for (const k in opt.need) if (k !== "fire") this.s[k] -= opt.need[k];
    const isBoss = !!(this.card.boss || this.card.boss2), tower = this.base.includes("tower");
    const toolBonus = (opt.job ? 0.05 : 0) + this.s.tool * 0.04 + (tower ? 0.05 : 0) + (this.wx === "fog" && !tower ? -0.08 : 0) + (isBoss && this.base.includes("fence") ? 0.12 : 0) + (this.luckOn ? 0.3 : 0);
    const lucky = this.luckOn; this.luckOn = false;
    const success = opt.p >= 1 || this.rng() < Math.min(0.97, Math.max(0.03, opt.p + toolBonus));
    const fx = success ? opt.ok : opt.no, before = { ...this.s };
    this._apply(fx, success);
    if (fx.escape && success) { this.escaped = true; this.ending = fx.end || "raft"; }
    if (this.card.k === "treasure") this.q.trDone = true; if (this.card.k === "temple") this.q.tmDone = true;
    this._points(t, pickI, opt, success);
    const res = { turn: this.turn, day: this.day, time: this.time, card: this.card.k, idx: pickI, opt, success, txt: success ? opt.okT : opt.noT, tally: t, votes: this.votes.size, blocked, delta: {}, vetoed, lucky, ending: this.ending };
    if (this.card.chain) { this.chain = this.card.chain; this.bossS1 = success; res.boss = 1; }
    else if (this.card.boss2) { const win = this.bossS1 && success; this.bosses.push({ k: this.card.boss2, ok: win, day: this.day }); res.boss = 2; res.bossWin = win; if (win) this._apply(BOSS_PRIZE, true); }
    // 턴 끝: 배고픔·목마름·밤 추위 (날이 갈수록 조금씩 더 힘들게)
    this._endTurn();
    for (const k in this.s) if (this.s[k] !== before[k]) res.delta[k] = this.s[k] - before[k];
    this.last = res; this.hist.push({ t: this.turn, k: this.card.k, i: pickI, ok: success });
    this.phase = "result";
    if (this.escaped) this._finish("escape");
    else if (this.s.hp <= 0) this._finish(this.s.thi <= 0 ? "thirst" : this.s.hun <= 0 ? "hunger" : this.s.mind <= 0 ? "mind" : "hp");
    return true;
  }
  _apply(fx, success) {
    const s = this.s;
    for (const k in fx) {
      let v = fx[k]; if (k === "escape") continue;
      if (k === "pet") { if (success && PETS[v] && !this.pets.includes(v) && this.pets.length < 4) { this.pets.push(v); this.petLog.push({ k: v, turn: this.turn }); } else if (success) s.mind = Math.min(STAT_MAX, s.mind + 5); continue; }
      if (k === "place") { if (success && !this._unlockPlace(true)) s.mind = Math.min(STAT_MAX, s.mind + 5); continue; }
      if (k === "end") continue;
      if (k === "build") { if (success && BUILD[v] && !this.base.includes(v)) { this.base.push(v); this.baseLog.push({ k: v, turn: this.turn }); } continue; }
      if (k === "map") { this.q.map = Math.max(0, Math.min(MAP_GOAL, this.q.map + v)); continue; }
      if (k === "signal") { this.q.signal = Math.max(0, Math.min(99, this.q.signal + v)); continue; }
      if (k === "idol") { if (success) this.q.idol = true; continue; }
      if (k === "friend") { if (success) this.q.friend = true; continue; }
      if (RES.includes(k) && v > 0 && success) v += Math.floor(s.tool / 2); // 도구가 있으면 더 많이 얻음
      if (k === "fire") s.fire = Math.max(0, s.fire + v);
      else if (k === "shel") s.shel = Math.max(0, Math.min(3, s.shel + v));
      else if (k === "tool") s.tool = Math.max(0, Math.min(3, s.tool + v));
      else if (k === "raft") s.raft = Math.max(0, Math.min(150, s.raft + v));
      else if (["hp", "hun", "thi", "mind"].includes(k)) s[k] = Math.max(0, Math.min(STAT_MAX, s[k] + v));
      else s[k] = Math.max(0, Math.min(99, (s[k] || 0) + v));
    }
  }
  _endTurn() {
    const s = this.s, d = this.day, hard = 1 + Math.max(0, d - 4) * 0.06, night = this.time === "night";
    s.hun = Math.max(0, s.hun - Math.round(9 * hard)); s.thi = Math.max(0, s.thi - Math.round((this.time === "pm" ? 13 : 10) * hard));
    s.mind = Math.max(0, s.mind - Math.round((night && s.fire <= 0 ? 6 : 2) * hard));
    // 자동으로 먹고 마심
    if (s.hun < 55 && s.food > 0) { s.food--; s.hun = Math.min(STAT_MAX, s.hun + 32); }
    if (s.thi < 55 && s.water > 0) { s.water--; s.thi = Math.min(STAT_MAX, s.thi + 36); }
    const P = this.pets, B = this.base, wx = this.wx;
    if (P.includes("dog")) s.mind = Math.min(STAT_MAX, s.mind + 2);
    if (B.includes("hut")) s.mind = Math.min(STAT_MAX, s.mind + 1);
    if (this.q.friend) s.mind = Math.min(STAT_MAX, s.mind + 1);
    if (wx === "sunny") s.mind = Math.min(STAT_MAX, s.mind + 1);
    if (wx === "heat") s.thi = Math.max(0, s.thi - 5);
    if (wx === "cold") s.hun = Math.max(0, s.hun - 3);
    if (wx === "rain") s.mind = Math.max(0, s.mind - 1);
    if (night && B.includes("garden")) s.food = Math.min(99, s.food + (wx === "rain" ? 2 : 1));
    if (night) { if (P.includes("monkey")) s.food = Math.min(99, s.food + 1); if (P.includes("crab")) s.wood = Math.min(99, s.wood + 1); if (P.includes("parrot")) s.raft = Math.min(150, s.raft + 3); }
    if (night) { if (s.fire <= 0) s.hp -= Math.max(1, Math.round((7 - s.shel * 2 - (P.includes("dog") ? 2 : 0) - (B.includes("hut") ? 1 : 0) - (B.includes("fence") ? 1 : 0) + (wx === "cold" ? 3 : 0)) * hard)); else s.mind = Math.min(STAT_MAX, s.mind + 3); }
    if (s.fire > 0) s.fire--; if (wx === "rain" && s.fire > 0 && this.time !== "night") s.fire--;
    if (s.hun <= 0) s.hp -= Math.round(12 * hard); if (s.thi <= 0) s.hp -= Math.round(15 * hard); if (s.mind <= 0) s.hp -= 8;
    if (s.hun >= 50 && s.thi >= 50 && s.mind >= 30) s.hp += 3 + s.shel;
    s.hp = Math.max(0, Math.min(STAT_MAX, s.hp));
  }
  // ===== 12-11 4차 =====
  _weather() {
    const d = this.day; let am = 0;
    if (d >= this.wxUntil) {
      const odds = WX_ODDS[seasonOf(d).k], keys = Object.keys(odds), tot = keys.reduce((a, k) => a + odds[k], 0); let r = this.rng() * tot, pick = keys[0];
      for (const k of keys) { r -= odds[k]; if (r <= 0) { pick = k; break; } }
      this.wx = pick; this.wxUntil = d + 1 + Math.floor(this.rng() * 3); this.wxLog.push({ k: pick, day: d });
    }
    const s = this.s, B = this.base;
    if (B.includes("well")) s.water = Math.min(99, s.water + 1);
    if (this.wx === "rain") s.water = Math.min(99, s.water + 1);
    if (B.includes("beacon")) this.q.signal = Math.min(99, this.q.signal + (this.wx === "fog" ? 1 : 2));
    return am;
  }
  _buildOpts() {
    const left = BUILD_ORDER.filter(k => !this.base.includes(k)), out = [];
    // 쌀 수 있는 것 먼저, 최대 3개 + 「나무 모으기」
    const sorted = left.map((k, i) => ({ k, i, ok: this.can({ need: BUILD[k].need }) })).sort((a, b) => (b.ok - a.ok) || (a.i - b.i)).slice(0, 3);
    for (const { k } of sorted) { const b = BUILD[k]; out.push(O(b.name + " 짓기", b.desc, { build: k, mind: 6 }, { need: b.need, okT: b.ico + " " + b.name + " 완성!" })); }
    out.push(CARD.build.opts[0]);
    return out;
  }
  /** 시청자 공로 점수: 실행된 선택지에 투표 (성공 10 · 실패 4) · 다른 데 투표 1 · 직업 제안이 뽑힘 (성공 25 · 실패 8) */
  _points(t, pickI, opt, success) {
    if (this.mode !== "streamer") return;
    for (const [id, n] of this.votes) this.pts.set(id, (this.pts.get(id) || 0) + (n - 1 === pickI ? (success ? 10 : 4) : 1));
    if (opt.job && this.prop && this.prop.id !== "me") { const id = this.prop.id; this.pts.set(id, (this.pts.get(id) || 0) + (success ? 25 : 8)); }
  }
  /** 후원 보급품 (등급 1~4). 반환: 받은 효과 또는 null */
  donate(tier, nick) {
    if (this.over || !(tier >= 1 && tier <= DON_TIERS.length)) return null;
    this.log.push(["d", this.turn, tier | 0, String(nick || "").slice(0, 14)]); return this._donate(tier | 0, nick);
  }
  _donate(tier, nick) {
    if (this.over || !(tier >= 1 && tier <= DON_TIERS.length)) return null;
    const d = DON_TIERS[tier - 1], full = this.dons.length >= DON_MAX, before = { ...this.s };
    this.dons.push({ tier, nick: String(nick || "").slice(0, 14), turn: this.turn });
    if (!full) this._apply(d.fx, true); else this.s.mind = Math.min(STAT_MAX, this.s.mind + 2);
    const delta = {}; for (const k in this.s) if (this.s[k] !== before[k]) delta[k] = this.s[k] - before[k];
    return { tier, full, delta };
  }
  /** 스트리머 특권 카드 (투표 중, 한 판에 하나씩) */
  perk(k) { if (!this._perkOk(k)) return false; this.log.push(["k", this.turn, k]); return this._perk(k); }
  _perkOk(k) { return !this.over && this.phase === "vote" && !!PERKS[k] && this.perks[k] > 0 && !(k === "veto" && (this.mode === "solo" || this.vetoOn)) && !(k === "luck" && this.luckOn); }
  _perk(k) {
    if (!this._perkOk(k)) return false; this.perks[k]--;
    if (k === "veto") this.vetoOn = true; else if (k === "luck") this.luckOn = true;
    else { const s = this.s; s.hp = Math.min(STAT_MAX, s.hp + 25); s.hun = Math.min(STAT_MAX, s.hun + 20); s.thi = Math.min(STAT_MAX, s.thi + 20); s.mind = Math.min(STAT_MAX, s.mind + 10); }
    return true;
  }
  /** 공로 순위 (시청자) */
  topPts(n = 10) { return [...this.pts].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, p]) => ({ id, nick: this.nicks.get(id) || "시청자", pts: p })); }
  /** 결과 보고 다음 턴으로 (화면이 부름) */
  next() { if (this.phase !== "result" || this.over) return false; this.log.push(["n", this.turn]); return this._next(); }
  _next() { if (this.phase !== "result" || this.over) return false; this.turn++; this._deal(); return true; }
  /** 그만하기 (스트리머) */
  quit() { if (this.over) return false; this.log.push(["q", this.turn]); this.midQuit = this.phase === "vote"; this._finish("quit"); return true; }
  _finish(cause) { if (this.over) return; this.over = true; this.cause = cause; if (this.phase !== "result") this.phase = "result"; }
  /** 기록 점수: 버틴 턴 수 (탈출하면 +9턴 = 3일) */
  get score() { return this.turn + (this.phase === "result" && this.s.hp > 0 && !this.midQuit ? 1 : 0) + (this.escaped ? 9 : 0); }
  /** 버틴 날수 (표시용, 소수 1자리) */
  get daysLived() { return Math.round((this.score / PER_DAY) * 10) / 10; }
  jobCount() { const c = {}; for (const k of this.jobs.values()) c[k] = (c[k] || 0) + 1; return c; }
}

/** 서버용: 기록대로 다시 돌리기. 이상한 기록이면 null */
export function replay({ seed, opts = {}, log = [], maxTurns = 3000 }) {
  const g = new IslandGame({ ...opts, seed });
  for (const e of log) {
    if (!Array.isArray(e) || e[1] !== g.turn || g.over) return null;
    if (e[0] === "c") g._chat(e[2], e[3], e[4]);
    else if (e[0] === "x") { if (!g._close()) return null; }
    else if (e[0] === "n") { if (!g._next()) return null; }
    else if (e[0] === "p") { if (g.mode !== "solo" || !g._pick(e[2])) return null; }
    else if (e[0] === "q") g.quit();
    else if (e[0] === "d") { if (!g._donate(e[2], e[3])) return null; }
    else if (e[0] === "k") { if (!g._perk(e[2])) return null; }
    else return null;
    if (g.turn > maxTurns) return null;
  }
  return g;
}
