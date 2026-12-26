// One-off: downloads past seasons so the model has history to learn from.  node cloud/backfill.mjs 2024-01-01 out.json
import { writeFileSync } from 'node:fs';
import { fetchBoards } from './espn.mjs';
const [from, out] = process.argv.slice(2);
const dates = []; for (let t = Date.parse(from); t < Date.now(); t += 4 * 864e5) dates.push(new Date(t).toISOString().slice(0, 10));
const res = {};
await Promise.all(['atp', 'wta'].map(async (tour) => { res[tour] = await fetchBoards(dates, tour, 5); console.log(tour, res[tour].events.length, 'events', res[tour].matches.length, 'matches'); }));
writeFileSync(out, JSON.stringify(res));
