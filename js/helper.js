// A way to the table that needs no click. A small program on this computer holds the Bluetooth link and passes
// bytes on; to the rest of the app it looks like the device the browser would have given.
const PORT = 47811, KEY = 'sandwake-helper', full = id => `0000${id}-0000-1000-8000-00805f9b34fb`;
export const helper = {
  get on() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } },
  set on(v) { try { if (v) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private window */ } },
};
const WHY = { 4001: 'Another Sandwake page has the table.', 4002: 'Another Sandwake page took the table.' };

// `take` takes the table from another page on this computer that has it.
export function viaHelper(take) {
  let ws = null, up = false, turns = [], sleepy = () => {};
  const fail = why => { const all = turns; turns = []; for (const t of all) t.no(new DOMException(why, 'NetworkError')); };
  const ask = what => new Promise((yes, no) => { if (ws?.readyState !== 1) { no(new DOMException('The helper is gone.', 'NetworkError')); return; } turns.push({ yes, no }); ws.send(what); });
  // A browser puts a page at the back to sleep, which would drop the table. One that holds a lock is left awake.
  const stayUp = () => { sleepy(); navigator.locks?.request('sandwake-link', { mode: 'shared' }, () => new Promise(done => { sleepy = done; })).catch(() => {}); };
  const gone = () => { sleepy(); if (up) { up = false; gatt.connected = false; gadget.ongattserverdisconnected?.(); } };
  const write = sure => v => { const b = new Uint8Array(v.buffer || v, v.byteOffset || 0, v.byteLength), m = new Uint8Array(b.length + 1); m[0] = sure ? 1 : 0; m.set(b, 1); return ask(m); };
  const ears = { uuid: full('ffe4'), properties: { notify: true }, startNotifications: () => ask('listen') };
  const mouth = { uuid: full('ffe9'), properties: {}, writeValueWithResponse: write(true), writeValueWithoutResponse: write(false) };
  const gatt = {
    connected: false,
    connect: () => new Promise((yes, no) => {
      let met = false;
      ws = new WebSocket(`ws://127.0.0.1:${PORT}/?take=${take ? 1 : 0}`); ws.binaryType = 'arraybuffer';
      const late = setTimeout(() => { no(new Error('The helper did not answer.')); ws.close(); }, 32000);
      ws.onopen = () => { met = true; };
      ws.onmessage = e => {
        if (typeof e.data !== 'string') { ears.oncharacteristicvaluechanged?.({ target: { value: new DataView(e.data) } }); return; }
        const m = JSON.parse(e.data);
        if (m.t === 'up') { clearTimeout(late); gadget.name = m.name.trim(); mouth.properties = { write: m.talk.includes('write'), writeWithoutResponse: m.talk.includes('write-without-response') }; up = gatt.connected = true; stayUp(); yes(gatt); }
        else if (m.t === 'no') { clearTimeout(late); no(new Error(m.why)); }
        else if (m.t === 'ok') turns.shift()?.yes();
        else if (m.t === 'bad') turns.shift()?.no(new DOMException(m.why, 'NetworkError'));
        else if (m.t === 'down') ws.close();
      };
      ws.onclose = e => { clearTimeout(late); no(new Error(WHY[e.code] || (met ? 'The helper let go.' : 'The helper is not running on this computer.'))); fail('The helper let go.'); gone(); };
    }),
    disconnect: () => { sleepy(); up = gatt.connected = false; ws?.close(); },
    getPrimaryService: async id => { if (id !== full('ffe0')) throw new DOMException('none', 'NotFoundError'); return { getCharacteristics: async () => [ears, mouth] }; },
  };
  const gadget = { id: 'helper', name: 'your table', gatt };
  return gadget;
}
