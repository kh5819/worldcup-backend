// =========================
// 함정 제작소 — 맵 공방·타임어택 기록 저장 (2026-12-11)
// · 표: sql/tf_ugc_20261211.sql (tf_maps·tf_map_likes·tf_map_reports·tf_ta_best). RLS만 켜고 정책 없음 → 서버만 읽고 씀
// · 맵은 서버가 검사(validateDef)·돌파 증명 확인을 끝낸 것만 저장. 기록은 서버가 입력을 다시 돌려 확인한 시간만
// · DB가 없으면(시험 서버) 메모리에 저장 · 표가 없거나 느려도 게임은 그대로 (5분 뒤 다시 시도)
// · 플레이 수는 모아 두었다가 30초마다 한 번에 (DB 부담 줄이기)
// =========================
const KEY_RE = /^(guest_[A-Za-z0-9_-]{4,74}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export const validKey = (k) => typeof k === "string" && KEY_RE.test(k);
const CODE_CH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const genCode = () => { let s = ""; for (let i = 0; i < 6; i++) s += CODE_CH[Math.floor(Math.random() * CODE_CH.length)]; return s; };
export const CODE_RE = /^[A-Z2-9]{6}$/;
export const LIMITS = { perDay: 8, perOwner: 60, page: 24, hideAt: 5, taTop: 30 };
const DAY = 86400_000;

export function createStore(SA) {
  return SA ? dbStore(SA) : memStore();
}

// 회원은 지금 프로필 닉네임 우선 (닉네임 바꾸면 바로 반영)
async function withProfiles(SA, rows) {
  const ids = [...new Set(rows.map(r => r.user_id).filter(Boolean))]; if (!ids.length || !SA) return rows;
  try { const { data } = await SA.from("profiles").select("id, nickname").in("id", ids); const m = new Map((data || []).map(p => [p.id, p.nickname])); return rows.map(r => (r.user_id && m.get(r.user_id) ? { ...r, nickname: m.get(r.user_id) } : r)); } catch { return rows; }
}
const summary = (r, key, liked) => ({ code: r.code, name: r.name, nick: (r.nickname || "?").slice(0, 20), theme: r.theme, w: r.w, h: r.h, objs: r.n_objs, clearMs: r.clear_ms, plays: r.plays, clears: r.clears, likes: r.likes, at: r.created_at, mine: !!key && r.owner_key === key, liked: !!liked, rows: r.def?.rows || [] });

// ---------- Supabase ----------
function dbStore(SA) {
  let down = 0, warned = false; const cache = new Map(), playBuf = new Map(); let lists = new Map(), taBoard = new Map();
  const up = () => !down || Date.now() - down > 5 * 60_000;
  const off = (error) => { if (/does not exist|schema cache|relation/i.test(error?.message || "")) { if (!warned) { warned = true; console.warn("[tf-store] 표 없음 — sql/tf_ugc_20261211.sql 적용 전"); } down = Date.now(); return true; } return false; };
  const fail = (tag, error) => { if (!off(error)) console.error("[tf-store] " + tag, error?.message || error); return { ok: false, error: down ? "NOT_READY" : "BUSY" }; };
  const timer = setInterval(flushPlays, 30_000); timer.unref?.();
  async function flushPlays() {
    if (!playBuf.size || !up()) return; const items = [...playBuf.entries()]; playBuf.clear();
    for (const [code, v] of items) {
      try { const { data, error } = await SA.from("tf_maps").select("id, plays, clears").eq("code", code).maybeSingle(); if (error || !data) continue; await SA.from("tf_maps").update({ plays: data.plays + v.plays, clears: data.clears + v.clears }).eq("id", data.id); const c = cache.get(code); if (c) { c.row.plays += v.plays; c.row.clears += v.clears; } } catch (e) { console.error("[tf-store] plays", e?.message || e); }
    }
  }
  async function publish({ key, isGuest, nick, def, clearMs }) {
    if (!up()) return { ok: false, error: "NOT_READY" }; if (!validKey(key)) return { ok: false, error: "BAD_USER" };
    const since = new Date(Date.now() - DAY).toISOString();
    const { count: nDay, error: e1 } = await SA.from("tf_maps").select("id", { count: "exact", head: true }).eq("owner_key", key).gte("created_at", since); if (e1) return fail("count", e1);
    if ((nDay || 0) >= LIMITS.perDay) return { ok: false, error: "DAY_LIMIT" };
    const { count: nAll } = await SA.from("tf_maps").select("id", { count: "exact", head: true }).eq("owner_key", key).eq("status", "public");
    if ((nAll || 0) >= LIMITS.perOwner) return { ok: false, error: "OWNER_LIMIT" };
    const { id, n, ...body } = def;
    for (let i = 0; i < 5; i++) {
      const code = genCode();
      const row = { code, owner_key: key, user_id: isGuest ? null : key, guest_id: isGuest ? key : null, nickname: String(nick || "").slice(0, 14) || null, name: def.name, theme: def.theme, def: body, w: def.w, h: def.h, n_objs: def.objs.length, clear_ms: clearMs };
      const { error } = await SA.from("tf_maps").insert(row);
      if (!error) { lists = new Map(); return { ok: true, code }; }
      if (!/duplicate|unique/i.test(error.message)) return fail("insert", error);
    }
    return { ok: false, error: "BUSY" };
  }
  async function getRow(code) {
    const c = cache.get(code); if (c && Date.now() - c.at < 5 * 60_000) return c.row;
    const { data, error } = await SA.from("tf_maps").select("*").eq("code", code).maybeSingle(); if (error) { fail("get", error); return null; }
    if (data) { cache.set(code, { row: data, at: Date.now() }); if (cache.size > 500) cache.delete(cache.keys().next().value); }
    return data || null;
  }
  async function get(code, key) {
    if (!CODE_RE.test(code) || !up()) return { ok: false, error: up() ? "NOT_FOUND" : "NOT_READY" };
    const r = await getRow(code); if (!r || r.status === "deleted" || (r.status === "hidden" && r.owner_key !== key)) return { ok: false, error: "NOT_FOUND" };
    let liked = false; if (validKey(key)) { const { data } = await SA.from("tf_map_likes").select("map_id").eq("map_id", r.id).eq("player_key", key).maybeSingle(); liked = !!data; }
    const [p] = await withProfiles(SA, [r]);
    return { ok: true, map: { ...summary(p, key, liked), hidden: r.status === "hidden" }, def: { ...r.def, id: "u:" + r.code, n: [r.name, r.name, r.name], name: r.name } };
  }
  async function list({ sort = "hot", key, page = 0 }) {
    if (!up()) return { ok: false, error: "NOT_READY" };
    const pg = Math.max(0, Math.min(20, page | 0)), ck = sort + ":" + pg;
    let rows;
    if (sort !== "mine") { const c = lists.get(ck); if (c && Date.now() - c.at < 20_000) rows = c.rows; }
    if (!rows) {
      let q = SA.from("tf_maps").select("id, code, owner_key, user_id, nickname, name, theme, def, w, h, n_objs, clear_ms, plays, clears, likes, created_at, status");
      if (sort === "mine") { if (!validKey(key)) return { ok: true, list: [] }; q = q.eq("owner_key", key).neq("status", "deleted").order("created_at", { ascending: false }); }
      else { q = q.eq("status", "public"); q = sort === "new" ? q.order("created_at", { ascending: false }) : sort === "played" ? q.order("plays", { ascending: false }).order("created_at", { ascending: false }) : q.order("likes", { ascending: false }).order("plays", { ascending: false }).order("created_at", { ascending: false }); }
      const { data, error } = await q.range(pg * LIMITS.page, pg * LIMITS.page + LIMITS.page - 1); if (error) return fail("list", error);
      rows = await withProfiles(SA, data || []); if (sort !== "mine") lists.set(ck, { rows, at: Date.now() });
    }
    let liked = new Set();
    if (validKey(key) && rows.length) { const { data } = await SA.from("tf_map_likes").select("map_id").eq("player_key", key).in("map_id", rows.map(r => r.id)); liked = new Set((data || []).map(d => d.map_id)); }
    return { ok: true, list: rows.map(r => ({ ...summary(r, key, liked.has(r.id)), hidden: r.status === "hidden" })) };
  }
  async function recount(table, id, col) { const { count } = await SA.from(table).select("map_id", { count: "exact", head: true }).eq("map_id", id); await SA.from("tf_maps").update({ [col]: count || 0 }).eq("id", id); return count || 0; }
  async function like(code, key, on) {
    if (!validKey(key) || !up()) return { ok: false, error: "BAD_USER" }; const r = await getRow(code); if (!r || r.status !== "public") return { ok: false, error: "NOT_FOUND" };
    if (r.owner_key === key) return { ok: false, error: "OWN_MAP" };
    const { error } = on ? await SA.from("tf_map_likes").upsert({ map_id: r.id, player_key: key }, { onConflict: "map_id,player_key", ignoreDuplicates: true }) : await SA.from("tf_map_likes").delete().eq("map_id", r.id).eq("player_key", key);
    if (error) return fail("like", error);
    const n = await recount("tf_map_likes", r.id, "likes"); r.likes = n; lists = new Map(); return { ok: true, likes: n, liked: !!on };
  }
  async function report(code, key, reason) {
    if (!validKey(key) || !up()) return { ok: false, error: "BAD_USER" }; const r = await getRow(code); if (!r || r.status === "deleted") return { ok: false, error: "NOT_FOUND" };
    const { error } = await SA.from("tf_map_reports").upsert({ map_id: r.id, player_key: key, reason: String(reason || "").slice(0, 60) || null }, { onConflict: "map_id,player_key", ignoreDuplicates: true }); if (error) return fail("report", error);
    const n = await recount("tf_map_reports", r.id, "reports");
    if (n >= LIMITS.hideAt && r.status === "public") { await SA.from("tf_maps").update({ status: "hidden", updated_at: new Date().toISOString() }).eq("id", r.id); r.status = "hidden"; lists = new Map(); }
    return { ok: true };
  }
  async function remove(code, key) {
    const r = await getRow(code); if (!r || r.owner_key !== key) return { ok: false, error: "NOT_OWNER" };
    const { error } = await SA.from("tf_maps").update({ status: "deleted", updated_at: new Date().toISOString() }).eq("id", r.id); if (error) return fail("remove", error);
    r.status = "deleted"; lists = new Map(); return { ok: true };
  }
  function addPlays(code, plays, clears = 0) { if (!CODE_RE.test(code)) return; const v = playBuf.get(code) || { plays: 0, clears: 0 }; v.plays += plays; v.clears += clears; playBuf.set(code, v); }
  // 타임어택
  async function taRecord({ day, key, isGuest, nick, ms, tries }) {
    if (!validKey(key) || !up()) return { ok: false, error: "NOT_READY" };
    const { data, error } = await SA.from("tf_ta_best").select("best_ms, tries").eq("day", day).eq("player_key", key).maybeSingle(); if (error) return fail("ta read", error);
    const prev = data?.best_ms || 0, better = !prev || ms < prev, nowIso = new Date().toISOString();
    const row = { day, player_key: key, user_id: isGuest ? null : key, guest_id: isGuest ? key : null, nickname: String(nick || "").slice(0, 14) || null, best_ms: better ? ms : prev, tries: Math.min(100000, (data?.tries || 0) + Math.max(1, Math.min(999, tries | 0))), updated_at: nowIso };
    if (better) row.best_at = nowIso;
    const { error: e2 } = await SA.from("tf_ta_best").upsert(row, { onConflict: "day,player_key" }); if (e2) return fail("ta write", e2);
    taBoard.delete(day); return { ok: true, best: row.best_ms, newBest: better, prev };
  }
  async function taTop(day, key) {
    if (!up()) return { ok: false, error: "NOT_READY" };
    let b = taBoard.get(day);
    if (!b || Date.now() - b.at > 15_000) {
      const { data, error } = await SA.from("tf_ta_best").select("player_key, user_id, nickname, best_ms, tries, guest_id").eq("day", day).order("best_ms", { ascending: true }).order("best_at", { ascending: true }).limit(LIMITS.taTop); if (error) return fail("ta top", error);
      const rows = await withProfiles(SA, data || []); b = { at: Date.now(), list: rows.map((r, i) => ({ rank: i + 1, name: (r.nickname || "?").slice(0, 20), ms: r.best_ms, tries: r.tries, guest: !!r.guest_id, k: r.player_key })) }; taBoard.set(day, b); if (taBoard.size > 5) taBoard.delete(taBoard.keys().next().value);
    }
    let me = null;
    if (validKey(key)) { const m = b.list.find(r => r.k === key); if (m) me = { rank: m.rank, ms: m.ms }; else { const { data } = await SA.from("tf_ta_best").select("best_ms").eq("day", day).eq("player_key", key).maybeSingle(); if (data) { const { count } = await SA.from("tf_ta_best").select("player_key", { count: "exact", head: true }).eq("day", day).lt("best_ms", data.best_ms); me = { rank: (count || 0) + 1, ms: data.best_ms }; } } }
    return { ok: true, list: b.list.map(({ k, ...r }) => ({ ...r, me: k === key })), me };
  }
  return { publish, get, list, like, report, remove, addPlays, taRecord, taTop, flushPlays, kind: "db" };
}

// ---------- 메모리 (시험 서버·DB 없음) ----------
function memStore() {
  const maps = new Map(), likes = new Set(), reports = new Set(), ta = new Map(); let n = 0;
  return {
    kind: "mem", _maps: maps,
    async publish({ key, isGuest, nick, def, clearMs }) {
      if (!validKey(key)) return { ok: false, error: "BAD_USER" };
      const mine = [...maps.values()].filter(r => r.owner_key === key);
      if (mine.filter(r => Date.now() - r.t < DAY).length >= LIMITS.perDay) return { ok: false, error: "DAY_LIMIT" };
      let code; do code = genCode(); while (maps.has(code));
      const { id, n: nm, ...body } = def;
      maps.set(code, { id: ++n, code, owner_key: key, nickname: nick, name: def.name, theme: def.theme, def: body, w: def.w, h: def.h, n_objs: def.objs.length, clear_ms: clearMs, plays: 0, clears: 0, likes: 0, reports: 0, status: "public", created_at: new Date().toISOString(), t: Date.now() });
      return { ok: true, code };
    },
    async get(code, key) { const r = maps.get(code); if (!r || r.status === "deleted" || (r.status === "hidden" && r.owner_key !== key)) return { ok: false, error: "NOT_FOUND" }; return { ok: true, map: { ...summary(r, key, likes.has(r.id + ":" + key)), hidden: r.status === "hidden" }, def: { ...r.def, id: "u:" + code, n: [r.name, r.name, r.name], name: r.name } }; },
    async list({ sort = "hot", key }) {
      let rows = [...maps.values()].filter(r => (sort === "mine" ? r.owner_key === key && r.status !== "deleted" : r.status === "public"));
      rows.sort((a, b) => (sort === "new" || sort === "mine" ? b.t - a.t : sort === "played" ? b.plays - a.plays || b.t - a.t : b.likes - a.likes || b.plays - a.plays || b.t - a.t));
      return { ok: true, list: rows.slice(0, LIMITS.page).map(r => ({ ...summary(r, key, likes.has(r.id + ":" + key)), hidden: r.status === "hidden" })) };
    },
    async like(code, key, on) { const r = maps.get(code); if (!r || r.status !== "public") return { ok: false, error: "NOT_FOUND" }; if (r.owner_key === key) return { ok: false, error: "OWN_MAP" }; const k = r.id + ":" + key; if (on) likes.add(k); else likes.delete(k); r.likes = [...likes].filter(x => x.startsWith(r.id + ":")).length; return { ok: true, likes: r.likes, liked: !!on }; },
    async report(code, key) { const r = maps.get(code); if (!r) return { ok: false, error: "NOT_FOUND" }; reports.add(r.id + ":" + key); r.reports = [...reports].filter(x => x.startsWith(r.id + ":")).length; if (r.reports >= LIMITS.hideAt) r.status = "hidden"; return { ok: true }; },
    async remove(code, key) { const r = maps.get(code); if (!r || r.owner_key !== key) return { ok: false, error: "NOT_OWNER" }; r.status = "deleted"; return { ok: true }; },
    addPlays(code, p, c = 0) { const r = maps.get(code); if (r) { r.plays += p; r.clears += c; } },
    async taRecord({ day, key, nick, ms, tries }) { const k = day + ":" + key, o = ta.get(k), better = !o || ms < o.ms; ta.set(k, { day, key, nick, ms: better ? ms : o.ms, tries: (o?.tries || 0) + (tries | 0), at: better ? Date.now() : o.at }); return { ok: true, best: ta.get(k).ms, newBest: better, prev: o?.ms || 0 }; },
    async taTop(day, key) { const l = [...ta.values()].filter(v => v.day === day).sort((a, b) => a.ms - b.ms || a.at - b.at); const list = l.slice(0, LIMITS.taTop).map((v, i) => ({ rank: i + 1, name: v.nick || "?", ms: v.ms, tries: v.tries, me: v.key === key })); const mi = l.findIndex(v => v.key === key); return { ok: true, list, me: mi >= 0 ? { rank: mi + 1, ms: l[mi].ms } : null }; },
    async flushPlays() {},
  };
}
