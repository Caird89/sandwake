// People in a photo, drawn as a person would: hair, jaw, brows, eyes, nose, mouth and shoulders, each found as what it
// is and drawn with room round it, instead of every edge the light happens to make. Google's MediaPipe does the finding,
// in the browser: the photo goes nowhere. It is about 7 MB, fetched the first time someone picks Portrait.
const HOME = new URL('../face/', import.meta.url).href;
let books = null, tools = null;
// The library itself, shared with subject.js.
export const library = () => books ||= import(`${HOME}vision_bundle.mjs`).then(V => ({ V, at: { wasmLoaderPath: `${HOME}vision_wasm_internal.js`, wasmBinaryPath: `${HOME}vision_wasm_internal.wasm` }, model: f => ({ modelAssetPath: HOME + f, delegate: 'CPU' }) })).catch(e => { books = null; throw e; });
export const fetched = () => !!tools;
const ready = () => tools ||= (async () => {
  const { V, at, model } = await library(), base = f => ({ baseOptions: model(f), runningMode: 'IMAGE' }), mask = { outputConfidenceMasks: true, outputCategoryMask: false };
  const face = await V.FaceLandmarker.createFromOptions(at, { ...base('face_landmarker.task'), numFaces: 6, minFaceDetectionConfidence: .65, minFacePresenceConfidence: .65 });
  const hair = await V.ImageSegmenter.createFromOptions(at, { ...base('hair_segmenter.tflite'), ...mask });
  const body = await V.ImageSegmenter.createFromOptions(at, { ...base('selfie_segmenter.tflite'), ...mask });
  return { face, hair, body };
})().catch(e => { tools = null; throw e; });

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), long = p => p.reduce((s, q, i) => i ? s + dist(q, p[i - 1]) : 0, 0);
// Which of the 478 points make up what.
export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
export const LID = [[33, 246, 161, 160, 159, 158, 157, 173, 133], [362, 398, 384, 385, 386, 387, 388, 466, 263]], UNDER = [[33, 7, 163, 144, 145, 153, 154, 155, 133], [362, 382, 381, 380, 374, 373, 390, 249, 263]], IRIS = [468, 473];
export const BROW = [[[70, 46], [63, 53], [105, 52], [66, 65], [107, 55]], [[336, 285], [296, 295], [334, 282], [293, 283], [300, 276]]];
export const LIP_UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], LIP_LOW = [78, 146, 91, 181, 84, 17, 314, 405, 321, 375, 308], LIP_DOWN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];

// Everything found in the picture, in its own pixels. Done once for each photo.
export async function findPeople(picture) {
  const { face, hair, body } = await ready();
  const look = (x, y, w, h) => { const q = Math.min(1, 1000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * q); c.height = Math.round(h * q); c.getContext('2d').drawImage(picture, x, y, w, h, 0, 0, c.width, c.height); return c; };
  // The finder is made for selfies and misses small faces, so the photo is also looked at in overlapping pieces.
  const found = [], W = picture.width, D = picture.height, seek = (x, y, w, h) => { for (const l of face.detect(look(x, y, w, h)).faceLandmarks) found.push(l.map(z => [x + z.x * w, y + z.y * h, z.z * w])); };
  seek(0, 0, W, D); const most = Math.max(0, ...found.map(l => dist(l[10], l[152])));
  if (most < .3 * Math.min(W, D)) for (const n of [2, 3]) { const w = Math.min(W, Math.max(W, D) * 1.3 / n), h = Math.min(D, Math.max(W, D) * 1.3 / n), nx = w < W ? n : 1, ny = h < D ? n : 1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) seek(nx > 1 ? (W - w) * i / (nx - 1) : 0, ny > 1 ? (D - h) * j / (ny - 1) : 0, w, h); }
  // Side on, its points are guesswork.
  const turned = f => Math.abs(Math.atan2(f[454][2] - f[234][2], dist(f[454], f[234]))) * 57.3;
  const faces = found.filter(f => turned(f) < 42).filter((f, i, all) => !all.slice(0, i).some(g => dist(f[1], g[1]) < .5 * dist(g[10], g[152])));       // the same one twice
  if (!faces.length) return { faces };
  // The masks are small, so each head has its own. Any place belongs to the head it is nearest to.
  const heads = faces.map(f => {
    const tall = dist(f[10], f[152]), xs = OVAL.map(i => f[i][0]), ys = OVAL.map(i => f[i][1]), x0 = Math.max(0, Math.min(...xs) - 1.1 * tall), x1 = Math.min(W, Math.max(...xs) + 1.1 * tall), y0 = Math.max(0, Math.min(...ys) - 1.0 * tall), y1 = Math.min(D, Math.max(...ys) + 1.2 * tall), part = look(x0, y0, x1 - x0, y1 - y0);
    const mask = t => { const r = t.segment(part), m = r.confidenceMasks.at(-1), a = Float32Array.from(m.getAsFloat32Array()), w = m.width, h = m.height; r.close?.();
      return (x, y) => { const u = (x - x0) / (x1 - x0) * w - .5, v = (y - y0) / (y1 - y0) * h - .5; if (u < 0 || v < 0 || u > w - 1 || v > h - 1) return -1; const i = Math.min(w - 2, u | 0), j = Math.min(h - 2, v | 0), f = u - i, g = v - j, q = j * w + i; return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + w] * (1 - f) + a[q + w + 1] * f) * g; }; };
    return { mid: [(f[10][0] + f[152][0]) / 2, (f[10][1] + f[152][1]) / 2], tall, hair: mask(hair), body: mask(body), g: part.getContext('2d', { willReadFrequently: true }), f: part.width / (x1 - x0), x0, y0 };
  });
  const whose = (x, y) => { let b = heads[0], d = 1e9; for (const h of heads) { const t = Math.hypot(x - h.mid[0], y - h.mid[1]) / h.tall; if (t < d) { d = t; b = h; } } return b; };
  const hairs = (x, y) => whose(x, y).hair(x, y), bodies = (x, y) => whose(x, y).body(x, y);
  const colour = (x, y) => { const { g, f, x0, y0 } = whose(x, y), d = g.getImageData(Math.max(0, (x - x0) * f - 3), Math.max(0, (y - y0) * f - 3), 7, 7).data, c = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (const j of [0, 1, 2]) c[j] += d[i + j] / 49; const t = c[0] + c[1] + c[2] + 30; return [...c.map(v => v / t), t / 765]; };
  const hats = faces.map(q => { const skin = [151, 9, 205, 425, 50, 280].map(i => colour(...q[i])), mean = skin[0].map((_, j) => skin.reduce((s, c) => s + c[j], 0) / skin.length); let yes = 0, n = 0;
    for (const u of [.14, .22]) for (const v of [-.2, 0, .2]) { const x = q[10][0] + (q[10][0] - q[152][0]) * u + (q[454][0] - q[234][0]) * v, y = q[10][1] + (q[10][1] - q[152][1]) * u + (q[454][1] - q[234][1]) * v; n++; if (hairs(x, y) < .4 && bodies(x, y) > .5) { const c = colour(x, y); if (Math.hypot(...[0, 1, 2].map(j => (c[j] - mean[j]) * 5), c[3] - mean[3]) > .22) yes++; } } return yes >= n * .6; });
  // Dark glasses: the ring round each eye is far darker than the cheeks.
  const shades = faces.map(q => { const tall = dist(q[10], q[152]), mid = a => a.sort((x, y) => x - y)[a.length >> 1], cheek = mid([205, 425, 50, 280].map(i => colour(...q[i])[3])); return [205, 425, 168].every(i => hairs(...q[i]) < .3) && [0, 1].every(e => mid(Array.from({ length: 12 }, (_, i) => colour(q[IRIS[e]][0] + .075 * tall * Math.cos(i * Math.PI / 6), q[IRIS[e]][1] + .075 * tall * Math.sin(i * Math.PI / 6))[3])) < .62 * cheek); });
  return together({ picture, faces, hats, shades, hair: hairs, body: bodies, width: picture.width, height: picture.height });
}

// The smallest circle round a head, hair and hat included.
function headOf(f, { hair, body }) {
  const up = dist(f[10], f[152]), mid = [(f[234][0] + f[454][0]) / 2, (f[10][1] + f[152][1]) / 2], pts = OVAL.map(i => f[i]);
  for (let y = -1.3; y < .4; y += .04) for (let x = -1; x <= 1; x += .04) { const q = [mid[0] + x * up, mid[1] + y * up]; if (hair(...q) > .5 || y < 0 && y > -1.1 && Math.abs(x) < .62 && body(...q) > .5) pts.push(q); }
  return pts;
}
export function ring(pts) {
  let c = [0, 1].map(j => pts.reduce((s, q) => s + q[j], 0) / pts.length), R = 0;
  for (let n = 1; n < 400; n++) { let far = pts[0]; for (const q of pts) if (dist(q, c) > dist(far, c)) far = q; c = c.map((v, j) => v + (far[j] - v) / (n + 1)); }
  for (const q of pts) R = Math.max(R, dist(q, c)); return { c, R };
}
// Two people are seldom close enough together: each head would be a few grooves wide. Up to four are brought together,
// each as large as the table allows, in a picture of their own.
const SEATS = { 2: [.445, [-.445, .07], [.445, .07]], 3: [.415, [-.44, .27], [.44, .27], [0, -.47]], 4: [.37, [-.38, .38], [.38, .38], [-.38, -.38], [.38, -.38]] };
function together(all) {
  const { picture, faces, hats, shades, hair, body } = all, size = f => dist(f[10], f[152]), big = Math.max(...faces.map(size));
  let them = faces.map((f, n) => ({ f, hat: hats[n], dark: shades[n] })).filter(t => size(t.f) > .4 * big).sort((a, b) => size(b.f) - size(a.f)).slice(0, 4); if (them.length < 2) return all;
  them.sort((a, b) => a.f[1][0] - b.f[1][0]); if (them.length > 2) { const low = [...them].sort((a, b) => b.f[1][1] - a.f[1][1]).slice(0, them.length - 2); them = [...them.filter(t => !low.includes(t)), ...low.sort((a, b) => a.f[1][0] - b.f[1][0])]; }      // whoever is lowest sits in front
  const S = 1200, h = S / 2, [r, ...seats] = SEATS[them.length], c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = S; g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high';
  const parts = them.map(({ f }, n) => { const { c: m, R } = ring(headOf(f, all)), k = 1.04 * r * h / R, X = (1 + seats[n][0]) * h, Y = (1 - seats[n][1]) * h; g.save(); g.beginPath(); g.arc(X, Y, r * 1.03 * h, 0, 7); g.clip(); g.drawImage(picture, X - m[0] * k, Y - m[1] * k, picture.width * k, picture.height * k); g.restore(); return { X, Y, k, m }; });
  const at = (x, y) => { let b = parts[0]; for (const p of parts) if (Math.hypot(x - p.X, y - p.Y) < Math.hypot(x - b.X, y - b.Y)) b = p; return b; }, back = (x, y) => { const { X, Y, k, m } = at(x, y); return [(x - X) / k + m[0], (y - Y) / k + m[1]]; };
  const cut = (x, y) => { const p = at(x, y), [u, v] = back(x, y); return Math.hypot(x - p.X, y - p.Y) > r * 1.05 * h || Math.min(u, v, picture.width - u, picture.height - v) < 3; };
  return { picture: c, faces: them.map(({ f }, n) => { const { X, Y, k, m } = parts[n]; return f.map(q => [(q[0] - m[0]) * k + X, (q[1] - m[1]) * k + Y, (q[2] || 0) * k]); }), hats: them.map(t => t.hat), shades: them.map(t => t.dark), hair: (x, y) => hair(...back(x, y)), body: (x, y) => cut(x, y) ? 0 : body(...back(x, y)), width: S, height: S, cut, many: them.length };
}

// Which zoom and place fill the table with the people found.
// `words`: leave room for a row of them underneath.
export function frameOn(all, words = false) {
  const { faces, width, height, many } = all; if (many) return { zoom: words ? (many > 2 ? .68 : .9) : 1, at: [0, words ? (many > 2 ? -.25 : -.03) : 0] };
  const big = Math.max(...faces.map(f => dist(f[10], f[152]))), them = faces.filter(f => dist(f[10], f[152]) > .45 * big), { c, R } = ring(them.flatMap(f => headOf(f, all)));       // a little high, so that there are shoulders under it
  const unit = Math.min(width, height) / 2, size = words ? .62 : them.length === 1 ? .76 : .84, zoom = Math.max(.6, Math.min(8, size / R * unit)), k = zoom / unit;
  const at = [(c[0] - width / 2) * k, -((c[1] - height / 2) * k) - (.87 - R * k)];
  // The rake starts in the middle of the table, which is no place for an eye: moved a little if one is there.
  const marks = them.flatMap(f => [...BROW.flat(2), ...LID.flat(), ...UNDER.flat(), 98, 97, 2, 326, 327, ...LIP_UP, ...LIP_DOWN].map(i => [(f[i][0] - width / 2) * k - at[0], -(f[i][1] - height / 2) * k - at[1]]));
  let best = -9, move = [0, 0]; for (let x = -.12; x < .121; x += .03) for (let y = 0; y < .11; y += .03) { let d = .12; for (const m of marks) d = Math.min(d, Math.hypot(m[0] - x, m[1] - y)); const t = d - .5 * Math.hypot(x, y); if (t > best + 1e-9) { best = t; move = [x, y]; } }
  return { zoom, at: [at[0] + move[0], at[1] + move[1]] };
}

// Lines through points, evenly spaced and rounded.
const curve = (p, closed = false, step = .012) => {
  const n = p.length, g = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))], o = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], m = Math.max(1, Math.ceil(dist(b, c) / step)); for (let k = 0; k < m; k++) { const t = k / m; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } }
  o.push(closed ? o[0] : p[n - 1]); return o;
};
const calmed = (p, w, closed) => { const n = p.length; return p.map((_, i) => { let x = 0, y = 0, s = 0; for (let d = -w; d <= w; d++) { const j = closed ? (i + d + n) % n : i + d; if (j < 0 || j >= n) continue; const k = Math.min(1, closed ? 1 : Math.min(i, n - 1 - i) / w) < Math.abs(d) / w ? 0 : Math.exp(-3 * d * d / (w * w)); x += p[j][0] * k; y += p[j][1] * k; s += k; } return s ? [x / s, y / s] : p[i]; }); };

// The edge of a region given as a function of the place, as closed or open lines.
export function edgeOf(f, M = 190, R = 1.02) {
  const v = new Float32Array((M + 1) ** 2), xy = (i, j) => [-R + 2 * R * i / M, -R + 2 * R * j / M]; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) v[j * (M + 1) + i] = f(...xy(i, j));
  const soft = a => { for (const s of [1, M + 1]) { const b = a; a = b.map((q, i) => { let t = 0, n = 0; for (let d = -2; d <= 2; d++) { const z = b[i + d * s]; if (z !== undefined) { const w = [1, .8, .4][Math.abs(d)]; t += z * w; n += w; } } return t / n; }); } return a; };
  const a = soft(soft(v)), next = new Map(), key = (i, j, e) => `${i},${j},${e}`, spot = new Map();
  const cross = (i, j, e) => { const k = key(i, j, e); if (!spot.has(k)) { const p = a[j * (M + 1) + i], q = e ? a[(j + 1) * (M + 1) + i] : a[j * (M + 1) + i + 1], t = (.5 - p) / (q - p), [x, y] = xy(i, j), h = 2 * R / M; spot.set(k, e ? [x, y + t * h] : [x + t * h, y]); } return k; };
  const join = (p, q) => { (next.get(p) || next.set(p, []).get(p)).push(q); (next.get(q) || next.set(q, []).get(q)).push(p); };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const s = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => a[y * (M + 1) + x] > .5), c = []; if (s[0] !== s[1]) c.push(cross(i, j, 0)); if (s[1] !== s[2]) c.push(cross(i + 1, j, 1)); if (s[3] !== s[2]) c.push(cross(i, j + 1, 0)); if (s[0] !== s[3]) c.push(cross(i, j, 1)); for (let k = 0; k + 1 < c.length; k += 2) join(c[k], c[k + 1]); }
  const seen = new Set(), out = [];
  const walk = from => { const p = []; let k = from; while (k && !seen.has(k)) { seen.add(k); p.push(spot.get(k)); k = next.get(k).find(q => !seen.has(q)); } return p; };
  for (const [k, n] of next) if (n.length === 1 && !seen.has(k)) out.push({ p: walk(k), closed: false });
  for (const k of next.keys()) if (!seen.has(k)) out.push({ p: walk(k), closed: true });
  return out.filter(l => l.p.length > 12).map(({ p, closed }) => ({ closed, p: calmed(p, 6, closed) }));
}

// The portrait itself. `zoom` and `at` say which part of the photo fills the table.
export function portraitLines({ faces, hats = [], shades = [], hair, body, width, height, cut }, { zoom = 1, at = [0, 0], low = -1, inner = false } = {}) {          // `inner`: only what is on the face, for cutting into a relief
  const k = 2 / Math.min(width, height) * zoom, to = q => [(q[0] - width / 2) * k - at[0], -(q[1] - height / 2) * k - at[1]], back = (x, y) => [(x + at[0]) / k + width / 2, -(y + at[1]) / k + height / 2];
  const RIM = .9, lines = [], spots = [], rim = [];        // `rim`: what goes round a head, cheeks included
  const near = q => { let d = 9; for (const s of spots) { const e = Math.abs(s[0] - q[0]); if (e < .2) d = Math.min(d, dist(s, q)); } return d; };
  // Drawn only where there is room beside what is drawn already. `touch`: how near it may come at its ends.
  const add = (p, { room = .092, touch = .05, least = .1, whole = false } = {}) => {
    const L = long(p); let s = 0, run = [], kept = []; const done = () => { if (run.length > 1 && long(run) >= least) kept.push(run); run = []; };
    p.forEach((q, i) => { s += i ? dist(q, p[i - 1]) : 0; const d = near(q), ok = Math.hypot(...q) < RIM && q[1] > low && (whole || d >= room || Math.min(s, L - s) < .1 && d >= touch); if (ok) run.push(q); else done(); });
    done(); for (const r of kept) { lines.push(r); spots.push(...r); } return kept;
  };
  const people = faces.map((f, n) => ({ hat: hats[n], dark: shades[n], f: f.map(to), w: dist(to(f[234]), to(f[454])), h: dist(to(f[10]), to(f[152])) })).filter(({ f, h }) => h > .16 && Math.hypot(...f[1]) < .95).sort((a, b) => b.h - a.h);
  const inside = (q, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > q[1]) !== (e > q[1]) && q[0] < (d - a) * (q[1] - b) / (e - b) + a) c = !c; } return c; };
  const H = (x, y) => hair(...back(x, y)), B = (x, y) => body(...back(x, y));
  for (const { f, h, hat, dark } of people) {
    const P = i => f[i], full = h > .74, some = h > .4, up = [(P(10)[0] - P(152)[0]) / h, (P(10)[1] - P(152)[1]) / h], across = [up[1], -up[0]], lift = (q, u, v = 0) => [q[0] + up[0] * u + across[0] * v, q[1] + up[1] * u + across[1] * v];
    const covered = q => H(...q) > .6;
    // ---- mouth
    const gap = dist(P(13), P(14)), wide = dist(P(78), P(308)), mid3 = [0, 1].map(j => (P(78)[j] + P(308)[j]) / 2), more = q => mid3.map((m, j) => m + (q[j] - m) * 1.14);
    const top = LIP_UP.map(P).map(more), low = LIP_LOW.map(P).map(more), teeth = gap / wide > .09;
    if (dist(P(13), P(14)) > .1 && some) add(curve([...top, ...low.slice(1, -1).reverse()], true), { whole: true });      // wide open
    else if (teeth) add(calmed(curve(LIP_DOWN.map(P).map(more)), 4), { whole: true });                                        // a smile is the line under the teeth
    else add(calmed(curve(LIP_UP.map((i, n) => more([(P(i)[0] + P(LIP_DOWN[n])[0]) / 2, (P(i)[1] + P(LIP_DOWN[n])[1]) / 2]))), 6), { whole: true });
    if (dark && some) {
      const near0 = dist(P(33), P(133)), near1 = dist(P(362), P(263)), R = Math.max(.085, .17 * h), eye = [0, 1].map(e => P(IRIS[e])), r = [near0, near1].map(w => Math.max(.6, Math.min(1, 1.1 * w / Math.max(near0, near1))) * R), loop = (c, a, b) => Array.from({ length: 41 }, (_, i) => lift(c, b * Math.sin(Math.PI * i / 20), a * Math.cos(Math.PI * i / 20)));
      for (const e of [0, 1]) { add(loop(eye[e], r[e], R), { whole: true }); if (R > .12) add(loop(eye[e], r[e] * .38, R * .38), { whole: true }); }
      add([lift(eye[0], R * .3, r[0]), lift(eye[1], R * .3, -r[1])].flatMap((q, i, a) => i ? [q] : Array.from({ length: 9 }, (_, k) => [q[0] + (a[1][0] - q[0]) * k / 9, q[1] + (a[1][1] - q[1]) * k / 9])), { whole: true, least: .02 });
    }
    // ---- eyes: the upper lid, and the pupil hanging from it
    if (!dark || !some) for (const e of [0, 1]) {
      const mid = [0, 1].map(j => LID[e].concat(UNDER[e]).reduce((s, i) => s + P(i)[j], 0) / 18); if (covered(mid)) continue;
      const plain = some && !full, grow = full ? 1.18 : 1.3, big = q => mid.map((m, j) => m + (q[j] - m) * grow), iris = big(P(IRIS[e])), w = dist(P(LID[e][0]), P(LID[e][8]));
      if (plain) { const r = .024; add(Array.from({ length: 17 }, (_, i) => [iris[0] + r * Math.cos(Math.PI * i / 8), iris[1] + r * Math.sin(Math.PI * i / 8)]), { whole: true, least: .05 }); }
      else if (some) { add(curve(LID[e].map(i => lift(big(P(i)), .012))), { whole: true }); const r = Math.min(.034, w * .13); add(Array.from({ length: 17 }, (_, i) => [iris[0] + r * Math.cos(Math.PI * i / 8), iris[1] + r * Math.sin(Math.PI * i / 8)]).map(q => lift(q, -.012)), { whole: true, least: .05 }); }
      else add(Array.from({ length: 15 }, (_, i) => [mid[0] + .02 * Math.cos(Math.PI * i / 7), mid[1] + .02 * Math.sin(Math.PI * i / 7)]), { whole: true, least: .05 });
      // ---- brow, lifted until it clears the lid
      if (some) { const b = BROW[e].map(([i, j]) => [(P(i)[0] + P(j)[0]) / 2, (P(i)[1] + P(j)[1]) / 2]), lid = curve(LID[e].map(i => big(P(i)))); let u = 0; while (u < .07 && Math.min(...b.map(q => Math.min(...lid.map(z => dist(z, lift(q, u)))))) < .105) u += .01; const q = curve(b.map(q => lift(q, u))).filter(q => !covered(q)); if (long(q) > .1) add(q, { room: .085, touch: .07 }); }
    }
    // ---- nose: the underside, and where the head is turned the side that shows
    if (some) { const base = [98, 97, 2, 326, 327].map(P), n = curve([lift(base[0], .035, 0), ...base, lift(base[4], .035, 0)]); add(n, { room: .085, least: .08 }); const turn = (dist(P(1), P(234)) - dist(P(1), P(454))) / dist(P(234), P(454)); if (!inner && Math.abs(turn) > .28 && full) add(curve((turn > 0 ? [358, 279, 420, 399] : [129, 49, 198, 174]).map(P)), { room: .07, touch: 0 }); }
    // ---- jaw, from one ear round the chin to the other, where hair does not hide it
    const ear = OVAL.indexOf(454), jaw = curve(OVAL.slice(ear - 1, OVAL.indexOf(234) + 2).map(P)); let run = []; const runs = [];
    for (const q of jaw) { if (covered(q)) { if (run.length) runs.push(run); run = []; } else run.push(q); } if (run.length) runs.push(run);
    if (!inner) for (const r of runs) rim.push(...add(r, { room: full ? .085 : .068, least: .3 }));
    if (hat) { const i = OVAL.indexOf(251), j = OVAL.indexOf(21); add(curve([...OVAL.slice(j), ...OVAL.slice(0, i + 1)].map(P).map(q => lift(q, .02))), { room: .085, touch: .045, least: .2 }); }       // the brim
  }
  if (!people.length) return [];
  if (inner) return lines;
  const reach = (q, far) => people.some(({ f, h }) => dist(q, [(f[10][0] + f[152][0]) / 2, (f[10][1] + f[152][1]) / 2]) < far * h);
  const faceAt = q => people.some(({ f }) => inside(q, OVAL.map(i => f[i])));
  // ---- hair: first the outside, then the line where it meets the face
  for (const { p, closed } of edgeOf((x, y) => Math.max(0, H(x, y)))) {
    if (long(p) < (closed ? .7 : .3) || !p.some(q => reach(q, .8))) continue;
    const q = closed ? [...p, p[0]] : p, face = q.map(z => faceAt(z) ? 1 : 0), parts = [[], []]; let was = -1, r = null;
    q.forEach((z, i) => { if (face[i] !== was) { if (r) r.push(z); r = [z]; parts[face[i]].push(r); was = face[i]; } else r.push(z); });
    if (closed && parts[face[0]].length > 1 && face[0] === was) { const a = parts[was], last = a.pop(); a[0] = [...last, ...a[0].slice(1)]; }
    if (cut) for (const l of parts) { const o = l.flatMap(r => { const q = []; let w = []; for (const z of r) { if (cut(...back(...z))) { if (w.length > 2) q.push(w); w = []; } else w.push(z); } if (w.length > 2) q.push(w); return q; }); l.splice(0, l.length, ...o); }
    for (const l of parts[0]) rim.push(...add(l, { room: .085, touch: .045, least: .2 })); for (const l of parts[1]) add(l, { room: .09, touch: .045, least: .16 });
  }
  // ---- neck, shoulders, ears: the edge of the person, below and beside the face
  for (const { p, closed } of edgeOf((x, y) => Math.max(0, B(x, y), H(x, y)))) { if (!p.some(q => reach(q, 1.6))) continue; if (closed && long(p) < 1) continue; let run = [];
    for (const z of closed ? [...p, p[0], null] : [...p, null]) { const e = z && back(...z); if (e && !cut?.(...e) && Math.min(e[0], e[1], width - e[0], height - e[1]) * k > .05) run.push(z); else { if (run.length > 2 && !(long(run) < 1.3 && long(run) > 1.9 * dist(run[0], run.at(-1)))) rim.push(...add(run, { room: .09, touch: .05, least: .22 }).filter(l => l.every(q => reach(q, .72)))); run = []; } } }
  // A head is one line all round: where jaw and hair end close together and lead into each other, they are joined.
  for (let again = true; again;) {
    again = false; let best = .17, pick = null; const lead = (l, e) => { const a = e ? l.at(-1) : l[0], b = e ? l[Math.max(0, l.length - 6)] : l[Math.min(l.length - 1, 5)], d = dist(a, b) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; };
    for (let i = 0; i < rim.length; i++) for (let j = i; j < rim.length; j++) for (const e of [0, 1]) for (const g of [0, 1]) {
      if (i === j && (e >= g || long(rim[i]) < 1)) continue; const a = e ? rim[i].at(-1) : rim[i][0], b = g ? rim[j].at(-1) : rim[j][0], d = dist(a, b), u = lead(rim[i], e), v = lead(rim[j], g); if (d < 1e-6 || d > best || u[0] * v[0] + u[1] * v[1] > .2) continue;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (lines.some(l => l !== rim[i] && l !== rim[j] && l.some(z => dist(z, mid) < .045))) continue; best = d; pick = [i, j, e, g];
    }
    if (!pick) break; again = true; const [i, j, e, g] = pick, a = rim[i], b = rim[j];
    if (i === j) { a.push([...a[0]]); rim.splice(i, 1); continue; }
    const one = [...(e ? a : [...a].reverse()), ...(g ? [...b].reverse() : b)]; lines.splice(lines.indexOf(a), 1); lines.splice(lines.indexOf(b), 1); lines.push(one); rim.splice(j, 1); rim[i] = one;
  }
  return lines;
}
