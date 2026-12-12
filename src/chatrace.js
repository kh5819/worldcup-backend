// =========================
// 채팅 경주 (2026-12-09)  이벤트 prefix 'cr:*'
// · 시청자 "!참가" "!달려" "!부스터" "!바나나" → 그 스트리머 화면에 cr:chat {id, nick, cmd}
// · 경주 계산은 화면(브라우저)이 함. 채팅 연결은 채팅 몬스터와 같은 함수(linkChat) — 키 "dw_cr_소켓번호", admin 기록 contentMode "chatrace"
// · 랭킹: cr:start(참가 받기 시작) 때 서버가 씨앗을 줌 → 끝나면 화면이 기록(받은 채팅·출발·사건)을 보냄
//   → 서버가 cr-core.js(화면과 같은 파일)로 경주를 다시 돌려 나온 순위만 기록. 채팅은 서버가 실제로 보낸 것만 인정
//   시청자 3명 이상 달린 판만, 방송 채널을 토큰으로 확인한 경우만 기록
// =========================
import { replay, parseCmd, DT, CR } from "./cr-core.js";
import { createCrRank } from "./cr-rank.js";
const LINK_MAX_PER_SEC = 300, RUN_MAX_PER_SEC = 150; // 한 방송에서 화면으로 보내는 채팅 수 (초당) — !달려는 150개까지, 참가·부스터·바나나는 몰려도 300개까지
const GAP = { run: 1000, join: 2500, boost: 2500, banana: 2500 }; // 같은 시청자·같은 명령 간격 (ms) — 빨리 치기 단어(q0~q5)는 2500
const now = () => Date.now();
function pickText(m) { return [m?.content, m?.message, m?.msg, m?.text, m?.content?.message, m?.content?.content].find(v => typeof v === "string"); }
const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
export const CRS = { minViewers: 3, maxLog: 200000, maxFrames: Math.ceil((CR.lobbyMax + CR.count + CR.raceMax + 5) / DT) };

export function registerChatRace(io, hooks = {}) {
  const RANK = hooks.rank || createCrRank(hooks.supabase || null);
  io.on("connection", (socket) => {
    const me = socket.user; if (!me) return;
    const key = "dw_cr_" + String(socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    let linked = false, linking = 0, tries = new Map(), sec = 0, secCount = 0, link = null, game = null, startAt = 0, rankAt = 0, carry = [];
    const unlink = () => { if (linked || linking) { try { hooks.unlinkChat?.(key); } catch {} } linked = false; };
    const onChat = (m) => {
      const cmd = parseCmd(pickText(m)); if (!cmd) return;
      let prof = m?.profile; if (typeof prof === "string") { try { prof = JSON.parse(prof); } catch { prof = null; } }
      const id = String(m?.senderChannelId ?? m?.uid ?? prof?.nickname ?? "").slice(0, 64); if (!id) return;
      const nick = String(prof?.nickname ?? m?.nickname ?? m?.nick ?? "시청자").replace(/[\u0000-\u001f​-‏‪-‮<>]/g, "").trim().slice(0, 14) || "시청자";
      const t = now(), tk = id + "\u0001" + cmd; if (t - (tries.get(tk) || 0) < (GAP[cmd] ?? 2500)) return; tries.set(tk, t); if (tries.size > 20000) tries.clear();
      const s = Math.floor(t / 1000); if (s !== sec) { sec = s; secCount = 0; } if (secCount >= LINK_MAX_PER_SEC || (cmd === "run" && secCount >= RUN_MAX_PER_SEC)) return; secCount++;
      if (game && !game.done && game.sent.size < 100000) { game.sent.set(tk, (game.sent.get(tk) || 0) + 1); if (!game.nicks.has(id)) game.nicks.set(id, nick); }
      socket.emit("cr:chat", { id, nick, cmd });
    };
    socket.on("cr:link", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        if (!hooks.linkChat) return cb({ ok: false, error: "NO_LINKER" });
        if (linking && now() - linking < 30000) return cb({ ok: false, error: "BUSY" });
        const platform = ["chzzk", "cime", "soop", "twitch"].includes(pl.platform) ? pl.platform : null;
        if (!platform || (platform !== "soop" && platform !== "twitch" && !str(pl.accessToken)) || ((platform === "soop" || platform === "twitch") && !str(pl.url))) return cb({ ok: false, error: "BAD_LINK" });
        if (linked) unlink();
        linking = now();
        const res = await hooks.linkChat({ platform, key, accessToken: (platform === "soop" || platform === "twitch") ? null : str(pl.accessToken).slice(0, 2000), soopUrl: (platform === "soop" || platform === "twitch") ? str(pl.url).slice(0, 200) : null,
          channelId: str(pl.channelId).slice(0, 100) || null, nickname: str(pl.nickname).slice(0, 30) || null, hostUserId: me.isGuest ? null : me.id, roomCode: key, contentMode: "chatrace",
          onDonation: () => {}, onChat, onClose: () => { linked = false; socket.emit("cr:linkLost", {}); } });
        linking = 0;
        if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        linked = !!res?.ok; link = null; carry = [];
        if (linked) {
          // 랭킹용 채널: 치지직·씨미는 토큰으로 플랫폼에 직접 확인한 값만. SOOP은 방송 주소의 아이디
          if (platform === "soop" || platform === "twitch") link = { platform, channelId: String(res.channelId || "").slice(0, 100), nick: String(res.nickname || "").slice(0, 30), verified: !!res.channelId };
          else { const who = hooks.whoAmI ? await hooks.whoAmI(platform, str(pl.accessToken)).catch(() => null) : null; link = { platform, channelId: who?.channelId || "", nick: who?.nickname || str(pl.nickname).slice(0, 30), verified: !!who?.channelId }; }
          if (!socket.connected) { try { hooks.unlinkChat?.(key); } catch {} return; }
        }
        cb(res?.ok ? { ok: true, nickname: link?.nick || str(res.nickname).slice(0, 30), ranked: !!link?.verified } : { ok: false, error: String(res?.error || "연결 실패").slice(0, 120) });
      } catch (e) { linking = 0; cb({ ok: false, error: String(e?.message || e).slice(0, 120) }); }
    });
    socket.on("cr:unlink", (pl, cb) => { unlink(); link = null; linking = 0; carry = []; if (typeof cb === "function") cb({ ok: true }); });
    // 참가 받기 시작: 씨앗 받기 (스트리머 모드만, 랭킹용)
    socket.on("cr:start", (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const t = now(); if (t - startAt < 1200) return cb({ ok: false, error: "TOO_FAST" }); startAt = t;
        if (!linked) return cb({ ok: false, error: "NOT_LINKED" });
        if (!link?.verified) return cb({ ok: false, error: "UNVERIFIED" });
        const bots = Math.max(0, Math.min(50, Number(pl.bots) | 0));
        const track = ["sun", "mud", "snow", "night"].includes(pl.track) ? pl.track : "sun";
        const opts = { mode: "streamer", bots, autoEv: !!pl.autoEv, carry: pl.keep ? carry.slice(0, CR.maxHorses) : [], track };
        game = { seed: (Math.floor(Math.random() * 0xffffffff) >>> 0) || 7, opts, at: t, sent: new Map(), nicks: new Map(opts.carry.map(c => [c.id, c.nick])), done: false, link: { ...link } };
        cb({ ok: true, seed: game.seed, opts });
      } catch (e) { console.error("[cr] start", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    // 판 끝: 기록으로 다시 돌려 순위 확인 → 랭킹
    socket.on("cr:finish", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; pl = pl && typeof pl === "object" ? pl : {};
      try {
        const gm = game; if (!gm || gm.done) return cb({ ok: false, error: "NO_GAME" }); gm.done = true;
        const log = Array.isArray(pl.log) ? pl.log : null, endFrame = Number(pl.endFrame);
        if (!log || log.length > CRS.maxLog || !Number.isInteger(endFrame) || endFrame < 0 || endFrame > CRS.maxFrames) return cb({ ok: false, error: "BAD_LOG" });
        if (endFrame * DT > (now() - gm.at) / 1000 + 5) return cb({ ok: false, error: "BAD_TIME" }); // 실제 흐른 시간보다 긴 판은 안 됨
        const left = new Map(gm.sent); let last = 0; const clean = [];
        for (const e of log) {
          if (!Array.isArray(e) || !Number.isInteger(e[1]) || e[1] < last || e[1] > endFrame) return cb({ ok: false, error: "BAD_LOG" }); last = e[1];
          if (e[0] === "c") {
            if (typeof e[2] !== "string" || typeof e[3] !== "string") return cb({ ok: false, error: "BAD_LOG" });
            const k = e[2] + "\u0001" + e[3], n = left.get(k) || 0; if (n <= 0) return cb({ ok: false, error: "BAD_CHAT" }); left.set(k, n - 1);
            clean.push(["c", e[1], e[2], e[3], gm.nicks.get(e[2]) || "시청자"]); // 닉네임은 서버가 받은 것으로
          } else if (e[0] === "g") clean.push(["g", e[1]]);
          else if (e[0] === "e") { if (typeof e[2] !== "string" || e[2].length > 12) return cb({ ok: false, error: "BAD_LOG" }); clean.push(["e", e[1], e[2]]); }
          else return cb({ ok: false, error: "BAD_LOG" });
        }
        const g = replay({ seed: gm.seed, opts: gm.opts, log: clean, endFrame, maxFrames: CRS.maxFrames });
        if (!g) return cb({ ok: false, error: "BAD_LOG" });
        if (!g.over) return cb({ ok: false, error: "NOT_OVER" });
        const res = g.result(), vs = res.filter(r => !r.bot && !r.me);
        const out = { ok: true, ranked: false, viewers: vs.length, winner: res[0] ? { id: res[0].id, nick: res[0].nick, bot: res[0].bot } : null, top: vs.slice(0, 3).map(r => ({ id: r.id, nick: r.nick, vplace: r.vplace, place: r.place })) };
        carry = vs.map(r => ({ id: r.id, nick: r.nick })); // 다음 판 "참가자 그대로"
        if (vs.length < CRS.minViewers) { out.why = "FEW_VIEWERS"; return cb(out); }
        if (!gm.link?.channelId) { out.why = "UNVERIFIED"; return cb(out); }
        const totals = await RANK.record({ channelKey: gm.link.platform + ":" + gm.link.channelId, platform: gm.link.platform, streamNick: gm.link.nick, rows: vs.map(r => ({ id: r.id, nick: r.nick, place: r.vplace })) }).catch(() => null);
        if (totals) { out.ranked = true; for (const t of out.top) Object.assign(t, totals[t.id] || {}); }
        cb(out);
      } catch (e) { console.error("[cr] finish", e?.message || e); cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("cr:rank", async (pl, cb) => {
      cb = typeof cb === "function" ? cb : () => {}; const t = now(); if (t - rankAt < 700) return cb({ ok: false, error: "TOO_FAST" }); rankAt = t;
      const tab = ["mine", "viewers", "streams"].includes(pl?.tab) ? pl.tab : "viewers";
      const ck = link?.channelId ? link.platform + ":" + link.channelId : null;
      try { cb(await RANK.top(tab, ck)); } catch { cb({ ok: false, error: "SERVER" }); }
    });
    socket.on("disconnect", () => { unlink(); tries.clear(); game = null; carry = []; });
  });
}
