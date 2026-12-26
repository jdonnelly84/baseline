// The cloud job: runs on GitHub for free every few hours (.github/workflows/model.yml), no computer of yours involved.
//   node cloud/build-model.mjs <folder>      reads and updates <folder>/hist.json.gz, writes model.json, h2h.json, extra.json, alerts.json
// Sources: ESPN (results), Wikipedia (entries, team events, exhibitions), the app's own ATP data, and the WTA through the app's Worker.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { fetchBoards, espnRankings, getJson } from './espn.mjs';
import { run, keyOf, major, norm } from './model.mjs';
import * as F from './fields.mjs';
import { alertList } from './alerts.mjs';
const EV = createRequire(import.meta.url)('./events.cjs');

const DIR = process.argv[2] || '.'; const DAY = 864e5; const now = new Date(process.env.MODEL_NOW || Date.now()); const today = now.toISOString().slice(0, 10);
const DATA = 'https://raw.githubusercontent.com/jdonnelly84/baseline/data/data.json'; const WTA = 'https://baseline-alerts.jdonnelly84.workers.dev/wta';
const UA = { 'user-agent': 'BaselineTennisApp/2.0 (personal tennis scores app)' };
const soft = async (what, p, fb) => { try { return await p; } catch (e) { console.warn(`! ${what}: ${e.message}`); return fb; } };
const read = (f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')); const add = (iso, d) => new Date(Date.parse(iso) + d * DAY).toISOString().slice(0, 10);
const rng = ((s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(20270101); // same input, same answer

// ---------------------------------------------------------------- 1. results
const hist = JSON.parse(gunzipSync(readFileSync(`${DIR}/hist.json.gz`)).toString());
{
  const last = hist.updated || '2026-12-01'; const dates = []; for (let d = add(last < add(today, -300) ? add(today, -300) : last, -8); d <= today; d = add(d, 3)) dates.push(d); dates.push(today);
  for (const tour of ['atp', 'wta']) {
    const n = await soft(`${tour} results`, fetchBoards(dates, tour, 4), null); if (!n) continue; const h = hist[tour];
    const ids = new Set(n.events.map((e) => e.id)); h.events = [...h.events.filter((e) => !ids.has(e.id)), ...n.events];
    const k = (m) => [m.e, m.r, m.w, m.l].join('|'); const have = new Set(n.matches.map(k)); h.matches = [...h.matches.filter((m) => !have.has(k(m))), ...n.matches].sort((a, b) => (a.d > b.d) - (a.d < b.d));
    console.log(tour, 'results', h.matches.length, `(${n.matches.length} from the last days)`);
  }
  hist.updated = today; const cut = add(today, -5 * 365); for (const t of ['atp', 'wta']) { hist[t].matches = hist[t].matches.filter((m) => m.d >= cut); const used = new Set(hist[t].matches.map((m) => m.e)); hist[t].events = hist[t].events.filter((e) => used.has(e.id)); }
}

// ---------------------------------------------------------------- 2. calendars, rankings and Wikipedia
const D = await soft('ATP data', getJson(DATA), null);
const yr = +today.slice(0, 4), yrs = today.slice(5) >= '10-15' ? [yr, yr + 1] : [yr];
const wtaCal = (await Promise.all([yr - 1, ...yrs].map((y) => soft(`WTA calendar ${y}`, getJson(`${WTA}/tournaments?page=0&from=${y}-01-01&to=${y}-12-31`), null)))).flatMap((p) => (p && p.content) || [])
  .map((t) => ({ id: String(t.tournamentGroup.id), name: t.title.replace(/\s*-\s*[^-]*$/, ''), city: t.city || '', flag: t.country, start: t.startDate, end: t.endDate, surface: t.surface, inOut: t.inOutdoor, sgl: t.singlesDrawSize, type: t.tournamentGroup.id === 2084 ? 'UC' : /slam/i.test(t.level) ? 'GS' : /finals/i.test(t.level) ? 'WC' : (t.level.match(/\d+/) || [])[0] }));
const wtaRank = (await Promise.all([0, 1, 2].map((p) => soft(`WTA rankings ${p}`, getJson(`${WTA}/rankings/singles?page=${p}`), [])))).flat().map((r) => ({ id: String(r.player.id), name: r.player.fullName, c: r.player.countryCode, rank: r.ranking, points: r.points }));
const wtaRace = (await soft('WTA race', getJson(`${WTA}/race/singles?page=0`), []) || []).map((r) => ({ k: keyOf(r.player.fullName), points: r.points, at: r.rankedAt || '' }));
const atpRank = (((D && D.rankings && D.rankings.sgl) || {}).rows || []).filter((r) => r.players[0]).map((r) => ({ id: r.players[0].id, name: r.players[0].name, c: r.players[0].country, rank: r.rank, points: r.points }));
const atpRaceRaw = (D && D.rankings && D.rankings.sgl_race) || { rows: [] }; const atpRace = atpRaceRaw.rows.map((r) => ({ k: keyOf(r.players[0].name), points: r.points, at: (atpRaceRaw.asOf || '').replace(/\./g, '-') }));
const idByName = new Map(Object.values((D && D.players) || {}).filter((p) => p.name).map((p) => [keyOf(p.name), p.id]));
for (const [tour, list] of [['atp', atpRank], ['wta', wtaRank]]) { // ESPN fills in places the tour lists leave out
  const more = await soft(`${tour} ESPN rankings`, espnRankings(tour), []); const have = new Set(list.map((r) => keyOf(r.name))); const top = list.length ? Math.max(...list.map((r) => r.rank)) : 0;
  for (const r of more) if (!have.has(keyOf(r.name)) && r.rank > top) list.push({ id: tour === 'atp' ? idByName.get(keyOf(r.name)) || null : null, name: r.name, c: EV.code(r.country) || '', rank: r.rank, points: r.points });
}
const CAL = { atp: ((D && D.tournaments) || []).map((t) => ({ ...t, city: t.city || '' })), wta: wtaCal }; const RANK = { atp: atpRank, wta: wtaRank }; const RACE = { atp: atpRace, wta: wtaRace };

const extraPages = await soft('Wikipedia events', EV.fetchPages(EV.titles(now), null, UA), null);
const extra = extraPages ? EV.buildAll(extraPages, now) : existsSync(`${DIR}/extra.json`) ? read('extra.json').events : [];
// Each tournament's own page: seeds, wildcards and withdrawals, once they are announced
const wiki = {};
await soft('Wikipedia tournaments', (async () => {
  const idx = await EV.fetchPages(yrs.flatMap((y) => [`${y} ATP Tour`, `${y} WTA Tour`]), null, UA); const cand = [];
  for (const tour of ['atp', 'wta']) for (const y of yrs) {
    const text = idx[`${y} ${tour.toUpperCase()} Tour`] || ''; const links = [...text.matchAll(new RegExp(`\\[\\[(${y} [^\\]|–]+?)(?:\\|([^\\]]*))?\\]\\]\\s*(?:'')*\\s*(?:<br ?/?>)?\\s*([^\\n|]{0,80})`, 'g'))].map((m) => ({ page: m[1], city: norm(EV._.plain(m[3])).replace(/ /g, '') }));
    for (const t of CAL[tour]) { if (!t.start || t.start.slice(0, 4) !== String(y) || t.end < today || t.start > add(today, 50) || F.TIERS[t.type] === undefined) continue; const c = norm(t.city.split(',')[0]).replace(/ /g, ''); const words = norm(t.name).split(' ').filter((w) => w.length > 4 && !/international|tennis|championship|presented|classic/.test(w));
      const hit = links.find((l) => t.type === 'GS' ? norm(l.page).includes(norm(t.name).replace('roland garros', 'french open')) : l.city.startsWith(c)) || links.find((l) => norm(l.page).includes(norm(t.city.split(',')[0])) || words.some((w) => norm(l.page).includes(w))); if (hit) cand.push({ tour, id: t.id, page: hit.page }); }
  }
  if (!cand.length) return; await new Promise((r) => setTimeout(r, 3000)); const pages = await EV.fetchPages([...new Set(cand.map((c) => c.page))].slice(0, 50), null, UA);
  for (const c of cand) if (pages[c.page]) wiki[`${c.tour}:${c.id}`] = CAL[c.tour].find((t) => t.id === c.id).type === 'GS' ? slamEntries(pages[c.page], c.tour) : entries(pages[c.page], c.tour);
})(), null);
function names(t) { return EV._.people(t.replace(/<s>[\s\S]*?<\/s>/g, '').replace(/→[^\n]*/g, '').replace(/\/ *\{\{flagicon/g, '\n{{flagicon')).map((p) => { const name = p.name.replace(/ *[(*†‡§].*$/, '').replace(/\}+$/, '').trim(); return { k: keyOf(name), name, c: p.country }; }); }
// Grand Slam pages: men's block first, then women's, each with seeds, withdrawn players (and why), wildcards and protected rankings
function slamEntries(text, tour) {
  const at = [...text.matchAll(/^===\s*Seeded players\s*===\s*$/gm)].map((m) => m.index); if (at.length < 2) return null;
  const s = tour === 'atp' ? text.slice(at[0], at[1]) : text.slice(at[1]).split(/^===\s*Seeded teams\s*===/m)[0]; const men = s.split(/^===\s*Seeded teams\s*===/m)[0]; const S = EV._.section; const list = (t) => names(t.replace(/^\{\{columns-list[^\n]*$/gm, '').replace(/^\}\}\s*$/gm, ''));
  const wdT = EV._.tables(S(men, /^(====)\s*Withdrawn players\s*====\s*$/m))[0]; const why = new Map(); for (const r of (wdT && wdT.rows) || []) { const p = r.flatMap((c) => names(c))[0] || (EV._.plain(r[1]) ? { k: keyOf(EV._.plain(r[1])) } : null); if (p) why.set(p.k, EV._.plain(r[r.length - 1]).replace(/^\{\{nowrap\|/, '')); }
  const wdS = S(men, /^(====)\s*Withdrawals\s*====\s*$/m); const outs = [...wdS.matchAll(/^\*[^\n]*/gm)].map((m) => { const l = m[0].split('→')[0]; const nm = names(l)[0] || (() => { const n = EV._.plain(l.replace(/^\*/, '')).replace(/[†‡§*]/g, '').replace(/\(.*$/, '').trim(); return n ? { k: keyOf(n), name: n } : null; })(); return nm; }).filter(Boolean); for (const k of why.keys()) if (!outs.some((o) => o.k === k)) outs.push({ k });
  return { slam: /entry list was released/i.test(wdS), seeds: [], wild: list(S(men, /^(====)\s*Wildcards\s*====\s*$/m)), other: list(S(men, /^(====)\s*Protected ranking\s*====\s*$/m)), out: outs, why };
}
function entries(text, tour) {
  const T = tour.toUpperCase(); const sec = (re) => EV._.section(text, re); const mw = tour === 'atp' ? "(?:ATP|Men's|Men’s)" : "(?:WTA|Women's|Women’s)";
  const s = sec(new RegExp(`^(={2,3})\\s*${mw} singles main[- ]draw entrants\\s*={2,3}\\s*$`, 'mi')) || (new RegExp(`(?:Men|Women)'s singles|${T === 'ATP' ? 'WTA' : 'ATP'} singles`).test(text) ? '' : sec(/^(={2,3})\s*Singles main[- ]draw entrants\s*={2,3}\s*$/mi)) || (/WTA singles|ATP singles/.test(text) ? '' : sec(/^(={2,3})\s*Singles main[- ]draw entrants\s*={2,3}\s*$/mi));
  if (!s) return null;
  const seedT = EV._.tables(EV._.section(s, /^(={3,4})\s*Seeds\s*={3,4}\s*$/m) || s)[0]; const seeds = ((seedT && seedT.rows) || []).map((r) => { const i = r.findIndex((c) => /\[\[[A-Z][^\]]*\]\]/.test(c) && !/\{\{flag/.test(c)); const nm = i >= 0 ? EV._.plain(r[i]) : ''; const nums = r.slice(i + 1).map((c) => +EV._.plain(c)).filter((x) => x > 0); return nm && nums.length ? { k: keyOf(nm), name: nm, rank: nums[0], seed: nums[nums.length - 1], wd: /<s>/.test(r[i]) } : null; }).filter(Boolean);
  const list = (re) => { const m = s.match(re); if (!m) return []; const rest = s.slice(m.index + m[0].length); return names((rest.match(/^\s*(?:\*[^\n]*\n?)+/) || [''])[0]); };
  const wd = EV._.section(s, /^(={3,4})\s*Withdrawals\s*={3,4}\s*$/m); const rep = [...wd.matchAll(/→[^\n]*?(\{\{flagicon[^\n]*)/g)].flatMap((m) => names(m[1]));
  return { seeds: seeds.filter((x) => !x.wd), wild: list(/received wildcards?[^\n]*singles[^\n]*:\s*\n/i), other: [...list(/(?:protected|special) ranking[^\n]*:\s*\n/i), ...list(/Accelerator[^\n]*:\s*\n/i), ...rep], out: names(wd) };
}

// ---------------------------------------------------------------- 3. ratings, fields, title and season chances
const out = { v: 1, at: now.toISOString() }; const heads = { v: 1, at: out.at };
for (const tour of ['atp', 'wta']) {
  const cal = CAL[tour], rank = RANK[tour]; const h = hist[tour]; const snaps = []; let mo = ''; const acc = { n: 0, ok: 0, from: add(today, -365), bins: Array.from({ length: 5 }, () => [0, 0, 0]) };
  const { R } = run(h, tour, cal, { onMatch: (m, e, R) => {
    if (m.d.slice(0, 7) !== mo) { mo = m.d.slice(0, 7); const s = new Map(); R.p.forEach((r, k) => s.set(k, { c: r.c, last: r.last, h: R.on(r, 'h') - r.all, c_: R.on(r, 'c') - r.all, g: R.on(r, 'g') - r.all })); snaps.push([mo, s]); }
    if (m.d >= acc.from && m.r !== 'Q' && !m.wo && !m.ret) { const a = R.get(m.w), b = R.get(m.l); if (a.n >= 10 && b.n >= 10) { const p = R.chance(a, b, e.surf.s, major(e.name) && tour === 'atp'), f = Math.max(p, 1 - p); acc.n++; if (p > 0.5) acc.ok++; const x = acc.bins[Math.min(4, Math.floor((f - 0.5) * 10))]; x[0]++; x[1] += f; if (p > 0.5) x[2]++; } }
  } });
  acc.bins = acc.bins.map((b) => (b[0] ? [b[0], Math.round((100 * b[1]) / b[0]), Math.round((100 * b[2]) / b[0])] : null));
  const evs = F.history(h, tour, cal); const at = (date) => { const s = [...snaps].reverse().find((q) => q[0] <= date.slice(0, 7)); return (k, sf) => { const r = s && s[1].get(k); return r ? { c: r.c, surf: r[sf === 'c' ? 'c_' : sf], idle: F.idleDays(r.last, date) } : { c: '', surf: 0, idle: 99 }; }; };
  const W = F.train(F.samples(evs, add(evs[0].start, 500), today, at).flatMap((s) => s.rows));

  const best = new Map(); for (const r of rank) { const k = keyOf(r.name); if (!best.has(k)) best.set(k, { ...r, k }); }
  const cand = [...best.values()].sort((a, b) => a.rank - b.rank).slice(0, 300); const rankOf = (k) => (best.get(k) || {}).rank;
  const rated = (k, name) => R.p.get(k) || { all: 1500 - Math.min(200, (rankOf(k) || 300) / 1.5), n: 0, h: 1500, hn: 0, c_: 1500, cn: 0, g: 1500, gn: 0, name };
  const upcoming = cal.filter((t) => t.start && t.end >= today && F.TIERS[t.type] !== undefined).map((t) => ({ ...t, tier: F.TIERS[t.type], city: F.cityOf(t.city, t.name), place: t.city, country: t.flag, surf: { s: /clay/i.test(t.surface) ? 'c' : /grass/i.test(t.surface) ? 'g' : 'h' } }));
  // who is already committed to a team event at the same time
  const teams = extra.filter((e) => e.squads && e.squads.length && e.tours.includes(tour) && e.series === 'uc').map((e) => ({ e, keys: new Set(e.squads.flatMap((s) => (s.players || []).map(keyOf))) }));
  // someone who pulled out of a tournament is less likely to be at the ones just before and after it
  const hurt = new Map(); for (const e of upcoming) { const w = wiki[`${tour}:${e.id}`]; if (w) for (const o of w.out) hurt.set(o.k, { from: add(e.start, -21), to: add(e.end, 21), why: (w.why && w.why.get(o.k)) || '' }); }
  const all = [...evs, ...upcoming.map((e) => ({ ...e, players: new Set(), res: new Map(), size: e.sgl }))]; const fields = {};
  for (const e of upcoming) {
    const ctx = F.context(e, evs, all.filter((x) => x.id === e.id || x.start > add(today, -20) && !x.base)); ctx.rivals = upcoming.filter((x) => x !== e && x.start <= e.end && e.start <= x.end && x.tier < 4).length; ctx.cut = F.cutFor(e, ctx.prev, rankOf); const w = wiki[`${tour}:${e.id}`]; const ahead = (Date.parse(e.start) - now) / DAY; const fade = Math.exp(-Math.max(0, ahead - 28) / 60);
    const team = teams.find((t) => t.e.start <= e.end && e.start <= t.e.end); const p = new Map(), info = new Map(); const lastSeed = w && w.seeds.length >= 4 ? Math.max(...w.seeds.map((s) => s.rank)) : 0; const inn = new Map(), gone = new Set((w && w.out.map((x) => x.k)) || []);
    if (w) { w.seeds.forEach((s) => inn.set(s.k, ['s', s])); w.other.forEach((s) => inn.set(s.k, ['e', s])); w.wild.forEach((s) => inn.set(s.k, ['w', s])); gone.forEach((k) => inn.delete(k)); }
    for (const c of cand) {
      const r = R.p.get(c.k); const sf = e.surf.s; const idle = r ? F.idleDays(r.last, today) : 200; const q = { k: c.k, rank: c.rank, c: c.c || (r && r.c), surf: r ? R.on(r, sf) - r.all : 0, idle }; const f = F.features(q, e, ctx); const i1 = F.NAMES.indexOf('idle'), i2 = F.NAMES.indexOf('idleLong'); f[i1] *= fade; f[i2] *= fade;
      let v = 1 / (1 + Math.exp(-F.dot(W, f))); const why = [];
      if (inn.has(c.k)) { v = 0.985; why.push({ s: 'seed', e: 'entry', w: 'wild' }[inn.get(c.k)[0]]); }
      else if (gone.has(c.k)) { v = 0.001; const y = w.why && w.why.get(c.k); why.push(y ? 'out:' + y.slice(0, 60) : 'out'); } else if (team && team.keys.has(c.k)) { v *= 0.03; why.push('uc'); } else if (w && w.slam && c.rank <= 98) { v = Math.max(v, 0.96); why.push('entry'); } else if (hurt.has(c.k) && e.start >= hurt.get(c.k).from && e.start <= hurt.get(c.k).to) { v *= 0.35; why.push('hurt'); } else if (lastSeed && c.rank < lastSeed) { v *= 0.03; why.push('unlisted'); }
      const res = ctx.y1 && ctx.y1.res.get(c.k); if (res === -1) why.push('champ'); else if (res === 0) why.push('final'); else if (ctx.y1 && ctx.y1.players.has(c.k)) why.push('last'); else if (ctx.y2 && ctx.y2.players.has(c.k)) why.push('prev');
      if (q.c && q.c === e.country) why.push('home'); if (e.tier < 3 && q.surf > 45) why.push('surf'); if (e.tier < 3 && q.surf < -60) why.push('nosurf'); if (idle > 75 && ahead < 90) why.push('idle'); if (!why.includes('last') && !why.includes('champ') && ctx.other1.has(c.k) && e.tier < 3) why.push('else'); if (e.tier >= 3 && c.rank < ctx.cut * 0.8) { if (!why.includes('entry')) why.push('must'); }
      p.set(c.k, v); info.set(c.k, { why, fix: v === 0.985 || v === 0.001 || v === 0.96 });
    }
    const loose = [...inn].filter(([k]) => !best.has(k)).map(([, [t, s]]) => ({ id: idByName.get(s.k) || null, n: s.name, c: s.c || '', p: 99, w: [{ s: 'seed', e: 'entry', w: 'wild' }[t]] })); // wildcards ranked too low to be on the list
    fields[e.id + '|' + e.start] = { e, p, info, ctx, w, loose, size: Math.max(8, e.sgl - loose.length - Math.round(e.sgl * 0.06)) };
  }
  const done = new Set();
  for (const x of Object.values(fields)) { if (done.has(x)) continue; const week = Object.values(fields).filter((y) => !done.has(y) && (y === x || (x.e.tier < 4 && y.e.tier < 4 && Math.abs(Date.parse(y.e.start) - Date.parse(x.e.start)) < 4 * DAY))); week.forEach((y) => done.add(y)); const fixed = week.map((y) => [...y.p].filter(([k]) => y.info.get(k).fix)); F.settle(week); week.forEach((y, i) => fixed[i].forEach(([k, v]) => { y.p.set(k, v); if (v > 0.5) week.forEach((z) => { if (z !== y) z.p.set(k, 0.004); }); })); }

  // Play tournaments out: draw a field from the chances, seed it, and let the ratings decide the matches
  const strength = (k, sf, bo5) => R.on(rated(k), sf) * (bo5 ? R.o.bo5 : 1);
  const POINTS = { 4: [10, 50, 100, 200, 400, 800, 1300, 2000], 3: [10, 30, 50, 100, 200, 400, 650, 1000], 2: [0, 0, 0, 50, 100, 200, 330, 500], 1: [0, 0, 0, 25, 50, 100, 165, 250], 0: [0, 0, 0, 15, 27, 49, 75, 125] };
  const seedOrder = (n) => { let a = [0]; while (a.length < n) { const m = a.length * 2; a = a.flatMap((s, i) => (i % 2 ? [m - 1 - s, s] : [s, m - 1 - s])); } return a; }; const orders = { 32: seedOrder(32), 64: seedOrder(64), 128: seedOrder(128), 16: seedOrder(16) };
  function playOut(list, sf, bo5, noise, onOut) { // list: keys by ranking, best first → champion
    const n = list.length <= 16 ? 16 : list.length <= 32 ? 32 : list.length <= 64 ? 64 : 128; const ns = n >> 2; const top = list.slice(0, ns), rest = list.slice(ns); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    for (let i = top.length; i > 2;) { const lo = i >> 1; for (let a = i - 1; a > lo; a--) { const b = lo + Math.floor(rng() * (a - lo + 1)); [top[a], top[b]] = [top[b], top[a]]; } i = lo; }
    const all = [...top, ...rest]; let cur = orders[n].map((s) => (s < all.length ? all[s] : null)); let round = 8 - Math.log2(n) - 1;
    while (cur.length > 1) { const nx = []; for (let i = 0; i < cur.length; i += 2) { const a = cur[i], b = cur[i + 1]; if (!a || !b) { nx.push(a || b); continue; } const d = strength(a, sf, bo5) - strength(b, sf, bo5) + (noise ? ((noise.get(a) || 0) - (noise.get(b) || 0)) * (bo5 ? R.o.bo5 : 1) : 0); const w = rng() < 1 / (1 + 10 ** (-d / 400)) ? a : b; onOut && onOut(w === a ? b : a, round); nx.push(w); } cur = nx; round++; }
    onOut && onOut(cur[0], 7); return cur[0];
  }
  const pick = (x) => { const l = []; for (const [k, v] of x.top) if (rng() < v) l.push(k); return l; };
  const res = {};
  for (const [key, x] of Object.entries(fields)) {
    x.top = [...x.p].filter(([, v]) => v > 0.03).sort((a, b) => rankOf(a[0]) - rankOf(b[0])); const wins = new Map(); const N = x.e.start < add(today, 120) ? 3000 : 1200; const bo5 = x.e.tier === 4 && tour === 'atp';
    for (let i = 0; i < N; i++) { const l = pick(x).slice(0, x.e.sgl); if (l.length < 4) continue; const c = playOut(l, x.e.surf.s, bo5, null); wins.set(c, (wins.get(c) || 0) + 1); }
    const nShow = Math.round(F.directOf(x.e.sgl) * 1.15) + 2; const cityNow = (k) => { const o = evs.filter((v) => x.ctx.y1 && v !== x.ctx.y1 && v.tier < 4 && F.sameWeek(v, x.ctx.y1) && v.players.has(k)).sort((a, b) => b.tier - a.tier)[0]; return o ? (o.where || '').split(',').slice(-2)[0].trim() : ''; };
    const row = ([k, v]) => { const b = best.get(k); const why = x.info.get(k).why.map((w) => (w === 'else' ? 'else:' + cityNow(k) : w)).filter((w) => w !== 'else:'); return { id: b.id, ...(b.id ? {} : { n: b.name, c: b.c }), r: b.rank, p: Math.min(99, Math.round(v * 100)), ...(why.length ? { w: why } : {}) }; };
    const sorted = [...x.p].sort((a, b) => b[1] - a[1]); const inList = sorted.slice(0, nShow).filter(([, v]) => v > 0.08).map(row); const shown = new Set(inList.map((r) => r.r)); const notable = sorted.filter(([k]) => (rankOf(k) <= 20 || x.info.get(k).why.some((w) => /^out/.test(w))) && !shown.has(rankOf(k))).sort((a, b) => rankOf(a[0]) - rankOf(b[0])).slice(0, 8).map(row);
    const w = x.w; res[x.e.id] = { start: x.e.start, cut: Math.round(x.ctx.cut), players: [...inList, ...x.loose], no: notable, wiki: w && (w.seeds.length || w.wild.length || w.slam) ? 1 : 0, title: [...wins].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => { const b = best.get(k); return { id: b.id, ...(b.id ? {} : { n: b.name, c: b.c }), p: +((100 * n) / N).toFixed(1) }; }), last: x.ctx.y1 ? { y: +x.ctx.y1.start.slice(0, 4) + (x.ctx.y1.start.slice(5) > '12-20' ? 1 : 0), n: x.ctx.y1.size } : null };
  }

  // The season: race points so far plus every tournament still to come, a few hundred times over
  const seasonYr = Math.max(...yrs); const left = Object.values(fields).filter((x) => x.e.end.slice(0, 4) === String(seasonYr)); const race = new Map(RACE[tour].filter((r) => r.at.slice(0, 4) === String(seasonYr) && r.at.slice(5) >= '01-03').map((r) => [r.k, r.points])); const SIM = 400; const top8 = new Map(), no1 = new Map(), sum = new Map();
  if (left.length > 3) for (let s = 0; s < SIM; s++) {
    const pts = new Map(); const noise = new Map(cand.map((c) => { const g = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); return [c.k, g * 65 * Math.sqrt(Math.min(1, left.length / 40))]; }));
    for (const x of left) playOut(pick(x).slice(0, x.e.sgl), x.e.surf.s, x.e.tier === 4 && tour === 'atp', noise, (k, r) => { if (!pts.has(k)) pts.set(k, []); pts.get(k).push(POINTS[x.e.tier][Math.max(0, r)]); });
    const tot = [...new Set([...pts.keys(), ...race.keys()])].map((k) => [k, (race.get(k) || 0) + (pts.get(k) || []).sort((a, b) => b - a).slice(0, 18).reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]);
    tot.slice(0, 8).forEach(([k]) => top8.set(k, (top8.get(k) || 0) + 1)); if (tot[0]) no1.set(tot[0][0], (no1.get(tot[0][0]) || 0) + 1); tot.slice(0, 60).forEach(([k, v]) => sum.set(k, (sum.get(k) || 0) + v));
  }
  const season = left.length > 3 ? { year: seasonYr, rows: [...top8].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, n]) => { const b = best.get(k) || { name: k }; return { id: b.id, ...(b.id ? {} : { n: b.name, c: b.c }), f: Math.round((100 * n) / SIM), one: Math.round((100 * (no1.get(k) || 0)) / SIM), pts: Math.round((sum.get(k) || 0) / SIM / 5) * 5 }; }) } : null;

  const keep = [...R.p.values()].filter((r) => r.n >= 5 && (best.has(r.k) || r.last > add(today, -400))).sort((a, b) => b.all - a.all).slice(0, 700); const P0 = {};
  for (const r of keep) P0[r.k] = [Math.round(r.all), Math.round(R.on(r, 'h')), Math.round(R.on(r, 'c')), Math.round(R.on(r, 'g')), r.n, r.form.join(''), r.last];
  out[tour] = { bo5: R.o.bo5, acc, ratings: P0, fields: res, season };
  // meetings between players people are likely to look up
  const top = new Set(cand.slice(0, 220).map((c) => c.k)); const N = [], ni = new Map(), E = [], ei = new Map(), rows = []; const idx = (a, m, v) => { if (!m.has(v)) { m.set(v, a.length); a.push(v); } return m.get(v); }; const evn = new Map(h.events.map((e) => [e.id, e])); const surfs = new Map(evs.map((e) => [e.id, e.surf.s]));
  for (const m of h.matches) { const a = keyOf(m.w), b = keyOf(m.l); if (!top.has(a) || !top.has(b)) continue; const e = evn.get(m.e); rows.push([idx(N, ni, a), idx(N, ni, b), idx(E, ei, e.name.replace(/\s*(presented|powered|by) .*/i, '')), m.r, m.s, m.d.slice(0, 10), surfs.get(m.e) || 'h', ...(m.ret ? ['ret'] : m.wo ? ['wo'] : [])]); }
  heads[tour] = { names: N, events: E, rows };
  const miss = cand.slice(0, 120).filter((c) => !R.p.has(c.k)); const nomatch = upcoming.filter((e) => !F.past(evs, e, 1)).map((e) => e.place + ' ' + e.type);
  console.log(tour, `rankings ${rank.length}, rated ${keep.length}, unmatched top 120: ${miss.map((m) => m.name).join(', ') || 'none'}; fields ${Object.keys(res).length}, new to the calendar: ${nomatch.join(', ') || 'none'}; right ${(100 * acc.ok / acc.n).toFixed(1)}% of ${acc.n}`);
}
out.wikiPages = Object.fromEntries(Object.entries(wiki).filter(([, w]) => w).map(([k, w]) => [k, [w.seeds.length, w.wild.length, w.out.length]]));

// ---------------------------------------------------------------- 4. never publish something broken
const ok = (t) => out[t] && Object.keys(out[t].ratings).length > 200; if (!ok('atp') && !ok('wta')) throw new Error('No ratings: keeping the previous model');
if (existsSync(`${DIR}/model.json`)) { const old = read('model.json'); for (const t of ['atp', 'wta']) { if (!ok(t)) out[t] = old[t]; else if (!Object.keys(out[t].fields).length && old[t]) out[t].fields = old[t].fields; } }
const put = (f, o) => { const s = JSON.stringify(o); writeFileSync(`${DIR}/${f}`, s); console.log(f, Math.round(s.length / 1024) + ' KB, zipped', Math.round(gzipSync(s).length / 1024) + ' KB'); };
put('model.json', out); put('h2h.json', heads); put('extra.json', { v: 1, at: out.at, events: extra }); put('alerts.json', alertList(extra, D, now)); writeFileSync(`${DIR}/hist.json.gz`, gzipSync(JSON.stringify(hist), { level: 9 }));
