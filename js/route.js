// From a drawing to the points the table follows, and back again.
// A drawing here is a list of [angle in radians, distance 0..1]. The table counts a turn
// as 60000 and the radius as 50000, wants the angle inside one turn, and takes the
// short way round only for steps under 45 degrees, so longer moves are cut up.
// Points kept on the phone are [thousandths of a degree, hundred-thousandths of the radius].

const TURN = 360000, RIM = 100000, LONGEST = 28000, ALONG_RIM = 3000;
const keep01 = v => (v > 1 ? 1 : v > 0 ? v : 0);
const PER_PAGE = 40;

// Files: two numbers a line, # for remarks. Older ones are in degrees or thousandths.
export function readTrack(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const nums = line.split('#')[0].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
    if (nums?.length >= 2) rows.push([+nums[0], +nums[1]]);
  }
  if (!rows.length) return { rows, ready: false };
  const far = rows.reduce((m, r) => Math.max(m, r[1]), 0), wide = rows.reduce((m, r) => Math.max(m, Math.abs(r[0])), 0);
  if (far > 1.5 && wide > 400 && !text.includes('.')) return { rows, ready: true };           // whole numbers: already the table's own points
  // A long drawing in radians can pass any number of turns, so the size of a step tells the unit, not the total.
  let step = 0;
  for (let i = 1; i < rows.length; i++) step += Math.abs(rows[i][0] - rows[i - 1][0]);
  step /= Math.max(1, rows.length - 1);
  const scale = wide <= 20 || step < 1.6 ? 1 : wide > 100000 ? Math.PI / 180000 : Math.PI / 180;
  return { rows: rows.map(([a, r]) => [a * scale, far > 1.5 ? r / far : r]), ready: false };
}

// Fewer points, spread evenly along the line, corners kept as far as they can be.
export function thin(rows, most) {
  if (!(most > 1) || rows.length <= most) return rows;
  const run = new Float64Array(rows.length);
  for (let i = 1; i < rows.length; i++) {
    const [a, r] = rows[i], [b, q] = rows[i - 1];
    run[i] = run[i - 1] + Math.sqrt(Math.max(0, r * r + q * q - 2 * r * q * Math.cos(a - b)));
  }
  const gap = run.at(-1) / (most - 1), out = [];
  if (!gap) return rows.slice(0, most);
  for (let k = 0, i = 0; k < most; k++) {
    const want = k * gap;
    while (i < rows.length - 2 && run[i + 1] < want) i++;
    const f = run[i + 1] > run[i] ? keep01((want - run[i]) / (run[i + 1] - run[i])) : 0;
    out.push(rows[i].map((v, j) => v + (rows[i + 1][j] - v) * f));
  }
  return out;
}

// `turn` is how far round this table's zero sits, `mirror` whether it draws the other way about.
export function toPoints(rows, { turn = 0, mirror = false, most = 0 } = {}) {
  const points = [], put = (a, r) => points.push([((Math.round(a) % TURN) + TURN) % TURN, r]);
  let lastA = 0, lastR = 0, lastRaw = null;
  for (const [t, rho] of thin(rows, most)) {
    const raw = t * 180000 / Math.PI, r = Math.round(keep01(rho) * RIM);
    let a;
    if (lastRaw === null) a = raw;
    else {
      // Go the way the drawing goes, unless it jumps more than half a turn: files that count from 0 again do that.
      let move = raw - lastRaw;
      if (Math.abs(move) > TURN / 2) move -= Math.round(move / TURN) * TURN;
      a = lastA + move;
      const parts = Math.ceil(Math.abs(move) / (Math.min(r, lastR) > RIM * .995 ? ALONG_RIM : LONGEST));
      for (let k = 1; k < parts; k++) put(place(lastA + move * k / parts), Math.round(lastR + (r - lastR) * k / parts));
    }
    put(place(a), r);
    lastA = a; lastR = r; lastRaw = raw;
  }
  function place(a) { const there = a + turn * 1000; return mirror ? -there : there; }
  return points;
}

// The two numbers that travel for each point.
export const pages = points => {
  const out = [];
  points.forEach(([a, r], i) => {
    if (i % PER_PAGE === 0) out.push([]);
    out.at(-1).push([Math.floor((((a % TURN) + TURN) % TURN) / 6), Math.floor(Math.min(RIM, Math.max(0, r)) / 2)]);
  });
  return out;
};

export const pack = points => Int32Array.from(points.flat());
export const unpack = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);

// The same points for another turn or mirror. Exact: nothing is thinned or added.
export function relay(points, was, now) {
  return points.map(([a, r]) => {
    const plain = (was.mirror ? -a : a) - was.turn * 1000, there = plain + now.turn * 1000;
    return [((Math.round(now.mirror ? -there : there) % TURN) + TURN) % TURN, r];
  });
}

// Where each point lies as the sand shows it, with the turn and mirror taken out again when given.
export function toXY(points, { turn = 0, mirror = false } = {}) {
  const xy = new Float32Array(points.length * 2);
  points.forEach(([a, r], i) => {
    const t = ((mirror ? -a : a) - turn * 1000) * Math.PI / 180000;
    xy[2 * i] = Math.cos(t) * r / RIM; xy[2 * i + 1] = Math.sin(t) * r / RIM;
  });
  return xy;
}
