import { installBatch } from "./sock-batch.js";
import { registerModeration } from "./moderation.js";
import { checkSolo } from "./score-verify.js";
import "dotenv/config";
import http from "http";
import net from "node:net";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { verifyGuest, guestConnected, guestGone, guestHttp, guardGuestPayload } from "./guest-auth.js";
import { Server } from "socket.io";
import { createClient } from "@supabase/supabase-js";
import { v4 as uuidv4 } from "uuid";
import { createRemoteJWKSet, jwtVerify } from "jose";
// socket.io-client 제거 — 치지직 CHAT 이벤트 미수신 문제로 raw ws로 교체 (2026-03-14)
import WebSocket from "ws";
// DUO GAME ZONE — 라이어 키워드 (별도 모듈)
// DUO GAME ZONE — 우리방 OX (별도 모듈)
import { registerOxGame } from "./oxgame.js";
// DUO GAME ZONE — 멀티 오목 (별도 모듈)
import { registerOmok } from "./omok.js";
// DUO GAME ZONE — 난장 카드게임 (별도 모듈)
import { registerCardGame } from "./cardgame.js";
// DUO GAME ZONE — 수라상 멀티 (한식 합성 대회형, 별도 모듈)
import { registerMerge } from "./merge.js";
import { registerDraw } from "./draw.js";
import { registerSuspect } from "./suspect.js";
import { registerMystery } from "./mystery.js";
import { registerMysteryMulti } from "./mystery-multi.js";
import { registerClinic } from "./clinic.js";
import { registerClinicMulti } from "./clinic-multi.js";
import { registerClinicBroadcast } from "./clinic-broadcast.js";
import { memberProfile as clinicMemberProfile } from "./clinic.js";
import { registerClinic as registerClinic2, memberProfile as clinic2MemberProfile } from "./clinic2.js";
import { registerClinicMulti as registerClinic2Multi } from "./clinic2-multi.js";
import { registerClinicBroadcast as registerClinic2Broadcast } from "./clinic2-broadcast.js";
import { registerIq, memberProfile as iqMemberProfile } from "./iq.js";
import { registerIqMulti } from "./iq-multi.js";
import { registerIqBroadcast } from "./iq-broadcast.js";
import { registerIq as registerIq2, memberProfile as iq2MemberProfile } from "./iq2.js";
import { registerIqMulti as registerIq2Multi } from "./iq2-multi.js";
import { registerIqBroadcast as registerIq2Broadcast } from "./iq2-broadcast.js";
import { registerAbility } from "./ability.js";
import { registerZombie } from "./zom.js";
import { registerBungeo } from "./bb.js";
import { registerNunchi } from "./nc.js";
import { registerFear } from "./fear.js";
import { registerAccountDelete, isDeletedUser } from "./account-delete.js";
import { registerSense } from "./sense.js";
import { registerSenseMulti } from "./sense-multi.js";
import { registerSenseBroadcast } from "./sense-broadcast.js";
import { registerFeel } from "./feel.js";
import { registerFeelMulti } from "./feel-multi.js";
import { registerTestsMulti } from "./tests-multi.js";
import { registerFeelBroadcast } from "./feel-broadcast.js";
import { registerKnow } from "./know.js";
import { registerLingo } from "./lingo.js";
import { registerLingoBroadcast, lbcLivePlayers } from "./lingo-broadcast.js";
import { registerLingoMulti } from "./lingo-multi.js";
import { registerKnowMulti } from "./know-multi.js";
import { registerKnowBroadcast, kbcLivePlayers } from "./know-broadcast.js";
import { registerLifeBroadcast, lbcChatVote, lbcChatCard, CHAT_CARD, lbcExists, lbcDonation, lbcIsDon, lbcDonKeyOk } from "./lifebc-broadcast.js";
import { registerLifeMulti } from "./lifebc-multi.js";
import { registerLifeSave } from "./lifebc-save.js";
import { registerLifeReborn } from "./lrb.js"; // 인생게임 REBORN 같이 태어난 친구 (2026-11-23)
import { createFlight } from "./create-flight.js";
import { registerDodge } from "./dodge.js";
import { registerGolf } from "./golf.js";
import { registerAppleMulti } from "./apple-multi.js";
import { registerBlockBlastMulti } from "./blockblast-multi.js";
import { registerBlockRoyale } from "./blockroyale-multi.js";
import { registerAugScores } from "./aug-scores.js";
import { registerAppPurchases } from "./app-purchases.js";
import { registerGrowth } from "./gz-growth.js"; // 게임천국 레벨·도감·미션 (2026-12-14)
import { registerGameRank } from "./game-rank.js"; // 증강 2048·벽돌깨기 랭킹 (2026-11-18)
import { registerDuoWars } from "./duowars.js"; // 플듀 대전쟁 (2026-11-13)
import { registerYacht } from "./yacht.js"; // 플듀 증강 야추 (2026-11-15)
import { registerYut } from "./yut.js"; // 플듀 증강 윷놀이 (2026-11-15)
import { registerChess } from "./chess.js"; // 플듀 증강 체스 (2026-11-16)
import { registerOthello } from "./othello.js"; // 플듀 증강 오셀로 (2026-11-16)
import { registerOneCard } from "./onecard.js"; // DUO 증강 원카드 (2026-11-17)
import { registerFlick } from "./flick.js"; // DUO 증강 알까기 (2026-11-17)
import { registerTtfe } from "./ttfe.js"; // DUO 증강 2048 (2026-11-18)
import { registerJelly } from "./jelly.js"; // DUO 증강 젤리 매치 (2026-11-22)
import { registerRift } from "./rift.js"; // DUO 운명의 균열 (덱빌딩 로그라이크, 혼자 기록 검증 + 2~4인 협동, 2026-11-26)
import { registerZero } from "./zero.js"; // 격리구역: 제로 (픽셀 공포 경영, 2~8인 협동 · 스트리머 모드, 2026-11-27)
import { registerRiftBattle } from "./rift-battle.js"; // 운명의 균열 덱 배틀 1~50인 (2026-11-26)
import { registerBrick } from "./brk.js"; // DUO 증강 벽돌깨기 (2026-11-18)
import { registerBaseball } from "./bsb.js"; // DUO 플듀 베이스볼 (2026-11-19)
import { registerSurvival } from "./sva.js"; // DUO 증강 서바이벌 아레나 (2026-11-20)
import { registerTrap } from "./tf.js"; // 함정 제작소 TRAP FACTORY (2026-12-11)
import { registerAquarium } from "./aq.js"; // DUO 증강 물고기 키우기 (2026-11-21)
import { registerSky } from "./sky.js"; // DUO 증강 공중전 (2026-11-21)
import { registerGun } from "./gun.js"; // GUN ARENA 플랫폼 슈팅 2~8인 (2026-11-27)
import { registerSlot } from "./slot.js"; // DUO 증강 슬롯 타워 (2026-11-21)
import { registerAppleLand } from "./appleland.js"; // 사과 땅따먹기 (2026-11-29)
import { registerWordChain } from "./wd.js"; // 플듀 끝말잇기 (2026-11-21)
import { registerChatMon } from "./chatmon.js"; // 채팅 몬스터 습격 (2026-12-04, 스트리머 타자 디펜스)
import { registerChatMonBattle } from "./chatmon-battle.js";
import { registerIsland } from "./island.js"; // 채팅 무인도 생존 투표 (2026-12-09, 시청자 !1~!4 투표·직업 제안, is:*)
import { registerChatRelay, FORTUNE_ACCEPT, STOCK_ACCEPT } from "./chat-relay.js";
import { registerFortuneGroup } from "./fortune-group.js";
import { registerChatstockRank, SK_ACHS } from "./chatstock-rank.js"; // 채팅 주식시장 방송별 부자 랭킹 (chatstock_records) // 신년 운세 친구 대결 2~8명 (fo:grp:*, 메모리만) // 신년 운세 진단소(fo:*)·채팅 주식시장(sk:*) 채팅 전달 (2026-12-11)
import { registerChatRace } from "./chatrace.js"; // 채팅 경주 (2026-12-09, 시청자 !참가 !달려 말 경주, cr:*) // 채팅 몬스터 습격 친구 대결 2~50명 (2026-12-05, cmb:*)
import { setStreamLogger } from "./stream-log.js"; // 게임 스트리머 모드 켜면 admin 기록 (2026-11-22)
import { registerTerritory } from "./territory.js"; // DUO TERRITORY 증강 땅따먹기 (2026-11-16)
import { registerBomb } from "./bomb.js"; // DUO BOMB ARENA (2026-11-16)
import { registerPublicRooms, addPublicList } from "./public-rooms.js";
import { installLobbyBurstGuard } from "./lobby-burst-guard.js";
import { registerRaisingPvp } from "./raising-pvp.js";
import { registerMafia, mfChatCommand, mfExists } from "./mafia.js";   // 12-15 되살림 (11-11 삭제했던 플듀 마피아)
import { registerDodogo } from "./dodogo.js";                          // 12-15 되살림 (11-01 삭제했던 도망도망 멀티)

// ── 전역 크래시 가드 ──
// 처리 안 된 예외/Promise 거부가 서버 프로세스 전체를 죽이는 것 방지.
// (게임/소켓 핸들러 하나의 버그로 전체 멀티·채팅 연결이 끊기고 Render가 재시작되던 문제 대응)
// 정상 동작엔 영향 없음 — 죽으려던 순간에만 실행되어 에러를 로그로 남기고 프로세스를 유지한다.
process.on("unhandledRejection", (reason) => {
  console.error("[FATAL] Unhandled Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[FATAL] Uncaught Exception:", err?.stack || err);
});

const app = express();
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(guestHttp((req) => primaryIp(req.headers, req.socket?.remoteAddress))); // 남의 손님 번호로 기록을 열거나 저장하지 못하게

// ── Security headers (helmet) ──
app.use(helmet({
  contentSecurityPolicy: false,   // CSP는 프론트가 CDN 스크립트 다수 사용하므로 비활성
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }, // OG 이미지 프록시 허용
}));

// ── CORS 허용 Origin 목록 ──
// 환경변수 FRONTEND_ORIGINS (쉼표 구분)로 관리, 하드코딩 폴백 포함
const ALLOWED_ORIGINS = new Set([
  "https://worldcup-frontend.pages.dev",
  "https://playduo.kr",
  "https://www.playduo.kr",
]);
// 환경변수에서 추가 (FRONTEND_ORIGINS 우선, legacy FRONTEND_ORIGIN도 지원)
const envOrigins = process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN || "";
envOrigins.split(",").forEach((o) => {
  const trimmed = o.trim();
  if (trimmed) ALLOWED_ORIGINS.add(trimmed);
});

console.log("[CORS] 허용 origin 목록:", [...ALLOWED_ORIGINS]);

/**
 * origin 검사 함수 — Express cors + Socket.IO cors 공용
 * 핵심: callback(null, origin) 으로 "요청 origin 그대로" 1개만 반환.
 *       callback(null, true) 는 credentials 환경에서 다중 헤더 문제를 일으킴.
 */
function checkOrigin(origin, callback) {
  // origin 없는 요청(Postman, 서버간, React Native 등) 허용
  if (!origin) return callback(null, true);
  if (ALLOWED_ORIGINS.has(origin)) return callback(null, origin);
  console.error(`[CORS] 차단된 origin: "${origin}"  허용 목록: [${[...ALLOWED_ORIGINS].join(", ")}]`);
  callback(new Error(`CORS: origin '${origin}' is not allowed`));
}

// ★ CORS를 rate limiter보다 먼저 적용 — 429 응답에도 CORS 헤더 포함
app.use(cors({
  origin: checkOrigin,
  credentials: true
}));

// ── Health check (rate limit 제외 — Render 헬스체크 429 방지) ──
app.get("/health", (req, res) => {
  res.status(200).send("ok");
});

// ── REST Rate limiting (IP 기준) ──
const restLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1분
  max: 300,             // IP당 300 req/min (auth 초기화 + admin 다건 호출 + 공유 IP 대응)
  keyGenerator: limiterKey, // 중간 서버 주소가 아니라 실제 이용자 주소로 셈 (2026-12-14)
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: "RATE_LIMITED" },
  // 대용량 월드컵/티어 저장 시 외부 이미지 복사는 전용 limiter로 따로 관리 (아래)
  skip: (req) => req.path === "/api/proxy-image" || req.path === "/public-rooms",
});
app.use(restLimiter);

// ── 혼자 하기 점수 저장: 같은 주소에서 10분에 60번까지 (기록 도배 막기. 한 판이 짧아도 1분 넘게 걸려 정상 이용은 안 걸림) ──
app.use(rateLimit({
  windowMs: 10 * 60 * 1000, max: 60, keyGenerator: limiterKey, standardHeaders: true, legacyHeaders: false, message: { ok: false, error: "RATE_LIMITED" },
  skip: (req) => req.method !== "POST" || !/^\/(merge|dodge|apple|blockblast)\/score$/.test(req.path),
}));

// ── /api/proxy-image 전용 rate limiter ──
// 대형 월드컵(1000+장) 1회 저장 시 후보 수만큼 호출되므로 전역 300/분과 별도로 상향.
// requireAuth 뒤에서만 도달하는 로그인 전용 엔드포인트라 버스트 허용해도 안전.
const proxyImageLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1분
  max: 1500,            // IP당 1500 req/min — 1025장 통합 월드컵도 1회 저장으로 완료
  keyGenerator: limiterKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: "RATE_LIMITED" },
});

// Supabase (토큰 검증용)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// Supabase (DB 조회용 — SERVICE_ROLE_KEY 권장, 없으면 ANON_KEY 폴백)
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// =========================
// IP 차단 (2026-10-26) — 차단된 회원의 IP 는 API·소켓 전부 거부
// =========================
// 요청의 후보 IP 목록. cf-connecting-ip(Cloudflare가 덮어씀) + X-Forwarded-For 전체.
// XFF 앞쪽은 위조 가능하지만 "목록 중 하나라도 차단 IP면 거부"라서 위조로 차단을 피할 수는 없음.
function requestIps(headers, fallback) {
  const out = [];
  const cf = String(headers?.["cf-connecting-ip"] || "").trim();
  if (cf) out.push(cf);
  for (const p of String(headers?.["x-forwarded-for"] || "").split(",")) {
    const v = p.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  const fb = String(fallback || "").replace(/^::ffff:/, "").trim();
  if (fb && !out.includes(fb)) out.push(fb);
  return out;
}
// 기록용 대표 IP: cf-connecting-ip 우선, 없으면 XFF 첫 값(Render 기준 실제 접속자)
function primaryIp(headers, fallback) {
  const cf = String(headers?.["cf-connecting-ip"] || "").trim();
  if (cf) return cf;
  const xff = String(headers?.["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean);
  if (xff.length) return xff[0];
  return String(fallback || "").replace(/^::ffff:/, "").trim();
}
function limiterKey(req) { const ip = primaryIp(req.headers, req.socket?.remoteAddress) || "unknown"; return ipKeyGenerator(ip); } // IPv6 는 대역으로 묶음
// 내부망/프록시 IP 는 기록·차단 대상에서 제외 (잘못 막으면 전원 차단됨)
function isPrivateIp(ip) {
  return !ip || /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd]|fe80)/i.test(ip);
}

// IP 차단 3종 (2026-11-12): all(전체·기존) / write(댓글·게시글·제작·신고) / play(멀티 방 입장)
//  - 대역 차단(예: IPv6 "2001:db8:1:2::/64") 도 인식
function _emptyBanBucket() { return { singles: new Set(), nets: null, netCount: 0 }; }
let _banBuckets = { all: _emptyBanBucket(), write: _emptyBanBucket(), play: _emptyBanBucket() };
let bannedIps = new Set(); // (옛 이름 유지: 전체 차단 단일 IP 수 표시용)
async function refreshBannedIps() {
  try {
    const { data, error } = await supabaseAdmin
      .from("ip_bans")
      .select("ip, scopes")
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      .limit(5000);
    if (!error) {
      const next = { all: _emptyBanBucket(), write: _emptyBanBucket(), play: _emptyBanBucket() };
      for (const r of data || []) {
        const v = String(r.ip || "").trim();
        if (!v) continue;
        const sc = Array.isArray(r.scopes) && r.scopes.length ? r.scopes : ["all"];
        for (const k of sc) {
          const b = next[k];
          if (!b) continue;
          const slash = v.indexOf("/");
          if (slash > 0) {
            const addr = v.slice(0, slash), len = parseInt(v.slice(slash + 1));
            const fam = net.isIPv6(addr) ? "ipv6" : net.isIPv4(addr) ? "ipv4" : null;
            if (fam && Number.isFinite(len)) {
              if (!b.nets) b.nets = new net.BlockList();
              try { b.nets.addSubnet(addr, len, fam); b.netCount++; } catch (_) {}
            }
          } else {
            b.singles.add(v);
          }
        }
      }
      _banBuckets = next;
      bannedIps = next.all.singles;
    }
  } catch (e) {
    console.error("[IPBAN] refresh error:", e?.message || e);
  }
}
function _ipInBucket(b, ip) {
  if (b.singles.has(ip)) return true;
  if (!b.nets) return false;
  const fam = net.isIPv6(ip) ? "ipv6" : net.isIPv4(ip) ? "ipv4" : null;
  try { return !!fam && b.nets.check(ip, fam); } catch (_) { return false; }
}
// scope: "write" | "play" — 전체 차단이거나 그 종류 차단이면 true
function isIpBannedFor(scope, headers, fallback) {
  const a = _banBuckets.all, b = _banBuckets[scope];
  if (!a.singles.size && !a.nets && (!b || (!b.singles.size && !b.nets))) return false;
  return requestIps(headers, fallback).some(ip => _ipInBucket(a, ip) || (b && _ipInBucket(b, ip)));
}
refreshBannedIps();
setInterval(refreshBannedIps, 60_000).unref?.();

// 전체 차단만 (API·소켓 전부 거부 — 기존 동작)
function isIpBanned(headers, fallback) {
  const a = _banBuckets.all;
  if (!a.singles.size && !a.nets) return false;
  return requestIps(headers, fallback).some(ip => _ipInBucket(a, ip));
}
// IPv6 주소 → /64 대역 문자열 ("2001:db8:1:2::/64"). IPv4 는 null
function ipv6Net64(ip) {
  if (!net.isIPv6(ip)) return null;
  let [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : null;
  let parts = t === null ? h : [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  if (parts.length !== 8 || parts.some(x => x.includes("."))) return null;
  return parts.slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(":") + "::/64";
}

// 쓰기 차단 대상 API (신고·제작 보조·발행·닉네임)
const WRITE_ROUTE_RE = /^\/(api\/(youtube-videos|proxy-image)|reports|bingo-reports|ptest-reports|tier-reports|comment-reports|tier-multi\/publish|tier\/guest-publish|profile\/nickname|highlights\/submit|my\/contents\/)/;
app.use((req, res, next) => {
  if (isIpBanned(req.headers, req.socket?.remoteAddress)) {
    return res.status(403).json({ ok: false, error: "IP_BANNED" });
  }
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS"
      && WRITE_ROUTE_RE.test(req.path)
      && isIpBannedFor("write", req.headers, req.socket?.remoteAddress)) {
    return res.status(403).json({ ok: false, error: "IP_BANNED" });
  }
  next();
});

// 회원 IP 기록 — 같은 회원·IP 는 6시간에 1번만 DB 기록. 차단 회원이면 DB가 그 IP를 자동 차단.
const _ipTouched = new Map();
function touchUserIp(userId, ip) {
  if (!userId || isPrivateIp(ip) || String(userId).startsWith("guest_")) return;
  const key = userId + "|" + ip;
  const now = Date.now();
  if (now - (_ipTouched.get(key) || 0) < 6 * 3600_000) return;
  _ipTouched.set(key, now);
  if (_ipTouched.size > 50_000) _ipTouched.clear();
  supabaseAdmin.rpc("touch_user_ip", { p_user: userId, p_ip: ip })
    .then(({ data }) => { if (data === true) refreshBannedIps(); }, () => {});
}

// =========================
// JWKS 기반 JWT 검증 (Supabase access_token)
// =========================

// ⚠️ SUPABASE_URL 정규화 (끝 슬래시 제거, 실수로 /auth/v1 붙은 경우 제거)
const SUPABASE_URL_RAW = process.env.SUPABASE_URL || "";
const SUPABASE_URL_CLEAN = SUPABASE_URL_RAW
  .replace(/\/+$/, "")           // 끝 슬래시 제거
  .replace(/\/auth\/v1\/?$/, ""); // 혹시 /auth/v1 붙어있으면 제거

const JWKS_URL = `${SUPABASE_URL_CLEAN}/auth/v1/.well-known/jwks.json`;
const JWT_ISSUER = `${SUPABASE_URL_CLEAN}/auth/v1`;

console.log("[AUTH] SUPABASE_URL_RAW:", SUPABASE_URL_RAW);
console.log("[AUTH] SUPABASE_URL_CLEAN:", SUPABASE_URL_CLEAN);
console.log("[AUTH] JWKS_URL:", JWKS_URL);
console.log("[AUTH] JWT_ISSUER:", JWT_ISSUER);

let jwks = null;
try {
  jwks = createRemoteJWKSet(new URL(JWKS_URL));
  console.log("[AUTH] ✅ JWKS 초기화 성공");
} catch (e) {
  console.error("[AUTH] ❌ JWKS 초기화 실패:", e.message);
}
// =========================
// 홈 리스트 API
// GET /contents?type=worldcup|quiz|all&sort=popular|newest|likes&limit=24&offset=0
// =========================
app.get("/contents", async (req, res) => {
  try {
    // 1) 쿼리 파라미터 받기
    const type = String(req.query.type || "all");      // worldcup | quiz | all
    const sort = String(req.query.sort || "popular");  // popular | newest | likes
    const limitRaw = Number(req.query.limit || 24);
    const limit = Math.min(60, Math.max(1, limitRaw)); // 1~60 제한
    const offsetRaw = Number(req.query.offset || 0);
    const offset = Math.max(0, offsetRaw);

    // 2) 기본 쿼리: public_contents_list(View)에서 읽기
    let q = supabaseAdmin
      .from("public_contents_list")
      .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at")
      .range(offset, offset + limit - 1);

    // 3) type 필터 적용
    if (type === "worldcup" || type === "quiz") {
      q = q.eq("type", type);
    }

    // 4) 정렬 적용
    if (sort === "newest") {
      q = q.order("created_at", { ascending: false });
    } else if (sort === "likes") {
      q = q.order("like_count", { ascending: false }).order("created_at", { ascending: false });
    } else {
      // 기본 popular
      q = q.order("complete_count", { ascending: false }).order("created_at", { ascending: false });
    }

    // 5) 실행
    const { data, error } = await q;
    if (error) {
      console.error("GET /contents error:", error);
      return res.status(500).json({ ok: false, error: "DB_QUERY_FAILED" });
    }

    // 6) 응답 (hasMore: 다음 페이지 존재 여부)
    const items = data || [];
    return res.json({ ok: true, items, hasMore: items.length === limit });
  } catch (err) {
    console.error("GET /contents internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 콘텐츠 검색 (하이라이트 연결용 등)
// GET /content-search?q=키워드 → 월드컵/퀴즈/티어 통합 검색
// =========================
app.get("/content-search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q || q.length < 1) return res.json({ ok: true, items: [] });
    const like = `%${q}%`;

    // 1) contents (월드컵/퀴즈) — public + 비숨김만
    const { data: cData } = await supabaseAdmin
      .from("contents")
      .select("id, title, mode, created_at")
      .ilike("title", like)
      .eq("visibility", "public")
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(10);

    // 2) tier_templates — public + 비숨김 + 미삭제만
    const { data: tData } = await supabaseAdmin
      .from("tier_templates")
      .select("id, title, created_at")
      .ilike("title", like)
      .eq("is_public", true)
      .eq("is_hidden", false)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(10);

    const items = [];
    for (const c of (cData || [])) {
      items.push({ id: c.id, title: c.title, type: c.mode === "quiz" ? "퀴즈" : "월드컵", linkField: "content_id", created_at: c.created_at });
    }
    for (const t of (tData || [])) {
      items.push({ id: t.id, title: t.title, type: "티어", linkField: "tier_template_id", created_at: t.created_at });
    }
    // 최신순 정렬, 최대 15개
    items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return res.json({ ok: true, items: items.slice(0, 15) });
  } catch (err) {
    console.error("GET /content-search:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 콘텐츠 ID로 제목 조회 (하이라이트 연결 표시용)
app.get("/content-lookup/:id", async (req, res) => {
  try {
    const id = req.params.id;
    // contents 먼저
    const { data: c } = await supabaseAdmin.from("contents").select("id, title, mode").eq("id", id).maybeSingle();
    if (c) return res.json({ ok: true, item: { id: c.id, title: c.title, type: c.mode === "quiz" ? "퀴즈" : "월드컵", linkField: "content_id" } });
    // tier_templates
    const { data: t } = await supabaseAdmin.from("tier_templates").select("id, title").eq("id", id).maybeSingle();
    if (t) return res.json({ ok: true, item: { id: t.id, title: t.title, type: "티어", linkField: "tier_template_id" } });
    return res.json({ ok: true, item: null });
  } catch (err) {
    console.error("GET /content-lookup:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// OG 메타 미리보기 (카톡/디코/트위터 공유용)
// GET /og/content/:id → SSR HTML 반환
// =========================
const DEFAULT_OG_IMAGE = "https://playduo.kr/assets/logo-duo.png"; // og-default.png는 프로덕션 404 → 존재하는 로고로 폴백
const SITE_NAME = "DUO";
const SITE_URL = "https://playduo.kr";

app.get("/og/content/:id", async (req, res) => {
  try {
    const contentId = req.params.id;
    if (!contentId) {
      return res.status(400).send("Bad Request: Missing content ID");
    }

    // DB에서 콘텐츠 정보 조회
    const { data: content, error } = await supabaseAdmin
      .from("contents")
      .select("id, mode, title, description, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, play_count, complete_count, created_at, owner_id")
      .eq("id", contentId)
      .single();

    if (error || !content) {
      // 콘텐츠 없으면 기본 OG로 폴백
      return res.send(generateOgHtml({
        title: "DUO — 이상형 월드컵 & 퀴즈",
        description: "누구나 만들고 함께 즐기는 이상형 월드컵 & 퀴즈 플랫폼",
        image: DEFAULT_OG_IMAGE,
        url: SITE_URL,
        redirectUrl: SITE_URL
      }));
    }

    // 후보/문제 수 조회 (활성 후보만)
    let itemCount = 0;
    if (content.mode === "worldcup") {
      const { count } = await supabaseAdmin
        .from("worldcup_candidates")
        .select("*", { count: "exact", head: true })
        .eq("content_id", contentId)
        .eq("is_active", true);
      itemCount = count || 0;
    } else if (content.mode === "quiz") {
      const { count } = await supabaseAdmin
        .from("quiz_questions")
        .select("*", { count: "exact", head: true })
        .eq("content_id", contentId);
      itemCount = count || 0;
    } else if (content.mode === "balance") {
      const { count } = await supabaseAdmin
        .from("worldcup_candidates")
        .select("*", { count: "exact", head: true })
        .eq("content_id", contentId)
        .eq("is_active", true);
      itemCount = Math.ceil((count || 0) / 2);
    }

    // creator_name 조회 (profiles 테이블)
    let creatorName = "";
    if (content.owner_id) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("nickname")
        .eq("user_id", content.owner_id)
        .single();
      creatorName = profile?.nickname || "";
    }

    // 타입별 설명 생성
    const typeLabel = content.mode === "worldcup" ? "이상형 월드컵" : content.mode === "balance" ? "밸런스 게임" : "퀴즈";
    const bracketText = itemCount > 0 ? `${itemCount}${content.mode === "worldcup" ? "강" : content.mode === "balance" ? "개 질문" : "문제"}` : "";

    let description = content.description || "";
    if (!description || description.length < 10) {
      if (content.mode === "worldcup") {
        description = `${content.title} — DUO에서 ${bracketText} 이상형월드컵 플레이!`;
      } else if (content.mode === "balance") {
        description = `${content.title} — ${bracketText} 밸런스 게임! 다른 사람들의 선택과 비교해보자 ⚖️`;
      } else {
        description = `${content.title} — 퀴즈 도전! ${bracketText} 정답률을 올려보자 🎯`;
      }
    }
    if (creatorName) {
      description += ` | 제작자: ${creatorName}`;
    }
    // 길이 제한 (120자)
    if (description.length > 120) {
      description = description.slice(0, 117) + "...";
    }

    // 썸네일 URL 처리 (없으면 기본 이미지)
    let ogImage = content.thumbnail_url || DEFAULT_OG_IMAGE;
    // Supabase Storage 상대경로면 절대경로로 변환
    if (ogImage && !ogImage.startsWith("http")) {
      ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
    }

    // 실제 플레이 페이지 URL
    // 월드컵/퀴즈는 바로 플레이 대신 로비 상세 모달로 진입 — 시작 전에 타이머 등 옵션 선택 가능
    // (이전: play.html 직행 → timer 파라미터가 없어서 DB 기본값(true)으로 무조건 45초 타이머가 켜지던 문제)
    const playUrl = content.mode === "balance"
      ? `${SITE_URL}/balance-play.html?id=${contentId}`
      : `${SITE_URL}/index.html?detail=${contentId}`;
    const ogUrl = `${SITE_URL}/og/content/${contentId}`;

    const html = generateOgHtml({
      title: `${content.title} — ${typeLabel} | DUO`,
      description,
      image: ogImage,
      url: ogUrl,
      redirectUrl: playUrl,
      type: content.mode
    });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600"); // 1시간 캐시
    return res.send(html);

  } catch (err) {
    console.error("GET /og/content/:id error:", err);
    return res.send(generateOgHtml({
      title: "DUO — 이상형 월드컵 & 퀴즈",
      description: "누구나 만들고 함께 즐기는 이상형 월드컵 & 퀴즈 플랫폼",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: SITE_URL
    }));
  }
});

// =========================
// OG: 티어 템플릿
// GET /og/tier/:id
// =========================
app.get("/og/tier/:id", async (req, res) => {
  try {
    const templateId = req.params.id;
    if (!templateId) return res.status(400).send("Bad Request");

    const { data: tmpl, error } = await supabaseAdmin
      .from("tier_templates")
      .select("id, title, description, thumbnail_url, cards, creator_id, play_count")
      .eq("id", templateId)
      .single();

    if (error || !tmpl) {
      return res.send(generateOgHtml({
        title: "티어메이커 — DUO",
        description: "나만의 티어를 만들어보세요!",
        image: DEFAULT_OG_IMAGE,
        url: SITE_URL,
        redirectUrl: SITE_URL
      }));
    }

    let creatorName = "";
    if (tmpl.creator_id) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("nickname")
        .eq("id", tmpl.creator_id)
        .maybeSingle();
      creatorName = profile?.nickname || "";
    }

    const cardCount = Array.isArray(tmpl.cards) ? tmpl.cards.length : 0;
    let description = tmpl.description || "";
    if (!description || description.length < 10) {
      description = `${tmpl.title} — ${cardCount}장 카드 티어메이커`;
    }
    if (creatorName) description += ` | 제작자: ${creatorName}`;
    if (description.length > 120) description = description.slice(0, 117) + "...";

    // 썸네일: thumbnail_url > 첫 카드 이미지 > 기본
    let ogImage = tmpl.thumbnail_url || DEFAULT_OG_IMAGE;
    if (!tmpl.thumbnail_url && Array.isArray(tmpl.cards) && tmpl.cards[0]?.image_url) {
      ogImage = tmpl.cards[0].image_url;
    }
    if (ogImage && !ogImage.startsWith("http")) {
      ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
    }

    const playUrl = `${SITE_URL}/tier-play.html?id=${templateId}`;
    const html = generateOgHtml({
      title: `${tmpl.title} — 티어메이커 | DUO`,
      description,
      image: ogImage,
      url: `${SITE_URL}/og/tier/${templateId}`,
      redirectUrl: playUrl
    });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(html);
  } catch (err) {
    console.error("GET /og/tier/:id error:", err);
    return res.send(generateOgHtml({
      title: "티어메이커 — DUO",
      description: "나만의 티어를 만들어보세요!",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: SITE_URL
    }));
  }
});

// =========================
// OG: 티어 인스턴스 (싸움터)
// GET /og/tier-result/:id
// =========================
app.get("/og/tier-result/:id", async (req, res) => {
  try {
    const instanceId = req.params.id;
    if (!instanceId) return res.status(400).send("Bad Request");

    const { data: inst, error } = await supabaseAdmin
      .from("tier_instances")
      .select("id, template_id, user_id, guest_name, vote_up_count, vote_down_count")
      .eq("id", instanceId)
      .single();

    if (error || !inst) {
      return res.send(generateOgHtml({
        title: "싸움터 — DUO 티어메이커",
        description: "이 티어 판결에 투표해보세요!",
        image: DEFAULT_OG_IMAGE,
        url: SITE_URL,
        redirectUrl: SITE_URL
      }));
    }

    // 템플릿 정보
    const { data: tmpl } = await supabaseAdmin
      .from("tier_templates")
      .select("title, thumbnail_url, cards")
      .eq("id", inst.template_id)
      .maybeSingle();

    // 작성자 닉네임
    let creatorName = "";
    if (inst.user_id) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("nickname")
        .eq("id", inst.user_id)
        .maybeSingle();
      creatorName = profile?.nickname || "";
    } else if (inst.guest_name) {
      creatorName = `${inst.guest_name}(게스트)`;
    }

    const tmplTitle = tmpl?.title || "티어";
    let description = `${tmplTitle} 티어 판결`;
    if (creatorName) description += ` by ${creatorName}`;
    const votes = (inst.vote_up_count || 0) + (inst.vote_down_count || 0);
    if (votes > 0) description += ` · 투표 ${votes}`;

    let ogImage = tmpl?.thumbnail_url || DEFAULT_OG_IMAGE;
    if (!tmpl?.thumbnail_url && Array.isArray(tmpl?.cards) && tmpl.cards[0]?.image_url) {
      ogImage = tmpl.cards[0].image_url;
    }
    if (ogImage && !ogImage.startsWith("http")) {
      ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
    }

    const resultUrl = `${SITE_URL}/tier-result.html?id=${instanceId}`;
    const html = generateOgHtml({
      title: `${tmplTitle} — 싸움터 | DUO`,
      description,
      image: ogImage,
      url: `${SITE_URL}/og/tier-result/${instanceId}`,
      redirectUrl: resultUrl
    });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(html);
  } catch (err) {
    console.error("GET /og/tier-result/:id error:", err);
    return res.send(generateOgHtml({
      title: "싸움터 — DUO 티어메이커",
      description: "이 티어 판결에 투표해보세요!",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: SITE_URL
    }));
  }
});

// =========================
// OG: 통합 상세 (티어/월드컵/퀴즈 모두 처리)
// GET /og/detail/:id
// — 프론트 공유 URL(?detail=<id>)에 대응하는 크롤러용 OG 라우트
// — 티어(tier_templates) 우선 조회 → contents(worldcup/quiz) fallback
// — 리다이렉트는 상세 모달 경로(/?detail=<id>)로 통일
// =========================
app.get("/og/detail/:id", async (req, res) => {
  try {
    const detailId = req.params.id;
    if (!detailId) return res.status(400).send("Bad Request");

    const detailUrl = `${SITE_URL}/?detail=${encodeURIComponent(detailId)}`;
    const selfUrl = `${SITE_URL}/og/detail/${detailId}`;

    // 1) 티어 템플릿 우선 조회 (soft-delete / hidden 제외)
    const { data: tmpl } = await supabaseAdmin
      .from("tier_templates")
      .select("id, title, description, thumbnail_url, cards, creator_id")
      .eq("id", detailId)
      .is("deleted_at", null)
      .eq("is_hidden", false)
      .maybeSingle();

    if (tmpl) {
      let creatorName = "";
      if (tmpl.creator_id) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("nickname")
          .eq("id", tmpl.creator_id)
          .maybeSingle();
        creatorName = profile?.nickname || "";
      }

      const cardCount = Array.isArray(tmpl.cards) ? tmpl.cards.length : 0;
      let description = tmpl.description || "";
      if (!description || description.length < 10) {
        description = `${tmpl.title} — ${cardCount}장 카드 티어메이커`;
      }
      if (creatorName) description += ` | 제작자: ${creatorName}`;
      if (description.length > 120) description = description.slice(0, 117) + "...";

      let ogImage = tmpl.thumbnail_url || DEFAULT_OG_IMAGE;
      if (!tmpl.thumbnail_url && Array.isArray(tmpl.cards) && tmpl.cards[0]?.image_url) {
        ogImage = tmpl.cards[0].image_url;
      }
      if (ogImage && !ogImage.startsWith("http")) {
        ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
      }

      const html = generateOgHtml({
        title: `${tmpl.title} — 티어메이커 | DUO`,
        description,
        image: ogImage,
        url: selfUrl,
        redirectUrl: detailUrl,
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.send(html);
    }

    // 2) contents 테이블 (월드컵/퀴즈) — hidden 제외
    //    (contents는 hard-delete 구조라 deleted_at 필터 불필요 — 삭제되면 row 자체가 없음)
    const { data: content } = await supabaseAdmin
      .from("contents")
      .select("id, mode, title, description, thumbnail_url, auto_thumbnail_url, owner_id")
      .eq("id", detailId)
      .eq("is_hidden", false)
      .maybeSingle();

    if (content) {
      // 후보/문제 수
      let itemCount = 0;
      if (content.mode === "worldcup") {
        const { count } = await supabaseAdmin
          .from("worldcup_candidates")
          .select("*", { count: "exact", head: true })
          .eq("content_id", detailId)
          .eq("is_active", true);
        itemCount = count || 0;
      } else if (content.mode === "quiz") {
        const { count } = await supabaseAdmin
          .from("quiz_questions")
          .select("*", { count: "exact", head: true })
          .eq("content_id", detailId);
        itemCount = count || 0;
      } else if (content.mode === "balance") {
        const { count } = await supabaseAdmin
          .from("worldcup_candidates")
          .select("*", { count: "exact", head: true })
          .eq("content_id", detailId)
          .eq("is_active", true);
        itemCount = Math.ceil((count || 0) / 2);
      }

      // 작성자
      let creatorName = "";
      if (content.owner_id) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("nickname")
          .eq("user_id", content.owner_id)
          .maybeSingle();
        creatorName = profile?.nickname || "";
      }

      const typeLabel = content.mode === "worldcup" ? "이상형 월드컵" : content.mode === "balance" ? "밸런스 게임" : "퀴즈";
      const bracketText = itemCount > 0 ? `${itemCount}${content.mode === "worldcup" ? "강" : content.mode === "balance" ? "개 질문" : "문제"}` : "";
      let description = content.description || "";
      if (!description || description.length < 10) {
        description = content.mode === "worldcup"
          ? `${content.title} — DUO에서 ${bracketText} 이상형월드컵 플레이!`
          : content.mode === "balance"
          ? `${content.title} — ${bracketText} 밸런스 게임! 다른 사람들의 선택과 비교해보자 ⚖️`
          : `${content.title} — 퀴즈 도전! ${bracketText} 정답률을 올려보자 🎯`;
      }
      if (creatorName) description += ` | 제작자: ${creatorName}`;
      if (description.length > 120) description = description.slice(0, 117) + "...";

      let ogImage = content.thumbnail_url || content.auto_thumbnail_url || DEFAULT_OG_IMAGE;
      if (ogImage && !ogImage.startsWith("http")) {
        ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
      }

      const html = generateOgHtml({
        title: `${content.title} — ${typeLabel} | DUO`,
        description,
        image: ogImage,
        url: selfUrl,
        redirectUrl: detailUrl,
        type: content.mode,
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.send(html);
    }

    // 3) 어느 테이블에도 없음 → 기본 OG
    return res.send(generateOgHtml({
      title: "DUO — 이상형 월드컵 & 퀴즈 & 티어메이커",
      description: "누구나 만들고 함께 즐기는 DUO에서 함께 즐겨보세요!",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: SITE_URL,
    }));
  } catch (err) {
    console.error("GET /og/detail/:id error:", err);
    return res.send(generateOgHtml({
      title: "DUO — 이상형 월드컵 & 퀴즈 & 티어메이커",
      description: "누구나 만들고 함께 즐기는 DUO에서 함께 즐겨보세요!",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: SITE_URL,
    }));
  }
});

// =========================
// OG: 공지사항
// GET /og/notice/:id
// =========================
app.get("/og/notice/:id", async (req, res) => {
  try {
    const noticeId = req.params.id;
    if (!noticeId) return res.status(400).send("Bad Request");

    const { data: notice, error } = await supabaseAdmin
      .from("notices")
      .select("id, title, body, created_at")
      .eq("id", noticeId)
      .single();

    if (error || !notice) {
      return res.send(generateOgHtml({
        title: "공지사항 — PlayDuo",
        description: "PlayDuo 공지사항",
        image: DEFAULT_OG_IMAGE,
        url: SITE_URL,
        redirectUrl: `${SITE_URL}/notice.html`
      }));
    }

    let description = (notice.body || "").replace(/\n/g, " ").trim();
    if (description.length > 120) description = description.slice(0, 117) + "...";
    if (!description) description = "PlayDuo 공지사항";

    const noticeUrl = `${SITE_URL}/notice.html?id=${noticeId}`;
    const html = generateOgHtml({
      title: `${notice.title} — 공지사항 | PlayDuo`,
      description,
      image: DEFAULT_OG_IMAGE,
      url: `${SITE_URL}/og/notice/${noticeId}`,
      redirectUrl: noticeUrl
    });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(html);
  } catch (err) {
    console.error("GET /og/notice/:id error:", err);
    return res.send(generateOgHtml({
      title: "공지사항 — PlayDuo",
      description: "PlayDuo 공지사항",
      image: DEFAULT_OG_IMAGE,
      url: SITE_URL,
      redirectUrl: `${SITE_URL}/notice.html`
    }));
  }
});

// OG HTML 생성 함수
function generateOgHtml({ title, description, image, url, redirectUrl, type = "website" }) {
  // HTML 이스케이프
  const esc = (str) => String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)}</title>

  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:url" content="${esc(url)}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(image)}">

  <!-- 기본 meta -->
  <meta name="description" content="${esc(description)}">

  <!-- 사람용: 0.3초 후 실제 페이지로 리다이렉트 -->
  <meta http-equiv="refresh" content="0;url=${esc(redirectUrl)}">
  <link rel="canonical" href="${esc(redirectUrl)}">

  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #16142a;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      text-align: center;
    }
    .loading {
      font-size: 18px;
      opacity: 0.8;
    }
    a { color: #7c6aff; }
  </style>
</head>
<body>
  <div class="loading">
    <p>DUO로 이동 중...</p>
    <p><a href="${esc(redirectUrl)}">바로 이동하기</a></p>
  </div>
  <script>
    // JS 지원 브라우저는 즉시 이동
    window.location.replace("${redirectUrl.replace(/"/g, '\\"')}");
  </script>
</body>
</html>`;
}

// =========================
// SEO SSR 라우트 — /q/:id (퀴즈) /w/:id (월드컵) /t/:id (티어)
// 카톡 미리보기용 /og/* 와 별도. meta refresh 없음. 풀 HTML + JSON-LD.
// =========================

const escHtml = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function generateSeoHtml({ title, description, image, canonical, jsonLd, bodyHtml, playUrl, breadcrumb, playLabel = "▶ 플레이 시작", robots = "index,follow,max-image-preview:large" }) {
  const ldScript = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : "";
  const bcScript = breadcrumb ? `<script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>` : "";
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(description)}">
  <link rel="canonical" href="${escHtml(canonical)}">
  <meta name="robots" content="${escHtml(robots)}">

  <!-- Open Graph (검색엔진 + SNS 공유 양용) -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${escHtml(title)}">
  <meta property="og:description" content="${escHtml(description)}">
  <meta property="og:image" content="${escHtml(image)}">
  <meta property="og:url" content="${escHtml(canonical)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escHtml(title)}">
  <meta name="twitter:description" content="${escHtml(description)}">
  <meta name="twitter:image" content="${escHtml(image)}">

  ${ldScript}
  ${bcScript}

  <link rel="icon" href="${SITE_URL}/favicon.ico">

  <!-- Google tag -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-L5HGC9R92N"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-L5HGC9R92N');
  </script>

  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif;
      background: #0d1422; color: #e6ebf5;
      margin: 0; line-height: 1.6;
    }
    .seo-shell { max-width: 720px; margin: 0 auto; padding: 24px 16px 60px; }
    .seo-topbar {
      display: flex; justify-content: space-between; align-items: center;
      padding-bottom: 14px; border-bottom: 1px solid #2c3445; margin-bottom: 18px;
    }
    .seo-topbar a { color: #facc15; text-decoration: none; font-weight: 700; font-size: 16px; }
    .seo-bc {
      font-size: 12px; color: #94a3b8; margin-bottom: 14px;
    }
    .seo-bc a { color: #94a3b8; text-decoration: none; }
    .seo-bc a:hover { color: #facc15; }
    h1.seo-title {
      font-size: 26px; font-weight: 800; margin: 0 0 8px;
      line-height: 1.3; color: #fff;
    }
    .seo-meta {
      color: #c2c8d4; font-size: 13px; margin-bottom: 18px;
      display: flex; gap: 8px; flex-wrap: wrap;
    }
    .seo-chip {
      padding: 3px 10px; border-radius: 999px;
      background: #1a2030; border: 1px solid #2c3445;
      font-size: 12px;
    }
    .seo-thumb {
      width: 100%; max-width: 480px; border-radius: 12px;
      display: block; margin: 0 auto 22px;
      background: #1a2030;
    }
    .seo-desc {
      background: #161b29; border: 1px solid #2c3445;
      border-radius: 10px; padding: 14px 16px;
      margin: 16px 0; color: #d1d5db; font-size: 14px;
    }
    .seo-section { margin: 22px 0; }
    .seo-section h2 {
      font-size: 17px; color: #facc15; margin: 0 0 10px;
      font-weight: 700; letter-spacing: 0.3px;
    }
    .seo-section ol, .seo-section ul { padding-left: 22px; }
    .seo-section li { margin: 4px 0; color: #c2c8d4; font-size: 13px; }
    .seo-tags {
      font-size: 12px; color: #94a3b8; margin: 12px 0;
    }
    .seo-tags span {
      display: inline-block; padding: 2px 8px;
      background: rgba(255,255,255,0.04); border-radius: 6px;
      margin: 0 4px 4px 0;
    }
    .seo-play {
      display: block; text-align: center;
      background: linear-gradient(135deg, #facc15, #f59e0b);
      color: #0d1422; font-weight: 800; font-size: 17px;
      padding: 16px; border-radius: 12px; text-decoration: none;
      margin: 24px 0;
      box-shadow: 0 6px 20px rgba(250,204,21,0.35);
      transition: transform .15s;
    }
    .seo-play:hover { transform: translateY(-2px); }
    .seo-creator {
      font-size: 12px; color: #94a3b8; margin: 8px 0;
    }
    .seo-related {
      margin-top: 32px; padding-top: 18px;
      border-top: 1px solid #2c3445;
    }
    .seo-related h2 { color: #94a3b8; font-size: 14px; }
    .seo-related a {
      display: inline-block; padding: 6px 12px;
      background: #1a2030; border: 1px solid #2c3445;
      border-radius: 8px; color: #c2c8d4;
      text-decoration: none; font-size: 13px;
      margin: 4px 4px 4px 0;
    }
    .seo-related a:hover { color: #facc15; border-color: #facc15; }
  </style>
</head>
<body>
  <div class="seo-shell">
    <div class="seo-topbar">
      <a href="${SITE_URL}">🎮 DUO — PlayDuo</a>
      <a href="${SITE_URL}/gamezone.html" style="font-size:13px">🎮 게임천국</a>
    </div>
    ${bodyHtml}
    <a class="seo-play" href="${escHtml(playUrl)}">${escHtml(playLabel)}</a>
    <div class="seo-related">
      <h2>다른 무료 게임도 즐겨보세요</h2>
      <a href="${SITE_URL}/gamezone.html">🎮 게임천국</a>
      <a href="${SITE_URL}/omok.html">⚫⚪ 멀티 오목</a>
      <a href="${SITE_URL}/cardgame-multi.html">🃏 난장 카드게임</a>
      <a href="${SITE_URL}/oxgame-multi.html">⭕ 우리방 OX</a>
      <a href="${SITE_URL}/merge.html">🍱 수라상 (한식 합성)</a>
    </div>
  </div>
</body>
</html>`;
}

// 콘텐츠 페이로드 → SEO HTML 생성 (월드컵/퀴즈 공용)
async function buildContentSeoHtml(contentId, mode) {
  // contents 조회 + visibility/hidden 필터
  const { data: content } = await supabaseAdmin
    .from("contents")
    .select("id, mode, title, description, thumbnail_url, auto_thumbnail_url, play_count, complete_count, created_at, updated_at, owner_id, visibility, is_hidden, tags, category")
    .eq("id", contentId)
    .eq("is_hidden", false)
    .eq("visibility", "public")
    .maybeSingle();

  if (!content) return null;
  // 잘못된 모드 접근 (예: /q/:id인데 worldcup) → 모드 맞는 경로로 canonical 표시
  // 단 404는 안 함 — 모드 다르면 그냥 contents의 mode로 캐노니컬 설정

  // 후보/문제 수
  let itemCount = 0;
  let preview = [];
  if (content.mode === "worldcup") {
    const { data: cands } = await supabaseAdmin
      .from("worldcup_candidates")
      .select("name", { count: "exact" })
      .eq("content_id", contentId)
      .eq("is_active", true)
      .limit(8);
    preview = (cands || []).map(c => c.name).filter(Boolean);
    const { count } = await supabaseAdmin
      .from("worldcup_candidates")
      .select("*", { count: "exact", head: true })
      .eq("content_id", contentId)
      .eq("is_active", true);
    itemCount = count || preview.length;
  } else if (content.mode === "quiz") {
    const { data: qs } = await supabaseAdmin
      .from("quiz_questions")
      .select("title, question")
      .eq("content_id", contentId)
      .limit(5);
    preview = (qs || []).map(q => q.title || q.question).filter(Boolean);
    const { count } = await supabaseAdmin
      .from("quiz_questions")
      .select("*", { count: "exact", head: true })
      .eq("content_id", contentId);
    itemCount = count || preview.length;
  } else if (content.mode === "balance") {
    // 밸런스는 worldcup_candidates 재사용 (쌍당 2개) → 질문 수 = 후보/2
    const { data: cands, count } = await supabaseAdmin
      .from("worldcup_candidates")
      .select("name", { count: "exact" })
      .eq("content_id", contentId)
      .eq("is_active", true)
      .limit(8);
    preview = (cands || []).slice(0, 8).map(c => c.name).filter(Boolean);
    itemCount = Math.ceil((count || (cands || []).length) / 2);
  }

  // 제작자 닉네임
  let creatorName = "";
  if (content.owner_id) {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("nickname")
      .eq("id", content.owner_id)
      .maybeSingle();
    creatorName = profile?.nickname || "";
  }

  const typeLabel = content.mode === "worldcup" ? "이상형 월드컵" : content.mode === "balance" ? "밸런스 게임" : "퀴즈";
  const typeEmoji = content.mode === "worldcup" ? "🏆" : content.mode === "balance" ? "⚖️" : "❓";
  const _unit = content.mode === "worldcup" ? "강" : content.mode === "balance" ? "개 질문" : "문제";
  const bracketText = itemCount > 0 ? `${itemCount}${_unit}` : "";

  let description = (content.description || "").trim();
  if (!description || description.length < 20) {
    if (content.mode === "worldcup") {
      description = `${content.title} — ${bracketText} 이상형 월드컵. ${creatorName ? creatorName + "이(가) 만든 " : ""}DUO 무료 이상형 월드컵에 도전해보세요. ${typeEmoji}`;
    } else if (content.mode === "balance") {
      description = `${content.title} — ${bracketText} 밸런스 게임. ${creatorName ? creatorName + "이(가) 만든 " : ""}나의 선택과 다른 사람들의 선택 비율을 비교해보세요. ${typeEmoji}`;
    } else {
      description = `${content.title} — ${bracketText} 퀴즈에 도전! ${creatorName ? creatorName + "이(가) 만든 " : ""}DUO 무료 퀴즈. 친구들과 정답률을 비교해보세요.`;
    }
  }
  if (description.length > 160) description = description.slice(0, 157) + "...";

  let ogImage = content.thumbnail_url || content.auto_thumbnail_url || DEFAULT_OG_IMAGE;
  if (ogImage && !ogImage.startsWith("http")) {
    ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
  }

  const path = content.mode === "worldcup" ? `/w/${content.id}` : content.mode === "balance" ? `/balance/${content.id}` : `/q/${content.id}`;
  const canonical = `${SITE_URL}${path}`;
  // 월드컵/퀴즈는 로비 상세 모달로 진입 — 시작 전에 타이머 등 옵션 선택 가능
  // (이전: play.html 직행 → timer 파라미터가 없어서 DB 기본값(true)으로 무조건 45초 타이머 ON)
  const playUrl = content.mode === "balance"
    ? `${SITE_URL}/balance-play.html?id=${content.id}`
    : `${SITE_URL}/index.html?detail=${content.id}`;
  const title = `${content.title} — ${typeLabel} | DUO`;

  // 카테고리/태그
  const tags = Array.isArray(content.tags) ? content.tags : [];
  const tagsHtml = tags.length > 0
    ? `<div class="seo-tags">${tags.map(t => `<span>#${escHtml(t)}</span>`).join(" ")}</div>`
    : "";

  // JSON-LD
  const jsonLd = content.mode === "quiz" ? {
    "@context": "https://schema.org",
    "@type": "Quiz",
    "name": content.title,
    "description": description,
    "url": canonical,
    "image": ogImage,
    "datePublished": content.created_at,
    "dateModified": content.updated_at || content.created_at,
    "author": creatorName ? { "@type": "Person", "name": creatorName } : { "@type": "Organization", "name": "DUO" },
    "publisher": { "@type": "Organization", "name": "DUO (PlayDuo)", "url": SITE_URL },
    "numberOfQuestions": itemCount,
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/PlayAction",
      "userInteractionCount": content.play_count || 0,
    },
  } : {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": content.title,
    "description": description,
    "url": canonical,
    "image": ogImage,
    "datePublished": content.created_at,
    "dateModified": content.updated_at || content.created_at,
    "author": creatorName ? { "@type": "Person", "name": creatorName } : { "@type": "Organization", "name": "DUO" },
    "publisher": { "@type": "Organization", "name": "DUO (PlayDuo)", "url": SITE_URL },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/PlayAction",
      "userInteractionCount": content.play_count || 0,
    },
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "DUO", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": typeLabel, "item": canonical },
    ],
  };

  // 본문
  const previewHtml = preview.length > 0
    ? `<div class="seo-section">
        <h2>${content.mode === "worldcup" ? "후보 미리보기" : content.mode === "balance" ? "선택지 미리보기" : "문제 미리보기"}</h2>
        <ol>${preview.map(p => `<li>${escHtml(p)}</li>`).join("")}</ol>
      </div>`
    : "";

  const bodyHtml = `
    <nav class="seo-bc" aria-label="breadcrumb">
      <a href="${SITE_URL}">DUO</a> · <a href="${SITE_URL}/gamezone.html">게임천국</a> · ${escHtml(typeLabel)}
    </nav>
    <h1 class="seo-title">${typeEmoji} ${escHtml(content.title)}</h1>
    <div class="seo-meta">
      <span class="seo-chip">${escHtml(typeLabel)}</span>
      ${bracketText ? `<span class="seo-chip">${escHtml(bracketText)}</span>` : ""}
      <span class="seo-chip">💯 ${(content.play_count || 0).toLocaleString()}회 플레이</span>
      ${creatorName ? `<span class="seo-chip">👤 ${escHtml(creatorName)}</span>` : ""}
    </div>
    ${ogImage ? `<img class="seo-thumb" src="${escHtml(ogImage)}" alt="${escHtml(content.title)}" loading="lazy" />` : ""}
    <div class="seo-desc">${escHtml(description)}</div>
    ${tagsHtml}
    ${previewHtml}
    <div class="seo-section">
      <h2>게임 정보</h2>
      <ul>
        <li>종류: ${escHtml(typeLabel)}</li>
        ${bracketText ? `<li>${content.mode === "worldcup" ? "후보 수" : content.mode === "balance" ? "질문 수" : "문제 수"}: ${itemCount}</li>` : ""}
        <li>누적 플레이: ${(content.play_count || 0).toLocaleString()}회</li>
        ${content.complete_count ? `<li>완주 수: ${(content.complete_count || 0).toLocaleString()}회</li>` : ""}
        ${creatorName ? `<li>제작자: ${escHtml(creatorName)}</li>` : ""}
        <li>등록일: ${new Date(content.created_at).toISOString().slice(0, 10)}</li>
      </ul>
    </div>
  `;

  return generateSeoHtml({
    title, description, image: ogImage, canonical, jsonLd, breadcrumb, bodyHtml, playUrl,
  });
}

// 티어 SEO HTML
async function buildTierSeoHtml(templateId) {
  const { data: tmpl } = await supabaseAdmin
    .from("tier_templates")
    .select("id, title, description, thumbnail_url, cards, creator_id, play_count, created_at, updated_at, visibility, is_hidden, tags, category")
    .eq("id", templateId)
    .eq("is_hidden", false)
    .maybeSingle();

  if (!tmpl) return null;
  if (tmpl.visibility && tmpl.visibility !== "public") return null;

  let creatorName = "";
  if (tmpl.creator_id) {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("nickname")
      .eq("id", tmpl.creator_id)
      .maybeSingle();
    creatorName = profile?.nickname || "";
  }

  const cards = Array.isArray(tmpl.cards) ? tmpl.cards : [];
  const cardCount = cards.length;
  const preview = cards.slice(0, 10).map(c => c.name || c.label).filter(Boolean);

  let description = (tmpl.description || "").trim();
  if (!description || description.length < 20) {
    description = `${tmpl.title} — ${cardCount}장 카드 티어메이커. ${creatorName ? creatorName + "이(가) 만든 " : ""}DUO에서 무료로 티어를 매겨보세요.`;
  }
  if (description.length > 160) description = description.slice(0, 157) + "...";

  let ogImage = tmpl.thumbnail_url || (cards[0]?.image_url) || DEFAULT_OG_IMAGE;
  if (ogImage && !ogImage.startsWith("http")) {
    ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
  }

  const canonical = `${SITE_URL}/t/${tmpl.id}`;
  const playUrl = `${SITE_URL}/tier-play.html?id=${tmpl.id}`;
  const title = `${tmpl.title} — 티어메이커 | DUO`;

  const tags = Array.isArray(tmpl.tags) ? tmpl.tags : [];
  const tagsHtml = tags.length > 0
    ? `<div class="seo-tags">${tags.map(t => `<span>#${escHtml(t)}</span>`).join(" ")}</div>`
    : "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": tmpl.title,
    "description": description,
    "url": canonical,
    "image": ogImage,
    "datePublished": tmpl.created_at,
    "dateModified": tmpl.updated_at || tmpl.created_at,
    "author": creatorName ? { "@type": "Person", "name": creatorName } : { "@type": "Organization", "name": "DUO" },
    "publisher": { "@type": "Organization", "name": "DUO (PlayDuo)", "url": SITE_URL },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/PlayAction",
      "userInteractionCount": tmpl.play_count || 0,
    },
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "DUO", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "티어메이커", "item": canonical },
    ],
  };

  const previewHtml = preview.length > 0
    ? `<div class="seo-section">
        <h2>카드 미리보기</h2>
        <ol>${preview.map(p => `<li>${escHtml(p)}</li>`).join("")}</ol>
      </div>`
    : "";

  const bodyHtml = `
    <nav class="seo-bc" aria-label="breadcrumb">
      <a href="${SITE_URL}">DUO</a> · <a href="${SITE_URL}/gamezone.html">게임천국</a> · 티어메이커
    </nav>
    <h1 class="seo-title">🎴 ${escHtml(tmpl.title)}</h1>
    <div class="seo-meta">
      <span class="seo-chip">티어메이커</span>
      ${cardCount > 0 ? `<span class="seo-chip">${cardCount}장 카드</span>` : ""}
      <span class="seo-chip">💯 ${(tmpl.play_count || 0).toLocaleString()}회 플레이</span>
      ${creatorName ? `<span class="seo-chip">👤 ${escHtml(creatorName)}</span>` : ""}
    </div>
    ${ogImage ? `<img class="seo-thumb" src="${escHtml(ogImage)}" alt="${escHtml(tmpl.title)}" loading="lazy" />` : ""}
    <div class="seo-desc">${escHtml(description)}</div>
    ${tagsHtml}
    ${previewHtml}
    <div class="seo-section">
      <h2>티어메이커 정보</h2>
      <ul>
        <li>종류: 티어메이커 (Tier Maker)</li>
        ${cardCount > 0 ? `<li>카드 수: ${cardCount}</li>` : ""}
        <li>누적 플레이: ${(tmpl.play_count || 0).toLocaleString()}회</li>
        ${creatorName ? `<li>제작자: ${escHtml(creatorName)}</li>` : ""}
        <li>등록일: ${new Date(tmpl.created_at).toISOString().slice(0, 10)}</li>
      </ul>
    </div>
  `;

  return generateSeoHtml({
    title, description, image: ogImage, canonical, jsonLd, breadcrumb, bodyHtml, playUrl,
  });
}

// /q/:id — 퀴즈 SSR
app.get("/q/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const html = await buildContentSeoHtml(id, "quiz");
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 콘텐츠입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /q/:id]", e);
    res.status(500).send("Internal");
  }
});

// /w/:id — 월드컵 SSR
app.get("/w/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const html = await buildContentSeoHtml(id, "worldcup");
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 콘텐츠입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /w/:id]", e);
    res.status(500).send("Internal");
  }
});

// /balance/:id — 밸런스 게임 SSR (카톡/검색 공유용)
// ⚠️ /balance/stats 등 예약 서브경로는 next()로 통과시켜 아래 API 핸들러로 넘김
const _BALANCE_RESERVED = new Set(["stats"]);
app.get("/balance/:id", async (req, res, next) => {
  try {
    const id = req.params.id;
    if (_BALANCE_RESERVED.has(id)) return next();
    const html = await buildContentSeoHtml(id, "balance");
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 콘텐츠입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /balance/:id]", e);
    res.status(500).send("Internal");
  }
});

// /t/:id — 티어 SSR
app.get("/t/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const html = await buildTierSeoHtml(id);
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 티어입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /t/:id]", e);
    res.status(500).send("Internal");
  }
});

// /b/:id — 빙고 SSR (카톡/네이버 공유용 단축 URL)
async function buildBingoSeoHtml(bingoId) {
  const { data: b } = await supabaseAdmin
    .from("bingos")
    .select("id, title, description, thumbnail_url, cells, creator_id, play_count, complete_count, size, created_at, updated_at, visibility, status, is_hidden, tags")
    .eq("id", bingoId)
    .eq("is_hidden", false)
    .is("deleted_at", null)
    .maybeSingle();
  if (!b) return null;
  if (b.visibility !== "public" || b.status !== "published") return null;

  let creatorName = "";
  if (b.creator_id) {
    const { data: profile } = await supabaseAdmin
      .from("profiles").select("nickname").eq("id", b.creator_id).maybeSingle();
    creatorName = profile?.nickname || "";
  }

  const cells = Array.isArray(b.cells) ? b.cells : [];
  let description = (b.description || "").trim();
  if (!description || description.length < 20) {
    description = `${b.title} — ${b.size || 25}칸 빙고. ${creatorName ? creatorName + "이(가) 만든 " : ""}빙고를 풀고 다른 사람들의 결과를 비교해보세요.`;
  }
  if (description.length > 160) description = description.slice(0, 157) + "...";

  let ogImage = b.thumbnail_url || cells.find(c => c?.image_url)?.image_url || DEFAULT_OG_IMAGE;
  if (ogImage && !ogImage.startsWith("http")) {
    ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
  }

  const canonical = `${SITE_URL}/b/${b.id}`;
  const playUrl = `${SITE_URL}/bingo-play.html?id=${b.id}`;
  const title = `${b.title} — 빙고 | DUO`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Game",
    "name": b.title,
    "description": description,
    "url": canonical,
    "image": ogImage,
    "datePublished": b.created_at,
    "dateModified": b.updated_at || b.created_at,
    "author": creatorName ? { "@type": "Person", "name": creatorName } : { "@type": "Organization", "name": "DUO" },
    "publisher": { "@type": "Organization", "name": "DUO (PlayDuo)", "url": SITE_URL },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/PlayAction",
      "userInteractionCount": b.play_count || 0,
    },
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "DUO", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "빙고", "item": canonical },
    ],
  };

  const previewHtml = cells.length > 0
    ? `<div class="seo-section"><h2>빙고 칸 미리보기</h2><ol>${cells.slice(0, 8).map(c => `<li>${escHtml(c.text || "")}</li>`).join("")}</ol></div>`
    : "";

  const bodyHtml = `
    <nav class="seo-bc" aria-label="breadcrumb">
      <a href="${SITE_URL}">DUO</a> · 빙고
    </nav>
    <h1 class="seo-title">🎯 ${escHtml(b.title)}</h1>
    <div class="seo-meta">
      <span class="seo-chip">빙고</span>
      <span class="seo-chip">${b.size || 25}칸</span>
      <span class="seo-chip">💯 ${(b.play_count || 0).toLocaleString()}회 플레이</span>
      ${creatorName ? `<span class="seo-chip">👤 ${escHtml(creatorName)}</span>` : ""}
    </div>
    ${ogImage ? `<img class="seo-thumb" src="${escHtml(ogImage)}" alt="${escHtml(b.title)}" loading="lazy" />` : ""}
    <div class="seo-desc">${escHtml(description)}</div>
    ${previewHtml}
  `;

  return generateSeoHtml({ title, description, image: ogImage, canonical, jsonLd, breadcrumb, bodyHtml, playUrl });
}

app.get("/b/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const html = await buildBingoSeoHtml(id);
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 빙고입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /b/:id]", e);
    res.status(500).send("Internal");
  }
});

// /p/:id — 심리테스트 SSR
async function buildPtestSeoHtml(testId) {
  const { data: t } = await supabaseAdmin
    .from("personality_tests")
    .select("id, title, description, thumbnail_url, questions, results, creator_id, play_count, complete_count, created_at, updated_at, visibility, status, is_hidden, tags")
    .eq("id", testId)
    .eq("is_hidden", false)
    .is("deleted_at", null)
    .maybeSingle();
  if (!t) return null;
  if (t.visibility !== "public" || t.status !== "published") return null;

  let creatorName = "";
  if (t.creator_id) {
    const { data: profile } = await supabaseAdmin
      .from("profiles").select("nickname").eq("id", t.creator_id).maybeSingle();
    creatorName = profile?.nickname || "";
  }

  const questions = Array.isArray(t.questions) ? t.questions : [];
  const results = Array.isArray(t.results) ? t.results : [];

  let description = (t.description || "").trim();
  if (!description || description.length < 20) {
    description = `${t.title} — ${questions.length}문제, ${results.length}가지 결과. ${creatorName ? creatorName + "이(가) 만든 " : ""}심리테스트를 풀고 친구들과 결과를 공유하세요.`;
  }
  if (description.length > 160) description = description.slice(0, 157) + "...";

  let ogImage = t.thumbnail_url || results.find(r => r?.image_url)?.image_url || DEFAULT_OG_IMAGE;
  if (ogImage && !ogImage.startsWith("http")) {
    ogImage = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${ogImage}`;
  }

  const canonical = `${SITE_URL}/p/${t.id}`;
  const playUrl = `${SITE_URL}/ptest-play.html?id=${t.id}`;
  const title = `${t.title} — 심리테스트 | DUO`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Quiz",
    "name": t.title,
    "description": description,
    "url": canonical,
    "image": ogImage,
    "datePublished": t.created_at,
    "dateModified": t.updated_at || t.created_at,
    "author": creatorName ? { "@type": "Person", "name": creatorName } : { "@type": "Organization", "name": "DUO" },
    "publisher": { "@type": "Organization", "name": "DUO (PlayDuo)", "url": SITE_URL },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/PlayAction",
      "userInteractionCount": t.play_count || 0,
    },
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "DUO", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "심리테스트", "item": canonical },
    ],
  };

  const previewHtml = results.length > 0
    ? `<div class="seo-section"><h2>결과 미리보기</h2><ol>${results.slice(0, 8).map(r => `<li>${escHtml(r.title || "")}</li>`).join("")}</ol></div>`
    : "";

  const bodyHtml = `
    <nav class="seo-bc" aria-label="breadcrumb">
      <a href="${SITE_URL}">DUO</a> · 심리테스트
    </nav>
    <h1 class="seo-title">💭 ${escHtml(t.title)}</h1>
    <div class="seo-meta">
      <span class="seo-chip">심리테스트</span>
      <span class="seo-chip">${questions.length}문제</span>
      <span class="seo-chip">${results.length}가지 결과</span>
      <span class="seo-chip">💯 ${(t.play_count || 0).toLocaleString()}회 플레이</span>
      ${creatorName ? `<span class="seo-chip">👤 ${escHtml(creatorName)}</span>` : ""}
    </div>
    ${ogImage ? `<img class="seo-thumb" src="${escHtml(ogImage)}" alt="${escHtml(t.title)}" loading="lazy" />` : ""}
    <div class="seo-desc">${escHtml(description)}</div>
    ${previewHtml}
  `;

  return generateSeoHtml({ title, description, image: ogImage, canonical, jsonLd, breadcrumb, bodyHtml, playUrl });
}

app.get("/p/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const html = await buildPtestSeoHtml(id);
    if (!html) return res.status(404).send(generateOgHtml({
      title: "콘텐츠를 찾을 수 없습니다 — DUO",
      description: "비공개되었거나 삭제된 심리테스트입니다.",
      image: DEFAULT_OG_IMAGE, url: SITE_URL, redirectUrl: SITE_URL,
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600, stale-while-revalidate=600");
    res.send(html);
  } catch (e) {
    console.error("[GET /p/:id]", e);
    res.status(500).send("Internal");
  }
});

// =========================
// 동적 sitemap — UGC 전체 색인
// /sitemap-content.xml: 월드컵+퀴즈
// /sitemap-tier.xml: 티어
// /sitemap-index.xml: 위 둘 + 정적 + 게임 페이지를 묶는 sitemap index
// =========================

const SITEMAP_CACHE = new Map();
const SITEMAP_TTL = 3600_000; // 1시간

async function _withSitemapCache(key, fn) {
  const c = SITEMAP_CACHE.get(key);
  if (c && Date.now() - c.ts < SITEMAP_TTL) return c.xml;
  const xml = await fn();
  SITEMAP_CACHE.set(key, { xml, ts: Date.now() });
  return xml;
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // XML 1.0에서 허용되지 않는 제어문자 제거
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

function _isValidId(id) {
  if (id == null) return false;
  const s = String(id).trim();
  if (!s) return false;
  // UUID 또는 영숫자+하이픈+언더스코어만 (XML/URL 안전 보장)
  return /^[A-Za-z0-9_-]+$/.test(s);
}

function _formatLastmod(v) {
  if (!v) return "";
  try {
    const d = new Date(v);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  } catch { return ""; }
}

// i18n: hreflang alternates 빌더. 각 URL에 ko/ja/en/x-default 4개 alternate 추가.
function _buildI18nUrl(path, lastmod, changefreq, priority) {
  const sep = path.indexOf("?") >= 0 ? "&" : "?";
  const canonical = SITE_URL + path;
  const alts =
    `<xhtml:link rel="alternate" hreflang="ko" href="${canonical}" />` +
    `<xhtml:link rel="alternate" hreflang="ja" href="${canonical}${sep}lang=ja" />` +
    `<xhtml:link rel="alternate" hreflang="en" href="${canonical}${sep}lang=en" />` +
    `<xhtml:link rel="alternate" hreflang="x-default" href="${canonical}" />`;
  return `<url><loc>${canonical}</loc>${alts}${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}
const I18N_URLSET_OPEN = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`;

// PostgREST는 한 번에 최대 1000행만 돌려줌 → 1000개씩 끊어서 전부 가져오기 (사이트맵 잘림 방지)
async function _sitemapFetchAll(build, max = 50000) {
  const out = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) return { data: out, error };
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: out, error: null };
}

app.get("/sitemap-content.xml", async (req, res) => {
  try {
    const xml = await _withSitemapCache("content", async () => {
      const { data: rows, error } = await _sitemapFetchAll(() => supabaseAdmin
        .from("contents")
        .select("id, mode, updated_at")
        .eq("is_hidden", false)
        .eq("visibility", "public")
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true }));
      if (error) { console.error("[sitemap-content query]", error); }
      const items = (rows || [])
        .filter(r => r && _isValidId(r.id) && (r.mode === "worldcup" || r.mode === "quiz" || r.mode === "balance"))
        .map(r => {
          const path = r.mode === "worldcup" ? `/w/${escapeXml(r.id)}` : r.mode === "balance" ? `/balance/${escapeXml(r.id)}` : `/q/${escapeXml(r.id)}`;
          const lastmod = _formatLastmod(r.updated_at);
          return _buildI18nUrl(path, lastmod, "weekly", "0.7");
        })
        .filter(Boolean)
        .join("");
      // 빈 응답도 valid한 형태 보장
      return `${I18N_URLSET_OPEN}${items || _buildI18nUrl("/", "", "daily", "1.0")}</urlset>`;
    });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.send(xml);
  } catch (e) {
    console.error("[sitemap-content]", e);
    res.status(500).type("text/plain").send("Internal");
  }
});

app.get("/sitemap-tier.xml", async (req, res) => {
  try {
    const xml = await _withSitemapCache("tier", async () => {
      // tier_templates엔 visibility 컬럼이 없음 (예전엔 이것 때문에 쿼리 실패 → 티어 0개). 공개 = is_public
      const { data: rows, error } = await _sitemapFetchAll(() => supabaseAdmin
        .from("tier_templates")
        .select("id, updated_at")
        .eq("is_hidden", false)
        .eq("is_public", true)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true }));
      if (error) { console.error("[sitemap-tier query]", error); }
      const items = (rows || [])
        .filter(r => r && _isValidId(r.id))
        .map(r => {
          const lastmod = _formatLastmod(r.updated_at);
          return _buildI18nUrl(`/t/${escapeXml(r.id)}`, lastmod, "weekly", "0.6");
        })
        .filter(Boolean)
        .join("");
      return `${I18N_URLSET_OPEN}${items || _buildI18nUrl("/", "", "daily", "1.0")}</urlset>`;
    });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.send(xml);
  } catch (e) {
    console.error("[sitemap-tier]", e);
    res.status(500).type("text/plain").send("Internal");
  }
});

// /sitemap-bingo.xml — 빙고 sitemap (Google·네이버 자동 색인용)
app.get("/sitemap-bingo.xml", async (req, res) => {
  try {
    const xml = await _withSitemapCache("bingo", async () => {
      const { data: rows, error } = await supabaseAdmin
        .from("bingos")
        .select("id, updated_at, visibility, status, is_hidden, deleted_at")
        .eq("is_hidden", false)
        .eq("status", "published")
        .eq("visibility", "public")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(50000);
      if (error) { console.error("[sitemap-bingo query]", error); }
      const items = (rows || [])
        .filter(r => r && _isValidId(r.id))
        .map(r => {
          const lastmod = _formatLastmod(r.updated_at);
          return _buildI18nUrl(`/b/${escapeXml(r.id)}`, lastmod, "weekly", "0.6");
        })
        .filter(Boolean)
        .join("");
      return `${I18N_URLSET_OPEN}${items || _buildI18nUrl("/", "", "daily", "1.0")}</urlset>`;
    });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.send(xml);
  } catch (e) {
    console.error("[sitemap-bingo]", e);
    res.status(500).type("text/plain").send("Internal");
  }
});

// /sitemap-ptest.xml — 심리테스트 sitemap
app.get("/sitemap-ptest.xml", async (req, res) => {
  try {
    const xml = await _withSitemapCache("ptest", async () => {
      const { data: rows, error } = await supabaseAdmin
        .from("personality_tests")
        .select("id, updated_at, visibility, status, is_hidden, deleted_at")
        .eq("is_hidden", false)
        .eq("status", "published")
        .eq("visibility", "public")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(50000);
      if (error) { console.error("[sitemap-ptest query]", error); }
      const items = (rows || [])
        .filter(r => r && _isValidId(r.id))
        .map(r => {
          const lastmod = _formatLastmod(r.updated_at);
          return _buildI18nUrl(`/p/${escapeXml(r.id)}`, lastmod, "weekly", "0.7");
        })
        .filter(Boolean)
        .join("");
      return `${I18N_URLSET_OPEN}${items || _buildI18nUrl("/", "", "daily", "1.0")}</urlset>`;
    });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.send(xml);
  } catch (e) {
    console.error("[sitemap-ptest]", e);
    res.status(500).type("text/plain").send("Internal");
  }
});

// =========================
// 커뮤니티 글 SSR — /cm/:id (검색엔진 색인용, 실제 화면은 community.html?id=)
// 삭제·숨김(is_deleted) 글은 즉시 410 Gone (캐시 없음 → 삭제하면 바로 검색 대상에서 빠짐)
// 너무 짧은 글은 noindex (얇은 콘텐츠로 사이트 전체 평가가 깎이는 것 방지)
// =========================
const COMMUNITY_CATEGORY_LABEL = { free: "자유", question: "질문", recommend: "추천", multi: "멀티구인" };
function _communityIndexable(p) {
  return (String(p.title || "").length + String(p.body || "").length) >= 30
    || (Array.isArray(p.image_urls) && p.image_urls.length > 0)
    || (p.comment_count || 0) > 0;
}

// 반환: null(없음) | "gone"(삭제·숨김) | html
async function buildCommunitySeoHtml(postId) {
  if (!_isValidId(postId)) return null;
  const { data: p } = await supabaseAdmin
    .from("community_posts")
    .select("id, user_id, guest_name, title, body, category, image_urls, like_count, comment_count, view_count, is_deleted, created_at")
    .eq("id", postId)
    .maybeSingle();
  if (!p) return null;
  if (p.is_deleted) return "gone";

  let author = p.guest_name ? `${p.guest_name} (비회원)` : "익명";
  if (p.user_id) {
    const { data: profile } = await supabaseAdmin.from("profiles").select("nickname").eq("id", p.user_id).maybeSingle();
    author = profile?.nickname || "회원";
  }
  const { data: comments } = await supabaseAdmin
    .from("community_comments")
    .select("body, created_at")
    .eq("post_id", p.id)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true })
    .limit(20);
  const shownComments = (comments || []).filter(c => c.body);

  const cat = COMMUNITY_CATEGORY_LABEL[p.category] || "";
  const body = String(p.body || "").trim();
  const flat = body.replace(/\s+/g, " ");
  let description = flat || `${p.title} — PlayDuo 커뮤니티 글`;
  if (description.length > 155) description = description.slice(0, 152) + "...";
  const images = Array.isArray(p.image_urls) ? p.image_urls.filter(u => /^https:\/\//.test(u)) : [];
  const ogImage = images[0] || DEFAULT_OG_IMAGE;
  const canonical = `${SITE_URL}/cm/${p.id}`;
  const viewUrl = `${SITE_URL}/community.html?id=${p.id}`;
  const title = `${cat ? `[${cat}] ` : ""}${p.title} — PlayDuo 커뮤니티`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "DiscussionForumPosting",
    "headline": p.title,
    "text": flat.slice(0, 1000),
    "url": canonical,
    "datePublished": p.created_at,
    "author": { "@type": "Person", "name": author },
    "commentCount": p.comment_count || 0,
    "interactionStatistic": [
      { "@type": "InteractionCounter", "interactionType": "https://schema.org/LikeAction", "userInteractionCount": p.like_count || 0 },
      { "@type": "InteractionCounter", "interactionType": "https://schema.org/ViewAction", "userInteractionCount": p.view_count || 0 },
    ],
    "comment": shownComments.slice(0, 10).map(c => ({ "@type": "Comment", "text": String(c.body).slice(0, 300), "datePublished": c.created_at })),
  };
  if (images.length) jsonLd.image = images;
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "DUO", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "커뮤니티", "item": `${SITE_URL}/community.html` },
      { "@type": "ListItem", "position": 3, "name": p.title, "item": canonical },
    ],
  };

  const dateStr = new Date(p.created_at).toISOString().slice(0, 10);
  const commentsHtml = shownComments.length
    ? `<div class="seo-section"><h2>댓글 ${p.comment_count || shownComments.length}개</h2><ul>${shownComments.map(c => `<li>${escHtml(c.body)}</li>`).join("")}</ul></div>`
    : "";
  const bodyHtml = `
    <nav class="seo-bc" aria-label="breadcrumb">
      <a href="${SITE_URL}">DUO</a> · <a href="${SITE_URL}/community.html">커뮤니티</a>${cat ? ` · <a href="${SITE_URL}/community.html?cat=${escHtml(p.category)}">${escHtml(cat)}</a>` : ""}
    </nav>
    <h1 class="seo-title">${escHtml(p.title)}</h1>
    <div class="seo-meta">
      ${cat ? `<span class="seo-chip">${escHtml(cat)}</span>` : ""}
      <span class="seo-chip">👤 ${escHtml(author)}</span>
      <span class="seo-chip">${dateStr}</span>
      <span class="seo-chip">👍 ${p.like_count || 0}</span>
      <span class="seo-chip">조회 ${p.view_count || 0}</span>
    </div>
    ${body ? `<div class="seo-desc" style="white-space:pre-line">${escHtml(body)}</div>` : ""}
    ${images.map(u => `<img class="seo-thumb" src="${escHtml(u)}" alt="${escHtml(p.title)}" loading="lazy" />`).join("")}
    ${commentsHtml}
  `;

  return generateSeoHtml({
    title, description, image: ogImage, canonical, jsonLd, breadcrumb, bodyHtml,
    playUrl: viewUrl, playLabel: "💬 커뮤니티에서 보기 · 댓글 달기",
    robots: _communityIndexable(p) ? "index,follow,max-image-preview:large" : "noindex,follow",
  });
}

app.get("/cm/:id", async (req, res) => {
  try {
    const html = await buildCommunitySeoHtml(req.params.id);
    // 캐시 없음: 삭제·수정이 검색엔진/사용자에게 즉시 반영
    res.setHeader("Cache-Control", "no-store");
    if (!html || html === "gone") {
      return res.status(html === "gone" ? 410 : 404)
        .set("X-Robots-Tag", "noindex")
        .type("html")
        .send(generateOgHtml({
          title: "삭제된 글입니다 — PlayDuo 커뮤니티",
          description: "삭제되었거나 숨겨진 글입니다.",
          image: DEFAULT_OG_IMAGE, url: `${SITE_URL}/community.html`, redirectUrl: `${SITE_URL}/community.html`,
        }));
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (e) {
    console.error("[GET /cm/:id]", e);
    res.status(500).send("Internal");
  }
});

// /sitemap-community.xml — 커뮤니티 글 (삭제·숨김·너무 짧은 글 제외). 캐시 없음 → 새 글 즉시 포함, 삭제 즉시 제외
app.get("/sitemap-community.xml", async (req, res) => {
  try {
    const { data: rows, error } = await _sitemapFetchAll(() => supabaseAdmin
      .from("community_posts")
      .select("id, title, body, image_urls, comment_count, created_at")
      .eq("is_deleted", false)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true }));
    if (error) { console.error("[sitemap-community query]", error); }
    const items = (rows || [])
      .filter(r => r && _isValidId(r.id) && _communityIndexable(r))
      .map(r => `<url><loc>${SITE_URL}/cm/${escapeXml(r.id)}</loc><lastmod>${_formatLastmod(r.created_at)}</lastmod><changefreq>weekly</changefreq><priority>0.5</priority></url>`)
      .join("");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/community</loc><changefreq>hourly</changefreq><priority>0.7</priority></url>${items}</urlset>`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(xml);
  } catch (e) {
    console.error("[sitemap-community]", e);
    res.status(500).type("text/plain").send("Internal");
  }
});

// sitemap 캐시 즉시 무효화 (개발/admin용, 토큰 옵션)
app.get("/sitemap-bust", (req, res) => {
  SITEMAP_CACHE.clear();
  res.json({ ok: true, cleared: true });
});

// /sitemap-index.xml — 모든 sitemap을 묶는 index
app.get("/sitemap-index.xml", async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${SITE_URL}/sitemap.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_URL}/sitemap-content.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_URL}/sitemap-tier.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_URL}/sitemap-bingo.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_URL}/sitemap-ptest.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE_URL}/sitemap-community.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>
</sitemapindex>`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
  res.send(xml);
});

// =========================
// OG 이미지 프록시 (선택적: Storage 권한 문제 해결용)
// GET /og/image/:id → 이미지 프록시/리다이렉트
// =========================
app.get("/og/image/:id", async (req, res) => {
  try {
    const contentId = req.params.id;

    const { data: content } = await supabaseAdmin
      .from("contents")
      .select("thumbnail_url")
      .eq("id", contentId)
      .single();

    let imageUrl = content?.thumbnail_url || DEFAULT_OG_IMAGE;

    // Storage 경로면 publicUrl 생성
    if (imageUrl && !imageUrl.startsWith("http")) {
      imageUrl = `${process.env.SUPABASE_URL}/storage/v1/object/public/thumbnails/${imageUrl}`;
    }

    // 리다이렉트 (캐시 허용)
    res.setHeader("Cache-Control", "public, max-age=86400"); // 24시간 캐시
    return res.redirect(302, imageUrl);

  } catch (err) {
    console.error("GET /og/image/:id error:", err);
    return res.redirect(302, DEFAULT_OG_IMAGE);
  }
});

// =========================
// 외부 영상 썸네일 프록시 (CHZZK / SOOP)
// =========================

const _ogThumbCache = new Map(); // url → { thumb: string|null, ts: number }
const OG_THUMB_TTL = 3600_000;   // 1시간

const _BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.5",
};

// 소셜 미디어 봇 UA — CSR 사이트(CHZZK 등)가 og:image 포함 SSR HTML을 반환하도록 유도
const _BOT_UA_LIST = [
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Twitterbot/1.0",
  "kakaotalk-scrap/1.0 (+https://devtalk.kakao.com/)",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
];

/** CHZZK 클립 ID 추출 */
function _extractChzzkClipId(url) {
  const m = url.match(/chzzk\.naver\.com\/(?:embed\/)?clips?\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

/** HTML에서 og:image 추출 */
function _extractOgImage(html) {
  const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
         || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  return m ? m[1] : null;
}

/** HTML에서 모든 이미지 URL 후보 추출 (CHZZK 전용) */
function _extractAllImageCandidates(html) {
  const candidates = [];
  // og:image
  const og = _extractOgImage(html);
  if (og) candidates.push({ src: og, tag: "og:image" });
  // twitter:image
  const tw = html.match(/<meta[^>]+(?:name|property)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)
           || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']twitter:image["']/i);
  if (tw) candidates.push({ src: tw[1], tag: "twitter:image" });
  // thumbnailImageUrl in JSON
  const tjson = html.match(/"thumbnailImageUrl"\s*:\s*"(https?:[^"]+)"/);
  if (tjson) candidates.push({ src: tjson[1], tag: "json:thumbnailImageUrl" });
  // clipThumbnailImageUrl
  const ctjson = html.match(/"clipThumbnailImageUrl"\s*:\s*"(https?:[^"]+)"/);
  if (ctjson) candidates.push({ src: ctjson[1], tag: "json:clipThumbnailImageUrl" });
  // poster in JSON
  const poster = html.match(/"poster"\s*:\s*"(https?:[^"]+)"/);
  if (poster) candidates.push({ src: poster[1], tag: "json:poster" });
  // Naver CDN (pstatic.net) image URLs
  const cdnRe = /https?:\/\/[a-z0-9-]+\.pstatic\.net\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/gi;
  let cdnMatch;
  while ((cdnMatch = cdnRe.exec(html)) !== null) {
    candidates.push({ src: cdnMatch[0], tag: "cdn:pstatic" });
  }
  // nng-phinf (CHZZK-specific CDN)
  const nngRe = /https?:\/\/nng-phinf\.pstatic\.net\/[^"'\s<>]+/gi;
  let nngMatch;
  while ((nngMatch = nngRe.exec(html)) !== null) {
    if (!candidates.some(c => c.src === nngMatch[0])) {
      candidates.push({ src: nngMatch[0], tag: "cdn:nng-phinf" });
    }
  }
  return candidates;
}

/**
 * CHZZK 썸네일 가져오기 — 봇 UA 전략
 *
 * 핵심 원인: CHZZK는 CSR(Client-Side Rendering) SPA이므로
 * 일반 브라우저 UA로 요청 시 빈 HTML 셸(~1800bytes, favicon만 포함)을 반환.
 * 하지만 소셜 미디어 봇(카카오톡/트위터/페이스북) UA로 요청하면
 * og:image가 포함된 SSR 프리렌더 HTML을 반환함.
 *
 * 전략 순서:
 * 1. 봇 UA로 clips 페이지 (og:image SSR 유도) ← 핵심 전략
 * 2. 봇 UA로 embed 페이지
 * 3. CHZZK API (v1, v2)
 * 4. 일반 UA fallback (거의 실패하지만 보험)
 */
async function _fetchChzzkThumb(clipId) {
  const clipsUrl = `https://chzzk.naver.com/clips/${clipId}`;
  const embedUrl = `https://chzzk.naver.com/embed/clip/${clipId}`;

  // ── 전략 1: 봇 UA로 clips 페이지 요청 (핵심) ──
  for (const botUA of _BOT_UA_LIST) {
    try {
      const botName = botUA.split("/")[0];
      console.log(`[og-thumb] CHZZK strategy 1: clips + bot UA (${botName})`);
      const resp = await fetch(clipsUrl, {
        headers: {
          "User-Agent": botUA,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.5",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      console.log(`[og-thumb] CHZZK clips+${botName}: status=${resp.status}`);
      if (resp.ok) {
        const html = await resp.text();
        console.log(`[og-thumb] CHZZK clips+${botName}: HTML length=${html.length}`);
        const candidates = _extractAllImageCandidates(html);
        // favicon 필터: favicon.png/ico 등은 제외
        const real = candidates.filter(c =>
          !c.src.includes("favicon") && !c.src.endsWith(".ico")
        );
        if (real.length) {
          console.log(`[og-thumb] CHZZK clips+${botName} HIT:`, real.map(c => `${c.tag}=${c.src.slice(0, 80)}`).join(" | "));
          return real[0].src;
        }
        // 디버그: HTML이 충분히 긴데 이미지가 없으면 head 스니펫 출력
        if (html.length > 2000 && !real.length) {
          const headSnippet = html.match(/<head[^>]*>([\s\S]{0,800})/i);
          console.log(`[og-thumb] CHZZK clips+${botName}: long HTML but no real candidates. head:`, headSnippet?.[1]?.slice(0, 400) || "(no head)");
        }
      }
    } catch (e) { console.log(`[og-thumb] CHZZK clips+bot error:`, e.message); }
  }

  // ── 전략 2: 봇 UA로 embed 페이지 ──
  for (const botUA of _BOT_UA_LIST.slice(0, 2)) { // Facebook, Twitter만 시도
    try {
      const botName = botUA.split("/")[0];
      console.log(`[og-thumb] CHZZK strategy 2: embed + bot UA (${botName})`);
      const resp = await fetch(embedUrl, {
        headers: {
          "User-Agent": botUA,
          "Accept": "text/html,*/*;q=0.8",
          "Accept-Language": "ko-KR,ko;q=0.9",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const html = await resp.text();
        console.log(`[og-thumb] CHZZK embed+${botName}: HTML length=${html.length}`);
        const candidates = _extractAllImageCandidates(html);
        const real = candidates.filter(c => !c.src.includes("favicon") && !c.src.endsWith(".ico"));
        if (real.length) {
          console.log(`[og-thumb] CHZZK embed+${botName} HIT:`, real[0].src.slice(0, 80));
          return real[0].src;
        }
      }
    } catch (e) { console.log(`[og-thumb] CHZZK embed+bot error:`, e.message); }
  }

  // ── 전략 3: CHZZK API (v1, v2) ──
  for (const ver of ["v1", "v2"]) {
    try {
      const apiUrl = `https://api.chzzk.naver.com/service/${ver}/clips/${clipId}`;
      console.log(`[og-thumb] CHZZK strategy 3: API ${ver}`);
      const resp = await fetch(apiUrl, {
        headers: {
          "User-Agent": _BROWSER_HEADERS["User-Agent"],
          "Accept": "application/json",
          "Accept-Language": "ko-KR,ko;q=0.9",
          "Referer": "https://chzzk.naver.com/",
          "Origin": "https://chzzk.naver.com",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(5000),
      });
      console.log(`[og-thumb] CHZZK API ${ver}: status=${resp.status}`);
      if (resp.ok) {
        const data = await resp.json();
        const c = data?.content || data?.data || data;
        const thumb = c?.thumbnailImageUrl || c?.clipThumbnailImageUrl
                   || c?.thumbnail || c?.posterImageUrl || c?.thumbnailUrl;
        if (thumb) { console.log(`[og-thumb] CHZZK API ${ver} HIT:`, thumb.slice(0, 80)); return thumb; }
        else { console.log(`[og-thumb] CHZZK API ${ver} keys:`, Object.keys(c || {}).slice(0, 20).join(",")); }
      }
    } catch (e) { console.log(`[og-thumb] CHZZK API ${ver} error:`, e.message); }
  }

  // ── 전략 4: 일반 브라우저 UA (보험) ──
  try {
    console.log("[og-thumb] CHZZK strategy 4: browser UA fallback");
    const resp = await fetch(clipsUrl, {
      headers: { ..._BROWSER_HEADERS, "Referer": "https://chzzk.naver.com/" },
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const html = await resp.text();
      const candidates = _extractAllImageCandidates(html);
      const real = candidates.filter(c => !c.src.includes("favicon") && !c.src.endsWith(".ico"));
      if (real.length) {
        console.log("[og-thumb] CHZZK browser UA HIT:", real[0].src.slice(0, 80));
        return real[0].src;
      }
    }
  } catch (e) { console.log("[og-thumb] CHZZK browser fallback error:", e.message); }

  console.log("[og-thumb] CHZZK all strategies failed for clip:", clipId);
  return null;
}

app.get("/api/og-thumb", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "url required" });

  // 보안: 허용 도메인 (CHZZK / SOOP / 네이버 비디오)
  const ALLOWED = /^https?:\/\/(chzzk\.naver\.com|vod\.sooplive\.(?:co\.kr|com)|serviceapi\.nmv\.naver\.com|nmv\.naver\.com)\//i;
  if (!ALLOWED.test(url)) return res.status(403).json({ error: "domain not allowed" });

  // 캐시 확인 (nocache=1로 우회 가능)
  if (req.query.nocache !== "1") {
    const cached = _ogThumbCache.get(url);
    if (cached && Date.now() - cached.ts < OG_THUMB_TTL) {
      if (cached.thumb) {
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.redirect(302, cached.thumb);
      }
      return res.status(404).json({ error: "no thumbnail (cached)" });
    }
  }

  try {
    let thumb = null;

    // ── CHZZK ──
    const chzzkId = _extractChzzkClipId(url);
    if (chzzkId) {
      thumb = await _fetchChzzkThumb(chzzkId);
    } else {
      // ── 네이버 비디오 / SOOP: og:image 추출 (서버 렌더 HTML, 봇 UA 불필요) ──
      try {
        const resp = await fetch(url, { headers: _BROWSER_HEADERS, redirect: "follow", signal: AbortSignal.timeout(5000) });
        thumb = _extractOgImage(await resp.text());
      } catch {}
    }

    _ogThumbCache.set(url, { thumb, ts: Date.now() });
    // 최대 2000개까지만 기억 (예전엔 지우지 않아 서버를 다시 켤 때까지 계속 쌓임) — 오래된 것부터 정리
    if (_ogThumbCache.size > 2000) { const now = Date.now(); for (const [k, v] of _ogThumbCache) { if (_ogThumbCache.size <= 1800) break; if (now - v.ts > OG_THUMB_TTL || _ogThumbCache.size > 2000) _ogThumbCache.delete(k); } }

    if (thumb) {
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.redirect(302, thumb);
    }
    return res.status(404).json({ error: "no thumbnail" });
  } catch (err) {
    console.error("[og-thumb] fetch error:", url, err.message);
    return res.status(502).json({ error: "fetch failed" });
  }
});

// =============================================
// GET /api/youtube-playlist — 유튜브 재생목록 → 영상 목록 (제작기 일괄 추가용)
// 키는 서버 환경변수(YOUTUBE_API_KEY)에만 보관 — 프론트에 절대 노출 X.
// 비용: playlistItems = 50개당 1유닛 (하루 무료 10,000유닛). 초과 시 차단(과금 없음).
// =============================================
app.get("/api/youtube-playlist", requireAuth, async (req, res) => {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: "YOUTUBE_API_KEY_NOT_SET" });

  // 재생목록 ID 추출 (list= 파라미터가 있는 URL 또는 raw ID)
  const raw = String(req.query.list || req.query.url || "").trim();
  let plid = raw;
  const m = raw.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (m) plid = m[1];
  if (!/^[A-Za-z0-9_-]{10,}$/.test(plid)) {
    return res.status(400).json({ ok: false, error: "INVALID_PLAYLIST" });
  }

  // [2026-06-13] 범위 가져오기: start~end (재생목록 위치 1-based). 미지정 시 1~1000(기존 동작).
  //  - YouTube API는 offset 직접 지정 불가(커서식) → 앞 페이지를 훑어 건너뛰고 범위만 수집.
  //  - 위치(pos)는 비공개/삭제 포함 raw 기준(사용자가 보는 재생목록 번호와 일치).
  //  - 1회 최대 1500개 위치 + 안전 상한 3000위치(60페이지). 더 뒤는 start를 올려 나눠 받기.
  const MAX_POS = 3000;
  const MAX_SPAN = 1500;
  let startPos = parseInt(req.query.start, 10);
  let endPos = parseInt(req.query.end, 10);
  if (!Number.isFinite(startPos) || startPos < 1) startPos = 1;
  if (!Number.isFinite(endPos) || endPos < startPos) endPos = startPos + 999; // 기본 1000개
  endPos = Math.min(endPos, startPos + MAX_SPAN - 1, MAX_POS);
  const maxLoops = Math.ceil(endPos / 50) + 2;

  try {
    const items = [];
    let pageToken = "";
    let loops = 0;
    let pos = 0;           // raw 위치 카운터 (비공개/삭제 포함)
    let reachedEnd = false;
    do {
      loops++;
      const u = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
      u.searchParams.set("part", "snippet");
      u.searchParams.set("maxResults", "50");
      u.searchParams.set("playlistId", plid);
      u.searchParams.set("key", apiKey);
      if (pageToken) u.searchParams.set("pageToken", pageToken);

      const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const reason = j?.error?.errors?.[0]?.reason || j?.error?.message || "YT_API_ERROR";
        return res.status(502).json({ ok: false, error: reason });
      }
      for (const it of (j.items || [])) {
        pos++;
        if (pos < startPos) continue;     // 범위 앞: 건너뜀
        if (pos > endPos) { reachedEnd = true; break; } // 범위 끝 도달
        const vid = it?.snippet?.resourceId?.videoId;
        const title = it?.snippet?.title || "";
        // 비공개/삭제 영상은 제외 (제목이 고정 문자열로 옴)
        if (vid && title !== "Private video" && title !== "Deleted video") {
          // ★ 이모지(서로게이트 쌍)가 80번째에서 잘리면 반쪽 서로게이트가 남아
          //   프론트 저장 시 22P02(invalid json)로 후보 저장이 통째로 실패한다.
          //   코드포인트 단위([...str])로 잘라 쌍이 쪼개지지 않게 한다.
          items.push({ id: vid, title: [...title].slice(0, 80).join("") });
        }
      }
      if (reachedEnd) break;
      pageToken = j.nextPageToken || "";
    } while (pageToken && loops < maxLoops);

    return res.json({ ok: true, count: items.length, items, start: startPos, end: endPos, scanned: pos });
  } catch (err) {
    console.error("[youtube-playlist] error:", err.message);
    return res.status(502).json({ ok: false, error: "FETCH_FAILED" });
  }
});

// =============================================
// POST /api/youtube-videos — 영상 ID 목록 → 제목·조회수 (퀴즈 "조회수 대결" 제작용)
// body: { ids: ["11자리ID", ...] } 최대 1000개. videos.list 50개당 1유닛.
// 비공개/삭제 영상은 응답에서 빠짐 → missing 으로 돌려줌.
// =============================================
// 한 사람이 하루 무료 할당량(재생목록 추가와 공유)을 다 쓰지 못하게: 10분에 20번
const _ytVideosHits = new Map();
app.post("/api/youtube-videos", requireAuth, async (req, res) => {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: "YOUTUBE_API_KEY_NOT_SET" });

  const now = Date.now();
  const hits = (_ytVideosHits.get(req.user.id) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (hits.length >= 20) return res.status(429).json({ ok: false, error: "RATE_LIMITED" });
  hits.push(now);
  _ytVideosHits.set(req.user.id, hits);
  if (_ytVideosHits.size > 5000) { for (const [k, v] of _ytVideosHits) if (!v.length || now - v[v.length - 1] > 10 * 60 * 1000) _ytVideosHits.delete(k); }

  // IP 밴은 전역 미들웨어가 이미 403. 여기선 계정 차단(bans)도 막음.
  try {
    const { data: banRows } = await supabaseAdmin
      .from("bans")
      .select("id")
      .eq("user_id", req.user.id)
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      .limit(1);
    if (banRows && banRows.length > 0) return res.status(403).json({ ok: false, error: "USER_BANNED" });
  } catch (e) {
    console.error("[youtube-videos] ban check error:", e.message);
  }

  const raw = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const ids = [...new Set(raw.map((s) => String(s || "").trim()).filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s)))];
  if (ids.length === 0) return res.status(400).json({ ok: false, error: "NO_IDS" });
  if (ids.length > 1000) return res.status(400).json({ ok: false, error: "TOO_MANY_IDS" });

  try {
    const found = new Map();
    for (let i = 0; i < ids.length; i += 50) {
      const u = new URL("https://www.googleapis.com/youtube/v3/videos");
      u.searchParams.set("part", "snippet,statistics");
      u.searchParams.set("id", ids.slice(i, i + 50).join(","));
      u.searchParams.set("maxResults", "50");
      u.searchParams.set("key", apiKey);
      const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const reason = j?.error?.errors?.[0]?.reason || j?.error?.message || "YT_API_ERROR";
        return res.status(502).json({ ok: false, error: reason });
      }
      for (const it of (j.items || [])) {
        const vc = it?.statistics?.viewCount;
        found.set(it.id, {
          id: it.id,
          // 이모지 반쪽 방지: 코드포인트 단위로 자르기 (playlist와 동일)
          title: [...(it?.snippet?.title || "")].slice(0, 80).join(""),
          channel: [...(it?.snippet?.channelTitle || "")].slice(0, 40).join(""),
          // 조회수 비공개 영상은 null
          views: vc != null ? Number(vc) : null,
        });
      }
    }
    const items = ids.filter((id) => found.has(id)).map((id) => found.get(id));
    const missing = ids.filter((id) => !found.has(id));
    return res.json({ ok: true, count: items.length, items, missing, fetched_at: new Date().toISOString() });
  } catch (err) {
    console.error("[youtube-videos] error:", err.message);
    return res.status(502).json({ ok: false, error: "FETCH_FAILED" });
  }
});

// =============================================
// POST /api/proxy-image — 외부 이미지 URL → Supabase Storage 복사 저장
// 핫링크 차단(namu.wiki 등) 방지: 서버에서 fetch → Storage upload → publicUrl 반환
// =============================================
// 외부 이미지 복사 시 압축 — scripts/compress-existing-media.js 백필과 같은 규칙
//  300KB 이하·움짤(GIF/움직이는 WebP·APNG)은 그대로, 투명 이미지는 리사이즈 필요할 때만(PNG 유지),
//  불투명은 긴 변 1280 + JPEG 85 (리사이즈 없으면 20% 이상 줄 때만). 실패하면 null → 원본 저장.
let _sharpMod = null;
async function _compressProxyImage(buf) {
  try {
    if (buf.length <= 300 * 1024) return null;
    if (!_sharpMod) _sharpMod = (await import("sharp")).default;
    const sharp = _sharpMod;
    const meta = await sharp(buf).metadata();
    if (meta.format === "gif" || (meta.pages || 1) > 1) return null;
    let hasAlpha = false;
    if (meta.hasAlpha) {
      try { const st = await sharp(buf).stats(); hasAlpha = !!st.channels[3] && st.channels[3].min < 250; }
      catch { hasAlpha = true; }
    }
    const needsResize = meta.width > 1280 || meta.height > 1280;
    if (!needsResize && hasAlpha) return null;
    let pipe = sharp(buf);
    if (needsResize) pipe = pipe.resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true });
    let out, ext, contentType;
    if (hasAlpha) { out = await pipe.png().toBuffer(); ext = "png"; contentType = "image/png"; }
    else {
      if (meta.hasAlpha) pipe = pipe.flatten({ background: "#ffffff" });
      out = await pipe.jpeg({ quality: 85 }).toBuffer(); ext = "jpg"; contentType = "image/jpeg";
    }
    if (out.length >= buf.length) return null;
    if (!needsResize && out.length > buf.length * 0.8) return null;
    return { buffer: out, ext, contentType };
  } catch (e) {
    console.warn("[proxy-image] 압축 건너뜀:", e.message);
    return null;
  }
}

app.post("/api/proxy-image", proxyImageLimiter, requireAuth, async (req, res) => {
  const MAX_SIZE = 10 * 1024 * 1024; // 10MB
  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

  try {
    const { url, bucket, folder } = req.body;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ ok: false, error: "url 필수" });
    }

    // 이미 Supabase URL이면 그대로 반환 (중복 저장 방지)
    if (url.includes("supabase.co/storage/")) {
      return res.json({ ok: true, publicUrl: url });
    }

    // http(s)만 허용
    if (!/^https?:\/\//i.test(url)) {
      return res.status(400).json({ ok: false, error: "http(s) URL만 허용" });
    }

    // 외부 이미지 fetch (타임아웃 10초)
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let resp;
    try {
      resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
          "Referer": new URL(url).origin + "/",
        },
        redirect: "follow",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!resp.ok) {
      return res.status(502).json({ ok: false, error: `외부 서버 ${resp.status}`, url });
    }

    // Content-Type 확인
    const contentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.includes(contentType)) {
      // Content-Type이 부정확한 경우 확장자로 추정
      const extMatch = url.match(/\.(jpe?g|png|gif|webp)(\?|#|$)/i);
      if (!extMatch) {
        return res.status(400).json({ ok: false, error: `허용되지 않는 타입: ${contentType}` });
      }
    }

    // 바이너리 읽기 + 크기 제한
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength > MAX_SIZE) {
      return res.status(413).json({ ok: false, error: "10MB 초과" });
    }
    if (arrayBuf.byteLength === 0) {
      return res.status(502).json({ ok: false, error: "빈 응답" });
    }

    let buffer = Buffer.from(arrayBuf);

    // 확장자 결정
    const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" };
    let ext = MIME_EXT[contentType];
    if (!ext) {
      const extMatch = url.match(/\.(jpe?g|png|gif|webp)(\?|#|$)/i);
      ext = extMatch ? extMatch[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
    }
    let uploadType = contentType.startsWith("image/") ? contentType : `image/${ext}`;

    // 압축 (줄어들 때만 교체)
    const _cmp = await _compressProxyImage(buffer);
    if (_cmp) {
      console.log(`[proxy-image] 압축 ${Math.round(buffer.length / 1024)}KB → ${Math.round(_cmp.buffer.length / 1024)}KB`);
      buffer = _cmp.buffer; ext = _cmp.ext; uploadType = _cmp.contentType;
    }

    // Storage 경로 생성
    const userId = req.user.sub || req.user.id || "anon";
    const targetBucket = bucket === "thumbnails" ? "thumbnails" : "ugc-media";
    const targetFolder = folder ? String(folder).replace(/[^a-zA-Z0-9_\-\/]/g, "") : "proxy";
    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const storagePath = `${targetFolder}/${userId}/${fileName}`;

    // Supabase Storage 업로드
    const { error: upErr } = await supabaseAdmin.storage
      .from(targetBucket)
      .upload(storagePath, buffer, {
        contentType: uploadType,
        cacheControl: "public, max-age=31536000",
        upsert: false,
      });

    if (upErr) {
      console.error("[proxy-image] upload error:", upErr.message);
      return res.status(500).json({ ok: false, error: "Storage 업로드 실패", detail: upErr.message });
    }

    // Public URL 반환
    const { data: urlData } = supabaseAdmin.storage.from(targetBucket).getPublicUrl(storagePath);
    const publicUrl = urlData?.publicUrl || null;

    if (!publicUrl) {
      return res.status(500).json({ ok: false, error: "publicUrl 생성 실패" });
    }

    console.log(`[proxy-image] OK: ${url.slice(0, 80)}... → ${publicUrl.slice(-60)}`);
    return res.json({ ok: true, publicUrl });

  } catch (err) {
    if (err.name === "AbortError") {
      return res.status(504).json({ ok: false, error: "외부 서버 타임아웃 (10초)" });
    }
    console.error("[proxy-image] error:", err.message);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// POST /api/storage-cleanup
// 콘텐츠 수정/삭제 시 더 이상 참조되지 않는 이전 이미지 파일을 Storage에서 정리.
// - body: { urls: string[] } (삭제 대상 public URL)
// - JWT 검증 + path에 user_id 포함 검증 (RLS-equivalent)
// - service_role로 storage.remove
app.post("/api/storage-cleanup", requireAuth, async (req, res) => {
  try {
    const { urls } = req.body || {};
    if (!Array.isArray(urls)) {
      return res.status(400).json({ ok: false, error: "urls 배열 필수" });
    }
    if (urls.length === 0) {
      return res.json({ ok: true, deleted: 0, skipped: 0 });
    }
    if (urls.length > 500) {
      return res.status(400).json({ ok: false, error: "한 번에 500개 초과 불가" });
    }

    const userId = req.user.sub || req.user.id || null;
    if (!userId) return res.status(401).json({ ok: false, error: "user_id 없음" });

    // 추출 정규식: .../storage/v1/object/public/{bucket}/{path}
    const STORAGE_RE = /\/storage\/v1\/object\/public\/([^\/]+)\/([^?#]+)/;
    const bucketPaths = {}; // { bucket: Set<path> }
    let skipped = 0;

    // 1차 필터: 형식 + 소유권(user_id 경로) 통과한 삭제 후보 수집.
    //   url = 쿼리/프래그먼트 제거한 정규 public URL (DB 저장 형태와 일치 → 참조 검사용)
    const candidates = []; // { bucket, path, url }
    const candUrls = new Set();
    for (const raw of urls) {
      if (typeof raw !== "string" || !raw) { skipped++; continue; }
      if (!raw.includes(".supabase.co/storage/")) { skipped++; continue; }
      const m = raw.match(STORAGE_RE);
      if (!m) { skipped++; continue; }
      const bucket = m[1];
      const path = decodeURIComponent(m[2]);
      // 권한: path에 user_id가 포함되어야 함 (RLS path 규칙 준수)
      if (!path.includes(userId)) {
        skipped++;
        continue;
      }
      const url = raw.split("#")[0].split("?")[0];
      candidates.push({ bucket, path, url });
      candUrls.add(url);
    }

    // 2차 가드(핵심): DB 어딘가(월드컵 후보 / 티어 카드 / 원본·다른 퀴즈 문제 /
    //   썸네일 등)에서 아직 참조 중인 파일은 "절대" 삭제하지 않는다.
    //   → 템플릿/복제본(실루엣·주관식·월드컵→티어 등 10종)이 원본과 공유하는
    //     파일을 사진 교체 시 함께 지워버리던 데이터 유실 사고를 원천 차단.
    let protectedCount = 0;
    const referenced = new Set();
    if (candUrls.size > 0) {
      try {
        const { data: refRows, error: refErr } = await supabaseAdmin
          .rpc("filter_referenced_media_urls", { p_urls: Array.from(candUrls) });
        if (refErr) {
          // 가드 조회 실패 = 안전 우선: 어떤 것도 삭제하지 않고 중단 (스토리지 누수 < 데이터 유실)
          console.error("[storage-cleanup] reference guard failed → abort delete:", refErr.message);
          return res.json({ ok: true, deleted: 0, failed: 0, skipped, protected: candidates.length, guard: "error_safe_abort" });
        }
        (refRows || []).forEach(r => { if (r && r.url) referenced.add(r.url); });
      } catch (e) {
        console.error("[storage-cleanup] reference guard exception → abort delete:", e.message);
        return res.json({ ok: true, deleted: 0, failed: 0, skipped, protected: candidates.length, guard: "exception_safe_abort" });
      }
    }

    for (const c of candidates) {
      if (referenced.has(c.url)) { protectedCount++; continue; } // 아직 쓰는 중 → 보존
      if (!bucketPaths[c.bucket]) bucketPaths[c.bucket] = new Set();
      bucketPaths[c.bucket].add(c.path);
    }

    let deleted = 0;
    let failed = 0;
    for (const [bucket, pathSet] of Object.entries(bucketPaths)) {
      const paths = Array.from(pathSet);
      try {
        const { data, error } = await supabaseAdmin.storage.from(bucket).remove(paths);
        if (error) {
          console.warn(`[storage-cleanup] bucket=${bucket} err:`, error.message);
          failed += paths.length;
        } else {
          deleted += (data || []).length;
        }
      } catch (e) {
        console.warn(`[storage-cleanup] bucket=${bucket} ex:`, e.message);
        failed += paths.length;
      }
    }

    console.log(`[storage-cleanup] user=${userId.slice(0, 8)} deleted=${deleted} failed=${failed} skipped=${skipped} protected=${protectedCount}`);
    return res.json({ ok: true, deleted, failed, skipped, protected: protectedCount });
  } catch (err) {
    console.error("[storage-cleanup] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /api/og-thumb/debug — CHZZK 썸네일 디버그 (배포 후 확인용)
app.get("/api/og-thumb/debug", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "url required" });

  const ALLOWED = /^https?:\/\/(chzzk\.naver\.com|vod\.sooplive\.(?:co\.kr|com)|serviceapi\.nmv\.naver\.com|nmv\.naver\.com)\//i;
  if (!ALLOWED.test(url)) return res.status(403).json({ error: "domain not allowed" });

  const chzzkId = _extractChzzkClipId(url);
  const results = { url, chzzkId, strategies: [] };

  if (chzzkId) {
    const clipsUrl = `https://chzzk.naver.com/clips/${chzzkId}`;
    const embedUrl = `https://chzzk.naver.com/embed/clip/${chzzkId}`;

    // ── 봇 UA로 clips 페이지 (핵심 전략) ──
    for (const botUA of _BOT_UA_LIST) {
      const botName = botUA.split("/")[0];
      try {
        const resp = await fetch(clipsUrl, {
          headers: { "User-Agent": botUA, "Accept": "text/html,*/*;q=0.8", "Accept-Language": "ko-KR,ko;q=0.9" },
          redirect: "follow",
          signal: AbortSignal.timeout(8000),
        });
        const html = resp.ok ? await resp.text() : "";
        const candidates = resp.ok ? _extractAllImageCandidates(html) : [];
        const real = candidates.filter(c => !c.src.includes("favicon") && !c.src.endsWith(".ico"));
        results.strategies.push({
          name: `clips_bot_${botName}`,
          status: resp.status,
          htmlLength: html.length,
          allCandidates: candidates.map(c => ({ tag: c.tag, src: c.src.slice(0, 150) })),
          realCandidates: real.map(c => ({ tag: c.tag, src: c.src.slice(0, 150) })),
          headSnippet: html.length < 3000 ? html.match(/<head[^>]*>([\s\S]{0,600})/i)?.[1]?.slice(0, 400) || "" : "(large HTML, skipped)",
        });
      } catch (e) { results.strategies.push({ name: `clips_bot_${botName}`, error: e.message }); }
    }

    // ── 일반 브라우저 UA (비교용) ──
    try {
      const resp = await fetch(clipsUrl, {
        headers: { ..._BROWSER_HEADERS, "Referer": "https://chzzk.naver.com/" },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      const html = resp.ok ? await resp.text() : "";
      const candidates = resp.ok ? _extractAllImageCandidates(html) : [];
      results.strategies.push({
        name: "clips_browser_ua",
        status: resp.status,
        htmlLength: html.length,
        candidates: candidates.map(c => ({ tag: c.tag, src: c.src.slice(0, 150) })),
      });
    } catch (e) { results.strategies.push({ name: "clips_browser_ua", error: e.message }); }

    // ── API v1, v2 ──
    for (const ver of ["v1", "v2"]) {
      try {
        const resp = await fetch(`https://api.chzzk.naver.com/service/${ver}/clips/${chzzkId}`, {
          headers: {
            "User-Agent": _BROWSER_HEADERS["User-Agent"],
            "Accept": "application/json",
            "Referer": "https://chzzk.naver.com/",
            "Origin": "https://chzzk.naver.com",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(5000),
        });
        let body = null;
        if (resp.ok) {
          const data = await resp.json();
          const c = data?.content || data?.data || data;
          body = {
            keys: Object.keys(c || {}),
            thumbnailImageUrl: c?.thumbnailImageUrl || null,
            clipThumbnailImageUrl: c?.clipThumbnailImageUrl || null,
            thumbnail: c?.thumbnail || null,
            posterImageUrl: c?.posterImageUrl || null,
            thumbnailUrl: c?.thumbnailUrl || null,
          };
        }
        results.strategies.push({ name: `api_${ver}`, status: resp.status, body });
      } catch (e) { results.strategies.push({ name: `api_${ver}`, error: e.message }); }
    }
  } else {
    // SOOP
    try {
      const resp = await fetch(url, { headers: _BROWSER_HEADERS, redirect: "follow", signal: AbortSignal.timeout(5000) });
      const html = resp.ok ? await resp.text() : "";
      results.strategies.push({
        name: "soop_og",
        status: resp.status,
        htmlLength: html.length,
        ogImage: resp.ok ? _extractOgImage(html) : null,
      });
    } catch (e) { results.strategies.push({ name: "soop_og", error: e.message }); }
  }

  res.json(results);
});

// =========================
// 플레이 히스토리 API
// =========================

// POST /history — 플레이 기록 저장
app.post("/history", requireAuth, async (req, res) => {
  console.log("[POST /history] 요청 수신");
  console.log("[POST /history] user_id:", req.user?.id);
  console.log("[POST /history] body:", JSON.stringify(req.body));

  try {
    const { content_id, content_type, mode, result_json, idempotency_key } = req.body;

    // 필수 필드 검증
    if (!content_id || !content_type || !mode) {
      console.warn("[POST /history] 필수 필드 누락");
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    if (!["worldcup", "quiz", "balance"].includes(content_type)) {
      console.warn("[POST /history] 잘못된 content_type:", content_type);
      return res.status(400).json({ ok: false, error: "INVALID_CONTENT_TYPE" });
    }
    if (!["solo", "multi"].includes(mode)) {
      console.warn("[POST /history] 잘못된 mode:", mode);
      return res.status(400).json({ ok: false, error: "INVALID_MODE" });
    }

    // 중복 방지 (idempotency_key가 있으면 체크)
    if (idempotency_key) {
      const { data: existing } = await supabaseAdmin
        .from("play_history")
        .select("id")
        .eq("idempotency_key", idempotency_key)
        .single();

      if (existing) {
        console.log("[POST /history] 중복 요청 (idempotency):", existing.id);
        return res.json({ ok: true, duplicate: true, id: existing.id });
      }
    }

    // 기록 저장
    console.log("[POST /history] INSERT 시도:", {
      user_id: req.user.id,
      content_id,
      content_type,
      mode,
      idempotency_key
    });

    const { data, error } = await supabaseAdmin
      .from("play_history")
      .insert({
        user_id: req.user.id,
        content_id,
        content_type,
        mode,
        result_json: result_json || {},
        idempotency_key: idempotency_key || null
      })
      .select("id")
      .single();

    if (error) {
      console.error("[POST /history] ❌ INSERT 실패:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    }

    console.log("[POST /history] ✅ INSERT 성공, id:", data.id);
    return res.json({ ok: true, id: data.id });

  } catch (err) {
    console.error("POST /history internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /history — 최근 플레이 목록
app.get("/history", requireAuth, async (req, res) => {
  // 캐시 무효화 (304 방지)
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0"
  });

  try {
    const type = req.query.type || "all"; // all | worldcup | quiz
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    console.log(`[GET /history] user_id=${req.user.id}, type=${type}, limit=${limit}, offset=${offset}`);

    let query = supabaseAdmin
      .from("play_history")
      .select(`
        id,
        content_id,
        content_type,
        mode,
        played_at,
        result_json,
        contents (
          id,
          title,
          mode,
          thumbnail_url,
          play_count,
          updated_at
        )
      `)
      .eq("user_id", req.user.id)
      .order("played_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (type !== "all") {
      query = query.eq("content_type", type);
    }

    const { data, error } = await query;

    if (error) {
      console.error("GET /history error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    console.log(`[GET /history] rows fetched: ${data?.length || 0}`);

    // 응답 가공 (contents 조인 데이터 평탄화)
    const history = (data || []).map(h => ({
      id: h.id,
      content_id: h.content_id,
      content_type: h.content_type,
      mode: h.mode,
      played_at: h.played_at,
      result_json: h.result_json,
      // 콘텐츠 메타
      content_title: h.contents?.title || "삭제된 콘텐츠",
      thumbnail_url: h.contents?.thumbnail_url || null,
      updated_at: h.contents?.updated_at || null,
      content_play_count: h.contents?.play_count || 0
    }));

    return res.json({ ok: true, history });

  } catch (err) {
    console.error("GET /history internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /history/best — 최고 기록
// 내 기록 삭제 (2026-12-12) — 본인 play_history 만 지움. 플레이 수·랭킹·완주 수(content_events 등)는 그대로.
// type: all | worldcup | quiz | balance
app.delete("/history", requireAuth, async (req, res) => {
  try {
    const type = String(req.query.type || "all");
    if (!["all", "worldcup", "quiz", "balance"].includes(type)) return res.status(400).json({ ok: false, error: "BAD_TYPE" });
    let q = supabaseAdmin.from("play_history").delete({ count: "exact" }).eq("user_id", req.user.id);
    if (type !== "all") q = q.eq("content_type", type);
    const { error, count } = await q;
    if (error) { console.error("[DELETE /history]", error.message); return res.status(500).json({ ok: false, error: "DELETE_FAILED" }); }
    console.log(`[DELETE /history] user_id=${req.user.id} type=${type} deleted=${count}`);
    return res.json({ ok: true, deleted: count || 0 });
  } catch (e) {
    console.error("[DELETE /history] 예외", e?.message);
    return res.status(500).json({ ok: false, error: "DELETE_FAILED" });
  }
});

app.get("/history/best", requireAuth, async (req, res) => {
  // 캐시 무효화 (304 방지)
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0"
  });

  try {
    const type = req.query.type || "all"; // all | worldcup | quiz
    console.log(`[GET /history/best] user_id=${req.user.id}, type=${type}`);

    const result = { quiz: null, worldcup: null };

    // 퀴즈 최고 기록
    if (type === "all" || type === "quiz") {
      const { data: quizData } = await supabaseAdmin
        .from("play_history")
        .select("result_json, played_at, content_id, contents(title)")
        .eq("user_id", req.user.id)
        .eq("content_type", "quiz")
        .order("played_at", { ascending: false });

      if (quizData && quizData.length > 0) {
        let bestAccuracy = 0;
        let bestScore = 0;
        let totalPlays = quizData.length;

        quizData.forEach(h => {
          const acc = parseFloat(h.result_json?.accuracy) || 0;
          const score = parseInt(h.result_json?.score) || 0;
          if (acc > bestAccuracy) bestAccuracy = acc;
          if (score > bestScore) bestScore = score;
        });

        result.quiz = {
          best_accuracy: Math.round(bestAccuracy * 100),
          best_score: bestScore,
          total_plays: totalPlays,
          recent_title: quizData[0]?.contents?.title || null
        };
      }
    }

    // 월드컵 최고 기록
    if (type === "all" || type === "worldcup") {
      const { data: wcData } = await supabaseAdmin
        .from("play_history")
        .select("result_json, played_at, content_id, contents(title)")
        .eq("user_id", req.user.id)
        .eq("content_type", "worldcup")
        .order("played_at", { ascending: false });

      if (wcData && wcData.length > 0) {
        const winCount = wcData.filter(h => h.result_json?.champion_candidate_id).length;
        const recentWin = wcData.find(h => h.result_json?.champion_name);

        result.worldcup = {
          total_plays: wcData.length,
          win_count: winCount,
          recent_champion: recentWin?.result_json?.champion_name || null,
          recent_title: wcData[0]?.contents?.title || null
        };
      }
    }

    return res.json({ ok: true, ...result });

  } catch (err) {
    console.error("GET /history/best internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /content/:id — 단일 콘텐츠 상세 (OG용 + 일반용)
app.get("/content/:id", async (req, res) => {
  try {
    const contentId = req.params.id;

    const { data: content, error } = await supabaseAdmin
      .from("contents")
      .select("id, mode, title, description, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, play_count, complete_count, created_at, owner_id, visibility")
      .eq("id", contentId)
      .single();

    if (error || !content) {
      return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    }

    // visibility 체크 (private은 owner만)
    if (content.visibility === "private") {
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
      const user = await verify(token);
      if (!user || user.id !== content.owner_id) {
        return res.status(403).json({ ok: false, error: "FORBIDDEN" });
      }
    }

    // 후보/문제 수 (활성 후보만)
    let itemCount = 0;
    if (content.mode === "worldcup") {
      const { count } = await supabaseAdmin
        .from("worldcup_candidates")
        .select("*", { count: "exact", head: true })
        .eq("content_id", contentId)
        .eq("is_active", true);
      itemCount = count || 0;
    } else {
      const { count } = await supabaseAdmin
        .from("quiz_questions")
        .select("*", { count: "exact", head: true })
        .eq("content_id", contentId);
      itemCount = count || 0;
    }

    // creator name
    let creatorName = "";
    if (content.owner_id) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("nickname")
        .eq("user_id", content.owner_id)
        .single();
      creatorName = profile?.nickname || "";
    }

    return res.json({
      ok: true,
      content: {
        ...content,
        type: content.mode,
        item_count: itemCount,
        creator_name: creatorName
      }
    });

  } catch (err) {
    console.error("GET /content/:id internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

const server = http.createServer(app);

// Socket.IO — Express와 동일한 origin 정책 적용
const io = new Server(server, {
  cors: {
    origin: checkOrigin,
    methods: ["GET", "POST"],
    credentials: true
  }
});
// 게임 모듈마다 io.on("connection") 1개씩 등록(시작 시 1회) → 기본 한도 10 초과 경고 방지
io.sockets.setMaxListeners(80);
installBatch(io); // 이진 소식을 한 번에 보내 서버 부담 줄이기
// 소켓 하나에도 게임 모듈마다 disconnect 처리 1개씩 붙음(게임 10개 넘음) → 연결마다 뜨던 한도 경고 방지 (2026-11-17)
io.on("connection", (s) => { try { s.setMaxListeners(120); } catch (_) {} });



// =========================
// JWKS 기반 JWT 검증 함수
// =========================

// JWT payload를 디코딩 (검증 없이 - 디버그용)
function decodeJwtPayload(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload;
  } catch {
    return null;
  }
}

async function verifyJWT(accessToken) {
  if (!accessToken) {
    console.log("[AUTH] 토큰 없음");
    return null;
  }
  if (!jwks) {
    console.error("[AUTH] JWKS가 초기화되지 않음");
    return null;
  }

  // 디버그: 토큰 앞 16자만 출력 (보안)
  const tokenPreview = accessToken.substring(0, 16) + "...";
  console.log("[AUTH] 토큰 검증 시작:", tokenPreview);

  // 디버그: 토큰의 실제 issuer/audience 확인 (검증 전)
  const decoded = decodeJwtPayload(accessToken);
  if (decoded) {
    console.log("[AUTH] 토큰 iss:", decoded.iss);
    console.log("[AUTH] 토큰 aud:", decoded.aud);
    console.log("[AUTH] 기대 iss:", JWT_ISSUER);
    console.log("[AUTH] iss 일치:", decoded.iss === JWT_ISSUER);
  }

  try {
    // ⚠️ 1단계: issuer만 검증 (audience 임시 제거하여 원인 분리)
    const { payload } = await jwtVerify(accessToken, jwks, {
      issuer: JWT_ISSUER
      // audience는 일시 제거 - 원인 분리 후 복원 예정
    });

    const userId = payload.sub;
    const email = payload.email || "";
    if (isDeletedUser(userId)) { console.log("[AUTH] 탈퇴한 계정의 남은 토큰 거절"); return null; }   // 회원탈퇴 직후 남은 로그인 토큰 차단

    console.log("[AUTH] ✅ 검증 성공 - user_id:", userId, "email:", email);

    // 관리자 체크 (콤마 구분 다중 이메일 지원)
    const adminEmails = (process.env.ADMIN_EMAIL || "").split(",").map(e => e.toLowerCase().trim()).filter(Boolean);
    const isAdmin = (email && adminEmails.includes(email.toLowerCase()))
      || (process.env.ADMIN_USER_ID && userId === process.env.ADMIN_USER_ID);

    return { id: userId, email, isAdmin };

  } catch (e) {
    // 에러 상세 로그 (토큰 전체는 출력 안 함)
    console.error("[AUTH] ❌ JWT 검증 실패");
    console.error("[AUTH] error.code:", e.code);
    console.error("[AUTH] error.message:", e.message);
    console.error("[AUTH] error.claim:", e.claim); // issuer/audience mismatch 시 어떤 claim인지
    return null;
  }
}

// 기존 verify 함수 (하위 호환용 - 다른 곳에서 사용 중일 수 있음)
async function verify(accessToken) {
  return verifyJWT(accessToken);
}

// 회원탈퇴 표시용 이름('삭제된 계정')과 헷갈리는 닉네임 금지
const isReservedNick = (s) => { const k = String(s || "").replace(/[\s._\-]/g, "").toLowerCase(); return k.includes("삭제된계정") || k.includes("탈퇴한계정") || k.includes("탈퇴회원") || k === "deletedaccount" || k === "deleteduser"; };

// =========================
// Express 미들웨어: 인증 / 관리자
// =========================
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";

  // Bearer 토큰 파싱 (trim으로 공백 제거)
  let token = null;
  if (authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    console.log("[AUTH] Authorization 헤더 없거나 Bearer 토큰 없음");
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED", reason: "NO_TOKEN" });
  }

  const user = await verifyJWT(token);
  if (!user) {
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED", reason: "INVALID_TOKEN" });
  }

  req.user = user;
  touchUserIp(user.id, primaryIp(req.headers, req.socket?.remoteAddress));
  next();
}

// 로그인 선택적 — 토큰 있고 유효하면 req.user 채우고, 없거나 무효여도 통과 (비로그인 허용 엔드포인트용)
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    let token = null;
    if (authHeader.startsWith("Bearer ")) token = authHeader.slice(7).trim();
    if (token && token !== "null" && token !== "undefined") {
      const user = await verifyJWT(token);
      if (user) {
        req.user = user;
        touchUserIp(user.id, primaryIp(req.headers, req.socket?.remoteAddress));
      }
    }
  } catch (_) { /* 토큰 검증 실패해도 비로그인으로 통과 */ }
  next();
}

async function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || "";

  let token = null;
  if (authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED", reason: "NO_TOKEN" });
  }

  const user = await verifyJWT(token);
  if (!user) {
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED", reason: "INVALID_TOKEN" });
  }
  if (!user.isAdmin) {
    return res.status(403).json({ ok: false, error: "FORBIDDEN" });
  }

  req.user = user;
  touchUserIp(user.id, primaryIp(req.headers, req.socket?.remoteAddress));
  next();
}

// =========================
// 현재 유저 정보 API (관리자 플래그 포함)
// =========================
app.get("/me", requireAuth, (req, res) => {
  const adminEmails = (process.env.ADMIN_EMAIL || "").split(",").map(e => e.toLowerCase().trim()).filter(Boolean);
  const userEmail = String(req.user?.email || "").toLowerCase().trim();
  const isAdmin = adminEmails.length > 0 && adminEmails.includes(userEmail);

  console.log(`[ME] email=${req.user?.email} is_admin=${isAdmin}`);

  return res.json({
    ok: true,
    user_id: req.user?.id,
    email: req.user?.email,
    is_admin: isAdmin,
  });
});

// =========================
// 비회원 신고 공용 (2026-11-12) — 로그인 없으면 IP 로 신고자 식별, 10분에 10건까지
// =========================
const _guestReportHits = new Map(); // ip -> [ts]
function guestReporter(req, res) {
  if (req.user?.id) return { reporter_user_id: req.user.id };
  const ip = primaryIp(req.headers, req.socket?.remoteAddress);
  if (!ip || isPrivateIp(ip)) { res.status(400).json({ ok: false, error: "IP_UNKNOWN" }); return null; }
  const now = Date.now();
  const hits = (_guestReportHits.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (hits.length >= 10) { res.status(429).json({ ok: false, error: "RATE_LIMITED" }); return null; }
  hits.push(now);
  _guestReportHits.set(ip, hits);
  if (_guestReportHits.size > 5000) _guestReportHits.clear();
  return { reporter_user_id: null, reporter_ip: ip };
}

// =========================
// 신고 API
// =========================
app.post("/reports", optionalAuth, async (req, res) => {
  try {
    const { contentId, reason, detail } = req.body;
    if (!contentId || !reason) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }

    const who = guestReporter(req, res); if (!who) return;
    const { error } = await supabaseAdmin.from("reports").insert({
      content_id: contentId,
      ...who,
      reason,
      detail: detail || null,
    });

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({ ok: false, error: "ALREADY_REPORTED" });
      }
      console.error("POST /reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /reports internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 빙고 신고 API
// =========================
app.post("/bingo-reports", optionalAuth, async (req, res) => {
  try {
    const { bingoId, reason, detail } = req.body;
    if (!bingoId || !reason) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    const who = guestReporter(req, res); if (!who) return;
    const { error } = await supabaseAdmin.from("bingo_reports").insert({
      bingo_id: bingoId,
      ...who,
      reason,
      detail: detail || null,
    });
    if (error) {
      if (error.code === "23505") return res.status(409).json({ ok: false, error: "ALREADY_REPORTED" });
      console.error("POST /bingo-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /bingo-reports internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 심리테스트 신고 API
// =========================
app.post("/ptest-reports", optionalAuth, async (req, res) => {
  try {
    const { testId, reason, detail } = req.body;
    if (!testId || !reason) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    const who = guestReporter(req, res); if (!who) return;
    const { error } = await supabaseAdmin.from("ptest_reports").insert({
      test_id: testId,
      ...who,
      reason,
      detail: detail || null,
    });
    if (error) {
      if (error.code === "23505") return res.status(409).json({ ok: false, error: "ALREADY_REPORTED" });
      console.error("POST /ptest-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /ptest-reports internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 티어 신고 API
// =========================
app.post("/tier-reports", optionalAuth, async (req, res) => {
  try {
    const { targetType, targetId, reason, detail } = req.body;
    if (!targetType || !targetId || !reason) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    if (!["tier_battle", "tier_template"].includes(targetType)) {
      return res.status(400).json({ ok: false, error: "INVALID_TARGET_TYPE" });
    }

    const who = guestReporter(req, res); if (!who) return;
    const { error } = await supabaseAdmin.from("tier_reports").insert({
      target_type: targetType,
      target_id: targetId,
      ...who,
      reason,
      detail: detail || null,
    });

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({ ok: false, error: "ALREADY_REPORTED" });
      }
      console.error("POST /tier-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /tier-reports internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 멀티 티어 결과 → 싸움터 발행
// =========================
const MULTI_TIER_DEFAULT_COLORS = [
  "#ff7f7f", "#ffbf7f", "#ffdf7f", "#ffff7f", "#bfff7f", "#7fbfff", "#bf7fff", "#ff7fbf"
];

app.post("/tier-multi/publish", requireAuth, async (req, res) => {
  try {
    const { resultId } = req.body;
    if (!resultId) {
      return res.status(400).json({ ok: false, error: "MISSING_RESULT_ID" });
    }

    // 1) tier_multi_results에서 결과 조회
    const { data: result, error: fetchErr } = await supabaseAdmin
      .from("tier_multi_results")
      .select("*")
      .eq("id", resultId)
      .single();

    if (fetchErr || !result) {
      return res.status(404).json({ ok: false, error: "RESULT_NOT_FOUND" });
    }

    // 호스트만 발행 가능
    if (result.host_user_id !== req.user.id) {
      return res.status(403).json({ ok: false, error: "ONLY_HOST" });
    }

    // ✅ 중복 발행 방지: published_at이 이미 설정되어 있으면 거부
    if (result.published_at) {
      console.log(`[tier-multi/publish] DUPLICATE — resultId=${resultId} already published at ${result.published_at}`);
      return res.status(409).json({ ok: false, error: "ALREADY_PUBLISHED" });
    }

    const board = result.board;
    if (!board?.tierMeta || !board?.tiers) {
      return res.status(400).json({ ok: false, error: "INVALID_BOARD" });
    }

    // 2) 멀티 보드 → 솔로 instance 형식 변환
    const tiers = board.tierMeta.map((m, i) => ({
      id: m.id,
      name: m.name,
      image_url: m.image_url || "",
      color: MULTI_TIER_DEFAULT_COLORS[i % MULTI_TIER_DEFAULT_COLORS.length],
    }));

    const placements = {};
    for (const m of board.tierMeta) {
      placements[m.id] = board.tiers[m.id] || [];
    }

    const pool = [];
    const addedCards = [];

    // 3) tier_instances에 INSERT (published 상태)
    const { data: instance, error: insertErr } = await supabaseAdmin
      .from("tier_instances")
      .insert({
        template_id: result.template_id,
        user_id: req.user.id,
        tiers,
        placements,
        pool,
        added_cards: addedCards,
        status: "published",
      })
      .select()
      .single();

    if (insertErr) {
      console.error("POST /tier-multi/publish insert error:", insertErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // 4) ✅ 중복 방지 마킹: tier_multi_results.published_at 기록
    await supabaseAdmin
      .from("tier_multi_results")
      .update({ published_at: new Date().toISOString() })
      .eq("id", resultId);

    // 5) ✅ play_count 증가: service_role로 직접 UPDATE (atomic increment)
    try {
      // service_role은 RLS를 무시하므로 직접 UPDATE 가능
      // 현재 값을 먼저 읽고 +1 하는 대신, RPC를 사용하여 atomic increment
      const { data: bumpData, error: bumpErr } = await supabaseAdmin.rpc("increment_tier_play_count", {
        p_template_id: result.template_id,
      });
      if (bumpErr) {
        console.error("[tier-multi/publish] play_count RPC error:", bumpErr.message);
      } else {
        console.log(`[tier-multi/publish] play_count bumped for template=${result.template_id}`, bumpData);
      }
    } catch (pcErr) {
      // play_count 실패해도 발행 자체는 성공으로 처리
      console.error("[tier-multi/publish] play_count bump failed:", pcErr?.message || pcErr);
    }

    console.log(`[tier-multi/publish] resultId=${resultId} → instanceId=${instance.id}`);
    return res.json({ ok: true, instanceId: instance.id });
  } catch (err) {
    console.error("POST /tier-multi/publish internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 게스트 티어 발행 (솔로: POST /tier/guest-publish, 멀티: socket tier:guest-publish)
// tier_instances.user_id = NULL + guest_name. 클라이언트는 RLS(user_id = auth.uid())로 NULL INSERT 불가 → 여기(service_role)서만 생성.
// 원본 IP는 guest_comment_meta(comment_table='tier_instances')에 기록 → 관리자 "IP·부계정"/IP 차단 도구 그대로 사용.
// =========================
const TG_NAME_BAD = /(운영|관리자|admin|플듀|playduo|운영팀|매니저|staff)/;
const TG_NAME_INVIS = /[\u0000-\u001f\u007f​-‏‪-‮⁠-⁤﻿ㅤᅟᅠ]/;
const TG_IMG_OK = /^https:\/\/([a-z0-9]+\.supabase\.co\/storage\/|i\.ytimg\.com\/|img\.youtube\.com\/)/i;
const TG_COLOR_OK = /^#[0-9a-f]{3,8}$/i;
const _tierGuestHosts = new Map(); // tier_multi_results.id → { hostId, hostName, at } (게스트 방장만, 6시간)
const TG_HOST_TTL_MS = 6 * 3600_000;

function _tgCleanName(raw) {
  const v = String(raw || "").trim().replace(/\s+/g, " ");
  if (v.length < 1 || v.length > 12) return { error: "GUEST_NAME_REQUIRED" };
  if (TG_NAME_INVIS.test(v)) return { error: "NAME_NOT_ALLOWED" };
  if (TG_NAME_BAD.test(v.replace(/ /g, "").toLowerCase())) return { error: "NAME_NOT_ALLOWED" };
  return { name: v };
}

/** 공용: 검증 + 도배 제한 + INSERT. 반환 { ok, instanceId } | { ok:false, error } */
async function _guestTierPublish({ ip, guestName, templateId, tiers, placements, pool, boardType, boardState, titleOverride }) {
  if (!ip) return { ok: false, error: "IP_UNKNOWN" };
  const nm = _tgCleanName(guestName);
  if (nm.error) return { ok: false, error: nm.error };
  if (!UUID_RE.test(String(templateId || ""))) return { ok: false, error: "INVALID_TEMPLATE" };

  const { data: tpl } = await supabaseAdmin.from("tier_templates")
    .select("id, is_hidden, deleted_at").eq("id", templateId).maybeSingle();
  if (!tpl || tpl.deleted_at || tpl.is_hidden) return { ok: false, error: "TEMPLATE_NOT_FOUND" };

  // 크기 제한 (회원 저장과 같은 데이터지만 게스트는 상한을 둠)
  let size = 0;
  try { size = JSON.stringify({ tiers, placements, pool, boardState }).length; } catch { return { ok: false, error: "INVALID_BOARD" }; }
  if (size > 300_000) return { ok: false, error: "TOO_LARGE" };

  // 티어 줄: id/name/color/image_url만, 사진은 우리 저장소·유튜브 썸네일만
  const cleanTiers = (Array.isArray(tiers) ? tiers : []).slice(0, 30).map((t) => ({
    id: String(t?.id || "").slice(0, 60),
    name: String(t?.name ?? "").slice(0, 40),
    color: TG_COLOR_OK.test(String(t?.color || "")) ? t.color : "#888888",
    ...(TG_IMG_OK.test(String(t?.image_url || "")) ? { image_url: String(t.image_url).slice(0, 1000) } : {}),
  })).filter((t) => t.id);
  const tierIds = new Set(cleanTiers.map((t) => t.id));
  const cleanPlacements = {};
  let placed = 0;
  if (placements && typeof placements === "object" && !Array.isArray(placements)) {
    for (const [k, arr] of Object.entries(placements)) {
      if (!tierIds.has(k) || !Array.isArray(arr)) continue;
      cleanPlacements[k] = arr.slice(0, 2000).map((x) => String(x).slice(0, 120));
      placed += cleanPlacements[k].length;
    }
  }
  const cleanPool = (Array.isArray(pool) ? pool : []).slice(0, 3000).map((x) => String(x).slice(0, 120));
  const isBoard = !!boardType && boardState && typeof boardState === "object";
  if (!isBoard && (!cleanTiers.length || placed === 0)) return { ok: false, error: "EMPTY_BOARD" };

  // 도배 제한: IP당 10분 5개·1시간 20개, 사이트 전체 게스트 1분 30개
  const since = (ms) => new Date(Date.now() - ms).toISOString();
  const cnt = async (q) => { const { count } = await q; return count || 0; };
  const base = () => supabaseAdmin.from("guest_comment_meta").select("comment_id", { count: "exact", head: true }).eq("comment_table", "tier_instances");
  const [n10, n60, nAll] = await Promise.all([
    cnt(base().eq("ip", ip).gte("created_at", since(10 * 60_000))),
    cnt(base().eq("ip", ip).gte("created_at", since(60 * 60_000))),
    cnt(base().gte("created_at", since(60_000))),
  ]);
  if (n10 >= 5 || n60 >= 20 || nAll >= 30) return { ok: false, error: "RATE_LIMITED" };

  const row = {
    template_id: templateId,
    user_id: null,
    guest_name: nm.name,
    tiers: isBoard ? [] : cleanTiers,
    placements: isBoard ? {} : cleanPlacements,
    pool: isBoard ? [] : cleanPool,
    added_cards: [], // 게스트는 카드 추가 불가 (외부 이미지 차단)
    status: "published",
    published_at: new Date().toISOString(),
  };
  if (isBoard) {
    row.board_type = String(boardType).slice(0, 40);
    row.board_state = boardState;
    if (titleOverride) row.title_override = String(titleOverride).slice(0, 80);
  }
  const { data: inst, error: insErr } = await supabaseAdmin.from("tier_instances").insert(row).select("id").single();
  if (insErr || !inst) { console.error("[tier guest-publish] insert error:", insErr?.message); return { ok: false, error: "DB_ERROR" }; }

  const { error: metaErr } = await supabaseAdmin.from("guest_comment_meta").insert({ comment_table: "tier_instances", comment_id: inst.id, ip });
  if (metaErr) {
    // IP 기록이 없으면 도배 제한·IP 추적이 안 되므로 발행 취소 (fail-closed)
    console.error("[tier guest-publish] meta insert error:", metaErr.message);
    await supabaseAdmin.from("tier_instances").delete().eq("id", inst.id);
    return { ok: false, error: "DB_ERROR" };
  }
  console.log(`[tier guest-publish] instance=${inst.id} template=${templateId} name=${nm.name}`);
  return { ok: true, instanceId: inst.id };
}

// 솔로 게스트 발행
app.post("/tier/guest-publish", optionalAuth, async (req, res) => {
  try {
    if (req.user?.id) return res.status(400).json({ ok: false, error: "USE_MEMBER_PUBLISH" }); // 회원은 기존 방식
    const b = req.body || {};
    const ip = primaryIp(req.headers, req.socket?.remoteAddress);
    const r = await _guestTierPublish({
      ip, guestName: b.guestName, templateId: b.templateId,
      tiers: b.tiers, placements: b.placements, pool: b.pool,
      boardType: b.boardType, boardState: b.boardState, titleOverride: b.titleOverride,
    });
    if (!r.ok) return res.status(r.error === "RATE_LIMITED" ? 429 : r.error === "DB_ERROR" ? 500 : 400).json(r);
    // 플레이 횟수 +1 (회원 솔로 발행과 동일하게)
    supabaseAdmin.rpc("increment_tier_play_count", { p_template_id: b.templateId }).then(({ error }) => {
      if (error) console.error("[tier guest-publish] play_count error:", error.message);
    });
    return res.json(r);
  } catch (err) {
    console.error("POST /tier/guest-publish:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 댓글 신고 API
// =========================
app.post("/comment-reports", optionalAuth, async (req, res) => {
  try {
    const { commentId, commentTable, reason, detail } = req.body;
    if (!commentId || !commentTable || !reason) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    if (!["content_comments", "tier_instance_comments"].includes(commentTable)) {
      return res.status(400).json({ ok: false, error: "INVALID_COMMENT_TABLE" });
    }

    const VALID_REASONS = ["욕설/비방", "도배/광고", "음란/부적절", "기타"];
    if (!VALID_REASONS.includes(reason)) {
      return res.status(400).json({ ok: false, error: "INVALID_REASON" });
    }

    // 댓글 존재 확인
    const { data: comment, error: commentErr } = await supabaseAdmin
      .from(commentTable)
      .select("id, user_id")
      .eq("id", commentId)
      .maybeSingle();

    if (commentErr || !comment) {
      return res.status(404).json({ ok: false, error: "COMMENT_NOT_FOUND" });
    }

    // 자기 댓글 신고 방지 (회원만 판정 가능)
    if (req.user?.id && comment.user_id === req.user.id) {
      return res.status(400).json({ ok: false, error: "CANNOT_REPORT_OWN" });
    }

    const who = guestReporter(req, res); if (!who) return;
    const { error } = await supabaseAdmin.from("comment_reports").insert({
      comment_id: commentId,
      comment_table: commentTable,
      ...who,
      reason,
      detail: detail || null,
    });

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({ ok: false, error: "ALREADY_REPORTED" });
      }
      console.error("POST /comment-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /comment-reports internal:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 관리자 API
// =========================

// 비회원 댓글 IP 조회 (관리자 전용) → Map("table::id" -> ip)
async function fetchGuestCommentIps(pairs) {
  const out = new Map();
  const byTable = {};
  for (const [t, id] of pairs) { (byTable[t] = byTable[t] || []).push(id); }
  for (const [t, ids] of Object.entries(byTable)) {
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabaseAdmin.from("guest_comment_meta")
        .select("comment_table, comment_id, ip").eq("comment_table", t).in("comment_id", ids.slice(i, i + 200));
      for (const r of data || []) out.set(`${r.comment_table}::${r.comment_id}`, r.ip);
    }
  }
  return out;
}

// 관리자: 댓글 신고 목록
app.get("/admin/comment-reports", requireAdmin, async (req, res) => {
  try {
    const { status, sort } = req.query;

    let query = supabaseAdmin
      .from("comment_reports")
      .select("*")
      .order("created_at", { ascending: false });

    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    const { data: reports, error } = await query;
    if (error) {
      console.error("GET /admin/comment-reports DB error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    if (!reports || reports.length === 0) {
      return res.json({ ok: true, items: [] });
    }

    // 댓글별로 그룹핑
    const groupMap = new Map();
    for (const r of reports) {
      const key = `${r.comment_table}::${r.comment_id}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          comment_id: r.comment_id,
          comment_table: r.comment_table,
          report_count: 0,
          group_status: "open",
          first_reported_at: r.created_at,
          last_reported_at: r.created_at,
          reports: [],
        });
      }
      const g = groupMap.get(key);
      g.report_count++;
      g.reports.push(r);
      if (new Date(r.created_at) < new Date(g.first_reported_at)) g.first_reported_at = r.created_at;
      if (new Date(r.created_at) > new Date(g.last_reported_at)) g.last_reported_at = r.created_at;
      // group_status: open if any open
      if (r.status === "open") g.group_status = "open";
    }

    // Determine group status more accurately
    for (const g of groupMap.values()) {
      const hasOpen = g.reports.some(r => r.status === "open");
      const allResolved = g.reports.every(r => r.status === "resolved");
      if (hasOpen) g.group_status = "open";
      else if (allResolved) g.group_status = "resolved";
      else g.group_status = "ignored";
    }

    // 댓글 원문 조회
    const contentCommentIds = [];
    const tierCommentIds = [];
    for (const g of groupMap.values()) {
      if (g.comment_table === "content_comments") contentCommentIds.push(g.comment_id);
      else tierCommentIds.push(g.comment_id);
    }

    const commentMap = new Map();

    if (contentCommentIds.length > 0) {
      const { data: ccRows } = await supabaseAdmin
        .from("content_comments")
        .select("id, content_id, content_type, user_id, author_name, body, created_at")
        .in("id", contentCommentIds);
      if (ccRows) {
        for (const c of ccRows) {
          commentMap.set(c.id, { ...c, _table: "content_comments" });
        }
      }
    }

    if (tierCommentIds.length > 0) {
      const { data: tcRows } = await supabaseAdmin
        .from("tier_instance_comments")
        .select("id, instance_id, user_id, author_name, body, created_at, parent_id")
        .in("id", tierCommentIds);
      if (tcRows) {
        for (const c of tcRows) {
          commentMap.set(c.id, { ...c, _table: "tier_instance_comments" });
        }
      }
    }

    // 프로필 조회 (댓글 작성자 + 신고자)
    const allUserIds = new Set();
    for (const c of commentMap.values()) {
      if (c.user_id) allUserIds.add(c.user_id);
    }
    for (const r of reports) {
      if (r.reporter_user_id) allUserIds.add(r.reporter_user_id);
    }

    const profileMap = new Map();
    if (allUserIds.size > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, nickname, avatar_url")
        .in("id", [...allUserIds]);
      if (profiles) {
        for (const p of profiles) profileMap.set(p.id, p);
      }
    }

    // 콘텐츠 제목 조회 (content_comments의 content_id)
    const contentIds = new Set();
    for (const c of commentMap.values()) {
      if (c._table === "content_comments" && c.content_id) contentIds.add(c.content_id);
    }
    const contentTitleMap = new Map();
    if (contentIds.size > 0) {
      const { data: contents } = await supabaseAdmin
        .from("contents")
        .select("id, title")
        .in("id", [...contentIds]);
      if (contents) {
        for (const c of contents) contentTitleMap.set(c.id, c.title);
      }
    }

    // 티어 인스턴스 → 템플릿 제목 조회
    const instanceIds = new Set();
    for (const c of commentMap.values()) {
      if (c._table === "tier_instance_comments" && c.instance_id) instanceIds.add(c.instance_id);
    }
    const instanceTitleMap = new Map();
    if (instanceIds.size > 0) {
      const { data: instances } = await supabaseAdmin
        .from("tier_instances")
        .select("id, template_id")
        .in("id", [...instanceIds]);
      if (instances) {
        const tplIds = [...new Set(instances.map(i => i.template_id).filter(Boolean))];
        if (tplIds.length > 0) {
          const { data: templates } = await supabaseAdmin
            .from("tier_templates")
            .select("id, title")
            .in("id", tplIds);
          const tplMap = new Map();
          if (templates) for (const t of templates) tplMap.set(t.id, t.title);
          for (const inst of instances) {
            instanceTitleMap.set(inst.id, tplMap.get(inst.template_id) || "티어");
          }
        }
      }
    }

    // 대댓글의 부모 댓글 body 일괄 조회
    const parentIdsToFetch = new Set();
    for (const c of commentMap.values()) {
      if (c._table === "tier_instance_comments" && c.parent_id) parentIdsToFetch.add(c.parent_id);
    }
    const parentCommentMap = new Map();
    if (parentIdsToFetch.size > 0) {
      const { data: parentRows } = await supabaseAdmin
        .from("tier_instance_comments")
        .select("id, body, author_name")
        .in("id", [...parentIdsToFetch]);
      if (parentRows) {
        for (const p of parentRows) parentCommentMap.set(p.id, p);
      }
    }

    // 비회원 댓글 IP
    const guestIpMap = await fetchGuestCommentIps(
      [...commentMap.values()].filter(c => !c.user_id).map(c => [c._table, c.id]));

    // 최종 응답 조립
    const items = [];
    for (const g of groupMap.values()) {
      const comment = commentMap.get(g.comment_id);
      const authorProfile = comment?.user_id ? profileMap.get(comment.user_id) : null;

      let contentTitle = "-";
      let contentLink = null;
      if (comment?._table === "content_comments" && comment.content_id) {
        contentTitle = contentTitleMap.get(comment.content_id) || "-";
        contentLink = { type: comment.content_type, id: comment.content_id };
      } else if (comment?._table === "tier_instance_comments" && comment.instance_id) {
        contentTitle = instanceTitleMap.get(comment.instance_id) || "티어";
        contentLink = { type: "tier", id: comment.instance_id };
      }

      // 대댓글인 경우 부모 정보 첨부
      const parentComment = comment?.parent_id ? parentCommentMap.get(comment.parent_id) : null;

      items.push({
        ...g,
        comment: comment ? {
          id: comment.id,
          body: comment.body,
          author_name: comment.user_id
            ? (authorProfile?.nickname || comment.author_name || "알 수 없음")
            : `${comment.author_name || "익명"} (게스트)`,
          author_avatar: authorProfile?.avatar_url || null,
          user_id: comment.user_id,
          is_guest: !comment.user_id,
          comment_table: comment._table,
          guest_ip: !comment.user_id ? (guestIpMap.get(`${comment._table}::${comment.id}`) || null) : null,
          created_at: comment.created_at,
          parent_id: comment.parent_id || null,
          parent_comment_body: parentComment?.body || null,
          parent_comment_author: parentComment?.author_name || null,
        } : null,
        content_title: contentTitle,
        content_link: contentLink,
        reports: g.reports.map(r => ({
          ...r,
          reporter_name: r.reporter_user_id
            ? (profileMap.get(r.reporter_user_id)?.nickname || "알 수 없음")
            : `게스트${r.reporter_ip ? " · " + r.reporter_ip : ""}`,
        })),
      });
    }

    // 정렬: open first, then by report_count desc, then by last_reported_at desc
    items.sort((a, b) => {
      if (a.group_status === "open" && b.group_status !== "open") return -1;
      if (a.group_status !== "open" && b.group_status === "open") return 1;
      if (b.report_count !== a.report_count) return b.report_count - a.report_count;
      return new Date(b.last_reported_at) - new Date(a.last_reported_at);
    });

    if (sort === "newest") {
      items.sort((a, b) => new Date(b.last_reported_at) - new Date(a.last_reported_at));
    }

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("GET /admin/comment-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자: 댓글 신고 일괄 상태 변경 (batch-status MUST come before :id/status)
app.patch("/admin/comment-reports/batch-status", requireAdmin, async (req, res) => {
  try {
    const { commentId, commentTable, status: newStatus } = req.body;
    if (!commentId || !commentTable || !["open", "resolved", "ignored"].includes(newStatus)) {
      return res.status(400).json({ ok: false, error: "INVALID_PARAMS" });
    }

    const { error } = await supabaseAdmin
      .from("comment_reports")
      .update({ status: newStatus })
      .eq("comment_id", commentId)
      .eq("comment_table", commentTable);

    if (error) {
      console.error("PATCH /admin/comment-reports/batch-status error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/comment-reports/batch-status:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자: 댓글 신고 개별 상태 변경
app.patch("/admin/comment-reports/:id/status", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status: newStatus } = req.body;
    if (!["open", "resolved", "ignored"].includes(newStatus)) {
      return res.status(400).json({ ok: false, error: "INVALID_STATUS" });
    }

    const { error } = await supabaseAdmin
      .from("comment_reports")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      console.error("PATCH /admin/comment-reports/:id/status error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/comment-reports/:id/status:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자: 신고된 댓글 삭제 (hard delete)
app.delete("/admin/comments/:commentTable/:commentId", requireAdmin, async (req, res) => {
  try {
    const { commentTable, commentId } = req.params;
    if (!["content_comments", "tier_instance_comments", "notice_comments", "community_comments"].includes(commentTable)) {
      return res.status(400).json({ ok: false, error: "INVALID_TABLE" });
    }

    // 커뮤니티 댓글: soft delete (본문 비움 + 글 댓글수 -1 + 신고 처리) — 사용자용 community_delete_comment와 동일
    if (commentTable === "community_comments") {
      const { data: cm } = await supabaseAdmin.from("community_comments").select("id, post_id, is_deleted").eq("id", commentId).maybeSingle();
      if (!cm) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
      if (!cm.is_deleted) {
        const { error: uErr } = await supabaseAdmin.from("community_comments").update({ is_deleted: true, body: "" }).eq("id", commentId);
        if (uErr) { console.error("admin community comment delete:", uErr); return res.status(500).json({ ok: false, error: "DB_ERROR" }); }
        const { data: post } = await supabaseAdmin.from("community_posts").select("comment_count").eq("id", cm.post_id).maybeSingle();
        if (post) await supabaseAdmin.from("community_posts").update({ comment_count: Math.max((post.comment_count || 0) - 1, 0) }).eq("id", cm.post_id);
      }
      await supabaseAdmin.from("community_reports").update({ status: "resolved" }).eq("target_type", "comment").eq("target_id", commentId).eq("status", "pending");
      return res.json({ ok: true });
    }

    // 댓글 삭제
    const { error } = await supabaseAdmin
      .from(commentTable)
      .delete()
      .eq("id", commentId);

    if (error) {
      console.error(`DELETE /admin/comments/${commentTable}/${commentId} error:`, error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // 관련 신고 → resolved 처리
    await supabaseAdmin
      .from("comment_reports")
      .update({ status: "resolved" })
      .eq("comment_id", commentId)
      .eq("comment_table", commentTable);

    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/comments:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ──────────────────────────────────────────
// 관리자 IP 차단 (게스트 댓글 등) — 2026-11-12
//   POST   /admin/ip-bans  { ip } 또는 { comment_table, comment_id }, days(1~30), reason, delete_comment
//   GET    /admin/ip-bans
//   DELETE /admin/ip-bans/:ip
// ──────────────────────────────────────────
app.post("/admin/ip-bans", requireAdmin, async (req, res) => {
  try {
    let { ip, comment_table, comment_id, days, reason, delete_comment } = req.body || {};
    if (comment_table && !["content_comments", "tier_instance_comments", "community_comments", "community_posts"].includes(comment_table)) {
      return res.status(400).json({ ok: false, error: "INVALID_TABLE" });
    }
    // 커뮤니티 글·댓글은 여기서 지우지 않음 (커뮤니티 탭의 삭제 버튼 사용)
    const canDelete = comment_table === "content_comments" || comment_table === "tier_instance_comments";
    if (!ip && comment_table && comment_id) {
      const { data: meta } = await supabaseAdmin.from("guest_comment_meta")
        .select("ip").eq("comment_table", comment_table).eq("comment_id", comment_id).maybeSingle();
      ip = meta?.ip;
      if (!ip) return res.status(404).json({ ok: false, error: "NO_IP", reason: "이 댓글의 IP 기록이 없어요(회원 댓글이거나 옛 댓글)." });
    }
    ip = String(ip || "").trim();
    if (!ip || ip.length > 64 || !net.isIP(ip)) {
      return res.status(400).json({ ok: false, error: "INVALID_IP", reason: "IP 형식이 올바르지 않아요." });
    }
    if (isPrivateIp(ip)) return res.status(400).json({ ok: false, error: "PROTECTED_IP", reason: "내부망 IP는 막을 수 없어요." });
    const { data: prot } = await supabaseAdmin.rpc("_ip_is_protected", { p_ip: ip });
    if (prot === true) return res.status(400).json({ ok: false, error: "PROTECTED_IP", reason: "관리자가 쓰는 IP라 막을 수 없어요." });

    const d = Math.min(30, Math.max(1, parseInt(days) || 7));
    const expires = new Date(Date.now() + d * 86400000).toISOString();
    const why = String(reason || "게스트 댓글").slice(0, 200);
    // IPv6 는 주소를 쉽게 바꿀 수 있어서 /64 대역째 막음 (range:false 로 끌 수 있음)
    const banKeys = [ip];
    const v6net = req.body?.range === false ? null : ipv6Net64(ip);
    if (v6net) banKeys.push(v6net);
    // 차단 종류: write(댓글·게시글·제작) / play(멀티) — 둘 다면 전체(NULL)
    let scopes = Array.isArray(req.body?.scopes) ? [...new Set(req.body.scopes.filter(x => x === "write" || x === "play"))] : [];
    if (!scopes.length) return res.status(400).json({ ok: false, error: "NO_SCOPE", reason: "차단 종류를 골라주세요." });
    const scopeVal = scopes.length === 2 ? null : scopes;
    // 이미 차단된 IP면 합침: 회원 연결 유지 · 더 긴 기간 · 더 넓은 종류 (짧은 차단으로 덮어써서 풀리는 일 방지)
    const { data: existing } = await supabaseAdmin.from("ip_bans").select("ip, user_id, expires_at, scopes").in("ip", banKeys);
    const exMap = new Map((existing || []).map(r => [r.ip, r]));
    const rows = banKeys.map(k => {
      const ex = exMap.get(k);
      if (!ex) return { ip: k, user_id: null, reason: why, expires_at: expires, scopes: scopeVal };
      const exExp = ex.expires_at ? new Date(ex.expires_at).getTime() : Infinity;
      const mergedScopes = (ex.scopes == null || scopeVal == null) ? null
        : ([...new Set([...ex.scopes, ...scopeVal])].length >= 2 ? null : [...new Set([...ex.scopes, ...scopeVal])]);
      return { ip: k, user_id: ex.user_id || null, reason: why,
        expires_at: exExp === Infinity ? null : new Date(Math.max(exExp, new Date(expires).getTime())).toISOString(),
        scopes: mergedScopes };
    });
    const { error } = await supabaseAdmin.from("ip_bans").upsert(rows, { onConflict: "ip" });
    if (error) { console.error("POST /admin/ip-bans:", error); return res.status(500).json({ ok: false, error: "DB_ERROR" }); }

    // 그 IP가 최근 7일 쓴 게스트 댓글 한꺼번에 삭제 (도배 테러 정리)
    let purged = 0;
    if (req.body?.purge) {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const { data: metas } = await supabaseAdmin.from("guest_comment_meta")
        .select("comment_table, comment_id").eq("ip", ip).gte("created_at", since).limit(2000);
      const byT = {};
      const guestTierIds = [];
      for (const m of metas || []) {
        if (m.comment_table === "content_comments" || m.comment_table === "tier_instance_comments") {
          (byT[m.comment_table] = byT[m.comment_table] || []).push(m.comment_id);
        } else if (m.comment_table === "tier_instances") {
          guestTierIds.push(m.comment_id);
        }
      }
      // 게스트가 발행한 티어 결과도 정리 (soft delete — 관리자 싸움터 삭제와 같은 방식)
      for (let i = 0; i < guestTierIds.length; i += 200) {
        const chunk = guestTierIds.slice(i, i + 200);
        const { error: tErr } = await supabaseAdmin.from("tier_instances")
          .update({ deleted_at: new Date().toISOString(), is_hidden: true, hidden_reason: "관리자 IP 차단 정리" }).in("id", chunk).is("user_id", null).is("deleted_at", null);
        if (!tErr) purged += chunk.length;
      }
      for (const [t, ids] of Object.entries(byT)) {
        for (let i = 0; i < ids.length; i += 200) {
          const chunk = ids.slice(i, i + 200);
          const { error: pErr } = await supabaseAdmin.from(t).delete().in("id", chunk).is("user_id", null);
          if (!pErr) {
            purged += chunk.length;
            await supabaseAdmin.from("comment_reports").update({ status: "resolved" }).eq("comment_table", t).in("comment_id", chunk);
          }
        }
      }
    }

    let deleted = false;
    if (delete_comment && canDelete && comment_table && comment_id) {
      const { error: dErr } = await supabaseAdmin.from(comment_table).delete().eq("id", comment_id);
      if (!dErr) {
        deleted = true;
        await supabaseAdmin.from("comment_reports").update({ status: "resolved" })
          .eq("comment_id", comment_id).eq("comment_table", comment_table);
      }
    }
    try {
      await supabaseAdmin.from("admin_actions").insert({
        admin_user_id: req.user.id, action_type: "ip_ban", target_type: "ip", target_id: null,
        detail: JSON.stringify({ ip, range: v6net, scopes: scopeVal, days: d, reason: why, comment_table: comment_table || null, comment_id: comment_id || null, deleted, purged }),
      });
    } catch (_) { /* 로그 실패 무시 */ }
    await refreshBannedIps();
    // 플레이(또는 전체) 차단이면 지금 그 IP로 접속 중인 창 바로 끊기
    let kicked = 0;
    if (scopeVal === null || scopeVal.includes("play")) {
      for (const sock of io.of("/").sockets.values()) {
        if (isIpBannedFor("play", sock.handshake.headers, sock.handshake.address)) { sock.disconnect(true); kicked++; }
      }
    }
    console.log(`[ADMIN] ip_ban ip=${ip} days=${d} scopes=${JSON.stringify(scopeVal)} kicked=${kicked} by=${req.user.id}`);
    return res.json({ ok: true, ip, range: v6net, scopes: scopeVal, expires_at: expires, deleted, purged });
  } catch (err) {
    console.error("POST /admin/ip-bans:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/admin/ip-bans", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from("ip_bans")
      .select("ip, user_id, reason, expires_at, created_at, scopes")
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      .order("created_at", { ascending: false }).limit(500);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    const uids = [...new Set((data || []).map(r => r.user_id).filter(Boolean))];
    const nick = {};
    if (uids.length) {
      const { data: profs } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", uids);
      for (const p of profs || []) nick[p.id] = p.nickname;
    }
    return res.json({ ok: true, items: (data || []).map(r => ({ ...r, nickname: r.user_id ? (nick[r.user_id] || "(회원)") : null })) });
  } catch (err) {
    console.error("GET /admin/ip-bans:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.delete("/admin/ip-bans/:ip", requireAdmin, async (req, res) => {
  try {
    const ip = String(req.params.ip || "").trim();
    // IPv6 주소를 풀면 같이 막았던 /64 대역도 같이 풂
    const keys = [ip];
    const v6net = ipv6Net64(ip);
    if (v6net) keys.push(v6net);
    const { error } = await supabaseAdmin.from("ip_bans").delete().in("ip", keys);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    try {
      await supabaseAdmin.from("admin_actions").insert({
        admin_user_id: req.user.id, action_type: "ip_unban", target_type: "ip", target_id: null,
        detail: JSON.stringify({ ip }),
      });
    } catch (_) { /* 로그 실패 무시 */ }
    await refreshBannedIps();
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/ip-bans:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ──────────────────────────────────────────
// 전체 댓글 조회 (통합)
// ──────────────────────────────────────────
app.get("/admin/all-comments", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 30));
    const offset = (page - 1) * limit;
    const source = req.query.source || "all"; // all | content | tier | notice | community
    const q = (req.query.q || "").trim();
    const authorQ = (req.query.author || "").trim();

    // 각 테이블별 조회
    const results = [];
    let totalCount = 0;

    const shouldFetch = (type) => source === "all" || source === type;
    // source=all 일 때 각 테이블에서 최대 가져올 행 수 (최신순 정렬 후 JS에서 merge)
    const allFetchLimit = offset + limit;

    // ── content_comments (worldcup / quiz) ──
    if (shouldFetch("content")) {
      let cq = supabaseAdmin.from("content_comments").select("id, content_id, content_type, user_id, author_name, body, created_at, winner_candidate_id, winner_label, winner_thumb_url", { count: "exact" });
      if (q) cq = cq.ilike("body", `%${q}%`);
      if (authorQ) cq = cq.ilike("author_name", `%${authorQ}%`);
      cq = cq.order("created_at", { ascending: false });

      if (source !== "all") {
        cq = cq.range(offset, offset + limit - 1);
      } else {
        cq = cq.range(0, allFetchLimit - 1);
      }

      const { data: cData, count: cCount, error: cErr } = await cq;
      if (cErr) console.error("admin/all-comments content_comments error:", cErr);
      if (cData) {
        // content titles
        const contentIds = [...new Set(cData.map(c => c.content_id))];
        let titleMap = {};
        if (contentIds.length > 0) {
          const { data: titles } = await supabaseAdmin.from("contents").select("id, title, mode").in("id", contentIds);
          if (titles) titles.forEach(t => { titleMap[t.id] = { title: t.title, type: t.mode }; });
        }
        // report counts
        const commentIds = cData.map(c => c.id);
        let reportMap = {};
        if (commentIds.length > 0) {
          const { data: rpts } = await supabaseAdmin.from("comment_reports").select("comment_id").eq("comment_table", "content_comments").in("comment_id", commentIds);
          if (rpts) rpts.forEach(r => { reportMap[r.comment_id] = (reportMap[r.comment_id] || 0) + 1; });
        }
        cData.forEach(c => {
          const info = titleMap[c.content_id] || {};
          results.push({
            id: c.id,
            source: "content",
            content_type: c.content_type || info.type || "unknown",
            content_id: c.content_id,
            content_title: info.title || "(삭제됨)",
            user_id: c.user_id,
            author_name: c.author_name,
            body: c.body,
            parent_id: null,
            report_count: reportMap[c.id] || 0,
            created_at: c.created_at,
            // 우승자 칩 — 게임 종료 댓글에만 존재 (한줄평엔 null)
            winner_candidate_id: c.winner_candidate_id || null,
            winner_label: c.winner_label || null,
            winner_thumb_url: c.winner_thumb_url || null,
          });
        });
        totalCount += cCount || 0;
      }
    }

    // ── tier_instance_comments ──
    if (shouldFetch("tier")) {
      let tq = supabaseAdmin.from("tier_instance_comments").select("id, instance_id, user_id, author_name, body, parent_id, created_at", { count: "exact" });
      if (q) tq = tq.ilike("body", `%${q}%`);
      if (authorQ) tq = tq.ilike("author_name", `%${authorQ}%`);
      tq = tq.order("created_at", { ascending: false });

      if (source !== "all") {
        tq = tq.range(offset, offset + limit - 1);
      } else {
        tq = tq.range(0, allFetchLimit - 1);
      }

      const { data: tData, count: tCount, error: tErr } = await tq;
      if (tErr) console.error("admin/all-comments tier_instance_comments error:", tErr);
      if (tData) {
        // instance → template title
        const instanceIds = [...new Set(tData.map(c => c.instance_id))];
        let instMap = {};
        if (instanceIds.length > 0) {
          const { data: insts } = await supabaseAdmin.from("tier_instances").select("id, template_id").in("id", instanceIds);
          if (insts) {
            const templateIds = [...new Set(insts.map(i => i.template_id))];
            let tmplMap = {};
            if (templateIds.length > 0) {
              const { data: tmpls } = await supabaseAdmin.from("tier_templates").select("id, title").in("id", templateIds);
              if (tmpls) tmpls.forEach(t => { tmplMap[t.id] = t.title; });
            }
            insts.forEach(i => { instMap[i.id] = tmplMap[i.template_id] || "(삭제됨)"; });
          }
        }
        // report counts
        const commentIds = tData.map(c => c.id);
        let reportMap = {};
        if (commentIds.length > 0) {
          const { data: rpts } = await supabaseAdmin.from("comment_reports").select("comment_id").eq("comment_table", "tier_instance_comments").in("comment_id", commentIds);
          if (rpts) rpts.forEach(r => { reportMap[r.comment_id] = (reportMap[r.comment_id] || 0) + 1; });
        }
        tData.forEach(c => {
          results.push({
            id: c.id,
            source: "tier",
            content_type: "tier",
            content_id: c.instance_id,
            content_title: instMap[c.instance_id] || "(삭제됨)",
            user_id: c.user_id,
            author_name: c.author_name,
            body: c.body,
            parent_id: c.parent_id || null,
            report_count: reportMap[c.id] || 0,
            created_at: c.created_at,
          });
        });
        totalCount += tCount || 0;
      }
    }

    // ── notice_comments ──
    if (shouldFetch("notice")) {
      let nq = supabaseAdmin.from("notice_comments").select("id, notice_id, user_id, author_name, body, created_at", { count: "exact" });
      if (q) nq = nq.ilike("body", `%${q}%`);
      if (authorQ) nq = nq.ilike("author_name", `%${authorQ}%`);
      nq = nq.order("created_at", { ascending: false });

      if (source !== "all") {
        nq = nq.range(offset, offset + limit - 1);
      } else {
        nq = nq.range(0, allFetchLimit - 1);
      }

      const { data: nData, count: nCount, error: nErr } = await nq;
      if (nErr) console.error("admin/all-comments notice_comments error:", nErr);
      if (nData) {
        // notice titles
        const noticeIds = [...new Set(nData.map(c => c.notice_id))];
        let titleMap = {};
        if (noticeIds.length > 0) {
          const { data: notices } = await supabaseAdmin.from("notices").select("id, title").in("id", noticeIds);
          if (notices) notices.forEach(n => { titleMap[n.id] = n.title; });
        }
        nData.forEach(c => {
          results.push({
            id: c.id,
            source: "notice",
            content_type: "notice",
            content_id: c.notice_id,
            content_title: titleMap[c.notice_id] || "(삭제됨)",
            user_id: c.user_id,
            author_name: c.author_name,
            body: c.body,
            parent_id: null,
            report_count: 0,
            created_at: c.created_at,
          });
        });
        totalCount += nCount || 0;
      }
    }

    // ── community_comments (커뮤니티 글 댓글/답글, soft delete 안 된 것만) ──
    if (shouldFetch("community")) {
      let mq = supabaseAdmin.from("community_comments").select("id, post_id, parent_id, user_id, guest_name, body, created_at", { count: "exact" }).eq("is_deleted", false);
      if (q) mq = mq.ilike("body", `%${q}%`);
      if (authorQ) {
        // 비회원은 guest_name, 회원은 프로필 닉네임으로 검색
        const safeQ = authorQ.replace(/[,()%*]/g, " ").trim();
        let orParts = [`guest_name.ilike.%${safeQ}%`];
        const { data: nickHits } = await supabaseAdmin.from("profiles").select("id").ilike("nickname", `%${safeQ}%`).limit(200);
        if (nickHits && nickHits.length > 0) orParts.push(`user_id.in.(${nickHits.map(h => h.id).join(",")})`);
        mq = mq.or(orParts.join(","));
      }
      mq = mq.order("created_at", { ascending: false });
      if (source !== "all") mq = mq.range(offset, offset + limit - 1);
      else mq = mq.range(0, allFetchLimit - 1);

      const { data: mData, count: mCount, error: mErr } = await mq;
      if (mErr) console.error("admin/all-comments community_comments error:", mErr);
      if (mData) {
        const postIds = [...new Set(mData.map(c => c.post_id))];
        const postMap = {};
        if (postIds.length > 0) {
          const { data: posts } = await supabaseAdmin.from("community_posts").select("id, title").in("id", postIds);
          if (posts) posts.forEach(pp => { postMap[pp.id] = pp.title; });
        }
        const userIds = [...new Set(mData.map(c => c.user_id).filter(Boolean))];
        const nickMap = {};
        if (userIds.length > 0) {
          const { data: profs } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", userIds);
          if (profs) profs.forEach(pf => { nickMap[pf.id] = pf.nickname; });
        }
        const cIds = mData.map(c => c.id);
        const reportMap = {};
        if (cIds.length > 0) {
          const { data: rpts } = await supabaseAdmin.from("community_reports").select("target_id").eq("target_type", "comment").in("target_id", cIds);
          if (rpts) rpts.forEach(r => { reportMap[r.target_id] = (reportMap[r.target_id] || 0) + 1; });
        }
        mData.forEach(c => {
          results.push({
            id: c.id,
            source: "community",
            content_type: "community",
            content_id: c.post_id,
            content_title: postMap[c.post_id] || "(삭제됨)",
            user_id: c.user_id,
            author_name: c.user_id ? (nickMap[c.user_id] || "(회원)") : ((c.guest_name || "익명") + " (비회원)"),
            body: c.body,
            parent_id: c.parent_id || null,
            report_count: reportMap[c.id] || 0,
            created_at: c.created_at,
          });
        });
        totalCount += mCount || 0;
      }
    }

    // 통합 정렬 + pagination (source=all일 때)
    results.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    let items = results;
    if (source === "all") {
      items = results.slice(offset, offset + limit);
    }

    // 비회원(게스트) 댓글 표시 + IP (월드컵·퀴즈·밸런스 / 티어)
    const SRC_TABLE = { content: "content_comments", tier: "tier_instance_comments", community: "community_comments" };
    const guestRows = items.filter(it => !it.user_id && SRC_TABLE[it.source]);
    if (guestRows.length) {
      const ipMap = await fetchGuestCommentIps(guestRows.map(it => [SRC_TABLE[it.source], it.id]));
      for (const it of guestRows) {
        it.is_guest = true;
        it.comment_table = SRC_TABLE[it.source];
        it.guest_ip = ipMap.get(`${it.comment_table}::${it.id}`) || null;
        if (it.source !== "community") it.author_name = `${it.author_name || "익명"} (게스트)`; // 커뮤니티는 이미 "(비회원)" 표시
      }
    }

    return res.json({
      ok: true,
      items,
      pagination: { page, limit, total: totalCount, totalPages: Math.ceil(totalCount / limit) },
    });
  } catch (err) {
    console.error("GET /admin/all-comments:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/admin/reports", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("reports")
      .select("*, contents(id, title, is_hidden, report_count)")
      .order("created_at", { ascending: false });
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true, items: data || [] });
  } catch (err) {
    console.error("GET /admin/reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 본인 확인 API
// IP 차단 점검용: 서버가 보는 내 IP 헤더
app.get("/admin/my-ip", requireAdmin, (req, res) => {
  res.json({
    ok: true,
    primary: primaryIp(req.headers, req.socket?.remoteAddress),
    candidates: requestIps(req.headers, req.socket?.remoteAddress),
    cf: req.headers["cf-connecting-ip"] || null,
    xff: req.headers["x-forwarded-for"] || null,
    banned_ip_count: bannedIps.size,
  });
});

app.get("/admin/me", requireAdmin, async (req, res) => {
  return res.json({ ok: true, isAdmin: true, email: req.user.email, userId: req.user.id });
});

// 관리자 콘텐츠 목록 (필터/검색/페이지네이션/profiles 조인)
app.get("/admin/contents", requireAdmin, async (req, res) => {
  try {
    const {
      type,        // worldcup | quiz | all
      q,           // 검색어 (제목/태그)
      sort,        // newest | popular | reports
      hidden,      // true | false | all
      reported,    // true (report_count > 0만)
      visibility,  // public | private | all
      page = 1,
      limit = 20,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // 기본 쿼리 빌드
    let query = supabaseAdmin
      .from("contents")
      .select("id, title, mode, visibility, is_hidden, hidden_reason, report_count, owner_id, play_count, complete_count, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, description, category, tags, created_at, updated_at", { count: "exact" });

    // 타입 필터
    if (type && type !== "all") {
      query = query.eq("mode", type);
    }

    // 숨김 필터
    if (hidden === "true") {
      query = query.eq("is_hidden", true);
    } else if (hidden === "false") {
      query = query.eq("is_hidden", false);
    }

    // 신고된 콘텐츠만
    if (reported === "true") {
      query = query.gt("report_count", 0);
    }

    // 공개/비공개 필터
    if (visibility === "public" || visibility === "private") {
      query = query.eq("visibility", visibility);
    }

    // 검색어 (제목 / 설명 / 태그 / 제작자 닉네임)
    if (q && q.trim()) {
      const searchTerm = q.trim();
      // 태그는 cs(완전일치·대소문자 구분)라 원문/소문자/대문자 변형을 모두 OR로 검색
      const tagVariants = [...new Set([searchTerm, searchTerm.toLowerCase(), searchTerm.toUpperCase()])];
      const tagConds = tagVariants.map(v => `tags.cs.{${v}}`).join(",");

      // 제작자(닉네임) 매칭 → owner_id 목록으로 변환해 OR에 추가
      let creatorCond = "";
      const { data: matchProfiles } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("nickname", `%${searchTerm}%`)
        .limit(100);
      if (matchProfiles && matchProfiles.length > 0) {
        const ids = matchProfiles.map(p => p.id).join(",");
        creatorCond = `,owner_id.in.(${ids})`;
      }

      query = query.or(`title.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%,${tagConds}${creatorCond}`);
    }

    // 정렬
    if (sort === "popular") {
      query = query.order("complete_count", { ascending: false });
    } else if (sort === "reports") {
      query = query.order("report_count", { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    // 페이지네이션
    query = query.range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) {
      console.error("GET /admin/contents query error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // owner_id로 profiles에서 creator_name 조회
    // profiles PK는 id (= auth.users.id), user_id 컬럼은 존재하지 않음
    const ownerIds = [...new Set((data || []).map(c => c.owner_id).filter(Boolean))];
    let profilesMap = {};
    if (ownerIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, nickname")
        .in("id", ownerIds);
      if (profiles) {
        profiles.forEach(p => { profilesMap[p.id] = p.nickname; });
      }
    }

    // 응답 데이터에 creator_name 추가
    // 우선순위: profiles.nickname → owner_id 앞 8자리 → (알 수 없음)
    const items = (data || []).map(c => ({
      ...c,
      type: c.mode,
      creator_name: profilesMap[c.owner_id] || c.owner_id?.slice(0, 8) || "(알 수 없음)",
    }));

    return res.json({
      ok: true,
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limitNum),
      },
    });
  } catch (err) {
    console.error("GET /admin/contents:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.patch("/admin/contents/:id/hide", requireAdmin, async (req, res) => {
  try {
    const { is_hidden, hidden_reason } = req.body;
    const { error } = await supabaseAdmin
      .from("contents")
      .update({ is_hidden: !!is_hidden, hidden_reason: hidden_reason || null })
      .eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: is_hidden ? "hide" : "unhide",
      target_type: "content",
      target_id: req.params.id,
      detail: hidden_reason || null,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/contents/:id/hide:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 퀴즈 정답(중복답) 일괄 수정 — RLS(owner만 수정)를 우회해 service role로 저장
//   admin 페이지에서 타 계정 콘텐츠의 정답/동의어를 고칠 때 클라이언트 update가 0행으로
//   조용히 실패하던 문제 해결. body: { updates: [{ id, answer: [기본정답, ...동의어] }] }
app.patch("/admin/quiz-answers", requireAdmin, async (req, res) => {
  try {
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (updates.length === 0) return res.json({ ok: true, updated: 0, failed: [] });
    if (updates.length > 500) return res.status(400).json({ ok: false, error: "TOO_MANY" });

    let updated = 0;
    const failed = [];
    for (const u of updates) {
      const id = u?.id;
      const answer = Array.isArray(u?.answer)
        ? u.answer.map(s => String(s).trim()).filter(Boolean)
        : null;
      // 기본 정답(answer[0])은 반드시 있어야 함 — 빈 배열 저장 방지
      if (!id || !answer || answer.length === 0) { failed.push(id || "?"); continue; }
      const { error } = await supabaseAdmin
        .from("quiz_questions")
        .update({ answer })
        .eq("id", id);
      if (error) {
        console.error(`[admin/quiz-answers] update 실패 (${id}):`, error.message);
        failed.push(id);
      } else {
        updated++;
      }
    }
    return res.json({ ok: failed.length === 0, updated, failed });
  } catch (err) {
    console.error("PATCH /admin/quiz-answers:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 콘텐츠 일반 수정 (title, description, category, tags, visibility, is_hidden, hidden_reason, thumbnail_url)
app.patch("/admin/contents/:id", requireAdmin, async (req, res) => {
  try {
    const { title, description, category, tags, visibility, is_hidden, hidden_reason, thumbnail_url } = req.body;

    // 해당 콘텐츠 존재 확인
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("contents")
      .select("id, title")
      .eq("id", req.params.id)
      .single();

    if (fetchErr || !existing) {
      return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    }

    // 업데이트할 필드만 모음
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description || null;
    if (category !== undefined) updates.category = category || null;
    if (tags !== undefined) updates.tags = tags || [];
    if (visibility !== undefined && ["public", "private"].includes(visibility)) {
      updates.visibility = visibility;
    }
    if (is_hidden !== undefined) updates.is_hidden = !!is_hidden;
    if (hidden_reason !== undefined) updates.hidden_reason = hidden_reason || null;
    if (thumbnail_url !== undefined) updates.thumbnail_url = thumbnail_url || null;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ ok: false, error: "NO_UPDATES" });
    }

    const { error: updateErr } = await supabaseAdmin
      .from("contents")
      .update(updates)
      .eq("id", req.params.id);

    if (updateErr) {
      console.error("PATCH /admin/contents/:id update error:", updateErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // 관리자 액션 로그
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "edit",
      target_type: "content",
      target_id: req.params.id,
      detail: JSON.stringify(updates),
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/contents/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 신고 카운트 초기화
app.post("/admin/contents/:id/reset-reports", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from("contents")
      .update({ report_count: 0 })
      .eq("id", req.params.id);

    if (error) {
      console.error("POST /admin/contents/:id/reset-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // reports 테이블에서도 해당 콘텐츠 신고 기록 삭제 (선택적)
    await supabaseAdmin
      .from("reports")
      .delete()
      .eq("content_id", req.params.id);

    // 관리자 액션 로그
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "reset_reports",
      target_type: "content",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /admin/contents/:id/reset-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 특정 콘텐츠의 신고 상세 목록
app.get("/admin/contents/:id/reports", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("reports")
      .select("id, reason, detail, reporter_user_id, reporter_ip, created_at")
      .eq("content_id", req.params.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("GET /admin/contents/:id/reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    return res.json({ ok: true, items: data || [] });
  } catch (err) {
    console.error("GET /admin/contents/:id/reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ============================================================
// /admin/bingos — 빙고 관리 (목록 + 차단 + 삭제 + 신고)
// ============================================================
app.get("/admin/bingos", requireAdmin, async (req, res) => {
  try {
    const { q, sort, hidden, reported, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from("bingos")
      .select("id, title, description, visibility, status, is_hidden, hidden_reason, report_count, creator_id, play_count, complete_count, thumbnail_url, size, tags, created_at, updated_at, deleted_at", { count: "exact" })
      .is("deleted_at", null);

    if (hidden === "true") query = query.eq("is_hidden", true);
    else if (hidden === "false") query = query.eq("is_hidden", false);
    if (reported === "true") query = query.gt("report_count", 0);
    if (q && q.trim()) {
      const s = q.trim();
      query = query.or(`title.ilike.%${s}%,description.ilike.%${s}%`);
    }
    if (sort === "popular") query = query.order("complete_count", { ascending: false });
    else if (sort === "reports") query = query.order("report_count", { ascending: false });
    else query = query.order("created_at", { ascending: false });
    query = query.range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) {
      console.error("GET /admin/bingos error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    const ownerIds = [...new Set((data || []).map(c => c.creator_id).filter(Boolean))];
    let profilesMap = {};
    if (ownerIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles").select("id, nickname").in("id", ownerIds);
      if (profiles) profiles.forEach(p => { profilesMap[p.id] = p.nickname; });
    }
    const items = (data || []).map(c => ({
      ...c,
      type: "bingo",
      owner_id: c.creator_id,
      creator_name: profilesMap[c.creator_id] || c.creator_id?.slice(0, 8) || "(알 수 없음)",
    }));

    return res.json({ ok: true, items, pagination: {
      page: pageNum, limit: limitNum, total: count || 0, totalPages: Math.ceil((count || 0) / limitNum)
    }});
  } catch (err) {
    console.error("GET /admin/bingos:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.patch("/admin/bingos/:id/hide", requireAdmin, async (req, res) => {
  try {
    const { hidden, is_hidden, hidden_reason } = req.body;
    const update = { is_hidden: !!(hidden ?? is_hidden) };
    if (typeof hidden_reason === "string") update.hidden_reason = hidden_reason || null;
    const { error } = await supabaseAdmin.from("bingos").update(update).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/bingos/:id/hide:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.delete("/admin/bingos/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from("bingos")
      .update({ deleted_at: new Date().toISOString() }).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/bingos/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.post("/admin/bingos/:id/reset-reports", requireAdmin, async (req, res) => {
  try {
    await supabaseAdmin.from("bingo_reports").delete().eq("bingo_id", req.params.id);
    const { error } = await supabaseAdmin.from("bingos").update({ report_count: 0 }).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /admin/bingos/:id/reset-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/admin/bingos/:id/reports", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("bingo_reports").select("*").eq("bingo_id", req.params.id)
      .order("created_at", { ascending: false }).limit(100);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true, items: data || [] });
  } catch (err) {
    console.error("GET /admin/bingos/:id/reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ============================================================
// /admin/ptests — 심리테스트 관리
// ============================================================
app.get("/admin/ptests", requireAdmin, async (req, res) => {
  try {
    const { q, sort, hidden, reported, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from("personality_tests")
      .select("id, title, description, visibility, status, is_hidden, hidden_reason, report_count, creator_id, play_count, complete_count, thumbnail_url, tags, questions, results, created_at, updated_at, deleted_at", { count: "exact" })
      .is("deleted_at", null);

    if (hidden === "true") query = query.eq("is_hidden", true);
    else if (hidden === "false") query = query.eq("is_hidden", false);
    if (reported === "true") query = query.gt("report_count", 0);
    if (q && q.trim()) {
      const s = q.trim();
      query = query.or(`title.ilike.%${s}%,description.ilike.%${s}%`);
    }
    if (sort === "popular") query = query.order("complete_count", { ascending: false });
    else if (sort === "reports") query = query.order("report_count", { ascending: false });
    else query = query.order("created_at", { ascending: false });
    query = query.range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });

    const ownerIds = [...new Set((data || []).map(c => c.creator_id).filter(Boolean))];
    let profilesMap = {};
    if (ownerIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles").select("id, nickname").in("id", ownerIds);
      if (profiles) profiles.forEach(p => { profilesMap[p.id] = p.nickname; });
    }
    const items = (data || []).map(c => ({
      ...c,
      type: "ptest",
      owner_id: c.creator_id,
      q_count: Array.isArray(c.questions) ? c.questions.length : 0,
      r_count: Array.isArray(c.results) ? c.results.length : 0,
      creator_name: profilesMap[c.creator_id] || c.creator_id?.slice(0, 8) || "(알 수 없음)",
    }));

    return res.json({ ok: true, items, pagination: {
      page: pageNum, limit: limitNum, total: count || 0, totalPages: Math.ceil((count || 0) / limitNum)
    }});
  } catch (err) {
    console.error("GET /admin/ptests:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.patch("/admin/ptests/:id/hide", requireAdmin, async (req, res) => {
  try {
    const { hidden, is_hidden, hidden_reason } = req.body;
    const update = { is_hidden: !!(hidden ?? is_hidden) };
    if (typeof hidden_reason === "string") update.hidden_reason = hidden_reason || null;
    const { error } = await supabaseAdmin.from("personality_tests").update(update).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/ptests/:id/hide:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.delete("/admin/ptests/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from("personality_tests")
      .update({ deleted_at: new Date().toISOString() }).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/ptests/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.post("/admin/ptests/:id/reset-reports", requireAdmin, async (req, res) => {
  try {
    await supabaseAdmin.from("ptest_reports").delete().eq("test_id", req.params.id);
    const { error } = await supabaseAdmin.from("personality_tests").update({ report_count: 0 }).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /admin/ptests/:id/reset-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/admin/ptests/:id/reports", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("ptest_reports").select("*").eq("test_id", req.params.id)
      .order("created_at", { ascending: false }).limit(100);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true, items: data || [] });
  } catch (err) {
    console.error("GET /admin/ptests/:id/reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.delete("/admin/contents/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from("contents")
      .delete()
      .eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "delete",
      target_type: "content",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/contents/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.post("/admin/users/:userId/ban", requireAdmin, async (req, res) => {
  try {
    const { reason, expires_at } = req.body;
    // (2026-11-12) IP 차단 종류: all(기본·기존) / write / play / none, 댓글 일괄 삭제
    const ipScope = ["all", "write", "play", "none"].includes(req.body?.ip_scope) ? req.body.ip_scope : "all";
    const purge = !!req.body?.purge_comments;
    if (req.params.userId === req.user.id) return res.status(400).json({ ok: false, error: "CANNOT_BAN_SELF", reason: "자기 자신은 차단할 수 없어요." });
    const { data: target } = await supabaseAdmin.from("profiles").select("id, role").eq("id", req.params.userId).maybeSingle();
    if (target?.role === "admin") return res.status(400).json({ ok: false, error: "CANNOT_BAN_ADMIN", reason: "관리자 계정은 차단할 수 없어요." });
    // 기존 밴 제거 후 새로 생성 (중복 방지)
    await supabaseAdmin.from("bans").delete().eq("user_id", req.params.userId);
    // 이전 차단 때 걸었던 IP 차단도 정리 후 새 종류로 다시 검
    try { await supabaseAdmin.rpc("admin_ip_unban_user", { p_user: req.params.userId }); } catch (_) {}
    const { error } = await supabaseAdmin.from("bans").insert({
      user_id: req.params.userId,
      reason: reason || null,
      expires_at: expires_at || null,
      ip_scope: ipScope,
    });
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "ban",
      target_type: "user",
      target_id: req.params.userId,
      detail: JSON.stringify({ reason: reason || null, expires_at: expires_at || null, ip_scope: ipScope, purge }),
    });

    // 차단 회원의 기록된 IP 도 차단 (관리자가 쓴 IP 는 DB 함수가 제외)
    let ipCount = 0;
    try {
      const { data } = await supabaseAdmin.rpc("admin_ip_ban_user", { p_user: req.params.userId });
      ipCount = Number(data) || 0;
      await refreshBannedIps();
    } catch (e) {
      console.error("[IPBAN] ban ip error:", e?.message || e);
    }

    // 이미 연결된 소켓(멀티·채팅)도 끊기 — 본인 계정은 항상, IP는 전체/플레이 차단일 때만
    try {
      for (const sock of io.sockets.sockets.values()) {
        if (sock.user?.id === req.params.userId
            || ((ipScope === "all" || ipScope === "play") && isIpBannedFor("play", sock.handshake.headers, sock.handshake.address))) sock.disconnect(true);
      }
    } catch (_) {}

    // 댓글 일괄 삭제
    let purged = null;
    if (purge) {
      const { data: pr, error: pErr } = await supabaseAdmin.rpc("admin_purge_user_comments", { p_user: req.params.userId });
      if (pErr) console.error("[BAN] purge error:", pErr.message);
      else purged = pr;
    }

    return res.json({ ok: true, ip_count: ipCount, ip_scope: ipScope, purged });
  } catch (err) {
    console.error("POST /admin/users/:userId/ban:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.delete("/admin/users/:userId/ban", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from("bans")
      .delete()
      .eq("user_id", req.params.userId);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "unban",
      target_type: "user",
      target_id: req.params.userId,
    });

    try {
      await supabaseAdmin.rpc("admin_ip_unban_user", { p_user: req.params.userId });
      await refreshBannedIps();
    } catch (e) {
      console.error("[IPBAN] unban ip error:", e?.message || e);
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/users/:userId/ban:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/admin/bans", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("bans")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    // 닉네임 + 걸린 IP 수 + 만료 여부
    const ids = [...new Set((data || []).map(b => b.user_id).filter(Boolean))];
    const nick = {}, ipCnt = {};
    if (ids.length) {
      const { data: profs } = await supabaseAdmin.from("profiles").select("id, nickname, avatar_url").in("id", ids);
      for (const p of profs || []) nick[p.id] = p;
      const { data: ipRows } = await supabaseAdmin.from("ip_bans").select("user_id")
        .in("user_id", ids).or("expires_at.is.null,expires_at.gt." + new Date().toISOString());
      for (const r of ipRows || []) ipCnt[r.user_id] = (ipCnt[r.user_id] || 0) + 1;
    }
    const nowMs = Date.now();
    const items = (data || []).map(b => ({
      ...b,
      nickname: nick[b.user_id]?.nickname || null,
      avatar_url: nick[b.user_id]?.avatar_url || null,
      ip_ban_count: ipCnt[b.user_id] || 0,
      expired: !!(b.expires_at && new Date(b.expires_at).getTime() <= nowMs),
    }));
    return res.json({ ok: true, items });
  } catch (err) {
    console.error("GET /admin/bans:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 회원이 쓴 IP + 같은 IP를 쓴 다른 계정(부계정 의심) — 2026-11-12
app.get("/admin/users/:userId/ips", requireAdmin, async (req, res) => {
  try {
    const uid = req.params.userId;
    const { data: mine, error } = await supabaseAdmin.from("user_ips")
      .select("ip, first_seen, last_seen, hits").eq("user_id", uid).order("last_seen", { ascending: false }).limit(100);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    const ipList = (mine || []).map(r => r.ip);
    const nowIso = new Date().toISOString();
    let bansByIp = {}, others = [];
    if (ipList.length) {
      const { data: bans } = await supabaseAdmin.from("ip_bans").select("ip, scopes, expires_at")
        .in("ip", ipList).or("expires_at.is.null,expires_at.gt." + nowIso);
      for (const b of bans || []) bansByIp[b.ip] = b;
      const { data: alt } = await supabaseAdmin.from("user_ips").select("user_id, ip, last_seen")
        .in("ip", ipList).neq("user_id", uid).order("last_seen", { ascending: false }).limit(300);
      const byUser = new Map();
      for (const a of alt || []) {
        if (!byUser.has(a.user_id)) byUser.set(a.user_id, { user_id: a.user_id, ips: new Set(), last_seen: a.last_seen });
        byUser.get(a.user_id).ips.add(a.ip);
      }
      const altIds = [...byUser.keys()];
      if (altIds.length) {
        const [{ data: profs }, { data: altBans }] = await Promise.all([
          supabaseAdmin.from("profiles").select("id, nickname, role, created_at").in("id", altIds),
          supabaseAdmin.from("bans").select("user_id, expires_at").in("user_id", altIds),
        ]);
        const pm = new Map((profs || []).map(p => [p.id, p]));
        const bm = new Map((altBans || []).filter(b => !b.expires_at || b.expires_at > nowIso).map(b => [b.user_id, b]));
        others = altIds.map(id => {
          const u = byUser.get(id), p = pm.get(id);
          return { user_id: id, nickname: p?.nickname || "(알 수 없음)", role: p?.role || null, created_at: p?.created_at || null,
                   shared_ips: [...u.ips], last_seen: u.last_seen, is_banned: bm.has(id) };
        });
      }
    }
    return res.json({ ok: true,
      ips: (mine || []).map(r => ({ ...r, ban: bansByIp[r.ip] ? { scopes: bansByIp[r.ip].scopes, expires_at: bansByIp[r.ip].expires_at } : null,
                                    protected: isPrivateIp(r.ip) })),
      others });
  } catch (err) {
    console.error("GET /admin/users/:userId/ips:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 게스트 글·댓글 IP 조회 (관리자 커뮤니티 탭 등) { items: [{ table, id }] } → { map: { "table::id": ip } }
app.post("/admin/guest-ips", requireAdmin, async (req, res) => {
  try {
    const OK = ["content_comments", "tier_instance_comments", "community_comments", "community_posts", "tier_instances"];
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 500) : [];
    const pairs = items.filter(x => x && OK.includes(x.table) && typeof x.id === "string").map(x => [x.table, x.id]);
    const map = await fetchGuestCommentIps(pairs);
    return res.json({ ok: true, map: Object.fromEntries(map) });
  } catch (err) {
    console.error("POST /admin/guest-ips:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 유저 관리 (관리자)
// =========================

// 유저 목록 조회
app.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const { q, page = 1, limit = 30 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from("profiles")
      .select("id, nickname, avatar_url, role, created_at, updated_at", { count: "exact" });

    if (q && q.trim()) {
      query = query.ilike("nickname", `%${q.trim()}%`);
    }

    query = query.order("created_at", { ascending: false }).range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });

    // 밴 상태 일괄 조회
    const userIds = (data || []).map(u => u.id);
    let bansMap = {};
    if (userIds.length > 0) {
      const { data: bans } = await supabaseAdmin
        .from("bans")
        .select("user_id, reason, expires_at")
        .in("user_id", userIds);
      if (bans) {
        for (const b of bans) bansMap[b.user_id] = b;
      }
    }
    // IP 차단 개수
    const ipBanCount = {};
    const bannedIds = userIds.filter(id => bansMap[id]);
    if (bannedIds.length > 0) {
      const { data: ipRows } = await supabaseAdmin
        .from("ip_bans")
        .select("user_id")
        .in("user_id", bannedIds)
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString());
      for (const r of ipRows || []) ipBanCount[r.user_id] = (ipBanCount[r.user_id] || 0) + 1;
    }

    let items = (data || []).map(u => ({
      ...u,
      is_banned: !!bansMap[u.id],
      ban_reason: bansMap[u.id]?.reason || null,
      ban_expires_at: bansMap[u.id]?.expires_at || null,
      ip_ban_count: ipBanCount[u.id] || 0,
    }));

    // 밴 필터
    const banFilter = req.query.ban;
    if (banFilter === "banned") items = items.filter(u => u.is_banned);
    else if (banFilter === "normal") items = items.filter(u => !u.is_banned);

    return res.json({
      ok: true,
      items,
      total: count || 0,
      page: pageNum,
      totalPages: Math.ceil((count || 0) / limitNum),
    });
  } catch (err) {
    console.error("GET /admin/users:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 스트리머 채팅연동 사용 로그 조회 (운영자 전용)
//  query: platform(chzzk|soop|cime|all), q(닉/채널 검색), page, limit
app.get("/admin/streamer-log", requireAdmin, async (req, res) => {
  try {
    const { q, platform, page = 1, limit = 50 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from("streamer_chat_log")
      .select("*", { count: "exact" });

    if (platform && platform !== "all") query = query.eq("platform", platform);
    if (q && q.trim()) {
      // ★ or() 표현식을 깨뜨리는 쉼표/괄호 제거
      const term = q.trim().replace(/[,()]/g, " ").trim();
      if (term) query = query.or(`nickname.ilike.%${term}%,channel_id.ilike.%${term}%,host_nick.ilike.%${term}%`);
    }

    query = query.order("created_at", { ascending: false }).range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });

    // ── 고유 스트리머 수 (같은 닉네임은 몇 번을 하든 1명) ──
    //    현재 platform/q 필터를 그대로 반영. 닉네임 우선 dedup, 없으면 channel_id 폴백.
    let uniqueStreamers = 0;
    try {
      const seen = new Set();
      const BATCH = 1000;
      let from = 0;
      for (;;) {
        let uq = supabaseAdmin
          .from("streamer_chat_log")
          .select("nickname, channel_id");
        if (platform && platform !== "all") uq = uq.eq("platform", platform);
        if (q && q.trim()) {
          const term = q.trim().replace(/[,()]/g, " ").trim();
          if (term) uq = uq.or(`nickname.ilike.%${term}%,channel_id.ilike.%${term}%,host_nick.ilike.%${term}%`);
        }
        uq = uq.range(from, from + BATCH - 1);
        const { data: rows, error: uErr } = await uq;
        if (uErr || !rows) break;
        for (const r of rows) {
          const nick = (r.nickname || "").trim();
          const key = nick ? `n:${nick.toLowerCase()}` : (r.channel_id ? `c:${r.channel_id}` : "");
          if (key) seen.add(key);
        }
        if (rows.length < BATCH) break;
        from += BATCH;
      }
      uniqueStreamers = seen.size;
    } catch { uniqueStreamers = 0; }

    // ── 감각(방송 진단소)·상식 진단소 방송: 참여한 시청자 수 (이 페이지 행만, 실패해도 목록은 그대로) ──
    const items = data || [];
    try {
      const feelIds = [...new Set(items.filter((r) => r.platform === "feel" && r.content_mode === "bc" && r.channel_id).map((r) => r.channel_id))];
      const knowIds = [...new Set(items.filter((r) => r.platform === "know" && r.channel_id).map((r) => r.channel_id))];
      const gamelabIds = [...new Set(items.filter((r) => r.platform === "gamelab" && r.content_mode === "bc" && r.channel_id).map((r) => r.channel_id))];   // 게임 종합 방송
      const lingoIds = [...new Set(items.filter((r) => r.platform === "lingo" && r.content_mode === "bc" && r.channel_id).map((r) => r.channel_id))];   // 언어 진단소 방송
      const viewers = {};
      await Promise.all(gamelabIds.map(async (id) => { const { count: c, error: e } = await supabaseAdmin.from("gamelab_results").select("id", { count: "exact", head: true }).eq("bc_id", id).eq("is_streamer", false); if (!e && c != null) viewers["gamelab:" + id] = c; }));
      if (feelIds.length) {
        const { data: fb } = await supabaseAdmin.from("feel_broadcasts").select("id, status, final_stats").in("id", feelIds);
        const fin = new Map((fb || []).filter((r) => r.status === "final" && r.final_stats?.count != null).map((r) => [r.id, r.final_stats.count]));
        await Promise.all(feelIds.map(async (id) => {
          if (fin.has(id)) { viewers["feel:" + id] = fin.get(id); return; }
          const { count: c, error: e } = await supabaseAdmin.from("feel_bc_entries").select("bc_id", { count: "exact", head: true }).eq("bc_id", id).eq("flagged", false).eq("is_streamer", false);
          if (!e && c != null) viewers["feel:" + id] = c;
        }));
      }
      if (knowIds.length) {
        const { data: kb } = await supabaseAdmin.from("know_broadcasts").select("id, summary").in("id", knowIds);
        const saved = new Map((kb || []).map((r) => [r.id, r]));
        for (const id of knowIds) {
          const s = saved.get(id)?.summary?.players;
          const n = kbcLivePlayers(id) ?? (typeof s === "number" ? s : null);
          if (n != null) viewers["know:" + id] = n;
        }
      }
      if (lingoIds.length) {
        const { data: lb } = await supabaseAdmin.from("lingo_broadcasts").select("id, summary").in("id", lingoIds);
        const saved = new Map((lb || []).map((r) => [r.id, r]));
        for (const id of lingoIds) { const s = saved.get(id)?.summary?.players; const n = lbcLivePlayers(id) ?? (typeof s === "number" ? s : null); if (n != null) viewers["lingo:" + id] = n; }
      }
      for (const r of items) { const v = viewers[r.platform + ":" + r.channel_id]; if (v != null) r.viewer_count = v; }
    } catch (e) { console.warn("[streamer-log] viewer count", e?.message); }

    return res.json({
      ok: true,
      items,
      total: count || 0,
      uniqueStreamers,
      page: pageNum,
      totalPages: Math.ceil((count || 0) / limitNum),
    });
  } catch (err) {
    console.error("GET /admin/streamer-log:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 스트리머별 사용 횟수 집계 (운영자 전용) — "총 N명" 카운트 클릭 시 "누가 몇 번 썼는지" 리스트.
//  dedup 규칙은 /admin/streamer-log 의 uniqueStreamers 와 동일(닉네임 우선, 없으면 channel_id) → 리스트 길이 == 총 N명.
//  query: platform(chzzk|soop|cime|all), q (streamer-log 와 동일 필터 반영)
app.get("/admin/streamer-log/by-streamer", requireAdmin, async (req, res) => {
  try {
    const { q, platform } = req.query;
    const map = new Map(); // key -> { platform, nickname, channel_id, uses, lastUsed }
    const BATCH = 1000;
    let from = 0;
    for (;;) {
      let uq = supabaseAdmin
        .from("streamer_chat_log")
        .select("platform, nickname, channel_id, created_at");
      if (platform && platform !== "all") uq = uq.eq("platform", platform);
      if (q && q.trim()) {
        const term = q.trim().replace(/[,()]/g, " ").trim();
        if (term) uq = uq.or(`nickname.ilike.%${term}%,channel_id.ilike.%${term}%,host_nick.ilike.%${term}%`);
      }
      uq = uq.order("created_at", { ascending: false }).range(from, from + BATCH - 1);
      const { data: rows, error } = await uq;
      if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
      if (!rows || rows.length === 0) break;
      for (const r of rows) {
        const nick = (r.nickname || "").trim();
        const key = nick ? `n:${nick.toLowerCase()}` : (r.channel_id ? `c:${r.channel_id}` : "");
        if (!key) continue;
        const cur = map.get(key);
        if (cur) {
          cur.uses += 1;
          if (r.created_at && (!cur.lastUsed || r.created_at > cur.lastUsed)) cur.lastUsed = r.created_at;
        } else {
          // rows 는 created_at desc 정렬 → 첫 등장이 최신 닉/플랫폼 = 대표값
          map.set(key, {
            platform: r.platform || null,
            nickname: r.nickname || null,
            channel_id: r.channel_id || null,
            uses: 1,
            lastUsed: r.created_at || null,
          });
        }
      }
      if (rows.length < BATCH) break;
      from += BATCH;
    }
    const streamers = [...map.values()].sort(
      (a, b) => b.uses - a.uses || String(b.lastUsed || "").localeCompare(String(a.lastUsed || ""))
    );
    return res.json({ ok: true, streamers, total: streamers.length });
  } catch (err) {
    console.error("GET /admin/streamer-log/by-streamer:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 스트리머 로그 1행 삭제 (운영자 전용) — 실험/테스트로 쌓인 기록을 admin에서 직접 정리.
//  로그 테이블 한 행만 지움 → 콘텐츠/멀티/채팅수집 등 다른 데이터엔 영향 없음(순수 기록용 테이블).
app.delete("/admin/streamer-log/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ ok: false, error: "MISSING_ID" });
    const { error } = await supabaseAdmin
      .from("streamer_chat_log")
      .delete()
      .eq("id", id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/streamer-log/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 닉네임 강제변경
app.patch("/admin/users/:userId/nickname", requireAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { nickname } = req.body;

    // 유효성 검사
    if (!nickname || typeof nickname !== "string") {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "닉네임을 입력해주세요." });
    }

    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "닉네임은 2~20자여야 합니다." });
    }

    const NICK_RE = /^[\w가-힣\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\u3005][\w가-힣\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\u3005.\- ]*[\w가-힣\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\u3005]$/;
    if (!NICK_RE.test(trimmed)) {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "한글/영문/숫자, 공백(1칸), _, -, . 만 사용 가능 (맨앞·맨뒤 특수문자/공백 불가)" });
    }
    if (isReservedNick(trimmed)) return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "사용할 수 없는 닉네임입니다." });
    if (/  /.test(trimmed)) {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "연속 공백은 사용할 수 없습니다." });
    }

    // 중복 체크 (본인 제외, normalize 기준)
    const normalizedAdmin = trimmed.replace(/\s+/g, " ").toLowerCase();
    let existingAdmin = null;
    try {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("nickname_normalized", normalizedAdmin)
        .neq("id", userId)
        .limit(1);
      existingAdmin = data;
    } catch (_) {
      // nickname_normalized 컬럼 없으면 ilike fallback
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("nickname", trimmed)
        .neq("id", userId)
        .limit(1);
      existingAdmin = data;
    }

    if (existingAdmin && existingAdmin.length > 0) {
      return res.status(409).json({ ok: false, error: "DUPLICATE_NICKNAME", reason: "이미 사용 중인 닉네임입니다." });
    }

    // 기존 닉네임 조회 (로그용)
    const { data: oldProfile } = await supabaseAdmin
      .from("profiles")
      .select("nickname")
      .eq("id", userId)
      .maybeSingle();

    const oldNickname = oldProfile?.nickname || "(없음)";

    // 닉네임 업데이트
    const { error: updateErr } = await supabaseAdmin
      .from("profiles")
      .update({ nickname: trimmed, updated_at: new Date().toISOString() })
      .eq("id", userId);

    if (updateErr) {
      return res.status(500).json({ ok: false, error: "DB_ERROR", detail: updateErr.message });
    }

    // 변경 로그 기록
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "nickname_change",
      target_type: "user",
      target_id: userId,
      detail: JSON.stringify({ old: oldNickname, new: trimmed }),
    });

    console.log(`[ADMIN] nickname_change: user=${userId} "${oldNickname}" → "${trimmed}" by admin=${req.user.id}`);

    return res.json({ ok: true, old_nickname: oldNickname, new_nickname: trimmed });
  } catch (err) {
    console.error("PATCH /admin/users/:userId/nickname:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ── 닉네임 중복 체크 (로그인 불필요) ──
app.get("/nickname/check", async (req, res) => {
  try {
    const raw = req.query.nickname;
    if (!raw || typeof raw !== "string") {
      return res.status(400).json({ ok: false, available: false, reason: "EMPTY" });
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return res.status(400).json({ ok: false, available: false, reason: "EMPTY" });
    }
    if (isReservedNick(trimmed)) return res.json({ ok: true, available: false, reason: "RESERVED" });

    // normalize: trim + collapse spaces + lower
    const normalized = trimmed.replace(/\s+/g, " ").toLowerCase();

    // exclude_user_id: 본인 제외 (닉네임 변경 시)
    const excludeId = req.query.exclude_user_id || null;

    let query = supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("nickname", normalized)
      .limit(1);

    // ilike는 대소문자 무시하지만 공백 normalize는 안 됨
    // nickname_normalized generated column 이 있으면 그것 사용
    // 우선 nickname_normalized 컬럼 사용 시도, 없으면 ilike fallback
    let existing = null;
    try {
      let q = supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("nickname_normalized", normalized)
        .limit(1);
      if (excludeId) q = q.neq("id", excludeId);
      const { data } = await q;
      existing = data;
    } catch (_) {
      // nickname_normalized 컬럼이 아직 없을 수 있음 → ilike fallback
      let q = supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("nickname", trimmed)
        .limit(1);
      if (excludeId) q = q.neq("id", excludeId);
      const { data } = await q;
      existing = data;
    }

    const available = !existing || existing.length === 0;
    return res.json({ ok: true, available, ...(available ? {} : { reason: "DUPLICATE" }) });
  } catch (err) {
    console.error("GET /nickname/check error:", err);
    return res.status(500).json({ ok: false, available: false, reason: "INTERNAL_ERROR" });
  }
});

// ── 일반 유저 닉네임 변경 (인증 필요) ──
app.patch("/profile/nickname", requireAuth, async (req, res) => {
  try {
    const userId = req.user.id || req.user.sub;
    const { nickname } = req.body;

    // 유효성 검사
    if (!nickname || typeof nickname !== "string") {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "닉네임을 입력해주세요." });
    }

    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 10) {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "닉네임은 2~10자여야 합니다." });
    }

    const NICK_RE = /^[\w가-힣\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\u3005]+$/;
    if (isReservedNick(trimmed)) return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "사용할 수 없는 닉네임입니다." });
    if (!NICK_RE.test(trimmed)) {
      return res.status(400).json({ ok: false, error: "INVALID_NICKNAME", reason: "한글, 일본어, 한자, 영문, 숫자, _ 만 사용할 수 있습니다." });
    }

    // normalize: trim + collapse spaces + lower
    const normalized = trimmed.replace(/\s+/g, " ").toLowerCase();

    // 중복 체크 (본인 제외) — nickname_normalized 컬럼 우선, fallback ilike
    let existing = null;
    try {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("nickname_normalized", normalized)
        .neq("id", userId)
        .limit(1);
      existing = data;
    } catch (_) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("nickname", trimmed)
        .neq("id", userId)
        .limit(1);
      existing = data;
    }

    if (existing && existing.length > 0) {
      return res.status(409).json({ ok: false, error: "DUPLICATE_NICKNAME", reason: "이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해 주세요." });
    }

    // DB 업데이트
    const { error: updateErr } = await supabaseAdmin
      .from("profiles")
      .update({ nickname: trimmed, updated_at: new Date().toISOString() })
      .eq("id", userId);

    if (updateErr) {
      // unique constraint 위반 (race condition 방어)
      if (updateErr.code === "23505" || (updateErr.message || "").includes("unique")) {
        return res.status(409).json({ ok: false, error: "DUPLICATE_NICKNAME", reason: "이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해 주세요." });
      }
      return res.status(500).json({ ok: false, error: "DB_ERROR", detail: updateErr.message });
    }

    console.log(`[PROFILE] nickname_change: user=${userId} → "${trimmed}"`);
    return res.json({ ok: true, nickname: trimmed });
  } catch (err) {
    console.error("PATCH /profile/nickname error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 아바타 강제변경 (업로드 또는 초기화)
app.patch("/admin/users/:userId/avatar", requireAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { action, imageBase64, mimeType } = req.body;
    // action: "upload" | "reset"

    // 기존 avatar_url 조회 (로그용)
    const { data: oldProfile } = await supabaseAdmin
      .from("profiles")
      .select("avatar_url")
      .eq("id", userId)
      .maybeSingle();
    const oldAvatarUrl = oldProfile?.avatar_url || null;

    let newAvatarUrl = null;

    if (action === "reset") {
      // 프로필 이미지 초기화 (null로)
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ avatar_url: null, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });

      // Storage에서 기존 파일 삭제 시도 (실패해도 무시)
      try {
        const exts = ["jpg", "jpeg", "png", "webp", "gif"];
        const paths = exts.map(ext => `${userId}/avatar.${ext}`);
        await supabaseAdmin.storage.from("avatars").remove(paths);
      } catch (_) { /* ignore */ }

    } else if (action === "upload") {
      if (!imageBase64 || !mimeType) {
        return res.status(400).json({ ok: false, error: "MISSING_IMAGE", reason: "이미지 데이터가 없습니다." });
      }

      // mime → ext (HEIC/HEIF는 모바일 브라우저가 JPEG으로 변환하므로 jpeg 취급)
      const MIME_EXT = {
        "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
        "image/heic": "jpg", "image/heif": "jpg"
      };
      const ext = MIME_EXT[mimeType];
      if (!ext) {
        return res.status(400).json({ ok: false, error: "INVALID_TYPE", reason: "PNG, JPG, WebP, GIF만 지원합니다." });
      }

      // base64 → Buffer
      const buffer = Buffer.from(imageBase64, "base64");
      if (buffer.length > 2 * 1024 * 1024) {
        return res.status(400).json({ ok: false, error: "TOO_LARGE", reason: "이미지는 2MB 이하여야 합니다." });
      }

      const path = `${userId}/avatar.${ext}`;

      // supabaseAdmin (service_role) 으로 업로드 — RLS 우회
      const { error: upErr } = await supabaseAdmin.storage
        .from("avatars")
        .upload(path, buffer, {
          cacheControl: "3600",
          contentType: mimeType,
          upsert: true,
        });
      if (upErr) {
        return res.status(500).json({ ok: false, error: "UPLOAD_ERROR", detail: upErr.message });
      }

      // public URL
      const { data: urlData } = supabaseAdmin.storage
        .from("avatars")
        .getPublicUrl(path);
      newAvatarUrl = urlData?.publicUrl ? `${urlData.publicUrl}?t=${Date.now()}` : null;

      if (!newAvatarUrl) {
        return res.status(500).json({ ok: false, error: "URL_ERROR", reason: "public URL 생성 실패" });
      }

      // DB 업데이트
      const { error: dbErr } = await supabaseAdmin
        .from("profiles")
        .update({ avatar_url: newAvatarUrl, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (dbErr) {
        return res.status(500).json({ ok: false, error: "DB_ERROR", detail: dbErr.message });
      }

    } else {
      return res.status(400).json({ ok: false, error: "INVALID_ACTION", reason: "action은 'upload' 또는 'reset'이어야 합니다." });
    }

    // admin_actions 로그
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "avatar_change",
      target_type: "user",
      target_id: userId,
      detail: JSON.stringify({
        action,
        old_avatar_url: oldAvatarUrl,
        new_avatar_url: newAvatarUrl,
      }),
    });

    console.log(`[ADMIN] avatar_change: user=${userId} action=${action} by admin=${req.user.id}`);

    return res.json({ ok: true, action, new_avatar_url: newAvatarUrl });
  } catch (err) {
    console.error("PATCH /admin/users/:userId/avatar:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 관리자 운영 알림 발송
// =========================
// 운영 알림 첨부 사진 업로드 (한 장씩) → public URL 반환
//   저장: ugc-media/admin-notice/{adminId}/... (storage-cleanup은 본인 경로만 지우므로 유저가 못 지움)
const NOTI_IMAGE_MAX = 4;
const NOTI_IMAGE_PREFIX_RE = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/ugc-media\/admin-notice\/[^?#\s]+$/i;
app.post("/admin/notify-image", requireAdmin, async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body || {};
    const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
    let ext = MIME_EXT[mimeType];
    if (!imageBase64 || typeof imageBase64 !== "string" || !ext) {
      return res.status(400).json({ ok: false, error: "INVALID_IMAGE", reason: "PNG, JPG, WebP, GIF만 지원합니다." });
    }
    let buffer = Buffer.from(imageBase64, "base64");
    if (!buffer.length || buffer.length > 3.5 * 1024 * 1024) {
      return res.status(400).json({ ok: false, error: "TOO_LARGE", reason: "사진은 3.5MB 이하여야 합니다." });
    }
    let contentType = mimeType;
    const cmp = await _compressProxyImage(buffer);
    if (cmp) { buffer = cmp.buffer; ext = cmp.ext; contentType = cmp.contentType; }

    const adminId = req.user.id || req.user.sub || "admin";
    const storagePath = `admin-notice/${adminId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("ugc-media")
      .upload(storagePath, buffer, { contentType, cacheControl: "public, max-age=31536000", upsert: false });
    if (upErr) {
      console.error("[notify-image] upload error:", upErr.message);
      return res.status(500).json({ ok: false, error: "UPLOAD_ERROR", reason: "사진 업로드 실패" });
    }
    const { data: urlData } = supabaseAdmin.storage.from("ugc-media").getPublicUrl(storagePath);
    if (!urlData?.publicUrl) return res.status(500).json({ ok: false, error: "URL_ERROR", reason: "사진 주소 생성 실패" });
    return res.json({ ok: true, url: urlData.publicUrl });
  } catch (err) {
    console.error("POST /admin/notify-image:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.post("/admin/users/:userId/notify", requireAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { title, message, type, related_url } = req.body;
    // 첨부 사진 (선택, 최대 4장, 우리 저장소 admin-notice 경로만)
    let imageUrls = [];
    if (req.body.image_urls != null) {
      if (!Array.isArray(req.body.image_urls) || req.body.image_urls.length > NOTI_IMAGE_MAX
        || !req.body.image_urls.every(u => typeof u === "string" && u.length <= 500 && NOTI_IMAGE_PREFIX_RE.test(u))) {
        return res.status(400).json({ ok: false, error: "INVALID_IMAGES", reason: `사진은 최대 ${NOTI_IMAGE_MAX}장, 이 창에서 올린 것만 가능합니다.` });
      }
      imageUrls = req.body.image_urls;
    }

    // 유효성 검사: 제목
    if (!title || typeof title !== "string" || title.trim().length < 1 || title.trim().length > 200) {
      return res.status(400).json({ ok: false, error: "INVALID_TITLE", reason: "제목은 1~200자여야 합니다." });
    }
    // 유효성 검사: 내용
    if (!message || typeof message !== "string" || message.trim().length < 1 || message.trim().length > 2000) {
      return res.status(400).json({ ok: false, error: "INVALID_MESSAGE", reason: "내용은 1~2000자여야 합니다." });
    }
    // 유효성 검사: 유형
    const VALID_TYPES = ["warning", "report", "request", "notice"];
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ ok: false, error: "INVALID_TYPE", reason: "유효하지 않은 알림 유형입니다." });
    }
    // 유효성 검사: related_url (선택값, 있으면 같은 사이트 링크만 허용)
    if (related_url) {
      if (typeof related_url !== "string" || related_url.trim().length > 500) {
        return res.status(400).json({ ok: false, error: "INVALID_URL", reason: "링크는 500자 이하여야 합니다." });
      }
      const trimmedUrl = related_url.trim();
      // 상대경로(/xxx) 또는 playduo.kr 도메인만 허용
      const isRelative = trimmedUrl.startsWith("/");
      const isOwnDomain = /^https?:\/\/(www\.)?playduo\.kr(\/|$)/i.test(trimmedUrl);
      if (!isRelative && !isOwnDomain) {
        return res.status(400).json({ ok: false, error: "INVALID_URL", reason: "같은 사이트 링크(playduo.kr 또는 /경로)만 허용됩니다." });
      }
    }

    // 수신자 존재 확인
    const { data: recipient } = await supabaseAdmin
      .from("profiles")
      .select("id, nickname")
      .eq("id", userId)
      .maybeSingle();

    if (!recipient) {
      return res.status(404).json({ ok: false, error: "USER_NOT_FOUND", reason: "해당 유저를 찾을 수 없습니다." });
    }

    // 알림 INSERT (service_role → RLS bypass)
    const { data: noti, error: insertErr } = await supabaseAdmin
      .from("admin_notifications")
      .insert({
        recipient_user_id: userId,
        title: title.trim(),
        message: message.trim(),
        type,
        related_url: related_url ? related_url.trim() : null,
        ...(imageUrls.length ? { image_urls: imageUrls } : {}),
        sent_by_admin_id: req.user.id,
      })
      .select("id")
      .single();

    if (insertErr) {
      console.error("admin_notifications insert error:", insertErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR", detail: insertErr.message });
    }

    // admin_actions 로그 기록
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "send_notification",
      target_type: "user",
      target_id: userId,
      detail: JSON.stringify({
        notification_id: noti.id,
        title: title.trim(),
        type,
        image_count: imageUrls.length,
        recipient_nickname: recipient.nickname,
      }),
    });

    console.log(`[ADMIN] send_notification: to=${userId}(${recipient.nickname}) type=${type} title="${title.trim()}" by admin=${req.user.id}`);

    return res.json({ ok: true, notification_id: noti.id });
  } catch (err) {
    console.error("POST /admin/users/:userId/notify:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 티어메이커 관리자 API
// =========================

// 티어 템플릿 목록 (관리자)
app.get("/admin/tier-templates", requireAdmin, async (req, res) => {
  try {
    const {
      q,
      visibility,   // public | private | all
      hidden,        // all | true | false
      reported,      // "true" → report_count > 0
      sort,          // newest | popular | reports
      page = 1,
      limit = 20,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from("tier_templates")
      .select("id, title, description, tags, cards, is_public, creator_id, play_count, report_count, is_hidden, hidden_reason, deleted_at, created_at, updated_at", { count: "exact" });

    if (visibility === "public") {
      query = query.eq("is_public", true);
    } else if (visibility === "private") {
      query = query.eq("is_public", false);
    }

    if (hidden === "true") {
      query = query.eq("is_hidden", true);
    } else if (hidden === "false") {
      query = query.eq("is_hidden", false);
    }

    if (reported === "true") {
      query = query.gt("report_count", 0);
    }

    if (q && q.trim()) {
      const searchTerm = q.trim();
      // 태그는 cs(완전일치·대소문자 구분)라 원문/소문자/대문자 변형을 모두 OR로 검색
      const tagVariants = [...new Set([searchTerm, searchTerm.toLowerCase(), searchTerm.toUpperCase()])];
      const tagConds = tagVariants.map(v => `tags.cs.{${v}}`).join(",");
      query = query.or(`title.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%,${tagConds}`);
    }

    if (sort === "popular") {
      query = query.order("play_count", { ascending: false });
    } else if (sort === "reports") {
      query = query.order("report_count", { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    query = query.range(offset, offset + limitNum - 1);

    const { data, error, count } = await query;
    if (error) {
      console.error("GET /admin/tier-templates query error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // creator_id → profiles 닉네임 조회
    // profiles PK는 id (= auth.users.id), user_id 컬럼은 존재하지 않음
    const creatorIds = [...new Set((data || []).map(t => t.creator_id).filter(Boolean))];
    let profilesMap = {};
    if (creatorIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, nickname")
        .in("id", creatorIds);
      if (profiles) {
        profiles.forEach(p => { profilesMap[p.id] = p.nickname; });
      }
    }

    // 우선순위: profiles.nickname → creator_id 앞 8자리 → (알 수 없음)
    const items = (data || []).map(t => ({
      ...t,
      creator_name: profilesMap[t.creator_id] || t.creator_id?.slice(0, 8) || "(알 수 없음)",
    }));

    return res.json({
      ok: true,
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limitNum),
      },
    });
  } catch (err) {
    console.error("GET /admin/tier-templates:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 템플릿 공개 상태 토글 (관리자)
app.patch("/admin/tier-templates/:id", requireAdmin, async (req, res) => {
  try {
    const { is_public } = req.body;
    if (typeof is_public !== "boolean") {
      return res.status(400).json({ ok: false, error: "is_public must be boolean" });
    }

    const { error } = await supabaseAdmin
      .from("tier_templates")
      .update({ is_public })
      .eq("id", req.params.id);

    if (error) {
      console.error("PATCH /admin/tier-templates/:id error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: is_public ? "tier_make_public" : "tier_make_private",
      target_type: "tier_template",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-templates/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 템플릿 숨김/해제 (관리자)
app.patch("/admin/tier-templates/:id/hide", requireAdmin, async (req, res) => {
  try {
    const { is_hidden, hidden_reason } = req.body;
    if (typeof is_hidden !== "boolean") {
      return res.status(400).json({ ok: false, error: "is_hidden must be boolean" });
    }

    const update = { is_hidden };
    if (is_hidden) {
      update.hidden_reason = hidden_reason || "관리자 숨김 처리";
    } else {
      update.hidden_reason = null;
    }

    const { error } = await supabaseAdmin
      .from("tier_templates")
      .update(update)
      .eq("id", req.params.id);

    if (error) {
      console.error("PATCH /admin/tier-templates/:id/hide error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: is_hidden ? "tier_template_hide" : "tier_template_unhide",
      target_type: "tier_template",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-templates/:id/hide:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 템플릿 신고 내역 조회 (관리자)
app.get("/admin/tier-templates/:id/reports", requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("tier_reports")
      .select("id, reason, detail, status, reporter_user_id, reporter_ip, created_at")
      .eq("target_type", "tier_template")
      .eq("target_id", req.params.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("GET /admin/tier-templates/:id/reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // reporter_user_id → nickname lookup (profiles PK = id)
    const reporterIds = [...new Set((data || []).map(r => r.reporter_user_id).filter(Boolean))];
    let profilesMap = {};
    if (reporterIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, nickname")
        .in("id", reporterIds);
      if (profiles) {
        profiles.forEach(p => { profilesMap[p.id] = p.nickname; });
      }
    }

    const items = (data || []).map(r => ({
      ...r,
      reporter_name: r.reporter_user_id ? (profilesMap[r.reporter_user_id] || r.reporter_user_id.slice(0, 8)) : `게스트${r.reporter_ip ? " · " + r.reporter_ip : ""}`,
    }));

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("GET /admin/tier-templates/:id/reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 템플릿 신고 초기화 (관리자)
app.post("/admin/tier-templates/:id/reset-reports", requireAdmin, async (req, res) => {
  try {
    // 신고 레코드 삭제
    const { error: delErr } = await supabaseAdmin
      .from("tier_reports")
      .delete()
      .eq("target_type", "tier_template")
      .eq("target_id", req.params.id);

    if (delErr) {
      console.error("POST /admin/tier-templates/:id/reset-reports delete error:", delErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // report_count 0으로 리셋
    const { error: updErr } = await supabaseAdmin
      .from("tier_templates")
      .update({ report_count: 0 })
      .eq("id", req.params.id);

    if (updErr) {
      console.error("POST /admin/tier-templates/:id/reset-reports update error:", updErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "tier_template_reset_reports",
      target_type: "tier_template",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /admin/tier-templates/:id/reset-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 템플릿 삭제 (관리자) — FK CASCADE로 instances/plays 자동 정리
app.delete("/admin/tier-templates/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from("tier_templates")
      .delete()
      .eq("id", req.params.id);

    if (error) {
      console.error("DELETE /admin/tier-templates/:id error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "delete",
      target_type: "tier_template",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/tier-templates/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 티어 템플릿 공식 승격 (관리자 전용)
// body: { category, sort_order?, featured? }
// 원본을 참조하지 않고 새 row 복사본을 만든다 (snapshot).
// 원본은 손대지 않는다.
// =========================
app.post("/admin/tier-templates/:id/promote", requireAdmin, async (req, res) => {
  try {
    const srcId = String(req.params.id || "");
    const { category, sort_order, featured } = req.body || {};
    if (!srcId) return res.status(400).json({ ok: false, error: "MISSING_ID" });
    if (!category) return res.status(400).json({ ok: false, error: "MISSING_CATEGORY" });
    const ALLOWED_CATEGORIES = ["상황극","자리배치","빙고","사분면","매칭","게임/애니","연애/밈","조직도/포지션"];
    if (!ALLOWED_CATEGORIES.includes(category)) {
      return res.status(400).json({ ok: false, error: "INVALID_CATEGORY" });
    }

    // 1) 원본 조회
    const { data: src, error: selErr } = await supabaseAdmin
      .from("tier_templates")
      .select("*")
      .eq("id", srcId)
      .single();
    if (selErr || !src) {
      console.error("[promote] src select fail:", selErr);
      return res.status(404).json({ ok: false, error: "SRC_NOT_FOUND" });
    }

    // 2) 복사본 INSERT (참조 X, 새 row)
    const payload = {
      creator_id: req.user.id,        // 공식 템플릿의 creator는 승격 관리자
      title: src.title,
      description: src.description,
      tags: src.tags,
      cards: src.cards,
      base_tiers: src.base_tiers,
      board_type: src.board_type || "tier",
      board_config: src.board_config,
      board_items: src.board_items,
      thumbnail_url: src.thumbnail_url,
      is_public: true,
      is_official_template: true,
      official_category: category,
      official_sort_order: Number.isInteger(sort_order) ? sort_order : 0,
      official_featured: !!featured,
      source_template_id: src.id,
    };

    const { data: created, error: insErr } = await supabaseAdmin
      .from("tier_templates")
      .insert(payload)
      .select("id, title, board_type, is_official_template, official_category, official_featured")
      .single();
    if (insErr) {
      console.error("[promote] insert fail:", insErr);
      return res.status(500).json({ ok: false, error: "DB_ERROR", detail: insErr.message });
    }

    // 3) audit log
    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "promote_official",
      target_type: "tier_template",
      target_id: srcId,
      detail: JSON.stringify({ new_template_id: created.id, category, featured: !!featured }),
    }).then(() => {}).catch(() => {});

    return res.json({ ok: true, new_template_id: created.id, template: created });
  } catch (err) {
    console.error("POST /admin/tier-templates/:id/promote:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공식 템플릿 토글 (이미 공식인 row의 featured/sort/해제)
app.patch("/admin/tier-templates/:id/official", requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || "");
    const { is_official_template, official_category, official_sort_order, official_featured } = req.body || {};
    const patch = {};
    if (typeof is_official_template === "boolean") patch.is_official_template = is_official_template;
    if (typeof official_category === "string") patch.official_category = official_category;
    if (Number.isInteger(official_sort_order)) patch.official_sort_order = official_sort_order;
    if (typeof official_featured === "boolean") patch.official_featured = official_featured;
    if (!Object.keys(patch).length) return res.status(400).json({ ok: false, error: "NO_FIELDS" });

    const { error } = await supabaseAdmin
      .from("tier_templates")
      .update(patch)
      .eq("id", id);
    if (error) {
      console.error("[official PATCH] error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: "set_official",
      target_type: "tier_template",
      target_id: id,
      detail: JSON.stringify(patch),
    }).then(() => {}).catch(() => {});

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-templates/:id/official:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 티어 신고 관리자 API
// =========================

// 티어 신고 목록 (그룹화: target_id별)
app.get("/admin/tier-reports", requireAdmin, async (req, res) => {
  try {
    const { targetType, status: filterStatus } = req.query;

    let query = supabaseAdmin
      .from("tier_reports")
      .select("*")
      .order("created_at", { ascending: false });

    if (targetType) query = query.eq("target_type", targetType);
    if (filterStatus && filterStatus !== "all") query = query.eq("status", filterStatus);

    const { data, error } = await query;
    if (error) {
      console.error("GET /admin/tier-reports error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // target_id별 그룹화 + 요약
    const groups = {};
    for (const r of (data || [])) {
      const key = `${r.target_type}:${r.target_id}`;
      if (!groups[key]) {
        groups[key] = {
          target_type: r.target_type,
          target_id: r.target_id,
          report_count: 0,
          first_reported_at: r.created_at,
          last_reported_at: r.created_at,
          statuses: [],
          reports: [],
        };
      }
      groups[key].report_count++;
      groups[key].reports.push(r);
      groups[key].statuses.push(r.status);
      if (new Date(r.created_at) < new Date(groups[key].first_reported_at)) {
        groups[key].first_reported_at = r.created_at;
      }
      if (new Date(r.created_at) > new Date(groups[key].last_reported_at)) {
        groups[key].last_reported_at = r.created_at;
      }
    }

    // 대상 정보 가져오기
    const battleIds = [];
    const templateIds = [];
    for (const g of Object.values(groups)) {
      if (g.target_type === "tier_battle") battleIds.push(g.target_id);
      else if (g.target_type === "tier_template") templateIds.push(g.target_id);
    }

    // 싸움터 (tier_instances) 미리보기
    let instancesMap = {};
    if (battleIds.length > 0) {
      const { data: instances } = await supabaseAdmin
        .from("tier_instances")
        .select("id, template_id, user_id, guest_name, tiers, placements, is_hidden, deleted_at, created_at, tier_templates(id, title, cards)")
        .in("id", battleIds);
      if (instances) {
        for (const inst of instances) instancesMap[inst.id] = inst;
      }
    }

    // 템플릿 미리보기
    let templatesMap = {};
    if (templateIds.length > 0) {
      const { data: templates } = await supabaseAdmin
        .from("tier_templates")
        .select("id, title, cards, creator_id, is_public, report_count, created_at")
        .in("id", templateIds);
      if (templates) {
        for (const t of templates) templatesMap[t.id] = t;
      }
    }

    // 프로필 닉네임 조회
    const userIds = new Set();
    for (const inst of Object.values(instancesMap)) if (inst.user_id) userIds.add(inst.user_id);
    for (const t of Object.values(templatesMap)) if (t.creator_id) userIds.add(t.creator_id);
    for (const r of (data || [])) if (r.reporter_user_id) userIds.add(r.reporter_user_id);

    let profilesMap = {};
    if (userIds.size > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, nickname")
        .in("id", [...userIds]);
      if (profiles) {
        for (const p of profiles) profilesMap[p.id] = p.nickname;
      }
    }

    // 최종 조합
    const items = Object.values(groups).map(g => {
      let preview = null;
      if (g.target_type === "tier_battle") {
        const inst = instancesMap[g.target_id];
        if (inst) {
          preview = {
            template_title: inst.tier_templates?.title || "",
            template_cards: inst.tier_templates?.cards || [],
            tiers: inst.tiers,
            placements: inst.placements,
            creator_name: profilesMap[inst.user_id] || inst.user_id?.slice(0, 8) || (inst.guest_name ? `${inst.guest_name}(게스트)` : "-"),
            is_hidden: inst.is_hidden,
            deleted_at: inst.deleted_at,
            created_at: inst.created_at,
          };
        }
      } else if (g.target_type === "tier_template") {
        const tpl = templatesMap[g.target_id];
        if (tpl) {
          preview = {
            title: tpl.title,
            cards: tpl.cards,
            creator_name: profilesMap[tpl.creator_id] || tpl.creator_id?.slice(0, 8) || "-",
            is_public: tpl.is_public,
            report_count: tpl.report_count,
            created_at: tpl.created_at,
          };
        }
      }

      // 개별 신고에 닉네임 추가
      const reports = g.reports.map(r => ({
        ...r,
        reporter_name: r.reporter_user_id ? (profilesMap[r.reporter_user_id] || r.reporter_user_id.slice(0, 8)) : `게스트${r.reporter_ip ? " · " + r.reporter_ip : ""}`,
      }));

      // 그룹 상태: open이 하나라도 있으면 open
      const groupStatus = g.statuses.includes("open") ? "open" : (g.statuses.includes("resolved") ? "resolved" : "ignored");

      return { ...g, reports, preview, group_status: groupStatus };
    });

    // open 먼저, 그 다음 최근 신고순
    items.sort((a, b) => {
      if (a.group_status === "open" && b.group_status !== "open") return -1;
      if (a.group_status !== "open" && b.group_status === "open") return 1;
      return new Date(b.last_reported_at) - new Date(a.last_reported_at);
    });

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("GET /admin/tier-reports:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 신고 상태 변경 (resolve/ignore)
app.patch("/admin/tier-reports/:id/status", requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!["open", "resolved", "ignored"].includes(status)) {
      return res.status(400).json({ ok: false, error: "INVALID_STATUS" });
    }

    const { error } = await supabaseAdmin
      .from("tier_reports")
      .update({ status })
      .eq("id", req.params.id);

    if (error) {
      console.error("PATCH /admin/tier-reports/:id/status error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: `tier_report_${status}`,
      target_type: "tier_report",
      target_id: req.params.id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-reports/:id/status:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 티어 신고 일괄 상태 변경 (target 기준)
app.patch("/admin/tier-reports/batch-status", requireAdmin, async (req, res) => {
  try {
    const { targetType, targetId, status } = req.body;
    if (!targetType || !targetId || !["open", "resolved", "ignored"].includes(status)) {
      return res.status(400).json({ ok: false, error: "INVALID_PARAMS" });
    }

    const { error } = await supabaseAdmin
      .from("tier_reports")
      .update({ status })
      .eq("target_type", targetType)
      .eq("target_id", targetId);

    if (error) {
      console.error("PATCH /admin/tier-reports/batch-status error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: `tier_report_batch_${status}`,
      target_type: targetType,
      target_id: targetId,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-reports/batch-status:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 싸움터(인스턴스) 숨김/해제
app.patch("/admin/tier-instances/:id/hide", requireAdmin, async (req, res) => {
  try {
    const { is_hidden, hidden_reason } = req.body;
    if (typeof is_hidden !== "boolean") {
      return res.status(400).json({ ok: false, error: "is_hidden must be boolean" });
    }

    const update = { is_hidden };
    if (is_hidden) {
      update.hidden_reason = hidden_reason || "관리자 숨김 처리";
    } else {
      update.hidden_reason = null;
    }

    const { error } = await supabaseAdmin
      .from("tier_instances")
      .update(update)
      .eq("id", req.params.id);

    if (error) {
      console.error("PATCH /admin/tier-instances/:id/hide error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    await supabaseAdmin.from("admin_actions").insert({
      admin_user_id: req.user.id,
      action_type: is_hidden ? "tier_instance_hide" : "tier_instance_unhide",
      target_type: "tier_instance",
      target_id: req.params.id,
      detail: hidden_reason || null,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/tier-instances/:id/hide:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 싸움터(인스턴스) soft delete
app.delete("/admin/tier-instances/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from("tier_instances")
      .update({ deleted_at: new Date().toISOString(), is_hidden: true, hidden_reason: "관리자 삭제" })
      .eq("id", req.params.id);

    if (error) {
      console.error("DELETE /admin/tier-instances/:id error:", error);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }

    // admin_actions 로깅 (실패해도 삭제 자체는 성공 처리)
    try {
      await supabaseAdmin.from("admin_actions").insert({
        admin_user_id: req.user.id,
        action_type: "tier_instance_delete",
        target_type: "tier_instance",
        target_id: req.params.id,
      });
    } catch (logErr) {
      console.warn("admin_actions insert failed (non-critical):", logErr);
    }

    console.log("[ADMIN] tier_instance soft-deleted:", req.params.id, "by:", req.user.id);
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/tier-instances/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 하이라이트 관리 API (Admin)
// =========================

// 목록 조회
app.get("/admin/highlights", requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 30, status: st, q } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin.from("highlights").select("*", { count: "exact" });
    if (st && st !== "all") query = query.eq("status", st);
    if (q && q.trim()) {
      const s = q.trim();
      query = query.or(`title.ilike.%${s}%,channel_name.ilike.%${s}%`);
    }
    query = query.order("created_at", { ascending: false }).range(offset, offset + Number(limit) - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true, items: data || [], total: count || 0, totalPages: Math.ceil((count || 0) / Number(limit)) });
  } catch (err) {
    console.error("GET /admin/highlights:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 등록
app.post("/admin/highlights", requireAdmin, async (req, res) => {
  try {
    const { platform, video_url, title, channel_name, content_id, tier_template_id, thumbnail_url, description, status, is_public, sort_order, admin_note } = req.body;
    if (!platform || !video_url || !title) return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });

    const row = {
      platform, video_url, title,
      channel_name: channel_name || "",
      content_id: (content_id && content_id.trim()) || null,
      tier_template_id: (tier_template_id && tier_template_id.trim()) || null,
      thumbnail_url: thumbnail_url || null,
      description: description || null,
      status: status || "approved",
      is_public: is_public !== false,
      sort_order: sort_order || 0,
      admin_note: admin_note || null,
    };
    const { data, error } = await supabaseAdmin.from("highlights").insert(row).select().single();
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true, item: data });
  } catch (err) {
    console.error("POST /admin/highlights:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 수정
app.patch("/admin/highlights/:id", requireAdmin, async (req, res) => {
  try {
    const allowed = ["platform", "video_url", "title", "channel_name", "content_id", "tier_template_id", "thumbnail_url", "description", "status", "is_public", "sort_order", "admin_note"];
    const uuidFields = new Set(["content_id", "tier_template_id"]);
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        updates[k] = uuidFields.has(k) ? ((req.body[k] && String(req.body[k]).trim()) || null) : req.body[k];
      }
    }

    const { error } = await supabaseAdmin.from("highlights").update(updates).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/highlights/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 삭제
app.delete("/admin/highlights/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from("highlights").delete().eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/highlights/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ==============================
// 공지사항 관리 (Admin)
// ==============================

// 공지 목록 (관리자)
app.get("/admin/notices", requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, q } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin.from("notices").select("*", { count: "exact" });
    if (q && q.trim()) {
      query = query.ilike("title", `%${q.trim()}%`);
    }
    query = query.order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true, items: data || [], total: count || 0, totalPages: Math.ceil((count || 0) / Number(limit)) });
  } catch (err) {
    console.error("GET /admin/notices:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공지 작성
app.post("/admin/notices", requireAdmin, async (req, res) => {
  try {
    const { title, body, is_pinned } = req.body;
    if (!title || !body) return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });

    const row = {
      title: title.trim(),
      body: body.trim(),
      author_id: req.user.id,
      is_pinned: !!is_pinned,
    };
    const { data, error } = await supabaseAdmin.from("notices").insert(row).select().single();
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true, item: data });
  } catch (err) {
    console.error("POST /admin/notices:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공지 수정
app.patch("/admin/notices/:id", requireAdmin, async (req, res) => {
  try {
    const allowed = ["title", "body", "is_pinned"];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        updates[k] = typeof req.body[k] === "string" ? req.body[k].trim() : req.body[k];
      }
    }
    updates.updated_at = new Date().toISOString();

    const { error } = await supabaseAdmin.from("notices").update(updates).eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR", detail: error.message });
    return res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /admin/notices/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공지 삭제
app.delete("/admin/notices/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from("notices").delete().eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/notices/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 관리자 댓글 삭제 (RLS 우회)
app.delete("/admin/notice-comments/:id", requireAdmin, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from("notice_comments").delete().eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /admin/notice-comments/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// ==============================
// 공지사항 공개 API (비로그인 접근 가능)
// ==============================

// 공지 목록 (공개)
app.get("/notices", async (req, res) => {
  try {
    const { page = 1, limit = 15 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const { data, error, count } = await supabaseAdmin.from("notices")
      .select("id, title, is_pinned, comment_count, created_at", { count: "exact" })
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true, items: data || [], total: count || 0, totalPages: Math.ceil((count || 0) / Number(limit)) });
  } catch (err) {
    console.error("GET /notices:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공지 상세 (공개)
app.get("/notices/:id", async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from("notices")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error || !data) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    return res.json({ ok: true, item: data });
  } catch (err) {
    console.error("GET /notices/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 공개 하이라이트 목록 (비로그인 접근 가능)
app.get("/highlights", async (req, res) => {
  try {
    const { page = 1, limit = 20, content_id, platform } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin.from("highlights").select("*", { count: "exact" })
      .eq("status", "approved").eq("is_public", true);
    if (content_id) query = query.or(`content_id.eq.${content_id},tier_template_id.eq.${content_id}`);
    if (platform && platform !== "all") query = query.eq("platform", platform);
    query = query.order("sort_order", { ascending: false }).order("created_at", { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true, items: data || [], total: count || 0, totalPages: Math.ceil((count || 0) / Number(limit)) });
  } catch (err) {
    console.error("GET /highlights:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 하이라이트 제보 (비로그인도 가능, 승인 대기로 저장)
app.post("/highlights/submit", async (req, res) => {
  try {
    const { video_url, channel_name, content_id, tier_template_id, memo } = req.body;
    if (!video_url || !video_url.trim()) return res.status(400).json({ ok: false, error: "MISSING_URL" });

    // 플랫폼 자동 감지
    let platform = "other";
    const urlLower = (video_url || "").toLowerCase();
    if (urlLower.includes("youtube.com") || urlLower.includes("youtu.be")) platform = "youtube";
    else if (urlLower.includes("soop.co") || urlLower.includes("sooplive")) platform = "soop";
    else if (urlLower.includes("chzzk.naver")) platform = "chzzk";
    else if (urlLower.includes("twitch.tv")) platform = "twitch";

    // 유튜브 썸네일 자동 추출
    let thumbnail_url = null;
    if (platform === "youtube") {
      try {
        const u = new URL(video_url);
        let ytId = null;
        if (u.hostname.includes("youtu.be")) ytId = u.pathname.slice(1).split("/")[0];
        else if (u.hostname.includes("youtube")) ytId = u.searchParams.get("v");
        if (ytId) thumbnail_url = `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
      } catch { /* ignore */ }
    }

    const row = {
      platform,
      video_url: video_url.trim(),
      title: "(제보) " + (channel_name || "").trim().slice(0, 50),
      channel_name: (channel_name || "").trim(),
      content_id: (content_id && String(content_id).trim()) || null,
      tier_template_id: (tier_template_id && String(tier_template_id).trim()) || null,
      thumbnail_url,
      description: (memo || "").trim().slice(0, 300) || null,
      status: "pending",
      is_public: false,
      sort_order: 0,
      admin_note: null,
    };

    const { error } = await supabaseAdmin.from("highlights").insert(row);
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("POST /highlights/submit:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 내 콘텐츠 API (제작자 수정/삭제)
// =========================

// 내가 만든 콘텐츠 목록
app.get("/my/contents", requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("contents")
      .select("id, title, mode, visibility, play_count, complete_count, timer_enabled, category, tags, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, description, created_at, updated_at")
      .eq("owner_id", req.user.id)
      .order("created_at", { ascending: false });
    if (error) return res.status(500).json({ ok: false, error: "DB_ERROR" });
    return res.json({ ok: true, items: data || [] });
  } catch (err) {
    console.error("GET /my/contents:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 전체 행 페이지네이션 조회 헬퍼.
// PostgREST 기본 1000행 한도 때문에, 1000개 넘는 후보/문제를 가진 콘텐츠는
// 단일 select가 잘려서 반환된다. 잘린 채로 저장하면 1000번 이후가 삭제되는
// 데이터 유실로 이어지므로, 반드시 range()로 끝까지 모아서 반환한다.
async function _fetchAllRows(table, applyFilters, columns = "*") {
  const PAGE = 1000;
  let all = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabaseAdmin.from(table).select(columns);
    q = applyFilters(q);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < PAGE) break;
  }
  return all;
}

// 콘텐츠 상세 조회 (후보/문제 포함)
app.get("/my/contents/:id", requireAuth, async (req, res) => {
  try {
    const { data: content, error: cErr } = await supabaseAdmin
      .from("contents")
      .select("*")
      .eq("id", req.params.id)
      .eq("owner_id", req.user.id)
      .single();
    if (cErr || !content) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    let children = [];
    if (content.mode === "worldcup" || content.mode === "balance") {
      children = await _fetchAllRows("worldcup_candidates", q =>
        q.eq("content_id", content.id)
         .eq("is_active", true)
         .order("sort_order", { ascending: true })
         .order("id", { ascending: true }));
    } else if (content.mode === "quiz") {
      const data = await _fetchAllRows("quiz_questions", q =>
        q.eq("content_id", content.id)
         .order("sort_order", { ascending: true })
         .order("id", { ascending: true }));
      children = data.map(q => ({ ...q, choices: _normalizeChoices(q.choices || []) }));
    }

    return res.json({ ok: true, content, children });
  } catch (err) {
    console.error("GET /my/contents/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 콘텐츠 수정
app.put("/my/contents/:id", requireAuth, async (req, res) => {
  try {
    const { title, description, visibility, category, tags, thumbnail_url, timer_enabled, candidates, questions } = req.body;

    // owner 확인
    const { data: existing, error: eErr } = await supabaseAdmin
      .from("contents")
      .select("id, owner_id, mode")
      .eq("id", req.params.id)
      .single();
    if (eErr || !existing) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    if (existing.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: "FORBIDDEN" });

    // contents 업데이트
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description || null;
    if (visibility !== undefined) updates.visibility = visibility;
    if (category !== undefined) updates.category = category || null;
    if (tags !== undefined) updates.tags = tags && tags.length > 0 ? tags : null;
    if (thumbnail_url !== undefined) updates.thumbnail_url = thumbnail_url || null;
    if (timer_enabled !== undefined) updates.timer_enabled = !!timer_enabled;

    if (Object.keys(updates).length > 0) {
      const { error: uErr } = await supabaseAdmin
        .from("contents")
        .update(updates)
        .eq("id", req.params.id);
      if (uErr) return res.status(500).json({ ok: false, error: "UPDATE_FAILED" });
    }

    // 후보 수정: 기존 ID 유지 (랭킹/전적 보존), soft delete
    // 밸런스(balance)도 worldcup_candidates를 공유하므로 동일 경로로 처리
    if ((existing.mode === "worldcup" || existing.mode === "balance") && candidates && Array.isArray(candidates)) {
      // 1) 기존 활성 후보 ID 조회 (thumbnail_url도 — 미디어 유지 시 기존 썸네일 보존용)
      //    1000개 초과 후보도 전부 모아야 soft-delete 판정이 정확함 (range 페이지네이션)
      const existingCands = await _fetchAllRows("worldcup_candidates", q =>
        q.eq("content_id", req.params.id).eq("is_active", true), "id, thumbnail_url");
      const existingIds = new Set((existingCands || []).map(r => r.id));
      const existingThumb = new Map((existingCands || []).map(r => [r.id, r.thumbnail_url]));

      // incoming에서 유효한 기존 ID만 추출
      const incomingIds = new Set(
        candidates.filter(c => c.id && existingIds.has(c.id)).map(c => c.id)
      );

      // 2) soft delete: DB에 있지만 incoming에 없는 후보 → is_active=false
      const toDeactivate = [...existingIds].filter(id => !incomingIds.has(id));
      if (toDeactivate.length > 0) {
        const { error: dErr } = await supabaseAdmin
          .from("worldcup_candidates")
          .update({ is_active: false })
          .in("id", toDeactivate);
        if (dErr) console.error("후보 비활성화 실패:", dErr);
      }

      // 3) 기존 후보 UPDATE + 새 후보 INSERT 분리 처리
      const toUpdate = [];
      const toInsert = [];
      candidates.forEach((c, i) => {
        const _mediaUrl = c.media_url || "";
        const row = {
          content_id: req.params.id,
          name: c.name,
          media_type: c.media_type || "image",
          media_url: _mediaUrl,
          // 썸네일 정리: 미디어가 없으면(글자 전용으로 변경) 기존 썸네일을 비워야
          // 랭킹/우승모달 등에서 옛 사진·유튜브 썸네일이 남는 문제를 막는다.
          // 미디어가 있으면 클라이언트가 보낸 값 우선, 없으면 기존 썸네일 보존.
          thumbnail_url: _mediaUrl
            ? (c.thumbnail_url || (c.id ? (existingThumb.get(c.id) || null) : null))
            : null,
          start_sec: c.start_sec || null,
          duration_sec: c.duration_sec || null,
          sort_order: i + 1,
          is_active: true,
        };
        // 밸런스: 쌍 인덱스를 순서로 파생 저장 (2개씩 한 쌍)
        if (existing.mode === "balance") row.pair_index = Math.floor(i / 2);
        if (c.id && existingIds.has(c.id)) {
          row.id = c.id;
          toUpdate.push(row);
        } else {
          toInsert.push(row);   // id 없음 → DB DEFAULT uuid 사용
        }
      });
      if (toUpdate.length > 0) {
        const { error: uErr } = await supabaseAdmin
          .from("worldcup_candidates")
          .upsert(toUpdate, { onConflict: "id" });
        if (uErr) {
          console.error("후보 update 실패:", uErr);
          return res.status(500).json({ ok: false, error: "CANDIDATE_UPDATE_FAILED" });
        }
      }
      if (toInsert.length > 0) {
        const { error: iErr } = await supabaseAdmin
          .from("worldcup_candidates")
          .insert(toInsert);
        if (iErr) {
          console.error("후보 insert 실패:", iErr);
          return res.status(500).json({ ok: false, error: "CANDIDATE_INSERT_FAILED" });
        }
      }

      console.log(`[WC-UPDATE] ${req.params.id}: deactivated=${toDeactivate.length}, updated=${toUpdate.length}, inserted=${toInsert.length}`);
    }

    if (existing.mode === "quiz" && questions && Array.isArray(questions)) {
      // ── 기존 question id 보존하여 신규문제 오판 방지 ──
      // 기존: DELETE ALL → INSERT ALL (모든 id 새로 생성 → 통계 매칭 불가 → 전부 "신규")
      // 변경: 기존 id가 있으면 UPDATE, 없으면 INSERT, 사라진 것만 DELETE
      const contentId = req.params.id;

      // 1) 현재 DB에 있는 question id 목록 조회
      //    1000개 초과 문제도 전부 모아야 삭제 판정이 정확함 (range 페이지네이션)
      const existingQs = await _fetchAllRows("quiz_questions", q =>
        q.eq("content_id", contentId), "id");
      const existingQIds = new Set((existingQs || []).map(q => q.id));

      // 2) payload 분리: update 대상 vs insert 대상
      const toUpdate = [];
      const toInsert = [];
      const incomingIds = new Set();

      questions.forEach((q, i) => {
        const row = {
          content_id: contentId,
          sort_order: i + 1,
          type: q.type || "mcq",
          prompt: q.prompt,
          choices: q.choices || [],
          answer: q.answer || [],
          media_type: q.media_type || null,
          media_url: q.media_url || null,
          start_sec: q.start_sec || 0,
          duration_sec: (q.duration_sec != null && q.duration_sec !== "") ? Number(q.duration_sec) : 10,
          reveal_media_type: q.reveal_media_type || null,
          reveal_media_url: q.reveal_media_url || null,
          // 이미지 표시 옵션 (자르기) — 클라이언트가 보내지 않으면 default('original'/{}) 유지
          media_display_mode: (q.media_display_mode === "crop" || q.media_display_mode === "original") ? q.media_display_mode : "original",
          media_display_option: (q.media_display_option && typeof q.media_display_option === "object") ? q.media_display_option : {},
          mute_video: q.type === "video_youtube" ? !!q.mute_video : false,
          loop_video: q.type === "video_youtube" ? !!q.loop_video : false,
        };
        if (row.reveal_media_url) {
          console.log(`[REVEAL-MEDIA] PUT q${i}: reveal_media_url=${row.reveal_media_url}, reveal_media_type=${row.reveal_media_type}`);
        }

        if (q.id && existingQIds.has(q.id)) {
          // 기존 문제 → UPDATE (id 유지, 통계 보존)
          row.id = q.id;
          incomingIds.add(q.id);
          toUpdate.push(row);
        } else {
          // 새 문제 → INSERT (새 id 생성 → 자연스럽게 "신규")
          toInsert.push(row);
        }
      });

      // 3) 삭제된 문제만 DELETE
      const toDeleteIds = [...existingQIds].filter(id => !incomingIds.has(id));
      if (toDeleteIds.length > 0) {
        const { error: dErr } = await supabaseAdmin
          .from("quiz_questions")
          .delete()
          .in("id", toDeleteIds);
        if (dErr) console.error("문제 삭제 실패:", dErr);
      }

      // 4) 기존 문제 UPDATE + 새 문제 INSERT 분리 처리
      if (toUpdate.length > 0) {
        const { error: uErr } = await supabaseAdmin
          .from("quiz_questions")
          .upsert(toUpdate, { onConflict: "id" });
        if (uErr) {
          console.error("문제 update 실패:", uErr);
          return res.status(500).json({ ok: false, error: "QUESTION_UPDATE_FAILED" });
        }
      }
      if (toInsert.length > 0) {
        const { error: iErr } = await supabaseAdmin
          .from("quiz_questions")
          .insert(toInsert);
        if (iErr) {
          console.error("문제 insert 실패:", iErr);
          return res.status(500).json({ ok: false, error: "QUESTION_INSERT_FAILED" });
        }
      }

      console.log(`[QUIZ-UPDATE] ${contentId}: updated=${toUpdate.length}, inserted=${toInsert.length}, deleted=${toDeleteIds.length}`);
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("PUT /my/contents/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// 콘텐츠 삭제 (CASCADE로 후보/문제도 삭제됨)
app.delete("/my/contents/:id", requireAuth, async (req, res) => {
  try {
    const { data: existing, error: eErr } = await supabaseAdmin
      .from("contents")
      .select("id, owner_id")
      .eq("id", req.params.id)
      .single();
    if (eErr || !existing) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    if (existing.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: "FORBIDDEN" });

    const { error } = await supabaseAdmin
      .from("contents")
      .delete()
      .eq("id", req.params.id);
    if (error) return res.status(500).json({ ok: false, error: "DELETE_FAILED" });

    console.log(`[콘텐츠 삭제] userId=${req.user.id} contentId=${req.params.id}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /my/contents/:id:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// play_count 증가 헬퍼 (서버 전용, 중복 방지)
// =========================
async function incrementPlayCount(contentId) {
  try {
    // service_role로 직접 업데이트 (RLS bypass)
    const { data: row } = await supabaseAdmin
      .from("contents")
      .select("play_count")
      .eq("id", contentId)
      .single();
    if (row) {
      await supabaseAdmin
        .from("contents")
        .update({ play_count: (row.play_count || 0) + 1 })
        .eq("id", contentId);
      console.log(`[play_count +1] contentId=${contentId} → ${(row.play_count || 0) + 1}`);
    }
  } catch (err) {
    console.error(`[play_count 증가 실패] contentId=${contentId}`, err);
    // 게임 종료 흐름은 깨지지 않게 에러만 로그
  }
}

// =========================
// play_count 정확 누적 — 완주 시점 기록 + 쿨다운 스팸 방지
// =========================
const PLAY_COOLDOWN_SEC = Number(process.env.PLAY_COOLDOWN_SEC) || 60;
const _guestPlayHit = new Map(); // `${contentId}|${guestId}` → ts (게스트 방장 멀티 완주 쿨다운)

/**
 * recordPlayOnce — 게임 완주 시 play_count +1 (쿨다운 내 중복 차단)
 * @param {object} opts
 * @param {string} opts.contentId - 콘텐츠 UUID
 * @param {string} opts.userId    - 유저 UUID
 * @param {"solo"|"multi"} opts.mode
 * @param {"worldcup"|"quiz"} opts.gameType
 */
async function recordPlayOnce({ contentId, userId, mode, gameType }) {
  try {
    if (!contentId || !userId) return;

    // 게스트 방장(guest_xxx): content_plays.user_id가 uuid NOT NULL이라 INSERT가 실패해 +1이 안 되던 문제
    // → 기록 테이블은 건너뛰고 메모리 쿨다운만 걸고 play_count +1
    if (!UUID_RE.test(String(userId))) {
      const gk = contentId + "|" + userId;
      const now = Date.now();
      if (now - (_guestPlayHit.get(gk) || 0) < PLAY_COOLDOWN_SEC * 1000) {
        console.log(`[recordPlayOnce] 게스트 쿨다운 스킵 — contentId=${contentId} userId=${userId}`);
        return;
      }
      if (_guestPlayHit.size > 20_000) _guestPlayHit.clear();
      _guestPlayHit.set(gk, now);
      await incrementPlayCount(contentId);
      console.log(`[recordPlayOnce] OK(게스트) — contentId=${contentId} userId=${userId} mode=${mode} type=${gameType}`);
      return;
    }

    // 쿨다운 체크: 같은 유저+콘텐츠의 최근 기록
    const cooldownThreshold = new Date(Date.now() - PLAY_COOLDOWN_SEC * 1000).toISOString();
    const { data: recent } = await supabaseAdmin
      .from("content_plays")
      .select("id")
      .eq("content_id", contentId)
      .eq("user_id", userId)
      .gte("created_at", cooldownThreshold)
      .limit(1);

    if (recent && recent.length > 0) {
      console.log(`[recordPlayOnce] 쿨다운 스킵 — contentId=${contentId} userId=${userId} (${PLAY_COOLDOWN_SEC}초 이내)`);
      return;
    }

    // content_plays 로그 삽입
    const { error: logErr } = await supabaseAdmin.from("content_plays").insert({
      content_id: contentId,
      user_id: userId,
      mode,
      game_type: gameType,
    });
    if (logErr) {
      console.warn(`[recordPlayOnce] content_plays insert error:`, logErr.message);
      return;
    }

    // play_count +1
    await incrementPlayCount(contentId);
    console.log(`[recordPlayOnce] OK — contentId=${contentId} userId=${userId} mode=${mode} type=${gameType}`);
  } catch (err) {
    console.error(`[recordPlayOnce] error:`, err);
    // fire-and-forget: 게임 흐름 깨뜨리지 않음
  }
}

// =========================
// 솔로 월드컵 중도 이탈 경기 기록 — 나가도 지금까지 한 경기가 승률(worldcup_matches)에 반영됨
// 클라가 offset과 함께 새 경기만 보내고, 서버는 이미 받은 개수(have) 이후 것만 넣어 재전송에도 중복이 안 생김.
// 완주하면 finish가 같은 runId의 임시(partial) 행을 지우고 전체 경기를 다시 넣는다(이어하기 이중 집계 방지).
// =========================
const _wcRunDone = new Map();      // runId → ts (완주한 런은 늦게 도착한 비콘 무시)
const _wcPartialIp = new Map();    // ip → { t, n } (10분 창 안에서 경기 수 제한)
const WC_PARTIAL_WINDOW_MS = 10 * 60_000;
const WC_PARTIAL_IP_MAX = 4000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function _wcMarkRunDone(runId) {
  if (!runId) return;
  const now = Date.now();
  if (_wcRunDone.size > 20_000) {
    for (const [k, t] of _wcRunDone) if (now - t > 6 * 3600_000) _wcRunDone.delete(k);
    if (_wcRunDone.size > 20_000) _wcRunDone.clear();
  }
  _wcRunDone.set(String(runId).slice(0, 64), now);
}
async function _wcDropPartialMatches(contentId, runId) {
  if (!runId) return;
  try {
    const run = String(runId).slice(0, 64);
    _wcMarkRunDone(run);
    // 임시 행은 session_id = 런 id 로 저장돼 있다(idx_wc_matches_session 사용)
    await supabaseAdmin.from("worldcup_matches").delete()
      .eq("session_id", run).eq("content_id", contentId)
      .contains("meta", { partial: true, run });
  } catch (err) {
    console.warn("[wc partial drop] error:", err?.message || err);
  }
}

app.post("/worldcup/partial-matches", express.text({ type: "text/plain", limit: "128kb" }), async (req, res) => {
  try {
    let b = req.body;
    if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
    const contentId = String(b?.contentId || "");
    const sid = String(b?.sessionId || "").slice(0, 64);
    const runId = String(b?.runId || "").slice(0, 64);
    const offset = Math.max(0, parseInt(b?.offset, 10) || 0);
    const matches = Array.isArray(b?.matches) ? b.matches.slice(0, 150) : [];
    if (!UUID_RE.test(contentId) || !sid || !runId) return res.status(400).json({ ok: false });
    if (!matches.length || _wcRunDone.has(runId)) return res.json({ ok: true, inserted: 0 });

    const now = Date.now();
    const ip = primaryIp(req.headers, req.socket?.remoteAddress);
    if (_wcPartialIp.size > 20_000) _wcPartialIp.clear();
    let hit = _wcPartialIp.get(ip);
    if (!hit || now - hit.t > WC_PARTIAL_WINDOW_MS) hit = { t: now, n: 0 };
    if (hit.n + matches.length > WC_PARTIAL_IP_MAX) return res.json({ ok: true, inserted: 0, limited: true });
    hit.n += matches.length;
    _wcPartialIp.set(ip, hit);

    const { data: row } = await supabaseAdmin.from("contents").select("id, mode").eq("id", contentId).maybeSingle();
    if (!row || row.mode !== "worldcup") return res.json({ ok: true, inserted: 0 });

    // 이 콘텐츠의 후보 id만 허용
    const wanted = new Set();
    for (const m of matches) for (const k of ["candidate_a_id", "candidate_b_id", "winner_candidate_id", "loser_candidate_id"]) {
      if (typeof m?.[k] === "string" && UUID_RE.test(m[k])) wanted.add(m[k]);
    }
    if (!wanted.size) return res.json({ ok: true, inserted: 0 });
    const { data: cands } = await supabaseAdmin.from("worldcup_candidates").select("id").eq("content_id", contentId).in("id", [...wanted]);
    const okIds = new Set((cands || []).map((c) => c.id));

    const { count: have } = await supabaseAdmin.from("worldcup_matches").select("id", { count: "exact", head: true })
      .eq("session_id", runId).eq("content_id", contentId).contains("meta", { partial: true, run: runId });

    let playerId = null;
    if (typeof b?.token === "string" && b.token.length > 20 && b.token.length < 4000) {
      try { playerId = (await verifyJWT(b.token))?.id || null; } catch { playerId = null; }
    }
    const idOrNull = (v) => (typeof v === "string" && okIds.has(v) ? v : null);
    const rows = [];
    matches.forEach((m, i) => {
      if (offset + i < (have || 0)) return;
      const a = idOrNull(m?.candidate_a_id), bb = idOrNull(m?.candidate_b_id), w = idOrNull(m?.winner_candidate_id);
      if (!a || !bb || !w) return;
      rows.push({
        content_id: contentId,
        room_id: null,
        match_round: typeof m.match_round === "string" ? m.match_round.slice(0, 40) : null,
        candidate_a_id: a,
        candidate_b_id: bb,
        winner_candidate_id: w,
        loser_candidate_id: idOrNull(m?.loser_candidate_id),
        is_tie: !!m.is_tie,
        session_id: runId,
        is_logged_in: !!playerId,
        meta: { partial: true, run: runId },
      });
    });
    if (!rows.length) return res.json({ ok: true, inserted: 0 });
    const { error } = await supabaseAdmin.from("worldcup_matches").insert(rows);
    if (error) { console.warn("[POST /worldcup/partial-matches] insert error:", error.message); return res.status(500).json({ ok: false }); }
    return res.json({ ok: true, inserted: rows.length });
  } catch (err) {
    console.error("[POST /worldcup/partial-matches] error:", err);
    return res.status(500).json({ ok: false });
  }
});

// =========================
// 솔로 월드컵 결과 기록 API (로그인 유저)
// =========================
app.post("/worldcup/finish", requireAuth, async (req, res) => {
  try {
    const {
      contentId, content_id,
      mode,
      totalPlayers, total_players,
      championCandidateId, champion_candidate_id,
      matches,
      sessionId,
      runId,
    } = req.body;

    const cId = contentId || content_id;
    const champId = championCandidateId || champion_candidate_id;
    const players = totalPlayers || total_players || 1;
    const sid = sessionId || null;

    if (!cId || !champId) {
      return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    }

    // 1) worldcup_runs insert
    const { error: runErr } = await supabaseAdmin.from("worldcup_runs").insert({
      content_id: cId,
      room_id: null,
      total_players: players,
      champion_candidate_id: champId,
      session_id: sid,
      is_logged_in: true,
      meta: { mode: mode || "solo", user_id: req.user.id, inserted_matches: (matches || []).length },
    });
    if (runErr) {
      console.warn("[POST /worldcup/finish] worldcup_runs insert error:", runErr.message);
      return res.status(500).json({ ok: false, error: "RUN_INSERT_FAILED" });
    }

    // 2) worldcup_matches bulk insert (중도 이탈 때 임시로 쌓인 같은 런의 경기는 먼저 지우고 전체를 다시 넣는다)
    await _wcDropPartialMatches(cId, runId);
    if (Array.isArray(matches) && matches.length > 0) {
      const rows = matches.map((m) => ({
        content_id: cId,
        room_id: null,
        match_round: m.match_round || null,
        candidate_a_id: m.candidate_a_id || null,
        candidate_b_id: m.candidate_b_id || null,
        winner_candidate_id: m.winner_candidate_id || null,
        loser_candidate_id: m.loser_candidate_id || null,
        is_tie: !!m.is_tie,
        session_id: sid,
        is_logged_in: true,
        meta: m.meta || {},
      }));

      const { error: matchErr } = await supabaseAdmin.from("worldcup_matches").insert(rows);
      if (matchErr) {
        console.warn("[POST /worldcup/finish] worldcup_matches insert error:", matchErr.message);
      }
    }

    // play_count +1 (솔로 월드컵 완주 시점, fire-and-forget)
    recordPlayOnce({ contentId: cId, userId: req.user.id, mode: "solo", gameType: "worldcup" }).catch(() => {});

    console.log(`[POST /worldcup/finish] OK — userId=${req.user.id} contentId=${cId} champion=${champId} matches=${(matches || []).length}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[POST /worldcup/finish] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 솔로 월드컵 결과 기록 API (비로그인 — session_id 기반)
// =========================
app.post("/worldcup/finish-anon", async (req, res) => {
  try {
    const {
      contentId, content_id,
      mode,
      championCandidateId, champion_candidate_id,
      matches,
      sessionId,
      runId,
    } = req.body;

    const cId = contentId || content_id;
    const champId = championCandidateId || champion_candidate_id;
    const sid = sessionId;

    if (!cId || !champId || !sid) {
      return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    }

    // 중복 방지: 같은 session_id + content_id 조합이 이미 있으면 스킵
    const { data: existing } = await supabaseAdmin
      .from("worldcup_runs")
      .select("id")
      .eq("session_id", sid)
      .eq("content_id", cId)
      .limit(1);
    if (existing && existing.length > 0) {
      return res.json({ ok: true, skipped: true });
    }

    // 1) worldcup_runs insert
    const { error: runErr } = await supabaseAdmin.from("worldcup_runs").insert({
      content_id: cId,
      room_id: null,
      total_players: 1,
      champion_candidate_id: champId,
      session_id: sid,
      is_logged_in: false,
      meta: { mode: mode || "solo", anon: true, inserted_matches: (matches || []).length },
    });
    if (runErr) {
      console.warn("[POST /worldcup/finish-anon] worldcup_runs insert error:", runErr.message);
      return res.status(500).json({ ok: false, error: "RUN_INSERT_FAILED" });
    }

    // 2) worldcup_matches bulk insert (중도 이탈 임시 경기는 먼저 지우고 전체를 다시 넣는다)
    await _wcDropPartialMatches(cId, runId);
    if (Array.isArray(matches) && matches.length > 0) {
      const rows = matches.map((m) => ({
        content_id: cId,
        room_id: null,
        match_round: m.match_round || null,
        candidate_a_id: m.candidate_a_id || null,
        candidate_b_id: m.candidate_b_id || null,
        winner_candidate_id: m.winner_candidate_id || null,
        loser_candidate_id: m.loser_candidate_id || null,
        is_tie: !!m.is_tie,
        session_id: sid,
        is_logged_in: false,
        meta: m.meta || {},
      }));

      const { error: matchErr } = await supabaseAdmin.from("worldcup_matches").insert(rows);
      if (matchErr) {
        console.warn("[POST /worldcup/finish-anon] worldcup_matches insert error:", matchErr.message);
      }
    }

    // 3) play_count +1 (비로그인 월드컵 완주 — dedup은 위 worldcup_runs 중복체크로 보장)
    await incrementPlayCount(cId);

    console.log(`[POST /worldcup/finish-anon] OK — sid=${sid} contentId=${cId} champion=${champId} matches=${(matches || []).length} play_count+1`);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[POST /worldcup/finish-anon] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 월드컵 페어 통계 API (선택 피드백용)
// =========================
// 밸런스: 한 콘텐츠의 모든 쌍 통계를 한 번에 (목숨 모드용 — 자격 문제 필터 + 다수파 판정)
app.get("/balance/stats", async (req, res) => {
  try {
    const contentId = req.query.contentId;
    if (!contentId) return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });

    // 1) 쌍 구성 (pair_index 우선, 없으면 sort_order 순 2개씩)
    let cands;
    try {
      cands = await _fetchAllRows("worldcup_candidates", q =>
        q.eq("content_id", contentId).eq("is_active", true)
         .order("sort_order", { ascending: true })
         .order("id", { ascending: true }), "id, pair_index, sort_order");
    } catch (e) {
      return res.status(500).json({ ok: false, error: "CANDS_FAILED" });
    }
    const list = cands || [];
    const hasPI = list.some(c => c.pair_index !== null && c.pair_index !== undefined);
    const pairs = [];
    if (hasPI) {
      const map = new Map();
      list.forEach(c => { const k = c.pair_index ?? 9999; if (!map.has(k)) map.set(k, []); map.get(k).push(c); });
      [...map.keys()].sort((x, y) => x - y).forEach(k => { const arr = map.get(k); if (arr.length >= 2) pairs.push([arr[0].id, arr[1].id]); });
    } else {
      for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i].id, list[i + 1].id]);
    }

    // 2) 매치 승자 집계 (콘텐츠 전체 1회 조회 후 JS 집계)
    const { data: matches } = await supabaseAdmin
      .from("worldcup_matches")
      .select("candidate_a_id, candidate_b_id, winner_candidate_id")
      .eq("content_id", contentId);
    const winCount = new Map(); // winner_id → count, 단 pair 키로 묶어야 함
    // pair별 집계: 키 = 정렬된 "min|max"
    const pairAgg = new Map();
    for (const m of (matches || [])) {
      const a = m.candidate_a_id, b = m.candidate_b_id, w = m.winner_candidate_id;
      if (!a || !b) continue;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!pairAgg.has(key)) pairAgg.set(key, {});
      const o = pairAgg.get(key);
      o[w] = (o[w] || 0) + 1;
    }

    const result = pairs.map(([aId, bId]) => {
      const key = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
      const o = pairAgg.get(key) || {};
      const aWins = o[aId] || 0, bWins = o[bId] || 0;
      return { aId, bId, aWins, bWins, total: aWins + bWins };
    });

    return res.json({ ok: true, pairs: result });
  } catch (err) {
    console.error("[GET /balance/stats]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/worldcup/pair-stats", async (req, res) => {
  try {
    const { contentId, a, b } = req.query;
    if (!contentId || !a || !b) {
      return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    }

    // 정렬된 페어 기준으로 양방향 조회
    const { data, error } = await supabaseAdmin
      .from("worldcup_matches")
      .select("winner_candidate_id")
      .eq("content_id", contentId)
      .or(
        `and(candidate_a_id.eq.${a},candidate_b_id.eq.${b}),and(candidate_a_id.eq.${b},candidate_b_id.eq.${a})`
      );

    if (error) {
      console.warn("[GET /worldcup/pair-stats] query error:", error.message);
      return res.status(500).json({ ok: false, error: "QUERY_FAILED" });
    }

    const total = (data || []).length;
    if (total === 0) {
      return res.json({ ok: true, total: 0, aWins: 0, bWins: 0 });
    }

    let aWins = 0, bWins = 0;
    for (const row of data) {
      if (row.winner_candidate_id === a) aWins++;
      else if (row.winner_candidate_id === b) bWins++;
    }

    return res.json({ ok: true, total, aWins, bWins });
  } catch (err) {
    console.error("[GET /worldcup/pair-stats] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 솔로 퀴즈 완주 기록 API
// =========================
app.post("/plays/complete", requireAuth, async (req, res) => {
  try {
    const { contentId, gameType } = req.body;
    if (!contentId) {
      return res.status(400).json({ ok: false, error: "MISSING_CONTENT_ID" });
    }
    const type = gameType === "worldcup" ? "worldcup" : "quiz";

    // 퀴즈: play_count는 quiz_attempts INSERT 트리거가 처리 → recordPlayOnce 불필요
    // 월드컵: 기존 recordPlayOnce 유지
    if (type === "worldcup") {
      recordPlayOnce({ contentId, userId: req.user.id, mode: "solo", gameType: type }).catch(() => {});
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("[POST /plays/complete] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 중도 이탈 플레이 집계 — 퀴즈 3문제 / 월드컵·밸런스 5개 이상 하고 나가면 play_count +1
// (완주하면 기존 경로가 +1 하므로 클라이언트는 완주 땐 보내지 않음.
//  페이지를 닫는 순간 sendBeacon(text/plain)으로 오기 때문에 로그인 토큰 없이 받음)
// =========================
const PARTIAL_MIN = { quiz: 3, worldcup: 5, balance: 5 };
const _partialSeen = new Map();   // sessionId → ts (같은 플레이 중복 방지)
const _partialIpHit = new Map();  // ip|contentId → ts (연타·조작 방지)
const PARTIAL_IP_COOLDOWN_MS = 30_000;
const PARTIAL_SEEN_TTL_MS = 6 * 3600_000;

app.post("/plays/partial", express.text({ type: "text/plain", limit: "16kb" }), async (req, res) => {
  try {
    let b = req.body;
    if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
    const contentId = String(b?.contentId || "");
    const sid = String(b?.sessionId || "").slice(0, 64);
    const progress = Number(b?.progress) || 0;
    const type = b?.gameType === "worldcup" ? "worldcup" : b?.gameType === "balance" ? "balance" : "quiz";

    if (!/^[0-9a-f-]{36}$/i.test(contentId) || !sid) return res.status(400).json({ ok: false });
    if (progress < PARTIAL_MIN[type]) return res.json({ ok: true, counted: false });

    const now = Date.now();
    if (_partialSeen.size > 20_000) {
      for (const [k, t] of _partialSeen) if (now - t > PARTIAL_SEEN_TTL_MS) _partialSeen.delete(k);
      if (_partialSeen.size > 20_000) _partialSeen.clear();
    }
    if (_partialSeen.has(sid)) return res.json({ ok: true, counted: false });

    const ip = primaryIp(req.headers, req.socket?.remoteAddress);
    const ipKey = ip + "|" + contentId;
    if (now - (_partialIpHit.get(ipKey) || 0) < PARTIAL_IP_COOLDOWN_MS) return res.json({ ok: true, counted: false });
    if (_partialIpHit.size > 20_000) _partialIpHit.clear();

    // 콘텐츠 종류가 맞는지 확인 (월드컵 요청으로 퀴즈 카운트 올리는 것 방지)
    const { data: row } = await supabaseAdmin.from("contents").select("id, mode").eq("id", contentId).maybeSingle();
    if (!row || row.mode !== type) return res.json({ ok: true, counted: false });

    _partialSeen.set(sid, now);
    _partialIpHit.set(ipKey, now);
    await incrementPlayCount(contentId);

    // 랭킹 포인트도 완주와 똑같이 지급 (로그인=플레이어+제작자, 게스트=제작자만).
    // 하루 1회 중복·자기 콘텐츠·일일 상한은 DB 함수(record_ranking_points)가 처리 → 중도 이탈 후 완주해도 이중 지급 없음.
    let playerId = null;
    if (typeof b?.token === "string" && b.token.length > 20 && b.token.length < 4000) {
      try { playerId = (await verifyJWT(b.token))?.id || null; } catch { playerId = null; }
    }
    const rankSid = String(b?.rankSid || sid).slice(0, 64);
    const { error: rpErr } = await supabaseAdmin.rpc("record_ranking_points", {
      p_player_id: playerId, p_content_id: contentId, p_content_type: type, p_session_id: rankSid,
    });
    if (rpErr) console.error("[plays/partial] ranking points error:", rpErr.message);
    return res.json({ ok: true, counted: true });
  } catch (err) {
    console.error("[POST /plays/partial] error:", err);
    return res.status(500).json({ ok: false });
  }
});

// =========================
// 퀴즈 통계 (Quiz Stats)
// =========================

// POST /quiz/finish — 퀴즈 완주 기록 (attempt + 문항별 결과)
// 인증 선택적: 로그인 시 user_id 저장, 비로그인도 통계에 반영
app.post("/quiz/finish", async (req, res) => {
  try {
    // 선택적 인증 (실패해도 진행)
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && jwks) {
      try {
        const token = authHeader.replace(/^Bearer\s+/i, "");
        const { payload } = await jwtVerify(token, jwks, { issuer: JWT_ISSUER });
        userId = payload.sub || null;
      } catch (_) { /* 비로그인 — 무시 */ }
    }

    const { quizId, mode, correctCount, totalCount, durationMs, questionResults } = req.body;

    // 필수 필드 검증 (구체적 에러 메시지)
    const missing = [];
    if (!quizId) missing.push("quizId");
    if (totalCount == null) missing.push("totalCount");
    if (correctCount == null) missing.push("correctCount");
    if (missing.length) {
      return res.status(400).json({
        ok: false,
        error: "MISSING_FIELDS",
        message: `필수 필드 누락: ${missing.join(", ")}`,
        received: { quizId, mode, correctCount, totalCount },
      });
    }

    // questionResults: 선택적 — 솔로·멀티 모두 로컬 플레이어 문항별 정오답을 보냄(있을 때만 quiz_question_attempts 기록)
    const hasQuestionResults = Array.isArray(questionResults) && questionResults.length > 0;

    // 1) quiz_attempts insert
    const { data: attempt, error: aErr } = await supabaseAdmin
      .from("quiz_attempts")
      .insert({
        quiz_id: quizId,
        user_id: userId,
        mode: mode === "multi" ? "multi" : "solo",
        correct_count: Math.max(0, Number(correctCount) || 0),
        total_count: Math.max(1, Number(totalCount) || 1),
        duration_ms: durationMs ? Math.round(Number(durationMs)) : null,
      })
      .select("id")
      .single();

    if (aErr) {
      console.error("[POST /quiz/finish] quiz_attempts insert error:", aErr);
      return res.status(500).json({ ok: false, error: "DB_INSERT_FAIL", message: aErr.message });
    }

    // 2) quiz_question_attempts bulk insert (있을 때만)
    if (hasQuestionResults) {
      const rows = questionResults.map(qr => ({
        attempt_id: attempt.id,
        quiz_id: quizId,
        question_id: qr.questionId,
        is_correct: !!qr.isCorrect,
      }));

      const { error: qErr } = await supabaseAdmin
        .from("quiz_question_attempts")
        .insert(rows);

      if (qErr) {
        console.warn("[POST /quiz/finish] quiz_question_attempts insert error:", qErr);
        // attempt은 이미 저장됨 — 문항 상세만 실패, 응답은 성공 처리
      }
    }

    console.log(`[POST /quiz/finish] recorded: quizId=${quizId} user=${userId || "anon"} ${correctCount}/${totalCount}`);
    return res.json({ ok: true, attemptId: attempt.id });
  } catch (err) {
    console.error("[POST /quiz/finish] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /quiz/stats/:quizId — 퀴즈 통계 조회 (공개 집계)
app.get("/quiz/stats/:quizId", async (req, res) => {
  try {
    const { quizId } = req.params;
    if (!quizId) {
      return res.status(400).json({ ok: false, error: "MISSING_QUIZ_ID" });
    }

    // RPC로 한 번에 조회 (전체 통계 + 문항별 통계)
    const { data, error } = await supabaseAdmin.rpc("get_quiz_stats", { p_quiz_id: quizId });

    if (error) {
      console.error("[GET /quiz/stats] RPC error:", error);
      // RPC 실패 시 빈 데이터 반환 (테이블이 아직 없을 수도 있으므로)
      return res.json({
        ok: true,
        overall: { attempt_count: 0, avg_accuracy_pct: 0, min_accuracy_pct: 0, max_accuracy_pct: 0, avg_duration_sec: 0 },
        questions: []
      });
    }

    return res.json({
      ok: true,
      overall: data?.overall || { attempt_count: 0, avg_accuracy_pct: 0 },
      questions: data?.questions || []
    });
  } catch (err) {
    console.error("[GET /quiz/stats] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 콘텐츠 이벤트 로그 (content_events)
// =========================

const CE_DEDUP_SEC = 600; // 10분 dedup (play/share)
const CE_FINISH_DEDUP_SEC = 180; // 3분 dedup (finish — 완주)

// POST /events — 이벤트 기록 (play/finish/share)
// ★ finish 이벤트: 로그인/비로그인 모두 허용 (complete_count 반영)
// ★ 비로그인 finish: session_id + 시간 기반 dedup으로 스팸 방지
// ★ 유저 랭킹 포인트는 DB 트리거에서 user_id IS NOT NULL 체크로 로그인만 반영
app.post("/events", async (req, res) => {
  try {
    // ── 1) 인증 (토큰이 있으면 검증) ──
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader) {
      if (!jwks) {
        console.warn("[POST /events] JWKS 미초기화 — 인증 불가");
        return res.status(401).json({ ok: false, error: "AUTH_UNAVAILABLE" });
      }
      try {
        const token = authHeader.replace(/^Bearer\s+/i, "");
        const { payload } = await jwtVerify(token, jwks, { issuer: JWT_ISSUER });
        userId = payload.sub || null;
      } catch (jwtErr) {
        console.warn("[POST /events] JWT 검증 실패:", jwtErr.code || jwtErr.message);
        return res.status(401).json({ ok: false, error: "INVALID_TOKEN" });
      }
    }

    // ── 2) 요청 바디 검증 ──
    const { contentId, contentType, eventType, sessionId, meta } = req.body;
    if (!contentId || !contentType || !eventType) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    const validTypes = ["worldcup", "quiz", "tier", "balance"];
    const validEvents = ["play", "finish", "share"];
    if (!validTypes.includes(contentType) || !validEvents.includes(eventType)) {
      return res.status(400).json({ ok: false, error: "INVALID_TYPE" });
    }

    // ── 3) finish 이벤트: 로그인/비로그인 모두 허용 (complete_count 반영) ──
    const isFinish = eventType === "finish";

    // ── 4) dedup (중복 방지) ──
    const dedupSec = isFinish ? CE_FINISH_DEDUP_SEC : CE_DEDUP_SEC;
    const threshold = new Date(Date.now() - dedupSec * 1000).toISOString();

    if (isFinish && userId && sessionId) {
      // 로그인 유저 finish: session_id 단위 dedup (DB 유니크 인덱스가 최종 방어)
      const { data: recent, error: dedupErr } = await supabaseAdmin
        .from("content_events")
        .select("id")
        .eq("content_id", contentId)
        .eq("event_type", "finish")
        .eq("user_id", userId)
        .eq("session_id", sessionId)
        .limit(1);

      if (dedupErr) {
        console.error("[POST /events] dedup query error:", dedupErr.message);
      } else if (recent && recent.length > 0) {
        return res.json({ ok: true, dedup: true });
      }
    } else if (isFinish && !userId && sessionId) {
      // 비로그인 finish: session_id + 시간 기반 dedup (같은 세션에서 3분 내 중복 차단)
      const { data: recent, error: dedupErr } = await supabaseAdmin
        .from("content_events")
        .select("id")
        .eq("content_id", contentId)
        .eq("event_type", "finish")
        .is("user_id", null)
        .eq("session_id", sessionId)
        .gte("created_at", threshold)
        .limit(1);

      if (dedupErr) {
        console.error("[POST /events] anon finish dedup query error:", dedupErr.message);
      } else if (recent && recent.length > 0) {
        return res.json({ ok: true, dedup: true });
      }
    } else if (!isFinish && sessionId) {
      // play/share: session_id + 시간 기반 dedup
      const { data: recent, error: dedupErr } = await supabaseAdmin
        .from("content_events")
        .select("id")
        .eq("content_id", contentId)
        .eq("event_type", eventType)
        .eq("session_id", sessionId)
        .gte("created_at", threshold)
        .limit(1);

      if (dedupErr) {
        console.error("[POST /events] dedup query error:", dedupErr.message);
      } else if (recent && recent.length > 0) {
        return res.json({ ok: true, dedup: true });
      }
    }

    // ── 5) content_events INSERT ──
    // finish + 로그인: DB 유니크 인덱스(content_id, user_id, event_type, session_id)가
    // 중복을 막아줌 → 23505 에러 시 dedup 처리
    const { error: insertErr } = await supabaseAdmin.from("content_events").insert({
      content_id: contentId,
      content_type: contentType,
      event_type: eventType,
      session_id: sessionId || null,
      user_id: userId,
      meta: meta || {},
    });

    if (insertErr) {
      // 유니크 인덱스 위반 = 세션 내 중복 finish → dedup 정상 처리
      if (insertErr.code === "23505") {
        console.log(`[POST /events] dedup(unique) ${contentType}/${eventType} cid=${contentId} uid=${userId}`);
        return res.json({ ok: true, dedup: true });
      }
      console.error("[POST /events] insert error:", insertErr.message, insertErr.details, insertErr.hint);
      return res.status(400).json({ ok: false, error: "DB_INSERT_FAIL", detail: insertErr.message });
    }

    // complete_count 증가는 DB 트리거(trg_auto_increment_complete)가 자동 처리
    // — INSERT 성공(중복 아님) 시에만 트리거 실행 → +1

    console.log(`[POST /events] OK ${contentType}/${eventType} cid=${contentId} uid=${userId || "anon"}`);
    return res.json({ ok: true });
  } catch (err) {
    // ★ 예상치 못한 에러도 상세 로그 + 400 반환 (절대 500 금지)
    console.error("[POST /events] unexpected error:", err?.message || err, err?.stack);
    return res.status(400).json({ ok: false, error: "UNEXPECTED_ERROR", detail: String(err?.message || err) });
  }
});

// GET /content-metrics/:contentId — 콘텐츠 이벤트 집계
app.get("/content-metrics/:contentId", async (req, res) => {
  try {
    const { contentId } = req.params;
    if (!contentId) {
      return res.status(400).json({ ok: false, error: "MISSING_CONTENT_ID" });
    }

    // content_metrics_v 뷰에서 조회
    const { data, error } = await supabaseAdmin
      .from("content_metrics_v")
      .select("*")
      .eq("content_id", contentId)
      .maybeSingle();

    if (error) {
      console.error("[GET /content-metrics] view error:", error.message);
      // 뷰 미생성 시 빈 데이터 반환
      return res.json({
        ok: true,
        metrics: { finishes_total: 0, shares_total: 0, plays_last_7d: 0, plays_total: 0 }
      });
    }

    return res.json({
      ok: true,
      metrics: data || { finishes_total: 0, shares_total: 0, plays_last_7d: 0, plays_total: 0 }
    });
  } catch (err) {
    console.error("[GET /content-metrics] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 주간 랭킹 API
// =========================

// GET /ranking/weekly — 현재 주(또는 지정 주) 랭킹
app.get("/ranking/weekly", async (req, res) => {
  try {
    const { week_start, limit = 50, offset = 0 } = req.query;
    const params = {
      p_limit: Math.min(parseInt(limit) || 50, 100),
      p_offset: parseInt(offset) || 0,
    };
    if (week_start) params.p_week_start = week_start;

    // 직전 주 명예의 전당 아카이브 자동 체크 (lazy)
    try {
      await supabaseAdmin.rpc("archive_weekly_champion");
    } catch (_) { /* ignore */ }

    const { data, error } = await supabaseAdmin.rpc("get_weekly_ranking", params);
    if (error) {
      console.error("[GET /ranking/weekly] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }
    return res.json({ ok: true, ranking: data || [] });
  } catch (err) {
    console.error("[GET /ranking/weekly] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /ranking/top1 — 홈 티저용 현재 주 1위
app.get("/ranking/top1", async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.rpc("get_ranking_top1");
    if (error) {
      console.error("[GET /ranking/top1] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }
    return res.json({ ok: true, top1: data && data.length > 0 ? data[0] : null });
  } catch (err) {
    console.error("[GET /ranking/top1] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /ranking/hall-of-fame — 명예의 전당
app.get("/ranking/hall-of-fame", async (req, res) => {
  try {
    const { limit = 20, offset = 0 } = req.query;
    const { data, error } = await supabaseAdmin.rpc("get_hall_of_fame", {
      p_limit: Math.min(parseInt(limit) || 20, 50),
      p_offset: parseInt(offset) || 0,
    });
    if (error) {
      console.error("[GET /ranking/hall-of-fame] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }
    return res.json({ ok: true, entries: data || [] });
  } catch (err) {
    console.error("[GET /ranking/hall-of-fame] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// POST /ranking/archive — 수동 아카이브 (관리자 전용)
app.post("/ranking/archive", requireAdmin, async (req, res) => {
  try {
    const { week_start } = req.body;
    const params = {};
    if (week_start) params.p_target_week = week_start;

    const { data, error } = await supabaseAdmin.rpc("archive_weekly_champion", params);
    if (error) {
      console.error("[POST /ranking/archive] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }
    return res.json({ ok: true, result: data });
  } catch (err) {
    console.error("[POST /ranking/archive] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /ranking/me — 내 현재 주 랭킹 포인트 (로그인 필요)
app.get("/ranking/me", requireAuth, async (req, res) => {
  try {
    // auth.uid()를 사용하는 RPC이므로 유저 토큰으로 호출
    const token = req.headers.authorization?.replace("Bearer ", "");
    const { createClient } = await import("@supabase/supabase-js");
    const userSupabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );
    const { data, error } = await userSupabase.rpc("get_my_ranking_points");
    if (error) {
      console.error("[GET /ranking/me] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }
    return res.json({ ok: true, stats: data && data.length > 0 ? data[0] : null });
  } catch (err) {
    console.error("[GET /ranking/me] error:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});


// =========================
// 탐색(Explore) API
// =========================

// GET /explore/popular — 지금 인기 (7일 플레이 기준, 유형 필터)
app.get("/explore/popular", async (req, res) => {
  try {
    const type = String(req.query.type || "all");
    const limitRaw = parseInt(req.query.limit) || 12;
    const limit = Math.min(30, Math.max(1, limitRaw));

    // 1) worldcup/quiz/balance from contents + content_metrics_v
    let contentItems = [];
    if (type === "all" || type === "worldcup" || type === "quiz" || type === "balance") {
      let q = supabaseAdmin
        .from("public_contents_list")
        .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at");
      if (type === "worldcup" || type === "quiz" || type === "balance") {
        q = q.eq("type", type);
      }
      q = q.order("complete_count", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
      const { data } = await q;
      contentItems = (data || []).map(c => ({ ...c, _source: "contents" }));
    }

    // 2) tier from tier_templates
    let tierItems = [];
    if (type === "all" || type === "tier") {
      const { data } = await supabaseAdmin
        .from("tier_templates")
        .select("id, title, cards, play_count, complete_count, like_count, created_at, creator_id")
        .eq("is_public", true)
        .is("deleted_at", null)
        .order("complete_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      // fetch creator names
      const tiers = data || [];
      if (tiers.length > 0) {
        const creatorIds = [...new Set(tiers.map(t => t.creator_id).filter(Boolean))];
        let profileMap = {};
        if (creatorIds.length > 0) {
          const { data: profiles } = await supabaseAdmin
            .from("profiles")
            .select("id, nickname")
            .in("id", creatorIds);
          for (const p of (profiles || [])) profileMap[p.id] = p.nickname;
        }
        tierItems = tiers.map(t => ({
          id: t.id,
          type: "tier",
          title: t.title,
          thumbnail_url: t.cards?.[0]?.image_url || null,
          auto_thumbnail_url: null,
          auto_thumb_media_type: null,
          creator_name: profileMap[t.creator_id] || null,
          play_count: t.play_count || 0,
          complete_count: t.complete_count || 0,
          like_count: t.like_count || 0,
          item_count: t.cards?.length || 0,
          created_at: t.created_at,
          _source: "tier",
        }));
      }
    }

    // 3) bingo
    let bingoItems = [];
    if (type === "all" || type === "bingo") {
      const { data } = await supabaseAdmin
        .from("bingos")
        .select("id, title, thumbnail_url, cells, play_count, complete_count, like_count, created_at, creator_id, size")
        .eq("visibility", "public")
        .eq("status", "published")
        .eq("is_hidden", false)
        .is("deleted_at", null)
        .order("complete_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      const bingos = data || [];
      if (bingos.length > 0) {
        const cids = [...new Set(bingos.map(b => b.creator_id).filter(Boolean))];
        let pm = {};
        if (cids.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
          for (const p of (profiles || [])) pm[p.id] = p.nickname;
        }
        bingoItems = bingos.map(b => ({
          id: b.id,
          type: "bingo",
          title: b.title,
          thumbnail_url: b.thumbnail_url || b.cells?.find(c => c?.image_url)?.image_url || null,
          auto_thumbnail_url: null,
          auto_thumb_media_type: null,
          creator_name: pm[b.creator_id] || null,
          play_count: b.play_count || 0,
          complete_count: b.complete_count || 0,
          like_count: b.like_count || 0,
          item_count: b.size || 0,
          created_at: b.created_at,
          _source: "bingo",
        }));
      }
    }

    // 4) ptest
    let ptestItems = [];
    if (type === "all" || type === "ptest") {
      const { data } = await supabaseAdmin
        .from("personality_tests")
        .select("id, title, thumbnail_url, questions, results, play_count, complete_count, like_count, created_at, creator_id")
        .eq("visibility", "public")
        .eq("status", "published")
        .eq("is_hidden", false)
        .is("deleted_at", null)
        .order("complete_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      const tests = data || [];
      if (tests.length > 0) {
        const cids = [...new Set(tests.map(t => t.creator_id).filter(Boolean))];
        let pm = {};
        if (cids.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
          for (const p of (profiles || [])) pm[p.id] = p.nickname;
        }
        ptestItems = tests.map(t => ({
          id: t.id,
          type: "ptest",
          title: t.title,
          thumbnail_url: t.thumbnail_url || t.results?.find(r => r?.image_url)?.image_url || null,
          auto_thumbnail_url: null,
          auto_thumb_media_type: null,
          creator_name: pm[t.creator_id] || null,
          play_count: t.play_count || 0,
          complete_count: t.complete_count || 0,
          like_count: t.like_count || 0,
          item_count: Array.isArray(t.questions) ? t.questions.length : 0,
          created_at: t.created_at,
          _source: "ptest",
        }));
      }
    }

    // 5) Merge + enrich with 7d metrics
    let items = [...contentItems, ...tierItems, ...bingoItems, ...ptestItems];
    if (items.length > 0) {
      const ids = items.map(i => i.id);
      const { data: metrics } = await supabaseAdmin
        .from("content_metrics_v")
        .select("content_id, plays_last_7d, finishes_total")
        .in("content_id", ids);
      const metricsMap = {};
      for (const m of (metrics || [])) metricsMap[m.content_id] = m;
      items = items.map(i => ({
        ...i,
        plays_last_7d: metricsMap[i.id]?.plays_last_7d || 0,
        finishes_total: metricsMap[i.id]?.finishes_total || 0,
      }));
      // sort by complete_count (모든 타입 공통), then 7d plays, then created_at
      // 빙고/심리는 content_events에 데이터가 없어 plays_last_7d=0이므로 complete_count 우선
      items.sort((a, b) =>
        (b.complete_count - a.complete_count) ||
        (b.plays_last_7d - a.plays_last_7d) ||
        (new Date(b.created_at) - new Date(a.created_at))
      );
    }
    items = items.slice(0, limit);
    items.forEach(i => delete i._source);

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("[GET /explore/popular]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /explore/trending — 급상승 (48h 비교)
// 빙고/심리는 content_events에 데이터가 없어서 RPC로 못 잡으므로,
// 자체 테이블에서 "최근 7일 생성 + complete_count 높음" 기반으로 fallback 보충
app.get("/explore/trending", async (req, res) => {
  try {
    const limitRaw = parseInt(req.query.limit) || 10;
    const limit = Math.min(20, Math.max(1, limitRaw));

    const { data: trending, error } = await supabaseAdmin.rpc("get_trending_contents", { p_limit: limit });
    if (error) {
      console.error("[GET /explore/trending] rpc error:", error.message);
      return res.status(500).json({ ok: false, error: "RPC_FAIL" });
    }

    // enrich with content metadata
    const wcqIds = (trending || []).filter(t => t.content_type !== "tier").map(t => t.content_id);
    const tierIds = (trending || []).filter(t => t.content_type === "tier").map(t => t.content_id);

    let contentMap = {};
    if (wcqIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("public_contents_list")
        .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at")
        .in("id", wcqIds);
      for (const c of (data || [])) contentMap[c.id] = c;
    }
    let tierMap = {};
    if (tierIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("tier_templates")
        .select("id, title, cards, play_count, complete_count, like_count, created_at, creator_id")
        .in("id", tierIds)
        .eq("is_public", true)
        .is("deleted_at", null);
      const tiers = data || [];
      if (tiers.length > 0) {
        const creatorIds = [...new Set(tiers.map(t => t.creator_id).filter(Boolean))];
        let profileMap = {};
        if (creatorIds.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", creatorIds);
          for (const p of (profiles || [])) profileMap[p.id] = p.nickname;
        }
        for (const t of tiers) {
          tierMap[t.id] = {
            id: t.id, type: "tier", title: t.title,
            thumbnail_url: t.cards?.[0]?.image_url || null,
            auto_thumbnail_url: null, auto_thumb_media_type: null,
            creator_name: profileMap[t.creator_id] || null,
            play_count: t.play_count || 0, complete_count: t.complete_count || 0,
            like_count: t.like_count || 0, item_count: t.cards?.length || 0,
            created_at: t.created_at,
          };
        }
      }
    }

    let items = (trending || []).map(t => {
      const meta = contentMap[t.content_id] || tierMap[t.content_id];
      if (!meta) return null;
      return {
        ...meta,
        recent_count: Number(t.recent_count),
        prev_count: Number(t.prev_count),
        growth: Number(t.growth),
      };
    }).filter(Boolean);

    // ── 빙고/심리 fallback: 최근 7일 + complete_count >= 1, complete_count 순 ──
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: bData } = await supabaseAdmin
      .from("bingos")
      .select("id, title, thumbnail_url, cells, play_count, complete_count, like_count, created_at, creator_id, size")
      .eq("visibility", "public")
      .eq("status", "published")
      .eq("is_hidden", false)
      .is("deleted_at", null)
      .gte("created_at", since)
      .gte("complete_count", 1)
      .order("complete_count", { ascending: false })
      .limit(limit);
    const { data: pData } = await supabaseAdmin
      .from("personality_tests")
      .select("id, title, thumbnail_url, questions, results, play_count, complete_count, like_count, created_at, creator_id")
      .eq("visibility", "public")
      .eq("status", "published")
      .eq("is_hidden", false)
      .is("deleted_at", null)
      .gte("created_at", since)
      .gte("complete_count", 1)
      .order("complete_count", { ascending: false })
      .limit(limit);

    const fallbackCreatorIds = [
      ...new Set([
        ...(bData || []).map(b => b.creator_id),
        ...(pData || []).map(t => t.creator_id),
      ].filter(Boolean)),
    ];
    let fbProfileMap = {};
    if (fallbackCreatorIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles").select("id, nickname").in("id", fallbackCreatorIds);
      for (const p of (profiles || [])) fbProfileMap[p.id] = p.nickname;
    }

    const bingoItems = (bData || []).map(b => ({
      id: b.id, type: "bingo", title: b.title,
      thumbnail_url: b.thumbnail_url || b.cells?.find(c => c?.image_url)?.image_url || null,
      auto_thumbnail_url: null, auto_thumb_media_type: null,
      creator_name: fbProfileMap[b.creator_id] || null,
      play_count: b.play_count || 0, complete_count: b.complete_count || 0,
      like_count: b.like_count || 0, item_count: b.size || 0,
      created_at: b.created_at,
      recent_count: b.complete_count || 0, prev_count: 0, growth: b.complete_count || 0,
    }));
    const ptestItems = (pData || []).map(t => ({
      id: t.id, type: "ptest", title: t.title,
      thumbnail_url: t.thumbnail_url || t.results?.find(r => r?.image_url)?.image_url || null,
      auto_thumbnail_url: null, auto_thumb_media_type: null,
      creator_name: fbProfileMap[t.creator_id] || null,
      play_count: t.play_count || 0, complete_count: t.complete_count || 0,
      like_count: t.like_count || 0,
      item_count: Array.isArray(t.questions) ? t.questions.length : 0,
      created_at: t.created_at,
      recent_count: t.complete_count || 0, prev_count: 0, growth: t.complete_count || 0,
    }));

    // 머지 후 growth desc 정렬 + 중복 제거 + limit
    const seen = new Set();
    items = [...items, ...bingoItems, ...ptestItems]
      .filter(i => {
        const k = `${i.type}:${i.id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => (b.growth - a.growth) || (b.complete_count - a.complete_count))
      .slice(0, limit);

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("[GET /explore/trending]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /explore/rising — 새로 뜨는 (7일 이내 생성 + 반응 있음, 유형 필터)
app.get("/explore/rising", async (req, res) => {
  try {
    const type = String(req.query.type || "all");
    const limitRaw = parseInt(req.query.limit) || 10;
    const limit = Math.min(20, Math.max(1, limitRaw));
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    // 1) Recent worldcup/quiz/balance
    let cData = [];
    if (type === "all" || type === "worldcup" || type === "quiz" || type === "balance") {
      let q = supabaseAdmin
        .from("public_contents_list")
        .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at")
        .gte("created_at", since);
      if (type !== "all") q = q.eq("type", type);
      const { data } = await q.order("complete_count", { ascending: false }).limit(limit);
      cData = data || [];
    }

    // 2) Recent tier
    let tData = null;
    if (type === "all" || type === "tier") {
      ({ data: tData } = await supabaseAdmin
        .from("tier_templates")
        .select("id, title, cards, play_count, complete_count, like_count, created_at, creator_id")
        .eq("is_public", true)
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("complete_count", { ascending: false })
        .limit(limit));
    }
    const tiers = tData || [];
    let tierItems = [];
    if (tiers.length > 0) {
      const creatorIds = [...new Set(tiers.map(t => t.creator_id).filter(Boolean))];
      let profileMap = {};
      if (creatorIds.length > 0) {
        const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", creatorIds);
        for (const p of (profiles || [])) profileMap[p.id] = p.nickname;
      }
      tierItems = tiers.map(t => ({
        id: t.id, type: "tier", title: t.title,
        thumbnail_url: t.cards?.[0]?.image_url || null,
        auto_thumbnail_url: null, auto_thumb_media_type: null,
        creator_name: profileMap[t.creator_id] || null,
        play_count: t.play_count || 0, complete_count: t.complete_count || 0,
        like_count: t.like_count || 0, item_count: t.cards?.length || 0,
        created_at: t.created_at,
      }));
    }

    // 3) Recent bingo
    let bData = null;
    if (type === "all" || type === "bingo") {
      ({ data: bData } = await supabaseAdmin
        .from("bingos")
        .select("id, title, thumbnail_url, cells, play_count, complete_count, like_count, created_at, creator_id, size")
        .eq("visibility", "public")
        .eq("status", "published")
        .eq("is_hidden", false)
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("complete_count", { ascending: false })
        .limit(limit));
    }
    const bingos = bData || [];
    let bingoItems = [];
    if (bingos.length > 0) {
      const cids = [...new Set(bingos.map(b => b.creator_id).filter(Boolean))];
      let pm = {};
      if (cids.length > 0) {
        const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
        for (const p of (profiles || [])) pm[p.id] = p.nickname;
      }
      bingoItems = bingos.map(b => ({
        id: b.id, type: "bingo", title: b.title,
        thumbnail_url: b.thumbnail_url || b.cells?.find(c => c?.image_url)?.image_url || null,
        auto_thumbnail_url: null, auto_thumb_media_type: null,
        creator_name: pm[b.creator_id] || null,
        play_count: b.play_count || 0, complete_count: b.complete_count || 0,
        like_count: b.like_count || 0, item_count: b.size || 0,
        created_at: b.created_at,
      }));
    }

    // 4) Recent ptest
    let pData = null;
    if (type === "all" || type === "ptest") {
      ({ data: pData } = await supabaseAdmin
        .from("personality_tests")
        .select("id, title, thumbnail_url, questions, results, play_count, complete_count, like_count, created_at, creator_id")
        .eq("visibility", "public")
        .eq("status", "published")
        .eq("is_hidden", false)
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("complete_count", { ascending: false })
        .limit(limit));
    }
    const tests = pData || [];
    let ptestItems = [];
    if (tests.length > 0) {
      const cids = [...new Set(tests.map(t => t.creator_id).filter(Boolean))];
      let pm = {};
      if (cids.length > 0) {
        const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
        for (const p of (profiles || [])) pm[p.id] = p.nickname;
      }
      ptestItems = tests.map(t => ({
        id: t.id, type: "ptest", title: t.title,
        thumbnail_url: t.thumbnail_url || t.results?.find(r => r?.image_url)?.image_url || null,
        auto_thumbnail_url: null, auto_thumb_media_type: null,
        creator_name: pm[t.creator_id] || null,
        play_count: t.play_count || 0, complete_count: t.complete_count || 0,
        like_count: t.like_count || 0,
        item_count: Array.isArray(t.questions) ? t.questions.length : 0,
        created_at: t.created_at,
      }));
    }

    let items = [...(cData || []), ...tierItems, ...bingoItems, ...ptestItems];
    // filter: must have at least 1 complete
    items = items.filter(i => (i.complete_count || 0) >= 1);
    items.sort((a, b) => (b.complete_count - a.complete_count) || (new Date(b.created_at) - new Date(a.created_at)));
    items = items.slice(0, limit);

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("[GET /explore/rising]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// GET /explore/featured — 추천 콘텐츠 (운영자 선정)
// =============================================
// GET /explore/views-battle — 🔥 조회수 대결 퀴즈 모음 (탐색 > 발견)
// 문제의 절반 이상이 조회수 대결(mcq + media_display_option.views_battle)인 공개 퀴즈, 플레이 많은 순.
// 문제 표를 훑어야 해서 10분 캐시.
// =============================================
let _vbExploreCache = { at: 0, counts: null };
app.get("/explore/views-battle", async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit) || 12));
    if (!_vbExploreCache.counts || Date.now() - _vbExploreCache.at > 10 * 60 * 1000) {
      // 직접 입력(가격·인구 등 숫자 비교)은 "조회수" 대결이 아니므로 제외 — 유튜브 조회수 문제만 셈
      const rows = await _fetchAllRows("quiz_questions", (q) =>
        q.not("media_display_option->views_battle", "is", null).is("media_display_option->views_battle->>manual", null), "content_id");
      const counts = {};
      for (const r of (rows || [])) counts[r.content_id] = (counts[r.content_id] || 0) + 1;
      _vbExploreCache = { at: Date.now(), counts };
    }
    const ids = Object.keys(_vbExploreCache.counts);
    if (ids.length === 0) return res.json({ ok: true, items: [] });
    const { data, error } = await supabaseAdmin
      .from("public_contents_list")
      .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at")
      .in("id", ids.slice(0, 300))
      .eq("type", "quiz")
      .order("play_count", { ascending: false })
      .limit(100);
    if (error) {
      console.error("[GET /explore/views-battle] db error:", error.message);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    const items = (data || [])
      .filter((c) => (_vbExploreCache.counts[c.id] || 0) * 2 >= (c.item_count || 0))
      .slice(0, limit);
    return res.json({ ok: true, items });
  } catch (err) {
    console.error("[GET /explore/views-battle] error:", err.message);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

app.get("/explore/featured", async (req, res) => {
  try {
    const limitRaw = parseInt(req.query.limit) || 10;
    const limit = Math.min(20, Math.max(1, limitRaw));

    const { data: featured, error } = await supabaseAdmin
      .from("featured_contents")
      .select("content_id, content_type, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.error("[GET /explore/featured] db error:", error.message);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    if (!featured || featured.length === 0) {
      return res.json({ ok: true, items: [] });
    }

    const wcqIds = featured.filter(f => f.content_type === "worldcup" || f.content_type === "quiz").map(f => f.content_id);
    const tierIds = featured.filter(f => f.content_type === "tier").map(f => f.content_id);
    const bingoIds = featured.filter(f => f.content_type === "bingo").map(f => f.content_id);
    const ptestIds = featured.filter(f => f.content_type === "ptest").map(f => f.content_id);

    let contentMap = {};
    if (wcqIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("public_contents_list")
        .select("id, type, title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, creator_name, play_count, complete_count, like_count, item_count, created_at")
        .in("id", wcqIds);
      for (const c of (data || [])) contentMap[c.id] = c;
    }
    let tierMap = {};
    if (tierIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("tier_templates")
        .select("id, title, cards, play_count, complete_count, like_count, created_at, creator_id")
        .in("id", tierIds)
        .eq("is_public", true)
        .is("deleted_at", null);
      const tiers = data || [];
      if (tiers.length > 0) {
        const creatorIds = [...new Set(tiers.map(t => t.creator_id).filter(Boolean))];
        let profileMap = {};
        if (creatorIds.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", creatorIds);
          for (const p of (profiles || [])) profileMap[p.id] = p.nickname;
        }
        for (const t of tiers) {
          tierMap[t.id] = {
            id: t.id, type: "tier", title: t.title,
            thumbnail_url: t.cards?.[0]?.image_url || null,
            auto_thumbnail_url: null, auto_thumb_media_type: null,
            creator_name: profileMap[t.creator_id] || null,
            play_count: t.play_count || 0, complete_count: t.complete_count || 0,
            like_count: t.like_count || 0, item_count: t.cards?.length || 0,
            created_at: t.created_at,
          };
        }
      }
    }
    let bingoMap = {};
    if (bingoIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("bingos")
        .select("id, title, thumbnail_url, cells, play_count, complete_count, like_count, created_at, creator_id, size")
        .in("id", bingoIds);
      const bingos = data || [];
      if (bingos.length > 0) {
        const cids = [...new Set(bingos.map(b => b.creator_id).filter(Boolean))];
        let pm = {};
        if (cids.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
          for (const p of (profiles || [])) pm[p.id] = p.nickname;
        }
        for (const b of bingos) {
          bingoMap[b.id] = {
            id: b.id, type: "bingo", title: b.title,
            thumbnail_url: b.thumbnail_url || b.cells?.find(c => c?.image_url)?.image_url || null,
            auto_thumbnail_url: null, auto_thumb_media_type: null,
            creator_name: pm[b.creator_id] || null,
            play_count: b.play_count || 0, complete_count: b.complete_count || 0,
            like_count: b.like_count || 0, item_count: b.size || 0,
            created_at: b.created_at,
          };
        }
      }
    }
    let ptestMap = {};
    if (ptestIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("personality_tests")
        .select("id, title, thumbnail_url, questions, results, play_count, complete_count, like_count, created_at, creator_id")
        .in("id", ptestIds);
      const tests = data || [];
      if (tests.length > 0) {
        const cids = [...new Set(tests.map(t => t.creator_id).filter(Boolean))];
        let pm = {};
        if (cids.length > 0) {
          const { data: profiles } = await supabaseAdmin.from("profiles").select("id, nickname").in("id", cids);
          for (const p of (profiles || [])) pm[p.id] = p.nickname;
        }
        for (const t of tests) {
          ptestMap[t.id] = {
            id: t.id, type: "ptest", title: t.title,
            thumbnail_url: t.thumbnail_url || t.results?.find(r => r?.image_url)?.image_url || null,
            auto_thumbnail_url: null, auto_thumb_media_type: null,
            creator_name: pm[t.creator_id] || null,
            play_count: t.play_count || 0, complete_count: t.complete_count || 0,
            like_count: t.like_count || 0,
            item_count: Array.isArray(t.questions) ? t.questions.length : 0,
            created_at: t.created_at,
          };
        }
      }
    }

    // preserve featured sort_order
    const items = featured.map(f => {
      const meta = contentMap[f.content_id] || tierMap[f.content_id] || bingoMap[f.content_id] || ptestMap[f.content_id];
      if (!meta) return null;
      return { ...meta, featured_order: f.sort_order };
    }).filter(Boolean);

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("[GET /explore/featured]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// POST /admin/featured — 추천 콘텐츠 추가 (admin)
app.post("/admin/featured", requireAdmin, async (req, res) => {
  try {
    const { content_id, content_type, sort_order = 0, memo } = req.body;
    if (!content_id || !content_type) {
      return res.status(400).json({ ok: false, error: "MISSING_FIELDS" });
    }
    const { data, error } = await supabaseAdmin
      .from("featured_contents")
      .upsert({ content_id, content_type, sort_order: sort_order || 0, memo: memo || null, is_active: true }, { onConflict: "content_id,content_type" })
      .select();
    if (error) {
      console.error("[POST /admin/featured] db error:", error.message);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    return res.json({ ok: true, item: data?.[0] || null });
  } catch (err) {
    console.error("[POST /admin/featured]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// DELETE /admin/featured/:contentId — 추천 해제 (admin)
app.delete("/admin/featured/:contentId", requireAdmin, async (req, res) => {
  try {
    const { contentId } = req.params;
    const { error } = await supabaseAdmin
      .from("featured_contents")
      .delete()
      .eq("content_id", contentId);
    if (error) {
      console.error("[DELETE /admin/featured] db error:", error.message);
      return res.status(500).json({ ok: false, error: "DB_ERROR" });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /admin/featured]", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});


// =========================
// 월드컵 매치/판 기록 헬퍼
// =========================
async function recordWorldcupMatch(room, candA, candB, winner, loser, isTie, meta) {
  try {
    const { error } = await supabaseAdmin.from("worldcup_matches").insert({
      content_id: room.contentId,
      room_id: room.id || null,
      match_round: room._roundLabel || null,
      candidate_a_id: candA?.id || null,
      candidate_b_id: candB?.id || null,
      winner_candidate_id: winner.id,
      loser_candidate_id: loser?.id || null,
      is_tie: !!isTie,
      meta: meta || {},
    });
    if (error) console.warn("[worldcup_matches] insert error:", error.message);
    else console.log(`[worldcup_matches] recorded: ${winner.name} beat ${loser?.name} (${room._roundLabel})`);
  } catch (err) {
    console.warn("[worldcup_matches] insert failed:", err.message);
  }
}

async function recordWorldcupRun(room, championCand) {
  try {
    const { error } = await supabaseAdmin.from("worldcup_runs").insert({
      content_id: room.contentId,
      room_id: room.id || null,
      total_players: room.players.size,
      champion_candidate_id: championCand.id,
      meta: {},
    });
    if (error) console.warn("[worldcup_runs] insert error:", error.message);
    else console.log(`[worldcup_runs] recorded: champion=${championCand.name} contentId=${room.contentId}`);
  } catch (err) {
    console.warn("[worldcup_runs] insert failed:", err.message);
  }
}

// =========================
// 방 메모리
// =========================
const rooms = new Map();
const GRACE_MS = 15000;
const MAX_PLAYERS = 6;
// ✅ 호스트가 방 생성 시 선택 가능한 최대 인원 옵션 (모든 모드 공통)
const ALLOWED_MAX_PLAYERS = [2, 4, 6, 8];
function _normalizeMaxPlayers(v) {
  const n = Number(v);
  return ALLOWED_MAX_PLAYERS.includes(n) ? n : MAX_PLAYERS;
}
const userRoomMap = new Map();
const inviteCodeMap = new Map(); // inviteCode → roomId

// ── 멀티 티어 공용 상수 ──
const TIER_SLOT_LAST = "__LAST__";
const TIER_MAX_REVOTES = 2;
const TIER_DEFAULT_CARD_LIMIT = 30;
const TIER_CARD_LIMIT_OPTIONS = [0, 20, 30, 50]; // 0 = 전체
const TIER_REVIEW_COOLDOWN_MS = 2000; // 재검토 요청 쿨다운(ms)

function generateInviteCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
    if (!inviteCodeMap.has(code)) return code;
  }
  // 충돌 50회 실패 시 7자리 폴백
  return String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0");
}

function isInviteCode(str) {
  return /^\d{6,7}$/.test(str);
}

/** 닉네임 확정: payload 우선순위 → handshake fallback → "player" */
function pickNick(socket, payload) {
  const raw = payload?.nickname || payload?.name || payload?.hostName
    || socket?.handshake?.auth?.nickname || "player";
  const trimmed = String(raw).trim().slice(0, 20);
  return trimmed || "player";
}

// =========================
// 타이머 정리 유틸
// =========================
function clearRoomTimers(room) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  if (room.quizTimer) { clearTimeout(room.quizTimer); room.quizTimer = null; }
  if (room.quizShowTimer) { clearTimeout(room.quizShowTimer); room.quizShowTimer = null; }
}

// =========================
// 방 수명관리 상수
// =========================
const ROOM_HOST_POLICY = "END_ROOM"; // "END_ROOM" | "TRANSFER"
const EMPTY_ROOM_TTL_MS = 30_000;    // 방이 비면 30초 후 삭제

// =========================
// 방 삭제 / 정리 함수
// =========================

/** 방 완전 삭제 — 모든 타이머 정리, userRoomMap 정리, rooms Map 제거 */
function deleteRoom(roomId, reason = "UNKNOWN") {
  const room = rooms.get(roomId);
  if (!room) return;

  // 게임 타이머 정리
  clearRoomTimers(room);

  // emptyRoom TTL 타이머 정리
  if (room.emptyRoomTimer) {
    clearTimeout(room.emptyRoomTimer);
    room.emptyRoomTimer = null;
  }

  // disconnect 유예 타이머 전부 정리
  if (room.disconnected) {
    for (const [, disc] of room.disconnected) {
      clearTimeout(disc.timeoutId);
    }
    room.disconnected.clear();
  }

  // 방 내 소켓에게 room:closed 알림
  io.to(roomId).emit("room:closed", { roomId, reason });

  // inviteCode 정리
  if (room.inviteCode) {
    inviteCodeMap.delete(room.inviteCode);
  }

  // userRoomMap 정리
  for (const userId of room.players.keys()) {
    if (userRoomMap.get(userId) === roomId) userRoomMap.delete(userId);
  }

  rooms.delete(roomId);
  console.log(`[방 삭제] roomId=${roomId} inviteCode=${room.inviteCode || "-"} 사유=${reason}`);
}

/** 조건부 방 정리 — players=0 AND disconnected=0 이면 TTL 타이머 시작 */
function maybeCleanupRoom(roomId, reason = "EMPTY") {
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.players.size > 0 || (room.disconnected && room.disconnected.size > 0)) {
    // 아직 사람 있음 → emptyRoomTimer 취소 (재입장)
    if (room.emptyRoomTimer) {
      clearTimeout(room.emptyRoomTimer);
      room.emptyRoomTimer = null;
    }
    return;
  }

  // 이미 타이머 걸려있으면 중복 방지
  if (room.emptyRoomTimer) return;

  room.emptyRoomTimer = setTimeout(() => {
    room.emptyRoomTimer = null;
    // 재확인
    if (room.players.size === 0 && (!room.disconnected || room.disconnected.size === 0)) {
      deleteRoom(roomId, reason);
    }
  }, EMPTY_ROOM_TTL_MS);
}

/** 호스트 퇴장 처리 — END_ROOM이면 방 종료, TRANSFER이면 승격 */
function handleHostLeave(room) {
  if (ROOM_HOST_POLICY === "END_ROOM") {
    deleteRoom(room.id, "HOST_LEFT");
    return true; // 방 삭제됨
  }

  // TRANSFER: 남은 플레이어 중 첫 번째를 호스트로 승격
  if (room.players.size > 0) {
    const nextHost = room.players.keys().next().value;
    room.hostUserId = nextHost;
    console.log(`[호스트 승격] roomId=${room.id} 새호스트=${nextHost}`);
    io.to(room.id).emit("room:state", publicRoom(room));
    return false;
  }

  // 남은 사람 없으면 삭제
  deleteRoom(room.id, "HOST_LEFT");
  return true;
}

// =========================
// 공통 Sync / Public 헬퍼
// =========================

function buildSyncPayload(room, userId) {
  // ── 퀴즈 모드 (quiz 진행 중) ──
  if (room.mode === "quiz" && room.quiz) {
    const q = room.quiz;
    const question = q.questions[q.questionIndex];
    const remainingSec = room.roundEndsAt
      ? Math.max(0, Math.ceil((room.roundEndsAt - Date.now()) / 1000))
      : 0;

    return {
      roomId: room.id,
      mode: "quiz",
      phase: q.phase || "lobby",
      content: room.content || null,
      isHost: room.hostUserId === userId,
      quizMode: room.quizMode || "normal",
      quiz: {
        questionIndex: q.questionIndex,
        totalQuestions: q.questions.length,
        question: question ? safeQuestion(question, q.questionIndex, q.questions.length) : null,
        myAnswer: q.answers.get(userId)?.answer ?? null,
        submitted: q.answers.has(userId),
        scores: buildQuizScores(room),
        teamMode: !!room.teamMode,
        teamScores: room.teamMode ? _buildTeamScores(room) : null,
        timer: { enabled: !!room.timerEnabled, sec: room.timerSec || 0, remainingSec },
        youtube: q.youtube || null,
        readyPlayers: Array.from(q.readyPlayers),
        lastReveal: q.lastReveal || null,
        lastScoreboard: q.lastScoreboard || null,
        speedSolver: q.speedSolver || null,
      }
    };
  }

  // ── 멀티 티어 모드 ──
  if (room.mode === "tier" && room.tier) {
    const t = room.tier;
    const remainingSec = room.roundEndsAt
      ? Math.max(0, Math.ceil((room.roundEndsAt - Date.now()) / 1000))
      : 0;
    const currentCard = t.cardOrder[t.currentCardIdx] != null
      ? t.cardMap[t.cardOrder[t.currentCardIdx]]
      : null;
    return {
      roomId: room.id,
      mode: "tier",
      tierPhase: t.tierPhase || "lobby",
      content: room.content || null,
      isHost: room.hostUserId === userId,
      timer: { enabled: !!room.timerEnabled, sec: room.timerSec || 0, remainingSec },
      tier: {
        board: t.board,
        tierMeta: t.tierMeta,
        cardMap: t.cardMap,
        currentCard,
        currentCardIdx: t.currentCardIdx,
        totalCards: t.cardOrder.length,
        myVote: t.votes.get(userId) || null,
        committed: room.committed.has(userId),
        revoteCount: t.revoteCount || 0,
        maxRevotes: TIER_MAX_REVOTES,
        tiedOptions: t.tiedOptions || [],
        history: t.history || [],
        currentReview: t.currentReview ? {
          cardId: t.currentReview.cardId,
          card: t.cardMap?.[t.currentReview.cardId] || null,
          currentTierName: t.tierMeta?.find(m => m.id === t.currentReview.currentTierId)?.name || "",
        } : null,
      }
    };
  }

  // ── 월드컵 모드 (기존) ──
  const player = room.players.get(userId);
  const remainingSec = room.roundEndsAt
    ? Math.max(0, Math.ceil((room.roundEndsAt - Date.now()) / 1000))
    : 0;
  return {
    roomId: room.id,
    mode: room.mode || "worldcup",
    phase: room.phase || "lobby",
    roundIndex: room.roundIndex || 0,
    totalMatches: room.totalMatches || 0,
    ...(room.isBalance ? {} : wcRoundInfo(room)),
    currentMatch: room.currentMatch || null,
    content: room.content || null,
    timer: { enabled: !!room.timerEnabled, sec: room.timerSec || 0, remainingSec },
    myChoice: player?.choice || null,
    committed: room.committed.has(userId),
    scores: buildScores(room),
    isHost: room.hostUserId === userId,
    lastReveal: room.lastReveal || null
  };
}

function publicRoom(room) {
  const playersList = Array.from(room.players.entries()).map(([userId, p]) => {
    let status;
    if (room.disconnected?.has(userId)) {
      status = "재접속 대기…";
    } else if (room.mode === "tier" && room.tier) {
      const tp = room.tier.tierPhase;
      if (tp === "collecting_votes" || tp === "resolving_tie") {
        status = room.committed.has(userId) ? "투표 완료" : "투표 중…";
      } else if (tp === "review_voting") {
        status = room.committed.has(userId) ? "투표 완료" : "재검토 투표 중…";
      } else if (tp === "host_deciding") {
        status = room.hostUserId === userId ? "결정 중…" : "대기 중…";
      } else if (tp === "final_review") {
        status = "최종 검토 중…";
      } else if (tp === "completed") {
        status = "완료";
      } else {
        status = "대기 중…";
      }
    } else if (room.mode === "quiz" && room.quiz) {
      const q = room.quiz;
      if (q.phase === "answering") {
        if (room.quizMode === "speed") {
          if (q.speedSolver?.userId === userId) status = "정답!";
          else if (q.answers.has(userId)) status = "제출 완료";
          else status = "도전 중…";
        } else {
          status = q.answers.has(userId) ? "제출 완료" : "답변 중…";
        }
      } else if (q.phase === "show") {
        const curQ = q.questions[q.questionIndex];
        if (curQ?.type === "audio_youtube" || curQ?.type === "video_youtube") {
          status = q.readyPlayers.has(userId) ? "준비 완료" : "준비 중…";
        } else {
          status = "대기 중…";
        }
      } else {
        status = "대기 중…";
      }
    } else {
      status = room.committed.has(userId) ? "선택 완료" : "선택 중…";
    }
    return { userId, name: p.name, status, isGuest: !!p.isGuest, avatar_url: p.avatar_url || null, team: p.team || null };
  });

  // ── 멀티 티어: 전용 payload ──
  if (room.mode === "tier") {
    const t = room.tier || {};
    const currentCard = t.cardOrder?.[t.currentCardIdx] != null
      ? t.cardMap?.[t.cardOrder[t.currentCardIdx]] || null
      : null;
    return {
      id: room.id,
      inviteCode: room.inviteCode || null,
      hostUserId: room.hostUserId,
      mode: "tier",
      phase: "lobby", // 기존 클라이언트 호환용 (무시됨)
      tierPhase: t.tierPhase || "lobby",
      content: room.content || null,
      players: playersList,
      maxPlayers: room.maxPlayers || MAX_PLAYERS,
      timerEnabled: !!room.timerEnabled,
      timerSec: room.timerSec || 45,
      // ✅ 게스트에게도 선택 방식 노출 (대기실 뱃지용)
      tierSelectionMode: room.selectionMode || "random",
      tierSelectedCount: Array.isArray(room.selectedCardIds) ? room.selectedCardIds.length : 0,
      tier: {
        currentCard,
        currentCardIdx: t.currentCardIdx ?? -1,
        totalCards: t.cardOrder?.length || 0,
        board: t.board || {},
        tierMeta: t.tierMeta || [],
        revoteCount: t.revoteCount || 0,
        maxRevotes: TIER_MAX_REVOTES,
        tiedOptions: t.tiedOptions || [],
        votedCount: room.committed.size,
        totalPlayers: room.players.size,
        currentReview: t.currentReview ? {
          cardId: t.currentReview.cardId,
          card: t.cardMap?.[t.currentReview.cardId] || null,
          currentTierName: t.tierMeta?.find(m => m.id === t.currentReview.currentTierId)?.name || "",
          approveCount: t.currentReview.approvals?.size || 0,
          rejectCount: t.currentReview.rejections?.size || 0,
        } : null,
      }
    };
  }

  return {
    id: room.id,
    inviteCode: room.inviteCode || null,
    hostUserId: room.hostUserId,
    mode: room.mode || "worldcup",
    phase: room.mode === "quiz"
      ? (room.quiz?.phase || "lobby")
      : (room.phase || "lobby"),
    roundIndex: room.roundIndex || 0,
    totalMatches: room.totalMatches || 0,
    ...((room.mode === "worldcup" && !room.isBalance) ? wcRoundInfo(room) : {}),
    currentMatch: room.currentMatch || null,
    content: room.content || null,
    players: playersList,
    maxPlayers: room.maxPlayers || MAX_PLAYERS,
    // ✅ 월드컵 강수/선발방식 옵션
    wcRound: room.wcRound || 0,
    wcPick: room.wcPick || "random",
    // ✅ 타이머 설정 (로비 배지 + 클라이언트 동기화용)
    timerEnabled: !!room.timerEnabled,
    timerSec: room.timerSec || 45,
    // ✅ 동률 시 재투표 옵션
    revoteEnabled: room.revoteEnabled !== false,
    revoteCount: room.revoteCount || 0,
    maxRevotes: 2,
    // ✅ 재접속 시 유튜브 구간 재생 복원용
    quizYoutube: room.quiz?.youtube || null,
    // ✅ 퀴즈 모드 (normal / speed)
    quizMode: room.quizMode || "normal",
    // ✅ 퀴즈 팀전 (blueScore/redScore는 개인 점수 합산, 점수 없으면 0)
    teamMode: !!room.teamMode,
    teamScores: room.teamMode ? _buildTeamScores(room) : null
  };
}

// =========================
// 월드컵 헬퍼 (기존 그대로)
// =========================

async function loadCandidates(contentId, userId, isAdmin) {
  const { data: content, error: cErr } = await supabaseAdmin
    .from("contents")
    .select("*")
    .eq("id", contentId)
    .single();

  if (cErr || !content) return { error: "CONTENT_NOT_FOUND" };
  if (content.is_hidden && !isAdmin) return { error: "CONTENT_HIDDEN" };
  if (content.mode !== "worldcup" && content.mode !== "balance") return { error: "NOT_WORLDCUP" };

  if (content.visibility === "private") {
    if (content.owner_id !== userId && !isAdmin) {
      return { error: "NOT_ALLOWED" };
    }
  }

  let rows;
  try {
    rows = await _fetchAllRows("worldcup_candidates", q =>
      q.eq("content_id", contentId)
       .eq("is_active", true)
       .order("sort_order", { ascending: true })
       .order("id", { ascending: true }));
  } catch (e) {
    return { error: "CANDIDATES_LOAD_FAILED" };
  }
  if (!rows) return { error: "CANDIDATES_LOAD_FAILED" };
  if (rows.length < 2) return { error: "NOT_ENOUGH_CANDIDATES" };

  // ✅ 전체 후보 반환 (강수 선택은 selectCandidatesForRoom에서 처리)
  const mapped = rows.map(c => ({
    id: c.id,
    name: c.name,
    mediaType: c.media_type || "image",
    mediaUrl: c.media_url || "",
    startSec: c.start_sec || 0,
    durationSec: c.duration_sec || 0,
    thumbnail_url: c.thumbnail_url || ""
  }));
  // ✅ 디버그: 첫 3개 후보의 미디어 정보 출력
  console.log(`[loadCandidates] contentId=${contentId} total=${mapped.length}`);
  mapped.slice(0, 3).forEach((c, i) => {
    console.log(`  [${i}] name="${c.name}" mediaUrl="${(c.mediaUrl || "").slice(0, 80)}" mediaType="${c.mediaType}"`);
  });
  return {
    // [2026-05-04] variant_type/is_admin_variant 포함 (월드컵도 향후 variant 도입 시 호환)
    content: { id: content.id, title: content.title, visibility: content.visibility, timerEnabled: content.timer_enabled !== false, variant_type: content.variant_type ?? null, is_admin_variant: !!content.is_admin_variant },
    candidates: mapped
  };
}

// ✅ 월드컵 후보 선발 함수 (랜덤 / 랭킹)
async function selectCandidatesForRoom(candidates, contentId, round, pick) {
  const total = candidates.length;
  const targetCount = round > 0 ? Math.min(round, total) : total;

  console.log(`[selectCandidates] total=${total}, round=${round}, pick=${pick}, target=${targetCount}`);

  // Fisher-Yates 셔플
  function shuffle(arr) {
    const result = [...arr];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  if (pick === "ranked") {
    // 랭킹 기준 선발 (worldcup_candidate_stats_v 뷰 사용)
    const { data: stats, error } = await supabaseAdmin
      .from("worldcup_candidate_stats_v")
      .select("candidate_id, champion_count, win_rate, games")
      .eq("content_id", contentId);

    if (error) {
      console.error("[selectCandidates] 랭킹 조회 실패:", error);
      // 실패 시 랜덤으로 폴백
      return shuffle(candidates).slice(0, targetCount);
    }

    // candidate_id를 키로 하는 Map 생성
    const statsMap = new Map();
    (stats || []).forEach(row => {
      statsMap.set(row.candidate_id, {
        championCount: row.champion_count || 0,
        winRate: parseFloat(row.win_rate) || 0,
        games: row.games || 0
      });
    });

    // 정렬: champion_count DESC → win_rate DESC → games DESC → id ASC
    const sorted = [...candidates].sort((a, b) => {
      const sa = statsMap.get(a.id) || { championCount: 0, winRate: 0, games: 0 };
      const sb = statsMap.get(b.id) || { championCount: 0, winRate: 0, games: 0 };

      if (sb.championCount !== sa.championCount) return sb.championCount - sa.championCount;
      if (sb.winRate !== sa.winRate) return sb.winRate - sa.winRate;
      if (sb.games !== sa.games) return sb.games - sa.games;
      return (a.id || "").localeCompare(b.id || "");
    });

    const selected = sorted.slice(0, targetCount);
    console.log(`[selectCandidates] 랭킹 선발:`, selected.map(c => c.name).slice(0, 5), "...");

    // 선발된 후보들을 셔플 (매치업 랜덤화)
    return shuffle(selected);
  } else {
    // 랜덤 선발
    const shuffled = shuffle(candidates);
    const selected = shuffled.slice(0, targetCount);
    console.log(`[selectCandidates] 랜덤 선발:`, selected.map(c => c.name).slice(0, 5), "...");
    return selected;
  }
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function initBracket(room, candidates) {
  const shuffled = shuffleArray(candidates);
  room.bracket = [...shuffled];
  room.nextBracket = [];
  room.matchIndex = 0;
  room.roundIndex = 0;
  room.scores = {};
  room.picksHistory = [];
  room.phase = "lobby";
  room.currentMatch = null;
  room.champion = null;
  room.totalMatches = candidates.length - 1;
  if (room.bracket.length % 2 !== 0) {
    room.nextBracket.push(room.bracket.pop());
  }
  // ✅ 현재 라운드 크기(이번 라운드에 참가한 후보 수) — 강 라벨 표시용 (bye 포함)
  room.roundSize = room.bracket.length + room.nextBracket.length;
}

// 밸런스: 후보(sort_order 순)를 2개씩 고정 쌍으로 묶고, 쌍 순서를 셔플 + 문제 수 제한.
// bracket을 [a0,b0,a1,b1,...]로 평탄화 → nextMatch가 그대로 bracket[i*2],[i*2+1] 사용.
// 토너먼트와 달리 탈락 없음(doRevealBalance가 선형 진행).
function initBalanceBracket(room, candidates, count) {
  const pairs = [];
  for (let i = 0; i + 1 < candidates.length; i += 2) pairs.push([candidates[i], candidates[i + 1]]);
  const shuffledPairs = shuffleArray(pairs);
  const limited = (count > 0 && count < shuffledPairs.length) ? shuffledPairs.slice(0, count) : shuffledPairs;
  room.bracket = limited.reduce((acc, p) => { acc.push(p[0], p[1]); return acc; }, []);
  room.nextBracket = [];
  room.matchIndex = 0;
  room.roundIndex = 0;
  room.scores = {};
  room.picksHistory = [];
  room.phase = "lobby";
  room.currentMatch = null;
  room.champion = null;
  room.isBalance = true;
  room.totalMatches = limited.length; // 쌍(질문) 수
}

// 밸런스 reveal: 승자 탈락 없이 비율만 공개 → 다음 쌍. 모든 쌍 끝나면 finished.
function doRevealBalance(room) {
  if (room.phase !== "playing" && room.phase !== "revoting") return;
  room.phase = "revealed";
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  room.roundEndsAt = null;

  const match = room.currentMatch;
  const picks = Array.from(room.players.entries()).map(([userId, pp]) => ({ userId, name: pp.name, choice: pp.choice }));
  const activePicks = picks.filter(x => x.choice === "A" || x.choice === "B");
  const aCount = activePicks.filter(x => x.choice === "A").length;
  const bCount = activePicks.filter(x => x.choice === "B").length;
  const total = Math.max(1, activePicks.length);
  const percentA = activePicks.length > 0 ? Math.round((aCount / total) * 100) : 0;
  const percentB = activePicks.length > 0 ? 100 - percentA : 0;

  const matchCands = room._matchCands;
  // 다수결 쪽에 점수 +1 (재미용 — 다수파 점수)
  let roundWinner = null;
  if (aCount > bCount) roundWinner = "A"; else if (bCount > aCount) roundWinner = "B";
  if (roundWinner) {
    for (const p of activePicks) if (p.choice === roundWinner) room.scores[p.userId] = (room.scores[p.userId] || 0) + 1;
  }
  // 전역 통계: 각 플레이어 표를 worldcup_matches에 기록 (솔로와 동일 — pair-stats 정확)
  if (matchCands && matchCands.A && matchCands.B) {
    for (const p of activePicks) {
      const win = p.choice === "A" ? matchCands.A : matchCands.B;
      const lose = p.choice === "A" ? matchCands.B : matchCands.A;
      recordWorldcupMatch(room, matchCands.A, matchCands.B, win, lose, false, { mode: "balance" }).catch(() => {});
    }
  }

  room.picksHistory.push({ roundIndex: room.roundIndex, match, picks, aCount, bCount });

  room.matchIndex++;
  const finished = room.matchIndex * 2 >= room.bracket.length;

  const scores = buildScores(room);
  io.to(room.id).emit("worldcup:reveal", {
    isBalance: true,
    picks,
    percent: { A: percentA, B: percentB },
    aCount, bCount,
    matchCands: { A: { id: matchCands.A.id, name: matchCands.A.name }, B: { id: matchCands.B.id, name: matchCands.B.name } },
    scores,
    roundIndex: room.roundIndex,
    totalMatches: room.totalMatches,
    isLastRound: finished,
  });
  room.lastReveal = { isBalance: true, finished };
  io.to(room.id).emit("room:state", publicRoom(room));

  // 플레이어 1명 이하(혼자 멀티): 자동 다음 진행
  if (room.players.size <= 1) {
    if (finished) { _balanceFinish(room); return; }
    _balanceNext(room);
  }
}

// 밸런스 다음 쌍 (혼자 멀티 자동 / 호스트 next 공용)
function _balanceNext(room) {
  room.committed.clear();
  for (const p of room.players.values()) delete p.choice;
  room.roundIndex++;
  room.phase = "playing";
  nextMatch(room);
  io.to(room.id).emit("worldcup:round", {
    roomId: room.id,
    roundIndex: room.roundIndex,
    totalMatches: room.totalMatches,
    match: room.currentMatch,
    timer: { enabled: room.timerEnabled, sec: room.timerSec },
    isBalance: true,
  });
  io.to(room.id).emit("room:state", publicRoom(room));
  startRoundTimer(room);
}

function _balanceFinish(room) {
  room.phase = "finished";
  io.to(room.id).emit("worldcup:finished", {
    roomId: room.id,
    isBalance: true,
    scores: buildScores(room),
    picksHistory: room.picksHistory,
  });
  if (!room.alreadyCounted && room.contentId && room.hostUserId) {
    room.alreadyCounted = true;
    recordPlayOnce({ contentId: room.contentId, userId: room.hostUserId, mode: "multi", gameType: "balance" }).catch(() => {});
  }
}

function nextMatch(room) {
  const idx = room.matchIndex;
  const candA = room.bracket[idx * 2];
  const candB = room.bracket[idx * 2 + 1];
  room._matchCands = { A: candA, B: candB };
  // 라운드 라벨 (랭킹 기록용)
  const bracketSize = room.bracket.length;
  if (bracketSize <= 2) room._roundLabel = "결승";
  else if (bracketSize <= 4) room._roundLabel = "준결승";
  else room._roundLabel = `${bracketSize}강`;
  room.currentMatch = {
    A: {
      name: candA.name,
      media_url: candA.mediaUrl || "",
      media_type: candA.mediaType || "image",
      start_sec: candA.startSec || 0,
      duration_sec: candA.durationSec || 0,
      thumbnail_url: candA.thumbnail_url || ""
    },
    B: {
      name: candB.name,
      media_url: candB.mediaUrl || "",
      media_type: candB.mediaType || "image",
      start_sec: candB.startSec || 0,
      duration_sec: candB.durationSec || 0,
      thumbnail_url: candB.thumbnail_url || ""
    },
    mediaA: { type: candA.mediaType || "image", url: candA.mediaUrl || "", startSec: candA.startSec || 0, durationSec: candA.durationSec || 0, thumbnail_url: candA.thumbnail_url || "" },
    mediaB: { type: candB.mediaType || "image", url: candB.mediaUrl || "", startSec: candB.startSec || 0, durationSec: candB.durationSec || 0, thumbnail_url: candB.thumbnail_url || "" }
  };
  console.log(`[nextMatch] ▶ A.media_url=${(room.currentMatch.A.media_url || "EMPTY").slice(0, 80)}`);
  console.log(`[nextMatch] ▶ B.media_url=${(room.currentMatch.B.media_url || "EMPTY").slice(0, 80)}`);
  console.log(`[nextMatch] ▶ mediaA.url=${(room.currentMatch.mediaA.url || "EMPTY").slice(0, 80)}`);
  console.log(`[nextMatch] ▶ mediaB.url=${(room.currentMatch.mediaB.url || "EMPTY").slice(0, 80)}`);
  return room.currentMatch;
}

function advanceBracket(room, winnerCandidate) {
  room.nextBracket.push(winnerCandidate);
  room.matchIndex++;
  if (room.matchIndex * 2 >= room.bracket.length) {
    room.bracket = [...room.nextBracket];
    room.nextBracket = [];
    room.matchIndex = 0;
    if (room.bracket.length > 1 && room.bracket.length % 2 !== 0) {
      room.nextBracket.push(room.bracket.pop());
    }
    // ✅ 새 라운드 진입 → 라운드 크기 갱신 (강 라벨 표시용)
    room.roundSize = room.bracket.length + room.nextBracket.length;
  }
  const remaining = room.bracket.length + room.nextBracket.length;
  if (remaining <= 1) {
    return { finished: true, champion: room.bracket[0] || winnerCandidate };
  }
  return { finished: false };
}

// ✅ 월드컵 라운드 표시 정보 — 누적 매치수가 아니라 "현재 강 + 라운드 내 진행도"
//    예: 8강 → "8강 1/4 ~ 4/4", 4강 → "4강 1/2 ~ 2/2", 결승 → "결승"
function wcRoundInfo(room) {
  const bsize = (room.bracket && room.bracket.length) || 0;
  const size = room.roundSize || bsize;
  if (size <= 0) return {}; // 브래킷 미초기화(로비 등) → 라운드 정보 없음 (잘못된 "결승" 방지)
  const roundName = size <= 2 ? "결승" : `${size}강`;
  const roundTotalMatches = Math.max(1, Math.floor(bsize / 2));
  return { roundName, matchInRound: (room.matchIndex || 0) + 1, roundTotalMatches };
}

function startRoundTimer(room) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  if (!room.timerEnabled) { room.roundEndsAt = null; return; }
  room.roundEndsAt = Date.now() + room.timerSec * 1000;
  room.roundTimer = setTimeout(() => {
    room.roundTimer = null;
    room.roundEndsAt = null;
    const policy = room.timeoutPolicy || "RANDOM";
    for (const [userId, p] of room.players.entries()) {
      if (!room.committed.has(userId)) {
        if (policy === "AUTO_PASS") {
          p.choice = null;
        } else {
          p.choice = Math.random() < 0.5 ? "A" : "B";
        }
        room.committed.add(userId);
      }
    }
    // revoting 상태에서 타이머 만료 시 playing으로 전환 후 doReveal 호출
    if (room.phase === "revoting") {
      room.phase = "playing";
    }
    io.to(room.id).emit("room:state", publicRoom(room));
    doReveal(room);
  }, room.timerSec * 1000);
}

function buildScores(room) {
  return Object.entries(room.scores || {}).map(([userId, score]) => {
    const player = room.players.get(userId);
    return { userId, name: player?.name || userId.slice(0, 6), score };
  }).sort((a, b) => b.score - a.score);
}

function doReveal(room) {
  // 밸런스는 전용 reveal(탈락 없음)
  if (room.isBalance) return doRevealBalance(room);
  // playing 또는 revoting 상태에서만 reveal 진행
  if (room.phase !== "playing" && room.phase !== "revoting") return;
  room.phase = "revealed";

  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
  room.roundEndsAt = null;

  const match = room.currentMatch;
  const picks = Array.from(room.players.entries()).map(([userId, pp]) => ({
    userId,
    name: pp.name,
    choice: pp.choice
  }));
  const activePicks = picks.filter(x => x.choice === "A" || x.choice === "B");
  const aCount = activePicks.filter(x => x.choice === "A").length;
  const bCount = activePicks.filter(x => x.choice === "B").length;
  const total = Math.max(1, activePicks.length);

  let roundWinner = null;
  if (aCount > bCount) roundWinner = "A";
  else if (bCount > aCount) roundWinner = "B";

  // ✅ 동률 시 재투표 처리
  const isTie = !roundWinner;
  if (isTie && room.revoteEnabled && room.revoteCount < 2) {
    room.revoteCount = (room.revoteCount || 0) + 1;
    room.phase = "revoting";

    // 플레이어 선택 초기화
    for (const [, pp] of room.players.entries()) {
      pp.choice = null;
    }
    room.committed.clear();

    // 타이머 재시작 (revotePayload 생성 전에 실행해야 roundEndsAt 값이 설정됨)
    if (room.timerEnabled) {
      startRoundTimer(room);
    }

    const revotePayload = {
      picks,
      percent: {
        A: activePicks.length > 0 ? Math.round((aCount / total) * 100) : 0,
        B: activePicks.length > 0 ? Math.round((bCount / total) * 100) : 0
      },
      revoteCount: room.revoteCount,
      maxRevotes: 2,
      match: room.currentMatch,
      matchCands: {
        A: { id: room._matchCands.A.id, name: room._matchCands.A.name },
        B: { id: room._matchCands.B.id, name: room._matchCands.B.name }
      },
      timer: room.timerEnabled ? { enabled: true, sec: room.timerSec } : null
    };

    console.log(`[재투표] room=${room.id} revoteCount=${room.revoteCount}`);
    io.to(room.id).emit("worldcup:revote", revotePayload);
    io.to(room.id).emit("room:state", publicRoom(room));
    return;
  }

  // 재투표 없이 진행 → revoteCount 초기화
  room.revoteCount = 0;

  if (roundWinner) {
    for (const p of activePicks) {
      if (p.choice === roundWinner) {
        room.scores[p.userId] = (room.scores[p.userId] || 0) + 1;
      }
    }
  }

  const matchCands = room._matchCands;
  let winnerCand;
  if (roundWinner) {
    winnerCand = roundWinner === "A" ? matchCands.A : matchCands.B;
  } else {
    // 재투표 불가 (횟수 초과 또는 비활성화) → 랜덤 진출
    winnerCand = Math.random() < 0.5 ? matchCands.A : matchCands.B;
  }

  const winningSide = winnerCand === matchCands.A ? "A" : "B";
  const loserCand = winningSide === "A" ? matchCands.B : matchCands.A;
  const result = advanceBracket(room, winnerCand);

  // 매치 결과 DB 기록 (fire-and-forget)
  recordWorldcupMatch(room, matchCands.A, matchCands.B, winnerCand, loserCand, !roundWinner, {
    aCount, bCount, totalPlayers: room.players.size,
    percentA: activePicks.length > 0 ? Math.round((aCount / total) * 100) : 0,
    percentB: activePicks.length > 0 ? Math.round((bCount / total) * 100) : 0,
  }).catch(() => {});

  room.picksHistory.push({
    roundIndex: room.roundIndex,
    match,
    picks: picks.map(p => ({ userId: p.userId, name: p.name, choice: p.choice })),
    aCount, bCount, roundWinner, winningCandidate: winnerCand.name
  });

  if (result.finished) {
    room.champion = result.champion;
  }

  const scores = buildScores(room);

  // ── 멀티 + 플레이어 1명 이하: 결과 공개 스킵 → 바로 다음 라운드 ──
  // (스트리머/스피드 모드는 멀티 전용이므로 혼자 멀티 플레이 케이스 지원)
  if (room.players.size <= 1) {
    console.log(`[doReveal] 플레이어 ${room.players.size}명 → 결과 공개 스킵`);

    if (room.champion) {
      // 마지막 라운드: 바로 종료 처리
      room.phase = "finished";
      const _champMedia = room.champion ? {
        type: room.champion.mediaType || "image",
        url: room.champion.mediaUrl || "",
        startSec: room.champion.startSec || 0
      } : null;
      io.to(room.id).emit("worldcup:finished", {
        roomId: room.id,
        champion: room.champion?.name || room.champion,
        championMedia: _champMedia,
        scores,
        picksHistory: room.picksHistory
      });
      recordWorldcupRun(room, room.champion).catch(() => {});
      if (!room.alreadyCounted && room.contentId && room.hostUserId) {
        room.alreadyCounted = true;
        recordPlayOnce({ contentId: room.contentId, userId: room.hostUserId, mode: "multi", gameType: "worldcup" }).catch(() => {});
      }
      return;
    }

    // 다음 라운드 자동 진행 (worldcup:next 핸들러와 동일 로직)
    room.committed.clear();
    for (const p of room.players.values()) delete p.choice;
    room.roundIndex++;
    room.phase = "playing";
    nextMatch(room);

    const timerInfo = { enabled: room.timerEnabled, sec: room.timerSec };
    io.to(room.id).emit("worldcup:round", {
      roomId: room.id,
      roundIndex: room.roundIndex,
      totalMatches: room.totalMatches,
      ...wcRoundInfo(room),
      match: room.currentMatch,
      timer: timerInfo
    });
    io.to(room.id).emit("room:state", publicRoom(room));
    startRoundTimer(room);
    return;
  }

  const revealPayload = {
    picks,
    percent: {
      A: activePicks.length > 0 ? Math.round((aCount / total) * 100) : 0,
      B: activePicks.length > 0 ? Math.round((bCount / total) * 100) : 0
    },
    roundWinner,
    winningSide,
    winningCandidate: winnerCand.name,
    isTie: !roundWinner,
    // 재투표 초과로 인한 랜덤 진출 여부
    revoteExhausted: !roundWinner && room.revoteEnabled,
    scores,
    roundIndex: room.roundIndex,
    totalMatches: room.totalMatches,
    isLastRound: result.finished,
    timeoutPolicy: room.timeoutPolicy || "RANDOM"
  };
  room.lastReveal = revealPayload;
  io.to(room.id).emit("worldcup:reveal", revealPayload);
}

// =========================
// 퀴즈 헬퍼 (NEW)
// =========================

async function loadQuizQuestions(contentId, userId, isAdmin) {
  const { data: content, error: cErr } = await supabaseAdmin
    .from("contents")
    .select("*")
    .eq("id", contentId)
    .single();

  if (cErr || !content) return { error: "CONTENT_NOT_FOUND" };
  if (content.is_hidden && !isAdmin) return { error: "CONTENT_HIDDEN" };
  if (content.mode !== "quiz") return { error: "NOT_QUIZ" };

  if (content.visibility === "private") {
    if (content.owner_id !== userId && !isAdmin) {
      return { error: "NOT_ALLOWED" };
    }
  }

  let rows;
  try {
    rows = await _fetchAllRows("quiz_questions", q =>
      q.eq("content_id", contentId)
       .order("sort_order", { ascending: true })
       .order("id", { ascending: true }));
  } catch (e) {
    return { error: "QUESTIONS_LOAD_FAILED" };
  }
  if (!rows) return { error: "QUESTIONS_LOAD_FAILED" };
  if (rows.length < 1) return { error: "NO_QUESTIONS" };

  return {
    // [2026-05-04] variant_type/is_admin_variant 포함 → 게스트도 RLS 우회로 silhouette 분기 즉시 가능
    content: { id: content.id, title: content.title, visibility: content.visibility, timerEnabled: content.timer_enabled !== false, variant_type: content.variant_type ?? null, is_admin_variant: !!content.is_admin_variant },
    questions: rows.map(q => {
      const rawStart = q.start_sec;
      const rawDur = q.duration_sec;
      const startSec = (typeof rawStart === "number" && rawStart >= 0) ? rawStart : 0;
      const durationSec = (typeof rawDur === "number" && rawDur >= 0) ? rawDur : 10;
      if (rawStart !== null && rawStart !== undefined && rawStart !== startSec) {
        console.warn(`[QUIZ] startSec parse: raw=${JSON.stringify(rawStart)} → ${startSec} (qId=${q.id})`);
      }
      if (rawDur !== null && rawDur !== undefined && rawDur !== durationSec) {
        console.warn(`[QUIZ] durationSec parse: raw=${JSON.stringify(rawDur)} → ${durationSec} (qId=${q.id})`);
      }
      return {
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        choices: _normalizeChoices(q.choices || []),
        answer: q.answer || [],
        mediaType: q.media_type,
        mediaUrl: q.media_url,
        startSec,
        durationSec,
        sortOrder: q.sort_order,
        revealMediaType: q.reveal_media_type || null,
        revealMediaUrl: q.reveal_media_url || null,
        mediaDisplayMode: q.media_display_mode || "original",
        mediaDisplayOption: q.media_display_option || {},
        muteVideo: !!q.mute_video,
        loopVideo: !!q.loop_video,
      };
    })
  };
}

/** text[] 컬럼에서 객체가 문자열화된 경우 다시 파싱 */
function _normalizeChoices(choices) {
  if (!Array.isArray(choices)) return choices;
  return choices.map(c => {
    if (typeof c === "string" && c.startsWith("{") && c.endsWith("}")) {
      try { return JSON.parse(c); } catch { /* not JSON, keep as string */ }
    }
    return c;
  });
}

function extractVideoId(urlOrId) {
  if (!urlOrId) return null;
  const s = String(urlOrId).trim();
  // bare 11-char video ID
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  // not a URL — return as-is (legacy)
  if (!s.includes("/") && !s.includes(".")) return s;
  try {
    const url = new URL(s);
    const host = url.hostname.replace("www.", "").replace("m.", "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/")[1];
      return id || null;
    }
    const v = url.searchParams.get("v");
    if (v) return v;
    // /shorts/ID, /embed/ID, /v/ID
    const parts = url.pathname.split("/").filter(Boolean);
    for (const key of ["shorts", "embed", "v"]) {
      const idx = parts.indexOf(key);
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1].split("?")[0];
    }
    return null;
  } catch {
    return null;
  }
}

function checkAnswer(question, userAnswer) {
  if (userAnswer === null || userAnswer === undefined) return false;

  if (question.type === "ordering") {
    // 순서 퀴즈: 완전 일치만 true (부분 점수는 getOrderingScore에서 별도 처리)
    if (!Array.isArray(userAnswer)) return false;
    const total = question.choices?.length || 0;
    if (userAnswer.length !== total) return false;
    return userAnswer.every((v, i) => Number(v) === i);
  }

  if (question.type === "classification") {
    // 분류퀴즈: 모든 카드가 올바른 카테고리에 → true
    if (typeof userAnswer !== "object" || userAnswer === null) return false;
    const total = question.choices?.length || 0;
    let correct = 0;
    (question.choices || []).forEach((item, i) => {
      const expected = typeof item === "string" ? "" : (item?.category || "");
      if (userAnswer[String(i)] === expected) correct++;
    });
    return correct === total;
  }

  if (question.type === "mcq") {
    const correctIndex = question.answer[0];
    return Number(userAnswer) === Number(correctIndex);
  }

  // short / audio_youtube / video_youtube: 공백·대소문자 무시 + 동의어 배열
  const normalized = String(userAnswer).trim().toLowerCase().replace(/\s+/g, "");
  return question.answer.some(ans =>
    String(ans).trim().toLowerCase().replace(/\s+/g, "") === normalized
  );
}

// 순서 퀴즈 부분 점수 계산
function getOrderingScore(question, userAnswer) {
  const total = question.choices?.length || 0;
  if (!Array.isArray(userAnswer) || total === 0) return { score: 0, correctCount: 0, totalItems: total };
  let correct = 0;
  for (let i = 0; i < total; i++) {
    if (i < userAnswer.length && Number(userAnswer[i]) === i) correct++;
  }
  return { score: Math.round((correct / total) * 100) / 100, correctCount: correct, totalItems: total };
}

// 분류퀴즈 부분 점수 계산
function getClassificationScore(question, userAnswer) {
  const total = question.choices?.length || 0;
  if (typeof userAnswer !== "object" || userAnswer === null || total === 0) return { score: 0, correctCount: 0, totalItems: total };
  let correct = 0;
  (question.choices || []).forEach((item, i) => {
    const expected = typeof item === "string" ? "" : (item?.category || "");
    if (userAnswer[String(i)] === expected) correct++;
  });
  return { score: Math.round((correct / total) * 100) / 100, correctCount: correct, totalItems: total };
}

// 조회수 대결 문제를 50% 확률로 좌우 뒤집은 복사본 (원본 객체는 그대로)
function swapViewsBattleSides(q) {
  const vb = q?.type === "mcq" ? q.mediaDisplayOption?.views_battle : null;
  if (!vb || vb.shuffle === false || !Array.isArray(vb.items) || vb.items.length !== 2 || !Array.isArray(q.choices) || q.choices.length !== 2) return q;
  if (Math.random() < 0.5) return q;
  const a = Number(Array.isArray(q.answer) ? q.answer[0] : q.answer);
  if (a !== 0 && a !== 1) return q;
  return {
    ...q,
    choices: [q.choices[1], q.choices[0]],
    answer: [String(1 - a)],
    mediaDisplayOption: { ...q.mediaDisplayOption, views_battle: { ...vb, items: [vb.items[1], vb.items[0]] } },
  };
}

// 클라이언트 전송용 문제 (정답 제외)
function safeQuestion(q, index, total) {
  const payload = {
    index,
    total,
    type: q.type,
    prompt: q.prompt,
    questionId: q.id || null,
  };
  if (q.type === "mcq") {
    payload.choices = q.choices;
  }
  if (q.type === "ordering") {
    payload.choices = q.choices; // 정답 순서 그대로 전달 (클라이언트에서 셔플)
  }
  if (q.type === "classification") {
    payload.choices = q.choices; // [{text, category}] 전달 (클라이언트에서 셔플)
    // 카테고리 목록만 별도 전달 (answer 배열 = 카테고리 리스트)
    payload.categories = q.answer; // ["CatA","CatB",...]
  }
  if (q.type === "audio_youtube" || q.type === "video_youtube") {
    payload.mediaType = "youtube";
    payload.videoId = extractVideoId(q.mediaUrl);
    payload.startSec = q.startSec;
    payload.durationSec = q.durationSec;
    if (q.type === "video_youtube") {
      payload.muteVideo = !!q.muteVideo;
      payload.loopVideo = !!q.loopVideo;
    }
    // 객관식 형식(보기 2개 이상 문자열): 클라이언트가 입력칸 대신 보기 버튼을 렌더. 채점은 answer[0] 텍스트 비교 그대로.
    if (Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.every(c => typeof c === "string")) {
      payload.choices = q.choices;
    }
  }
  // image/gif/mp4 미디어가 있으면 클라이언트에 전달 (audio_youtube/video_youtube 제외)
  if (q.type !== "audio_youtube" && q.type !== "video_youtube" && q.mediaUrl && q.mediaType) {
    payload.media_type = q.mediaType;
    payload.media_url = q.mediaUrl;
    // 자르기 표시 옵션 (crop 모드일 때만 클라이언트에서 transform 적용)
    if (q.mediaDisplayMode === "crop") {
      payload.media_display_mode = "crop";
      payload.media_display_option = q.mediaDisplayOption || {};
    }
  }
  // 🔥 조회수 대결: 보기 썸네일용 영상 ID·제목만 (조회수=정답 힌트라 빼고 보냄 → 공개는 quiz:reveal 의 viewsBattle)
  const _vb = q.type === "mcq" ? q.mediaDisplayOption?.views_battle : null;
  if (_vb && Array.isArray(_vb.items)) {
    payload.media_display_option = {
      ...(payload.media_display_option || {}),
      views_battle: {
        asof: _vb.asof || null, manual: !!_vb.manual, unit: _vb.unit || "",
        items: _vb.items.map((it) => ({ id: it?.id || "", title: it?.title || "", media_url: it?.media_url || undefined, media_type: it?.media_type || undefined })),
      },
    };
  }
  return payload;
}

function initQuizState(room, questions) {
  room.quiz = {
    questions,
    questionIndex: 0,
    phase: "show",
    answers: new Map(),
    scores: {},
    readyPlayers: new Set(),
    lastReveal: null,
    lastScoreboard: null,
    youtube: null,
    // 스피드 모드 전용
    speedSolver: null,          // { userId, name } — 선착 정답자
    speedAttempts: new Map(),   // userId → { lastWrongAt, wrongCount }
    // 건너뛰기 투표
    skipVotes: new Set(),       // 건너뛰기 요청한 userId 집합
  };
  for (const userId of room.players.keys()) {
    room.quiz.scores[userId] = 0;
  }
}

function buildQuizScores(room) {
  const scores = room.quiz?.scores || {};
  return Object.entries(scores).map(([userId, score]) => {
    const player = room.players.get(userId);
    return { userId, name: player?.name || userId.slice(0, 6), score };
  }).sort((a, b) => b.score - a.score);
}

// ── 팀전 헬퍼 ──
function _getTeamCounts(room) {
  let blue = 0, red = 0;
  for (const p of room.players.values()) {
    if (p.team === "blue") blue++;
    else if (p.team === "red") red++;
  }
  return { blue, red };
}

/** 신규 합류자 자동 팀 배정 (적은 팀 우선, 동점이면 blue) */
function _autoAssignTeam(room, userId) {
  const p = room.players.get(userId);
  if (!p) return;
  if (p.team === "blue" || p.team === "red") return;
  const { blue, red } = _getTeamCounts(room);
  p.team = red < blue ? "red" : "blue";
}

/** 팀 점수 합계 — 개인 점수(room.quiz.scores) 기반, 퀴즈 미시작 시 0 */
function _buildTeamScores(room) {
  const scores = room.quiz?.scores || {};
  let blue = 0, red = 0;
  for (const [uid, p] of room.players.entries()) {
    const s = Number(scores[uid]) || 0;
    if (p.team === "blue") blue += s;
    else if (p.team === "red") red += s;
  }
  return { blue, red };
}

function advanceQuizQuestion(room) {
  const q = room.quiz;
  const question = q.questions[q.questionIndex];
  q.phase = "show";
  q.answers.clear();
  q.readyPlayers.clear();
  q.youtube = null;
  q.lastReveal = null;
  // 스피드 모드 리셋
  q.speedSolver = null;
  q.speedAttempts.clear();
  // 건너뛰기 리셋
  q.skipVotes.clear();

  const questionPayload = safeQuestion(question, q.questionIndex, q.questions.length);
  // [2026-05-04] silhouette 등 admin variant 정보를 quiz:question payload 자체에 포함
  // → emit 순서에 의존하지 않고 게스트/non-host도 첫 문제부터 즉시 분기 가능
  // (이전엔 room:state를 먼저 emit하는 방식으로 시도했으나 audio_youtube 자동재생 흐름을 깨뜨림 → 원복)
  questionPayload.variant_type = room.content?.variant_type ?? null;
  questionPayload.is_admin_variant = !!room.content?.is_admin_variant;
  io.to(room.id).emit("quiz:question", questionPayload);
  io.to(room.id).emit("room:state", publicRoom(room));

  if (question.type === "audio_youtube" || question.type === "video_youtube") {
    // 유튜브: 즉시 answering 전환 (클라이언트에서 플레이어 준비 후 자동재생)
    room.quizShowTimer = setTimeout(() => {
      room.quizShowTimer = null;
      startQuizAnswering(room);
    }, 500);
  } else if (question.type === "short") {
    // 주관식: 빠른 전환 (문제 보자마자 입력 가능하도록)
    room.quizShowTimer = setTimeout(() => {
      room.quizShowTimer = null;
      startQuizAnswering(room);
    }, 300);
  } else {
    // 일반 문제: 2초 후 자동으로 answering 전환
    room.quizShowTimer = setTimeout(() => {
      room.quizShowTimer = null;
      startQuizAnswering(room);
    }, 2000);
  }
}

function startQuizAnswering(room) {
  const q = room.quiz;
  q.phase = "answering";

  const question = q.questions[q.questionIndex];
  let youtubePayload = null;

  if (question.type === "audio_youtube" || question.type === "video_youtube") {
    youtubePayload = {
      videoId: extractVideoId(question.mediaUrl),
      startSec: question.startSec,
      durationSec: question.durationSec,
      kind: question.type === "video_youtube" ? "video" : "audio",
      muteVideo: question.type === "video_youtube" ? !!question.muteVideo : true,
      loopVideo: question.type === "video_youtube" ? !!question.loopVideo : false,
    };
    q.youtube = youtubePayload;
  }

  io.to(room.id).emit("quiz:answering", {
    questionIndex: q.questionIndex,
    timer: { enabled: !!room.timerEnabled, sec: room.timerSec },
    youtube: youtubePayload,
    quizMode: room.quizMode || "normal",
  });
  io.to(room.id).emit("room:state", publicRoom(room));

  startQuizTimer(room);
}

function startQuizTimer(room) {
  if (room.quizTimer) { clearTimeout(room.quizTimer); room.quizTimer = null; }
  if (!room.timerEnabled) {
    room.roundEndsAt = null;
    // 스피드 모드: 타이머 비활성이어도 최대 시간 제한 (120초)
    if (room.quizMode === "speed") {
      const SPEED_MAX_SEC = 120;
      room.roundEndsAt = Date.now() + SPEED_MAX_SEC * 1000;
      room.quizTimer = setTimeout(() => {
        room.quizTimer = null;
        room.roundEndsAt = null;
        for (const [userId] of room.players.entries()) {
          if (!room.quiz.answers.has(userId)) {
            room.quiz.answers.set(userId, { submitted: true, answer: null, isCorrect: false });
          }
        }
        io.to(room.id).emit("room:state", publicRoom(room));
        doQuizReveal(room);
      }, SPEED_MAX_SEC * 1000);
    }
    return;
  }

  room.roundEndsAt = Date.now() + room.timerSec * 1000;
  room.quizTimer = setTimeout(() => {
    room.quizTimer = null;
    room.roundEndsAt = null;

    // 미제출자 → 자동 패스(오답)
    for (const [userId] of room.players.entries()) {
      if (!room.quiz.answers.has(userId)) {
        room.quiz.answers.set(userId, { submitted: true, answer: null, isCorrect: false });
      }
    }
    io.to(room.id).emit("room:state", publicRoom(room));
    doQuizReveal(room);
  }, room.timerSec * 1000);
}

function doQuizReveal(room) {
  const q = room.quiz;
  if (q.phase !== "answering") return;
  q.phase = "reveal";

  if (room.quizTimer) { clearTimeout(room.quizTimer); room.quizTimer = null; }
  room.roundEndsAt = null;

  const question = q.questions[q.questionIndex];
  const results = [];

  const isSpeedMode = room.quizMode === "speed";

  for (const [userId, p] of room.players.entries()) {
    const entry = q.answers.get(userId) || { submitted: false, answer: null, isCorrect: false };

    if (isSpeedMode) {
      // 스피드 모드: 이미 submit 시점에 isCorrect + score 처리됨
      // entry.isCorrect 그대로 사용
    } else if (question.type === "ordering") {
      // 순서 퀴즈: 부분 점수
      if (entry.submitted && entry.answer !== null) {
        const orderResult = getOrderingScore(question, entry.answer);
        entry.isCorrect = orderResult.correctCount === orderResult.totalItems;
        entry.orderingScore = orderResult.score;
        entry.orderingCorrectCount = orderResult.correctCount;
        entry.orderingTotalItems = orderResult.totalItems;
        q.scores[userId] = (q.scores[userId] || 0) + orderResult.score;
      } else {
        entry.isCorrect = false;
        entry.orderingScore = 0;
        entry.orderingCorrectCount = 0;
        entry.orderingTotalItems = question.choices?.length || 0;
      }
    } else if (question.type === "classification") {
      // 분류퀴즈: 부분 점수
      if (entry.submitted && entry.answer !== null) {
        const clResult = getClassificationScore(question, entry.answer);
        entry.isCorrect = clResult.correctCount === clResult.totalItems;
        entry.classifyScore = clResult.score;
        entry.classifyCorrectCount = clResult.correctCount;
        entry.classifyTotalItems = clResult.totalItems;
        q.scores[userId] = (q.scores[userId] || 0) + clResult.score;
      } else {
        entry.isCorrect = false;
        entry.classifyScore = 0;
        entry.classifyCorrectCount = 0;
        entry.classifyTotalItems = question.choices?.length || 0;
      }
    } else {
      // 일반 모드: reveal 시점에 정답 판정 + 점수 부여
      if (entry.submitted && entry.answer !== null) {
        entry.isCorrect = checkAnswer(question, entry.answer);
      } else {
        entry.isCorrect = false;
      }
      if (entry.isCorrect) {
        q.scores[userId] = (q.scores[userId] || 0) + 1;
      }
    }

    const resultEntry = {
      userId,
      name: p.name,
      answer: entry.answer,
      isCorrect: entry.isCorrect,
      submitted: entry.submitted,
    };
    if (question.type === "ordering") {
      resultEntry.orderingScore = entry.orderingScore || 0;
      resultEntry.orderingCorrectCount = entry.orderingCorrectCount || 0;
      resultEntry.orderingTotalItems = entry.orderingTotalItems || 0;
    }
    if (question.type === "classification") {
      resultEntry.classifyScore = entry.classifyScore || 0;
      resultEntry.classifyCorrectCount = entry.classifyCorrectCount || 0;
      resultEntry.classifyTotalItems = entry.classifyTotalItems || 0;
    }
    results.push(resultEntry);
  }

  // 객관식 통계
  let choiceStats = null;
  if (question.type === "mcq" && question.choices?.length > 0) {
    choiceStats = question.choices.map((label, i) => {
      const count = results.filter(r => Number(r.answer) === i).length;
      return {
        index: i,
        label,
        count,
        percent: results.length > 0 ? Math.round((count / results.length) * 100) : 0,
      };
    });
  }

  const correctAnswer = question.type === "ordering"
    ? _normalizeChoices(question.choices).map(c => typeof c === "string" ? c : (c?.text || "")).join(" → ")
    : question.type === "classification"
      ? _normalizeChoices(question.choices).map(c => typeof c === "string" ? c : `${c?.text || ""}→${c?.category || ""}`).join(", ")
      : question.type === "mcq"
        ? question.choices[question.answer[0]]
        : question.answer[0];

  const scores = buildQuizScores(room);

  // 정답 공개용 미디어: reveal > question fallback
  // 표시 가능한 미디어 타입만 허용 (youtube/none 등 제외)
  const _displayable = new Set(["image", "gif", "mp4", "webp", "video"]);
  let revealMedia = null;
  const qIdx = q.questionIndex;

  if (question.type === "audio_youtube" || question.type === "video_youtube") {
    console.log(`[REVEAL-MEDIA] multi q${qIdx}: skip because youtube type`);
  } else if (question.revealMediaUrl) {
    // 1순위: reveal_media_url 사용
    const rType = question.revealMediaType || "image";
    if (_displayable.has(rType)) {
      revealMedia = { media_type: rType, media_url: question.revealMediaUrl };
      console.log(`[REVEAL-MEDIA] multi q${qIdx}: resolved from reveal_media_url`);
    } else {
      console.log(`[REVEAL-MEDIA] multi q${qIdx}: skip because unsupported reveal media_type=${rType}`);
    }
  } else if (question.mediaUrl && question.mediaType) {
    // 2순위: question media fallback (displayable만)
    if (_displayable.has(question.mediaType)) {
      revealMedia = { media_type: question.mediaType, media_url: question.mediaUrl };
      console.log(`[REVEAL-MEDIA] multi q${qIdx}: resolved from question media fallback`);
    } else {
      console.log(`[REVEAL-MEDIA] multi q${qIdx}: fallback rejected because invalid media_type=${question.mediaType}`);
    }
  }

  const revealPayload = {
    questionIndex: q.questionIndex,
    totalQuestions: q.questions.length,
    type: question.type,
    prompt: question.prompt,
    correctAnswer,
    correctAnswerRaw: question.answer,
    results,
    choiceStats,
    scores,
    isLastQuestion: q.questionIndex >= q.questions.length - 1,
    revealMedia,
    // 스피드 모드 전용
    speedSolver: q.speedSolver || null,
    quizMode: room.quizMode || "normal",
    // 순서 퀴즈 전용: 정답 순서 (choices 배열)
    orderingChoices: question.type === "ordering" ? question.choices : undefined,
    // 분류퀴즈 전용: choices + categories
    classifyChoices: question.type === "classification" ? question.choices : undefined,
    classifyCategories: question.type === "classification" ? question.answer : undefined,
    // 🔥 조회수 대결: 조회수는 정답 공개 때만 보냄 (문제 낼 땐 영상 ID·제목만)
    viewsBattle: (question.type === "mcq" && question.mediaDisplayOption?.views_battle) || undefined,
  };

  q.lastReveal = revealPayload;
  io.to(room.id).emit("quiz:reveal", revealPayload);
  io.to(room.id).emit("room:state", publicRoom(room));
}

// =========================
// Socket Auth 미들웨어
// =========================

// ── 멀티 테러 방지 (2026-11-12) ──
//  1) IP당 동시 접속 수 상한 (봇 대량 접속 방지 — 통신사 공유 IP 고려해 넉넉히)
//  2) 게스트: 같은 IP에서 같은 종류 게임 방 동시 참가 상한 (시크릿 창·다른 브라우저로 인원 채우기 방지)
//     · 같은 브라우저의 창 여러 개는 같은 게스트ID라 방 안에서 같은 사람 1명으로 처리됨(인원 안 늘어남)
//     · 방송 모드(시청자 수천 명) 참가는 제외
//  3) 플레이 차단 IP는 방 만들기·들어가기·관전 불가 (솔로·접속 자체는 허용)
//  4) 방 만들기 도배 제한
const SOCK_MAX_PER_IP = Number(process.env.SOCK_MAX_PER_IP || 1500); // 봇 폭주 방지용 (방송 시청자·통신사 공유 IP 고려해 아주 넉넉히)
const ROOM_MAX_PER_IP = Number(process.env.ROOM_MAX_PER_IP || 20);
const BROADCAST_PREFIXES = new Set(["fbc", "kbc", "lbc", "lgb", "sbc"]); // 방송 모드 (시청자 참여)
const _sockByIp = new Map();      // ip -> Set(socket)
const ROOM_EVENT_RE = /^(room:(create|join)|[a-z]+:(createRoom|joinRoom|create|join|rejoin|watch)|[a-z]+:bc:(create|join|watch))$/;
function _roomPrefix(ev) { return ev.split(":")[0]; }
function _sockIp(socket) { return primaryIp(socket.handshake.headers, socket.handshake.address) || "unknown"; }

io.use(async (socket, next) => {
  try {
    const hs = socket.handshake;
    if (isIpBanned(hs.headers, hs.address)) return next(new Error("IP_BANNED"));
    const ipKey = _sockIp(socket);
    if (!isPrivateIp(ipKey)) {
      const set = _sockByIp.get(ipKey);
      if (set && set.size >= SOCK_MAX_PER_IP) return next(new Error("TOO_MANY_CONNECTIONS"));
    }
    const token = socket.handshake.auth?.accessToken;
    if (token) {
      const user = await verify(token);
      if (!user) return next(new Error("UNAUTHORIZED"));
      socket.user = user;
      touchUserIp(user.id, primaryIp(hs.headers, hs.address));
    } else {
      // 게스트 모드: 토큰 없으면 guestId 기반으로 연결 허용
      const guestId = socket.handshake.auth?.guestId;
      if (!guestId || typeof guestId !== "string" || !guestId.startsWith("guest_")) {
        return next(new Error("UNAUTHORIZED"));
      }
      if (guestId.length > 80) return next(new Error("UNAUTHORIZED"));
      if (!verifyGuest(guestId, socket.handshake.auth?.guestKey, ipKey)) return next(new Error("GUEST_TAKEN")); // 번호만 아는 다른 사람이 자리를 가져가는 것 막기
      guestConnected(guestId); socket.on("disconnect", () => guestGone(guestId));
      socket.user = { id: guestId, isGuest: true, isAdmin: false };
    }
    guardGuestPayload(socket, ipKey);
    _attachRoomGuard(socket);
    next();
  } catch {
    next(new Error("UNAUTHORIZED"));
  }
});

function _attachRoomGuard(socket) {
  const ip = _sockIp(socket);
  const priv = isPrivateIp(ip);
  if (!priv) {
    let set = _sockByIp.get(ip);
    if (!set) { set = new Set(); _sockByIp.set(ip, set); }
    set.add(socket);
  }
  socket.data._roomPrefixes = new Set(); // 이 창이 들어간 게임 종류
  socket.on("disconnect", () => {
    if (priv) return;
    const set = _sockByIp.get(ip);
    if (set) { set.delete(socket); if (!set.size) _sockByIp.delete(ip); }
  });
  socket.use((packet, next) => {
    const ev = packet?.[0];
    if (typeof ev !== "string") return next();
    if (/^[a-z]+:(leaveRoom|leave)$/.test(ev)) { socket.data._roomPrefixes.delete(_roomPrefix(ev)); return next(); }
    if (!ROOM_EVENT_RE.test(ev)) return next();
    const ack = typeof packet[packet.length - 1] === "function" ? packet[packet.length - 1] : null;
    const deny = (code, msg) => { try { ack?.({ ok: false, error: code, reason: msg, message: msg }); } catch (_) {} };
    // 플레이(멀티) 차단
    if (isIpBannedFor("play", socket.handshake.headers, socket.handshake.address)) {
      return deny("IP_PLAY_BANNED", "차단된 IP라 멀티 게임에 들어갈 수 없어요.");
    }
    const prefix = _roomPrefix(ev);
    const uid = socket.user?.id;
    if (/:watch$/.test(ev)) return next(); // 관전은 표시 안 함
    const isBroadcast = BROADCAST_PREFIXES.has(prefix) || ev.includes(":bc:"); // 방송(스트리머) 모드는 IP 인원 제한 없음
    // 게스트: 같은 IP에서 같은 종류 게임 방 동시 참가 상한 (다른 게스트ID 기준 — 같은 ID는 같은 사람)
    if (!priv && socket.user?.isGuest && !isBroadcast) {
      const set = _sockByIp.get(ip);
      const ids = new Set();
      if (set) for (const o of set) {
        if (o !== socket && o.connected && o.user?.isGuest && o.user?.id !== uid && o.data?._roomPrefixes?.has(prefix)) ids.add(o.user.id);
      }
      if (ids.size >= ROOM_MAX_PER_IP) return deny("TOO_MANY_FROM_IP", "같은 곳에서 게스트로 너무 많이 들어왔어요. 로그인하면 들어갈 수 있어요.");
    }
    // 방 만들기 도배 막기: 손님 한 명 10분 10개 + 같은 주소 손님 전체 40개(휴대폰 인터넷은 주소를 나눠 씀) / 회원 10분 15개
    if (/:(createRoom|create)$/.test(ev) && !socket.user?.isAdmin) {
      const key = socket.user?.isGuest ? `g:${uid}` : `u:${uid}`;
      const lim = socket.user?.isGuest ? 10 : 15;
      const t = Date.now();
      if (socket.user?.isGuest && !priv) {
        const ipArr = (_roomCreateHits.get(`ip:${ip}`) || []).filter(x => t - x < 600_000);
        if (ipArr.length >= 40) return deny("RATE_LIMITED", "방을 너무 많이 만들었어요. 잠시 후 다시 해주세요.");
        ipArr.push(t); _roomCreateHits.set(`ip:${ip}`, ipArr);
      }
      const arr = (_roomCreateHits.get(key) || []).filter(x => t - x < 600_000);
      if (arr.length >= lim) return deny("RATE_LIMITED", "방을 너무 많이 만들었어요. 잠시 후 다시 해주세요.");
      arr.push(t); _roomCreateHits.set(key, arr);
      if (_roomCreateHits.size > 20000) _roomCreateHits.clear();
    }
    socket.data._roomPrefixes.add(prefix);
    next();
  });
}
const _roomCreateHits = new Map(); // key -> [ts]

// =========================
// Socket.IO 이벤트 rate-limit (IP 기준, 슬라이딩 윈도)
// =========================
const SOCKET_RATE_WINDOW = 10_000; // 10초
const SOCKET_RATE_MAX = 30;        // 한 사람 10초당 30 이벤트
const SOCKET_RATE_IP_MAX = 600;    // 같은 주소 전체 10초당 (집·학교·휴대폰 인터넷은 여러 명이 같은 주소)
const _socketHits = new Map();     // ip → { ts[], blocked }

function socketRateLimited(socket) {
  const ip = _sockIp(socket);
  const person = _rateHit(`p:${socket.user?.id || socket.id}`, SOCKET_RATE_MAX, socket);
  const shared = _rateHit(`ip:${ip}`, SOCKET_RATE_IP_MAX, socket);
  return person || shared;
}
function _rateHit(ip, max, socket) {
  let bucket = _socketHits.get(ip);
  if (!bucket) { bucket = { ts: [], blocked: false }; _socketHits.set(ip, bucket); }
  const now = Date.now();
  bucket.ts = bucket.ts.filter(t => now - t < SOCKET_RATE_WINDOW);
  bucket.ts.push(now);
  if (bucket.ts.length > max) {
    if (!bucket.blocked) {
      bucket.blocked = true;
      console.warn(`[RATE] socket rate-limited ip=${ip} userId=${socket.user?.id}`);
    }
    return true;
  }
  bucket.blocked = false;
  return false;
}
// 주기적 정리 (5분마다 오래된 버킷 삭제)
setInterval(() => {
  const cutoff = Date.now() - SOCKET_RATE_WINDOW * 2;
  for (const [ip, b] of _socketHits) {
    if (!b.ts.length || b.ts[b.ts.length - 1] < cutoff) _socketHits.delete(ip);
  }
}, 300_000);

// =========================
// safeOn: socket.on 래퍼 — 예외 방어 + rate-limit
// =========================
function safeOn(socket, event, handler) {
  socket.on(event, async (...args) => {
    // rate-limit 체크 (ping/disconnect 제외)
    if (event !== "disconnect" && event !== "room:ping" && socketRateLimited(socket)) {
      const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
      return cb?.({ ok: false, error: "RATE_LIMITED" });
    }
    try {
      await handler(...args);
    } catch (err) {
      console.error(`[SOCKET] unhandled error in "${event}":`, err);
      const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
      cb?.({ ok: false, error: "INTERNAL_ERROR" });
    }
  });
}

// =============================================================
// 멀티 티어 헬퍼 함수
// =============================================================

/** Supabase에서 tier_templates 데이터 로드 */
async function loadTierTemplate(templateId) {
  const { data, error } = await supabaseAdmin
    .from("tier_templates")
    .select("id, title, description, cards, base_tiers, thumbnail_url, creator_id")
    .eq("id", templateId)
    .single();
  if (error || !data) return { error: error?.message || "TEMPLATE_NOT_FOUND" };
  return { template: data };
}

/** 카드 셔플 + 제한 적용 */
function prepareTierCards(cards, cardLimit) {
  const shuffled = cards.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (cardLimit > 0 && cardLimit < shuffled.length) {
    return shuffled.slice(0, cardLimit);
  }
  return shuffled;
}

/** room.tier 초기화 */
function initTierState(room, template, selectedCards) {
  const cardMap = {};
  const cardOrder = [];
  for (const c of selectedCards) {
    // media_type/media_url/시작초/길이 패스스루 — 영상(유튜브/MP4) 카드 클라 재생용. 기존 클라는 무시(무해).
    cardMap[c.id] = {
      id: c.id, label: c.label, image_url: c.image_url,
      media_type: c.media_type || null, media_url: c.media_url || null,
      start_sec: c.start_sec ?? null, duration_sec: c.duration_sec ?? null,
    };
    cardOrder.push(c.id);
  }
  const board = {};
  const tierMeta = [];
  for (const t of template.base_tiers) {
    board[t.id] = [];
    // image_url: 티어 칸 사진 (선택) — 멀티 결과 발행 시 싸움터로 전달 (클라는 무시해도 무해)
    tierMeta.push({ id: t.id, name: t.name, image_url: t.image_url || "" });
  }
  room.tier = {
    templateId: template.id,
    template,
    cardMap,
    cardOrder,
    currentCardIdx: 0,
    board,
    tierMeta,
    votes: new Map(),
    revoteCount: 0,
    tiedOptions: [],
    currentReview: null,
    lastReviewAt: 0,
    history: [],
    tierPhase: "card_revealed",
    startedAt: Date.now(),
  };
}

/** game:start에서 호출되는 tier 전용 시작 로직 */
async function handleTierGameStart(room, payload, me, socket, cb) {
  try {
    const templateId = room.contentId;
    if (!templateId) return cb?.({ ok: false, error: "NO_TEMPLATE_ID" });

    const loaded = await loadTierTemplate(templateId);
    if (loaded.error) {
      console.log(`[game:start:tier] template load FAILED: ${loaded.error}`);
      return cb?.({ ok: false, error: loaded.error });
    }

    const template = loaded.template;
    if (!template.cards || template.cards.length === 0) {
      return cb?.({ ok: false, error: "NO_CARDS" });
    }

    // 카드 수 제한: payload.cardLimit 우선, 없으면 room.cardLimit (room:create에서 저장)
    let cardLimit = parseInt(payload?.cardLimit, 10) || room.cardLimit || 0;
    // 10의 배수만 허용, 그 외 0(전체) 처리
    if (cardLimit > 0 && (cardLimit % 10 !== 0 || cardLimit < 10)) {
      cardLimit = 0;
    }

    // ✅ 직접 선택 모드 분기: manual이면 선택된 카드만 사용 (랜덤 셔플 우회)
    let selectedCards;
    if (room.selectionMode === "manual" && Array.isArray(room.selectedCardIds) && room.selectedCardIds.length > 0) {
      // 선택 순서 보존: room.selectedCardIds 순서대로 카드 매핑
      const cardById = new Map(template.cards.map(c => [String(c.id), c]));
      selectedCards = room.selectedCardIds
        .map(id => cardById.get(String(id)))
        .filter(Boolean);
      if (selectedCards.length === 0) {
        console.log(`[game:start:tier] MANUAL but no valid cards matched — fallback NO_CARDS`);
        return cb?.({ ok: false, error: "NO_SELECTED_CARDS" });
      }
      console.log(`[game:start:tier] MANUAL template="${template.title}" selected=${selectedCards.length}/${template.cards.length}`);
    } else {
      selectedCards = prepareTierCards(template.cards, cardLimit);
      console.log(`[game:start:tier] RANDOM template="${template.title}" cards=${template.cards.length} selected=${selectedCards.length} limit=${cardLimit}`);
    }

    room.content = { id: template.id, title: template.title, thumbnail_url: template.thumbnail_url };
    clearRoomTimers(room);
    room.committed.clear();

    initTierState(room, template, selectedCards);

    // 첫 카드 공개
    const firstCard = room.tier.cardMap[room.tier.cardOrder[0]];
    io.to(room.id).emit("tier:card", {
      roomId: room.id,
      card: firstCard,
      cardIndex: 0,
      totalCards: room.tier.cardOrder.length,
      board: room.tier.board,
      tierMeta: room.tier.tierMeta,
    });

    io.to(room.id).emit("room:state", publicRoom(room));

    // 짧은 딜레이 후 투표 수집 시작
    setTimeout(() => {
      if (!room.tier || room.tier.tierPhase !== "card_revealed") return;
      room.tier.tierPhase = "collecting_votes";
      if (room.timerEnabled) startTierVoteTimer(room);
      io.to(room.id).emit("room:state", publicRoom(room));
    }, 1500);
    console.log(`[game:start:tier] started — cards=${selectedCards.length} → tier:card broadcast`);
    return cb?.({ ok: true, totalCards: selectedCards.length });
  } catch (err) {
    console.error("[game:start:tier] error:", err);
    return cb?.({ ok: false, error: "INTERNAL_ERROR" });
  }
}

/** 투표 타이머 시작 */
function startTierVoteTimer(room) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  const sec = room.timerSec || 45;
  room.roundEndsAt = Date.now() + sec * 1000;
  room.roundTimer = setTimeout(() => {
    room.roundTimer = null;
    room.roundEndsAt = null;
    if (!room.tier) return;
    const tp = room.tier.tierPhase;
    if (tp !== "collecting_votes" && tp !== "resolving_tie") return;
    // 타이머 만료: 미제출자는 그대로 (제출자만 집계)
    console.log(`[tier:timer] expired — phase=${tp} committed=${room.committed.size}/${room.players.size}`);
    doTierVoteResult(room);
  }, sec * 1000);
}

/** 투표 검증: afterCardId 유효성 */
function validateTierVote(room, tierId, afterCardId) {
  const t = room.tier;
  // tierId 검증
  if (!t.board.hasOwnProperty(tierId)) return "INVALID_TIER";
  // 현재 투표 대상 카드
  const currentCardId = t.cardOrder[t.currentCardIdx];

  if (afterCardId === null || afterCardId === TIER_SLOT_LAST) {
    return null; // 유효
  }
  // afterCardId가 해당 tier에 존재하는지
  const tierCards = t.board[tierId];
  if (!tierCards.includes(afterCardId)) return "CARD_NOT_IN_TIER";
  // 자기 자신 참조 금지
  if (afterCardId === currentCardId) return "SELF_REFERENCE";
  return null; // 유효
}

/** 투표 집계 + 결과 broadcast */
function doTierVoteResult(room) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  room.roundEndsAt = null;

  const t = room.tier;
  const votes = t.votes;
  const currentCardId = t.cardOrder[t.currentCardIdx];

  // 투표 집계: slot key → count
  const slotCounts = new Map(); // "tierId|afterCardId" → { tierId, afterCardId, count, voters }
  for (const [userId, vote] of votes) {
    const key = `${vote.tierId}|${vote.afterCardId ?? "null"}`;
    if (!slotCounts.has(key)) {
      slotCounts.set(key, { tierId: vote.tierId, afterCardId: vote.afterCardId, count: 0, voters: [] });
    }
    const entry = slotCounts.get(key);
    entry.count++;
    entry.voters.push(userId);
  }

  // 투표자가 0명이면 (전원 미제출) → 호스트 결정으로 넘어감
  if (slotCounts.size === 0) {
    t.tierPhase = "host_deciding";
    t.tiedOptions = t.tierMeta.map(tm => ({ tierId: tm.id, afterCardId: null }));
    io.to(room.id).emit("tier:host-decide", {
      roomId: room.id,
      cardId: currentCardId,
      card: t.cardMap[currentCardId],
      reason: "no_votes",
      options: t.tiedOptions,
    });
    io.to(room.id).emit("room:state", publicRoom(room));
    return;
  }

  // 최다 득표 찾기
  const sorted = Array.from(slotCounts.values()).sort((a, b) => b.count - a.count);
  const maxCount = sorted[0].count;
  const winners = sorted.filter(s => s.count === maxCount);

  const results = sorted.map(s => ({
    tierId: s.tierId,
    afterCardId: s.afterCardId,
    count: s.count,
    voters: s.voters,
  }));

  if (winners.length === 1) {
    // 단독 최다 → 확정
    const winner = winners[0];
    const isUnanimous = votes.size === room.players.size && winners[0].count === room.players.size;
    const method = isUnanimous ? "unanimous" : "majority";

    t.tierPhase = "card_finalized";
    io.to(room.id).emit("tier:vote-result", {
      roomId: room.id,
      cardId: currentCardId,
      results,
      winner: { tierId: winner.tierId, afterCardId: winner.afterCardId },
      isTie: false,
      isUnanimous,
      method,
    });

    // 보드 반영
    applyTierPlacement(room, currentCardId, winner.tierId, winner.afterCardId, method);
  } else {
    // 동점
    if (t.revoteCount < TIER_MAX_REVOTES) {
      // 재투표
      t.revoteCount++;
      t.tiedOptions = winners.map(w => ({ tierId: w.tierId, afterCardId: w.afterCardId }));
      t.tierPhase = "resolving_tie";
      t.votes.clear();
      room.committed.clear();

      io.to(room.id).emit("tier:vote-result", {
        roomId: room.id,
        cardId: currentCardId,
        results,
        winner: null,
        isTie: true,
        isUnanimous: false,
        method: "tie",
      });

      // 짧은 딜레이 후 재투표 시작
      setTimeout(() => {
        if (!room.tier || room.tier.tierPhase !== "resolving_tie") return;
        io.to(room.id).emit("tier:revote", {
          roomId: room.id,
          cardId: currentCardId,
          card: t.cardMap[currentCardId],
          tiedOptions: t.tiedOptions,
          revoteCount: t.revoteCount,
          maxRevotes: TIER_MAX_REVOTES,
        });
        if (room.timerEnabled) startTierVoteTimer(room);
        io.to(room.id).emit("room:state", publicRoom(room));
      }, 2000);
    } else {
      // 재투표 소진 → 호스트 결정
      t.tierPhase = "host_deciding";
      t.tiedOptions = winners.map(w => ({ tierId: w.tierId, afterCardId: w.afterCardId }));

      io.to(room.id).emit("tier:vote-result", {
        roomId: room.id,
        cardId: currentCardId,
        results,
        winner: null,
        isTie: true,
        isUnanimous: false,
        method: "tie_exhausted",
      });

      io.to(room.id).emit("tier:host-decide", {
        roomId: room.id,
        cardId: currentCardId,
        card: t.cardMap[currentCardId],
        reason: "revote_exhausted",
        options: t.tiedOptions,
      });
    }
  }
  io.to(room.id).emit("room:state", publicRoom(room));
}

/** 보드에 카드 배치 반영 + 히스토리 기록 + 다음 카드 or 종료 */
function applyTierPlacement(room, cardId, tierId, afterCardId, method) {
  const t = room.tier;
  const tierCards = t.board[tierId];

  // 삽입 위치 결정
  if (afterCardId === null) {
    tierCards.unshift(cardId); // 맨 앞
  } else if (afterCardId === TIER_SLOT_LAST) {
    tierCards.push(cardId); // 맨 뒤
  } else {
    const idx = tierCards.indexOf(afterCardId);
    if (idx >= 0) {
      tierCards.splice(idx + 1, 0, cardId); // afterCard 뒤
    } else {
      tierCards.push(cardId); // fallback: 맨 뒤
    }
  }

  // 히스토리 기록
  const voteSnapshot = {};
  for (const [uid, v] of t.votes) {
    voteSnapshot[uid] = { tierId: v.tierId, afterCardId: v.afterCardId };
  }
  t.history.push({
    round: t.currentCardIdx + 1,
    cardId,
    cardLabel: t.cardMap[cardId]?.label || cardId,
    votes: voteSnapshot,
    result: { tierId, afterCardId },
    method,
  });

  // 참가자별 동의 카운트 (나중에 결과 저장용)
  // (history에 기록되므로 나중에 계산 가능)

  // broadcast 보드 업데이트
  io.to(room.id).emit("tier:board-update", {
    roomId: room.id,
    cardId,
    card: t.cardMap[cardId],
    placement: { tierId, afterCardId },
    method,
    board: t.board,
  });

  // 다음 카드로 진행 준비
  t.votes.clear();
  t.revoteCount = 0;
  t.tiedOptions = [];
  t.currentReview = null;
  room.committed.clear();
  t.currentCardIdx++;

  if (t.currentCardIdx >= t.cardOrder.length) {
    // 모든 카드 배치 완료 → 최종 검토 단계
    t.tierPhase = "final_review";
    io.to(room.id).emit("tier:final-review", {
      roomId: room.id,
      board: t.board,
      tierMeta: t.tierMeta,
      cardMap: t.cardMap,
    });
    io.to(room.id).emit("room:state", publicRoom(room));
    console.log(`[tier] all cards placed → final_review phase`);
  } else {
    // board_updated 상태로 잠시 대기 (호스트가 tier:next로 진행)
    t.tierPhase = "board_updated";
    io.to(room.id).emit("room:state", publicRoom(room));
  }
}

/** 재검토 투표 집계 */
function resolveReviewVote(room) {
  const t = room.tier;
  if (!t || t.tierPhase !== "review_voting" || !t.currentReview) return;

  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  room.roundEndsAt = null;

  const review = t.currentReview;
  const approveCount = review.approvals.size;
  const rejectCount = review.rejections.size;
  const total = room.players.size;
  const approved = approveCount > total / 2; // 과반수 찬성

  io.to(room.id).emit("tier:review-result", {
    roomId: room.id,
    cardId: review.cardId,
    card: t.cardMap[review.cardId],
    approved,
    approveCount,
    rejectCount,
    total,
  });

  if (approved) {
    // 보드에서 해당 카드 제거
    const tierCards = t.board[review.currentTierId];
    if (tierCards) {
      const idx = tierCards.indexOf(review.cardId);
      if (idx >= 0) tierCards.splice(idx, 1);
    }

    // 현재 카드 위치에 삽입 (다음 투표 대상이 됨)
    // currentCardIdx는 이미 증가된 상태이므로, 현재 위치에 삽입하면 다음 tier:next에서 이 카드가 나온다
    t.cardOrder.splice(t.currentCardIdx, 0, review.cardId);

    io.to(room.id).emit("tier:board-update", {
      roomId: room.id,
      cardId: review.cardId,
      card: t.cardMap[review.cardId],
      placement: null, // 제거됨
      method: "review_approved",
      board: t.board,
    });

    console.log(`[tier:review] approved — cardId=${review.cardId} re-enters at idx=${t.currentCardIdx}`);
  } else {
    console.log(`[tier:review] rejected — cardId=${review.cardId}`);
  }

  // 상태 복원
  t.currentReview = null;
  room.committed.clear();

  // 모든 카드가 배치된 상태면 final_review로 복귀, 아니면 board_updated
  if (t.currentCardIdx >= t.cardOrder.length) {
    t.tierPhase = "final_review";
  } else {
    t.tierPhase = "board_updated";
  }
  io.to(room.id).emit("room:state", publicRoom(room));
}

/** 게임 종료 + DB 저장 */
async function finishTierGame(room) {
  const t = room.tier;
  t.tierPhase = "completed";

  const durationMs = Date.now() - (t.startedAt || Date.now());

  // players JSON 생성
  const playersJson = Array.from(room.players.entries()).map(([userId, p]) => {
    // 참가자별 voteCount/agreeCount 계산
    let voteCount = 0, agreeCount = 0;
    for (const h of t.history) {
      if (h.votes[userId]) {
        voteCount++;
        if (h.votes[userId].tierId === h.result.tierId
            && h.votes[userId].afterCardId === h.result.afterCardId) {
          agreeCount++;
        }
      }
    }
    return {
      participantId: userId,
      nickname: p.name,
      isHost: room.hostUserId === userId,
      isGuest: !!p.isGuest,
      voteCount,
      agreeCount,
    };
  });

  // board JSON (contract 준수)
  const boardJson = {
    tiers: { ...t.board },
    cardMap: { ...t.cardMap },
    tierMeta: [...t.tierMeta],
  };

  // DB 저장
  let resultId = null;
  try {
    const { data: inserted, error } = await supabaseAdmin.from("tier_multi_results").insert({
      template_id: t.templateId,
      host_user_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(room.hostUserId || "")) ? room.hostUserId : null, // 게스트 방장은 NULL
      board: boardJson,
      history: t.history,
      players: playersJson,
      card_count: t.cardOrder.length,
      player_count: room.players.size,
      duration_ms: durationMs,
    }).select("id").single();
    if (error) console.error("[tier:finished] DB save error:", error.message);
    else {
      resultId = inserted?.id || null; console.log("[tier:finished] result saved:", resultId);
      // 게스트 방장이면 발행 권한을 메모리에 기억 (socket tier:guest-publish에서 확인)
      if (resultId && !UUID_RE.test(String(room.hostUserId || ""))) {
        const now = Date.now();
        for (const [k, v] of _tierGuestHosts) if (now - v.at > TG_HOST_TTL_MS) _tierGuestHosts.delete(k);
        _tierGuestHosts.set(resultId, { hostId: room.hostUserId, hostName: room.players.get(room.hostUserId)?.name || "", at: now });
      }
    }
  } catch (err) {
    console.error("[tier:finished] DB save exception:", err);
  }

  io.to(room.id).emit("tier:finished", {
    roomId: room.id,
    resultId,
    board: boardJson,
    history: t.history,
    players: playersJson,
    durationMs,
    templateId: t.templateId,
    templateTitle: t.template?.title || "",
  });
  io.to(room.id).emit("room:state", publicRoom(room));
  console.log(`[tier:finished] roomId=${room.id} cards=${t.cardOrder.length} duration=${durationMs}ms`);
}

// =========================
// 우리방 OX — 독립 모듈 등록 (ox:* 이벤트 prefix)
// =========================
registerOxGame(io, supabaseAdmin);

// =========================
// (거짓말 매치는 2026-11-01 삭제 — _archive/fibbage-removed-20261101)

// =========================
// 멀티 오목 — 독립 모듈 등록 (omok:* 이벤트 prefix)
// =========================
registerOmok(io, supabaseAdmin);
registerYacht(io, supabaseAdmin); // 플듀 증강 야추
registerYut(io, supabaseAdmin); // 플듀 증강 윷놀이
registerChess(io, supabaseAdmin); // 플듀 증강 체스
registerOthello(io, supabaseAdmin); // 플듀 증강 오셀로
registerOneCard(io, supabaseAdmin); // DUO 증강 원카드
registerFlick(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 알까기 (스트리머 후원: 대전쟁과 같은 연결 함수, 키 "dw_fl_코드", admin 기록 contentMode "flick")
registerTtfe(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 2048 (1~50인, 스트리머 후원 키 "dw_tt_코드", admin 기록 contentMode "ttfe")
registerJelly(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 젤리 매치 (1~50인, 후원 키 "dw_jl_코드", admin 기록 contentMode "jelly")
registerZero(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // 격리구역: 제로 (협동 2~8인 · 스트리머: 후원 키 "dw_zr_코드", 채팅 !1~!4 투표·!지원)
registerRift(io, supabaseAdmin, app, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 운명의 균열 (협동 2~4인 · 스트리머 모드: 후원 키 "dw_rf_코드", 채팅 !1~!4 투표 · /rift/ranking)
registerRiftBattle(io, supabaseAdmin); // 운명의 균열 덱 배틀 1~50인 (rfb:*)
registerBrick(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 벽돌깨기 (1~50인, 후원 키 "dw_bk_코드", admin 기록 contentMode "brick")
registerBaseball(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 플듀 베이스볼 (홈런더비·투수VS타자·미니야구·보스레이드, 후원 키 "dw_bb_코드", admin 기록 contentMode "baseball")
registerSurvival(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 서바이벌 아레나 (협동·개인전·팀전, 후원 키 "dw_sv_코드", admin 기록 contentMode "survival")
registerTrap(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "trap" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // 함정 제작소 TRAP FACTORY (방·라운드·물리 서버 권위, 소켓 tf:*, 채팅 연결 키 "dw_tf_코드", admin 기록 contentMode "trap")
registerAquarium(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "fish" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 물고기 키우기 (1~50인 수조, 후원 키 "dw_aq_코드", admin 기록 contentMode "fish")
registerSky(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "sky" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 공중전 (1~50인 하늘, 후원 키 "dw_sk_코드")
registerGun(io, supabaseAdmin); // GUN ARENA (2~8인 실시간 플랫폼 슈팅, 서버 60Hz 판정, DB 안 씀)
registerSlot(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "slot" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO 증강 슬롯 타워 (혼자·오늘의 도전·1~50인 같은 씨앗 대결, 후원 키 "dw_st_코드")
registerAppleLand(io, supabaseAdmin); // 사과 땅따먹기 (2026-11-29, 혼자 AI·2~8인·관전·재접속, 판정은 서버)
setStreamLogger((o) => _logStreamerChat(o)); // 게임 스트리머 모드: 방장이 켜는 순간 admin 「📺 스트리머」에 기록 (platform "game")
registerWordChain(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "wordchain" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // 플듀 끝말잇기 (혼자+AI·2~8인·시청자 채팅 자리, 채팅 연결 키 "dw_wd_코드")
registerChatMon(io, { supabase: supabaseAdmin, whoAmI: _cmWhoAmI, linkChat: (o) => _dwLinkChat({ ...o, contentMode: "chatmon" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // 채팅 몬스터 습격 (시청자 !단어 → 몬스터, 연결 키 "dw_cm_소켓")
registerIsland(io, { supabase: supabaseAdmin, whoAmI: _cmWhoAmI, linkChat: (o) => _dwLinkChat({ ...o, contentMode: "island" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // 채팅 무인도 (연결 키 "dw_is_소켓", admin 기록 contentMode "island")
registerFortuneGroup(io); // 신년 운세 친구 대결 (2026-12-11)
registerChatRelay(io, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "fortune" }), unlinkChat: (k) => _dwUnlinkChat(k) }, { prefix: "fo", mode: "fortune", accept: FORTUNE_ACCEPT, maxLen: 40, gapMs: 1500 }); // 신년 운세 진단소 스트리머 모드 (2026-12-11)
const _skRank = registerChatstockRank(app, supabaseAdmin);
registerChatRelay(io, { linkChat: (o) => _dwLinkChat({ ...o, contentMode: "chatstock" }), unlinkChat: (k) => _dwUnlinkChat(k), saveResult: _skRank.saveResult, profiles: _skRank.profiles, whoAmI: _cmWhoAmI }, { prefix: "sk", mode: "chatstock", accept: STOCK_ACCEPT, maxLen: 30, gapMs: 700, perSec: 250, donations: true, achs: SK_ACHS }); // 채팅 주식시장 (2026-12-11)
registerChatRace(io, { supabase: supabaseAdmin, whoAmI: _cmWhoAmI, linkChat: (o) => _dwLinkChat({ ...o, contentMode: "chatrace" }), unlinkChat: (k) => _dwUnlinkChat(k) }); // 채팅 경주 (연결 키 "dw_cr_소켓", admin 기록 contentMode "chatrace")
registerChatMonBattle(io, supabaseAdmin); // 채팅 몬스터 습격 친구 대결 (방 코드, 공격 몬스터 주고받기, 랭킹 없음)
registerTerritory(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k) }); // DUO TERRITORY (스트리머 후원: 대전쟁과 같은 연결 함수, 키 "dw_tr_코드")
registerBomb(io, supabaseAdmin); // DUO BOMB ARENA

// =========================
// 난장 카드게임 — 독립 모듈 등록 (cg:* 이벤트 prefix)
// =========================
registerCardGame(io, supabaseAdmin);

// =========================
// 수라상 멀티 — 독립 모듈 등록 (merge:* 이벤트 prefix)
// =========================
registerMerge(io, supabaseAdmin);
registerDraw(io, supabaseAdmin);
registerSuspect(io, supabaseAdmin);
registerDodge(io, supabaseAdmin);
registerGolf(io, supabaseAdmin);
registerAppleMulti(io, supabaseAdmin);
registerBlockBlastMulti(io, supabaseAdmin);
registerBlockRoyale(io, supabaseAdmin, app);
registerAugScores(app, supabaseAdmin, { getOptionalUser }); // 증강 모드 랭킹(사과·블록블래스트) 2026-11-16
registerGrowth(app, supabaseAdmin, { requireAuth, io }); // 게임천국 레벨·도감·미션
registerGameRank(app, supabaseAdmin, { getOptionalUser }); // 증강 2048·벽돌깨기 랭킹 (회원+게스트, 혼자 기록은 서버가 다시 돌려 확인)
registerDuoWars(io, supabaseAdmin, { linkChat: (o) => _dwLinkChat(o), unlinkChat: (k) => _dwUnlinkChat(k), logStreamer: (o) => _logStreamerChat(o) }); // 플듀 대전쟁 (스트리머 모드: 채팅·후원 연결)
registerPublicRooms(app, io);

// ── 공개방: 월드컵·퀴즈·티어·밸런스 대기실 (방장이 🌐 켠 방만, 공개 콘텐츠만) ──
// 방 데이터는 읽기만 함. 켤 때 한 번 콘텐츠를 확인하고 제목·썸네일을 room.pubInfo에 보관
const DUO_PUB_MODES = new Set(["worldcup", "quiz", "tier", "balance"]);
function _duoPubWaiting(r) {
  if (r.mode === "tier") return !r.tier || (r.tier.tierPhase || "lobby") === "lobby";
  if (r.mode === "quiz") return !r.quiz || r.quiz.phase === "lobby";
  return !r.phase || r.phase === "lobby";
}
addPublicList("duo", () => {
  const out = [];
  for (const r of rooms.values()) {
    if (!r.isPublic || !r.pubInfo || !r.inviteCode || !DUO_PUB_MODES.has(r.mode) || !_duoPubWaiting(r) || r.disconnected?.has(r.hostUserId)) continue;   // 방장이 잠깐 끊긴 동안은 숨김
    const n = r.players?.size || 0, max = r.maxPlayers || MAX_PLAYERS; if (n >= max) continue;
    out.push({ game: r.mode, code: r.inviteCode, host: r.players.get(r.hostUserId)?.name || "", n, max, title: r.pubInfo.title, thumb: r.pubInfo.thumb, auto: r.pubInfo.auto, autoType: r.pubInfo.autoType });
  }
  return out;
}, {
  lobbyOf(uid) {
    const r = rooms.get(userRoomMap.get(uid));
    return r && r.hostUserId === uid && r.inviteCode && DUO_PUB_MODES.has(r.mode) && _duoPubWaiting(r) ? r : null;
  },
  async check(r) {
    if (!r.contentId) return { ok: false, error: "NO_CONTENT" };
    if (r.mode === "tier") {
      const { data, error } = await supabaseAdmin.from("tier_templates").select("title, thumbnail_url, is_public, is_hidden, deleted_at").eq("id", r.contentId).maybeSingle();
      if (error || !data) return { ok: false, error: "CONTENT_NOT_FOUND" };
      if (!data.is_public || data.is_hidden || data.deleted_at) return { ok: false, error: "CONTENT_NOT_PUBLIC" };
      let thumb = data.thumbnail_url || "";
      if (!thumb) {   // 썸네일 없을 때만 카드 목록을 받아 첫 사진 사용 (메인 목록과 같은 방식) — 카드 목록은 클 수 있어 필요할 때만
        const { data: c } = await supabaseAdmin.from("tier_templates").select("cards").eq("id", r.contentId).maybeSingle();
        thumb = (Array.isArray(c?.cards) && c.cards.find((x) => x?.image_url)?.image_url) || "";
      }
      r.pubInfo = { title: data.title || "", thumb };
      return { ok: true };
    }
    const { data, error } = await supabaseAdmin.from("contents").select("title, thumbnail_url, auto_thumbnail_url, auto_thumb_media_type, visibility, is_hidden").eq("id", r.contentId).maybeSingle();
    if (error || !data) return { ok: false, error: "CONTENT_NOT_FOUND" };
    if (data.visibility !== "public" || data.is_hidden) return { ok: false, error: "CONTENT_NOT_PUBLIC" };
    r.pubInfo = { title: data.title || "", thumb: data.thumbnail_url || "", auto: data.auto_thumbnail_url || "", autoType: data.auto_thumb_media_type || "" };
    return { ok: true };
  },
});
installLobbyBurstGuard(io);
// 플듀 키우기 친구 대전(1대1) — rpvp:* 이벤트, 서버는 시계·지시 중계만
registerRaisingPvp(io, supabaseAdmin);
registerMafia(io, supabaseAdmin);   // 플듀 마피아 — 시청자 마을 (DB 없음, 메모리 방) · 12-15 되살림
registerDodogo(io, supabaseAdmin);  // 도망도망 멀티 — dodogo:* (서버 유령 AI) · 12-15 되살림
// 플듀 미스터리 — mys:* 이벤트, 사건 진행·정답 판정 전부 서버
registerMystery(io, supabaseAdmin);
registerMysteryMulti(io, supabaseAdmin);
// 게이머 에이징 커브 진단소 — clinic:* / clm:* 이벤트 + /clinic/* REST, 채점은 서버
registerClinic(io, supabaseAdmin, app, { getOptionalUser });
registerClinicMulti(io, supabaseAdmin);
registerClinicBroadcast(io, supabaseAdmin, app, { memberProfile: clinicMemberProfile });
// 병맛 에이징 커브 진단소 2탄 — clinic2:* / clm2:* / clinic2:bc:* 이벤트 + /clinic2/* REST (1탄과 같은 구조, 검사 13종만 다름)
registerClinic2(io, supabaseAdmin, app, { getOptionalUser });
registerClinic2Multi(io, supabaseAdmin);
registerClinic2Broadcast(io, supabaseAdmin, app, { memberProfile: clinic2MemberProfile });
// 플듀 IQ 테스트 진단소 — iq:* / iqm:* / iq:bc:* 이벤트 + /iq/* REST, 정답·채점은 서버만
registerIq(io, supabaseAdmin, app, { getOptionalUser });
registerIqMulti(io, supabaseAdmin);
registerIqBroadcast(io, supabaseAdmin, app, { memberProfile: iqMemberProfile });
// 플듀 IQ 테스트 진단소 2탄: 지옥 난이도 — iq2:* / iqm2:* / iq2:bc:* + /iq2/* REST (1탄과 같은 구조, 새 퍼즐 24종)
registerIq2(io, supabaseAdmin, app, { getOptionalUser });
registerIq2Multi(io, supabaseAdmin);
registerIq2Broadcast(io, supabaseAdmin, app, { memberProfile: iq2MemberProfile });
registerZombie(io, supabaseAdmin, app, { getOptionalUser });
registerBungeo(io, supabaseAdmin, app, { getOptionalUser });
registerNunchi(io, supabaseAdmin, app, { getOptionalUser });
registerFear(io, supabaseAdmin, app, { getOptionalUser });
registerAppPurchases(app, supabaseAdmin, { getOptionalUser, requireAuth });   // 앱 광고 제거 구매를 계정에 저장 (/app/noads/*)
registerAccountDelete(app, supabaseAdmin, { requireAuth, supabaseUrl: process.env.SUPABASE_URL, anonKey: process.env.SUPABASE_ANON_KEY });   // 회원탈퇴 (/account/delete/request → confirm)   // 플듀 좀비 생존 진단소 (zom:* · /zom/* · 방송 진단소 만들면 admin 기록 platform "zombie")
// 플듀 심리전 능력 진단소 — mind:* / mm:* / mbc:* / ability:* 이벤트 + /mind/* REST, 상태·정답·AI는 서버만
registerAbility(io, supabaseAdmin);   // 플듀 종합 능력 프로필 (심리전 진단소 삭제 11-11 — 프로필만 남김)
// 플듀 게임 센스 진단소 — sense:* 이벤트 + /sense/* REST, 채점은 서버가 기록을 다시 계산
registerSense(io, supabaseAdmin, app, { getOptionalUser });
registerSenseMulti(io, supabaseAdmin);
registerSenseBroadcast(io, supabaseAdmin, app, { memberProfile: iqMemberProfile });
// 플듀 감각 진단소 — feel:* 이벤트 + /feel/* REST, 문제·채점은 서버가 답 기록으로 다시 계산
registerFeel(io, supabaseAdmin, app, { getOptionalUser });
// 플듀 게임 종합 진단소 — /gamelab/* REST (기존 게임 기록과 분리)
registerLingo(io, supabaseAdmin, app, { getOptionalUser });
registerLingoBroadcast(io, supabaseAdmin, app);
registerLingoMulti(io, supabaseAdmin);
registerFeelMulti(io, supabaseAdmin);
registerTestsMulti(io);   // 심리테스트·빙고 친구와 함께 2~8인 (DB 없음)
registerFeelBroadcast(io, supabaseAdmin, app, { memberProfile: iqMemberProfile });
// 플듀 상식 레벨 진단소 — know:* 이벤트 + /know/* REST, 문제은행·정답은 서버만 (know-bank.js)
registerKnow(io, supabaseAdmin, app, { getOptionalUser, requireAdmin });
registerKnowMulti(io, supabaseAdmin);
registerKnowBroadcast(io, supabaseAdmin, app);
registerLifeBroadcast(io, supabaseAdmin, app);
registerLifeMulti(io);
registerLifeReborn(io); // 인생게임 REBORN — 같은 해 같은 세상에 태어나는 2~15인 멀티 (lrb:*)
registerLifeSave(io, supabaseAdmin);

// ============= 그려봐 신고 admin =============
app.get("/admin/draw-reports", requireAdmin, async (req, res) => {
  try {
    const status = String(req.query.status || "pending");
    let q = supabaseAdmin
      .from("draw_reports")
      .select("id, room_id, round_no, drawer_user_id, reporter_user_id, word, status, created_at, reviewed_at, reason")
      .order("created_at", { ascending: false })
      .limit(100);
    if (status !== "all") q = q.eq("status", status);
    const { data, error } = await q;
    if (error) return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
    res.json({ ok: true, rows: data || [] });
  } catch (e) {
    console.error("[admin/draw-reports]", e);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.patch("/admin/draw-reports/:id/status", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const newStatus = String(req.body?.status || "");
    if (!["pending", "reviewed", "dismissed", "sanctioned"].includes(newStatus)) {
      return res.status(400).json({ ok: false, error: "INVALID_STATUS" });
    }
    const { error } = await supabaseAdmin
      .from("draw_reports")
      .update({ status: newStatus, reviewed_at: new Date().toISOString(), reviewer_user_id: req.adminUserId || null })
      .eq("id", id);
    if (error) return res.status(500).json({ ok: false, error: "UPDATE_FAIL" });
    res.json({ ok: true });
  } catch (e) {
    console.error("[admin/draw-reports patch]", e);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

// =========================
// Socket 연결 핸들러
// =========================

io.on("connection", (socket) => {
  const me = socket.user;

  // --- 재접속 자동 복구 ---
  const prevRoomId = userRoomMap.get(me.id);
  if (prevRoomId) {
    const prevRoom = rooms.get(prevRoomId);
    if (prevRoom && prevRoom.players.has(me.id)) {
      const disc = prevRoom.disconnected?.get(me.id);
      if (disc) {
        clearTimeout(disc.timeoutId);
        prevRoom.disconnected.delete(me.id);
      }
      // 빈 방 삭제 타이머 취소 (재접속)
      if (prevRoom.emptyRoomTimer) {
        clearTimeout(prevRoom.emptyRoomTimer);
        prevRoom.emptyRoomTimer = null;
      }
      socket.join(prevRoomId);
      socket.emit("room:sync", buildSyncPayload(prevRoom, me.id));
      io.to(prevRoomId).emit("room:state", publicRoom(prevRoom));
    } else {
      userRoomMap.delete(me.id);
    }
  }

  // =========================
  // 방 생성/입장/나가기 (mode 필드 추가)
  // =========================

  safeOn(socket, "room:create", async (payload, cb) => {
    { const _f = createFlight("room", me?.id, cb); if (!_f) return; cb = _f; } // 방 중복 생성 막기
    // ban 체크 (회원만 — 게스트 ID는 uuid가 아니라 조회가 항상 실패했음. 게스트는 IP 차단으로 막음)
    if (!me.isGuest) try {
      const { data: banRows } = await supabaseAdmin
        .from("bans")
        .select("id")
        .eq("user_id", me.id)
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
        .limit(1);
      if (banRows && banRows.length > 0) {
        return cb?.({ ok: false, error: "USER_BANNED" });
      }
    } catch (e) {
      console.error("ban check error:", e);
    }

    const roomId = uuidv4();
    const inviteCode = generateInviteCode();
    // (2026-11-12) 게스트도 방 생성 가능 — 도배는 소켓 가드(_attachRoomGuard)가 막음
    // 이미 들어가 있던 방이 있으면 먼저 나감 (이전 방이 목록에 남아 방이 2개로 보이던 문제)
    { const prev = userRoomMap.get(me.id); if (prev && rooms.has(prev)) { try { _leaveRoomById(prev); } catch (e) { console.warn("[room:create] 이전 방 정리 실패", e?.message); } } }

    const room = {
      id: roomId,
      inviteCode,
      hostUserId: me.id,
      mode: payload?.mode === "quiz" ? "quiz" : payload?.mode === "tier" ? "tier" : payload?.mode === "balance" ? "balance" : "worldcup",
      // 밸런스: 플레이할 쌍(질문) 수 (0=전체)
      balanceCount: parseInt(payload?.balanceCount, 10) || 0,
      contentId: payload?.contentId || null,
      players: new Map(),
      committed: new Set(),
      disconnected: new Map(),
      banned: new Set(), // 강퇴된 유저 ID 목록
      timerEnabled: !!payload?.timerEnabled,
      timerSec: Math.min(180, Math.max(10, Number(payload?.timerSec) || 45)),
      timeoutPolicy: payload?.timeoutPolicy === "AUTO_PASS" ? "AUTO_PASS" : "RANDOM",
      // ✅ 호스트가 방 생성 시 설정하는 최대 인원 (2/4/6/8)
      maxPlayers: _normalizeMaxPlayers(payload?.maxPlayers),
      roundTimer: null,
      roundEndsAt: null,
      quizTimer: null,
      quizShowTimer: null,
      emptyRoomTimer: null,
      alreadyCounted: false,
      // ✅ 월드컵 강수/선발방식 옵션
      wcRound: parseInt(payload?.round, 10) || 0,   // 0이면 전체
      wcPick: payload?.pick === "ranked" ? "ranked" : "random",
      // ✅ 퀴즈 문제 수 옵션
      questionCount: parseInt(payload?.questionCount, 10) || 0, // 0이면 전체
      // ✅ 동률 시 재투표 옵션
      revoteEnabled: payload?.revoteEnabled !== false,  // 기본값 true
      revoteCount: 0,  // 현재 매치에서 재투표 횟수
      // ✅ 퀴즈 스피드 모드
      quizMode: payload?.quizMode === "speed" ? "speed" : "normal",
      // ✅ 퀴즈 팀전 모드 (room.mode === "quiz"일 때만 의미있음)
      teamMode: !!(payload?.teamMode) && payload?.mode === "quiz",
      // ✅ 티어 카드 수 제한
      cardLimit: parseInt(payload?.cardLimit, 10) || 0,
      // ✅ 티어 카드 선택 방식 (random | manual)
      selectionMode: payload?.selectionMode === "manual" ? "manual" : "random",
      // ✅ 직접 선택 시 호스트가 선택한 카드 ID 목록 (문자열 배열)
      selectedCardIds: Array.isArray(payload?.selectedCardIds)
        ? payload.selectedCardIds
            .filter(x => typeof x === "string" || typeof x === "number")
            .map(String)
            .slice(0, 500)
        : [],
    };
    rooms.set(roomId, room);
    inviteCodeMap.set(inviteCode, roomId);

    const hostNick = pickNick(socket, payload);
    const hostPlayer = { name: hostNick, isGuest: !!me.isGuest, joinedAt: Date.now(), avatar_url: null, team: null }; // 게스트 방장도 "게스트" 표시
    // 프로필 아바타 조회 (비차단)
    if (me.id && !me.isGuest) {
      supabaseAdmin.from("profiles").select("avatar_url").eq("id", me.id).single()
        .then(({ data }) => {
          if (data?.avatar_url) {
            hostPlayer.avatar_url = data.avatar_url;
            io.to(roomId).emit("room:state", publicRoom(room));
          }
        }).catch(() => {});
    }
    room.players.set(me.id, hostPlayer);
    // ✅ 팀전: 호스트 자동 팀 배정
    if (room.teamMode) _autoAssignTeam(room, me.id);
    socket.join(roomId);
    userRoomMap.set(me.id, roomId);

    console.log(`[방 생성] roomId=${roomId} inviteCode=${inviteCode} 호스트=${me.id}(${hostNick}) 모드=${room.mode} contentId=${room.contentId} teamMode=${room.teamMode}`);
    io.to(roomId).emit("room:state", publicRoom(room));
    cb?.({ ok: true, roomId, inviteCode });
  });

  safeOn(socket, "room:join", (payload, cb) => {
    let roomId = payload?.roomId;
    // 초대코드(6~7자리 숫자) 또는 UUID가 아닌 입력 → inviteCodeMap에서 변환
    if (roomId && !rooms.has(roomId)) {
      // 숫자코드면 그대로, 영문이면 대문자로 시도 (레거시 호환)
      const resolved = inviteCodeMap.get(roomId) || inviteCodeMap.get(roomId.toUpperCase());
      if (resolved) roomId = resolved;
    }
    const room = rooms.get(roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });

    // 강퇴된 유저 재입장 차단
    if (room.banned && room.banned.has(me.id)) {
      return cb?.({ ok: false, error: "BANNED_FROM_ROOM" });
    }

    // 빈 방 삭제 타이머 취소 (재입장)
    if (room.emptyRoomTimer) {
      clearTimeout(room.emptyRoomTimer);
      room.emptyRoomTimer = null;
    }

    // 닉네임: 재접속이면 기존 이름 유지, 신규 입장이면 pickNick
    const existing = room.players.get(me.id);
    if (existing) {
      // 재접속 — 기존 이름 유지 (클라이언트가 새 이름을 명시했으면 갱신)
      const newNick = payload?.nickname || payload?.name;
      if (newNick && newNick.trim()) existing.name = newNick.trim().slice(0, 20);
    } else {
      // ── 최대 인원 초과 시 입장 거절 (room.maxPlayers, 미설정 시 fallback) ──
      const _cap = room.maxPlayers || MAX_PLAYERS;
      if (room.players.size >= _cap) {
        return cb?.({ ok: false, error: "ROOM_FULL" });
      }
      // 신규 입장
      const newPlayer = { name: pickNick(socket, payload), isGuest: !!me.isGuest, joinedAt: Date.now(), avatar_url: null, team: null };
      // 프로필 아바타 조회 (비차단)
      if (me.id && !me.isGuest) {
        supabaseAdmin.from("profiles").select("avatar_url").eq("id", me.id).single()
          .then(({ data }) => {
            if (data?.avatar_url) {
              newPlayer.avatar_url = data.avatar_url;
              io.to(roomId).emit("room:state", publicRoom(room));
            }
          }).catch(() => {});
      }
      room.players.set(me.id, newPlayer);
      // ✅ 팀전: 끊겼다 돌아온 사람은 원래 팀으로 복귀
      if (room.teamMode && room.leftTeams?.has(me.id)) { newPlayer.team = room.leftTeams.get(me.id); room.leftTeams.delete(me.id); }
      // ✅ 팀전: 게임 시작 전에만 자동 배정 (진행 중 합류는 팀 없음)
      if (room.teamMode && !room.quiz) _autoAssignTeam(room, me.id);
    }
    socket.join(roomId);
    userRoomMap.set(me.id, roomId);

    // 퀴즈 진행 중이면 점수 초기화
    if (room.quiz && room.quiz.scores[me.id] === undefined) {
      room.quiz.scores[me.id] = 0;
    }

    io.to(roomId).emit("room:state", publicRoom(room));

    // ✅ 게임 진행 중인 방에 입장한 소켓에 현재 스냅샷 즉시 전송
    //    (grace 만료 후 재접속 / 게스트 새 탭 재입장 등으로
    //     connection 핸들러의 room:sync를 못 받은 케이스 복원)
    //    connection 단계의 room:sync 경로는 그대로 유지 — 본 emit은 보조 복원 경로
    const _gameInProgress =
         (room.mode === "quiz"     && room.quiz?.phase     && room.quiz.phase !== "lobby")
      || (room.mode === "worldcup" && room.phase           && room.phase !== "lobby")
      || (room.mode === "tier"     && room.tier?.tierPhase && room.tier.tierPhase !== "lobby");
    if (_gameInProgress) {
      socket.emit("room:sync", buildSyncPayload(room, me.id));
    }

    cb?.({ ok: true, roomId, inviteCode: room.inviteCode || null, mode: room.mode || "worldcup", contentId: room.contentId || null }); // contentId: 코드로 들어온 사람(공개방 탭 등)이 예전 콘텐츠 번호를 쓰지 않게
  });

  // 방 나가기 (나가기 버튼 · 새 방 만들 때 이전 방 정리 공용)
  function _leaveRoomById(roomId) {
    const room = rooms.get(roomId);
    if (room) {
      const disc = room.disconnected?.get(me.id);
      if (disc) { clearTimeout(disc.timeoutId); room.disconnected.delete(me.id); }

      const wasHost = room.hostUserId === me.id;

      room.players.delete(me.id);
      room.committed.delete(me.id);
      if (room.quiz) {
        room.quiz.answers.delete(me.id);
        room.quiz.readyPlayers.delete(me.id);
        room.quiz.skipVotes.delete(me.id);
      }
      if (room.tier) {
        room.tier.votes.delete(me.id);
        if (room.tier.currentReview) {
          room.tier.currentReview.approvals.delete(me.id);
          room.tier.currentReview.rejections.delete(me.id);
        }
      }
      userRoomMap.delete(me.id);

      // 호스트 퇴장 정책
      if (wasHost) {
        const deleted = handleHostLeave(room);
        if (!deleted) {
          io.to(roomId).emit("room:state", publicRoom(room));
        }
      } else {
        io.to(roomId).emit("room:state", publicRoom(room));
        maybeCleanupRoom(roomId, "EMPTY");
      }
    }
    socket.leave(roomId);
  }
  safeOn(socket, "room:leave", (payload, cb) => {
    _leaveRoomById(payload?.roomId);
    cb?.({ ok: true });
  });

  safeOn(socket, "room:ping", () => {});

  // =========================
  // ✅ 호스트가 최대 인원 변경 (lobby에서만, 모든 모드 공통)
  // =========================
  safeOn(socket, "room:setMaxPlayers", (payload, cb) => {
    const roomId = payload?.roomId;
    const room = rooms.get(roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    // 게임 진행 중이면 변경 불가
    const _gameInProgress =
         (room.mode === "quiz"     && room.quiz?.phase     && room.quiz.phase !== "lobby")
      || (room.mode === "worldcup" && room.phase           && room.phase !== "lobby")
      || (room.mode === "tier"     && room.tier?.tierPhase && room.tier.tierPhase !== "lobby");
    if (_gameInProgress) return cb?.({ ok: false, error: "GAME_IN_PROGRESS" });

    const requested = Number(payload?.maxPlayers);
    if (!ALLOWED_MAX_PLAYERS.includes(requested)) {
      return cb?.({ ok: false, error: "INVALID_VALUE" });
    }
    // 현재 인원보다 적게는 못 줄임
    if (requested < room.players.size) {
      return cb?.({ ok: false, error: "BELOW_CURRENT_PLAYERS", current: room.players.size });
    }

    room.maxPlayers = requested;
    io.to(roomId).emit("room:state", publicRoom(room));
    cb?.({ ok: true, maxPlayers: requested });
  });

  // =========================
  // 호스트 강퇴 기능
  // =========================
  safeOn(socket, "room:kick", (payload, cb) => {
    const roomId = payload?.roomId;
    const targetUserId = payload?.targetUserId;
    const room = rooms.get(roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
    if (targetUserId === me.id) return cb?.({ ok: false, error: "CANNOT_KICK_SELF" });
    if (!room.players.has(targetUserId)) return cb?.({ ok: false, error: "PLAYER_NOT_FOUND" });

    // banned Set에 추가 (재입장 차단)
    if (!room.banned) room.banned = new Set();
    room.banned.add(targetUserId);

    // 플레이어 제거
    room.players.delete(targetUserId);
    room.committed.delete(targetUserId);
    if (room.quiz) {
      room.quiz.answers.delete(targetUserId);
      room.quiz.readyPlayers.delete(targetUserId);
      room.quiz.skipVotes.delete(targetUserId);
    }
    if (room.tier) {
      room.tier.votes.delete(targetUserId);
      if (room.tier.currentReview) {
        room.tier.currentReview.approvals.delete(targetUserId);
        room.tier.currentReview.rejections.delete(targetUserId);
      }
    }
    const disc = room.disconnected?.get(targetUserId);
    if (disc) { clearTimeout(disc.timeoutId); room.disconnected.delete(targetUserId); }
    userRoomMap.delete(targetUserId);

    // 강퇴 대상에게 알림
    io.to(roomId).emit("room:kicked", { targetUserId });

    // 방 상태 업데이트
    io.to(roomId).emit("room:state", publicRoom(room));

    console.log(`[강퇴] roomId=${roomId} host=${me.id} kicked=${targetUserId}`);
    cb?.({ ok: true });

    // 전원 제출/committed 체크 (강퇴 후 자동 진행)
    // 월드컵: 남은 전원 committed → 자동 reveal (tier는 별도 처리)
    // (revoting = 동률 재투표 단계도 포함 — 타이머 OFF + 미투표자 이탈 시 정지 방지)
    if (room.mode === "worldcup" && (room.phase === "playing" || room.phase === "revoting") && room.players.size > 0
        && room.committed.size === room.players.size) {
      doReveal(room);
    }
    // 멀티 티어: 남은 전원 committed → 자동 집계
    if (room.mode === "tier" && room.tier
        && (room.tier.tierPhase === "collecting_votes" || room.tier.tierPhase === "resolving_tie")
        && room.players.size > 0 && room.committed.size === room.players.size) {
      doTierVoteResult(room);
    }
    if (room.mode === "tier" && room.tier
        && room.tier.tierPhase === "review_voting"
        && room.players.size > 0 && room.committed.size === room.players.size) {
      resolveReviewVote(room);
    }
    if (room.mode === "quiz" && room.quiz?.phase === "answering" && room.players.size > 0) {
      const allSubmitted = Array.from(room.players.keys()).every(uid => room.quiz.answers.has(uid));
      if (allSubmitted) {
        doQuizReveal(room);
      } else if (room.quiz.skipVotes.size >= room.players.size && !room.quiz.speedSolver) {
        // 강퇴로 인해 남은 전원이 건너뛰기 상태 → 정답 공개
        for (const [uid] of room.players.entries()) {
          if (!room.quiz.answers.has(uid)) {
            room.quiz.answers.set(uid, { submitted: true, answer: null, isCorrect: false });
          }
        }
        doQuizReveal(room);
      }
    }

    // 퀴즈: show 단계 유튜브 — 전원 ready면 진행 (강퇴 후 자동 진행)
    if (room.mode === "quiz" && room.quiz?.phase === "show" && room.players.size > 0) {
      if (room.quiz.readyPlayers.size >= room.players.size) {
        startQuizAnswering(room);
      }
    }

    maybeCleanupRoom(roomId, "EMPTY");
  });

  // =========================
  // 이모지 리액션 (멀티 공통)
  // =========================
  safeOn(socket, "react:send", (payload, cb) => {
    const roomId = userRoomMap.get(me.id);
    if (!roomId) return cb?.({ ok: false });
    const room = rooms.get(roomId);
    if (!room) return cb?.({ ok: false });
    const ALLOWED = ["😂","🔥","😱","💀","❤️","👏"];
    const emoji = payload?.emoji;
    if (!ALLOWED.includes(emoji)) return cb?.({ ok: false });
    // Rate limit: 1 per second per user
    const now = Date.now();
    if (!room._reactLastMap) room._reactLastMap = new Map();
    const last = room._reactLastMap.get(me.id) || 0;
    if (now - last < 1000) return cb?.({ ok: false, error: "COOLDOWN" });
    room._reactLastMap.set(me.id, now);
    const playerName = room.players.get(me.id)?.name || "?";
    socket.to(roomId).emit("react:broadcast", { emoji, name: playerName, userId: me.id });
    cb?.({ ok: true });
  });

  // =========================
  // 짧은 채팅 (멀티 공통)
  // =========================
  safeOn(socket, "room:chat", (payload, cb) => {
    const roomId = userRoomMap.get(me.id);
    if (!roomId) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
    const room = rooms.get(roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    const raw = typeof payload?.text === "string" ? payload.text : "";
    // 줄바꿈 → 공백, 양 끝 trim, 최대 120자
    const text = raw.replace(/[\r\n]+/g, " ").trim().slice(0, 120);
    if (!text) return cb?.({ ok: false, error: "EMPTY" });
    // Rate limit: 1초당 1회
    const now = Date.now();
    if (!room._chatLastMap) room._chatLastMap = new Map();
    const last = room._chatLastMap.get(me.id) || 0;
    if (now - last < 1000) return cb?.({ ok: false, error: "COOLDOWN" });
    room._chatLastMap.set(me.id, now);
    const playerName = room.players.get(me.id)?.name || "?";
    io.to(roomId).emit("room:chat-msg", {
      userId: me.id,
      name: playerName,
      text,
      ts: now,
    });
    cb?.({ ok: true });
  });

  // =========================
  // 월드컵 이벤트 (기존 그대로)
  // =========================

  safeOn(socket, "game:start", async (payload, cb) => {
    // 시작 버튼을 빠르게 두 번 눌러도 한 번만 시작 (콘텐츠 불러오는 동안 잠금)
    const _startRoom = rooms.get(payload?.roomId);
    if (_startRoom?._starting) return cb?.({ ok: false, error: "STARTING" });
    if (_startRoom) _startRoom._starting = true;
    try {
      const room = rooms.get(payload?.roomId);
      if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
      // 이미 진행 중인 게임은 다시 시작하지 않음 (시작 버튼 연타로 게임이 처음부터 다시 시작되던 문제) — 끝난 뒤 다시 하기는 그대로 허용
      const _inProgress =
           (room.mode === "tier" && room.tier && !["lobby", "completed"].includes(room.tier.tierPhase || "lobby"))
        || (room.mode === "quiz" && room.quiz && !["lobby", "finished"].includes(room.quiz.phase || "lobby"))
        || ((room.mode === "worldcup" || room.mode === "balance") && ["playing", "revealed", "revoting"].includes(room.phase));
      if (_inProgress) return cb?.({ ok: false, error: "GAME_IN_PROGRESS" });

      const contentId = room.contentId;
      if (!contentId) return cb?.({ ok: false, error: "NO_CONTENT_ID" });

      console.log(`[game:start] received — roomId=${room.id} host=${me.id} mode=${room.mode} contentId=${contentId}`);

      // ── 멀티 티어 모드 → 별도 함수로 위임 (early return) ──
      if (room.mode === "tier") {
        return await handleTierGameStart(room, payload, me, socket, cb);
      }

      // ── 퀴즈 모드 → 퀴즈 시작 로직 ──
      if (room.mode === "quiz") {
        // ✅ 팀전 밸런스 게이트: 참가자 2명 이하면 팀전 강제 해제
        if (room.teamMode && room.players.size < 3) {
          console.log(`[game:start] teamMode off — only ${room.players.size} players`);
          room.teamMode = false;
          for (const p of room.players.values()) p.team = null;
        }
        // ✅ 팀전 편성 검증: 양쪽 최소 1명 필요
        if (room.teamMode) {
          const counts = _getTeamCounts(room);
          if (counts.blue < 1 || counts.red < 1) {
            return cb?.({ ok: false, error: "TEAM_UNBALANCED" });
          }
        }

        clearRoomTimers(room);

        const loaded = await loadQuizQuestions(contentId, me.id, me.isAdmin);
        if (loaded.error) {
          console.log(`[game:start] quiz load FAILED: ${loaded.error}`);
          return cb?.({ ok: false, error: loaded.error });
        }

        room.content = loaded.content;
        room.contentId = contentId;
        // ✅ 타이머: 호스트가 room:create에서 설정한 값 유지 (월드컵과 동일 — DB 값으로 덮어쓰지 않음)

        // ✅ Fisher-Yates 셔플: 항상 문제 순서를 랜덤화
        let quizQuestions = loaded.questions.slice();
        for (let i = quizQuestions.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [quizQuestions[i], quizQuestions[j]] = [quizQuestions[j], quizQuestions[i]];
        }
        // 문제 수 제한: questionCount > 0이면 앞에서 N개만 선택
        if (room.questionCount > 0 && room.questionCount < quizQuestions.length) {
          console.log(`[game:start] quiz question limit: ${room.questionCount}/${quizQuestions.length}`);
          quizQuestions = quizQuestions.slice(0, room.questionCount);
        }
        console.log(`[game:start] quiz shuffled order: [${quizQuestions.slice(0, 5).map(q => q.id?.slice(0, 6)).join(",")}${quizQuestions.length > 5 ? ",…" : ""}]`);
        initQuizState(room, quizQuestions);

        console.log(`[game:start] quiz started — questions=${quizQuestions.length} → quiz:question broadcast`);
        advanceQuizQuestion(room);
        return cb?.({ ok: true, totalQuestions: quizQuestions.length });
      }

      // ── 밸런스 모드 (월드컵 후보 테이블 재사용, 고정 쌍 순서) ──
      if (room.mode === "balance") {
        if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
        const bLoaded = await loadCandidates(contentId, me.id, me.isAdmin);
        if (bLoaded.error) return cb?.({ ok: false, error: bLoaded.error });
        if (!bLoaded.candidates || bLoaded.candidates.length < 2) return cb?.({ ok: false, error: "NOT_ENOUGH_CANDIDATES" });
        room.content = bLoaded.content;
        initBalanceBracket(room, bLoaded.candidates, room.balanceCount || 0);
        room.roundIndex = 1;
        room.phase = "playing";
        room.committed.clear();
        for (const p of room.players.values()) delete p.choice;
        for (const userId of room.players.keys()) room.scores[userId] = 0;
        nextMatch(room);
        io.to(room.id).emit("worldcup:round", {
          roomId: room.id, roundIndex: room.roundIndex, totalMatches: room.totalMatches,
          match: room.currentMatch, timer: { enabled: room.timerEnabled, sec: room.timerSec }, isBalance: true,
        });
        io.to(room.id).emit("room:state", publicRoom(room));
        startRoundTimer(room);
        console.log(`[game:start] balance started — pairs=${room.totalMatches}`);
        return cb?.({ ok: true });
      }

      // ── 월드컵 모드 ──
      if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }

      const loaded = await loadCandidates(contentId, me.id, me.isAdmin);
      if (loaded.error) {
        console.log(`[game:start] worldcup load FAILED: ${loaded.error}`);
        return cb?.({ ok: false, error: loaded.error });
      }

      // ✅ 강수/선발방식에 따른 후보 선발
      const selectedCandidates = await selectCandidatesForRoom(
        loaded.candidates,
        contentId,
        room.wcRound || 0,
        room.wcPick || "random"
      );
      console.log(`[game:start] 선발된 후보: ${selectedCandidates.length}명 (round=${room.wcRound}, pick=${room.wcPick})`);

      room.content = loaded.content;
      initBracket(room, selectedCandidates);

      room.roundIndex = 1;
      room.phase = "playing";
      room.committed.clear();
      for (const p of room.players.values()) delete p.choice;
      for (const userId of room.players.keys()) room.scores[userId] = 0;

      nextMatch(room);

      const timerInfo = { enabled: room.timerEnabled, sec: room.timerSec };
      // ✅ worldcup:round로 통일 (프론트가 이 이벤트를 핸들링함)
      console.log(`[game:start] EMIT worldcup:round match=`, JSON.stringify(room.currentMatch).slice(0, 300));
      io.to(room.id).emit("worldcup:round", {
        roomId: room.id,
        roundIndex: room.roundIndex,
        totalMatches: room.totalMatches,
        ...wcRoundInfo(room),
        match: room.currentMatch,
        timer: timerInfo
      });
      io.to(room.id).emit("room:state", publicRoom(room));

      console.log(`[game:start] worldcup started — candidates=${loaded.candidates.length} → worldcup:round broadcast`);
      startRoundTimer(room);
      cb?.({ ok: true });
    } catch (err) {
      console.error("[game:start] error:", err);
      cb?.({ ok: false, error: "INTERNAL_ERROR" });
    } finally {
      if (_startRoom) _startRoom._starting = false;
    }
  });

  safeOn(socket, "worldcup:commit", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    // playing 또는 revoting 상태에서만 투표 가능
    if (room.phase !== "playing" && room.phase !== "revoting") return cb?.({ ok: false, error: "NOT_PLAYING" });

    const choice = payload?.choice;
    if (choice !== "A" && choice !== "B") return cb?.({ ok: false, error: "BAD_CHOICE" });

    const p = room.players.get(me.id);
    if (!p) return cb?.({ ok: false, error: "NOT_IN_ROOM" });
    p.choice = choice;

    room.committed.add(me.id);

    io.to(room.id).emit("room:state", publicRoom(room));
    cb?.({ ok: true });

    if (room.committed.size === room.players.size) {
      doReveal(room);
    }
  });

  safeOn(socket, "worldcup:next", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
    if (room.phase !== "revealed") return cb?.({ ok: false, error: "NOT_REVEALED" });

    // 밸런스: 탈락 없이 다음 쌍 / 끝나면 종료
    if (room.isBalance) {
      const finished = room.matchIndex * 2 >= room.bracket.length;
      if (finished) { _balanceFinish(room); return cb?.({ ok: true, finished: true }); }
      _balanceNext(room);
      return cb?.({ ok: true, finished: false });
    }

    if (room.champion) {
      room.phase = "finished";
      const scores = buildScores(room);
      // ✅ worldcup:finished (프론트가 이 이벤트를 핸들링함)
      const _champMedia = room.champion ? {
        type: room.champion.mediaType || "image",
        url: room.champion.mediaUrl || "",
        startSec: room.champion.startSec || 0
      } : null;
      console.log("[worldcup:finished] champion=", room.champion?.name, "championMedia=", JSON.stringify(_champMedia));
      io.to(room.id).emit("worldcup:finished", {
        roomId: room.id,
        champion: room.champion?.name || room.champion,
        championMedia: _champMedia,
        scores,
        picksHistory: room.picksHistory
      });

      // 판 기록 DB 저장 (fire-and-forget)
      recordWorldcupRun(room, room.champion).catch(() => {});

      // play_count +1 (멀티 월드컵 완주, 호스트 기준 1회, fire-and-forget)
      if (!room.alreadyCounted && room.contentId && room.hostUserId) {
        room.alreadyCounted = true;
        recordPlayOnce({ contentId: room.contentId, userId: room.hostUserId, mode: "multi", gameType: "worldcup" }).catch(() => {});
      }

      cb?.({ ok: true, finished: true });
      return;
    }

    room.committed.clear();
    for (const p of room.players.values()) delete p.choice;
    room.roundIndex++;
    room.phase = "playing";
    nextMatch(room);

    const timerInfo = { enabled: room.timerEnabled, sec: room.timerSec };
    console.log(`[worldcup:next] EMIT worldcup:round match=`, JSON.stringify(room.currentMatch).slice(0, 300));
    io.to(room.id).emit("worldcup:round", {
      roomId: room.id,
      roundIndex: room.roundIndex,
      totalMatches: room.totalMatches,
      ...wcRoundInfo(room),
      match: room.currentMatch,
      timer: timerInfo
    });
    io.to(room.id).emit("room:state", publicRoom(room));

    startRoundTimer(room);
    cb?.({ ok: true, finished: false });
  });

  // =========================
  // 퀴즈 이벤트 (NEW)
  // =========================

  // ── quiz:start (호스트) ──
  safeOn(socket, "quiz:start", async (payload, cb) => {
    try {
      const room = rooms.get(payload?.roomId);
      if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
      if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
      if (room.mode !== "quiz") return cb?.({ ok: false, error: "NOT_QUIZ_ROOM" });

      clearRoomTimers(room);

      const quizId = payload?.quizId || room.contentId;
      if (!quizId) return cb?.({ ok: false, error: "NO_QUIZ_ID" });

      const loaded = await loadQuizQuestions(quizId, me.id, me.isAdmin);
      if (loaded.error) return cb?.({ ok: false, error: loaded.error });

      // ✅ 타이머: 호스트가 room:create에서 설정한 값 유지 (payload 오버라이드만 허용)
      if (payload?.timerEnabled !== undefined) {
        room.timerEnabled = !!payload.timerEnabled;
      }
      if (payload?.timerSec) room.timerSec = Math.min(180, Math.max(10, Number(payload.timerSec)));

      room.content = loaded.content;
      room.contentId = quizId;

      // ✅ Fisher-Yates 셔플: 항상 문제 순서를 랜덤화
      let quizQs = loaded.questions.slice();
      for (let i = quizQs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [quizQs[i], quizQs[j]] = [quizQs[j], quizQs[i]];
      }
      // 문제 수 제한: questionCount > 0이면 앞에서 N개만 선택
      if (room.questionCount > 0 && room.questionCount < quizQs.length) {
        console.log(`[quiz:start] question limit: ${room.questionCount}/${quizQs.length}`);
        quizQs = quizQs.slice(0, room.questionCount);
      }
      console.log(`[quiz:start] quiz shuffled order: [${quizQs.slice(0, 5).map(q => q.id?.slice(0, 6)).join(",")}${quizQs.length > 5 ? ",…" : ""}]`);
      // 🔥 조회수 대결: 판마다 왼쪽/오른쪽을 무작위로 (정답 위치 외우기 방지 — 짝·문제별 정답률은 그대로)
      quizQs = quizQs.map(swapViewsBattleSides);
      initQuizState(room, quizQs);

      console.log(`퀴즈 시작: 방=${room.id}, 문제=${quizQs.length}개`);

      advanceQuizQuestion(room);
      cb?.({ ok: true, totalQuestions: quizQs.length });
    } catch (err) {
      console.error("quiz:start 에러:", err);
      cb?.({ ok: false, error: "INTERNAL_ERROR" });
    }
  });

  // ── quiz:ready (각 유저 — 유튜브 재생 준비 완료) ──
  safeOn(socket, "quiz:ready", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (!room.quiz || room.quiz.phase !== "show") return cb?.({ ok: false, error: "NOT_SHOW_PHASE" });

    room.quiz.readyPlayers.add(me.id);
    io.to(room.id).emit("room:state", publicRoom(room));

    // 전체 상태 알림
    io.to(room.id).emit("quiz:status", {
      type: "ready",
      readyCount: room.quiz.readyPlayers.size,
      totalPlayers: room.players.size,
      allReady: room.quiz.readyPlayers.size >= room.players.size,
    });

    cb?.({ ok: true });

    // 전원 준비 → answering 전환
    if (room.quiz.readyPlayers.size >= room.players.size) {
      startQuizAnswering(room);
    }
  });

  // ── quiz:set-team (팀 변경, 게임 시작 전까지만) ──
  //   본인 팀 변경: 누구나 가능 (자기 색깔은 자유롭게)
  //   타인 팀 변경: 호스트만 가능
  safeOn(socket, "quiz:set-team", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (room.mode !== "quiz") return cb?.({ ok: false, error: "NOT_QUIZ_ROOM" });
    if (!room.teamMode) return cb?.({ ok: false, error: "NOT_TEAM_MODE" });
    if (room.quiz) return cb?.({ ok: false, error: "ALREADY_STARTED" });

    const targetId = payload?.playerId;
    const team = payload?.team;
    if (!targetId) return cb?.({ ok: false, error: "MISSING_PLAYER_ID" });
    if (team !== "blue" && team !== "red") return cb?.({ ok: false, error: "INVALID_TEAM" });

    // 본인이 아니면 호스트만 허용
    const isSelf = targetId === me.id;
    if (!isSelf && room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const target = room.players.get(targetId);
    if (!target) return cb?.({ ok: false, error: "PLAYER_NOT_FOUND" });

    if (target.team === team) return cb?.({ ok: true, unchanged: true });
    target.team = team;

    io.to(room.id).emit("room:state", publicRoom(room));
    console.log(`[quiz:set-team] roomId=${room.id} ${targetId} → ${team} (by ${me.id}${isSelf ? ", self" : ", host"})`);
    cb?.({ ok: true });
  });

  // ── quiz:submit (답변 제출) ──
  safeOn(socket, "quiz:submit", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (!room.quiz || room.quiz.phase !== "answering") return cb?.({ ok: false, error: "NOT_ANSWERING" });

    const p = room.players.get(me.id);
    if (!p) return cb?.({ ok: false, error: "NOT_IN_ROOM" });

    // ── 스피드 모드 분기 ──
    if (room.quizMode === "speed") {
      const q = room.quiz;
      const question = q.questions[q.questionIndex];

      // 이미 누가 풀었으면 거부
      if (q.speedSolver) return cb?.({ ok: false, error: "ALREADY_SOLVED" });

      // 이미 정답 맞힌 본인이면 거부 (안전장치)
      if (q.answers.has(me.id)) return cb?.({ ok: false, error: "ALREADY_SUBMITTED" });

      // 쿨다운 체크 (오답 후 2초)
      const attempt = q.speedAttempts.get(me.id);
      const COOLDOWN_MS = 2000;
      if (attempt?.lastWrongAt) {
        const elapsed = Date.now() - attempt.lastWrongAt;
        if (elapsed < COOLDOWN_MS) {
          return cb?.({ ok: false, error: "COOLDOWN", remainMs: COOLDOWN_MS - elapsed });
        }
      }

      const userAnswer = payload?.answer ?? null;
      const isCorrect = checkAnswer(question, userAnswer);

      if (isCorrect) {
        // ✅ 선착 정답자!
        q.speedSolver = { userId: me.id, name: p.name };
        q.skipVotes.clear(); // 건너뛰기 무효화
        q.answers.set(me.id, { submitted: true, answer: userAnswer, isCorrect: true });
        q.scores[me.id] = (q.scores[me.id] || 0) + 1;

        // 전원에게 선착 정답자 알림
        io.to(room.id).emit("quiz:speed-solved", {
          solverId: me.id,
          solverName: p.name,
        });

        cb?.({ ok: true, correct: true });

        // 1.5초 후 reveal (정답자 표시 시간)
        if (room.quizTimer) { clearTimeout(room.quizTimer); room.quizTimer = null; }
        room.quizTimer = setTimeout(() => {
          room.quizTimer = null;
          // 미정답자 → 오답 처리
          for (const [userId] of room.players.entries()) {
            if (!q.answers.has(userId)) {
              q.answers.set(userId, { submitted: true, answer: null, isCorrect: false });
            }
          }
          doQuizReveal(room);
        }, 1500);
      } else {
        // ❌ 오답 → 쿨다운 설정, 재시도 허용
        q.speedAttempts.set(me.id, {
          lastWrongAt: Date.now(),
          wrongCount: (attempt?.wrongCount || 0) + 1,
        });
        cb?.({ ok: true, correct: false, cooldownMs: COOLDOWN_MS });
      }
      return;
    }

    // ── 일반 모드 (기존 로직) ──
    // 이미 제출했으면 거부
    if (room.quiz.answers.has(me.id)) return cb?.({ ok: false, error: "ALREADY_SUBMITTED" });

    room.quiz.answers.set(me.id, {
      submitted: true,
      answer: payload?.answer ?? null,
      isCorrect: false, // reveal 시 판정
    });

    io.to(room.id).emit("room:state", publicRoom(room));

    // 제출 상태 알림
    io.to(room.id).emit("quiz:status", {
      type: "submit",
      submittedCount: room.quiz.answers.size,
      totalPlayers: room.players.size,
    });

    cb?.({ ok: true });

    // 전원 제출 → 자동 reveal
    if (room.quiz.answers.size >= room.players.size) {
      doQuizReveal(room);
    }
  });

  // ── quiz:skip (전원 건너뛰기 → 정답 공개) ──
  safeOn(socket, "quiz:skip", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (!room.quiz) return cb?.({ ok: false, error: "NOT_QUIZ" });
    if (room.quiz.phase !== "answering") return cb?.({ ok: false, error: "NOT_ANSWERING" });
    // 이미 정답 나온 상태면 무시
    if (room.quiz.speedSolver) return cb?.({ ok: false, error: "ALREADY_SOLVED" });

    const q = room.quiz;
    q.skipVotes.add(me.id);
    console.log(`[quiz:skip] room=${room.id} user=${me.id} skipVotes=${q.skipVotes.size}/${room.players.size}`);

    // 현재 active player 수 계산 (이미 제출한 사람 포함한 전체 플레이어)
    const totalActive = room.players.size;
    const skipCount = q.skipVotes.size;

    // 전원에게 skip 현황 브로드캐스트
    io.to(room.id).emit("quiz:skip-status", {
      skipCount,
      totalActive,
      allSkipped: skipCount >= totalActive,
      skippedUserIds: Array.from(q.skipVotes),
    });

    cb?.({ ok: true, skipCount, totalActive });

    // 전원 건너뛰기 → 미제출자를 오답 처리 후 정답 공개
    if (skipCount >= totalActive) {
      for (const [userId] of room.players.entries()) {
        if (!q.answers.has(userId)) {
          q.answers.set(userId, { submitted: true, answer: null, isCorrect: false });
        }
      }
      doQuizReveal(room);
    }
  });

  // ── quiz:next (호스트: reveal→scoreboard→next/finished) ──
  safeOn(socket, "quiz:next", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room) return cb?.({ ok: false, error: "ROOM_NOT_FOUND" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
    if (!room.quiz) return cb?.({ ok: false, error: "NOT_QUIZ" });

    const q = room.quiz;

    // reveal → scoreboard
    if (q.phase === "reveal") {
      q.phase = "scoreboard";
      const scores = buildQuizScores(room);
      q.lastScoreboard = scores;
      io.to(room.id).emit("quiz:scoreboard", {
        scores,
        questionIndex: q.questionIndex,
        totalQuestions: q.questions.length,
        isLastQuestion: q.questionIndex >= q.questions.length - 1,
        teamMode: !!room.teamMode,
        teamScores: room.teamMode ? _buildTeamScores(room) : null,
      });
      io.to(room.id).emit("room:state", publicRoom(room));
      cb?.({ ok: true });
      return;
    }

    // scoreboard → 다음 문제 또는 종료
    if (q.phase === "scoreboard") {
      if (q.questionIndex >= q.questions.length - 1) {
        q.phase = "finished";
        const scores = buildQuizScores(room);
        io.to(room.id).emit("quiz:finished", {
          scores,
          totalQuestions: q.questions.length,
          teamMode: !!room.teamMode,
          teamScores: room.teamMode ? _buildTeamScores(room) : null,
        });
        io.to(room.id).emit("room:state", publicRoom(room));

        // 퀴즈 play_count: quiz_attempts INSERT 트리거가 처리 → recordPlayOnce 불필요
        // (각 참가자가 /quiz/finish 호출 시 quiz_attempts INSERT → 트리거 +1)

        cb?.({ ok: true, finished: true });
        return;
      }

      q.questionIndex++;
      advanceQuizQuestion(room);
      cb?.({ ok: true, finished: false });
      return;
    }

    cb?.({ ok: false, error: "INVALID_PHASE" });
  });

  // ── quiz:playClicked (각자 재생 버튼 클릭 기록 — 선택) ──
  safeOn(socket, "quiz:playClicked", (payload) => {
    // 분석/로그용 — 별도 로직 없음
    const room = rooms.get(payload?.roomId);
    if (room) {
      console.log(`유튜브 재생 클릭: 방=${room.id}, 유저=${me.id}`);
    }
  });

  // =============================================================
  // 멀티 티어 소켓 이벤트
  // =============================================================

  /** tier:vote — 플레이어 슬롯 선택 제출 */
  // 게스트 방장 멀티 티어 발행 (회원은 POST /tier-multi/publish)
  safeOn(socket, "tier:guest-publish", async (payload, cb) => {
    try {
      if (!me.isGuest) return cb?.({ ok: false, error: "USE_MEMBER_PUBLISH" });
      const hs = socket.handshake;
      if (isIpBannedFor("write", hs.headers, hs.address)) return cb?.({ ok: false, error: "IP_BANNED" });
      const resultId = String(payload?.resultId || "");
      const info = _tierGuestHosts.get(resultId);
      if (!info || Date.now() - info.at > TG_HOST_TTL_MS) return cb?.({ ok: false, error: "RESULT_NOT_FOUND" });
      if (info.hostId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });
      if (info.busy) return cb?.({ ok: false, error: "IN_PROGRESS" });
      info.busy = true;
      try {
        const { data: result } = await supabaseAdmin.from("tier_multi_results").select("*").eq("id", resultId).maybeSingle();
        if (!result) return cb?.({ ok: false, error: "RESULT_NOT_FOUND" });
        if (result.published_at) return cb?.({ ok: false, error: "ALREADY_PUBLISHED" });
        const board = result.board;
        if (!board?.tierMeta || !board?.tiers) return cb?.({ ok: false, error: "INVALID_BOARD" });
        const tiers = board.tierMeta.map((m, i) => ({ id: m.id, name: m.name, image_url: m.image_url || "", color: MULTI_TIER_DEFAULT_COLORS[i % MULTI_TIER_DEFAULT_COLORS.length] }));
        const placements = {};
        for (const m of board.tierMeta) placements[m.id] = board.tiers[m.id] || [];
        const r = await _guestTierPublish({
          ip: primaryIp(hs.headers, hs.address),
          guestName: payload?.guestName || String(info.hostName || "").trim().slice(0, 12) || "게스트", // 방 닉네임은 14자까지라 12자로 자름
          templateId: result.template_id, tiers, placements, pool: [],
        });
        if (!r.ok) return cb?.(r);
        await supabaseAdmin.from("tier_multi_results").update({ published_at: new Date().toISOString() }).eq("id", resultId);
        supabaseAdmin.rpc("increment_tier_play_count", { p_template_id: result.template_id }).then(({ error }) => {
          if (error) console.error("[tier:guest-publish] play_count error:", error.message);
        });
        _tierGuestHosts.delete(resultId);
        return cb?.({ ok: true, instanceId: r.instanceId });
      } finally { info.busy = false; }
    } catch (err) {
      console.error("[tier:guest-publish] error:", err);
      return cb?.({ ok: false, error: "INTERNAL_ERROR" });
    }
  });

  safeOn(socket, "tier:vote", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (!room.players.has(me.id)) return cb?.({ ok: false, error: "NOT_IN_ROOM" });

    const t = room.tier;
    if (t.tierPhase !== "collecting_votes" && t.tierPhase !== "resolving_tie") {
      return cb?.({ ok: false, error: "WRONG_PHASE" });
    }

    const tierId = payload?.tierId;
    const afterCardId = payload?.afterCardId === undefined ? null : payload.afterCardId;

    // 재투표 중이면 tiedOptions 검증
    if (t.tierPhase === "resolving_tie") {
      const valid = t.tiedOptions.some(
        opt => opt.tierId === tierId && (opt.afterCardId ?? null) === (afterCardId ?? null)
      );
      if (!valid) return cb?.({ ok: false, error: "NOT_IN_TIED_OPTIONS" });
    }

    // afterCardId 검증
    const err = validateTierVote(room, tierId, afterCardId);
    if (err) return cb?.({ ok: false, error: err });

    // 투표 저장 (변심 허용: 덮어쓰기)
    t.votes.set(me.id, { tierId, afterCardId });
    room.committed.add(me.id);

    // broadcast 투표 현황
    io.to(room.id).emit("tier:vote-status", {
      roomId: room.id,
      submitted: room.committed.size,
      total: room.players.size,
    });
    io.to(room.id).emit("room:state", publicRoom(room));

    cb?.({ ok: true });

    // 전원 제출 시 자동 집계
    if (room.committed.size === room.players.size) {
      doTierVoteResult(room);
    }
  });

  /** tier:next — 호스트가 다음 카드 진행 */
  safeOn(socket, "tier:next", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const t = room.tier;
    if (t.tierPhase !== "board_updated" && t.tierPhase !== "card_finalized") {
      return cb?.({ ok: false, error: "WRONG_PHASE" });
    }

    if (t.currentCardIdx >= t.cardOrder.length) {
      // 이미 모든 카드 배치 완료
      return cb?.({ ok: false, error: "ALREADY_FINISHED" });
    }

    // 다음 카드 공개
    t.tierPhase = "card_revealed";
    const nextCardId = t.cardOrder[t.currentCardIdx];
    const nextCard = t.cardMap[nextCardId];

    io.to(room.id).emit("tier:card", {
      roomId: room.id,
      card: nextCard,
      cardIndex: t.currentCardIdx,
      totalCards: t.cardOrder.length,
      board: t.board,
      tierMeta: t.tierMeta,
    });

    // 짧은 딜레이 후 투표 수집 시작
    setTimeout(() => {
      if (!room.tier || room.tier.tierPhase !== "card_revealed") return;
      t.tierPhase = "collecting_votes";
      if (room.timerEnabled) startTierVoteTimer(room);
      io.to(room.id).emit("room:state", publicRoom(room));
    }, 1500);

    io.to(room.id).emit("room:state", publicRoom(room));
    cb?.({ ok: true });
  });

  /** tier:host-decision — 호스트 최종 결정 (동점 해소) */
  safeOn(socket, "tier:host-decision", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const t = room.tier;
    if (t.tierPhase !== "host_deciding") return cb?.({ ok: false, error: "WRONG_PHASE" });

    const tierId = payload?.tierId;
    const afterCardId = payload?.afterCardId === undefined ? null : payload.afterCardId;

    // tiedOptions에 있는 선택지인지 검증
    const valid = t.tiedOptions.some(
      opt => opt.tierId === tierId && (opt.afterCardId ?? null) === (afterCardId ?? null)
    );
    if (!valid) return cb?.({ ok: false, error: "NOT_IN_TIED_OPTIONS" });

    const currentCardId = t.cardOrder[t.currentCardIdx];
    t.tierPhase = "card_finalized";

    io.to(room.id).emit("tier:vote-result", {
      roomId: room.id,
      cardId: currentCardId,
      results: [],
      winner: { tierId, afterCardId },
      isTie: false,
      isUnanimous: false,
      method: "host_decision",
    });

    applyTierPlacement(room, currentCardId, tierId, afterCardId, "host_decision");
    cb?.({ ok: true });
  });

  // =========================
  // 재검토(Review) — board_updated 단계에서 기존 카드 재투표 요청
  // =========================

  /** tier:review-request — 보드에 배치된 카드의 재검토 요청 */
  safeOn(socket, "tier:review-request", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (!room.players.has(me.id)) return cb?.({ ok: false, error: "NOT_IN_ROOM" });

    const t = room.tier;
    // 재검토 투표 중이거나, 게임 종료/로비 상태에서는 불가
    if (t.tierPhase === "review_voting" || t.tierPhase === "completed" || t.tierPhase === "lobby") {
      return cb?.({ ok: false, error: "WRONG_PHASE" });
    }
    // 쿨다운 체크 (스팸 방지)
    const now = Date.now();
    if (now - (t.lastReviewAt || 0) < TIER_REVIEW_COOLDOWN_MS) {
      return cb?.({ ok: false, error: "REVIEW_COOLDOWN" });
    }
    // 진행 중 카드 투표 타이머/투표 데이터 정리 (재검토 후엔 board_updated로 복귀, 호스트가 다시 진행)
    if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
    room.roundEndsAt = null;
    if (t.votes && typeof t.votes.clear === "function") t.votes.clear();

    const cardId = payload?.cardId;
    if (!cardId || !t.cardMap[cardId]) {
      return cb?.({ ok: false, error: "INVALID_CARD" });
    }

    // 보드에 있는 카드인지 확인
    let foundInTier = null;
    for (const [tid, cards] of Object.entries(t.board)) {
      if (cards.includes(cardId)) { foundInTier = tid; break; }
    }
    if (!foundInTier) {
      return cb?.({ ok: false, error: "CARD_NOT_ON_BOARD" });
    }

    // 재검토 투표 시작
    t.tierPhase = "review_voting";
    t.lastReviewAt = now;
    t.currentReview = {
      cardId,
      currentTierId: foundInTier,
      requestedBy: me.id,
      approvals: new Set(),
      rejections: new Set(),
    };
    room.committed.clear();

    io.to(room.id).emit("tier:review-start", {
      roomId: room.id,
      cardId,
      card: t.cardMap[cardId],
      currentTierName: t.tierMeta.find(m => m.id === foundInTier)?.name || foundInTier,
      requestedBy: room.players.get(me.id)?.name || "?",
    });
    io.to(room.id).emit("room:state", publicRoom(room));

    // 타이머 (재검토 투표에도 적용)
    if (room.timerEnabled) {
      if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
      room.roundTimer = setTimeout(() => {
        room.roundTimer = null;
        room.roundEndsAt = null;
        if (!room.tier || t.tierPhase !== "review_voting") return;
        resolveReviewVote(room);
      }, (room.timerSec || 30) * 1000);
      room.roundEndsAt = Date.now() + (room.timerSec || 30) * 1000;
    }

    cb?.({ ok: true });
    console.log(`[tier:review-request] cardId=${cardId} by=${me.id}`);
  });

  /** tier:review-vote — 재검토 찬반 투표 */
  safeOn(socket, "tier:review-vote", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (!room.players.has(me.id)) return cb?.({ ok: false, error: "NOT_IN_ROOM" });

    const t = room.tier;
    if (t.tierPhase !== "review_voting" || !t.currentReview) {
      return cb?.({ ok: false, error: "WRONG_PHASE" });
    }
    if (room.committed.has(me.id)) {
      return cb?.({ ok: false, error: "ALREADY_VOTED" });
    }

    const approve = !!payload?.approve;
    room.committed.add(me.id);
    if (approve) {
      t.currentReview.approvals.add(me.id);
    } else {
      t.currentReview.rejections.add(me.id);
    }

    // broadcast 투표 현황
    io.to(room.id).emit("tier:vote-status", {
      roomId: room.id,
      submitted: room.committed.size,
      total: room.players.size,
    });

    cb?.({ ok: true });

    // 전원 투표 시 자동 집계
    if (room.committed.size === room.players.size) {
      resolveReviewVote(room);
    }
  });

  /** tier:finalize — 호스트가 최종 검토 후 확정 (게임 종료) */
  safeOn(socket, "tier:finalize", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const t = room.tier;
    if (t.tierPhase !== "final_review") {
      return cb?.({ ok: false, error: "WRONG_PHASE" });
    }

    console.log(`[tier:finalize] host confirmed — roomId=${room.id}`);
    finishTierGame(room);
    cb?.({ ok: true });
  });

  /** tier:rename — 호스트가 티어 라벨 이름만 변경 (구조 불변) */
  safeOn(socket, "tier:rename", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const t = room.tier;
    const tierId = payload?.tierId;
    const rawName = typeof payload?.name === "string" ? payload.name : "";
    const name = rawName.trim();

    if (!tierId) return cb?.({ ok: false, error: "MISSING_TIER_ID" });
    if (!name) return cb?.({ ok: false, error: "EMPTY_NAME" });
    if (name.length > 20) return cb?.({ ok: false, error: "NAME_TOO_LONG" });

    const idx = t.tierMeta.findIndex(m => m.id === tierId);
    if (idx < 0) return cb?.({ ok: false, error: "TIER_NOT_FOUND" });

    // ✅ 구조(id/순서) 유지, name만 변경
    if (t.tierMeta[idx].name === name) return cb?.({ ok: true, unchanged: true });
    t.tierMeta[idx].name = name;

    io.to(room.id).emit("tier:meta-update", {
      roomId: room.id,
      tierMeta: t.tierMeta,
    });

    console.log(`[tier:rename] roomId=${room.id} tierId=${tierId} → "${name}"`);
    cb?.({ ok: true });
  });

  /** tier:set-label-image — 호스트가 티어 칸 사진만 변경/제거 (구조 불변, rename과 동일 broadcast) */
  safeOn(socket, "tier:set-label-image", (payload, cb) => {
    const room = rooms.get(payload?.roomId);
    if (!room || room.mode !== "tier" || !room.tier) return cb?.({ ok: false, error: "NOT_TIER_ROOM" });
    if (room.hostUserId !== me.id) return cb?.({ ok: false, error: "ONLY_HOST" });

    const t = room.tier;
    const tierId = payload?.tierId;
    const raw = typeof payload?.imageUrl === "string" ? payload.imageUrl.trim() : "";

    if (!tierId) return cb?.({ ok: false, error: "MISSING_TIER_ID" });
    // ""=제거 허용. 값이 있으면 https URL + 길이 제한만 검사
    if (raw && (!/^https:\/\//i.test(raw) || raw.length > 500)) {
      return cb?.({ ok: false, error: "BAD_IMAGE_URL" });
    }

    const idx = t.tierMeta.findIndex(m => m.id === tierId);
    if (idx < 0) return cb?.({ ok: false, error: "TIER_NOT_FOUND" });

    if ((t.tierMeta[idx].image_url || "") === raw) return cb?.({ ok: true, unchanged: true });
    t.tierMeta[idx].image_url = raw;

    io.to(room.id).emit("tier:meta-update", {
      roomId: room.id,
      tierMeta: t.tierMeta,
    });

    console.log(`[tier:set-label-image] roomId=${room.id} tierId=${tierId} → ${raw ? "set" : "removed"}`);
    cb?.({ ok: true });
  });

  // =========================
  // 재접속 유예 (disconnect)
  // =========================

  safeOn(socket, "disconnect", async () => {
    const roomId = userRoomMap.get(me.id);
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room || !room.players.has(me.id)) return;

    try {
      const sockets = await io.in(roomId).fetchSockets();
      if (sockets.some(s => s.user?.id === me.id)) return;
    } catch {}

    if (!room.disconnected) room.disconnected = new Map();
    const timeoutId = setTimeout(() => {
      room.disconnected.delete(me.id);

      const wasHost = room.hostUserId === me.id;

      // 팀전: 유예 만료로 빠져도 팀은 기억 → 진행 중 재입장 시 원래 팀으로 복귀 (점수 합산 유지)
      const _leftTeam = room.players.get(me.id)?.team;
      if (_leftTeam === "blue" || _leftTeam === "red") (room.leftTeams ||= new Map()).set(me.id, _leftTeam);

      room.players.delete(me.id);
      room.committed.delete(me.id);
      if (room.quiz) {
        room.quiz.answers.delete(me.id);
        room.quiz.readyPlayers.delete(me.id);
        room.quiz.skipVotes.delete(me.id);
      }
      if (room.tier) {
        room.tier.votes.delete(me.id);
        if (room.tier.currentReview) {
          room.tier.currentReview.approvals.delete(me.id);
          room.tier.currentReview.rejections.delete(me.id);
        }
      }
      userRoomMap.delete(me.id);

      // 호스트 유예 만료 → 호스트 정책 적용
      if (wasHost) {
        const deleted = handleHostLeave(room);
        if (deleted) return; // 방이 삭제됨 → 이후 로직 불필요
        // TRANSFER 정책이면 아래 로직 계속
      }

      io.to(roomId).emit("room:state", publicRoom(room));

      // 월드컵: 남은 전원 committed → 자동 reveal (tier는 별도 처리)
      // (revoting = 동률 재투표 단계도 포함 — 타이머 OFF + 미투표자 이탈 시 정지 방지)
      if (room.mode === "worldcup" && (room.phase === "playing" || room.phase === "revoting") && room.players.size > 0
          && room.committed.size === room.players.size) {
        doReveal(room);
      }
      // 멀티 티어: 남은 전원 committed → 자동 집계
      if (room.mode === "tier" && room.tier
          && (room.tier.tierPhase === "collecting_votes" || room.tier.tierPhase === "resolving_tie")
          && room.players.size > 0 && room.committed.size === room.players.size) {
        doTierVoteResult(room);
      }
      if (room.mode === "tier" && room.tier
          && room.tier.tierPhase === "review_voting"
          && room.players.size > 0 && room.committed.size === room.players.size) {
        resolveReviewVote(room);
      }

      // 퀴즈: 남은 전원 제출 → 자동 reveal
      if (room.mode === "quiz" && room.quiz?.phase === "answering" && room.players.size > 0) {
        const allSubmitted = Array.from(room.players.keys()).every(uid => room.quiz.answers.has(uid));
        if (allSubmitted) {
          doQuizReveal(room);
        } else if (room.quiz.skipVotes.size >= room.players.size && !room.quiz.speedSolver) {
          // 이탈로 남은 전원이 건너뛰기 상태 → 정답 공개
          for (const [uid] of room.players.entries()) {
            if (!room.quiz.answers.has(uid)) {
              room.quiz.answers.set(uid, { submitted: true, answer: null, isCorrect: false });
            }
          }
          doQuizReveal(room);
        }
      }

      // 퀴즈: show 단계 유튜브 — 전원 ready면 진행
      if (room.mode === "quiz" && room.quiz?.phase === "show" && room.players.size > 0) {
        if (room.quiz.readyPlayers.size >= room.players.size) {
          startQuizAnswering(room);
        }
      }

      // 공통: 방 비었는지 확인 → 삭제 판정
      maybeCleanupRoom(roomId, "EMPTY");
    }, GRACE_MS);

    room.disconnected.set(me.id, { at: Date.now(), timeoutId });
    io.to(roomId).emit("room:state", publicRoom(room));
  });
});

// =============================================
// 자동 대표 썸네일 (Auto Thumbnail Fallback)
// - 수동 thumbnail_url이 없는 월드컵 콘텐츠에 대해
//   우승수 기준 1위 후보의 media_url + media_type을 저장
// - 프론트엔드 getThumbUrl(media_url, media_type)이 렌더 담당
//   (기존 후보 썸네일 로직 그대로 재사용)
// - 하루 1회만 갱신
// =============================================
const AUTO_THUMB_INTERVAL = 24 * 60 * 60 * 1000; // 24시간

/** YouTube URL에서 videoId 추출 (backend용) */
function _extractYoutubeVideoId(url) {
  if (!url) return null;
  const s = String(url).trim();
  // bare 11-char ID
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  // full URL patterns
  const patterns = [
    /(?:youtube\.com\/(?:watch\?.*v=|embed\/|v\/|shorts\/))([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) return m[1];
  }
  return null;
}

/** URL(type='url') → 실제 이미지 썸네일 URL 해석 (CHZZK/SOOP/Naver/YouTube) */
async function _resolveAutoThumbFromUrl(mediaUrl) {
  if (!mediaUrl) return null;
  const url = String(mediaUrl).trim();

  // YouTube URL → ytimg
  const ytId = _extractYoutubeVideoId(url);
  if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

  // CHZZK clips → _fetchChzzkThumb
  const chzzkId = _extractChzzkClipId(url);
  if (chzzkId) {
    try {
      const thumb = await _fetchChzzkThumb(chzzkId);
      if (thumb) return thumb;
    } catch (e) {
      console.log(`[AUTO_THUMB] CHZZK resolve failed: ${e.message}`);
    }
  }

  // SOOP / Naver Video → og:image
  const ALLOWED_OG = /^https?:\/\/(chzzk\.naver\.com|vod\.sooplive\.(?:co\.kr|com)|serviceapi\.nmv\.naver\.com|nmv\.naver\.com)\//i;
  if (ALLOWED_OG.test(url)) {
    try {
      const resp = await fetch(url, {
        headers: _BROWSER_HEADERS,
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      const ogImage = _extractOgImage(await resp.text());
      if (ogImage) return ogImage;
    } catch (e) {
      console.log(`[AUTO_THUMB] OG resolve failed: ${e.message}`);
    }
  }

  // Imgur → direct image
  const imgurMatch = url.match(/imgur\.com\/(?:a\/)?([A-Za-z0-9]+)/);
  if (imgurMatch) return `https://i.imgur.com/${imgurMatch[1]}.jpg`;

  return null;
}

/**
 * 모든 대상 월드컵 콘텐츠의 auto_thumbnail_url을 갱신
 * 우승수(champion_count) 기준 1위 후보에서 실제 이미지 URL 해석 후 저장
 */
/**
 * 후보별 thumbnail_url 일괄 해석/저장
 * thumbnail_url이 NULL인 youtube/url/mp4 후보에 대해 실제 이미지 URL 해석 후 저장
 * 한번 저장되면 이후 렌더링/템플릿 생성 시 프록시 호출 없이 직접 사용
 */
async function _resolveAndSaveCandidateThumbnails(contentId) {
  try {
    let candidates;
    try {
      candidates = await _fetchAllRows("worldcup_candidates", q =>
        q.eq("content_id", contentId)
         .is("thumbnail_url", null)
         .order("id", { ascending: true }), "id, media_type, media_url, thumbnail_url");
    } catch (e) { return; }

    if (!candidates || !candidates.length) return;

    // thumbnail_url 해석이 필요한 타입만 필터
    const NEED_RESOLVE = new Set(["youtube", "url", "mp4"]);
    const toResolve = candidates.filter(c =>
      c.media_url && NEED_RESOLVE.has(c.media_type)
    );

    if (!toResolve.length) return;
    console.log(`[AUTO_THUMB] Resolving ${toResolve.length} candidate thumbnail(s) for content ${contentId}`);

    for (const c of toResolve) {
      try {
        const url = String(c.media_url).trim();
        let resolved = null;

        if (c.media_type === "youtube") {
          const ytId = _extractYoutubeVideoId(url);
          if (ytId) resolved = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
        } else {
          // url(chzzk/soop/naver) 또는 mp4 → _resolveAutoThumbFromUrl
          resolved = await _resolveAutoThumbFromUrl(url);
        }

        if (resolved) {
          await supabaseAdmin
            .from("worldcup_candidates")
            .update({ thumbnail_url: resolved })
            .eq("id", c.id);
          console.log(`[AUTO_THUMB] Candidate ${c.id} (${c.media_type}) → ${resolved.slice(0, 80)}`);
        }
      } catch (e) {
        console.log(`[AUTO_THUMB] Candidate ${c.id} resolve failed: ${e.message}`);
      }
    }
  } catch (e) {
    console.log(`[AUTO_THUMB] _resolveAndSaveCandidateThumbnails error: ${e.message}`);
  }
}

async function refreshAutoThumbnails({ force = false } = {}) {
  console.log(`[AUTO_THUMB] Starting auto-thumbnail refresh... (force=${force})`);

  try {
    // 수동 썸네일이 없는 월드컵 콘텐츠 조회
    const { data: targets, error } = await supabaseAdmin
      .from("contents")
      .select("id, auto_thumb_updated_at, auto_thumbnail_url, auto_thumb_media_type")
      .eq("mode", "worldcup")
      .or("thumbnail_url.is.null,thumbnail_url.eq.");

    if (error) {
      console.error("[AUTO_THUMB] Query error:", error.message);
      return;
    }
    if (!targets || !targets.length) {
      console.log("[AUTO_THUMB] No targets (all have manual thumbnails).");
      return;
    }

    // force 모드: 전량 갱신 (쿨다운 무시)
    // 일반 모드: 24시간 미경과 → 건너뛰기 (단, 기존 URL이 404면 쿨다운 무시)
    const cutoff = Date.now() - AUTO_THUMB_INTERVAL;
    const needRefresh = [];
    const maybeStale = []; // 쿨다운 내지만 URL 검증 필요

    if (force) {
      needRefresh.push(...targets);
    } else {
      for (const t of targets) {
        if (!t.auto_thumb_updated_at || new Date(t.auto_thumb_updated_at).getTime() < cutoff) {
          needRefresh.push(t);
        } else if (["mp4", "video", "url", "youtube"].includes(t.auto_thumb_media_type)) {
          // mp4/video: 플레이 아이콘 SVG만 보임 → 이미지 후보로 교체 시도
          // url: CHZZK/SOOP 등 → 실제 이미지 URL로 해석 시도
          // youtube: ytimg URL로 직접 변환 시도
          needRefresh.push(t);
        } else if (t.auto_thumbnail_url && /^https?:\/\//.test(t.auto_thumbnail_url)) {
          maybeStale.push(t);
        }
      }
    }

    // 쿨다운 내 항목: HEAD 요청으로 404 여부 확인 → 404면 재갱신 대상에 추가
    for (const t of maybeStale) {
      try {
        const resp = await fetch(t.auto_thumbnail_url, {
          method: "HEAD",
          signal: AbortSignal.timeout(5000),
          redirect: "follow",
        });
        if (!resp.ok) {
          console.log(`[AUTO_THUMB] Stale URL detected (${resp.status}): ${t.auto_thumbnail_url.slice(0, 80)}`);
          needRefresh.push(t);
        }
      } catch (e) {
        console.log(`[AUTO_THUMB] URL check failed (${e.message}): ${t.auto_thumbnail_url.slice(0, 60)}`);
        needRefresh.push(t);
      }
    }

    if (!needRefresh.length) {
      console.log(`[AUTO_THUMB] ${targets.length} target(s) all up-to-date, skipping.`);
      return;
    }

    console.log(`[AUTO_THUMB] Refreshing ${needRefresh.length} content(s)...`);

    for (const t of needRefresh) {
      try {
        // 우승수(champion_count) 기준 상위 3명 후보 조회
        const { data: candidates } = await supabaseAdmin
          .from("worldcup_candidate_stats_v")
          .select("candidate_id, name, media_type, media_url, champion_count, win_rate, games")
          .eq("content_id", t.id)
          .order("champion_count", { ascending: false })
          .order("win_rate", { ascending: false })
          .order("games", { ascending: false })
          .limit(3);

        // 이미지 타입 후보 우선 선택 (mp4/video는 썸네일로 쓸 수 없으므로)
        // 우선순위: image/gif > youtube > url(auto-detect) > mp4/video
        let chosen = null;
        const VIDEO_TYPES = new Set(["mp4", "video"]);
        const allWithUrl = (candidates || []).filter(c => c.media_url && String(c.media_url).trim());
        // 1차: 비-비디오 타입 (image, gif, youtube, url 등)
        chosen = allWithUrl.find(c => !VIDEO_TYPES.has(c.media_type));
        // 2차: 비디오라도 없는 것보다 나음
        if (!chosen) chosen = allWithUrl[0] || null;

        // DB 업데이트: 가능하면 실제 이미지 URL로 해석하여 저장
        let thumbUrl = chosen ? String(chosen.media_url).trim() : null;
        let thumbType = chosen ? chosen.media_type : null;

        if (chosen && thumbUrl) {
          // YouTube: 직접 썸네일 URL로 변환
          if (thumbType === "youtube") {
            const ytId = _extractYoutubeVideoId(thumbUrl);
            if (ytId) {
              thumbUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
              thumbType = "image";
            }
          }
          // CHZZK/SOOP/Naver(type='url'): og:image 미리 추출
          else if (thumbType === "url") {
            const resolvedThumb = await _resolveAutoThumbFromUrl(thumbUrl);
            if (resolvedThumb) {
              console.log(`[AUTO_THUMB] Resolved URL → image: ${resolvedThumb.slice(0, 80)}`);
              thumbUrl = resolvedThumb;
              thumbType = "image";
            }
            // 해석 실패 시 원본 URL 유지 (프론트에서 프록시 fallback)
          }
          // mp4/video: URL 자체가 YouTube/CHZZK일 수 있음 → 해석 시도
          else if (thumbType === "mp4" || thumbType === "video") {
            const resolvedThumb = await _resolveAutoThumbFromUrl(thumbUrl);
            if (resolvedThumb) {
              console.log(`[AUTO_THUMB] Resolved ${thumbType} → image: ${resolvedThumb.slice(0, 80)}`);
              thumbUrl = resolvedThumb;
              thumbType = "image";
            }
            // 순수 mp4 파일은 해석 불가 → 원본 유지 (프론트에서 SVG fallback)
          }
        }

        const updateData = {
          auto_thumbnail_url: thumbUrl,
          auto_thumb_media_type: thumbType,
          auto_thumb_updated_at: new Date().toISOString(),
        };

        await supabaseAdmin
          .from("contents")
          .update(updateData)
          .eq("id", t.id);

        if (chosen) {
          console.log(`[AUTO_THUMB] ${t.id} → "${chosen.name}" (${thumbType}, champ=${chosen.champion_count}): ${String(thumbUrl).slice(0, 80)}`);
        } else {
          console.log(`[AUTO_THUMB] ${t.id} → no candidate with media_url`);
        }

        // ── 후보별 thumbnail_url 일괄 해석/저장 (치지직/mp4 등) ──
        await _resolveAndSaveCandidateThumbnails(t.id);

      } catch (e) {
        console.error(`[AUTO_THUMB] Failed for ${t.id}:`, e.message);
      }
    }

    console.log("[AUTO_THUMB] Refresh complete.");
  } catch (e) {
    console.error("[AUTO_THUMB] Unexpected error:", e.message);
  }
}

// 서버 시작 30초 후 1회 실행 + 24시간 주기 반복
setTimeout(() => {
  refreshAutoThumbnails();
  setInterval(refreshAutoThumbnails, AUTO_THUMB_INTERVAL);
}, 30_000);

// 관리자 수동 자동썸네일 갱신 트리거
app.post("/admin/refresh-thumbnails", requireAdmin, async (_req, res) => {
  try {
    console.log("[AUTO_THUMB] Manual refresh triggered by admin (force mode)");
    // 비동기로 실행 (응답은 즉시 반환), force=true로 쿨다운 무시
    refreshAutoThumbnails({ force: true }).catch(e => console.error("[AUTO_THUMB] Manual refresh error:", e.message));
    return res.json({ ok: true, message: "Refresh started in background" });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /admin/backfill-candidate-thumbs — 모든 candidate thumbnail_url 일괄 채우기
// refreshAutoThumbnails와 달리 contents.thumbnail_url 유무와 무관하게 모든 candidate 처리
const _backfillHandler = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 200;
    console.log(`[BACKFILL] Starting candidate thumbnail backfill (limit=${limit})`);

    // thumbnail_url이 NULL인 candidate 중 url/mp4 타입만 (youtube는 이미 SQL로 채워짐)
    const { data: candidates, error } = await supabaseAdmin
      .from("worldcup_candidates")
      .select("id, media_type, media_url")
      .is("thumbnail_url", null)
      .in("media_type", ["url", "mp4"])
      .limit(limit);

    if (error) return res.status(500).json({ ok: false, error: error.message });
    if (!candidates || !candidates.length) {
      return res.json({ ok: true, message: "No candidates need backfill", processed: 0 });
    }

    console.log(`[BACKFILL] Found ${candidates.length} candidates to process`);

    let resolved = 0;
    let failed = 0;
    const results = [];

    for (const c of candidates) {
      try {
        const url = String(c.media_url).trim();
        let thumb = null;

        // provider별 분기
        if (/chzzk\.naver\.com/i.test(url)) {
          // CHZZK — 기존 _resolveAutoThumbFromUrl 사용
          thumb = await _resolveAutoThumbFromUrl(url);
          if (thumb) results.push({ id: c.id, provider: "chzzk", thumb: thumb.slice(0, 80) });
        } else if (/vod\.sooplive\.(?:co\.kr|com)/i.test(url)) {
          // SOOP — 기존 _resolveAutoThumbFromUrl 사용
          thumb = await _resolveAutoThumbFromUrl(url);
          if (thumb) results.push({ id: c.id, provider: "soop", thumb: thumb.slice(0, 80) });
        } else if (/serviceapi\.nmv\.naver\.com|nmv\.naver\.com/i.test(url)) {
          // Naver Video
          thumb = await _resolveAutoThumbFromUrl(url);
          if (thumb) results.push({ id: c.id, provider: "naver", thumb: thumb.slice(0, 80) });
        } else if (c.media_type === "mp4") {
          // MP4 — 서버에서 first-frame 추출 불가, skip (클라이언트에서 처리)
          results.push({ id: c.id, provider: "mp4", thumb: null, reason: "skip_server" });
          continue;
        } else {
          // 기타 URL — og:image 시도
          thumb = await _resolveAutoThumbFromUrl(url);
          if (thumb) results.push({ id: c.id, provider: "other", thumb: thumb.slice(0, 80) });
        }

        if (thumb) {
          await supabaseAdmin
            .from("worldcup_candidates")
            .update({ thumbnail_url: thumb })
            .eq("id", c.id);
          resolved++;
        } else {
          failed++;
          results.push({ id: c.id, provider: "unknown", thumb: null, reason: "resolve_failed" });
        }
      } catch (e) {
        failed++;
        console.log(`[BACKFILL] Candidate ${c.id} error: ${e.message}`);
      }
    }

    console.log(`[BACKFILL] Done: ${resolved} resolved, ${failed} failed out of ${candidates.length}`);
    return res.json({ ok: true, total: candidates.length, resolved, failed, samples: results.slice(0, 20) });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
};
app.post("/admin/backfill-candidate-thumbs", requireAdmin, _backfillHandler);
app.get("/admin/backfill-candidate-thumbs", requireAdmin, _backfillHandler);

// ===================================================
// 치지직 OAuth 토큰 교환
// ===================================================
const CHZZK_CLIENT_ID     = process.env.CHZZK_CLIENT_ID;
const CHZZK_CLIENT_SECRET = process.env.CHZZK_CLIENT_SECRET;
const CHZZK_REDIRECT_URI  = process.env.CHZZK_REDIRECT_URI;

// 연동된 세션 보관
// ★ 2중 인덱스: roomCode → session, userId → session (같은 객체 참조)
//   OAuth 시 roomCode + userId 둘 다 저장
//   /start 시 roomCode로 먼저 조회 → 없으면 userId로 조회 후 새 roomCode에 복사
const chzzkSessions = new Map();      // roomCode → session
const chzzkSessionsByUser = new Map(); // userId → session

// ===== 씨미(ci.me) OpenAPI — 치지직과 동일 구조(OAuth→세션→WS 구독) =====
const CIME_CLIENT_ID     = process.env.CIME_CLIENT_ID;
const CIME_CLIENT_SECRET = process.env.CIME_CLIENT_SECRET;
const CIME_REDIRECT_URI  = process.env.CIME_REDIRECT_URI;
const CIME_WEB_BASE = "https://ci.me";
const CIME_API_BASE = "https://ci.me/api/openapi";
const cimeSessions = new Map();       // roomCode → session
const cimeSessionsByUser = new Map(); // userId → session

app.post("/chzzk/token", async (req, res) => {
  try {
    const { code, state, roomCode } = req.body;
    if (!code || !state) {
      return res.status(400).json({ ok: false, error: "MISSING_PARAMS", message: "code와 state가 필요합니다" });
    }
    if (!CHZZK_CLIENT_ID || !CHZZK_CLIENT_SECRET) {
      console.error("[CHZZK] 환경변수 CHZZK_CLIENT_ID / CHZZK_CLIENT_SECRET 미설정");
      return res.status(500).json({ ok: false, error: "SERVER_CONFIG", message: "치지직 설정이 완료되지 않았습니다" });
    }

    // 1) code → accessToken 교환
    const tokenBody = {
      grantType: "authorization_code",
      clientId: CHZZK_CLIENT_ID,
      clientSecret: CHZZK_CLIENT_SECRET,
      code,
      state,
    };

    // 치지직 토큰 엔드포인트 — 공식: openapi.chzzk.naver.com
    const TOKEN_URL = "https://openapi.chzzk.naver.com/auth/v1/token";

    let tokenData = null;
    let tokenError = null;

    // ★ 단일 URL (공식), Client-Id/Client-Secret 헤더 필수
    try {
      console.log(`[CHZZK] 토큰 교환 시도: ${TOKEN_URL}`);
      const tokenRes = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Client-Id": CHZZK_CLIENT_ID,
          "Client-Secret": CHZZK_CLIENT_SECRET,
        },
        body: JSON.stringify(tokenBody),
      });
      const raw = await tokenRes.text();
      console.log(`[CHZZK] 토큰 응답: status=${tokenRes.status} body=${raw.slice(0, 300)}`);

      if (tokenRes.ok) {
        const parsed = JSON.parse(raw);
        // 치지직 API 응답: { code: 200, content: { accessToken, refreshToken, ... } }
        if (parsed.content?.accessToken) {
          tokenData = parsed.content;
        } else if (parsed.accessToken || parsed.access_token) {
          tokenData = parsed.accessToken
            ? parsed
            : { accessToken: parsed.access_token, refreshToken: parsed.refresh_token, expiresIn: parsed.expires_in };
        } else {
          tokenError = `응답에 accessToken 없음: ${raw.slice(0, 200)}`;
        }
      } else {
        tokenError = `${TOKEN_URL} → ${tokenRes.status}: ${raw.slice(0, 200)}`;
      }
    } catch (e) {
      tokenError = `${TOKEN_URL} → fetch 실패: ${e.message}`;
      console.warn("[CHZZK]", tokenError);
    }

    if (!tokenData) {
      console.error("[CHZZK] 토큰 교환 실패:", tokenError);
      return res.status(502).json({ ok: false, error: "TOKEN_EXCHANGE_FAILED", message: tokenError });
    }

    const { accessToken, refreshToken, expiresIn } = tokenData;
    console.log(`[CHZZK] 토큰 교환 성공: expiresIn=${expiresIn}`);

    // 2) accessToken으로 내 채널 정보 조회
    let channelId = null;
    let nickname = null;

    // User API 또는 Channel API로 본인 정보 조회 시도
    const meUrls = [
      "https://openapi.chzzk.naver.com/open/v1/users/me",
      "https://openapi.chzzk.naver.com/open/v1/channels/me",
    ];

    for (const meUrl of meUrls) {
      try {
        console.log(`[CHZZK] 사용자 정보 조회: ${meUrl}`);
        const meRes = await fetch(meUrl, {
          headers: {
            "Authorization": `Bearer ${accessToken}`,
            "Client-Id": CHZZK_CLIENT_ID,
          },
        });
        const meRaw = await meRes.text();
        console.log(`[CHZZK] 사용자 응답 (${meUrl}): status=${meRes.status} body=${meRaw.slice(0, 300)}`);

        if (meRes.ok) {
          const meParsed = JSON.parse(meRaw);
          const content = meParsed.content || meParsed;
          channelId = content.channelId || content.channel_id || content.id || null;
          nickname = content.channelName || content.nickname || content.name || null;
          if (channelId) break;
        }
      } catch (e) {
        console.warn(`[CHZZK] ${meUrl} 실패:`, e.message);
      }
    }

    console.log(`[CHZZK] 사용자: channelId=${channelId}, nickname=${nickname}`);

    // 3) 서버 메모리에 세션 보관 (roomCode + userId 이중 키)
    const sessObj = {
      accessToken,
      refreshToken,
      expiresAt: Date.now() + (Number(expiresIn) || 86400) * 1000,
      channelId,
      nickname,
      userId: req.body.userId || null, // 프론트에서 보내면 저장
    };
    if (roomCode) {
      chzzkSessions.set(roomCode, sessObj);
      console.log(`[CHZZK] 세션 저장 (roomCode): roomCode=${roomCode}`);
    }
    // ★ userId 없이도 가능 — /chat-audience/start에서 req.user.id로 재매핑
    // callback.html은 인증 없이 호출하므로 userId가 없을 수 있음
    // 대신 roomCode → session을 저장하고, /start에서 userId 기반 fallback
    console.log(`[CHZZK] 세션 저장 완료: roomCode=${roomCode}, channelId=${channelId}, keys=[${[...chzzkSessions.keys()]}]`);

    return res.json({
      ok: true,
      channelId: channelId || null,
      nickname: nickname || null,
      // ★ 프론트에 토큰 반환 — sessionStorage에 보관하여 새 게임마다 /start에 전달
      chzzkAccessToken: accessToken,
      chzzkExpiresAt: sessObj.expiresAt,
    });

  } catch (err) {
    console.error("[CHZZK] /chzzk/token 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR", message: err.message });
  }
});

// 세션 조회 (디버그/상태확인용)
app.get("/chzzk/status", (req, res) => {
  const roomCode = req.query.room;
  if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM" });
  const sess = chzzkSessions.get(roomCode);
  if (!sess) return res.json({ ok: true, linked: false });
  return res.json({
    ok: true,
    linked: true,
    channelId: sess.channelId,
    nickname: sess.nickname,
    expiresAt: new Date(sess.expiresAt).toISOString(),
  });
});

// ===================================================
// 씨미(ci.me) OAuth 토큰 교환 — 치지직과 동일 구조
// ===================================================
app.post("/cime/token", async (req, res) => {
  try {
    const { code, state, roomCode } = req.body;
    if (!code) return res.status(400).json({ ok: false, error: "MISSING_PARAMS", message: "code가 필요합니다" });
    if (!CIME_CLIENT_ID || !CIME_CLIENT_SECRET) {
      console.error("[CIME] 환경변수 CIME_CLIENT_ID / CIME_CLIENT_SECRET 미설정");
      return res.status(500).json({ ok: false, error: "SERVER_CONFIG", message: "씨미 설정이 완료되지 않았습니다" });
    }

    // 1) code → accessToken 교환
    const TOKEN_URL = `${CIME_API_BASE}/auth/v1/token`;
    const tokenBody = { grantType: "authorization_code", clientId: CIME_CLIENT_ID, clientSecret: CIME_CLIENT_SECRET, code };
    let tokenData = null, tokenError = null;
    try {
      console.log(`[CIME] 토큰 교환 시도: ${TOKEN_URL}`);
      const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tokenBody) });
      const raw = await r.text();
      console.log(`[CIME] 토큰 응답: status=${r.status} body=${raw.slice(0, 300)}`);
      if (r.ok) {
        const p = JSON.parse(raw);
        const c = p.content || p.data || p;
        if (c.accessToken) tokenData = c;
        else tokenError = `응답에 accessToken 없음: ${raw.slice(0, 200)}`;
      } else tokenError = `${TOKEN_URL} → ${r.status}: ${raw.slice(0, 200)}`;
    } catch (e) { tokenError = `${TOKEN_URL} → fetch 실패: ${e.message}`; console.warn("[CIME]", tokenError); }

    if (!tokenData) {
      console.error("[CIME] 토큰 교환 실패:", tokenError);
      return res.status(502).json({ ok: false, error: "TOKEN_EXCHANGE_FAILED", message: tokenError });
    }
    const { accessToken, refreshToken, expiresIn } = tokenData;
    console.log(`[CIME] 토큰 교환 성공: expiresIn=${expiresIn}`);

    // 2) accessToken으로 내 채널 정보 조회 — 공식: GET /open/v1/users/me (Bearer, scope READ:USER)
    //    응답: { code, message, content: { channelId, channelName, channelHandle, channelImageUrl } }
    let channelId = null, nickname = null, channelHandle = null;
    try {
      const meUrl = `${CIME_API_BASE}/open/v1/users/me`;
      const mr = await fetch(meUrl, { headers: { "Authorization": `Bearer ${accessToken}`, "Client-Id": CIME_CLIENT_ID } });
      const mraw = await mr.text();
      console.log(`[CIME] 내 정보 조회 (${meUrl}): status=${mr.status} body=${mraw.slice(0, 250)}`);
      if (mr.ok) {
        const mp = JSON.parse(mraw);
        let c = mp.content || mp.data || mp;
        if (Array.isArray(c)) c = c[0] || {};
        channelId = c.channelId || c.channel_id || c.id || null;
        nickname = c.channelName || c.nickname || c.name || null;
        channelHandle = c.channelHandle || null;
      } else if (mr.status === 403) {
        console.warn("[CIME] /users/me 403 — 앱에 READ:USER scope가 없을 수 있음 (채팅은 가능, 채널정보만 누락)");
      }
    } catch (e) { console.warn("[CIME] /users/me 실패:", e.message); }
    console.log(`[CIME] 사용자: channelId=${channelId}, nickname=${nickname}, handle=${channelHandle}`);

    const sessObj = {
      accessToken, refreshToken,
      expiresAt: Date.now() + (Number(expiresIn) || 86400) * 1000,
      channelId, nickname,
      userId: req.body.userId || null,
    };
    if (roomCode) cimeSessions.set(roomCode, sessObj);
    console.log(`[CIME] 세션 저장 완료: roomCode=${roomCode}, channelId=${channelId}`);

    return res.json({
      ok: true,
      channelId: channelId || null,
      nickname: nickname || null,
      cimeAccessToken: accessToken,
      cimeExpiresAt: sessObj.expiresAt,
    });
  } catch (err) {
    console.error("[CIME] /cime/token 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR", message: err.message });
  }
});

// 씨미 세션 조회 (디버그/상태확인용)
app.get("/cime/status", (req, res) => {
  const roomCode = req.query.room;
  if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM" });
  const sess = cimeSessions.get(roomCode);
  if (!sess) return res.json({ ok: true, linked: false });
  return res.json({
    ok: true, linked: true,
    channelId: sess.channelId, nickname: sess.nickname,
    expiresAt: new Date(sess.expiresAt).toISOString(),
  });
});

// ===================================================
// 채팅 연동형 시청자모드 — ChatBridge + API
// ===================================================
const CHZZK_API_BASE = "https://openapi.chzzk.naver.com";

/**
 * ChatBridge — roomCode별 치지직 채팅 연결 + !1/!2 집계
 * 서버 메모리에서만 관리 (DB 불필요 — 라운드 단위 휘발성 데이터)
 */
class ChatBridge {
  constructor(roomCode, accessToken, channelId) {
    this.roomCode = roomCode;
    this.accessToken = accessToken;
    this.channelId = channelId;
    this.ws = null;
    this.sessionKey = null;
    this.currentRoundKey = null;
    this.roundEndsAt = null;         // Date | null
    this.votes = new Map();          // senderChannelId → { choice: 1|2, nickname, timestamp }
    this.status = "idle";            // idle | connecting | connected | error | stopped
    this.errorCode = null;           // 구체적 에러 코드
    this.errorMsg = null;
    this.totalMessagesProcessed = 0;
    this._rawDumpCount = 0;          // 처음 N개 이벤트 raw dump용
    this._voteLogCount = 0;          // 투표 로그 카운트
    this.connectedAt = null;         // 연결 시각
    this.lastEventAt = null;         // 마지막 이벤트 수신 시각
    this._allEventNames = new Set(); // 수신된 모든 이벤트 타입
    this.subscribed = false;         // ★ subscribe/chat 실제 호출 + 성공 여부
    this.subscribeError = null;      // ★ subscribe 실패 시 상세
    this._sioEventCount = 0;        // ★ SIO 42[...] 이벤트 수신 횟수
    this._nonEioFrameCount = 0;     // ★ EIO 형식이 아닌 프레임 수
    this._chatEventLog = [];        // ★ 최근 채팅 이벤트 로그 (최대 20개, 디버깅용)
    this.rawFrameCount = 0;          // ★ Engine.IO raw 프레임 수신 횟수

    // ── 퀴즈 채팅 정답 모드 (월드컵 투표와 별개, mode 플래그로 분기) ──
    this.mode = "vote";              // "vote"(월드컵 !1/!2) | "quiz"(채팅 정답 맞히기)
    this.quizAnswers = [];           // 정규화된 정답 배열 (멀티답 사전)
    this.quizType = null;            // short | mcq | audio_youtube | video_youtube
    this.quizChoices = [];           // mcq 보기 텍스트(표시용)
    this.quizRoundStartAt = null;    // 선착(ms) 계산 기준
    this._quizSolveOrder = 0;        // 이번 라운드 정답 순번
    this.quizSolvers = new Map();    // (이번 문제) senderId → { nickname, ms, order }
    this.quizAnsweredIds = new Set();// (이번 문제) 답을 1회라도 친 시청자
    this.quizScores = new Map();     // (세션 누적) senderId → { nickname, score }
    this.quizAllParticipants = new Set(); // (세션 누적) 참여 시청자 unique
    this.quizAttempts = new Map();   // (이번 문제) senderId → 시도 횟수
    this.quizAttemptLimit = 0;       // 0 = 정답 맞출 때까지 무제한 / N = N회 제한(객관식=1)
    this.quizCollecting = false;     // ★ 현재 집계 중인지 (문제 푸는 동안만 true, reveal/타이머만료 시 false)
    this._prevSolverIds = new Set(); // 직전 문제 정답자 (콤보 판정용)
    this.quizFastestMs = null;       // (세션) 최단 반응속도(ms)
    this.quizFastestNick = null;     // (세션) 최단 기록 보유자
    this.quizQuestionCount = 0;      // (세션) 출제된 문제 수
    this._quizLogCount = 0;
  }

  /** ★ 다양한 경로에서 sessionKey 추출 시도 */
  _extractSessionKey(data, source) {
    if (this.sessionKey) return; // 이미 확보됨
    if (!data) return;

    // 문자열이면 JSON 파싱 시도
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch (e) { return; }
    }

    // 모든 가능한 경로 탐색
    const candidates = [
      data.sessionKey,
      data.body?.sessionKey,
      data.content?.sessionKey,
      data.message?.sessionKey,
      data.data?.sessionKey,
      data.result?.sessionKey,
      // 배열인 경우
      ...(Array.isArray(data) ? [data[0]?.sessionKey, data[1]?.sessionKey] : []),
      // 2단계 중첩
      data.body?.content?.sessionKey,
      data.content?.body?.sessionKey,
      data.data?.content?.sessionKey,
    ];

    for (const val of candidates) {
      if (val && typeof val === "string") {
        this.sessionKey = val;
        console.log(`[CHAT_BRIDGE:${this.roomCode}] ★★★ sessionKey 확보! source="${source}", path에서 발견, value=${val.slice(0, 20)}...`);
        return;
      }
    }

    // 마지막 수단: 객체 전체를 재귀 탐색 (깊이 3까지)
    const found = this._deepFindKey(data, "sessionKey", 3);
    if (found) {
      this.sessionKey = found;
      console.log(`[CHAT_BRIDGE:${this.roomCode}] ★★★ sessionKey 확보 (deep)! source="${source}", value=${found.slice(0, 20)}...`);
    }
  }

  /** 객체 내부에서 특정 키를 재귀 탐색 */
  _deepFindKey(obj, key, maxDepth) {
    if (!obj || typeof obj !== "object" || maxDepth <= 0) return null;
    if (obj[key] && typeof obj[key] === "string") return obj[key];
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === "object" && obj[k] !== null) {
        const found = this._deepFindKey(obj[k], key, maxDepth - 1);
        if (found) return found;
      }
    }
    return null;
  }

  /** 1) Session API → WebSocket URL → raw WS 연결 → CHAT 구독
   *  ★ socket.io-client 대신 ws 라이브러리 + 수동 Socket.IO v2 프로토콜 사용
   *     (socket.io-client 2.5.0이 치지직 서버와 이벤트 전달 불일치 확인됨)
   */
  async connect() {
    this.status = "connecting";
    this.errorMsg = null;

    try {
      // (A) Session Auth — WebSocket URL 획득 (423 재시도 포함)
      const sessionApiUrl = `${CHZZK_API_BASE}/open/v1/sessions/auth`;
      console.log(`[CHAT_BRIDGE:${this.roomCode}] Session Auth 요청: ${sessionApiUrl}`);

      let sessionRes = await fetch(sessionApiUrl, {
        headers: {
          "Authorization": `Bearer ${this.accessToken}`,
          "Client-Id": CHZZK_CLIENT_ID,
        },
      });
      let sessionRaw = await sessionRes.text();
      console.log(`[CHAT_BRIDGE:${this.roomCode}] Session Auth: status=${sessionRes.status} body=${sessionRaw.slice(0, 500)}`);

      // ★ 423 = 이전 세션이 아직 정리 안 됨 → 2초 대기 후 1회 재시도
      if (sessionRes.status === 423) {
        console.warn(`[CHAT_BRIDGE:${this.roomCode}] Session Auth 423 (Locked) — 2초 후 재시도`);
        await new Promise(r => setTimeout(r, 2000));
        sessionRes = await fetch(sessionApiUrl, {
          headers: {
            "Authorization": `Bearer ${this.accessToken}`,
            "Client-Id": CHZZK_CLIENT_ID,
          },
        });
        sessionRaw = await sessionRes.text();
        console.log(`[CHAT_BRIDGE:${this.roomCode}] Session Auth 재시도: status=${sessionRes.status} body=${sessionRaw.slice(0, 500)}`);
      }

      if (!sessionRes.ok) {
        if (sessionRes.status === 401) { this.errorCode = "TOKEN_INVALID"; throw new Error("Session Auth 401"); }
        if (sessionRes.status === 403) { this.errorCode = "SCOPE_INSUFFICIENT"; throw new Error("Session Auth 403"); }
        if (sessionRes.status === 423) { this.errorCode = "SESSION_LOCKED"; throw new Error("Session Auth 423 — 이전 세션 정리 필요"); }
        this.errorCode = "SESSION_AUTH_FAILED";
        throw new Error(`Session Auth ${sessionRes.status}`);
      }

      const sessionParsed = JSON.parse(sessionRaw);
      if (sessionParsed.code && sessionParsed.code !== 200) {
        this.errorCode = "SESSION_AUTH_FAILED";
        throw new Error(`Session Auth body code=${sessionParsed.code}`);
      }

      const c = sessionParsed.content || {};
      const baseUrl = c.url || c.socketUrl || sessionParsed.url || null;
      if (!baseUrl) {
        this.errorCode = "CHAT_CONNECT_FAILED";
        throw new Error(`socketUrl 없음: keys=[${Object.keys(c)}]`);
      }
      console.log(`[CHAT_BRIDGE:${this.roomCode}] ✅ baseUrl: ${baseUrl}`);

      // (B) ★★★ Raw WebSocket + 수동 Socket.IO v2 (EIO=3) 프로토콜 ★★★
      // Socket.IO v2 WS URL: baseUrl/socket.io/?EIO=3&transport=websocket
      const parsed = new URL(baseUrl);
      const wsScheme = parsed.protocol === "https:" ? "wss:" : "ws:";
      // 기존 query params 보존 (auth 토큰 등)
      parsed.protocol = wsScheme;
      parsed.pathname = (parsed.pathname.replace(/\/$/, "") || "") + "/socket.io/";
      parsed.searchParams.set("EIO", "3");
      parsed.searchParams.set("transport", "websocket");
      const wsUrl = parsed.toString();
      console.log(`[CHAT_BRIDGE:${this.roomCode}] WS 연결: ${wsUrl.slice(0, 120)}...`);

      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("WebSocket 연결 타임아웃 (10s)")), 10000);

        this.ws = new WebSocket(wsUrl);

        this.ws.on("open", () => {
          console.log(`[CHAT_BRIDGE:${this.roomCode}] ✅ WS open`);
          // EIO=3 프로토콜: 서버가 먼저 "0{...}" (open) 패킷을 보냄 → message에서 처리
        });

        this.ws.on("message", (raw) => {
          const msg = typeof raw === "string" ? raw : raw.toString("utf8");
          this.rawFrameCount++;

          // ★ 처음 30개 프레임 전체 로그
          if (this.rawFrameCount <= 30) {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ FRAME #${this.rawFrameCount}: ${msg.slice(0, 1000)}`);
          }

          // Engine.IO v3 프로토콜 파싱
          // 0{...} = open, 1 = close, 2 = ping, 3 = pong, 4... = message (Socket.IO)
          const eioType = msg.charAt(0);

          if (eioType === "0") {
            // Open 패킷 — { sid, upgrades, pingInterval, pingTimeout }
            try {
              const openData = JSON.parse(msg.slice(1));
              console.log(`[CHAT_BRIDGE:${this.roomCode}] EIO open: sid=${openData.sid}, pingInterval=${openData.pingInterval}, pingTimeout=${openData.pingTimeout}`);
              this._pingInterval = openData.pingInterval || 25000;
              this._pingTimeout = openData.pingTimeout || 20000;
              // ping 자동 응답 시작
              this._startPing();
              // ★ EIO open 직후 SIO connect 요청 전송 (40)
              this.ws.send("40");
              console.log(`[CHAT_BRIDGE:${this.roomCode}] SIO connect 요청 전송 (40) — EIO open 직후`);
            } catch (e) {}
            return;
          }

          if (eioType === "2") {
            // Ping from server → respond with Pong
            this.ws.send("3");
            return;
          }
          if (eioType === "3") return; // Pong response (무시)

          if (eioType === "4") {
            // Socket.IO 메시지
            const sioMsg = msg.slice(1);
            const sioType = sioMsg.charAt(0); // 0=connect, 1=disconnect, 2=event, 3=ack, 4=error

            if (sioType === "0") {
              // Socket.IO connect 확인
              console.log(`[CHAT_BRIDGE:${this.roomCode}] SIO connect 확인: ${sioMsg.slice(0, 200)}`);
              clearTimeout(timer);
              resolve();
              return;
            }

            if (sioType === "2") {
              // Socket.IO event: 42["eventName", data]
              this._sioEventCount++;
              const jsonPart = sioMsg.slice(1); // "2" 이후
              try {
                const arr = JSON.parse(jsonPart);
                const eventName = arr[0];
                const eventData = arr[1];

                // 이벤트명 기록
                if (!this._allEventNames.has(eventName)) {
                  this._allEventNames.add(eventName);
                  console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ 새 이벤트: "${eventName}" (sioEvents=${this._sioEventCount})`);
                }

                // ★ 처음 50개 SIO 이벤트는 전부 로그 (이벤트명 + 데이터 구조)
                if (this._sioEventCount <= 50) {
                  const dataStr = JSON.stringify(eventData);
                  console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ SIO_EVENT #${this._sioEventCount}: name="${eventName}" dataLen=${dataStr.length} data=${dataStr.slice(0, 800)}`);
                }

                this._handleSocketEvent(eventName, eventData);
              } catch (e) {
                console.warn(`[CHAT_BRIDGE:${this.roomCode}]   SIO event 파싱 실패 #${this._sioEventCount}: ${e.message}, raw=${jsonPart.slice(0, 400)}`);
              }
              return;
            }

            // 기타 SIO 타입 로깅
            if (this.rawFrameCount <= 30) {
              console.log(`[CHAT_BRIDGE:${this.roomCode}]   SIO type=${sioType}: ${sioMsg.slice(0, 200)}`);
            }
            return;
          }

          // ★ EIO 형식이 아닌 프레임 — CHZZK가 raw JSON을 보낼 수 있음
          this._nonEioFrameCount++;
          if (this._nonEioFrameCount <= 20) {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ NON-EIO FRAME #${this._nonEioFrameCount} (eioType="${eioType}"): ${msg.slice(0, 800)}`);
          }

          // raw JSON 시도 (CHZZK가 SIO 프로토콜 없이 직접 JSON 보낼 가능성)
          try {
            const parsed = JSON.parse(msg);
            if (parsed) {
              console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ NON-EIO JSON 파싱 성공:`, JSON.stringify(parsed).slice(0, 600));
              // 배열이면 SIO 이벤트 형식일 수 있음
              if (Array.isArray(parsed) && typeof parsed[0] === "string") {
                this._sioEventCount++;
                if (!this._allEventNames.has(parsed[0])) {
                  this._allEventNames.add(parsed[0]);
                  console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ NON-EIO 이벤트: "${parsed[0]}"`);
                }
                this._handleSocketEvent(parsed[0], parsed[1]);
              }
              // 객체이면서 chat-like 필드가 있으면 직접 처리
              else if (parsed.message || parsed.content || parsed.senderChannelId || parsed.profile) {
                console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ NON-EIO CHAT-like 객체 감지!`);
                this._onChatEvent(parsed);
              }
            }
          } catch (e) {
            // JSON 파싱 실패 — 단순 텍스트 or 바이너리
          }
        });

        this.ws.on("error", (err) => {
          console.error(`[CHAT_BRIDGE:${this.roomCode}] WS error:`, err.message);
          this.errorCode = "WS_CONNECT_FAILED";
          clearTimeout(timer);
          reject(new Error(`WS 에러: ${err.message}`));
        });

        this.ws.on("close", (code, reason) => {
          const reasonStr = reason?.toString() || "";
          console.log(`[CHAT_BRIDGE:${this.roomCode}] WS close: code=${code} reason=${reasonStr} rawFrames=${this.rawFrameCount}`);
          this._stopPing();
          if (this.status === "connected") {
            this.status = "error";
            this.errorCode = "WS_DISCONNECTED";
            this.errorMsg = `WS 끊김: code=${code}`;
          }
          // connect 대기 중이면 reject
          clearTimeout(timer);
          reject(new Error(`WS 닫힘: code=${code}`));
        });
      });

      // Socket.IO connect 확인 완료 (40은 EIO open 핸들러에서 이미 전송됨)
      console.log(`[CHAT_BRIDGE:${this.roomCode}] SIO connect 확인 — 세션키 대기 단계로 진행`);

      // (C) sessionKey 대기 (SYSTEM 이벤트에서 추출)
      if (!this.sessionKey) {
        console.log(`[CHAT_BRIDGE:${this.roomCode}] sessionKey 대기 (최대 10초)...`);
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 10000);
          const check = setInterval(() => {
            if (this.sessionKey) { clearInterval(check); clearTimeout(timer); resolve(); }
          }, 200);
        });
      }

      if (!this.sessionKey) {
        console.error(`[CHAT_BRIDGE:${this.roomCode}] ❌ sessionKey 미수신! rawFrames=${this.rawFrameCount}, events=[${[...this._allEventNames]}]`);
        this.errorCode = "NO_SESSION_KEY";
        this.subscribeError = "sessionKey 미수신";
        this.status = "connected";
        this.connectedAt = new Date();
        return;
      }
      console.log(`[CHAT_BRIDGE:${this.roomCode}] ✅ sessionKey: ${this.sessionKey.slice(0, 20)}...`);

      // (D) CHAT 이벤트 구독 (HTTP POST)
      if (this.channelId) {
        const subUrl = `${CHZZK_API_BASE}/open/v1/sessions/events/subscribe/chat?sessionKey=${encodeURIComponent(this.sessionKey)}`;
        console.log(`[CHAT_BRIDGE:${this.roomCode}] CHAT 구독: channelId=${this.channelId}`);
        const subRes = await fetch(subUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${this.accessToken}`,
            "Client-Id": CHZZK_CLIENT_ID,
          },
          body: JSON.stringify({ channelId: this.channelId }),
        });
        const subRaw = await subRes.text();
        console.log(`[CHAT_BRIDGE:${this.roomCode}] 구독 응답: status=${subRes.status} body=${subRaw.slice(0, 400)}`);

        let subParsed = null;
        try { subParsed = JSON.parse(subRaw); } catch (e) {}

        if (subParsed?.code && subParsed.code !== 200) {
          this.errorCode = "CHAT_SUBSCRIBE_FAILED";
          this.subscribeError = `code=${subParsed.code}: ${subParsed.message || ""}`;
        } else if (!subRes.ok) {
          this.errorCode = subRes.status === 403 ? "CHAT_SUBSCRIBE_SCOPE" : "CHAT_SUBSCRIBE_FAILED";
          this.subscribeError = `${subRes.status}: ${subRaw.slice(0, 200)}`;
        } else {
          this.subscribed = true;
          console.log(`[CHAT_BRIDGE:${this.roomCode}] ✅ CHAT 구독 성공`);
        }
      }
      if (this.wantDonation) await this._subscribeDonationChzzk();

      this.status = "connected";
      this.connectedAt = new Date();
      console.log(`[CHAT_BRIDGE:${this.roomCode}] 연결 완료 — subscribed=${this.subscribed}, channelId=${this.channelId}, rawFrames=${this.rawFrameCount}`);

      // ★ 15초/30초/60초 진단
      for (const sec of [15, 30, 60]) {
        setTimeout(() => {
          if (this.status === "connected") {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ ${sec}초 진단: rawFrames=${this.rawFrameCount}, sioEvents=${this._sioEventCount}, nonEioFrames=${this._nonEioFrameCount}, chatEvents=${this._rawDumpCount}, msgs=${this.totalMessagesProcessed}, votes=${this.votes.size}, events=[${[...this._allEventNames]}], wsState=${this.ws?.readyState}, subscribed=${this.subscribed}`);
            if (this._rawDumpCount === 0 && this.subscribed) {
              console.warn(`[CHAT_BRIDGE:${this.roomCode}] ⚠️ ${sec}초: 구독 성공했지만 CHAT 이벤트 0건!`);
              console.warn(`[CHAT_BRIDGE:${this.roomCode}]   channelId=${this.channelId}, sessionKey=${this.sessionKey?.slice(0, 20)}...`);
              console.warn(`[CHAT_BRIDGE:${this.roomCode}]   → 방송이 실제로 라이브 상태인지 확인 필요`);
              console.warn(`[CHAT_BRIDGE:${this.roomCode}]   → 치지직 채팅에 실제 메시지가 올라오고 있는지 확인`);
            }
          }
        }, sec * 1000);
      }

    } catch (err) {
      this.status = "error";
      this.errorMsg = err.message;
      console.error(`[CHAT_BRIDGE:${this.roomCode}] 연결 실패:`, err.message);
      this.disconnect();
      throw err;
    }
  }

  // (플듀 대전쟁 전용) 후원 이벤트 구독 — wantDonation 일 때만 호출됨
  async _subscribeDonationChzzk() {
    try {
      const url = `${CHZZK_API_BASE}/open/v1/sessions/events/subscribe/donation?sessionKey=${encodeURIComponent(this.sessionKey)}`;
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${this.accessToken}`, "Client-Id": CHZZK_CLIENT_ID }, body: JSON.stringify({ sessionKey: this.sessionKey }) });
      const raw = await r.text(); let p = null; try { p = JSON.parse(raw); } catch {}
      if (!r.ok || (p?.code && p.code !== 200)) { this.donationSubscribed = false; this.donationError = r.status === 403 ? "후원 조회 권한 없음 (치지직 개발자센터 앱에 '후원 조회' 권한 필요)" : `후원 구독 실패 ${r.status}: ${raw.slice(0, 120)}`; }
      else this.donationSubscribed = true;
      console.log(`[CHAT_BRIDGE:${this.roomCode}] 후원 구독: ${this.donationSubscribed ? "성공" : this.donationError}`);
    } catch (e) { this.donationSubscribed = false; this.donationError = e.message; }
  }

  /** Socket.IO 이벤트 라우팅 (raw WS에서 파싱 후 호출) */
  _handleSocketEvent(eventName, data) {
    // sessionKey 추출 시도
    this._extractSessionKey(data, eventName);

    // ★ 모든 이벤트를 일단 CHAT 후보로 검사 (디버깅 모드)
    const isChatLike = data && typeof data === "object" && (
      data.message || data.content || data.senderChannelId || data.profile ||
      data.channelId || data.text || data.msg || data.chat ||
      (Array.isArray(data) && data.length > 0)
    );

    switch (eventName) {
      case "CHAT":
      case "chat":
      case "Chat":
        this._onChatEvent(data);
        break;
      case "SYSTEM":
      case "connected":
      case "system":
      case "System":
        console.log(`[CHAT_BRIDGE:${this.roomCode}] SYSTEM 이벤트: keys=${data && typeof data === "object" ? Object.keys(data).join(",") : typeof data}`);
        // SYSTEM 이벤트 안에 type 필드로 CHAT이 올 수 있음
        if (data && typeof data === "object") {
          const t = data.type || data.eventType || "";
          if (/chat/i.test(t)) {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] SYSTEM 내부 CHAT! type="${t}"`);
            this._onChatEvent(data.data || data.content || data.body || data);
          }
          // ★ SYSTEM 안에 messages 배열이 있을 수 있음
          if (Array.isArray(data.messages)) {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] SYSTEM 내부 messages 배열! len=${data.messages.length}`);
            for (const m of data.messages) {
              this._onChatEvent(m);
            }
          }
          // ★ SYSTEM 안에 data 배열이 있을 수 있음
          if (Array.isArray(data.data)) {
            console.log(`[CHAT_BRIDGE:${this.roomCode}] SYSTEM 내부 data 배열! len=${data.data.length}`);
            for (const m of data.data) {
              if (m && typeof m === "object" && (m.message || m.content || m.profile)) {
                this._onChatEvent(m);
              }
            }
          }
        }
        break;
      case "DONATION":
        if (this.dwHooks?.onDonation) { try { this.dwHooks.onDonation(data); } catch (e) { console.warn("[CHAT_BRIDGE] dw donation hook", e.message); } }
        else console.log(`[CHAT_BRIDGE:${this.roomCode}] ${eventName} 이벤트 수신 (무시)`);
        break;
      case "SUBSCRIPTION":
        console.log(`[CHAT_BRIDGE:${this.roomCode}] ${eventName} 이벤트 수신 (무시)`);
        break;
      case "error":
      case "ERROR":
        // ★ 치지직 서버에서 보내는 에러 이벤트 — 로깅 + 상태 기록
        console.warn(`[CHAT_BRIDGE:${this.roomCode}] ⚠️ ERROR 이벤트:`, JSON.stringify(data).slice(0, 500));
        this.errorMsg = `CHZZK error event: ${JSON.stringify(data).slice(0, 200)}`;
        break;
      default:
        // ★ 알 수 없는 이벤트 — chat-like이면 시도
        console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ 미등록 이벤트: "${eventName}" isChatLike=${isChatLike}`);
        if (isChatLike) {
          console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ "${eventName}" → CHAT-like 감지, _onChatEvent 시도`);
          this._onChatEvent(data);
        }
        break;
    }
  }

  /** Ping 자동 전송 (EIO=3 프로토콜) */
  _startPing() {
    this._stopPing();
    const interval = this._pingInterval || 25000;
    this._pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send("2"); // EIO ping
      }
    }, interval);
  }
  _stopPing() {
    if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; }
  }

  /** CHAT 이벤트 콜백 — !1 / !2 필터링 + 집계 */
  _onChatEvent(data) {
    this.lastEventAt = new Date();
    try {
      this._rawDumpCount++;

      // ★ 처음 30개 이벤트는 raw payload 전체 덤프 (구조 검증용) — 확대
      if (this._rawDumpCount <= 30) {
        console.log(`[CHAT_BRIDGE:${this.roomCode}] ★ RAW CHAT #${this._rawDumpCount}:`,
          JSON.stringify(data).slice(0, 1500));
        console.log(`[CHAT_BRIDGE:${this.roomCode}]   type=${typeof data}, isArray=${Array.isArray(data)}, keys=${data && typeof data === "object" ? Object.keys(data).join(",") : "N/A"}`);
        if (typeof data === "string") {
          console.log(`[CHAT_BRIDGE:${this.roomCode}]   ★ data는 문자열! 앞 500자: ${data.slice(0, 500)}`);
        }
      }

      // ★★★ [버그수정 2026-06-20] 치지직은 CHAT 페이로드를 JSON 문자열로 이중 인코딩해 보냄.
      //   문자열→객체 파싱은 디버그 윈도(처음 30개)와 무관하게 "항상" 수행해야 한다.
      //   (이전엔 위 `_rawDumpCount <= 30` 블록 안에 있어서, 31번째 메시지부터는 파싱이 스킵 →
      //    data가 문자열인 채로 `typeof evt === "object"` 검사에 걸려 _processSingleChatMsg 호출
      //    자체가 안 됨 → 모든 채팅/투표가 조용히 버려지고 msgs가 30에 고정, 투표 0 고정됐음)
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch (e) { /* 일반 텍스트면 문자열 그대로 둠 (아래 객체검사에서 자연히 스킵) */ }
      }

      // 치지직 CHAT 이벤트 구조 — 공식 문서 기준:
      //   { profile: { nickname, userRoleCode }, message: "텍스트", channelId, senderChannelId, emojis }
      // 또는 배열로 여러 메시지가 올 수 있음
      // content 필드를 사용하는 비공식 구현도 존재
      const events = Array.isArray(data) ? data : [data];

      for (const evt of events) {
        // ★ 중첩 배열 처리 (배열 안에 배열이 올 수 있음)
        if (Array.isArray(evt)) {
          for (const subEvt of evt) {
            if (subEvt && typeof subEvt === "object") {
              this._processSingleChatMsg(subEvt);
            }
          }
          continue;
        }
        if (evt && typeof evt === "object") {
          this._processSingleChatMsg(evt);
        }
      }
    } catch (err) {
      console.error(`[CHAT_BRIDGE:${this.roomCode}] _onChatEvent 예외:`, err.message);
    }
  }

  /** ★ 개별 채팅 메시지 처리 — 발신자 타입/구조 전체 로깅 */
  _processSingleChatMsg(evt) {
    if (this.dwHooks?.onChat) { try { this.dwHooks.onChat(evt); } catch (_) {} }
    // ── [최적화 2026-06-15] 메시지 텍스트 먼저 추출 (가장 싼 작업) ──
    let content = null;
    if (typeof evt.message === "string") content = evt.message;
    else if (typeof evt.msg === "string") content = evt.msg;
    else if (typeof evt.content === "string") content = evt.content;
    else if (typeof evt.content === "object" && evt.content !== null) {
      content = evt.content.message || evt.content.content || evt.content.text || evt.content.msg || null;
    }
    else if (typeof evt.text === "string") content = evt.text;
    else if (typeof evt.body === "string") content = evt.body;

    // ── [최적화] "!" 조기 게이트 ──
    //   vote(!1/!2)·quiz(!정답)·balance(!1/!2) 모두 선행 "!"(반/전각)가 필수.
    //   "!" 없는 일반 채팅/이모티콘 도배는 닉네임·역할·뱃지 등 무거운 추출과 로깅을 건너뛰고 즉시 버림
    //   → 대기업 스트리머(초당 수백~수천 메시지)에서도 CPU/이벤트루프 부담 최소화.
    //   연결 직후 디버그 윈도(처음 30개)는 전체 로깅 위해 통과시킴.
    const _inDebugWindow = this.totalMessagesProcessed < 30;
    if (!_inDebugWindow && (content == null || !/^\s*[!！]/.test(content))) {
      this.totalMessagesProcessed++;
      return;
    }

    // ── 여기부터는 "!" 메시지(또는 디버그 윈도)만 — 풀 추출 ──
    const senderChannelId = evt.senderChannelId || evt.channelId || evt.userId || evt.uid || null;
    const nickname = evt.profile?.nickname || evt.nickname || evt.nick || evt.name || evt.sender || "익명";
    const messageTime = evt.messageTime || evt.createdTime || evt.timestamp || evt.time || Date.now();
    const userRole = evt.profile?.userRoleCode || evt.userRoleCode || evt.role || evt.type || "unknown";
    const isHost = /streamer|host|owner|broadcaster/i.test(String(userRole));

    if (this._chatEventLog.length < 20) {
      this._chatEventLog.push({ sender: senderChannelId, nick: nickname, role: userRole, isHost, content, evtKeys: Object.keys(evt) });
    }
    if (this._rawDumpCount <= 30 || this.totalMessagesProcessed < 20) {
      console.log(`[CHAT_BRIDGE:${this.roomCode}] 📩 MSG: role="${userRole}" nick="${nickname}" sender=${senderChannelId} content="${content}" isHost=${isHost} keys=[${Object.keys(evt).join(",")}]`);
    }

    if (!content) {
      if (this._rawDumpCount <= 30) {
        console.warn(`[CHAT_BRIDGE:${this.roomCode}] ⚠ content 없음: sender=${senderChannelId}, evtKeys=[${Object.keys(evt).join(",")}], raw=${JSON.stringify(evt).slice(0, 500)}`);
      }
      this.totalMessagesProcessed++;
      return;
    }

    this.totalMessagesProcessed++;

    // ── 인생 방송국 스트리머 모드: !1 ~ !6 투표 (폰 투표와 같은 집계에 합침) ──
    if (this.mode === "lifebc") { this._processLifebcMsg(senderChannelId, nickname, content); return; }
    if (this.mode === "mafia") { this._processMafiaMsg(senderChannelId, nickname, content); return; }
    // ── 빙고 시청자 참여: !a1 !b3 좌표로 '나도 해당' 칸 투표 (오목과 같은 좌표 방식) ──
    if (this.mode === "bingo") { this._processBingoMsg(senderChannelId, nickname, content); return; }
    // ── 오목 스트리머 모드: !a1 좌표 투표 (월드컵·퀴즈와 분리, 오목 방송 방에서만 켜짐) ──
    if (this.mode === "omok") {
      this._processOmokMsg(senderChannelId, nickname, content, messageTime);   // 스트리머 채팅도 셈 (SOOP·씨미와 같게, 혼자 시험할 때 헷갈림 방지)
      return;
    }

    // ── 퀴즈 모드: 채팅 정답 매칭 (월드컵 투표와 분리) ──
    if (this.mode === "quiz") {
      this._processQuizMsg(senderChannelId, nickname, content, messageTime, userRole);
      return;
    }

    // ★ 디버깅 단계: 호스트/시청자 모두 집계 (필터 없음)
    // !1 또는 !2만 (정확히) — 심리테스트·빙고 시청자 참여는 라운드 최대 번호(maxChoice)까지 !1~!9
    const match = content.trim().match(/^!([1-9])$/);
    if (match && parseInt(match[1]) > (this.maxChoice || 2)) return;
    if (!match) {
      // ★ !1/!2가 아닌 메시지도 처음 10개는 로그
      if (this.totalMessagesProcessed <= 10) {
        console.log(`[CHAT_BRIDGE:${this.roomCode}]   non-vote msg: "${content.trim().slice(0, 50)}" from ${nickname}`);
      }
      return;
    }

    // ★ 라운드 진행 중이 아니면 로그만 남기고 투표 카운트는 함
    if (!this.currentRoundKey) {
      this._voteLogCount++;
      if (this._voteLogCount <= 10) console.log(`[CHAT_BRIDGE:${this.roomCode}] !${match[1]} 수신 (${nickname}/${userRole}) — 라운드 없음 (무시)`);
      return;
    }

    // 타이머 만료 확인
    if (this.roundEndsAt && Date.now() > this.roundEndsAt.getTime()) return;

    const choice = parseInt(match[1]);

    // ★ 디버깅: 호스트/시청자 구분 없이 모두 집계
    const prevVote = this.votes.get(senderChannelId || `anon_${Date.now()}`);
    const voterId = senderChannelId || `anon_${Date.now()}`;
    this.votes.set(voterId, { choice, nickname, timestamp: messageTime, role: userRole });

    // 투표 로그 (처음 30개 + 이후 50개마다)
    this._voteLogCount++;
    if (this._voteLogCount <= 30 || this._voteLogCount % 50 === 0) {
      const senderId = senderChannelId ? senderChannelId.slice(0, 8) : "anon";
      const action = prevVote ? `변경 !${prevVote.choice}→!${choice}` : `투표 !${choice}`;
      const lCount = [...this.votes.values()].filter(v => v.choice === 1).length;
      const rCount = [...this.votes.values()].filter(v => v.choice === 2).length;
      console.log(`[CHAT_BRIDGE:${this.roomCode}] 🗳 #${this._voteLogCount} ${nickname}(${senderId}) role=${userRole} ${action} | round=${this.currentRoundKey} | L=${lCount} R=${rCount}`);
    }
  }

  /** 라운드 변경 */
  setRound(roundKey, endsAt, maxChoice) {
    this.currentRoundKey = roundKey;
    this.roundEndsAt = endsAt ? new Date(endsAt) : null;
    this.maxChoice = Math.max(2, Math.min(9, parseInt(maxChoice) || 2));   // 기본 2 (월드컵 !1/!2)
    this.votes.clear(); // 이전 집계 초기화
    console.log(`[CHAT_BRIDGE:${this.roomCode}] 라운드 변경: ${roundKey}, 마감: ${endsAt || "없음"}, 집계 초기화`);
  }

  /** 집계 조회 */
  getAggregates() {
    let left = 0, right = 0;
    const recentVoters = [], counts = new Array(this.maxChoice || 2).fill(0);   // 번호별 표 (심리테스트·빙고)

    for (const [id, v] of this.votes) {
      if (v.choice >= 1 && v.choice <= counts.length) counts[v.choice - 1]++;
      if (v.choice === 1) left++;
      else right++;
      recentVoters.push({ nickname: v.nickname, choice: v.choice, timestamp: v.timestamp });
    }

    // 최근 투표자 20명 (타임스탬프 역순)
    recentVoters.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    return { counts,
      left,
      right,
      total: left + right,
      recentVoters: recentVoters.slice(0, 20),
    };
  }

  // ───────────── 퀴즈 채팅 정답 모드 ─────────────

  /** 정답 정규화: 채점기(soloCheckAnswer)와 동일 — 공백제거 + 소문자.
   *  추가로 흔한 구두점 제거판도 비교에 활용하기 위해 별도 메서드로 분리. */
  _normAns(s) {
    if (s == null) return "";
    return String(s).toLowerCase().replace(/\s+/g, "");
  }
  /** 구두점/기호까지 제거한 더 느슨한 정규화 (보조 비교용) */
  _normLoose(s) {
    return this._normAns(s).replace(/[!?.,~\-_'"’“”·・…！？。、（）()\[\]【】♥♡☆★]/g, "");
  }
  /** 채팅 정답 접두사 검사: "!정답"처럼 선행 "!"(반/전각)가 있어야 집계 대상.
   *  접두사 제거한 본문을 반환, 접두사가 없거나 본문이 비면 null(=집계 제외). */
  _stripQuizPrefix(s) {
    const t = String(s == null ? "" : s).trim();
    if (!/^[!！]/.test(t)) return null;        // "!" 없는 일반 채팅(이모티콘/잡담) → 참여·오답 집계 제외
    const body = t.replace(/^[!！]+\s*/, "").trim();
    return body || null;                        // "!"만 친 경우도 제외
  }

  /** 퀴즈 라운드 세팅 — 현재 문제의 정답 사전을 브릿지에 주입.
   *  answers: 표시 정답 + 멀티답 전부 (mcq면 보기텍스트 + 정답번호 문자열 포함). */
  setQuizRound(roundKey, answers, type, choices, endsAt) {
    this.mode = "quiz";
    this.currentRoundKey = roundKey;
    this.roundEndsAt = endsAt ? new Date(endsAt) : null;
    const exact = new Set(), loose = new Set();
    for (const a of (answers || [])) {
      const n = this._normAns(a); if (n) { exact.add(n); loose.add(this._normLoose(a)); }
    }
    this.quizAnswers = [...exact];
    this.quizAnswersLoose = [...loose];
    this.quizType = type || "short";
    this.quizChoices = Array.isArray(choices) ? choices : [];
    this._prevSolverIds = new Set(this.quizSolvers.keys()); // 직전 문제 정답자(콤보 판정)
    this.quizQuestionCount++;
    this.quizSolvers = new Map();
    this.quizAnsweredIds = new Set();
    this.quizAttempts = new Map();
    // 객관식은 보기 찍기(브루트포스) 방지 위해 1회만, 그 외(주관식/소리/영상)는 맞출 때까지 허용
    this.quizAttemptLimit = (this.quizType === "mcq") ? 1 : 0;
    this.quizRoundStartAt = Date.now();
    this.quizCollecting = true;      // 이 순간부터 집계 시작
    this._quizSolveOrder = 0;
    console.log(`[CHAT_BRIDGE:${this.roomCode}] 🧩 퀴즈 라운드: key=${roundKey} type=${this.quizType} 정답수=${this.quizAnswers.length} 시도제한=${this.quizAttemptLimit || "무제한"} 마감=${endsAt || "없음"}`);
  }

  /** 집계 중단 — 정답공개(reveal) 전환/타이머 만료 시 호출. 보드 데이터는 유지(표시용). */
  closeQuizRound() {
    this.quizCollecting = false;
    console.log(`[CHAT_BRIDGE:${this.roomCode}] 🛑 퀴즈 집계 종료: key=${this.currentRoundKey} 정답 ${this.quizSolvers.size}/${this.quizAnsweredIds.size}`);
  }

  /** 개별 퀴즈 채팅 정답 처리 */
  _processQuizMsg(senderId, nickname, content, messageTime, userRole) {
    if (!this.currentRoundKey) return;
    if (!this.quizCollecting) return;                                   // reveal 전환/집계 종료 시 무시
    if (this.roundEndsAt && Date.now() > this.roundEndsAt.getTime()) {  // 타이머 만료 → 자동 종료
      this.quizCollecting = false;
      return;
    }

    // ★ "!" 접두사 게이트: "!정답"만 집계. 일반 잡담/이모티콘 도배는 참여·오답에서 완전 제외.
    //   (대기업 방송 노이즈 차단 — 하꼬 방송이면 사실상 영향 없음)
    const ans = this._stripQuizPrefix(content);
    if (ans == null) return;
    content = ans;

    const id = senderId || `anon_${nickname || "익명"}`;

    // 총 참여 집계 ("!"로 답을 1회라도 친 사람 — 정답 여부 무관)
    this.quizAnsweredIds.add(id);
    this.quizAllParticipants.add(id);

    // 이미 이번 라운드 정답자면 중복 처리 안 함
    if (this.quizSolvers.has(id)) return;

    // 시도 제한 — 객관식(1회): 보기 찍기 방지. 그 외: 무제한(정답 맞출 때까지)
    const att = this.quizAttempts.get(id) || 0;
    if (this.quizAttemptLimit > 0 && att >= this.quizAttemptLimit) return;
    this.quizAttempts.set(id, att + 1);

    const norm = this._normAns(content);
    if (!norm) return;
    let correct = this.quizAnswers.includes(norm);
    if (!correct) correct = this.quizAnswersLoose.includes(this._normLoose(content));
    if (!correct) return;

    const order = ++this._quizSolveOrder;
    const ms = this.quizRoundStartAt ? (Date.now() - this.quizRoundStartAt) : 0;

    // 세션 누적 점수 (+선착 보너스: 1등 +2, 그 외 +1)
    const sc = this.quizScores.get(id) || { nickname: nickname || "익명", score: 0, solves: 0, streak: 0, maxStreak: 0 };
    sc.nickname = nickname || sc.nickname;
    sc.solves += 1;
    sc.score += (order === 1 ? 2 : 1);
    // 콤보: 직전 문제도 맞혔으면 연속 +1, 아니면 1부터
    sc.streak = this._prevSolverIds.has(id) ? (sc.streak || 0) + 1 : 1;
    sc.maxStreak = Math.max(sc.maxStreak || 0, sc.streak);
    this.quizScores.set(id, sc);

    // 세션 최단 반응속도 기록 갱신
    let newRecord = false;
    if (this.quizFastestMs == null || ms < this.quizFastestMs) {
      this.quizFastestMs = ms; this.quizFastestNick = nickname || "익명"; newRecord = true;
    }
    this.quizSolvers.set(id, { nickname: nickname || "익명", ms, order, streak: sc.streak, record: newRecord });

    this._quizLogCount++;
    if (this._quizLogCount <= 30 || this._quizLogCount % 50 === 0) {
      console.log(`[CHAT_BRIDGE:${this.roomCode}] ✅ 정답 #${order} ${nickname}(${id}) ${ms}ms "${content.trim().slice(0, 30)}" | round=${this.currentRoundKey}`);
    }
  }

  /** 퀴즈 보드 조회 — 이번 문제 정답자(순서) + 세션 누적 순위 */
  getQuizBoard() {
    const solvers = [...this.quizSolvers.values()].sort((a, b) => a.order - b.order);
    const leaderboard = [...this.quizScores.values()]
      .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
    return {
      mode: "quiz",
      roundKey: this.currentRoundKey,
      collecting: this.quizCollecting,                 // 현재 집계 중 여부
      roundAnswered: this.quizAnsweredIds.size,        // 이번 문제에 답한 시청자 수
      roundCorrect: this.quizSolvers.size,             // 이번 문제 정답자 수
      totalParticipants: this.quizAllParticipants.size, // 세션 누적 참여 unique
      questionCount: this.quizQuestionCount,           // 세션 출제 문항 수
      solvers,                                          // 이번 문제 정답자 [{nickname,ms,order,streak,record}]
      leaderboard,                                      // 누적 [{nickname,score,solves,maxStreak}]
      mvp: leaderboard[0] || null,                      // 누적 1위(MVP)
      fastest: this.quizFastestMs == null ? null : { ms: this.quizFastestMs, nickname: this.quizFastestNick }, // 최단 반응속도
    };
  }

  /** 연결 해제 */
  disconnect() {
    this._stopPing();
    if (this.ws) {
      try { this.ws.close(); } catch (e) {}
      this.ws = null;
    }
    this.sessionKey = null;
    this.currentRoundKey = null;
    this.roundEndsAt = null;
    this.votes.clear();
    this.mode = "vote";
    this.quizSolvers?.clear?.();
    this.quizAnsweredIds?.clear?.();
    this.quizScores?.clear?.();
    this.quizAllParticipants?.clear?.();
    if (this.status !== "error") this.status = "stopped";
    console.log(`[CHAT_BRIDGE:${this.roomCode}] 연결 해제됨`);
  }
}

// ============================================================
// SoopChatBridge — SOOP(숲) 방송 채팅 연결 (공식 API 없음 → WS 프로토콜)
//  ⚠️ 비공식 프로토콜: 실제 방송 라이브 테스트로 필드 인덱스/핸드셰이크 검증 필요.
//  퀴즈 채점 로직은 QuizScoringMixin으로 ChatBridge와 공유.
// ============================================================
const SOOP_ESC = "\x1b\t";        // 패킷 헤더 (ESC + TAB)
const SOOP_SEP = "\f";            // 0x0c 필드 구분자
function _soopPacket(svc, args) {
  const body = SOOP_SEP + (args || []).join(SOOP_SEP) + SOOP_SEP;
  // byte length (UTF-8) 기준
  const len = Buffer.byteLength(body, "utf8");
  return SOOP_ESC + String(svc).padStart(4, "0") + String(len).padStart(6, "0") + "00" + body;
}

class SoopChatBridge {
  constructor(roomCode, bjId, bno) {
    this.roomCode = roomCode;
    this.bjId = bjId;
    this.bno = bno || null;
    this.bjNick = null;   // 방송정보 API에서 채움 (BJNICK)
    this.title = null;    // 방송 제목 (TITLE)
    this.ws = null;
    this.status = "idle";
    this.errorCode = null;
    this.errorMsg = null;
    this.subscribed = false;
    this.totalMessagesProcessed = 0;
    this.connectedAt = null;
    this.lastEventAt = null;
    this._pingTimer = null;
    this._chatEventLog = [];
    this._rawDumpCount = 0;
    // ★ /chat-audience/votes 엔드포인트가 참조하는 필드들 (ChatBridge와 인터페이스 맞춤 — 500 방지)
    this._allEventNames = new Set();
    this._sioEventCount = 0;
    this._nonEioFrameCount = 0;
    this.rawFrameCount = 0;
    this.sessionKey = null;
    this.subscribeError = null;
    // 모드 (ChatBridge와 동일): "vote"(월드컵 !1/!2) | "quiz"(채팅 정답)
    this.mode = "vote";
    this.votes = new Map();          // 월드컵 투표: senderId → { choice, nickname, timestamp }
    this._voteLogCount = 0;
    // 퀴즈 상태 (ChatBridge와 동일 인터페이스)
    this.currentRoundKey = null;
    this.roundEndsAt = null;
    this.quizAnswers = [];
    this.quizAnswersLoose = [];
    this.quizType = null;
    this.quizChoices = [];
    this.quizRoundStartAt = null;
    this._quizSolveOrder = 0;
    this.quizSolvers = new Map();
    this.quizAnsweredIds = new Set();
    this.quizScores = new Map();
    this.quizAllParticipants = new Set();
    this.quizAttempts = new Map();
    this.quizAttemptLimit = 0;
    this.quizCollecting = false;
    this._prevSolverIds = new Set();
    this.quizFastestMs = null;
    this.quizFastestNick = null;
    this.quizQuestionCount = 0;
    this._quizLogCount = 0;
  }

  async connect() {
    this.status = "connecting";
    // 1) 방송 정보 API → 채팅 서버 주소/번호/토큰
    let info;
    try {
      info = await this._fetchLiveInfo();
    } catch (e) {
      this.status = "error"; this.errorCode = "SOOP_INFO_FAILED"; this.errorMsg = e.message;
      throw e;
    }
    if (!info || !info.CHDOMAIN || !info.CHATNO) {
      this.status = "error"; this.errorCode = "SOOP_NO_CHANNEL";
      throw new Error("SOOP 채팅 서버 정보를 못 받았어요 (방송 중이 아니거나 비공개)");
    }
    this._info = info;
    // 2) WS 접속
    const port = String(Number(info.CHPT) + 1); // SOOP: CHPT+1이 WS 포트(일반적)
    const wsUrl = `wss://${info.CHDOMAIN}:${port}/Websocket/${this.bjId}`;
    console.log(`[SOOP:${this.roomCode}] WS 접속: ${wsUrl} CHATNO=${info.CHATNO}`);
    await new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.ws = new WebSocket(wsUrl, ["chat"], { handshakeTimeout: 10000 });
      } catch (e) { return reject(e); }
      this.ws.on("open", () => {
        this.status = "connected"; this.connectedAt = new Date();
        // LOGIN (svc 1) → JOIN (svc 2)
        try {
          this.ws.send(_soopPacket(1, ["", "", "16"]));
          setTimeout(() => {
            try { this.ws.send(_soopPacket(2, [info.CHATNO, "", "", "", "16"])); this.subscribed = true; } catch (e) {}
          }, 400);
          this._startPing();
        } catch (e) { console.warn(`[SOOP:${this.roomCode}] handshake 송신 오류:`, e.message); }
        if (!settled) { settled = true; resolve(); }
      });
      this.ws.on("message", (buf) => this._onFrame(buf));
      this.ws.on("error", (e) => {
        console.warn(`[SOOP:${this.roomCode}] WS error:`, e.message);
        this.errorCode = "SOOP_WS_ERROR"; this.errorMsg = e.message;
        if (!settled) { settled = true; reject(e); }
      });
      this.ws.on("close", () => { this.status = "stopped"; this._stopPing(); if (this.dwHooks?.onClose) { try { this.dwHooks.onClose(); } catch (_) {} } });
    });
    return { ok: true };
  }

  async _fetchLiveInfo() {
    // SOOP 방송 정보 API (player_live_api). bno 있으면 함께 전달.
    const url = "https://live.sooplive.co.kr/afreeca/player_live_api.php";
    const form = new URLSearchParams();
    form.set("bid", this.bjId);
    form.set("type", "live");
    form.set("player_type", "html5");
    if (this.bno) form.set("bno", this.bno);
    const resp = await fetch(url + `?bjid=${encodeURIComponent(this.bjId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Referer": `https://play.sooplive.com/${this.bjId}` },
      body: form.toString(),
    });
    const txt = await resp.text();
    let json; try { json = JSON.parse(txt); } catch { throw new Error("SOOP API 응답 파싱 실패: " + txt.slice(0, 120)); }
    const ch = json.CHANNEL || json.channel || {};
    // ★ 스트리머 식별용 — BJ 닉네임/방송제목 캡처 (있을 때만)
    this.bjNick = ch.BJNICK || ch.BJNICKNAME || ch.bj_nick || this.bjNick || null;
    this.title = ch.TITLE || ch.title || this.title || null;
    console.log(`[SOOP:${this.roomCode}] live info: RESULT=${ch.RESULT} CHDOMAIN=${ch.CHDOMAIN} CHPT=${ch.CHPT} CHATNO=${ch.CHATNO} BJNICK=${this.bjNick || "?"}`);
    return ch;
  }

  _onFrame(buf) {
    this.lastEventAt = new Date();
    this.totalMessagesProcessed = (this.totalMessagesProcessed || 0);
    let str;
    try { str = Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf); } catch { return; }
    if (this._rawDumpCount < 20) { this._rawDumpCount++; console.log(`[SOOP:${this.roomCode}] frame#${this._rawDumpCount}: ${str.slice(0, 200).replace(/\f/g, "|")}`); }
    // 패킷 헤더 확인
    if (!str.startsWith(SOOP_ESC)) return;
    const svc = str.slice(2, 6);
    const body = str.slice(14); // ESC(2)+svc(4)+len(6)+"00"(2) = 14
    const fields = body.split(SOOP_SEP);
    // (플듀 대전쟁 전용) 별풍선: svc "0018" — 대전쟁이 연결한 브릿지(dwHooks)일 때만 처리, 다른 모드는 그대로 무시
    //   알려진 배치: [1]=BJ아이디 [2]=보낸사람 아이디 [3]=보낸사람 닉네임 [4]=개수 (⚠️ 비공식 — 실방송 로그로 확인)
    if (svc === "0018") {
      if (!this.dwHooks?.onDonation) return;
      if ((this._balloonLog = (this._balloonLog || 0) + 1) <= 10) console.log(`[SOOP:${this.roomCode}] 별풍선 원본#${this._balloonLog}: ${body.slice(0, 200).replace(/\f/g, "|")}`);
      let i = fields.findIndex((f, k) => k > 0 && String(f).toLowerCase() === String(this.bjId).toLowerCase());
      if (i < 0) i = 1;
      const cnt = String(fields[i + 3] || "").trim();
      if (!/^\d{1,6}$/.test(cnt)) { console.warn(`[SOOP:${this.roomCode}] 별풍선 개수 못 읽음: ${body.slice(0, 160).replace(/\f/g, "|")}`); return; }
      const uid = String(fields[i + 1] || "").replace(/\(\d+\)$/, "");
      try { this.dwHooks.onDonation({ channelId: this.bjId, donatorChannelId: uid || null, donatorNickname: fields[i + 2] || null, balloons: Number(cnt), donationText: "" }); } catch (e) { console.warn("[SOOP] dw balloon hook", e.message); }
      return;
    }
    // CHAT 메시지: svc "0005" (일반 채팅). ⚠️ 필드 인덱스는 실측 검증 필요.
    if (svc === "0005") {
      // 일반적으로: fields[1]=메시지, fields[6]=닉네임, fields[2]=userId (버전마다 다름)
      const message = fields[1] || "";
      if (!message) return;
      this.totalMessagesProcessed++;
      // [최적화 2026-06-15] "!" 조기 게이트 — vote(!1/!2)·quiz(!정답) 모두 선행 "!" 필수.
      //   "!" 없는 일반 채팅은 닉/유저ID 추출·핸들러 호출 없이 즉시 버림 (대기업 방송 CPU 부담↓).
      //   기준은 하류(_processVoteMsg/_stripQuizPrefix: trim 후 ^!)과 동일 → "!" 메시지는 안 빠짐.
      if (!/^\s*[!！]/.test(message)) return;
      const userId = fields[2] || fields[5] || "";
      const nickname = fields[6] || fields[3] || "익명";
      const id = userId || nickname;
      if (this.dwHooks?.onChat) { try { this.dwHooks.onChat({ content: message, senderChannelId: id, profile: { nickname } }); } catch (_) {} return; }
      if (this.mode === "lifebc") this._processLifebcMsg(id, nickname, message);
      else if (this.mode === "mafia") this._processMafiaMsg(id, nickname, message);
      else if (this.mode === "bingo") this._processBingoMsg(id, nickname, message);
      else if (this.mode === "omok") this._processOmokMsg(id, nickname, message, Date.now());
      else if (this.mode === "quiz") this._processQuizMsg(id, nickname, message, Date.now(), "viewer");
      else this._processVoteMsg(id, nickname, message, Date.now());
    }
  }

  _startPing() {
    this._stopPing();
    // SOOP keepalive: svc 0 빈 패킷 (약 1분)
    this._pingTimer = setInterval(() => {
      try { this.ws?.readyState === 1 && this.ws.send(_soopPacket(0, [])); } catch (e) {}
    }, 50000);
  }
  _stopPing() { if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; } }

  // ── 월드컵 투표 (ChatBridge와 동일 인터페이스) ──
  setRound(roundKey, endsAt, maxChoice) {
    this.mode = "vote";
    this.currentRoundKey = roundKey;
    this.roundEndsAt = endsAt ? new Date(endsAt) : null;
    this.maxChoice = Math.max(2, Math.min(9, parseInt(maxChoice) || 2));
    this.votes.clear();
    console.log(`[SOOP:${this.roomCode}] 🗳 투표 라운드: ${roundKey}`);
  }
  _processVoteMsg(senderId, nickname, content, messageTime) {
    if (!this.currentRoundKey) return;
    if (this.roundEndsAt && Date.now() > this.roundEndsAt.getTime()) return;
    const m = String(content).trim().match(/^!([1-9])$/);
    if (!m || parseInt(m[1]) > (this.maxChoice || 2)) return;
    const id = senderId || `anon_${nickname}`;
    this.votes.set(id, { choice: parseInt(m[1]), nickname: nickname || "익명", timestamp: messageTime, role: "viewer" });
    this._voteLogCount++;
  }
  getAggregates() {
    let left = 0, right = 0;
    const recentVoters = [], counts = new Array(this.maxChoice || 2).fill(0);
    for (const [, v] of this.votes) {
      if (v.choice >= 1 && v.choice <= counts.length) counts[v.choice - 1]++;
      if (v.choice === 1) left++; else right++;
      recentVoters.push({ nickname: v.nickname, choice: v.choice, timestamp: v.timestamp });
    }
    recentVoters.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return { counts, left, right, total: left + right, recentVoters: recentVoters.slice(0, 20) };
  }

  disconnect() {
    this._stopPing();
    if (this.ws) { try { this.ws.close(); } catch (e) {} this.ws = null; }
    this.quizCollecting = false;
    this.votes?.clear?.();
    this.quizSolvers?.clear?.(); this.quizAnsweredIds?.clear?.(); this.quizScores?.clear?.(); this.quizAllParticipants?.clear?.();
    if (this.status !== "error") this.status = "stopped";
    console.log(`[SOOP:${this.roomCode}] 연결 해제`);
  }
}

// 퀴즈 채점 믹스인 → SoopChatBridge에 적용 (ChatBridge는 인라인 정의라 무수정)
const QuizScoringMixin = {
  // (getAggregates는 SoopChatBridge 클래스에 실제 구현이 있어 믹스인에서 제거 — Object.assign 덮어쓰기 방지)
  _normAns(s) { if (s == null) return ""; return String(s).toLowerCase().replace(/\s+/g, ""); },
  _normLoose(s) { return this._normAns(s).replace(/[!?.,~\-_'"’“”·・…！？。、（）()\[\]【】♥♡☆★]/g, ""); },
  // 채팅 정답 접두사 검사: "!정답"만 집계 대상. 본문 반환, 없으면 null.
  _stripQuizPrefix(s) {
    const t = String(s == null ? "" : s).trim();
    if (!/^[!！]/.test(t)) return null;
    const body = t.replace(/^[!！]+\s*/, "").trim();
    return body || null;
  },
  setQuizRound(roundKey, answers, type, choices, endsAt) {
    this.mode = "quiz"; this.currentRoundKey = roundKey; this.roundEndsAt = endsAt ? new Date(endsAt) : null;
    const exact = new Set(), loose = new Set();
    for (const a of (answers || [])) { const n = this._normAns(a); if (n) { exact.add(n); loose.add(this._normLoose(a)); } }
    this.quizAnswers = [...exact]; this.quizAnswersLoose = [...loose];
    this.quizType = type || "short"; this.quizChoices = Array.isArray(choices) ? choices : [];
    this._prevSolverIds = new Set(this.quizSolvers.keys()); this.quizQuestionCount++;
    this.quizSolvers = new Map(); this.quizAnsweredIds = new Set(); this.quizAttempts = new Map();
    this.quizAttemptLimit = (this.quizType === "mcq") ? 1 : 0;
    this.quizRoundStartAt = Date.now(); this.quizCollecting = true; this._quizSolveOrder = 0;
  },
  closeQuizRound() { this.quizCollecting = false; },
  _processQuizMsg(senderId, nickname, content, messageTime, userRole) {
    if (!this.currentRoundKey || !this.quizCollecting) return;
    if (this.roundEndsAt && Date.now() > this.roundEndsAt.getTime()) { this.quizCollecting = false; return; }
    // ★ "!" 접두사 게이트: "!정답"만 집계. 일반 잡담/이모티콘 도배는 참여·오답에서 제외.
    const ans = this._stripQuizPrefix(content);
    if (ans == null) return;
    content = ans;
    const id = senderId || `anon_${nickname || "익명"}`;
    this.quizAnsweredIds.add(id); this.quizAllParticipants.add(id);
    if (this.quizSolvers.has(id)) return;
    const att = this.quizAttempts.get(id) || 0;
    if (this.quizAttemptLimit > 0 && att >= this.quizAttemptLimit) return;
    this.quizAttempts.set(id, att + 1);
    const norm = this._normAns(content); if (!norm) return;
    let correct = this.quizAnswers.includes(norm);
    if (!correct) correct = this.quizAnswersLoose.includes(this._normLoose(content));
    if (!correct) return;
    const order = ++this._quizSolveOrder;
    const ms = this.quizRoundStartAt ? (Date.now() - this.quizRoundStartAt) : 0;
    const sc = this.quizScores.get(id) || { nickname: nickname || "익명", score: 0, solves: 0, streak: 0, maxStreak: 0 };
    sc.nickname = nickname || sc.nickname; sc.solves += 1; sc.score += (order === 1 ? 2 : 1);
    sc.streak = this._prevSolverIds.has(id) ? (sc.streak || 0) + 1 : 1; sc.maxStreak = Math.max(sc.maxStreak || 0, sc.streak);
    this.quizScores.set(id, sc);
    let newRecord = false;
    if (this.quizFastestMs == null || ms < this.quizFastestMs) { this.quizFastestMs = ms; this.quizFastestNick = nickname || "익명"; newRecord = true; }
    this.quizSolvers.set(id, { nickname: nickname || "익명", ms, order, streak: sc.streak, record: newRecord });
  },
  getQuizBoard() {
    const solvers = [...this.quizSolvers.values()].sort((a, b) => a.order - b.order);
    const leaderboard = [...this.quizScores.values()].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
    return {
      mode: "quiz", roundKey: this.currentRoundKey, collecting: this.quizCollecting,
      roundAnswered: this.quizAnsweredIds.size, roundCorrect: this.quizSolvers.size,
      totalParticipants: this.quizAllParticipants.size, questionCount: this.quizQuestionCount,
      solvers, leaderboard, mvp: leaderboard[0] || null,
      fastest: this.quizFastestMs == null ? null : { ms: this.quizFastestMs, nickname: this.quizFastestNick },
    };
  },
};
Object.assign(SoopChatBridge.prototype, QuizScoringMixin);

// ============================================================
// 오목 스트리머 모드 좌표 투표 믹스인 — 시청자가 채팅에 "!h8" 처럼 칸을 고르면 칸별 표 수 집계
//  - mode="omok" 일 때만 동작 (오목 방송 페이지가 /chat-audience/omok-round 를 부른 방만). 월드컵·퀴즈 경로는 그대로
//  - 한 사람 한 표, 다시 치면 마지막 칸으로 바뀜. 판 밖·이미 돌 있는 칸은 무시(앞의 표 유지)
//  - 칸별 표 수는 Map 카운터로 바로 갱신 → 대형 방송에서도 조회는 칸 수(최대 625)만큼만
// ============================================================
const OMOK_COLS = "abcdefghijklmnopqrstuvwxy";   // 최대 25칸
// 한/영 키가 한글인 채로 치면 "!h8" → "!ㅗ8" 이 됨 → 두벌식 자판 위치대로 영문으로 되돌림
const OMOK_KO_KEYS = { "ㅁ": "a", "ㅠ": "b", "ㅊ": "c", "ㅇ": "d", "ㄷ": "e", "ㄹ": "f", "ㅎ": "g", "ㅗ": "h", "ㅑ": "i", "ㅓ": "j", "ㅏ": "k", "ㅣ": "l", "ㅡ": "m", "ㅜ": "n", "ㅐ": "o", "ㅔ": "p", "ㅂ": "q", "ㄱ": "r", "ㄴ": "s", "ㅅ": "t", "ㅕ": "u", "ㅍ": "v", "ㅈ": "w", "ㅌ": "x", "ㅛ": "y" };
function _parseOmokCell(content, size) {
  let t = String(content == null ? "" : content).replace(/[ㄱ-ㅣ]/g, (c) => OMOK_KO_KEYS[c] || c).normalize("NFKC").trim();
  if (!/^[!！]/.test(t)) return -1;
  t = t.replace(/^[!！]+/, "").replace(/[\s,.\-_]/g, "").toLowerCase();
  if (!t || t.length > 3) return -1;
  let m = t.match(/^([a-y])(\d{1,2})$/), col, row;
  if (m) { col = OMOK_COLS.indexOf(m[1]); row = parseInt(m[2], 10); }
  else { m = t.match(/^(\d{1,2})([a-y])$/); if (!m) return -1; col = OMOK_COLS.indexOf(m[2]); row = parseInt(m[1], 10); }
  if (col < 0 || col >= size || !(row >= 1 && row <= size)) return -1;
  return (row - 1) * size + col;   // 1행 = 판 맨 위
}
const OmokVoteMixin = {
  setOmokRound(roundKey, size, occupied, endsAt) {
    this.mode = "omok";
    this.currentRoundKey = roundKey;
    this.roundEndsAt = endsAt ? new Date(endsAt) : null;
    this.omokSize = size;
    this.omokOccupied = new Set(occupied);
    this.omokVotes = new Map();     // voterId → { cell, nickname, t }
    this.omokCounts = new Map();    // cell → 표 수
    this.omokRecent = [];           // 최근 표 (화면 흐름 표시용, 최대 12)
    this.omokCollecting = true;
    this.omokSeen = 0; this.omokRejected = [];
    this.omokParticipants = this.omokParticipants || new Set();
  },
  closeOmokRound() { this.omokCollecting = false; },
  _processOmokMsg(senderId, nickname, content, messageTime) {
    if (!this.omokCollecting || !this.omokVotes) return;
    if (this.roundEndsAt && Date.now() > this.roundEndsAt.getTime()) return;
    const cell = _parseOmokCell(content, this.omokSize);
    this.omokSeen = (this.omokSeen || 0) + 1;   // 이번 차례에 들어온 "!" 채팅 수 (화면에서 채팅이 오는지 확인용)
    if (cell < 0 || this.omokOccupied.has(cell)) {
      (this.omokRejected ||= []).push({ nickname: String(nickname || "익명").slice(0, 20), text: String(content || "").trim().slice(0, 20), why: cell < 0 ? "좌표 아님" : "이미 돌 있음" });
      if (this.omokRejected.length > 6) this.omokRejected.shift();
      return;
    }
    const id = senderId || `anon_${nickname || "익명"}`;
    const prev = this.omokVotes.get(id);
    if (prev && prev.cell === cell) return;
    if (prev) { const n = (this.omokCounts.get(prev.cell) || 1) - 1; if (n > 0) this.omokCounts.set(prev.cell, n); else this.omokCounts.delete(prev.cell); }
    this.omokCounts.set(cell, (this.omokCounts.get(cell) || 0) + 1);
    this.omokVotes.set(id, { cell, nickname: nickname || "익명", t: messageTime || Date.now() });
    if (this.omokParticipants.size < 100000) this.omokParticipants.add(id);
    this.omokRecent.push({ nickname: String(nickname || "익명").slice(0, 20), cell });
    if (this.omokRecent.length > 12) this.omokRecent.shift();
  },
  getOmokVotes() {
    const counts = [...(this.omokCounts || new Map()).entries()].map(([cell, n]) => ({ cell, n })).sort((a, b) => b.n - a.n || a.cell - b.cell);
    return {
      mode: "omok", roundKey: this.currentRoundKey, collecting: !!this.omokCollecting, size: this.omokSize || null,
      total: this.omokVotes ? this.omokVotes.size : 0, counts: counts.slice(0, 120),
      recent: (this.omokRecent || []).slice().reverse(), seen: this.omokSeen || 0, rejected: (this.omokRejected || []).slice().reverse(),
      chatMsgs: this.totalMessagesProcessed || 0, participants: this.omokParticipants ? this.omokParticipants.size : 0,
    };
  },
};
Object.assign(ChatBridge.prototype, OmokVoteMixin);
Object.assign(SoopChatBridge.prototype, OmokVoteMixin);

// ── 인생 방송국: 채팅 "!1" ~ "!6" → lifebc-broadcast 의 현재 투표/예측에 1표 ──
const LifebcVoteMixin = {
  setLifebc(bcId, platform) { this.mode = "lifebc"; this.lbcId = bcId; this.lbcPlatform = platform || "chat"; this.lbcSeen = 0; this.lbcVotes = 0; this.lbcRecent = []; },
  _processLifebcMsg(senderId, nickname, content) {
    const t = String(content == null ? "" : content).normalize("NFKC").trim();
    const m = t.match(/^[!！]\s*([1-6])\s*$/);
    if (!m) { // 사건 카드: !고백 철수 영희 · !응원 철수 (채팅 계정마다 포인트)
      const c = t.match(/^[!！]\s*(\S+)\s+(\S+)(?:\s+(\S+))?\s*$/); const card = c && CHAT_CARD[c[1].toLowerCase()];
      if (card) { const id = senderId || `anon_${nickname || "익명"}`; const r = lbcChatCard(this.lbcId, `c:${this.lbcPlatform}:${id}`, String(nickname || "익명").slice(0, 16), card, c[2], c[3] || ""); if (r?.ok) { this.lbcCards = (this.lbcCards || 0) + 1; } }
      return;
    }
    this.lbcSeen = (this.lbcSeen || 0) + 1;
    const id = senderId || `anon_${nickname || "익명"}`;
    const r = lbcChatVote(this.lbcId, `c:${this.lbcPlatform}:${id}`, Number(m[1]));
    if (r && !r.dup) { this.lbcVotes = (this.lbcVotes || 0) + 1; this.lbcRecent.push({ nickname: String(nickname || "익명").slice(0, 20), n: Number(m[1]) }); if (this.lbcRecent.length > 8) this.lbcRecent.shift(); }
  },
};
Object.assign(ChatBridge.prototype, LifebcVoteMixin);
Object.assign(SoopChatBridge.prototype, LifebcVoteMixin);
// ── 플듀 마피아: 채팅 !예측·!승리·!번호(배심원)·!사건·!이벤트·!봉인 → mafia.js (참가자 처형 투표와 분리) · 12-15 되살림 ──
const MafiaChatMixin = {
  setMafia(code, platform) { this.mode = "mafia"; this.mfCode = String(code).toUpperCase(); this.mfPlatform = platform || "chat"; this.mfSeen = 0; this.mfOk = 0; },
  _processMafiaMsg(senderId, nickname, content) {
    if (!/^\s*[!！]/.test(String(content || ""))) return;
    this.mfSeen = (this.mfSeen || 0) + 1;
    const id = senderId || `anon_${nickname || "익명"}`;
    const r = mfChatCommand(this.mfCode, `c:${this.mfPlatform}:${id}`, String(nickname || "익명").slice(0, 16), content);
    if (r?.ok && !r.dup) this.mfOk = (this.mfOk || 0) + 1;
  },
};
Object.assign(ChatBridge.prototype, MafiaChatMixin);
Object.assign(SoopChatBridge.prototype, MafiaChatMixin);
// 인생 방송국 후원 방송 모드: 이미 연결된 채팅 다리에 후원 받기를 붙임 (대전쟁과 같은 후원 통로 dwHooks.onDonation 사용)
//   onChat은 안 넣음 → 채팅 투표·카드는 원래 길 그대로. 다른 게임 모드엔 영향 없음 (이 방송이 후원 모드일 때만 호출)
async function _lbcAttachDonation(bridge, bcId, plat) {
  bridge.dwHooks = { onDonation: (data) => { try { lbcDonation(bcId, plat, data); } catch (e) { console.warn("[lbc] donation", e.message); } } };
  bridge.lbcDon = true;
  if (plat === "soop" || plat === "twitch") { bridge.donationSubscribed = true; bridge.donationError = null; return; } // 별풍선은 채팅방 신호로 들어옴 (비공식)
  bridge.wantDonation = true; // 다시 연결될 때도 자동으로 후원 구독
  if (!bridge.sessionKey) return; // 아직 연결 전이면 연결될 때 구독됨
  try { if (bridge instanceof CimeChatBridge) await bridge._subscribeDonationCime(); else await bridge._subscribeDonationChzzk(); }
  catch (e) { bridge.donationSubscribed = false; bridge.donationError = e.message; }
}

// ── 빙고 시청자 참여: 채팅 "!a1 !b3 c4" → 그 시청자가 '나도 해당'이라고 고른 칸들 (한 사람 한 칸에 1표, 여러 칸 가능)
//    "!취소" / "!초기화" → 그 시청자가 고른 칸 전부 지움. 좌표는 오목과 같음: 글자 = 열(a=왼쪽), 숫자 = 행(1=위). 한글 자판 상태로 쳐도 됨
const BingoVoteMixin = {
  setBingoRound(roundKey, grid) {
    this.mode = "bingo"; this.currentRoundKey = roundKey; this.bgGrid = Math.max(3, Math.min(5, grid | 0));
    this.bgVotes = new Map(); this.bgCounts = new Array(this.bgGrid * this.bgGrid).fill(0); this.bgRecent = []; this.bgCollecting = true; this.bgSeen = 0;
  },
  closeBingoRound() { this.bgCollecting = false; },
  _processBingoMsg(senderId, nickname, content) {
    if (!this.bgCollecting || !this.bgVotes) return;
    let t = String(content == null ? "" : content).replace(/[ㄱ-ㅣ]/g, (c) => OMOK_KO_KEYS[c] || c).normalize("NFKC").trim();
    if (!/^[!！]/.test(t)) return;
    const id = senderId || `anon_${nickname || "익명"}`, g = this.bgGrid;
    if (/^[!！]\s*(취소|초기화|reset)\s*$/i.test(t)) { const prev = this.bgVotes.get(id); if (prev) { for (const i of prev) this.bgCounts[i]--; this.bgVotes.delete(id); } return; }
    const cells = [];
    for (const tok of t.toLowerCase().replace(/[!！,]/g, " ").split(/\s+/).filter(Boolean).slice(0, 30)) {
      let m = tok.match(/^([a-e])([1-5])$/), col, row; if (m) { col = OMOK_COLS.indexOf(m[1]); row = +m[2]; } else { m = tok.match(/^([1-5])([a-e])$/); if (!m) continue; col = OMOK_COLS.indexOf(m[2]); row = +m[1]; }
      if (col < g && row <= g) cells.push((row - 1) * g + col);
    }
    if (!cells.length) return;
    this.bgSeen++;
    let set = this.bgVotes.get(id); if (!set) { set = new Set(); this.bgVotes.set(id, set); }
    const added = []; for (const i of cells) if (!set.has(i)) { set.add(i); this.bgCounts[i]++; added.push(i); }
    if (added.length) { this.bgRecent.push({ nickname: String(nickname || "익명").slice(0, 16), cells: added.map((i) => OMOK_COLS[i % g].toUpperCase() + (Math.floor(i / g) + 1)) }); if (this.bgRecent.length > 8) this.bgRecent.shift(); }
  },
  getBingoVotes() {
    return { mode: "bingo", roundKey: this.currentRoundKey, collecting: !!this.bgCollecting, grid: this.bgGrid || null, counts: (this.bgCounts || []).slice(), participants: this.bgVotes ? this.bgVotes.size : 0,
      recent: (this.bgRecent || []).slice().reverse(), seen: this.bgSeen || 0, chatMsgs: this.totalMessagesProcessed || 0 };
  },
};
Object.assign(ChatBridge.prototype, BingoVoteMixin);
Object.assign(SoopChatBridge.prototype, BingoVoteMixin);

// ============================================================
// TwitchChatBridge — Twitch 채팅 연결 (2026-12-12)
//  · Twitch 공식 채팅 서버(IRC over WebSocket)에 익명(justinfan)으로 들어가 공개 채팅을 읽음 → 계정 연동 불필요 (SOOP처럼 채널 주소만)
//  · 투표·퀴즈·오목·빙고·인생방송국 집계는 SoopChatBridge 를 상속해 그대로 재사용
//  · 후원: 비트(Bits) 응원 → 비트 1개 = 10원으로 바꿔 { payAmount } 로 넘김 (치지직과 같은 모양)
// ============================================================
const TWITCH_BIT_KRW = 10;
function _parseTwitchLogin(s) {
  const t = String(s || "").trim();
  const m = t.match(/twitch\.tv\/(?:popout\/)?([A-Za-z0-9_]{2,25})/i) || t.match(/^@?([A-Za-z0-9_]{2,25})$/);
  if (!m) return null;
  const login = m[1].toLowerCase();
  if (["videos", "directory", "settings", "subscriptions", "inventory", "wallet", "search", "p", "downloads"].includes(login)) return null;
  return login;
}
function _twitchTagVal(v) { return String(v || "").replace(/\\s/g, " ").replace(/\\:/g, ";").replace(/\\r/g, "").replace(/\\n/g, "").replace(/\\\\/g, "\\"); }
class TwitchChatBridge extends SoopChatBridge {
  constructor(roomCode, login) {
    super(roomCode, null, null);
    this.platform = "twitch";
    this.login = login;
    this.bjNick = login;          // 화면·기록 표시용 (Twitch 표시 이름은 공개 채팅으로 못 받음 → 아이디)
    this.channelId = login;
    this.roomId = null;           // ROOMSTATE 의 room-id (숫자 채널 번호)
    this._stopped = false;
    this._retry = 0;
  }
  async connect() {
    this._stopped = false;
    this.status = "connecting";
    await new Promise((resolve, reject) => {
      let settled = false;
      const done = (err) => { if (settled) return; settled = true; clearTimeout(tm); err ? reject(err) : resolve(); };
      const tm = setTimeout(() => { this.errorCode = "TWITCH_NO_CHANNEL"; done(new Error("Twitch 채널을 못 찾았어요 (채널 주소를 확인해 주세요)")); try { this.ws?.close(); } catch (_) {} }, 10000);
      try { this.ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443", { handshakeTimeout: 10000 }); }
      catch (e) { return done(e); }
      const ws = this.ws;
      ws.on("open", () => {
        try {
          ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
          ws.send("PASS SCHMOOPIIE");
          ws.send("NICK justinfan" + (10000 + Math.floor(Math.random() * 89999)));
          ws.send("JOIN #" + this.login);
        } catch (e) { done(e); }
      });
      ws.on("message", (buf) => {
        const s = Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf);
        for (const line of s.split("\r\n")) {
          if (!line) continue;
          if (line.startsWith("PING")) { try { ws.send("PONG" + line.slice(4)); } catch (_) {} continue; }
          const r = this._onLine(line);
          if (r === "joined") { this.status = "connected"; this.subscribed = true; this.connectedAt = this.connectedAt || new Date(); this._retry = 0; done(); }
          else if (r === "reconnect") { try { ws.close(); } catch (_) {} }
          else if (r === "banned") { this.errorCode = "TWITCH_CHANNEL_SUSPENDED"; done(new Error("이 Twitch 채널은 정지됐거나 없어요")); }
        }
      });
      ws.on("error", (e) => { this.errorCode = "TWITCH_WS_ERROR"; this.errorMsg = e.message; console.warn(`[TWITCH:${this.roomCode}] WS error:`, e.message); done(e); });
      ws.on("close", () => {
        if (this.ws !== ws) return;
        this.ws = null;
        if (!settled) { done(new Error("Twitch 채팅 서버 연결이 끊겼어요")); return; }
        if (this._stopped) return;
        // Twitch는 점검 때 RECONNECT 를 보내고 끊음 → 조용히 다시 들어감 (5번까지)
        if (this.status === "connected" && this._retry < 5) {
          this._retry++; this.status = "connecting";
          setTimeout(() => { if (this._stopped) return; this.connect().catch(() => { this.status = "stopped"; if (this.dwHooks?.onClose) { try { this.dwHooks.onClose(); } catch (_) {} } }); }, 1000 * this._retry);
          return;
        }
        this.status = "stopped";
        if (this.dwHooks?.onClose) { try { this.dwHooks.onClose(); } catch (_) {} }
      });
    });
    console.log(`[TWITCH:${this.roomCode}] 연결됨 #${this.login} room-id=${this.roomId || "?"}`);
    return { ok: true };
  }
  _onLine(line) {
    this.lastEventAt = new Date();
    let tags = {}, rest = line;
    if (rest[0] === "@") {
      const sp = rest.indexOf(" "); if (sp < 0) return;
      for (const kv of rest.slice(1, sp).split(";")) { const i = kv.indexOf("="); if (i > 0) tags[kv.slice(0, i)] = kv.slice(i + 1); }
      rest = rest.slice(sp + 1);
    }
    let prefix = "";
    if (rest[0] === ":") { const sp = rest.indexOf(" "); prefix = rest.slice(1, sp); rest = rest.slice(sp + 1); }
    const ti = rest.indexOf(" :");
    const head = (ti >= 0 ? rest.slice(0, ti) : rest).split(" ");
    const trailing = ti >= 0 ? rest.slice(ti + 2) : "";
    const cmd = head[0];
    if (cmd === "ROOMSTATE") { if (tags["room-id"]) this.roomId = tags["room-id"]; return "joined"; }
    if (cmd === "RECONNECT") return "reconnect";
    if (cmd === "NOTICE" && /msg_channel_suspended|msg_banned/.test(tags["msg-id"] || "")) return "banned";
    if (cmd !== "PRIVMSG") return;
    let text = trailing;
    if (text.startsWith("\u0001ACTION ")) text = text.slice(8).replace(/\u0001$/, "");
    const login = prefix.split("!")[0] || "";
    const userId = tags["user-id"] || login;
    const nickname = _twitchTagVal(tags["display-name"]) || login || "익명";
    // 비트 응원 = 후원
    const bits = Number(tags.bits);
    if (Number.isSafeInteger(bits) && bits > 0 && bits <= 1e6) {
      if (this.dwHooks?.onDonation) {
        const msg = text.replace(/(^|\s)[A-Za-z]+\d+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
        try { this.dwHooks.onDonation({ channelId: this.login, donatorChannelId: userId || null, donatorNickname: nickname, payAmount: String(bits * TWITCH_BIT_KRW), bits, donationText: msg, donationId: tags.id || null }); } catch (e) { console.warn("[TWITCH] dw bits hook", e.message); }
      }
    }
    if (!text) return;
    this.totalMessagesProcessed++;
    if (!/^\s*[!！]/.test(text)) return; // 느낌표 채팅만 (SOOP 과 같은 기준)
    if (this.dwHooks?.onChat) { try { this.dwHooks.onChat({ content: text, senderChannelId: userId, profile: { nickname } }); } catch (_) {} return; }
    if (this.mode === "lifebc") this._processLifebcMsg(userId, nickname, text);
    else if (this.mode === "mafia") this._processMafiaMsg(userId, nickname, text);
    else if (this.mode === "bingo") this._processBingoMsg(userId, nickname, text);
    else if (this.mode === "omok") this._processOmokMsg(userId, nickname, text, Date.now());
    else if (this.mode === "quiz") this._processQuizMsg(userId, nickname, text, Date.now(), "viewer");
    else this._processVoteMsg(userId, nickname, text, Date.now());
  }
  _startPing() {}
  disconnect() {
    this._stopped = true;
    if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch (_) {} }
    this.quizCollecting = false;
    this.votes?.clear?.();
    this.quizSolvers?.clear?.(); this.quizAnsweredIds?.clear?.(); this.quizScores?.clear?.(); this.quizAllParticipants?.clear?.();
    if (this.status !== "error") this.status = "stopped";
    console.log(`[TWITCH:${this.roomCode}] 연결 해제`);
  }
}


// roomCode → ChatBridge / SoopChatBridge 인스턴스
// ============================================================
// CimeChatBridge — 씨미(ci.me) OpenAPI 채팅 연결
//  치지직과 동일한 OAuth→세션→WS구독 모델. 단 WS는 평문 JSON({event,data}) +
//  {"type":"PING"} 킵얼라이브. 투표/퀴즈 집계는 ChatBridge를 상속해 그대로 재사용
//  (_processSingleChatMsg / setRound / setQuizRound / getAggregates / getQuizBoard 등).
// ============================================================
class CimeChatBridge extends ChatBridge {
  async connect() {
    this.status = "connecting";
    this.errorMsg = null;
    try {
      // (A) 세션 생성 → WebSocket URL 획득
      const sessUrl = `${CIME_API_BASE}/open/v1/sessions/auth`;
      console.log(`[CIME_BRIDGE:${this.roomCode}] 세션 요청: ${sessUrl}`);
      const sr = await fetch(sessUrl, {
        headers: { "Authorization": `Bearer ${this.accessToken}`, "Client-Id": CIME_CLIENT_ID },
      });
      const sraw = await sr.text();
      console.log(`[CIME_BRIDGE:${this.roomCode}] 세션 응답: status=${sr.status} body=${sraw.slice(0, 300)}`);
      if (!sr.ok) { this.errorCode = "CIME_SESSION_FAILED"; this.errorMsg = `${sr.status}: ${sraw.slice(0, 200)}`; throw new Error(this.errorMsg); }
      let sp = null; try { sp = JSON.parse(sraw); } catch {}
      const sc = sp?.content || sp?.data || sp || {};
      const wsUrl = sc.url || sc.websocketUrl || sc.wsUrl;
      if (!wsUrl) { this.errorCode = "CIME_NO_WS_URL"; throw new Error("세션 WS URL 없음"); }
      try { this.sessionKey = new URL(wsUrl).searchParams.get("sessionKey"); } catch {}
      console.log(`[CIME_BRIDGE:${this.roomCode}] WS=${wsUrl.slice(0, 80)} sessionKey=${this.sessionKey?.slice(0, 16)}`);

      // (B) WS 연결
      await new Promise((resolve, reject) => {
        let settled = false;
        try { this.ws = new WebSocket(wsUrl, { handshakeTimeout: 10000 }); }
        catch (e) { return reject(e); }
        this.ws.on("open", async () => {
          this.status = "connected"; this.connectedAt = new Date();
          console.log(`[CIME_BRIDGE:${this.roomCode}] WS open`);
          this._startPing();
          // (C) 채팅 이벤트 구독
          try { await this._subscribeChat(); } catch (e) { console.warn(`[CIME_BRIDGE:${this.roomCode}] 구독 예외:`, e.message); }
          if (this.wantDonation) { try { await this._subscribeDonationCime(); } catch (e) { this.donationError = e.message; } }
          if (!settled) { settled = true; resolve(); }
        });
        this.ws.on("message", (buf) => this._onCimeFrame(buf));
        this.ws.on("error", (e) => {
          console.warn(`[CIME_BRIDGE:${this.roomCode}] WS error:`, e.message);
          this.errorCode = this.errorCode || "CIME_WS_ERROR"; this.errorMsg = e.message;
          if (!settled) { settled = true; reject(e); }
        });
        this.ws.on("close", (code) => { this.status = "stopped"; this._stopPing(); console.log(`[CIME_BRIDGE:${this.roomCode}] WS close code=${code}`); });
      });

      // 진단 로그
      for (const sec of [15, 30, 60]) setTimeout(() => {
        if (this.status === "connected") {
          console.log(`[CIME_BRIDGE:${this.roomCode}] ★${sec}s rawCHAT=${this._rawDumpCount} msgs=${this.totalMessagesProcessed} votes=${this.votes.size} subscribed=${this.subscribed} ws=${this.ws?.readyState} events=[${[...this._allEventNames]}]`);
          if (this._rawDumpCount === 0 && this.subscribed) {
            console.warn(`[CIME_BRIDGE:${this.roomCode}] ⚠️ ${sec}s: 구독 성공했지만 CHAT 이벤트 0건 — 방송이 라이브인지/채팅이 올라오는지 확인 필요`);
          }
        }
      }, sec * 1000);
    } catch (err) {
      this.status = "error"; this.errorMsg = err.message;
      console.error(`[CIME_BRIDGE:${this.roomCode}] 연결 실패:`, err.message);
      this.disconnect();
      throw err;
    }
  }

  async _subscribeChat() {
    if (!this.sessionKey) { this.subscribeError = "sessionKey 없음"; this.errorCode = this.errorCode || "NO_SESSION_KEY"; return; }
    // 공식 스펙: sessionKey(쿼리)만 필수, body 없음. 구독 대상 채널은 토큰 소유자 채널로 자동.
    const url = `${CIME_API_BASE}/open/v1/sessions/events/subscribe/chat?sessionKey=${encodeURIComponent(this.sessionKey)}`;
    console.log(`[CIME_BRIDGE:${this.roomCode}] CHAT 구독 요청 (sessionKey=${this.sessionKey.slice(0, 12)}…)`);
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${this.accessToken}`, "Client-Id": CIME_CLIENT_ID },
      body: "{}",
    });
    const raw = await r.text();
    console.log(`[CIME_BRIDGE:${this.roomCode}] 구독 응답: status=${r.status} body=${raw.slice(0, 300)}`);
    let p = null; try { p = JSON.parse(raw); } catch {}
    if (p?.code && p.code !== 200) { this.errorCode = "CHAT_SUBSCRIBE_FAILED"; this.subscribeError = `code=${p.code}: ${p.message || ""}`; }
    else if (!r.ok) { this.errorCode = r.status === 403 ? "CHAT_SUBSCRIBE_SCOPE" : "CHAT_SUBSCRIBE_FAILED"; this.subscribeError = `${r.status}: ${raw.slice(0, 200)}`; }
    else { this.subscribed = true; console.log(`[CIME_BRIDGE:${this.roomCode}] ✅ CHAT 구독 성공`); }
  }

  // (플듀 대전쟁 전용) 씨미 후원 구독 — scope READ:DONATION 필요
  async _subscribeDonationCime() {
    const url = `${CIME_API_BASE}/open/v1/sessions/events/subscribe/donation?sessionKey=${encodeURIComponent(this.sessionKey || "")}`;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${this.accessToken}`, "Client-Id": CIME_CLIENT_ID }, body: "{}" });
    const raw = await r.text(); let p = null; try { p = JSON.parse(raw); } catch {}
    if (!r.ok || (p?.code && p.code !== 200)) { this.donationSubscribed = false; this.donationError = r.status === 403 ? "후원 조회 권한 없음 (씨미 앱에 READ:DONATION 권한 필요)" : `후원 구독 실패 ${r.status}: ${raw.slice(0, 120)}`; }
    else this.donationSubscribed = true;
    console.log(`[CIME_BRIDGE:${this.roomCode}] 후원 구독: ${this.donationSubscribed ? "성공" : this.donationError}`);
  }

  _onCimeFrame(buf) {
    this.rawFrameCount++;
    this.lastEventAt = new Date();
    let txt; try { txt = buf.toString("utf8"); } catch { return; }
    if (!txt) return;
    let msg = null; try { msg = JSON.parse(txt); } catch { return; }
    const list = Array.isArray(msg) ? msg : [msg];
    for (const m of list) {
      if (!m || typeof m !== "object") continue;
      const evName = m.event || m.type || "";
      if (evName) this._allEventNames.add(evName);
      if (/^donation$/i.test(evName)) { if (this.dwHooks?.onDonation) { try { this.dwHooks.onDonation(m.data != null ? m.data : m); } catch (e) { console.warn("[CIME_BRIDGE] dw donation hook", e.message); } } continue; }
      if (/^chat$/i.test(evName) || m.data?.content != null || m.content != null) {
        this._rawDumpCount++;
        const data = m.data != null ? m.data : m;
        if (!this.channelId && data && data.channelId) this.channelId = data.channelId; // 로그용 backfill
        const arr = Array.isArray(data) ? data : [data];
        for (const d of arr) { if (d && typeof d === "object") this._processSingleChatMsg(d); }
      }
    }
  }

  // ci.me 킵얼라이브: 1분마다 {"type":"PING"} (치지직 EIO "2" 핑 오버라이드)
  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) { try { this.ws.send(JSON.stringify({ type: "PING" })); } catch {} }
    }, 60000);
  }
}

const chatBridges = new Map();

// 스트리머 채팅연동 사용 로그 (운영자 admin 탭에서 확인) — 실패해도 게임 흐름엔 영향 없음
// 콘텐츠(DB) 없이 쓰는 스트리머 모드(예: 그려봐)는 종류만 프론트가 알려 줌 — 허용 목록만 저장
// 채팅 몬스터 습격 스트리머 랭킹: 화면이 보낸 채널 번호·이름 대신, 토큰으로 플랫폼에 직접 물어본 "내 채널"만 씀 (다른 스트리머 이름 사칭 막기)
async function _cmWhoAmI(platform, accessToken) {
  try {
    const url = platform === "chzzk" ? "https://openapi.chzzk.naver.com/open/v1/users/me" : platform === "cime" ? `${CIME_API_BASE}/open/v1/users/me` : null;
    if (!url || !accessToken) return null;
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, "Client-Id": platform === "chzzk" ? CHZZK_CLIENT_ID : CIME_CLIENT_ID }, signal: ctl.signal }).finally(() => clearTimeout(tm));
    if (!r.ok) return null;
    const j = await r.json(); let c = j?.content || j?.data || j; if (Array.isArray(c)) c = c[0] || {};
    const channelId = c?.channelId || c?.channel_id || null; if (!channelId) return null;
    return { channelId: String(channelId).slice(0, 100), nickname: String(c.channelName || c.nickname || "").slice(0, 30) || null };
  } catch { return null; }
}
const STREAMER_LOG_MODES = { trap: "함정 제작소 스트리머 모드", fortune: "2027 신년 운세 진단소 스트리머 모드", chatstock: "채팅 주식시장 스트리머 모드", chatrace: "채팅 경주 스트리머 모드", island: "채팅 무인도 생존 스트리머 모드", chatmon: "채팅 몬스터 습격 스트리머 모드", zero: "격리구역: 제로 스트리머 모드", rift: "운명의 균열 스트리머 모드", duowars: "플듀 운빨 대전쟁 스트리머 모드", sky: "증강 공중전 스트리머 모드", slot: "증강 슬롯 타워 스트리머 모드", wordchain: "플듀 끝말잇기 스트리머 모드", territory: "증강 땅따먹기 스트리머 모드", flick: "증강 알까기 스트리머 모드", ttfe: "증강 2048 스트리머 모드", jelly: "증강 젤리 매치 스트리머 모드", brick: "증강 벽돌깨기 스트리머 모드", baseball: "플듀 베이스볼 스트리머 모드", survival: "증강 서바이벌 아레나 스트리머 모드", fish: "증강 물고기 키우기 스트리머 모드", draw: "그려봐 스트리머 모드", omok: "오목 스트리머 모드", lifebc: "인생 방송국 스트리머 모드", lifebc_don: "인생 방송국 후원 방송 모드", mafia: "플듀 마피아 스트리머 모드", ptest: "심리테스트 시청자 참여", bingo: "빙고 시청자 참여", raising: "플듀 키우기 스트리머 모드" };
async function _logStreamerChat({ platform, channelId, nickname, contentId, roomCode, hostUserId, hostNick, contentMode }) {
  try {
    if (!platform || !channelId) return; // 식별자 없으면 기록 안 함
    let content_title = null, content_mode = null;
    // 심리테스트·빙고 시청자 참여: 그 콘텐츠 제목을 남김 (admin 「📺 스트리머」에서 무슨 테스트였는지 보이게)
    if ((contentMode === "ptest" || contentMode === "bingo") && contentId) {
      content_mode = contentMode; content_title = STREAMER_LOG_MODES[contentMode];
      try { const { data: c } = await supabaseAdmin.from(contentMode === "ptest" ? "personality_tests" : "bingos").select("title").eq("id", contentId).maybeSingle(); if (c?.title) content_title = String(c.title).slice(0, 120); } catch (_) {}
    } else if (contentId) {
      try {
        const { data: c } = await supabaseAdmin
          .from("contents").select("title, mode").eq("id", contentId).maybeSingle();
        if (c) { content_title = c.title || null; content_mode = c.mode || null; }
        else {
          const { data: t } = await supabaseAdmin
            .from("tier_templates").select("title").eq("id", contentId).maybeSingle();
          if (t) { content_title = t.title || null; content_mode = "tier"; }
        }
      } catch (_) { /* contentId 형식 오류 등 — 무시 */ }
    }
    if (!contentId && contentMode && STREAMER_LOG_MODES[contentMode]) {
      content_mode = contentMode; content_title = STREAMER_LOG_MODES[contentMode];
    }
    let host_nick = hostNick ? String(hostNick).slice(0, 20) : null;
    if (!host_nick && hostUserId) {
      try {
        const { data: p } = await supabaseAdmin
          .from("profiles").select("nickname").eq("id", hostUserId).maybeSingle();
        host_nick = p?.nickname || null;
      } catch (_) {}
    }
    await supabaseAdmin.from("streamer_chat_log").insert({
      platform,
      channel_id: channelId,
      nickname: nickname || null,
      content_id: contentId || null,
      content_title,
      content_mode,
      room_code: roomCode || null,
      host_user_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(hostUserId || "")) ? hostUserId : null, // 게스트 방장은 null
      host_nick,
    });
    console.log(`[STREAMER_LOG] ${platform} ch=${channelId} nick=${nickname || "?"} content=${content_title || "?"}`);
  } catch (e) {
    console.warn("[STREAMER_LOG] insert 실패(무시):", e.message);
  }
}

// ===== 플듀 대전쟁 스트리머 모드: 채팅·후원 연결 (대전쟁 방 코드별, 본인 토큰만 사용) =====
async function _dwLinkChat({ platform, key, accessToken, channelId, nickname, hostUserId, roomCode, onDonation, onChat, onClose, soopUrl, contentMode = "duowars" }) {
  _dwUnlinkChat(key);
  // 서버 보호: 대전쟁 방송 연결은 동시에 150개까지 (방을 여러 개 만들어 연결을 쌓는 것 막기)
  let dwCount = 0; for (const k of chatBridges.keys()) if (String(k).startsWith("dw_")) dwCount++;
  if (dwCount >= 150) return { ok: false, error: "지금 방송 연결이 너무 많아요. 잠시 뒤 다시 시도해 주세요" };
  let bridge;
  if (platform === "soop") {
    // SOOP: 공식 후원 API 없음 → 방송 주소로 공개 채팅방에 들어가 별풍선 신호를 읽음 (비공식)
    const s = String(soopUrl || "").trim();
    const m = s.match(/sooplive\.(?:com|co\.kr)\/([A-Za-z0-9_-]{3,30})(?:\/(\d{1,12}))?/i) || s.match(/^([A-Za-z0-9_-]{3,30})(?:\/(\d{1,12}))?$/);
    if (!m) return { ok: false, error: "SOOP 방송 주소 형식이 아니에요 (예: play.sooplive.com/아이디/방송번호)" };
    bridge = new SoopChatBridge(key, m[1], m[2] || null);
    bridge.dwHooks = { onDonation, onChat, onClose };
    chatBridges.set(key, bridge);
    try { await bridge.connect(); }
    catch (e) { bridge.dwHooks = null; try { bridge.disconnect(); } catch (_) {} chatBridges.delete(key); return { ok: false, error: e.message }; }
    _logStreamerChat({ platform: "soop", channelId: m[1], nickname: bridge.bjNick, roomCode, hostUserId, hostNick: nickname, contentMode });
    return { ok: true, subscribed: true, donationSubscribed: true, donationError: null, nickname: bridge.bjNick || m[1], channelId: m[1] };
  }
  if (platform === "twitch") {
    // Twitch: 계정 연동 없이 채널 주소로 공개 채팅에 들어감 (비트 1개 = 10원 후원)
    const login = _parseTwitchLogin(soopUrl);
    if (!login) return { ok: false, error: "Twitch 채널 주소 형식이 아니에요 (예: twitch.tv/아이디)" };
    bridge = new TwitchChatBridge(key, login);
    bridge.dwHooks = { onDonation, onChat, onClose };
    chatBridges.set(key, bridge);
    try { await bridge.connect(); }
    catch (e) { bridge.dwHooks = null; try { bridge.disconnect(); } catch (_) {} chatBridges.delete(key); return { ok: false, error: e.message }; }
    _logStreamerChat({ platform: "twitch", channelId: login, nickname: login, roomCode, hostUserId, hostNick: nickname, contentMode });
    return { ok: true, subscribed: true, donationSubscribed: true, donationError: null, nickname: login, channelId: login };
  }
  if (platform === "chzzk") {
    if (!CHZZK_CLIENT_ID) return { ok: false, error: "치지직 서버 설정 없음" };
    if (!channelId) return { ok: false, error: "치지직 채널 정보 없음 (다시 연동해 주세요)" };
    bridge = new ChatBridge(key, accessToken, channelId);
  } else if (platform === "cime") {
    if (!CIME_CLIENT_ID) return { ok: false, error: "씨미 서버 설정 없음" };
    bridge = new CimeChatBridge(key, accessToken, channelId || null);
  } else return { ok: false, error: "지원하지 않는 플랫폼" };
  bridge.wantDonation = true;
  bridge.dwHooks = { onDonation, onChat };
  chatBridges.set(key, bridge);
  try { await bridge.connect(); }
  catch (e) { chatBridges.delete(key); return { ok: false, error: e.message }; }
  _logStreamerChat({ platform, channelId: bridge.channelId || channelId, nickname, roomCode, hostUserId, hostNick: nickname, contentMode });
  return { ok: true, subscribed: !!bridge.subscribed, donationSubscribed: !!bridge.donationSubscribed, donationError: bridge.donationError || null, nickname, channelId: bridge.channelId || channelId || null };
}
function _dwUnlinkChat(key) {
  const b = chatBridges.get(key);
  if (b) { try { b.dwHooks = null; b.disconnect(); } catch (_) {} chatBridges.delete(key); }
}
// ★ 대전쟁 연결(키 "dw_방코드")은 대전쟁 서버만 다룸 — 공개 /chat-audience/* 주소로 끊거나 바꾸지 못하게 막음
//   (방 코드는 시청자도 알기 때문에, 막지 않으면 아무나 스트리머의 후원 연결을 끊을 수 있음)
app.use("/chat-audience", (req, res, next) => {
  const k = String(req.body?.roomCode || req.query?.room || req.query?.roomCode || "");
  if (k.startsWith("dw_")) return res.status(403).json({ ok: false, error: "FORBIDDEN" });
  next();
});

// --- POST /chat-audience/start ---
app.post("/chat-audience/start", optionalAuth, async (req, res) => {
  try {
    const { roomCode } = req.body;
    console.log(`[CHAT_AUD] POST /start roomCode=${roomCode} userId=${req.user?.id}`);
    if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM_CODE" });

    const forceNew = !!req.body.forceNew;

    // 이미 연결 중이면 상태 반환 (forceNew 시에는 항상 새로 생성)
    const existing = chatBridges.get(roomCode);
    if (!forceNew && existing && existing.status === "connected") {
      console.log(`[CHAT_AUD] /start — 이미 연결됨: ${roomCode}, subscribed=${existing.subscribed}, errorCode=${existing.errorCode || "없음"}`);
      return res.json({
        ok: true, status: "already_connected", channelId: existing.channelId,
        subscribed: existing.subscribed, errorCode: existing.errorCode || null,
        subscribeError: existing.subscribeError || null,
      });
    }
    if (forceNew) {
      console.log(`[CHAT_AUD] /start — forceNew=true, 기존 브릿지 강제 정리 후 새로 생성`);
    }

    // ★ 세션 조회 전략 (우선순위):
    //   1) 프론트에서 직접 전달한 chzzk 토큰 (sessionStorage 기반 — 서버 재시작/roomCode 변경에 강건)
    //   2) 백엔드 메모리 Map: roomCode → 전체 스캔 → userId fallback
    const userId = req.user?.id;
    const { chzzkAccessToken: frontToken, chzzkChannelId: frontChannel, chzzkExpiresAt: frontExpires } = req.body;

    let sess = null;

    // ★ 1) 프론트 토큰 우선 — 가장 신뢰할 수 있는 소스
    if (frontToken && frontChannel) {
      const expiresAt = frontExpires || (Date.now() + 86400 * 1000);
      if (expiresAt > Date.now()) {
        sess = { accessToken: frontToken, channelId: frontChannel, expiresAt, nickname: null, refreshToken: null };
        console.log(`[CHAT_AUD] /start — 프론트 토큰 사용: channelId=${frontChannel}, expires=${new Date(expiresAt).toISOString()}`);
        // ★ 백엔드 Map에도 저장 (이후 /votes 등에서 활용)
        chzzkSessions.set(roomCode, sess);
        if (userId) chzzkSessionsByUser.set(userId, sess);
      } else {
        console.warn(`[CHAT_AUD] /start — 프론트 토큰 만료: expires=${new Date(expiresAt).toISOString()}`);
      }
    }

    // ★ 2) 프론트 토큰 없으면 백엔드 Map fallback — ★반드시 "본인" 세션만 (roomCode/userId 매칭)
    //   [보안수정 2026-06-20] 이전엔 여기서 "전체 세션 스캔 → 만료 가장 늦은 아무 세션"을 집어왔다.
    //   외부 스트리머가 여러 명 연동하면(streamer-chat-log 개방) 남의 치지직 세션을 잡아
    //   채널이 뒤섞이고(=계정 꼬임), 13030의 브릿지 정리(b.channelId === sess.channelId)가
    //   진행 중인 "다른 스트리머"의 브릿지를 끊어버렸다. → 전체 스캔 완전 제거.
    //   본인 세션을 못 찾으면 NO_CHZZK_SESSION으로 재연동 유도(안전 — 남의 세션 절대 차용 안 함).
    if (!sess) {
      sess = chzzkSessions.get(roomCode);
      // userId 기반 fallback (로그인 사용자 — 본인 userId 세션만)
      if ((!sess || !sess.accessToken) && userId) {
        const userSess = chzzkSessionsByUser.get(userId);
        if (userSess && userSess.accessToken && userSess.expiresAt > Date.now()) {
          console.log(`[CHAT_AUD] /start — userId fallback 성공: userId=${userId}, channelId=${userSess.channelId}`);
          sess = userSess;
        }
      }
      if (!sess || !sess.accessToken) {
        console.log(`[CHAT_AUD] /start — roomCode=${roomCode}/userId=${userId}에 본인 세션 없음 → 재연동 필요 (남의 세션 차용 안 함)`);
      }
      if (sess && sess.accessToken) {
        chzzkSessions.set(roomCode, sess);
        if (userId) chzzkSessionsByUser.set(userId, sess);
      }
    }

    if (!sess || !sess.accessToken) {
      console.warn(`[CHAT_AUD] /start — NO_CHZZK_SESSION: roomCode=${roomCode}, userId=${userId}, frontToken=${!!frontToken}, 전체keys=[${[...chzzkSessions.keys()]}]`);
      return res.status(400).json({ ok: false, error: "NO_CHZZK_SESSION", errorCode: "NO_CHZZK_SESSION", message: "먼저 치지직 계정을 연동하세요 (방을 새로 만든 경우 치지직 재연동 필요)" });
    }

    // 토큰 만료 확인
    if (sess.expiresAt < Date.now()) {
      console.warn(`[CHAT_AUD] /start — TOKEN_EXPIRED: expiresAt=${new Date(sess.expiresAt).toISOString()}`);
      return res.status(401).json({ ok: false, error: "TOKEN_EXPIRED", errorCode: "TOKEN_EXPIRED", message: "치지직 토큰이 만료되었습니다. 다시 연동하세요" });
    }

    if (!sess.channelId) {
      console.warn(`[CHAT_AUD] /start — NO_CHANNEL_ID`);
      return res.status(400).json({ ok: false, error: "NO_CHANNEL_ID", errorCode: "NO_CHANNEL_ID", message: "치지직 채널 정보가 없습니다" });
    }

    console.log(`[CHAT_AUD] /start — 연결 시도: channelId=${sess.channelId}, tokenExpires=${new Date(sess.expiresAt).toISOString()}`);

    // ★ 기존 브릿지 정리 — "본인" 것만: 같은 channelId(본인 계정) 또는 같은 roomCode(본인 방).
    //   ★ channelId 비어있을 때 다른 빈-channelId 브릿지를 잘못 끊지 않도록 truthy 가드(스트리머 격리).
    for (const [key, b] of chatBridges) {
      if ((sess.channelId && b.channelId === sess.channelId) || key === roomCode) {
        console.log(`[CHAT_AUD] /start — 기존 브릿지 정리: key=${key}, status=${b.status}`);
        b.disconnect();
        chatBridges.delete(key);
      }
    }

    const bridge = new ChatBridge(roomCode, sess.accessToken, sess.channelId);
    chatBridges.set(roomCode, bridge);

    try {
      await bridge.connect();
    } catch (err) {
      console.error(`[CHAT_AUD] /start — 연결 실패: errorCode=${bridge.errorCode}, msg=${err.message}`);
      return res.status(502).json({
        ok: false,
        error: "CHAT_CONNECT_FAILED",
        errorCode: bridge.errorCode || "UNKNOWN",
        message: err.message,
      });
    }

    console.log(`[CHAT_AUD] /start — 완료: status=${bridge.status}, subscribed=${bridge.subscribed}, errorCode=${bridge.errorCode || "none"}, subscribeError=${bridge.subscribeError || "none"}`);

    // ★ 스트리머 사용 로그 (치지직) — await 안 함, 게임 응답 지연 방지
    //   frontToken 경로는 sess.nickname=null 이므로 프론트가 보낸 닉으로 폴백
    _logStreamerChat({
      platform: "chzzk",
      channelId: sess.channelId,
      nickname: sess.nickname || req.body.chzzkNickname || null,
      contentId: req.body.contentId,
      roomCode,
      hostUserId: userId,
      hostNick: req.body.hostNick,
      contentMode: req.body.contentMode,
    });

    return res.json({
      ok: true,
      status: bridge.status,
      channelId: sess.channelId,
      subscribed: bridge.subscribed,
      errorCode: bridge.errorCode || null,
      subscribeError: bridge.subscribeError || null,
      sessionKeyReceived: !!bridge.sessionKey,
      connectedAt: bridge.connectedAt?.toISOString(),
    });

  } catch (err) {
    console.error("[CHAT_AUD] /start 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR", message: err.message });
  }
});

// --- POST /chat-audience/round ---
app.post("/chat-audience/round", optionalAuth, async (req, res) => {
  try {
    const { roomCode, roundKey, endsAt } = req.body;
    console.log(`[CHAT_AUD] POST /round roomCode=${roomCode} roundKey=${roundKey} endsAt=${endsAt}`);
    if (!roomCode || !roundKey) {
      return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    }

    const bridge = chatBridges.get(roomCode);
    if (!bridge) {
      console.warn(`[CHAT_AUD] /round — NO_BRIDGE: bridges=[${[...chatBridges.keys()].join(",")}]`);
      return res.status(404).json({ ok: false, error: "NO_BRIDGE", message: "채팅 연결이 없습니다" });
    }

    const prevVotes = bridge.votes.size;
    bridge.setRound(roundKey, endsAt || null, req.body.maxChoice);   // maxChoice 없으면 2 (월드컵)
    console.log(`[CHAT_AUD] /round OK — 이전 투표 ${prevVotes}개 초기화, bridge.status=${bridge.status}`);
    return res.json({ ok: true, bridgeStatus: bridge.status });

  } catch (err) {
    console.error("[CHAT_AUD] /round 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// --- POST /chat-audience/soop-start ---
// SOOP 방송 채팅 연결 (로그인은 필요하나 SOOP 계정 연동 불필요 — 공개 채팅 읽기)
//  body: { roomCode, bjId, bno, forceNew }
app.post("/chat-audience/soop-start", optionalAuth, async (req, res) => {
  try {
    const { roomCode, bjId, bno, forceNew } = req.body;
    if (!roomCode || !bjId) return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    const existing = chatBridges.get(roomCode);
    if (!forceNew && existing && existing.status === "connected" && existing.bjId === bjId) {
      return res.json({ ok: true, status: "already_connected" });
    }
    // ★ 옛 브릿지 정리 — 같은 roomCode 또는 같은 bjId의 모든 SOOP 브릿지 disconnect
    //   (퀴즈 나갔다 새로 시작 시 누수/충돌 방지)
    for (const [key, b] of chatBridges) {
      if (key === roomCode || (b instanceof SoopChatBridge && b.bjId === bjId)) {
        try { b.disconnect(); } catch {}
        chatBridges.delete(key);
      }
    }

    const bridge = new SoopChatBridge(roomCode, bjId, bno || null);
    chatBridges.set(roomCode, bridge);
    try { await bridge.connect(); }
    catch (err) {
      console.error(`[CHAT_AUD] /soop-start 연결 실패: ${err.message}`);
      return res.status(502).json({ ok: false, error: "SOOP_CONNECT_FAILED", errorCode: bridge.errorCode || "UNKNOWN", message: err.message });
    }

    // ★ 스트리머 사용 로그 (SOOP) — bjId = 스트리머 고유 ID, bjNick = BJNICK(있으면)
    _logStreamerChat({
      platform: "soop",
      channelId: bjId,
      nickname: bridge.bjNick,
      contentId: req.body.contentId,
      roomCode,
      hostUserId: req.user?.id,
      hostNick: req.body.hostNick,
      contentMode: req.body.contentMode,
    });

    return res.json({ ok: true, status: bridge.status, subscribed: bridge.subscribed });
  } catch (err) {
    console.error("[CHAT_AUD] /soop-start 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// --- POST /chat-audience/twitch-start --- (2026-12-12)
// Twitch 채팅 연결 (Twitch 계정 연동 불필요 — 공개 채팅 익명 읽기)
//  body: { roomCode, channel(주소나 아이디), contentId, hostNick, contentMode, forceNew }
app.post("/chat-audience/twitch-start", optionalAuth, async (req, res) => {
  try {
    const { roomCode, forceNew } = req.body || {};
    const login = _parseTwitchLogin(req.body?.channel);
    if (!roomCode || !login) return res.status(400).json({ ok: false, error: "MISSING_PARAMS", message: "Twitch 채널 주소를 확인해 주세요 (예: twitch.tv/아이디)" });
    const existing = chatBridges.get(roomCode);
    if (!forceNew && existing && existing.status === "connected" && existing instanceof TwitchChatBridge && existing.login === login) {
      return res.json({ ok: true, status: "already_connected", channelId: login });
    }
    if (existing) { try { existing.disconnect(); } catch {} chatBridges.delete(roomCode); }
    let twCount = 0; for (const b of chatBridges.values()) if (b instanceof TwitchChatBridge) twCount++;
    if (twCount >= 300) return res.status(503).json({ ok: false, error: "TOO_MANY", message: "지금 Twitch 연결이 너무 많아요. 잠시 뒤 다시 시도해 주세요" });
    const bridge = new TwitchChatBridge(roomCode, login);
    chatBridges.set(roomCode, bridge);
    try { await bridge.connect(); }
    catch (err) {
      chatBridges.delete(roomCode); try { bridge.disconnect(); } catch {}
      return res.status(502).json({ ok: false, error: "TWITCH_CONNECT_FAILED", errorCode: bridge.errorCode || "UNKNOWN", message: err.message });
    }
    _logStreamerChat({ platform: "twitch", channelId: login, nickname: login, contentId: req.body.contentId, roomCode, hostUserId: req.user?.id, hostNick: req.body.hostNick, contentMode: req.body.contentMode });
    return res.json({ ok: true, status: bridge.status, subscribed: bridge.subscribed, channelId: login });
  } catch (err) {
    console.error("[CHAT_AUD] /twitch-start 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// --- POST /chat-audience/cime-start ---
// 씨미(ci.me) 채팅 연결 — OAuth 연동 필요(치지직과 동일 모델)
//  body: { roomCode, cimeAccessToken, cimeChannelId, cimeExpiresAt, cimeNickname, contentId, hostNick, forceNew }
app.post("/chat-audience/cime-start", optionalAuth, async (req, res) => {
  try {
    const { roomCode, forceNew } = req.body;
    if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM_CODE" });

    const existing = chatBridges.get(roomCode);
    if (!forceNew && existing && existing.status === "connected") {
      return res.json({ ok: true, status: "already_connected", channelId: existing.channelId, subscribed: existing.subscribed, errorCode: existing.errorCode || null });
    }

    const userId = req.user?.id;
    const { cimeAccessToken: frontToken, cimeChannelId: frontChannel, cimeExpiresAt: frontExpires } = req.body;

    let sess = null;
    // 1) 프론트 토큰 우선 (sessionStorage 기반 — 서버 재시작/roomCode 변경에 강건)
    if (frontToken) {
      const expiresAt = frontExpires || (Date.now() + 86400 * 1000);
      if (expiresAt > Date.now()) {
        sess = { accessToken: frontToken, channelId: frontChannel || null, expiresAt, nickname: req.body.cimeNickname || null };
        cimeSessions.set(roomCode, sess);
        if (userId) cimeSessionsByUser.set(userId, sess);
      }
    }
    // 2) 백엔드 Map fallback — ★본인(roomCode/userId) 세션만
    //   [보안수정 2026-06-20] 치지직과 동일하게 "전체 cimeSessions 스캔(아무 세션 차용)" 제거.
    //   외부 스트리머 다중 연동 시 남의 씨미 세션을 잡아 채널 뒤섞임/진행중 브릿지 끊김 방지.
    if (!sess) {
      sess = cimeSessions.get(roomCode);
      if ((!sess || !sess.accessToken) && userId) {
        const us = cimeSessionsByUser.get(userId);
        if (us && us.accessToken && us.expiresAt > Date.now()) sess = us;
      }
      if (sess && sess.accessToken) { cimeSessions.set(roomCode, sess); if (userId) cimeSessionsByUser.set(userId, sess); }
    }

    if (!sess || !sess.accessToken) {
      return res.status(400).json({ ok: false, error: "NO_CIME_SESSION", errorCode: "NO_CIME_SESSION", message: "먼저 씨미 계정을 연동하세요 (방을 새로 만든 경우 재연동 필요)" });
    }
    if (sess.expiresAt < Date.now()) {
      return res.status(401).json({ ok: false, error: "TOKEN_EXPIRED", errorCode: "TOKEN_EXPIRED", message: "씨미 토큰이 만료되었습니다. 다시 연동하세요" });
    }

    // 기존 브릿지 정리
    for (const [key, b] of chatBridges) {
      if (key === roomCode || (b instanceof CimeChatBridge && b.channelId && b.channelId === sess.channelId)) {
        try { b.disconnect(); } catch {}
        chatBridges.delete(key);
      }
    }

    const bridge = new CimeChatBridge(roomCode, sess.accessToken, sess.channelId);
    chatBridges.set(roomCode, bridge);
    try { await bridge.connect(); }
    catch (err) {
      console.error(`[CHAT_AUD] /cime-start 연결 실패: ${err.message}`);
      return res.status(502).json({ ok: false, error: "CIME_CONNECT_FAILED", errorCode: bridge.errorCode || "UNKNOWN", message: err.message });
    }

    // ★ 스트리머 사용 로그 (씨미)
    _logStreamerChat({
      platform: "cime",
      channelId: sess.channelId || bridge.channelId || req.body.cimeChannelId,
      nickname: sess.nickname || req.body.cimeNickname || null,
      contentId: req.body.contentId,
      roomCode,
      hostUserId: userId,
      hostNick: req.body.hostNick,
      contentMode: req.body.contentMode,
    });

    return res.json({
      ok: true, status: bridge.status,
      channelId: sess.channelId || bridge.channelId,
      subscribed: bridge.subscribed,
      errorCode: bridge.errorCode || null,
      subscribeError: bridge.subscribeError || null,
    });
  } catch (err) {
    console.error("[CHAT_AUD] /cime-start 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR", message: err.message });
  }
});

// --- POST /chat-audience/quiz-round ---
// 호스트가 현재 문제의 정답 사전을 브릿지에 주입 (채팅 정답 매칭 시작)
//  body: { roomCode, roundKey, answers:[...], type, choices:[...], endsAt }
app.post("/chat-audience/quiz-round", optionalAuth, async (req, res) => {
  try {
    const { roomCode, roundKey, answers, type, choices, endsAt } = req.body;
    if (!roomCode || !roundKey) return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ ok: false, error: "NO_ANSWERS" });
    }
    const bridge = chatBridges.get(roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE", message: "채팅 연결이 없습니다" });

    bridge.setQuizRound(roundKey, answers, type, choices, endsAt || null);
    return res.json({ ok: true, bridgeStatus: bridge.status, answerCount: bridge.quizAnswers.length });
  } catch (err) {
    console.error("[CHAT_AUD] /quiz-round 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// --- POST /chat-audience/quiz-close ---
// 정답공개(reveal) 전환 시 호출 — 집계만 중단, 보드 데이터는 유지(표시용)
app.post("/chat-audience/quiz-close", optionalAuth, async (req, res) => {
  try {
    const { roomCode } = req.body;
    if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM_CODE" });
    const bridge = chatBridges.get(roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE" });
    bridge.closeQuizRound();
    return res.json({ ok: true, ...bridge.getQuizBoard() });
  } catch (err) {
    console.error("[CHAT_AUD] /quiz-close 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// --- GET /chat-audience/quiz-board ---
// 이번 문제 정답자(순서) + 세션 누적 순위
let _quizBoardLogCount = 0;
app.get("/chat-audience/quiz-board", (req, res) => {
  const roomCode = req.query.room;
  if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM" });
  const bridge = chatBridges.get(roomCode);
  if (!bridge) {
    return res.json({ ok: true, status: "no_bridge", mode: "quiz", roundKey: null,
      roundAnswered: 0, roundCorrect: 0, totalParticipants: 0, solvers: [], leaderboard: [] });
  }
  const board = bridge.getQuizBoard();
  _quizBoardLogCount++;
  if (_quizBoardLogCount <= 10 || _quizBoardLogCount % 50 === 0) {
    console.log(`[CHAT_AUD] GET /quiz-board #${_quizBoardLogCount} room=${roomCode}: 정답 ${board.roundCorrect}/${board.roundAnswered} 누적참여 ${board.totalParticipants} msgs=${bridge.totalMessagesProcessed}`);
  }
  return res.json({
    ok: true, ...board,
    status: bridge.status, errorCode: bridge.errorCode || null,
    subscribed: bridge.subscribed, wsReadyState: bridge.ws?.readyState ?? null,
  });
});

// --- 오목 스트리머 모드: 좌표 투표 (!h8) ---
//  POST /chat-audience/omok-round { roomCode, roundKey, size, occupied:[칸번호], endsAt } → 이번 수 투표 시작(집계 초기화)
//  POST /chat-audience/omok-close { roomCode } → 집계 멈춤 + 최종 표 반환
//  GET  /chat-audience/omok-votes?room= → 칸별 표 수
// --- 인생 방송국 스트리머 모드: 채팅 연결을 방송에 묶기 ---
//  POST /chat-audience/lifebc-link { roomCode, bcId, platform } → 이 채팅의 "!1"~"!6" 이 그 방송의 투표·예측에 들어감
//  GET  /chat-audience/lifebc-stat?room= → 연결 상태·채팅 표 수 (화면 표시용)
app.post("/chat-audience/lifebc-link", optionalAuth, async (req, res) => {
  try {
    const { roomCode, bcId } = req.body || {};
    const bridge = chatBridges.get(roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE", message: "채팅 연결이 없습니다" });
    if (!lbcExists(bcId)) return res.status(404).json({ ok: false, error: "BC_NOT_FOUND" });
    const plat = ["chzzk", "soop", "cime", "twitch"].includes(req.body.platform) ? req.body.platform : "chat";
    bridge.setLifebc(String(bcId).slice(0, 16), plat);
    if (req.body.donation && lbcIsDon(bcId) && plat !== "chat") {
      if (!lbcDonKeyOk(bcId, req.body.donKey)) return res.json({ ok: true, bridgeStatus: bridge.status, donation: { ok: false, error: "후원 연결 권한 없음 (스트리머 모드를 다시 시작해 주세요)" } });
      // 같은 방송에 예전 채팅 다리(새로고침 전 등)가 후원을 붙들고 있으면 떼어 냄 → 별풍선이 두 번 들어오지 않게
      for (const [k, other] of chatBridges) if (other !== bridge && other.lbcDon && other.lbcId === String(bcId).slice(0, 16)) { other.dwHooks = null; other.lbcDon = false; other.wantDonation = false; }
      await _lbcAttachDonation(bridge, String(bcId).slice(0, 16), plat);
    }
    return res.json({ ok: true, bridgeStatus: bridge.status, donation: bridge.lbcDon ? { ok: !!bridge.donationSubscribed, error: bridge.donationError || null } : null });
  } catch (err) {
    console.error("[CHAT_AUD] /lifebc-link 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});
// --- 플듀 마피아 스트리머 모드: 채팅을 마피아 방에 묶기 (12-15 되살림) ---
app.post("/chat-audience/mafia-link", optionalAuth, async (req, res) => {
  try {
    const { roomCode, code } = req.body || {};
    const bridge = chatBridges.get(roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE" });
    if (!mfExists(code)) return res.status(404).json({ ok: false, error: "ROOM_NOT_FOUND" });
    const plat = ["chzzk", "soop", "cime", "twitch"].includes(req.body.platform) ? req.body.platform : "chat";
    bridge.setMafia(String(code).slice(0, 8), plat);
    return res.json({ ok: true, bridgeStatus: bridge.status });
  } catch (err) { console.error("[CHAT_AUD] /mafia-link 예외:", err); return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" }); }
});
app.get("/chat-audience/mafia-stat", (req, res) => {
  const bridge = chatBridges.get(req.query.room);
  if (!bridge) return res.json({ ok: true, status: "no_bridge" });
  return res.json({ ok: true, status: bridge.status, errorCode: bridge.errorCode || null, linked: bridge.mode === "mafia", seen: bridge.mfSeen || 0, counted: bridge.mfOk || 0, chatMsgs: bridge.totalMessagesProcessed || 0 });
});
app.get("/chat-audience/lifebc-stat", (req, res) => {
  const bridge = chatBridges.get(req.query.room);
  if (!bridge) return res.json({ ok: true, status: "no_bridge" });
  return res.json({ ok: true, status: bridge.status, errorCode: bridge.errorCode || null, linked: bridge.mode === "lifebc", donation: bridge.lbcDon ? { ok: !!bridge.donationSubscribed, error: bridge.donationError || null } : null, seen: bridge.lbcSeen || 0, votes: bridge.lbcVotes || 0, recent: (bridge.lbcRecent || []).slice().reverse(), chatMsgs: bridge.totalMessagesProcessed || 0 });
});

app.post("/chat-audience/omok-round", optionalAuth, async (req, res) => {
  try {
    const { roomCode, roundKey, endsAt } = req.body || {};
    const size = Number(req.body?.size);
    if (!roomCode || !roundKey || !Number.isInteger(size) || size < 5 || size > 25) return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    const bridge = chatBridges.get(roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE", message: "채팅 연결이 없습니다" });
    const occ = Array.isArray(req.body.occupied) ? req.body.occupied.slice(0, size * size).map(Number).filter((v) => Number.isInteger(v) && v >= 0 && v < size * size) : [];
    bridge.setOmokRound(String(roundKey).slice(0, 64), size, occ, Number(endsAt) || null);
    return res.json({ ok: true, bridgeStatus: bridge.status });
  } catch (err) {
    console.error("[CHAT_AUD] /omok-round 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});
app.post("/chat-audience/omok-close", optionalAuth, async (req, res) => {
  try {
    const bridge = chatBridges.get(req.body?.roomCode);
    if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE" });
    bridge.closeOmokRound();
    return res.json({ ok: true, ...bridge.getOmokVotes() });
  } catch (err) {
    console.error("[CHAT_AUD] /omok-close 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});
// --- 빙고 시청자 참여: !a1 좌표 투표 ---
//  POST /chat-audience/bingo-round { roomCode, roundKey, grid(3~5) } → 시작(이전 표 지움) · POST /chat-audience/bingo-close { roomCode } → 마감
//  GET  /chat-audience/bingo-votes?room= → 칸별 표 수·참여자 수
app.post("/chat-audience/bingo-round", optionalAuth, async (req, res) => {
  try {
    const { roomCode, roundKey } = req.body || {}; const grid = Number(req.body?.grid);
    if (!roomCode || !roundKey || !Number.isInteger(grid) || grid < 3 || grid > 5) return res.status(400).json({ ok: false, error: "MISSING_PARAMS" });
    const bridge = chatBridges.get(roomCode); if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE", message: "채팅 연결이 없습니다" });
    bridge.setBingoRound(String(roundKey).slice(0, 64), grid); return res.json({ ok: true, bridgeStatus: bridge.status });
  } catch (err) { console.error("[CHAT_AUD] /bingo-round 예외:", err); return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" }); }
});
app.post("/chat-audience/bingo-close", optionalAuth, async (req, res) => {
  const bridge = chatBridges.get(req.body?.roomCode); if (!bridge) return res.status(404).json({ ok: false, error: "NO_BRIDGE" });
  bridge.closeBingoRound?.(); return res.json({ ok: true, votes: bridge.getBingoVotes ? bridge.getBingoVotes() : null });
});
app.get("/chat-audience/bingo-votes", (req, res) => {
  const bridge = chatBridges.get(req.query.room); if (!bridge) return res.json({ ok: true, status: "no_bridge", counts: [], participants: 0 });
  return res.json({ ok: true, status: bridge.status, errorCode: bridge.errorCode || null, ...(bridge.getBingoVotes ? bridge.getBingoVotes() : {}) });
});
app.get("/chat-audience/omok-votes", (req, res) => {
  const bridge = chatBridges.get(req.query.room);
  if (!bridge) return res.json({ ok: true, status: "no_bridge", total: 0, counts: [], recent: [] });
  return res.json({ ok: true, ...bridge.getOmokVotes(), status: bridge.status, errorCode: bridge.errorCode || null });
});

// --- GET /chat-audience/votes ---

let _votesLogCount = 0;
app.get("/chat-audience/votes", (req, res) => {
  const roomCode = req.query.room;
  if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM" });

  const bridge = chatBridges.get(roomCode);
  if (!bridge) {
    return res.json({ ok: true, left: 0, right: 0, total: 0, recentVoters: [], status: "no_bridge", errorCode: null });
  }

  const agg = bridge.getAggregates();
  const wsState = bridge.ws?.readyState; // 0=CONNECTING, 1=OPEN, 2=CLOSING, 3=CLOSED
  const resp = {
    ok: true,
    ...agg,
    status: bridge.status,
    errorCode: bridge.errorCode || null,
    errorMsg: bridge.errorMsg || null,
    roundKey: bridge.currentRoundKey,
    messagesProcessed: bridge.totalMessagesProcessed,
    connectedAt: bridge.connectedAt?.toISOString() || null,
    lastEventAt: bridge.lastEventAt?.toISOString() || null,
    allEventNames: [...bridge._allEventNames],  // ★ 디버깅: 수신된 모든 이벤트 타입
    rawDumpCount: bridge._rawDumpCount,          // ★ _onChatEvent 진입 횟수
    rawFrameCount: bridge.rawFrameCount,         // ★ Engine.IO raw 프레임 수신 횟수
    sioEventCount: bridge._sioEventCount,        // ★ SIO 42[...] 이벤트 수신 횟수
    nonEioFrameCount: bridge._nonEioFrameCount,  // ★ EIO 아닌 프레임 수
    subscribed: bridge.subscribed,               // ★ subscribe/chat 성공 여부
    sessionKeyReceived: !!bridge.sessionKey,     // ★ sessionKey 수신 여부
    subscribeError: bridge.subscribeError || null,
    wsReadyState: wsState,                       // ★ WS 연결 상태 (1=OPEN)
    chatEventLog: bridge._chatEventLog,          // ★ 최근 채팅 이벤트 로그 (최대 20개)
  };

  // ★ 처음 10회 + 이후 50회마다 서버 로그
  _votesLogCount++;
  if (_votesLogCount <= 10 || _votesLogCount % 50 === 0) {
    console.log(`[CHAT_AUD] GET /votes #${_votesLogCount} room=${roomCode}:`,
      `L=${agg.left} R=${agg.right} T=${agg.total} msgs=${bridge.totalMessagesProcessed} rawCHAT=${bridge._rawDumpCount} rawFrames=${bridge.rawFrameCount} sioEvents=${bridge._sioEventCount} subscribed=${bridge.subscribed} events=[${[...bridge._allEventNames].join(",")}] lastEvent=${bridge.lastEventAt?.toISOString() || "없음"} wsState=${bridge.ws?.readyState}`);
  }

  return res.json(resp);
});

// --- POST /chat-audience/stop ---
app.post("/chat-audience/stop", optionalAuth, async (req, res) => {
  try {
    const { roomCode } = req.body;
    console.log(`[CHAT_AUD] POST /stop roomCode=${roomCode}`);
    if (!roomCode) return res.status(400).json({ ok: false, error: "MISSING_ROOM_CODE" });

    const bridge = chatBridges.get(roomCode);
    if (bridge) {
      console.log(`[CHAT_AUD] /stop — 총 메시지 ${bridge.totalMessagesProcessed}개 처리, 투표 ${bridge._voteLogCount}개`);
      bridge.disconnect();
      chatBridges.delete(roomCode);
    }

    // ★ chzzkSessions는 삭제하지 않음 — OAuth 토큰은 "계정 연동" 상태이므로 유지
    // chzzkSessions.delete(roomCode);  // REMOVED: 새 게임에서 토큰 재사용 가능하도록

    console.log(`[CHAT_AUD] /stop OK — 브릿지 정리 완료 (chzzk 세션은 유지)`);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[CHAT_AUD] /stop 예외:", err);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

// =========================
// 수라상 (한식 진화형 합성 게임) — 점수 제출 / 리더보드
// 솔로 + 추후 멀티 모두 동일 엔드포인트 사용 (room_id 옵션)
// =========================
async function getOptionalUser(req) {
  const authHeader = req.headers.authorization || "";
  let token = null;
  if (authHeader.startsWith("Bearer ")) token = authHeader.slice(7).trim();
  if (!token) return null;
  try { return await verifyJWT(token); } catch { return null; }
}

const MERGE_ALLOWED_MODES = new Set(["endless", "challenge"]);
function normalizeMergeMode(v) {
  const s = String(v || "endless").toLowerCase();
  return MERGE_ALLOWED_MODES.has(s) ? s : "endless";
}
const MERGE_ALLOWED_SEASONS = new Set(["classic", "spring", "summer", "autumn", "winter"]);
function normalizeMergeSeason(v) {
  const s = String(v || "classic").toLowerCase();
  return MERGE_ALLOWED_SEASONS.has(s) ? s : "classic";
}

// 모드별 정렬 — 엔드리스: score DESC / 챌린지: 도달 단계 DESC → (11 클리어끼리는 duration_sec ASC, 못 깬 기록끼리는 score DESC)
// (예전엔 11단계 클리어만 보여서 챌린지 랭킹이 늘 비어 보였음 → 못 깬 기록도 단계순으로 표시)
function mergeChallengeCmp(a, b) {
  if ((b.max_stage || 0) !== (a.max_stage || 0)) return (b.max_stage || 0) - (a.max_stage || 0);
  if (a.max_stage === 11) return ((a.duration_sec || 0) - (b.duration_sec || 0)) || ((b.score || 0) - (a.score || 0));
  return ((b.score || 0) - (a.score || 0)) || ((a.duration_sec || 0) - (b.duration_sec || 0));
}
async function fetchMergeLeaderboard(supabase, { mode, limit, dailyOnly = false }) {
  const base = supabase
    .from("merge_scores")
    .select("user_id, nickname, score, max_stage, combo_max, duration_sec, created_at, mode")
    .eq("mode", mode)
    .eq("flagged", false)
    .not("user_id", "is", null); // 로그인 유저만 공식 랭킹

  if (dailyOnly) {
    const today = new Date().toISOString().slice(0, 10);
    base.gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
  }

  // 더 많이 가져와서 user_id 기준 dedupe (best per user) — over-fetch 후 클라이언트 dedupe
  const overFetch = mode === "challenge" ? 1000 : Math.min(limit * 8, 200);
  const q = mode === "challenge"
    ? base.order("max_stage", { ascending: false }).order("score", { ascending: false }).limit(overFetch)
    : base.order("score", { ascending: false }).order("duration_sec", { ascending: true }).limit(overFetch);

  const { data, error } = await q;
  if (error) return { error };
  if (mode === "challenge" && Array.isArray(data)) data.sort(mergeChallengeCmp);

  // user_id 기준 best 1개만 (이미 sorted 상태)
  const seen = new Set();
  const rows = [];
  for (const r of data || []) {
    if (!r.user_id) continue;
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    rows.push(r);
    if (rows.length >= limit) break;
  }

  // profiles batch join — 최신 닉네임 + 아바타
  if (rows.length > 0) {
    const userIds = rows.map(r => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles").select("id, nickname, avatar_url").in("id", userIds);
    const profMap = new Map((profiles || []).map(p => [p.id, p]));
    for (const r of rows) {
      const p = profMap.get(r.user_id);
      if (p) {
        if (p.nickname) r.nickname = p.nickname; // 최신 닉네임으로 덮어쓰기
        r.avatar_url = p.avatar_url || null;
      }
    }
  }

  return { rows };
}

app.post("/merge/score", async (req, res) => {
  try {
    const body = req.body || {};
    const score = Number(body.score);
    const maxStage = Number(body.maxStage);
    const durationSec = Number(body.durationSec);
    const comboMax = Number(body.comboMax ?? 1.0);
    const guestId = body.guestId ? String(body.guestId).slice(0, 64) : null;
    const nickname = String(body.nickname || "익명").slice(0, 14);
    const roomId = body.roomId ? String(body.roomId).slice(0, 32) : null;
    const mode = normalizeMergeMode(body.mode);
    const season = normalizeMergeSeason(body.season);
    const clientRunId = body.clientRunId ? String(body.clientRunId).slice(0, 64) : null;

    if (!Number.isFinite(score) || score < 0)
      return res.status(400).json({ ok: false, error: "INVALID_SCORE" });
    if (!Number.isFinite(maxStage) || maxStage < 1 || maxStage > 11)
      return res.status(400).json({ ok: false, error: "INVALID_STAGE" });
    if (!Number.isFinite(durationSec) || durationSec < 0)
      return res.status(400).json({ ok: false, error: "INVALID_DURATION" });

    const user = await getOptionalUser(req);
    const userId = user?.id || null;

    // sanity 검증 (위반 시 flagged=true → 랭킹 제외)
    let flagged = false;
    if (comboMax > 3.05 || comboMax < 1.0) flagged = true;
    if (score > durationSec * 200 + 5000) flagged = true;
    if (durationSec < 3) flagged = true;
    // 챌린지 모드: 11단계 클리어가 60초 미만이면 의심. 못 깬 기록도 랭킹에 단계순으로 올라감(보류하지 않음).
    if (mode === "challenge") {
      if (maxStage === 11 && durationSec < 60) flagged = true;
    }

    const insertPayload = {
      user_id: userId,
      guest_id: userId ? null : guestId,
      nickname,
      score: Math.round(score),
      max_stage: Math.round(maxStage),
      duration_sec: Math.round(durationSec),
      combo_max: Math.min(3.0, Math.max(1.0, comboMax)),
      flagged,
      room_id: roomId,
      mode,
      season,
      client_run_id: clientRunId,
    };

    const { data, error } = await supabaseAdmin
      .from("merge_scores")
      .insert(insertPayload)
      .select()
      .single();

    if (error) {
      // client_run_id UNIQUE 충돌 = 중복 제출
      if (String(error.code) === "23505") {
        return res.status(409).json({ ok: false, error: "DUPLICATE_RUN" });
      }
      console.error("[merge/score] insert error:", error);
      return res.status(500).json({ ok: false, error: "INSERT_FAIL" });
    }

    // 랭크 계산: 로그인 유저만 공식 랭킹. 게스트는 rank null.
    let globalRank = null, dailyRank = null, official = false;
    if (!flagged && userId) {
      official = true;
      // 챌린지: duration_sec 빠를수록 상위. 엔드리스: score 높을수록 상위.
      if (mode === "challenge") {
        // 나보다 위: 더 깊은 단계 + 같은 단계에서 (클리어면 더 빠름 / 아니면 점수 더 높음)
        const st = Math.round(maxStage), dur = Math.round(durationSec), sc = Math.round(score);
        const today = new Date().toISOString().slice(0, 10);
        const countAbove = async (daily) => {
          const mk = () => {
            let q = supabaseAdmin.from("merge_scores").select("user_id", { count: "exact", head: true })
              .eq("mode", "challenge").eq("flagged", false).not("user_id", "is", null);
            if (daily) q = q.gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
            return q;
          };
          const { count: deeper } = await mk().gt("max_stage", st);
          const { count: same } = st === 11 ? await mk().eq("max_stage", 11).lt("duration_sec", dur) : await mk().eq("max_stage", st).gt("score", sc);
          return (deeper ?? 0) + (same ?? 0);
        };
        globalRank = (await countAbove(false)) + 1;
        dailyRank = (await countAbove(true)) + 1;
      } else {
        const { count: g } = await supabaseAdmin
          .from("merge_scores")
          .select("user_id", { count: "exact", head: true })
          .eq("mode", "endless").eq("flagged", false)
          .not("user_id", "is", null)
          .gt("score", Math.round(score));
        globalRank = (g ?? 0) + 1;

        const today = new Date().toISOString().slice(0, 10);
        const { count: d } = await supabaseAdmin
          .from("merge_scores")
          .select("user_id", { count: "exact", head: true })
          .eq("mode", "endless").eq("flagged", false)
          .not("user_id", "is", null)
          .gt("score", Math.round(score))
          .gte("created_at", today + "T00:00:00Z")
          .lt("created_at", today + "T23:59:59Z");
        dailyRank = (d ?? 0) + 1;
      }
    }

    res.json({ ok: true, id: data.id, flagged, mode, official, globalRank, dailyRank });
  } catch (err) {
    console.error("[merge/score]", err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.get("/merge/leaderboard/global", async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const mode = normalizeMergeMode(req.query.mode);
    const result = await fetchMergeLeaderboard(supabaseAdmin, { mode, limit, dailyOnly: false });
    if (result.error) {
      console.error("[merge/leaderboard/global]", result.error);
      return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
    }
    res.json({ ok: true, mode, rows: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.get("/merge/leaderboard/daily", async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const mode = normalizeMergeMode(req.query.mode);
    const result = await fetchMergeLeaderboard(supabaseAdmin, { mode, limit, dailyOnly: true });
    if (result.error) {
      console.error("[merge/leaderboard/daily]", result.error);
      return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
    }
    res.json({ ok: true, mode, rows: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

// 내 최고 — 로그인 필수. 게스트는 client localStorage 사용.
app.get("/merge/leaderboard/me", async (req, res) => {
  try {
    const mode = normalizeMergeMode(req.query.mode);
    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.json({ ok: true, mode, row: null });

    let q = supabaseAdmin
      .from("merge_scores")
      .select("nickname, score, max_stage, combo_max, duration_sec, created_at, mode")
      .eq("mode", mode).eq("flagged", false).eq("user_id", userId)
      .limit(1);
    q = mode === "challenge"
      ? q.order("max_stage", { ascending: false }).order("score", { ascending: false }).limit(200)
      : q.order("score", { ascending: false });

    const { data, error } = await q;
    if (mode === "challenge" && Array.isArray(data)) data.sort(mergeChallengeCmp);
    if (error) {
      console.error("[merge/leaderboard/me]", error);
      return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
    }
    let row = data?.[0] || null;
    if (row) {
      const { data: prof } = await supabaseAdmin
        .from("profiles").select("nickname, avatar_url").eq("id", userId).maybeSingle();
      if (prof) {
        if (prof.nickname) row.nickname = prof.nickname;
        row.avatar_url = prof.avatar_url || null;
      }
    }
    res.json({ ok: true, mode, row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

// ============================================================
// 피해피해 (DUO Dodge) — 솔로 점수 / 랭킹 (수라상 패턴 이식)
// 로그인 유저만 공식 랭킹 (게스트는 localStorage)
// 유저당 BEST 1개만 — 도배 불가
// ============================================================
async function fetchDodgeLeaderboard(supabase, { limit, dailyOnly = false }) {
  const base = supabase
    .from("dodge_scores")
    .select("user_id, nickname, score, kills, level_max, duration_sec, created_at")
    .eq("flagged", false)
    .not("user_id", "is", null);

  if (dailyOnly) {
    const today = new Date().toISOString().slice(0, 10);
    base.gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
  }

  const overFetch = Math.min(limit * 8, 200);
  const { data, error } = await base
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(overFetch);
  if (error) return { error };

  // user_id 기준 best 1개만 (이미 score DESC sorted)
  const seen = new Set();
  const rows = [];
  for (const r of data || []) {
    if (!r.user_id) continue;
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    rows.push(r);
    if (rows.length >= limit) break;
  }

  // profiles batch join — 최신 닉네임 + 아바타
  if (rows.length > 0) {
    const userIds = rows.map(r => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles").select("id, nickname, avatar_url").in("id", userIds);
    const profMap = new Map((profiles || []).map(p => [p.id, p]));
    for (const r of rows) {
      const p = profMap.get(r.user_id);
      if (p) {
        if (p.nickname) r.nickname = p.nickname;
        r.avatar_url = p.avatar_url || null;
      }
    }
  }

  return { rows };
}

app.post("/dodge/score", async (req, res) => {
  try {
    const body = req.body || {};
    const score = Number(body.score);
    const kills = Number(body.kills);
    const levelMax = Number(body.levelMax ?? body.level ?? 1);
    const durationSec = Number(body.durationSec);
    const guestId = body.guestId ? String(body.guestId).slice(0, 64) : null;
    const nickname = String(body.nickname || "익명").slice(0, 14);
    const roomId = body.roomId ? String(body.roomId).slice(0, 32) : null;
    const clientRunId = body.clientRunId ? String(body.clientRunId).slice(0, 64) : null;

    if (!Number.isFinite(score) || score < 0) return res.status(400).json({ ok: false, error: "INVALID_SCORE" });
    if (!Number.isFinite(durationSec) || durationSec < 0) return res.status(400).json({ ok: false, error: "INVALID_DURATION" });

    const user = await getOptionalUser(req);
    const userId = user?.id || null;

    // sanity 검증
    let flagged = false;
    if (durationSec < 3) flagged = true;
    if (score > durationSec * 500 + 5000) flagged = true; // 이론상 최대치 over → 의심
    if (kills > durationSec * 10 + 100) flagged = true;

    const insertPayload = {
      user_id: userId,
      guest_id: userId ? null : guestId,
      nickname,
      score: Math.round(score),
      kills: Math.max(0, Math.round(kills || 0)),
      level_max: Math.max(1, Math.round(levelMax)),
      duration_sec: Math.round(durationSec),
      flagged,
      room_id: roomId,
      client_run_id: clientRunId,
    };

    const { data, error } = await supabaseAdmin
      .from("dodge_scores")
      .insert(insertPayload)
      .select()
      .single();

    if (error) {
      if (String(error.code) === "23505") return res.status(409).json({ ok: false, error: "DUPLICATE_RUN" });
      console.error("[dodge/score] insert error:", error);
      return res.status(500).json({ ok: false, error: "INSERT_FAIL" });
    }

    // 랭크 계산: 로그인 유저만 공식. 유저당 BEST 기준이므로 내 best가 갱신된 경우만 정확.
    // 간단히: 나보다 score 높은 distinct user 수 + 1
    let globalRank = null, dailyRank = null, official = false;
    if (!flagged && userId) {
      official = true;
      // 내가 가진 모든 점수 중 best score를 기준으로 — 방금 insert 후 SELECT
      const { data: myBestRow } = await supabaseAdmin
        .from("dodge_scores")
        .select("score")
        .eq("user_id", userId).eq("flagged", false)
        .order("score", { ascending: false }).limit(1).maybeSingle();
      const myBest = myBestRow?.score ?? Math.round(score);

      // 나보다 score 큰 user_id (best 기준이라 distinct 필요)
      const { data: higher } = await supabaseAdmin
        .from("dodge_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest);
      const higherUsers = new Set();
      for (const r of higher || []) higherUsers.add(r.user_id);
      globalRank = higherUsers.size + 1;

      const today = new Date().toISOString().slice(0, 10);
      const { data: higherDaily } = await supabaseAdmin
        .from("dodge_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest)
        .gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
      const higherUsersDaily = new Set();
      for (const r of higherDaily || []) higherUsersDaily.add(r.user_id);
      dailyRank = higherUsersDaily.size + 1;
    }

    res.json({ ok: true, id: data.id, flagged, official, globalRank, dailyRank });
  } catch (err) {
    console.error("[dodge/score]", err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.get("/dodge/leaderboard/global", async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const result = await fetchDodgeLeaderboard(supabaseAdmin, { limit, dailyOnly: false });
    if (result.error) { console.error("[dodge/leaderboard/global]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/dodge/leaderboard/daily", async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const result = await fetchDodgeLeaderboard(supabaseAdmin, { limit, dailyOnly: true });
    if (result.error) { console.error("[dodge/leaderboard/daily]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/dodge/leaderboard/me", async (req, res) => {
  try {
    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.json({ ok: true, row: null });
    const { data, error } = await supabaseAdmin
      .from("dodge_scores")
      .select("nickname, score, kills, level_max, duration_sec, created_at")
      .eq("flagged", false).eq("user_id", userId)
      .order("score", { ascending: false }).limit(1);
    if (error) { console.error("[dodge/leaderboard/me]", error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    let row = data?.[0] || null;
    if (row) {
      const { data: prof } = await supabaseAdmin
        .from("profiles").select("nickname, avatar_url").eq("id", userId).maybeSingle();
      if (prof) {
        if (prof.nickname) row.nickname = prof.nickname;
        row.avatar_url = prof.avatar_url || null;
      }
    }
    res.json({ ok: true, row });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

// ============================================================
// 사과게임 (DUO Apple / Fruit Box) — 솔로 2분 점수 / 랭킹
// 2026-05-21
// 로그인 유저만 공식 랭킹. 유저당 1 row UPSERT (최고점만 갱신).
// 랭킹은 TOP 10만 노출 (하드 캡).
// ============================================================
const APPLE_TOP_LIMIT = 50;

async function fetchAppleLeaderboard(supabase, { dailyOnly = false }) {
  const base = supabase
    .from("apple_scores")
    .select("user_id, nickname, score, apples_cleared, max_combo, duration_sec, created_at")
    .eq("flagged", false)
    .not("user_id", "is", null);

  if (dailyOnly) {
    const today = new Date().toISOString().slice(0, 10);
    base.gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
  }

  const { data, error } = await base
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(APPLE_TOP_LIMIT);
  if (error) return { error };

  const rows = data || [];

  // profiles batch join — 최신 닉네임 + 아바타
  if (rows.length > 0) {
    const userIds = rows.map(r => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles").select("id, nickname, avatar_url").in("id", userIds);
    const profMap = new Map((profiles || []).map(p => [p.id, p]));
    for (const r of rows) {
      const p = profMap.get(r.user_id);
      if (p) {
        if (p.nickname) r.nickname = p.nickname;
        r.avatar_url = p.avatar_url || null;
      }
    }
  }

  return { rows };
}

app.post("/apple/score", async (req, res) => {
  try {
    const body = req.body || {};
    const score = Number(body.score);
    const applesCleared = Number(body.applesCleared);
    const maxCombo = Number(body.maxCombo || 0);
    const durationSec = Number(body.durationSec);
    const seed = body.seed != null ? Number(body.seed) : null;
    const clientRunId = body.clientRunId ? String(body.clientRunId).slice(0, 64) : null;

    if (!Number.isFinite(score) || score < 0) return res.status(400).json({ ok: false, error: "INVALID_SCORE" });
    if (!Number.isFinite(applesCleared) || applesCleared < 0 || applesCleared > 170) return res.status(400).json({ ok: false, error: "INVALID_APPLES" });
    if (!Number.isFinite(durationSec) || durationSec < 0) return res.status(400).json({ ok: false, error: "INVALID_DURATION" });

    // 로그인 필수
    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.status(401).json({ ok: false, error: "LOGIN_REQUIRED" });

    // 닉네임은 프로필에서 (스냅샷)
    const { data: prof } = await supabaseAdmin
      .from("profiles").select("nickname").eq("id", userId).maybeSingle();
    const nickname = String(prof?.nickname || "익명").slice(0, 14);

    // sanity 검증
    let flagged = false;
    if (durationSec < 5) flagged = true;
    if (durationSec > 125) flagged = true;
    if (applesCleared > 170) flagged = true;
    const vSolo = checkSolo("apple", body, userId); if (!vSolo.ok) flagged = true; // 지운 칸으로 다시 계산
    if (!vSolo.checked && score > applesCleared * 10 + 100) flagged = true; // 콤보 가중 상한 가드
    if (maxCombo > 50) flagged = true;

    // 기존 row 조회 → 최고점 비교
    const { data: existing } = await supabaseAdmin
      .from("apple_scores")
      .select("id, score")
      .eq("user_id", userId).maybeSingle();

    const newScore = Math.round(score);
    const prevBest = existing?.score ?? -1;
    const isNewBest = newScore > prevBest;

    const payload = {
      user_id: userId,
      nickname,
      score: newScore,
      apples_cleared: Math.max(0, Math.min(170, Math.round(applesCleared))),
      max_combo: Math.max(0, Math.min(50, Math.round(maxCombo))),
      duration_sec: Math.max(0, Math.min(130, Math.round(durationSec))),
      seed: seed,
      flagged,
      client_run_id: clientRunId,
      created_at: new Date().toISOString(),
    };

    if (!existing) {
      // 신규 등록
      const { error } = await supabaseAdmin.from("apple_scores").insert(payload);
      if (error) {
        if (String(error.code) === "23505") {
          // 동시 INSERT race — 다시 한 번 UPDATE 시도
          // (다른 탭에서 먼저 등록한 경우)
          // 무시하고 success로 처리
          return res.json({ ok: true, isNewBest: false, bestScore: prevBest });
        }
        console.error("[apple/score] insert error:", error);
        return res.status(500).json({ ok: false, error: "INSERT_FAIL" });
      }
    } else if (isNewBest) {
      // 갱신
      const { error } = await supabaseAdmin
        .from("apple_scores")
        .update(payload)
        .eq("user_id", userId);
      if (error) {
        console.error("[apple/score] update error:", error);
        return res.status(500).json({ ok: false, error: "UPDATE_FAIL" });
      }
    }
    // else: 새 점수 ≤ 기존 → 그대로 두기

    // 랭크 계산 (TOP 10 안에 들면 globalRank, 밖이면 null)
    let globalRank = null, dailyRank = null, official = false;
    if (!flagged) {
      official = true;
      const myBest = isNewBest ? newScore : prevBest;

      // 나보다 score 높은 distinct user 수 + 1
      const { data: higher } = await supabaseAdmin
        .from("apple_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest);
      globalRank = (higher?.length || 0) + 1;
      if (globalRank > APPLE_TOP_LIMIT) globalRank = null; // TOP 10 밖이면 미노출

      const today = new Date().toISOString().slice(0, 10);
      const { data: higherDaily } = await supabaseAdmin
        .from("apple_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest)
        .gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
      dailyRank = (higherDaily?.length || 0) + 1;
      if (dailyRank > APPLE_TOP_LIMIT) dailyRank = null;
    }

    res.json({
      ok: true,
      isNewBest,
      bestScore: isNewBest ? newScore : prevBest,
      flagged,
      official,
      globalRank,
      dailyRank,
    });
  } catch (err) {
    console.error("[apple/score]", err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.get("/apple/leaderboard/global", async (req, res) => {
  try {
    const result = await fetchAppleLeaderboard(supabaseAdmin, { dailyOnly: false });
    if (result.error) { console.error("[apple/leaderboard/global]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/apple/leaderboard/daily", async (req, res) => {
  try {
    const result = await fetchAppleLeaderboard(supabaseAdmin, { dailyOnly: true });
    if (result.error) { console.error("[apple/leaderboard/daily]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/apple/leaderboard/me", async (req, res) => {
  try {
    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.json({ ok: true, row: null });
    const { data, error } = await supabaseAdmin
      .from("apple_scores")
      .select("nickname, score, apples_cleared, max_combo, duration_sec, created_at")
      .eq("flagged", false).eq("user_id", userId)
      .maybeSingle();
    if (error) { console.error("[apple/leaderboard/me]", error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    let row = data || null;
    if (row) {
      const { data: prof } = await supabaseAdmin
        .from("profiles").select("nickname, avatar_url").eq("id", userId).maybeSingle();
      if (prof) {
        if (prof.nickname) row.nickname = prof.nickname;
        row.avatar_url = prof.avatar_url || null;
      }
      // 내 글로벌 랭크 계산 (TOP 10 안일 때만 노출)
      const { data: higher } = await supabaseAdmin
        .from("apple_scores")
        .select("user_id")
        .eq("flagged", false).not("user_id", "is", null).gt("score", row.score);
      let myRank = (higher?.length || 0) + 1;
      row.global_rank = myRank > APPLE_TOP_LIMIT ? null : myRank;
    }
    res.json({ ok: true, row });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

// ============================================================
// 블록 블래스트 (DUO BlockBlast / 1010!) — 솔로 무한 점수 / 랭킹
// 2026-05-21
// 로그인 유저만. UPSERT (난이도 X, 한 종류). TOP 10.
// ============================================================
const BLOCKBLAST_TOP_LIMIT = 50;

async function fetchBlockBlastLeaderboard(supabase, { dailyOnly = false }) {
  const base = supabase
    .from("blockblast_scores")
    .select("user_id, nickname, score, lines_cleared, blocks_placed, max_combo, duration_sec, created_at")
    .eq("flagged", false)
    .not("user_id", "is", null);

  if (dailyOnly) {
    const today = new Date().toISOString().slice(0, 10);
    base.gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
  }

  const { data, error } = await base
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(BLOCKBLAST_TOP_LIMIT);
  if (error) return { error };

  const rows = data || [];
  if (rows.length > 0) {
    const userIds = rows.map(r => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles").select("id, nickname, avatar_url").in("id", userIds);
    const profMap = new Map((profiles || []).map(p => [p.id, p]));
    for (const r of rows) {
      const p = profMap.get(r.user_id);
      if (p) {
        if (p.nickname) r.nickname = p.nickname;
        r.avatar_url = p.avatar_url || null;
      }
    }
  }
  return { rows };
}

app.post("/blockblast/score", async (req, res) => {
  try {
    const body = req.body || {};
    const score = Number(body.score);
    const linesCleared = Number(body.linesCleared || 0);
    const blocksPlaced = Number(body.blocksPlaced || 0);
    const maxCombo = Number(body.maxCombo || 0);
    const durationSec = Number(body.durationSec);
    const seed = body.seed != null ? Number(body.seed) : null;
    const clientRunId = body.clientRunId ? String(body.clientRunId).slice(0, 64) : null;

    if (!Number.isFinite(score) || score < 0) return res.status(400).json({ ok: false, error: "INVALID_SCORE" });
    if (!Number.isFinite(durationSec) || durationSec < 0) return res.status(400).json({ ok: false, error: "INVALID_DURATION" });

    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.status(401).json({ ok: false, error: "LOGIN_REQUIRED" });

    const { data: prof } = await supabaseAdmin
      .from("profiles").select("nickname").eq("id", userId).maybeSingle();
    const nickname = String(prof?.nickname || "익명").slice(0, 14);

    // sanity 검증
    let flagged = false;
    if (durationSec < 3) flagged = true;
    if (durationSec > 7200) flagged = true;
    if (score > durationSec * 1000 + 1000) flagged = true; // 초당 1000점 이상 = 의심
    if (blocksPlaced > durationSec * 30 + 100) flagged = true; // 초당 30 블록 이상 = 의심
    if (maxCombo > 50) flagged = true;
    if (linesCleared > blocksPlaced * 5 + 50) flagged = true; // 블록당 5줄 이상 = 의심
    if (!checkSolo("block", body, userId).ok) flagged = true; // 놓은 블록으로 다시 계산

    const { data: existing } = await supabaseAdmin
      .from("blockblast_scores")
      .select("id, score")
      .eq("user_id", userId).maybeSingle();

    const newScore = Math.round(score);
    const prevBest = existing?.score ?? -1;
    const isNewBest = newScore > prevBest;

    const payload = {
      user_id: userId,
      nickname,
      score: newScore,
      lines_cleared: Math.max(0, Math.min(9999, Math.round(linesCleared))),
      blocks_placed: Math.max(0, Math.min(9999, Math.round(blocksPlaced))),
      max_combo: Math.max(0, Math.min(50, Math.round(maxCombo))),
      duration_sec: Math.max(0, Math.min(7200, Math.round(durationSec))),
      seed: seed,
      flagged,
      client_run_id: clientRunId,
      created_at: new Date().toISOString(),
    };

    if (!existing) {
      const { error } = await supabaseAdmin.from("blockblast_scores").insert(payload);
      if (error) {
        if (String(error.code) === "23505") {
          return res.json({ ok: true, isNewBest: false, bestScore: prevBest });
        }
        console.error("[blockblast/score] insert error:", error);
        return res.status(500).json({ ok: false, error: "INSERT_FAIL" });
      }
    } else if (isNewBest) {
      const { error } = await supabaseAdmin
        .from("blockblast_scores")
        .update(payload)
        .eq("user_id", userId);
      if (error) {
        console.error("[blockblast/score] update error:", error);
        return res.status(500).json({ ok: false, error: "UPDATE_FAIL" });
      }
    }

    let globalRank = null, dailyRank = null, official = false;
    if (!flagged) {
      official = true;
      const myBest = isNewBest ? newScore : prevBest;

      const { data: higher } = await supabaseAdmin
        .from("blockblast_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest);
      globalRank = (higher?.length || 0) + 1;
      if (globalRank > BLOCKBLAST_TOP_LIMIT) globalRank = null;

      const today = new Date().toISOString().slice(0, 10);
      const { data: higherDaily } = await supabaseAdmin
        .from("blockblast_scores")
        .select("user_id, score")
        .eq("flagged", false).not("user_id", "is", null).gt("score", myBest)
        .gte("created_at", today + "T00:00:00Z").lt("created_at", today + "T23:59:59Z");
      dailyRank = (higherDaily?.length || 0) + 1;
      if (dailyRank > BLOCKBLAST_TOP_LIMIT) dailyRank = null;
    }

    res.json({
      ok: true,
      isNewBest,
      bestScore: isNewBest ? newScore : prevBest,
      flagged,
      official,
      globalRank,
      dailyRank,
    });
  } catch (err) {
    console.error("[blockblast/score]", err);
    res.status(500).json({ ok: false, error: "INTERNAL" });
  }
});

app.get("/blockblast/leaderboard/global", async (req, res) => {
  try {
    const result = await fetchBlockBlastLeaderboard(supabaseAdmin, { dailyOnly: false });
    if (result.error) { console.error("[blockblast/leaderboard/global]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/blockblast/leaderboard/daily", async (req, res) => {
  try {
    const result = await fetchBlockBlastLeaderboard(supabaseAdmin, { dailyOnly: true });
    if (result.error) { console.error("[blockblast/leaderboard/daily]", result.error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    res.json({ ok: true, rows: result.rows });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

app.get("/blockblast/leaderboard/me", async (req, res) => {
  try {
    const user = await getOptionalUser(req);
    const userId = user?.id || null;
    if (!userId) return res.json({ ok: true, row: null });
    const { data, error } = await supabaseAdmin
      .from("blockblast_scores")
      .select("nickname, score, lines_cleared, blocks_placed, max_combo, duration_sec, created_at")
      .eq("flagged", false).eq("user_id", userId)
      .maybeSingle();
    if (error) { console.error("[blockblast/leaderboard/me]", error); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
    let row = data || null;
    if (row) {
      const { data: prof } = await supabaseAdmin
        .from("profiles").select("nickname, avatar_url").eq("id", userId).maybeSingle();
      if (prof) {
        if (prof.nickname) row.nickname = prof.nickname;
        row.avatar_url = prof.avatar_url || null;
      }
      const { data: higher } = await supabaseAdmin
        .from("blockblast_scores")
        .select("user_id")
        .eq("flagged", false).not("user_id", "is", null).gt("score", row.score);
      let myRank = (higher?.length || 0) + 1;
      row.global_rank = myRank > BLOCKBLAST_TOP_LIMIT ? null : myRank;
    }
    res.json({ ok: true, row });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: "INTERNAL" }); }
});

// ── hot 랭킹: 최근 플레이 집계(content_recent_plays) 1시간마다 갱신 ──
//   로비 기본 정렬 hot_score = 최근7일×3 + 최근30일×1 + 총플레이×0.05 가 이 집계표를 참조.
//   1시간 주기라 브라우징 중 순위가 흔들리지 않음(페이지네이션 안정).
async function refreshRecentPlays() {
  try {
    const { error } = await supabaseAdmin.rpc("refresh_content_recent_plays");
    if (error) console.error("[hot] refresh_content_recent_plays error:", error.message);
  } catch (e) {
    console.error("[hot] refreshRecentPlays exception:", e);
  }
}
refreshRecentPlays();                              // 부팅 시 1회
setInterval(refreshRecentPlays, 60 * 60 * 1000);   // 이후 1시간마다

const _shutdown = registerModeration(io, supabaseAdmin); process.on("SIGTERM", _shutdown); // 신고·차단, 새로 배포할 때 미리 알림
server.listen(process.env.PORT || 3001, () => {
  console.log(`Backend listening on http://localhost:${process.env.PORT || 3001}`);
});
