// Getting to scratch beyond the swing: scored practice games, and where the gap to a scratch golfer is widest.
// Pure logic, no DOM. A play is { g, at, shots } and is worth nothing until it is over.

const pick = a => a[Math.floor(Math.random() * a.length)];
// Nine distances with a real change of club every time, because switching is the point of the game.
export function randomNine() { const all = Array.from({ length: 25 }, (_, i) => 50 + i * 5), out = []; while (out.length < 9) { const v = pick(all); if (!out.length || Math.abs(v - out[out.length - 1]) >= 20) out.push(v); } return out; }

const putts = [[6, '1.2 to 2.1 m'], [5, '2.4 to 3.4 m'], [4, '3.4 to 5.2 m'], [3, '5.2 to 9.1 m']].flatMap(([n, d]) => Array(n).fill(d));
const gate = [1, 1.5, 2, 2.5, 3, 3.5, 2, 3.5, 1, 3];
// kind: count = how many out of n, streak = until the first miss, strokes = total shots, near = metres from the pin, averaged
export const GAMES = {
  nine: { name: 'Random nine', where: 'Sim or range', kind: 'near', n: 9, low: true, setup: () => ({ targets: randomNine() }),
    how: 'Nine shots, a new distance every time. Pick the club, hit one ball, and type how far it finished from the pin.', ask: (p, i) => p.targets[i] + ' m', target: 'Scratch golfers average about 20 m from the pin on the course.' },
  ladder: { name: 'Wedge ladder', where: 'Sim or range', kind: 'streak', yes: 'Further, under 91 m', no: 'Missed',
    how: 'Land the first ball past 46 m. Each ball must carry further than the last without passing 91 m. One miss ends it.', ask: (p, i) => i ? 'Just past your last one' : 'Just past 46 m', target: 'The coach in the video says the best at his place is 12.', video: { id: 'GaG952tg6_k', by: 'GolfPass', len: '2:46' } },
  fairway: { name: 'Fairway ten', where: 'Sim or range', kind: 'count', n: 10, yes: 'In', no: 'Missed',
    how: 'Ten drives at a fairway 30 m wide. Full routine every ball, and pick a new start line each time.', ask: (p, i) => 'Drive ' + (i + 1), target: 'Scratch golfers hit about half their fairways on the course.' },
  gate: { name: 'Putting gate', where: 'Home or green', kind: 'count', n: 10, yes: 'Through', no: 'Hit the gate',
    how: 'Stand two things 5 cm apart, 28 cm in front of the ball. Roll each putt through them.', ask: (p, i) => gate[i] + ' m putt', target: 'Ten out of ten? Move the ball back to 43 cm from the gate.', video: { id: 'rL3VX16K8u0', by: 'Phil Kenyon', len: '2:03' } },
  putts: { name: '6-5-4-3 putting', where: 'Putting green', kind: 'count', n: 18, yes: 'Holed', no: 'Missed',
    how: 'Eighteen putts from four distances, a different spot every time. Play it twice a week.', ask: (p, i) => 'From ' + putts[i], target: 'Beat your own best.' },
  s21: { name: 'Shoot 21', where: 'Short game area', kind: 'strokes', n: 9, low: true, taps: [1, 2, 3, 4],
    how: 'Drop nine balls around the green. Chip each one and putt it out, and count every shot.', ask: (p, i) => 'Ball ' + (i + 1), target: '18 is up and down every time. 21 is six out of nine.', video: { id: 'vjXAIwK6NTs', by: 'Titleist', len: '3:51' } }
};
export const start = (g, at = Date.now()) => ({ g, at, shots: [], ...(GAMES[g].setup ? GAMES[g].setup() : {}) });
export const over = p => { const G = GAMES[p.g]; return G.kind === 'streak' ? p.shots.includes(0) : p.shots.length >= G.n; };
export function score(p) { const G = GAMES[p.g], sum = p.shots.reduce((a, b) => a + b, 0); return G.kind === 'near' ? Math.round(sum / p.shots.length * 10) / 10 : sum; }
export function scoreText(g, v) { const G = GAMES[g]; return G.kind === 'near' ? v + ' m from the pin' : G.kind === 'count' ? v + ' of ' + G.n : G.kind === 'strokes' ? v + ' shots' : v + ' in a row'; }
export function best(plays, g) { const v = plays.filter(p => p.g === g && over(p)).map(score); return v.length ? (GAMES[g].low ? Math.min : Math.max)(...v) : null; }

/* ---------- the gap to scratch ---------- */
// Shot Scope averages for a scratch golfer and a 10 handicap, via Golf Monthly. Same numbers as BENCH in index.html.
export const STATS = {
  gir: { name: 'Greens hit', scratch: 59, ten: 32, say: v => Math.round(v) + '%', game: 'nine' },
  prox: { name: 'Approach shots, from the pin', scratch: 20, ten: 32, say: v => Math.round(v) + ' m', game: 'nine' },
  ud: { name: 'Up and downs', scratch: 54, ten: 39, say: v => Math.round(v) + '%', game: 's21' },
  tp: { name: 'Three-putts a round', scratch: 0.9, ten: 1.5, say: v => v.toFixed(1), game: 'putts' },
  dbl: { name: 'Doubles or worse a round', scratch: 0.27, ten: 2.88, say: v => v.toFixed(1), video: { id: 'S2RgkrtL-IQ', by: 'Scott Fawcett', len: '44:28' } }
};
const num = v => v == null || v === '' || !Number.isFinite(+v) ? null : +v, KEEP = 5;
export const holesOf = r => num(r.par) && num(r.par) <= 40 ? 9 : 18;
// Rounds are typed in whole numbers; anything impossible is refused here so it can never skew the picture.
export function roundError(r) {
  const h = holesOf(r), gir = num(r.gir), v = ['gir', 'ud', 'tp', 'dbl'].map(k => num(r[k]));
  if (v.every(x => x == null)) return 'Fill in at least one number.';
  if (v.some(x => x != null && (x < 0 || x > h || x % 1))) return 'Each number has to be between 0 and ' + h + '.';
  if (gir != null && num(r.ud) > h - gir) return 'That is more up and downs than greens missed.';
  return '';
}
// Each stat as a place between a 10 handicap (0) and scratch (1), furthest from scratch first.
export function gap(sessions, plays = []) {
  const byDate = [...sessions].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const rounds = byDate.map(s => s.games && s.games.round).filter(r => r && !roundError(r)), out = [];
  const add = (k, v, n) => { const S = STATS[k]; out.push({ k, v, n, place: Math.max(0, Math.min(1, (v - S.ten) / (S.scratch - S.ten))), raw: (v - S.ten) / (S.scratch - S.ten) }); };
  const last = f => rounds.filter(f).slice(0, KEEP), sum = (a, f) => a.reduce((t, r) => t + f(r), 0);
  let a = last(r => num(r.gir) != null); if (a.length) add('gir', 100 * sum(a, r => num(r.gir)) / sum(a, holesOf), a.length);
  a = last(r => num(r.gir) != null && num(r.ud) != null); const missed = sum(a, r => holesOf(r) - num(r.gir)); if (missed) add('ud', 100 * sum(a, r => num(r.ud)) / missed, a.length);
  for (const k of ['tp', 'dbl']) { a = last(r => num(r[k]) != null); if (a.length) add(k, 18 * sum(a, r => num(r[k])) / sum(a, holesOf), a.length); }
  const sims = [...byDate.flatMap(s => [['nine', 9], ['base-app', 14]].map(([g, n]) => { const p = s.games && s.games[g] && s.games[g].prox; return p && p.filter(Number.isFinite).length >= n ? p : null; }).filter(Boolean).map(p => ({ at: Date.parse(s.date) || 0, p }))), ...plays.filter(p => p.g === 'nine' && over(p)).map(p => ({ at: p.at, p: p.shots }))].sort((x, y) => y.at - x.at).slice(0, KEEP);
  const all = sims.flatMap(s => s.p).filter(Number.isFinite); if (all.length) add('prox', all.reduce((x, y) => x + y, 0) / all.length, sims.length);
  return out.sort((x, y) => x.raw - y.raw);
}
