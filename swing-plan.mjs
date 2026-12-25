// The fix loop: find one problem, drill it, prove it is fixed on video, move to the next one.
// Pure logic, no DOM. The state is never saved as such: it is worked out from the saved swings plus the few things
// Rowan tapped (acts), so deleting or re-measuring a swing, or opening the app on another phone, always gives the same answer.
import { FAULTS, SETUP, BALL, TORSO_CM } from './coach.mjs';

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
  tempoFast: { m: 'tempo', min: 1.7, say: ratio, aim: 'about 3 : 1' },
  tempoSlow: { m: 'tempo', max: 5.6, say: ratio, aim: 'about 3 : 1' },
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
// Two drills for each swing problem. The second comes out if the first is not moving the number.
const OFF = '5 slow swings, no ball', HALF = '5 half shots with a short iron', FULL = '5 normal shots, thinking only about this';
const setup = (name, kit, steps, feel) => [{ name, kit, steps, feel, sets: ['Set up and step away, 5 times', '5 half shots, checking your setup every time', '5 normal shots, checking your setup every time'] }];
const stance = setup('Club across the shoulders', 'A spare club', ['Hold a club flat across the front of your shoulders.', 'Set your feet so your heels sit just inside each shoulder for an iron, a little wider for driver.', 'Drop the club down to the ground to check, then step in and match it.'], 'Balanced, as if someone could push you and you would not move');
const ballAt = setup('Two clubs on the ground', 'Two spare clubs', ['Lay one club along your toe line, pointing at the target.', 'Lay the other across it, from the ball towards your feet. It shows where the ball really sits.', 'Irons: just ahead of the middle. Driver: inside your lead heel. Wedge: middle.'], 'Same spot every time, before you look at the target');
const spine = setup('Club down your back', 'A spare club', ['Hold a club along your spine, touching the back of your head and your tailbone.', 'Push your backside back until your chest is over your toes. Keep the club touching both spots.', 'Let your arms hang straight down and take your grip there.'], 'Arms hanging loose from the shoulders');
const knee = setup('Lock and unlock', 'Nothing', ['Stand to the ball with your legs straight.', 'Tip forward from the hips, legs still straight.', 'Now just unlock your knees. That is all the bend you need.'], 'Weight under your laces, legs ready to jump');
export const DRILLS = {
  stance_lo: stance, stance_hi: stance, ball_lo: ballAt, ball_hi: ballAt, spine_lo: spine, spine_hi: spine, knee_lo: knee, knee_hi: knee,
  headBack: [
    { name: 'Head on the wall', kit: 'A wall', find: 'golf head against wall drill sway', steps: ['No club. Bend into your golf posture with your forehead resting lightly on a wall. Fold your arms across your chest.', 'Turn your shoulders back slowly. Your forehead stays on the same spot.', 'Turn through the same way, then step away and copy it with a club.'], feel: 'Turning around a pole, not leaning on it', sets: ['10 slow turns at the wall, no club', HALF, FULL] },
    { name: 'Feet together', kit: 'Nothing', find: 'golf feet together drill balance', steps: ['Set up with your feet almost touching.', 'Make a half swing. If your head drifts, you will lose your balance straight away.', 'Widen to your normal stance and keep the same quiet head.'], feel: 'Head balanced over the ball', sets: ['5 slow half swings, feet together, no ball', '5 half shots, feet together', FULL] }],
  sway: [
    { name: 'Miss the stick', kit: 'An alignment stick or your bag', find: 'golf sway drill alignment stick outside trail hip', steps: ['Stand a stick or your bag just outside your trail hip, almost touching.', 'Turn back. Your hip goes behind you and never bumps it.', 'Pause at the top for a second, then swing through.'], feel: 'Trail back pocket turning behind you', sets: [OFF, HALF, FULL] },
    { name: 'Ball under the trail foot', kit: 'A golf ball', find: 'golf sway drill ball under trail foot', steps: ['Put a ball under the outside edge of your trail foot, by the little toe.', 'Turn back and keep the pressure on the inside of that foot.', 'If you slide, your foot rolls over the ball and you will feel it at once.'], feel: 'Pressure on the inside of your trail foot', sets: [OFF, HALF, 'Take the ball away: 5 normal shots with the same feel'] }],
  hangBack: [
    { name: 'Step drill', kit: 'Nothing', find: 'golf step drill weight shift', steps: ['Start with your feet almost together.', 'Swing back. As your hands reach the top, take a small step to the target with your lead foot.', 'Swing through and finish with all your weight on that foot.'], feel: 'Step, then swing. Like throwing a ball', sets: [OFF, '5 half shots with the step', '5 normal shots, no step, same feel'] },
    { name: 'Walk through it', kit: 'Nothing', find: 'golf walk through drill weight transfer', steps: ['Set up as normal and hit a three-quarter shot.', 'Let your trail foot come off the ground and step past the ball towards the target.', 'If you cannot walk through, your weight was still on the back foot.'], feel: 'Walking after your ball', sets: [OFF.replace('swings', 'swings, walking through'), '5 half shots, walking through', '5 normal shots, holding your finish on the lead foot'] }],
  headFwd: [
    { name: 'Chest behind the ball', kit: 'Nothing', find: 'golf stay behind the ball drill', steps: ['Set up as normal and look at the back of the ball.', 'Swing at half speed and keep looking at that spot after the ball has gone.', 'Your chest gets there, your head does not go past it.'], feel: 'See the ground where the ball was', sets: [OFF, HALF, FULL] },
    { name: 'Lead foot back', kit: 'Nothing', find: 'golf closed stance drill stay behind ball', steps: ['Set up, then pull your trail foot back half a step.', 'Swing at half speed. You cannot lunge forward from there.', 'Go back to your normal stance with the same feel.'], feel: 'Swing past your chin', sets: [OFF, HALF, FULL] }],
  lift: [
    { name: 'Stop at the ball', kit: 'Nothing', find: 'golf impact position drill stay down', steps: ['Swing down slowly and stop where the ball would be.', 'Check that your chest is still over the ball, then hold it for two seconds.', 'Carry on through from there without coming up.'], feel: 'Chest covering the ball', sets: [OFF.replace('swings', 'swings, stopping at the ball'), HALF, FULL] },
    { name: 'Brush the grass', kit: 'Nothing, or a tee', find: 'golf brush the ground drill low point', steps: ['No ball. Pick a spot on the mat just ahead of where the ball would be.', 'Swing and brush that spot. Listen for the same sound each time.', 'Put a ball down and brush the same spot after it.'], feel: 'Brush the mat after the ball', sets: ['10 brushes, no ball', HALF, FULL] }],
  dip: [
    { name: 'Eyes level', kit: 'Nothing', find: 'golf head dropping backswing drill', steps: ['Face a wall or the screen and pick a line at eye height.', 'Fold your arms, bend into posture and turn back slowly.', 'The line stays at the same height the whole way.'], feel: 'Same height all the way back', sets: ['10 slow turns, no club', HALF, FULL] },
    { name: 'Feet together', kit: 'Nothing', find: 'golf feet together drill balance', steps: ['Set up with your feet almost touching.', 'Make a half swing, turning around a tall spine.', 'Widen to your normal stance and keep the same height.'], feel: 'Tall and turning', sets: ['5 slow half swings, feet together, no ball', '5 half shots, feet together', FULL] }],
  reverse: [
    { name: 'Chest over the trail leg', kit: 'Nothing', find: 'golf reverse spine angle drill', steps: ['No club. Cross your arms on your chest and take your posture.', 'Turn back until your shirt buttons are over your trail thigh.', 'Hold it for two seconds, then turn through to the target.'], feel: 'Loaded into the inside of your trail leg', sets: ['10 slow turns, no club', HALF, FULL] },
    { name: 'Lead heel up', kit: 'Nothing', find: 'golf lead heel lift backswing drill weight shift', steps: ['Swing back and let your lead heel come off the ground.', 'Feel your weight move into the inside of your trail foot.', 'Plant the lead heel to start down, then swing through.'], feel: 'Heel up, heel down, hit', sets: [OFF, HALF, 'Heel stays down: 5 normal shots with the same feel'] }],
  level: [
    { name: 'Hand down the leg', kit: 'Nothing', find: 'golf side bend impact drill trail shoulder down', steps: ['No club. Take your posture with your trail hand on the outside of your trail thigh.', 'Move your hips to the target and slide that hand down towards your knee.', 'Your chest now points behind the ball. That is the shape to hit from.'], feel: 'Trail shoulder under, not out', sets: ['10 slow ones, no club', HALF, FULL] },
    { name: 'Trail arm only', kit: 'A short iron', find: 'golf trail arm only drill', steps: ['Hold a short iron in your trail hand only, gripped down.', 'Make small waist-high swings, throwing the club under and out to the target.', 'Put your lead hand back on and keep the same shape.'], feel: 'Skimming a stone', sets: ['10 small swings, trail arm only, no ball', HALF, FULL] }],
  wing: [
    { name: 'Glove under the arm', kit: 'A glove or towel', find: 'golf chicken wing drill towel under lead arm', steps: ['Tuck a glove under your lead armpit.', 'Swing waist high to waist high and keep it there all the way.', 'Let your chest turn through. If you stop turning, the arm folds.'], feel: 'Chest carries the arms through', sets: [OFF.replace('swings', 'waist-high swings'), '5 waist-high shots', 'Glove out: 5 normal shots'] },
    { name: 'Stop long', kit: 'A short iron', find: 'golf extension through impact drill stop', steps: ['Hit a half shot and stop with the club waist high past the ball.', 'Check that both arms are long and the club points at the target.', 'If the lead arm is bent, do it again slower.'], feel: 'Shake hands with the target', sets: [OFF.replace('swings', 'swings, stopping long'), '5 half shots, stopping long', FULL] }],
  brace: [
    { name: 'Push off the lead foot', kit: 'Nothing', find: 'golf lead leg straighten impact drill ground force', steps: ['Swing back, then step your weight into your lead foot.', 'As you hit, push the ground away so that leg gets long.', 'Finish standing tall on it.'], feel: 'Jump off the lead foot without leaving the ground', sets: [OFF, HALF, FULL] },
    { name: 'Step drill', kit: 'Nothing', find: 'golf step drill weight shift', steps: ['Start with your feet almost together.', 'As your hands reach the top, take a small step to the target.', 'Land, push up on that leg and swing through.'], feel: 'Step, push, swing', sets: [OFF, '5 half shots with the step', '5 normal shots, no step, same feel'] }],
  standUp: [
    { name: 'Backside on the bag', kit: 'Your bag or a chair', find: 'golf keep posture drill chair backside', steps: ['Stand a bag or chair behind you so it just touches your backside.', 'Swing back slowly. Your trail cheek stays on it.', 'Swing down. Your lead cheek takes over and stays on it until the ball has gone.'], feel: 'Chest down, backside back', sets: [OFF, HALF, FULL] },
    { name: 'Arms crossed reset', kit: 'Nothing', find: 'golf maintain spine angle drill arms crossed', steps: ['Cross your arms on your chest and bend into posture.', 'Turn back, then through, keeping your chest pointed at the ground.', 'Stop at the ball. If you have stood up, start again.'], feel: 'Chest looking at the ball', sets: ['10 slow turns, no club', 'Waist-high swings: 5 shots', FULL] }],
  earlyExt: [
    { name: 'Backside on the bag', kit: 'Your bag or a chair', find: 'golf early extension chair drill', steps: ['Stand a bag or chair behind you so it just touches your backside.', 'Turn back. Your trail hip pushes into it.', 'Start down and swap: your lead hip goes back into it as you turn through. Never lose contact.'], feel: 'Lead back pocket goes back, not at the ball', sets: [OFF, HALF, FULL] },
    { name: 'Trail hip deep', kit: 'A golf ball', find: 'golf early extension trail foot pressure drill', steps: ['Put a ball under the outside front of your trail foot.', 'Turn back slowly and use that pressure to send your trail hip behind you.', 'Swing through and keep the room you made between your hips and the ball.'], feel: 'Room for your arms to swing through', sets: [OFF, '5 small punch shots', FULL] }],
  tempoFast: [
    { name: 'One, two, hit', kit: 'Nothing', find: 'golf tempo drill 3 to 1', steps: ['Say "one" as the club starts and "two" as you reach the top.', 'Say "hit" at the ball.', 'Same count for a wedge and a driver.'], feel: 'Finish the backswing before you start down', sets: [OFF.replace('slow swings', 'swings, counting out loud'), HALF, FULL] },
    { name: 'Pause at the top', kit: 'Nothing', find: 'golf pause at the top drill', steps: ['Swing back and stop for a full second.', 'Start down from your feet, then swing through.', 'Shrink the pause until it is barely there.'], feel: 'Quiet at the top', sets: [OFF.replace('swings', 'swings with the pause'), '5 half shots with the pause', FULL] }],
  tempoSlow: [
    { name: 'Three without stopping', kit: 'Nothing', find: 'golf continuous swing drill tempo', steps: ['Swing back and through three times without stopping.', 'Let the club swing itself. No pause at either end.', 'Step in and hit one at the same pace.'], feel: 'One smooth pace', sets: ['5 lots of three, no ball', HALF, FULL] },
    { name: 'One, two, hit', kit: 'Nothing', find: 'golf tempo drill 3 to 1', steps: ['Say "one" as the club starts and "two" as you reach the top.', 'Say "hit" at the ball.', 'If you run out of count, your backswing is too slow.'], feel: 'Keep the club moving', sets: [OFF.replace('slow swings', 'swings, counting out loud'), HALF, FULL] }],
  finish: [
    { name: 'Hold for three', kit: 'Nothing', find: 'golf hold your finish balance drill', steps: ['Swing at three-quarter speed.', 'Finish with your belt buckle at the target and only your trail toe down.', 'Count to three before you move.'], feel: 'Posing for a photo', sets: [OFF.replace('swings', 'swings, holding each one'), '5 half shots, holding each one', '5 normal shots, holding until it lands'] },
    { name: 'Feet together', kit: 'Nothing', find: 'golf feet together drill balance', steps: ['Set up with your feet almost touching.', 'Hit at a speed that lets you stay on your feet.', 'Widen your stance and keep that speed.'], feel: 'Only as fast as you can balance', sets: ['5 slow half swings, feet together, no ball', '5 half shots, feet together', '5 normal shots, holding until it lands'] }]
};
export const drillFor = cur => { const d = DRILLS[cur.k]; return d[cur.level % d.length]; };
