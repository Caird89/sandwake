// What stays on the phone: names and pictures of patterns, my own pictures and messages,
// the diary, and the settings. The table itself knows patterns only by number.
const SETTINGS = 'sandwake-settings';
const FIRST = { rotationDeg: 0, reverseWinding: false, maxPoints: 60000, lastBrightness: 60 };
export const OWN_FROM = 50000, OWN_TO = 65535;             // numbers the maker's own app leaves alone

let opened = null;
const cupboard = () => opened ??= new Promise((done, fail) => {
  const ask = indexedDB.open('sandwake', 2);
  ask.onupgradeneeded = () => { for (const [box, key] of [['patterns', 'slot'], ['pictures', 'id'], ['diary', 'id'], ['links', 'id']]) if (!ask.result.objectStoreNames.contains(box)) ask.result.createObjectStore(box, { keyPath: key }); };
  ask.onsuccess = () => { ask.result.onversionchange = () => { ask.result.close(); opened = null; }; done(ask.result); };
  ask.onerror = () => { opened = null; fail(ask.error); };
});
function visit(db, box, mode, fn) {
  return new Promise((done, fail) => {
    const trip = db.transaction(box, mode), got = fn(trip.objectStore(box));
    trip.oncomplete = () => done(got instanceof IDBRequest ? got.result : undefined);
    trip.onabort = trip.onerror = () => fail(trip.error);
  });
}
// use('pictures', 'readwrite', box => box.put(x))
export const use = async (box, mode, fn) => visit(await cupboard(), box, mode, fn);

const BLANK = { thumb: null, pointCount: 0, source: '', sourceName: '', geometry: null, settings: null, path: null, design: null, upright: false, sand: null };
export const patterns = {
  all: () => use('patterns', 'readonly', b => b.getAll()),              // in order of number
  one: slot => use('patterns', 'readonly', b => b.get(slot)),
  put: (rec, at = Date.now()) => use('patterns', 'readwrite', b => b.put({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).filter(k => rec[k] != null).map(k => [k, rec[k]])), slot: rec.slot, name: rec.name || `Pattern ${rec.slot}`, updated: at })),
  drop: slot => use('patterns', 'readwrite', b => b.delete(slot)),
  async rename(slot, name) { await this.put({ ...await this.one(slot), slot, name }); },
};
export function freeNumber(...taken) {
  const all = new Set(taken.flat());
  for (let n = OWN_FROM; n <= OWN_TO; n++) if (!all.has(n)) return n;
  return 0;
}

export function readSettings() { try { return { ...FIRST, ...JSON.parse(localStorage.getItem(SETTINGS)) }; } catch { return { ...FIRST }; } }
export function writeSettings(all) { try { localStorage.setItem(SETTINGS, JSON.stringify(all)); } catch { /* full or private: it lasts until closed */ } }

// ---- backup. Everything in one file. Files from the earlier app hold the same things.
const KINDS = ['sandwake-backup', 'drift-studio-library'];
const PASSING = ['eve', 'drawing', 'run', 'calm', 'morn', 'gone', 'sharedAt', 'lastShare', 'lastSpeed', 'lastBrightness'];   // how things stand right now, not something to bring back
const aPicture = v => typeof v === 'string' && /^(data:image\/(jpeg|webp|png);base64,|\.\/gallery\/)/.test(v);
export async function bundle() {
  const settings = readSettings();
  PASSING.forEach(k => delete settings[k]);
  return { format: KINDS[0], version: 1, exported: new Date().toISOString(), settings,
    patterns: (await patterns.all()).map(({ sand, geometry, ...p }) => ({ ...p, geometry: geometry && [...geometry] })) };
}
export async function unbundle(data) {
  if (!KINDS.includes(data?.format)) throw new Error('That is not a backup from this app');
  let n = 0;
  for (const p of Array.isArray(data.patterns) ? data.patterns : []) {
    if (!Number.isInteger(p?.slot)) continue;
    const had = await patterns.one(p.slot);
    await patterns.put({ ...p, name: String(p.name || ''), thumb: aPicture(p.thumb) ? p.thumb : had?.thumb, sand: aPicture(p.sand) ? p.sand : had?.sand, geometry: p.geometry ? Int32Array.from(p.geometry) : null });
    n++;
  }
  if (data.settings) { const s = { ...data.settings }; PASSING.forEach(k => delete s[k]); writeSettings({ ...readSettings(), ...s }); }
  return n;
}

// ---- moving in. The earlier app on this phone kept its things under other names. They are
// copied, never changed, so both keep working.
export async function earlierApp() {
  const there = await indexedDB.databases?.().catch(() => []) || [], has = name => there.some(d => d.name === name);
  if (!has('drift-studio')) return null;
  const peek = (name, box) => !has(name) ? [] : new Promise(done => {
    const ask = indexedDB.open(name);
    ask.onerror = () => done([]);
    ask.onsuccess = async () => { try { done(await visit(ask.result, box, 'readonly', b => b.getAll())); } catch { done([]); } finally { ask.result.close(); } };
  });
  const said = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  return { format: KINDS[1], patterns: await peek('drift-studio', 'patterns'), pictures: await peek('drift-my-pictures', 'items'), diary: await peek('drift-diary', 'days'),
    settings: said('drift-studio-settings'), colours: said('drift-studio-colours') };
}

// ---- two devices, one file. Each keeps the newer of anything both have, and remembers
// for a while what was thrown away, so it does not come back from the other one.
export const SHARED = ['hearts', 'listNames', 'listOrder', 'tableName'];
export function gone(settings, key) { settings.gone = { ...settings.gone, [key]: Date.now() }; }
export const linkedFile = async () => (await use('links', 'readonly', b => b.get('shared')))?.file || null;
export const linkFile = file => use('links', 'readwrite', b => (file ? b.put({ id: 'shared', file }) : b.delete('shared')));

export async function matchUp(file, { favs, isPicture, isDay }) {
  const text = await (await file.getFile()).text(), first = !text.trim();
  let far = {};
  if (!first) { try { far = JSON.parse(text); } catch { throw new Error('That file is not a Sandwake shared file'); } if (far.format !== 'sandwake-shared') throw new Error('That file is not a Sandwake shared file'); }
  const settings = readSettings(), count = { in: 0, out: 0 }, dead = { ...far.gone };
  for (const [key, at] of Object.entries(settings.gone || {})) dead[key] = Math.max(at, dead[key] || 0);
  const old = Date.now() - 180 * 86400000;
  for (const key in dead) if (dead[key] < old) delete dead[key];
  const list = x => (Array.isArray(x) ? x : []);
  async function pair(box, letter, idOf, when, fine, tidy = x => x, open = x => x) {
    const near = new Map((await use(box, 'readonly', b => b.getAll())).map(x => [idOf(x), x])), away = new Map(list(far[box]).filter(fine).map(x => [idOf(x), x])), out = [], change = [];
    for (const id of new Set([...near.keys(), ...away.keys()])) {
      const a = near.get(id), b = away.get(id), end = dead[`${letter}:${id}`] || 0;
      if (Math.max(a ? when(a) : 0, b ? when(b) : 0) <= end) { if (a) { change.push(x => x.delete(id)); count.in++; } if (b) count.out++; continue; }
      if (b && (!a || when(b) > when(a))) { change.push(x => x.put(open(b, a))); count.in++; out.push(b); } else { out.push(tidy(a)); if (!b || when(a) > when(b)) count.out++; }
    }
    if (change.length) await use(box, 'readwrite', x => { change.forEach(f => f(x)); });
    return out;
  }
  const slim = ({ sand, geometry, ...p }) => ({ ...p, geometry: geometry && [...geometry] });
  const next = { format: 'sandwake-shared', version: 1, at: new Date().toISOString(), gone: dead,
    patterns: await pair('patterns', 'p', p => p.slot, p => p.updated || 0, p => Number.isInteger(p?.slot) && (!p.thumb || aPicture(p.thumb)), slim, (b, a) => ({ ...BLANK, ...b, sand: a?.sand || null, geometry: b.geometry ? Int32Array.from(b.geometry) : null })),
    pictures: await pair('pictures', 'm', p => p.id, p => p.at || p.made || 1, isPicture),
    diary: await pair('diary', 'd', d => d.id, d => d.at || d.id, isDay) };
  const mine = settings.sharedAt || 0, theirs = far.sharedAt || 0, newer = theirs > mine && far.settings;
  const kept = Object.fromEntries(SHARED.filter(k => settings[k] !== undefined).map(k => [k, settings[k]]));
  next.settings = newer ? far.settings : kept; next.sharedAt = Math.max(mine, theirs);
  next.colours = newer && far.colours ? far.colours : favs;
  if (newer) for (const k of SHARED) if (far.settings[k] !== undefined) settings[k] = far.settings[k];
  settings.gone = dead; settings.sharedAt = next.sharedAt;
  writeSettings(settings);
  if (first || count.out || mine > theirs || count.in && Object.keys(dead).length !== Object.keys(far.gone || {}).length) { const w = await file.createWritable(); await w.write(JSON.stringify(next)); await w.close(); }
  return { ...count, colours: newer && far.colours?.every(c => c === null || /^#[0-9a-f]{6}$/i.test(c)) ? far.colours : null };
}
