// Who will play where. For every tournament and every player it weighs: ranking against the usual cut-off, the last
// two editions, what they did in that week last year, home country, surface, the size of the event and whether they've
// been playing lately. The weights are learned from past entry lists (train), not guessed.
import { keyOf, norm, surfaceOf, major } from './model.mjs';
const DAY = 864e5; const at = (iso) => Date.parse(iso + 'T00:00:00Z'); const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const TIERS = { GS: 4, 1000: 3, 500: 2, 250: 1, 125: 0 };
const PTS = { 4: [2000, 1300, 800, 400, 200, 100, 50, 10], 3: [1000, 650, 400, 200, 100, 50, 30, 10], 2: [500, 330, 200, 100, 50, 25, 10, 5], 1: [250, 165, 100, 50, 25, 13, 5, 3], 0: [125, 75, 49, 27, 15, 8, 4, 1] };
const CONT = Object.fromEntries(Object.entries({ EU: 'ESP FRA ITA GER GBR SUI AUT BEL NED CZE SVK POL SRB CRO SLO BUL ROU HUN GRE POR SWE NOR DEN FIN LAT LTU EST UKR RUS BLR GEO KAZ TUR BIH MON LUX MDA', SA: 'ARG BRA CHI COL PER URU PAR BOL ECU VEN', NA: 'USA CAN MEX', AS: 'CHN JPN KOR TPE HKG THA IND INA PHI UZB', OC: 'AUS NZL' }).flatMap(([k, v]) => v.split(' ').map((c) => [c, k])));
const COUNTRY = { spain: 'ESP', france: 'FRA', italy: 'ITA', germany: 'GER', 'great britain': 'GBR', switzerland: 'SUI', austria: 'AUT', belgium: 'BEL', netherlands: 'NED', czechia: 'CZE', 'czech republic': 'CZE', slovakia: 'SVK', poland: 'POL', serbia: 'SRB', croatia: 'CRO', slovenia: 'SLO', bulgaria: 'BUL', romania: 'ROU', hungary: 'HUN', greece: 'GRE', portugal: 'POR', sweden: 'SWE', norway: 'NOR', denmark: 'DEN', kazakhstan: 'KAZ', turkiye: 'TUR', turkey: 'TUR', argentina: 'ARG', brazil: 'BRA', chile: 'CHI', colombia: 'COL', usa: 'USA', 'united states': 'USA', canada: 'CAN', mexico: 'MEX', 'china pr': 'CHN', china: 'CHN', japan: 'JPN', 'south korea': 'KOR', 'korea republic': 'KOR', 'hong kong': 'HKG', australia: 'AUS', 'new zealand': 'NZL', india: 'IND', qatar: 'QAT', 'united arab emirates': 'UAE', 'saudi arabia': 'KSA', morocco: 'MAR', thailand: 'THA', singapore: 'SGP' };
export const countryOf = (where) => COUNTRY[norm((where || '').split(',').pop())] || '';
export const continent = (c) => CONT[c] || (/(QAT|UAE|KSA)/.test(c) ? 'ME' : '');
// The Canadian 1000 swaps between Toronto and Montreal every year; the rest stay put
export const cityOf = (s, name = '') => (/omnium|national bank|canadian open/i.test(name) ? 'canada' : norm((s || '').split(',').slice(-2)[0]).replace(/ /g, ''));

// Past tournaments with who was in the main draw. calendar gives each its tier.
export function history(hist, tour, calendar) {
  const evs = new Map(hist.events.map((e) => [e.id, { ...e, tour, players: new Set(), rounds: 0, res: new Map(), base: e.id.split('-')[0] }]));
  for (const m of hist.matches) { const e = evs.get(m.e); if (!e || m.r === 'Q') continue; const n = +(m.r.match(/^R(\d)$/) || [])[1]; if (n) e.rounds = Math.max(e.rounds, n); for (const [p, w] of [[m.w, 1], [m.l, 0]]) { const k = keyOf(p); e.players.add(k); const depth = m.r === 'F' ? 0 : m.r === 'SF' ? 1 : m.r === 'QF' ? 2 : n ? 3 + (100 - n) : 9; const d = w && m.r === 'F' ? -1 : depth; if (!e.res.has(k) || e.res.get(k) > d) e.res.set(k, d); } }
  for (const e of evs.values()) {
    e.surf = surfaceOf(e, calendar); e.country = countryOf(e.where); const c = e.city = cityOf(e.where, e.name), mo = +e.start.slice(5, 7);
    const t = calendar.find((x) => TIERS[x.type] !== undefined && x.start && Math.abs(+x.start.slice(5, 7) - mo) <= 1 && (norm(x.city).replace(/ /g, '').includes(c) || c.includes(norm(x.city).replace(/ /g, ''))) && c.length > 2 && (x.sgl >= 90) === (e.players.size >= 80));
    e.tier = major(e.name) ? 4 : t ? TIERS[t.type] : e.players.size >= 48 ? 3 : tour === 'wta' ? 0 : 1; e.size = e.players.size;
  }
  return [...evs.values()].filter((e) => e.size >= 24).sort((a, b) => (a.start > b.start) - (a.start < b.start));
}
// Ranking on a date, estimated from the last 52 weeks of results. Only for training and testing: predictions use the real rankings.
export function rankAt(evs, date) {
  const t = at(date), pts = new Map();
  for (const e of evs) { const x = at(e.end || e.start); if (x >= t || x < t - 366 * DAY) continue; for (const [k, d] of e.res) { const i = d < 0 ? 0 : d <= 2 ? d + 1 : d === 9 ? 5 : 4 + (e.rounds - (103 - d)); pts.set(k, (pts.get(k) || 0) + (PTS[e.tier][Math.min(7, i)] || 0)); } }
  return [...pts].sort((a, b) => b[1] - a[1]).map(([k, points], i) => ({ k, rank: i + 1, points }));
}
export const sameWeek = (a, b) => a.start <= b.end && b.start <= a.end && Math.abs(at(a.start) - at(b.start)) < 6 * DAY && a.tier < 4 && b.tier < 4;
export const past = (evs, e, yearsAgo) => { const t = at(e.start) - yearsAgo * 364 * DAY; const near = (x) => Math.abs(at(x.start) - t); const l = evs.filter((x) => near(x) < 70 * DAY && (e.base ? x.base === e.base : e.tier === 4 ? x.tier === 4 && near(x) < 30 * DAY : x.city.length > 2 && (x.city === e.city || (x.country === e.country && (x.city.includes(e.city) || e.city.includes(x.city)))) && Math.abs(x.tier - e.tier) < 3)); return l.sort((a, b) => Math.abs(a.tier - e.tier) - Math.abs(b.tier - e.tier) || near(a) - near(b))[0]; };
// Days without a match, not counting the off-season (everybody is off then)
export function idleDays(last, date) { if (!last) return 200; let d = (at(date) - at(last)) / DAY; for (const y of [+date.slice(0, 4) - 1, +date.slice(0, 4)]) { const a = Math.max(at(last), at(`${y}-11-20`)), b = Math.min(at(date), at(`${y + 1}-01-02`)); if (b > a) d -= (b - a) / DAY; } return Math.max(0, d); }

export const NAMES = ['1', 'above', 'below', 'top10', 'top10s', 'top20s', 'played1', 'played2', 'elsewhere', 'home', 'region', 'surf', 'idle', 'idleLong', 'rivals', 'big', 'bigAbove', 'homeLow', 'loyal'];
export function features(p, e, ctx) {
  const cut = ctx.cut, x = (p.rank - cut) / cut; const big = e.tier >= 3 ? 1 : 0; const p1 = ctx.y1 && ctx.y1.players.has(p.k) ? 1 : 0, p2 = ctx.y2 && ctx.y2.players.has(p.k) ? 1 : 0; const home = p.c && p.c === e.country ? 1 : 0; const small = e.tier <= 1 ? 1 : 0;
  return [1, clamp(-x, 0, 1), clamp(x, 0, 3), p.rank <= 10 ? 1 : 0, small && p.rank <= 10 ? 1 : 0, small && p.rank > 10 && p.rank <= 20 ? 1 : 0, p1 * (1 - big), p2 * (1 - big), ctx.other1.has(p.k) && !p1 ? 1 : 0, home, p.c && continent(p.c) === continent(e.country) && !home ? 1 : 0, clamp((p.surf || 0) / 100, -1.5, 1.5) * (1 - big), p.idle > 28 && p.idle <= 75 ? 1 : 0, p.idle > 75 ? 1 : 0, Math.min(3, ctx.rivals) * (1 - big), big, big * clamp(-x, 0, 1), home * clamp(x, 0, 2), p1 * p2 * (1 - big)];
}
export function context(e, evs, field) { const y1 = past(evs, e, 1), y2 = past(evs, e, 2); const other1 = new Set(); if (y1) for (const x of evs) if (x !== y1 && sameWeek(x, y1) && x.tier >= e.tier - 1) x.players.forEach((k) => other1.add(k)); const prev = y1 || y2; return { y1, y2, other1, rivals: field.filter((x) => x !== e && sameWeek(x, e) && x.tier < 4).length, cut: 0, prev }; }
// The usual cut-off for this tournament: how low the ranking list went last time
export function cutFor(e, prev, rankOf) { const direct = e.sgl ? directOf(e.sgl) : Math.round(e.size * 0.78); if (e.tier >= 3) return Math.max(20, direct + 6); const rs = prev ? [...prev.players].map(rankOf).filter(Boolean).sort((a, b) => a - b) : []; return rs.length > 12 ? clamp(rs[Math.floor(rs.length * 0.72)], 30, 220) : { 2: 50, 1: 85, 0: 160 }[e.tier]; }
export const directOf = (n) => ({ 128: 104, 96: 79, 64: 52, 56: 44, 48: 38, 32: 25, 30: 23, 28: 21 }[n] || Math.round((n || 32) * 0.78));

const sig = (z) => 1 / (1 + Math.exp(-z)); export const dot = (w, f) => f.reduce((s, x, i) => s + x * w[i], 0);
export function train(rows, { iters = 400, lr = 0.6, l2 = 0.002 } = {}) { // plain logistic regression
  const n = rows[0].f.length, w = new Array(n).fill(0), v = new Array(n).fill(0);
  for (let it = 0; it < iters; it++) { const g = new Array(n).fill(0); for (const r of rows) { const d = sig(dot(w, r.f)) - r.y; for (let i = 0; i < n; i++) g[i] += d * r.f[i]; } for (let i = 0; i < n; i++) { v[i] = 0.9 * v[i] + g[i] / rows.length + l2 * w[i]; w[i] -= lr * v[i]; } }
  return w;
}
// Chances for one week's tournaments together: a player can only be in one place, and each field adds up to its size
export function settle(list) { // [{ e, size, p: Map(k → chance) }] all in the same week
  for (let it = 0; it < 12; it++) {
    for (const x of list) { let s = 0; x.p.forEach((v) => (s += v)); const want = x.size; const f = want / (s || 1); x.p.forEach((v, k) => { const o = (v / (1 - Math.min(v, 0.999))) * f ** 1.3; x.p.set(k, o / (1 + o)); }); }
    const tot = new Map(); for (const x of list) x.p.forEach((v, k) => tot.set(k, (tot.get(k) || 0) + v));
    for (const x of list) x.p.forEach((v, k) => { const t = tot.get(k); if (t > 0.97) x.p.set(k, (v / t) * 0.97); });
  }
  return list;
}
export function samples(evs, from, to, ratingsAt, topN = 260) {
  const out = [];
  for (const e of evs) { if (e.start < from || e.start >= to || !past(evs, e, 1) && e.tier < 3) continue; const cutoffDate = new Date(at(e.start) - 28 * DAY).toISOString().slice(0, 10); const list = rankAt(evs, cutoffDate).slice(0, topN); const rankOf = new Map(list.map((r) => [r.k, r.rank])); const ctx = context(e, evs, evs); ctx.cut = cutFor(e, ctx.prev, (k) => rankOf.get(k)); const R = ratingsAt(cutoffDate);
    out.push({ e, ctx, rows: list.map((r) => { const q = R(r.k, e.surf.s, cutoffDate); const p = { ...r, ...q }; return { p, f: features(p, e, ctx), y: e.players.has(r.k) ? 1 : 0 }; }) }); }
  return out;
}
