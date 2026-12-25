// node --test engine.test.mjs. Simulated swings with known faults, so every rule is checked without a video.
import test from 'node:test'; import assert from 'node:assert/strict';
import { findSwing, samplePlan, slowFactor, keyFrames, analyse, compare, overlayPose, mapPos, packPoses, unpackPoses, drawingFor, shape, FAULT_PHASE, FAULT_NAMES } from './swing-engine.mjs';
import { FAULTS } from './coach.mjs'; import { build, judge, drillFor, DRILLS, COST, GAUGE, NEED } from './swing-plan.mjs';
const S = u => u * u * (3 - 2 * u), lerp = (a, b, u) => a + (b - a) * S(Math.max(0, Math.min(1, u)));
// Face-on golfer, target on the right. T = torso 100 px.
export function golfer({ sway = 0, shift = 24, headBack = 4, headFwd = -2, lift = 0, slow = 1, start = 1, scale = 1, flip = 1, finishHigher = true, rehearsal = false, ox = 300 } = {}) {
  const at = tt => {
    let t = tt / slow - start; if (rehearsal) t = t < 3 ? t * 0.45 : t - 3;
    const B = 0.8, D = 0.27, F = 0.6; let hx, hy, hip, nx, ny;
    const top = [-75, -150], fin = [70, finishHigher ? -185 : -120];
    if (t < 0) { hx = 0; hy = 20; hip = 0; nx = 0; ny = 0; }
    else if (t < B) { const u = t / B; hx = lerp(0, top[0], u); hy = lerp(20, top[1], u); hip = lerp(0, -sway, u); nx = lerp(0, -headBack, u); ny = 0; }
    else if (t < B + D) { const u = (t - B) / D; hx = lerp(top[0], 8, u); hy = lerp(top[1], 18, u); hip = lerp(-sway, shift, u); nx = lerp(-headBack, headFwd, u); ny = lerp(0, -lift, u); }
    else { const u = (t - B - D) / F; hx = lerp(8, fin[0], u); hy = lerp(18, fin[1], u); hip = lerp(shift, shift + 8, u); nx = lerp(headFwd, 20, u); ny = lerp(-lift, -8, u); }
    const p = (x, y) => ({ x: ox + x * scale * flip, y: 300 + y * scale, v: 0.95 }), P = [], sh = hip * 0.4;
    const lead = flip > 0 ? 0 : 1, id = (l, r) => lead ? [r, l] : [l, r];
    const put = ([a, b], A, Bb) => { P[a] = p(...A); P[b] = p(...Bb); };
    P[0] = p(nx, -135 + ny); put(id(11, 12), [22 + sh, -98], [-22 + sh, -94]); put(id(23, 24), [15 + hip, 0], [-15 + hip, 0]);
    put(id(15, 16), [hx + 2, hy], [hx - 2, hy + 3]); put(id(13, 14), [(22 + sh + hx) / 2, (-98 + hy) / 2], [(-22 + sh + hx) / 2 - 8, (-94 + hy) / 2]);
    put(id(25, 26), [20 + hip * .5, 70], [-20 + hip * .5, 70]); put(id(27, 28), [24, 140], [-24, 140]); put(id(29, 30), [24, 146], [-24, 146]); put(id(31, 32), [30, 148], [-30, 148]);
    return P;
  };
  const len = (start + (rehearsal ? 3 : 0) + 3.2) * slow;
  const scan = Array.from({ length: Math.round(len * 9) }, (_, i) => ({ t: i / 9, P: at(i / 9) })), k = findSwing(scan);
  if (!k) return null; k.first = 0; k.last = len; const sf = slowFactor(k), frames = samplePlan(k, sf).map(t => ({ t, P: at(t) }));
  const sw = { club: 'iron', slow: sf, frames, keys: keyFrames(frames, k), w: 600, h: 600 }; sw.an = analyse(sw); sw.k = k; return sw;
}
const has = (sw, k) => sw.an.faults.some(f => f.k === k);
test('finds the strike even when the finish is higher than the top', () => { const s = golfer(), t = ph => s.frames[s.keys[ph]].t; assert.ok(Math.abs(t('top') - 1.8) < 0.09, 'top ' + t('top')); assert.ok(Math.abs(t('impact') - 2.07) < 0.06, 'impact ' + t('impact')); assert.ok(Math.abs(t('address') - 1) < 0.25, 'address ' + t('address')); });
test('slow motion gives the same answer', () => { for (const slow of [4, 8]) { const s = golfer({ slow }); assert.equal(s.slow, slow); assert.ok(Math.abs(s.an.m.tempo - golfer().an.m.tempo) < 0.7); } });
test('skips a rehearsal swing', () => { const s = golfer({ rehearsal: true }); assert.ok(s.frames[s.keys.impact].t > 4.9, 'impact ' + s.frames[s.keys.impact].t); });
test('a clean swing has no body faults', () => assert.deepEqual(golfer().an.faults.filter(f => !/finish|tempo/.test(f.k)), []));
test('each fault is caught', () => { assert.ok(has(golfer({ sway: 22 }), 'sway')); assert.ok(has(golfer({ headBack: 25 }), 'headBack')); assert.ok(has(golfer({ shift: 0 }), 'hangBack')); assert.ok(has(golfer({ lift: 20 }), 'lift')); assert.ok(has(golfer({ headFwd: 25 }), 'headFwd')); });
test('works for a left-hander and any distance', () => { const s = golfer({ sway: 22, flip: -1, scale: 0.6 }); assert.equal(s.an.sign, -1); assert.ok(has(s, 'sway')); assert.ok(!has(golfer({ flip: -1 }), 'sway')); });
test('comparison names the real difference and ignores size and hand', () => {
  const me = golfer({ shift: 2 }), pro = golfer({ flip: -1, scale: 0.7, slow: 8, ox: 200 }), d = compare(me, me.an, pro, pro.an);
  const big = d.filter(x => x.big); assert.ok(big.length); assert.equal(big[0].k, 'hipX'); assert.equal(big[0].phase, 'impact');
  const same = golfer(); assert.deepEqual(compare(same, same.an, pro, pro.an).filter(x => x.big), []);
});
test('ghost lands on the same feet and hips', () => { const me = golfer(), pro = golfer({ flip: -1, scale: 0.7, ox: 100 }), O = overlayPose(pro, pro.an, pro.keys.address, me, me.an), P = me.frames[me.keys.address].P; for (const j of [0, 11, 12, 23, 27]) assert.ok(Math.hypot(O[j].x - P[j].x, O[j].y - P[j].y) < 8, 'joint ' + j); });
test('position mapping lines up every key position', () => { const a = golfer(), b = golfer({ slow: 8 }); for (const ph of Object.keys(a.keys)) assert.equal(mapPos(a.keys[ph], a.keys, b.keys, a.frames.length, b.frames.length), b.keys[ph]); });
test('poses survive saving', () => { const s = golfer(), u = unpackPoses(packPoses(s.frames, 600, 600), 600, 600); assert.ok(Math.abs(u[5][11].x - s.frames[5].P[11].x) < 0.4); });
test('every fault has a name, a moment, a drill and a drawing', () => { const s = golfer(); for (const k of Object.keys(FAULTS)) { assert.ok(FAULT_PHASE[k] && FAULT_NAMES[k] && COST[k] && GAUGE[k], k); assert.ok(DRILLS[k].length && DRILLS[k].every(d => d.name && d.steps.length === 3 && d.sets.length === 3 && d.feel), k); assert.ok(drawingFor(k, s, s.an, s.keys[FAULT_PHASE[k]]), k); } assert.ok(shape(s, s.an, s.keys.top)); });

/* the fix loop */
const DAY = 864e5, T0 = new Date(2026, 0, 5, 10).getTime();
let nid = 0; const rec = (sw, at, more) => ({ id: 's' + nid++, at: T0 + at, club: 'iron', tracked: true, an: { ...sw.an, faults: sw.an.faults.filter(f => !/finish|tempo/.test(f.k)) }, ...more });
const SW = golfer({ sway: 22 }), WORSE = golfer({ sway: 30 }), OK = golfer(), HANG = golfer({ shift: 0 }), BOTH = golfer({ sway: 22, shift: 0 });
const run = (...a) => a.map((s, i) => s.id ? s : rec(s, i * 6e4));
const kinds = (S, acts) => { const b = build(S, acts); return S.map(r => b.notes[r.id].kind); };
test('one problem is found and stays the problem until 3 of 4 are clean', () => { const S = run(SW, OK, SW, OK, OK); assert.deepEqual(kinds(S), ['new', 'clean', 'still', 'clean', 'fixed']); const b = build(S); assert.equal(b.cur, null); assert.equal(b.done[0].k, 'sway'); assert.equal(b.done[0].once, false); assert.equal(build(S.slice(0, 4)).cur.k, 'sway'); });
test('a second fault does not steal the problem, and is next once it is fixed', () => { const S = run(SW, HANG, HANG, HANG); assert.equal(build(S.slice(0, 3)).cur.k, 'sway'); const b = build(S); assert.equal(b.done[0].k, 'sway'); assert.equal(b.cur.k, 'hangBack'); assert.equal(b.notes[S[3].id].next, 'hangBack'); });
test('the wrong camera angle never counts as fixed', () => { const dtl = { ...OK, an: { view: 'dtl', sign: 1, m: { spineLoss: 0, hipsIn: 0, headLift: 0 }, faults: [] } }, S = run(SW, dtl, dtl, dtl, dtl), b = build(S); assert.equal(b.cur.k, 'sway'); assert.equal(b.cur.tries.length, 1); assert.equal(b.notes[S[4].id].kind, 'blind'); assert.ok(b.notes[S[4].id].wrong); });
test('something it could not see does not count either', () => { const r = rec(OK, 1); delete (r.an.m = { ...r.an.m }).sway; assert.equal(judge(r, 'sway'), null); });
test('holding on another day proves it, two bad in three brings it back first', () => { const S = run(SW, OK, OK, OK); assert.equal(build([...S, rec(OK, 2 * 6e6)]).done[0].held, false); assert.equal(build([...S, rec(OK, DAY)]).done[0].held, true); const back = [...S, rec(SW, DAY), rec(BOTH, DAY + 1)], b = build(back); assert.equal(b.cur.k, 'sway'); assert.ok(b.cur.back); assert.equal(b.notes[back[5].id].kind, 'back'); });
test('after five misses without progress the other drill comes out, but not while it is improving', () => { const stuck = build(run(SW, WORSE, WORSE, WORSE, WORSE, WORSE)).cur; assert.equal(stuck.level, 1); assert.notEqual(drillFor(stuck).name, DRILLS.sway[0].name); const near = golfer({ sway: 13 }); assert.equal(build(run(golfer({ sway: 40 }), near, near, near, near, near)).cur.level, 0); });
test('his choices win: pick another, put aside, drills are counted', () => { const S = run(BOTH), at = T0 + 1e3, first = build(S).cur.k, other = first === 'sway' ? 'hangBack' : 'sway'; assert.equal(build(S, [{ at, type: 'pick', k: other, id: S[0].id }]).cur.k, other); const b = build(S, [{ at, type: 'drill', k: first }, { at: at + 1, type: 'skip', k: first }]); assert.equal(b.cur.k, other); assert.equal(build(S, [{ at, type: 'drill', k: first }]).cur.drills.length, 1); });
test("Claude's pick is used when it matches something measured", () => { const S = run(BOTH), k = build(S).cur.k, other = k === 'sway' ? 'hangBack' : 'sway'; S[0].ai = { fault: other }; assert.equal(build(S).cur.k, other); S[0].ai = { fault: 'earlyExt' }; assert.equal(build(S).cur.k, k); });
test('deleting a swing takes its evidence away', () => { const S = run(SW, OK, OK, OK); assert.equal(build(S).done.length, 1); assert.equal(build(S.slice(0, 3)).cur.k, 'sway'); });
test('the number shown agrees with the verdict', () => { const an = (v, bad) => ({ id: 'x', club: 'iron', an: { view: 'dtl', m: { hipsIn: v }, faults: bad ? [{ k: 'earlyExt' }] : [] } }); assert.equal(judge(an(10.4, true), 'earlyExt').text, '6 cm in'); assert.equal(judge(an(9.9, false), 'earlyExt').text, '4 cm in'); });
