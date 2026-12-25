// The fix loop: find one problem, drill it, prove it is fixed on video, move to the next one.
// Pure logic, no DOM. The state is never saved as such: it is worked out from the saved swings plus the few things
// Rowan tapped (acts), so deleting or re-measuring a swing, or opening the app on another phone, always gives the same answer.
import { FAULTS, SETUP, BALL, TORSO_CM } from './coach.mjs';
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
const of = (x, club) => typeof x === 'function' ? x(club) : x;

// Did this swing show the problem? null when it cannot tell: wrong camera angle, or that part was not visible.
export function judge(rec, k) {
  const g = GAUGE[k], an = rec && rec.an; if (!g || !an || g.view && an.view !== g.view) return null;
  let v = an.m[g.m]; if (typeof v === 'boolean') v = +v; if (!Number.isFinite(v)) return null;
  const gap = g.max != null ? v - of(g.max, rec.club) : of(g.min, rec.club) - v; // how far outside the limit
  const clean = !an.faults.some(f => f.k === k), rnd = g.max != null ? clean ? Math.floor : Math.ceil : clean ? Math.round : Math.floor;
  return { id: rec.id, at: rec.at, v, gap, clean, text: g.say(v, rnd), aim: of(g.aim, rec.club) };
}

const day = t => new Date(t).toDateString();
const cleanIn = tries => tries.slice(-WINDOW).filter(t => t.clean).length;
const isFixed = tries => tries.length > 0 && tries[tries.length - 1].clean && cleanIn(tries) >= NEED;

// swings: saved records {id, at, club, tracked, an, ai}. acts: [{at, type: 'pick' | 'skip' | 'drill', k, id}].
// Returns {cur, done, notes}. notes[swing id] says what that swing meant for the problem being worked on at the time.
export function build(swings, acts = []) {
  const S = swings.filter(r => r.tracked && r.an), byId = new Map(S.map(r => [r.id, r]));
  const ev = [...S.map(r => ({ at: r.at, r })), ...acts.map(a => ({ at: a.at, a }))].sort((x, y) => x.at - y.at || (x.r ? -1 : 1));
  // One problem at a time for each camera angle, because one angle cannot check the other. cur is the one for the angle filmed last,
  // so filming only face on never leads to a dead end.
  const by = { face: null, dtl: null }, st = { cur: null, done: [], notes: {} }, parked = {}; let last = null, ang = 'face';
  const start = (k, r, at, back) => {
    const t = r && judge(r, k); by[ang] = { k, at, from: r ? r.id : null, view: ang, tries: t ? [t] : [], drills: [], level: 0, misses: 0, mark: t ? t.gap : null, back: !!back };
  };
  const next = (r, at) => { // the next problem to work on, seen in this swing
    const slip = st.done.find(d => d.slip && judge(r, d.k)); if (slip) { st.done.splice(st.done.indexOf(slip), 1); start(slip.k, r, at, true); return; }
    const free = r.an.faults.map(f => f.k).filter(k => GAUGE[k] && !(parked[k] > at - REST) && !st.done.some(d => d.k === k) && by.face?.k !== k && by.dtl?.k !== k && judge(r, k));
    if (free.length) start(r.ai && free.includes(r.ai.fault) ? r.ai.fault : free[0], r, at); // Claude has seen the pictures, so its pick wins
  };
  for (const { at, a, r } of ev) {
    if (a) {
      if (!GAUGE[a.k]) continue;
      if (a.type === 'pick') { const r = byId.get(a.id) || null; ang = GAUGE[a.k].view || (r ? r.an.view : ang); delete parked[a.k]; st.done = st.done.filter(d => d.k !== a.k); if (by[ang]?.k !== a.k) start(a.k, r && judge(r, a.k) ? r : null, at); }
      else if (a.type === 'skip') { parked[a.k] = at; if (by[ang]?.k === a.k) { by[ang] = null; if (last && last.an.view === ang) next(last, at); } }
      else if (a.type === 'drill' && by[ang]?.k === a.k) by[ang].drills.push(at);
      continue;
    }
    last = r; ang = r.an.view;
    for (const d of st.done) { // keep an eye on what was fixed: a good swing on another day proves it stuck, two bad in three brings it back
      const j = judge(r, d.k); if (!j) continue; d.since.push(j.clean);
      if (j.clean && day(at) !== day(d.at)) d.held = true;
      if (d.since.slice(-3).filter(x => !x).length >= 2) { d.slip = true; d.held = false; }
    }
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
  stance_lo: 'A narrow base makes it hard to stay balanced when you swing hard.', stance_hi: 'Feet too wide apart stop your hips turning through.',
  spine_lo: 'Standing tall leaves no room for your arms, so the club swings around you and the strike moves about.', spine_hi: 'Bent over this far, you have to stand up on the way down to make room.',
  knee_lo: 'Squatting at the start usually ends in standing up at the ball.', knee_hi: 'Stiff legs stop your hips turning, so your arms do all the work.',
  headBack: 'The low point moves back with your head, so you catch the ground first or thin it.', sway: 'Slide back and you have to slide forward by exactly the same amount to find the ball. That is where fat and thin shots come from.',
  hangBack: 'The club bottoms out behind the ball: fat, thin, and high weak irons.', headFwd: 'Getting ahead of the ball steepens the club and leaves the face open.',
  lift: 'Your chest comes up and the club comes with it: thin shots and toe strikes.', dip: 'Go down and you have to come back up by the same amount before the ball.',
  ball_lo: 'You hit down on it too steeply and push it, or catch it thin.', ball_hi: 'The club is already coming up when it gets there: thin, or heavy behind it.',
  reverse: 'Your weight goes the wrong way, so you fall back through the ball. Fat, thin and weak.', level: 'Your chest lunges over it, the club comes down steep and across: pulls, slices and deep divots.',
  wing: 'The arm folds to save the shot, so the face stays open and you lose distance.', brace: 'Nothing to hit against, so you lose speed and the low point moves around.', standUp: 'Losing your posture changes the distance to the ball mid-swing, so the strike wanders across the face.',
  earlyExt: 'Your hips take the space your arms need. You get stuck, then block it, flip it or catch the heel.',
  tempoFast: 'There is no time to finish the backswing, so your arms take over from the top.', tempoSlow: 'A long slow backswing with a sudden hit is hard to repeat.', finish: 'If you cannot hold it, you were off balance at the ball too.'
};
export const drillFor = cur => { const d = DRILLS[cur.k]; return d[cur.level % d.length]; };
