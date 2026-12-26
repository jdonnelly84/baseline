// How good are the field predictions?  node cloud/backtest-fields.mjs history.json atp-calendar.json wta-calendar.json
// Learns from 2023-25, then predicts 2026's fields four weeks out, and compares with the rule the app used before.
import { readFileSync } from 'node:fs';
import { run, keyOf } from './model.mjs';
import * as F from './fields.mjs';
const rd = (f) => JSON.parse(readFileSync(f, 'utf8')); const H = rd(process.argv[2]);
const wt = rd(process.argv[4]); const cal = { atp: rd(process.argv[3]).tournaments, wta: (Array.isArray(wt) ? wt : wt.content).map((t) => ({ city: t.city, start: t.startDate, surface: t.surface, inOut: t.inOutdoor, sgl: t.singlesDrawSize, type: /Slam/i.test(t.level) ? 'GS' : (t.level.match(/\d+/) || [])[0] })) };
for (const tour of ['atp', 'wta']) {
  const evs = F.history(H[tour], tour, cal[tour]); const snaps = [];
  // ratings as they stood at the start of each month
  { let mo = ''; run(H[tour], tour, cal[tour], { onMatch: (m, e, R) => { const x = m.d.slice(0, 7); if (x !== mo) { mo = x; const s = new Map(); R.p.forEach((r, k) => s.set(k, { c: r.c, last: r.last, h: R.on(r, 'h') - r.all, c_: R.on(r, 'c') - r.all, g: R.on(r, 'g') - r.all })); snaps.push([x, s]); } } }); }
  const ratingsAt = (date) => { const s = [...snaps].reverse().find((q) => q[0] <= date.slice(0, 7)); return (k, surf) => { const r = s && s[1].get(k); return r ? { c: r.c, surf: r[surf === 'c' ? 'c_' : surf], idle: F.idleDays(r.last, date) } : { c: '', surf: 0, idle: 99 }; }; };
  const w = F.train(F.samples(evs, '2023-06-01', '2026-01-01', ratingsAt).flatMap((s) => s.rows));
  console.log(tour, 'weights', F.NAMES.map((n, i) => `${n} ${w[i].toFixed(2)}`).join(', '));
  const test = F.samples(evs, '2026-01-01', '2027-01-01', ratingsAt); const res = {}; const bins = {};
  const done = new Set();
  for (const s of test) { if (done.has(s.e.id)) continue; const week = test.filter((x) => !done.has(x.e.id) && Math.abs(Date.parse(x.e.start) - Date.parse(s.e.start)) < 4 * 864e5 && x.e.tier < 4 && s.e.tier < 4 || x === s); week.forEach((x) => done.add(x.e.id));
    const st = F.settle(week.map((x) => ({ e: x.e, size: x.rows.reduce((a, r) => a + r.y, 0), p: new Map(x.rows.map((r) => [r.p.k, 1 / (1 + Math.exp(-F.dot(w, r.f)))])) })));
    // the old rule: last year's players first, the rest dealt out by ranking
    const old = week.map((x) => ({ x, l: [] })); const top = week.flatMap((x) => x.rows.map((r) => r.p)).filter((p, i, a) => a.findIndex((q) => q.k === p.k) === i).sort((a, b) => a.rank - b.rank);
    for (const p of top) { if (week.length === 1 && s.e.tier >= 3) { if (old[0].l.length < F.directOf(s.e.size)) old[0].l.push(p.k); continue; } let g = old.find((o) => o.x.ctx.y1 && o.x.ctx.y1.players.has(p.k) && o.l.length < F.directOf(o.x.e.size)); if (!g) { const open = old.filter((o) => o.l.length < F.directOf(o.x.e.size) && !(o.x.e.tier === 1 && p.rank <= 12)); open.sort((a, b) => b.x.e.tier - a.x.e.tier || F.directOf(b.x.e.size) - b.l.length - F.directOf(a.x.e.size) + a.l.length); g = open[0]; } if (g) g.l.push(p.k); }
    week.forEach((x, i) => { const n = old[i].l.length; const best = [...st[i].p].sort((a, b) => b[1] - a[1]).slice(0, n).map((q) => q[0]); const t = x.e.tier; const r = (res[t] ||= { ev: 0, n: 0, neu: 0, old: 0 }); r.ev++; r.n += n; r.neu += best.filter((k) => x.e.players.has(k)).length; r.old += old[i].l.filter((k) => x.e.players.has(k)).length; st[i].p.forEach((v, k) => { const b = (bins[Math.min(4, Math.floor(v * 5))] ||= [0, 0, 0]); b[0]++; b[1] += v; b[2] += x.e.players.has(k) ? 1 : 0; }); });
  }
  for (const t of Object.keys(res).sort((a, b) => b - a)) { const r = res[t]; console.log(tour, { 4: 'Slams', 3: '1000', 2: '500', 1: '250', 0: '125' }[t], r.ev, 'events: new', (100 * r.neu / r.n).toFixed(0) + '%', 'old', (100 * r.old / r.n).toFixed(0) + '% of names right'); }
  console.log('   said → happened', Object.values(bins).map((b) => `${Math.round(100 * b[1] / b[0])}→${Math.round(100 * b[2] / b[0])}% (${b[0]})`).join('  '));
}
