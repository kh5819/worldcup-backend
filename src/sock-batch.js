// 글자+이진 소식을 한 번에 보내기 (2026-12-14). socket.io 는 이진이 든 소식을 두 덩어리로 나눠 차례로 보내 운영체제 호출이 두 번 생김
// → 둘을 모아 한 번에 내보냄. 보내는 내용·순서는 똑같고, 실시간 게임(물고기·총싸움·서바이벌 등) 전부에 적용됨
export function installBatch(io) {
  let done = false;
  io.on("connection", (s) => {
    if (done) return; done = true;
    const P = Object.getPrototypeOf(s.client), orig = P?.writeToEngine; if (typeof orig !== "function") return;
    P.writeToEngine = function (packets, opts) {
      const conn = this.conn, tr = conn?.transport;
      if (!Array.isArray(packets) || packets.length < 2 || tr?.name !== "websocket" || !tr.writable || typeof conn.flush !== "function") return orig.call(this, packets, opts);
      tr.writable = false; // 모두 줄 세운 뒤 한꺼번에
      try { for (const p of packets) conn.write(p, opts); } finally { tr.writable = true; }
      const raw = tr.socket?._socket; raw?.cork?.();
      try { conn.flush(); } finally { raw?.uncork?.(); }
    };
  });
}
