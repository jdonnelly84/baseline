// How good are the match predictions?  node cloud/backtest.mjs history.json
// Replays every match in order; each is predicted before its result is used. Scored on the 2026 season's main draws.
import { readFileSync } from 'node:fs';
import { run, major } from './model.mjs';
const H = JSON.parse(readFileSync(process.argv[2], 'utf8')); const from = process.argv[3] || '2026-01-01', to = process.argv[4] || '2027-01-01';
export function score(hist, tour, opts, surf = true) {
  let n = 0, ok = 0, ll = 0, br = 0; const bins = Array.from({ length: 5 }, () => [0, 0, 0]);
  run(hist, tour, [], { opts: { ...opts, ...(surf ? {} : { surf: 0 }) }, onMatch: (m, e, R) => {
    if (m.d < from || m.d >= to || m.r === 'Q' || m.wo || m.ret) return; const a = R.get(m.w), b = R.get(m.l); if (a.n < 10 || b.n < 10) return;
    const p = Math.min(0.99, Math.max(0.01, R.chance(a, b, e.surf.s, major(e.name) && tour === 'atp'))); n++; ok += p > 0.5 ? 1 : p === 0.5 ? 0.5 : 0; ll -= Math.log(p); br += (1 - p) ** 2;
    const fp = Math.max(p, 1 - p); const i = Math.min(4, Math.floor((fp - 0.5) * 10)); bins[i][0]++; bins[i][1] += fp; bins[i][2] += p > 0.5 ? 1 : 0;
  } });
  return { n, acc: ok / n, ll: ll / n, brier: br / n, bins };
}
const f = (r) => `n=${r.n} right ${(100 * r.acc).toFixed(1)}%  log loss ${r.ll.toFixed(4)}  Brier ${r.brier.toFixed(4)}`;
if (process.argv[5] === 'tune') {
  for (const tour of ['atp', 'wta']) { const out = []; for (const k of [130, 170, 210, 250]) for (const surf of [0, 0.3, 0.45, 0.6]) for (const bo5 of tour === 'atp' ? [1, 1.13, 1.3] : [1]) for (const pow of [0.35, 0.45]) out.push([score(H[tour], tour, { k, surf, bo5, pow }), JSON.stringify({ k, surf, bo5, pow })]); out.sort((a, b) => a[0].ll - b[0].ll); console.log(tour); out.slice(0, 4).forEach((x) => console.log('  ', f(x[0]), x[1])); console.log('   worst', f(out.at(-1)[0])); }
} else for (const tour of ['atp', 'wta']) { const r = score(H[tour], tour); console.log(tour, 'model      ', f(r)); console.log(tour, 'no surfaces', f(score(H[tour], tour, {}, false))); console.log('   favourite said → happened:', r.bins.filter((b) => b[0]).map((b) => `${Math.round(100 * b[1] / b[0])}→${Math.round(100 * b[2] / b[0])}% (${b[0]})`).join('  ')); }
