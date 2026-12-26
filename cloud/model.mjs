// Baseline's prediction model.
//   ratings()  strength of every player, overall and per surface, from about three seasons of results (Elo: beating
//              someone strong earns more than beating someone weak, and new results count for more than old ones)
//   chance()   how likely A is to beat B on a surface
// Measured on past seasons by cloud/backtest.mjs, using only what was known before each match.
export const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
// ESPN's name → the tours' name, where they differ by more than spelling
const ALIAS = { 'chak lam coleman wong': 'coleman wong', 'catherine mcnally': 'caty mcnally' };
export const keyOf = (s) => { const n = norm(s); return (ALIAS[n] || n).split(' ').sort().join(''); };
const squash = (s) => norm(s).replace(/ /g, '');

// ---------------------------------------------------------------- surfaces
const CLAY = /munich|barcelona|monte ?carlo|roland|madrid|rome|geneva|hamburg|bastad|gstaad|umag|kitzbuhel|estoril|houston|marrakech|bucharest|buenos|rio de|santiago|cordoba|charleston|bogota|rabat|strasbourg|parma|palermo|iasi|prague|warsaw|lausanne|budapest|rouen|oeiras|istanbul|saint malo|contrexeville|bari|valencia|makarska|foggia|brescia|bol|florianopolis|cali|montevideo|barranquilla|colina|antalya/;
const GRASS = /wimbledon|halle|queen|hsbc|hertogenbosch|mallorca|eastbourne|nottingham|birmingham|berlin|bad homburg|newport|ilkley|hall of fame/;
const INDOOR = /linz|rotterdam|abn amro|montpellier|occitanie|marseille|dallas|stockholm|antwerp|brussels|european open|vienna|basel|paris masters|metz|moselle|turin|atp finals|next gen|belgrade|sofia|almaty|astana|lyon|auvergne|limoges|angers|andorra|ostrava|rouen|cluj|stuttgart ladies|porsche|abu dhabi finals|midland/;
export function surfaceOf(e, calendar = []) {
  const n = norm(`${e.name} ${e.where}`); const city = squash((e.where || '').split(',').slice(-2)[0]); const mo = +e.start.slice(5, 7), day = +e.start.slice(8, 10); const md = mo * 100 + day;
  // the tour's own calendar first: same city, same part of the year
  const c = calendar.find((t) => t.surface && t.start && city.length > 2 && squash(t.city).split(/(?=[A-Z])/)[0] && (squash(t.city).includes(city) || city.includes(squash(t.city))) && Math.abs(dayOfYear(t.start) - dayOfYear(e.start)) < 24);
  if (c) return { s: /clay/i.test(c.surface) ? 'c' : /grass/i.test(c.surface) ? 'g' : 'h', i: /^i/i.test(c.inOut || '') };
  if (md >= 605 && md <= 720 && GRASS.test(n)) return { s: 'g', i: false };
  if (/stuttgart/.test(n)) return md > 600 && md < 700 ? { s: 'g', i: false } : { s: 'c', i: true };
  if (CLAY.test(n) && !(md > 725 && md < 1231 && /madrid|hamburg|prague|warsaw/.test(n) === false && md > 1101 && !/cali|montevideo|colina|florianopolis|buenos/.test(n))) return { s: 'c', i: false };
  return { s: 'h', i: INDOOR.test(n) };
}
const dayOfYear = (iso) => { const [, m, d] = iso.split('-').map(Number); return (m - 1) * 30.4 + d; };

// ---------------------------------------------------------------- ratings
// chosen on 2024-25 results, then checked on 2026
export const P = { k: 170, off: 5, pow: 0.45, surf: 0.3, base: 1500, qual: 0.85, bo5: 1.3 };
export const TOUR = { atp: {}, wta: { k: 230 } };
const exp = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
export const major = (name) => /australian open|roland garros|french open|wimbledon|us open/i.test(name || '');

export class Ratings {
  constructor(opts = {}) { this.o = { ...P, ...opts }; this.p = new Map(); this.h2h = new Map(); }
  get(name) { const k = keyOf(name); let r = this.p.get(k); if (!r) { r = { k, name, c: '', all: this.o.base, n: 0, h: this.o.base, hn: 0, c_: this.o.base, cn: 0, g: this.o.base, gn: 0, last: null, form: [], w: 0, l: 0, s: {} }; this.p.set(k, r); } return r; }
  // Rating to use on a surface: part overall, part that surface, leaning on overall when there's little to go on
  on(r, s) { const [v, n] = s === 'c' ? [r.c_, r.cn] : s === 'g' ? [r.g, r.gn] : [r.h, r.hn]; const w = this.o.surf * Math.min(1, n / 12); return r.all * (1 - w) + v * w; }
  chance(a, b, s, best5 = false) { const x = (this.on(a, s) - this.on(b, s)) * (best5 ? this.o.bo5 : 1); return exp(x, 0); }
  add(m, surf, ev) {
    if (m.wo) return null; const W = this.get(m.w), L = this.get(m.l); if (m.wc) W.c = m.wc; if (m.lc) L.c = m.lc;
    const best5 = ev && major(ev.name) && ev.tour === 'atp'; const p = this.chance(W, L, surf.s, best5);
    const scale = (m.ret ? 0.5 : 1) * (m.r === 'Q' ? this.o.qual : 1);
    const upd = (f, nf) => { const pw = exp(W[f], L[f]); const k = (n) => this.o.k / (n + this.o.off) ** this.o.pow * scale; const dw = k(W[nf]) * (1 - pw), dl = k(L[nf]) * (1 - pw); W[f] += dw; L[f] -= dl; W[nf]++; L[nf]++; };
    upd('all', 'n'); upd(surf.s === 'c' ? 'c_' : surf.s, surf.s + 'n');
    for (const [r, won] of [[W, 1], [L, 0]]) { r.last = m.d.slice(0, 10); r.form.push(won); if (r.form.length > 10) r.form.shift(); }
    const key = [W.k, L.k].sort().join('|'); if (!this.h2h.has(key)) this.h2h.set(key, []); this.h2h.get(key).push([m.w, m.l, m.e, m.r, m.s, m.d.slice(0, 10)]);
    return p;
  }
}
export function run(hist, tour, calendar, { opts, until, onMatch } = {}) {
  const R = new Ratings({ ...TOUR[tour], ...opts }); const ev = new Map(hist.events.map((e) => [e.id, { ...e, tour, surf: surfaceOf(e, calendar) }]));
  for (const m of hist.matches) { if (until && m.d.slice(0, 10) >= until) break; const e = ev.get(m.e); if (!e) continue; if (onMatch) onMatch(m, e, R); R.add(m, e.surf, e); }
  return { R, ev };
}
