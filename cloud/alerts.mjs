// The short list the alerts service (worker/) reads: matches at team events and exhibitions from two days ago to a
// week ahead. ESPN, which the service uses for tour events, has none of these.
//   { v, at, matches: [{ key, event, round, doubles, state: 'pre'|'post', day, date, firm, a: { names, sets, winner }, b }] }
// alt = other spellings of the names; day = the date at the venue; date = start time (UTC) if known; firm = a published time rather than an estimate.
const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const surname = (s) => norm(s).split(' ').slice(1).join(' ') || norm(s);

export function alertList(events, data, now = new Date()) {
  const today = now.toISOString().slice(0, 10), lo = addDays(today, -2), hi = addDays(today, 7); const out = new Map();
  // Wikipedia and the ATP spell some names differently (Alexander / Aleksandr Shevchenko): pass on the app's spelling too
  const book = new Map(); for (const p of Object.values((data && data.players) || {})) { const k = surname(p.name) + '|' + norm(p.name)[0]; book.set(k, book.has(k) ? null : p.name); }
  const alt = (names) => names.map((n) => book.get(surname(n) + '|' + norm(n)[0])).filter((n, i) => n && !n.includes('.') && norm(n) !== norm(names[i]));
  const add = (e, round, day, date, firm, a, b, m) => {
    if (!day || day < lo || day > hi || !a.length || !b.length || [...a, ...b].some((n) => !n || n === 'Bye')) return;
    const side = (names, k) => ({ names, alt: alt(names), sets: ((m && m[k].sets) || []).map((s) => ({ g: s.g, tb: s.tb ?? null })), winner: !!m && m.winner === (k === 'a' ? 0 : 1) });
    let A = side(a, 'a'), B = side(b, 'b'); const id = (s) => s.names.map(norm).sort().join('+');
    if (id(A) > id(B)) [A, B] = [B, A]; // the same match keeps the same key whichever way round it's written
    const key = [e.id, day, id(A), id(B)].join('|'); const state = m && m.winner != null ? 'post' : 'pre'; const old = out.get(key);
    if (old && old.state === 'post') return;
    out.set(key, { key, event: e.name, round, doubles: a.length > 1, state, day, date: date || (old && old.date) || null, firm: date ? !!firm : !!(old && old.firm), a: A, b: B });
  };
  const names = (s) => ((s && s.players) || []).map((p) => p.name);
  for (const e of events) {
    if (!e.start || e.end < lo || e.start > hi) continue;
    // the ATP's order of play (United Cup): real line-ups and times
    const own = e.match && e.match.atp && data && data.events && data.events[e.match.atp]; const covered = new Set();
    const squad = (e.squads || []).flatMap((s) => s.players || []);
    const full = (p) => { const known = p.id && data.players && data.players[p.id] && data.players[p.id].name; const hit = squad.find((n) => surname(n) === surname(p.name) && norm(n)[0] === norm(p.name)[0]); return hit || known || (/\./.test(p.name) ? null : p.name); };
    for (const d of (own && own.schedule) || []) {
      if (!d.date || d.date < e.start || d.date > e.end) continue; covered.add(d.date);
      for (const c of d.courts) { let last = null, n = 0; for (const m of c.matches) { if (m.utc) { last = m.utc; n = 0; } else n++; const at = m.utc || (last ? new Date(Date.parse(last) + n * 95 * 60e3).toISOString() : null); add(e, m.round, d.date, at, !!m.utc, m.a.players.map(full), m.b.players.map(full), null); } }
    }
    const put = (m, round, day, date, firm) => { if (m.winner == null && covered.has(day)) return; add(e, round, day, date, firm, names(m.a), names(m.b), m); };
    for (const r of (e.draw && e.draw.rounds) || []) { let n = 0; for (const m of r.matches) { if ([...names(m.a), ...names(m.b)].includes('Bye')) continue; const t = e.times && m.date && e.times[m.date]; put(m, r.name, m.date, t ? new Date(Date.parse(t) + n * 90 * 60e3).toISOString() : null, n === 0); n++; } }
    if (e.draw && e.draw.third && e.draw.rounds.length) put(e.draw.third, 'Third place', (e.draw.rounds[e.draw.rounds.length - 1].matches[0] || {}).date);
    for (const m of e.matches || []) put(m, m.round, m.date);
    for (const k of e.ties || []) for (const r of k.rubbers || []) if (!r.np && r.known !== false) put(r, k.stage || '', k.start);
  }
  return { v: 1, at: now.toISOString(), matches: [...out.values()] };
}
export const nearNow = (events, now = new Date()) => { const d = now.toISOString().slice(0, 10); return events.some((e) => e.start && e.start <= addDays(d, 1) && e.end >= addDays(d, -1)); };
