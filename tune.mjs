// How the fault limits fit Rowan's own swings. It only reports: limits are changed by hand in coach.mjs and GAUGE, after looking at the replays.
// They stay based on tour players. A habit of his is never a reason to loosen one; tracker wobble is.
// node tune.mjs swings.json   (an export of the database collection `swings`: a list of records, or {docs:[{id,data}]})
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GAUGE, judge } from './swing-plan.mjs';

export const ENOUGH = 10;
const mid = a => { a = a.slice().sort((x, y) => x - y); const i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
export function report(swings) {
  const S = swings.filter(r => r.col !== 'pros' && r.tracked && r.an).sort((a, b) => a.at - b.at), out = [];
  for (const view of ['face', 'dtl']) for (const club of ['driver', 'iron', 'wedge', 'chip']) {
    const R = S.filter(r => r.an.view === view && r.club === club); if (!R.length) continue;
    const rows = Object.keys(GAUGE).map(k => {
      const J = R.map(r => judge(r, k)).filter(Boolean); if (!J.length) return null;
      const v = J.map(j => j.v), step = v.slice(1).map((x, i) => Math.abs(x - v[i])), wobble = step.length ? mid(step) / 0.954 : null; // swing to swing change, as a standard deviation
      const bad = J.filter(j => !j.clean).length, flips = J.slice(1).filter((j, i) => j.clean !== J[i].clean).length, gap = mid(J.map(j => j.gap));
      const note = J.length < R.length / 2 ? 'often not seen' : J.length < ENOUGH ? 'too few swings' : wobble > 0 && Math.abs(gap) < wobble && flips >= 3 ? 'flickers at the limit: check the replays' : bad === J.length ? 'every swing: real habit or misread, check the replays' : '';
      return { k, seen: J.length, of: R.length, mid: mid(v), wobble, gap, bad, flips, note };
    }).filter(Boolean);
    out.push({ view, club, n: R.length, enough: R.length >= ENOUGH, rows });
  }
  return { swings: swings.length, untracked: swings.filter(r => !r.tracked).length, groups: out };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const j = JSON.parse(readFileSync(process.argv[2], 'utf8')), L = Array.isArray(j) ? j : j.docs || [], r = report(L.map(d => d.data ? { ...d.data, id: d.id } : d)), f = v => v == null ? '-' : String(Math.round(v * 100) / 100);
  console.log(`${r.swings} swings, ${r.untracked} not tracked`);
  for (const g of r.groups) { console.log(`\n${g.view} ${g.club}: ${g.n} swings${g.enough ? '' : `, wants ${ENOUGH}`}`); console.table(g.rows.map(x => ({ fault: x.k, seen: x.seen + '/' + x.of, middle: f(x.mid), wobble: f(x.wobble), pastLimit: f(x.gap), flagged: x.bad, flips: x.flips, note: x.note }))); }
}
