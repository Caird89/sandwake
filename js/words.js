// The words the table understands. A message is a list of bytes: 0x7b, how long the
// whole message is, a topic, a verb, whatever the verb needs, and last the sum of
// everything before it. This file only builds and reads messages; it sends nothing.

export const TOPIC = { list: 0x10, colour: 0x11, clock: 0x12, store: 0x13, move: 0x14, page: 0x53, hello: 0x50 };
export const ANSWER = 0x80;                                   // set on a topic when it answers the other side

const lo = n => n & 255, hi = n => (n >> 8) & 255;
const pair = n => [lo(n), hi(n)];
const quad = n => [...pair(n), ...pair(n >>> 16)];
const text = s => [...new TextEncoder().encode(s), 0];
const bit = on => (on ? 1 : 0);
const within = (n, a, b) => Math.min(b, Math.max(a, Math.round(n)));

export function message(topic, ...body) {
  const bytes = [0x7b, body.length + 4, topic, ...body];
  bytes.push(lo(bytes.reduce((sum, b) => sum + b, 0)));
  return Uint8Array.from(bytes);
}
export const asHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');

// ---- speed. The motor takes 30 to 75; people get 0 to 100.
const SLOW = 30, FAST = 75;
const toMotor = pct => SLOW + Math.floor(within(pct, 0, 100) * (FAST - SLOW) / 100);
const fromMotor = raw => within((raw - SLOW) * 100 / (FAST - SLOW), 0, 100);

// ---- what the app can say
export const say = {
  here: () => message(TOPIC.hello, 2, 1),                             // "I am here": the table answers with everything it knows
  noted: () => message(TOPIC.hello | ANSWER),
  draw: id => message(TOPIC.move, 1, ...pair(id)),
  playPause: () => message(TOPIC.move, 3),
  skip: () => message(TOPIC.move, 4),
  speed: pct => message(TOPIC.move, 6, toMotor(pct)),
  lamp: pct => message(TOPIC.move, 7, within(pct, 0, 100)),           // now, and forgotten when the plug is pulled
  random: on => message(TOPIC.move, 10, bit(on)),
  carryOn: on => message(TOPIC.move, 11, bit(on)),                    // go on to another picture when one is done
  useColour: name => message(TOPIC.move, 13, ...text(name.slice(0, 4))),
  tryColour: ([r, g, b]) => message(TOPIC.move, 15, 1, r, g, b),      // lands in the list under the name "Temp"
  // The lamp as the table remembers it: fading through its colours, breathing, level.
  light: ({ fade = false, seconds = 0, breathe = false, level = 100 }) => message(TOPIC.colour, 4, bit(fade), ...pair(seconds), bit(breathe), within(level, 0, 100)),
  // A new list of colours: how many, the colours, and the end.
  colours: list => [
    message(TOPIC.colour, 1, list.length),
    message(TOPIC.colour, 3, 0, list.length, ...list.flatMap(c => [...text(c.token), ...rgbOf(c.color)])),
    message(TOPIC.colour, 2, list.length),
  ],
  saveList: (name, ids, known) => message(TOPIC.list, known ? 3 : 1, ...text(name), ids.length, ...ids.flatMap(pair)),
  dropList: name => message(TOPIC.list, 2, ...text(name)),
  playList: name => message(TOPIC.list, 8, ...text(name)),
  // Monday is day 1 and January is month 0.
  time: (d = new Date()) => message(TOPIC.clock, 2, d.getFullYear() % 100, d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getDay() || 7),
  // Seven days from Sunday back to Monday, in minutes after midnight. The first day is the highest of seven bits.
  hours: days => message(TOPIC.clock, 1, days.reduce((m, d) => m * 2 + bit(d.on), 0), ...days.flatMap(d => [d.start, d.end].flatMap(t => [Math.floor(t / 60), t % 60]))),
  storeOpen: (id, pages) => message(TOPIC.store, 1, ...pair(id), ...quad(pages)),
  storePage: (no, points) => message(TOPIC.page, 1, points.length, ...pair(no), ...points.flatMap(([a, r]) => [...pair(a), ...pair(r)])),
  storeClose: (id, pages) => message(TOPIC.store, 2, ...pair(id), ...quad(pages)),
  erase: id => message(TOPIC.store, 3, 1, ...pair(id)),
};

export const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const hexOf = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

// ---- what must never be said: restart the controller, the power flag, new firmware.
// Checked on every message at the moment it is sent, whoever built it.
export function never(bytes) {
  const topic = bytes[2] & ~ANSWER, verb = bytes[3];
  if (topic === 0x15) return 'a firmware command';
  if (topic === TOPIC.move && verb === 12) return 'a restart of the controller';
  if (topic === TOPIC.move && verb === 16) return 'the power flag';
  return '';
}

// ---- playlists live as files on the table's card, so names are kept plain.
export const LIST_ROOM = 20, NAME_ROOM = 18;
export const plainName = (s, spare = 'my_list') => (s ?? '').trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join('_').slice(0, NAME_ROOM).replace(/_$/, '') || spare;

// ---- listening. Bytes arrive in lumps; whole messages come out.
export class Ear {
  #held = [];
  hear(bytes) {
    const out = [], h = this.#held;
    h.push(...bytes);
    for (;;) {
      const at = h.indexOf(0x7b);
      if (at < 0) { h.length = 0; return out; }
      if (at) h.splice(0, at);
      if (h.length < 2) return out;
      const size = h[1];
      if (size < 4) { h.shift(); continue; }
      if (h.length < size) return out;
      const sum = h.slice(0, size - 1).reduce((a, b) => a + b, 0) & 255;
      if (sum !== h[size - 1]) { h.shift(); continue; }                // not a message after all: look for the next start
      out.push(Uint8Array.from(h.splice(0, size)));
    }
  }
}

// A finger moving along the bytes. Running off the end sets `short`.
class Finger {
  constructor(b) { this.b = b; this.i = 0; this.short = false; }
  one() { if (this.i >= this.b.length) { this.short = true; return 0; } return this.b[this.i++]; }
  two() { return this.one() + this.one() * 256; }
  yes() { return this.one() !== 0; }
  word() { let s = ''; for (let c; (c = this.one());) s += String.fromCharCode(c); return s; }
  rgb() { return { r: this.one(), g: this.one(), b: this.one() }; }
  many(read, n = this.one()) { const out = []; while (out.length < n && !this.short) out.push(read()); return out; }
}
const STORE_NEWS = [, 'missing', 'opened', 'stored', 'erased', 'refused', 'full'];
export const FAULTS = {
  1: 'its file queue is full', 2: 'it could not set the position', 3: 'a pattern did not download', 4: 'its memory card is full',
  5: 'a file was already open', 6: 'too much of a pattern got lost', 8: 'the motor driver has a problem', 9: 'the memory card did not start',
  10: 'a pattern file could not be opened', 11: 'a pattern file could not be read', 12: 'a pattern file could not be closed',
  13: 'a pattern file could not be removed', 14: 'it lost its place in a file', 15: 'it could not reset the position',
  16: 'the ball could not find its starting point', 17: 'a new pattern file could not be made', 19: 'its receive queue had a problem',
};

// Turn one message into { is, ... }. Anything not recognised is { is: 'other' }.
export function read(bytes) {
  const topic = bytes[2] & ~ANSWER, answer = bytes[2] >= ANSWER, bare = bytes.length === 4;
  const f = new Finger(bytes.subarray(4, bytes.length - 1)), verb = bare ? 0 : bytes[3];
  const got = what => (f.short ? { is: 'other', topic, answer } : { ...what, topic, answer });
  switch (topic * 256 + verb) {
    case 0x5000: return got({ is: 'noted' });
    case 0x5001: return got({ is: 'anyone there' });
    case 0x4f01: return got({ is: 'told all' });
    case 0x3201: {
      const mask = f.one(), at = () => f.one() * 60 + f.one();
      return got({ is: 'hours', days: f.many(() => ({ start: at(), end: at() }), 7).map((d, i) => ({ on: (mask & (64 >> i)) > 0, ...d })) });
    }
    case 0x3202: return got({ is: 'what time' });
    case 0x3001: return got({ is: 'lists start' });
    case 0x3003: f.one(); return got({ is: 'lists', lists: f.many(() => ({ name: f.word(), ids: f.many(() => f.two()) })) });
    case 0x3101: return got({ is: 'colours start' });
    case 0x3103: { const page = f.one(); return got({ is: 'colours', page, colours: f.many(() => { const token = f.word(), { r, g, b } = f.rgb(); return { token, color: hexOf([r, g, b]) }; }) }); }
    case 0x3104: return got({ is: 'light', light: { fade: f.yes(), seconds: f.two(), breathe: f.yes(), level: Math.min(100, f.one()) } });
    case 0x3301: return got({ is: 'patterns start' });
    case 0x3302: return got({ is: 'patterns end' });
    case 0x3303: f.one(); return got({ is: 'patterns', ids: f.many(() => f.two()) });
    case 0x3401: return got({ is: 'store', news: 'missing', pages: f.many(() => f.two()) });
    case 0x3402: case 0x3403: case 0x3404: case 0x3405: case 0x3406: return got({ is: 'store', news: STORE_NEWS[verb], id: f.two() });
    case 0x3501: {
      const now = { lamp: f.one(), ink: f.word(), rgb: f.rgb(), motor: f.one(), list: f.word(), id: f.two(), done: f.two(), motion: f.one() };
      if (f.short) return got({});
      // Older tables may stop early, so the rest is taken as it comes.
      Object.assign(now, { random: f.yes(), carryOn: f.yes(), sleeping: f.yes(), breathe: f.yes(), fade: f.yes(), fadeSeconds: f.two(), firmware: f.word() });
      f.yes(); f.one(); now.driver = f.word(); f.yes(); f.one(); now.power = f.i < f.b.length ? f.yes() : null;
      now.speed = fromMotor(now.motor);
      return { is: 'state', now, topic, answer };
    }
    case 0x3701: case 0x3702: case 0x3703: {
      const codes = f.many(() => f.two());
      return got({ is: 'fault', serious: verb === 1, codes, text: codes.map(c => FAULTS[c] || `code ${c}`).join(', and ') });
    }
    default: return got({ is: 'other' });
  }
}

// Everything the table volunteers wants a short "noted"; a few things want more, some nothing.
export function reply(m) {
  if (m.is === 'noted') return null;
  if (m.answer) return say.noted();
  if (m.is === 'anyone there') return say.here();
  if (m.is === 'what time') return say.time();
  if (m.is === 'other' && (m.topic < 0x30 || m.topic > 0x38)) return null;
  return say.noted();
}
