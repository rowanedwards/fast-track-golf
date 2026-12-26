// The fix loop: find one problem, drill it, prove it is fixed on video, move to the next one.
// Pure logic, no DOM. The state is never saved as such: it is worked out from the saved swings plus the few things
// Rowan tapped (acts), so deleting or re-measuring a swing, or opening the app on another phone, always gives the same answer.
import { SETUP, BALL, TORSO_CM } from './coach.mjs';
import { CHIP, chipPart } from './chip.mjs';
import { DRILLS } from './drills.mjs';
export { DRILLS };

export const NEED = 3, WINDOW = 4;      // fixed = clean in 3 of the last 4 swings that could show it, the latest one included
const SWAP = 5;                         // this many misses without getting closer brings out the other drill
export const STUBBORN = 10;             // after this many misses, say it needs another pair of eyes
const REST = 14 * 864e5;                // a skipped problem is left alone for two weeks

// rnd is picked so the number shown never disagrees with the verdict: 5.2 cm against a 5 cm limit reads 6 when it is a miss, not 5
const way = (p, n) => (v, rnd) => { const c = rnd(Math.abs(v) / 100 * TORSO_CM); return c < 1 ? 'steady' : c + ' cm ' + (v > 0 ? p : n); };
const tilt = v => Math.abs(v) < 1 ? 'upright' : Math.round(Math.abs(v)) + '° ' + (v > 0 ? 'away from the target' : 'towards the target');
const deg = (v, rnd) => rnd(v) + '°', times = v => v.toFixed(2) + '× shoulders', ratio = v => v.toFixed(1) + ' : 1';
// How each problem is measured. m = the number, max or min = where it stops being a problem (same limits as coach.mjs),
// view = the only camera angle that can show it, when there is one.
export const GAUGE = {
  headBack: { m: 'headBack', view: 'face', max: 28, say: way('back', 'forward'), aim: 'within 14 cm' },
  sway: { m: 'sway', view: 'face', max: 14, say: way('back', 'forward'), aim: 'within 7 cm' },
  hangBack: { m: 'shift', view: 'face', min: 14, say: way('forward', 'back'), aim: '7 cm forward or more' },
  headFwd: { m: 'headFwd', view: 'face', max: 20, say: way('forward', 'back'), aim: 'within 10 cm' },
  reverse: { m: 'lean', view: 'face', min: -6, say: tilt, aim: 'upright, or away from the target' },
  level: { m: 'side', view: 'face', min: 5, say: tilt, aim: '5° or more away from the target' },
  wing: { m: 'armExt', view: 'face', min: 138, say: deg, aim: '138° or straighter' },
  brace: { m: 'legImp', view: 'face', min: 150, say: deg, aim: '150° or straighter' },
  standUp: { m: 'spineLoss', view: 'dtl', max: 10, say: (v, rnd) => v > 1 ? deg(v, rnd) + ' lost' : 'held', aim: '10° or less' },
  earlyExt: { m: 'hipsIn', view: 'dtl', max: 10, say: way('in', 'back'), aim: 'within 5 cm' },
  lift: { m: 'headLift', max: 9, say: way('up', 'down'), aim: 'no more than 4 cm up' },
  dip: { m: 'headDrop', max: 14, say: way('down', 'up'), aim: 'no more than 7 cm down' },
  tempoFast: { m: 'tempo', min: 1.7, say: ratio, aim: 'about 3 to 4 : 1' },
  tempoSlow: { m: 'tempo', max: 5.6, say: ratio, aim: 'about 3 to 4 : 1' },
  finish: { m: 'finishHeld', min: 1, say: v => v ? 'held' : 'fell out of it', aim: 'hold until it lands' }
};
for (const [k, view, say] of [['stance', 'face', times], ['spine', 'dtl', deg], ['knee', 'dtl', deg]]) {
  const r = c => SETUP[k].r[c] || SETUP[k].r.iron, aim = c => r(c)[0] + ' to ' + r(c)[1] + (k === 'stance' ? '×' : '°');
  GAUGE[k + '_lo'] = { m: k, view, min: c => r(c)[0], say, aim }; GAUGE[k + '_hi'] = { m: k, view, max: c => r(c)[1], say, aim };
}
const spot = v => Math.round(v * 100) + '% of the way to your lead foot', ball = c => BALL[c] || BALL.iron, bAim = c => ball(c).map(v => Math.round(v * 100)).join(' to ') + '%';
GAUGE.ball_lo = { m: 'ball', view: 'face', min: c => ball(c)[0], say: spot, aim: bAim }; GAUGE.ball_hi = { m: 'ball', view: 'face', max: c => ball(c)[1], say: spot, aim: bAim };
for (const [k, g] of Object.entries(CHIP)) GAUGE[k] = { m: g.m, view: 'face', chip: true, max: g.max, min: g.min, say: g.say, aim: g.aim, span: g.span };
export const isChip = r => r.club === 'chip';
const of = (x, club) => typeof x === 'function' ? x(club) : x;

// How far past the limit fills the red half of the meter. off: 0 = very good, 0.5 = the limit, 1 = a long way out.
const SPAN = { headBack: 20, sway: 16, shift: 20, headFwd: 20, lean: 12, side: 12, armExt: 40, legImp: 35, spineLoss: 16, hipsIn: 16, headLift: 14, headDrop: 18, tempo: 2, stance: 0.5, spine: 14, knee: 20, ball: 0.35 };

// Did this swing show the problem? null when it cannot tell: wrong camera angle, or that part was not visible.
export function judge(rec, k) {
  const g = GAUGE[k], an = rec && rec.an; if (!g || !an || !!g.chip !== isChip(rec) || g.view && an.view !== g.view) return null; // a full swing says nothing about a chipping problem, or the other way round
  let v = an.m[g.m]; if (typeof v === 'boolean') v = +v; if (!Number.isFinite(v)) return null;
  const gap = g.max != null ? v - of(g.max, rec.club) : of(g.min, rec.club) - v; // how far outside the limit
  const clean = !an.faults.some(f => f.k === k), rnd = g.max != null ? clean ? Math.floor : Math.ceil : clean ? Math.round : Math.floor, span = g.span || SPAN[g.m];
  return { id: rec.id, at: rec.at, v, gap, clean, text: g.say(v, rnd), aim: of(g.aim, rec.club), off: span ? Math.max(clean ? 0.04 : 0.54, Math.min(clean ? 0.46 : 0.96, 0.5 + gap / span / 2)) : null };
}

const day = t => new Date(t).toDateString();
const cleanIn = tries => tries.slice(-WINDOW).filter(t => t.clean).length;
const isFixed = tries => tries.length > 0 && tries[tries.length - 1].clean && cleanIn(tries) >= NEED;

// swings: saved records {id, at, club, tracked, an, ai}. acts: [{at, type: 'pick' | 'skip' | 'drill', k, id}].
// Returns {cur, done, notes}. notes[swing id] says what that swing meant for the problem being worked on at the time.
// Chips and full swings are two separate jobs, so each has its own problem to work on. chip picks which one.
export function build(swings, acts = [], chip = null) {
  if (chip != null) { swings = swings.filter(r => isChip(r) === chip); acts = acts.filter(a => !!GAUGE[a.k]?.chip === chip); }
  const S = swings.filter(r => r.tracked && r.an), byId = new Map(S.map(r => [r.id, r]));
  const ev = [...S.map(r => ({ at: r.at, r })), ...acts.map(a => ({ at: a.at, a }))].sort((x, y) => x.at - y.at || (x.r ? -1 : 1));
  // One problem at a time for each camera angle, because one angle cannot check the other. cur is the one for the angle filmed last,
  // so filming only face on never leads to a dead end.
  const by = { face: null, dtl: null }, st = { cur: null, done: [], notes: {} }, parked = {}; let last = null, ang = 'face';
  const recent = { face: [], dtl: [] };
  const start = (k, r, at, back, why) => {
    const t = r && judge(r, k); by[ang] = { k, at, from: r ? r.id : null, view: ang, tries: t ? [t] : [], drills: [], level: 0, misses: 0, mark: t ? t.gap : null, back: !!back, why: why || null };
  };
  const next = (r, at) => { // the next problem to work on, seen in this swing
    const slip = st.done.find(d => { const j = d.slip && judge(r, d.k); return j && !j.clean; }); if (slip) { st.done.splice(st.done.indexOf(slip), 1); start(slip.k, r, at, true); return; }
    const free = r.an.faults.map(f => f.k).filter(k => GAUGE[k] && !(parked[k] > at - REST) && !st.done.some(d => d.k === k) && by.face?.k !== k && by.dtl?.k !== k && judge(r, k));
    if (free.length) { const D = diagnose(r, recent[ang], free), d = D.find(x => r.ai && x.k === r.ai.fault) || D[0]; start(d.k, r, at, false, d); } // Claude has seen the pictures, so its pick wins
  };
  for (const { at, a, r } of ev) {
    if (a) {
      if (!GAUGE[a.k]) continue;
      if (a.type === 'pick') { const r = byId.get(a.id) || null; ang = GAUGE[a.k].view || (r ? r.an.view : ang); delete parked[a.k]; st.done = st.done.filter(d => d.k !== a.k); if (by[ang]?.k !== a.k) start(a.k, r && judge(r, a.k) ? r : null, at); }
      else if (a.type === 'skip') { parked[a.k] = at; if (by[ang]?.k === a.k) { by[ang] = null; if (last && last.an.view === ang) next(last, at); } }
      else if (a.type === 'drill' && by[ang]?.k === a.k) by[ang].drills.push(at);
      continue;
    }
    last = r; ang = r.an.view; recent[ang].push(r);
    for (const d of st.done) { // keep an eye on what was fixed: a good swing on another day proves it stuck, two bad in three brings it back
      const j = judge(r, d.k); if (!j) continue; d.since.push(j.clean);
      if (j.clean && day(at) !== day(d.at)) d.held = true;
      if (d.since.slice(-3).filter(x => !x).length >= 2) { d.held = false; }
      d.slip = !j.clean && d.since.slice(-3).filter(x => !x).length >= 2; // clean again means it is not slipping
    }
    // A problem either angle can show, such as tempo, moves to the angle he is filming now instead of being left behind.
    const o = ang === 'face' ? 'dtl' : 'face', j0 = !by[ang] && by[o] && !GAUGE[by[o].k].view && judge(r, by[o].k);
    if (j0 && !j0.clean) { by[ang] = by[o]; by[ang].view = ang; by[o] = null; }
    const c = by[ang]; let note;
    if (!c) { next(r, at); const n = by[ang]; note = n ? { kind: n.back ? 'back' : 'new', k: n.k } : { kind: 'none' }; }
    else {
      const j = judge(r, c.k);
      if (!j) note = { kind: 'blind', k: c.k, view: c.view };
      else {
        const prev = c.tries[c.tries.length - 1]; c.tries.push(j);
        if (!j.clean) { // no closer after a run of misses: try the other drill
          if (c.mark == null) c.mark = j.gap;
          if (++c.misses >= SWAP) { const near = c.tries.filter(t => !t.clean).slice(-3), g = near.reduce((s, t) => s + t.gap, 0) / near.length; if (!(g < c.mark * 0.6)) c.level++; c.misses = 0; c.mark = g; }
        }
        note = { kind: j.clean ? 'clean' : 'still', k: c.k, prev, first: c.tries[0] };
        if (isFixed(c.tries)) {
          const bad = c.tries.filter(t => !t.clean);
          st.done.unshift({ k: c.k, at, from: c.at, tries: c.tries.length, first: bad[0] || c.tries[0], last: j, drills: c.drills.length, once: bad.length < 2 && !c.drills.length, held: false, slip: false, since: [] });
          by[ang] = null; next(r, at); note = { kind: 'fixed', k: c.k, prev, once: st.done.find(d => d.k === c.k)?.once, next: by[ang] ? by[ang].k : null };
        }
        Object.assign(note, { try: j, clean: cleanIn(c.tries), tries: c.tries.slice() });
      }
    }
    if (note.kind === 'new' || note.kind === 'back') Object.assign(note, { try: by[ang].tries[0] || null, clean: 0, tries: by[ang].tries.slice() });
    st.notes[r.id] = note;
  }
  st.cur = by[ang];
  if (st.cur) Object.assign(st.cur, { clean: cleanIn(st.cur.tries), bad: st.cur.tries.filter(t => !t.clean).length, last: st.cur.tries[st.cur.tries.length - 1] || null });
  return st;
}

/* ---------- drills ---------- */
// what it costs him: why the problem is worth fixing
export const COST = {
  stance_lo: 'It is hard to stay balanced.', stance_hi: 'Your hips cannot turn.', spine_lo: 'Your arms have no room to swing.', spine_hi: 'You have to stand up to reach the ball.',
  knee_lo: 'You end up standing up as you hit.', knee_hi: 'Your arms have to do all the work.', headBack: 'You hit the ground before the ball.', sway: 'You have to slide back again to find the ball, so you hit the ground or the top of it.',
  hangBack: 'You hit the ground first, or the top of the ball.', headFwd: 'The club chops down and the ball flies off to the side.', lift: 'You hit the top of the ball.', dip: 'You have to come back up again before you hit it.',
  ball_lo: 'The club chops down on it, and the ball flies off to the side.', ball_hi: 'The club is on its way up, so you hit the top of the ball.', reverse: 'You fall backwards as you hit, so the shot is weak.', level: 'The club chops across the ball, so it curves or goes off line.',
  wing: 'You lose distance and the ball flies off to the side.', brace: 'You have nothing to push against, so you lose distance.', standUp: 'You hit a different part of the club each time.', earlyExt: 'Your arms get stuck, so the ball goes anywhere.',
  tempoFast: 'Your arms take over and the timing goes.', tempoSlow: 'It is hard to do the same way twice.', finish: 'If you wobble at the end, you were wobbling when you hit it.',
  ...chipPart(g => g.cost)
};
// What tends to cause what. One fault often sets off the others, so the first in the chain is the one to work on.
// This is ordinary coaching logic, not a study: it only ever chooses between faults that were actually measured.
export const LEADS_TO = {
  stance_lo: ['finish'], stance_hi: ['hangBack'], ball_hi: ['headFwd', 'level'], spine_hi: ['standUp', 'lift', 'earlyExt'], knee_lo: ['lift', 'standUp', 'earlyExt'],
  reverse: ['hangBack', 'wing', 'finish'], sway: ['headBack', 'hangBack', 'lift'], headBack: ['hangBack'], dip: ['lift', 'standUp'], tempoFast: ['headFwd', 'level', 'finish'],
  hangBack: ['brace', 'wing', 'lift', 'finish'], level: ['wing'], earlyExt: ['lift'], standUp: ['lift'],
  c_set: ['c_sway', 'c_back', 'c_scoop'], c_wide: ['c_sway', 'c_back'], c_ball: ['c_back', 'c_scoop'], c_sway: ['c_back', 'c_scoop'], c_back: ['c_scoop']
};
const RECENT = 4, HEAD = ['headBack', 'headFwd']; // the head usually follows the body, so it only leads when nothing else is close
// Weigh every fault in this swing: how bad and how often over the last few, plus half of what it is likely setting off.
export function diagnose(r, recent = [r], free = r.an.faults.map(f => f.k)) {
  const R = recent.slice(-RECENT), sevIn = (x, k) => (x.an.faults.find(f => f.k === k) || {}).sev || 0;
  const own = k => { const J = R.filter(x => judge(x, k)); return J.length ? J.reduce((t, x) => t + sevIn(x, k), 0) / J.length : 0; };
  return free.map(k => { const also = (LEADS_TO[k] || []).filter(e => sevIn(r, e) && judge(r, e)), J = R.filter(x => judge(x, k)); return { k, also, seen: J.filter(x => sevIn(x, k)).length, of: J.length, score: own(k) * (HEAD.includes(k) && free.some(x => !HEAD.includes(x)) ? 0.5 : 1) + 0.5 * also.reduce((t, e) => t + own(e), 0) }; }).sort((a, b) => b.score - a.score);
}
// Left and right are easier than lead and trail. hand: 'R' swings right-handed, so the left side leads.
// Only in front of a body part, so 'this can lead to a slice' stays as it is.
const SIDE = /\b(lead|trail)(?= (?:foot|feet|leg|thigh|hip|knee|heel|toe|ankle|arm|elbow|hand|wrist|shoulder|chest|side|pocket|back pocket|cheek|one)\b)/gi;
export const sided = (t, hand = 'R') => String(t).replace(SIDE, w => { const o = (w.toLowerCase() === 'lead') === (hand !== 'L') ? 'left' : 'right'; return w === w.toUpperCase() ? o.toUpperCase() : w[0] === w[0].toUpperCase() ? o[0].toUpperCase() + o.slice(1) : o; });
export const handOf = swings => { const s = swings.filter(r => r.an && r.an.sign).slice(0, 10); return s.length && s.filter(r => r.an.sign < 0).length > s.length / 2 ? 'L' : 'R'; };
export const drillFor = cur => { const d = DRILLS[cur.k]; return d[cur.level % d.length]; };
