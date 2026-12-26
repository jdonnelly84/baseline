/* Baseline — win chances on the phone. The ratings are worked out in the cloud (cloud/build-model.mjs); this turns them
   into chances for a match, and for everyone left in a draw. No dependencies; runs in the app and in Node (tests). */
(function (root) {
  'use strict';
  const key = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).sort().join('');
  const COL = { h: 1, c: 2, g: 3 };
  const surfKey = (s) => (/clay/i.test(s || '') ? 'c' : /grass/i.test(s || '') ? 'g' : 'h');
  const rating = (M, name) => (M && M.ratings && M.ratings[key(name)]) || null;
  const chanceOf = (diff) => 1 / (1 + 10 ** (-diff / 400));
  // A's chance against B before the match, or null when either is unknown
  function chance(M, a, b, surface, best5) {
    const A = rating(M, a), B = rating(M, b); if (!A || !B) return null; const c = COL[surfKey(surface)];
    return chanceOf((A[c] - B[c]) * (best5 ? M.bo5 || 1 : 1));
  }
  // Chance per set that gives this chance for the match, then the chance from the sets already won. Checked on two seasons.
  function fromSets(p, wonA, wonB, need) {
    let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const s = (lo + hi) / 2; (need === 3 ? s ** 3 * (10 - 15 * s + 6 * s * s) : s * s * (3 - 2 * s)) < p ? (lo = s) : (hi = s); }
    const win = (a, b) => (a >= need ? 1 : b >= need ? 0 : lo * win(a + 1, b) + (1 - lo) * win(a, b + 1)); return win(wonA, wonB);
  }
  // Every player's chance of winning each round of a knockout draw. nameOf(player) → name. → Map(id or name → [chance per round])
  function drawOdds(M, draw, surface, best5, nameOf) {
    const rs = draw && draw.rounds; if (!rs || !rs.length || draw.loose || !rs[0].matches.length) return null;
    for (let i = 1; i < rs.length; i++) if (rs[i].matches.length * 2 !== rs[i - 1].matches.length) return null;
    if (rs[rs.length - 1].matches.length !== 1) return null;
    const c = COL[surfKey(surface)], f = best5 ? M.bo5 || 1 : 1; const vals = Object.values(M.ratings).map((r) => r[c]).sort((a, b) => a - b); const low = vals[Math.floor(vals.length * 0.35)] || 1500;
    const info = new Map(); const idOf = (tm) => { const p = tm && tm.players && tm.players[0]; if (!p) return null; const n = nameOf(p); if (!n || n === 'Bye' || n === 'TBA') return null; const id = p.id || n; if (!info.has(id)) { const r = rating(M, n); info.set(id, { r: r ? r[c] : low, won: [] }); } return id; };
    let cur = null;
    rs.forEach((r, k) => {
      const next = [];
      r.matches.forEach((m, i) => {
        const a = idOf(m.a), b = idOf(m.b); let A = k ? cur[2 * i] : new Map(a ? [[a, 1]] : []), B = k ? cur[2 * i + 1] : new Map(b ? [[b, 1]] : []);
        if (k && a) A = new Map([[a, 1]]); if (k && b) B = new Map([[b, 1]]);
        const out = new Map();
        if (m.winner === 0 && A.size === 1 || m.winner === 1 && B.size === 1) out.set([...(m.winner === 0 ? A : B).keys()][0], 1);
        else if (!A.size || !B.size) (A.size ? A : B).forEach((v, x) => out.set(x, v)); // a bye, or a qualifier not named yet
        else for (const [X, Y] of [[A, B], [B, A]]) X.forEach((px, x) => { let s = 0; Y.forEach((py, y) => { s += py * chanceOf((info.get(x).r - info.get(y).r) * f); }); out.set(x, px * s); });
        out.forEach((v, x) => { info.get(x).won[k] = v; }); next.push(out);
      });
      cur = next;
    });
    const res = new Map(); info.forEach((v, id) => res.set(id, rs.map((_, k) => v.won[k] || 0))); return res;
  }
  // Meetings between two players from h2h.json → [{ won: 0|1, event, round, score, date, surface, note }], newest first
  function meetings(H, a, b) {
    if (!H || !H.names) return null; const i = H.names.indexOf(key(a)), j = H.names.indexOf(key(b)); if (i < 0 || j < 0) return [];
    return H.rows.filter((r) => (r[0] === i && r[1] === j) || (r[0] === j && r[1] === i)).map((r) => ({ won: r[0] === i ? 0 : 1, event: H.events[r[2]], round: r[3], score: r[4], date: r[5], surface: { h: 'Hard', c: 'Clay', g: 'Grass' }[r[6]], note: r[7] || '' })).reverse();
  }
  const out = { key, rating, chance, fromSets, drawOdds, meetings, surfKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.BaselinePredict = out;
})(typeof window !== 'undefined' ? window : globalThis);
