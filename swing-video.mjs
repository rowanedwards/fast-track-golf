// Turns a video file into a tracked swing: frames cut to the golfer, the skeleton on every frame, key positions, analysis.
// Everything runs on the phone. No upload is needed for any of this.
import { findSwing, slowFactor, samplePlan, cropBox, smooth, keyFrames, analyse, JOINTS } from './swing-engine.mjs';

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
  const opt = d => ({ baseOptions: { modelAssetBuffer: bytes.slice(), delegate: d }, runningMode: mode, numPoses: 1, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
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
export const toPose = (r, w, h) => { const L = r.landmarks && r.landmarks[0]; return L ? L.map(p => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 1 })) : null; };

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
export async function seek(v, t) {
  t = Math.max(0, Math.min(v.duration - 0.001, t));
  if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return;
  await new Promise(r => {
    let done = false; const fin = () => { if (done) return; done = true; clearTimeout(to); v.removeEventListener('seeked', got); r(); };
    const got = () => { if (v.readyState >= 2) requestAnimationFrame(fin); else setTimeout(fin, 60); }, to = setTimeout(fin, 2500);
    v.addEventListener('seeked', got); v.currentTime = t;
  });
}

const COLS = 8, PER = 32;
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
        stop(); await seek(v, t); sg.drawImage(v, 0, 0, sc.width, sc.height);
        const P = toPose(pl.detect(sc), sc.width, sc.height); rows.push({ t, P }); i++;
        on('Finding your swing', a + (b - a) * i / times.length, sc, P); if (i % 2 === 0) await wait(0);
      }
      rows.sort((x, y) => x.t - y.t);
    };
    const n = Math.round(Math.max(14, Math.min(100, D * 9))), grid = Array.from({ length: n }, (_, i) => D * (i + 0.5) / n);
    await look(grid, 0.12, 0.5);
    let key = findSwing(rows);
    if (!key && D > 9) { await look(grid.flatMap(t => [t + D / n / 3, t + 2 * D / n / 3]).filter(t => t < D), 0.5, 0.6); key = findSwing(rows); }
    const seenN = rows.filter(r => r.P).length;
    if (!key) throw new Error(seenN < rows.length * 0.3 ? 'I could not see you clearly. Get your whole body in the picture, in good light, and film again.' : 'I could not find a full swing in that clip. It needs to start before you take the club back and end after your finish.');
    key.first = 0; key.last = D - 0.02;

    // 2. close look at the swing, cut to the golfer
    const slow = slowFactor(key), box = cropBox(rows, key, sc.width, sc.height), times = samplePlan(key, slow);
    const src = { x: box.x / k, y: box.y / k, w: box.w / k, h: box.h / k }, area = 262144, ar = src.w / src.h;
    const ch = Math.round(Math.min(src.h * 1.25, Math.sqrt(area / ar))), cw = Math.round(ch * ar);
    const sheets = [], frames = [], cell = canvas(cw, ch), cg = cell.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < times.length; i++) {
      stop(); await seek(v, times[i]); cg.drawImage(v, src.x, src.y, src.w, src.h, 0, 0, cw, ch);
      const s = Math.floor(i / PER), q = i % PER; if (!sheets[s]) sheets[s] = canvas(cw * COLS, ch * Math.ceil(Math.min(PER, times.length - s * PER) / COLS));
      sheets[s].getContext('2d').drawImage(cell, (q % COLS) * cw, Math.floor(q / COLS) * ch);
      const P = toPose(pl.detect(cell), cw, ch); frames.push({ t: times[i], P });
      on('Tracking your body', 0.6 + 0.36 * (i + 1) / times.length, cell, P); await wait(0);
    }
    const fr = smooth(frames), keys = keyFrames(fr, key); if (!keys) throw new Error('I lost sight of you during the swing. Try a brighter spot with your whole body in the picture.');
    const sw = { view, club, slow, w: cw, h: ch, frames: fr, keys, sheets, tracked: true }; sw.an = analyse(sw);
    if (!sw.an) throw new Error('I could not see your hands and hips well enough to measure that swing. Film from face on or down the line, whole body in the picture.');
    sw.view = sw.an.view; on('Done', 1); return sw;
  } finally { if (v) closeClip(v); }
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
