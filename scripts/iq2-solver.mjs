// IQ 2탄 시험용 풀이기: 문항(정답 포함) → 정답으로 인정되는 답
import * as G from "../src/iq2-gen.js";
export function answerFor(it) {
  const v = it.view;
  switch (it.type) {
    case "pairs": { const pos = {}; v.cards.forEach((c, i) => (pos[c] ||= []).push(i)); return Object.values(pos).flat(); }
    case "hanoi": { const mv = [], pos = v.pos.slice(); const move = (k, to) => { if (k < 0) return; if (pos[k] === to) return move(k - 1, to); const other = 3 - pos[k] - to; move(k - 1, other); mv.push([pos[k], to]); pos[k] = to; move(k - 1, to); }; move(v.n - 1, 2); return mv; }
    case "jugs": { const key = (s) => s.join(","); const prev = new Map([[key(v.start), null]]); const q = [v.start]; let end = null;
      while (q.length) { const s = q.shift(); if ((v.goal.k === "any" && s.includes(v.goal.t)) || (v.goal.k === "split" && s.filter((x) => x === v.goal.t).length >= 2)) { end = s; break; } for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const n = G.jugPour(v.cap, s, a, b); if (!prev.has(key(n))) { prev.set(key(n), [s, [a, b]]); q.push(n); } } }
      const out = []; let cur = end; while (prev.get(key(cur))) { const [p, m] = prev.get(key(cur)); out.unshift(m); cur = p; } return out; }
    case "boxes": { const DV = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }; const k0 = v.pl + "|" + v.boxes.slice().sort().join(","); const prev = new Map([[k0, null]]); const q = [[v.pl, v.boxes]]; let endK = null;
      while (q.length && prev.size < 400000) { const [pl, bx] = q.shift(); const kk = pl + "|" + bx.slice().sort().join(","); if (bx.every((b) => v.goals.includes(b))) { endK = kk; break; }
        for (const [m, [dx, dy]] of Object.entries(DV)) { const px = pl % v.W, py = (pl / v.W) | 0, ni = (py + dy) * v.W + px + dx; if (v.map[ni]) continue; let nb = bx; const k = bx.indexOf(ni); if (k >= 0) { const bi = (py + 2 * dy) * v.W + px + 2 * dx; if (v.map[bi] || bx.includes(bi)) continue; nb = bx.slice(); nb[k] = bi; } const nk = ni + "|" + nb.slice().sort().join(","); if (!prev.has(nk)) { prev.set(nk, [kk, m]); q.push([ni, nb]); } } }
      const out = []; let c = endK; while (c && prev.get(c)) { const [p, m] = prev.get(c); out.unshift(m); c = p; } return out; }
    default: return it.key;
  }
}
