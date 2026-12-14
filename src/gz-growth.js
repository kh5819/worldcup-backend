// =========================
// 게임천국 성장 시스템 (2026-12-14) — 계정 레벨·도감·미션. 표: gz_level(사람당 1줄), gz_mission(사람·날짜당 1줄)
// · 시작할 때 서버가 서명한 표를 주고, 끝나면 시간·중복을 확인한 뒤 서버가 계산 (화면이 보낸 경험치는 안 씀)
// · 하루 최대치가 있고 보상이 꾸미기뿐. 혼자 하는 게임의 자동 조작까지 완전히 막지는 못함
// · 읽기에 실패하면 저장하지 않음(원래 기록을 덮어쓰지 않게). 끄기: 환경 변수 GZ_GROWTH=off
// =========================
import crypto from "crypto";
import { GAMES, gameOf, minSec, kstDay, weekStart, newDay, dayPlays, addRound, unlockedOf, cleanEquip, mergeGuest } from "./gz-core.js";

const AGE = 6 * 3600e3;
export function registerGrowth(app, SA, { requireAuth, io, now = Date.now } = {}) {
  const off = () => process.env.GZ_GROWTH === "off";
  const SECRET = crypto.createHash("sha256").update("duo-gz-growth:" + (process.env.SUPABASE_SERVICE_ROLE_KEY || "dev")).digest();
  const mac = (b) => crypto.createHmac("sha256", SECRET).update(b).digest("base64url");
  const sign = (o) => { const b = Buffer.from(JSON.stringify(o)).toString("base64url"); return b + "." + mac(b); };
  const open = (t) => { const [b, m] = String(t || "").split("."); if (!b || !m) return null; const w = mac(b); if (w.length !== m.length || !crypto.timingSafeEqual(Buffer.from(w), Buffer.from(m))) return null; try { return JSON.parse(Buffer.from(b, "base64url").toString()); } catch { return null; } };
  const last = new Map(), chain = new Map(); // 회원 → 마지막으로 인정한 시각 / 저장 차례
  const inOrder = (uid, fn) => { const p = (chain.get(uid) || Promise.resolve()).then(fn); const q = p.catch(() => {}); chain.set(uid, q); q.then(() => { if (chain.get(uid) === q) chain.delete(uid); }); return p; };
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  async function load(uid) {
    const day = kstDay(now());
    const [row, days] = await Promise.all([SA.from("gz_level").select("xp, plays, equip, guest_merged").eq("user_id", uid).maybeSingle().then(must), SA.from("gz_mission").select("day, xp_today, state").eq("user_id", uid).gte("day", weekStart(day)).then(must)]);
    const me = { xp: row?.xp || 0, plays: row?.plays || {}, equip: row?.equip || {}, merged: !!row?.guest_merged };
    let d = newDay(), weekBefore = 0, weekDone = false;
    for (const r of days || []) { if (r.day === day) d = { ...newDay(), ...r.state, xp: r.xp_today }; else weekBefore += dayPlays(r.state); if (r.state?.w) weekDone = true; }
    return { me, d, day, weekBefore, weekDone };
  }
  const saveMe = (uid, me) => SA.from("gz_level").upsert({ user_id: uid, xp: me.xp, plays: me.plays, unlocked: unlockedOf(me), equip: me.equip, guest_merged: me.merged, updated_at: new Date(now()).toISOString() }, { onConflict: "user_id" }).then(must);
  const view = (s) => ({ ok: true, day: s.day, xp: s.me.xp, plays: s.me.plays, equip: cleanEquip(s.me.equip, s.me), merged: s.me.merged, today: s.d, week: s.weekBefore + dayPlays(s.d), weekDone: s.weekDone });
  /** 다른 사람과 같은 방에 있는지 서버가 직접 봄 */
  function withFriend(uid) {
    try { for (const s of io.sockets.sockets.values()) if (s.user?.id === uid) for (const r of s.rooms) { if (r === s.id || /lobby|public|user|notif|list/i.test(r)) continue; for (const x of io.sockets.adapter.rooms.get(r) || []) { const o = io.sockets.sockets.get(x)?.user?.id; if (o && o !== uid) return true; } } } catch {}
    return false;
  }
  const wrap = (fn) => async (req, res) => { if (off()) return res.json({ ok: false, off: true }); try { await fn(req, res, req.user.id); } catch (e) { console.error("[gz-growth]", e.message); res.status(503).json({ ok: false, error: "BUSY" }); } };
  const ticket = (uid, g) => sign({ u: uid, g, t: now() });

  app.get("/gz/on", (_q, r) => r.json({ ok: !off() }));
  app.get("/gz/me", requireAuth, wrap(async (_q, res, uid) => res.json(view(await load(uid)))));
  app.post("/gz/start", requireAuth, wrap(async (req, res, uid) => { const g = gameOf(req.body?.game); if (!g) return res.status(400).json({ ok: false, error: "BAD_GAME" }); res.json({ ok: true, token: ticket(uid, g) }); }));
  app.post("/gz/finish", requireAuth, wrap(async (req, res, uid) => {
    const k = open(req.body?.token), t = now(); if (!k || k.u !== uid || !GAMES.includes(k.g) || t - k.t > AGE) return res.status(400).json({ ok: false, error: "BAD_TOKEN" });
    const friend = withFriend(uid);
    const out = await inOrder(uid, async () => {
      const from = Math.max(k.t, last.get(uid) || 0), real = (t - from) / 1000, act = Math.max(0, Number(req.body?.sec) || 0), sec = Math.min(real, act); // 창을 여러 개 띄워도 시간은 한 번만
      if (sec < minSec(k.g) - 1) return { ok: true, skip: true };
      const s = await load(uid), r = addRound(s.me, s.d, s.day, k.g, sec, { friend, weekBefore: s.weekBefore, weekDone: s.weekDone });
      const { xp, ...state } = r.d;
      must(await SA.from("gz_mission").upsert({ user_id: uid, day: s.day, xp_today: xp, state, updated_at: new Date(t).toISOString() }, { onConflict: "user_id,day" }));
      last.set(uid, t); await saveMe(uid, r.me);
      return { ...view({ ...s, me: r.me, d: r.d, weekDone: s.weekDone || !!r.d.w }), got: r.got, gain: r.x, up: r.up, stamp: r.stamp, game: k.g };
    });
    res.json({ ...out, token: ticket(uid, k.g) });
  }));
  app.post("/gz/equip", requireAuth, wrap(async (req, res, uid) => res.json(await inOrder(uid, async () => { const s = await load(uid); s.me.equip = cleanEquip({ ...s.me.equip, ...req.body }, s.me); await saveMe(uid, s.me); return view(s); }))));
  app.post("/gz/merge", requireAuth, wrap(async (req, res, uid) => res.json(await inOrder(uid, async () => { const s = await load(uid); if (!s.me.merged) { s.me = { ...mergeGuest(s.me, req.body), merged: true }; await saveMe(uid, s.me); } return view(s); }))));
  // 60일 지난 미션 기록 정리 (레벨·도감은 그대로) + 오래된 메모리 비우기
  setInterval(() => { const t = now(); for (const [u, at] of last) if (t - at > AGE) last.delete(u); if (!off()) SA.from("gz_mission").delete().lt("day", kstDay(t - 60 * 864e5)).then(({ error }) => { if (error) console.error("[gz-growth] clean", error.message); }, () => {}); }, 6 * 3600e3).unref();
}
