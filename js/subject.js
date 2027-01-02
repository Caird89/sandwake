// The main thing in a photo: a pet, a car, a cup. Its outline fills the table, with the strongest lines inside it, and
// everything round it is left out. What the main thing is comes from MediaPipe, which is asked "what is at this spot?",
// so a tap on the photo can choose something else or add to it. It runs in the browser; the photo goes nowhere.
import { library, edgeOf, ring, dist, long } from './portrait.js';
import { photoLines } from './photo.js';
let finder = null;
const ready = () => finder ||= (async () => { const { V, at, model } = await library(); return V.InteractiveSegmenter.createFromOptions(at, { baseOptions: model('magic_touch.tflite'), outputConfidenceMasks: true, outputCategoryMask: false }); })().catch(e => { finder = null; throw e; });
export const got = () => !!finder;

// What lies at a spot (0 to 1 across and down): how sure it is of each place, and how much of the photo it fills.
async function thingAt(picture, x, y) {
  const t = await ready(), k = Math.min(1, 640 / Math.max(picture.width, picture.height)), c = document.createElement('canvas'); c.width = Math.round(picture.width * k); c.height = Math.round(picture.height * k);
  c.getContext('2d').drawImage(picture, 0, 0, c.width, c.height);
  const r = t.segment(c, { keypoint: { x, y } }), m = r.confidenceMasks.at(-1), a = Float32Array.from(m.getAsFloat32Array()), w = m.width, h = m.height; r.close?.();
  // Only the piece that was pointed at (or the largest), without holes: what is inside is for the lines to show.
  const mark = new Int32Array(w * h), flood = (from, on, id) => { const q = [from]; mark[from] = id; for (let i = 0; i < q.length; i++) { const p = q[i], x = p % w; for (const z of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (z >= 0 && z < a.length && !mark[z] && a[z] > .5 === on) { mark[z] = id; q.push(z); } } return q.length; };
  let n = 0, id = 1, keep = 0; const spot = Math.min(h - 1, y * h | 0) * w + Math.min(w - 1, x * w | 0);
  if (a[spot] > .5) n = flood(spot, true, keep = ++id); else for (let i = 0; i < a.length; i++) if (a[i] > .5 && !mark[i]) { const m = flood(i, true, ++id); if (m > n) { n = m; keep = id; } }
  for (let i = 0; i < a.length; i++) if (a[i] <= .5 && !mark[i] && (i < w || i >= a.length - w || i % w === 0 || i % w === w - 1)) flood(i, false, 1);
  for (let i = 0; i < a.length; i++) if (mark[i] !== keep) { if (mark[i] === 0 && a[i] <= .5) { a[i] = 1; n++; } else if (a[i] > .5) a[i] = 0; }
  return { a, w, h, share: n / a.length, at: [x, y] };
}
const sure = ({ a, w, h }, x, y) => { const u = x * w - .5, v = y * h - .5; if (u < -.5 || v < -.5 || u > w - .5 || v > h - .5) return 0; const i = Math.max(0, Math.min(w - 2, u | 0)), j = Math.max(0, Math.min(h - 2, v | 0)), f = Math.max(0, Math.min(1, u - i)), g = Math.max(0, Math.min(1, v - j)), q = j * w + i; return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + w] * (1 - f) + a[q + w + 1] * f) * g; };

// The first guess: what is in the middle, or else near it, as long as it is neither a speck nor the whole background.
export async function findSubject(picture) {
  let best = null; for (const [x, y] of [[.5, .5], [.5, .62], [.5, .38], [.36, .5], [.64, .5]]) { const t = await thingAt(picture, x, y); if (t.share > (y === .5 && x === .5 ? .015 : .04) && t.share < .85) return [t]; if (!best || Math.abs(t.share - .3) < Math.abs(best.share - .3)) best = t; }
  return best.share > .005 ? [best] : [];
}
// A tap: takes away what is there already, or adds what is there.
export async function tapSubject(picture, things, x, y) {
  const on = things.findIndex(t => sure(t, x, y) > .5); if (on >= 0) return things.filter((_, i) => i !== on);
  const t = await thingAt(picture, x, y); return t.share > .002 ? [...things, t] : things;
}
const all = things => (x, y) => things.reduce((m, t) => Math.max(m, sure(t, x, y)), 0);

export function frameSubject({ width, height }, things) {
  const f = all(things), pts = []; for (let j = 0; j <= 90; j++) for (let i = 0; i <= 90; i++) if (f(i / 90, j / 90) > .5) pts.push([i / 90 * width, j / 90 * height]); if (pts.length < 3) return { zoom: 1, at: [0, 0] };
  const { c, R } = ring(pts), unit = Math.min(width, height) / 2, zoom = Math.max(.6, Math.min(8, .84 / (R + .01 * unit) * unit)), k = zoom / unit;
  return { zoom, at: [(c[0] - width / 2) * k, -(c[1] - height / 2) * k] };
}

// How sure it is that a place on the table belongs to the things chosen.
export function subjectThere({ width, height }, things, { zoom, at }) { const k = 2 / Math.min(width, height) * zoom, f = all(things); return (x, y) => f(((x + at[0]) / k + width / 2) / width, (-(y + at[1]) / k + height / 2) / height); }

export function subjectLines(picture, things, { zoom = 1, at = [0, 0], detail = .5 } = {}) {
  const { width, height } = picture, k = 2 / Math.min(width, height) * zoom, back = (x, y) => [(x + at[0]) / k + width / 2, -(y + at[1]) / k + height / 2], f = all(things), on = (x, y) => { const [u, v] = back(x, y); return f(u / width, v / height); };
  const edge = []; let spots = [];
  // The outline, biggest part first. Where the thing runs off the photo there is no edge to draw.
  for (const { p, closed } of edgeOf(on).sort((a, b) => long(b.p) - long(a.p))) {
    if (long(p) < .35) continue; let run = [], runs = []; const q = closed ? [...p, p[0]] : p;
    q.forEach((z, i) => { const e = back(...z), ok = Math.hypot(...z) < .9 && Math.min(e[0], e[1], width - e[0], height - e[1]) * k > .035 && spots.every(s => dist(s, z) > .085); if (ok) run.push(z); else { if (run.length) runs.push(run); run = []; } }); if (run.length) runs.push(run);
    if (closed && runs.length > 1 && runs[0][0] === q[0] && runs.at(-1).at(-1) === q.at(-1)) runs[0] = [...runs.pop(), ...runs[0].slice(1)];
    for (const r of runs) if (long(r) > .2) { edge.push(r); } spots = edge.flat();
  }
  return [...edge, ...photoLines(picture, { detail, zoom, at, given: edge, only: (x, y) => on(x, y) > .6 })];
}
