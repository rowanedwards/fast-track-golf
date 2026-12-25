// node --test engine.test.mjs. Simulated swings with known faults, so every rule is checked without a video.
import * as B from './flight.mjs'; import { report } from './tune.mjs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { findBall, golferIn, pickPose, findSwing, samplePlan, slowFactor, keyFrames, analyse, compare, overlayPose, mapPos, packPoses, unpackPoses, drawingFor, shape, FAULTS, FAULT_PHASE, FAULT_NAMES } from './swing-engine.mjs';
import { findChip, chipKeys, chipSlow, CHIP } from './chip.mjs'; import { build, judge, drillFor, DRILLS, COST, GAUGE, NEED, diagnose, sided, handOf } from './swing-plan.mjs'; import { start, over, score, best, gap, roundError, randomNine } from './scratch.mjs';
const S = u => u * u * (3 - 2 * u), lerp = (a, b, u) => a + (b - a) * S(Math.max(0, Math.min(1, u)));
// Face-on golfer, target on the right. T = torso 100 px.
export function golfer({ sway = 0, shift = 24, headBack = 4, headFwd = -2, lift = 0, slow = 1, start = 1, scale = 1, flip = 1, finishHigher = true, rehearsal = false, ox = 300 } = {}) {
  const at = tt => {
    let t = tt / slow - start; if (rehearsal) t = t < 3 ? t * 0.45 : t - 3;
    const B = 0.8, D = 0.27, F = 0.6; let hx, hy, hip, nx, ny;
    const top = [-75, -150], fin = [70, finishHigher ? -185 : -120];
    if (t < 0) { hx = 0; hy = 20; hip = 0; nx = 0; ny = 0; }
    else if (t < B) { const u = t / B; hx = lerp(0, top[0], u); hy = lerp(20, top[1], u); hip = lerp(0, -sway, u); nx = lerp(0, -headBack, u); ny = 0; }
    else if (t < B + D) { const u = (t - B) / D; hx = lerp(top[0], 28, u); hy = lerp(top[1], 16, u); hip = lerp(-sway, shift, u); nx = lerp(-headBack, headFwd, u); ny = lerp(0, -lift, u); }
    else { const u = (t - B - D) / F; hx = lerp(28, fin[0], u); hy = lerp(16, fin[1], u); hip = lerp(shift, shift + 8, u); nx = lerp(headFwd, 20, u); ny = lerp(-lift, -8, u); }
    const p = (x, y) => ({ x: ox + x * scale * flip, y: 300 + y * scale, v: 0.95 }), P = [], sh = hip * 0.4;
    const lead = flip > 0 ? 0 : 1, id = (l, r) => lead ? [r, l] : [l, r];
    const put = ([a, b], A, Bb) => { P[a] = p(...A); P[b] = p(...Bb); };
    P[0] = p(nx, -135 + ny); put(id(11, 12), [22 + sh, -98], [-22 + sh, -94]); put(id(23, 24), [15 + hip, 0], [-15 + hip, 0]);
    put(id(15, 16), [hx + 2, hy], [hx - 2, hy + 3]); put(id(13, 14), [(22 + sh + hx) / 2, (-98 + hy) / 2], [(-22 + sh + hx) / 2 - 8, (-94 + hy) / 2]);
    put(id(25, 26), [27 + hip * .5, 70], [-27 + hip * .5, 70]); put(id(27, 28), [38, 140], [-38, 140]); put(id(29, 30), [38, 146], [-38, 146]); put(id(31, 32), [45, 148], [-45, 148]);
    return P;
  };
  const len = (start + (rehearsal ? 3 : 0) + 3.2) * slow;
  const scan = Array.from({ length: Math.round(len * 9) }, (_, i) => ({ t: i / 9, P: at(i / 9) })), k = findSwing(scan);
  if (!k) return null; k.first = 0; k.last = len; const sf = slowFactor(k), frames = samplePlan(k, sf).map(t => ({ t, P: at(t) }));
  const sw = { club: 'iron', slow: sf, frames, keys: keyFrames(frames, k), w: 600, h: 600 }; sw.an = analyse(sw); sw.k = k; return sw;
}
const has = (sw, k) => sw.an.faults.some(f => f.k === k);
test('finds the strike even when the finish is higher than the top', () => { const s = golfer(), t = ph => s.frames[s.keys[ph]].t; assert.ok(Math.abs(t('top') - 1.8) < 0.09, 'top ' + t('top')); assert.ok(Math.abs(t('impact') - 2.07) < 0.07, 'impact ' + t('impact')); assert.ok(Math.abs(t('address') - 1) < 0.25, 'address ' + t('address')); });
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
let nid = 0; const rec = (sw, at, more) => ({ id: 's' + nid++, at: T0 + at, club: 'iron', tracked: true, an: { ...sw.an, faults: sw.an.faults.filter(f => !/finish|tempo|reverse|level/.test(f.k)) }, ...more });
const SW = golfer({ sway: 22 }), WORSE = golfer({ sway: 30 }), OK = golfer(), HANG = golfer({ shift: 0 }), BOTH = golfer({ sway: 22, shift: 0 });
const run = (...a) => a.map((s, i) => s.id ? s : rec(s, i * 6e4));
const kinds = (S, acts) => { const b = build(S, acts); return S.map(r => b.notes[r.id].kind); };
test('one problem is found and stays the problem until 3 of 4 are clean', () => { const S = run(SW, OK, SW, OK, OK); assert.deepEqual(kinds(S), ['new', 'clean', 'still', 'clean', 'fixed']); const b = build(S); assert.equal(b.cur, null); assert.equal(b.done[0].k, 'sway'); assert.equal(b.done[0].once, false); assert.equal(build(S.slice(0, 4)).cur.k, 'sway'); });
test('a second fault does not steal the problem, and is next once it is fixed', () => { const S = run(SW, HANG, HANG, HANG); assert.equal(build(S.slice(0, 3)).cur.k, 'sway'); const b = build(S); assert.equal(b.done[0].k, 'sway'); assert.equal(b.cur.k, 'hangBack'); assert.equal(b.notes[S[3].id].next, 'hangBack'); });
test('each camera angle has its own problem, so filming only one never gets stuck', () => { const dtl = f => rec({ an: { view: 'dtl', sign: 1, m: { spineLoss: 0, hipsIn: f ? 20 : 0, headLift: 0 }, faults: f ? [{ k: 'earlyExt', sev: 1 }] : [] } }, 0), a = rec(SW, 1), b = { ...dtl(true), at: T0 + 2 }, c = rec(OK, 3), d = { ...dtl(false), at: T0 + 4 }; let B = build([a, b]); assert.equal(B.cur.k, 'earlyExt'); B = build([a, b, c]); assert.equal(B.cur.k, 'sway'); assert.equal(B.cur.tries.length, 2); assert.equal(B.cur.view, 'face'); B = build([a, b, c, d]); assert.equal(B.cur.k, 'earlyExt'); assert.equal(B.notes[d.id].kind, 'clean'); });
test('a problem found face on can always be checked face on', () => { for (const s of [SW, HANG, BOTH, golfer({ headBack: 40 }), golfer({ lift: 20 })]) { const c = build(run(s)).cur; assert.equal(c.view, 'face'); assert.ok(judge(rec(OK, 9), c.k), c.k); } });
test('something it could not see does not count either', () => { const r = rec(OK, 1); delete (r.an.m = { ...r.an.m }).sway; assert.equal(judge(r, 'sway'), null); });
test('holding on another day proves it, two bad in three brings it back first', () => { const S = run(SW, OK, OK, OK); assert.equal(build([...S, rec(OK, 2 * 6e6)]).done[0].held, false); assert.equal(build([...S, rec(OK, DAY)]).done[0].held, true); const back = [...S, rec(SW, DAY), rec(BOTH, DAY + 1)], b = build(back); assert.equal(b.cur.k, 'sway'); assert.ok(b.cur.back); assert.equal(b.notes[back[5].id].kind, 'back'); });
test('after five misses without progress the other drill comes out, but not while it is improving', () => { const stuck = build(run(SW, WORSE, WORSE, WORSE, WORSE, WORSE)).cur; assert.equal(stuck.level, 1); assert.notEqual(drillFor(stuck).name, DRILLS.sway[0].name); const near = golfer({ sway: 13 }); assert.equal(build(run(golfer({ sway: 40 }), near, near, near, near, near)).cur.level, 0); });
test('his choices win: pick another, put aside, drills are counted', () => { const S = run(BOTH), at = T0 + 1e3, first = build(S).cur.k, other = first === 'sway' ? 'hangBack' : 'sway'; assert.equal(build(S, [{ at, type: 'pick', k: other, id: S[0].id }]).cur.k, other); const b = build(S, [{ at, type: 'drill', k: first }, { at: at + 1, type: 'skip', k: first }]); assert.equal(b.cur.k, other); assert.equal(build(S, [{ at, type: 'drill', k: first }]).cur.drills.length, 1); });
test("Claude's pick is used when it matches something measured", () => { const S = run(BOTH), k = build(S).cur.k, other = k === 'sway' ? 'hangBack' : 'sway'; S[0].ai = { fault: other }; assert.equal(build(S).cur.k, other); S[0].ai = { fault: 'earlyExt' }; assert.equal(build(S).cur.k, k); });
test('deleting a swing takes its evidence away', () => { const S = run(SW, OK, OK, OK); assert.equal(build(S).done.length, 1); assert.equal(build(S.slice(0, 3)).cur.k, 'sway'); });
test('the number shown agrees with the verdict', () => { const an = (v, bad) => ({ id: 'x', club: 'iron', an: { view: 'dtl', m: { hipsIn: v }, faults: bad ? [{ k: 'earlyExt' }] : [] } }); assert.equal(judge(an(10.4, true), 'earlyExt').text, '6 cm in'); assert.equal(judge(an(9.9, false), 'earlyExt').text, '4 cm in'); });

test('the ball is found by what vanished, and times the strike', () => {
  const s = golfer(), K = s.keys, w = 220, h = 90, ox = 190, oy = 415, bx = 306, by = 470, hit = K.impact, g = s.frames.map((_, i) => { const o = new Uint8Array(w * h); for (let p = 0; p < o.length; p++) o[p] = 70 + (p * 7919) % 9; if (i <= hit) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 18) o[(by - oy + y) * w + bx - ox + x] = 230; return o; });
  const b = findBall(g, w, h, ox, oy, s.frames, K); assert.ok(b && Math.hypot(b.x - bx, b.y - by) < 4, JSON.stringify(b)); assert.ok(Math.abs(b.frame - hit) <= 1);
  assert.equal(findBall(g.map(() => g[0]), w, h, ox, oy, s.frames, K), null);
  const at = x => { const q = { ...s, ball: { x: 300 + x, y: 470 } }; return analyse(q).faults.map(f => f.k); }; assert.ok(at(-34).includes('ball_lo')); assert.ok(at(44).includes('ball_hi')); assert.ok(!at(5).some(k => /^ball/.test(k)));
});
test('stays on the golfer, not the person standing next to them', () => { const s = golfer(), still = golfer({ ox: 460 }).frames[0].P, rows = s.frames.map(f => ({ t: f.t, A: [still, f.P] })), ref = golferIn(rows); assert.ok(Math.abs(ref.x - 300) < 30); assert.ok(rows.every((r, i) => pickPose(r.A, ref) === s.frames[i].P)); });

/* games and the gap to scratch */
test('every drill has a coach video or steps of its own, and a link only promises the drill when the steps match', () => { for (const k of Object.keys(DRILLS)) { assert.ok(DRILLS[k][0].video, k); for (const d of DRILLS[k]) if (d.video) { assert.match(d.video.id, /^[\w-]{11}$/); assert.equal(typeof d.video.same, 'boolean'); } } });
test('games end when they should and score the right way round', () => { const p = start('ladder', 1); p.shots = [1, 1, 0]; assert.ok(over(p)); assert.equal(score(p), 2); const s = start('s21', 2); s.shots = [2, 2, 2, 3, 2, 3, 2, 3, 2]; assert.ok(over(s)); assert.equal(score(s), 21); assert.equal(best([{ ...s, shots: Array(9).fill(3) }, s], 's21'), 21); const g = start('gate', 3); g.shots = [1, 1, 0]; assert.equal(over(g), false); assert.equal(best([g], 'gate'), null); const n = randomNine(); assert.equal(n.length, 9); for (let i = 1; i < 9; i++) assert.ok(Math.abs(n[i] - n[i - 1]) >= 20); });
test('the gap puts the stat furthest from scratch first, scales nine holes, and refuses impossible rounds', () => { const R = (date, round) => ({ date, games: { round } }), g = gap([R('2026-12-01', { par: '72', gir: '10', ud: '4', dbl: '3', tp: '1' }), R('2026-12-02', { par: 36, gir: 5, dbl: 0 })]); assert.equal(g[0].k, 'dbl'); assert.equal(g[0].v, 2); assert.ok(Math.abs(g.find(x => x.k === 'gir').v - 100 * 15 / 27) < 1e-9); assert.equal(g.find(x => x.k === 'ud').v, 50); assert.equal(gap([]).length, 0); assert.ok(roundError({ gir: 15, ud: 9 })); assert.ok(roundError({ par: 36, gir: 12 })); assert.ok(roundError({ par: 72 })); assert.equal(roundError({ gir: 0 }), ''); });
test('the cause is chosen over the bigger symptom, and a repeat over a one-off', () => { const m = { stance: 1.7, shift: 5, sway: 16, headLift: 0 }, sw = (...f) => rec({ an: { view: 'face', sign: 1, m, faults: f.map(([k, sev]) => ({ k, sev })) } }, 0); let D = diagnose(sw(['hangBack', 1.0], ['stance_hi', 0.8])); assert.equal(D[0].k, 'stance_hi'); assert.deepEqual(D[0].also, ['hangBack']); const once = sw(['sway', 0.5], ['tempoFast', 0]), now = sw(['stance_hi', 0.9], ['sway', 0.6]); D = diagnose(now, [once, once, once, now]); assert.equal(D[0].k, 'sway'); assert.equal(D[0].seen, 4); });
test('screens say left and right, for either hand', () => { assert.equal(sided('Lead foot, LEAD hip, trail leg'), 'Left foot, LEFT hip, right leg'); assert.equal(sided('Lead foot', 'L'), 'Right foot'); assert.equal(sided('leader trailing'), 'leader trailing'); assert.equal(handOf([{ an: { sign: -1 } }, { an: { sign: -1 } }, { an: { sign: 1 } }]), 'L'); assert.equal(handOf([]), 'R'); });
test('the meter agrees with the verdict', () => { for (const s of [SW, WORSE, OK, HANG]) for (const k of Object.keys(GAUGE)) { const j = judge(rec(s, 0), k); if (j && j.off != null) assert.equal(j.clean, j.off <= 0.5, k); } });
test('Claude can still say lead', () => { assert.equal(sided('This can lead to a slice. Follow the ball trail.'), 'This can lead to a slice. Follow the ball trail.'); });
test('no text of ours is left saying lead or trail on screen', () => { const all = [FAULT_NAMES, COST, ...Object.values(FAULTS).map(f => [f.what, f.cue, f.good]), ...Object.values(DRILLS).flat().map(d => [d.name, d.steps, d.feel, d.sets, d.tip || ''])]; const flat = JSON.stringify(all); assert.doesNotMatch(sided(flat), /\b(lead|trail)\b/i); });
test('losing sight of him after the strike is not losing his balance', () => { const s = golfer(), t = s.frames[s.keys.impact].t; s.frames.forEach(f => { if (f.t > t + 0.8) f.P = null; }); const a = analyse(s); assert.ok(!a.faults.some(f => f.k === 'finish')); assert.equal(a.m.finishHeld, undefined); });
test('a fixed problem that is clean again does not come back', () => { const S = [...run(SW, OK, OK, OK), rec(SW, DAY), rec(SW, DAY + 1), rec(OK, DAY + 2), rec(OK, DAY + 3), rec(OK, DAY + 4)], b = build(S); assert.equal(b.done.some(d => d.slip), false); assert.notEqual(b.cur && b.cur.last && b.cur.last.clean === false, true); const only = build([...run(SW, OK, OK, OK), rec(HANG, 5e6), rec({ ...BOTH }, 6e6), rec(BOTH, 7e6), rec(OK, 8e6), rec(OK, 9e6), rec(OK, 9.1e6)]); assert.ok(!(only.cur && only.cur.k === 'sway')); });
test('a problem both angles can show moves to the angle he films, never "great swing"', () => { const r = (view, sev, at) => ({ id: view + at, at: T0 + at, club: 'iron', tracked: true, an: { view, sign: 1, m: { headLift: sev ? 14 : 0 }, faults: sev ? [{ k: 'lift', sev }] : [] } }), S = [r('dtl', 1, 1), r('face', 1, 2)], b = build(S); assert.equal(b.notes[S[1].id].kind, 'still'); assert.equal(b.cur.k, 'lift'); assert.equal(b.cur.view, 'face'); });
test('the head only leads when the body is not the bigger clue', () => { const an = { view: 'face', sign: 1, m: { headBack: 40, sway: 20 }, faults: [{ k: 'headBack', sev: 1.2 }, { k: 'sway', sev: 0.9 }] }; assert.equal(diagnose({ id: 'h', at: 1, club: 'iron', an })[0].k, 'sway'); assert.equal(diagnose({ id: 'h', at: 1, club: 'iron', an: { ...an, faults: an.faults.slice(0, 1) } })[0].k, 'headBack'); });
test('an unfinished sim test does not count in the gap', () => { assert.equal(gap([{ date: '2026-12-01', games: { nine: { prox: [4] } } }]).length, 0); assert.equal(gap([{ date: '2026-12-01', games: { nine: { prox: Array(9).fill(20) } } }]).length, 1); });

/* ball flight */
const shot = (at, club, carry, off, bs = 160, cs = 120) => ({ at, club, carry, offline: off, bs, cs });
test('clubs written differently on the screen are the same club', () => { for (const [a, b] of [['7I', '7 iron'], ['Iron 7', '7 iron'], ['7', '7 iron'], ['1W', 'Driver'], ['3W', '3 wood'], ['W5', '5 wood'], ['4H', '4 hybrid'], ['PW', 'Pitching wedge'], ['56°', '56° wedge'], ['', '']]) assert.equal(B.clubName(a), b, a); });
test('sim numbers: units convert, impossible ones are dropped, repeats are skipped', () => { const [a] = B.tidy([{ club: '7I', carry: 150, bs: 110, cs: 80, offline: -900, spin: 6500 }], { distance: 'yd', speed: 'mph' }); assert.equal(a.carry, 137.16); assert.equal(a.offline, undefined); assert.ok(Math.abs(a.smash - 1.38) < 0.01); assert.equal(B.tidy([{ club: '7I', carry: 150, bs: 110 }], { distance: 'm', speed: null })[0].bs, undefined); assert.equal(B.tidy([{ club: '7I' }], { distance: 'm' }).length, 0); assert.equal(B.fresh([a, { ...a }, { ...a, carry: 130 }], []).length, 2); assert.equal(B.fresh([a], [a]).length, 0); });
test('every fault says which ball number it should move', () => { for (const k of Object.keys(GAUGE).filter(k => !GAUGE[k].chip)) assert.ok(B.MOVES[k]?.length && B.MOVES[k].every(s => B.STATS[s]), k); });
test('a real change shows, noise does not, clubs never mix, and few shots say so', () => {
  const day = (t0, off, n = 8, club = '7I') => Array.from({ length: n }, (_, i) => shot(t0 + i, club, 130 + i % 3, off + (i % 4) * (i % 2 ? 1 : -1))), S = (...x) => B.allShots([{ date: '2026-01-01', units: { distance: 'm', speed: 'km/h' }, shots: x.flat() }]);
  const go = s => B.effect('level', 1000, 2000, s); let e = go(S(day(1000, 20), day(3000, 8))); assert.equal(e.kind, 'better'); assert.equal(e.stat, 'off'); assert.equal(e.club, '7 iron'); assert.equal(go(S(day(1000, 8), day(3000, 20))).kind, 'worse'); assert.equal(go(S(day(1000, 14), day(3000, 14))).kind, 'same');
  assert.equal(go(S(day(1000, 20, 8, 'Driver'), day(3000, 8))).kind, 'few'); e = go(S(day(1000, 20), day(3000, 8, 2))); assert.equal(e.kind, 'few'); assert.deepEqual(e.n, [8, 2]); assert.equal(go([]).kind, 'few');
});
test('shots saved in yards and mph compare with metres', () => { const [a, b] = B.allShots([{ date: '2026-01-01', units: { distance: 'yd', speed: 'mph' }, shots: [{ club: '7 iron', carry: 100, bs: 100 }] }, { date: '2026-01-02', units: { distance: 'm', speed: 'km/h' }, shots: [{ club: '7I', carry: 100 }] }]); assert.ok(Math.abs(a.carry - 91.44) < 1e-6); assert.equal(b.carry, 100); });
test('the tuning report counts misses and wobble, and says when there are too few swings', () => { const r = report(run(SW, OK, SW, OK)), g = r.groups[0], s = g.rows.find(x => x.k === 'sway'); assert.equal(g.enough, false); assert.equal(s.bad, 2); assert.equal(s.flips, 3); assert.equal(s.note, 'too few swings'); });
test('every linked video teaches the drill it sits under', () => { for (const [k, D] of Object.entries(DRILLS)) for (const d of D) if (d.video) assert.equal(d.video.same, true, k + ' ' + d.name); });

/* chipping */
// Face-on chip, target on the right, same body as golfer(). back and thru are how far the hands travel, in % of the torso.
function chipper({ back = 50, thru = 65, set = 4, sway = 0, fall = 0, lift = 0, bend = 0, wide = 40, ball = 0, slow = 1, rehearsal = false, flip = 1 } = {}) {
  const X = x => 300 + flip * x, at = tt => {
    let t = tt / slow - 1; let q = 1; if (rehearsal) { if (t < 3.4) q = 0.8; else t -= 3.4; if (q < 1) t *= 0.6; }
    const B = 0.6, D = 0.38, F = 0.45; let hx, u, body = 0, ny = 0, el = 0;
    if (t < 0) hx = 0; else if (t < B) { u = t / B; hx = -back * q * S(u); body = -sway * S(u); }
    else if (t < B + D) { u = (t - B) / D; hx = -back * q + (back * q) * u * u; body = -sway + (sway - fall) * u; ny = lift * u; }
    else { u = Math.min(1, (t - B - D) / F); hx = thru * q * (1 - (1 - u) * (1 - u)); if (rehearsal && q < 1 && t > B + D + F) hx *= 1 - S(Math.min(1, (t - B - D - F) / 0.35)); body = -fall; ny = lift; el = bend * Math.min(1, u * 3); }
    const P = [], j = (i, x, y) => { P[flip < 0 && i ? (i % 2 ? i + 1 : i - 1) : i] = { x: X(x), y, v: 0.95 }; }, b = set + body, wy = 310 - Math.abs(hx) * 0.25;
    j(0, b, 95 - ny); j(11, b + 20, 150); j(12, b - 20, 150); j(23, b + 12, 250); j(24, b - 12, 250); j(15, hx + b, wy); j(16, hx + b - 6, wy + 4);
    j(13, (b + 20 + hx + b) / 2 + el, (150 + wy) / 2); j(14, (b - 20 + hx + b) / 2, (150 + wy) / 2); j(25, wide / 2 + 2, 340); j(26, -wide / 2 - 2, 340); j(27, wide / 2, 430); j(28, -wide / 2, 430); j(29, wide / 2, 436); j(30, -wide / 2, 436); j(31, wide / 2 + 4, 440); j(32, -wide / 2 - 4, 440); return P;
  };
  const D = (3.2 + (rehearsal ? 3.4 : 0)) * slow, rows = Array.from({ length: Math.round(D * 9) }, (_, i) => ({ t: (i + 0.5) / 9 })).map(r => ({ t: r.t, P: at(r.t) })), k = findChip(rows); if (!k) return null;
  k.first = 0; k.last = D; const sl = chipSlow(k), frames = samplePlan(k, sl).map(t => ({ t, P: at(t) })), keys = chipKeys(frames, k); if (!keys) return null;
  const sw = { club: 'chip', slow: sl, frames, keys, ball: { x: X(ball), y: 470 } }; sw.an = analyse(sw); return { ...sw, rows, at, hit: (1 + 0.98 + (rehearsal ? 3.4 : 0)) * slow };
}
const near = (s, at, d) => assert.ok(Math.abs(s.frames[s.keys.impact].t - at) < d, s.frames[s.keys.impact].t + ' not ' + at);
test('a good chip is found, timed and clean, for either hand', () => { for (const flip of [1, -1]) { const s = chipper({ flip }); assert.ok(s); near(s, s.hit, 0.06); assert.equal(s.an.sign, flip); assert.deepEqual(s.an.faults, []); assert.ok(s.an.m.ratio > 1.1); } });
test('slow motion chips and a rehearsal first are read the same', () => { for (const o of [{ slow: 4 }, { slow: 8 }, { rehearsal: true }]) { const s = chipper(o); assert.ok(s, JSON.stringify(o)); near(s, s.hit, 0.07 * (o.slow || 1)); assert.equal(s.slow, o.slow || 1); assert.deepEqual(s.an.faults.map(f => f.k), []); } });
test('each chipping problem is caught on its own', () => { for (const [o, k] of [[{ set: -10 }, 'c_set'], [{ wide: 110 }, 'c_wide'], [{ ball: 34 }, 'c_ball'], [{ sway: 16 }, 'c_sway'], [{ fall: 14 }, 'c_back'], [{ bend: 40 }, 'c_scoop']]) { const s = chipper(o); assert.ok(s, k); assert.deepEqual(s.an.faults.map(f => f.k), [k]); assert.equal(judge({ id: 1, at: 1, club: 'chip', an: s.an }, k).clean, false); assert.ok(drawingFor(k, s, s.an, s.keys[FAULT_PHASE[k]])?.anchor, k); } });
test('a full swing is not a chip, and a chip is not a full swing', () => { const k = findChip(golfer().rows || golfer().frames); assert.ok(!k || k.big); assert.equal(findSwing(chipper().rows), null); });
test('chips and full swings keep separate problems and never judge each other', () => {
  const c = o => { const s = chipper(o); return { club: 'chip', tracked: true, an: s.an }; }, S = [rec(SW, 0), { ...c({ fall: 14 }), id: 'k1', at: T0 + 1 }, rec(OK, 2), { ...c(), id: 'k2', at: T0 + 3 }, { ...c(), id: 'k3', at: T0 + 4 }, { ...c(), id: 'k4', at: T0 + 5 }];
  const a = build(S.slice(0, 2), [], true), b = build(S, [], false), d = build(S, [{ at: T0 + 6, type: 'skip', k: 'sway' }], true); assert.equal(a.cur.k, 'c_back'); assert.equal(b.cur.k, 'sway'); assert.equal(b.cur.tries.length, 2); assert.equal(d.done[0].k, 'c_back'); assert.equal(judge(S[1], 'lift'), null); assert.equal(judge(S[0], 'c_back'), null); assert.equal(report(S).groups.some(g => g.club === 'chip'), true);
});
