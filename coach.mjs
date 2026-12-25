// Live swing coach: turns a stream of body landmarks into swing events and one coaching cue.
// Pure logic, no DOM. Landmarks are MediaPipe Pose indices, in pixels: [{x,y,v}] (v = visibility 0..1).
// All distances are measured in "torso lengths" (shoulder centre to hip centre) so they hold at any camera distance.

export const TORSO_CM = 50; // rough adult torso length, used only to show friendly centimetres

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const seen = (P, ...ix) => ix.every(i => P[i] && P[i].v > 0.45 && Number.isFinite(P[i].x) && Number.isFinite(P[i].y));
const angAt = (a, b, c) => {
  const x1 = a.x - b.x, y1 = a.y - b.y, x2 = c.x - b.x, y2 = c.y - b.y;
  return Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / ((Math.hypot(x1, y1) * Math.hypot(x2, y2)) || 1)))) * 180 / Math.PI;
};
const tiltV = (lo, hi) => Math.atan2(Math.abs(hi.x - lo.x), lo.y - hi.y) * 180 / Math.PI;
const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

// The size of the golfer. Face on, the torso looks short when the golfer bends over, so use shoulder to ankle height instead: 2.8 torsos on tour players.
export function scaleOf(P, view, sh, torso) {
  const an = view === 'face' && seen(P, 27, 28) ? ((P[27].y + P[28].y) / 2 - sh.y) / 2.8 : 0;
  return an > torso * 0.75 && an < torso * 1.8 ? an : torso;
}

export function features(P, loose = false) {
  if (!P || !seen(P, 11, 12, 23, 24)) return null;
  const sh = mid(P[11], P[12]), hp = mid(P[23], P[24]), torso = dist(sh, hp);
  if (!(torso > 12)) return null;
  const w = [15, 16].filter(i => P[i] && Number.isFinite(P[i].x) && (loose || P[i].v > 0.35));
  const hands = w.length ? { x: mean(w.map(i => P[i].x)), y: mean(w.map(i => P[i].y)) } : null;
  return {
    sh, hp, torso, hands,
    wristGap: w.length === 2 ? dist(P[15], P[16]) / torso : null,
    nose: P[0] && P[0].v > 0.35 ? { x: P[0].x, y: P[0].y } : null,
    shW: Math.abs(P[11].x - P[12].x) / torso,
    spine: tiltV(hp, sh),
    feet: seen(P, 27, 28)
  };
}

// Approximate address ranges from mainstream coaching guides. 2D phone video: a guide, not a ruler.
export const SETUP = {
  stance: { n: 'Stance width', r: { driver: [1.1, 1.85], iron: [0.9, 1.6], wedge: [0.75, 1.45] }, lo: ['Stance is narrow.', 'Widen your feet a touch.'], hi: ['Stance is wide.', 'Bring your feet in a touch.'] },
  spine: { n: 'Forward bend', r: { driver: [24, 42], iron: [28, 46], wedge: [30, 50] }, lo: ['You are standing too upright.', 'Hinge more from the hips, chest over the ball.'], hi: ['You are bent over too far.', 'Stand a little taller.'] },
  knee: { n: 'Knee flex', r: { driver: [140, 170], iron: [140, 170], wedge: [140, 170] }, lo: ['Too much knee bend.', 'Straighten your legs slightly.'], hi: ['Legs are locked straight.', 'Soften your knees.'] }
};

// Where the ball sits between the feet: 0 = trail ankle, 1 = lead ankle. Tour irons measured 0.37 to 0.86 on video.
export const BALL = { driver: [0.6, 1.15], iron: [0.3, 0.95], wedge: [0.2, 0.8] };
// what = what happened, cue = what to feel next swing, good = said when it is fixed
export const FAULTS = {
  stance_lo: { w: 1.2, what: SETUP.stance.lo[0], cue: SETUP.stance.lo[1], good: 'Stance width is good.' },
  stance_hi: { w: 1.2, what: SETUP.stance.hi[0], cue: SETUP.stance.hi[1], good: 'Stance width is good.' },
  spine_lo: { w: 1.2, what: SETUP.spine.lo[0], cue: SETUP.spine.lo[1], good: 'Posture is good.' },
  spine_hi: { w: 1.2, what: SETUP.spine.hi[0], cue: SETUP.spine.hi[1], good: 'Posture is good.' },
  knee_lo: { w: 1.0, what: SETUP.knee.lo[0], cue: SETUP.knee.lo[1], good: 'Knee flex is good.' },
  knee_hi: { w: 1.0, what: SETUP.knee.hi[0], cue: SETUP.knee.hi[1], good: 'Knee flex is good.' },
  headBack: { w: 1.0, what: 'Your head moved back, away from the ball.', cue: 'Keep your head still and turn around it.', good: 'Head stayed steady.' },
  sway: { w: 1.0, what: 'Your hips slid sideways instead of turning.', cue: 'Turn your trail hip behind you. Do not slide.', good: 'Hips turned without sliding.' },
  hangBack: { w: 1.1, what: 'Your weight stayed on your trail foot.', cue: 'Push into your lead foot as you swing down.', good: 'Weight got forward.' },
  headFwd: { w: 0.9, what: 'Your head moved past the ball before you hit it.', cue: 'Keep your head behind the ball as you hit.', good: 'Head stayed behind the ball.' },
  lift: { w: 1.0, what: 'You stood up as you hit the ball.', cue: 'Keep your chest down until the ball has gone.', good: 'You stayed down through it.' },
  dip: { w: 0.8, what: 'Your head dropped down as you swung back.', cue: 'Stay tall as you turn back.', good: 'Head height stayed level.' },
  standUp: { w: 1.1, what: 'Your body lifted up on the way down.', cue: 'Keep your chest over the ball as you hit.', good: 'You kept your shape.' },
  earlyExt: { w: 1.1, what: 'Your hips pushed in towards the ball.', cue: 'Keep your bottom back, as if it is against a wall.', good: 'Hips stayed back.' },
  ball_lo: { w: 1.2, what: 'The ball is too close to your trail foot.', cue: 'Move the ball towards your lead foot.', good: 'Ball position is good.' },
  ball_hi: { w: 1.2, what: 'The ball is too close to your lead foot.', cue: 'Move the ball back towards the middle.', good: 'Ball position is good.' },
  reverse: { w: 1.1, what: 'You leaned towards the target at the top of your swing.', cue: 'At the top, feel your chest over your trail leg.', good: 'You stayed behind it at the top.' },
  level: { w: 1.0, what: 'Your chest got too far over the ball as you hit.', cue: 'Trail shoulder goes down and under.', good: 'Your chest stayed in the right place.' },
  wing: { w: 0.8, what: 'Your lead arm bent just after the ball.', cue: 'Long arms after the ball. Reach for the target.', good: 'Long arms after the ball.' },
  brace: { w: 0.7, what: 'Your lead leg stayed bent as you hit.', cue: 'Push the ground away with your lead foot as you hit.', good: 'Your lead leg got long.' },
  tempoFast: { w: 0.5, what: 'You rushed that one.', cue: 'Smooth back. Count one, two, then hit.', good: 'Smooth swing.' },
  tempoSlow: { w: 0.4, what: 'You went back slowly, then rushed down.', cue: 'One smooth speed, back and through.', good: 'Smooth swing.' },
  finish: { w: 0.45, what: 'You lost your balance at the end.', cue: 'Hold your finish on your lead foot until the ball lands.', good: 'Balanced finish.' }
};

export function setupCheck(P, view, club, T) {
  const out = {};
  if (view === 'face') {
    if (seen(P, 11, 12, 27, 28) && Math.abs(P[11].x - P[12].x) > 4) out.stance = Math.abs(P[27].x - P[28].x) / (T ? T * 0.8 : Math.abs(P[11].x - P[12].x)); // shoulders are 0.8 of a torso wide, and that is steadier than measuring them
  } else {
    const f = features(P);
    if (f) out.spine = f.spine;
    const kn = [[23, 25, 27], [24, 26, 28]].filter(t => seen(P, ...t)).map(t => angAt(P[t[0]], P[t[1]], P[t[2]]));
    if (kn.length) out.knee = mean(kn);
  }
  const faults = [];
  for (const k of Object.keys(out)) {
    const [lo, hi] = SETUP[k].r[club] || SETUP[k].r.iron, v = out[k], span = hi - lo;
    if (v < lo) faults.push({ k: k + '_lo', sev: (lo - v) / (span * 0.35) });
    else if (v > hi) faults.push({ k: k + '_hi', sev: (v - hi) / (span * 0.35) });
  }
  return { m: out, faults };
}

export class Coach {
  constructor(on) { this.on = on || (() => {}); this.club = 'iron'; this.history = []; this.focus = null; this.reset(); }
  reset() { this.state = 'idle'; this.win = []; this.addr = null; this.sw = null; this.lost = 0; this.hint = ''; }
  setState(s) { if (s !== this.state) { this.state = s; this.on('state', s); } }

  // Feed one frame. t in seconds (monotonic), P landmarks or null when nobody is seen.
  push(t, P) {
    const swinging = this.state === 'back' || this.state === 'down' || this.state === 'follow';
    const f = features(P, swinging);
    const fr = { t, P, f };
    if (swinging) return this.track(fr);
    this.win.push(fr);
    while (this.win.length && t - this.win[0].t > 0.65) this.win.shift();
    if (!f) { this.lost++; if (this.lost > 8) { this.addr = null; this.setHint(P ? 'Turn so I can see your shoulders and hips' : 'Step into view'); this.setState('idle'); } return; }
    this.lost = 0;
    if (!f.feet) this.setHint('Move back so I can see your feet');
    else if (!f.hands) this.setHint('I cannot see your hands');
    const still = this.stillAddress();
    if (still) { this.addr = still; this.setHint(''); if (this.state !== 'armed') { this.setState('armed'); this.on('armed', still); } return; }
    if (this.state !== 'armed' || !this.addr) { if (f.feet && f.hands) this.setHint('Take your address and pause for a moment'); return; }
    const a = this.addr;
    if (dist(f.hp, a.hp) / a.torso > 0.5) { this.addr = null; this.setState('idle'); return; }
    if (!f.hands) return;
    const d = dist(f.hands, a.hands) / a.torso;
    if (d < 0.1) a.tNear = t;
    if (d > 0.3) {
      this.sw = { addr: a, tStart: a.tNear ?? a.t, frames: this.win.filter(x => x.t >= (a.tNear ?? a.t) - 0.4), peak: null, tEnter: t };
      this.setState('back'); this.track(fr, true);
    }
  }
  setHint(h) { if (h !== this.hint) { this.hint = h; this.on('hint', h); } }

  stillAddress() {
    const w = this.win;
    if (w.length < 5 || w[w.length - 1].t - w[0].t < 0.45) return null;
    if (!w.every(x => x.f && x.f.hands && x.f.feet)) return null;
    const T = mean(w.map(x => x.f.torso));
    const hx = mean(w.map(x => x.f.hands.x)), hy = mean(w.map(x => x.f.hands.y));
    const px = mean(w.map(x => x.f.hp.x)), py = mean(w.map(x => x.f.hp.y));
    if (w.some(x => Math.hypot(x.f.hands.x - hx, x.f.hands.y - hy) > 0.07 * T || Math.hypot(x.f.hp.x - px, x.f.hp.y - py) > 0.05 * T)) return null;
    const last = w[w.length - 1], shW = mean(w.map(x => x.f.shW)), spine = mean(w.map(x => x.f.spine));
    const view = shW >= 0.38 ? 'face' : 'dtl';
    const relY = (hy - py) / T, relX = (hx - px) / T;
    if (relY < -0.12 || relY > 1.1) return null;            // hands hang at or below the hips
    const gaps = w.map(x => x.f.wristGap).filter(g => g != null);
    if (gaps.length && mean(gaps) > 0.5) return null;        // hands together on the grip
    if (view === 'face' ? Math.abs(relX) > 0.55 : spine < 10) return null;
    const nz = w.filter(x => x.f.nose);
    return {
      t: last.t, tNear: last.t, torso: T, view, hands: { x: hx, y: hy }, hp: { x: px, y: py },
      sh: { x: mean(w.map(x => x.f.sh.x)), y: mean(w.map(x => x.f.sh.y)) },
      nose: nz.length ? { x: mean(nz.map(x => x.f.nose.x)), y: mean(nz.map(x => x.f.nose.y)) } : null,
      spine, P: last.P
    };
  }

  abort(to = 'idle') { this.sw = null; this.win = []; if (to === 'idle') this.addr = null; this.setState(to); }

  track(fr, first) {
    const s = this.sw, a = s.addr, t = fr.t;
    if (!first) s.frames.push(fr);
    const f = fr.f;
    if (!f || !f.hands) { s.gap = (s.gap || 0) + 1; if (this.state !== 'follow' && s.gap > 10) this.abort(); else if (this.state === 'follow' && t > s.impact.t + 1.5) this.finish(); return; }
    s.gap = 0;
    const d = dist(f.hands, a.hands) / a.torso, rise = (a.hands.y - f.hands.y) / a.torso;
    if (this.state === 'back') {
      if (!s.peak || rise > s.peak.rise) s.peak = { fr, rise };
      if (t - s.tStart > 4) return this.abort();
      if (d < 0.12 && s.peak.rise < 0.8 && t - s.tEnter > 0.25) return this.abort('armed'); // waggle
      if (s.peak.rise >= 0.8 && rise < s.peak.rise - 0.15) { s.top = s.peak.fr; s.min = { fr, d }; this.setState('down'); }
    } else if (this.state === 'down') {
      if (d < s.min.d) s.min = { fr, d };
      if ((d > s.min.d + 0.25 && s.min.d < 0.8) || t - s.top.t > 0.8) {
        if (s.min.d >= 0.8) return this.abort();
        s.impact = s.min.fr; this.setState('follow'); this.on('impact');
      }
    } else if (this.state === 'follow') {
      if (t > s.impact.t + 1.5) this.finish();
    }
  }

  finish() {
    const s = this.sw; this.sw = null; this.win = []; this.addr = null;
    let r = null;
    try { r = this.analyse(s); } catch (e) { r = null; }
    this.setState('idle');
    if (!r) return;
    r.say = this.chooseCue(r);
    this.history.push(r);
    this.on('swing', r);
  }

  analyse(s) {
    const a = s.addr, T = scaleOf(s.addr.P, s.addr.view, s.addr.sh, s.addr.torso), top = s.top, imp = s.impact, view = a.view, club = this.club;
    const backDir = Math.sign(top.f.hands.x - a.hands.x) || 1, tg = -backDir; // tg: image direction of the target
    const near = (fr, n = 1) => { const i = s.frames.indexOf(fr); return s.frames.slice(Math.max(0, i - n), i + n + 1).filter(x => x.f); };
    const avgPt = (frs, key) => { const v = frs.map(x => x.f[key]).filter(Boolean); return v.length ? { x: mean(v.map(p => p.x)), y: mean(v.map(p => p.y)) } : null; };
    const pct = v => v / T * 100;
    const m = {}, faults = [];
    const add = (k, sev) => { if (sev > 0) faults.push({ k, sev: sev * FAULTS[k].w }); };

    // timing: refine impact where the hands cross their address position (face-on)
    let tImp = imp.t;
    if (view === 'face') {
      const fr = s.frames.filter(x => x.t > top.t && x.f && x.f.hands);
      for (let i = 1; i < fr.length; i++) {
        const p = (fr[i - 1].f.hands.x - a.hands.x) * backDir, q = (fr[i].f.hands.x - a.hands.x) * backDir;
        if (p > 0 && q <= 0) { tImp = fr[i - 1].t + (fr[i].t - fr[i - 1].t) * p / (p - q || 1); break; }
      }
    }
    const back = top.t - s.tStart, down = Math.max(0.05, tImp - top.t);
    m.back = back; m.down = down; m.tempo = back / down;
    if (m.tempo < 1.7 && back < 0.6) add('tempoFast', (1.7 - m.tempo) / 0.5 + 0.3);
    else if (m.tempo > 5.6) add('tempoSlow', (m.tempo - 5.6) / 1.2 + 0.3);

    const topN = near(top), impN = near(imp);
    const headTop = avgPt(topN, 'nose'), headImp = avgPt(impN, 'nose'), hipTop = avgPt(topN, 'hp'), hipImp = avgPt(impN, 'hp');

    if (a.nose && headImp) {
      m.headLift = pct(a.nose.y - headImp.y);                      // + = head came up
      if (m.headLift > 9) add('lift', (m.headLift - 9) / 6 + 0.4);
      if (headTop) { m.headDrop = pct(headTop.y - a.nose.y); if (m.headDrop > 14) add('dip', (m.headDrop - 14) / 8 + 0.3); }
    }
    if (view === 'face') {
      // limits sit just outside what 11 tour swings filmed face on measured with this same tracker
      if (a.nose && headTop) { m.headBack = pct((headTop.x - a.nose.x) * backDir); if (m.headBack > 28) add('headBack', (m.headBack - 28) / 8 + 0.4); }
      if (a.nose && headImp) { m.headFwd = pct((headImp.x - a.nose.x) * tg); if (m.headFwd > 20) add('headFwd', (m.headFwd - 20) / 8 + 0.4); }
      if (hipTop) { m.sway = pct((hipTop.x - a.hp.x) * backDir); if (m.sway > 14) add('sway', (m.sway - 14) / 7 + 0.4); }
      if (hipImp) { m.shift = pct((hipImp.x - a.hp.x) * tg); if (m.shift < 14) add('hangBack', (14 - m.shift) / 9 + 0.3); }
      const behind = frs => mean(frs.map(x => Math.atan2((x.f.hp.x - x.f.sh.x) * tg, x.f.hp.y - x.f.sh.y) * 180 / Math.PI)); // upper body tilt away from the target
      m.lean = behind(topN); if (m.lean < -6) add('reverse', (-6 - m.lean) / 6 + 0.4);
      m.side = behind(impN); if (m.side < 5) add('level', (5 - m.side) / 6 + 0.4);
      const lead = (a.P[11].x - a.P[12].x) * tg > 0 ? [11, 13, 15, 23, 25, 27] : [12, 14, 16, 24, 26, 28], L = (P, ix) => ix.every(i => P && P[i] && P[i].v > 0.55) ? angAt(P[ix[0]], P[ix[1]], P[ix[2]]) : null;
      const best = v => { v = v.filter(x => x != null); return v.length ? Math.max(...v) : undefined; };
      m.legImp = best(s.frames.filter(x => x.t >= imp.t - 0.02 && x.t <= imp.t + 0.12).map(x => L(x.P, lead.slice(3)))); if (m.legImp < 150) add('brace', (150 - m.legImp) / 15 + 0.3);
      const ext = s.frames.find(x => x.t > imp.t && x.f && x.f.hands && (x.f.hands.x - a.hands.x) * tg > T * 0.85); // hands out past the ball
      if (ext && ext.t < imp.t + 0.25) { m.armExt = best(near(ext).map(x => L(x.P, lead.slice(0, 3)))); m.extT = ext.t; if (m.armExt < 138) add('wing', (138 - m.armExt) / 18 + 0.3); }
      const feet = a.P[lead[5]].x - a.P[lead[5] === 27 ? 28 : 27].x;
      if (a.ball && Math.abs(feet) > T * 0.3) { m.ball = (a.ball.x - a.P[lead[5] === 27 ? 28 : 27].x) / feet; const b = BALL[club] || BALL.iron; if (m.ball < b[0]) add('ball_lo', (b[0] - m.ball) / 0.15 + 0.3); else if (m.ball > b[1]) add('ball_hi', (m.ball - b[1]) / 0.15 + 0.3); }
    } else {
      const spImp = mean(impN.map(x => x.f.spine));
      m.spineAddr = a.spine; m.spineLoss = a.spine - spImp;        // + = stood up
      if (m.spineLoss > 10) add('standUp', (m.spineLoss - 10) / 7 + 0.4);
      const ball = Math.sign(a.hands.x - a.hp.x) || 1;
      if (hipImp) { m.hipsIn = pct((hipImp.x - a.hp.x) * ball); if (m.hipsIn > 10) add('earlyExt', (m.hipsIn - 10) / 7 + 0.4); }
    }
    // finish: balanced and still about a second after the strike
    const late = s.frames.filter(x => x.t >= imp.t + 0.9 && x.f && x.f.hands);
    if (late.length >= 3) {
      const hx = late.map(x => x.f.hands.x), hy = late.map(x => x.f.hands.y), px = late.map(x => x.f.hp.x);
      const range = v => Math.max(...v) - Math.min(...v);
      m.finishHeld = Math.hypot(range(hx), range(hy)) / T < 0.35 && range(px) / T < 0.15 && (a.hands.y - mean(hy)) / T > 0.5;
      if (!m.finishHeld) add('finish', 0.8);
    } // too few frames to tell: leave it unmeasured, never call it a fault

    const su = setupCheck(a.P, view, club, T);
    Object.assign(m, su.m);
    for (const f of su.faults) add(f.k, Math.min(2.5, f.sev + 0.3));
    faults.sort((x, y) => y.sev - x.sev);
    return { at: Date.now(), view, club, m, faults, keys: { start: s.tStart, top: top.t, impact: imp.t, end: s.frames[s.frames.length - 1].t }, tg, ref: { nose: a.nose, hp: a.hp } };
  }

  // One priority at a time: stay on the same fault until it is fixed twice in the last three swings.
  chooseCue(r) {
    const has = k => r.faults.some(f => f.k === k);
    const F = FAULTS;
    if (this.focus) {
      const k = this.focus;
      if (has(k)) return { k, kind: 'still', title: F[k].cue, sub: F[k].what, speak: 'Again. ' + F[k].cue };
      const recent = this.history.slice(-2).filter(h => !h.faults.some(f => f.k === k)).length + 1;
      if (recent < 2) return { k, kind: 'better', title: 'Better. Do that again.', sub: F[k].good, speak: 'Better. ' + F[k].good + ' Do that again.' };
      this.focus = null;
      const next = r.faults[0];
      if (!next) return { k: null, kind: 'fixed', title: 'That is fixed. Good swing.', sub: F[k].good, speak: 'That is fixed. Good swing.' };
      this.focus = next.k;
      return { k: next.k, kind: 'new', title: F[next.k].cue, sub: F[k].good + ' Next: ' + F[next.k].what, speak: 'That is fixed. Next. ' + F[next.k].what + ' ' + F[next.k].cue };
    }
    const top = r.faults[0];
    if (!top) return { k: null, kind: 'good', title: 'Good swing. Same again.', sub: 'Nothing stood out.', speak: 'Good swing. Same again.' };
    this.focus = top.k;
    return { k: top.k, kind: 'new', title: F[top.k].cue, sub: F[top.k].what, speak: F[top.k].what + ' ' + F[top.k].cue };
  }
}
