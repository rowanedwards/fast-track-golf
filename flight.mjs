// Ball flight from photos of the sim screen, and whether fixing a swing problem changed it.
// Pure logic, no DOM. A shot here is { at, club, carry, off, dir, bs, cs, smash, ... } in metres and km/h.

const num = v => v == null || v === '' || !Number.isFinite(+v) ? null : +v;
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, mid = a => { a = a.slice().sort((x, y) => x - y); const i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
const DIST = { m: 1, yd: 0.9144 }, SPEED = { 'km/h': 1, mph: 1.609344, 'm/s': 3.6 };

// The same club is written many ways on a sim screen: 7I, 7 Iron, Iron 7. One name each, or its shots would never be compared.
export function clubName(s) {
  const t = String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (!t) return '';
  if (/^(1w|w1|dr|driver|1wood)$/.test(t)) return 'Driver';
  const w = { pw: 'Pitching wedge', pitchingwedge: 'Pitching wedge', p: 'Pitching wedge', aw: 'Gap wedge', gw: 'Gap wedge', gapwedge: 'Gap wedge', approachwedge: 'Gap wedge', sw: 'Sand wedge', sandwedge: 'Sand wedge', lw: 'Lob wedge', lobwedge: 'Lob wedge' }[t]; if (w) return w;
  const m = /^(\d+)(i|iron|w|wood|h|hybrid|u|ut|utility|deg|degree|degwedge|wedge)?$/.exec(t) || (() => { const r = /^(i|iron|w|wood|h|hybrid|u|ut|utility)(\d+)$/.exec(t); return r && [0, r[2], r[1]]; })();
  if (!m) return String(s).trim().slice(0, 24);
  const n = +m[1], k = m[2] || ''; if (n >= 44) return n + '° wedge';
  return n + (/^w(ood)?$/.test(k) ? ' wood' : /^[hu]/.test(k) ? ' hybrid' : ' iron');
}
export const CLUB_LIST = ['Driver', '3 wood', '5 wood', '4 hybrid', '4 iron', '5 iron', '6 iron', '7 iron', '8 iron', '9 iron', 'Pitching wedge', 'Gap wedge', 'Sand wedge', 'Lob wedge'];

// Anything outside what a golf shot can do was misread, so it is left blank instead of being averaged in.
const OK = { carry: [1, 330], total: [1, 380], offline: [-150, 150], dir: [-45, 45], bs: [15, 340], cs: [15, 230], smash: [0.6, 1.56], launch: [-10, 65], spin: [0, 14000], path: [-30, 30], face: [-30, 30] };
export function tidy(rows, units = {}) {
  const d = DIST[units.distance], v = SPEED[units.speed];
  return (Array.isArray(rows) ? rows : []).filter(x => x && typeof x === 'object').map(x => {
    const o = { club: clubName(x.club), strike: String(x.strike ?? '').slice(0, 40) };
    for (const k of Object.keys(OK)) {
      const f = ['carry', 'total', 'offline'].includes(k) ? d : ['bs', 'cs'].includes(k) ? v : 1, n = num(x[k]), y = n == null || !f ? null : Math.round(n * f * 100) / 100;
      if (y != null && y >= OK[k][0] && y <= OK[k][1]) o[k] = y;
    }
    if (o.smash == null && o.bs && o.cs) { const s = o.bs / o.cs; if (s >= OK.smash[0] && s <= OK.smash[1]) o.smash = Math.round(s * 100) / 100; }
    return o;
  }).filter(o => o.carry != null || o.total != null || o.bs != null);
}
// A second photo often shows the first shots again. Two shots that match on three or more numbers, with none different, are the same shot.
const same = (a, b) => { let n = 0; if (a.club && b.club && a.club !== b.club) return false; for (const k of ['carry', 'total', 'offline', 'bs', 'cs', 'launch', 'spin']) if (a[k] != null && b[k] != null) { if (Math.abs(a[k] - b[k]) > 0.051) return false; n++; } return n >= 3; };
export const fresh = (rows, had = []) => rows.reduce((out, r) => had.some(h => same(h, r)) || out.some(h => same(h, r)) ? out : [...out, r], []);

// Every saved shot, oldest first, whatever units its session was saved in.
export function allShots(sessions) {
  return sessions.flatMap(s => { const d = DIST[s.units?.distance] || 1, v = SPEED[s.units?.speed] || 1, t0 = Date.parse(s.date + 'T12:00:00') || s.created || 0; return (s.shots || []).map(x => { const y = k => num(x[k]), f = (k, m) => y(k) == null ? null : y(k) * m, bs = f('bs', v), cs = f('cs', v); return { at: x.at || t0, club: clubName(x.club), carry: f('carry', d), off: f('offline', d), dir: y('dir'), bs, cs, smash: y('smash') ?? (bs && cs && bs / cs >= 0.6 && bs / cs <= 1.56 ? bs / cs : null) }; }); }).filter(x => x.club).sort((a, b) => a.at - b.at);
}

const m0 = v => Math.round(v) + ' m';
// v: the number for each shot, so there is a spread to test against. low = smaller is better.
export const STATS = {
  off: { name: 'your average miss off line', low: true, v: S => S.filter(x => x.off != null).map(x => Math.abs(x.off)), say: m0 },
  dir: { name: 'how far off line the ball starts', low: true, v: S => S.filter(x => x.dir != null).map(x => Math.abs(x.dir)), say: v => (Math.round(v * 10) / 10) + '°' },
  steady: { name: 'your short and long misses', low: true, v: S => { const c = S.map(x => x.carry).filter(x => x != null), q = c.length ? mid(c) : 0; return c.map(x => Math.abs(x - q)); }, say: m0 },
  smash: { name: 'your strike score', low: false, v: S => S.map(x => x.smash).filter(x => x != null), say: v => v.toFixed(2) },
  carry: { name: 'your distance through the air', low: false, v: S => S.map(x => x.carry).filter(x => x != null), say: m0 }
};
// Which ball numbers each problem should move, following what COST says it does to the shot. Coaching logic, not a study.
const HIT = ['smash', 'steady'], LINE = ['off', 'dir', 'smash'], FAR = ['carry', 'smash'];
export const MOVES = {
  stance_lo: ['steady', 'smash'], stance_hi: FAR, spine_lo: HIT, spine_hi: HIT, knee_lo: HIT, knee_hi: FAR, headBack: HIT, sway: HIT, hangBack: HIT, lift: HIT, dip: HIT, standUp: HIT, reverse: HIT, ball_hi: HIT,
  ball_lo: LINE, headFwd: LINE, level: LINE, earlyExt: LINE, wing: ['carry', 'off', 'dir'], brace: FAR, tempoFast: ['off', 'dir', 'steady'], tempoSlow: ['steady', 'off', 'dir'], finish: ['steady', 'off', 'dir']
};
export const MIN = 6; // shots with one club on each side before it says anything
const SURE = 2.2; // how many standard errors apart before it is called a change
const PAST = 60 * 864e5;
// Same club only, before and after the turning point. kind: better | worse | same | few.
export function effect(k, from, turn, shots) {
  const A = shots.filter(x => x.at >= from - PAST && x.at < turn), B = shots.filter(x => x.at >= turn), by = (S, c) => S.filter(x => x.club === c);
  let few = null; const out = [];
  for (const s of MOVES[k] || []) {
    const S = STATS[s], best = [...new Set(shots.map(x => x.club))].map(c => ({ c, a: S.v(by(A, c)), b: S.v(by(B, c)) })).sort((x, y) => Math.min(y.a.length, y.b.length) - Math.min(x.a.length, x.b.length) || y.a.length + y.b.length - x.a.length - x.b.length)[0];
    if (!best || !best.a.length && !best.b.length) continue;
    const n = [best.a.length, best.b.length];
    if (Math.min(...n) < MIN) { if (!few || Math.min(...n) > Math.min(...few.n)) few = { kind: 'few', club: best.c, stat: s, n }; continue; }
    const a = mean(best.a), b = mean(best.b), va = best.a.reduce((t, x) => t + (x - a) ** 2, 0) / (n[0] - 1), vb = best.b.reduce((t, x) => t + (x - b) ** 2, 0) / (n[1] - 1), se = Math.sqrt(va / n[0] + vb / n[1]), t = (b - a) * (S.low ? -1 : 1) / (se || 1e-9);
    out.push({ kind: S.say(a) === S.say(b) ? 'same' : t > SURE ? 'better' : t < -SURE ? 'worse' : 'same', club: best.c, stat: s, a, b, n, t });
  }
  const said = out.sort((x, y) => (x.kind === 'same') - (y.kind === 'same') || Math.abs(y.t) - Math.abs(x.t))[0];
  return said || few || { kind: 'few', club: null, stat: null, n: [0, 0] };
}
// What one club does, for the screen and for Claude. Only what was measured.
export function clubs(shots, last = 20) {
  return [...new Set(shots.map(x => x.club))].map(c => { const S = shots.filter(x => x.club === c).slice(-last), o = { club: c, n: S.length }; for (const s of ['carry', 'steady', 'off', 'dir', 'smash']) { const v = STATS[s].v(S); if (v.length >= 3) o[s] = mean(v); } return o; }).sort((a, b) => b.n - a.n);
}
