// Turns a video file into a tracked swing: frames cut to the golfer, the skeleton on every frame, key positions, analysis.
// Everything runs on the phone. No upload is needed for any of this.
import { golferIn, pickPose, findBall, findSwing, slowFactor, samplePlan, cropBox, smooth, keyFrames, analyse, features, JOINTS } from './swing-engine.mjs';
import { findChip, chipKeys, chipSlow } from './chip.mjs';

const here = p => new URL(p, document.baseURI).href;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const limit = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); };

/* ---------- body tracker ---------- */
export const tracker = { state: 'off', detail: '', model: '' };
// Keep the model on the phone after the first load, so the range's patchy signal cannot stop it.
const idb = () => new Promise((yes, no) => { const r = indexedDB.open('ftg-tracker', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function cached(key) { try { const d = await idb(); return await new Promise(y => { const q = d.transaction('m').objectStore('m').get(key); q.onsuccess = () => y(q.result || null); q.onerror = () => y(null); }); } catch { return null; } }
async function keep(key, v) { try { const d = await idb(); d.transaction('m', 'readwrite').objectStore('m').put(v, key); } catch {} }
async function modelBytes(name, say) {
  const key = name + '-1', had = await cached(key); if (had && had.byteLength > 1e6) return new Uint8Array(had);
  const res = await fetch(here('mp/pose_' + name + '.b64.txt')); if (!res.ok) throw new Error('tracker file ' + res.status);
  const total = name === 'lite' ? 7703664 : 12530932, rd = res.body.getReader(), dec = new TextDecoder(); let txt = '', n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; txt += dec.decode(value, { stream: true }); say('Getting the body tracker, first time only', n / total * 0.6); }
  const raw = atob(txt.trim()), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  keep(key, b.buffer.slice(0)); return b;
}
let vision = null; const made = {};
async function make(mode, name, say) {
  if (!vision) {
    say('Starting the body tracker', 0.65);
    const m = await import(here('mp/vision_bundle.mjs'));
    vision = { m, fs: await m.FilesetResolver.forVisionTasks(here('mp').replace(/\/$/, '')) };
  }
  const bytes = await modelBytes(name, say); say('Starting the body tracker', 0.8);
  const opt = d => ({ baseOptions: { modelAssetBuffer: bytes.slice(), delegate: d }, runningMode: mode, numPoses: mode === 'IMAGE' ? 2 : 1, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
  let pl = null, used = 'GPU';
  if (!/swiftshader|llvmpipe/i.test(gpuName())) try { pl = await limit(vision.m.PoseLandmarker.createFromOptions(vision.fs, opt('GPU')), 20000, 'GPU start timed out'); } catch (e) { console.warn('GPU tracker', e); }
  if (!pl) { used = 'CPU'; pl = await limit(vision.m.PoseLandmarker.createFromOptions(vision.fs, opt('CPU')), 45000, 'the tracker did not start'); }
  tracker.model = name + '/' + used; return pl;
}
function gpuName() { try { const g = document.createElement('canvas').getContext('webgl2'), x = g && g.getExtension('WEBGL_debug_renderer_info'); return g ? String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'gpu') : 'llvmpipe'; } catch { return 'llvmpipe'; } }
export function getTracker(mode = 'IMAGE', name = 'full', say = () => {}) {
  const k = mode + name;
  if (!made[k]) { tracker.state = 'loading'; made[k] = make(mode, name, say).then(p => { tracker.state = 'ready'; return p; }, e => { tracker.state = 'failed'; tracker.detail = e && e.message || String(e); delete made[k]; throw e; }); }
  return made[k];
}
export const toPoses = (r, w, h) => (r.landmarks || []).map(L => L.map(p => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 1 })));
export const toPose = (r, w, h) => toPoses(r, w, h)[0] || null;

/* ---------- reading the clip ---------- */
export function openClip(blob) {
  return new Promise((yes, no) => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob);
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none'; document.body.appendChild(v);
    const bad = m => { clearTimeout(to); closeClip(v); no(new Error(m)); };
    const to = setTimeout(() => bad('That video took too long to open. If it is in iCloud, open it once in Photos so it downloads, then try again.'), 40000);
    v.onerror = () => bad('This phone could not read that video. Try another clip.');
    v.onloadeddata = async () => {
      clearTimeout(to); v.onerror = null;
      try { await v.play(); v.pause(); } catch {}
      if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await new Promise(r => { v.ondurationchange = () => Number.isFinite(v.duration) && r(); setTimeout(r, 3000); }); } // clips recorded in the page have no length until you seek past the end
      if (!Number.isFinite(v.duration) || v.duration < 0.4) return bad('That clip is too short. Film the whole swing.');
      yes(v);
    };
    v.src = url; v.load();
  });
}
export function closeClip(v) { try { const u = v.src; v.onerror = null; v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(u); } catch {} }
// true once the picture for time t is really there, false when the phone could not get it in time.
export async function seek(v, t) {
  t = Math.max(0, Math.min(v.duration - 0.001, t));
  if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return true;
  return new Promise(r => {
    let done = false; const fin = ok => { if (done) return; done = true; clearTimeout(to); v.removeEventListener('seeked', got); r(ok); };
    const got = () => { if (done) return; if (v.readyState >= 2) requestAnimationFrame(() => fin(true)); else setTimeout(got, 30); }, to = setTimeout(() => fin(false), 2500);
    v.addEventListener('seeked', got); v.currentTime = t;
  });
}
const sure = async (v, t) => await seek(v, t) || await seek(v, t); // a slow phone gets a second go; after that the moment is left out, never guessed

const COLS = 8, PER = 32, BIG = 'That looks like a full swing. Pick the club you used, then use the video again.';
const MIXED = 'Someone is standing right behind the golfer and I keep mixing them up. Use a clip with nobody close behind.';
// on(message, progress 0..1, canvas or null, pose): called often enough to animate.
export async function readSwing(blob, { view = null, club = 'iron', on = () => {}, alive = () => true } = {}) {
  const stop = () => { if (!alive()) { const e = new Error('stopped'); e.stopped = true; throw e; } };
  let v = null, pl = null, trackErr = null;
  try {
    on('Opening your video', 0.02);
    const loading = getTracker('IMAGE', 'full', (m, p) => on(m, 0.02 + p * 0.1)).catch(e => { trackErr = e; return null; });
    v = await openClip(blob); pl = await loading; stop();
    const W = v.videoWidth, H = v.videoHeight, D = v.duration;
    if (!pl) return await plainFrames(v, { club, view, on, why: trackErr });

    // 1. quick look through the whole clip
    const k = Math.min(1, 512 / Math.max(W, H)), sc = canvas(W * k, H * k), sg = sc.getContext('2d', { willReadFrequently: true }), rows = [];
    const look = async (times, a, b) => {
      let i = 0; for (const t of times) {
        i++; stop(); if (!await sure(v, t)) continue; sg.drawImage(v, 0, 0, sc.width, sc.height);
        const A = toPoses(pl.detect(sc), sc.width, sc.height), P = A[0] || null; rows.push({ t, A, P });
        on('Finding your swing', a + (b - a) * i / times.length, sc, P); if (i % 2 === 0) await wait(0);
      }
      rows.sort((x, y) => x.t - y.t); ref = golferIn(rows, chip); if (ref) for (const r of rows) r.P = pickPose(r.A, ref); // stay on the golfer when someone else is in the picture
    };
    let ref = null; const chip = club === 'chip', find = chip ? findChip : findSwing, slowOf = chip ? chipSlow : slowFactor;
    const n = Math.round(Math.max(14, Math.min(100, D * 9))), grid = Array.from({ length: n }, (_, i) => D * (i + 0.5) / n);
    await look(grid, 0.12, 0.5);
    let key = find(rows);
    const gap = D / n, thirds = ts => ts.flatMap(t => [t + gap / 3, t + 2 * gap / 3]).filter(t => t < D);
    if (!key) { await look(thirds(grid), 0.5, 0.58); key = find(rows); } // a real speed downswing can fall between two looks
    else if (slowOf(key) === 1) { await look(thirds(grid.filter(t => t > key.top - 0.45 && t < key.impact + 0.35)), 0.5, 0.58); key = find(rows) || key; }
    const seenN = rows.filter(r => r.P).length;
    const crowd = () => rows.filter(r => r.A.length > 1).length > rows.length * 0.25;
    if (!key && crowd()) throw new Error(MIXED);
    if (!key && seenN >= rows.length * 0.3) { const c = chip ? null : findChip(rows); if (c && !c.big && !c.side) throw new Error('That looks like a chip. Pick Chip, then use the video again.'); if (chip) throw new Error(findSwing(rows) ? BIG : 'I could not find a chip in that clip. Film from the front, start before you take the club back, and hold your finish.'); }
    if (chip && key && key.side) throw new Error('Film chips from the front, so your chest faces the phone.');
    if (chip && key && key.big) throw new Error(BIG);
    if (!key) throw new Error(seenN < rows.length * 0.3 ? 'I could not see you clearly. Get your whole body in the picture, in good light, and film again.' : 'I could not find a full swing in that clip. It needs to start before you take the club back and end after your finish.');
    key.first = 0; key.last = D - 0.02;

    // 2. close look at the swing, cut to the golfer
    const slow = slowOf(key), box = cropBox(rows, key, sc.width, sc.height), times = samplePlan(key, slow);
    const src = { x: box.x / k, y: box.y / k, w: box.w / k, h: box.h / k }, area = 262144, ar = src.w / src.h;
    const ch = Math.round(Math.min(src.h * 1.25, Math.sqrt(area / ar))), cw = Math.round(ch * ar);
    const q0 = cw / box.w, mine = ref && { x: (ref.x - box.x) * q0, y: (ref.y - box.y) * q0, torso: ref.torso * q0 };
    const sheets = [], frames = [], cell = canvas(cw, ch), cg = cell.getContext('2d', { willReadFrequently: true });
    let lost = 0;
    for (let i = 0; i < times.length; i++) {
      stop(); if (!await sure(v, times[i])) { if (++lost > times.length * 0.15) throw new Error('This phone could not keep up with that video. Close your other apps and try again.'); continue; }
      cg.drawImage(v, src.x, src.y, src.w, src.h, 0, 0, cw, ch);
      const m = frames.length, s = Math.floor(m / PER), q = m % PER; if (!sheets[s]) sheets[s] = canvas(cw * COLS, ch * Math.ceil(Math.min(PER, times.length - s * PER) / COLS));
      sheets[s].getContext('2d').drawImage(cell, (q % COLS) * cw, Math.floor(q / COLS) * ch);
      const A = toPoses(pl.detect(cell), cw, ch), P = mine ? pickPose(A, mine) : A[0] || null; frames.push({ t: times[i], P });
      on('Tracking your body', 0.6 + 0.36 * (i + 1) / times.length, cell, P); await wait(0);
    }
    const fr = smooth(frames), keys = chip ? chipKeys(fr, key) : keyFrames(fr, key); if (!keys) throw new Error('I lost sight of you during the swing. Try a brighter spot with your whole body in the picture.');
    const hgt = i => { const f = features(fr[i].P, true); return f && f.hands ? (f.hp.y - f.hands.y) / f.torso : NaN; };
    if (!chip && hgt(keys.top) - hgt(keys.address) < 0.75) throw new Error(crowd() ? MIXED : 'I lost track of your hands on the way back. Film again in good light, whole body in the picture.'); // even a half shot lifts the hands further than this
    const sw = { view, club, slow, w: cw, h: ch, frames: fr, keys, sheets, tracked: true }; readBall(sw); sw.an = analyse(sw);
    if (!sw.an) throw new Error('I could not see your hands and hips well enough to measure that swing. Film from face on or down the line, whole body in the picture.');
    sw.view = sw.an.view; on('Done', 1); return sw;
  } finally { if (v) closeClip(v); }
}
// Find the ball on the ground by the feet. It gives the exact strike frame and the ball position.
function readBall(sw) {
  try {
    const P = sw.frames[sw.keys.address].P, sh = [11, 12].map(i => P[i]), hp = [23, 24].map(i => P[i]), an = [27, 28].map(i => P[i]);
    const T = Math.hypot((sh[0].x + sh[1].x - hp[0].x - hp[1].x) / 2, (sh[0].y + sh[1].y - hp[0].y - hp[1].y) / 2), ay = Math.max(an[0].y, an[1].y);
    const dtl = Math.abs(sh[0].x - sh[1].x) / T < 0.38, x0 = Math.max(0, Math.floor(Math.min(an[0].x, an[1].x) - T * (dtl ? 1.6 : 0.35))), x1 = Math.min(sw.w, Math.ceil(Math.max(an[0].x, an[1].x) + T * (dtl ? 1.6 : 0.35)));
    const y0 = Math.max(0, Math.floor(ay - T * 0.1)), y1 = Math.min(sw.h, Math.ceil(ay + T)), w = x1 - x0, h = y1 - y0; if (w < 20 || h < 12) return;
    const one = canvas(w, h), g = one.getContext('2d', { willReadFrequently: true });
    const grey = sw.frames.map((_, i) => { const q = i % PER; g.drawImage(sw.sheets[Math.floor(i / PER)], (q % COLS) * sw.w + x0, Math.floor(q / COLS) * sw.h + y0, w, h, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let p = 0; p < o.length; p++) o[p] = (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3; return o; });
    const b = findBall(grey, w, h, x0, y0, sw.frames, sw.keys, sw.club === 'chip'); if (!b) return;
    const k = sw.keys; sw.ball = { x: b.x, y: b.y }; k.impact = b.frame; if (k.delivery >= k.impact) k.delivery = Math.round((k.top + k.impact) / 2); k.finish = Math.max(k.finish, k.impact + 1);
  } catch (e) { console.warn('ball', e); }
}
// The tracker will not run on this device: still give a replay and let Claude coach from the pictures.
async function plainFrames(v, { club, view, on, why }) {
  const W = v.videoWidth, H = v.videoHeight, D = v.duration, k = Math.sqrt(262144 / (W * H)), cw = Math.round(W * Math.min(1, k)), ch = Math.round(H * Math.min(1, k)), sheets = [], frames = [], N = 48;
  for (let i = 0; i < N; i++) {
    const t = D * (i + 0.5) / N; await seek(v, t); const s = Math.floor(i / PER), q = i % PER; if (!sheets[s]) sheets[s] = canvas(cw * COLS, ch * Math.ceil(Math.min(PER, N - s * PER) / COLS));
    sheets[s].getContext('2d').drawImage(v, (q % COLS) * cw, Math.floor(q / COLS) * ch, cw, ch); frames.push({ t, P: null }); on('Reading your video', 0.15 + 0.8 * i / N);
  }
  return { view, club, slow: 1, w: cw, h: ch, frames, sheets, tracked: false, an: null, why: why && why.message || '', keys: { address: 2, takeaway: 10, top: 18, delivery: 24, impact: 30, finish: 44 } };
}
export function drawFrame(g, sw, i, x, y, w, h, flip) {
  i = Math.max(0, Math.min(sw.frames.length - 1, Math.round(i))); const s = sw.sheets[Math.floor(i / PER)], q = i % PER; if (!s) return;
  const sx = (q % COLS) * sw.w, sy = Math.floor(q / COLS) * sw.h;
  if (flip) { g.save(); g.translate(x * 2 + w, 0); g.scale(-1, 1); } g.drawImage(s, sx + 0.5, sy + 0.5, sw.w - 1, sw.h - 1, x, y, w, h); if (flip) g.restore();
}
export const blobOf = (c, q = 0.82) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
export function stillOf(sw, i, scale = 1) { const c = canvas(sw.w * scale, sw.h * scale); drawFrame(c.getContext('2d'), sw, i, 0, 0, c.width, c.height); return c; }
export { JOINTS };
