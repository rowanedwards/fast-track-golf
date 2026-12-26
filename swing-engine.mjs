// Swing engine: finds the swing in a stream of body landmarks, names the key positions, measures it,
// says what to improve and where to draw it, and compares two swings. Pure logic, no DOM. Runs in node.
// A pose is an array indexed by MediaPipe Pose landmark id: P[i] = {x, y, v} in pixels.
import { CHIP, analyseChip, chipMeasures, chipPart } from './chip.mjs';
import { scaleOf, Coach, FAULTS as SWING_FAULTS, SETUP, BALL, features, TORSO_CM } from './coach.mjs';

export const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
export const PHASES = ['address', 'takeaway', 'top', 'delivery', 'impact', 'finish'];
export const PHASE_NAMES = { address: 'The start', takeaway: 'Going back', top: 'The top', delivery: 'Coming down', impact: 'The hit', finish: 'The finish' };

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ok = (P, ...ix) => ix.every(i => P && P[i] && P[i].v > 0.35);
const ang = (a, b, c) => {
  const x1 = a.x - b.x, y1 = a.y - b.y, x2 = c.x - b.x, y2 = c.y - b.y;
  return Math.acos(clamp((x1 * x2 + y1 * y2) / ((Math.hypot(x1, y1) * Math.hypot(x2, y2)) || 1), -1, 1)) * 180 / Math.PI;
};

/* ---------- which person is the golfer ---------- */
// rows: [{t, A: [pose, ...]}]. The golfer is the one whose hands travel furthest for their size, not the caddie or the next bay.
export function golferIn(rows, chip = false) {
  const tracks = [];
  for (const r of rows) for (const P of r.A) {
    const f = features(P, true); if (!f) continue;
    let best = null, bd = 0.9; for (const k of tracks) { const l = k.last, d = dist(f.hp, l.hp) / l.torso + Math.abs(Math.log(f.torso / l.torso)); if (l.t !== r.t && d < bd) { bd = d; best = k; } }
    if (!best) tracks.push(best = { n: 0, hands: [], side: [], T: [], hp: [] });
    best.last = { hp: f.hp, torso: f.torso, t: r.t }; best.n++; best.T.push(f.torso); best.hp.push(f.hp); if (f.hands) { best.hands.push((f.hp.y - f.hands.y) / f.torso); best.side.push((f.hands.x - f.hp.x) / f.torso); }
  }
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const val = k => { const h = (chip ? k.side : k.hands).slice().sort((x, y) => x - y), q = p => h[Math.floor((h.length - 1) * p)]; return k.n < 4 || !h.length ? 0 : med(k.T) * Math.min(1.8, q(0.96) - q(0.04)) * Math.min(1, k.n / rows.length * 3); };
  const top = tracks.sort((a, b) => val(b) - val(a))[0]; if (!top) return null;
  return { x: med(top.hp.map(p => p.x)), y: med(top.hp.map(p => p.y)), torso: med(top.T) };
}
// The pose that belongs to the golfer, or null. ref comes from golferIn.
export function pickPose(A, ref) {
  let out = null, bd = 1.3; for (const P of A || []) { const f = features(P, true); if (!f) continue; const d = dist(f.hp, ref) / ref.torso + Math.abs(Math.log(f.torso / ref.torso)); if (d < bd) { bd = d; out = P; } }
  return out;
}

/* ---------- find the swing ---------- */
// Hand height above the hips in torso lengths. About -0.4 at address, +1 or more at the top and in the finish.
function handSeries(rows) {
  const s = rows.map(r => { const f = features(r.P, true); return f && f.hands ? { t: r.t, x: f.hands.x, y: f.hands.y, h: (f.hp.y - f.hands.y) / f.torso, T: f.torso } : null; });
  return s;
}
// rows: [{t, P}] in time order. Returns {address, top, impact, finish} as times, or null.
// The top is NOT simply the highest hands in the clip: the finish is often higher. A strike is the low point
// between two high points, and the fastest one wins, so practice swings and waggles lose.
export function findSwing(rows) {
  const s = handSeries(rows).filter(Boolean);
  if (s.length < 6) return null;
  const T = mean(s.map(x => x.T)), HI = 0.45, found = [];
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i].h > 0.3 || s[i].h > s[i - 1].h || s[i].h > s[i + 1].h) continue;
    // climb out both ways to the neighbouring high points
    let a = i, pa = i; while (a > 0) { a--; if (s[a].h > s[pa].h) pa = a; else if (s[pa].h >= HI && s[a].h < s[pa].h - 0.5) break; if (s[a].h < s[i].h - 0.15) break; }
    let b = i, pb = i; while (b < s.length - 1) { b++; if (s[b].h > s[pb].h) pb = b; else if (s[pb].h >= HI && s[b].h < s[pb].h - 0.35) break; if (s[b].h < s[i].h - 0.25) break; }
    if (s[pa].h < HI || s[pb].h < HI) continue;
    const fall = s[i].t - s[pa].t, rise = s[pb].t - s[i].t;
    if (fall <= 0 || rise <= 0) continue;
    // speed of the hands falling into the strike, against how long they took to climb
    let v = 0; for (let k = pa + 1; k <= Math.min(s.length - 1, i + 1); k++) v = Math.max(v, Math.hypot(s[k].x - s[k - 1].x, s[k].y - s[k - 1].y) / T / Math.max(1e-3, s[k].t - s[k - 1].t));
    found.push({ i, pa, pb, v });
  }
  if (!found.length) return null;
  const vmax = Math.max(...found.map(f => f.v));
  const f = found.filter(q => q.v > vmax * 0.8).pop(); // a tie goes to the later one: rehearsal first, ball second
  const top = f.pa, imp = f.i;
  const down = s[imp].t - s[top].t;
  // address: go back from the top to the last moment the hands were low and quiet
  let lo = top; for (let k = top; k >= 0 && s[top].t - s[k].t < down * 9; k--) { if (s[k].h < s[lo].h) lo = k; if (s[k].h > HI && s[lo].h < 0.1) break; }
  let ad = lo; const near = s[lo];
  for (let k = lo; k < top; k++) if (Math.hypot(s[k].x - near.x, s[k].y - near.y) / T < 0.08) ad = k; else break;
  const end = s[s.length - 1].t;
  return { address: s[ad].t, top: s[top].t, impact: s[imp].t, finish: Math.min(end, Math.max(s[f.pb].t, s[imp].t + down * 1.6)), first: s[0].t, last: end };
}

// Slow motion clips play back stretched. Work out by how much from the downswing, which takes about 0.28 s for everyone.
export function slowFactor(k) {
  const r = Math.max(0.01, k.impact - k.top) / 0.28;
  return r < 1.75 ? 1 : r < 3 ? 2 : r < 6 ? 4 : r < 12 ? 8 : Math.round(r);
}

// Where to look closely: more frames where the club moves fastest. Returns times in the clip.
export function samplePlan(k, slow, total = 64, minStep = 1 / 60) {
  const pre = Math.max(k.first, k.address - 0.35 * slow), end = Math.min(k.last, Math.max(k.finish, k.impact + 1.6 * slow));
  const seg = [[pre, k.address, 0.09], [k.address, k.top, 0.31], [k.top, k.impact, 0.25], [k.impact, k.impact + (k.impact - k.top) * 1.2, 0.17], [k.impact + (k.impact - k.top) * 1.2, end, 0.18]];
  const out = [];
  for (const [a, b, share] of seg) {
    if (!(b > a)) continue;
    const n = clamp(Math.round(total * share), 1, Math.max(1, Math.floor((b - a) / minStep)));
    for (let i = 0; i < n; i++) out.push(a + (b - a) * i / n);
  }
  out.push(end);
  return out.filter((t, i) => !i || t - out[i - 1] > 1e-4);
}

// Crop box around the golfer with room for the club, so a pro filmed from far away and you filmed close up look the same size.
export function cropBox(rows, k, W, H) {
  const R = rows.filter(r => r.P && r.t >= k.address - 0.01 && r.t <= k.finish + 0.01);
  const pts = R.flatMap(r => JOINTS.map(i => r.P[i]).filter(p => p && p.v > 0.4));
  if (!pts.length) return { x: 0, y: 0, w: W, h: H };
  const q = (a, f) => { a = a.slice().sort((x, y) => x - y); return a[Math.round((a.length - 1) * f)]; };
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const top = q(ys, 0.004), bot = q(ys, 0.996), body = bot - top, L = q(xs, 0.004), Rr = q(xs, 0.996);
  let y0 = Math.max(0, top - body * 0.24), y1 = Math.min(H, bot + body * 0.2), h = y1 - y0;
  let w = Math.min(W, Math.max(h * 0.75, (Rr - L) + body * 0.5)), cx = (L + Rr) / 2;
  const A = R.reduce((a, b) => Math.abs(b.t - k.address) < Math.abs(a.t - k.address) ? b : a), f = features(A.P, true);
  if (f && f.hands && f.shW < 0.38) cx += Math.sign(f.hands.x - f.hp.x) * body * 0.12; // down the line: leave room for the ball
  const x0 = clamp(cx - w / 2, 0, W - w);
  return { x: x0, y: y0, w, h };
}

/* ---------- key positions from the close look ---------- */
// Face on, the hands are about a third of a torso further to the target at the strike than at address (measured on tour swings where the ball can be seen leaving).
const STRIKE = 0.3;
export function smooth(frames) {
  return frames.map((fr, i) => {
    if (!fr.P) return fr;
    const a = frames[i - 1], b = frames[i + 1], P = [];
    for (const j of JOINTS) {
      const p = fr.P[j]; if (!p) continue;
      let x = p.x * 2 * p.v, y = p.y * 2 * p.v, w = 2 * p.v;
      for (const n of [a, b]) { const q = n && n.P && n.P[j]; if (q && Math.hypot(q.x - p.x, q.y - p.y) < 60) { x += q.x * q.v; y += q.y * q.v; w += q.v; } }
      P[j] = w > 0.02 ? { x: x / w, y: y / w, v: p.v } : p;
    }
    return { ...fr, P };
  });
}
// frames: [{t, P}] sorted. Returns indexes for each of PHASES.
export function keyFrames(frames, k) {
  const s = handSeries(frames), n = frames.length, at = t => { let b = 0; frames.forEach((f, i) => { if (Math.abs(f.t - t) < Math.abs(frames[b].t - t)) b = i; }); return b; };
  let address = at(k.address); const down = k.impact - k.top;
  if (!s.some(Boolean)) return null;
  // the last quiet frame before the hands leave
  const q0 = s.slice(0, address + 1).find(Boolean); if (q0) while (address > 0 && (!s[address] || Math.hypot(s[address].x - q0.x, s[address].y - q0.y) / q0.T > 0.06)) address--;
  // hands can sit still, then creep: address is the last frame still on the starting spot before the club goes back
  const z = s[address]; if (z) for (let i = address + 1; i < n && frames[i].t < k.top; i++) { if (!s[i]) continue; const d = Math.hypot(s[i].x - z.x, s[i].y - z.y) / z.T; if (d < 0.09) address = i; else if (d > 0.4) break; }
  const i0 = s[address] || s.find(Boolean);
  let top = at(k.top), best = -9;
  for (let i = address + 1; i < n; i++) if (s[i] && frames[i].t < k.impact - down * 0.25 && s[i].h > best) { best = s[i].h; top = i; }
  let impact = at(k.impact), low = impact, bd = 9, lh = 9;
  for (let i = top + 1; i < n; i++) { if (!s[i] || frames[i].t > k.impact + down * 0.6 || frames[i].t < frames[top].t + down * 0.35) continue; const d = Math.hypot(s[i].x - i0.x, s[i].y - i0.y) / i0.T; if (d < bd) { bd = d; impact = i; } if (s[i].h < lh) { lh = s[i].h; low = i; } }
  // hands are nearest their address spot just before the strike and lowest around it: take the later
  if (low > impact && frames[low].t - frames[impact].t < down * 0.35) impact = low;
  // face on, neither of those is late enough: the strike comes once the hands have gone past where they started
  const fA = features(frames[address].P, true), tg = Math.sign(i0.x - (s[top] || i0).x);
  if (fA && fA.shW >= 0.38 && tg) for (let i = top + 1; i < n && frames[i].t < k.impact + down * 0.7; i++) if (s[i] && s[i].h < i0.h + 0.7 && (s[i].x - i0.x) * tg / i0.T > 0.15) { impact = i; break; }
  let takeaway = Math.round((address + top) / 2); for (let i = address; i < top; i++) if (s[i] && s[i].h > i0.h + 0.33) { takeaway = i; break; }
  let delivery = Math.round((top + impact) / 2); for (let i = impact; i > top; i--) if (s[i] && s[i].h > i0.h + 0.4) { delivery = i; break; }
  let finish = n - 1; const after = []; for (let i = impact + 1; i < n; i++) if (s[i]) after.push([i, s[i].h]);
  if (after.length) { const m = Math.max(...after.map(a => a[1])); finish = after.find(a => a[1] > m - 0.12)[0]; }
  return { address, takeaway: clamp(takeaway, address + 1, Math.max(address + 1, top - 1)), top, delivery: clamp(delivery, top + 1, Math.max(top + 1, impact - 1)), impact, finish: Math.max(finish, impact + 1) };
}

/* ---------- the ball: where it sits and the frame it leaves ---------- */
// The ball is there while the club is up behind you and gone while you finish, so the difference between those two pictures is the ball.
// g: grey pictures (one byte a pixel, w by h) of the ground in front of the feet, one per frame. ox, oy: where that patch sits in the frame.
// Returns {x, y, frame} in frame pixels, or null when it is not clear cut (moving camera, no ball, hidden ball).
export function findBall(g, w, h, ox, oy, frames, keys, chip = false) {
  const s = handSeries(frames), A0 = frames[keys.address].P, fa = features(A0, true); if (!fa || !s[keys.address]) return null;
  const T = fa.torso, base = s[keys.address].h, up = i => s[i] && s[i].h > base + 0.55, few = a => a.length <= 9 ? a : Array.from({ length: 9 }, (_, i) => a[Math.round(i * (a.length - 1) / 8)]);
  const idx = frames.map((_, i) => i), gone = i => s[i] && Math.abs(s[i].x - s[keys.address].x) > T * 0.22, away = chip ? gone : up, before = few(idx.filter(i => i > keys.address && i < keys.impact && away(i))), after = few(idx.filter(i => i > keys.impact && away(i)));
  if (before.length < 3 || after.length < 3) return null;
  const med = list => { const o = new Float32Array(w * h), b = []; for (let p = 0; p < o.length; p++) { b.length = 0; for (const i of list) b.push(g[i][p]); b.sort((x, y) => x - y); o[p] = b[b.length >> 1]; } return o; };
  const A = med(before), B = med(after), sum = f => { const S = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { r += f(y * w + x); S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; } return (x0, y0, x1, y1) => S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]; };
  const D = sum(p => A[p] - B[p]), M = sum(p => Math.abs(A[p] - B[p])), n = Math.max(3, Math.round(T * 0.075)), m = n, feet = [];
  for (const i of [keys.address, keys.top, keys.finish]) for (const j of [27, 28, 29, 30, 31, 32]) { const p = frames[i].P && frames[i].P[j]; if (p) feet.push({ x: p.x - ox, y: p.y - oy }); }
  const an = [27, 28].map(i => A0[i]), face = fa.shW >= 0.38, lx = Math.min(an[0].x, an[1].x) - ox - T * 0.1, rx = Math.max(an[0].x, an[1].x) - ox + T * 0.1, ground = (an[0].y + an[1].y) / 2 - oy + T * 0.06;
  const where = c => c.y > ground && (!face || c.x > lx && c.x < rx); // in front of the feet, and between them when filmed face on
  const spots = [];
  for (let y = m; y + n + m <= h; y++) for (let x = m; x + n + m <= w; x++) {
    const inn = D(x, y, x + n, y + n) / (n * n), all = M(x - m, y - m, x + n + m, y + n + m), ring = (all - M(x, y, x + n, y + n)) / ((n + 2 * m) ** 2 - n * n), v = inn - 1.5 * ring;
    if (v > 14) { const c = { x: x + n / 2, y: y + n / 2, v }; if (where(c) && !feet.some(f => dist(f, c) < T * 0.16)) spots.push(c); }
  }
  if (!spots.length) return null; spots.sort((a, b) => b.v - a.v);
  const best = spots[0], rival = spots.find(c => dist(c, best) > n * 2); if (rival && rival.v > best.v * 0.62) return null;
  const px = []; for (let y = Math.round(best.y - n / 2); y < best.y + n / 2; y++) for (let x = Math.round(best.x - n / 2); x < best.x + n / 2; x++) if (x >= 0 && y >= 0 && x < w && y < h) px.push(y * w + x);
  const off = (F, G) => mean(px.map(p => Math.abs(F[p] - G[p]))), gap = off(A, B), changed = i => off(g[i], A) > gap * 0.5;
  let frame = null; for (let i = keys.top + 1; i < frames.length - 2; i++) if (s[i] && s[i].h < base + 0.75 && changed(i) && [1, 2, 3].filter(d => i + d < frames.length && changed(i + d)).length >= 2) { frame = i; break; }
  const down = frames[keys.impact].t - frames[keys.top].t;
  if (frame == null || frames[frame].t < frames[keys.top].t + down * 0.5 || frames[frame].t > frames[keys.impact].t + down * 0.8) return null;
    // it left between this frame and the one before: keep the one with the hands nearer a normal strike, a little ahead of address
  const x0 = s[keys.address].x, tg = Math.sign(x0 - s[keys.top].x) || 1, off0 = i => s[i] ? Math.abs((s[i].x - x0) * tg / T - (chip ? 0.05 : STRIKE)) : 9;
  if (face && off0(frame - 1) < off0(frame)) frame--;
  return { x: best.x + ox, y: best.y + oy, frame };
}

/* ---------- analysis ---------- */
// Words a ten year old knows. 'lead' and 'trail' are swapped for left and right on screen, see sided() in swing-plan.mjs.
export const FAULT_NAMES = {
  stance_lo: 'Feet too close together', stance_hi: 'Feet too wide apart', spine_lo: 'Standing too tall', spine_hi: 'Bending over too much', knee_lo: 'Knees too bent', knee_hi: 'Legs too straight',
  headBack: 'Head moves back', sway: 'Hips slide sideways', hangBack: 'Weight stays on your trail foot', headFwd: 'Head slides forward', lift: 'Standing up as you hit', dip: 'Head drops down',
  ball_lo: 'Ball too near your trail foot', ball_hi: 'Ball too near your lead foot', reverse: 'Leaning the wrong way', level: 'Chest too far over the ball', wing: 'Lead arm bends too soon', brace: 'Lead leg stays bent',
  standUp: 'Body lifts up', earlyExt: 'Hips push at the ball', tempoFast: 'Rushing it', tempoSlow: 'Slow back, then a rush', finish: 'Losing your balance',
  ...chipPart(g => g.name)
};
export const FAULTS = { ...SWING_FAULTS, ...CHIP };
export const FAULT_PHASE = {
  stance_lo: 'address', stance_hi: 'address', spine_lo: 'address', spine_hi: 'address', knee_lo: 'address', knee_hi: 'address',
  headBack: 'top', sway: 'top', dip: 'top', reverse: 'top', hangBack: 'impact', headFwd: 'impact', lift: 'impact', standUp: 'impact', earlyExt: 'impact',
  ball_lo: 'address', ball_hi: 'address', level: 'impact', wing: 'impact', brace: 'impact',
  tempoFast: 'top', tempoSlow: 'top', finish: 'finish',
  ...chipPart(g => g.phase)
};

// A swing: {view, club, slow, frames:[{t, P}], keys:{phase:index}}
export function analyse(sw) {
  if (sw.club === 'chip') return analyseChip(sw);
  const { frames, keys, slow = 1 } = sw, fr = frames.map(f => ({ t: f.t / slow, P: f.P, f: features(f.P, true) })), A = fr[keys.address];
  if (!A || !A.f || !A.f.hands) return null;
  const a = A.f, shW = mean(fr.slice(0, keys.address + 1).filter(x => x.f).map(x => x.f.shW)), view = sw.view || (shW >= 0.38 ? 'face' : 'dtl');
  const good = i => { for (let d = 0; d < 4; d++) for (const j of [i + d, i - d]) if (fr[j] && fr[j].f && fr[j].f.hands) return fr[j]; return null; };
  const top = good(keys.top), impact = good(keys.impact); if (!top || !impact) return null;
  const c = new Coach(); c.club = sw.club || 'iron';
  const r = c.analyse({ addr: { t: A.t, torso: a.torso, view, hands: a.hands, hp: a.hp, sh: a.sh, nose: a.nose, spine: a.spine, P: A.P, ball: sw.ball }, tStart: A.t, frames: fr, top, impact });
  const sign = view === 'face' ? r.tg : (Math.sign(a.hands.x - a.hp.x) || 1); // + = right-handed picture in both views
  if (fr[fr.length - 1].t - impact.t < 1.3) { r.faults = r.faults.filter(f => f.k !== 'finish'); delete r.m.finishHeld; } // clip ended before the finish could be judged
  return { view, sign, m: r.m, faults: r.faults.map(f => ({ k: f.k, sev: Math.round(f.sev * 100) / 100, phase: FAULT_PHASE[f.k], ...(f.k === 'wing' ? { i: fr.findIndex(x => x.t === r.m.extT) } : {}) })) }; // i: the exact frame, when it is not a key position
}

// Plain list of what was measured, with the range to aim for. Positive talk first: ok === true is a strength.
const cm = p => Math.round(Math.abs(p) / 100 * TORSO_CM);
export function measures(an, club = 'iron') {
  if (club === 'chip') return chipMeasures(an.m);
  const m = an.m, out = [], add = (k, label, v, lo, hi, text, aim) => { if (Number.isFinite(v)) out.push({ k, label, v, lo, hi, ok: v >= lo && v <= hi, text, aim }); };
  const tiltText = v => Math.abs(v) < 1 ? 'upright' : Math.round(Math.abs(v)) + '° ' + (v > 0 ? 'away from it' : 'towards it');
  const deg = v => Math.round(v) + '°', dirn = (v, p, n) => cm(v) < 1 ? 'steady' : cm(v) + ' cm ' + (v > 0 ? p : n);
  if (an.view === 'face') {
    const s = SETUP.stance.r[club] || SETUP.stance.r.iron; add('stance', 'Stance width', m.stance, s[0], s[1], (m.stance || 0).toFixed(2) + '× shoulders', s[0] + ' to ' + s[1] + '×');
    const b = BALL[club] || BALL.iron, spot = v => Math.round(v * 100) + '%'; add('ball', 'Ball between your feet', m.ball, b[0], b[1], spot(m.ball), spot(b[0]) + ' to ' + spot(b[1]) + ', lead heel is 100%');
    add('headBack', 'Head at the top', m.headBack, -15, 28, dirn(m.headBack, 'back', 'forward'), 'within 14 cm');
    add('reverse', 'Upper body at the top', m.lean, -6, 40, tiltText(m.lean), 'level, or away from the target');
    add('sway', 'Hip slide at the top', m.sway, -20, 14, dirn(m.sway, 'back', 'forward'), 'within 7 cm');
    add('hangBack', 'Hips towards target at impact', m.shift, 14, 70, dirn(m.shift, 'forward', 'back'), '7 cm or more');
    add('headFwd', 'Head at impact', m.headFwd, -40, 20, dirn(m.headFwd, 'forward', 'back'), 'within 10 cm');
    add('level', 'Side bend at impact', m.side, 5, 40, tiltText(m.side), '5° or more away from the target');
    add('brace', 'Lead leg at impact', m.legImp, 150, 181, deg(m.legImp), '150° or straighter');
    add('wing', 'Lead arm past the ball', m.armExt, 138, 181, deg(m.armExt), '138° or straighter');
  } else {
    const s = SETUP.spine.r[club] || SETUP.spine.r.iron, n = SETUP.knee.r[club] || SETUP.knee.r.iron;
    add('spine', 'Forward bend at address', m.spine, s[0], s[1], deg(m.spine), s[0] + ' to ' + s[1] + '°');
    add('knee', 'Knee flex at address', m.knee, n[0], n[1], deg(m.knee), n[0] + ' to ' + n[1] + '°');
    add('standUp', 'Posture lost by impact', m.spineLoss, -25, 10, m.spineLoss > 1 ? deg(m.spineLoss) : 'held', '10° or less');
    add('earlyExt', 'Hips towards the ball', m.hipsIn, -40, 10, dirn(m.hipsIn, 'in', 'back'), 'within 5 cm');
  }
  add('lift', 'Head height at impact', m.headLift, -25, 9, dirn(m.headLift, 'up', 'down'), 'no more than 5 cm up');
  add('dip', 'Head drop at the top', m.headDrop, -25, 14, dirn(m.headDrop, 'down', 'up'), 'no more than 7 cm down');
  add('tempo', 'Tempo, back to down', m.tempo, 1.7, 5.6, (m.tempo || 0).toFixed(1) + ' : 1', 'tour about 3 to 4 : 1');
  if (m.finishHeld != null) out.push({ k: 'finish', label: 'Finish', v: +m.finishHeld, lo: 1, hi: 1, ok: !!m.finishHeld, text: m.finishHeld ? 'held' : 'fell out of it', aim: 'hold until it lands' });
  return out;
}

/* ---------- what to draw for a fault ---------- */
// Returns {bad:[joint ids], bones:[[a,b]], marks:[...], anchor:{x,y}} in the same pixels as the frames.
// Marks: zone {p, r} where it should be, arrow {a, b} from where it is to where it should be, line {a, b} the target line.
export const leadIds = sign => sign > 0 ? { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 } : { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 };
export const trailIds = sign => leadIds(-sign);
export function drawingFor(k, sw, an, i) {
  const P = sw.frames[i] && sw.frames[i].P, A = sw.frames[sw.keys.address].P; if (!P || !A) return null;
  const fa = features(A, true), f = features(P, true); if (!fa || !f) return null;
  const T = fa.torso, L = leadIds(an.sign), nose = P[0], n0 = A[0], out = { bad: [], bones: [], marks: [], anchor: null };
  const headTo = p => { out.bad = [0]; out.marks.push({ type: 'zone', p, r: T * 0.17 }, { type: 'arrow', a: nose, b: p }); out.anchor = nose; };
  const hipTo = x => { out.bad = [23, 24]; out.bones = [[23, 24]]; out.marks.push({ type: 'line', a: { x, y: f.hp.y - T * 0.55 }, b: { x, y: f.hp.y + T * 0.75 } }, { type: 'arrow', a: f.hp, b: { x, y: f.hp.y } }); out.anchor = f.hp; };
  const spineTo = deg => { const s = Math.sign(f.sh.x - f.hp.x) || an.sign, r = deg * Math.PI / 180, b = { x: f.hp.x + s * Math.sin(r) * T * 1.25, y: f.hp.y - Math.cos(r) * T * 1.25 }; out.bad = [11, 12]; out.bones = [[11, 23], [12, 24]]; out.marks.push({ type: 'line', a: f.hp, b }, { type: 'arrow', a: f.sh, b: { x: f.hp.x + (b.x - f.hp.x) * 0.8, y: f.hp.y + (b.y - f.hp.y) * 0.8 } }); out.anchor = f.sh; };
  const midRange = q => { const r = SETUP[q].r[sw.club] || SETUP[q].r.iron; return (r[0] + r[1]) / 2; };
  switch (k) {
    case 'headBack': case 'headFwd': case 'lift': case 'dip': headTo({ x: n0.x, y: n0.y }); break;
    case 'sway': case 'c_sway': case 'earlyExt': hipTo(fa.hp.x); break;
    case 'hangBack': hipTo(fa.hp.x + (an.view === 'face' ? an.sign : 0) * T * 0.22); break;
    case 'standUp': spineTo(fa.spine); break;
    case 'spine_lo': case 'spine_hi': spineTo(midRange('spine')); break;
    case 'knee_lo': case 'knee_hi': out.bad = [25, 26]; out.bones = [[23, 25], [25, 27], [24, 26], [26, 28]]; out.anchor = P[L.kn]; break;
    case 'c_set': case 'c_back': { // the whole body should be over, or ahead of, this line
      const body = q => (q.sh.x + q.hp.x) / 2, x = (k === 'c_set' ? (P[27].x + P[28].x) / 2 : body(fa)) + an.sign * T * 0.06, y = (f.sh.y + f.hp.y) / 2;
      out.bad = [11, 12, 23, 24]; out.bones = [[11, 23], [12, 24]]; out.marks.push({ type: 'line', a: { x, y: f.sh.y - T * 0.1 }, b: { x, y: Math.max(P[27].y, P[28].y) } }, { type: 'arrow', a: { x: body(f), y }, b: { x, y } }); out.anchor = { x: body(f), y }; break;
    }
    case 'stance_lo': case 'stance_hi': case 'c_wide': {
      const w = scaleOf(A, an.view, fa.sh, fa.torso) * 0.8 * (k === 'c_wide' ? 0.75 : midRange('stance')) / 2, c = mid(P[27], P[28]), y = Math.max(P[27].y, P[28].y);
      out.bad = [27, 28]; out.bones = [[25, 27], [26, 28]];
      for (const s of [-1, 1]) out.marks.push({ type: 'line', a: { x: c.x + s * w, y: y - T * 0.28 }, b: { x: c.x + s * w, y: y + T * 0.14 } });
      out.anchor = { x: c.x, y }; break;
    }
    case 'reverse': case 'level': { const r = (k === 'level' ? 12 : 4) * Math.PI / 180, b = { x: f.hp.x - an.sign * Math.sin(r) * T * 1.25, y: f.hp.y - Math.cos(r) * T * 1.25 }; out.bad = [11, 12]; out.bones = [[11, 23], [12, 24]]; out.marks.push({ type: 'line', a: f.hp, b }, { type: 'arrow', a: f.sh, b: { x: f.hp.x + (b.x - f.hp.x) * 0.8, y: f.hp.y + (b.y - f.hp.y) * 0.8 } }); out.anchor = f.sh; break; }
    case 'brace': { const h = P[L.hip], q = P[L.an]; out.bad = [L.kn]; out.bones = [[L.hip, L.kn], [L.kn, L.an]]; out.marks.push({ type: 'line', a: h, b: q }); out.anchor = P[L.kn]; break; }
    case 'c_ball': { const b = sw.ball || { x: (P[27].x + P[28].x) / 2, y: Math.max(P[27].y, P[28].y) + T * 0.3 }, z = { x: (P[27].x + P[28].x) / 2, y: b.y }; out.marks.push({ type: 'zone', p: z, r: T * 0.12 }, { type: 'arrow', a: b, b: z }, { type: 'dot', p: b }); out.anchor = b; break; }
    case 'ball_lo': case 'ball_hi': { const t = P[trailIds(an.sign).an], l = P[L.an], r = BALL[sw.club] || BALL.iron, b = sw.ball || { x: (t.x + l.x) / 2, y: Math.max(t.y, l.y) + T * 0.3 }, z = { x: t.x + (l.x - t.x) * (r[0] + r[1]) / 2, y: b.y }; out.marks.push({ type: 'zone', p: z, r: T * 0.12 }, { type: 'arrow', a: b, b: z }, { type: 'dot', p: b }); out.anchor = b; break; }
    case 'wing': case 'c_scoop': {
      const s = P[L.sh], e = P[L.el], w = P[L.wr], len = dist(s, e) + dist(e, w), d = dist(s, w) || 1;
      out.bad = [L.el]; out.bones = [[L.sh, L.el], [L.el, L.wr]]; out.marks.push({ type: 'line', a: s, b: { x: s.x + (w.x - s.x) / d * len, y: s.y + (w.y - s.y) / d * len } }); out.anchor = e; break;
    }
    case 'finish': out.bad = [L.kn, L.an, L.hip]; out.bones = [[L.hip, L.kn], [L.kn, L.an]]; out.anchor = P[L.kn]; break;
    default: out.bad = [15, 16]; out.anchor = f.hands;
  }
  return out;
}

/* ---------- compare two swings ---------- */
// Map a frame position in one swing to the same moment in the other, position by position.
export function mapPos(p, ka, kb, na, nb) {
  const A = [0, ...PHASES.map(k => ka[k]), na - 1], B = [0, ...PHASES.map(k => kb[k]), nb - 1];
  for (let i = 1; i < A.length; i++) if (p <= A[i] || i === A.length - 1) { const d = A[i] - A[i - 1]; return clamp(B[i - 1] + (d > 0 ? (p - A[i - 1]) / d : 0) * (B[i] - B[i - 1]), 0, nb - 1); }
  return nb - 1;
}
// Body shape at one frame, in terms that hold for any size of golfer, any distance and either hand.
export function shape(sw, an, i) {
  const P = sw.frames[i] && sw.frames[i].P, A = sw.frames[sw.keys.address].P; if (!P || !A) return null;
  const f = features(P, true), a = features(A, true); if (!f || !a || !f.hands) return null;
  const s = an.sign, T = a.torso, L = leadIds(s), R = trailIds(s), o = {};
  if (ok(P, 0) && ok(A, 0)) { o.headX = (P[0].x - A[0].x) * s / T * 100; o.headY = (A[0].y - P[0].y) / T * 100; }
  o.hipX = (f.hp.x - a.hp.x) * s / T * 100;
  o.spine = Math.atan2((f.sh.x - f.hp.x) * s, f.hp.y - f.sh.y) * 180 / Math.PI;
  o.hands = (f.hp.y - f.hands.y) / T * 100;
  if (ok(P, L.sh, L.el, L.wr)) o.leadArm = ang(P[L.sh], P[L.el], P[L.wr]);
  if (ok(P, R.sh, R.el, R.wr)) o.trailArm = ang(P[R.sh], P[R.el], P[R.wr]);
  if (ok(P, L.hip, L.kn, L.an)) o.leadKnee = ang(P[L.hip], P[L.kn], P[L.an]);
  if (ok(P, R.hip, R.kn, R.an)) o.trailKnee = ang(P[R.hip], P[R.kn], P[R.an]);
  if (an.view === 'face') o.shTilt = Math.atan2((P[R.sh].y - P[L.sh].y), Math.abs(P[L.sh].x - P[R.sh].x) || 1) * 180 / Math.PI;
  return o;
}
// tol = a difference this big is worth mentioning. Joints are what gets highlighted.
const TERMS = {
  headX: { tol: 9, phases: ['top', 'delivery', 'impact'], j: () => [0], name: 'Head', say: v => place(v, 'towards the target', 'away from the target'), dtl: v => place(v, 'towards the ball', 'away from the ball') },
  headY: { tol: 9, phases: ['top', 'impact'], j: () => [0], name: 'Head height', say: v => place(v, 'up', 'down') },
  hipX: { tol: 8, phases: ['top', 'delivery', 'impact'], j: () => [23, 24], name: 'Hips', say: v => place(v, 'towards the target', 'away from the target'), dtl: v => place(v, 'towards the ball', 'away from the ball') },
  spine: { tol: 8, phases: ['address', 'top', 'impact'], j: () => [11, 12], name: 'Upper body lean', say: v => Math.round(Math.abs(v)) + '° ' + (v >= 0 ? 'towards the target' : 'away from the target'), dtl: v => Math.round(Math.abs(v)) + '° over the ball' },
  hands: { tol: 22, phases: ['top'], j: () => [15, 16], name: 'Hand height', say: v => cm(v) + ' cm ' + (v >= 0 ? 'above' : 'below') + ' the hips' },
  leadArm: { tol: 18, face: true, phases: ['impact'], j: L => [L.el], name: 'Lead arm', say: v => arm(v) },
  trailArm: { tol: 25, face: true, phases: ['impact'], j: (L, R) => [R.el], name: 'Trail arm', say: v => arm(v) },
  leadKnee: { tol: 14, phases: ['address', 'top', 'impact'], j: L => [L.kn], name: 'Lead knee', say: v => arm(v) },
  trailKnee: { tol: 14, phases: ['address', 'top', 'impact'], j: (L, R) => [R.kn], name: 'Trail knee', say: v => arm(v) },
  shTilt: { tol: 9, phases: ['address', 'impact'], j: () => [11, 12], name: 'Shoulder tilt', say: v => Math.round(Math.abs(v)) + '° ' + (v >= 0 ? 'trail side low' : 'lead side low') }
};
const place = (v, p, n) => cm(v) < 1 ? 'has not moved' : cm(v) + ' cm ' + (v > 0 ? p : n);
const arm = v => Math.round(v) + '°' + (v > 165 ? ', straight' : '');
export function compare(me, anMe, pro, anPro) {
  const out = [];
  if (anMe.view !== anPro.view) return out;
  for (const ph of PHASES) {
    const a = shape(me, anMe, me.keys[ph]), b = shape(pro, anPro, pro.keys[ph]); if (!a || !b) continue;
    for (const [k, t] of Object.entries(TERMS)) {
      if (!t.phases.includes(ph) || t.face && anMe.view !== 'face' || // arms hide behind the body from down the line
         !Number.isFinite(a[k]) || !Number.isFinite(b[k])) continue;
      const d = a[k] - b[k], say = anMe.view === 'dtl' && t.dtl || t.say;
      out.push({ k, phase: ph, name: t.name, me: a[k], pro: b[k], d, score: Math.abs(d) / t.tol, big: Math.abs(d) >= t.tol, meText: say(a[k]), proText: say(b[k]), joints: t.j(leadIds(anMe.sign), trailIds(anMe.sign)) });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}
// Lay the pro's body over yours: same hip point at address, same torso length, flipped if they swing the other way.
export function overlayPose(pro, anPro, j, me, anMe) {
  const P = pro.frames[Math.round(j)] && pro.frames[Math.round(j)].P, a = features(pro.frames[pro.keys.address].P, true), b = features(me.frames[me.keys.address].P, true);
  if (!P || !a || !b) return null;
  // scale on leg plus torso height, which is steadier than the torso alone, and stand them on the same spot
  const foot = (s, f) => { const q = s.frames[s.keys.address].P; return { x: f.hp.x, y: Math.max(q[27] ? q[27].y : 0, q[28] ? q[28].y : 0) }; };
  const fa = foot(pro, a), fb = foot(me, b), k = (fb.y - b.sh.y) / ((fa.y - a.sh.y) || 1), flip = anPro.sign * anMe.sign, out = [];
  for (const i of JOINTS) { const p = P[i]; if (!p) continue; const id = flip < 0 && i ? (i % 2 ? i + 1 : i - 1) : i; out[id] = { x: fb.x + (p.x - fa.x) * k * flip, y: fb.y + (p.y - fa.y) * k, v: p.v }; }
  return out;
}

/* ---------- small storage format ---------- */
export const packPoses = (frames, w, h) => frames.map(f => f.P ? JOINTS.map(i => { const p = f.P[i] || { x: 0, y: 0, v: 0 }; return Math.round(p.x / w * 2000) + ' ' + Math.round(p.y / h * 2000) + ' ' + Math.round(clamp(p.v, 0, 1) * 9); }).join(' ') : '').join(';');
export const unpackPoses = (str, w, h) => str.split(';').map(row => { if (!row) return null; const v = row.split(' ').map(Number), P = []; JOINTS.forEach((i, n) => { P[i] = { x: v[n * 3] / 2000 * w, y: v[n * 3 + 1] / 2000 * h, v: v[n * 3 + 2] / 9 }; }); return P; });

export { features };
