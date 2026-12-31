// Live drawing: the table follows a finger a few seconds behind.
// The table draws one picture at a time and cannot lift its ball, so a live drawing is one
// long line sent in short pieces. While one piece is drawn the next is uploaded to the other
// of two spare slots, and played the moment the first ends. Lifting the finger draws a
// line to wherever it lands next, back along grooves it already made where that hides it.
import { toPoints } from './route.js';

const rest = ms => new Promise(done => setTimeout(done, ms));
export const SLOTS = [60101, 60102];
const STEP = .012;          // spacing of points, in table radii
const LONGEST = 3.0;        // about 25 seconds of drawing per piece
const SMALLEST = .25;       // not worth an upload below this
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
    if (d.now?.carryOn !== false) await d.carryOn(false);
    this.on = true; this.closing = false; this.error = null;
    this.done = this.#run().catch(e => { this.error = e; }).finally(() => { this.on = false; this.tell('end', this.error); });
  }
  // Let the table finish what it has, then tidy up.
  async stop() { this.closing = true; await this.done; }
  #take(max, min) {
    const from = Math.max(0, this.used - 1);                    // each piece starts where the last one ended
    let len = 0, to = from + 1;
    while (to < this.pts.length && len < max) { len += Math.hypot(this.pts[to][0] - this.pts[to - 1][0], this.pts[to][1] - this.pts[to - 1][1]); to++; }
    if (to - from < 2 || len < min) return null;
    this.used = to;
    return this.pts.slice(from, to);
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
  async #run() {
    const d = this.deck;
    for (;;) {
      if (!d.online) throw new Error('The connection dropped.');
      const busy = this.#drawing(), s = d.now;
      if (busy && s.done < NEXT_AT) { await rest(250); continue; }
      const seg = this.#take(LONGEST, busy ? SMALLEST : .06) || (this.closing && !busy ? this.#take(LONGEST, 0) : null);
      if (!seg) {
        if (this.closing && !busy) break;
        await rest(200); continue;
      }
      const slot = SLOTS.find(x => x !== this.playing) ?? SLOTS[0];
      await this.#send(slot, seg);
      // Wait for the current piece to end (the table keeps drawing while the upload happens).
      if (!await d.until(() => !this.#drawing(), 90000)) throw new Error('The table stopped answering.');
      const ok = await d.draw(slot);
      if (ok === false || ok === null && !d.online) throw new Error('The table would not start the next piece.');
      this.playing = slot; this.pieces++; this.tell('piece', this.pieces);
    }
    // Finished: wait for the last piece, give the loop setting back, clear the spare slots.
    await d.until(() => !this.#drawing(), 120000);
    if (this.was !== false) await d.carryOn(true).catch(() => {});
    for (const slot of SLOTS) if (d.slots.includes(slot)) await d.erase(slot).catch(() => {});
  }
}
