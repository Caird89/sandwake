// Drawings made here: shapes with sliders, line art from SVG, and photos.
// Each gives a list of [angle in radians, distance 0..1].
const FULL = 2 * Math.PI, { sin, cos, abs, hypot, atan2 } = Math;

// Points on paper to angles and distances. The angle keeps counting past a turn, so the
// ball never has to go the long way round.
export function polar(xy) {
  let turn = 0, was = null;
  return xy.map(([x, y]) => {
    const r = hypot(x, y);
    let a = r < 1e-9 ? was ?? 0 : atan2(y, x) + turn;
    if (was !== null && abs(a - was) > Math.PI) { const k = Math.round((was - a) / FULL) * FULL; turn += k; a += k; }
    was = a;
    return [a, Math.min(1, r)];
  });
}
// Centre a drawing and let it reach the rim.
export function fill(xy) {
  const xs = xy.map(p => p[0]).sort((a, b) => a - b), ys = xy.map(p => p[1]).sort((a, b) => a - b);
  const mx = (xs[0] + xs.at(-1)) / 2, my = (ys[0] + ys.at(-1)) / 2;
  const far = xy.reduce((m, [x, y]) => Math.max(m, hypot(x - mx, y - my)), 0) || 1;
  return xy.map(([x, y]) => [(x - mx) / far, (y - my) / far]);
}
const trace = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const straight = (xy, step = .02) => xy.flatMap(([x, y], i) => {
  if (!i) return [[x, y]];
  const [u, v] = xy[i - 1], n = Math.max(1, Math.ceil(hypot(x - u, y - v) / step));
  return Array.from({ length: n }, (_, k) => [u + (x - u) * (k + 1) / n, v + (y - v) * (k + 1) / n]);
});

// name, what it looks like, sliders as key: [label, least, most, first, step], and the drawing.
export const SHAPES = {
  rose: { name: 'Rose', about: 'Petals drawn over and over, each lap a little further out.',
    knobs: { petals: ['Petals', 2, 16, 5], laps: ['Layers', 2, 40, 12], open: ['Open middle', 0, .6, .1, .02] },
    draw: ({ petals, laps, open }) => trace(laps * 900, f => { const a = f * laps * FULL, swell = .5 + .5 * f; return [a, open * f + (1 - open) * swell * abs(cos(petals * a / 2))]; }) },
  spiral: { name: 'Spiral', about: 'One line from the middle to the rim, straight or rippled.',
    knobs: { turns: ['Turns', 3, 90, 24], ripples: ['Ripples', 0, 24, 6], depth: ['Ripple depth', 0, .3, .06, .01] },
    draw: ({ turns, ripples, depth }) => trace(turns * 220, f => { const a = f * turns * FULL; return [a, f * (1 - depth) + depth * f * (.5 + .5 * sin(a * ripples))]; }) },
  gears: { name: 'Gears', about: 'A pen in a small wheel rolling inside a big one.',
    knobs: { big: ['Big wheel', 5, 40, 21], small: ['Small wheel', 2, 39, 8], pen: ['Pen', .2, 1.6, .9, .05] },
    draw: ({ big, small, pen }) => {
      const s = small === big ? small - 1 : small, g = (a, b) => (b ? g(b, a % b) : a), laps = s / g(big, s), arm = big - s;
      return polar(fill(trace(Math.min(40000, laps * 700), f => { const t = f * laps * FULL; return [arm * cos(t) + pen * s * cos(arm / s * t), arm * sin(t) - pen * s * sin(arm / s * t)]; })));
    } },
  ribbon: { name: 'Ribbon', about: 'Two swings crossing, like cloth folding over itself.',
    knobs: { across: ['Across', 1, 15, 5], up: ['Up', 1, 15, 4], lean: ['Lean', 0, 3.1, 1.2, .1], strands: ['Strands', 1, 24, 9] },
    draw: ({ across, up, lean, strands }) => polar(fill(trace(strands * 1300, f => { const t = f * strands * FULL, slip = f * .5; return [sin(across * t + lean + slip), sin(up * t)]; }))) },
  star: { name: 'Star', about: 'Straight lines from point to point, turning a little each time.',
    knobs: { points: ['Points', 5, 48, 11], jump: ['Jump', 2, 23, 4], copies: ['Copies', 1, 14, 5] },
    draw: ({ points, jump, copies }) => {
      const j = Math.min(jump, Math.floor((points - 1) / 2)), xy = [];
      for (let c = 0; c < copies; c++) for (let k = 0; k <= points; k++) { const a = (k * j + c / copies) * FULL / points, r = 1 - .12 * c / copies; xy.push([r * cos(a), r * sin(a)]); }
      return polar(straight(xy));
    } },
  strings: { name: 'String art', about: 'Threads pulled across a flower. Fine and lacy.',
    knobs: { petals: ['Petals', 2, 12, 6], stride: ['Stride', 7, 179, 71], threads: ['Threads', 90, 720, 360, 10] },
    draw: ({ petals, stride, threads }) => polar(straight(Array.from({ length: threads + 1 }, (_, i) => { const a = i * stride * FULL / 360, r = sin(petals * a); return [r * cos(a), r * sin(a)]; }), .03)) },
  hearts: { name: 'Hearts', about: 'One heart inside another, from the outside in.',
    knobs: { count: ['Hearts', 2, 24, 10], twist: ['Twist', 0, 1, 0, .05] },
    draw: ({ count, twist }) => polar(fill(trace(count * 420, f => {
      const t = f * count * FULL, k = 1 - f * .94, u = sin(t), x = 16 * u * u * u * k, y = (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) * k, w = f * twist * FULL / 4;
      return [x * cos(w) - y * sin(w), x * sin(w) + y * cos(w)];
    }))) },
  ripples: { name: 'Ripples', about: 'Rings whose middle wanders, so they crowd and spread.',
    knobs: { rings: ['Rings', 6, 60, 30], wander: ['Wander', 0, .5, .2, .02], loops: ['Loops', 1, 9, 3] },
    draw: ({ rings, wander, loops }) => polar(fill(trace(rings * 360, f => { const a = f * rings * FULL, w = wander * sin(f * Math.PI), r = f * (1 - wander); return [r * cos(a) + w * cos(f * loops * FULL), r * sin(a) + w * sin(f * loops * FULL)]; }))) },
  tide: { name: 'Tide', about: 'Waves rolling from one side to the other.',
    knobs: { lines: ['Lines', 12, 70, 40], waves: ['Waves', 1, 9, 3], height: ['Height', 0, .16, .05, .01] },
    draw: ({ lines, waves, height }) => {
      const xy = [];
      for (let i = 0; i <= lines; i++) {
        const y = -.98 + 1.96 * i / lines, w = Math.sqrt(1 - y * y), row = trace(90, f => { const x = -w + 2 * w * f, q = y + height * (1 - x * x) * sin(waves * Math.PI * x + i * .35); const r = hypot(x, q); return r > 1 ? [x / r, q / r] : [x, q]; });
        xy.push(...(i % 2 ? row.reverse() : row));
      }
      return polar(straight(xy));
    } },
  sweep: { name: 'Clean sweep', about: 'Wipes the sand smooth and draws nothing.',
    knobs: { turns: ['Turns', 30, 160, 80], inward: ['Ends in the middle', 0, 1, 0] },
    draw: ({ turns, inward }) => trace(turns * 120, f => [f * turns * FULL, inward ? 1 - f : f]) },
};
export const drawShape = (key, set = {}) => SHAPES[key].draw(Object.fromEntries(Object.entries(SHAPES[key].knobs).map(([k, [, , , first]]) => [k, set[k] ?? first])));

// ---- line art. The browser measures the shapes, so every kind and every nested move or
// turn works. Only the outlines are taken from the file; nothing else in it is used.
const SVG = 'http://www.w3.org/2000/svg', SHAPE_OF = { path: ['d'], line: ['x1', 'y1', 'x2', 'y2'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], polygon: ['points'], polyline: ['points'] };
export function fromSVG(text) {
  const file = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (file.documentElement.localName !== 'svg') throw new Error('That file is not an SVG drawing');
  const bench = document.createElementNS(SVG, 'svg');
  bench.setAttribute('style', 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none');
  document.body.append(bench);
  const strokes = [];
  try {
    for (const el of file.querySelectorAll(Object.keys(SHAPE_OF).join())) {
      if (el.closest('defs,clipPath,mask,symbol,pattern,marker')) continue;
      const copy = document.createElementNS(SVG, el.localName);
      for (const a of SHAPE_OF[el.localName]) if (el.hasAttribute(a)) copy.setAttribute(a, el.getAttribute(a));
      let top = copy;
      for (let up = el; up && up !== file.documentElement; up = up.parentElement) if (up.hasAttribute('transform')) { const g = document.createElementNS(SVG, 'g'); g.setAttribute('transform', up.getAttribute('transform')); g.append(top); top = g; }
      bench.append(top);
      const long = copy.getTotalLength(), move = copy.getCTM(), n = Math.min(6000, Math.max(8, Math.round(long)));
      if (!(long > 0)) continue;
      const pts = trace(n, f => { const p = copy.getPointAtLength(f * long).matrixTransform(move); return [p.x, -p.y]; });
      // One outline can hold several strokes; a leap between neighbours is where the pen lifted.
      let from = 0;
      for (let i = 1; i <= pts.length; i++) if (i === pts.length || hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) > 4 * long / n * Math.max(abs(move.a), abs(move.b), abs(move.d), 1e-6)) { if (i - from > 2) strokes.push(pts.slice(from, i)); from = i; }
    }
  } finally { bench.remove(); }
  if (!strokes.length) throw new Error('There are no lines in that drawing');
  // The ball cannot lift, so go on to whichever end is nearest.
  const size = s => s.reduce((m, p, i) => (i ? m + hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);
  strokes.sort((a, b) => size(b) - size(a));
  const line = [...strokes.shift()];
  while (strokes.length) {
    const [x, y] = line.at(-1);
    let best = 0, near = Infinity, back = false;
    strokes.forEach((s, i) => { for (const b of [false, true]) { const [u, v] = b ? s.at(-1) : s[0], d = hypot(u - x, v - y); if (d < near) { near = d; best = i; back = b; } } });
    const [next] = strokes.splice(best, 1);
    line.push(...(back ? next.reverse() : next));
  }
  return polar(straight(fill(line)));
}

// ---- photos. The sand is raked in even lines that rise over the dark parts, so the
// picture stands out like a relief. A ball this size cannot do finer shading than that. Each line
// is raked there and back, which is what keeps them even in real sand.
export async function fromPhoto(file, { lines = 54, depth = .5, flip = false } = {}) {
  const img = await createImageBitmap(file), N = 300, c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true });
  const k = N / Math.min(img.width, img.height);                       // fill the circle, trim the long side
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
  g.drawImage(img, (N - img.width * k) / 2, (N - img.height * k) / 2, img.width * k, img.height * k);
  const px = g.getImageData(0, 0, N, N).data;
  let dark = new Float32Array(N * N);
  for (let i = 0; i < dark.length; i++) dark[i] = 1 - (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
  // Soften what is finer than a groove, then stretch what is left from light to dark.
  for (const step of [1, N, 1, N]) { const was = dark; dark = was.map((v, i) => { let sum = 0, n = 0; for (let d = -4; d <= 4; d++) { const w = was[i + d * step]; if (w !== undefined) { sum += w; n++; } } return sum / n; }); }
  const order = Float32Array.from(dark).sort(), low = order[Math.floor(order.length * .04)], high = Math.max(low + .08, order[Math.floor(order.length * .96)]);
  const at = (x, y) => { const v = dark[Math.round((1 - y) * (N - 1) / 2) * N + Math.round((1 + x) * (N - 1) / 2)] ?? 0, d = Math.min(1, Math.max(0, (v - low) / (high - low))); return flip ? 1 - d : d; };
  const gap = 1.96 / lines, xy = [], rim = .985;
  for (let i = 0; i <= lines; i++) {
    const y = .98 - i * gap, w = Math.sqrt(Math.max(0, rim * rim - y * y));
    const row = trace(Math.max(2, Math.ceil(w * 110)), f => {
      const x = w * (2 * f - 1), edge = Math.min(1, (w - Math.abs(x)) * 12) * Math.min(1, (y + 1) * 4);         // flat again before it meets the rim
      const q = y + at(x, y) * edge * depth * gap * 6, r = hypot(x, q);
      return r > rim ? [x * rim / r, q * rim / r] : [x, q];
    });
    xy.push(...row, ...row.slice().reverse());
  }
  const end = Math.atan2(xy.at(-1)[1], xy.at(-1)[0]); xy.push(...trace(200, f => [Math.cos(end + 6.2832 * f), Math.sin(end + 6.2832 * f)]));
  return polar(xy);
}
