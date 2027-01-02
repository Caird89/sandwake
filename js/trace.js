// A logo, or any flat picture, turned into lines the ball can draw. Strokes become the line down their
// middle, solid areas become their outline, and what is too small or too close for sand is left out.
const N = 640, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const long = p => p.reduce((s, q, i) => i ? s + dist(q, p[i - 1]) : 0, 0);

// Ink is whatever differs from the background, so colours and white-on-black both work.
export function inkOf(picture, swap = false) {
  const k = N / Math.max(picture.width, picture.height), W = Math.max(8, Math.round(picture.width * k)) + 8, H = Math.max(8, Math.round(picture.height * k)) + 8;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(picture, 4, 4, W - 8, H - 8);
  const px = g.getImageData(0, 0, W, H).data, d = new Float32Array(W * H);
  let ground = [255, 255, 255];
  let clear = 0; for (let i = 0; i < W * H; i++) { const x = i % W, y = i / W | 0; if (x > 4 && y > 4 && x < W - 5 && y < H - 5 && px[i * 4 + 3] < 40) clear++; }
  if (clear > W * H * .04) for (let i = 0; i < W * H; i++) d[i] = px[i * 4 + 3];               // see-through background
  else {
    const edge = [[], [], []];
    for (let x = 6; x < W - 6; x++) for (const y of [6, H - 7]) for (let j = 0; j < 3; j++) edge[j].push(px[(y * W + x) * 4 + j]);
    for (let y = 6; y < H - 6; y++) for (const x of [6, W - 7]) for (let j = 0; j < 3; j++) edge[j].push(px[(y * W + x) * 4 + j]);
    const back = ground = edge.map(e => e.sort((a, b) => a - b)[e.length >> 1]);
    for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) { const i = y * W + x; d[i] = Math.min(255, Math.hypot(px[i * 4] - back[0], px[i * 4 + 1] - back[1], px[i * 4 + 2] - back[2])); }
  }
  // The cut that parts the two best (Otsu), never so low that noise counts as ink.
  const hist = new Float64Array(256); for (const v of d) hist[v | 0]++;
  let sum = 0, all = W * H; hist.forEach((n, v) => { sum += n * v; });
  let w0 = 0, s0 = 0, best = 0, cut = 60;
  for (let v = 0; v < 255; v++) { w0 += hist[v]; s0 += hist[v] * v; if (!w0 || w0 === all) continue; const q = w0 * (all - w0) * (s0 / w0 - (sum - s0) / (all - w0)) ** 2; if (q > best) { best = q; cut = v; } }
  cut = Math.max(28, cut);
  // Pale tints of a logo count too, unless that takes in far more of the picture, as paper or a photo would.
  const over = v => { let n = 0; for (let i = v + 1; i < 256; i++) n += hist[i]; return n; };
  for (const v of [40, 60, 80]) if (v < cut && over(v) < over(cut) * 1.45) { cut = v; break; }
  const ink = new Uint8Array(W * H);
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x, on = d[i] > cut; ink[i] = (swap ? !on && x > 4 && y > 4 && x < W - 5 && y < H - 5 : on) ? 1 : 0; }
  return { ink: hairs(ink, W, H), W, H, px, ground };
}

// Fine gaps that run a long way are highlights inside a shape, far too thin for sand: they are filled in.
function hairs(ink, W, H) {
  const wide = depth(ink.map(v => v ? 0 : 1), W, H).map(v => v <= 2 ? 1 : 0), shut = depth(wide, W, H), gap = new Uint8Array(W * H);
  for (let i = 0; i < gap.length; i++) gap[i] = !ink[i] && shut[i] > 2 ? 1 : 0;
  for (const c of parts({ ink: gap, W, H })) if (c.length > N * .25) for (const i of c) ink[i] = 1;
  return ink;
}

// What is drawn on a solid shape: gaps in it that are strokes themselves, and marks of another colour.
function within(cells, m, { W, H, px }, taken) {
  const out = [], fill = [], x = [W, 0], y = [H, 0]; for (const i of cells) { const a = i % W, b = i / W | 0; x[0] = Math.min(x[0], a); x[1] = Math.max(x[1], a); y[0] = Math.min(y[0], b); y[1] = Math.max(y[1], b); }
  const open = new Uint8Array(W * H); for (let b = y[0]; b <= y[1]; b++) for (let a = x[0]; a <= x[1]; a++) open[b * W + a] = m[b * W + a] ? 0 : 1;
  for (const c of parts({ ink: open, W, H })) {
    if (c.some(i => i % W <= x[0] || i % W >= x[1] || i <= y[0] * W + W || i >= y[1] * W)) continue;      // reaches the outside
    if (c.some(i => taken[i])) continue;                                                                   // a frame round something else
    fill.push(c);
  }
  // Marks: far from the colour that the shape has along its rim, and not touching the outside.
  const d = depth(m, W, H), rim = [[], [], []]; for (const i of cells) if (d[i] > 3 && d[i] < 7) for (let j = 0; j < 3; j++) rim[j].push(px[i * 4 + j]);
  if (rim[0].length < 20) return { fill, marks: out };
  const own = rim.map(v => v.sort((a, b) => a - b)[v.length >> 1]), odd = new Uint8Array(W * H);
  for (const i of cells) if (Math.hypot(px[i * 4] - own[0], px[i * 4 + 1] - own[1], px[i * 4 + 2] - own[2]) > 120) odd[i] = 1;
  const shy = depth(odd, W, H);
  for (const c of parts({ ink: odd, W, H })) if (c.length > 12 && c.every(i => d[i] > 1.5) && Math.max(...c.slice(0, 60000).map(i => shy[i])) > 2) out.push(c);
  return { fill, marks: out };
}

function parts({ ink, W, H }) {
  const id = new Int32Array(W * H), out = [];
  for (let s = 0; s < ink.length; s++) {
    if (!ink[s] || id[s]) continue;
    const n = out.length + 1, cells = [s]; id[s] = n;
    for (let k = 0; k < cells.length; k++) { const c = cells[k]; for (const j of [c - 1, c + 1, c - W, c + W, c - W - 1, c - W + 1, c + W - 1, c + W + 1]) if (ink[j] && !id[j]) { id[j] = n; cells.push(j); } }
    out.push(cells);
  }
  return out;
}

// How far each inked cell is from the edge of its shape.
function depth(m, W, H) {
  const d = new Float32Array(W * H), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e6 : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + D, d[i - W + 1] + D); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (m[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + D, d[i + W - 1] + D); }
  return d;
}

// Zhang and Suen's thinning: wears a shape down to a line one cell wide.
export function thin(m, W, H) {
  const at = i => [m[i - W], m[i - W + 1], m[i + 1], m[i + W + 1], m[i + W], m[i + W - 1], m[i - 1], m[i - W - 1]];
  let cells = []; for (let i = 0; i < m.length; i++) if (m[i]) cells.push(i);
  for (let more = true; more;) {
    more = false;
    for (const step of [0, 1]) {
      const gone = [];
      for (const i of cells) {
        const p = at(i), n = p.reduce((s, v) => s + v, 0); if (n < 2 || n > 6) continue;
        let turns = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) turns++;
        if (turns !== 1) continue;
        if (step ? p[0] && p[2] && p[6] || p[0] && p[4] && p[6] : p[0] && p[2] && p[4] || p[2] && p[4] && p[6]) continue;
        gone.push(i);
      }
      if (gone.length) { more = true; for (const i of gone) m[i] = 0; cells = cells.filter(i => m[i]); }
    }
  }
  return m;
}

// The thinned cells as lines between ends and crossings.
export function follow(m, W) {
  const near = i => { const o = []; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (m[i + a + b * W]) o.push(i + a + b * W);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (m[i + a + b * W] && !m[i + a] && !m[i + b * W]) o.push(i + a + b * W); return o; };
  const cells = []; for (let i = 0; i < m.length; i++) if (m[i]) cells.push(i);
  const node = new Set(cells.filter(i => near(i).length !== 2)), seen = new Set(), out = [], key = (a, b) => a < b ? `${a},${b}` : `${b},${a}`;
  const run = (a, b) => { const p = [a, b]; seen.add(key(a, b)); while (!node.has(p.at(-1))) { const n = near(p.at(-1)).find(j => j !== p.at(-2) && !seen.has(key(p.at(-1), j))); if (n === undefined) break; seen.add(key(p.at(-1), n)); p.push(n); } return p; };
  for (const a of node) for (const b of near(a)) if (!seen.has(key(a, b))) out.push(run(a, b));
  const used = new Set(out.flat());
  for (const a of cells) if (!used.has(a) && near(a).length === 2) { const p = run(a, near(a)[0]); p.forEach(i => used.add(i)); out.push(p); }
  return out.map(p => ({ p: p.map(i => [i % W, i / W | 0]), a: p[0], b: p.at(-1) }));
}

// A ring with no loose ends whose edge runs in and out.
function toothed(bones, cells, m, d, W, H) {
  const B = new Uint8Array(W * H).fill(1); for (const { p } of bones) for (const [x, y] of p) B[y * W + x] = 0;
  const e = depth(B, W, H), rim = []; for (const i of cells) if (d[i] <= 1) rim.push(e[i]);
  const mean = rim.reduce((a, b) => a + b, 0) / rim.length, off = Math.sqrt(rim.reduce((a, b) => a + (b - mean) ** 2, 0) / rim.length) / mean;
  const ends = new Map(); for (const b of bones) for (const k of [b.a, b.b]) ends.set(k, (ends.get(k) || 0) + 1);
  const loose = bones.filter(b => b.a !== b.b && (ends.get(b.a) === 1 || ends.get(b.b) === 1)).reduce((t, b) => t + long(b.p), 0), all = bones.reduce((t, b) => t + long(b.p), 0);
  return loose < .25 * all && off > .08;
}

// The edge of a shape, `inset` cells in, as closed lines (marching squares).
function rims(d, W, H, inset) {
  const next = new Map(), pt = (x, y, k) => { const v = (a, b) => { const p = d[a[1] * W + a[0]], q = d[b[1] * W + b[0]], t = (inset - p) / (q - p || 1e-6); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    return [v([x, y], [x + 1, y]), v([x + 1, y], [x + 1, y + 1]), v([x, y + 1], [x + 1, y + 1]), v([x, y], [x, y + 1])][k]; };
  const name = (x, y, k) => k === 0 ? `h${x},${y}` : k === 1 ? `v${x + 1},${y}` : k === 2 ? `h${x},${y + 1}` : `v${x},${y}`;
  const CASE = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[1, 0]], [[3, 0], [1, 2]], [[2, 0]], [[3, 0]], [[0, 3]], [[0, 2]], [[0, 1], [2, 3]], [[0, 1]], [[1, 3]], [[1, 2]], [[2, 3]], []];
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const on = (a, b) => d[b * W + a] > inset ? 1 : 0, c = on(x, y) * 8 + on(x + 1, y) * 4 + on(x + 1, y + 1) * 2 + on(x, y + 1);
    for (const [a, b] of CASE[c]) next.set(name(x, y, a), { to: name(x, y, b), p: pt(x, y, a) });
  }
  const out = [];
  while (next.size) { const [first] = next.keys(), p = []; for (let k = first; next.has(k);) { const s = next.get(k); next.delete(k); p.push(s.p); k = s.to; } if (p.length > 5) { p.push(p[0]); out.push(p); } }
  return out;
}

// Rounds off the steps of the cells but keeps ends, and real corners.
export function smooth(p, r) {
  const shut = dist(p[0], p.at(-1)) < 1.6 && p.length > 12, n = shut ? p.length - 1 : p.length, at = i => shut ? p[(i % n + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  const o = Array.from({ length: n }, (_, i) => {
    const a = at(i - 2 * r), b = at(i + 2 * r), q = at(i), u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]], l = Math.hypot(...u) * Math.hypot(...v);
    const sharp = l > 0 && (u[0] * v[0] + u[1] * v[1]) / l < .55, k = sharp ? Math.min(1, r) : shut ? r : Math.min(r, i, n - 1 - i);
    let x = 0, y = 0; for (let j = -k; j <= k; j++) { const c = at(i + j); x += c[0]; y += c[1]; } return [x / (2 * k + 1), y / (2 * k + 1)];
  });
  if (shut) o.push(o[0]);
  return o;
}
export function simpler(p, e) {                  // Douglas and Peucker
  if (p.length < 3) return p;
  const shut = dist(p[0], p.at(-1)) < 1e-6, a = p[0], b = p.at(-1); let far = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const l = dist(a, b), h = shut || l < 1e-9 ? dist(p[i], a) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / l; if (h > far) { far = h; k = i; } }
  return far <= e ? [a, b] : [...simpler(p.slice(0, k + 1), e).slice(0, -1), ...simpler(p.slice(k), e)];
}

// Evens out the last of the steps, in table units: curves run round, real corners stay.
export function soft(p) {
  const G = .01, L = long(p); if (L < .05) return p;
  const shut = dist(p[0], p.at(-1)) < 1e-6, n = Math.max(6, Math.round(L / G)), q = []; let k = 1, at = 0, seg = dist(p[0], p[1]);
  for (let i = 0; i <= n; i++) { const want = L * i / n; while (at + seg < want - 1e-9 && k < p.length - 1) { at += seg; k++; seg = dist(p[k - 1], p[k]); } const t = seg ? Math.min(1, (want - at) / seg) : 0; q.push([p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t]); }
  const m = shut ? n : n + 1, get = i => shut ? q[(i % m + m) % m] : q[Math.max(0, Math.min(m - 1, i))];
  const bend = i => { const a = get(i - 5), b = get(i), c = get(i + 5), u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], l = Math.hypot(...u) * Math.hypot(...v); return l ? (u[0] * v[0] + u[1] * v[1]) / l : 1; };
  const o = []; for (let i = 0; i < m; i++) {
    let R = shut ? 5 : Math.min(5, i, m - 1 - i); for (let j = 0; j <= R; j++) if (bend(i + j) < .45 || bend(i - j) < .45) { R = Math.max(0, j - 1); break; }
    let x = 0, y = 0, w = 0; for (let j = -R; j <= R; j++) { const c = get(i + j), g = Math.exp(-j * j / 8); x += c[0] * g; y += c[1] * g; w += g; } o.push([x / w, y / w]);
  }
  if (shut) o.push(o[0]); return o;
}

// Fits lines into a circle of radius `r`, or a box, centred where asked. Returns table units, y up.
function place(list, box) {
  const all = list.flat(), x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let best = 0, cy = 0; const want = box.low > -1 ? (box.low + .84) / 2 : 0;
  // The highest it can sit without its corners leaving the circle, as large as will go above `low`.
  for (let c = -.5; c <= .6; c += .02) {
    let k = 1e9; const half = (y1 - y0) / 2 || 1e-6;
    if (box.low > -1) k = Math.min(k, (c - box.low) / half);
    if (k <= 0) continue;
    for (let it = 0; it < 24; it++) { let out = 0; for (const [x, y] of all) out = Math.max(out, Math.hypot((x - mx) * k, c - (y - my) * k)); if (out <= box.r) break; k *= Math.min(.985, box.r / out); }
    if (k > best * 1.01 || k > best * .99 && Math.abs(c - want) < Math.abs(cy - want)) { best = Math.max(k, best * .99); cy = c; if (k < best) best = k; }
  }
  return { k: best, map: ([x, y]) => [(x - mx) * best, cy - (y - my) * best] };
}

// An emblem over a name, in two colours and one above the other: as two parts they can each be as large as
// the table allows, where the whole would shrink to the width of the name. Null for anything else.
function halves({ ink, W, H, px, ground }) {
  const way = i => { const v = [0, 1, 2].map(j => px[i * 4 + j] - ground[j]), l = Math.hypot(...v); return l < 30 ? null : v.map(a => a / l); };
  const at = []; for (let i = 0; i < ink.length; i++) if (ink[i]) at.push(i);
  const some = at.filter((_, k) => k % 11 === 0).map(way).filter(Boolean); if (some.length < 60) return null;
  const off = (a, b) => 1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), unit = v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
  let a = some[0], b = some.reduce((x, v) => off(v, a) > off(x, a) ? v : x, a); a = some.reduce((x, v) => off(v, b) > off(x, b) ? v : x, b);
  for (let k = 0; k < 8; k++) { const A = [0, 0, 0], B = [0, 0, 0]; for (const v of some) { const t = off(v, a) < off(v, b) ? A : B; v.forEach((q, j) => { t[j] += q; }); } a = unit(A); b = unit(B); }
  if (off(a, b) < .04) return null;
  const one = new Uint8Array(W * H), two = new Uint8Array(W * H); let n = 0;
  for (const i of at) { const v = way(i); if (v && off(v, a) < off(v, b)) { one[i] = 1; n++; } else two[i] = 1; }
  if (n < at.length * .03 || n > at.length * .97) return null;
  // Where the two touch, the blend between them makes scraps: each goes to the side it lies against.
  for (const [m, o] of [[one, two], [two, one]]) { let all = 0; const c = parts({ ink: m, W, H }); for (const q of c) all += q.length; for (const q of c) if (q.length < all * .05 && q.some(i => o[i - 1] || o[i + 1] || o[i - W] || o[i + W])) for (const i of q) { m[i] = 0; o[i] = 1; } }
  const reach = m => { const c = []; for (const i of at) if (m[i]) c.push(i / W | 0); return [c[c.length * .06 | 0], c[c.length * .94 | 0]]; };
  const A = reach(one), B = reach(two), over = Math.min(A[1], B[1]) - Math.max(A[0], B[0]);
  if (over > .3 * Math.min(A[1] - A[0], B[1] - B[0])) return null;
  return A[0] < B[0] ? [one, two] : [two, one];
}

// The same by where things stand: letters in a row under, or over, all the rest. For logos in a single colour.
function underName({ ink, W, H }) {
  const c = parts({ ink, W, H }).filter(p => p.length > 24).map(p => { let a = 1e9, b = 1e9, e = 0, f = 0; for (const i of p) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); } return { p, x0: a, x1: e, y0: b, y1: f, h: f - b, w: e - a }; });
  for (const flip of [1, -1]) {
    const by = [...c].sort((a, b) => flip * (a.y0 + a.y1 - b.y0 - b.y1));
    for (let k = 1; k <= by.length - 3; k++) {
      const em = by.slice(0, k), row = by.slice(k), gap = flip > 0 ? Math.min(...row.map(r => r.y0)) - Math.max(...em.map(r => r.y1)) : Math.min(...em.map(r => r.y0)) - Math.max(...row.map(r => r.y1));
      if (gap < 4) continue;
      const tall = row.map(r => r.h).sort((a, b) => b - a), h = tall[Math.min(1, tall.length - 1)], eh = Math.max(...em.map(r => r.y1)) - Math.min(...em.map(r => r.y0));
      const full = Math.max(...row.map(r => r.y1)) - Math.min(...row.map(r => r.y0)), big = row.filter(r => r.h > .5 * h);
      if (h > .6 * eh || full > 1.6 * h || big.length < 3 || big.some(r => r.w > 2.2 * h)) continue;
      const m = [em, row].map(l => { const o = new Uint8Array(W * H); for (const r of l) for (const i of r.p) o[i] = 1; return o; });
      return flip > 0 ? m : [m[1], m[0]];
    }
  }
  return null;
}

// Letters as large as they can be in a band of the table, from `y0` up to `y1`; `tall` stretches them upwards.
function band(cells, W, y0, y1, tall) {
  let a = 1e9, b = 1e9, e = 0, f = 0; for (const c of cells) for (const i of c) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); }
  const half = Math.sqrt(Math.max(.01, .88 * .88 - Math.max(Math.abs(y0), Math.abs(y1)) ** 2)), k = Math.min(2 * half / (e - a || 1), (y1 - y0) / (f - b || 1)), up = Math.min(tall, (y1 - y0) / ((f - b || 1) * k)), mx = (a + e) / 2, my = (b + f) / 2;
  return { k, map: ([x, y]) => [(x - mx) * k, (y0 + y1) / 2 - (y - my) * k * up] };
}
// The words of a name, by the gaps between its letters.
function words(cells, W) {
  const c = cells.map(p => { let a = 1e9, e = 0, b = 1e9, f = 0; for (const i of p) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); } return { p, a, e, h: f - b }; }).sort((x, y) => x.a - y.a), tall = Math.max(...c.map(q => q.h));
  const out = [[c[0].p]]; let end = c[0].e;
  for (const q of c.slice(1)) { if (q.a - end > .24 * tall) out.push([]); out.at(-1).push(q.p); end = Math.max(end, q.e); }
  return out;
}

// How to move lines, already in table units, so that they fill the table down to `low`.
export function filling(list, low = -1) {
  if (!list.length) return q => q;
  const { map } = place(list.map(p => p.map(([x, y]) => [x, -y])), { r: .84, low });
  return ([x, y]) => map([x, -y]);
}

// `look`: auto, middle or edge. `detail` 0 to 1: how small a part may be and still be kept.
// `still`: the picture lies over the table as it is, so nothing is moved or made larger.
export function trace(picture, { look = 'auto', detail = .5, swap = false, still = false } = {}, whole = false) {
  const ink = inkOf(picture, swap), { W, H } = ink, both = still ? null : halves(ink) || underName(ink), out = [], dabs = []; let left = 0, noName = false;
  const specks = m => parts({ ink: m, W, H }).filter(c => c.length > 24);
  const dots = (l, flip) => [l.flat().filter((_, i) => i % 9 === 0).map(i => [i % W, (i / W | 0) * flip])];
  const jobs = [];
  if (both) {
    const [top, low] = both.map(specks);
    // What shares the name's colour but stands well above its letters belongs to the emblem, like the handle of an umbrella.
    if (low.length > 3) {
      const b = low.map(c => { let y0 = 1e9, y1 = 0; for (const i of c) { const y = i / W | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { c, y0, y1 }; }), base = b.map(q => q.y1).sort((a, c) => a - c)[b.length >> 1], tall = b.map(q => q.y1 - q.y0).sort((a, c) => a - c)[b.length >> 1];
      for (const q of b) if (q.y1 < base - 1.15 * tall && q.y1 - q.y0 > .5 * tall) { low.splice(low.indexOf(q.c), 1); top.push(q.c); }
    }
    if (top.length && low.length) {
      // Where to part them, so that neither is starved.
      const T = dots(top, 1); let best = -1e9, pick = null;
      // A name as wide as the table is still low: a little taller, its a, e and s stay open.
      for (const tall of [1, 1.2, 1.4]) { const L = dots(low, -tall);
      for (let y = -.5; y <= .3; y += .05) { const t = place(T, { r: .86, low: y + .075 }), l = place(L, { r: .9, low: -y + .075 }); if (!(t.k > 0 && l.k > 0)) continue; const v = Math.log(t.k) + (low.length < 6 ? .7 : 1.2) * Math.log(l.k) + .8 * Math.log(tall); if (v > best) { best = v; pick = [t, { k: l.k, map: ([x, y]) => { const [a, b] = l.map([x, -y * tall]); return [a, -b]; } }]; } } }
      if (pick) jobs.push([top, pick[0]], [low, pick[1]]);
      // Letters need to be .225 from corner to corner to be read: nine of them at .21 ran together in real sand. In two rows they can be larger; if that is still too
      // small they are left out altogether, for a few stray pieces say less than none.
      const size = (l, k) => { const v = l.map(c => { let a = 1e9, e = 0, b = 1e9, f = 0; for (const i of c) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); } return Math.hypot(e - a, f - b) * k; }).sort((a, b) => a - b); return v[v.length >> 1]; };
      const letters = low.length > 2 && Math.max(...low.map(c => c.length)) < .6 * low.reduce((t, c) => t + c.length, 0);
      if (pick && letters && size(low, pick[1].k) < .225) {
        const w = words(low, W), n = w.map(l => l.length), all = low.length; let cut = 0, best = 1e9, got = 0;
        for (let k = 1; k < w.length; k++) { got += n[k - 1]; if (Math.abs(2 * got - all) < best) { best = Math.abs(2 * got - all); cut = k; } }
        const rows = cut ? [w.slice(0, cut).flat(), w.slice(cut).flat()] : null, set = rows && [band(rows[0], W, -.42, -.17, 1.5), band(rows[1], W, -.78, -.53, 1.5)];
        jobs.length = 0;
        if (set && rows.every((r, i) => size(r, set[i].k) >= .225)) jobs.push([top, place(T, { r: .86, low: -.05 })], [rows[0], set[0]], [rows[1], set[1]]);
        else { jobs.push([top, null]); noName = true; }
      }
    }
  }
  if (!jobs.length) jobs.push([specks(ink.ink), null]);
  if (!jobs[0][0].length) throw new Error('I could not find a shape in that picture. One on a plain background works best.');
  const first = [], tight = new Set();                // the lines of an emblem: small ones only where there is room
  for (const [turn, [groups, set]] of jobs.entries()) {
  const spot = l => still ? { k: 2 / (W - 8), map: ([x, y]) => [(x - W / 2) * 2 / (W - 8), (H / 2 - y) * 2 / (W - 8)] } : set || place(dots(l, 1), { r: .84, low: -1 });
  const across = c => { let a = 1e9, b = 1e9, e = 0, f = 0; for (const i of c) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); } return Math.hypot(e - a, f - b); };
  const small = .22 - .16 * detail;
  // What is too small goes first, so that the rest can fill the table.
  let box = spot(groups), stay = groups;
  for (let i = 0; i < 3; i++) { const next = groups.filter(c => across(c) * box.k >= small); if (!next.length || next.length === stay.length) break; stay = next; box = spot(stay); }
  const u = box.k;                       // cells to table units
  for (const c of groups) if (!stay.includes(c)) {
    // The dot of an i is small too, but it is missed.
    const a = across(c) * u; let x = 0, y = 0; for (const i of c) { x += i % W; y += i / W | 0; }
    if (set && !turn && a > .05) stay.push(c);
    else if (a > .035 && c.length * u * u > .5 * a * a) dabs.push({ at: box.map([x / c.length, y / c.length]), r: Math.max(.008, a / 2 - .05) }); else left++;
  }
  const from = out.length;
  const taken = new Uint8Array(W * H); for (const c of groups) for (const i of c) taken[i] = 1;
  const queue = stay.map(cells => ({ cells }));
  if (whole && !turn) {
    // The emblem as one shape: its parts grown together, the holes in it filled, and a line round that.
    const all = new Uint8Array(W * H); for (const c of stay) for (const i of c) all[i] = 1;
    const reach = .05 / u, near = depth(all.map(v => v ? 0 : 1), W, H), big = near.map(v => v <= reach ? 1 : 0), air = new Uint8Array(W * H).fill(1); for (let i = 0; i < big.length; i++) if (big[i]) air[i] = 0;
    for (const c of parts({ ink: air, W, H })) if (!c.some(i => i % W < 2 || i % W > W - 3 || i < 2 * W || i > (H - 2) * W)) for (const i of c) big[i] = 1;
    const d = depth(big, W, H); for (const p of rims(d, W, H, reach * .8)) if (long(p) * u > .5) { const q = soft(simpler(smooth(p, 3), .5).map(box.map)); q.first = true; first.push(q); }
  }
  for (const { cells, inner } of queue) {
    const m = new Uint8Array(W * H); for (const i of cells) m[i] = 1;
    const d = depth(m, W, H); let deep = 0, wide = 0;
    for (const i of cells) deep = Math.max(deep, d[i]);
    const bones = follow(thin(m.slice(), W, H), W), mids = bones.flatMap(b => b.p.map(([x, y]) => d[y * W + x])).sort((a, b) => a - b);
    wide = 2 * (mids[mids.length >> 1] || deep) * u;
    // A line down the middle says nothing of a shape whose width keeps changing (a bolt), or of teeth round a ring (a gear).
    const swells = wide > .12 && mids.length > 9 && mids[mids.length * .9 | 0] > 3 * mids[mids.length * .1 | 0];
    const edge = look === 'edge' || look === 'auto' && (wide > .21 || 2 * deep * u > .34 && 2 * deep * u > wide * 2.2 || swells || wide > .15 && toothed(bones, cells, m, d, W, H));
    if (edge) {
      const { fill, marks } = inner ? { fill: [], marks: [] } : within(cells, m, ink, taken);
      for (const c of fill) {
        const g = new Uint8Array(W * H); for (const i of c) g[i] = 1;
        const e = depth(g, W, H); let thick = 0; for (const i of c) thick = Math.max(thick, e[i]);
        if (across(c) * u < small) left++; else if (look === 'edge' || across(c) < 4 * thick) continue; else queue.push({ cells: c, inner: true });
        for (const i of c) m[i] = 1;
      }
      for (const c of marks) if (across(c) * u < small) left++; else queue.push({ cells: c, inner: true });
      const d = depth(m, W, H);
      for (const p of rims(d, W, H, Math.min(deep * .6, .045 / u))) out.push(simpler(smooth(p, 3), .5));
      continue;
    }
    // Hairs that thinning leaves at corners go: a branch shorter than the stroke is thick there.
    const ends = new Map(); for (const b of bones) for (const e of [b.a, b.b]) ends.set(e, (ends.get(e) || 0) + 1);
    const freeOf = b => b.a !== b.b && [b.a, b.b].filter(e => ends.get(e) === 1).length === 1, out1 = b => ends.get(b.a) === 1 ? [...b.p].reverse() : b.p;      // from its joint to its loose end
    // A branch that narrows slowly is the point of a corner; a stroke closes at its very end. Only where every loose
    // end is one, as in a triangle: a letter A has legs.
    const point = b => { const q = out1(b), w = t => { const z = q[Math.round(t * (q.length - 1))]; return d[z[1] * W + z[0]]; }; return w(0) * u > .05 && q.length < 4.5 * w(0) && w(.66) < .7 * w(.33) && w(.33) - w(.66) < .24 * dist(q[0], q.at(-1)); };
    const loose = bones.filter(b => freeOf(b) && b.p.length > Math.max(5, 1.35 * d[out1(b)[0][1] * W + out1(b)[0][0]])), corners = loose.length > 0 && loose.every(point);
    let keep = bones.filter(b => !freeOf(b) || !corners && loose.includes(b));
    if (!keep.length) keep = bones;
    // Short and thick, like the lowest bar of a chart: thinning leaves next to nothing of it.
    if (keep.reduce((t, b) => t + long(b.p), 0) * u < .1 && across(cells) * u > .15) {
      let x = 0, y = 0, xx = 0, yy = 0, xy = 0; const n = cells.length; for (const i of cells) { x += i % W; y += i / W | 0; } x /= n; y /= n;
      for (const i of cells) { const a = i % W - x, b = (i / W | 0) - y; xx += a * a; yy += b * b; xy += a * b; }
      const t = Math.abs(xx - yy) < .08 * (xx + yy) && Math.abs(xy) < .04 * (xx + yy) ? Math.PI / 2 : Math.atan2(2 * xy, xx - yy) / 2, r = Math.max(.03 / u, Math.sqrt(3 * Math.max(xx, yy) / n) - .042 / u), v = [Math.cos(t) * r, Math.sin(t) * r];
      out.push([[x - v[0], y - v[1]], [x, y], [x + v[0], y + v[1]]]); continue;
    }
    // Where a line joins another, thinning dents the one that runs through. It is drawn straight across again.
    const hubs = new Map(); for (const b of keep) if (b.a !== b.b) { hubs.set(b.a, [...(hubs.get(b.a) || []), b]); hubs.set(b.b, [...(hubs.get(b.b) || []), b]); }
    for (const [e, l] of hubs) {
      if (l.length < 3) continue;
      const hub = l[0].a === e ? l[0].p[0] : l[0].p.at(-1), R = 1.5 * (d[Math.round(hub[1]) * W + Math.round(hub[0])] || 1);
      const arms = l.map(b => { const p = b.a === e ? b.p : [...b.p].reverse(); let k = p.findIndex(q => dist(q, hub) > R); if (k < 0) k = p.length - 1; const f = p[Math.min(p.length - 1, k + Math.ceil(R))]; return { b, p, k, q: p[k], v: Math.atan2(f[1] - p[k][1], f[0] - p[k][0]) }; });
      let best = -.6, pair = null;
      for (const a of arms) for (const c of arms) if (a !== c) { const v = Math.cos(a.v - c.v); if (v < best) { best = v; pair = [a.q, c.q]; } }
      if (!pair) continue;
      const [a, c] = pair, n = dist(a, c) ** 2 || 1, t = Math.max(0, Math.min(1, ((hub[0] - a[0]) * (c[0] - a[0]) + (hub[1] - a[1]) * (c[1] - a[1])) / n)), mid = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
      for (const { b, p, k, q } of arms) { const n = Math.max(1, Math.round(dist(mid, q))), run = Array.from({ length: n }, (_, i) => [mid[0] + (q[0] - mid[0]) * i / n, mid[1] + (q[1] - mid[1]) * i / n]), whole = [...run, ...p.slice(k)]; b.p = b.a === e ? whole : whole.reverse(); }
    }
    // Two lines left meeting at a point are one line again.
    for (let again = true; again;) {
      again = false; const by = new Map(); keep.forEach(b => { for (const e of [b.a, b.b]) by.set(e, [...(by.get(e) || []), b]); });
      for (const [e, l] of by) if (l.length === 2 && l[0] !== l[1]) { const [p, q] = l, a = p.b === e ? p.p : [...p.p].reverse(), c = q.a === e ? q.p : [...q.p].reverse(); keep = keep.filter(b => b !== p && b !== q); keep.push({ p: [...a, ...c.slice(1)], a: p.b === e ? p.a : p.b, b: q.a === e ? q.b : q.a }); again = true; break; }
    }
    // Lines stop short of the end of a stroke by half its width: draw them out again, less the ball's own width.
    const tied = new Map(); for (const b of keep) for (const e of [b.a, b.b]) tied.set(e, (tied.get(e) || 0) + 1);
    for (const b of keep) {
      let p = smooth(b.p, 3); if (long(p) * u < .05 && keep.length > 1) continue;
      const pull = (q, free) => {          // thinning veers into a corner at the very end, so the line is led on from before that
        if (!free || q.length < 6) return q;
        const z = q.at(-1), D = d[Math.round(z[1]) * W + Math.round(z[0])] || 1; let h = 0, e = q.length - 1;
        const wide = Math.max(D, d[Math.round(q[q.length >> 1][1]) * W + Math.round(q[q.length >> 1][0])] || 1);
        const old = () => { const a = q[Math.max(0, q.length - 11)], l = dist(a, z) || 1, room = Math.max(0, D - .042 / u); return [...q, [z[0] + (z[0] - a[0]) / l * room, z[1] + (z[1] - a[1]) / l * room]]; };
        if (long(q) < 5 * wide && dist(q[0], z) < long(q) * .985) return old();      // short and curved
        while (e > 0 && h < Math.min(wide * 1.1, long(q) * .3)) { h += dist(q[e], q[e - 1]); e--; }
        const a = q[Math.max(0, e - Math.max(4, Math.round(wide * 1.3)))], b = q[e], l = dist(a, b) || 1, v = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        let n = 0; while (n < 6 * wide) { const x = Math.round(b[0] + v[0] * (n + 1)), y = Math.round(b[1] + v[1] * (n + 1)); if (!m[y * W + x]) break; n++; }
        n = Math.max(0, n - .042 / u); return n > h * .4 ? [...q.slice(0, e + 1), [b[0] + v[0] * n, b[1] + v[1] * n]] : old();
      };
      if (b.a !== b.b) { p = pull(p, tied.get(b.b) === 1); p = pull(p.reverse(), tied.get(b.a) === 1).reverse(); }
      out.push(simpler(p, .5));
    }
  }
  for (let i = from; i < out.length; i++) { out[i] = soft(out[i].map(box.map)); if (set && !turn) tight.add(out[i]); }
  }
  if (!out.length) throw new Error('Everything in that picture is too small for the ball. Try more detail, or crop it closer.');
  // The second of two lines that run side by side fills in the first, so only the longer one stays.
  const lines = [...out, ...first].sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || long(b) - long(a)), kept = [];
  const fine = p => { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(dist(p[i], p[i - 1]) / .02)); for (let j = 1; j <= n; j++) o.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * j / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * j / n]); } return o; };
  const way = (l, i) => { const a = l[Math.max(0, i - 2)], b = l[Math.min(l.length - 1, i + 2)], n = dist(a, b) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; };
  let shut = 0, held = 0;
  for (const line of lines) {
    if (tight.has(line)) {
      // Where it lies against one already there it would only dig that one up. It may still start from one.
      const p = fine(line), close = p.map((q, i) => { const w = way(p, i); return kept.some(k => k.some((z, j) => { const l = dist(z, q); if (l >= .1) return false; const v = way(k, j); return l < (Math.abs(v[0] * w[0] + v[1] * w[1]) > .85 ? .08 : .1); })); }), L = long(p); let run = [], parts = [];
      const near = q => { let b = null, d = .1; for (const k of kept) for (const z of k) { const l = dist(z, q); if (l < d) { d = l; b = z; } } return b; };
      for (let i = 0; i <= p.length; i++) { if (i < p.length && !close[i]) run.push(i); else { if (run.length) parts.push(run); run = []; } }
      if (parts.length && parts.length < 3 && parts.reduce((t, a) => t + a.length, 0) > p.length * .75) parts = [[parts[0][0], parts.at(-1).at(-1)]].map(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
      for (const a of parts) {
        const q = a.map(i => p[i]), l = long(q); if (l < (a.length === p.length ? .03 : .09)) { if (L > .1) shut++; continue; }
        // Reach back to the line it came from, so that the two still meet.
        const back = a[0] > 0 && near(p[a[0] - 1]), on = a.at(-1) < p.length - 1 && near(p[a.at(-1) + 1]);
        held += l; kept.push([...(back ? [back] : []), ...q, ...(on ? [on] : [])]);
      }
      continue;
    }
    const p = fine(line);
    // Only lines that run alongside count: the bar of an A meets its legs, it does not follow them.
    const by = p.map((q, i) => { const w = way(p, i); return kept.some(k => k.some((z, j) => { const l = dist(z, q); if (l >= .085) return false; const v = way(k, j); return Math.abs(v[0] * w[0] + v[1] * w[1]) > .6; })); });
    let i = 0, some = [];
    while (i < p.length) { let j = i; while (j < p.length && by[j] === by[i]) j++; if (!by[i] || long(p.slice(i, j)) < .17) some.push(...p.slice(i, j)); else { shut++; if (some.length > 3) kept.push(some); some = []; } i = j; }
    if (some.length > 2) kept.push(some);
  }
  for (const { at: [x, y], r } of dabs) {
    // Clear of what stands under it, or the two run together.
    let up = 0; while (up < .12 && kept.some(k => k.some(z => dist(z, [x, y + up]) < .1 + r))) up += .01;
    if (up < .12 && Math.hypot(x, y + up) < .88) kept.push(Array.from({ length: 13 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + up + r * Math.sin(i * Math.PI / 6)])); else left++;
  }
  // Too much of an emblem had no room: start again from its outline.
  if (!whole && tight.size) { let had = 0; for (const l of tight) had += long(l); if (had && held / had < .72) return trace(picture, { look, detail, swap }, true); }
  return { lines: kept.map(p => simpler(p, .0015)), left, close: shut, crowded: whole, noName };
}
