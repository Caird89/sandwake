// A logo, or any flat picture, turned into lines the ball can draw. Strokes become the line down their
// middle, solid areas become their outline, and what is too small or too close for sand is left out.
const N = 440, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const long = p => p.reduce((s, q, i) => i ? s + dist(q, p[i - 1]) : 0, 0);

// Ink is whatever differs from the background, so colours and white-on-black both work.
export function inkOf(picture, swap = false) {
  const k = N / Math.max(picture.width, picture.height), W = Math.max(8, Math.round(picture.width * k)) + 8, H = Math.max(8, Math.round(picture.height * k)) + 8;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(picture, 4, 4, W - 8, H - 8);
  const px = g.getImageData(0, 0, W, H).data, d = new Float32Array(W * H);
  let clear = 0; for (let i = 0; i < W * H; i++) { const x = i % W, y = i / W | 0; if (x > 4 && y > 4 && x < W - 5 && y < H - 5 && px[i * 4 + 3] < 40) clear++; }
  if (clear > W * H * .04) for (let i = 0; i < W * H; i++) d[i] = px[i * 4 + 3];               // see-through background
  else {
    const edge = [[], [], []];
    for (let x = 6; x < W - 6; x++) for (const y of [6, H - 7]) for (let j = 0; j < 3; j++) edge[j].push(px[(y * W + x) * 4 + j]);
    for (let y = 6; y < H - 6; y++) for (const x of [6, W - 7]) for (let j = 0; j < 3; j++) edge[j].push(px[(y * W + x) * 4 + j]);
    const back = edge.map(e => e.sort((a, b) => a - b)[e.length >> 1]);
    for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) { const i = y * W + x; d[i] = Math.min(255, Math.hypot(px[i * 4] - back[0], px[i * 4 + 1] - back[1], px[i * 4 + 2] - back[2])); }
  }
  // The cut that parts the two best (Otsu), never so low that noise counts as ink.
  const hist = new Float64Array(256); for (const v of d) hist[v | 0]++;
  let sum = 0, all = W * H; hist.forEach((n, v) => { sum += n * v; });
  let w0 = 0, s0 = 0, best = 0, cut = 60;
  for (let v = 0; v < 255; v++) { w0 += hist[v]; s0 += hist[v] * v; if (!w0 || w0 === all) continue; const q = w0 * (all - w0) * (s0 / w0 - (sum - s0) / (all - w0)) ** 2; if (q > best) { best = q; cut = v; } }
  cut = Math.max(28, cut);
  const ink = new Uint8Array(W * H);
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x, on = d[i] > cut; ink[i] = (swap ? !on && x > 4 && y > 4 && x < W - 5 && y < H - 5 : on) ? 1 : 0; }
  return { ink, W, H };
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
function thin(m, W, H) {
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
function follow(m, W) {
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
function smooth(p, r) {
  const shut = dist(p[0], p.at(-1)) < 1.6 && p.length > 12, n = shut ? p.length - 1 : p.length, at = i => shut ? p[(i % n + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  const o = Array.from({ length: n }, (_, i) => {
    const a = at(i - 2 * r), b = at(i + 2 * r), q = at(i), u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]], l = Math.hypot(...u) * Math.hypot(...v);
    const sharp = l > 0 && (u[0] * v[0] + u[1] * v[1]) / l < .55, k = sharp ? Math.min(1, r) : shut ? r : Math.min(r, i, n - 1 - i);
    let x = 0, y = 0; for (let j = -k; j <= k; j++) { const c = at(i + j); x += c[0]; y += c[1]; } return [x / (2 * k + 1), y / (2 * k + 1)];
  });
  if (shut) o.push(o[0]);
  return o;
}
function simpler(p, e) {                  // Douglas and Peucker
  if (p.length < 3) return p;
  const shut = dist(p[0], p.at(-1)) < 1e-6, a = p[0], b = p.at(-1); let far = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const l = dist(a, b), h = shut || l < 1e-9 ? dist(p[i], a) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / l; if (h > far) { far = h; k = i; } }
  return far <= e ? [a, b] : [...simpler(p.slice(0, k + 1), e).slice(0, -1), ...simpler(p.slice(k), e)];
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

// How to move lines, already in table units, so that they fill the table down to `low`.
export function filling(list, low = -1) {
  if (!list.length) return q => q;
  const { map } = place(list.map(p => p.map(([x, y]) => [x, -y])), { r: .84, low });
  return ([x, y]) => map([x, -y]);
}

// `look`: auto, middle or edge. `detail` 0 to 1: how small a part may be and still be kept.
export function trace(picture, { look = 'auto', detail = .5, swap = false } = {}) {
  const ink = inkOf(picture, swap), { W, H } = ink, groups = parts(ink).filter(c => c.length > 12);
  if (!groups.length) throw new Error('I could not find a shape in that picture. One on a plain background works best.');
  const spot = l => place([l.flat().filter((_, i) => i % 7 === 0).map(i => [i % W, i / W | 0])], { r: .84, low: -1 });
  const across = c => { let a = 1e9, b = 1e9, e = 0, f = 0; for (const i of c) { const x = i % W, y = i / W | 0; a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); } return Math.hypot(e - a, f - b); };
  const small = .22 - .16 * detail, out = [];
  // What is too small goes first, so that the rest can fill the table.
  let box = spot(groups), stay = groups;
  for (let i = 0; i < 3; i++) { const next = groups.filter(c => across(c) * box.k >= small); if (!next.length || next.length === stay.length) break; stay = next; box = spot(stay); }
  const u = box.k; let left = groups.length - stay.length;           // u: cells to table units
  for (const cells of stay) {
    const m = new Uint8Array(W * H); for (const i of cells) m[i] = 1;
    const d = depth(m, W, H); let deep = 0, wide = 0;
    for (const i of cells) deep = Math.max(deep, d[i]);
    const bones = follow(thin(m.slice(), W, H), W), mids = bones.flatMap(b => b.p.map(([x, y]) => d[y * W + x])).sort((a, b) => a - b);
    wide = 2 * (mids[mids.length >> 1] || deep) * u;
    const edge = look === 'edge' || look === 'auto' && (wide > .21 || 2 * deep * u > .34 && 2 * deep * u > wide * 2.2);
    if (edge) { for (const p of rims(d, W, H, Math.min(deep * .6, .045 / u))) out.push(simpler(smooth(p, 3), .5)); continue; }
    // Hairs that thinning leaves at corners go: a branch shorter than the stroke is thick there.
    const ends = new Map(); for (const b of bones) for (const e of [b.a, b.b]) ends.set(e, (ends.get(e) || 0) + 1);
    let keep = bones.filter(b => { const free = [b.a, b.b].filter(e => ends.get(e) === 1).length; if (free !== 1 || b.a === b.b) return true;
      const hub = ends.get(b.a) === 1 ? b.p.at(-1) : b.p[0]; return b.p.length > Math.max(5, 1.35 * d[hub[1] * W + hub[0]]); });
    if (!keep.length) keep = bones;
    // Two lines left meeting at a point are one line again.
    for (let again = true; again;) {
      again = false; const by = new Map(); keep.forEach(b => { for (const e of [b.a, b.b]) by.set(e, [...(by.get(e) || []), b]); });
      for (const [e, l] of by) if (l.length === 2 && l[0] !== l[1]) { const [p, q] = l, a = p.b === e ? p.p : [...p.p].reverse(), c = q.a === e ? q.p : [...q.p].reverse(); keep = keep.filter(b => b !== p && b !== q); keep.push({ p: [...a, ...c.slice(1)], a: p.b === e ? p.a : p.b, b: q.a === e ? q.b : q.a }); again = true; break; }
    }
    // Lines stop short of the end of a stroke by half its width: draw them out again, less the ball's own width.
    const tied = new Map(); for (const b of keep) for (const e of [b.a, b.b]) tied.set(e, (tied.get(e) || 0) + 1);
    for (const b of keep) {
      let p = smooth(b.p, 3); if (long(p) * u < .05 && keep.length > 1) continue;
      const pull = (q, free) => { if (!free || q.length < 6) return q; const n = Math.min(q.length - 1, 10), a = q[q.length - 1 - n], z = q.at(-1), l = dist(a, z) || 1, room = Math.max(0, d[Math.round(z[1]) * W + Math.round(z[0])] - .042 / u); return [...q, [z[0] + (z[0] - a[0]) / l * room, z[1] + (z[1] - a[1]) / l * room]]; };
      if (b.a !== b.b) { p = pull(p, tied.get(b.b) === 1); p = pull(p.reverse(), tied.get(b.a) === 1).reverse(); }
      out.push(simpler(p, .5));
    }
  }
  if (!out.length) throw new Error('Everything in that picture is too small for the ball. Try more detail, or crop it closer.');
  // The second of two lines that run side by side fills in the first, so only the longer one stays.
  const lines = out.map(p => p.map(box.map)).sort((a, b) => long(b) - long(a)), kept = [];
  const fine = p => { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(dist(p[i], p[i - 1]) / .02)); for (let j = 1; j <= n; j++) o.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * j / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * j / n]); } return o; };
  let shut = 0;
  for (const line of lines) {
    const p = fine(line), by = p.map(q => kept.some(k => k.some(z => dist(z, q) < .085)));
    let i = 0, some = [];
    while (i < p.length) { let j = i; while (j < p.length && by[j] === by[i]) j++; if (!by[i] || j - i < 9) some.push(...p.slice(i, j)); else { shut++; if (some.length > 3) kept.push(some); some = []; } i = j; }
    if (some.length > 2) kept.push(some);
  }
  return { lines: kept.map(p => simpler(p, .003)), left, close: shut };
}
