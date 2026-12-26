/* Baseline — team competitions and exhibitions the tours' own sites barely cover:
   United Cup, Davis Cup, Billie Jean King Cup, Laver Cup, Six Kings Slam, UTS, World Tennis League, Kooyong and more.

   Wikipedia keeps a structured page for nearly all of them (every tie, rubber, score and squad) and lets any phone read
   it for free, so this needs no computer and no server. A few facts Wikipedia lacks (exact dates, start times, fields)
   are listed in KNOWN below, checked by hand. New seasons are picked up by themselves: page names follow the year.

   Runs in the app (window.BaselineEvents) and in the cloud job (cloud/build-model.mjs). No dependencies. */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------------------------------------ facts by hand
  // key = series + ':' + year (or UTS edition). Only things checked against at least one published source.
  const KNOWN = {
    'sks:2026': { start: '2026-12-27', end: '2026-12-30', times: { '2026-12-27': '2026-12-27T16:30:00Z', '2026-12-28': '2026-12-28T16:30:00Z' }, roundDates: ['2026-12-27', '2026-12-28', '2026-12-30'], watch: 'Netflix' },
    'uts:17': { start: '2026-04-03', end: '2026-04-04' },
    'uts:18': { start: '2026-07-16', end: '2026-07-18' },
    'uts:19': { start: '2026-12-12', end: '2026-12-13', inOut: 'Indoor', champion: ['Brandon Nakashima', 'USA'], runnerUp: ['Ugo Humbert', 'FRA'], score: '20–10, 10–20, 18–14, 15–14', note: 'Nakashima also finished as the 2026 UTS season champion.' },
    'kooyong:2027': { start: '2027-01-12', end: '2027-01-14', field: [['Arthur Fils', 'FRA'], ['Flavio Cobolli', 'ITA'], ['Learner Tien', 'USA'], ['Lorenzo Musetti', 'ITA'], ['Holger Rune', 'DEN'], ['Karen Khachanov', ''], ['Matteo Berrettini', 'ITA'], ['Denis Shapovalov', 'CAN'], ['Nick Kyrgios', 'AUS'], ['Emma Raducanu', 'GBR'], ['Paula Badosa', 'ESP'], ['Ajla Tomljanovic', 'AUS']], note: 'The field is what has been announced so far and can change.' },
  };
  // Events with no Wikipedia page of their own.
  const EXTRA = [
    { id: 'X-thesix-2026', type: 'EXH', tours: ['wta'], name: 'The Six', city: 'Incheon', flag: 'KOR', location: 'Incheon, South Korea', start: '2026-12-25', end: '2026-12-27', surface: 'Hard', inOut: 'Indoor', format: 'Six players, knockout. The women’s counterpart to the Six Kings Slam.',
      bracket: [{ name: 'Semi-Finals', matches: [{ a: [['Mirra Andreeva', '']], b: [['Iga Swiatek', 'POL']], sa: [6, 6], sb: [4, 3], winner: 0 }] }, { name: 'Final', matches: [{ a: [['Aryna Sabalenka', '']], b: [['Mirra Andreeva', '']], sa: [], sb: [], winner: null, date: '2026-12-27' }] }] },
    { id: 'X-mgm-2027', type: 'EXH', tours: ['atp'], name: 'MGM Slam', city: 'Las Vegas', flag: 'USA', location: 'Las Vegas, United States', start: '2027-02-28', end: '2027-02-28', surface: 'Hard', inOut: 'Indoor', format: 'One-day knockout of 10-point tie-breaks.', history: [{ year: 2026, champion: [['João Fonseca', 'BRA']], runnerUp: [['Reilly Opelka', 'USA']], score: '' }] },
    { id: 'X-boodles-2027', type: 'EXH', tours: ['atp'], name: 'The Tennis Invitational', city: 'Stoke Park', flag: 'GBR', location: 'Stoke Park, England', start: '2027-06-22', end: '2027-06-26', surface: 'Grass', inOut: 'Outdoor', format: 'Wimbledon warm-up matches, formerly The Boodles. No overall champion.' },
  ];

  // Competitions with Wikipedia pages. title(y) = that season's page(s).
  const SERIES = [
    { key: 'uc', titles: (y) => [`${y} United Cup`] },
    { key: 'dc', titles: (y) => [`${y} Davis Cup`, `${y} Davis Cup Finals`, `${y} Davis Cup Qualifiers first round`, `${y} Davis Cup Qualifiers second round`] },
    { key: 'bjk', titles: (y) => [`${y} Billie Jean King Cup`, `${y} Billie Jean King Cup finals`, `${y} Billie Jean King Cup qualifying round`] },
    { key: 'laver', titles: (y) => [`${y} Laver Cup`] },
    { key: 'sks', titles: (y) => [`${y} Six Kings Slam`] },
    { key: 'wtl', titles: (y) => [`${y} World Tennis League`] },
  ];
  const SINGLES = ['Ultimate Tennis Showdown', 'Kooyong Classic'];
  // The seasons worth reading now: this one, the next once it's nearly here, and last year's for the holders.
  function seasons(now) { const y = now.getUTCFullYear(), m = now.getUTCMonth(); return m >= 9 ? [y, y + 1] : [y]; }
  function titles(now = new Date()) {
    const ys = seasons(now); const out = [...SINGLES];
    for (const s of SERIES) for (const y of [ys[0] - 1, ...ys]) out.push(...(y < ys[0] ? s.titles(y).slice(0, 2) : s.titles(y)));
    return [...new Set(out)].slice(0, 50);
  }

  // ------------------------------------------------------------------------------------------------ countries
  const NAMES = { ARG: 'Argentina', AUS: 'Australia', AUT: 'Austria', BEL: 'Belgium', BIH: 'Bosnia and Herzegovina', BOL: 'Bolivia', BRA: 'Brazil', BUL: 'Bulgaria', CAN: 'Canada', CHI: 'Chile', CHN: 'China', COL: 'Colombia', CRO: 'Croatia', CYP: 'Cyprus', CZE: 'Czechia', DEN: 'Denmark', ECU: 'Ecuador', EGY: 'Egypt', ESP: 'Spain', EST: 'Estonia', FIN: 'Finland', FRA: 'France', GBR: 'Great Britain', GEO: 'Georgia', GER: 'Germany', GRE: 'Greece', HKG: 'Hong Kong', HUN: 'Hungary', INA: 'Indonesia', IND: 'India', IRL: 'Ireland', ISR: 'Israel', ITA: 'Italy', JPN: 'Japan', KAZ: 'Kazakhstan', KOR: 'South Korea', LAT: 'Latvia', LTU: 'Lithuania', LUX: 'Luxembourg', MAR: 'Morocco', MEX: 'Mexico', MON: 'Monaco', NED: 'Netherlands', NOR: 'Norway', NZL: 'New Zealand', PAR: 'Paraguay', PER: 'Peru', PHI: 'Philippines', POL: 'Poland', POR: 'Portugal', PUR: 'Puerto Rico', ROU: 'Romania', RSA: 'South Africa', SLO: 'Slovenia', SRB: 'Serbia', SUI: 'Switzerland', SVK: 'Slovakia', SWE: 'Sweden', THA: 'Thailand', TPE: 'Chinese Taipei', TUN: 'Tunisia', TUR: 'Turkey', UAE: 'United Arab Emirates', UKR: 'Ukraine', URU: 'Uruguay', USA: 'United States', UZB: 'Uzbekistan', VEN: 'Venezuela' };
  const CODES = Object.fromEntries(Object.entries(NAMES).map(([c, n]) => [n.toLowerCase(), c]));
  Object.assign(CODES, { 'czech republic': 'CZE', 'united kingdom': 'GBR', 'korea': 'KOR', 'saudi arabia': 'KSA', gbn: 'GBR' });
  const ISO = { ES: 'ESP', US: 'USA', DE: 'GER', FR: 'FRA', IT: 'ITA', GB: 'GBR', UK: 'GBR', GBN: 'GBR' };
  const code = (s) => { const t = (s || '').trim(); if (/^[A-Z]{2,3}$/.test(t)) return ISO[t] || t; return CODES[t.toLowerCase()] || null; };
  const countryName = (c) => NAMES[c] || c || '';

  // ------------------------------------------------------------------------------------------------ wikitext basics
  const strip = (s) => (s || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '');
  // [[a|b]] → b, {{small|x}} → x, tags and quotes gone
  function plain(s) {
    let t = strip(s).replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '').replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+\s*([^\]]*)\]/g, '$1');
    for (let i = 0; i < 4; i++) t = t.replace(/\{\{\s*(?:small|nowrap|nobold|big|sc|abbr)\s*\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '');
    return t.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/\s+/g, ' ').trim();
  }
  // Every top-level {{template}} whose name matches, with its position. Braces are matched properly.
  function templates(text, re) {
    const out = []; let i = 0;
    while ((i = text.indexOf('{{', i)) >= 0) {
      const head = text.slice(i + 2, i + 80);
      if (!re.test(head)) { i += 2; continue; }
      let d = 0, j = i;
      for (; j < text.length - 1; j++) { const two = text[j] + text[j + 1]; if (two === '{{') { d++; j++; } else if (two === '}}') { d--; j++; if (!d) break; } }
      if (d) { i += 2; continue; }
      out.push({ at: i, body: text.slice(i + 2, j - 1) }); i = j + 1;
    }
    return out;
  }
  // "name|a=1|b|c=[[x|y]]" → { _: ['b'], a: '1', c: '[[x|y]]' }; | inside links and templates doesn't split
  function args(body) {
    const parts = []; let d = 0, cur = '';
    for (let i = 0; i < body.length; i++) {
      const two = body.slice(i, i + 2);
      if (two === '{{' || two === '[[') { d++; cur += two; i++; } else if (two === '}}' || two === ']]') { d--; cur += two; i++; } else if (body[i] === '|' && d === 0) { parts.push(cur); cur = ''; } else cur += body[i];
    }
    parts.push(cur);
    const out = { _: [], name: parts[0].trim() };
    for (const p of parts.slice(1)) { const m = p.match(/^\s*([\w][\w \-]*?)\s*=([\s\S]*)$/); if (m) out[m[1]] = m[2].trim(); else out._.push(p.trim()); }
    return out;
  }
  // Which headings (== a ==, === b ===) a position sits under.
  function headings(text) {
    const hs = []; const re = /^(={2,6})\s*(.*?)\s*\1\s*$/gm; let m;
    while ((m = re.exec(text))) hs.push({ at: m.index, lvl: m[1].length, t: plain(m[2]) });
    return (pos) => { const path = []; for (const h of hs) { if (h.at > pos) break; while (path.length && path[path.length - 1].lvl >= h.lvl) path.pop(); path.push(h); } return path.map((h) => h.t); };
  }

  // Dates: "1 – 10 January 2027", "27–30 December, 2026", "28 June – 11 July 2027", "2 January 2026", "9—10 April 2027"
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const mon = (s) => MON[(s || '').slice(0, 3).toLowerCase()];
  function dates(s, year) {
    const t = plain(s).replace(/[–—−-]/g, '-').replace(/,/g, ' ').replace(/\s+/g, ' ');
    let m = t.match(/(\d{1,2}) ?([A-Z][a-z]+)? ?(\d{4})? ?- ?(\d{1,2}) ([A-Z][a-z]+) ?(\d{4})?/);
    if (m && mon(m[5])) { const y2 = +(m[6] || year), m2 = mon(m[5]), m1 = mon(m[2]) || m2; const y1 = +(m[3] || (m1 > m2 ? y2 - 1 : y2)); return y2 ? { start: iso(y1, m1, m[1]), end: iso(y2, m2, m[4]) } : null; }
    m = t.match(/(\d{1,2}) ([A-Z][a-z]+) ?(\d{4})?/);
    if (m && mon(m[2]) && (m[3] || year)) { const x = iso(+(m[3] || year), mon(m[2]), m[1]); return { start: x, end: x }; }
    return null;
  }
  const infobox = (text) => { const t = templates(text, /^\s*(Infobox|TennisEventInfo|Davis Cup season)/i)[0]; return t ? args(t.body) : { _: [] }; };
  const surfaceOf = (s) => { const t = plain(s); const sf = /clay/i.test(t) ? 'Clay' : /grass/i.test(t) ? 'Grass' : /hard/i.test(t) ? 'Hard' : ''; return { surface: sf, inOut: /indoor|\(i\)/i.test(t) ? 'Indoor' : /outdoor/i.test(t) ? 'Outdoor' : sf ? 'Outdoor' : '' }; };

  // ------------------------------------------------------------------------------------------------ players and scores
  // "{{flagicon|ITA}} '''[[Jannik Sinner]]'''" → { name, country, bold }. Several in one cell (doubles) → several.
  function people(cell) {
    const c = strip(cell); const out = [];
    const re = /\{\{\s*flagicon\s*\|\s*([^{}|]*)[^{}]*\}\}((?:(?!\{\{\s*flagicon)[\s\S])*)/gi; let m;
    while ((m = re.exec(c))) { const name = plain(m[2]).replace(/\(\d+\)\s*$/, '').replace(/[/,]\s*$/, '').trim(); if (name) out.push({ name, country: code(m[1]) || '' }); }
    return out;
  }
  const linked = (s) => { const n = plain(s); return n ? { name: n, country: '' } : null; };
  const isBold = (s) => /'''/.test(s || '');
  // "6.055" is Wikipedia's way of writing 6 games with a tie-break lost to 5
  function setOf(v) {
    const t = plain(v).replace(/[^\d.]/g, ''); if (!t) return null;
    const [g, f] = t.split('.'); return { g: +g, tb: f ? +f.slice(0, 2) : null };
  }
  // "6–7(4–7), 6–4, [10–8]" → sets for each side
  function scoreText(s) {
    const t = strip(s).replace(/<sup>\s*\(?([\d–\-]+)\)?\s*<\/sup>/gi, '($1)').replace(/<[^>]+>/g, ' ').replace(/'{2,}/g, ''); const A = [], B = [];
    const re = /\[?(\d{1,2})\s*[–\-]\s*(\d{1,2})\]?(?:\s*\((\d+)(?:\s*[–\-]\s*(\d+))?\))?/g; let m;
    while ((m = re.exec(t))) { const a = +m[1], b = +m[2]; const lo = m[3] != null ? Math.min(+m[3], m[4] != null ? +m[4] : +m[3]) : null; A.push({ g: a, tb: lo != null && a < b ? lo : null }); B.push({ g: b, tb: lo != null && b < a ? lo : null }); }
    return [A, B];
  }
  const winnerBySets = (A, B) => { let a = 0, b = 0; A.forEach((s, i) => { if (!B[i]) return; if (s.g > B[i].g) a++; else if (B[i].g > s.g) b++; }); return a > b ? 0 : b > a ? 1 : null; };
  const team = (players, sets, won, seed) => ({ players: players.map((p) => ({ id: null, name: p.name, country: p.country || null })), seed: seed || null, entry: null, sets: sets || [], won: !!won });

  // {{TennisMatch3 |T1P1=.. |6 |4 |7 |T2P1=.. |3 |6 |5 |mtb=}} → one rubber
  function rubber(body, c1, c2) {
    const a = args(body); const who = (k) => ['P1', 'P2'].map((p) => linked(a[k + p])).filter(Boolean);
    const A = who('T1').map((p) => ({ ...p, country: c1 })), B = who('T2').map((p) => ({ ...p, country: c2 }));
    const n = a._.length >= 10 ? 5 : 3; const sa = [], sb = [];
    for (let i = 0; i < n; i++) { const x = setOf(a._[i]), y = setOf(a._[n + i]); if (x && y) { sa.push(x); sb.push(y); } }
    // the tie-break number is stored on the loser of the set; drop it elsewhere
    sa.forEach((s, i) => { if (s.g > sb[i].g) s.tb = null; else sb[i].tb = null; });
    const np = 'np' in a; const w = np || !sa.length ? null : winnerBySets(sa, sb);
    return { a: team(A, sa, w === 0), b: team(B, sb, w === 1), winner: w, doubles: A.length > 1 || B.length > 1, np, known: A.length > 0 && B.length > 0 };
  }

  // {{United Cup box 2 |team1= |team2= |date= |score1= |R1={{TennisMatch3 ...}} ...}} and the Davis Cup / BJK Cup boxes
  function ties(text, year, defaults = {}) {
    const under = headings(text);
    return templates(text, /^\s*(United Cup box|Davis Cup[\w ]* box|Davis Cup box|Davis box|Fed ?Cup ?box|BJK[\w ]* box|Billie Jean King Cup[\w ]* box|TennisTie|Hopman Cup box)/i).map((t) => {
      const a = args(t.body); const get = (...ks) => { for (const k of ks) if (a[k]) return a[k]; return ''; };
      const tm = (s) => { const tpl = (s.match(/\{\{\s*(?:davis|fed|flag\w*|davis-big|fed-big)\s*\|\s*([^{}|]*)/i) || [])[1]; return code(tpl || plain(s)); };
      const c1 = tm(get('team1')), c2 = tm(get('team2'));
      const s1 = plain(get('score1')), s2 = plain(get('score2')); const n1 = /^\d+$/.test(s1) ? +s1 : null, n2 = /^\d+$/.test(s2) ? +s2 : null;
      const dt = dates(get('date'), year); const path = under(t.at);
      const rubbers = Object.keys(a).filter((k) => /^R\d$/.test(k)).sort().map((k) => { const m = templates(a[k], /^\s*TennisMatch/i)[0]; return m ? rubber(m.body, c1, c2) : null; }).filter(Boolean);
      const played = rubbers.filter((r) => !r.np); const done = n1 != null && n2 != null && n1 !== n2 && (played.every((r) => r.winner != null) || n1 + n2 >= Math.max(2, rubbers.length));
      return { a: c1, b: c2, label: path[path.length - 1] || '', stage: path.find((p) => /^Group [A-Z]$/.test(p)) || [...path].reverse().find((p) => /final|round|play-?off/i.test(p) && !/ vs\.? /.test(p)) || defaults.stage || '',
        venue: plain(get('venue', 'stadium')), start: dt && dt.start, end: dt && dt.end, sa: n1, sb: n2, winner: done ? (n1 > n2 ? 0 : 1) : null, rubbers };
    });
  }

  // {{8TeamBracket ...}} (also written {{#invoke:bracket|8TeamBracket|...}}) → rounds of raw slots
  function brackets(text) {
    return templates(text, /^\s*(#invoke:\s*[\w ]*bracket\s*\|\s*)?\d+TeamBracket/i).map((t) => {
      const size = +(t.body.match(/(\d+)TeamBracket/i) || [])[1]; const a = args(t.body);
      const norm = {}; for (const k of Object.keys(a)) norm[k.replace(/^(RD\d+-(?:team|seed|score))0*(\d+)/, '$1$2')] = a[k];
      const nR = Math.round(Math.log2(size)); const rounds = [];
      const slot = (r, i) => { const raw = norm[`RD${r}-team${i}`] || ''; const sc = []; for (let s = 1; s <= 5; s++) { const v = norm[`RD${r}-score${i}-${s}`]; if (v !== undefined) sc.push(v); } return { raw, score: sc.length ? sc : null, total: norm[`RD${r}-score${i}`], seed: plain(norm[`RD${r}-seed${i}`] || '') }; };
      for (let r = 1; r <= nR; r++) { const n = size >> r; rounds.push({ name: norm['RD' + r] ? plain(norm['RD' + r]) : null, matches: Array.from({ length: n }, (_, i) => ({ a: slot(r, 2 * i + 1), b: slot(r, 2 * i + 2), loc: plain(norm[`RD${r}T${i + 1}-loc`] || '') })) }); }
      const third = { a: norm['3rd-team1'], b: norm['3rd-team2'] };
      return { at: t.at, size, rounds, third: third.a || third.b ? { a: { raw: third.a || '', score: [1, 2, 3].map((s) => norm[`3rd-score1-${s}`]).filter((v) => v !== undefined) }, b: { raw: third.b || '', score: [1, 2, 3].map((s) => norm[`3rd-score2-${s}`]).filter((v) => v !== undefined) } } : null };
    });
  }
  // A bracket of players (Six Kings Slam) in the app's draw shape
  const ROUND_NAMES = { 1: 'Final', 2: 'Semi-Finals', 4: 'Quarter-Finals', 8: 'Round of 16' };
  function playerMatch(m) {
    const A = people(m.a.raw), B = people(m.b.raw); const sa = [], sb = [];
    (m.a.score || []).forEach((v, i) => { const x = setOf(String(v).replace(/<sup>.*?<\/sup>/g, '')), y = setOf(String((m.b.score || [])[i] || '').replace(/<sup>.*?<\/sup>/g, '')); if (!x || !y) return; const tb = (String(v) + (m.b.score || [])[i]).match(/<sup>\(?(\d+)/); if (tb && x.g < y.g) x.tb = +tb[1]; else if (tb) y.tb = +tb[1]; sa.push(x); sb.push(y); });
    const won = isBold(m.a.raw) && !isBold(m.b.raw) ? 0 : isBold(m.b.raw) && !isBold(m.a.raw) ? 1 : null;
    const w = sa.length ? (won != null ? won : winnerBySets(sa, sb)) : null; // bold with no score isn't a result
    return { a: team(A, sa, w === 0), b: team(B, sb, w === 1), winner: w, id: null };
  }
  function playerDraw(b) {
    const rounds = b.rounds.map((r) => ({ name: ROUND_NAMES[r.matches.length] || r.name || `Round of ${r.matches.length * 2}`, matches: r.matches.map(playerMatch) }));
    // a bye: nobody in the first round, but someone already placed in the next
    if (rounds.length > 1) rounds[0].matches.forEach((m, i) => { if (m.a.players.length || m.b.players.length) return; const nx = rounds[1].matches[i >> 1]; const p = nx && nx[i % 2 ? 'b' : 'a']; if (p && p.players.length) { m.a = { ...p, sets: [], won: true }; m.b = team([{ name: 'Bye' }]); m.winner = 0; } });
    return { rounds };
  }

  // Wikitables → [{ head: [...], rows: [[cell, ...]] }]; cells keep their wikitext
  function tables(text) {
    const out = []; const re = /\{\|[\s\S]*?\n\|\}/g; let m;
    while ((m = re.exec(text))) {
      const inner = m[0].lastIndexOf('{|') > 0 ? m[0].slice(m[0].lastIndexOf('{|')) : m[0]; // the innermost of nested tables
      const rows = strip(inner).split(/\n\|-[^\n]*/).map((chunk) => {
        const cells = []; let head = false;
        for (const line of chunk.split('\n')) {
          if (/^\{\||^\|\}|^\|\+/.test(line)) continue;
          if (/^[|!]/.test(line)) {
            if (line[0] === '!') head = true;
            for (const raw of splitCells(line.replace(/^\|\||^[|!]/, ''))) cells.push(raw);
          } else if (cells.length) cells[cells.length - 1] += '\n' + line;
        }
        return { head, cells };
      }).filter((r) => r.cells.length);
      const hi = rows.findIndex((r) => r.head); out.push({ at: m.index, head: hi >= 0 ? rows[hi].cells.map(plain) : [], rows: rows.filter((r, i) => i !== hi).map((r) => r.cells) });
    }
    return out;
  }
  function splitCells(line) {
    const out = []; let d = 0, cur = '';
    for (let i = 0; i < line.length; i++) { const two = line.slice(i, i + 2); if (two === '{{' || two === '[[') { d++; cur += two; i++; } else if (two === '}}' || two === ']]') { d--; cur += two; i++; } else if (!d && (two === '||' || two === '!!')) { out.push(cur); cur = ''; i++; } else cur += line[i]; }
    out.push(cur);
    // drop leading cell attributes: "align=center | text", "style=... | text"
    return out.map((c) => { let depth = 0; for (let i = 0; i < c.length; i++) { const two = c.slice(i, i + 2); if (two === '{{' || two === '[[') { depth++; i++; } else if (two === '}}' || two === ']]') { depth--; i++; } else if (c[i] === '|' && !depth) return /=/.test(c.slice(0, i)) ? c.slice(i + 1).trim() : c.trim(); } return c.trim(); });
  }

  // Home team / Score / Away team tables (Davis Cup and BJK Cup qualifiers)
  const teamIn = (s) => { const m = (s || '').match(/\{\{\s*(?:davis|fed|bjk|flag\w*)(?:-\w+)?\s*\|\s*(?:us\*eft\|suff=[^|]*\|)?([^{}|]*)/i); return m ? code(m[1]) : null; };
  function homeAway(text, dt) {
    const out = [];
    for (const t of tables(text)) {
      const hi = t.head.findIndex((h) => /home team/i.test(h)); if (hi < 0) continue;
      const si = t.head.findIndex((h) => /surface/i.test(h)), li = t.head.findIndex((h) => /location/i.test(h)), vi = t.head.findIndex((h) => /venue/i.test(h));
      for (const r of t.rows) {
        const a = teamIn(r[hi]), b = teamIn(r[hi + 2]); if (!a || !b) continue;
        const sc = plain(r[hi + 1]).match(/(\d)\s*[–\-]\s*(\d)/); const sa = sc ? +sc[1] : null, sb = sc ? +sc[2] : null;
        out.push({ a, b, home: 0, venue: [plain(r[vi]), plain(r[li])].filter(Boolean).join(', '), ...surfaceOf(r[si] || ''), start: dt && dt.start, end: dt && dt.end, sa, sb, winner: sc && sa !== sb && Math.max(sa, sb) >= 3 ? (sa > sb ? 0 : 1) : null, rubbers: [], stage: '' });
      }
    }
    return out;
  }
  // The section of a page under one heading
  function section(text, re) { const m = text.match(re); if (!m) return ''; const lvl = m[1].length; const from = m.index + m[0].length; const rest = text.slice(from); const end = rest.search(new RegExp(`^={2,${lvl}}[^=]`, 'm')); return end < 0 ? rest : rest.slice(0, end); }
  // One meeting can be both in a full box and in a table: keep the one with more detail
  function dedupe(list) {
    const by = new Map();
    for (const t of list) { const k = [t.a, t.b].sort().join('|') + '|' + (t.start || '').slice(0, 7); const o = by.get(k); if (!t.a || !t.b) { by.set(k + by.size, t); continue; } if (!o || t.rubbers.length > o.rubbers.length) by.set(k, o ? { ...o, ...t, home: o.home, surface: t.surface || o.surface, inOut: t.inOut || o.inOut } : t); }
    return [...by.values()];
  }

  // Squads: a table row or small table per nation, players in {{sortname|First|Last}}
  function squads(text) {
    const out = [];
    const names = (s) => { const r = []; const re = /\{\{\s*sort(name)?\s*\|\s*([^{}|]*)\|\s*([^{}|]*)[^{}]*\}\}/gi; let m; while ((m = re.exec(s))) { const n = (m[1] ? `${m[2].trim()} ${m[3].trim()}` : m[3].trim()).trim(); if (/[a-z]{2}/i.test(n) && !/^[–—\d]/.test(m[3].trim())) r.push(n); } return r; };
    for (const t of tables(text)) {
      if (t.head.some((h) => /withdr|ass\./i.test(h))) continue;
      const one = teamIn(t.rows.length ? (text.slice(t.at, t.at + 260).split('\n').find((l) => /colspan/.test(l)) || '') : '');
      if (one) { const ps = names(t.rows.map((r) => r.join('\n')).join('\n')); if (ps.length && !out.some((x) => x.country === one)) out.push({ country: one, players: ps }); continue; }
      for (const r of t.rows) { const line = r.join('\n'); const c = teamIn(line); const ps = names(line); if (c && ps.length > 1 && !out.some((x) => x.country === c)) out.push({ country: c, players: ps }); }
    }
    return out;
  }

  // Group tables worked out from the ties themselves
  function standings(list) {
    const groups = {};
    for (const t of list) {
      const g = (t.stage.match(/^Group [A-Z]$/) || [])[0]; if (!g || !t.a || !t.b) continue; const G = (groups[g] ||= new Map());
      const get = (c) => { if (!G.has(c)) G.set(c, { country: c, w: 0, l: 0, mw: 0, ml: 0, sw: 0, sl: 0 }); return G.get(c); };
      const A = get(t.a), B = get(t.b);
      if (t.winner != null) { const [w, l] = t.winner === 0 ? [A, B] : [B, A]; w.w++; l.l++; }
      if (t.sa != null) { A.mw += t.sa; A.ml += t.sb; B.mw += t.sb; B.ml += t.sa; }
      for (const r of t.rubbers) if (r.winner != null) r.a.sets.forEach((s, i) => { const o = r.b.sets[i]; if (!o) return; if (s.g > o.g) { A.sw++; B.sl++; } else { B.sw++; A.sl++; } });
    }
    return Object.keys(groups).sort().map((g) => ({ name: g, rows: [...groups[g].values()].sort((x, y) => y.w - x.w || (y.mw - y.ml) - (x.mw - x.ml) || (y.sw - y.sl) - (x.sw - x.sl)) }));
  }
  // Knockout bracket of nations, for the overview
  function nationBracket(b) {
    return b.rounds.map((r) => ({ name: r.name || ROUND_NAMES[r.matches.length], matches: r.matches.map((m) => { const s = (x) => ({ c: teamIn(x.raw), t: teamIn(x.raw) ? '' : plain(x.raw), n: /^\d+$/.test(plain(x.total || '')) ? +plain(x.total) : null, seed: x.seed || '' }); const A = s(m.a), B = s(m.b); return { a: A, b: B, loc: m.loc, winner: A.n != null && B.n != null && A.n !== B.n ? (A.n > B.n ? 0 : 1) : null }; }) }));
  }

  // ------------------------------------------------------------------------------------------------ building events
  const finish = (ev) => { const ds = (ev.ties || []).flatMap((t) => [t.start, t.end]).filter(Boolean).sort(); if (!ev.start && ds.length) { ev.start = ds[0]; ev.end = ds[ds.length - 1]; } return ev; };
  const champOf = (box) => teamIn(box.champ || '') || code(plain(box.champ || '').replace(/\(.*$/, '').trim());
  const build = {
    uc(P, y) {
      const text = P(`${y} United Cup`); if (!text) return []; const box = infobox(text); const dt = dates(box.date, y); const list = ties(text, y);
      const br = brackets(text)[0];
      return [finish({ id: `X-uc-${y}`, series: 'uc', year: y, match: { atp: '9900', wta: '2084' }, type: 'UC', tours: ['atp', 'wta'], name: 'United Cup', city: 'Perth-Sydney', flag: 'AUS', location: 'Perth and Sydney, Australia', ...dt, ...surfaceOf(box.surface), format: '18 mixed teams. Each tie is a men’s singles, a women’s singles and a mixed doubles.',
        ties: list.filter((t) => t.a && t.b), groups: standings(list), bracket: br ? nationBracket(br) : null, squads: squads(section(text, /^(==)\s*Entries\s*==\s*$/m)), champion: list.length && champOf(box) ? { country: champOf(box) } : null, page: `${y} United Cup` })];
    },
    dc(P, y) {
      const main = P(`${y} Davis Cup`); if (!main) return []; const out = [];
      const q = (n, word, re, page) => {
        const sec = section(main, re); const own = P(page); const dt = dates((sec.match(/''Date:?([^\n]*)/) || [])[1] || (own && infobox(own).date) || '', y); if (!dt && !sec) return;
        const t0 = homeAway(sec, dt), t1 = own ? ties(own, y).map((t) => ({ ...t, start: t.start || (dt && dt.start), end: t.end || (dt && dt.end) })) : []; const list = dedupe([...t0, ...t1.filter((t) => t.a && t.b), ...(own ? homeAway(own, dt) : [])]);
        if (!list.length && !dt) return;
        out.push(finish({ id: `X-dc-q${n}-${y}`, series: 'dc', year: y, type: 'DCR', tours: ['atp'], name: `Davis Cup Qualifiers, ${word} round`, city: 'Davis Cup', flag: null, location: 'Home and away', ...dt, surface: '', inOut: '', format: 'Best of five: four singles and a doubles, home and away over two days.', ties: list, groups: [], squads: own ? squads(own) : [], page: own ? page : `${y} Davis Cup` }));
      };
      q(1, 'first', /^(={3,4})\s*First round\s*={3,4}\s*$/m, `${y} Davis Cup Qualifiers first round`);
      q(2, 'second', /^(={3,4})\s*Second round\s*={3,4}\s*$/m, `${y} Davis Cup Qualifiers second round`);
      const fin = P(`${y} Davis Cup Finals`); const box = fin ? infobox(fin) : {}; const sec = section(main, /^(==)\s*Finals\s*==\s*$/m);
      const dt = fin ? dates(box.date, y) : dates((sec.match(/''Date:?([^\n]*)/) || [])[1] || '', y);
      if (fin || sec) {
        const list = fin ? ties(fin, y) : []; const br = fin ? brackets(fin)[0] : null; const place = plain(box.location || (sec.match(/''Venue:?([^\n]*)/) || [])[1] || '').replace(/^TBD,?\s*/, '').replace(/\.$/, '');
        out.push(finish({ id: `X-dcf-${y}`, series: 'dcf', year: y, type: 'DCR', tours: ['atp'], name: 'Davis Cup Finals', city: place.split(',').slice(-2)[0].trim() || 'Davis Cup Finals', flag: code(place.split(',').pop()), location: place, start: null, end: null, ...dt, when: dt ? null : plain((sec.match(/''Date:?([^\n]*)/) || [])[1] || ''), ...surfaceOf(box.surface), format: 'Eight nations, knockout. Two singles and a doubles per tie.', ties: list, groups: [], bracket: br ? nationBracket(br) : null, squads: fin ? squads(section(fin, /^(==)\s*Team nominations\s*==\s*$/m)) : [], champion: champOf(box) ? { country: champOf(box) } : null, page: fin ? `${y} Davis Cup Finals` : `${y} Davis Cup` }));
      }
      return out;
    },
    bjk(P, y) {
      const main = P(`${y} Billie Jean King Cup`); if (!main) return []; const out = [];
      const qs = section(main, /^(={2,4})\s*Qualif[\w ]*round\s*={2,4}\s*$/im); const own = P(`${y} Billie Jean King Cup qualifying round`);
      const qd = dates((qs.match(/''Date:?([^\n]*)/) || [])[1] || (own && infobox(own).date) || '', y);
      const list = dedupe([...homeAway(qs, qd), ...(own ? [...ties(own, y).filter((t) => t.a && t.b), ...homeAway(own, qd)] : [])]);
      if (qd || list.length) out.push(finish({ id: `X-bjk-q-${y}`, series: 'bjkq', year: y, type: 'BJK', tours: ['wta'], name: 'Billie Jean King Cup Qualifiers', city: 'Billie Jean King Cup', flag: null, location: 'Home and away', ...qd, surface: '', inOut: '', format: 'Seven winners go to the Finals.', ties: list, groups: [], squads: own ? squads(own) : [], page: own ? `${y} Billie Jean King Cup qualifying round` : `${y} Billie Jean King Cup` }));
      const fin = P(`${y} Billie Jean King Cup finals`); const fs = section(main, /^(={2,4})\s*Billie Jean King Cup finals\s*={2,4}\s*$/im); const box = fin ? infobox(fin) : {};
      if (fin || fs) {
        const raw = plain((fs.match(/''Date:?([^\n]*)/) || [])[1] || ''); const fd = (fin && dates(box.date, y)) || (/week of/i.test(raw) && dates(raw, y) ? { start: dates(raw, y).start, end: iso(+dates(raw, y).start.slice(0, 4), +dates(raw, y).start.slice(5, 7), Math.min(28, +dates(raw, y).start.slice(8) + 6)) } : dates(raw, y));
        const place = plain(box.location || (fs.match(/''Venue:?([^\n]*)/) || [])[1] || '').replace(/^TBD,?\s*/, '').replace(/\.$/, ''); const fl = fin ? ties(fin, y) : []; const br = fin ? brackets(fin)[0] : null;
        out.push(finish({ id: `X-bjkf-${y}`, series: 'bjkf', year: y, type: 'BJK', tours: ['wta'], name: 'Billie Jean King Cup Finals', city: place.split(',')[place.split(',').length > 2 ? 1 : 0].trim() || 'BJK Cup Finals', flag: code(place.split(',').pop()), location: place, ...fd, when: /week of/i.test(raw) ? raw : null, ...surfaceOf(box.surface || (fs.match(/''Surface:?([^\n]*)/) || [])[1]), format: 'Eight nations, knockout. Two singles and a doubles per tie.', ties: fl, groups: [], bracket: br ? nationBracket(br) : null, squads: fin ? squads(fin) : [], champion: champOf(box) ? { country: champOf(box) } : null, page: fin ? `${y} Billie Jean King Cup finals` : `${y} Billie Jean King Cup` }));
      }
      return out;
    },
    laver(P, y) {
      const text = P(`${y} Laver Cup`); if (!text) return []; const box = infobox(text); const dt = dates(box.date, y); const matches = []; let day = null, date = null, pts = null;
      const t = tables(text).find((x) => x.head.some((h) => /Team Europe/.test(h)) && x.head.some((h) => /Score/i.test(h)));
      for (const r of (t && t.rows) || []) {
        const w = r.findIndex((c) => people(c).length); if (w < 0 || !people(r[w + 1]).length) continue;
        r.slice(0, w).forEach((c) => { const d = dates(c, y); if (d) { date = d.start; day = (day || 0) + 1; } });
        const [sa, sb] = scoreText(r[w + 2] || ''); const aw = isBold(r[w]), bw = isBold(r[w + 1]); const win = sa.length ? (aw && !bw ? 0 : bw && !aw ? 1 : winnerBySets(sa, sb)) : null;
        if (!sa.length && dt && dt.end < new Date().toISOString().slice(0, 10)) continue; // not needed: the Cup was already won
        const p = plain(r[w + 3] || '').match(/(\d+)\s*[–\-]\s*(\d+)/); if (p) pts = [+p[1], +p[2]];
        matches.push({ a: team(people(r[w]), sa, win === 0), b: team(people(r[w + 1]), sb, win === 1), winner: win, round: `Day ${day || 1}`, date, points: p ? `${p[1]}–${p[2]}` : '' });
      }
      const side = (nm) => { const tb = tables(section(text, /^(==)\s*(?:Participants|Teams)\s*==\s*$/m)).find((x) => x.head.concat(x.rows[0] || []).join(' ').includes(nm)); return tb ? tb.rows.map((r) => r[0]).filter((c) => !/captain|<s>/i.test(c || '')).flatMap(people).map((p) => p) : []; };
      const eu = side('Team Europe'), wo = side('Team World'); const place = plain(box.location || '');
      return [{ id: `X-laver-${y}`, series: 'laver', year: y, match: { atp: '9210' }, type: 'LVR', tours: ['atp'], name: 'Laver Cup', city: place.split(',')[0] || 'Laver Cup', flag: code(place.split(',').pop()), location: place, ...dt, ...surfaceOf(box.surface), format: 'Europe v the World. Wins count 1 point on day one, 2 on day two, 3 on day three. First to 13.', matches, points: pts ? { a: 'Team Europe', b: 'Team World', sa: pts[0], sb: pts[1] } : null, squads: [eu.length && { label: 'Team Europe', people: eu }, wo.length && { label: 'Team World', people: wo }].filter(Boolean), champion: pts && Math.max(...pts) >= 13 ? { label: pts[0] > pts[1] ? 'Team Europe' : 'Team World', score: `${Math.max(...pts)}–${Math.min(...pts)}` } : null, page: `${y} Laver Cup` }];
    },
    sks(P, y) {
      const text = P(`${y} Six Kings Slam`); if (!text) return []; const box = infobox(text); const k = KNOWN['sks:' + y] || {}; const b = brackets(text)[0]; const draw = b ? playerDraw(b) : null;
      if (draw && b.third) { const m = playerMatch(b.third); if (m.a.players.length && m.b.players.length) draw.third = m; }
      const f = draw && draw.rounds[draw.rounds.length - 1].matches[0]; const w = f && f.winner != null ? (f.winner === 0 ? f.a : f.b).players[0] : null;
      if (draw) draw.rounds.forEach((r, i) => { const d = (k.roundDates || [])[i]; r.matches.forEach((m) => { m.date = d || null; }); });
      return [{ id: `X-sks-${y}`, series: 'sks', year: y, type: 'EXH', tours: ['atp'], name: 'Six Kings Slam', city: 'Riyadh', flag: 'KSA', location: 'Riyadh, Saudi Arabia', ...(dates(box.date, y) || {}), ...(k.start ? { start: k.start, end: k.end } : {}), ...surfaceOf(box.surface), prize: '$13,500,000', format: 'Six players, knockout, two of them straight into the semi-finals. No ranking points.', draw, times: k.times || null, watch: k.watch || null, champion: w ? { name: w.name, country: w.country } : null, page: `${y} Six Kings Slam` }];
    },
    wtl(P, y) {
      const text = P(`${y} World Tennis League`); if (!text) return []; const box = infobox(text); const dt = dates(box.date, y); const teamTies = []; let date = null; const matches = [];
      for (const t of tables(text)) {
        if (t.head.some((h) => /winning team/i.test(h))) for (const r of t.rows) { const d = r.map((c) => dates(c, y)).find(Boolean); if (d) date = d.start; const c = r.filter((x) => !dates(x, y)).map(plain); const s = (c[1] || '').match(/(\d+)\s*[–\-]\s*(\d+)/); if (s) teamTies.push({ ta: c[0], tb: c[2], sa: +s[1], sb: +s[2], winner: 0, start: date, end: date, rubbers: [], stage: 'Round robin' }); }
        else if (t.rows.some((r) => r.length >= 3 && people(r[1]).length && people(r[2]).length)) for (const r of t.rows) { if (!people(r[1] || '').length) continue; const [sa, sb] = scoreText(r[3] || ''); const win = isBold(r[1]) ? 0 : isBold(r[2]) ? 1 : null; matches.push({ a: team(people(r[1]), sa, win === 0), b: team(people(r[2]), sb, win === 1), winner: win, round: plain(r[0]), date: dt && dt.end }); }
      }
      const cap = text.match(/\|\+\s*[^\n:]*:\s*(\w+) def\. (\w+) (\d+)[–\-](\d+)/); if (cap) teamTies.push({ ta: cap[1], tb: cap[2], sa: +cap[3], sb: +cap[4], winner: 0, start: dt && dt.end, end: dt && dt.end, rubbers: matches.map((m) => ({ ...m, doubles: m.a.players.length > 1 })), stage: 'Final' });
      const place = plain(box.location || '');
      return [{ id: `X-wtl-${y}`, series: 'wtl', year: y, type: 'EXH', tours: ['atp', 'wta'], name: 'World Tennis League', city: place.split(',')[0] || 'World Tennis League', flag: code(place.split(',').pop()), location: place, ...dt, ...surfaceOf(box.surface), format: 'Four mixed teams. Every game counts towards the team score.', ties: teamTies, groups: [], squads: [], champion: cap ? { label: cap[1], score: `${cap[3]}–${cap[4]}` } : null, page: `${y} World Tennis League` }];
    },
  };

  function uts(P, ys) {
    const text = P('Ultimate Tennis Showdown'); if (!text) return []; const men = section(text, /^(===)\s*Men\s*===\s*$/m) || text; const rows = [];
    const t = tables(men).find((x) => x.head.some((h) => /Edition/i.test(h))); if (!t) return [];
    for (const r of t.rows) {
      const n = +(plain(r[0]).match(/UTS (\d+)/) || [])[1]; const year = +plain(r[1]); if (!n || !year) continue; const k = KNOWN['uts:' + n] || {};
      const one = (c) => { const p = people((c || '').replace(/<br\s*\/?>[\s\S]*$/i, '').replace(/<small>.*?<\/small>/g, ''))[0]; return p ? [p.name, p.country] : null; };
      const champ = one(r[3]) || k.champion || null; if (!champ && /postponed/i.test(r.join(' '))) continue;
      rows.push({ n, year, city: plain(r[2]), champion: champ && [champ], runnerUp: (one(r[4]) || k.runnerUp) && [one(r[4]) || k.runnerUp], score: champ ? (one(r[3]) ? plain(r[5]) : k.score) || '' : '' });
    }
    const history = rows.filter((r) => r.champion).slice().reverse().map((r) => ({ year: r.year, label: `UTS ${r.n} ${r.city}`, champion: r.champion, runnerUp: r.runnerUp, score: r.score }));
    const FL = { Gothenburg: 'SWE', 'Nîmes': 'FRA', 'Rio de Janeiro': 'BRA', London: 'GBR', 'Hong Kong': 'HKG', Guadalajara: 'MEX', Oslo: 'NOR', Frankfurt: 'GER', 'New York': 'USA', 'Los Angeles': 'USA', Seoul: 'KOR', Antwerp: 'BEL', Biot: 'FRA', Monaco: 'MON', Shanghai: 'CHN' };
    const base = { series: 'uts', type: 'UTS', tours: ['atp'], surface: 'Hard', format: 'Four timed 8-minute quarters instead of sets, with bonus cards and a shot clock. No ranking points.', page: 'Ultimate Tennis Showdown', site: 'https://www.uts.live/' };
    const out = rows.filter((r) => ys.includes(r.year)).map((r) => { const k = KNOWN['uts:' + r.n] || {}; return { ...base, id: `X-uts-${r.n}`, year: r.year, name: `UTS ${r.city}`, city: r.city, flag: FL[r.city] || null, location: r.city, start: k.start || null, end: k.end || null, inOut: k.inOut || '', note: k.note || null, champion: r.champion ? { name: r.champion[0][0], country: r.champion[0][1], score: r.score, beat: r.runnerUp && r.runnerUp[0][0] } : null, history }; });
    for (const y of ys) if (!out.some((e) => e.year === y)) out.push({ ...base, id: `X-uts-y${y}`, year: y, name: 'UTS Tour', city: 'UTS Tour', flag: null, location: 'Several cities', start: null, end: null, inOut: '', when: `${y} dates to be announced`, history });
    return out;
  }
  function kooyong(P, ys) {
    const text = P('Kooyong Classic'); const hist = [];
    for (const [re, label] of [[/^(={2,4})\s*Men's singles\s*={2,4}\s*$/m, 'Men'], [/^(={2,4})\s*Women's singles\s*={2,4}\s*$/m, 'Women']]) for (const t of tables(section(text || '', re)).slice(0, 1)) for (const r of t.rows) { const y = +plain(r[0]).slice(0, 4); if (!(y >= 2023)) continue; const a = people(r[1])[0] || linked(r[1]), b = people(r[2] || '')[0] || linked(r[2]); if (a && !/not held/i.test(a.name)) hist.push({ year: y, label, champion: [[a.name, a.country]], runnerUp: b ? [[b.name, b.country]] : null, score: plain(r[3] || '') }); }
    return ys.map((y) => { const k = KNOWN['kooyong:' + y]; if (!k) return null; return { id: `X-kooyong-${y}`, series: 'kooyong', year: y, type: 'EXH', tours: ['atp', 'wta'], name: 'Kooyong Classic', city: 'Melbourne', flag: 'AUS', location: 'Kooyong Lawn Tennis Club, Melbourne', start: k.start, end: k.end, surface: 'Hard', inOut: 'Outdoor', format: 'Australian Open warm-up matches. No ranking points.', field: k.field, note: k.note, history: hist.sort((a, b) => b.year - a.year), page: 'Kooyong Classic', site: 'https://www.kooyongclassic.com.au/' }; }).filter(Boolean);
  }
  const manual = (e) => ({ groups: [], ...e, draw: e.bracket ? { rounds: e.bracket.map((r) => ({ name: r.name, matches: r.matches.map((m) => ({ a: team(m.a.map(([name, country]) => ({ name, country })), m.sa.map((g) => ({ g, tb: null })), m.winner === 0), b: team(m.b.map(([name, country]) => ({ name, country })), m.sb.map((g) => ({ g, tb: null })), m.winner === 1), winner: m.winner, date: m.date || null, id: null })) })) } : null, bracket: null });

  // pages: { title: wikitext }. Returns every event, plus last year's winners by series.
  function buildAll(pages, now = new Date()) {
    const ys = seasons(now); const P = (t) => pages[t] || ''; const events = []; const holders = {};
    const safe = (fn) => { try { return fn() || []; } catch (e) { if (typeof console !== 'undefined') console.warn('events:', e.message); return []; } }; // one odd page never hides the rest
    for (const s of SERIES) {
      for (const y of ys) events.push(...safe(() => build[s.key](P, y)));
      for (const y of [ys[0] - 1, ...ys]) for (const e of safe(() => build[s.key](P, y))) if (e.champion) (holders[e.series] ||= {})[y] = e.champion;
    }
    events.push(...safe(() => uts(P, ys)), ...safe(() => kooyong(P, ys)), ...EXTRA.map(manual));
    for (const e of events) { const h = e.series && holders[e.series] && holders[e.series][e.year - 1]; if (h) e.holder = { ...h, year: e.year - 1 }; if (e.page && !e.source) e.source = 'Wikipedia'; }
    return events.filter((e) => e.start || e.when).sort((a, b) => ((a.start || '9999') > (b.start || '9999')) - ((a.start || '9999') < (b.start || '9999')));
  }

  const API = 'https://en.wikipedia.org/w/api.php';
  // One request for all the pages (Wikipedia allows 50 titles at a time and any site may read it).
  async function fetchPages(list, fetchImpl, headers) {
    const u = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&origin=*&titles=${encodeURIComponent(list.join('|'))}`;
    const r = await (fetchImpl || fetch)(u, headers ? { headers } : { credentials: 'omit' }); if (!r.ok) throw new Error('Wikipedia ' + r.status);
    const j = await r.json(); const pages = {};
    for (const p of (j.query && j.query.pages) || []) if (!p.missing && p.revisions) pages[p.title] = p.revisions[0].slots.main.content;
    for (const m of [...((j.query && j.query.normalized) || []), ...((j.query && j.query.redirects) || [])]) if (pages[m.to] && !pages[m.from]) pages[m.from] = pages[m.to];
    return pages;
  }

  const out = { titles, buildAll, fetchPages, countryName, code, _: { ties, brackets, tables, squads, dates, plain, people, scoreText, section, templates, args } };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.BaselineEvents = out;
})(typeof window !== 'undefined' ? window : globalThis);
