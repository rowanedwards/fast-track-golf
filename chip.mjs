// Chipping: finds a small swing, names its key positions and measures it. Pure logic, no DOM.
// A chip hardly lifts the hands, so the full swing finder cannot see it. This one follows the hands side to side, filmed from the front.
import { features, scaleOf, TORSO_CM } from './coach.mjs';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const med = a => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; };
const hands = rows => rows.map((r, i) => { const f = features(r.P, true); return f && f.hands ? { i, t: r.t, x: f.hands.x, y: f.hands.y, h: (f.hp.y - f.hands.y) / f.torso, T: f.torso, shW: f.shW } : null; });

const FULL = 0.62; // hands this far above the hips on both sides is a full swing, not a chip
// rows: [{t, P}] in time order. Returns {address, top, impact, finish, first, last} as times, or null.
// The strike is where the hands come back past their starting spot. The quickest one counts, and a tie goes to the later one,
// so a rehearsal and bringing the club back to the ball both lose to the real chip.
export function findChip(rows) {
  const s = hands(rows).filter(Boolean); if (s.length < 6) return null;
  const T = med(s.map(p => p.T)), x = s.map((p, i) => med([s[Math.max(0, i - 1)].x, p.x, s[Math.min(s.length - 1, i + 1)].x]) / T), found = [];
  for (const d of [-1, 1]) { const u = x.map(v => v * d);
    for (let i = 1; i < u.length - 1; i++) {
      if (u[i] < u[i - 1] || u[i] <= u[i + 1]) continue;
      let a = i, b = i; for (let k = i; k >= 0 && u[k] <= u[i] + 0.02; k--) { if (u[k] < u[a] - 0.01) a = k; else if (u[k] > u[a] + 0.12) break; }
      for (let k = i; k < u.length && u[k] <= u[i] + 0.02; k++) { if (u[k] < u[b]) b = k; else if (u[k] > u[b] + 0.12) break; }
      // after a rehearsal the hands come back and rest by the ball: that rest is the start, not the end of the rehearsal
      for (let k = i - 1; k > a; k--) { if (u[k] > u[i] - 0.2) continue; let j = k; while (j > a && Math.abs(u[j - 1] - u[k]) < 0.05) j--; let d = i; while (d < b && u[d] > u[k]) d++; if (s[k].t - s[j].t > Math.max(s[d].t - s[i].t, (s[i].t - s[k].t) * 0.4)) { a = k; break; } }
      const back = u[i] - u[a], thru = u[a] - u[b]; if (back < 0.22 || thru < 0.1) continue;
      let c = i; while (c < b && u[c] > u[a]) c++;
      if (s[c].t - s[i].t <= 0 || s[i].t - s[a].t <= 0) continue;
      let v = 0; for (let k = i + 1; k <= Math.min(b, c + 1); k++) v = Math.max(v, (u[k - 1] - u[k]) / Math.max(1e-3, s[k].t - s[k - 1].t));
      // the last moment the hands were still on their starting spot
      let ad = a; for (let k = a; k < i; k++) if (u[k] < u[a] + 0.07) ad = k; else break;
      const f = u[c - 1] - u[c] > 0 ? (u[c - 1] - u[a]) / (u[c - 1] - u[c]) : 1, hit = s[c - 1].t + (s[c].t - s[c - 1].t) * Math.min(1, Math.max(0, f));
      found.push({ v, address: s[ad].t, top: s[i].t, impact: hit, finish: s[b].t, big: Math.min(Math.max(...s.slice(ad, i + 1).map(p => p.h)), Math.max(...s.slice(c, b + 1).map(p => p.h))) > FULL, shW: med(s.slice(0, ad + 1).map(p => p.shW)) });
    } }
  if (!found.length) return null;
  const vmax = Math.max(...found.map(f => f.v)), f = found.filter(q => q.v > vmax * 0.75).sort((p, q) => p.impact - q.impact).pop();
  return { address: f.address, top: f.top, impact: f.impact, finish: f.finish, first: s[0].t, last: s[s.length - 1].t, big: f.big, side: f.shW < 0.38 };
}
// The way down in a chip takes about 0.38 s, a bit longer than in a full swing.
export const chipSlow = k => { const r = Math.max(0.01, k.impact - k.top) / 0.38; return r < 1.9 ? 1 : r < 3 ? 2 : r < 6 ? 4 : r < 12 ? 8 : Math.round(r); };

// frames: the close look. Returns indexes for each key position, or null.
export function chipKeys(frames, k) {
  const s = hands(frames), at = t => frames.reduce((b, f, i) => Math.abs(f.t - t) < Math.abs(frames[b].t - t) ? i : b, 0), n = frames.length;
  const still = s.filter(p => p && p.t <= k.address + 1e-6), a0 = still.length ? still : s.filter(Boolean).slice(0, 1); if (!a0.length) return null;
  const T = med(a0.map(p => p.T)), x0 = med(a0.slice(-5).map(p => p.x)), ti = at(k.top), t0 = s[ti] || s.find(p => p && p.i >= ti); if (!t0) return null;
  const d = Math.sign(t0.x - x0) || 1, u = s.map(p => p ? (p.x - x0) * d / T : null), pick = (lo, hi, better) => { let b = -1; for (let i = lo; i <= hi; i++) if (u[i] != null && (b < 0 || better(u[i], u[b]))) b = i; return b; };
  const top = pick(at(k.address), at(k.impact), (p, q) => p > q); if (top < 1 || !(u[top] > 0.15)) return null;
  let address = 0; for (let i = 0; i < top; i++) if (u[i] != null && u[i] < 0.06) address = i;
  let impact = -1; for (let i = top + 1; i < n; i++) if (u[i] != null && u[i] <= 0) { impact = i; break; } if (impact < 0) return null;
  const end = frames[impact].t + (k.finish - k.impact) * 1.5 + 1e-6; let last = impact; while (last < n - 1 && frames[last + 1].t <= end) last++;
  const far = pick(impact, last, (p, q) => p < q); let finish = far; for (let i = impact + 1; i <= far; i++) if (u[i] != null && u[i] < u[far] + 0.04) { finish = i; break; }
  if (finish <= impact) finish = Math.min(n - 1, impact + 1); // stopped at the ball
  let takeaway = address + 1; for (let i = address + 1; i < top; i++) if (u[i] != null && u[i] > u[top] * 0.5) { takeaway = i; break; }
  let delivery = top + 1; for (let i = impact - 1; i > top; i--) if (u[i] != null && u[i] > u[top] * 0.5) { delivery = i; break; }
  return address < takeaway && takeaway < top && delivery < impact && finish > impact ? { address, takeaway, top, delivery, impact, finish } : null;
}

const angAt = (a, b, c) => { const v = Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x), d = Math.abs(v * 180 / Math.PI) % 360; return d > 180 ? 360 - d : d; };
// What one camera in front can honestly measure in a chip. Lengths are % of the torso, + is towards the target.
export function measureChip(sw) {
  const { frames, keys, slow = 1 } = sw, F = frames.map(f => ({ t: f.t / slow, P: f.P, f: features(f.P, true) })), A = F[keys.address]; if (!A || !A.f || !A.f.hands) return null;
  const near = i => [i - 1, i, i + 1].map(j => F[j]).filter(x => x && x.f && x.f.hands), tops = near(keys.top), hits = near(keys.impact); if (!tops.length || !hits.length) return null;
  const T = scaleOf(A.P, 'face', A.f.sh, A.f.torso), x0 = A.f.hands.x, topX = mean(tops.map(x => x.f.hands.x)), tg = Math.sign(x0 - topX) || 1, pct = v => v / T * 100, m = {};
  const L = (A.P[11].x - A.P[12].x) * tg > 0 ? { sh: 11, el: 13, wr: 15, an: 27 } : { sh: 12, el: 14, wr: 16, an: 28 }, tr = L.an === 27 ? 28 : 27, seen = (P, ...ix) => ix.every(i => P && P[i] && P[i].v > 0.5);
  const body = f => (f.sh.x + f.hp.x) / 2, avg = (S, g) => mean(S.map(x => g(x.f)));
  if (seen(A.P, 27, 28)) { m.stance = Math.abs(A.P[27].x - A.P[28].x) / (T * 0.8); m.set = pct((A.f.sh.x - (A.P[27].x + A.P[28].x) / 2) * tg); const gap = (A.P[L.an].x - A.P[tr].x) * tg; if (sw.ball && gap > T * 0.15) m.ball = pct((sw.ball.x - (A.P[27].x + A.P[28].x) / 2) * tg); }
  m.hipBack = pct((avg(tops, f => f.hp.x) - A.f.hp.x) * -tg);
  m.move = pct((avg(hits, body) - body(A.f)) * tg);                    // under 0: fell back off the front foot
  m.hands = pct((avg(hits, f => f.hands.x) - x0) * tg);
  const nose = S => { const v = S.map(x => x.f.nose).filter(Boolean); return v.length ? { x: mean(v.map(p => p.x)), y: mean(v.map(p => p.y)) } : null; }, nh = nose(hits), nt = nose(tops);
  if (A.f.nose && nh) m.headLift = pct(A.f.nose.y - nh.y); if (A.f.nose && nt) m.headBack = pct((A.f.nose.x - nt.x) * tg);
  const go = F.slice(keys.impact + 1, keys.finish + 3).filter(x => x.f && x.f.hands), reach = go.map(x => (x.f.hands.x - x0) * tg);
  m.back = pct((x0 - topX) * tg); if (go.length >= 2 && F[F.length - 1].t - F[keys.impact].t > 0.45) { m.thru = pct(Math.max(...reach)); m.ratio = m.thru / m.back; }
  // lead arm once the hands are past the ball: the scoop shows as a bent elbow
  const arm = x => seen(x.P, L.sh, L.el, L.wr) ? angAt(x.P[L.sh], x.P[L.el], x.P[L.wr]) : null, past = go.filter(x => pct((x.f.hands.x - x0) * tg) > 20).map(arm).filter(v => v != null), a0 = arm(A); if (past.length && a0 != null) m.bend = a0 - med(past); // against his own arm at the start, because soft arms are taught
  m.tempo = (tops[tops.length >> 1].t - A.t) / Math.max(0.05, hits[hits.length >> 1].t - tops[tops.length >> 1].t);
  return { m, tg, armAt: past.length ? F.indexOf(go.find(x => pct((x.f.hands.x - x0) * tg) > 20)) : -1 };
}

/* ---------- what can go wrong in a chip ---------- */
// Everything the app needs to know about each problem in one place: the engine, the fix loop and the screens read it from here.
// m = the number, max or min = where it stops being a problem, span = how far past that fills the red half of the meter, w = how much it matters.
// The limits follow what short game coaches teach, left loose for tracker wobble. They have not been tested on real chips yet.
const way = (p, n) => (v, rnd) => { const c = rnd(Math.abs(v) / 100 * TORSO_CM); return c < 1 ? 'steady' : c + ' cm ' + (v > 0 ? p : n); };
export const CHIP = {
  c_set: { name: 'Leaning back at the start', label: 'Where your chest starts', phase: 'address', m: 'set', min: -4, span: 14, w: 1.2, say: way('towards the target', 'back'), aim: 'over your feet, or closer to the target',
    what: 'You started with your weight on your trail foot.', cue: 'Lean on your lead foot before you start, and stay there.', good: 'You started on the right foot.', cost: 'The club hits the ground before the ball.' },
  c_wide: { name: 'Feet too wide apart', label: 'Feet', phase: 'address', m: 'stance', max: 1.1, span: 0.6, w: 1.1, say: v => v.toFixed(2) + '× shoulders', aim: 'inside your shoulders',
    what: 'Your feet are as wide as for a full swing.', cue: 'Bring your feet closer together.', good: 'Your feet are the right width.', cost: 'You slide about, so it is hard to hit the ball cleanly.' },
  c_ball: { name: 'Ball too far forward', label: 'Ball between your feet', phase: 'address', m: 'ball', max: 20, span: 20, w: 1, say: way('forward of the middle', 'behind the middle'), aim: 'near the middle of your feet',
    what: 'The ball is too close to the target.', cue: 'Move the ball back to the middle of your feet.', good: 'The ball is in a good spot.', cost: 'You hit the ground first, or the top of the ball.' },
  c_sway: { name: 'Hips slide back', label: 'Hips on the way back', phase: 'top', m: 'hipBack', max: 9, span: 14, w: 1, say: way('back', 'forward'), aim: 'within 5 cm',
    what: 'Your hips slid away from the target.', cue: 'Keep your weight on your lead foot as you swing back.', good: 'Your hips stayed still.', cost: 'You have to slide back again to find the ball.' },
  c_back: { name: 'Falling back as you hit', label: 'Your body at the hit', phase: 'impact', m: 'move', min: -5, span: 14, w: 1.2, say: way('towards the target', 'back'), aim: 'steady, or towards the target',
    what: 'Your body moved back as you hit the ball.', cue: 'Stay on your lead foot until the ball has gone.', good: 'You stayed forward.', cost: 'You hit the ground first, or the top of the ball.' },
  c_scoop: { name: 'Flicking at the ball', label: 'Lead arm after the ball', phase: 'finish', m: 'bend', max: 20, span: 30, w: 1, say: (v, rnd) => v < 1 ? 'stayed long' : rnd(v) + '° more bend', aim: 'as long as at the start',
    what: 'Your lead arm bent just after the ball.', cue: 'Keep your lead arm long until the ball lands.', good: 'Your lead arm stayed long.', cost: 'The bottom of the club hits the top of the ball.' }
};
const gapOf = (g, v) => g.max != null ? v - g.max : g.min - v;
export function analyseChip(sw) {
  const r = measureChip(sw); if (!r) return null; const faults = [];
  for (const [k, g] of Object.entries(CHIP)) { const v = r.m[g.m], gap = gapOf(g, v); if (gap > 0) faults.push({ k, sev: Math.round(g.w * Math.min(1.5, 0.3 + gap / g.span) * 100) / 100, phase: g.phase, ...(k === 'c_scoop' && r.armAt > 0 ? { i: r.armAt } : {}) }); }
  return { view: 'face', sign: r.tg, m: r.m, faults: faults.sort((a, b) => b.sev - a.sev) };
}
export const chipMeasures = m => Object.entries(CHIP).filter(([, g]) => Number.isFinite(m[g.m])).map(([k, g]) => ({ k, label: g.label, v: m[g.m], ok: gapOf(g, m[g.m]) <= 0, text: g.say(m[g.m], Math.round), aim: g.aim }));
export const chipPart = f => Object.fromEntries(Object.entries(CHIP).map(([k, g]) => [k, f(g)]));
