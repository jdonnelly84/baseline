// Reads finished tour matches from ESPN's public scoreboard, cut down to what the prediction model needs.
// One request returns every match of every tournament being played on that date.
const ROOT = 'https://site.api.espn.com/apis/site/v2/sports/tennis';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJson(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      throw new Error(`${r.status} ${url}`);
    } catch (e) { if (i + 1 >= tries) throw e; await sleep(1500 * (i + 1)); }
  }
}

const ROUND = (r) => (/^Final$/.test(r) ? 'F' : /Semi/.test(r) ? 'SF' : /Quarter/.test(r) ? 'QF' : /Qualifying/.test(r) ? 'Q' : /Group|Robin/.test(r) ? 'RR' : (r.match(/Round (?:of )?(\d+)/) || [])[1] ? 'R' + r.match(/Round (?:of )?(\d+)/)[1] : r || '?');
const country = (a) => (((a && a.flag && a.flag.href) || '').match(/countries\/\d+\/(\w+)\./) || [])[1]?.toUpperCase() || '';

// → { events: [{ id, name, where, start, end }], matches: [{ e, d, r, w, l, wc, lc, s, ret }] }  (singles only)
export function readBoard(json, tour) {
  const want = tour === 'wta' ? 'womens-singles' : 'mens-singles';
  const events = [], matches = [];
  for (const e of (json && json.events) || []) {
    const g = (e.groupings || []).find((x) => x.grouping && x.grouping.slug === want);
    if (!g || !(g.competitions || []).length) continue;
    const v = e.venue || {};
    const where = v.displayName || v.fullName || (g.competitions[0].venue && g.competitions[0].venue.fullName) || '';
    events.push({ id: e.id, name: e.name, where, start: (e.date || '').slice(0, 10), end: (e.endDate || '').slice(0, 10), major: !!e.major });
    for (const c of g.competitions) {
      const st = c.status && c.status.type; const cs = c.competitors || [];
      if (!st || st.state !== 'post' || cs.length !== 2) continue;
      const w = cs.find((x) => x.winner), l = cs.find((x) => !x.winner); if (!w || !l || !w.athlete || !l.athlete) continue;
      const note = ((c.notes && c.notes[0] && c.notes[0].text) || '') + ' ' + (st.name || '');
      const sets = (w.linescores || []).map((s, i) => `${Math.round(s.value ?? 0)}-${Math.round((l.linescores || [])[i]?.value ?? 0)}`).join(' ');
      matches.push({ e: e.id, d: (c.date || '').slice(0, 16), r: ROUND((c.round && c.round.displayName) || ''), w: w.athlete.displayName, l: l.athlete.displayName, wc: country(w.athlete), lc: country(l.athlete), s: sets,
        ...(/walkover|w\/o/i.test(note) ? { wo: 1 } : /\bret\b|retired/i.test(note) ? { ret: 1 } : {}) });
    }
  }
  return { events, matches };
}

export async function fetchBoards(dates, tour, conc = 5, onDone = () => {}) {
  const out = { events: new Map(), matches: new Map() }; let i = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (i < dates.length) {
      const d = dates[i++];
      const b = readBoard(await getJson(`${ROOT}/${tour}/scoreboard?dates=${d.replace(/-/g, '')}`), tour);
      for (const e of b.events) out.events.set(e.id, e);
      for (const m of b.matches) if (m.w !== 'TBD' && m.l !== 'TBD') out.matches.set([m.e, m.r, m.w, m.l].join('|'), m);
      onDone();
    }
  }));
  return { events: [...out.events.values()], matches: [...out.matches.values()].sort((a, b) => (a.d > b.d) - (a.d < b.d)) };
}

export async function espnRankings(tour) {
  const j = await getJson(`${ROOT}/${tour}/rankings`);
  return ((j && j.rankings && j.rankings[0] && j.rankings[0].ranks) || []).map((r) => ({ rank: r.current, points: r.points, name: r.athlete && r.athlete.displayName, country: (r.athlete && r.athlete.flagAltText) || '' })).filter((r) => r.name);
}
