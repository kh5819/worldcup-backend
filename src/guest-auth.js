// 손님(게스트) 본인 확인 (2026-12-14) — 손님 번호는 방 사람들에게 보이므로 비밀 열쇠를 같이 확인
// · 새 번호(guest_s + 23자): 열쇠에서 계산한 값과 같아야 함 (서버가 다시 켜져도 확인 가능)
// · 전에 만든 번호: 처음 본 열쇠와 묶음(메모리). 열쇠를 안 보내는 옛 화면은 같은 주소에서만 이어 씀
import { createHash } from "node:crypto";

const SELF_RE = /^guest_s[0-9a-f]{23}$/, KEY_RE = /^[0-9a-f]{48}$/;
const IDLE_MS = 12 * 3600_000, KEYLESS_IDLE_MS = 10 * 60_000, MAX = 200_000;
const sha = (s) => createHash("sha256").update(s).digest("hex");
const bound = new Map(); // 번호 -> { h: 열쇠 요약|null, ip, at, conns }

export function idFromKey(key) { return "guest_s" + sha("playduo-guest:" + key).slice(0, 23); }
const stale = (b, t) => !b.conns && t - b.at > (b.h ? IDLE_MS : KEYLESS_IDLE_MS);

/** 이 번호의 주인이 맞는지. bind=false 면 확인만 하고 묶지 않음 */
export function verifyGuest(id, key, ip, { bind = true } = {}) {
  if (typeof id !== "string" || !id.startsWith("guest_")) return false;
  const k = typeof key === "string" && KEY_RE.test(key) ? key : null;
  if (SELF_RE.test(id)) return !!k && idFromKey(k) === id;
  const t = Date.now(), h = k ? sha(k) : null;
  let b = bound.get(id);
  if (b && stale(b, t)) { bound.delete(id); b = null; }
  if (!b) {
    if (bind) { if (bound.size >= MAX) bound.delete(bound.keys().next().value); bound.set(id, { h, ip, at: t, conns: 0 }); }
    return true;
  }
  const ok = b.h ? (h ? b.h === h : b.ip === ip) : b.ip === ip;
  if (!ok) return false;
  b.at = t; if (h && !b.h) b.h = h; if (h) b.ip = ip;
  return true;
}
export function guestConnected(id) { const b = bound.get(id); if (b) b.conns++; }
export function guestGone(id) { const b = bound.get(id); if (b) { b.conns = Math.max(0, b.conns - 1); b.at = Date.now(); } }
setInterval(() => { const t = Date.now(); for (const [id, b] of bound) if (stale(b, t)) bound.delete(id); }, 600_000).unref();

/** API: 손님 번호를 보낸 요청에서 본인이 아니면 번호를 지움 (그 뒤 코드는 "주인 아님"으로 처리) */
export function guestHttp(ipOf) {
  return (req, _res, next) => {
    const key = req.headers["x-guest-key"], ip = ipOf(req);
    for (const n of Object.keys(req.headers)) {
      if (/^x-[a-z0-9]+-guest$/.test(n) && String(req.headers[n]).startsWith("guest_") && !verifyGuest(String(req.headers[n]), key, ip, { bind: false })) delete req.headers[n];
    }
    const g = req.body?.guestId;
    if (typeof g === "string" && g.startsWith("guest_") && !verifyGuest(g, key, ip, { bind: false })) req.body.guestId = "";
    next();
  };
}
/** 소켓: 다른 손님 번호를 내 것이라고 보내는 이벤트(손님 기록 합치기 등) 막기 */
export function guardGuestPayload(socket, ip) {
  socket.use((packet, next) => {
    const p = packet[1];
    if (p && typeof p === "object" && typeof p.guestId === "string" && p.guestId.startsWith("guest_") && p.guestId !== socket.user?.id
      && !verifyGuest(p.guestId, socket.handshake.auth?.guestKey, ip)) p.guestId = "";
    next();
  });
}
