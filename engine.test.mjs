// node --test engine.test.mjs. Simulated swings with known faults, so every rule is checked without a video.
import test from 'node:test'; import assert from 'node:assert/strict';
import { findSwing, samplePlan, slowFactor, keyFrames, analyse, compare, overlayPose, mapPos, packPoses, unpackPoses, drawingFor, shape, FAULT_PHASE, DRILLS, FAULT_NAMES } from './swing-engine.mjs';
import { FAULTS } from './coach.mjs';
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
test('every fault has a name, a moment, a drill and a drawing', () => { const s = golfer(); for (const k of Object.keys(FAULTS)) { assert.ok(FAULT_PHASE[k] && DRILLS[k] && FAULT_NAMES[k], k); assert.ok(drawingFor(k, s, s.an, s.keys[FAULT_PHASE[k]]), k); } assert.ok(shape(s, s.an, s.keys.top)); });
