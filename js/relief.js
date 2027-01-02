// People in relief: the rows of the rake rise over a head as if it lay under the sand. The shape is modelled from where
// the finder says everything is: a dome for the head, hair a little above it, then nose, eyes, lips and brows.
import { OVAL, LID, UNDER, IRIS, BROW, LIP_UP, LIP_DOWN, dist } from './portrait.js';
const M = 300, R = 1, TAU = Math.PI * 2;
export function portraitRelief({ faces, hats = [], shades = [], hair, body, width, height }, { zoom = 1, at = [0, 0], low = -1, cut = false } = {}) {          // `cut`: eyes, brows and mouth are left for the ball to draw
  const k = 2 / Math.min(width, height) * zoom, to = q => [(q[0] - width / 2) * k - at[0], -(q[1] - height / 2) * k - at[1]], back = (x, y) => [(x + at[0]) / k + width / 2, -(y + at[1]) / k + height / 2];
  const H = new Float32Array(M * M), X = i => -R + 2 * R * (i % M) / (M - 1), Y = i => R - 2 * R * (i / M | 0) / (M - 1), px = 2 * R / (M - 1);
  const people = faces.map((f, n) => ({ hat: hats[n], dark: shades[n], f: f.map(to), h: dist(to(f[10]), to(f[152])) })).filter(({ h }) => h > .2).sort((a, b) => b.h - a.h); if (!people.length) return null;
  const inside = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  const far = m => { const o = new Float32Array(M * M), D = Math.SQRT2; for (let i = 0; i < o.length; i++) o[i] = m[i] ? 1e6 : 0;
    for (let y = 1; y < M; y++) for (let x = 1; x < M - 1; x++) { const i = y * M + x; o[i] = Math.min(o[i], o[i - 1] + 1, o[i - M] + 1, o[i - M - 1] + D, o[i - M + 1] + D); }
    for (let y = M - 2; y >= 0; y--) for (let x = M - 2; x > 0; x--) { const i = y * M + x; o[i] = Math.min(o[i], o[i + 1] + 1, o[i + M] + 1, o[i + M + 1] + D, o[i + M - 1] + D); } return o.map(v => v * px); };
  const soft = (a, r) => { for (const s of [1, M, 1, M]) { const b = a; a = b.map((_, i) => { let t = 0, n = 0; for (let d = -r; d <= r; d++) { const q = b[i + d * s]; if (q !== undefined) { t += q; n++; } } return t / n; }); } return a; };
  const round = (m, w) => soft(far(m).map(d => { const q = 1 - Math.min(1, d / w); return Math.sqrt(Math.max(0, 1 - q * q)); }), 2);
  const hairs = new Uint8Array(M * M), heads = new Uint8Array(M * M), them = new Uint8Array(M * M), ovals = people.map(({ f }) => OVAL.map(i => f[i]));
  const near = (x, y, r) => people.some(({ f, h }) => Math.hypot(x - (f[10][0] + f[152][0]) / 2, y - (f[10][1] + f[152][1]) / 2) < r * h);
  // A hat is what there is of them above the forehead.
  const capped = (x, y) => people.some(({ f, h, hat }) => hat && ((x - f[10][0]) * (f[10][0] - f[152][0]) + (y - f[10][1]) * (f[10][1] - f[152][1])) / h > -.03 * h);
  for (let i = 0; i < M * M; i++) { const x = X(i), y = Y(i); if (Math.hypot(x, y) > 1) continue; const q = back(x, y); if ((hair(...q) > .5 || capped(x, y) && body(...q) > .5) && near(x, y, 1.1)) hairs[i] = 1; heads[i] = hairs[i] || ovals.some(o => inside(x, y, o)) ? 1 : 0; them[i] = heads[i] || y > low && near(x, y, 1.5) && body(...q) > .5 ? 1 : 0; }
  const big = people[0].h, S0 = big / 1.68, dome = round(heads, .52 * big), crown = round(hairs, .07 * big), trunk = round(them, .22 * big);
  for (let i = 0; i < H.length; i++) H[i] = S0 * (.60 * dome[i] + .13 * crown[i] + .20 * trunk[i] * (heads[i] ? 1 : 1));
  for (const { f, h, dark } of people) {
    const S = h / 1.68, P = i => f[i], up = [(P(10)[0] - P(152)[0]) / h, (P(10)[1] - P(152)[1]) / h], over = [up[1], -up[0]], face = OVAL.map(i => P(i));
    const mid = a => [0, 1].map(j => a.reduce((s, i) => s + P(i)[j], 0) / a.length), box = (c, r, fn) => { const x0 = Math.max(0, Math.floor((c[0] - r + R) / px)), x1 = Math.min(M - 1, Math.ceil((c[0] + r + R) / px)), y0 = Math.max(0, Math.floor((R - c[1] - r) / px)), y1 = Math.min(M - 1, Math.ceil((R - c[1] + r) / px)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * M + x; if (!hairs[i]) H[i] += fn(X(i), Y(i)); } };
    // a rounded hill or hollow, `a` across and `b` up
    const bump = (c, a, b, z) => box(c, 3 * Math.max(a, b) * S, (x, y) => { const u = ((x - c[0]) * over[0] + (y - c[1]) * over[1]) / (a * S), v = ((x - c[0]) * up[0] + (y - c[1]) * up[1]) / (b * S); return z * S * Math.exp(-u * u - v * v); });
    // the same along a line
    const ridge = (line, w, z, end = null) => { const c = [0, 1].map(j => line.reduce((s, q) => s + q[j], 0) / line.length), r = Math.max(...line.map(q => dist(q, c))) + 3 * w * S; box(c, r, (x, y) => { let d = 9, t = 0; for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [e, g] = line[i], n = (e - a) ** 2 + (g - b) ** 2 || 1e-9, q = Math.max(0, Math.min(1, ((x - a) * (e - a) + (y - b) * (g - b)) / n)), l = Math.hypot(x - a - q * (e - a), y - b - q * (g - b)); if (l < d) { d = l; t = (i - 1 + q) / (line.length - 1); } } return z * S * Math.exp(-((d / (w * S)) ** 2)) * (end ? end(t) : 1); }); };
    ridge([168, 6, 197, 195, 5, 4, 1].map(P), .075, .26, t => .12 + .88 * t ** 1.3); bump(P(1), .07, .06, .08); bump(P(48), .055, .045, .09); bump(P(278), .055, .045, .09); ridge([97, 2, 326].map(P), .03, -.10);
    if (cut) { for (const e of [0, 1]) bump(P(e ? 425 : 205), .15, .11, .08); bump(mid([152, 200]), .12, .08, .10); continue; }
    for (const e of [0, 1]) {
      const c = mid([...LID[e], ...UNDER[e]]), wide = dist(P(LID[e][0]), P(LID[e][8])) / S;
      if (dark) { const r = .20, o = P(IRIS[e]), w = Math.max(.6, Math.min(1, wide / Math.max(...[0, 1].map(j => dist(P(LID[j][0]), P(LID[j][8])) / S)))); ridge(Array.from({ length: 33 }, (_, i) => [0, 1].map(j => o[j] + S * r * (w * Math.cos(TAU * i / 32) * over[j] + Math.sin(TAU * i / 32) * up[j]))), .030, .20); bump(o, r * .6 * w, r * .6, -.10); continue; }
      const big = q => c.map((m, j) => m + (q[j] - m) * 1.28), lid = LID[e].map(i => big(P(i))), low = UNDER[e].map(i => big(P(i)));      // blank and a little large, like those of a bust
      bump([c[0] + up[0] * .035 * S, c[1] + up[1] * .035 * S], wide * .72, .10, -.17); bump(c, wide * .52, .062, .20); ridge(lid, .024, -.17); ridge(low, .018, -.07);
      ridge(BROW[e].map(([i, j]) => { const q = mid([i, j]); return [q[0] + up[0] * .03 * S, q[1] + up[1] * .03 * S]; }), .042, .16); bump(P(e ? 425 : 205), .15, .11, .08);
    }
    const gap = dist(P(13), P(14)) / S, upper = [61, 40, 37, 0, 267, 270, 291].map((i, n) => mid([i, [78, 80, 82, 13, 312, 310, 308][n]])), lower = [61, 91, 84, 17, 314, 321, 291].map((i, n) => mid([i, [78, 88, 87, 14, 317, 318, 308][n]]));
    ridge(upper, .036, .11); ridge(lower, .046, .13); if (gap > .05) { ridge(LIP_UP.map(P), .018, -.13); ridge(LIP_DOWN.map(P), .018, -.13); } else ridge(LIP_UP.map((i, n) => mid([i, LIP_DOWN[n]])), .020, -.16);
    bump(mid([152, 200]), .12, .08, .10);
  }
  const out = soft(H, 1);
  return (x, y) => { const u = (x + R) / px, v = (R - y) / px; if (u < 0 || v < 0 || u > M - 1 || v > M - 1) return 0; const i = Math.min(M - 2, u | 0), j = Math.min(M - 2, v | 0), a = u - i, b = v - j, q = j * M + i; return .36 * Math.max(0, (out[q] * (1 - a) + out[q + 1] * a) * (1 - b) + (out[q + M] * (1 - a) + out[q + M + 1] * a) * b); };
}
// Where lines on the face end up once the rows have been pushed up under them. Each moves as one piece, or it would be
// pulled out of shape where the head falls away.
export const raised = (lines, lift) => lines.map(l => { const up = l.map(([x, y]) => lift(x, y)).sort((a, b) => a - b), most = up[Math.floor(up.length * .6)]; return l.map(([x, y]) => [x, y + most]); });
// Closer than a line portrait: an eye has to be several rows tall.
export function frameRelief({ faces, width, height, many }, other, words = false) {
  if (many || faces.length > 1) return other; const f = faces[0], h = dist(f[10], f[152]), unit = Math.min(width, height) / 2, k = (words ? .84 : 1.34) / h, c = [0, 1].map(j => f[10][j] * (words ? .39 : .64) + f[152][j] * (words ? .61 : .36));      // low, as the rows push it up
  return { zoom: Math.min(8, k * unit), at: [(c[0] - width / 2) * k, -(c[1] - height / 2) * k] };
}

// A thing in relief: its outline puffed up like a cushion, with what is light or dark on it raised or hollowed a little.
// `on` says how sure it is that a place belongs to the thing; `detail`, how much the surface shows.
export function subjectRelief(picture, on, { zoom, at, detail = .5 }) {
  const M = 300, R = 1, px = 2 * R / (M - 1), { width, height } = picture, k = 2 / Math.min(width, height) * zoom, c = document.createElement('canvas'); c.width = c.height = M; const g = c.getContext('2d', { willReadFrequently: true }), z = M / 2 * k; g.fillStyle = '#fff'; g.fillRect(0, 0, M, M); g.imageSmoothingQuality = 'high'; g.drawImage(picture, M / 2 - width * z / 2 - at[0] * M / 2, M / 2 - height * z / 2 + at[1] * M / 2, width * z, height * z);
  const d = g.getImageData(0, 0, M, M).data, v = Float32Array.from({ length: M * M }, (_, i) => Math.cbrt((.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]) / 255));
  const m = Uint8Array.from({ length: M * M }, (_, i) => { const x = -R + (i % M) * px, y = R - (i / M | 0) * px; return Math.hypot(x, y) < .97 && on(x, y) > .5 ? 1 : 0; });
  const far = m => { const o = new Float32Array(M * M), D = Math.SQRT2; for (let i = 0; i < o.length; i++) o[i] = m[i] ? 1e6 : 0; for (let y = 1; y < M; y++) for (let x = 1; x < M - 1; x++) { const i = y * M + x; o[i] = Math.min(o[i], o[i - 1] + 1, o[i - M] + 1, o[i - M - 1] + D, o[i - M + 1] + D); } for (let y = M - 2; y >= 0; y--) for (let x = M - 2; x > 0; x--) { const i = y * M + x; o[i] = Math.min(o[i], o[i + 1] + 1, o[i + M] + 1, o[i + M + 1] + D, o[i + M - 1] + D); } return o.map(v => v * px); };
  const soft = (a, r, w = null) => { for (const s of [1, M, 1, M]) { const b = a; a = b.map((_, i) => { let t = 0, n = 0; for (let q = -r; q <= r; q++) { const j = i + q * s, z = b[j]; if (z !== undefined && (!w || w[j])) { t += z; n++; } } return n ? t / n : 0; }); } return a; };
  const dome = far(m).map(d => { const q = 1 - Math.min(1, d / .30); return Math.sqrt(Math.max(0, 1 - q * q)); }), fine = soft(v, 3, m), wide = soft(v, 20, m), e = far(m);
  let s = 0, n = 0; for (let i = 0; i < v.length; i++) if (m[i]) { s += (fine[i] - wide[i]) ** 2; n++; } const sd = Math.sqrt(s / n) || 1;
  const H = soft(Float32Array.from(dome, (q, i) => m[i] ? .15 * q + (.01 + .05 * detail) * Math.max(-1.6, Math.min(1.6, (fine[i] - wide[i]) / sd)) * Math.min(1, e[i] / .06) : 0), 1);
  return (x, y) => { const u = Math.max(0, Math.min(M - 1.001, (x + R) / px)), w = Math.max(0, Math.min(M - 1.001, (R - y) / px)), i = u | 0, j = w | 0, a = u - i, b = w - j, q = j * M + i; return Math.max(0, (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + M] * (1 - a) + H[q + M + 1] * a) * b); };
}

// Lines on a raised badge: a plate with rounded corners stands up round them, and they are cut into it. Gives the lines,
// made to fit, and the shape of the plate.
export function badge(lines) {
  const xs = lines.flat().map(p => p[0]), ys = lines.flat().map(p => p[1]), w = (Math.max(...xs) - Math.min(...xs)) / 2, h = (Math.max(...ys) - Math.min(...ys)) / 2, c = [Math.max(...xs) - w, Math.max(...ys) - h], HIGH = .10;
  const plate = s => [(w * s + .13) * 1.09, (h * s + .13) * 1.09], out = ([a, b]) => { let m = 0; for (let t = 0; t < TAU / 4; t += .05) { const x = Math.cos(t), y = Math.sin(t), q = (x ** 3 + y ** 3) ** (1 / 3); m = Math.max(m, Math.hypot(a * x / q, b * y / q + HIGH / 2)); } return m; };
  let s = 1.25; while (s > .3 && out(plate(s)) > .93) s -= .01;
  const [a, b] = plate(s), low = -HIGH / 2, edge = Math.min(a, b);
  return { s, lines: lines.map(l => l.map(([x, y]) => [(x - c[0]) * s, (y - c[1]) * s + low + .085])), lift: (x, y) => { const e = (Math.abs(x / a) ** 3 + Math.abs((y - low) / b) ** 3) ** (1 / 3), q = 1 - Math.min(1, Math.max(0, (1 - e) * edge / .10)); return HIGH * Math.sqrt(1 - q * q); } };
}
