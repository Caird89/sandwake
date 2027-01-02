// The sand table at the other end of a Bluetooth link: connecting, listening, telling,
// and storing patterns. What it is doing right now is in `now`.
import { say, read, reply, never, asHex, Ear, hexOf, LIST_ROOM, TOPIC, ANSWER } from './words.js';
import { pages } from './route.js';
import { viaHelper } from './helper.js';

// Behind another tab a browser lets a page's timers go off once a second at most, and an upload of hundreds of short
// waits took three times as long. A worker's timers are left alone.
let clock = null, waits = 0; const due = new Map();
const rest = ms => new Promise(done => {
  if (globalThis.document?.hidden) try {
    if (!clock) { clock = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }))); clock.onmessage = e => { due.get(e.data)?.(); due.delete(e.data); }; }
    due.set(++waits, done); clock.postMessage([waits, ms]); return;
  } catch { /* an ordinary timer, then */ }
  setTimeout(done, ms);
});
const short = id => `0000${id}-0000-1000-8000-00805f9b34fb`;
const TALK = 'ffe9', HEAR = 'ffe4', HOMES = ['ffe0', 'ffe5', 'fff0', 'ffb0', 'ff00', 'ffe1', 'ffe4', 'ffe9'];
const LAST = 'sandwake-table', PAGE_WAY = 'sandwake-page-way';

export class Deck extends EventTarget {
  online = false; ready = false;              // linked; and has told everything it knows
  now = null; light = null;                   // what it is doing; how its lamp is set to behave
  slots = []; lists = []; inks = null; hours = null;
  seen = { state: 0, slots: 0, slotsAll: 0, hours: 0, lists: 0, inks: 0 };   // counts, to tell fresh news from old
  log = []; heard = 0; told = 0; ports = [];
  chosenOff = false;                          // disconnected by hand, so do not come back by itself
  inkWay = null; keptInks = null;
  #gadget = null; #mouth = null; #ears = null; #ear = new Ear(); #queue = Promise.resolve(); #hooks = new Set(); #fault = null; #askAgain = false;

  get names() { return this.lists.map(l => l.name); }
  get label() { return this.#gadget?.name || 'your table'; }
  static helper = false;                      // true: through the helper program on this computer
  static get possible() { return Deck.helper || Boolean(globalThis.navigator?.bluetooth); }

  tell(what, detail = {}) { this.dispatchEvent(new CustomEvent(what, { detail })); }
  note(kind, text) {
    const last = this.log.at(-1);
    if (last?.kind === kind && last.text === text) { last.times++; last.at = Date.now(); }
    else { this.log.push({ at: Date.now(), kind, text, times: 1 }); if (this.log.length > 1500) this.log.splice(0, 500); }
    this.tell('log');
  }

  // Wait until `test` gives something true, looking again at each message that comes in.
  until(test, ms) {
    return new Promise(done => {
      const look = () => { let v; try { v = test(); } catch {} if (v) end(v); };
      const end = v => { clearTimeout(t1); clearInterval(t2); this.#hooks.delete(look); done(v); };
      const t1 = setTimeout(() => end(false), ms), t2 = setInterval(look, 250);
      this.#hooks.add(look); look();
    });
  }
  // The radio does one thing at a time; everything lines up here.
  #turn(job) { const mine = this.#queue.then(job); this.#queue = mine.catch(() => {}); return mine; }

  // ---- linking
  async known() {
    if (Deck.helper) return true;
    if (this.#askAgain) return null;
    if (this.#gadget && this.#gadget.id !== 'helper') return this.#gadget;
    try {
      const id = localStorage.getItem(LAST), all = id ? await navigator.bluetooth.getDevices?.() : null;
      return all?.find(g => g.id === id) || null;
    } catch { return null; }
  }
  async #dial(gadget, wasKnown) {
    const once = () => this.#turn(async () => {
      let late; const limit = new Promise((_, no) => { late = setTimeout(() => { gadget.gatt.disconnect(); no(new Error('The table did not answer.')); }, 8000); });
      try { return await Promise.race([gadget.gatt.connect(), limit]); } finally { clearTimeout(late); }
    });
    try { return await once(); } catch (why) {
      if (!wasKnown || !gadget.watchAdvertisements) throw why;
      // After a restart the phone may want to hear the table before it will link to it.
      const quit = new AbortController();
      const near = new Promise(done => { gadget.addEventListener('advertisementreceived', () => done(true), { once: true }); setTimeout(done, 6000); });
      try { await gadget.watchAdvertisements({ signal: quit.signal }); if (!await near) throw why; } finally { quit.abort(); }
      return once();
    }
  }
  async link({ quiet = false } = {}) {
    if (!Deck.possible) throw new Error('This browser cannot use Bluetooth.');
    const helped = Deck.helper;
    let gadget = helped ? viaHelper(!quiet) : await this.known();      // asked for by hand, it takes the table from another page
    const wasKnown = Boolean(gadget);
    gadget ??= await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: HOMES.map(short) });
    this.#gadget = gadget;
    gadget.ongattserverdisconnected = () => this.#lost();
    this.tell('link', { step: 'dialling' });
    let server;
    try { server = helped ? await this.#turn(() => gadget.gatt.connect()) : await this.#dial(gadget, wasKnown); } catch (why) {
      if (quiet || !wasKnown || helped) throw why;
      this.#askAgain = true; this.#gadget = null;                  // next time, let the person pick it again
      throw new Error('Could not reach the table. Tap Connect to pick it again.');
    }
    await this.#findPorts(server);
    const before = this.heard;
    this.#ear = new Ear();
    this.#ears.oncharacteristicvaluechanged = e => { const v = e.target.value; for (const m of this.#ear.hear(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))) this.#take(m); };
    await this.#turn(() => this.#ears.startNotifications());
    this.online = true; this.chosenOff = false; this.#askAgain = false;
    if (!helped) try { localStorage.setItem(LAST, gadget.id); } catch {}
    // It calls out by itself and is answered as it is heard. Only a silent one is spoken to first.
    if (!await this.until(() => this.heard > before || !this.online, 2600)) await this.send(say.here(), 'hello');
    if (!await this.until(() => this.ready || !this.online, 12000)) { await this.send(say.here(), 'hello again'); await this.until(() => this.ready || !this.online, 6000); }
    if (!this.online) throw new Error('The table dropped the connection.');
    this.ready = true;                                              // it has had its chance to say so
    this.tell('link', { step: 'ready' });
  }
  async #findPorts(server) {
    const homes = [];
    for (const id of HOMES) { try { homes.push(await this.#turn(() => server.getPrimaryService(short(id)))); } catch { /* not this one */ } }
    const all = [];
    for (const home of homes) { try { all.push(...await this.#turn(() => home.getCharacteristics())); } catch { /* closed to us */ } }
    const is = (c, id) => c.uuid.slice(4, 8) === id, can = c => c.properties;
    this.ports = all.map(c => `${c.uuid.slice(4, 8)} ${['write', 'writeWithoutResponse', 'notify', 'indicate'].filter(k => can(c)[k]).join('+')}`);
    this.#ears = all.find(c => is(c, HEAR)) || all.find(c => can(c).notify || can(c).indicate);
    this.#mouth = all.find(c => is(c, TALK)) || all.find(c => can(c).write || can(c).writeWithoutResponse);
    if (!this.#ears || !this.#mouth) { server.disconnect(); throw new Error(`That does not look like a sand table. It offers: ${this.ports.join(', ') || 'nothing'}`); }
  }
  unlink() { this.chosenOff = true; this.#gadget?.gatt.disconnect(); this.#lost(); }
  #lost() {
    if (!this.online) return;
    this.online = this.ready = false; this.#ears = this.#mouth = null;
    this.note('LINK', 'lost'); this.tell('link', { step: 'gone' });
    for (const look of [...this.#hooks]) look();
  }

  // ---- talking
  // `sure` asks the radio for a receipt; `cut` sends it in pieces of that many bytes.
  async send(bytes, why = '', { sure = false, cut = 0 } = {}) {
    const bad = never(bytes);
    if (bad) { this.note('STOPPED', `${bad} was about to be sent`); throw new Error(`This app never sends ${bad}.`); }
    if (this.sending !== null && !await this.#afterStoring(bytes)) return;
    // All the pieces go in one turn, so nothing can land in the middle of a message.
    await this.#turn(async () => {
      for (let i = 0, by = cut || bytes.length; i < bytes.length; i += by) {
        const m = this.#mouth, piece = bytes.slice(i, i + by);
        if (!m) throw new Error('The table is not connected.');
        if (i) await rest(4);
        await (!sure && m.properties.writeWithoutResponse ? m.writeValueWithoutResponse(piece) : m.writeValueWithResponse(piece));
      }
    });
    this.told++;
    if (why) this.note('SAID', `${why}  ${asHex(bytes)}`);
  }
  // While a pattern is being stored the table gets that and nothing else, except pause. Of light, speed
  // and the colour picked only the last matters, so that one is kept and sent after. The rest wait their turn.
  sending = null;
  #held = new Map();
  #told = null;                               // after storing it tells its whole list, and does not listen until that is done
  async #afterStoring(bytes) {
    const topic = bytes[2], what = bytes[3];
    if (topic & ANSWER || topic === TOPIC.hello || topic === TOPIC.store || topic === TOPIC.page || topic === TOPIC.move && what === 3) return true;
    if (topic === TOPIC.move && [6, 7, 13].includes(what)) { this.#held.delete(what); this.#held.set(what, bytes); return false; }
    await this.until(() => this.sending === null || !this.online, 900000); await this.#told;
    if (!this.online) throw new Error('The table is not connected.');
    return true;
  }
  #doneStoring() {
    this.sending = null;
    const n = this.seen.slotsAll; this.#told = this.until(() => this.seen.slotsAll > n || !this.online, 1500).then(() => rest(200));
    const late = [...this.#held.values()]; this.#held.clear();
    for (const look of [...this.#hooks]) look();
    (async () => { await this.#told; for (const m of late) if (this.online) await this.ask(m, 'kept until the upload was done').catch(() => {}); })();
  }
  // Something a person asked for: a stumble on the radio is worth another go.
  async ask(bytes, why, goes = 3) {
    for (let left = goes; ;) try { return await this.send(bytes, why); } catch (e) { if (--left < 1 || !this.online) throw e; await rest(90); }
  }

  // ---- listening
  #take(bytes) {
    const m = read(bytes);
    this.heard++;
    if (m.is !== 'noted') this.note('HEARD', `${m.is}${m.news ? ` ${m.news} ${m.id ?? m.pages.join()}` : ''}  ${asHex(bytes)}`);
    const back = reply(m);
    if (back) this.send(back).catch(() => {});
    this.#learn(m);
    for (const look of [...this.#hooks]) look();
  }
  news = [];                                   // what it said about storing patterns, newest last
  #learn(m) {
    switch (m.is) {
      case 'told all': this.ready = true; break;
      case 'state': this.now = m.now; this.seen.state++; this.tell('now', m.now); break;
      case 'patterns start': this.slots = []; break;
      case 'patterns': this.slots = [...new Set([...this.slots, ...m.ids])].sort((a, b) => a - b); this.seen.slots++; this.tell('slots'); break;
      case 'patterns end': this.seen.slotsAll++; this.tell('slots'); break;
      case 'lists start': this.lists = []; this.seen.lists++; this.tell('lists'); break;
      case 'lists': for (const l of m.lists) { const i = this.lists.findIndex(x => x.name === l.name); if (i < 0) this.lists.push(l); else this.lists[i] = l; } this.seen.lists++; this.tell('lists'); break;
      case 'colours start': this.inks = []; break;
      case 'colours': this.inks = m.page > 1 ? [...(this.inks || []), ...m.colours] : m.colours; this.seen.inks++; this.tell('inks'); break;
      case 'light': this.light = m.light; this.tell('light', m.light); break;
      case 'hours': this.hours = m.days; this.seen.hours++; this.tell('hours'); break;
      case 'store': this.news.push({ ...m, no: this.newsNo = (this.newsNo || 0) + 1 }); if (this.news.length > 99) this.news.shift(); break;
      case 'fault': {
        // A lasting fault is repeated every second. Once is enough.
        const same = this.#fault && this.#fault.text === m.text && Date.now() - this.#fault.at < 30000;
        this.#fault = { text: m.text, at: Date.now() };
        if (!same) this.tell('fault', m);
      }
    }
  }
  #newsSince(no, ms, want) { return this.until(() => this.news.find(n => n.no > no && want(n)) || (!this.online && { news: 'gone' }), ms); }

  // ---- asking again. Saying "here" makes it tell everything from the start.
  async tellAll(why) {
    this.ready = false;
    setTimeout(() => { if (this.online) this.ready = true; }, 7000);   // it does not always say when it is done
    await this.ask(say.here(), why, 1);
  }
  async look(ms = 2000) {
    const n = this.seen.state;
    for (let i = 0; i < 3 && this.seen.state === n; i++) { await this.send(say.noted()).catch(() => {}); await this.until(() => this.seen.state > n, 200); }
    await this.until(() => this.seen.state > n, ms);
    return this.now;
  }
  async readSlots({ again = false } = {}) {
    if (this.slots.length && !again) return;
    const n = this.seen.slotsAll;                // the list comes in parts: wait for the last
    await this.tellAll('read the patterns');
    return Boolean(await this.until(() => this.seen.slotsAll > n, 6000));
  }
  async readLists() { const n = this.seen.lists; await this.tellAll('read the playlists'); await this.until(() => this.seen.lists > n + 1, 5000); }

  // ---- everyday things
  async playPause() { await this.ask(say.playPause(), 'play or pause'); }
  async skip() { await this.ask(say.skip(), 'next'); }
  async speed(pct) { await this.ask(say.speed(pct), `speed ${pct}`, 1); }
  // True once it says it is drawing, false if it says otherwise, null if it says nothing.
  async draw(id) {
    if (this.sending === id) throw new Error('That one is being sent right now. Try again when it is done.');
    if (this.now?.id && this.now.motion !== 1) { await this.playPause(); await rest(600); }      // paused half way, it lets the next request go by
    const first = this.seen.state;
    for (const wait of [3000, 6000, 20000]) {      // just after an upload it does not listen, so ask again soon
      const n = this.seen.state;
      await this.ask(say.draw(id), `draw ${id}`);
      if (await this.until(() => (this.seen.state > n && this.now.id === id) || !this.online, wait)) return this.online;
    }
    return this.seen.state === first ? null : false;
  }
  async drive({ random, carryOn }) {
    if (random !== undefined && this.now?.random !== random) { await this.ask(say.random(random), `random ${random}`); await rest(250); }
    if (carryOn !== undefined && this.now?.carryOn !== carryOn) { await this.ask(say.carryOn(carryOn), `carry on ${carryOn}`); await rest(250); }
    await this.look(1200);
  }

  async carryOn(on) { await this.ask(say.carryOn(on), `carry on ${on}`, 1); await this.look(1000); }

  // ---- lamp
  // The saved level and the level now are two things. The first is the one it reports.
  async lamp(pct) {
    const { fade = false, seconds = 0, breathe = false } = this.light || {};
    if (pct > 0) { await this.ask(say.light({ fade, seconds, breathe, level: pct }), `save the light at ${pct}`, 1); await rest(200); }      // saved at 0 it would start up dark
    await this.ask(say.lamp(pct), `light ${pct}`, 1);
    await this.look(1200);
  }
  async holdStill() {
    const level = this.now?.lamp || 100;
    await this.ask(say.light({ level }), 'one steady colour', 1); await rest(200);
    await this.ask(say.lamp(level), `light ${level}`, 1); await rest(200);
  }
  async useInk(token) { await this.ask(say.useColour(token), `colour ${token}`, 1); }

  // ---- colours. The table shows only colours on its own list, picked by name, so a new
  // one is written over the last on the list and then picked. The list comes once, in the
  // burst after linking, and can get lost: ask again, then use the last one this phone saw.
  async colourList() {
    // One entry per name: the table only ever finds the first, so a repeat is dead weight.
    const copy = l => { const seen = new Set(); return (l || []).filter(c => !seen.has(c.token) && seen.add(c.token)).slice(0, 16).map(c => ({ ...c })); };
    if (!this.inks?.length && this.online) {
      this.note('COLOUR', 'no colour list yet, asking again');
      try { await this.tellAll('read the colours'); if (await this.until(() => this.inks?.length, 6000)) { await rest(400); await this.until(() => this.ready, 6000); } } catch (e) { this.note('COLOUR', e.message); }
    }
    return copy(this.inks?.length ? this.inks : this.keptInks);
  }
  // The table's own five, as it first sent them. Used to rebuild a damaged list.
  static STOCK = [['writ', '#ffffff'], ['red', '#ff0000'], ['gree', '#00ff00'], ['blue', '#0000ff'], ['oran', '#f4faff']];
  async mendColours() {
    const good = await this.colourList();
    if (good.length && good.length < (this.inks || []).length) { this.note('COLOUR', `list had repeats: ${this.inks.length} down to ${good.length}`); await this.writeInks(good); await rest(700); }
  }
  // One list at a time, and never half of one: two at once, or the end of one after a dropped link, damages it.
  #inkTurn = Promise.resolve();
  writeInks(list, gap = 400) {
    const go = async () => { const m0 = this.#mouth; for (const m of say.colours(list)) { if (this.#mouth !== m0) throw new Error('The connection dropped. Try that again.'); await this.ask(m, 'write the colour list', 1); await rest(gap); } };
    const mine = this.#inkTurn.then(go); this.#inkTurn = mine.catch(() => {});
    return mine;
  }
  // The table answers with its new list, so success is read back, not assumed.
  async newInks(rgbs) {
    const list = rgbs.map((c, i) => ({ token: `c${i}`, color: hexOf(c) }));
    await this.writeInks(list, 200);
    return Boolean(await this.until(() => (this.inks || []).map(c => c.color).join() === list.map(c => c.color).join(), 4000));
  }
  // Does the table itself say it is showing this colour?
  async shows(rgb, seconds = 3) {
    const near = () => { const c = this.now?.rgb; return Boolean(c) && Math.max(Math.abs(c.r - rgb[0]), Math.abs(c.g - rgb[1]), Math.abs(c.b - rgb[2])) <= 14; };
    for (const until = Date.now() + seconds * 1000; ;) {
      await this.look(800);
      if (near()) return true;
      if (Date.now() >= until) return false;
      await rest(200);
    }
  }
  static WAYS = ['list', 'again', 'stock', 'temp'];
  async colourBy(way, rgb) {
    if (way === 'temp') {
      const level = this.now?.lamp || 100;
      await this.ask(say.tryColour(rgb), `try ${rgb}`, 1); await rest(200);
      await this.useInk('Temp'); await rest(200);
      await this.ask(say.light({ level }), 'one steady colour', 1); await rest(200);
      await this.ask(say.lamp(level), `light ${level}`, 1);
      return;
    }
    const list = way === 'stock' ? Deck.STOCK.map(([token, color]) => ({ token, color })) : await this.colourList();
    if (!list.length) throw new Error('The table has not sent its colour list');
    const slot = list.at(-1);
    slot.color = hexOf(rgb);
    await this.writeInks(list);
    // Picking the name that is already showing may count as no change, so step off it first.
    if (way !== 'list' && list.length > 1) { await rest(600); await this.useInk(list[0].token); await rest(500); }
    await this.useInk(slot.token);
    await rest(200);
  }
  // Each colour is checked against what the table reports, and another way is tried
  // when it did not take. The way that worked goes first from then on.
  async colour(rgb, { onRetry = null } = {}) {
    const tried = [];
    for (const way of [...new Set([this.inkWay || 'list', ...Deck.WAYS])]) {
      if (tried.length) onRetry?.(tried.length);
      try {
        await this.colourBy(way, rgb);
        if (await this.shows(rgb)) {
          this.note('COLOUR', `${way}: took${tried.length ? ` after ${tried.join('; ')}` : ''}`);
          if (tried.length) { this.inkWay = way; this.tell('way', { way, tried }); }
          return true;
        }
        const c = this.now?.rgb;
        tried.push(`${way}: still ${c ? [c.r, c.g, c.b].join() : 'unknown'} (${this.now?.ink || '?'})`);
      } catch (e) { tried.push(`${way}: ${e.message}`); if (!this.online) throw e; }
      this.note('COLOUR', tried.at(-1));
    }
    throw new Error('The table ignored the new colour. Tap Check the light, further down this page.');
  }

  // ---- clock
  async setHours(days) {
    await this.ask(say.time(), 'the time'); await rest(250);
    await this.ask(say.hours(days), 'the hours'); await rest(500);
    const n = this.seen.hours;
    await this.tellAll('read the hours');
    if (!await this.until(() => this.seen.hours > n, 6000)) return false;
    return days.every((d, i) => { const t = this.hours[i]; return t.on === d.on && (!d.on || (t.start === d.start && t.end === d.end)); });
  }

  // ---- playlists
  async playList(name) {
    if (this.lists?.length && !this.lists.some(l => l.name === name)) throw new Error('That playlist is not on the table any more');
    await this.ask(say.playList(name), `play the list ${name}`);
  }
  async dropList(name) { await this.ask(say.dropList(name), `remove the list ${name}`); this.lists = (this.lists || []).filter(l => l.name !== name); }
  async saveList(name, ids) {
    // Too many crash it, and a pattern it does not have stops it dead when its turn comes.
    if (!ids.length || ids.length > LIST_ROOM) throw new Error(`A playlist holds 1 to ${LIST_ROOM} pictures.`);
    // Rewriting the list it is part way through makes the table lose the list and stop with fault 10.
    if (this.now?.id && this.now.list === name && this.names.includes(name)) throw new Error('The table is part way through that playlist. Let this picture finish or play a different one, then try again.');
    const has = () => this.names.includes(name), n = this.seen.lists;
    await this.ask(say.saveList(name, ids, has()), `save the list ${name}`);
    if (!await this.until(() => this.seen.lists > n && has(), 4000)) await this.readLists();
    if (!has()) throw new Error('The table did not keep that playlist. Try a shorter, plainer name.');
  }

  // ---- patterns
  async erase(id) {
    // Asking for one that is not there leaves a fault until the plug is pulled, so: only what it lists, and once.
    if (!this.slots.includes(id)) throw new Error('That pattern is not on the table any more');
    if (this.now?.id === id) throw new Error('That one is drawing right now. Stop it or let it finish first.');
    const from = this.newsNo || 0;
    this.slots = this.slots.filter(s => s !== id);
    await this.ask(say.erase(id), `erase ${id}`, 1);
    if ((await this.#newsSince(from, 2500, n => n.news === 'erased' && n.id === id))?.news === 'erased') return true;
    // It does not always say so. Its own list settles it: gone, still there, or no answer.
    return await this.readSlots({ again: true }) ? !this.slots.includes(id) : null;
  }
  // How a page gets across best depends on the phone. Try each way, and start with the
  // one that worked last time.
  static PAGE_WAYS = { whole: {}, pieces: { cut: 20 }, 'sure pieces': { cut: 20, sure: true }, 'sure whole': { sure: true } };
  async put(id, points, { onTry = null, ...rules } = {}) {
    const names = Object.keys(Deck.PAGE_WAYS);
    try { const best = localStorage.getItem(PAGE_WAY); names.sort((a, b) => (b === best) - (a === best)); } catch {}
    for (let i = 0; ; i++) {
      try {
        this.sending = id;
        const done = await this.store(id, points, { ...rules, how: Deck.PAGE_WAYS[names[i]] }).finally(() => this.#doneStoring());
        try { localStorage.setItem(PAGE_WAY, names[i]); } catch {}
        return done;
      } catch (e) {
        const again = /refused|still missing|GATT|network|not ?supported|too long|exceed/i.test(`${e.name} ${e.message}`);
        if (!again || i === names.length - 1 || rules.stop?.aborted || !this.online) throw e;
        this.note('STORE', `${names[i]}: ${e.message} Trying ${names[i + 1]}.`);
        onTry?.(i + 2, names.length);
        // Long enough for the table to give up on the last go, in short steps so Cancel is quick.
        for (let k = 0; k < 24 && !rules.stop?.aborted; k++) await rest(250);
        if (rules.stop?.aborted) throw e;
      }
    }
  }
  // Open, send every page, close, then send whatever it says got lost. Only "stored" counts as stored.
  async store(id, points, { step = () => {}, stop = null, gap = 100, how = {} } = {}) {
    if (!points?.length) throw new Error('There is nothing to draw yet.');
    if (this.now?.id === id) throw new Error('The table is drawing that one right now. Play something else first.');
    await this.until(() => this.ready || !this.online, 60000);
    const all = pages(points), begun = Date.now(), check = () => {
      if (stop?.aborted) throw new Error('Upload cancelled');
      if (!this.online) throw new Error('The connection dropped during the upload.');
    };
    const mine = n => n.news === 'missing' || n.id === id;
    const judge = n => {
      if (n?.news === 'refused') throw new Error('The table refused this pattern.');
      if (n?.news === 'full') throw new Error('The table reports it has no storage space left.');
      if (n?.news === 'gone') check();
      return n;
    };
    this.note('STORE', `${id}: ${points.length} points on ${all.length} pages`);
    step({ at: 'start', part: 0 });
    let from = this.newsNo || 0, open = null;
    for (let go = 0; go < 3 && !open; go++) {
      check();
      await this.ask(say.storeOpen(id, all.length), 'open a new pattern', 1);
      open = judge(await this.#newsSince(from, 4000, n => mine(n) && n.news !== 'missing' && n.news !== 'erased'));
    }
    if (!open) throw new Error('The table never answered the upload. If it shows a fault, unplug it, plug it back in and try again.');
    let todo = all.map((_, i) => i + 1), sent = 0;
    for (let round = 1; round <= 6; round++) {
      for (const no of todo) {
        check();
        judge(this.news.find(n => n.no > from && n.id === id && (n.news === 'refused' || n.news === 'full')));
        await this.send(say.storePage(no, all[no - 1]), '', how);
        sent++;
        const took = Date.now() - begun, part = Math.min(.99, sent / all.length);
        step({ at: 'pages', part, left: part < .99 ? took / sent * (all.length - sent) / 1000 : 0 });
        await rest(round > 1 ? gap * 2 : gap);
      }
      await rest(100); check();
      step({ at: 'saving', part: .99 });
      from = this.newsNo || 0;
      await this.ask(say.storeClose(id, all.length), 'close the pattern', 1);
      // A long one takes a while to reach the memory card.
      const end = judge(await this.#newsSince(from, Math.min(60000, 15000 + all.length * 100), n => mine(n) && n.news !== 'opened' && n.news !== 'erased'));
      if (!end) throw new Error('The table went quiet at the end of the upload.');
      if (end.news === 'stored') {
        if (!this.slots.includes(id)) { this.slots = [...this.slots, id].sort((a, b) => a - b); this.tell('slots'); }
        this.note('STORE', `${id}: stored, ${sent - all.length} pages sent twice`);
        step({ at: 'done', part: 1 });
        return { pages: all.length, seconds: (Date.now() - begun) / 1000 };
      }
      // Nothing named but still not stored means the closing pages went missing.
      todo = end.pages.filter(no => no >= 1 && no <= all.length);
      if (!todo.length) todo = all.map((_, i) => i + 1).slice(-3 * round);
      this.note('STORE', `${id}: sending ${todo.length} pages again`);
    }
    throw new Error('Pages were still missing after six tries.');
  }
}
