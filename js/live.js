// Live drawing: the table follows a finger, some seconds behind.
// The table draws one picture at a time and cannot lift its ball, so a live drawing is one
// long line sent in short pieces. While one piece is drawn the next is uploaded to the other
// of two spare slots, and played the moment the first ends. Lifting the finger draws a
// line to wherever it lands next, back along grooves it already made where that hides it.
import { toPoints } from './route.js';
import { say } from './words.js';

const rest = ms => new Promise(done => setTimeout(done, ms));
export const SLOTS = [60101, 60102];
const STEP = .012;          // spacing of points, in table radii
const LONGEST = 3.0;        // about 25 seconds of drawing per piece
const FIRST = 1.0;          // enough to keep it busy, about 8 seconds, while the next piece goes over
const SMALLEST = .6;        // a piece has to last longer than sending the next one takes
const FEWEST = 80;          // the table reads some 40 points ahead: fewer than this and it ends before it begins
const PATIENCE = 2500;      // with no new line for this long, draw what there is
const FARBACK = 3;          // how far it may go back along its own line, about 25 seconds
const NEXT_AT = 6500;       // upload the next piece once this much (of 10000) of the current one is drawn

export class LiveDraw {
  constructor(deck, lay, tell = () => {}) {
    this.deck = deck; this.lay = lay; this.tell = tell;
    this.pts = []; this.used = 0; this.on = false; this.closing = false;
    this.playing = null; this.pieces = 0; this.error = null;
  }
  get waiting() { return this.pts.length - this.used; }
  // Points arrive in table units, each within the rim.
  add([x, y]) {
    if (!this.on || this.closing) return;
    const last = this.pts.at(-1);
    if (last) {
      const d = Math.hypot(x - last[0], y - last[1]);
      if (d < STEP * .5) return;
      const n = Math.max(1, Math.round(d / STEP));
      for (let k = 1; k <= n; k++) this.pts.push([last[0] + (x - last[0]) * k / n, last[1] + (y - last[1]) * k / n]);
    } else this.pts.push([x, y]);
    this.last = Date.now();
  }
  // The finger came down somewhere new. Going back along what is drawn leaves no new mark, so
  // go back as far as pays off, then straight across from the nearest place.
  lift([x, y]) {
    if (!this.on || this.closing) return;
    const p = this.pts, z = p.length - 1;
    if (z > 0) {
      let back = 0, best = z, least = Math.hypot(x - p[z][0], y - p[z][1]);
      for (let i = z - 1; i >= 0; i--) {
        back += Math.hypot(p[i][0] - p[i + 1][0], p[i][1] - p[i + 1][1]);
        if (back > FARBACK) break;
        const cost = Math.hypot(x - p[i][0], y - p[i][1]) + back * .15;
        if (cost < least) { least = cost; best = i; }
      }
      for (let i = z - 1; i >= best; i--) p.push(p[i]);
    }
    this.add([x, y]);
  }
  async start() {
    const d = this.deck;
    if (!d.online || !d.ready) throw new Error('Connect to the table first.');
    this.was = d.now?.carryOn;
    // Otherwise the table starts some other picture the moment a piece ends.
    this.starting = true;                    // so nothing takes this for a leftover from last time
    try { if (d.now?.carryOn !== false) await d.carryOn(false); } finally { this.starting = false; }
    this.on = true; this.closing = false; this.error = null;
    this.done = this.#run().catch(e => { this.error = e; }).then(() => this.#tidy()).finally(() => { this.on = false; this.tell('end', this.error); });
  }
  // Let the table finish what it has, then tidy up.
  async stop() { this.closing = true; await this.done; }
  #take(max, min) {
    const from = Math.max(0, this.used - 1);                    // each piece starts where the last one ended
    let len = 0, to = from + 1;
    while (to < this.pts.length && len < max) { len += Math.hypot(this.pts[to][0] - this.pts[to - 1][0], this.pts[to][1] - this.pts[to - 1][1]); to++; }
    if (to - from < 2 || len < min) return null;
    this.used = to;
    const piece = this.pts.slice(from, to);
    // Too short for the table: go over the same line again, there and back, until there is enough.
    for (let back = true, one = piece.slice(); piece.length < FEWEST; back = !back) piece.push(...(back ? one.slice(0, -1).reverse() : one.slice(1)));
    if (piece.at(-1) !== this.pts[to - 1]) piece.push(...this.pts.slice(from + 1, to));
    return piece;
  }
  #drawing() { const s = this.deck.now; return this.playing && s?.motion === 1 && s.id === this.playing; }
  async #send(slot, seg) {
    const points = toPoints(seg.map(([x, y]) => [Math.atan2(y, x), Math.min(1, Math.hypot(x, y))]), { ...this.lay(), most: 0 });
    try { await this.deck.store(slot, points); }
    catch (e) {
      // A leftover from earlier is cleared out of the way, then one more go.
      if (!this.deck.slots.includes(slot) || this.#drawing() && this.playing === slot) throw e;
      await this.deck.erase(slot); await rest(300);
      await this.deck.store(slot, points);
    }
  }
  // Ask until it says it is on it. Just after an upload, or a pause, it can let a request go by.
  async #play(slot) {
    const d = this.deck;
    for (let go = 0; go < 8; go++) {
      const n = d.seen.state;
      await d.ask(say.draw(slot), `draw ${slot}`);
      if (await d.until(() => (d.seen.state > n && d.now.id === slot) || !d.online, go || this.playing ? 2500 : 1300)) return d.online;
    }
    return false;
  }
  async #run() {
    const d = this.deck;
    for (;;) {
      if (!d.online) throw new Error('The connection dropped.');
      const busy = this.#drawing(), s = d.now;
      if (busy && s.done < NEXT_AT) { await rest(100); continue; }
      const idle = this.closing || Date.now() - (this.last || 0) > PATIENCE;
      const seg = this.#take(LONGEST, idle ? .01 : this.playing ? SMALLEST : FIRST);
      if (!seg) {
        if (this.closing && !busy) break;
        await rest(100); continue;
      }
      const slot = SLOTS.find(x => x !== this.playing) ?? SLOTS[0], lists = d.seen.slotsAll;
      await this.#send(slot, seg);
      await d.until(() => d.seen.slotsAll > lists, 1500);       // it tells its whole list first, and does not listen meanwhile
      if (!await d.until(() => !this.#drawing(), 90000)) throw new Error('The table stopped answering.');
      if (!await this.#play(slot)) throw new Error(d.online ? 'The table would not start the next piece.' : 'The connection dropped.');
      this.playing = slot; this.pieces++; this.tell('piece', this.pieces);
    }
    // Finished: wait for the last piece, give the loop setting back, clear the spare slots.
    await d.until(() => !this.#drawing(), 120000);
  }
  async #tidy() {
    const d = this.deck;
    if (!d.online) return;
    if (this.was !== false) await d.carryOn(true).catch(() => {});
    for (const slot of SLOTS) if (d.slots.includes(slot) && d.now?.id !== slot) await d.erase(slot).catch(() => {});
  }
}
