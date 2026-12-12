// =========================
// 채팅 전달 공용 (2026-12-11) — 신년 운세 진단소(fo:*)·채팅 주식시장(sk:*)
// · 스트리머 화면이 "<p>:link" 로 채팅을 연결하면, 시청자 채팅 중 느낌표(!) 명령만 골라 "<p>:chat" {id, nick, text} 로 보냄
// · 게임 계산은 화면(브라우저)이 함 — 랭킹·DB 없음 (서버는 전달만)
// · 채팅 연결은 채팅 경주와 같은 함수(linkChat) — 키 "dw_<p>_소켓번호", admin 스트리머 기록 contentMode 로 남음
// =========================
import { parseAmount } from "./duowars-stream.js";
const now = () => Date.now();
function pickText(m) { return [m?.content, m?.message, m?.msg, m?.text, m?.content?.message, m?.content?.content].find(v => typeof v === "string"); }
const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const CTRL = /[\u0000-\u001f​-‏‪-‮<>]/g;

/**
 * cfg: { prefix: "fo", mode: "fortune", accept: RegExp (느낌표 뒤 첫 낱말), maxLen, gapMs, perSec }
 */
export function registerChatRelay(io, hooks = {}, cfg) {
  const P = cfg.prefix, MAXLEN = cfg.maxLen || 40, GAP = cfg.gapMs ?? 800, PERSEC = cfg.perSec || 200;
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = "dw_" + P + "_" + String(socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    let linked = false, linking = 0, tries = new Map(), sec = 0, secCount = 0, info = null, seen = new Map(), lastResult = 0, gameAt = 0, linkPlat = null, profAt = 0;
    const donSeen = new Map();
    // 12-11 3차: 후원 (cfg.donations 일 때만) → "<p>:don" {id, nick, amount(원), msg}
    const onDonation = (raw) => {
      if (!cfg.donations) return;
      try {
        let d = raw; if (typeof d === "string") { try { d = JSON.parse(d); } catch { return; } } if (!d || typeof d !== "object") return;
        const p = linkPlat; let amount = null;
        if (p === "chzzk" || p === "twitch") amount = parseAmount(String(d.payAmount ?? "").replace(/[,\s]/g, ""));
        else if (p === "soop") { const n = Number(d.balloons); amount = Number.isSafeInteger(n) && n > 0 ? parseAmount(n * 100) : null; }
        else if (p === "cime") { const n = Number(String(d.payAmountNumber ?? d.payAmount ?? "").replace(/[,\s]/g, "")); amount = Number.isSafeInteger(n) ? parseAmount(n) : null; }
        if (amount === null || !(amount > 0)) return;
        const t = now(), uid = d.donationId || d.id || d.eventId || d.msgId || null;
        const k = uid ? "id:" + uid : "h:" + [d.donatorChannelId || "anon", amount, String(d.donationText || "").slice(0, 60)].join("|");
        const prev = donSeen.get(k); if (prev != null && (uid || (p !== "soop" && t - prev < 3000))) return;
        donSeen.set(k, t); if (donSeen.size > 500) for (const [kk, v] of donSeen) if (t - v > 600000) donSeen.delete(kk);
        const id = str(d.donatorChannelId ?? d.userId ?? d.uid).slice(0, 64);
        const nick = str(d.donatorNickname ?? d.nickname).replace(CTRL, "").trim().slice(0, 14) || "익명 후원자";
        const msg = str(d.donationText ?? d.message ?? d.msg).replace(CTRL, "").trim().slice(0, 60);
        if (id && (seen.size < 5000 || seen.has(id))) seen.set(id, nick);
        socket.emit(P + ":don", { id: id || null, nick, amount, msg });
      } catch {}
    };
    const unlink = () => { if (linked || linking) { try { hooks.unlinkChat?.(key); } catch {} } linked = false; };
    const onChat = (m) => {
      let text = pickText(m); if (!text) return;
      text = text.replace(CTRL, "").trim().replace(/^！/, "!"); if (text[0] !== "!" || text.length < 2) return;
      const word = text.slice(1).split(/\s+/)[0]; if (!cfg.accept.test(word)) return;
      let prof = m?.profile; if (typeof prof === "string") { try { prof = JSON.parse(prof); } catch { prof = null; } }
      const id = String(m?.senderChannelId ?? m?.uid ?? prof?.nickname ?? "").slice(0, 64); if (!id) return;
      const nick = String(prof?.nickname ?? m?.nickname ?? m?.nick ?? "시청자").replace(CTRL, "").trim().slice(0, 14) || "시청자";
      const t = now(); if (t - (tries.get(id) || 0) < GAP) return; tries.set(id, t); if (tries.size > 20000) tries.clear();
      const s = Math.floor(t / 1000); if (s !== sec) { sec = s; secCount = 0; } if (secCount >= PERSEC) return; secCount++;
      if (seen.size < 5000 || seen.has(id)) seen.set(id, nick); // 결과 저장 때 "진짜 채팅한 시청자"만 받기
      socket.emit(P + ":chat", { id, nick, text: text.slice(0, MAXLEN) });
    };
    socket.on(P + ":link", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        if (!hooks.linkChat) return cb({ ok: false, error: "NO_LINKER" });
        if (linking && now() - linking < 30000) return cb({ ok: false, error: "BUSY" });
        const platform = ["chzzk", "cime", "soop", "twitch"].includes(pl.platform) ? pl.platform : null;
        if (!platform || (platform !== "soop" && platform !== "twitch" && !str(pl.accessToken)) || ((platform === "soop" || platform === "twitch") && !str(pl.url))) return cb({ ok: false, error: "BAD_LINK" });
        if (linked) unlink();
        linking = now(); linkPlat = platform;
        const res = await hooks.linkChat({ platform, key, accessToken: (platform === "soop" || platform === "twitch") ? null : str(pl.accessToken).slice(0, 2000), soopUrl: (platform === "soop" || platform === "twitch") ? str(pl.url).slice(0, 200) : null,
          channelId: str(pl.channelId).slice(0, 100) || null, nickname: str(pl.nickname).slice(0, 30) || null, hostUserId: me.isGuest ? null : me.id, roomCode: key, contentMode: cfg.mode,
          onDonation, onChat, onClose: () => { linked = false; socket.emit(P + ":linkLost", {}); } });
        linking = 0;
        if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        linked = !!res?.ok;
        if (linked) {
          info = { platform, channelId: str(res.channelId).slice(0, 100) || null, nick: str(res.nickname).slice(0, 30) || str(pl.nickname).slice(0, 30) || null, at: now() }; seen = new Map();
          // 치지직·씨미: 화면이 보낸 채널 번호는 믿지 않음 → 토큰으로 플랫폼에 직접 물어본 "내 채널"만 (다른 방송 명예의 전당 사칭 막기). 못 물어보면 저장만 끔
          if (hooks.saveResult && platform !== "soop" && platform !== "twitch") { const who = hooks.whoAmI ? await hooks.whoAmI(platform, str(pl.accessToken)).catch(() => null) : null; info.channelId = who?.channelId || null; if (who?.nickname) info.nick = who.nickname; }
        }
        cb(res?.ok ? { ok: true, nickname: str(res.nickname).slice(0, 30) || str(pl.nickname).slice(0, 30), channelId: info?.channelId || null } : { ok: false, error: String(res?.error || "연결 실패").slice(0, 120) });
      } catch (e) { linking = 0; cb({ ok: false, error: String(e?.message || e).slice(0, 120) }); }
    });
    // 판이 끝나면 결과 저장 (hooks.saveResult 있을 때만) — 채널은 서버가 연결로 확인한 값만 씀
    socket.on(P + ":result", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {};
      try {
        if (!hooks.saveResult) return cb({ ok: false, error: "OFF" });
        if (!linked || !info?.channelId) return cb({ ok: false, error: "NOT_LINKED" });
        const t = now(); if (t - lastResult < 120_000) return cb({ ok: false, error: "TOO_SOON" });
        const minutes = Number(pl?.minutes); if (![5, 10, 15].includes(minutes)) return cb({ ok: false, error: "BAD" });
        if (!gameAt || t - gameAt < minutes * 60_000 * (cfg.minPlayRatio ?? 0.8)) return cb({ ok: false, error: "TOO_SHORT" }); // 판 시작(<p>:begin)부터 80% 이상 해야 저장
        const ACH = cfg.achs instanceof Set ? cfg.achs : null;
        const everyone = (Array.isArray(pl?.rows) ? pl.rows : []).slice(0, 60).map((r, i) => ({ id: str(r?.id).slice(0, 64), worth: Math.round(Number(r?.worth)), pct: Number(r?.pct), rank: i + 1,
            ach: ACH && Array.isArray(r?.ach) ? [...new Set(r.ach.map(str).filter(a => ACH.has(a)))].slice(0, 20) : [] }))
          .filter(r => r.id && seen.has(r.id) && Number.isFinite(r.worth) && r.worth >= 0 && r.worth <= 5e8 && Number.isFinite(r.pct) && r.pct >= -100 && r.pct <= 5e5)
          .map(r => ({ ...r, nick: seen.get(r.id) }));
        const rows = everyone.slice(0, 20);
        if (!rows.length) return cb({ ok: false, error: "EMPTY" });
        lastResult = t; gameAt = 0;
        const players = Math.min(5000, Math.max(rows.length, Number(pl?.players) | 0));
        const res = await hooks.saveResult({ platform: info.platform, channelId: info.channelId, channelNick: info.nick, minutes, players, rows, everyone });
        cb(res?.ok ? { ok: true, saved: rows.length, vSaved: !!res.vSaved } : { ok: false, error: String(res?.error || "SAVE_FAIL").slice(0, 80) });
      } catch (e) { cb({ ok: false, error: String(e?.message || e).slice(0, 80) }); }
    });
    socket.on(P + ":begin", () => { if (linked) gameAt = now(); });
    // 12-11 3차: 우리 방송 시청자 누적 기록(칭호용) — 이 연결에서 진짜 채팅한 시청자 것만
    socket.on(P + ":prof", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {};
      try {
        if (!hooks.profiles || !linked || !info?.channelId) return cb({ ok: false, error: "OFF" });
        const t = now(); if (t - profAt < 2500) return cb({ ok: false, error: "TOO_SOON" }); profAt = t;
        const ids = [...new Set((Array.isArray(pl?.ids) ? pl.ids : []).slice(0, 300).map(v => str(v).slice(0, 64)).filter(v => v && seen.has(v)))].slice(0, 200);
        if (!ids.length) return cb({ ok: true, list: {} });
        cb(await hooks.profiles(info.platform, info.channelId, ids));
      } catch (e) { cb({ ok: false, error: "ERR" }); }
    });
    socket.on(P + ":unlink", (pl, cb) => { unlink(); linking = 0; if (typeof cb === "function") cb({ ok: true }); });
    socket.on("disconnect", () => { unlink(); tries.clear(); });
  });
}

// 느낌표 뒤 첫 낱말로 받을 명령 (한/日/EN)
export const FORTUNE_ACCEPT = /^(운세|신년운세|소원|궁합|運勢|おみくじ|願い|ねがい|相性|fortune|luck|wish|match)$/i;
export const STOCK_ACCEPT = /^(참가|사|살래|매수|팔|팔래|매도|지갑|잔고|올인|전부팔|공매도|숏|갚기|갚아|청산|빚투|영끌|루머|찌라시|상장|회장|재기|[1-3]|参加|買う|かう|売る|うる|財布|全部売る|空売り|からうり|買い戻し|返済|レバ|レバレッジ|噂|うわさ|上場|会長|復活|join|buy|sell|wallet|bal|allin|sellall|short|cover|repay|lev|leverage|rumor|ipo|list|chair|revive|개미|세력|콜|풋|상승|하락|떡상|떡락|오른다|내린다|쇼핑|명품|상점|청약|アリ|あり|仕手|コール|プット|上がる|あがる|下がる|さがる|上昇|下落|買い物|ショップ|抽選|ant|ants|whale|whales|shark|call|put|up|down|dump|moon|shop|lux|sub|subscribe|오름|내림|간다|망함)$/i;
