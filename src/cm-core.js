// =========================
// 채팅 몬스터 습격 — 게임 규칙 (화면 없이 동작, 시험 가능) 2026-12-04
// · 시청자 "!사과" → 말풍선 "사과" 몬스터 (밑에 닉네임) → 스트리머가 "사과" 치면 쓰러짐
// · 처음엔 동시 몬스터 수가 잠겨 있다가 웨이브(30초)마다 풀림 + 속도·나오는 양 증가
// · 웨이브 끝나면 스트리머가 증강 3개 중 1개 고름
// =========================
export const CFG = { W: 1280, H: 720, castleX: 170, spawnX: 1340, waveSec: 22, baseCap: 4, capStep: 2, capMax: 34, queueMax: 120, laneGap: 215, maxLen: 8 };
export const LANGS = ["ko", "ja", "en"];
export const MAX_LEN = { ko: 8, ja: 8, en: 10 };
// 줄: 하늘 3줄(날아다니는 몬스터) + 땅 4줄 — 같은 줄은 앞 몬스터를 추월하지 않음(말풍선 겹침 방지)
export const LANES = [{ y: 218, fly: true }, { y: 291, fly: true }, { y: 364, fly: true }, { y: 450, fly: false }, { y: 525, fly: false }, { y: 600, fly: false }, { y: 675, fly: false }];
export const BOSS_LANE = LANES.length - 1; // 보스는 맨 아래 땅 줄 (말풍선을 앞쪽 옆에 달아 다른 줄과 안 겹침)
// 글자 수 단계 (12-05: 웨이브 22초 × 3 = 약 1분마다 한 단계: 2~3 → 3~4 → 5~6 → 5~8글자)
// 단어 언어별 (영어는 글자가 짧아 더 길게)
export const LEN_STEPS = {
  ko: [{ from: 1, min: 2, max: 3 }, { from: 4, min: 3, max: 4 }, { from: 7, min: 5, max: 6 }, { from: 10, min: 5, max: 8 }],
  ja: [{ from: 1, min: 2, max: 3 }, { from: 4, min: 3, max: 4 }, { from: 7, min: 4, max: 6 }, { from: 10, min: 5, max: 8 }],
  en: [{ from: 1, min: 3, max: 4 }, { from: 4, min: 4, max: 5 }, { from: 7, min: 6, max: 7 }, { from: 10, min: 6, max: 10 }],
};
export const lenRange = (w, lang = "ko") => { const st = LEN_STEPS[lang] || LEN_STEPS.ko; let r = st[0]; for (const s of st) if (w >= s.from) r = s; return r; };

export const waveCap = (w) => Math.min(CFG.capMax, CFG.baseCap + CFG.capStep * (w - 1));
export const waveSpeed = (w) => Math.min(500, 50 * (1 + 0.15 * (w - 1) + 0.12 * Math.max(0, w - 7))); // 픽셀/초 (화면 폭 1280 기준) · 12-11 웨이브 8부터 더 빨라짐
export const spawnGap = (w) => Math.max(0.2, 0.9 - 0.07 * (w - 1));      // 줄 선 채팅이 나오는 간격
export const botGap = (w) => Math.max(0.35, 2.0 - 0.17 * (w - 1));      // 채팅이 없을 때 봇 몬스터 간격
export const isBossWave = (w) => w % 5 === 0;

const BOT_KO = ("사과 바나나 포도 딸기 수박 참외 복숭아 귤 레몬 망고 키위 자두 감자 고구마 당근 오이 호박 양파 마늘 버섯 " +
  "고양이 강아지 토끼 거북이 다람쥐 펭귄 코끼리 기린 사자 호랑이 여우 늑대 판다 하마 악어 부엉이 참새 돌고래 상어 문어 " +
  "김밥 떡볶이 라면 짜장면 짬뽕 피자 치킨 햄버거 만두 순대 붕어빵 호떡 비빔밥 냉면 불고기 김치 우동 초밥 케이크 젤리 " +
  "연필 지우개 공책 가방 우산 시계 안경 모자 장갑 양말 의자 책상 침대 거울 냉장고 선풍기 전화기 컴퓨터 키보드 마우스 " +
  "구름 무지개 눈사람 바다 하늘 별빛 달빛 번개 태풍 화산 사막 정글 우주 은하수 로켓 기차 자전거 비행기 잠수함 열기구 " +
  "마법사 기사 용사 해적 닌자 유령 좀비 드래곤 요정 거인 성벽 보물 왕관 방패 물약 열쇠 지도 나침반 폭탄 함정 " +
  "소 말 곰 차 배 꿀 별 달 해 눈 비 불 책 집 문 빵 떡 밤 감 배추 " +
  "블루베리 파인애플 옥수수빵 아이스크림 초코우유 딸기우유 소시지빵 치즈케이크 마카롱가게 " +
  "롤러코스터 회전목마 대관람차 놀이공원 수영장 미끄럼틀 기차여행 우주정거장 비행접시 " +
  "고슴도치 캥거루 카멜레온 오랑우탄 플라밍고 바다거북 해파리떼 사슴벌레 장수풍뎅이 " +
  "크리스마스 눈싸움대회 산타할아버지 루돌프사슴 소원나무 마법지팡이 투명망토 보물상자 " +
  "냉장고문 전자레인지 텔레비전 스마트폰 노트북가방 운동화끈 줄넘기 배드민턴 탁구공 농구공 " +
  "떡볶이집 김치찌개 된장찌개 부대찌개 삼겹살 돈가스 오므라이스 카레라이스 볶음밥 짜장라면 " +
  "용감한기사 졸린고양이 배고픈곰 신나는토끼 화난오리 웃는호박 춤추는펭귄 노래하는새 " +
  "초코칩쿠키 바나나우유 딸기케이크 치즈돈가스 감자튀김 양념치킨 고구마피자 김치볶음밥 해물파전 콩나물국밥 " +
  "무지개다리 반짝이는별 하늘다람쥐 북극곰가족 아기코끼리 꼬마유령 엄마오리 수박씨앗 해바라기씨 민들레홀씨 " +
  "자전거여행 캠핑의자 모래성쌓기 눈썰매장 물놀이공원 크레파스 스케치북 색종이접기 종이비행기 풍선껌 " +
  "마법의성 용의보물 해적선장 우주비행사 외계인친구 로봇청소기 공룡화석 화석발굴 탐험대장 비밀지도").split(" ");
const BOT_JA = ("ねこ いぬ とり うし うま さる くま たぬき きつね うさぎ ぺんぎん らいおん ぱんだ かえる かめ いるか くじら たこ いか かに " +
  "りんご みかん ぶどう いちご すいか もも なし かき れもん ばなな めろん さくらんぼ とまと きゅうり にんじん だいこん かぼちゃ じゃがいも " +
  "すし らーめん うどん そば おにぎり てんぷら からあげ たこやき やきそば ぎょうざ おでん おもち だんご けーき ぷりん あいす くっきー " +
  "ほし つき そら うみ やま かわ くも にじ ゆき かぜ あめ たいよう かみなり ゆうひ はなび さくら もみじ こおり " +
  "かさ いす つくえ ほん えんぴつ けしごむ とけい めがね ぼうし くつした かばん でんしゃ ひこうき じてんしゃ ふね ろけっと " +
  "ゆうしゃ まほう ドラゴン おばけ にんじゃ さむらい おしろ たからばこ まほうつかい ようせい きょじん かいぞく " +
  "ネコ イヌ パンダ ペンギン ライオン バナナ メロン トマト ケーキ プリン アイス ゲーム ボール ギター ピアノ カメラ テレビ パソコン ロボット " +
  "おにごっこ かくれんぼ なわとび すべりだい ぶらんこ ゆきだるま かきごおり わたあめ たこあげ こいのぼり " +
  "ハンバーガー チョコレート サンドイッチ スパゲッティ オムライス カレーライス ホットケーキ メリーゴーランド " +
  "あさごはん ひるごはん ばんごはん おべんとう はみがきこ ねむいねこ はらぺこくま おどるぺんぎん").split(" ");
const BOT_EN = ("cat dog cow pig fox owl bee ant bat hen yak elk emu ram cub " +
  "sun moon star sky sea map key cup hat box car bus van jam pie egg tea ice gem toy kite ship coin bell drum book lamp sock shoe ring cake corn rice soup milk leaf tree rose snow rain wind fire " +
  "lion bear duck frog fish crab wolf deer goat seal swan mole toad " +
  "apple grape lemon melon mango peach berry pizza pasta bread toast candy honey sushi bagel donut " +
  "tiger panda zebra whale shark eagle snake horse sheep camel koala otter mouse " +
  "banana orange cherry tomato carrot potato cookie muffin waffle noodle burger " +
  "rabbit monkey turtle donkey parrot spider beetle walrus beaver jaguar " +
  "dragon wizard knight castle shield potion rocket planet comet galaxy island forest desert winter summer " +
  "pancake popcorn pudding cupcake sausage avocado pumpkin broccoli coconut blueberry pineapple strawberry watermelon " +
  "penguin giraffe dolphin octopus hamster leopard lobster peacock flamingo kangaroo crocodile butterfly hedgehog chameleon " +
  "rainbow thunder volcano tornado sunrise sunset blizzard snowman lantern compass treasure keyboard backpack umbrella airplane " +
  "spaceship submarine skateboard trampoline basketball playground fireworks").split(" ");
export const BOT_WORDS = BOT_KO;
export const BOTS = { ko: BOT_KO, ja: BOT_JA, en: BOT_EN };

const BAD = ["しね", "死ね", "ころす", "殺す", "ちんこ", "まんこ", "ちんぽ", "きちがい", "ガイジ", "がいじ", "せっくす", "セックス", "クソ", "ばか", "バカ", "あほ", "アホ", "cunt", "whore", "slut", "fag", "retard", "nazi", "씨발", "시발", "씨팔", "병신", "븅신", "좆", "개새", "새끼", "존나", "졸라", "지랄", "닥쳐", "섹스", "보지", "자지", "엠창", "느금", "니애미", "니미", "애미", "애비", "한남", "김치녀", "일베", "노무", "운지", "창녀", "걸레", "fuck", "shit", "bitch", "sex", "nigg", "porn", "dick", "pussy"];
/** 화면에 띄우면 안 되는 단어 (기본 목록 + 스트리머가 넣은 금지어) */
export function isBanned(word, custom = []) {
  const w = String(word).toLowerCase();
  return BAD.some(b => w.includes(b)) || custom.some(b => { const c = String(b || "").replace(/\s+/g, "").toLowerCase(); return c && w.includes(c); });
}
/** 채팅 단어 정리: 공백 빼고, 허용 글자만. 아니면 null */
const CHARS = { ko: /^[가-힣]+$/, koLatin: /^[가-힣a-zA-Z0-9]+$/, ja: /^[ぁ-ゖァ-ヺー一-龯々]+$/, en: /^[a-zA-Z]+$/ };
/** 단어 정리 (lang: ko|ja|en, ko에서만 allowLatin=영어·숫자 섞기 허용) */
export function cleanWord(raw, allowLatin = false, lang = "ko") {
  const w = String(raw || "").normalize("NFKC").replace(/^[!！]+/, "").replace(/\s+/g, "");
  if (!w || w.length > (MAX_LEN[lang] || 8)) return null;
  if (!(lang === "ja" ? CHARS.ja : lang === "en" ? CHARS.en : allowLatin ? CHARS.koLatin : CHARS.ko).test(w)) return null;
  return w;
}
/** 비교용: 띄어쓰기 빼고, 소문자, 가타카나→히라가나 (어느 쪽으로 쳐도 맞게) */
export const norm = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, "").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
function oneOff(a, b) { // 한 글자 틀림·빠짐·더함
  if (a === b) return true; const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < la && j < lb) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (la > lb) i++; else if (lb > la) j++; else { i++; j++; } }
  return d + (la - i) + (lb - j) <= 1;
}
/** 씨앗 고정 난수 (서버가 같은 판을 다시 돌려 점수를 확인할 수 있게) */
export function seededRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const DT = 1 / 60; // 한 칸 시간 (고정)
const FROST = [1, 0.88, 0.7744, 0.681472];
export function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ===== 증강 42종 (12-10: 20 → 42) =====
export const AUGS = [
  { id: "echo", icon: "📣", name: "메아리 타자", desc: "같은 단어 몬스터가 전부 한꺼번에 쓰러져요", max: 1 },
  { id: "frost", icon: "❄️", name: "서리 성벽", desc: "모든 몬스터 속도 -12% (겹쳐 쌓임)", max: 3 },
  { id: "repair", icon: "🧱", name: "성벽 수리", desc: "성 체력을 모두 회복해요", max: 99 },
  { id: "wall", icon: "🏰", name: "두꺼운 성벽", desc: "최대 체력 +3, 지금 체력 +3", max: 2 },
  { id: "chain", icon: "⚡", name: "연쇄 번개", desc: "쓰러뜨릴 때 25% 확률로 다른 몬스터 하나도 감전 (2단계 45%)", max: 2 },
  { id: "bomb", icon: "💣", name: "콤보 폭탄", desc: "콤보 10마다 성에 가까운 몬스터 3마리 폭발 (2단계: 콤보 7마다)", max: 2 },
  { id: "typo", icon: "🩹", name: "오타 용서", desc: "3글자 이상 단어는 한 글자 틀려도 인정", max: 1 },
  { id: "shield", icon: "🛡️", name: "마법 방패", desc: "웨이브마다 성에 닿는 몬스터 1마리 막기 (겹쳐 쌓임)", max: 3 },
  { id: "vamp", icon: "🩸", name: "타자 흡혈", desc: "15마리 잡을 때마다 체력 +1 (2단계: 10마리)", max: 2 },
  { id: "knock", icon: "💨", name: "충격파", desc: "쓰러뜨릴 때 근처 몬스터가 뒤로 밀려나요", max: 2 },
  { id: "trap", icon: "🪤", name: "성 앞 덫", desc: "성 바로 앞에서 몬스터를 2.5초 묶어 둬요 (웨이브마다 6번)", max: 1 },
  { id: "tower", icon: "🏹", name: "자동 포탑", desc: "14초마다 성에 가장 가까운 몬스터 자동 처치 (쌓일수록 빨라짐)", max: 3 },
  { id: "lock", icon: "🔒", name: "잠금 강화", desc: "동시 몬스터 수 -2, 대신 점수 +20%", max: 2 },
  { id: "gold", icon: "🪙", name: "황금 혀", desc: "점수 +30%", max: 3 },
  { id: "panic", icon: "🥶", name: "얼음 시간", desc: "성 체력 3 이하면 몬스터가 40% 느려져요", max: 1 },
  { id: "hunter", icon: "👑", name: "보스 사냥꾼", desc: "보스 체력 -1, 보스 점수 2배", max: 2 },
  { id: "late", icon: "🐌", name: "늦은 등장", desc: "새 몬스터는 처음 3초 동안 절반 속도", max: 1 },
  { id: "keep", icon: "🔗", name: "콤보 보호", desc: "웨이브마다 오타 3번까지 콤보가 안 끊겨요", max: 1 },
  { id: "bell", icon: "🔔", name: "비상 종", desc: "체력이 처음 3 이하가 되면 화면 몬스터 전부 쓰러짐 (한 번)", max: 1 },
  { id: "heavy", icon: "🪨", name: "긴 단어 둔화", desc: "5글자 이상 몬스터는 30% 느려요", max: 1 },
  // ===== 12-10 추가 22종 (모두 42종) =====
  { id: "ice", icon: "🧊", name: "얼음 감옥", desc: "8초마다 성에 가까운 몬스터 2마리를 3초 동안 얼려 멈춰요 (얼린 몬스터 점수 +50%, 단계마다 1마리 더·더 자주)", max: 3 },
  { id: "meteor", icon: "☄️", name: "유성우", desc: "18초마다 유성 3개가 떨어져 몬스터를 쓰러뜨려요 (2단계: 13초)", max: 2 },
  { id: "fog", icon: "☁️", name: "독안개", desc: "성 앞 안개 속 몬스터는 30% 느려요 (2단계: 45%)", max: 2 },
  { id: "gust", icon: "🌪️", name: "돌풍", desc: "16초마다 회오리가 몬스터를 모두 뒤로 날려요 (2단계: 11초)", max: 2 },
  { id: "vine", icon: "🌿", name: "덩굴 손", desc: "쳐서 쓰러뜨리면 25% 확률로 덩굴이 몬스터 하나를 3초 묶어요 (2단계 40%)", max: 2 },
  { id: "gem", icon: "💎", name: "보석 몬스터", desc: "몬스터 10%가 보석으로 빛나요 — 쓰러뜨리면 점수 5배 (2단계 18%)", max: 2 },
  { id: "crit", icon: "✨", name: "치명타", desc: "쳐서 쓰러뜨릴 때 15% 확률로 점수 3배 (2단계 25%)", max: 2 },
  { id: "hole", icon: "🕳️", name: "블랙홀", desc: "24초마다 블랙홀이 몬스터 3마리를 빨아들여요 (2단계: 17초·4마리)", max: 2 },
  { id: "spring", icon: "⛲", name: "회복의 샘", desc: "웨이브를 넘길 때마다 체력 +1", max: 1 },
  { id: "thorn", icon: "🌵", name: "가시 성벽", desc: "몬스터가 성을 때리면 가시가 튀어나와 근처 몬스터 1마리를 쓰러뜨려요 (2단계 2마리)", max: 2 },
  { id: "stop", icon: "⏳", name: "시간 정지", desc: "25초마다 모든 몬스터가 2.5초 동안 멈춰요", max: 1 },
  { id: "rhythm", icon: "🎵", name: "리듬 타자", desc: "1.5초 안에 연달아 쓰러뜨리면 점수 +50%", max: 1 },
  { id: "long", icon: "📜", name: "긴 단어 달인", desc: "5글자 이상 단어는 점수 2배", max: 1 },
  { id: "phoenix", icon: "🪶", name: "불사조 깃털", desc: "성이 무너지는 순간 한 번 되살아나요 (체력 절반 + 화면 몬스터 전부 불태움)", max: 1 },
  { id: "bubble", icon: "💧", name: "물방울 방패", desc: "20초마다 성에 물방울 막이 생겨 공격 1번을 막아요 (2단계: 14초)", max: 2 },
  { id: "sting", icon: "🦂", name: "독침", desc: "쳐서 쓰러뜨리면 같은 줄 뒤 몬스터가 독에 걸려 4초 동안 절반 속도", max: 1 },
  { id: "laser", icon: "🌟", name: "별빛 레이저", desc: "콤보 12마다 쓰러뜨린 줄 전체를 레이저가 쓸어버려요 (2단계: 콤보 8)", max: 2 },
  { id: "fever", icon: "🔥", name: "콤보 열기", desc: "콤보 점수 보너스가 더 커지고 100콤보까지 올라가요", max: 1 },
  { id: "cannon", icon: "💥", name: "성벽 대포", desc: "16초마다 대포알이 날아가 몬스터와 주변을 터뜨려요 (2단계: 11초)", max: 2 },
  { id: "daze", icon: "💫", name: "보스 기절", desc: "보스를 맞힐 때마다 2초 동안 기절해 멈춰요", max: 1 },
  { id: "bliz", icon: "☃️", name: "눈보라", desc: "웨이브 12초가 지나면 눈보라가 몰아쳐 몬스터 25% 느려짐", max: 1 },
  { id: "quick", icon: "🐇", name: "빠른 손", desc: "쳐서 쓰러뜨릴 때마다 포탑·얼음·유성·대포 같은 자동 스킬 충전 +0.4초", max: 1 },
];
/** 시간마다 저절로 터지는 증강: 단계별 간격(초) */
export const TIMED = { ice: [8, 7, 6], meteor: [18, 13], gust: [16, 11], hole: [24, 17], stop: [25], bubble: [20, 14], cannon: [16, 11] };
export const ICE = { n: [2, 3, 4], dur: 3, boss: 1.5 };
const AUG = Object.fromEntries(AUGS.map(a => [a.id, a]));
// 증강을 전부 다 찍어 고를 게 없을 때만 나오는 카드 (멈춤 방지)
AUG.bonus = { id: "bonus", icon: "💰", name: "보너스 점수", desc: "점수 +1,000 (모든 증강을 다 모았어요!)", max: 9999 };

const DIFF = { easy: 12, normal: 8, hard: 5 };
export const MODES = ["solo", "streamer", "battle"]; // battle = 친구 대결 (2~50명, 서버는 공격만 이어 줌·랭킹 없음)
export const ATK = { extra: 4, gap: 0.45, qMax: 40, spd: 1.15 }; // 공격 몬스터: 동시 수 +4칸까지, 더 빠름

export class ChatMonGame {
  constructor(opts = {}) {
    this.seed = (opts.seed >>> 0) || 1; this.rng = seededRng(this.seed); this.mode = MODES.includes(opts.mode) ? opts.mode : "solo";
    this.frame = 0; this.log = []; this.logFull = false;
    this.lang = LANGS.includes(opts.lang) ? opts.lang : "ko"; this.bank = BOTS[this.lang];
    this.allowLatin = this.lang === "ko" && !!opts.allowLatin; this.bots = this.mode !== "streamer" ? true : opts.bots !== false; this.banned = (opts.banned || []).map(String).filter(Boolean).slice(0, 200);
    this.maxHp = DIFF[opts.diff] || DIFF.normal; this.hp = this.maxHp; this.diff = DIFF[opts.diff] ? opts.diff : "normal";
    this.phase = "play"; this.wave = 1; this.t = 0; this.time = 0;
    this.mons = []; this.queue = []; this.nextId = 1; this.spawnT = 0; this.botT = 1.2; this.towerT = 0;
    this.score = 0; this.combo = 0; this.bestCombo = 0; this.kills = 0; this.miss = 0; this.chars = 0; this.leaks = 0;
    this.augs = {}; this.offer = null; this.shieldLeft = 0; this.keepLeft = 0; this.bellUsed = false; this.bossDone = false;
    this.viewers = new Map(); // id → { nick, spawned, caught, hits }
    this.cdT = {}; this.bubble = 0; this.stopT = 0; this.revived = false; this.lastTk = -9; // 12-10 새 증강 상태
    this.atkQ = []; this.atkT = 0; this.sent = 0; this.got = 0; // 친구 대결: 받은 공격 줄 · 보낸/받은 수
    this.events = [];
  }
  lv(id) { return this.augs[id] || 0; }
  lenR(w = this.wave) { return lenRange(w, this.lang); }
  cap() { return Math.max(1, waveCap(this.wave) - 2 * this.lv("lock")); }
  live() { return this.mons.filter(m => !m.dead); }
  emit(e) { this.events.push(e); if (this.events.length > 300) this.events.splice(0, 100); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  /** 채팅 한 줄 받기 → 줄 세움. 결과: "ok" | 거절 이유 */
  rec(e) { if (this.log.length < 60000) this.log.push(e); else this.logFull = true; }
  addChat({ id, nick, word, bot = false }) {
    if (this.phase === "over" || this.mode !== "streamer") return "over";
    this.rec(["c", this.frame, String(id || "").slice(0, 64), String(nick || "").slice(0, 14), String(word || "").slice(0, 20)]);
    const w = cleanWord(word, this.allowLatin, this.lang); if (!w) return "bad";
    const lr = this.lenR(); if (w.length < lr.min || w.length > lr.max) return "len";
    if (!bot && isBanned(w, this.banned)) return "banned";
    id = String(id || ""); if (!id) return "bad";
    if (!bot) { // 한 시청자는 화면·줄에 1마리씩
      if (this.mons.some(m => !m.dead && m.vid === id) || this.queue.some(q => q.vid === id)) return "busy";
      if (this.queue.length >= CFG.queueMax) this.queue.shift();
    }
    this.queue.push({ vid: id, nick: String(nick || "시청자").slice(0, 14), word: w, bot });
    if (!bot) { const v = this.viewers.get(id) || { nick, spawned: 0, caught: 0, hits: 0 }; v.nick = String(nick || v.nick).slice(0, 14); this.viewers.set(id, v); if (this.viewers.size > 3000) this.viewers.delete(this.viewers.keys().next().value); }
    return "ok";
  }
  /** 친구 대결: 다른 사람이 보낸 공격 몬스터 줄 세움 (글자 수가 안 맞으면 같은 길이 봇 단어로 바꿈) */
  addAttack({ nick, word }) {
    if (this.phase === "over" || this.mode !== "battle") return "over";
    nick = String(nick || "").slice(0, 14); word = String(word || "").slice(0, 20);
    this.rec(["a", this.frame, nick, word]);
    const lr = this.lenR(); let w = cleanWord(word, false, this.lang);
    if (!w || w.length < lr.min || w.length > lr.max) { const list = this.bank.filter(x => x.length >= lr.min && x.length <= lr.max), from = list.length ? list : this.bank; w = from[hashStr(word + ":" + this.frame) % from.length]; }
    if (this.atkQ.length >= ATK.qMax) this.atkQ.shift();
    this.atkQ.push({ vid: "atk:" + nick, nick: nick || "?", word: w, bot: false, atk: true }); this.got++;
    return "ok";
  }
  botEntry() {
    const lr = this.lenR(), list = this.bank.filter(w => w.length >= lr.min && w.length <= lr.max), from = list.length ? list : this.bank;
    let w = from[Math.floor(this.rng() * from.length)];
    for (let i = 0; i < 6 && this.mons.some(m => !m.dead && m.word === w); i++) w = from[Math.floor(this.rng() * from.length)];
    return { vid: "bot", nick: "🤖 플듀봇", word: w, bot: true };
  }
  /** 줄의 맨 뒤 몬스터 (오른쪽 끝) */
  laneTail(l) { let t = null; for (const m of this.mons) if (!m.dead && m.lane === l && (!t || m.x > t.x)) t = m; return t; }
  /** 앞 몬스터와 띄울 거리 — 두 말풍선 폭(글자 수)만큼은 꼭 벌림 */
  gapFor(m, len = 4) { if (!m) return 0; return Math.max(CFG.laneGap * (m.boss ? 1.5 : 1), (m.word.length + len) * 14 + 50); }
  /** 새 몬스터를 넣을 빈 줄 (뒤 몬스터와 간격이 넉넉한 줄 중 하나). 없으면 -1 */
  pickLane(boss = false, len = 4) {
    const ok = [];
    LANES.forEach((L, i) => { if (boss && i !== BOSS_LANE) return; if (!boss && i === BOSS_LANE && isBossWave(this.wave) && !this.bossDone && this.t > 3) return; /* 보스 자리 비워 두기 */ const t = this.laneTail(i); const room = t ? CFG.spawnX - t.x : 9999; if (room >= Math.max(this.gapFor(t, len), boss ? CFG.laneGap * 1.5 : 0)) ok.push({ i, room }); });
    if (!ok.length) return -1;
    ok.sort((a, b) => b.room - a.room); const top = ok.filter(o => o.room >= ok[0].room - 200);
    return top[Math.floor(this.rng() * top.length)].i;
  }
  spawn(q, boss = false, laneHint = null) {
    const lane = laneHint != null ? laneHint : this.pickLane(boss, q.word.length); if (lane < 0) return null;
    const len = q.word.length, size = boss ? 2.1 : len <= 2 ? 0.85 : len <= 4 ? 1 : 1.15;
    const spd = waveSpeed(this.wave) * (boss ? 0.5 : len <= 2 ? 1.25 : len <= 4 ? 1 : 0.85) * (0.9 + this.rng() * 0.2);
    const m = { id: this.nextId++, word: q.word, nick: q.nick, vid: q.vid, bot: q.bot, x: CFG.spawnX, y: LANES[lane].y, fly: LANES[lane].fly, lane, spd, size,
      kind: hashStr(q.bot ? q.word : q.vid) % 8, hue: hashStr(q.vid + (q.bot ? q.word : "")) % 360, age: 0, boss, hp: boss ? Math.max(2, 3 + Math.floor(this.wave / 5) - this.lv("hunter")) : 1, dead: false, deadAt: 0 };
    if (boss) m.maxHp = m.hp;
    if (!boss && this.lv("gem") && this.rng() < [0, 0.1, 0.18][this.lv("gem")]) m.gem = true;
    this.mons.push(m);
    if (!q.bot) { const v = this.viewers.get(q.vid); if (v) v.spawned++; }
    this.emit({ type: "spawn", m });
    return m;
  }
  speedOf(m) {
    let s = m.spd * FROST[this.lv("frost")];
    if (this.lv("panic") && this.hp <= 3) s *= 0.6;
    if (this.lv("late") && m.age < 3) s *= 0.5;
    if (this.lv("heavy") && m.word.length >= 5) s *= 0.7;
    if (this.lv("fog") && m.x < CFG.castleX + 280) s *= [1, 0.7, 0.55][this.lv("fog")];
    if (this.lv("bliz") && this.t > 12) s *= 0.75;
    if (m.slow > 0) s *= 0.5;
    if (m.push > 0) s = -m.push * 4;
    return s;
  }

  /** 한 칸(1/60초) 진행 */
  step() {
    if (this.phase !== "play") return;
    const dt = DT; this.frame++; this.t += dt; this.time += dt;
    const spawning = this.t < CFG.waveSec;
    // 보스 (5웨이브마다 한 번, 웨이브 10초쯤)
    if (spawning && isBossWave(this.wave) && !this.bossDone && this.t > 8) { const bl = this.pickLane(true, 8); if (bl >= 0) { this.bossDone = true; this.spawn(this.takeQueued() || this.botEntry(), true, bl); this.emit({ type: "boss" }); } }
    if (spawning) {
      this.spawnT -= dt;
      const room = this.live().filter(m => !m.boss).length < this.cap();
      if (room && this.spawnT <= 0 && this.queue.length) { const q = this.takeQueued(); if (q) { if (this.spawn(q)) this.spawnT = spawnGap(this.wave); else this.queue.unshift(q); } }
      if (this.atkQ.length) { this.atkT -= dt; if (this.atkT <= 0 && this.live().filter(m => !m.boss).length < this.cap() + ATK.extra) { const q = this.atkQ.shift(); const m = this.spawn(q); if (m) { m.atk = true; m.spd *= ATK.spd; this.atkT = ATK.gap; } else { this.atkQ.unshift(q); this.atkT = 0.2; } } }
      // 12-11: 스트리머 모드는 시청자 줄이 있어도 봇이 느리게 섞여 나옴 (줄이 안 비는 후반에 봇이 사라지던 문제)
      if (this.bots) { this.botT -= dt; if (this.botT <= 0) { const busy = this.queue.length > 0; this.botT = botGap(this.wave) * (busy ? 1.5 : 1); if (room && (!busy || this.mode === "streamer")) this.spawn(this.botEntry()); } }
    }
    // 자동 포탑
    const tw = this.lv("tower"); if (tw) { this.towerT += dt; const gap = [14, 9, 6][tw - 1]; if (this.towerT >= gap) { this.towerT = 0; const t = this.nearest(); if (t) this.kill(t, "tower"); } }
    this.timed(dt);
    if (this.stopT > 0) this.stopT = Math.max(0, this.stopT - dt);
    for (const m of this.mons) {
      if (m.dead) continue; m.age += dt;
      if (m.push > 0) m.push = Math.max(0, m.push - dt * 60);
      if (m.slow > 0) m.slow = Math.max(0, m.slow - dt);
      if (m.frozen > 0) { m.frozen -= dt; if (m.frozen <= 0) { m.frozen = 0; this.emit({ type: "thaw", m }); } }
      if (m.root > 0) { m.root -= dt; if (m.root <= 0) m.root = 0; }
      if (m.doom) { m.doom.t -= dt; if (m.doom.t <= 0) { const by = m.doom.by; m.doom = null; this.doomKill(m, by); if (m.dead) continue; } }
      const halt = m.frozen > 0 || m.root > 0 || this.stopT > 0 || !!m.doom;
      if (!halt) { m.x -= this.speedOf(m) * dt; if (m.x > CFG.spawnX + 40) m.x = CFG.spawnX + 40; }
      if (m.stun > 0) { m.stun -= dt; if (!halt) m.x += this.speedOf(m) * dt; }
      // 같은 줄 앞 몬스터를 추월하지 않음 (말풍선 겹침 방지)
      const front = this.frontOf(m); if (front) { const gp = this.gapFor(front, m.word.length); if (m.x < front.x + gp) m.x = front.x + gp; }
      if (this.lv("trap") && this.trapLeft > 0 && !m.trapped && m.x < CFG.castleX + 110) { m.trapped = true; m.stun = 2.5; this.trapLeft--; this.emit({ type: "trap", m }); }
      if (m.x <= CFG.castleX) this.hit(m);
    }
    this.mons = this.mons.filter(m => !m.dead || this.time - m.deadAt < 1.2);
    if (this.phase === "play" && !spawning && !this.live().length) this.endWave();
  }
  /** 시간마다 터지는 증강 (얼음 감옥·유성우·돌풍·블랙홀·시간 정지·물방울 방패·성벽 대포) */
  timed(dt) {
    for (const id in TIMED) {
      const lv = this.lv(id); if (!lv) continue; const gap = TIMED[id][lv - 1];
      this.cdT[id] = (this.cdT[id] || 0) + dt; if (this.cdT[id] < gap) continue;
      if (id === "bubble" && this.bubble > 0) { this.cdT[id] = gap; continue; } // 이미 막이 있으면 충전된 채 대기
      const live = this.live().filter(m => !m.doom);
      if (id !== "bubble" && id !== "stop" && !live.length) { this.cdT[id] = gap; continue; } // 몬스터가 나오면 바로
      this.cdT[id] = 0;
      if (id === "ice") { const list = live.filter(m => !(m.frozen > 0)).sort((a, b) => a.x - b.x).slice(0, ICE.n[lv - 1]); for (const m of list) { m.frozen = m.boss ? ICE.boss : ICE.dur; m.fz0 = this.time; } if (list.length) this.emit({ type: "freeze", list: list.map(m => m.id) }); }
      else if (id === "meteor") { const pool = live.filter(m => !m.boss), list = []; while (list.length < 3 && pool.length) list.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]); for (const m of list) m.doom = { t: 0.6, by: "meteor" }; this.emit({ type: "meteor", list: list.map(m => m.id) }); }
      else if (id === "gust") { for (const m of live) if (!m.boss) m.x = Math.min(CFG.spawnX + 40, m.x + 150); this.emit({ type: "gust" }); }
      else if (id === "hole") { const hx = 760, hy = 440, list = live.filter(m => !m.boss).sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)).slice(0, [3, 4][lv - 1]); for (const m of list) m.doom = { t: 1.0, by: "hole" }; this.emit({ type: "hole", x: hx, y: hy, list: list.map(m => m.id) }); }
      else if (id === "stop") { this.stopT = 2.5; this.emit({ type: "stop" }); }
      else if (id === "bubble") { this.bubble = 1; this.emit({ type: "bubbleOn" }); }
      else if (id === "cannon") { const t = this.nearest(); if (t) { t.doom = t.boss ? null : { t: 0.45, by: "cannon" }; if (t.boss) { this.kill(t, "cannon"); } this.emit({ type: "cannon", m: t }); } }
    }
  }
  /** 늦게 터지는 공격 (유성·블랙홀·대포알이 닿는 순간) */
  doomKill(m, by) {
    if (m.dead) return;
    if (by === "cannon") { const near = this.live().filter(o => o !== m && !o.boss && Math.abs(o.x - m.x) < 120 && Math.abs(o.y - m.y) < 90); this.emit({ type: "blast", m, by }); this.kill(m, by); near.forEach(o => this.kill(o, by)); return; }
    this.emit({ type: "blast", m, by }); this.kill(m, by);
  }
  frontOf(m) { let f = null; for (const o of this.mons) if (!o.dead && o !== m && o.lane === m.lane && o.x < m.x && (!f || o.x > f.x)) f = o; return f; }
  /** 줄에서 지금 글자 수에 맞는 첫 채팅 (안 맞는 건 버림) */
  takeQueued() { const lr = this.lenR(); while (this.queue.length) { const q = this.queue.shift(); if (q.word.length >= lr.min && q.word.length <= lr.max) return q; } return null; }
  nearest() { let b = null; for (const m of this.mons) if (!m.dead && (!b || m.x < b.x)) b = m; return b; }
  hit(m) {
    m.dead = true; m.deadAt = this.time; m.leak = true;
    if (this.shieldLeft > 0) { this.shieldLeft--; this.emit({ type: "shield", m }); return; }
    if (this.bubble > 0) { this.bubble = 0; this.cdT.bubble = 0; this.emit({ type: "bubblePop", m }); return; }
    const dmg = m.boss ? 3 : 1; this.hp = Math.max(0, this.hp - dmg); this.leaks++; this.combo = 0;
    if (!m.bot) { const v = this.viewers.get(m.vid); if (v) v.hits += dmg; }
    this.emit({ type: "hit", m, dmg });
    if (this.lv("thorn") && this.hp > 0) { const list = this.live().filter(o => !o.boss).sort((a, b) => a.x - b.x).slice(0, this.lv("thorn")); if (list.length) { this.emit({ type: "thorn", m, list: list.map(o => o.id) }); list.forEach(o => this.kill(o, "thorn")); } }
    if (this.lv("bell") && !this.bellUsed && this.hp > 0 && this.hp <= 3) { this.bellUsed = true; for (const o of this.live()) this.kill(o, "bell"); this.emit({ type: "bell" }); }
    if (this.hp <= 0 && this.lv("phoenix") && !this.revived) { this.revived = true; this.hp = Math.ceil(this.maxHp / 2); this.emit({ type: "phoenix" }); for (const o of this.live()) this.kill(o, "phoenix"); }
    if (this.hp <= 0) { this.phase = "over"; this.emit({ type: "over" }); }
  }
  mult() { return (1 + 0.3 * this.lv("gold")) * (1 + 0.2 * this.lv("lock")) * (this.lv("fever") ? 1 + Math.min(this.combo, 100) * 0.06 : 1 + Math.min(this.combo, 50) * 0.04); }
  kill(m, by = "type") {
    if (m.dead) return 0;
    if (m.boss && m.hp > 1 && by !== "bell" && by !== "phoenix") { // 보스는 여러 번: 맞을 때마다 단어가 바뀜
      m.hp--; const nx = this.botEntry(); m.word = nx.word; /* 시청자 줄은 건드리지 않음 */ m.push = 6; if (this.lv("daze")) m.stun = Math.max(m.stun || 0, 2); this.emit({ type: "bossHit", m, from: nx });
      return 0;
    }
    m.dead = true; m.deadAt = this.time; m.by = by;
    const typed = by === "type" || by === "echo";
    const fx = { gem: !!m.gem, ice: m.frozen > 0 && this.lv("ice") > 0, crit: false, rhythm: false, long: this.lv("long") > 0 && m.word.length >= 5 };
    if (by === "type" && this.lv("crit") && this.rng() < [0, 0.15, 0.25][this.lv("crit")]) fx.crit = true;
    if (by === "type" && this.lv("rhythm")) { fx.rhythm = this.time - this.lastTk <= 1.5; this.lastTk = this.time; }
    const bonus = (fx.gem ? 5 : 1) * (fx.ice ? 1.5 : 1) * (fx.crit ? 3 : 1) * (fx.rhythm ? 1.5 : 1) * (fx.long ? 2 : 1);
    let pts = Math.round(m.word.length * 10 * this.mult() * (m.boss ? 10 * (1 + this.lv("hunter")) : 1) * (by === "trap" ? 0.5 : 1) * bonus);
    this.score += pts; this.kills++; m.frozen = 0; m.root = 0;
    if (!m.bot) { const v = this.viewers.get(m.vid); if (v) v.caught++; }
    if (this.lv("knock")) for (const o of this.mons) if (!o.dead && o !== m && Math.abs(o.x - m.x) < 220 && Math.abs(o.y - m.y) < 160) o.push = Math.max(o.push || 0, 12 * this.lv("knock"));
    const vg = [0, 15, 10][this.lv("vamp")]; if (vg && this.kills % vg === 0 && this.hp < this.maxHp) { this.hp++; this.emit({ type: "heal" }); }
    this.emit({ type: "kill", m, pts, by, ...fx });
    if (this.mode === "battle" && (by === "type" || by === "echo")) { const n = m.boss ? 3 : 1; this.sent += n; this.emit({ type: "send", word: m.word, n, m }); }
    if (typed) {
      const ch = [0, 0.25, 0.45][this.lv("chain")]; if (ch && this.rng() < ch) { const o = this.live().filter(x => !x.boss).sort((a, b) => a.x - b.x)[0]; if (o) { this.emit({ type: "zap", from: m, to: o }); this.kill(o, "chain"); } }
      const vn = [0, 0.25, 0.4][this.lv("vine")]; if (vn && this.rng() < vn) { const o = this.live().filter(x => !x.boss && !(x.root > 0) && !(x.frozen > 0)).sort((a, b) => a.x - b.x)[0]; if (o) { o.root = 3; this.emit({ type: "vine", m: o }); } }
      if (this.lv("sting")) { let b = null; for (const o of this.mons) if (!o.dead && o.lane === m.lane && o.x > m.x && (!b || o.x < b.x)) b = o; if (b) { b.slow = 4; this.emit({ type: "sting", m: b, from: m }); } }
      if (this.lv("quick")) { for (const id in TIMED) if (this.lv(id)) this.cdT[id] = (this.cdT[id] || 0) + 0.4; if (this.lv("tower")) this.towerT += 0.4; }
    }
    return pts;
  }
  /** 스트리머가 친 글자. 맞으면 쓰러뜨림 */
  submit(text) {
    if (this.phase !== "play") return { ok: false, empty: true };
    const t = norm(text); if (!t || t.length > 20) return { ok: false, empty: true };
    this.rec(["s", this.frame, t]);
    const live = this.live();
    let hits = live.filter(m => norm(m.word) === t);
    if (!hits.length && this.lv("typo") && t.length >= 2) hits = live.filter(m => m.word.length >= 3 && oneOff(norm(m.word), t));
    if (!hits.length) {
      this.miss++;
      if (this.keepLeft > 0) { this.keepLeft--; this.emit({ type: "miss", kept: true }); }
      else { this.combo = 0; this.emit({ type: "miss" }); }
      return { ok: false };
    }
    hits.sort((a, b) => a.x - b.x);
    const targets = this.lv("echo") ? hits : [hits[0]];
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); this.chars += t.length;
    let pts = 0; targets.forEach((m, i) => { pts += this.kill(m, i ? "echo" : "type"); });
    const lz = [0, 12, 8][this.lv("laser")]; if (lz && this.combo % lz === 0) { const lane = targets[0].lane, list = this.live().filter(x => !x.boss && x.lane === lane); this.emit({ type: "laser", lane, y: LANES[lane].y, list: list.map(x => x.id) }); list.forEach(x => this.kill(x, "laser")); }
    if (this.mode === "battle" && this.combo % 10 === 0) { this.sent += 2; this.emit({ type: "send", word: "", n: 2, combo: this.combo }); } // 콤보 10마다 공격 2개 더
    const bk = [0, 10, 7][this.lv("bomb")]; if (bk && this.combo % bk === 0) { const near = this.live().filter(x => !x.boss).sort((a, b) => a.x - b.x).slice(0, 3); this.emit({ type: "bomb", list: near.map(x => x.id) }); near.forEach(x => this.kill(x, "bomb")); }
    return { ok: true, n: targets.length, pts };
  }
  endWave() {
    this.phase = "pick"; this.offer = this.rollOffer();
    this.emit({ type: "waveClear", wave: this.wave });
  }
  rollOffer() {
    const pool = AUGS.filter(a => this.lv(a.id) < a.max && !(a.id === "repair" && this.hp >= this.maxHp));
    const out = []; while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0].id);
    if (!out.length) out.push("bonus");
    return out;
  }
  pick(i) {
    if (this.phase !== "pick" || !this.offer) return false;
    const id = this.offer[i]; if (!id) return false; const a = AUG[id]; this.rec(["p", this.frame, i]);
    this.augs[id] = this.lv(id) + 1;
    if (id === "repair") this.hp = this.maxHp;
    if (id === "wall") { this.maxHp += 3; this.hp += 3; }
    if (id === "bonus") this.score += 1000;
    this.offer = null; this.phase = "play"; this.wave++; this.t = 0; this.bossDone = false; this.spawnT = 0.3; this.botT = 1;
    if (this.lv("spring") && this.hp < this.maxHp) { this.hp++; this.emit({ type: "heal", by: "spring" }); }
    this.stopT = 0;
    this.shieldLeft = this.lv("shield"); this.keepLeft = this.lv("keep") ? 3 : 0; this.trapLeft = this.lv("trap") ? 6 : 0;
    const lr = this.lenR(), prev = this.lenR(this.wave - 1);
    if (lr !== prev) { const drop = this.queue.filter(q => !q.bot && (q.word.length < lr.min || q.word.length > lr.max)); if (drop.length) { this.queue = this.queue.filter(q => !drop.includes(q)); this.emit({ type: "requeue", list: drop.map(q => q.nick).slice(0, 30), n: drop.length }); } }
    this.emit({ type: "pick", aug: a, wave: this.wave, cap: this.cap(), len: lr, lenUp: lr !== prev });
    return true;
  }
  /** 시작할 때 웨이브 1 설정 */
  start() { this.shieldLeft = this.lv("shield"); this.emit({ type: "start", wave: 1, cap: this.cap(), len: this.lenR(1) }); }
  wpm() { return this.time > 5 ? Math.round(this.chars / (this.time / 60)) : 0; }
  viewerTop() {
    const arr = [...this.viewers.entries()].map(([id, v]) => ({ id, ...v }));
    return { hitters: arr.filter(v => v.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, 5), caught: arr.filter(v => v.caught > 0).sort((a, b) => b.caught - a.caught).slice(0, 5), total: arr.length };
  }
}
/** 서버 확인용: 같은 씨앗·설정·입력 기록으로 판을 다시 돌림 → 최종 게임 (기록이 이상하면 null) */
export function replay({ seed, opts = {}, log = [], endFrame = Infinity, maxFrames = 60 * 60 * 90 }) {
  const g = new ChatMonGame({ ...opts, seed }); g.start(); let i = 0; maxFrames = Math.min(maxFrames, endFrame);
  const apply = (e) => { if (e[0] === "s") g.submit(e[2]); else if (e[0] === "p") g.pick(e[2]); else if (e[0] === "c") g.addChat({ id: e[2], nick: e[3], word: e[4] }); else if (e[0] === "a") g.addAttack({ nick: e[2], word: e[3] }); };
  while (g.phase !== "over" && g.frame <= maxFrames) {
    while (i < log.length && log[i][1] === g.frame) { apply(log[i]); i++; }
    if (i < log.length && log[i][1] < g.frame) return null; // 순서가 어긋난 기록
    if (g.phase === "pick") break; // 고르는 중에 끝남 (다음 기록이 이 칸이 아니면 더 진행할 수 없음)
    if (g.phase !== "play" || g.frame >= maxFrames) break;
    g.step(); g.events.length = 0;
  }
  return g;
}
export { AUG };
