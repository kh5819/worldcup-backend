// =========================
// 채팅 몬스터 습격 (2026-12-04)  이벤트 prefix 'cm:*'
// · 스트리머 혼자 하는 타자 디펜스. 게임 판정은 전부 화면(브라우저)에서 함
// · 서버는 방송 채팅을 이어 주기만 함: 시청자가 "!사과" → 그 스트리머 화면에 cm:chat {id, nick, word}
// · 채팅 연결은 대전쟁과 같은 함수(linkChat) — 키 "dw_cm_소켓번호", admin 기록 contentMode "chatmon"
// · 랭킹: cm:start 때 서버가 씨앗을 줌 → 끝나면 화면이 입력 기록(친 글자·고른 증강·받은 채팅)을 보냄
//   → 서버가 cm-core.js(화면과 같은 파일)로 판을 다시 돌려 나온 점수만 기록. 채팅은 서버가 실제로 보낸 것만 인정
//   혼자 하기(solo) 랭킹 / 스트리머 연동(streamer) 랭킹 따로. 스트리머 랭킹은 시청자 3명 이상 참여한 판만
// =========================
import { replay, DT } from "./cm-core.js";
import { createCmRank } from "./cm-rank.js";
const LINK_MAX_PER_SEC = 40;      // 한 방송에서 화면으로 보내는 채팅 수 (초당)
const VIEWER_GAP = 1200;          // 같은 시청자 채팅 간격 (ms)
const now = () => Date.now();

/** "!사과" → "사과" (한글·일본어 가나/한자·영어·숫자, 1~10글자). 아니면 null — 언어별 자세한 판정은 cm-core가 함 */
export function cmWord(raw) {
  if (typeof raw !== "string" || raw.length > 40 || !/^\s*[!！]/.test(raw)) return null;
  const w = raw.replace(/^\s*[!！]+/, "").normalize("NFKC").replace(/\s+/g, "");
  if (!w || w.length > 10 || !/^[가-힣ぁ-ゖァ-ヺー一-龯々a-zA-Z0-9]+$/.test(w)) return null;
  return w;
}
function pickText(m) {
  return [m?.content, m?.message, m?.msg, m?.text, m?.content?.message, m?.content?.content].find(v => typeof v === "string");
}

const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : ""); // 글자·숫자만 받음 (객체를 String()에 넣으면 서버가 죽을 수 있음)
const cleanNick = (s, d) => str(s).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e<>]/g, "").trim().slice(0, 14) || d;
export const CMS = { minViewers: 3, maxLog: 60000, maxFrames: 60 * 60 * 90 };

export function registerChatMon(io, hooks = {}) {
  const RANK = hooks.rank || createCmRank(hooks.supabase || null);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = "dw_cm_" + String(socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    let linked = false, linking = 0, tries = new Map(), sec = 0, secCount = 0, link = null, game = null, startAt = 0, rankAt = 0;
    const unlink = () => { if (linked || linking) { try { hooks.unlinkChat?.(key); } catch {} } linked = false; };
    const onChat = (m) => {
      const w = cmWord(pickText(m)); if (!w) return;
      let prof = m?.profile; if (typeof prof === "string") { try { prof = JSON.parse(prof); } catch { prof = null; } }
      const id = String(m?.senderChannelId ?? m?.uid ?? prof?.nickname ?? "").slice(0, 64); if (!id) return;
      const nick = String(prof?.nickname ?? m?.nickname ?? m?.nick ?? "시청자").replace(/[\u0000-\u001f<>]/g, "").slice(0, 14) || "시청자";
      const t = now(); if (t - (tries.get(id) || 0) < VIEWER_GAP) return; tries.set(id, t); if (tries.size > 5000) tries.clear();
      const s = Math.floor(t / 1000); if (s !== sec) { sec = s; secCount = 0; } if (++secCount > LINK_MAX_PER_SEC) return;
      if (game?.opts.mode === "streamer" && !game.done && game.sent.size < 30000) { const k = id + "\u0001" + w; game.sent.set(k, (game.sent.get(k) || 0) + 1); }
      socket.emit("cm:chat", { id, nick, word: w });
    };
    socket.on("cm:link", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        if (!hooks.linkChat) return cb({ ok: false, error: "NO_LINKER" });
        if (linking && now() - linking < 30000) return cb({ ok: false, error: "BUSY" });
        const platform = ["chzzk", "cime", "soop", "twitch"].includes(pl.platform) ? pl.platform : null;
        if (!platform || (platform !== "soop" && platform !== "twitch" && !str(pl.accessToken)) || ((platform === "soop" || platform === "twitch") && !str(pl.url))) return cb({ ok: false, error: "BAD_LINK" });
        linking = now();
        const res = await hooks.linkChat({ platform, key, accessToken: (platform === "soop" || platform === "twitch") ? null : str(pl.accessToken).slice(0, 2000), soopUrl: (platform === "soop" || platform === "twitch") ? str(pl.url).slice(0, 200) : null,
          channelId: str(pl.channelId).slice(0, 100) || null, nickname: str(pl.nickname).slice(0, 30) || null, hostUserId: me.isGuest ? null : me.id, roomCode: key, contentMode: "chatmon",
          onDonation: () => {}, onChat, onClose: () => { linked = false; socket.emit("cm:linkLost", {}); } });
        linking = 0;
        if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        linked = !!res?.ok; link = null;
        if (linked) {
          // 랭킹용 채널: 치지직·씨미는 토큰으로 플랫폼에 직접 확인한 값만(화면이 보낸 번호·이름은 안 믿음). SOOP은 방송 주소의 아이디
          if (platform === "soop" || platform === "twitch") link = { platform, channelId: String(res.channelId || "").slice(0, 100), nick: String(res.nickname || "").slice(0, 30), verified: !!res.channelId };
          else { const who = hooks.whoAmI ? await hooks.whoAmI(platform, str(pl.accessToken)).catch(() => null) : null; link = { platform, channelId: who?.channelId || "", nick: who?.nickname || str(pl.nickname).slice(0, 30), verified: !!who?.channelId }; }
          if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        }
        cb(res?.ok ? { ok: true, nickname: link?.nick || str(res.nickname).slice(0, 30), ranked: !!link?.verified } : { ok: false, error: String(res?.error || "연결 실패").slice(0, 120) });
      } catch (e) { linking = 0; cb({ ok: false, error: String(e?.message || e).slice(0, 120) }); }
    });
    socket.on("cm:unlink", (pl, cb) => { unlink(); link = null; linking = 0; if (typeof cb === "function") cb({ ok: true }); });
    // 판 시작: 씨앗 받기 (랭킹용)
    socket.on("cm:start", (pl, cb) => { try { cmStart(pl, cb); } catch (e) { console.error("[cm] start", e?.message || e); if (typeof cb === "function") cb({ ok: false, error: "SERVER" }); } });
    const cmStart = (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      const t = now(); if (t - startAt < 1500) return cb({ ok: false, error: "TOO_FAST" }); startAt = t;
      const mode = pl.mode === "streamer" ? "streamer" : "solo";
      if (mode === "streamer" && !linked) return cb({ ok: false, error: "NOT_LINKED" });
      if (mode === "streamer" && !link?.verified) return cb({ ok: false, error: "UNVERIFIED" }); // 채널 확인이 안 되면 랭킹 없이 (게임은 화면에서 그대로)
      const lang = ["ko", "ja", "en"].includes(pl.lang) ? pl.lang : "ko";
      const opts = { mode, lang, diff: ["easy", "normal", "hard"].includes(pl.diff) ? pl.diff : "normal", allowLatin: lang === "ko" && !!pl.allowLatin, bots: pl.bots !== false,
        banned: Array.isArray(pl.banned) ? pl.banned.slice(0, 200).map(x => str(x).slice(0, 12)).filter(Boolean) : [] };
      game = { seed: (Math.floor(Math.random() * 0xffffffff) >>> 0) || 7, opts, at: t, sent: new Map(), done: false, link: mode === "streamer" ? { ...link } : null, nick: cleanNick(pl.nick, "게스트") };
      cb({ ok: true, seed: game.seed, opts });
    };
    // 판 끝: 입력 기록으로 다시 돌려 점수 확인 → 랭킹
    socket.on("cm:finish", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const gm = game; if (!gm || gm.done) return cb({ ok: false, error: "NO_GAME" }); gm.done = true;
        const log = Array.isArray(pl.log) ? pl.log : null, endFrame = Number(pl.endFrame);
        if (!log || log.length > CMS.maxLog || !Number.isInteger(endFrame) || endFrame < 0 || endFrame > CMS.maxFrames) return cb({ ok: false, error: "BAD_LOG" });
        if (endFrame * DT > (now() - gm.at) / 1000 + 5) return cb({ ok: false, error: "BAD_TIME" }); // 실제 흐른 시간보다 긴 판은 안 됨
        // 기록 모양 확인 + 채팅은 서버가 실제로 보낸 것만
        const left = new Map(gm.sent); let last = 0;
        for (const e of log) {
          if (!Array.isArray(e) || !Number.isInteger(e[1]) || e[1] < last || e[1] > endFrame) return cb({ ok: false, error: "BAD_LOG" }); last = e[1];
          if (e[0] === "s") { if (typeof e[2] !== "string" || e[2].length > 20) return cb({ ok: false, error: "BAD_LOG" }); }
          else if (e[0] === "p") { if (![0, 1, 2].includes(e[2])) return cb({ ok: false, error: "BAD_LOG" }); }
          else if (e[0] === "c") {
            if (gm.opts.mode !== "streamer" || typeof e[2] !== "string" || typeof e[4] !== "string") return cb({ ok: false, error: "BAD_LOG" });
            const k = e[2] + "\u0001" + e[4], n = left.get(k) || 0; if (n <= 0) return cb({ ok: false, error: "BAD_CHAT" }); left.set(k, n - 1);
          } else return cb({ ok: false, error: "BAD_LOG" });
        }
        const g = replay({ seed: gm.seed, opts: gm.opts, log, endFrame, maxFrames: CMS.maxFrames });
        if (!g) return cb({ ok: false, error: "BAD_LOG" });
        const viewers = [...g.viewers.values()].filter(v => v.spawned > 0).length;
        const res = { ok: true, score: g.score, wave: g.wave, kills: g.kills, combo: g.bestCombo, wpm: g.wpm(), viewers, mode: gm.opts.mode, ranked: false };
        let rk = null;
        const lg = gm.opts.lang || "ko";
        if (gm.opts.mode === "solo") { rk = { key: "solo:" + lg + ":" + me.id, mode: "solo", lang: lg, userId: me.isGuest ? null : me.id, name: gm.nick }; }
        else if (viewers >= CMS.minViewers && gm.link?.channelId) { rk = { key: "st:" + lg + ":" + gm.link.platform + ":" + gm.link.channelId, mode: "streamer", lang: lg, userId: me.isGuest ? null : me.id, platform: gm.link.platform, name: gm.link.nick || gm.nick }; }
        else res.why = "FEW_VIEWERS";
        if (rk) { const r = await RANK.record({ ...rk, score: g.score, wave: g.wave, kills: g.kills, combo: g.bestCombo, wpm: g.wpm(), viewers }).catch(() => null); if (r) { res.ranked = true; res.best = r.best; res.newBest = r.newBest; } }
        cb(res);
      } catch (e) { console.error("[cm] finish", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("cm:rank", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; const t = now(); if (t - rankAt < 800) return cb({ ok: false, error: "TOO_FAST" }); rankAt = t;
      const mode = pl?.mode === "streamer" ? "streamer" : "solo", lg = ["ko", "ja", "en"].includes(pl?.lang) ? pl.lang : "ko";
      const myKey = mode === "solo" ? "solo:" + lg + ":" + me.id : link?.channelId ? "st:" + lg + ":" + link.platform + ":" + link.channelId : null;
      try { const r = await RANK.top(mode, myKey, lg); cb(r && typeof r === "object" ? { ...r, lang: lg } : r); } catch { cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("disconnect", () => { unlink(); tries.clear(); game = null; });
  });
}
