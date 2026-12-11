// =========================
// 함정 제작소 TRAP FACTORY — 공용 데이터 (화면 js/trap/ = 백엔드 src/ 같은 파일, 고치면 꼭 복사)
// 숫자(물리·점수·확률)는 전부 여기서 조정
// =========================
export const TILE = 16;
export const HZ = 60, DT = 1 / HZ;

// ---- 조작감 (px/초) ----
export const PHYS = {
  w: 10, h: 14,               // 몸 크기
  run: 132,                   // 최고 속도
  accG: 1500, decG: 2100,     // 땅 가속·감속
  accA: 980, decA: 520,       // 공중 가속·감속
  turnG: 2.1,                 // 땅에서 반대로 꺾을 때 가속 배수 (빠른 방향 전환)
  grav: 1150, fall: 400,      // 중력·최대 낙하
  jump: 352,                  // 점프 속도 (최대 높이 약 3.4칸)
  cut: 0.45,                  // 점프 키 일찍 떼면 남는 비율 (높이 조절)
  apex: 0.55, apexV: 55,      // 꼭대기 근처 중력 줄임 (공중 조작 여유)
  coyote: 0.10, buffer: 0.13, // 코요테 타임·점프 입력 버퍼
  slide: 62,                  // 벽 미끄러짐 최대 속도
  wallJx: 165, wallJy: 300,   // 벽 점프
  wallLock: 0.13,             // 벽 점프 뒤 반대 입력 무시 시간
  stick: 0.08,                // 벽에서 떨어지려 할 때 잠깐 붙어 있기
  ladder: 90,                 // 사다리 오르기
  iceAcc: 0.22, iceDec: 0.06, // 얼음 배수
  goo: 0.5, gooJump: 0.68,    // 끈끈이 배수
  knock: 0.18,                // 넉백 중 조작 약함
};

// ---- 점수 ----
export const SCORE = {
  goal: 100, first: 30, kill: 20, solo: 100, streak: 30, combo: 15, comboMax: 45, assist: 10, star: 25,
  killCapPerVictim: 1,        // 같은 사람을 한 라운드에 여러 번 잡아도 1번만
  catchupRare: 0.25,          // 꼴찌 쪽 희귀 확률 보정
};

// ---- 라운드 ----
export const ROUND = { pick: 12, place: 20, ready: 3, run: 60, result: 5, rounds: 8, target: 0 };

// 등급 (확률 가중치)
export const RARITY = { c: { w: 60, k: "common" }, r: { w: 26, k: "rare" }, e: { w: 11, k: "epic" }, l: { w: 3, k: "legend" } };

// ---- 설치물 40종 ----
// sz=[폭,높이](칸), cat 분류, rar 등급, solid=밟을 수 있음, kill=닿으면 탈락, rot=돌릴 수 있음
// n=[한, 日, EN], d=[설명 한, 日, EN]
export const TRAPS = {
  plank:    { no: 1,  cat: "base",  rar: "c", sz: [3, 1], solid: 1, rot: 1, n: ["나무 발판", "木の足場", "Wood Plank"], d: ["가장 기본 발판. 폭발에 부서져요", "基本の足場。爆発で壊れる", "Basic plank. Explosions break it"] },
  steel:    { no: 2,  cat: "base",  rar: "c", sz: [2, 1], solid: 1, rot: 1, n: ["철제 발판", "鉄の足場", "Steel Beam"], d: ["폭발에도 안 부서지는 튼튼한 발판", "爆発でも壊れない", "Explosion-proof"] },
  brick:    { no: 3,  cat: "base",  rar: "c", sz: [1, 1], solid: 1, n: ["벽돌 블록", "レンガ", "Brick"], d: ["길을 막는 블록", "道をふさぐ", "Blocks the path"] },
  mover:    { no: 4,  cat: "base",  rar: "r", sz: [2, 1], solid: 1, rot: 1, n: ["이동 발판", "動く足場", "Moving Platform"], d: ["4칸을 왕복해요. 올라타면 같이 움직여요", "4マス往復。乗ると一緒に動く", "Shuttles 4 tiles; carries you"] },
  spinner:  { no: 5,  cat: "base",  rar: "r", sz: [3, 1], solid: 1, n: ["회전 발판", "回転足場", "Flip Platform"], d: ["3초마다 뒤집혀서 위에 있던 사람을 떨어뜨려요", "3秒ごとに裏返る", "Flips every 3s"] },
  spike:    { no: 6,  cat: "atk",   rar: "c", sz: [1, 1], kill: 1, rot: 1, n: ["가시", "トゲ", "Spikes"], d: ["닿으면 탈락", "触れるとアウト", "Touch = out"] },
  saw:      { no: 7,  cat: "atk",   rar: "r", sz: [1, 1], kill: 1, rot: 1, n: ["회전 톱날", "回転ノコ", "Saw Blade"], d: ["3칸을 왕복하며 썰어요", "3マス往復", "Patrols 3 tiles"] },
  arrow:    { no: 8,  cat: "atk",   rar: "c", sz: [1, 1], solid: 1, rot: 1, n: ["화살 발사기", "矢の発射台", "Arrow Shooter"], d: ["2초마다 화살 발사", "2秒ごとに矢", "Fires every 2s"] },
  flame:    { no: 9,  cat: "atk",   rar: "r", sz: [1, 1], solid: 1, rot: 1, n: ["화염 방사기", "火炎放射器", "Flamethrower"], d: ["연기로 예고한 뒤 3칸 불꽃", "煙で予告→炎3マス", "Smoke warning, then 3-tile flame"] },
  laser:    { no: 10, cat: "atk",   rar: "e", sz: [1, 1], solid: 1, rot: 1, n: ["레이저", "レーザー", "Laser"], d: ["가는 선으로 충전 → 직선 발사", "細い線で充電→発射", "Charges a thin line, then fires"] },
  spring:   { no: 11, cat: "move",  rar: "c", sz: [1, 1], rot: 1, n: ["스프링", "バネ", "Spring"], d: ["밟으면 높이 튕겨요", "踏むと高く跳ねる", "Bounces you high"] },
  cannon:   { no: 12, cat: "move",  rar: "r", sz: [2, 2], rot: 1, n: ["사람 대포", "人間大砲", "Human Cannon"], d: ["들어가면 정한 방향으로 발사", "入ると発射", "Launches you"] },
  tele:     { no: 13, cat: "move",  rar: "e", sz: [1, 2], pair: 1, n: ["순간이동기", "テレポーター", "Teleporter"], d: ["두 개가 짝. 들어가면 반대쪽으로", "2つで1組", "Paired portals"] },
  ladder:   { no: 14, cat: "move",  rar: "c", sz: [1, 4], n: ["사다리", "はしご", "Ladder"], d: ["위·아래로 오르내려요", "上下に移動", "Climb up and down"] },
  conveyor: { no: 15, cat: "move",  rar: "c", sz: [3, 1], solid: 1, rot: 1, n: ["컨베이어", "コンベア", "Conveyor"], d: ["위에 서면 한쪽으로 끌려가요", "乗ると流される", "Drags you along"] },
  ice:      { no: 16, cat: "hind",  rar: "c", sz: [3, 1], solid: 1, n: ["얼음 바닥", "氷の床", "Ice Floor"], d: ["미끄러워서 멈추기 어려워요", "滑って止まれない", "Slippery"] },
  goo:      { no: 17, cat: "hind",  rar: "c", sz: [3, 1], solid: 1, n: ["끈끈이", "ネバネバ", "Goo"], d: ["느려지고 점프가 낮아져요", "遅く・低く", "Slow and low jumps"] },
  fan:      { no: 18, cat: "hind",  rar: "r", sz: [1, 1], solid: 1, rot: 1, n: ["강풍기", "送風機", "Wind Fan"], d: ["6칸 앞까지 밀어내요", "6マス先まで押す", "Pushes 6 tiles out"] },
  gravity:  { no: 19, cat: "hind",  rar: "e", sz: [3, 3], n: ["중력 반전기", "重力反転", "Gravity Flipper"], d: ["안에서는 위아래가 뒤집혀요", "中では重力が逆", "Gravity flips inside"] },
  smoke:    { no: 20, cat: "hind",  rar: "r", sz: [1, 1], n: ["연막 발생기", "煙幕", "Smoke Bomb"], d: ["주변 시야를 가려요", "周りが見えない", "Blocks vision"] },
  fake:     { no: 21, cat: "spec",  rar: "c", sz: [2, 1], solid: 1, n: ["가짜 발판", "ニセ足場", "Fake Floor"], d: ["밟으면 0.4초 뒤 무너져요", "踏むと崩れる", "Crumbles when stepped on"] },
  ghostp:   { no: 22, cat: "spec",  rar: "r", sz: [2, 1], solid: 1, n: ["투명 발판", "透明足場", "Ghost Floor"], d: ["가까이 가야 보여요", "近づくと見える", "Visible only up close"] },
  blink:    { no: 23, cat: "spec",  rar: "c", sz: [2, 1], solid: 1, n: ["깜빡 발판", "点滅足場", "Blink Floor"], d: ["2초마다 생겼다 사라져요", "2秒ごとに消える", "Toggles every 2s"] },
  plate:    { no: 24, cat: "spec",  rar: "r", sz: [1, 1], link: 1, n: ["압력판", "感圧板", "Pressure Plate"], d: ["밟으면 연결된 함정 작동", "踏むと連動", "Triggers linked trap"] },
  door:     { no: 25, cat: "spec",  rar: "r", sz: [1, 3], solid: 1, n: ["자동문", "自動ドア", "Auto Door"], d: ["주기적으로, 또는 압력판으로 열려요", "周期か感圧板で開く", "Opens on a timer or plate"] },
  tbomb:    { no: 26, cat: "boom",  rar: "r", sz: [1, 1], n: ["시한폭탄", "時限爆弾", "Time Bomb"], d: ["누가 지나가면 3초 뒤 쾅", "通ると3秒後にドカン", "Armed by passing, blows in 3s"] },
  ibomb:    { no: 27, cat: "boom",  rar: "c", sz: [1, 1], n: ["충격 폭탄", "衝撃爆弾", "Impact Bomb"], d: ["닿는 순간 폭발", "触れた瞬間爆発", "Explodes on contact"] },
  cbomb:    { no: 28, cat: "boom",  rar: "e", sz: [1, 1], n: ["연쇄 폭탄", "連鎖爆弾", "Chain Bomb"], d: ["근처 폭발에 따라 터져요", "近くの爆発で誘爆", "Detonates from nearby blasts"] },
  mine:     { no: 29, cat: "boom",  rar: "r", sz: [1, 1], n: ["지뢰", "地雷", "Mine"], d: ["가까이 오면 삑삑 → 쾅", "近づくとピピッ→ドカン", "Beeps then blows"] },
  wreck:    { no: 30, cat: "boom",  rar: "r", sz: [3, 3], instant: 1, n: ["철거 폭탄", "解体爆弾", "Demolition"], d: ["설치할 때 그 자리 설치물을 지워요", "設置物を消す", "Removes placed objects"] },
  hammer:   { no: 31, cat: "mech",  rar: "e", sz: [1, 1], rot: 1, n: ["거대 망치", "巨大ハンマー", "Giant Hammer"], d: ["크게 휘둘러 날려 버려요", "振り回して吹っ飛ばす", "Swings and knocks you away"] },
  crusher:  { no: 32, cat: "mech",  rar: "e", sz: [2, 1], solid: 1, n: ["압축기", "プレス機", "Crusher"], d: ["예고 후 쾅 내려찍어요", "予告後プレス", "Warns, then slams"] },
  missile:  { no: 33, cat: "mech",  rar: "l", sz: [1, 1], solid: 1, rot: 1, n: ["추적 미사일", "追尾ミサイル", "Homing Missile"], d: ["가장 가까운 사람을 4초 쫓아가요", "4秒追いかける", "Chases the nearest for 4s"] },
  rlaser:   { no: 34, cat: "mech",  rar: "l", sz: [1, 1], solid: 1, n: ["회전 레이저", "回転レーザー", "Spin Laser"], d: ["천천히 돌면서 쏘는 레이저", "回りながら照射", "Slowly rotating beam"] },
  ball:     { no: 35, cat: "mech",  rar: "r", sz: [1, 1], n: ["낙하 철구", "落下鉄球", "Drop Ball"], d: ["아래로 지나가면 떨어져요", "下を通ると落ちる", "Drops when you pass below"] },
  hole:     { no: 36, cat: "chaos", rar: "l", sz: [1, 1], n: ["블랙홀", "ブラックホール", "Black Hole"], d: ["사람과 투사체를 끌어당겨요", "人も弾も吸い込む", "Pulls players and projectiles"] },
  rportal:  { no: 37, cat: "chaos", rar: "e", sz: [1, 2], n: ["랜덤 포털", "ランダムポータル", "Random Portal"], d: ["맵의 안전한 곳 아무 데나", "安全な場所のどこか", "Somewhere safe… probably"] },
  clone:    { no: 38, cat: "chaos", rar: "e", sz: [1, 1], n: ["복제 장치", "複製装置", "Duplicator"], d: ["지나가는 투사체를 2개로 (최대 3번)", "弾を2つに", "Doubles passing projectiles"] },
  slowz:    { no: 39, cat: "chaos", rar: "r", sz: [3, 3], n: ["시간 감속기", "時間減速", "Slow Field"], d: ["안에서는 사람도 함정도 느려요", "中は全部ゆっくり", "Everything slows inside"] },
  flip:     { no: 40, cat: "chaos", rar: "e", sz: [1, 1], link: 1, n: ["함정 반전기", "トラップ反転", "Reverser"], d: ["밟으면 연결된 함정 방향이 뒤집혀요", "踏むと向きが逆", "Reverses linked trap"] },
};
export const TRAP_IDS = Object.keys(TRAPS);
export const CATS = { base: ["기본", "基本", "Basic"], atk: ["공격", "攻撃", "Attack"], move: ["이동", "移動", "Movement"], hind: ["방해", "妨害", "Hinder"], spec: ["특수", "特殊", "Special"], boom: ["폭발", "爆発", "Explosive"], mech: ["기계", "機械", "Machine"], chaos: ["혼돈", "混沌", "Chaos"] };

// 지금 시뮬에 동작이 들어간 설치물 (단계별로 늘어남 — 고르기 후보는 여기서만)
export const LIVE = new Set(Object.keys(TRAPS)); // 40종 전부 사용

// 타일 종류 (맵)
export const T = { E: 0, S: 1, O: 2, K: 3, L: 4, I: 5 }; // 빈칸·벽·한쪽 발판·가시 지형·용암·얼음 지형

// ---- 돌발 이벤트 20종 (2라운드부터, 방 설정: 끔·보통·자주) ----
// w: 돌파 세계 옵션(화면 예측도 같은 값) · g: 라운드 규칙
export const EVENTS = {
  lowgrav:  { w: { grav: 0.62 },        n: ["달 중력", "月の重力", "Moon Gravity"],        d: ["몸이 가벼워요", "体が軽い", "Everything floats"] },
  heavy:    { w: { grav: 1.3 },         n: ["무거운 날", "重い日", "Heavy Day"],          d: ["중력이 세져요", "重力アップ", "Gravity is stronger"] },
  icefloor: { w: { iceAll: 1 },         n: ["꽁꽁 얼음판", "カチコチ氷", "Ice Age"],        d: ["모든 바닥이 미끄러워요", "床が全部つるつる", "Every floor is slippery"] },
  windR:    { w: { wind: 70 },          n: ["오른쪽 돌풍", "右の突風", "Gale →"],          d: ["오른쪽으로 바람", "右向きの風", "Wind blows right"] },
  windL:    { w: { wind: -70 },         n: ["왼쪽 돌풍", "左の突風", "Gale ←"],           d: ["왼쪽으로 바람", "左向きの風", "Wind blows left"] },
  trapfast: { w: { trapSpeed: 1.6 },    n: ["함정 과속", "トラップ加速", "Overclock"],       d: ["함정이 빨라져요", "トラップが速い", "Traps move faster"] },
  trapslow: { w: { trapSpeed: 0.55 },   n: ["함정 낮잠", "トラップ昼寝", "Sleepy Traps"],     d: ["함정이 느려져요", "トラップが遅い", "Traps move slower"] },
  turbo:    { w: { speed: 1.3 },        n: ["터보 신발", "ターボ靴", "Turbo Shoes"],        d: ["다들 빨라져요", "みんな速い", "Everyone runs faster"] },
  reverse:  { w: { rev: 1 },            n: ["거꾸로 조작", "逆操作", "Reversed"],           d: ["왼쪽 ↔ 오른쪽이 바뀌어요", "左右が逆", "Left and right swap"] },
  bigjump:  { w: { jump: 1.18 },        n: ["점프왕", "ジャンプ王", "Super Jump"],          d: ["점프가 높아져요", "ジャンプが高い", "Jumps go higher"] },
  lava:     { w: { lavaRise: 1 },       n: ["용암 상승", "溶岩上昇", "Rising Lava"],        d: ["6초 뒤 용암이 차올라요", "6秒後に溶岩が上がる", "Lava rises after 6s"] },
  calm:     { w: { calm: 4 },           n: ["휴전 4초", "停戦4秒", "Ceasefire"],            d: ["처음 4초는 함정이 쉬어요", "最初の4秒は休み", "Traps rest for 4s"] },
  dark:     { w: { dark: 1 },           n: ["정전", "停電", "Blackout"],                   d: ["주변만 보여요", "周りだけ見える", "Only see around you"] },
  hidden:   { w: { hidden: 1 },         n: ["투명 함정", "透明トラップ", "Invisible Traps"],   d: ["가까이 가야 함정이 보여요", "近づくと見える", "Traps appear up close"] },
  double:   { g: { mult: 2 },           n: ["점수 2배", "得点2倍", "Double Points"],        d: ["이번 라운드 점수가 2배", "今回は2倍", "This round scores x2"] },
  gift:     { g: { gift: 2 },           n: ["깜짝 선물", "サプライズ", "Surprise Drop"],     d: ["함정 2개가 아무 데나 떨어져요", "トラップ2つがランダム設置", "2 random traps appear"] },
  cleanup:  { g: { cleanup: 3 },        n: ["대청소", "大掃除", "Cleanup"],                d: ["설치물 3개가 사라져요", "設置物が3つ消える", "3 pieces vanish"] },
  rush:     { g: { run: 25 },           n: ["25초 러시", "25秒ラッシュ", "25s Rush"],       d: ["돌파 시간이 25초", "制限25秒", "Only 25 seconds to run"] },
  star:     { g: { star: 1 },           n: ["황금 별", "金の星", "Golden Star"],           d: ["별을 먹으면 +25점", "星を取ると+25", "Grab the star for +25"] },
  rare:     { g: { rare: 1 },           n: ["전설의 날", "伝説の日", "Legend Day"],         d: ["희귀 이상만 나와요", "レア以上のみ", "Only rare or better"] },
};
export const EVENT_IDS = Object.keys(EVENTS);
