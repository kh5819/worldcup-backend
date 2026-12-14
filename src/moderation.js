// 멀티 방 신고·차단 + 서버 점검 안내 (2026-12-14)
// · 신고는 그려봐 신고함(draw_reports, 관리자 화면에 이미 있음)에 같이 쌓임: room_id="[게임] 방", word=상대 이름·글, reason=까닭
// · 차단 목록은 각자 기기에 있고 접속할 때 보냄. 차단한 사람이 있는 방에 상대가 들어오면 상대를 내보냄(방송 방 제외)
const REASONS = new Set(["name", "chat", "draw", "abuse", "cheat", "etc"]);
const LABEL = { name: "부적절한 이름", chat: "욕설·부적절한 글", draw: "부적절한 그림", abuse: "괴롭힘·방해", cheat: "부정행위", etc: "기타" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const JOIN = /^(?!cr:|is:|lbc:|kbc:|fbc:|sbc:|lgb:)(room:(create|join)|[a-z]+:(createRoom|joinRoom|create|join|rejoin))$/;
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);
const cleanBlocks = (v) => new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x.length <= 80).slice(0, 200));

export function registerModeration(io, db) {
  let closing = false;
  const roomsOf = (s) => [...s.rooms].filter((r) => r !== s.id && !/(^|:)bc:/.test(r) && (io.sockets.adapter.rooms.get(r)?.size || 0) <= 60);
  const mates = (s) => { const m = new Map(); for (const r of roomsOf(s)) for (const id of io.sockets.adapter.rooms.get(r) || []) { const o = io.sockets.sockets.get(id); if (o && o.user?.id && o.user.id !== s.user?.id) m.set(o.user.id, o); } return m; };
  const hits = new Map(), tooMany = (k, n) => { const t = Date.now(), a = (hits.get(k) || []).filter((x) => t - x < 600_000); if (a.length >= n) return true; a.push(t); hits.set(k, a); if (hits.size > 5000) hits.clear(); return false; };

  io.on("connection", (s) => {
    s.data.nick = clean(s.handshake.auth?.nickname, 20); s.data.blocks = cleanBlocks(s.handshake.auth?.blocks);
    s.use((packet, next) => {
      const [ev, p] = packet; if (typeof ev !== "string") return next();
      const ack = typeof packet.at(-1) === "function" ? packet.at(-1) : null;
      if (closing && /:(createRoom|create)$/.test(ev)) return ack?.({ ok: false, error: "SERVER_RESTARTING", reason: "서버를 새로 고치는 중이에요. 1분 뒤에 다시 해 주세요.", message: "서버를 새로 고치는 중이에요. 1분 뒤에 다시 해 주세요." });
      if (!JOIN.test(ev)) return next();
      const n = clean(p?.nickname ?? p?.name, 20); if (n) s.data.nick = n;
      if (ack) packet[packet.length - 1] = (r, ...a) => { ack(r, ...a); if (r?.ok) setImmediate(() => checkBlocks(s)); };
      next();
    });
    s.on("mod:blocks", (p) => { s.data.blocks = cleanBlocks(p?.ids); });
    s.on("mod:people", (_p, cb) => cb?.({ ok: true, people: [...mates(s)].slice(0, 60).map(([id, o]) => ({ id, name: o.data.nick || "", guest: !!o.user.isGuest })) }));
    s.on("mod:report", async (p, cb) => {
      const id = String(p?.id || ""), o = mates(s).get(id); if (!o) return cb?.({ ok: false, error: "NOT_HERE" });
      if (tooMany(s.user.id, 5)) return cb?.({ ok: false, error: "TOO_MANY" });
      const why = REASONS.has(p.reason) ? p.reason : "etc";
      const row = { room_id: `[${clean(p.game, 24) || "게임"}] ${clean(roomsOf(s)[0], 60)}`, drawer_user_id: UUID.test(id) ? id : null, reporter_user_id: !s.user.isGuest && UUID.test(s.user.id) ? s.user.id : null,
        word: `${o.data.nick || "이름 없음"}${o.user.isGuest ? ` (손님 ${id.slice(-6)})` : ""}`, reason: [LABEL[why], clean(p.detail, 200)].filter(Boolean).join(" · "), status: "pending" };
      try { const { error } = await db.from("draw_reports").insert(row); if (error) { console.error("[mod:report]", error.message); return cb?.({ ok: false, error: "SAVE_FAIL" }); } cb?.({ ok: true }); }
      catch (e) { console.error("[mod:report]", e?.message); cb?.({ ok: false, error: "SAVE_FAIL" }); }
    });
  });
  function checkBlocks(s) {
    if (!s.connected) return; const m = mates(s);
    for (const o of m.values()) if (o.data.blocks?.has(s.user.id)) return s.emit("mod:leave", {});
    const mine = [...m].filter(([id]) => s.data.blocks.has(id)); if (mine.length) s.emit("mod:here", { names: mine.map(([, o]) => o.data.nick || "") });
  }
  // 새로 배포하거나 껐다 켤 때: 먼저 알리고 새 방을 막은 뒤 20초 있다가 끔
  return function shutdown() { if (closing) return; closing = true; io.emit("srv:restart", { sec: 20 }); console.log("[shutdown] 20초 뒤 종료"); setTimeout(() => process.exit(0), 20_000); };
}
