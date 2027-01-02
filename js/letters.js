// ---- message. Words ploughed as wide grooves into a finely raked background.
// Raking runs top to bottom, and each letter is drawn from the row just under
// it, so the rows that follow hide every move between letters. The ball trails the magnet and its groove is wide, so the path is
// aimed ahead of the ball and the preview simulates both.
// How far the ball trails the magnet, in table radii: fitted to photos of four drawings on a real
// table (.0415 .0414 .0365 .0362). Steering this far ahead keeps corners square and loops closed.
const TRAIL = .039;
// How high a bank it leaves beside it, where 1 is flat sand: also from photos.
const BANK = 1.1;
// How far under a letter its row lies: any closer and the bank of that row buries the flat foot of an L, E or 2.
const UNDER = .06, FLAT = .135;         // and how far under a flat foot

// How far a drawing is for the motors, in table radii. In and out is slower for them than round, so that
// part counts extra: fitted to the measured times of ten drawings, all within 6% on a real table.
export function effort(p) {
  let sum = 0;
  for (let i = 1; i < p.length; i++) sum += .9155 * Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) + .352 * Math.abs(Math.hypot(...p[i]) - Math.hypot(...p[i - 1]));
  return sum;
}
import { badge } from './relief.js';

export const MSG = (() => {
  const G = 600, TAU = Math.PI * 2;
  let font = null;
  const loadFont = () => font ||= new FontFace('SandLetters', 'url(./fonts/ComicRelief-Bold.ttf)').load()
    .then(f => { document.fonts.add(f); return true; }).catch(() => { font = null; return false; });

  // Single-line capitals, 1 tall. Strokes split by "|"; "~" means a smooth curve.
  const LET = {
    A:[.76,'0,0 .38,1 .76,0|.14,.36 .62,.36'],B:[.62,'0,0 0,1|~0,1 .38,.98 .52,.77 .36,.55 0,.54|~0,.54 .42,.52 .62,.28 .44,.02 0,0'],
    C:[.7,'~.7,.82 .42,1 .12,.86 0,.5 .12,.14 .42,0 .7,.18'],D:[.68,'0,0 0,1|~0,1 .38,.96 .66,.72 .68,.5 .66,.28 .38,.04 0,0'],
    E:[.56,'.56,0 0,0 0,1 .56,1|0,.52 .46,.52'],F:[.56,'0,0 0,1 .56,1|0,.52 .46,.52'],
    G:[.74,'~.66,.92 .40,1 .12,.86 0,.5 .12,.14 .40,0 .74,.06|.74,.06 .74,.38 .50,.38'],H:[.66,'0,0 0,1|.66,0 .66,1|0,.5 .66,.5'],
    I:[.02,'0,0 0,1'],J:[.5,'~0,.22 .1,.04 .28,0 .45,.1 .5,.3|.5,.3 .5,1'],K:[.64,'0,0 0,1|.6,1 0,.42|.18,.6 .64,0'],L:[.54,'.54,0 0,0 0,1'],
    M:[.86,'0,0 .08,1 .43,.3 .78,1 .86,0'],N:[.68,'0,0 0,1 .68,0 .68,1'],O:[.78,'~.39,0 .08,.16 0,.5 .08,.84 .39,1 .70,.84 .78,.5 .70,.16 .39,0'],
    P:[.6,'0,0 0,1|~0,1 .40,.98 .6,.72 .40,.46 0,.44'],Q:[.78,'~.39,0 .08,.16 0,.5 .08,.84 .39,1 .70,.84 .78,.5 .70,.16 .39,0|.48,.28 .8,-.04'],
    R:[.74,'0,0 0,1|~0,1 .40,.99 .6,.80 .42,.60 0,.58|.26,.59 .74,0'],S:[.62,'~.58,.84 .34,1 .08,.90 .04,.70 .20,.56 .44,.46 .60,.28 .50,.07 .26,0 0,.16'],
    T:[.7,'.35,0 .35,1|0,1 .7,1'],U:[.68,'0,1 0,.34|~0,.34 .08,.09 .34,0 .60,.09 .68,.34|.68,.34 .68,1'],V:[.74,'0,1 .37,0 .74,1'],W:[1.02,'0,1 .24,0 .51,.72 .78,0 1.02,1'],
    X:[.7,'0,0 .7,1|0,1 .7,0'],Y:[.7,'.35,0 .35,.48 0,1|.35,.48 .7,1'],Z:[.64,'.64,0 0,0 .64,1 0,1'],
    0:[.66,'~.33,0 .07,.16 0,.5 .07,.84 .33,1 .59,.84 .66,.5 .59,.16 .33,0'],1:[.24,'.24,0 .24,1 0,.78'],2:[.6,'.6,0 0,0|~0,0 .30,.32 .54,.62 .56,.86 .34,1 .12,.96 0,.78'],
    3:[.58,'~0,.86 .26,1 .52,.88 .50,.64 .22,.54|~.22,.54 .54,.44 .56,.16 .28,0 0,.14'],4:[.66,'.48,0 .48,1 0,.30 .66,.30'],5:[.6,'.54,1 .06,1 .03,.56|~.03,.56 .32,.62 .58,.46 .56,.14 .28,0 0,.12'],
    6:[.62,'~.52,.94 .22,.78 .02,.40 .10,.08 .34,0 .58,.14 .58,.42 .34,.54 .04,.36'],7:[.6,'.16,0 .6,1 0,1'],
    8:[.6,'~.3,.54 .06,.66 .08,.90 .3,1 .52,.90 .54,.66 .3,.54|~.3,.54 .02,.40 .04,.10 .3,0 .56,.10 .58,.40 .3,.54'],9:[.62,'~.10,.06 .40,.22 .60,.60 .52,.92 .28,1 .04,.86 .04,.58 .28,.46 .58,.64'],
    '.':[.02,'0,0 0,.03'],',':[.08,'0,-.10 .08,.06'],'!':[.02,'0,.34 0,1|0,0 0,.03'],'?':[.54,'~0,.80 .16,1 .42,.98 .54,.76 .38,.56 .27,.34|.27,0 .27,.03'],"'":[.02,'0,.74 0,1'],'-':[.36,'0,.48 .36,.48'],':':[.02,'0,.10 0,.13|0,.62 0,.65'],
    '&':[.76,'~.76,0 .40,.42 .14,.78 .24,.98 .44,.92 .42,.70 .10,.42 0,.20 .20,0 .50,.08 .72,.42'],'+':[.5,'.25,.24 .25,.74|0,.49 .5,.49'],'/':[.46,'0,0 .46,1'],
    Б:[.6,'.56,1 0,1 0,0|~0,.56 .42,.54 .6,.28 .42,.02 0,0'],Г:[.54,'0,0 0,1 .54,1'],Д:[.8,'0,-.12 0,.06 .8,.06 .8,-.12|.12,.06 .28,1 .68,1 .68,.06'],Ж:[.9,'.45,0 .45,1|0,1 .45,.5 0,0|.9,1 .45,.5 .9,0'],
    И:[.68,'0,1 0,0 .68,1 .68,0'],Й:[.68,'0,1 0,0 .68,1 .68,0|~.16,1.24 .34,1.17 .52,1.24'],Л:[.7,'0,0 .24,1 .7,1 .7,0'],П:[.66,'0,0 0,1 .66,1 .66,0'],У:[.68,'.1,0 .68,1|0,1 .39,.5'],
    Ф:[.86,'.43,0 .43,1|~.43,.24 .08,.32 0,.55 .10,.80 .43,.86 .76,.80 .86,.55 .78,.32 .43,.24'],Ц:[.76,'0,1 0,0 .76,0 .76,-.14|.62,0 .62,1'],Ч:[.6,'0,1 0,.66|~0,.66 .12,.46 .34,.42 .6,.50|.6,0 .6,1'],
    Ш:[.92,'0,1 0,0 .92,0 .92,1|.46,0 .46,1'],Щ:[1.02,'0,1 0,0 1.02,0 1.02,-.14|.46,0 .46,1|.88,0 .88,1'],Ъ:[.72,'0,1 .2,1 .2,0|~.2,.54 .56,.50 .72,.27 .56,.03 .2,0'],Ы:[.84,'0,0 0,1|~0,.54 .36,.50 .52,.27 .36,.03 0,0|.84,0 .84,1'],
    Ь:[.56,'0,0 0,1|~0,.54 .38,.50 .56,.27 .38,.03 0,0'],Э:[.68,'~0,.82 .28,1 .58,.86 .68,.5 .58,.14 .28,0 0,.18|.68,.5 .26,.5'],Ю:[.96,'0,0 0,1|0,.5 .34,.5|~.65,0 .41,.16 .34,.5 .41,.84 .65,1 .89,.84 .96,.5 .89,.16 .65,0'],
    Я:[.62,'.62,0 .62,1|~.62,1 .22,.98 .02,.74 .22,.5 .62,.48|.34,.48 0,0'],Ё:[.56,'.56,0 0,0 0,1 .56,1|0,.52 .46,.52|.14,1.2 .14,1.23|.42,1.2 .42,1.23'],
  };
  for (const [a, b] of ['АA', 'ВB', 'ЕE', 'ЗЭ', 'КK', 'МM', 'НH', 'ОO', 'РP', 'СC', 'ТT', 'ХX', 'ІI']) LET[a] = LET[b];
  Object.assign(LET, {                   // small letters, .62 tall
    a:[.48,'~.46,.48 .26,.62 .04,.46 .04,.16 .26,0 .46,.14|.46,.62 .46,0'],b:[.48,'0,1 0,0|~0,.48 .22,.62 .46,.46 .46,.16 .22,0 0,.14'],
    c:[.46,'~.44,.50 .24,.62 .03,.46 .03,.16 .24,0 .44,.12'],d:[.48,'.46,1 .46,0|~.46,.48 .24,.62 .03,.46 .03,.16 .24,0 .46,.14'],
    e:[.5,'.03,.32 .48,.32|~.48,.32 .42,.54 .24,.62 .06,.50 .03,.32|~.03,.32 .06,.12 .24,0 .46,.10'],f:[.4,'~.40,.94 .22,1 .12,.82|.12,.82 .12,0|-.02,.60 .34,.60'],
    g:[.48,'~.46,.48 .26,.62 .04,.46 .04,.18 .26,.04 .46,.16|.46,.62 .46,-.18|~.46,-.18 .34,-.34 .06,-.30'],h:[.46,'0,0 0,1|~0,.42 .18,.62 .40,.54 .45,.36|.45,.36 .45,0'],
    i:[.02,'0,0 0,.60|0,.90 0,.93'],j:[.2,'.18,.60 .18,-.14|~.18,-.14 .12,-.32 -.04,-.32|.18,.90 .18,.93'],k:[.46,'0,0 0,1|.42,.62 0,.24|.14,.367 .46,0'],l:[.02,'0,0 0,1'],
    m:[.86,'0,0 0,.62|~0,.42 .16,.62 .36,.56 .42,.38|.42,.38 .42,0|~.42,.42 .58,.62 .80,.56 .86,.38|.86,.38 .86,0'],n:[.46,'0,0 0,.62|~0,.42 .18,.62 .40,.54 .45,.36|.45,.36 .45,0'],
    o:[.52,'~.26,0 .06,.12 .01,.31 .06,.50 .26,.62 .46,.50 .51,.31 .46,.12 .26,0'],p:[.48,'0,-.34 0,.62|~0,.48 .22,.62 .46,.46 .46,.16 .22,0 0,.14'],
    q:[.48,'.46,-.34 .46,.62|~.46,.48 .24,.62 .03,.46 .03,.16 .24,0 .46,.14'],r:[.34,'0,0 0,.62|~0,.36 .12,.56 .34,.61'],s:[.44,'~.40,.52 .22,.62 .05,.50 .12,.36 .32,.28 .40,.14 .22,0 .02,.10'],
    t:[.36,'.12,.92 .12,.14|~.12,.14 .18,.01 .36,.04|-.02,.62 .34,.62'],u:[.46,'0,.62 0,.24|~0,.24 .08,.04 .28,.02 .45,.24|.45,.62 .45,0'],v:[.5,'0,.62 .25,0 .5,.62'],w:[.76,'0,.62 .18,0 .38,.50 .58,0 .76,.62'],
    x:[.48,'0,0 .48,.62|0,.62 .48,0'],y:[.5,'0,.62 .267,.02|.48,.62 .14,-.34'],z:[.46,'0,.62 .46,.62 0,0 .46,0'],
  });
  LET['З'] = LET[3]; LET['\u2019'] = LET["'"]; LET['\u2013'] = LET['-'];
  const curve = p => {                   // Catmull-Rom through every point
    const o = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let k = 0; k < 10; k++) { const t = k / 10; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
    }
    o.push(p[p.length - 1]);
    return o;
  };
  // A letter whose strokes follow on from each other is drawn as one: drawn apart, each new stroke shuts
  // off the end of the one before (seen on a real D, and on U, which fell into three). The figures are
  // left as they are, for they came out well, all but the 2. A flat foot is entered from its tip, so that
  // the corner is one clean turn.
  const ONE = { has: ch => !/[013-9]/.test(ch) };
  const strokes = ch => {
    const o = LET[ch][1].split('|').map(s => {
      const p = s.replace('~', '').split(' ').map(q => q.split(',').map(Number));
      return s[0] === '~' ? curve(p) : p;
    });
    if (ONE.has(ch)) for (let i = 0; i < o.length - 1;) { if (Math.hypot(o[i].at(-1)[0] - o[i + 1][0][0], o[i].at(-1)[1] - o[i + 1][0][1]) < 1e-6) o.splice(i, 2, [...o[i], ...o[i + 1].slice(1)]); else i++; }
    return o;
  };
  // Turn strokes into closed walks that only ever retrace themselves, one for
  // each connected part, starting and ending at that part's lowest point.
  function walks(list) {
    const S = list.map(s => dens(s, .008).p), used = new Set(), out = [], near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const go = (i, k0) => {
      used.add(i);
      const p = S[i], o = [], n = p.length, shut = n > 20 && near(p[0], p[n - 1]) < .01;
      const at = k => {
        o.push(p[k]);
        S.forEach((q, j) => {
          if (used.has(j)) return;
          let b = 0; q.forEach((z, m) => { if (near(z, p[k]) < near(q[b], p[k])) b = m; });
          if (near(q[b], p[k]) < .008) o.push(...go(j, b), p[k]);
        });
      };
      if (shut) for (let k = 0; k <= 2 * (n - 1); k++) at((k0 + k) % (n - 1));
      else {
        for (let k = k0; k < n; k++) at(k);
        for (let k = n - 1; k >= 0; k--) at(k);
        for (let k = 0; k <= k0; k++) at(k);
      }
      return o;
    };
    for (;;) {
      let bi = -1, bk = 0;
      S.forEach((p, i) => { if (!used.has(i)) p.forEach((z, k) => { if (bi < 0 || z[1] < S[bi][bk][1] - 1e-6) { bi = i; bk = k; } }); });
      if (bi < 0) return out;
      out.push(go(bi, bk));
    }
  }

  // Distance to the nearest set cell, in cells (exact, two passes of parabolas).
  function edt(set) {
    const INF = 1e9, d = new Float32Array(G * G), f = new Float64Array(G), v = new Int32Array(G), z = new Float64Array(G + 1);
    for (let i = 0; i < d.length; i++) d[i] = set[i] ? 0 : INF;
    const pass = (o, st) => {
      for (let q = 0; q < G; q++) f[q] = d[o + q * st];
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < G; q++) {
        let s;
        do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < G; q++) { while (z[k + 1] < q) k++; d[o + q * st] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < G; x++) pass(x, G);
    for (let y = 0; y < G; y++) pass(y * G, 1);
    for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
    return d;
  }
  function blur(a, W, sigma) {
    const r = Math.ceil(sigma * 3), k = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) { const w = Math.exp(-i * i / (2 * sigma * sigma)); k.push(w); sum += w; }
    const run = (src, sx, sy) => {
      const out = new Float32Array(src.length);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        let t = 0;
        for (let i = -r; i <= r; i++) {
          const X = Math.max(0, Math.min(W - 1, x + i * sx)), Y = Math.max(0, Math.min(W - 1, y + i * sy));
          t += src[Y * W + X] * k[i + r];
        }
        out[y * W + x] = t / sum;
      }
      return out;
    };
    return run(run(a, 1, 0), 0, 1);
  }

  let fine = false;                      // which of the two styles is being drawn
  const cv = document.createElement('canvas'); cv.width = cv.height = G;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const FTRACK = .12, EM = 100;
  function measureFont(line) {
    cx.font = `${EM}px SandLetters, sans-serif`;
    const chars = [...line].map(c => ({ c, w: cx.measureText(c).width / EM * (c === ' ' ? .7 : 1) }));
    const m = cx.measureText(line);
    return { chars, w: chars.reduce((s, c) => s + c.w, 0) + FTRACK * (chars.length - 1),
      up: m.actualBoundingBoxAscent / EM, down: Math.max(0, m.actualBoundingBoxDescent / EM) };
  }
  let look = 'caps', edge = 0;            // lettering, and room kept free for a border
  // A wide groove shoves sand into its neighbour, so letters and lines keep this far apart, in table radii,
  // however small they are (close letters filled each other in real sand).
  const APART = .12, BELOW = .15;
  // Letters with many uprights stay this wide when the rest get narrow, as far as that is at most .6 over their share.
  const LEAST = { W: .36, M: .30, N: .17, G: .19, H: .20, w: .30, m: .30, Ж: .30, Ш: .30, Щ: .34, Ю: .30, Ф: .26, Ы: .26, И: .17, Й: .17, М: .30 };
  const wide = (c, w, sx) => Math.max(w * sx, Math.min(LEAST[c] || 0, w * sx * 1.6));
  // How wide the letters of a line may be to fill `room`: gaps as wide as APART where they fit, and never less than a good half letter.
  function fill(m, room, most) {
    let sx = 0, fixed = 0, loose = m.w;
    for (let i = 0; i < 4; i++) {
      const left = room - fixed;
      sx = Math.min(most, Math.max(Math.min(left / (loose + .3 * m.n), 9), 0));
      if (.3 * sx < APART) sx = Math.min(most, Math.max((left - APART * m.n) / loose, left / (loose + .8 * m.n), .01));
      fixed = loose = 0;
      for (const { c, w } of m.chars) { const q = wide(c, w, sx); if (q > w * sx * 1.59) loose += w * 1.6; else if (q > w * sx) fixed += q; else loose += w; }
      if (look === 'slant') loose += .2;
      if (!loose) loose = .01;
    }
    return sx;
  }
  function measure(line) {
    const chars = [...line].map(c => ({ c, w: c === ' ' ? .22 : LET[c][0] }));
    const ys = chars.filter(({ c }) => c !== ' ').flatMap(({ c }) => LET[c][1].split(/[ |]/).map(q => Number(q.split(',')[1])));
    return { chars, w: chars.reduce((s, c) => s + c.w, 0) + (look === 'slant' ? .2 : 0), n: chars.length - 1, up: Math.max(.62, ...ys), down: Math.max(0, -Math.min(0, ...ys)) };
  }
  // Fine style: the biggest size at which every line's corners stay inside the circle.
  function fitFine(lines) {
    const ms = lines.map(measureFont), GAP = .20, R = .90 - edge;
    const tall = ms.reduce((s, m) => s + m.up + m.down, 0) + GAP * (ms.length - 1);
    let y = tall / 2, size = .62;
    for (const m of ms) { m.top = y; m.base = y - m.up; m.bot = m.base - m.down; y = m.bot - GAP; size = Math.min(size, R / Math.hypot(m.w / 2, Math.max(Math.abs(m.top), Math.abs(m.bot)))); }
    return { ms, size, score: size };
  }
  // Bold style. All lines are as tall as each other, but each is as wide as the circle allows at its
  // height. What makes a letter readable is how far apart its own strokes lie, across and up, so the
  // height and the place are chosen to give the worst line the most room for both.
  function fitBold(lines, shape, quick) {
    const ms = lines.map(measure), R = .87 - edge, n = ms.length, ups = ms.reduce((q, m) => q + m.up + m.down, 0);
    let best = null;
    for (let h = .62; h >= .03 && !(best && h / .34 < best.score); h -= quick ? .04 : .01) for (let off = quick ? 0 : -6; off <= (quick ? 0 : 6); off++) {
      const below = Math.min(BELOW, .6 * h), tall = ups * h + below * (n - 1);
      let y = tall / 2 + off * .05, low = 9;
      if (y > R || tall - y > R) continue;
      const sets = ms.map(m => {
        const top = y, base = y - m.up * h, bot = base - m.down * h, room = 2 * Math.sqrt(Math.max(0, R * R - Math.max(Math.abs(top), Math.abs(bot)) ** 2));
        y = bot - below;
        const sx = fill(m, room, h);
        low = Math.min(low, sx);
        return { ...m, top, base, bot, sx, room };
      });
      const score = 1 / Math.hypot(.19 / low, .34 / h) * (1 - .08 * Math.abs(off * .05));
      if (best && score <= best.score) continue;
      // A short line may be wider than a long one, but still look as if it belongs.
      for (const m of sets) {
        m.sx = Math.min(m.sx, low * 1.6);
        const ink = m.chars.reduce((q, { c, w }) => q + wide(c, w, m.sx), look === 'slant' ? .2 * m.sx : 0);
        m.gap = m.n ? Math.min(Math.max(APART, .3 * m.sx), Math.max(0, m.room - ink) / m.n) : 0;
        m.w = ink + m.gap * m.n;
      }
      const f = { ms: sets, size: 1, h, score, seems: Math.min(low * 1.45, h * .8) };
      if (shape && !hearts(f, shape === 'soft').some(q => q.g >= .11)) continue;
      best = f;
    }
    return best;
  }
  const fit = (lines, shape, quick) => fine ? fitFine(lines) : fitBold(lines, shape, quick) || fitBold(lines);
  function layout(text, shape) {
    // A word of thirteen letters or more cannot be read on one line, so it breaks after the vowel nearest its middle.
    const broken = w => {
      if (fine || w.length < 13) return [w];
      let at = 0;
      for (let i = 4; i < w.length - 3; i++) if (/[AEIOUYАЕИОУЫЭЮЯ]/i.test(w[i - 1]) && !/[AEIOUYАЕИОУЫЭЮЯ]/i.test(w[i]) && Math.abs(i - w.length / 2) < Math.abs(at - w.length / 2)) at = i;
      return at ? [w.slice(0, at) + '-', w.slice(at)] : [w];
    };
    const typed = text.split('\n').map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).flatMap(l => l.includes(' ') ? [l] : broken(l));
    if (typed.length > 1) return fit(typed, shape);
    const words = (typed[0] || '').split(' ').flatMap(broken), n = Math.min(words.length - 1, 9);
    let best = null;
    for (let bits = 0; bits < 1 << n; bits++) {
      const lines = [words[0]];
      for (let i = 1; i < words.length; i++) {
        if (i <= n && bits >> (i - 1) & 1) lines.push(words[i]); else lines[lines.length - 1] += ' ' + words[i];
      }
      const f = fit(lines, '', true);
      if (!best || f.score > best.score) { best = f; best.lines = lines; }
    }
    return fine ? best : fit(best.lines, shape);
  }
  function shapeLine(kind, x, y, g) {    // table units
    const o = [];
    if (kind === 'star') for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + Math.PI + i * Math.PI / 5, q = i % 2 ? .44 * g : 1.28 * g; o.push([x + q * Math.cos(a), y + q * Math.sin(a)]); }
    else if (kind === 'flower') for (let i = 0; i <= 90; i++) { const a = Math.PI / 2 + i / 90 * TAU, q = g * (.74 + .36 * Math.cos(5 * (a - Math.PI / 2))); o.push([x + q * Math.cos(a), y + q * Math.sin(a)]); }
    else for (let i = 0; i <= 60; i++) {
      const t = Math.PI + i / 60 * TAU;
      o.push([x + g * Math.sin(t) ** 3, y + g * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 16]);
    }
    return o;
  }
  function borderLine(kind) {
    return Array.from({ length: 481 }, (_, i) => { const a = -Math.PI / 2 + i / 480 * TAU, q = kind === 'waves' ? .855 + .045 * Math.cos(20 * (a + Math.PI / 2)) : .88; return [q * Math.cos(a), q * Math.sin(a)]; });
  }
  function hearts(f, soft) {
    // Fine lines rise above the shape they draw, so leave room where that would
    // run into a bold groove already in the sand.
    const under = soft && !fine ? .08 : 0, over = !soft && fine ? .08 : 0;
    const spots = [];
    for (const m of f.ms) {
      const top = m.top * f.size, bot = m.bot * f.size, mid = (top + bot) / 2, half = m.w * f.size / 2 + (fine ? .05 : .08);
      const room = Math.sqrt(Math.max(0, (.93 - edge) ** 2 - (Math.abs(mid) + .10) ** 2)) - half;
      if (room >= .22) for (const s of [-1, 1]) spots.push({ x: s * (half + room / 2), y: mid - under / 2, g: Math.min(room / 2 - .01, .15 - under / 4), room });
    }
    const clear = fine ? .05 : .08, hi = f.ms[0].top * f.size + clear + over, lo = f.ms[f.ms.length - 1].bot * f.size - clear - under;
    const far = .89 - edge;
    if (far - hi >= .24) spots.push({ x: 0, y: (hi + far) / 2, g: Math.min((far - hi) / 2 - .01, .17), room: far - hi });
    if (lo + far >= .24) spots.push({ x: 0, y: (lo - far) / 2, g: Math.min((lo + far) / 2 - .01, .17), room: lo + far });
    // Never one shape on one side alone: a pair beside a line, or those above and below.
    const sets = [spots.filter(q => q.x === 0)]; for (const q of spots) if (q.x < 0) sets.push(spots.filter(z => z.x && z.y === q.y));
    const worth = l => l.length ? Math.min(...l.map(q => q.g)) * (l.length > 1 ? 1.5 : 1) : 0;
    return sets.sort((a, b) => worth(b) - worth(a))[0];
  }
  function shapeFill(kind, x, y, g) {
    cx.beginPath();
    for (const [X, Y] of shapeLine(kind, x, y, g)) cx.lineTo((X + 1) * G / 2, (1 - Y) * G / 2);
    cx.fill();
  }

  // Letters we can draw: capitals, with accents dropped. Tells which it could not.
  function clean(text, small) {
    // Small letters only exist for the plain alphabet; anything else goes to capitals.
    if (small && [...text].every(c => /\s/.test(c) || LET[c] || LET[[...c.normalize('NFD')][0]])) text = [...text].map(c => LET[c] ? c : /\s/.test(c) ? c : [...c.normalize('NFD')][0]).join('');
    else text = text.toLocaleUpperCase();
    const missing = new Set();
    const out = [...text.normalize('NFC')].map(c => {
      if (/\s/.test(c) || LET[c]) return c;
      const plain = [...c.normalize('NFD')][0];
      if (LET[plain]) return plain;
      if (!/[\ufe0f\u200d]/.test(c)) missing.add(c);
      return '';
    }).join('');
    return { text: out, missing: [...missing] };
  }

  function dens(p, st) {
    const d = [0];
    for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const T = d[d.length - 1], n = Math.floor(T / st) + 1, out = [];
    for (let i = 0, k = 0; i <= n; i++) {
      const t = T * i / n;
      while (k < d.length - 2 && d[k + 1] < t) k++;
      const f = d[k + 1] > d[k] ? (t - d[k]) / (d[k + 1] - d[k]) : 0;
      out.push([p[k][0] + (p[k + 1][0] - p[k][0]) * f, p[k][1] + (p[k + 1][1] - p[k][1]) * f]);
    }
    return { p: out, T };
  }
  const inside = (x, y) => { const r = Math.max(1, Math.hypot(x, y)); return [x / r, y / r]; };
  function lead(q, L) {
    const p = q.filter((a, i) => !i || Math.hypot(a[0] - q[i - 1][0], a[1] - q[i - 1][1]) > 1e-5), out = [];
    let prev = null;
    for (let i = 0; i < p.length - 1; i++) {
      let a = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]);
      if (prev !== null) {
        while (a - prev > Math.PI) a -= TAU;
        while (a - prev < -Math.PI) a += TAU;
        const k = Math.floor(Math.abs(a - prev) / .35);
        for (let j = 1; j <= k; j++) { const b = prev + (a - prev) * j / (k + 1); out.push(inside(p[i][0] + L * Math.cos(b), p[i][1] + L * Math.sin(b))); }
      }
      out.push(inside(p[i][0] + L * Math.cos(a), p[i][1] + L * Math.sin(a)));
      prev = a;
    }
    return out;
  }
  function widestGap(p) {
    const set = new Uint8Array(G * G);
    for (const [x, y] of dens(p, .003).p) {
      const X = Math.round((x + 1) * G / 2), Y = Math.round((1 - y) * G / 2);
      if (X >= 0 && X < G && Y >= 0 && Y < G) set[Y * G + X] = 1;
    }
    const d = edt(set);
    let m = 0;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (Math.hypot(x - G / 2, y - G / 2) < .985 * G / 2) m = Math.max(m, d[y * G + x]);
    return m / (G / 2);
  }
  // Bold shapes are items: closed walks entered from the row under them. Fine
  // shapes are a height map that lifts the rows. Letters and hearts choose freely.
  function compose(text, { shape, shapeStyle, border }) {
    const items = [], soft = shapeStyle === 'fine', f = layout(text, shape === 'none' ? '' : soft ? 'soft' : 'bold');
    let hs = [], lifted = false;
    if (shape !== 'none') for (let i = 0; i < 6 && !(hs = hearts(f, soft)).length; i++) f.size *= .94;
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = '#000'; cx.fillRect(0, 0, G, G);
    cx.fillStyle = '#fff'; cx.textBaseline = 'alphabetic'; cx.textAlign = 'left';
    cx.font = `${f.size * G / 2}px SandLetters, sans-serif`;
    for (const m of f.ms) {
      let x = -m.w / 2;
      for (const { c, w } of m.chars) {
        if (fine) { cx.fillText(c, (x * f.size + 1) * G / 2, (1 - m.base * f.size) * G / 2); lifted = true; }
        else if (c !== ' ') items.push(...walks(strokes(c).map(s => s.map(([a, b]) => [(x + a * wide(c, w, m.sx) / w + (look === 'slant' ? .2 * b * m.sx : 0)) * f.size, (m.base + b * f.h) * f.size]))));
        x += fine ? w + FTRACK : wide(c, w, m.sx) + m.gap;
      }
    }
    for (const h of hs) {
      if (soft) { shapeFill(shape, h.x, h.y, h.g); lifted = true; } else items.push(...walks([shapeLine(shape, h.x, h.y, h.g)]));
    }
    if (border !== 'none') items.push(...walks([borderLine(border)]));
    let lift = null;
    if (lifted) {
      const px = cx.getImageData(0, 0, G, G).data, outside = new Uint8Array(G * G);
      for (let i = 0; i < outside.length; i++) outside[i] = px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2] > 300 ? 0 : 1;
      const d = edt(outside), R = .05 * G / 2, raw = new Float32Array(G * G);
      for (let i = 0; i < raw.length; i++) raw[i] = Math.sqrt(Math.max(0, 1 - (1 - Math.min(d[i] / R, 1)) ** 2));
      const H = blur(raw, G, .0156 * G / 2), amp = fine ? Math.min(.078, .235 * f.size) : .078;
      lift = (x, y) => {
        const X = Math.max(0, Math.min(G - 1.01, (x + 1) * G / 2)), Y = Math.max(0, Math.min(G - 1.01, (1 - y) * G / 2));
        const i = X | 0, j = Y | 0, a = X - i, b = Y - j, o = j * G + i;
        return amp * ((H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + G] * (1 - a) + H[o + G + 1] * a) * b);
      };
    }
    return { items, lift, size: fine ? f.size : f.seems };
  }
  const onBadge = o => o.border === 'badge' && !o.fine;
  function path(text, o) {
    fine = o.fine; look = o.look; const up = onBadge(o); edge = up ? .2 : o.border === 'none' || o.border === 'badge' ? 0 : .16;
    if (!up) return rakeAll(compose(text, o.border === 'badge' ? { ...o, border: 'none' } : o));
    const made = compose(text, { ...o, border: 'none', shapeStyle: 'bold' }), b = badge(made.items);       // cut into a raised plate
    return rake({ items: b.lines, lift: b.lift, size: made.size * b.s, s: b.s });
  }
  // One row of plain capitals as loose lines, to go under a logo. Null when it would be too small to read.
  function row(text, y, h) {
    const { text: t } = clean(text, false), all = [...t.trim()];
    if (!all.length) return null;
    const half = Math.sqrt(Math.max(0, .86 ** 2 - Math.max(Math.abs(y), Math.abs(y + h)) ** 2)), was = look;
    fine = false; look = 'caps';
    const m = measure(all.join('')), sx = fill(m, 2 * half, h * 1.12);
    look = was;
    const ink = m.chars.reduce((q, { c, w }) => q + wide(c, w, sx), 0), gap = Math.min(.125, Math.max(.11, (2 * half - ink) / Math.max(1, m.n)));
    if (sx < .135 || ink + gap * m.n > 2 * half + .03) return null;
    let x = -(ink + gap * m.n) / 2; const o = [];
    for (const { c, w } of m.chars) { const W = wide(c, w, sx); if (c !== ' ') for (const q of strokes(c)) o.push(dens(q, .03).p.map(([a, b]) => [x + a * W / w, y + b * h])); x += W + gap; }
    return o;
  }
  // Loose lines in table units, as drawn. Lines that touch become one part.
  let wider = false;                     // rake lines further apart: a third less time, and the lines show
  const quick = on => { wider = on; };
  let rings = true;                      // false only to compare
  const ringed = on => { rings = on; };
  // Outwards the ball ends at the rim, out of the picture, so that is the way wherever it costs nothing. Near the edge
  // the last rings can bury a line: then it goes inwards and the ball stays in the middle. Both are tried in sand to tell.
  // `tone`, if given, says how dark each place is, 0 to 1: the rings are drawn together into deep lines there.
  const sketch = (lines, tone = null) => {
    const items = walks(lines);
    if (tone) return { ...rakeOut(items, 0, tone), size: 1 };
    if (!rings) return rake({ items, lift: null, size: 1 });
    const inn = rakeRound(items), out = rakeOut(items, .05, null, true);       // not for a dot or a ring: that got a tail like an a
    return { ...(buried(items, out.p) <= buried(items, inn.p) + .015 ? out : inn), size: 1 };
  };
  // A picture in relief: `lift` says how far up the table each place pushes the rows. What is raised seems to stand out.
  // `face` is cut in as well, but the rows do not bend round its feet: under a mouth that leaves a splash.
  const relief = (lift, lines = [], face = []) => rake({ items: [...walks(face).map(w => Object.assign(w, { soft: true })), ...walks(lines)], lift, size: 1 });
  const rakeAll = made => rings && !made.lift ? { ...rakeOut(made.items, .05), size: made.size } : rake(made);
  // How much of the lines has sand lying in it at the end, from 0 to 1.
  function buried(items, p) {
    const W = 240, S = W / 2 - 6, sand = liveSand(W), seen = new Set(); let bad = 0;
    for (const [x, y] of dens(p, .012).p) sand.move(x, y);
    for (const w of items) for (const [x, y] of w) { const i = Math.round(W / 2 - y * S) * W + Math.round(W / 2 + x * S); if (!seen.has(i)) { seen.add(i); if (sand.h[i] > .55) bad++; } }
    return seen.size ? bad / seen.size : 0;
  }
  // Raked in rings from the rim inwards, always the same way round. Rows go to and fro, and in real sand each then
  // lands a little to one side of its neighbours, so they bunch in pairs. Rings lie even, leave a clean rim and bring
  // sand in from the edge. They close in on a line of the drawing, not on open sand, so the end does not show.
  function rakeRound(items) {
    let c = [0, 0], best = .36;
    for (const w of items) for (const z of w) { const d = Math.hypot(...z); if (d < best) { best = d; c = z; } }
    // Ring f runs from the rim (1) to the point c (0): a circle of radius f whose middle moves over to c.
    const C = c[0] * c[0] + c[1] * c[1], on = (f, a) => [c[0] * (1 - f) + f * Math.cos(a), c[1] * (1 - f) + f * Math.sin(a)];
    const ring = ([x, y]) => { const u = x - c[0], v = y - c[1], B = u * c[0] + v * c[1], A = 1 - C; return Math.max(0, (B + Math.sqrt(Math.max(0, B * B + A * (u * u + v * v)))) / A); };
    // A walk ends where it began, so it can begin anywhere: at the point the rings reach last.
    const todo = items.map(w => {
      let k = 0, f = 9; w.forEach((z, i) => { const g = ring(z); if (g < f - 1e-6) { f = g; k = i; } });
      const at = w[k]; return { w: [...w.slice(k), ...w.slice(0, k + 1)], f, a: Math.atan2(at[1] - c[1] * (1 - f), at[0] - c[0] * (1 - f)) };
    });
    const rows = [], pitch = wider ? .035 : .021;
    for (let i = 0; i < 200; i++) { const a = Math.PI / 2 + TAU * i / 200; rows.push([Math.cos(a), Math.sin(a)]); }
    let a = Math.PI / 2, f = 1;
    while (f > .004) {
      const step = Math.min(.25, .0145 / Math.max(f, .03));
      for (const h of todo.filter(h => h.f - UNDER >= f && ((h.a - a) % TAU + TAU) % TAU <= step)) { todo.splice(todo.indexOf(h), 1); rows.push(on(f, h.a), ...h.w, on(f, h.a)); }
      a += step; f = Math.max(0, f - pitch * step / TAU); rows.push(on(f, a));
    }
    todo.sort((x, y) => y.f - x.f);                 // the line it closes in on comes last, and hides the ball
    for (const h of todo) rows.push(c, ...h.w, c);
    let p = lead(dens(rows, .006).p, TRAIL);
    const T = dens(p, .1).T;
    p = dens(p, Math.max(.0145, T / 23350)).p;
    return { p, T: effort(p) };
  }
  // The same from the middle outwards, so the ball ends at the rim and not in the picture. A part is drawn once the
  // rake is well past it, from its farthest point.
  // A small loop, such as an o, is begun as high up as it can be: a mark low on one made it a p in real sand.
  function rakeOut(items, high = 0, tone = null, dots = false) {
    const rows = [[0, 1], [0, 0]], pitch = wider ? .035 : .021;
    const todo = items.map(w => {
      let k = 0, f = -1; w.forEach((z, i) => { const g = Math.hypot(...z); if (g > f + 1e-6) { f = g; k = i; } });
      const xs = w.map(z => z[0]), loop = w.every((z, i) => i + 3 >= w.length || Math.hypot(z[0] - w[i + 3][0], z[1] - w[i + 3][1]) > .01);      // it never turns back on itself
      const ys = w.map(z => z[1]), tall = Math.max(...ys) - Math.min(...ys), broad = Math.max(...xs) - Math.min(...xs);
      if (high && loop && !(dots && tall < .4 && tall < 1.2 * broad) && broad < .5) w.forEach((z, i) => { if (Math.hypot(...z) > f - high && z[1] > w[k][1] + 1e-6) k = i; });
      return { w: [...w.slice(k), ...w.slice(0, k + 1)], f: Math.min(f + UNDER, .985), a: Math.atan2(w[k][1], w[k][0]) };
    });
    let a = Math.PI / 2, f = 0, round = 0;
    const bunch = wider ? 3 : 4, at = b => {
      let r = f;
      // Every so many turns close up on one track where it is dark, and the lines between stand out.
      if (tone && f < .97) r = Math.min(.97, Math.max(0, f + ((bunch - 1) / 2 - Math.floor(round / TAU) % bunch) * pitch * tone(f * Math.cos(b), f * Math.sin(b))));
      return [r * Math.cos(b), r * Math.sin(b)];
    };
    while (f < 1) {
      const step = Math.min(.25, .0145 / Math.max(f, .03));
      for (const h of todo.filter(h => h.f <= f && ((h.a - a) % TAU + TAU) % TAU <= step)) { todo.splice(todo.indexOf(h), 1); rows.push(at(h.a), ...h.w, at(h.a)); }
      a += step; round += step; f = Math.min(1, f + pitch * step / TAU); rows.push(at(a));
    }
    for (let i = 1; i <= 200; i++) { const b = a + TAU * i / 200; for (const h of todo.filter(h => ((h.a - b) % TAU + TAU) % TAU <= TAU / 200)) { todo.splice(todo.indexOf(h), 1); rows.push(at(h.a), ...h.w, at(h.a)); } rows.push(at(b)); }
    for (let i = 1; i <= 200; i++) { const b = a + TAU * i / 200; rows.push(at(b)); }
    let p = lead(dens(rows, .006).p, TRAIL);
    const T = dens(p, .1).T;
    p = dens(p, Math.max(.0145, T / 23350)).p;
    return { p, T: effort(p) };
  }
  function rake({ items, lift, size, s }) {
    // A flat foot: the rows just under it bend down and pass at FLAT, or their sand buries it (seen on a real 2).
    // They stay straight where the ball goes in, so it still comes from close by and leaves no mark.
    // Which row comes by a place: on raised ground it is one from lower down.
    const row = ([x, y]) => { let v = y; for (let i = 0; i < 16; i++) v = .3 * v + .7 * (y - lift(x, v)); return v; };
    // A shape is begun where the last row comes by, and not before then, or its far end is raked over.
    const last = w => { let k = 0, low = 9; w.forEach((z, i) => { const v = row(z); if (v < low - 1e-4) { low = v; k = i; } }); const shut = Math.hypot(w[0][0] - w.at(-1)[0], w[0][1] - w.at(-1)[1]) < 1e-6; return shut ? Object.assign([...w.slice(k), ...w.slice(1, k + 1)], { soft: w.soft }) : w; };
    const bends = [], rows = [], todo = items.map(w0 => {
      const w = lift ? last(w0) : w0, [x, y] = w[0]; let l = x, r = x, a = null, b = null;
      for (const q of w) {
        if (q[1] > y + .012) { a = b = null; continue; }
        a = a === null ? q[0] : Math.min(a, q[0]); b = b === null ? q[0] : Math.max(b, q[0]);
        if (a <= x + .01 && b >= x - .01) { l = Math.min(l, a); r = Math.max(r, b); }
      }
      const v = lift ? row(w[0]) : y;
      return { w, x, y: v, feet: w.soft ? [] : [[l - .03, x - .04], [x + .04, r + .03]].filter(f => f[1] - f[0] > .06) };
    });
    // On raised ground the rows are further apart, and bending that far left a splash under each foot, while not bending
    // at all left the feet thin (both seen side by side in real sand): there they bend less, and more gently.
    const far = lift ? .105 : FLAT, ramp = lift ? .06 : .03;
    const bend = (u, v) => {
      let y = v;
      for (const g of bends) if (v > g.y - far && u > g.l - ramp && u < g.r + ramp) {
        const k = Math.max(0, Math.min(1, (u - g.l + ramp) / ramp, (g.r + ramp - u) / ramp)), low = Math.max(g.y - far, -.98 * Math.sqrt(1 - u * u));
        if (low < v) y = Math.min(y, v + (low - v) * k * k * (3 - 2 * k));
      }
      return y;
    };
    const visit = (h, at) => rows.push(at(h.x), ...h.w, at(h.x));
    for (let i = 0; i < 200; i++) { const a = Math.PI / 2 + TAU * i / 199; rows.push([Math.cos(a), Math.sin(a)]); }
    let dir = 1;
    // Rows raked to and fro lie in pairs in real sand, as the ball is always a little to one side of the way it goes. Each
    // there and back on one track comes out even (seen side by side on a real table), and can be further from the next.
    for (let v = lift ? .97 : .999; v > -1; v -= lift ? .034 : wider ? .035 : .021) {
      const w = Math.sqrt(Math.max(1 - v * v, 1e-6)), here = [];
      const at = u => lift ? inside(u, bend(u, v) + lift(u, v) * Math.sqrt(Math.max(0, Math.min(1, (1 - Math.abs(u) / w) / .04)))) : [u, bend(u, v)];
      for (let i = todo.length; i--;) if (todo[i].y - UNDER >= v) { const [h] = todo.splice(i, 1); here.push(h); for (const [l, r] of h.feet) bends.push({ l, r, y: h.y }); }
      here.sort((a, b) => (a.x - b.x) * dir);
      const n = Math.max(16, Math.round(w * 300));
      let k = 0;
      for (let i = 0; i < n; i++) {
        const u = dir * (-w + 2 * w * i / (n - 1));
        for (; k < here.length && (here[k].x - u) * dir <= 0; k++) visit(here[k], at);
        rows.push(at(u));
      }
      for (; k < here.length; k++) visit(here[k], at);
      if (lift) for (let i = n; i--;) rows.push(at(dir * (-w + 2 * w * i / (n - 1))));
      else dir = -dir;
    }
    let p = rows;
    if (lift) for (let i = 0, [x, y] = rows.at(-1), b = Math.atan2(y, x); i <= 200; i++) rows.push([Math.cos(b + TAU * i / 200), Math.sin(b + TAU * i / 200)]);      // a clean rim, where the ball stays
    if (lift && widestGap(p) > .058) {   // plain rows leave no gap, only a sliver where they bend round a foot
      // a quick sweep first, so nothing old is left
      const n = Math.floor(1 / .055), pre = [];
      for (let i = 0, N = n * 170; i < N; i++) { const f = i / (N - 1), a = f * n * TAU + Math.PI / 2; pre.push([f * Math.cos(a), f * Math.sin(a)]); }
      p = pre.concat(rows);
    }
    p = lead(dens(p, .006).p, TRAIL);
    const T = dens(p, .1).T;
    p = dens(p, Math.max(.0145, T / 23350)).p;
    return { p, T: effort(p), size, s };
  }

  // What the ball leaves behind: it trails the magnet, ploughs a wide groove
  // and piles the sand either side. Groove and trail were fitted to photos of two
  // drawings on a real table (the ball itself is .036).
  function liveSand(W) {
    const S = W / 2 - 6, br = .042 * S, lag = TRAIL * S, h = new Float32Array(W * W).fill(1), rc = Math.ceil(br * 1.8);
    let bx = null, by = 0, mx = 0, my = 0, been = [], gone = 0;
    const b2 = br * br, far2 = 3.24 * b2, bank2 = far2, from = new Float64Array(8);
    const press = (x, y, ux, uy) => {
      const X0 = Math.max(0, Math.floor(x - rc)), X1 = Math.min(W - 1, Math.ceil(x + rc)), Y0 = Math.max(0, Math.floor(y - rc)), Y1 = Math.min(W - 1, Math.ceil(y + rc));
      let moved = 0, w = 0;
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        const dx = X - x, dy = Y - y, d2 = dx * dx + dy * dy;
        if (d2 < b2) { const z = 1.6 * d2 / b2, i = Y * W + X; if (h[i] > z) { moved += h[i] - z; h[i] = z; } } else if (d2 < far2) w += 1.8 - Math.sqrt(d2) / br;
      }
      if (moved > 0) for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        const dx = X - x, dy = Y - y, d2 = dx * dx + dy * dy;
        if (d2 >= b2 && d2 < far2) { const i = Y * W + X; h[i] = Math.min(2.2, h[i] + moved * (1.8 - Math.sqrt(d2) / br) / w); }
      }
      // Even in a groove already dug, the ball leaves a bank on both sides. Where two lines
      // meet, that bank closes the one it did not go through last. It never closes the arm it has just come out of.
      // Fitted to photos of eight drawings on a real table.
      const last = been[been.length - 1];
      gone += last ? Math.hypot(x - last[0], y - last[1]) : 0;
      been.push([x, y, gone]);
      let n = 0;
      for (let i = been.length - 1; i >= 0 && n < 4; i--) if (gone - been[i][2] >= .625 * br * (n + 1)) { from[2 * n] = been[i][0]; from[2 * n + 1] = been[i][1]; n++; }
      if (been.length > 4000) been = been.slice(-2000);
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        const dx = X - x, dy = Y - y, d2 = dx * dx + dy * dy;
        if (d2 < b2 || d2 >= bank2) continue;
        const i = Y * W + X, along = dx * ux + dy * uy;
        if (h[i] >= BANK || along * along >= .09 * d2) continue;
        const z = BANK * (1 - Math.abs(Math.sqrt(d2) / br - 1.4) / .6);
        if (h[i] >= z) continue;
        let own = false;
        for (let k = 0; k < n && !own; k++) { const a = X - from[2 * k], b = Y - from[2 * k + 1]; own = a * a + b * b < b2; }
        if (!own) h[i] = z;
      }
    };
    const move = (px, py) => {
      const x = W / 2 + px * S, y = W / 2 - py * S;
      if (bx === null) { bx = x; by = y; return; }
      const dx = x - bx, dy = y - by, d = Math.hypot(dx, dy);
      if (d <= lag) return;
      bx = x - dx / d * lag; by = y - dy / d * lag;
      press(bx, by, dx / d, dy / d);
    };
    const feed = (px, py) => {
      const d = bx === null ? 0 : Math.hypot(px - mx, py - my), k = Math.max(1, Math.ceil(d / .008));
      for (let i = 1; i <= k; i++) move(mx + (px - mx) * (bx === null ? 1 : i / k), my + (py - my) * (bx === null ? 1 : i / k));
      mx = px; my = py;
    };
    const paint = (canvas, ghost, left) => {
      const c = render(), g = canvas.getContext('2d'), Z = canvas.width;
      g.save(); g.clearRect(0, 0, Z, Z);
      g.beginPath(); g.arc(Z / 2, Z / 2, Z / 2, 0, 7); g.clip();
      g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, Z, Z);
      // A faint hint of what is still to come.
      if (ghost?.complete && ghost.naturalWidth) { g.globalAlpha = .20 * left; g.drawImage(ghost, 0, 0, Z, Z); g.globalAlpha = 1; }
      if (bx !== null) {
        const q = Z / W, X = bx * q, Y = by * q, R = .036 * S * q, l = g.createRadialGradient(X - R * .35, Y - R * .4, R * .1, X, Y, R);
        l.addColorStop(0, '#ffffff'); l.addColorStop(.45, '#b9c4c6'); l.addColorStop(1, '#46545a');
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = R; g.fillStyle = l; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
      }
      g.restore();
    };
    const render = () => {
    // The table is lit from all round its rim, so what shows is height, not slope: floors are dark, banks and the
    // crests between rows are bright. Fitted to photos of three drawings on a real table, raking strength included.
    const s = blur(h, W, W / 600), near = blur(s, W, W * .006), crest = s.map((z, i) => z - near[i]);
    const rough = blur(crest.map(z => z * z), W, W * .0096), low = blur(h.map(z => Math.min(1.25, z)), W, W * .008);
    const c = document.createElement('canvas'); c.width = c.height = W;
    const g = c.getContext('2d'), im = g.createImageData(W, W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, v = .86 * Math.exp(.3 * (low[i] - 1.1) + .17 * crest[i] / Math.sqrt(rough[i] + .0009));
      const out = Math.hypot(x - W / 2, y - W / 2) > W / 2 - 1.5;
      im.data[i * 4] = out ? 18 : Math.min(255, v * 222); im.data[i * 4 + 1] = out ? 41 : Math.min(255, v * 205); im.data[i * 4 + 2] = out ? 45 : Math.min(255, v * 172); im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
    };
    return { feed, move, paint, render, h };
  }
  function sandPicture(p, W) {
    const sand = liveSand(W);
    for (const [x, y] of dens(p, .008).p) sand.move(x, y);
    return sand.render();
  }
  const rowsOf = p => p.map(([x, y]) => [(Math.atan2(y, x) + TAU) % TAU, Math.min(1, Math.hypot(x, y))]);
  const ahead = rows => rowsOf(lead(dens(rows.map(([a, r]) => [Math.cos(a) * r, Math.sin(a) * r]), .006).p, TRAIL));
  return { quick, ringed, onBadge, relief, row, ahead, loadFont, clean, path, sketch, sandPicture, liveSand, rowsOf, widestGap, sandCode: () => `const TRAIL=${TRAIL},BANK=${BANK},document={createElement:()=>new OffscreenCanvas(1,1)};${blur}\n${liveSand}` };
})();
