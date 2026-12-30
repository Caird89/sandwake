// What stays on the phone: names and pictures of patterns, my own pictures and messages,
// the diary, and the settings. The table itself knows patterns only by number.
const SETTINGS = 'sandwake-settings';
const FIRST = { rotationDeg: 0, reverseWinding: false, maxPoints: 60000, lastBrightness: 60 };
export const OWN_FROM = 50000, OWN_TO = 65535;             // numbers the maker's own app leaves alone

let opened = null;
const cupboard = () => opened ??= new Promise((done, fail) => {
  const ask = indexedDB.open('sandwake', 1);
  ask.onupgradeneeded = () => { for (const [box, key] of [['patterns', 'slot'], ['pictures', 'id'], ['diary', 'id']]) ask.result.createObjectStore(box, { keyPath: key }); };
  ask.onsuccess = () => done(ask.result);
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
  put: rec => use('patterns', 'readwrite', b => b.put({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).filter(k => rec[k] != null).map(k => [k, rec[k]])), slot: rec.slot, name: rec.name || `Pattern ${rec.slot}`, updated: Date.now() })),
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
const PASSING = ['eve', 'drawing', 'run', 'calm', 'lastSpeed', 'lastBrightness'];   // how things stand right now, not something to bring back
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
