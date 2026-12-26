// The quick job between the 3-hourly ones: re-reads team events and exhibitions while one is on.
//   node cloud/build-events.mjs <folder>     updates <folder>/extra.json and <folder>/alerts.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { alertList, nearNow } from './alerts.mjs';
const EV = createRequire(import.meta.url)('./events.cjs'); const DIR = process.argv[2] || 'model'; const now = new Date();
const old = JSON.parse(readFileSync(`${DIR}/extra.json`, 'utf8'));
if (!nearNow(old.events, now) && existsSync(`${DIR}/alerts.json`)) { console.log('no team event or exhibition on: nothing to do'); process.exit(0); }
const pages = await EV.fetchPages(EV.titles(now), null, { 'user-agent': 'BaselineTennisApp/2.0 (personal tennis scores app)' });
const events = EV.buildAll(pages, now); if (events.length < old.events.length / 2) throw new Error(`only ${events.length} events read, keeping the last list`);
let data = null; try { const r = await fetch('https://raw.githubusercontent.com/jdonnelly84/baseline/data/data.json'); if (r.ok) data = await r.json(); } catch (e) { console.log('no order of play:', e.message); }
const was = existsSync(`${DIR}/alerts.json`) ? JSON.parse(readFileSync(`${DIR}/alerts.json`, 'utf8')) : { matches: [] }; const list = alertList(events, data, now);
if (JSON.stringify(events) === JSON.stringify(old.events) && JSON.stringify(list.matches) === JSON.stringify(was.matches)) { console.log('no changes'); process.exit(0); }
writeFileSync(`${DIR}/extra.json`, JSON.stringify({ v: 1, at: now.toISOString(), events })); writeFileSync(`${DIR}/alerts.json`, JSON.stringify(list));
console.log(`updated: ${events.length} events, ${list.matches.length} matches for alerts`);
