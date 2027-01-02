// A photo as the few bold lines that make it recognisable. The ball's groove is a twelfth of the table
// wide, so shading is lost in sand: what survives is where light turns to dark, drawn as a person would.
// The method is the coherent line drawing of Kang, Lee and Chui: a difference of Gaussians across each
// edge, added up along it, so that broken edges run together and grain falls away.
import { thin, follow, soft, smooth, simpler, trace } from './trace.js';
const N = 320, C = N / 2, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const long = p => p.reduce((s, q, i) => i ? s + dist(q, p[i - 1]) : 0, 0);

function blurred(a, s) {
  const r = Math.ceil(s * 2.6), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), sum = k.reduce((x, y) => x + y, 0);
  const run = (src, sx, sy) => { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let t = 0; for (let i = -r; i <= r; i++) t += k[i + r] * src[Math.max(0, Math.min(N - 1, y + i * sy)) * N + Math.max(0, Math.min(N - 1, x + i * sx))]; o[y * N + x] = t / sum; } return o; };
  return run(run(a, 1, 0), 0, 1);
}
// Evens out skin, fur and grain but not the edges between things.
function calm(a) {
  const o = a.slice(), R = 4, near = [], like = Float32Array.from({ length: 1025 }, (_, i) => Math.exp(-((i / 1024) ** 2) / .045));
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= 18) near.push([j * N + i, Math.exp(-(i * i + j * j) / 24)]);
  const step = Int32Array.from(near, q => q[0]), fall = Float32Array.from(near, q => q[1]), n = near.length;
  for (let y = R; y < N - R; y++) for (let x = R; x < N - R; x++) { const c = y * N + x, v = a[c]; let t = 0, w = 0;
    for (let k = 0; k < n; k++) { const q = a[c + step[k]], f = fall[k] * like[Math.min(1024, Math.abs(q - v) * 1024 | 0)]; t += q * f; w += f; } o[c] = t / w; }
  return o;
}
const look = (a, x, y) => {
  const X = Math.max(0, Math.min(N - 1.001, x)), Y = Math.max(0, Math.min(N - 1.001, y)), i = X | 0, j = Y | 0, f = X - i, g = Y - j, o = j * N + i;
  return (a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + N] * (1 - f) + a[o + N + 1] * f) * g;
};
// How much each place looks like the dark side of an edge: below nought where it does.
function edges(g, fine) {
  const s = blurred(g, 1.5), E = new Float32Array(N * N), F = new Float32Array(N * N), G = new Float32Array(N * N);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x, a = (s[i + 1] - s[i - 1]) / 2, b = (s[i + N] - s[i - N]) / 2; E[i] = a * a; F[i] = a * b; G[i] = b * b; }
  const e = blurred(E, 5), f = blurred(F, 5), h = blurred(G, 5), nx = new Float32Array(N * N), ny = new Float32Array(N * N);
  for (let i = 0; i < nx.length; i++) { const l = .5 * (e[i] + h[i] + Math.sqrt((e[i] - h[i]) ** 2 + 4 * f[i] * f[i])), a = l - h[i], b = f[i], n = Math.hypot(a, b); nx[i] = n < 1e-12 ? 1 : a / n; ny[i] = n < 1e-12 ? 0 : b / n; }
  const sc = fine, sm = 7, R = Math.round(4.8 * sc), bell = (t, q) => Math.exp(-t * t / (2 * q * q)) / (q * 2.5066), K = [];
  for (let t = -R; t <= R; t++) K.push(bell(t, sc) - .985 * bell(t, 1.6 * sc));
  const a = new Float32Array(N * N), o = new Float32Array(N * N), along = Array.from({ length: 18 }, (_, t) => bell(t, sm));
  const far = (x, y) => (x - C) ** 2 + (y - C) ** 2 > 1.02 * C * C;       // outside the table: not worked out
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (far(x, y)) continue; const i = y * N + x; let v = 0; for (let t = -R; t <= R; t++) v += K[t + R] * look(g, x + t * nx[i], y + t * ny[i]); a[i] = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (far(x, y)) continue;
    const i = y * N + x; let v = a[i] * bell(0, sm), w = bell(0, sm);
    for (const d of [1, -1]) {
      let px = x, py = y, cx = -ny[i] * d, cy = nx[i] * d;
      for (let t = 1; t < 2.5 * sm; t++) {
        px += cx; py += cy; if (px < 0 || py < 0 || px > N - 1 || py > N - 1) break;
        const j = Math.round(py) * N + Math.round(px), q = -ny[j] * cx + nx[j] * cy < 0 ? -1 : 1; cx = -ny[j] * q; cy = nx[j] * q;
        const k = along[t]; v += k * look(a, px, py); w += k;
      }
    }
    o[i] = v / w;
  }
  return o;
}

// `detail` 0 to 1: how much is drawn. `zoom` and `at` choose the part of the photo that fills the table.
export function photoLines(picture, { detail = .5, zoom = 1, at = [0, 0] } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true }), k = N / Math.min(picture.width, picture.height) * zoom;
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = 'high';
  const X = C - picture.width * k / 2 - at[0] * C, Y = C - picture.height * k / 2 + at[1] * C, X1 = X + picture.width * k, Y1 = Y + picture.height * k;
  g.drawImage(picture, X, Y, X1 - X, Y1 - Y);
  const px = g.getImageData(0, 0, N, N).data; let v = new Float32Array(N * N);
  // Two things can be equally bright and yet plainly differ in colour: then the colour that parts them best is used.
  const grey = w => { const o = new Float32Array(N * N); for (let i = 0; i < o.length; i++) o[i] = Math.cbrt(w[0] * (px[i * 4] / 255) ** 2.2 + w[1] * (px[i * 4 + 1] / 255) ** 2.2 + w[2] * (px[i * 4 + 2] / 255) ** 2.2); return o; };
  const clear = o => { const s = blurred(o, 2.5); let t = 0; for (let y = 4; y < N - 4; y += 2) for (let x = 4; x < N - 4; x += 2) if (Math.hypot(x - C, y - C) < .9 * C) t += Math.sqrt(Math.hypot(s[y * N + x + 2] - s[y * N + x - 2], s[(y + 2) * N + x] - s[(y - 2) * N + x])); return t; };
  let most = 0; for (const [w, bar] of [[[.3, .59, .11], 1.12], [[1, 0, 0], 1], [[0, 1, 0], 1], [[0, 0, 1], .96]]) { const o = grey(w), t = clear(o) * bar; if (t > most) { most = t; v = o; } }
  v = calm(calm(v));
  // A faint edge in a quiet place, such as a cheek, matters as much as a strong one in a busy place.
  const raw = edges(v, 3.6 - 1.2 * detail), sq = blurred(raw.map(x => x * x), 22), all = Math.sqrt(raw.reduce((s, x) => s + x * x, 0) / raw.length);
  const e = raw.map((x, i) => x > -.0018 ? 0 : x / (Math.sqrt(sq[i]) + .15 * all + .0025)), inside = (x, y) => Math.hypot(x - C, y - C) < .91 * C && (X > 0 ? x > X + 9 : true) && (Y > 0 ? y > Y + 9 : true) && (X1 < N ? x < X1 - 9 : true) && (Y1 < N ? y < Y1 - 9 : true), here = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x, y)) here.push(e[y * N + x]);
  const cut = Math.min(-.05, here.sort((a, b) => a - b)[Math.floor(here.length * (.09 + .11 * detail))]), m = new Uint8Array(N * N);
  for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) m[y * N + x] = inside(x, y) && e[y * N + x] < cut ? 1 : 0;
  let runs = follow(thin(m, N, N), N).map(b => b.p).filter(p => p.length > 3);
  // Lines that end close together and point at each other are one line.
  const way = (p, end) => { const q = end ? p.at(-1) : p[0], r = end ? p[Math.max(0, p.length - 9)] : p[Math.min(p.length - 1, 8)], l = dist(q, r) || 1; return [(q[0] - r[0]) / l, (q[1] - r[1]) / l]; };
  for (let again = true; again;) {
    again = false; let best = .35, pick = null;
    for (let i = 0; i < runs.length; i++) for (let j = i; j < runs.length; j++) for (const a of [0, 1]) for (const b of [0, 1]) {
      if (i === j && (a >= b || runs[i].length < 40)) continue;
      const p = a ? runs[i].at(-1) : runs[i][0], q = b ? runs[j].at(-1) : runs[j][0], l = dist(p, q); if (l > .19 * C) continue;
      const u = way(runs[i], a), w = way(runs[j], b), d = l < 1.5 ? null : [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      const fit = d ? Math.min(u[0] * d[0] + u[1] * d[1], -w[0] * d[0] - w[1] * d[1]) : -(u[0] * w[0] + u[1] * w[1]), s = fit - l / (.45 * C) - (Math.min(runs[i].length, runs[j].length) < .25 * C ? .2 : 0);     // a short one, such as a pupil, has to be right in line

      if (s > best) { best = s; pick = [i, j, a, b]; }
    }
    if (pick) { const [i, j, a, b] = pick; again = true; if (i === j) { runs[i].push(runs[i][0]); const [s] = runs.splice(i, 1); (runs.shut ||= []).push(s); continue; }
      const p = a ? runs[i] : [...runs[i]].reverse(), q = b ? [...runs[j]].reverse() : runs[j], shut = runs.shut; runs = runs.filter((_, k) => k !== i && k !== j); runs.shut = shut; runs.push([...p, ...q]); }
  }
  runs = [...runs, ...(runs.shut || [])];
  // The strongest first; the rest only where there is room beside them for the sand.
  const unit = p => soft(simpler(smooth(smooth(p, 4), 4), .5).map(([x, y]) => [(x - C) / C, (C - y) / C]));
  const list = runs.map(p => ({ p: unit(p), w: p.reduce((s, [x, y]) => s - e[Math.round(y) * N + Math.round(x)], 0) })).sort((a, b) => b.w - a.w);
  const kept = [], spots = [], least = .20 - .12 * detail, APART = .088, near = q => { let d = 9; for (const s of spots) d = Math.min(d, Math.abs(s[0] - q[0]) + Math.abs(s[1] - q[1]) > .2 ? 9 : dist(s, q)); return d; };
  for (const { p } of list) {
    const L = long(p); if (L < least) continue;
    const a = near(p[0]) < .035, b = near(p.at(-1)) < .035; let s = 0, run = [];
    const done = () => { if (long(run) >= least) { kept.push(run); } run = []; }, fresh = kept.length;
    p.forEach((q, i) => { s += i ? dist(q, p[i - 1]) : 0; if (near(q) >= APART || a && s < .12 || b && L - s < .12) run.push(q); else done(); });
    done(); for (const r of kept.slice(fresh)) spots.push(...r);
  }
  return kept;
}

// A photo as a stencil: thin dark parts become lines, wide ones an outline filled with deep rings. For a dark shape
// on a light ground, or the other way about. Gives the lines, and how dark each place is for `MSG.sketch`.
export function photoShapes(picture, { detail = .5, zoom = 1, at = [0, 0] } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true }), k = N / Math.min(picture.width, picture.height) * zoom, w = picture.width * k, h = picture.height * k;
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = 'high'; g.drawImage(picture, C - w / 2 - at[0] * C, C - h / 2 + at[1] * C, w, h);
  const px = g.getImageData(0, 0, N, N).data, v = new Float32Array(N * N); for (let i = 0; i < v.length; i++) v[i] = Math.cbrt((.299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]) / 255);
  // Against what lies round it, so that one side in shadow does not go all dark. Then the cut that parts the two best.
  const wide = blurred(v, 34), d = blurred(v, 3).map((x, i) => x - .6 * wide[i]), inn = i => Math.hypot(i % N - C, (i / N | 0) - C) < .93 * C;
  let lo = 9, hi = -9; for (let i = 0; i < d.length; i++) if (inn(i)) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
  if (hi - lo < .02) return { lines: [], dark: () => 0 };
  const hist = new Float64Array(256); for (let i = 0; i < d.length; i++) if (inn(i)) hist[(d[i] - lo) / (hi - lo) * 255 | 0]++;
  let all = 0, sum = 0; hist.forEach((n, q) => { all += n; sum += n * q; });
  let a = 0, s = 0, best = 0, cut = 127; for (let q = 0; q < 255; q++) { a += hist[q]; s += hist[q] * q; if (!a || a === all) continue; const z = a * (all - a) * (s / a - (sum - s) / (all - a)) ** 2; if (z > best) { best = z; cut = q; } }
  cut = Math.max(8, Math.min(247, cut + (detail - .5) * 60));
  const m = new Uint8Array(N * N); let n = 0; for (let i = 0; i < m.length; i++) if (inn(i) && (d[i] - lo) / (hi - lo) * 255 < cut) { m[i] = 1; n++; }
  if (n > all / 2) for (let i = 0; i < m.length; i++) if (inn(i)) m[i] = 1 - m[i];                // a light shape on a dark ground
  // Wide enough to hold rings: what is left after wearing it down by half a groove's reach and growing it again.
  const reach = .075 * C, far = q => { const o = new Float32Array(N * N), D = Math.SQRT2; for (let i = 0; i < o.length; i++) o[i] = q[i] ? 1e6 : 0;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; o[i] = Math.min(o[i], o[i - 1] + 1, o[i - N] + 1, o[i - N - 1] + D, o[i - N + 1] + D); }
    for (let y = N - 2; y > 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; o[i] = Math.min(o[i], o[i + 1] + 1, o[i + N] + 1, o[i + N + 1] + D, o[i + N - 1] + D); } return o; };
  const core = far(m), back = far(core.map(q => q > reach ? 0 : 1)), soft = blurred(Float32Array.from(m, (q, i) => q && back[i] <= reach + 1.5 ? 1 : 0), 2);
  const im = g.createImageData(N, N); for (let i = 0; i < m.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = m[i] ? 0 : 255; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  let lines = []; try { lines = trace(c, { detail: .9, still: true }).lines; } catch { /* nothing there is large enough */ }
  const near = q => Math.max(0, Math.min(N - 1, Math.round(q)));
  return { lines: lines.map(l => l.filter(z => Math.hypot(...z) < .9)).filter(l => long(l) > .04), dark: (x, y) => soft[near((1 - y) * C) * N + near((x + 1) * C)] };
}

// A photo of the sand with each place shown against what lies around it, so that every groove stands out
// however dim or coloured the light was.
export function grooves(picture, most = 900) {
  const k = Math.min(1, most / Math.max(picture.naturalWidth || picture.width, picture.naturalHeight || picture.height)), W = Math.round((picture.naturalWidth || picture.width) * k), H = Math.round((picture.naturalHeight || picture.height) * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(picture, 0, 0, W, H);
  const im = g.getImageData(0, 0, W, H), d = im.data, w = W + 1, L = new Float32Array(W * H), sum = new Float64Array(w * (H + 1)), R = Math.max(4, Math.round(Math.max(W, H) / 40));
  for (let i = 0; i < L.length; i++) L[i] = d[4 * i] * .5 + d[4 * i + 1] * .6 + d[4 * i + 2] * .3;
  for (let y = 0; y < H; y++) { let a = 0; for (let x = 0; x < W; x++) { a += L[y * W + x]; sum[(y + 1) * w + x + 1] = sum[y * w + x + 1] + a; } }
  const off = new Float32Array(W * H); let all = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R), x0 = Math.max(0, x - R), x1 = Math.min(W, x + R), v = L[y * W + x] - (sum[y1 * w + x1] - sum[y0 * w + x1] - sum[y1 * w + x0] + sum[y0 * w + x0]) / ((y1 - y0) * (x1 - x0)); off[y * W + x] = v; all += v * v; }
  const gain = Math.min(6, 44 / (Math.sqrt(all / off.length) + 1));
  for (let i = 0; i < L.length; i++) { const z = 128 + off[i] * gain; d[4 * i] = z * 1.03; d[4 * i + 1] = z * .99; d[4 * i + 2] = z * .88; }
  g.putImageData(im, 0, 0); return c;
}
