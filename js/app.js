




import { say, LIST_ROOM, NAME_ROOM, plainName, rgbOf, hexOf } from './words.js';
import { readTrack, toPoints, relay, pack, unpack } from './route.js';
import { LiveDraw, SLOTS } from './live.js';
import { Deck } from './deck.js';
import { patterns, use, freeNumber, OWN_FROM, OWN_TO, readSettings, writeSettings, bundle, unbundle, gone, linkedFile, linkFile, matchUp, SHARED } from './keep.js';
import { findPeople, frameOn, portraitLines, fetched } from './portrait.js';
import { raised, portraitRelief, frameRelief, subjectRelief, badge } from './relief.js';
import { findSubject, tapSubject, frameSubject, subjectLines, subjectThere, got } from './subject.js';
import { SHAPES, drawShape, fromSVG, fromPhoto } from './shapes.js';
import { photoLines, grooves } from './photo.js';
import { MSG, effort } from './letters.js';
import { trace, filling } from './trace.js';
import { helper } from './helper.js';

const MIN_PER = .142;                       // see drawMins
const BUILD = '20270102-j1';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const count = n => n.toLocaleString();
const make = (tag, look = {}, ...inside) => { const el = Object.assign(document.createElement(tag), look); el.append(...inside); return el; };
const LINK_FIRST = 'Connect to the table first', WAIT_UP = 'Wait for the upload to finish';

const deck = new Deck();
let settings = readSettings();
let shelf = [];                                    // what this phone knows about patterns, by number
const chosen = new Set(); let choosing = false;    // ticking several on the Patterns screen
// What is on the bench in Studio: `rows` as drawn, `points` as the table takes them.
let work = { source: 'generator', sourceName: '', rows: null, points: null, busy: false };
let stopper = null;                                // cancels the upload that is running
const known = slot => shelf.find(q => q.slot === slot);
function keep(change) { if ('rotationDeg' in change || 'reverseWinding' in change) change.layAt = Date.now(); Object.assign(settings, change, SHARED.some(k => k in change) ? { sharedAt: Date.now() } : null); writeSettings(settings); }

// ======== the frame around it all

let hintTimer = 0;
function hint(words, bad = false) {
  const el = $('#hint');
  el.textContent = words; el.className = bad ? 'show bad' : 'show';
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('show'), 2200 + words.length * 22);     // long ones stay longer
}
const oops = e => hint(e?.message || 'That did not work', true);
const linked = () => deck.online || (hint(LINK_FIRST, true), false);
const idle = () => !work.busy || (hint(WAIT_UP, true), false);

const PARENT = { colour: 'table', diary: 'table', evening: 'table', picker: 'lists' };
const FRESHEN = {
  patterns: () => { drawSlots(); renderMine(); loadGallery(); showAll(); },
  lists: () => { renderLists(); renderReady(); },
  settings: () => showLog(),
};
function go(place) {
  for (const v of $$('.view')) v.classList.toggle('active', v.id === `v-${place}`);
  for (const b of $$('nav button')) b.classList.toggle('on', b.dataset.view === (PARENT[place] || place));
  scrollTo(0, 0);
  FRESHEN[place]?.();
}
const isOpen = place => $(`#v-${place}`).classList.contains('active');

$$('nav button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.view === 'studio' && $('#v-studio').classList.contains('active')) studioHome();      // a second tap goes back to the choices
  go(b.dataset.view);
}));
const studioHome = () => $('#v-studio').classList.add('home');
$('#studioBack').addEventListener('click', () => { studioHome(); window.scrollTo(0, 0); });
$$('#studioHome [data-way]').forEach(b => b.addEventListener('click', () => { $(`#srcSeg button[data-src=${b.dataset.way}]`).click(); window.scrollTo(0, 0); }));
// A panel that slides up. `fillIn` gets the empty box to put things in.
function panel(title, fillIn) {
  $('#panelTitle').textContent = title;
  $('#panelBox').replaceChildren();
  fillIn($('#panelBox'));
  named($('#panelBox'));
  $('#panel').classList.add('open');
}
let panelGone = null;                              // told when a question is closed without an answer
function shut() { $('#panel').classList.remove('open'); const f = panelGone; panelGone = null; f?.(); }
$('#panel .shade').addEventListener('click', shut);
function button(box, words, look, run) { const b = make('button', { className: `btn full ${look}`, textContent: words, onclick: run }); b.style.marginBottom = '8px'; box.append(b); return b; }
const remark = (box, words) => { const n = make('div', { className: 'note', textContent: words }); n.style.marginBottom = '14px'; box.append(n); return n; };
const sure = (title, words, yes) => new Promise(answer => {
  shut();
  panel(title, box => { remark(box, words); button(box, yes, 'primary', () => { answer(true); shut(); }); button(box, 'Cancel', 'ghost', shut); });
  panelGone = () => answer(false);                 // after a yes this comes too late to matter
});

const flip = (el, on) => el.classList.toggle('on', Boolean(on));
// Names and states for screen readers. The words are already beside each switch and slider.
const stateOf = new MutationObserver(all => { for (const { target: b } of all) b.setAttribute('aria-checked', b.classList.contains('on')); });
function named(root) {
  for (const b of root.querySelectorAll('.sw:not([role])')) {
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', b.classList.contains('on'));
    b.setAttribute('aria-label', b.parentElement.querySelector('b')?.textContent || b.title || 'Switch');
    stateOf.observe(b, { attributes: true, attributeFilter: ['class'] });
  }
  for (const i of root.querySelectorAll('input:not([type=file]):not([aria-label]), textarea:not([aria-label]), select:not([aria-label])')) {
    if (i.closest('label')) continue;
    const words = i.closest('.sl')?.querySelector('b')?.textContent || i.placeholder || i.previousElementSibling?.textContent;
    if (words) i.setAttribute('aria-label', words.trim());
  }
}
queueMicrotask(() => named(document));
function onFlip(el, first, run) { flip(el, first); el.addEventListener('click', () => { const on = el.classList.toggle('on'); run(on); }); }
// Shows the number at once and acts when the finger rests.
function onSlide(id, says, words, run) {
  const el = $(id); let wait = 0;
  $(says).textContent = words(+el.value);
  el.addEventListener('input', () => { $(says).textContent = words(+el.value); clearTimeout(wait); wait = setTimeout(() => run(+el.value), 170); });
}
function slideTo(id, says, words, v) { $(id).value = v; $(says).textContent = words(v); }
const percent = v => `${v}%`;

// ======== linking to the table

function linkLook(step) {
  const b = $('#btnLink');
  b.classList.toggle('on', step === 'ready'); b.classList.toggle('busy', step === 'busy');
  $('#linkSays').textContent = step === 'ready' ? settings.tableName || 'Connected' : step === 'busy' ? 'Connecting\u2026' : Deck.possible ? 'Connect' : 'No Bluetooth';
  for (const id of ['#btnPlay', '#btnNext', '#btnPrevSlot', '#sldSpeed', '#sldLamp']) $(id).disabled = step !== 'ready';
  freeButtons();
}


const WHICH = [['Android', 'Open this page in Chrome.'], ['iPhone or iPad', 'Safari cannot use Bluetooth. A browser called Bluefy can.'], ['Inside another app', 'Open this page in its own browser tab.']];
let linking = false;
async function connect({ auto = false } = {}) {
  if (linking || deck.online) return;
  if (auto && (!Deck.possible || !await deck.known())) return;
  if (!Deck.possible) {
    panel('This browser cannot use Bluetooth', box => { remark(box, 'You can still make designs here. Sending them to the table needs a browser with Bluetooth.'); for (const [who, what] of WHICH) { const n = remark(box, ''); n.append(make('b', { textContent: `${who}: ` }), what); } });
    return;
  }
  linking = true; linkLook('busy');
  try {
    await deck.link({ quiet: auto });
    linkLook('ready');
    hint(`Connected to ${deck.label}`);
    // The speed as it was last left here. A device that has never set one takes the table's.
    await deck.look();
    const slow = settings.calm || (settings.eve?.on && eveSet().slow), speed = slow ? 15 : settings.lastSpeed ?? deck.now?.speed ?? 40;
    slideTo('#sldSpeed', '#saysSpeed', percent, speed);
    if (slow || settings.lastSpeed != null) await deck.speed(speed);
    if (deck.now?.lamp && !settings.pulse && !settings.eve?.on) { keep({ lastBrightness: deck.now.lamp }); slideTo('#sldLamp', '#saysLamp', percent, deck.now.lamp); }
    await deck.readSlots();
    await deck.look();
    // A live drawing that lost the table half way leaves its spare pictures and the loop setting behind.
    const mine = () => liveRun?.on || liveRun?.starting;      // begun since: not a leftover
    if (settings.liveOn && !mine()) {
      if (settings.liveOn.carryOn) await deck.carryOn(true).catch(() => {});
      for (const id of SLOTS) if (!mine() && deck.slots.includes(id) && deck.now?.id !== id) await deck.erase(id).catch(() => {});
      if (!mine()) keep({ liveOn: null });
    }
    drawSlots();
  } catch (e) {
    if (!deck.online) linkLook('off');
    if (auto || e.name === 'NotFoundError') return;                      // tried by itself, or the person closed the list
    if (e.message.length < 80) oops(e);
    else panel('Could not connect', box => { remark(box, e.message); button(box, 'Copy this', 'ghost', () => copy(e.message)); });
  } finally { linking = false; }
}
async function copy(words, done = 'Copied') { try { await navigator.clipboard.writeText(words); hint(done); } catch { hint('Could not copy', true); } }
$('#btnLink').addEventListener('click', () => (deck.online ? go('settings') : connect()));
$('#btnReconnect').addEventListener('click', () => connect());
$('#btnDisconnect').addEventListener('click', () => deck.unlink());

deck.addEventListener('link', () => {
  const on = deck.online, el = $('#setState');
  el.classList.toggle('on', on); el.textContent = on ? `Connected to ${deck.label}` : 'Not connected';
  $('#btnReconnect').classList.toggle('hidden', on); $('#btnDisconnect').classList.toggle('hidden', !on);
});
$('#btnDisconnect').classList.add('hidden');
$('#tableName').value = settings.tableName || '';
$('#tableName').addEventListener('change', () => { keep({ tableName: $('#tableName').value.trim() }); if (deck.online) linkLook('ready'); });

// Pick the link back up when it drops or when you come back to the page.
// Keeps trying, further and further apart: one failed try must not leave an evening
// unfinished. While the phone is running the light or an evening it also tries from
// the background.
let rejoinTries = 0, rejoinId = 0;
const mustRejoin = () => Boolean(Deck.helper || settings.eve?.on || settings.pulse || settings.run || turnStop || liveRun?.on || mornSoon());
async function rejoin() {
  const id = ++rejoinId;
  if (deck.chosenOff || deck.online || (document.hidden && !mustRejoin())) return;
  await connect({ auto: true });
  if (deck.online || id !== rejoinId) { if (deck.online) rejoinTries = 0; return; }
  if (++rejoinTries > 25 && !mustRejoin()) return;               // the next look at the app starts over
  await tick([3000, 5000, 10000, 20000, 30000][Math.min(4, rejoinTries - 1)], false);
  if (id === rejoinId) rejoin();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !deck.online) { rejoinTries = 0; rejoin(); } });
deck.addEventListener('link', e => { if (e.detail.step === 'gone') { rejoinTries = 0; tick(2000, false).then(rejoin); } });

// A small program on this computer can hold the link, so that nobody has to press Connect here.
Deck.helper = helper.on;
$('#setHelp').classList.toggle('hidden', !/Windows/.test(navigator.userAgent) && !helper.on);
const showHelp = () => { $('#helpShort').textContent = Deck.helper ? 'On' : ''; };
onFlip($('#swHelp'), helper.on, async on => {
  if (work.busy) { flip($('#swHelp'), !on); hint(WAIT_UP, true); return; }
  deck.unlink();
  Deck.helper = helper.on = on; showHelp(); linkLook('off');
  if (on) { await sleep(1500); deck.chosenOff = false; connect(); }      // the browser lets go of the table first
  else hint('Press Connect to link the usual way');
});
showHelp();

// ======== back button

// Back closes a panel or returns to the main screen; leaving takes two presses.
const guardBack = () => { if (!history.state?.guard) history.pushState({ guard: true }, ''); };
document.addEventListener('pointerdown', guardBack, true);
window.addEventListener('popstate', () => {
  if ($('#panel').classList.contains('open')) { shut(); guardBack(); }
  else if (!$('#breathe').classList.contains('hidden')) { closeBreathe(); guardBack(); }
  else if (!$('#viewer').classList.contains('hidden')) { closeViewer(); guardBack(); }
  else if ($('#v-studio').classList.contains('active') && !$('#v-studio').classList.contains('home')) { studioHome(); guardBack(); }
  else if (!$('#v-table').classList.contains('active')) { go('table'); guardBack(); }
  else hint('Press back again to leave');
});
deck.addEventListener('link', ({ detail: { step } }) => {
  if (step === 'dialling') linkLook('busy');
  if (step !== 'gone') return;
  linkLook('off'); setGlow(null);
  $('#nowName').textContent = 'Not connected'; $('#nowNote').textContent = 'Tap Connect to find your table'; $('#npLeft').textContent = '';
  hint('Lost the table', true);
});

const logLine = e => `${new Date(e.at).toLocaleTimeString([], { hour12: false })}  ${e.kind}  ${e.text}${e.times > 1 ? `  (${e.times} times)` : ''}`;
function showLog() {
  const n = deck.now;
  $('#aboutLink').textContent = [n?.firmware && `Table software ${n.firmware}${n.driver ? ` and ${n.driver}` : ''}`, `${count(deck.heard)} messages heard, ${count(deck.told)} sent`, deck.ports.length && `Bluetooth: ${deck.ports.join(', ')}`].filter(Boolean).join('\n');
  const box = $('#logBox');
  box.textContent = (logBefore && deck.log.length < 200 ? `Before the last refresh: ${logBefore.split('\n').slice(-60).join('\n')}\n\nSince then:\n` : '') + (deck.log.slice(-200).map(logLine).join('\n') || 'Nothing yet.');
  box.scrollTop = box.scrollHeight;
}
// The log lasts through a refresh, so what went wrong just before it is still there to read.
const LOG_KEY = 'sandwake-log';
let logBefore = '', logKept = 0;
try { logBefore = localStorage.getItem(LOG_KEY) || ''; } catch { /* no storage: only this visit's */ }
function keepLog() {
  if (!deck.log.length || deck.log.at(-1).at === logKept) return;
  logKept = deck.log.at(-1).at;
  try { localStorage.setItem(LOG_KEY, `${new Date().toLocaleString()}, build ${BUILD}\n${deck.log.slice(-400).map(logLine).join('\n')}`.slice(-60000)); } catch { /* full: it lasts until closed */ }
}
setInterval(keepLog, 20000);
addEventListener('pagehide', keepLog);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepLog(); });
let logSoon = 0;
deck.addEventListener('log', () => { if (!logSoon && isOpen('settings')) logSoon = setTimeout(() => { logSoon = 0; showLog(); }, 400); });
$('#btnCopyLog').addEventListener('click', () => copy(`build ${BUILD}\n${$('#aboutLink').textContent}\n${deck.log.map(logLine).join('\n')}${logBefore ? `\n\nBefore the last refresh: ${logBefore}` : ''}`, 'Log copied'));

// Some faults stay until the plug is pulled, and until then the table will not play. So
// they are shown plainly, with the one thing that helps.
const REMEDY = {
  10: 'A playlist or a play asked for a picture that is no longer there. Upload it again, or take it out of the playlist.',
  11: 'Upload that picture again.',
  13: 'It could not remove one of its own files. It can keep drawing. Unplugging it for a few seconds, once it has finished, clears this message.',
  16: 'Check that nothing is in the way of the ball.',
};


let alarmHidden = null, alarmTrail = '';
// What led up to a fault is what explains it, so it is kept from that moment and
// a little after, before a busy log scrolls it away.
function keepTrail(alarm) {
  const at = deck.log.length, clock = t => new Date(t).toLocaleTimeString([], { hour12: false }) + '.' + String(new Date(t).getMilliseconds()).padStart(3, '0');
  const line = e => `${clock(e.at)} ${e.kind} ${e.text}${e.times > 1 ? ` (x${e.times})` : ''}`.slice(0, 190);
  const before = deck.log.slice(-90).map(line), last = deck.log[at - 1];
  const head = `fault ${alarm.codes.join()} ${alarm.text}\nbuild ${BUILD}, firmware ${deck.now?.firmware || '?'} / ${deck.now?.driver || '?'}\n`;
  alarmTrail = head + before.join('\n');
  setTimeout(() => {
    const i = deck.log.lastIndexOf(last);
    if (i >= 0) alarmTrail += '\n--- after\n' + deck.log.slice(i + 1, i + 26).map(line).join('\n');
  }, 6000);
}
$('#npAlarmCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(alarmTrail || 'nothing recorded'); hint('Copied. Paste it to Claude.'); } catch { hint('Could not copy', true); }
});
function showTrouble(f) {
  const box = $('#trouble'), code = f.codes.join();
  if (!f.codes.length || alarmHidden === code) { box.classList.add('hidden'); return; }
  alarmHidden = null;
  const mild = f.codes.every(c => c === 13);
  box.classList.remove('hidden');
  box.classList.toggle('warn', mild || !f.serious);
  $('#troubleName').textContent = mild ? 'Table note 13' : `Table ${f.serious ? 'fault' : 'warning'} ${f.codes.join(', ')}`;
  $('#troubleSays').textContent = [mild ? '' : `The table says ${f.text}.`, ...f.codes.map(c => REMEDY[c] || ''), f.serious && !mild ? 'Unplug the table, plug it back in, then connect again. It will not play until then.' : ''].filter(Boolean).join(' ');
  $('#npAlarmHide').onclick = () => { alarmHidden = code; box.classList.add('hidden'); };
}
deck.addEventListener('fault', ({ detail: f }) => {
  const quiet = alarmHidden === f.codes.join() || f.codes.every(c => c === 13);
  if (!alarmTrail) keepTrail(f);                   // the first one is the cause; the rest are repeats
  showTrouble(f);
  if (!quiet) hint(f.serious ? 'The table has a fault. See the Table screen' : `The table says ${f.text}`, true);
});

// The table can say it is drawing while the ball sits still, with the motor humming and no
// fault. Progress that does not move for minutes gives it away, so then it is paused.
let still = null;
function watchStill(s) {
  const now = Date.now();
  if (s.motion !== 1 || !s.id || s.done >= 9950) { if (!still?.told) still = null; return; }
  if (!still || still.id !== s.id || still.p !== s.done) {
    if (still?.told) $('#trouble').classList.add('hidden');
    const gap = still?.id === s.id && !still.told ? Math.max(still.most, now - still.at) : 0;
    still = { id: s.id, p: s.done, at: now, reports: 0, most: gap, steps: still?.id === s.id ? still.steps + 1 : 0 };
    return;
  }
  still.reports++;
  // A picture with few points moves on in big steps, so allow for the longest one so far.
  const steady = still.steps > 30 && still.most < 20000;      // it was ticking along nicely, so a stop stands out
  if (still.told || still.reports < 40 || now - still.at < (steady ? 90000 : Math.max(5 * 60000, still.most * 3))) return;
  still.told = true;
  stuck(s, Math.max(1, Math.round((now - still.at) / 60000))).catch(oops);
}
async function stuck(s, mins) {
  const name = nameOf(s.id);
  deck.note('STUCK', `${name} at ${(s.done / 100).toFixed(1)}% for ${mins} minutes, motor speed ${s.motor ?? '?'}`);
  keepTrail({ codes: ['stuck'], text: `no movement at ${(s.done / 100).toFixed(1)}% for ${mins} minutes` });
  const says = paused => {
    $('#trouble').classList.remove('hidden', 'warn');
    $('#troubleName').textContent = 'The picture is stuck';
    $('#troubleSays').textContent = `${name} has not got any further for ${mins} ${mins === 1 ? 'minute' : 'minutes'}. ${paused ? 'It is paused now.' : 'It would not pause, so unplug the table.'} If the ball was racing in circles, that picture is damaged at this spot, so play a different one. If it was sitting still, unplug the table and check that nothing is in its way.`;
    $('#npAlarmHide').onclick = () => $('#trouble').classList.add('hidden');
  };
  stopRun();
  if (deck.now?.motion === 1) await deck.playPause().catch(() => {});
  await sleep(1200); await deck.look();
  says(deck.now?.motion !== 1);
  if (!document.hidden) { hint('The picture is stuck. See the Table screen', true); return; }
  if (settings.eve?.before || settings.morn?.drawing) return;
  try { if (Notification.permission === 'granted') await (await navigator.serviceWorker.ready).showNotification('The picture is stuck', { body: 'Sandwake paused the table. Have a look at it.', icon: 'logo-192.png', tag: 'sandwake-stuck' }); } catch (e) { deck.note('BUZZ', e.message); }
}
deck.addEventListener('now', e => watchStill(e.detail));

// ======== HoMedics says the table stops by itself after 8 hours of drawing, and starts again
// from the app or a short press of the power button on its back. Add up the time spent
// drawing and, if it then goes quiet for good, say why.
let drawn = 0, drawnAt = 0, quietAt = 0;
function watchHours(s) {
  const now = Date.now();
  if (s.motion === 1 && s.id) { if (drawnAt) drawn += Math.min(now - drawnAt, 10000); drawnAt = now; quietAt = 0; return; }
  drawnAt = 0;
  if (s.id) { quietAt = 0; return; }                    // paused part way: keep the count
  quietAt ||= now;
  if (now - quietAt < 30000) return;                    // between two pictures it is idle for a moment
  const hours = drawn / 3600000;
  drawn = 0;
  if (hours < 7.25) return;
  const words = `The table stopped after about ${hours.toFixed(1)} hours of drawing. HoMedics says it stops by itself after 8 hours. Tap Play, or press the power button on its back once, to start it again.`;
  deck.note('EIGHT', `quiet after ${hours.toFixed(2)} hours of drawing`);
  if (!document.hidden) { hint(words, true); return; }
  (async () => { try { if (Notification.permission === 'granted') await (await navigator.serviceWorker.ready).showNotification('The table stopped', { body: words, icon: 'logo-192.png', tag: 'sandwake-eight' }); } catch (e) { deck.note('BUZZ', e.message); } })();
}
deck.addEventListener('now', e => watchHours(e.detail));

// ======== what it is drawing

let idWas = null;
const PLAY = 'M8 5v14l11-7z', PAUSE = 'M6 5h4v14H6zM14 5h4v14h-4z';
deck.addEventListener('now', ({ detail: now }) => {
  // How it was turned when it started: the sand keeps that, even if it is sent again turned.
  if (now.id && !SLOTS.includes(now.id) && (now.id !== settings.lastSlot || idWas === 0)) keep({ lastSlot: now.id, lastTurn: known(now.id)?.geometry ? layOf(known(now.id)).turn : 0 });
  idWas = now.id;
  // When a drawing ends the table reports pattern 0. Its picture is still in the sand,
  // so keep showing that one.
  const over = !now.id && settings.lastSlot > 0, id = now.id || settings.lastSlot || 0, part = over ? 1 : now.done / 10000;
  $('#nowName').textContent = id ? nameOf(id) : 'Nothing drawing';
  $('#npLeft').textContent = over ? 'Finished' : timeLeft(now);
  $('#nowNote').textContent = over ? 'Tap the picture to add a photo of the real thing' : settings.run ? runSays(settings.run) : now.list ? `From ${listTitle(now.list)}` : '';
  const heart = $('#npHeart');
  heart.dataset.key = `s:${id}`;
  heart.classList.toggle('hidden', !id); flip(heart, hearts.has(heart.dataset.key));
  $('#playIcon').firstElementChild.setAttribute('d', now.motion === 1 ? PAUSE : PLAY);
  $('#npArc').style.strokeDashoffset = 100 * (1 - part);
  // The table decides these; the switches follow.
  flip($('#swShuffle'), Boolean(now.random || settings.run?.mix)); flip($('#swPauseAfter'), !now.carryOn && !settings.run);
  if (over && settings.run?.wait) showRun();
  drawNow(id, part);
  setGlow(now);
  markDrawing(id);
});


// The app takes on the colour of the lamp, kept dark enough to read on.
const showLevel = v => $('#npRing').style.setProperty('--lvl', v / 100);      // the ring of light follows the lamp, beats included
// While the colours fade, the glow nearest the table shows the one coming up. The table goes through its own
// list; if it is seen taking another order, that is remembered.
let inkWas = null;
function showNextInk(s) {
  const ring = $('#npRing'), list = [...new Map((deck.inks || []).filter(c => c.token !== 'Temp').map(c => [c.token, c.color])).entries()];
  if (s?.ink && inkWas && s.ink !== inkWas && s.fade) { const after = settings.inkAfter || {}; if (after[inkWas] !== s.ink) keep({ inkAfter: { ...after, [inkWas]: s.ink } }); }
  inkWas = s?.fade ? s.ink : null;
  const i = list.findIndex(([t]) => t === s?.ink), seen = settings.inkAfter?.[s?.ink], next = list.find(([t]) => t === seen) || list[(i + 1) % list.length];
  const on = Boolean(deck.online && s?.fade && s.lamp && i >= 0 && list.length > 1 && !settings.pulse);
  ring.classList.toggle('soon', on);
  if (on) ring.style.setProperty('--next', next[1]);
}
const slid = () => document.documentElement.classList.toggle('down', scrollY > 6);
addEventListener('scroll', slid, { passive: true }); slid();
function setGlow(s) {
  showNextInk(s);
  const root = document.documentElement.style, { r = 0, g = 0, b = 0 } = s?.rgb || {}, top = Math.max(r, g, b), bar = document.querySelector('meta[name=theme-color]');
  if (!deck.online || !top || !s.lamp || s.power === false) {   // not s.sleep: this table sets it while drawing
    root.removeProperty('--lamp'); root.removeProperty('--glow'); root.removeProperty('--glow2'); bar?.setAttribute('content', '#154045'); return; }
  const k = (62 + 48 * s.lamp / 100) / top, base = [12, 33, 37], 
    sat = (top - Math.min(r, g, b)) / top, lift = sat > .02 ? Math.max(1, Math.min(6, .4 / sat)) : 1,
    c = [r, g, b].map(v => Math.max(0, top - (top - v) * lift)).map((v, i) => Math.round(v * k * .88 + base[i] * .5));
  root.setProperty('--glow', `rgb(${c})`);
  root.setProperty('--lamp', `rgb(${[r, g, b].map(v => Math.round(v / top * 255))})`);
  if (!settings.pulse) showLevel(s.lamp);
  const dark = `rgb(${c.map((v, i) => Math.round(v * .55 + base[i] * .45))})`;
  root.setProperty('--glow2', dark);
  bar?.setAttribute('content', dark);
}

// ---- the picture forming. The ball's path is known for everything uploaded from
// here, and for built-in patterns once the My pictures file is added, so the sand
// can be worked out groove by groove from the progress the table reports.
let forming = null;
function pathOf(rec) {                     // xy the way it lands, with each point's share of the way
  const xy = [], at = [];
  // The table counts points it has loaded, not points it has drawn. Measured on
  // the real one, paused: the ball was 36 points behind the progress it reported.
  const behind = rec.geometry ? 36 / (rec.geometry.length / 2) : .002;
  if (rec.geometry) {
    const g = rec.geometry, n = g.length / 2, rot = rec.settings?.rotationDeg ?? Number($('#layTurn').value), flip = rec.settings?.reverseWinding ?? true;
    let pt = null, pr = 0;
    for (let i = 0; i < n; i++) {
      const deg = g[i * 2] / 1000, rho = g[i * 2 + 1] / 100000;
      let t = (flip ? -deg - rot : deg - rot) * Math.PI / 180;
      if (pt !== null) { t += Math.round((pt - t) / (2 * Math.PI)) * 2 * Math.PI; }
      const k = pt === null ? 1 : Math.max(1, Math.ceil(Math.abs(t - pt) / .08));
      for (let j = 1; j <= k; j++) { const f = j / k, a = pt === null ? t : pt + (t - pt) * f, q = pt === null ? rho : pr + (rho - pr) * f; xy.push(q * Math.cos(a), q * Math.sin(a)); at.push((i - 1 + f) / (n - 1)); }
      pt = t; pr = rho;
    }
  } else {
    const bin = atob(rec.path), b = new Uint8Array(bin.length);
    for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
    const q = new Int16Array(b.buffer);
    for (let i = 0; i < q.length; i += 2) { xy.push(q[i] / 32000, q[i + 1] / 32000); at.push(i / (q.length - 2)); }
  }
  return { xy, at, behind };
}
function showForming(rec, pct) {
  const canvas = $('#npCanvas');
  if (!forming || forming.slot !== rec.slot || pct < forming.goal - .02) {
    let ghost = null;
    if (picOf(rec)) { ghost = new Image(); ghost.src = picOf(rec); }
    forming = { slot: rec.slot, ...pathOf(rec), sand: MSG.liveSand(300), i: 0, goal: pct, ghost, busy: false };
  }
  const f = forming;
  f.goal = pct;
  f.reach = Math.max(0, pct - f.behind);
  canvas.classList.remove('hidden'); $('#npPhoto').classList.add('hidden'); $('#npEmpty').classList.add('hidden');
  if (f.busy) return;
  f.busy = true;
  let painted = 0;
  const step = now => {
    if (forming !== f) return;
    const until = performance.now() + 14;
    while (f.i < f.at.length && f.at[f.i] <= f.reach && performance.now() < until) { f.sand.feed(f.xy[f.i * 2], f.xy[f.i * 2 + 1]); f.i++; }
    const done = f.i >= f.at.length || f.at[f.i] > f.reach;
    if (done || now - painted > 140) { f.sand.paint(canvas, f.ghost, 1 - f.goal); painted = now; }
    if (done) { f.busy = false; return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function drawNow(slot, part) {
  const rec = known(slot), pic = picOf(rec), canvas = $('#npCanvas'), photo = $('#npPhoto');
  if ((rec?.geometry || rec?.path) && part > .002 && part < .995) { try { showForming(rec, part); return; } catch { /* the still picture, then */ } }
  forming = null;
  const line = !pic && rec?.geometry;
  if (line) lineDrawing(canvas, pathOf(rec).xy);
  if (pic) photo.src = pic;
  canvas.classList.toggle('hidden', !line); photo.classList.toggle('hidden', !pic);
  $('#npEmpty').textContent = slot && !rec ? 'The picture for this one is not on this device' : 'Tap here once it has drawn to add a photo';
  $('#npEmpty').classList.toggle('hidden', Boolean(line || pic));
}
// Just the ball's path, as a thin line on sand. `xy` is flat: x, y, x, y, from -1 to 1.
function lineDrawing(canvas, xy) {
  const g = canvas.getContext('2d'), half = canvas.width / 2, R = half * .985;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#d8ccb3'; g.beginPath(); g.arc(half, half, R, 0, 7); g.fill();
  g.strokeStyle = '#30291fd8'; g.lineWidth = Math.max(1, canvas.width / 520); g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < xy.length; i += 2) g.lineTo(half + xy[i] * R, half - xy[i + 1] * R);
  g.stroke();
}

// Whatever slips past everything else is at least said, when it follows a tap, and always kept in the log.
let tapped = 0; addEventListener('pointerdown', () => { tapped = Date.now(); }, true); addEventListener('click', () => { tapped = Date.now(); }, true);
addEventListener('unhandledrejection', e => { e.preventDefault(); const why = e.reason?.message || String(e.reason || ''); deck.note('ERROR', why.slice(0, 200)); if (why && e.reason?.name !== 'AbortError' && Date.now() - tapped < 20000) oops(e.reason); });
const press = (id, run) => $(id).addEventListener('click', async () => { try { await run(); } catch (e) { oops(e); } });
press('#btnPlay', async () => {
  if (settings.run?.wait) return $('#btnHoldNext').click();      // holding a finished picture: play means the next one
  await deck.playPause(); await sleep(300); await deck.look();
});
press('#btnNext', async () => {
  if (settings.run) { $('#npLeft').textContent = 'Starting the next one\u2026'; return runTo(nextOf(settings.run)); }
  await deck.skip(); await sleep(400); await deck.look();
});
press('#btnPrevSlot', async () => {
  if (settings.run) return runTo(nextOf(settings.run, -1));
  if (!deck.slots.length) return;
  // In a playlist: the one before it in that list. The table cannot start a list half way, so it ends there.
  const list = deck.now?.list && deck.lists.find(l => l.name === deck.now.list)?.ids.filter(id => deck.slots.includes(id));
  if (list?.includes(deck.now.id)) { const from = listTitle(deck.now.list); await playSlot(list.at(list.indexOf(deck.now.id) - 1)); hint(`Back one picture. Tap Play on \u201c${from}\u201d to go on with the playlist.`); return; }
  await playSlot(deck.slots.at(deck.slots.indexOf(deck.now?.id) - 1), false);      // before the first comes the last
});

onSlide('#sldSpeed', '#saysSpeed', percent, v => { keep({ lastSpeed: v }); if (deck.online) deck.speed(v).catch(oops); });
onSlide('#sldLamp', '#saysLamp', percent, v => {
  keep({ lastBrightness: v });
  if (!settings.eve?.on) setDim(1);                // reaching for the light after lights out means light
  if (deck.online) deck.lamp(v).catch(oops);
});

// ======== colour


deck.keptInks = settings.lastPalette || null;
deck.inkWay = settings.colourWay || null;
deck.addEventListener('way', e => { keep({ colourWay: e.detail.way }); hint('That worked. It will use this way from now on'); });
let palTimer = null;
deck.addEventListener('inks', () => {
  clearTimeout(palTimer);                   // once it has stopped arriving
  palTimer = setTimeout(() => {
    if (!deck.inks?.length) return;
    deck.keptInks = deck.inks.map(c => ({ token: c.token, color: c.color }));
    keep({ lastPalette: deck.keptInks });
  }, 1500);
});

// ======== colour wheel

const PRESETS = ['#c4509a', '#f09a48', '#7a3aa8', '#70d0e0', '#5848c0', '#78a8f0', '#f8b020', '#f05880', '#60c010'];
const FAV_KEY = 'sandwake-colours';
let favs = [null, null, null];
try { favs = JSON.parse(localStorage.getItem(FAV_KEY)) || favs; } catch {}
let chosenInk = null;                 // until one is chosen here, it is the colour the table shows
const inkNow = () => chosenInk ??= deck.now?.rgb ? hexOf([deck.now.rgb.r, deck.now.rgb.g, deck.now.rgb.b]) : '#ffffff';
let marker = null;
let colourBusy = false, colourNext = null;


// Positive is warmer (less blue), negative is cooler (less red).
function balanced(hex) {
  const w = Number($('#wb').value) / 100;
  const [r, g, b] = rgbOf(hex);
  return w >= 0 ? [r, g * (1 - 0.2 * w), b * (1 - 0.6 * w)]
                : [r * (1 + 0.5 * w), g * (1 + 0.15 * w), b];
}

// Only the newest choice is sent; taps made while one is in flight replace it.
async function sendColour() {
  if (!linked()) return;
  colourNext = balanced(inkNow()).map(Math.round);
  if (colourBusy) return;
  colourBusy = true;
  while (colourNext) {
    const c = colourNext; colourNext = null;
    try {
      await deck.holdStill();
      if (deck.light) deck.light.fade = false;
      flip($('#swShift'), false);
      await deck.colour(c, { onRetry: n => hint(n === 1 ? 'That did not take. Trying another way\u2026' : 'Still trying\u2026') });
    } catch (e) { oops(e); }
  }
  colourBusy = false;
  // Choosing a colour stops the breathing; carry on if it was wanted.
  if (settings.breath && deck.online) { try { await sendShift(false); } catch (e) { oops(e); } }
}

const wheel = $('#wheel');
const SIZE = 520, R = SIZE / 2;
wheel.width = wheel.height = SIZE;
const wheelImage = (() => {
  const img = wheel.getContext('2d').createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const i = (y * SIZE + x) * 4;
    img.data.set(wheelRgb(dx, dy), i);
    img.data[i + 3] = 255 * Math.min(1, R - d);
  }
  return img;
})();
// Hue runs clockwise from red at the top; the centre is white.
function wheelRgb(dx, dy) {
  const h = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  const sat = Math.min(1, Math.hypot(dx, dy) / R);
  return [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1)))); });
}
function drawWheel() {
  const ctx = wheel.getContext('2d');
  ctx.putImageData(wheelImage, 0, 0);
  if (!marker) return;
  ctx.beginPath(); ctx.arc(marker[0], marker[1], 18, 0, 2 * Math.PI);
  ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.stroke();
}
function touchWheel(e) {
  const box = wheel.getBoundingClientRect();
  let dx = (e.clientX - box.left) * SIZE / box.width - R;
  let dy = (e.clientY - box.top) * SIZE / box.height - R;
  const d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; }
  chosenInk = hexOf(wheelRgb(dx, dy));
  marker = [R + dx, R + dy];
  drawWheel();
  $$('.fav').forEach(f => f.classList.remove('on'));
}
wheel.addEventListener('pointerdown', e => { wheel.setPointerCapture(e.pointerId); touchWheel(e); });
wheel.addEventListener('pointermove', e => { if (wheel.hasPointerCapture(e.pointerId)) touchWheel(e); });
wheel.addEventListener('pointerup', sendColour);
drawWheel();

function renderFavs() {
  const wrap = $('#favs');
  wrap.innerHTML = '';
  const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch {} keep({ sharedAt: Date.now() }); };
  [...PRESETS, ...favs].forEach((hex, i) => {
    const slot = i - PRESETS.length;
    const b = document.createElement('button');
    b.className = 'fav' + (hex ? '' : ' empty');
    if (hex) b.style.background = hex; else b.textContent = '+';
    b.title = hex || 'Save the current colour';
    b.addEventListener('click', () => {
      if (!hex) { favs[slot] = inkNow(); saveFavs(); renderFavs(); return; }
      $$('.fav').forEach(f => f.classList.remove('on'));
      b.classList.add('on');
      chosenInk = hex; marker = null; drawWheel();
      sendColour();
    });
    // Press and hold one of your own colours to clear it.
    if (slot >= 0 && hex) b.addEventListener('contextmenu', e => {
      e.preventDefault(); favs[slot] = null; saveFavs(); renderFavs();
    });
    wrap.appendChild(b);
  });
}
renderFavs();

const wbSays = () => { const v = Number($('#wb').value); $('#wbVal').textContent = v === 0 ? 'neutral' : `${Math.abs(v)}% ${v > 0 ? 'warm' : 'cool'}`; };
$('#wb').value = settings.wb ?? 0; wbSays();
$('#wb').addEventListener('input', wbSays);
$('#wb').addEventListener('change', () => { keep({ wb: Number($('#wb').value) }); sendColour(); });

// Seconds per colour, 5 to 150 like the HoMedics app; the table refuses less than 5.
const fmtShift = v => v < 60 ? `${v} sec` : `${Math.floor(v / 60)} min${v % 60 ? ` ${v % 60} sec` : ''}`;
async function sendShift(on) {
  while (colourBusy) await sleep(100);     // both write the table's colour list
  if (on && !fadeOf().length && settings.stockPalette && await deck.newInks([...new Set(settings.stockPalette)].slice(0, 16).map(rgbOf))) keep({ stockPalette: null });
  if (on) await deck.mendColours();
  if (on) await applyFade();
  if (on && fadeOf().length < 2 && (await deck.colourList()).length < 2) { await deck.writeInks(Deck.STOCK.map(([token, color]) => ({ token, color }))); await sleep(600); }
  const level = deck.now && deck.now.lamp > 0 ? deck.now.lamp : 100;
  const mode = { fade: on, seconds: on ? Number($('#shiftSec').value) : 0, breathe: Boolean(settings.breath), level };
  await deck.ask(say.light(mode), on ? `fade every ${mode.seconds}s` : 'fade off', 1);
  deck.light = mode;
  await sleep(200);
  await deck.ask(say.lamp(level), `lamp level ${level}`, 1);
}
// Your own colours for shifting. The table has one list, so its original is kept
// aside the first time and can be put back.
const fadeOf = () => Array.isArray(settings.fade) ? settings.fade : [];
function showFade(msg = '') {
  const list = fadeOf();
  $('#fadeList').replaceChildren(...list.map((hex, i) => {
    const b = document.createElement('button');
    b.style.background = hex; b.title = 'Remove';
    b.addEventListener('click', () => { keep({ fade: fadeOf().filter((_, k) => k !== i) }); fadeChanged(); });
    return b;
  }));
  $('#btnFadeReset').classList.toggle('hidden', !list.length);
  $('#fadeNote').textContent = msg || (!list.length ? 'Using the table\u2019s own colours. Pick a colour on the wheel, then add it here.'
    : list.length < 2 ? 'Add at least one more colour.' : 'Tap a colour to remove it.');
}
async function applyFade() {
  const want = fadeOf();
  if (want.length < 2) return;
  const has = (deck.inks || []).map(c => String(c.color).toLowerCase());
  if (has.join() === want.join()) return;
  const has0 = (deck.inks || []).filter(c => c.token !== 'Temp').map(c => String(c.color).toLowerCase());
  if (!settings.stockPalette && has0.length > 1 && has0.every(c => /^#[0-9a-f]{6}$/.test(c))) keep({ stockPalette: has0 });
  if (!await deck.newInks(want.map(rgbOf))) throw new Error('The table did not confirm the new colours');
}
let fadeTimer = null;
function fadeChanged() {
  if (!fadeOf().length && settings.stockPalette) { clearTimeout(fadeTimer); $('#btnFadeReset').click(); return; }      // none left: the table's own again
  showFade();
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(async () => {
    if (!deck.online || !$('#swShift').classList.contains('on') || fadeOf().length < 2) return;
    try { await sendShift(true); showFade('Sent to the table. Tap a colour to remove it.'); } catch (e) { oops(e); }
  }, 900);
}
$('#btnFadeAdd').addEventListener('click', async () => {
  const hex = hexOf(balanced(inkNow())), list = fadeOf();
  if (list.length >= 8) { hint('Eight colours is the most', true); return; }
  if (list.includes(hex)) { hint('That one is already there'); return; }
  keep({ fade: [...list, hex] });
  fadeChanged();
  if (list.length >= 1 && fadeOpen && !$('#swShift').classList.contains('on')) while (colourBusy) await sleep(100);
  if (list.length >= 1 && fadeOpen && !$('#swShift').classList.contains('on')) setFade(true);
});
$('#btnFadeReset').addEventListener('click', async () => {
  const old = settings.stockPalette;
  keep({ fade: [] });
  showFade();
  if (!old || !deck.online) { if (old) showFade('Connect, then tap Colour shifting to finish putting them back.'); return; }
  try {
    if (await deck.newInks([...new Set(old)].slice(0, 16).map(rgbOf))) { keep({ stockPalette: null }); hint('Table\u2019s own colours are back'); } else hint('The table did not confirm that', true);
  } catch (e) { oops(e); }
});
showFade();
onFlip($('#swShift'), false, async on => {
  if (!deck.online) { flip($('#swShift'), false); hint('Connect to the table first', true); return; }
  try { await sendShift(on); } catch (e) { flip($('#swShift'), !on); hint(e.message, true); }
});
// Breathing and heartbeat, run from the phone. The table has a breathing mode of
// its own (settings.breath) but its pace cannot be set. Only the live level is
// used here: it is not saved on the table, so the level you chose stays the one
// it reports. The heart is capped at 80 a minute, under three flashes a second.
// Seconds into the beat, and how far from rest (0) to peak (1). The pulses are held
// long enough to survive the lamp's own smoothing.
const BEAT = [[0, 1], [.22, 0], [.36, .88], [.58, 0]];
const beatLevel = k => {
  const lv = lampLevel(), str = Number($('#beatStrength').value) / 100;
  // At full strength: the lamp's whole range, whatever your level. Never 0, which would leave it off if the link dropped.
  const rest = lv * (1 - str), peak = dim < 1 ? lv : lv + (100 - lv) * str;
  return Math.max(1, Math.round(rest + (peak - rest) * k));
};
let pulsing = false, pulseLock = null;
let dim = 1;                                // 1 is your level, 0 is lights out; only the evening changes it
const lampLevel = () => (deck.now?.lamp > 0 ? deck.now.lamp : 0) * dim;
const canPulse = () => settings.pulse && deck.online && deck.ready && (!document.hidden || (settings.pulse !== 'music' && inBack())) && !work.busy && !colourBusy && lampLevel() > 0;
const restLamp = () => showLevel(lampLevel()) || deck.online && lampLevel() ? deck.ask(say.lamp(lampLevel()), 'lamp back to its level', 2).catch(() => {}) : null;
const lampTo = share => Math.max(3, Math.round(lampLevel() * share));
// In over 40% of the breath, out over 60%. The power evens out how the eye sees dim light.
const breathShare = p => .15 + .85 * ((1 - Math.cos(Math.PI * (p < .4 ? p / .4 : 1 - (p - .4) / .6))) / 2) ** 1.5;
// Behind another app a phone slows a page's timers and may freeze it, unless it is
// playing sound. So the ticks come from a worker, and a faint 22 Hz tone, too deep
// for a phone speaker or the ear, keeps the page counted as playing. If ticks still come late, rest the lamp at its
// normal level until the app is opened again, rather than risk leaving it dark.
let backLost = false, ticker = null, tickId = 0, hum = null;
const ticks = new Map();
const inBack = () => settings.back !== false && !backLost && audio?.state === 'running';
function tick(ms, strict = true) {
  if (!ticker) {
    try {
      const url = URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }));
      ticker = new Worker(url);
      ticker.onmessage = e => { ticks.get(e.data)?.(); ticks.delete(e.data); };
    } catch { return sleep(ms); }
  }
  const from = performance.now();
  return new Promise(done => {
    const id = ++tickId;
    ticks.set(id, () => { if (strict && document.hidden && performance.now() - from - ms > 600) backLost = true; done(); });
    ticker.postMessage([id, ms]);
  });
}
function keepAwake(on) {
  if (settings.eve?.on || settings.run || settings.buzz || mornSoon()) on = true;
  else if (settings.back === false) on = false;
  if (!on) { try { hum?.stop(); } catch { /* not started */ } hum = null; return; }
  openAudio();
  if (hum) return;
  const buf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = .002 * Math.sin(2 * Math.PI * 22 * i / audio.sampleRate);   // whole cycles, so it loops without a click
  hum = audio.createBufferSource(); hum.buffer = buf; hum.loop = true; hum.connect(audio.destination); hum.start();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (backLost && settings.pulse) hint('Your phone paused the light while the app was in the background');
  backLost = false;
});
// ---- music. The mic is only measured, never kept. Each beat lights the lamp and
// lets it fall away; beats closer than a third of a second are skipped, so it can
// never strobe.
if (settings.pulse === 'music') keep({ pulse: null });      // never start listening by itself
let mic = null;
async function micOn() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot listen');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Allow the microphone for this page, then try again' : 'The microphone could not be opened'); }
  openAudio();
  const src = audio.createMediaStreamSource(stream), an = audio.createAnalyser();
  an.fftSize = 2048; an.smoothingTimeConstant = 0; src.connect(an);
  mic = { stream, src, an, bins: new Uint8Array(an.frequencyBinCount), peak: 0, was: 0, ready: true, kick: 0, soft: 0, last: 0, beats: 0, token: deck.now?.ink || null, moved: false };
}
function micOff() {
  if (!mic) return;
  const m = mic; mic = null;
  m.stream.getTracks().forEach(t => t.stop());
  try { m.src.disconnect(); } catch { /* gone already */ }
  $('#mxMeter').style.width = '0';
  if (m.moved && m.token && deck.online) deck.useInk(m.token).catch(() => {});
}
// How bright the music wants the lamp right now, 0 to 1. dt in ms.
function hearMusic(m, now, dt) {
  m.an.getByteFrequencyData(m.bins);
  const hz = m.an.context.sampleRate / m.an.fftSize, band = (a, b) => { let n = 0, k = 0; for (let i = Math.max(1, Math.round(a / hz)); i <= b / hz; i++) { n += m.bins[i]; k++; } return n / k / 255; };
  // Follow the loudness of the room, so quiet and loud music both fill the range.
  const fit = (k, e) => { const r = m[k] ||= { lo: e, hi: e }; r.hi = Math.max(e, r.hi - dt * .00004); r.lo = Math.min(e, r.lo + dt * .00004); const span = r.hi - r.lo; return span > .06 && r.hi > .12 ? (e - r.lo) / span : 0; };
  const bass = fit('b', band(40, 160)), all = fit('a', .5 * band(40, 180) + .5 * band(180, 2500));
  // Beats come from the bass alone, so cymbals and voices do not set them off, and
  // the bass has to drop away before the next one counts.
  if (bass < m.peak - .22) m.ready = true;
  m.peak = Math.max(bass, m.peak * Math.exp(-dt / 900));
  m.kick *= Math.exp(-dt / 230);
  let beat = false;
  if (m.ready && bass > .55 && bass > m.was + .06 && now - m.last > 340) { m.last = now; m.ready = false; m.peak = bass; m.kick = .6 + .4 * bass; m.beats++; beat = true; }
  m.was = bass;
  m.soft += (.4 * all - m.soft) * Math.min(1, dt / 220);
  return { level: Math.min(1, Math.max(m.kick, m.soft)), beat };
}
async function pulseLoop() {
  if (pulsing) return;
  pulsing = true;
  let fails = 0, resting = true, phase = .4, last = performance.now(), sent = -1, due = 0;
  const put = async v => { if (!document.hidden) showLevel(v); try { await deck.send(say.lamp(v)); fails = 0; } catch { fails++; } };
  while (settings.pulse) {
    if (!canPulse()) {
      if (!resting) { resting = true; hushBeat(); await restLamp(); }
      await tick(300); last = performance.now(); phase = .4; sent = -1;      // start again from full
      continue;
    }
    resting = false;
    const now = performance.now();
    if (settings.pulse === 'breath') {
      // Stepped by the clock, so a slow moment on the link never changes the pace.
      phase = (phase + Math.min(now - last, 400) / (60000 / Number($('#breathPace').value))) % 1;
      last = now;
      const v = lampTo(breathShare(phase));
      if (v !== sent) { await put(v); sent = v; }
      await tick(Math.max(15, 80 - (performance.now() - now)));
    } else if (settings.pulse === 'music') {
      if (!mic) { await tick(100); continue; }
      const m = mic, { level, beat } = hearMusic(m, now, Math.min(200, now - last)), amt = Number($('#mxAmt').value) / 100;
      last = now;
      if (!document.hidden) $('#mxMeter').style.width = `${Math.round(level * 100)}%`;
      const v = Math.max(2, Math.round(lampLevel() * (1 - amt) + (lampLevel() + (100 - lampLevel()) * amt * .6 * (dim === 1 ? 1 : 0) - lampLevel() * (1 - amt)) * level));
      if (Math.abs(v - sent) >= 3) { await put(v); sent = v; }
      if (beat && settings.mxCol && m.beats % 8 === 0) {
        const names = [...new Set((deck.inks || []).map(c => c.token))], i = names.indexOf(deck.now?.ink);
        if (names.length > 1) { m.hue = ((m.hue ?? i) + 1) % names.length; m.moved = true; try { await deck.useInk(names[m.hue]); } catch { /* next time */ } }
      }
      await tick(Math.max(10, 60 - (performance.now() - now)));
    } else {
      // Beats hang off a fixed grid, so a slow write does not make the heart skip.
      const start = due > now - 150 && due < now + 150 ? due : now, 
        // A resting heart speeds up a touch on the in breath and slows on the out breath.
        period = 60000 / Number($('#heartRate').value) * (1 + .035 * Math.sin(now / 1000 * 2 * Math.PI / 5.5));
      const off = Number($('#beatSync').value);
      due = start + period;
      if (settings.thump !== false) playBeat(off < 0 ? due + off : start + off);    // ahead of the light means the next beat's
      for (const [at, share] of BEAT) {
        await tick(Math.max(0, start + at * 1000 - performance.now()));
        if (!canPulse() || settings.pulse !== 'heart' || fails) break;
        await put(beatLevel(share));
      }
      await tick(10);
      while (due - performance.now() > 0 && settings.pulse === 'heart' && canPulse()) await tick(Math.min(100, due - performance.now()));
      last = performance.now(); sent = -1;
      if (fails) { await tick(400); fails = fails >= 5 ? fails : 0; }
    }
    if (fails >= 5) { fails = 0; await tick(5000); }         // let the link settle
  }
  pulsing = false;
  hushBeat();
  await restLamp();
}
async function holdScreen(on) {
  try {
    if (on && !document.hidden) pulseLock = await navigator.wakeLock?.request('screen');
    else if (!on) { await pulseLock?.release(); pulseLock = null; }
  } catch { /* the phone may refuse; the light rests when the screen goes off */ }
}
// One choice for what the light does. Breathing and heartbeat can also fade colours.
const MODE_TEXT = { steady: 'Stays on the colour you pick.', fade: 'Moves slowly from one colour to the next.', breath: 'Slowly brightens and dims.', heart: 'Two pulses, then a rest.',
  music: 'This device listens and the light follows the beat. Nothing is recorded or sent anywhere. Keep the app open.' };
// Trying a colour stops the fading, so its settings stay open while a list is being made.
let fadeOpen = false;
function showPulse() {
  const own = Boolean(settings.breath), shift = $('#swShift').classList.contains('on'), mode = own ? 'breath' : settings.pulse || (shift || fadeOpen ? 'fade' : 'steady');
  for (const [id, m] of [['#swSteady', 'steady'], ['#swFade', 'fade'], ['#swBreath', 'breath'], ['#swHeart', 'heart'], ['#swMusic', 'music']]) flip($(id), m === mode);
  flip($('#swOwn'), own);
  $('#modeNote').textContent = mode === 'fade' && !shift ? 'Showing the colour you picked. Add it to the list, or tap Fade colours to start fading again.' : `${MODE_TEXT[mode]}${settings.pulse && mode !== 'music' ? ' This device runs this, so keep it near the table.' : ''}${settings.pulse && work.busy ? ' Uploads come first: the light joins in when they are done.' : ''}`;
  for (const [id, on] of [['#breathRow', mode === 'breath'], ['#paceRow', !own], ['#heartRow', mode === 'heart'], ['#musicRow', mode === 'music'],
    ['#shiftRow', mode === 'breath' || mode === 'heart'], ['#fadeRow', (shift && mode !== 'music') || mode === 'fade'], ['#backRow', mode === 'heart' || (mode === 'breath' && !own)]]) $(id).classList.toggle('hidden', !on);
}
new MutationObserver(showPulse).observe($('#swShift'), { attributes: true, attributeFilter: ['class'] });      // the table and other screens change it too
// mode: null, 'breath', 'heart' or 'own' (the table's)
async function setPulse(mode) {
  if (!deck.online && mode) { showPulse(); hint('Connect to the table first', true); return; }
  const hadOwn = Boolean(settings.breath), own = mode === 'own', pulse = own ? null : mode;
  if (mode) fadeOpen = false;
  if (pulse !== 'music') micOff();
  keep({ breath: own, pulse });
  showPulse(); holdScreen(Boolean(pulse));
  if (mode && !lampLevel()) hint('Turn the light up first', true);
  if (!pulse) while (pulsing) await sleep(50);
  if (own !== hadOwn && deck.online) {
    try { await sendShift($('#swShift').classList.contains('on')); }
    catch (e) { keep({ breath: hadOwn, pulse: null }); showPulse(); holdScreen(false); hint(e.message, true); return; }
  }
  if (pulse === 'heart' && settings.thump !== false) openAudio();
  keepAwake(Boolean(pulse));
  if (settings.pulse) pulseLoop();
}
async function setFade(on) {
  if (!deck.online) { showPulse(); hint('Connect to the table first', true); return; }
  fadeOpen = on;
  if (settings.pulse || settings.breath) await setPulse(null);
  if ($('#swShift').classList.contains('on') !== on) { flip($('#swShift'), on); try { await sendShift(on); } catch (e) { flip($('#swShift'), !on); hint(e.message, true); } }
  showPulse();
}
$('#swSteady').addEventListener('click', () => setFade(false));
$('#swFade').addEventListener('click', () => setFade(true));
onFlip($('#swBreath'), false, on => setPulse(on ? 'breath' : null));
onFlip($('#swOwn'), false, on => setPulse(on ? 'own' : 'breath'));
onFlip($('#swBack'), settings.back !== false, on => { keep({ back: on }); keepAwake(on && Boolean(settings.pulse)); });
onFlip($('#swHeart'), false, on => setPulse(on ? 'heart' : null));
onFlip($('#swMusic'), false, async on => {
  if (!on) { setPulse(null); return; }
  if (!deck.online) { showPulse(); hint('Connect to the table first', true); return; }
  try { await micOn(); await setPulse('music'); } catch (e) { micOff(); showPulse(); hint(e.message, true); }
});
$('#mxAmt').value = settings.mxAmt ?? 80;
onSlide('#mxAmt', '#mxAmtVal', v => `${v}%`, v => keep({ mxAmt: v }));
onFlip($('#swMxCol'), Boolean(settings.mxCol), on => keep({ mxCol: on }));
document.addEventListener('visibilitychange', () => { if (document.hidden && settings.pulse === 'music') setPulse(null); });      // no listening in the background
$('#heartRate').value = settings.heartRate ?? 55;
onSlide('#heartRate', '#heartVal', v => `${v} a minute`, v => keep({ heartRate: v }));
function showHeartSound() { $$('#heartSnd button').forEach((b, i) => b.classList.toggle('on', i === HEARTS.indexOf(heartSet()))); }
$$('#heartSnd button').forEach((b, i) => b.addEventListener('click', () => { keep({ heartSound: i }); showHeartSound(); openAudio(); loadHeart(); }));
setTimeout(showHeartSound, 0);
onFlip($('#swThump'), settings.thump !== false, on => {
  keep({ thump: on }); $('#syncRow').classList.toggle('hidden', !on);
  if (on) openAudio(); else hushBeat();
});
$('#syncRow').classList.toggle('hidden', settings.thump === false);
$('#beatSync').value = settings.beatSync ?? 60;
onSlide('#beatSync', '#syncVal', v => !v ? 'together' : `sound ${Math.abs(v) / 1000} s ${v > 0 ? 'later' : 'earlier'}`, v => keep({ beatSync: v }));
$('#beatStrength').value = settings.beatStrength ?? 100;
onSlide('#beatStrength', '#beatVal', v => `${v}%`, v => keep({ beatStrength: v }));
$('#breathPace').value = settings.breathPace ?? 8;
onSlide('#breathPace', '#paceVal', v => `${v} a minute`, v => keep({ breathPace: v }));
showPulse();
document.addEventListener('visibilitychange', () => { if (!document.hidden && settings.pulse) holdScreen(true); });
if (settings.pulse) { holdScreen(true); setTimeout(pulseLoop, 0); }

$('#shiftSec').value = settings.shiftSeconds ?? 10;
onSlide('#shiftSec', '#shiftVal', fmtShift, async v => {
  keep({ shiftSeconds: v });
  if (!deck.online || !$('#swShift').classList.contains('on')) return;
  try { await sendShift(true); } catch (e) { oops(e); }
});
deck.addEventListener('light', e => {
  const { fade: shifting, seconds: shiftSeconds } = e.detail;
  flip($('#swShift'), shifting);
  // Show what the table is really using, unless a finger is on the slider.
  if (shifting && shiftSeconds >= 5 && document.activeElement !== $('#shiftSec')) {
    $('#shiftSec').value = shiftSeconds;
    $('#shiftVal').textContent = fmtShift(shiftSeconds);
  }
});

$('#btnOpenColour').addEventListener('click', () => go('colour'));
let lightReport = '';
$('#btnLight').addEventListener('click', async () => {
  const btn = $('#btnLight'), out = $('#lightOut'), t = deck, mark = t.log.length, lines = [];
  if (!t.online) { hint('Connect to the table first', true); return; }
  if (work.busy || colourBusy || settings.eve?.on) { hint(settings.eve?.on ? 'End the evening first' : 'Wait for the other job to finish', true); return; }
  const rgb = () => { const c = t.now?.rgb; return c ? [c.r, c.g, c.b].join() : 'unknown'; }, jot = x => { lines.push(x); out.textContent = lines.join('\n'); };
  btn.disabled = true; $('#btnLightCopy').classList.add('hidden'); out.textContent = '';
  const pulse = settings.pulse, was = t.now?.rgb, shifting = $('#swShift').classList.contains('on');
  let good = null, shifts = false;
  try {
    if (pulse) await setPulse(null);
    colourBusy = true;
    await t.look();
    jot(`Now: ${rgb()} (${t.now?.ink || '?'}), brightness ${t.now?.lamp ?? '?'}%`);
    await t.holdStill();
    const pal = await t.colourList();
    jot(`Colour list: ${pal.length ? pal.map(c => `${c.token} ${c.color}`).join(', ') : 'nothing received'}`);
    const seen = pal.find(c => c.token !== t.now?.ink);
    if (seen) { await t.useInk(seen.token); await sleep(900); await t.look(); jot(`Picking its own \u201c${seen.token}\u201d: ${t.now?.ink === seen.token ? 'worked' : 'ignored'}, shows ${rgb()}`); }
    for (const [i, way] of Deck.WAYS.entries()) {
      const want = [[255, 0, 0], [0, 0, 255], [255, 0, 160], [0, 200, 255]][i];
      try { await t.colourBy(way, want); const ok = await t.shows(want); if (ok) good ||= way; jot(`Way ${i + 1} (${way}): ${ok ? 'worked' : `ignored, shows ${rgb()}`}`); }
      catch (e) { jot(`Way ${i + 1} (${way}): ${e.message}`); }
    }
    const level = t.now?.lamp > 0 ? t.now.lamp : 60;
    if ((await t.colourList()).length < 2) await t.writeInks(Deck.STOCK.map(([token, color]) => ({ token, color })));
    await t.ask(say.light({ fade: true, seconds: 5, level }), 'fade every 5s', 1);
    const shown = new Set();
    for (let k = 0; k < 9; k++) { await sleep(1500); await t.look(600); shown.add(rgb()); }
    shifts = shown.size > 1;
    jot(`Shifting for 14 seconds: ${shown.size} colour${shown.size === 1 ? '' : 's'} seen (${[...shown].slice(0, 6).join(' / ')})`);
    if (good && good !== (t.inkWay || 'list')) { t.inkWay = good; keep({ colourWay: good }); }
  } catch (e) { jot(`Stopped: ${e.message}`); }
  lightReport = `light check, build ${BUILD}, firmware ${t.now?.firmware || '?'} / ${t.now?.driver || '?'}, patterns ${t.slots.length}\n${lines.join('\n')}\n--- log\n` +
    t.log.slice(Math.max(0, mark - 15)).map(e => `${e.kind} ${e.text}`.slice(0, 230)).join('\n');
  try {
    if (was) await t.colourBy(good || 'list', [was.r, was.g, was.b]);
    colourBusy = false;
    await sendShift(shifting); flip($('#swShift'), shifting);
    if (pulse) await setPulse(pulse);
  } catch { /* the report matters more */ }
  colourBusy = false;
  jot(good && shifts ? '\nBoth work now. Pick a colour and try it.' : good ? '\nPicking a colour works. Shifting did not.' : '\nThe table ignored every way. Copy the details and paste them to Claude.');
  btn.disabled = false; $('#btnLightCopy').classList.remove('hidden');
});
$('#btnLightCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(lightReport); hint('Copied. Paste it to Claude.'); } catch { hint('Could not copy', true); }
});
$$('[data-back]').forEach(b => b.addEventListener('click', () => { fadeOpen = false; showPulse(); go('table'); }));
$('#btnEvening').addEventListener('click', () => go('evening'));
onFlip($('#swPauseAfter'), false, async on => {
  if (!deck.online) { flip($('#swPauseAfter'), !on); hint('Connect to the table first', true); return; }
  if (on && settings.run) { stopRun(); return; }              // it is already set to stop after each one
  try { await deck.carryOn(!on); } catch (e) { hint(e.message, true); flip($('#swPauseAfter'), !on); }
});

// ======== sounds

// Every sound is worked out on the phone as a loop of half a minute or so, which
// keeps playing smoothly with the screen off and needs no audio files.
const SOUNDS = [['Sound off', null], ['Ocean waves', 'ocean'], ['Gentle rain', 'rain'], ['Stream', 'stream'], ['Fireplace', 'fire'],
  ['Night crickets', 'night'], ['Singing bowls', 'bowls'], ['Soft pad', 'pad']];
function renderSound(kind, sr) {
  const secs = { bowls: 48, pad: 40 }[kind] || 30, N = Math.floor(secs * sr), X = Math.floor(2 * sr), TAU = Math.PI * 2;
  const out = [new Float32Array(N), new Float32Array(N)], rnd = Math.random;
  // Noise beds run two seconds long and fold the end over the start: no seam.
  const bed = make => out.forEach((ch, c) => {
    const f = make(c), head = new Float32Array(X);
    for (let i = 0; i < N + X; i++) {
      const v = f(i / sr);
      if (i < X) head[i] = v; else ch[i % N] += v;
    }
    for (let i = 0; i < X; i++) { const k = i / X; ch[i] = ch[i] * Math.sqrt(1 - k) + head[i] * Math.sqrt(k); }
  });
  const low = hz => { let y = 0; const a = 1 - Math.exp(-TAU * hz / sr); return x => y += a * (x - y); };
  const white = () => rnd() * 2 - 1;
  // One event, wrapped round the loop, panned -1..1.
  const hit = (at, len, pan, amp, f) => {
    const o = Math.floor(at * sr), n = Math.floor(len * sr), l = amp * Math.cos((pan + 1) * Math.PI / 4), r = amp * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < n; i++) { const v = f(i / sr), j = (o + i) % N; out[0][j] += v * l; out[1][j] += v * r; }
  };
  const many = (rate, f) => { for (let i = 0; i < rate * secs; i++) f(rnd() * secs); };
  if (kind === 'ocean') {
    const waves = [0, 9.5, 17, 25.5].map(t => ({ t, a: .75 + rnd() * .35, side: rnd() * .7 - .35 }));
    bed(c => {
      const deep = low(140), body = low(520), top = low(2600), top2 = low(700);
      return t => {
        let e = 0;
        for (const w of waves) for (const lap of [-30, 0, 30]) {
          const u = t - w.t - lap - (c ? w.side : -w.side) * .5;   // builds, breaks, then draws back
          if (u > 0 && u < 10) e += w.a * (u < 3 ? (u / 3) ** 2.2 : Math.exp(-(u - 3) / 2.1));
        }
        const n = white(), hum = top(n), wash = hum - top2(hum);
        return deep(white()) * 1.5 + body(n) * (.25 + 1.5 * e) + wash * 1.1 * e * e;
      };
    });
  } else if (kind === 'rain') {
    bed(() => { const a = low(5200), b = low(900), d = low(220); return () => { const n = a(white()); return (n - b(n)) * .42 + d(white()) * .55; }; });
    many(70, t => { const hz = 1300 + rnd() * 3200, k = 90 + rnd() * 160; hit(t, .05, white(), .05 + .13 * rnd() ** 3, u => Math.sin(TAU * hz * u) * Math.exp(-k * u)); });
    many(3, t => { const hz = 420 + rnd() * 500; hit(t, .16, white(), .10 + .08 * rnd(), u => Math.sin(TAU * (hz * u + 900 * u * u)) * Math.exp(-34 * u)); });
  } else if (kind === 'stream') {
    bed(() => { const a = low(1500), b = low(320), d = low(200); return t => { const n = a(white()); return (n - b(n)) * (.34 + .07 * Math.sin(TAU * t / 7.5)) + d(white()) * .5; }; });
    many(46, t => { const hz = 380 + rnd() * 900, up = 1500 + rnd() * 5000, len = .04 + rnd() * .07; hit(t, len, white() * .8, .04 + .11 * rnd() ** 2, u => Math.sin(TAU * (hz * u + up * u * u)) * Math.sin(Math.PI * u / len) ** 2); });
  } else if (kind === 'fire') {
    bed(() => { const a = low(180), b = low(700), slow = low(.9); return () => { const g = Math.max(.3, 1 + slow(white()) * 60); return a(white()) * 1.7 * g + b(white()) * .16 * g; }; });
    many(1.3, t => { for (let i = 0, n = 2 + rnd() * 9; i < n; i++) { const k = 500 + rnd() * 1600, f = low(1800 + rnd() * 4200); hit(t + rnd() * .5, .012, white() * .5, .10 + .40 * rnd() ** 3, u => f(white()) * Math.exp(-k * u)); } });
    many(.22, t => { const f = low(900); hit(t, .07, white() * .4, .6, u => f(white()) * Math.exp(-70 * u)); });
  } else if (kind === 'night') {
    bed(() => { const a = low(420), b = low(2400); return t => a(white()) * (.5 + .12 * Math.sin(TAU * t / 15)) + b(white()) * .035; });
    [[4150, -.6, .92, .035, 4], [3650, .55, 1.27, .045, 3], [4600, .1, 1.61, .016, 5]].forEach(([hz, pan, gap, amp, n]) => {
      for (let t = rnd() * gap; t < secs; t += gap * (.94 + rnd() * .12)) for (let i = 0; i < n; i++) hit(t + i * .042, .03, pan, amp, u => Math.sin(TAU * hz * u) * Math.sin(Math.PI * u / .03));
    });
  } else if (kind === 'bowls') {
    const notes = [130.8, 174.6, 196, 220, 261.6, 293.7];
    let last = -1;
    for (let t = 0; t < secs - 3; t += 5.5 + rnd() * 2.5) {
      let k; do k = Math.floor(rnd() * notes.length); while (k === last);
      last = k;
      const hz = notes[k], pan = white() * .5;
      [[1, 1, 7], [2.71, .34, 4], [5.15, .10, 2.2], [1.004, .6, 7]].forEach(([m, a, d]) => hit(t, 16, pan, .30 * a, u => Math.sin(TAU * hz * m * u) * Math.min(1, u / .025) * Math.exp(-u / d * 1.4) * Math.min(1, (16 - u) / 2)));
    }
    bed(() => { const a = low(160); return () => a(white()) * .10; });
  } else {
    [[110, 164.8, 220, 277.2], [98, 146.8, 246.9, 293.7], [87.3, 130.8, 220, 329.6], [98, 146.8, 196, 293.7]].forEach((chord, i) => chord.forEach((hz, j) => [-1, 1].forEach(side =>
      hit(i * 10, 14, side * .7, .075 / (1 + j * .25), u => { const w = TAU * hz * (1 + side * .0016) * u; return (Math.sin(w) + .32 * Math.sin(2 * w + side) + .10 * Math.sin(3 * w)) * Math.sin(Math.PI * Math.min(1, u / 14)) ** 1.3 * (1 + .12 * Math.sin(TAU * u * (.11 + j * .03))); }))));
  }
  // Same loudness for every sound, and never clipped.
  let sum = 0, peak = 0;
  for (const ch of out) for (const v of ch) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  const g = Math.min(.95 / peak, .13 / Math.sqrt(sum / (2 * N)));
  for (const ch of out) for (let i = 0; i < N; i++) ch[i] *= g;
  return out;
}
let audio = null, master = null, voice = null, sound = 0;
const volume = () => Math.pow(Number($('#vol').value) / 100, 2) * 2.2 * Math.sqrt(dim);
const soundCache = {};
// Worked out in the background: a long sound takes a phone a few seconds, and the
// screen should not freeze for it.
function makeSound(kind) {
  return soundCache[kind] ||= new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([`${renderSound};onmessage=e=>{const o=renderSound(e.data,32000);postMessage(o,o.map(x=>x.buffer))}`], { type: 'text/javascript' }));
    const w = new Worker(url), done = () => { w.terminate(); URL.revokeObjectURL(url); };
    w.onmessage = e => { done(); const buf = audio.createBuffer(2, e.data[0].length, 32000); e.data.forEach((d, i) => buf.copyToChannel(d, i)); resolve(buf); };
    w.onerror = () => { done(); delete soundCache[kind]; reject(new Error('Could not make that sound')); };
    w.postMessage(kind);
  });
}
let soundSeq = 0;
function openAudio() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createGain(); master.gain.value = volume();
    const guard = audio.createDynamicsCompressor(); guard.threshold.value = -6; guard.ratio.value = 12;
    master.connect(guard); guard.connect(audio.destination);
  }
  audio.resume();
}
// Recorded heartbeats, cut into single lubs and dubs so the rate can be changed without
// changing the sound. Each cut starts .04 s before the thump. Six of each, taken in
// turn, because no two beats are the same.
//  Stethoscope: recorded by Benboncan (freesound.org/s/62912), cleaned up on Wikimedia
//    Commons, CC BY 3.0, creativecommons.org/licenses/by/3.0. Cut and filtered here.
//  Close up: bigsoundbank.com sound 0218, CC0.
const HEARTS = [
  { name: 'Stethoscope', file: './sounds/heart-stethoscope.wav', cuts: [[0.0,0.3288],[0.3288,0.5],[0.8288,0.34],[1.1688,0.5],[1.6688,0.34],[2.0088,0.5],[2.5088,0.34],[2.8488,0.5],[3.3488,0.34],[3.6888,0.5],[4.1888,0.34],[4.5288,0.5]] },
  { name: 'Close up', file: './sounds/heart-close.wav', cuts: [[0.0,0.2357],[0.2357,0.5],[0.7357,0.2441],[0.9798,0.5],[1.4797,0.2481],[1.7279,0.5],[2.2279,0.2431],[2.4709,0.5],[2.9709,0.2441],[3.215,0.5],[3.715,0.2412],[3.9562,0.5]] },
];
let beatNo = 0;
const heartSet = () => HEARTS[settings.heartSound] || HEARTS[0];
async function loadHeart() {
  const h = heartSet();
  if (h.buf || h.loading || !audio) return;
  h.loading = true;
  try { h.buf = await audio.decodeAudioData(await (await fetch(h.file)).arrayBuffer()); }
  catch { hint('Could not load the heartbeat sound', true); setTimeout(() => { h.loading = false; }, 20000); return; }
  h.loading = false;
}
// Both thumps of one beat. at: when it starts, in performance.now() time.
let beatSounds = [];
function playBeat(at) {
  if (!audio || audio.state !== 'running') return;
  const h = heartSet();
  if (!h.buf) { loadHeart(); return; }
  const pick = beatNo++ % (h.cuts.length / 2) * 2;
  const t0 = audio.currentTime + (at - performance.now()) / 1000;
  beatSounds = beatSounds.filter(x => x.end > audio.currentTime);
  for (const [i, off] of [[pick, -.04], [pick + 1, BEAT[2][0] - .04]]) {
    if (t0 + off < audio.currentTime - .06) continue;
    const src = audio.createBufferSource(), g = audio.createGain();
    g.gain.value = 1.25;
    src.buffer = h.buf; src.connect(g); g.connect(master); src.start(Math.max(t0 + off, audio.currentTime), ...h.cuts[i]);
    beatSounds.push({ src, end: t0 + off + .6 });
  }
}
const hushBeat = () => { for (const { src } of beatSounds) try { src.stop(); } catch { /* finished */ } beatSounds = []; };
// A browser only allows sound after a touch, so wake it on the first one.
document.addEventListener('pointerup', () => { if ((settings.eve?.on || settings.run || settings.buzz) && !(audio?.state === 'running' && hum)) keepAwake(true); if (!settings.pulse || (audio?.state === 'running' && hum)) return; if (settings.back !== false) keepAwake(true); else if (settings.pulse === 'heart' && settings.thump !== false) openAudio(); });
async function playSound(kind) {
  const mine = ++soundSeq;
  if (voice) {                              // fade the old one out rather than cutting it
    const { src, g } = voice, t = audio.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1);
    src.stop(t + 1.1);
    voice = null;
  }
  if (!kind) return;
  openAudio();
  let buf;
  try { buf = await makeSound(kind); } catch (e) { hint(e.message, true); return; }
  if (mine !== soundSeq) return;           // something else was picked meanwhile
  const src = audio.createBufferSource(), g = audio.createGain(), t = audio.currentTime;
  src.buffer = buf; src.loop = true;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.5);
  src.connect(g); g.connect(master); src.start();
  voice = { src, g };
}

$('#btnSound').addEventListener('click', () => panel('Sounds', body => {
  SOUNDS.forEach(([name], i) => {
    const b = document.createElement('button');
    b.className = `btn ${i === sound ? 'primary' : 'ghost'} full`;
    b.style.marginBottom = '8px';
    b.textContent = name;
    b.addEventListener('click', () => {
      body.querySelectorAll('button').forEach(x => { x.className = `btn ${x === b ? 'primary' : 'ghost'} full`; });
      setSound(i);
    });
    body.appendChild(b);
  });
}));
$('#vol').value = settings.vol ?? 50; $('#volVal').textContent = `${$('#vol').value}%`;
$('#vol').addEventListener('change', () => keep({ vol: Number($('#vol').value) }));
$('#vol').addEventListener('input', () => {
  $('#volVal').textContent = `${$('#vol').value}%`;
  if (master) master.gain.value = volume();
});


// ======== favourites

const HEART = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.500C7 16 4 13 4 9.300 4 6.800 5.900 5 8.100 5c1.700 0 3.100 1 3.900 2.600C12.800 6 14.200 5 15.900 5 18.100 5 20 6.800 20 9.300c0 3.700-3 6.700-8 10.200z"/></svg>';
const hearts = new Set(Array.isArray(settings.hearts) ? settings.hearts : []);
function toggleHeart(key) {
  if (hearts.has(key)) hearts.delete(key); else hearts.add(key);
  keep({ hearts: [...hearts] });
  $$('.heart').forEach(h => { if (h.dataset.key === key) h.classList.toggle('on', hearts.has(key)); });
  if (patTab === 'fav') filterPatterns();
}
// A span, not a button: it sits inside a tile that is already a button.
function heartFor(key) {
  const h = document.createElement('span');
  h.className = 'heart' + (hearts.has(key) ? ' on' : '');
  h.dataset.key = key;
  h.setAttribute('role', 'button');
  h.setAttribute('aria-label', 'Favourite');
  h.innerHTML = HEART;
  h.addEventListener('click', e => { e.stopPropagation(); toggleHeart(key); });
  return h;
}
$('#npHeart').innerHTML = HEART;
$('#npHeart').addEventListener('click', () => toggleHeart($('#npHeart').dataset.key));

let patTab = 'all';
function filterPatterns() {
  const q = $('#patSearch').value.trim().toLowerCase();
  const narrowed = q !== '' || patTab === 'fav';
  $('#v-patterns').classList.toggle('rows', patTab === 'all' && !q); $('#v-patterns').classList.toggle('designs', patTab === 'new' && !q);
  let shown = 0;
  $$('#v-patterns [data-sec]').forEach(card => {
    let n = 0;
    card.querySelectorAll('.tile').forEach(t => {
      const [also, alsoKey] = (t.dataset.also || '|').split('|');
      const text = `${t.querySelector('.nm').textContent} ${t.dataset.slot || ''} ${also} ${t.dataset.group || ''}`.toLowerCase();
      const hit = !('only' in t.dataset && (q !== '' || patTab !== 'new' || newGroup !== 'Just added')) && text.includes(q) && (q !== '' || patTab !== 'fav' || t.querySelector('.heart').classList.contains('on') || hearts.has(alsoKey))
        && (q !== '' || patTab !== 'new' || newGroup === 'All' || (newGroup === 'Just added' ? 'fresh' in t.dataset : t.dataset.group === newGroup));
      t.classList.toggle('hidden', !hit);
      if (hit) n++;
    });
    card.querySelectorAll('.ghead').forEach(h => h.classList.toggle('hidden', patTab === 'fav' || ![...card.querySelectorAll('.tile:not(.hidden)')].some(t => t.dataset.group === h.dataset.group)));
    const inTab = q !== '' || patTab === 'all' || patTab === 'fav' || patTab === card.dataset.sec;
    card.classList.toggle('hidden', !inTab || (narrowed && !n));
    if (inTab) shown += n;
  });
  const none = $('#patNone');
  none.classList.toggle('hidden', !narrowed || shown > 0);
  none.textContent = q ? 'Nothing matches that.' : 'No favourites yet. Tap the heart on any pattern to keep it here.';
}
$('#patSearch').addEventListener('input', filterPatterns);
onFlip($('#chipSand'), settings.sandLook !== false, on => { keep({ sandLook: on }); drawSlots(); if (on) sandAll(); });
$$('#patTabs .chip').forEach(b => b.addEventListener('click', () => {
  patTab = b.dataset.tab;
  $$('#patTabs .chip').forEach(x => x.classList.toggle('on', x === b));
  b.scrollIntoView({ inline: 'center', block: 'nearest' });
  filterPatterns(); showAll();
}));

$$('.seeall').forEach(b => b.addEventListener('click', () => { $(`#patTabs .chip[data-tab=${b.dataset.go}]`).click(); window.scrollTo(0, 0); }));
// One picture a day at the top, from the ones that come out best in real sand.
const PICKS = ['temple-elephant', 'mandala', 'ram', 'two-stones', 'rose-window', 'dahlia', 'spiral-shell', 'castle', 'wild-horse', 'octopus', 'snow-crystal', 'lotus-wheel', 'lighthouse', 'mountain-ram', 'hill-map', 'fox', 'guitar', 'seahorse', 'lion', 'whirling-square', 'great-owl', 'ringed-planet', 'sea-turtle', 'tiger', 'palm-island', 'phoenix', 'golden-bloom', 'night-cat', 'kaleidoscope-bold', 'tree-of-life', 'dragon', 'echo-of-a-heart', 'medusa', 'forest-king'];
function showHero() {
  const now = new Date(), day = Math.floor((now - now.getTimezoneOffset() * 60000) / 864e5);
  const it = galItems?.find(x => x.id === PICKS[day % PICKS.length]);
  $('#hero').classList.toggle('hidden', !it);
  if (!it) return;
  $('#hero img').src = `./gallery/${it.id}.jpg`; $('#hero b').textContent = it.name;
  $('#hero').onclick = () => viewDesign(it, $(`#newGrid [data-gal="${it.id}"]`));
}

// Time left, worked out from how fast the table's own progress is moving.
let pace = null;
// Minutes at full speed: how far it is for the motors, times MIN_PER.
function drawMins(rec) {
  const g = rec?.geometry; if (!g?.length) return 45;
  const p = []; for (let i = 0; i < g.length; i += 2) { const a = g[i] * Math.PI / 180000, r = g[i + 1] / 100000; p.push([r * Math.cos(a), r * Math.sin(a)]); }
  return effort(p) * MIN_PER;
}
function timeLeft(s) {
  const p = s.done ?? 0, now = Date.now(), speed = s.speed;
  if (s.motion !== 1) { pace = null; return p > 0 && p < 10000 ? `${Math.round(p / 100)}% drawn` : ''; }
  if (!pace || pace.id !== s.id || pace.speed !== speed || p < pace.p) pace = { id: s.id, speed, p, t: now };
  const dp = p - pace.p, dt = now - pace.t;
  const pct = `${Math.round(p / 100)}% drawn`;
  if (dp < 100 || dt < 45000) return pct;
  const min = Math.round((10000 - p) * dt / dp / 60000);
  return min < 1 ? 'Almost done' : `About ${min >= 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : `${min} min`} left`;
}
deck.addEventListener('slots', () => { drawSlots(); freeButtons(); });
const readShelf = async () => { shelf = await patterns.all().catch(() => []); showMorn(); showRun(); };      // both say names that live on the shelf
const markDrawing = id => { for (const t of $$('#slotGrid .tile')) t.classList.toggle('playing', +t.dataset.slot === id); };

const TICK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
function slotTile(slot) {
  const rec = known(slot), pic = picOf(rec), here = deck.slots.includes(slot) || !deck.online;
  const face = pic ? make('img', { src: pic, alt: '', loading: 'lazy' }) : rec?.geometry ? make('canvas', { width: 300, height: 300 }) : make('div', { className: 'ph', textContent: slot });
  if (face.tagName === 'CANVAS') requestAnimationFrame(() => lineDrawing(face, pathOf(rec).xy));
  const words = make('div', { className: 'meta' }, make('div', { className: 'nm', textContent: nameOf(slot) }), make('div', { className: 'id', textContent: here ? '' : 'Not on the table' }));
  const t = make('button', { className: 'tile' }, face, words, make('div', { className: 'sel', innerHTML: TICK }), heartFor(`s:${slot}`));
  t.dataset.slot = slot;
  t.classList.toggle('selectable', choosing); t.classList.toggle('selected', chosen.has(slot));
  t.addEventListener('click', () => {
    if (!choosing) { viewSlot(slot, t); return; }
    if (!chosen.delete(slot)) chosen.add(slot);
    t.classList.toggle('selected', chosen.has(slot)); showChosen();
  });
  return t;
}
// What the table has, and what this phone remembers putting there.
function drawSlots() {
  const all = [...new Set([...deck.slots, ...shelf.map(q => q.slot)])].sort((a, b) => a - b);
  $('#slotGrid').replaceChildren(...all.map(slotTile));
  $('#patEmpty').classList.toggle('hidden', all.length > 0);
  markDrawing(deck.now?.id);
  filterPatterns();
}

function slotSheet(slot) {
  const rec = known(slot), here = deck.slots.includes(slot);
  panel(nameOf(slot), box => {
    remark(box, [`Number ${slot}`, here ? 'on the table' : deck.online ? 'not on the table' : '', rec?.pointCount ? `${count(rec.pointCount)} points` : '', rec?.geometry ? `about ${Math.max(1, Math.round(drawMins(rec)))} min at full speed` : ''].filter(Boolean).join(', '));
    button(box, 'Play', 'primary', () => { shut(); playSlot(slot); }).disabled = !deck.online;
    // The table never sends the path of the patterns it came with, so for those a photo is the picture.
    if (!rec?.geometry) button(box, rec?.thumb ? 'Change photo' : 'Add photo', 'ghost', () => choosePhoto(slot, rec, shut));
    if (here && rec) button(box, 'Have it ready in the morning', 'ghost', () => { shut(); go('evening'); mornArm({ slot, on: true, open: true }); $('#mornCard').scrollIntoView({ block: 'center' }); });
    button(box, 'Rename', 'ghost', () => renameSlot(slot));
    if (rec?.geometry) button(box, 'Open in Studio', 'ghost', () => {
      shut();
      work = { source: 'library', sourceName: rec.name, rows: null, points: null, laid: { points: unpack(rec.geometry), was: layOf(rec) }, busy: work.busy };
      $('#workName').value = rec.name; $('#workSlot').value = slot; ownSpot = true;
      go('studio'); $('#v-studio').classList.remove('home');
      $$('#srcSeg button').forEach(x => flip(x, false));
      for (const id of new Set(Object.values(CARDS))) $(id).classList.add('hidden');
      $('#tray').classList.remove('hidden');
      build();
    });
    button(box, 'Delete from table', 'danger', () => { shut(); eraseSlot(slot); }).disabled = !here || !deck.online || work.busy;
    if (rec) button(box, 'Forget its name and picture', 'ghost', async () => { shut(); await patterns.drop(slot); gone(settings, `p:${slot}`); keep({}); await readShelf(); drawSlots(); hint('Forgotten on this device'); });
  });
}
function renameSlot(slot) {
  panel('Rename', box => {
    const typed = make('input', { type: 'text', value: nameOf(slot), maxLength: 60 });
    typed.style.marginBottom = '12px';
    box.append(typed);
    const done = async () => { shut(); await patterns.rename(slot, typed.value.trim() || `Pattern ${slot}`); await readShelf(); drawSlots(); if (deck.now) deck.tell('now', deck.now); };
    typed.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    button(box, 'Save', 'primary', done);
    setTimeout(() => typed.select(), 60);
  });
}
async function eraseSlot(slot) {
  if (slot < OWN_FROM && !await sure('Delete a built-in pattern?', 'This one came with the table. This app cannot put it back.', 'Delete it')) return;
  try {
    const name = nameOf(slot), within = deck.lists.filter(l => l.ids.includes(slot));
    if (deck.now?.id === slot) throw new Error('That one is drawing right now. Stop it or let it finish first.');
    if (deck.now?.id && within.some(l => l.name === deck.now.list)) throw new Error(`${name} is in the playlist that is playing. Play something else first, then delete it.`);
    // Out of the playlists first: the table raises a lasting fault when one reaches a pattern that is gone.
    for (const { name: list, ids } of within) {
      const left = ids.filter(i => i !== slot);
      if (left.length) await deck.saveList(list, left); else { await deck.dropList(list); deck.lists = deck.lists.filter(l => l.name !== list); renderLists(); }
      await sleep(400);
    }
    const done = await deck.erase(slot);
    if (done === false) throw new Error(`${name} is still on the table. Try again in a moment.`);
    if (slot >= OWN_FROM) { await patterns.drop(slot); gone(settings, `p:${slot}`); keep({}); await readShelf(); }
    // The number will be used again: nothing of this one may stick to the next.
    if (hearts.delete(`s:${slot}`)) keep({ hearts: [...hearts] });
    if (settings.took?.[slot]) { const { [slot]: _, ...took } = settings.took; keep({ took }); }
    if (settings.lastSlot === slot) keep({ lastSlot: 0 });
    renderMine();
    hint(done ? `${name} is deleted` : 'Asked the table to delete it, but it did not answer. Tap Refresh to check.');
  } catch (e) { oops(e); }
  drawSlots();
}


function choosePhoto(slot, rec, done) {
  const pick = document.createElement('input');
  pick.type = 'file';
  pick.accept = 'image/*';
  pick.addEventListener('change', async () => {
    const file = pick.files && pick.files[0];
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height);
      const cv = document.createElement('canvas');
      cv.width = cv.height = 440;
      cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2,
        side, side, 0, 0, 440, 440);
      await patterns.put({ source: 'photo', ...(rec || {}), slot, thumb: cv.toDataURL('image/webp', 0.8), upright: true, drawn: false });
      await readShelf(); drawSlots();
      if (deck.now) deck.tell('now', deck.now);
      if (done) done();
      hint('Photo saved');
      // The same photo goes in the diary, on the day this was last drawn.
      const lately = async () => (await allDays()).find(d => d.slot === slot && Date.now() - d.id < 36 * 3600000);
      let day = await lately();
      if (!day && !deck.now?.id && settings.lastSlot === slot) { await addDay(slot).catch(() => {}); day = await lately(); }
      if (day) { day.photo = await readPhoto(file); await diaryTx('readwrite', st => st.put({ ...day, at: Date.now() })); showDiary(); }
    } catch (e) { hint('Could not read that photo', true); }
  });
  pick.click();
}

$('#npRing').addEventListener('click', () => {
  const over = !deck.now?.id, slot = deck.now?.id || settings.lastSlot;
  if (!deck.now || !slot) { hint('Connect and play a pattern first'); return; }
  const rec = known(slot);
  if (over || !rec?.geometry) choosePhoto(slot, rec);
});
// One picture, chosen by hand, stays in the sand when it is done. Playlists carry on by themselves.
async function playSlot(slot, stays = true) {
  stopRun();
  hint(`Starting ${nameOf(slot)}\u2026`);
  try {
    const took = await deck.draw(slot);
    if (stays && took !== false && deck.now?.carryOn !== false) await deck.carryOn(false);
    if (took === null) hint(`Sent ${nameOf(slot)}, but the table did not say whether it started.`);
    else if (!took) hint('The table did not start it. Try once more', true);
  } catch (e) { oops(e); }
}


press('#btnRefresh', async () => {
  if (!deck.online) { hint('Not connected', true); return; }
  if (!idle()) return;
  hint('Asking the table…');
  // force: without it an incomplete first list would be handed straight back.
  await deck.readSlots({ again: true });
  // The list comes in pages and the first one ends the wait above, so let the
  // rest land before counting.
  for (let n = -1; n !== deck.seen.slots;) { n = deck.seen.slots; await sleep(1200); }
  drawSlots();
  const own = deck.slots.filter(id => id >= OWN_FROM).length;
  hint(`${deck.slots.length - own} built-in, ${own} of yours on the table`);
});
function showChosen() {
  flip($('#chipSelect'), choosing);
  $('#chipMakeList').textContent = `Make playlist (${chosen.size})`;
  for (const id of ['#chipMakeList', '#chipClearSel']) $(id).classList.toggle('hidden', !chosen.size);
}
const pickNone = (still = false) => { choosing = still; chosen.clear(); showChosen(); drawSlots(); };
$('#chipSelect').addEventListener('click', () => pickNone(!choosing));
$('#chipClearSel').addEventListener('click', () => pickNone(true));

$('#chipMakeList').addEventListener('click', () => openPicker({ picks: [...chosen].map(n => `s:${n}`) }));
// ======== playlists

deck.addEventListener('lists', () => renderLists());
// A playlist of things that are certainly there, with the table told to keep going.
press('#btnFixPlayback', async () => {
  if (!linked() || !idle()) return;
  const says = $('#fixPlaybackOut'), b = $('#btnFixPlayback');
  b.disabled = true; says.textContent = 'Looking at what is on the table\u2026';
  try {
    await deck.readSlots({ again: true }); await sleep(1500);
    const own = deck.slots.filter(known), ids = (own.length ? own : deck.slots).slice(0, LIST_ROOM), name = 'working_list';
    if (!ids.length) { says.textContent = 'There are no patterns on the table. Upload one first.'; return; }
    await deck.saveList(name, ids);
    keep({ listNames: { ...settings.listNames, [name]: 'Working list' } });
    await playList(name);
    says.textContent = `Playing \u201cWorking list\u201d, ${ids.length} pictures, one after another.`;
  } catch (e) { says.textContent = e.message; } finally { b.disabled = false; }
});


// The table only takes short plain names, so the name as typed is kept here.
const EVE_LIST = 'sw_evening', TAKEN = [EVE_LIST, 'working_list'];       // lists the app makes for itself
const listTitle = name => name === EVE_LIST ? 'Evening pictures' : settings.listNames?.[name] || name.replace(/_/g, ' ');
// The table's own patterns come with thin line drawings. This works each one out in
// sand, once, in the background, so they match everything else. A photo you added
// always wins.
const canSand = rec => Boolean(rec) && (rec.path ? /^data:image\/jpeg/.test(rec.thumb || '') : Boolean(rec.geometry) && (!rec.upright || rec.drawn === true));
// A picture the app drew has its own dark green in all four corners. One the owner photographed does not, and is never replaced.
async function appDrew(thumb) {
  const i = new Image(); i.src = thumb; await i.decode();
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 64);
  return [[2, 2], [61, 2], [2, 61], [61, 61]].every(([x, y]) => { const [r, v, b] = g.getImageData(x, y, 1, 1).data; return Math.abs(r - 18) < 9 && Math.abs(v - 41) < 9 && Math.abs(b - 45) < 9; });
}
const picOf = rec => rec?.sand && settings.sandLook !== false && canSand(rec) ? rec.sand : rec?.thumb || null;
let sanding = false;
const SAND_V = 3;                         // raise it when the sand is drawn differently, and every picture is redone
async function sandAll() {
  if (sanding || settings.sandLook === false || typeof OffscreenCanvas === 'undefined') return;
  sanding = true;
  const note = $('#sandNote'), todo = () => shelf.filter(q => canSand(q) && (!q.sand || q.sandV !== SAND_V));
  let url = null, w = null;
  try {
    for (const q of shelf) if (q.upright && q.geometry && q.thumb && q.drawn == null) {
      q.drawn = await appDrew(q.thumb).catch(() => false);
      const now = await patterns.one(q.slot);
      if (now && now.thumb === q.thumb) await patterns.put({ ...now, drawn: q.drawn }, now.updated);
    }
    const total = shelf.filter(canSand).length;
    if (!todo().length) return;
    url = URL.createObjectURL(new Blob([`${MSG.sandCode()}
onmessage=async e=>{const s=liveSand(380),p=e.data;for(let i=0;i<p.length;i+=2)s.feed(p[i],p[i+1]);const b=await s.render().convertToBlob({type:'image/webp',quality:.8});postMessage(new FileReaderSync().readAsDataURL(b))}`], { type: 'text/javascript' }));
    w = new Worker(url);
    for (let q; (q = todo()[0]);) {
      if (settings.sandLook === false) break;
      while (work.busy || document.hidden) await sleep(1500);       // uploads come first
      note.textContent = `Drawing these in sand, ${total - todo().length + 1} of ${total}. You can carry on.`;
      const sand = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = () => no(new Error('no sand')); w.postMessage(Float32Array.from(pathOf(q).xy)); });
      const now = await patterns.one(q.slot);
      q.sand = sand; q.sandV = SAND_V;
      if (now) await patterns.put({ ...now, sand, sandV: SAND_V }, now.updated);
      const tile = $(`#slotGrid .tile[data-slot="${q.slot}"]`), old = tile?.querySelector('img,canvas');
      if (old && picOf(q) === sand) { const i = document.createElement('img'); i.alt = ''; i.src = sand; old.replaceWith(i); }
      await sleep(60);
    }
  } catch (e) { deck.note('SAND', e.message); }
  finally { w?.terminate(); if (url) URL.revokeObjectURL(url); sanding = false; note.textContent = ''; }
}
setTimeout(sandAll, 5000);

function slotPicture(slot) {
  const rec = known(slot);
  if (picOf(rec)) { const i = document.createElement('img'); i.alt = ''; i.src = picOf(rec); return i; }
  const d = document.createElement('div'); d.textContent = slot; return d;
}
const TINTS = [['#4a3a24', '#221d16'], ['#2c4a34', '#15261c'], ['#553047', '#281822'], ['#1f4a66', '#122734'], ['#43366b', '#1f1a34'], ['#1d3a6b', '#111d34'], ['#5a2f2c', '#2a1817']];
function tint(el, i) { const [a, b] = TINTS[i % TINTS.length]; el.style.setProperty('--c1', a); el.style.setProperty('--c2', b); }
function renderLists() {
  const wrap = $('#listList'), names = deck.names;
  $('#listEmpty').classList.toggle('hidden', names.length > 0);
  wrap.replaceChildren(...names.map(name => {
    const ids = (deck.lists || []).find(l => l.name === name)?.ids || [];
    const row = document.createElement('div');
    row.className = 'mylist';
    row.innerHTML = `<div class="cover"><div class="fan"></div><div class="txt"><b></b><div class="tiny"></div></div></div>
      <div class="act"><button class="btn primary">Play</button>
        <button class="iconbtn" title="Shuffle"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.500c5 0 6 10 11 10H20M3 17h3.500c1.800 0 3-1.300 4-3M13.500 9.500C14.500 8 15.700 7 17.500 7H20"/><path d="M18 4.500 20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500"/></svg></button>
        <button class="iconbtn" title="Edit"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4.500L16 4.500l3.500 3.500-10 10z"/><path d="M13.500 7l3.500 3.500"/></svg></button>
        <button class="iconbtn danger" title="Delete"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.500h14M9.500 7V4.500h5V7M7 7.500l1 12h8l1-12M10.500 11v5M13.500 11v5"/></svg></button></div>`;
    row.querySelector('b').textContent = listTitle(name);
    row.querySelector('.tiny').textContent = `${ids.length} picture${ids.length === 1 ? '' : 's'}`;
    row.querySelector('.fan').append(...ids.slice(0, 3).map(slotPicture));
    tint(row.firstElementChild, names.indexOf(name) + 3);
    const [playBtn, mixBtn, editBtn, delBtn] = row.querySelectorAll('.act button');
    const kept = settings.listOrder?.[name], alike = kept && [...kept].sort().join() === [...ids].sort().join(), own = alike ? kept : ids;      // the order it was made in, while it holds the same pictures
    playBtn.addEventListener('click', () => playList(name, own));
    mixBtn.addEventListener('click', () => {
      const mix = [...own];
      for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
      playList(name, mix, own);
    });
    editBtn.addEventListener('click', () => openPicker({ name, picks: own.map(i => `s:${i}`) }));
    delBtn.addEventListener('click', async () => {
      if (deck.now?.id && deck.now.list === name) { hint('That playlist is playing. Play something else first, then delete it.', true); return; }
      if (!await sure('Delete playlist', `Delete “${listTitle(name)}”? The pictures themselves stay on the table.`, 'Delete')) return;
      try {
        await deck.dropList(name);
        renderLists();
        hint('Deleted');
      } catch (e) { oops(e); }
    });
    return row;
  }));
  showChosen();
}
// ---- holding pictures. The table goes straight from one picture to the next, so a
// two-hour drawing can be wiped the moment it is done. With a hold set, the table is
// told to stop after each one, and this waits and then starts the next. If the phone
// goes away the picture simply stays in the sand.
const HOLDS = [['Off', 0], ['5 min', 5], ['10 min', 10], ['30 min', 30], ['1 hour', 60], ['2 hours', 120], ['I choose', -1]], FOREVER = 8e15;
const holdMins = () => HOLDS.some(h => h[1] === settings.hold) ? settings.hold : 0;
const nameOf = id => SLOTS.includes(id) ? 'Live drawing' : known(id)?.name || `Pattern ${id}`;
const setRun = o => { keep({ run: o ? { ...settings.run, ...o } : null }); if (!settings.run?.wait) $('#holdBar').classList.add('hidden'); };
const onlyHearts = () => settings.mixFrom === 'fav';
function showHold() {
  const h = holdMins(), long = HOLDS.find(x => x[1] === h)[0].replace('min', 'minutes');
  $$('.holdFor').forEach(box => box.replaceChildren(...HOLDS.map(([t, v]) => {
    const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', v === h);
    b.addEventListener('click', () => setHold(v).catch(oops));
    return b;
  })));
  $$('.holdSum').forEach(x => { x.textContent = !h ? 'Wait between pictures: off' : h < 0 ? 'Wait between pictures: until I choose' : `Wait between pictures: ${long}`; });
  $$('.holdNote').forEach(x => { x.textContent = !h ? 'The next picture starts as soon as one is done.'
    : `${h < 0 ? 'Each picture stays until you start the next one.' : `Each picture stays ${long}, then the next one starts by itself.`} It works for playlists and for Random next. Sandwake does the waiting, so keep it open, or behind other apps, near the table.`; });
  $$('#mixFrom button').forEach(b => b.classList.toggle('on', (b.dataset.from === 'fav') === onlyHearts()));
}
async function setHold(v) {
  keep({ hold: v }); showHold();
  if (settings.run) { setRun({ mins: v, wait: settings.run.doneAt ? holdEnd(v, settings.run.doneAt) : 0 }); showRun(); return; }
  if (!v || !deck.online || !deck.now?.carryOn) return;
  // Something is already going from picture to picture: take over from here, without disturbing this one.
  const now = deck.now, ids = (deck.lists || []).find(l => l.name === now.list)?.ids || [], i = ids.indexOf(now.id);
  if (now.random) await startMix();
  else if (now.id && i >= 0) await joinRun({ name: now.list, ids, i });
}
const holdEnd = (mins, from) => mins < 0 ? FOREVER : from + mins * 60000;
const nextOf = (run, step = 1) => { const n = run.ids.length; for (let k = 1; k <= n; k++) { const i = ((run.i + step * k) % n + n) % n; if (deck.slots.includes(run.ids[i])) return i; } return -1; };
function stopRun() { if (!settings.run) return; setRun(null); if (!settings.pulse && !settings.eve?.on) keepAwake(false); }
const runSays = run => !run.mix ? `From ${listTitle(run.name)}` : run.mix === 'fav' ? 'Random, from your favourites' : 'Random';
function showRun() {
  const run = settings.run;
  $('#holdBar').classList.toggle('hidden', !run?.wait || Boolean(run.asleep));
  if (!run?.wait) return;
  const n = nextOf(run);
  $('#npLeft').textContent = run.wait >= FOREVER ? 'Finished. It stays until you say so' : `Finished. Keeping it until ${clock(run.wait)}`;
  $('#nowNote').textContent = runSays(run);
  if (n < 0) return;
  const pic = picOf(shelf.find(q => q.slot === run.ids[n])), i = $('#btnHoldNext img');
  i.classList.toggle('hidden', !pic); if (pic && i.src !== pic) i.src = pic;
  $('#btnHoldNext span').textContent = `Draw ${nameOf(run.ids[n])}`;
  $('#btnHoldMore').classList.toggle('hidden', run.wait >= FOREVER);
}
let runBusy = false, running = false;
async function runTo(i) {
  if (runBusy || i < 0) return;
  runBusy = true;
  try {
    setRun({ i, wait: 0, doneAt: 0, seen: false, at: Date.now() });
    if (deck.now?.carryOn || deck.now?.random) await deck.drive({ random: false, carryOn: false });
    const ok = await deck.draw(settings.run.ids[i]);
    if (settings.run && ok) setRun({ seen: true });
    if (settings.run?.mix && i === settings.run.ids.length - 1) setRun({ ids: mixUp(settings.run.ids[i]), i: 0 });      // been through them all
  } catch (e) { deck.note('HOLD', e.message); }
  finally { runBusy = false; }
}
async function runLoop() {
  if (running) return;
  running = true;
  let odd = 0;
  while (settings.run) {
    await tick(1500, false);
    const run = settings.run, s = deck.now, now = Date.now();
    if (!run || runBusy || run.asleep || !deck.online || !deck.ready || work.busy || !s) continue;
    const want = run.ids[run.i];
    if (s.id && s.id !== want) {               // something else was started: let it be
      if (++odd >= 3) { stopRun(); deck.carryOn(true).catch(() => {}); }
      continue;
    }
    odd = 0;
    if (run.wait) { if (now >= run.wait) await runTo(nextOf(run)); else showRun(); continue; }
    if (s.id === want) { if (!run.seen) setRun({ seen: true }); continue; }
    if (run.seen) { setRun({ doneAt: now, wait: holdEnd(run.mins, now) }); showRun(); }
    else if (now - run.at > 45000) await runTo(nextOf(run));      // it never started, so move on
  }
  running = false;
}
// ---- Random next with a wait, or from the favourites only. The table's own random goes
// straight on and picks from everything, so for these Sandwake does the picking. Every
// picture gets its turn before one comes round again.
const mixPool = () => deck.slots.filter(id => !onlyHearts() || hearts.has(`s:${id}`) || hearts.has(known(id)?.design));
function mixUp(first) {
  const mix = mixPool().filter(id => id !== first);
  for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
  return [first, ...mix];
}
// Join in with whatever is in the sand now, and leave it there for its full time.
async function joinRun(o) {
  const id = deck.now?.id, now = Date.now(), mins = holdMins();
  setRun(null);
  keep({ run: { mins, wait: id ? 0 : mins ? holdEnd(mins, now) : FOREVER, doneAt: id ? 0 : now, seen: true, at: now, ...o } });
  keepAwake(true);
  if (deck.now?.random || deck.now?.carryOn) await deck.drive({ random: false, carryOn: false });
  showRun(); runLoop();
}
async function startMix() {
  const first = deck.now?.id || settings.lastSlot || 0;
  if (mixPool().filter(id => id !== first).length < 1) { hint(onlyHearts() ? 'Tap the heart on a few pictures on the table first' : 'There is nothing else on the table to play', true); return false; }
  await joinRun({ name: '', mix: onlyHearts() ? 'fav' : 'all', ids: mixUp(first), i: 0 });
  return true;
}
$('#swShuffle').addEventListener('click', async () => {
  if (!linked()) return;
  try {
    if (settings.run?.mix) { stopRun(); await deck.look(); }
    else if (deck.now?.random) await deck.drive({ random: false });
    else if (holdMins() || onlyHearts()) await startMix();
    else { stopRun(); await deck.drive({ random: true, carryOn: true }); }      // told to stop after one, it would never get to the next
    flip($('#swShuffle'), Boolean(deck.now?.random || settings.run?.mix));
  } catch (e) { oops(e); }
});
$$('#mixFrom button').forEach(b => b.addEventListener('click', async () => {
  const was = settings.mixFrom, going = settings.run?.mix || deck.now?.random;
  keep({ mixFrom: b.dataset.from }); showHold();
  if (!going || !deck.online || was === b.dataset.from) return;
  try {
    const run = settings.run;
    if (!run?.mix) { if (!await startMix()) { keep({ mixFrom: was }); showHold(); } return; }
    const ids = mixUp(run.ids[run.i]);
    if (ids.length < 2) { hint('Tap the heart on a few pictures on the table first', true); keep({ mixFrom: was }); showHold(); return; }
    setRun({ ids, i: 0, mix: onlyHearts() ? 'fav' : 'all' }); showRun();
  } catch (e) { oops(e); }
}));
async function startRun(name, ids) {
  setRun(null);
  keep({ run: { name, ids, i: 0, mins: holdMins(), wait: 0, doneAt: 0, seen: false, at: Date.now() } });
  keepAwake(true);
  await runTo(deck.slots.includes(ids[0]) ? 0 : nextOf(settings.run));
  runLoop();
}
setTimeout(() => { showHold(); showRun(); if (settings.run) runLoop(); }, 0);
$('#btnHoldNext').addEventListener('click', () => { $('#holdBar').classList.add('hidden'); $('#btnNext').click(); });
$('#btnHoldMore').addEventListener('click', () => { if (settings.run?.wait) { setRun({ wait: FOREVER }); showRun(); hint('It stays until you tap Draw'); } });

async function playList(name, order = null, own = null) {
  stopRun();
  try {
    const now = (deck.lists || []).find(l => l.name === name)?.ids || [];
    // Never one that is gone: reaching it would raise a fault that lasts until the plug is pulled.
    const here = (order || now).filter(id => deck.slots.includes(id));
    if (deck.slots.length && !here.length) { hint('None of its pictures are on the table any more', true); return; }
    if (deck.slots.length && here.length < (order || now).length) order = here;
    if (order && order.join() !== now.join()) {
      if (own) keep({ listOrder: { ...settings.listOrder, [name]: own } });
      await deck.saveList(name, order);
      await sleep(400);
    }
    if (holdMins()) { hint(`Playing “${listTitle(name)}”`); await startRun(name, order || now); return; }
    // Loop on or it stops after one; random off or it adds patterns of its own.
    await deck.drive({ random: false, carryOn: true });
    await deck.playList(name);
    hint(`Playing “${listTitle(name)}”`);
  } catch (e) { oops(e); }
}
press('#btnRefreshLists', async () => { if (linked() && idle()) { hint('Asking the table\u2026'); await deck.readLists(); renderLists(); } });


// Built-in patterns by number, gallery designs by id.
const READY = [
  ['Calm evening', 'Slow, even patterns', [40, 32, 20, 36, 73, 29, 46, 38]],
  ['Bold animals', 'Deep, clear pictures', ['elephant-bold', 'owl-bold', 'lion-bold', 'butterfly-bold', 'howling-wolf-bold', 'cat-and-moon-bold', 'two-swans-bold']],
  ['In bloom', 'Flowers and leaves', ['golden-bloom-bold', 21, 50, 'sunflower-bold', 23, 105, 6, 108]],
  ['By the sea', 'Waves, shells and a whale', ['whale-tail-bold', 14, 95, 96, 'great-wave', 76, 93]],
  ['Hypnotic', 'Swirls that pull you in', [37, 19, 'vortex', 64, 88, 98, 91]],
  ['Stars', 'For after dark', [47, 33, 7, 102, 82, 9]],
  ['Winter holidays', 'Snow, trees and candles', [125, 127, 104, 119, 120, 123, 51]],
];
function renderReady() {
  $('#readyLists').replaceChildren(...READY.map(([name, about, list], i) => {
    const b = document.createElement('button');
    b.className = 'cover';
    b.innerHTML = '<div class="fan"></div><div class="txt"><b></b><div class="tiny"></div></div>';
    b.querySelector('b').textContent = name;
    b.querySelector('.tiny').textContent = `${list.length} pictures`;
    b.title = about; tint(b, i);
    b.querySelector('.fan').append(...list.slice(0, 3).map(x => {
      if (typeof x === 'number') return slotPicture(x);
      const p = document.createElement('img'); p.alt = ''; p.loading = 'lazy'; p.src = `./gallery/${x}.jpg`; return p;
    }));
    b.addEventListener('click', () => openPicker({ title: name, picks: list.map(x => typeof x === 'number' ? `s:${x}` : `g:${x}`) }));
    return b;
  }));
}

// ---- picker. Everything the app knows about, chosen in playing order. Designs
// that are not on the table yet are uploaded when the list is saved.
let pick = { name: null, keys: [], items: new Map() };
async function openPicker({ name = null, title = '', picks = [] } = {}) {
  if (!linked()) return;
  if (!idle()) return;
  const items = new Map();
  let mine = [];
  try { mine = await mineTx('readonly', st => st.getAll()); } catch { /* none */ }
  await loadGallery();
  const covered = new Set();
  for (const [prefix, list] of [['m:', mine], ['g:', galItems || []]]) for (const it of list) {
    const key = prefix + it.id, slot = slotFor(key, it.name);
    if (slot) { covered.add(slot); picks = picks.map(k => k === key ? `s:${slot}` : k); }
    items.set(slot ? `s:${slot}` : key, { name: it.name, img: it.img || `./gallery/${it.id}.jpg`, it, slot });
  }
  // Newest uploads first, then the patterns the table came with.
  for (const slot of [...deck.slots].sort((a, b) => (b >= OWN_FROM) - (a >= OWN_FROM) || a - b)) {
    if (covered.has(slot)) continue;
    const rec = known(slot);
    items.set(`s:${slot}`, { name: rec?.name || `Pattern ${slot}`, img: picOf(rec), slot });
  }
  pick = { name, keys: picks.filter(k => items.has(k)), items };
  $('#pickTitle').textContent = name ? 'Edit playlist' : 'New playlist'; $('#btnPickSave').textContent = name ? 'Save' : 'Save and play';
  $('#pickName').value = name ? listTitle(name) : title;
  $('#pickSearch').value = '';
  $('#pickGrid').replaceChildren(...[...items].map(([key, x]) => {
    const t = document.createElement('button');
    t.className = 'tile'; t.dataset.key = key;
    if (x.img) { const i = document.createElement('img'); i.alt = ''; i.loading = 'lazy'; i.src = x.img; t.appendChild(i); }
    else { const d = document.createElement('div'); d.className = 'ph'; d.textContent = x.slot; t.appendChild(d); }
    const m = document.createElement('div'); m.className = 'meta';
    m.innerHTML = '<div class="nm"></div><div class="id"></div>';
    m.querySelector('.nm').textContent = x.name;
    m.querySelector('.id').textContent = x.slot ? 'on the table' : 'will be uploaded';
    t.appendChild(m);
    t.addEventListener('click', () => {
      if (work.busy) return;
      const at = pick.keys.indexOf(key);
      if (at >= 0) pick.keys.splice(at, 1);
      else if (pick.keys.length >= LIST_ROOM) { hint(`The table allows ${LIST_ROOM} pictures in a playlist`, true); return; }
      else pick.keys.push(key);
      showPicks();
    });
    return t;
  }));
  go('picker');
  showPicks();
  window.scrollTo(0, 0);
}
function showPicks() {
  $$('#pickGrid .tile').forEach(t => {
    const n = pick.keys.indexOf(t.dataset.key);
    t.classList.toggle('picked', n >= 0);
    t.querySelector('.num')?.remove();
    if (n >= 0) { const b = document.createElement('span'); b.className = 'num'; b.textContent = n + 1; t.appendChild(b); }
  });
  const fresh = pick.keys.filter(k => !pick.items.get(k).slot).length;
  $('#pickNote').textContent = !pick.keys.length ? 'Tap pictures in the order you want them, up to 20.'
    : `${pick.keys.length} picked.${fresh ? ` ${fresh} will be uploaded first, so keep your phone near the table.` : ''}`;
  $('#btnPickSave').disabled = !pick.keys.length || work.busy;
}
$('#pickSearch').addEventListener('input', () => {
  const q = $('#pickSearch').value.trim().toLowerCase();
  $$('#pickGrid .tile').forEach(t => t.classList.toggle('hidden', !pick.items.get(t.dataset.key).name.toLowerCase().includes(q)));
});
$('#btnNewList').addEventListener('click', () => openPicker());
$('#btnPickBack').addEventListener('click', () => go('lists'));
$('#btnPickStop').addEventListener('click', () => { stopper?.abort(); hint('Cancelling…'); });

async function uploadDesign(key, x, signal, onProgress) {
  const text = x.it.thr || await designText(x.it);
  const points = toPoints(readTrack(text).rows, lay());
  const slot = freeNumber(deck.slots, shelf.map(q => q.slot));
  if (!slot) throw new Error('No free slot left on the table');
  await sendPattern({ slot, name: x.name, points, img: x.img, source: 'gallery', sourceName: x.name, design: key, signal, onProgress });
  x.slot = slot;
  return slot;
}
$('#btnPickSave').addEventListener('click', async () => {
  const title = $('#pickName').value.trim();
  if (!title) { hint('Give it a name first', true); $('#pickName').focus(); return; }
  if (!linked()) return;
  if (work.busy) return;
  const { items } = pick, keys = [...pick.keys], note = $('#pickNote');
  work.busy = true;
  stopper = new AbortController();
  const { signal } = stopper;
  $('#btnPickSave').disabled = true;
  $('#btnPickStop').classList.remove('hidden');
  freeButtons();
  try {
    const waiting = keys.filter(k => !items.get(k).slot);
    for (const [i, key] of waiting.entries()) {
      if (signal.aborted) throw new Error('Cancelled');
      const x = items.get(key), label = `Uploading ${i + 1} of ${waiting.length}: ${x.name}`;
      note.textContent = `${label}…`;
      await uploadDesign(key, x, signal, p => { note.textContent = `${label} ${Math.round(p.part * 100)}%`; });
      await sleep(600);
    }
    if (signal.aborted) throw new Error('Cancelled');
    note.textContent = 'Saving the playlist…';
    let name = pick.name;
    if (!name) {
      const base = plainName(title);
      name = base;
      for (let n = 2; deck.names.includes(name) || TAKEN.includes(name); n++) name = `${base.slice(0, NAME_ROOM - 3)}_${n}`;
    }
    await deck.saveList(name, keys.map(k => items.get(k).slot));
    keep({ listNames: { ...settings.listNames, [name]: title }, listOrder: { ...settings.listOrder, [name]: undefined } });
    chosen.clear(); choosing = false;
    $('#chipSelect').classList.remove('on');
    drawSlots();
    go('lists');
    renderLists();
    if (pick.name) hint('Saved'); else await playList(name);      // changing one is not asking for it to start
  } catch (e) {
    hint(signal.aborted ? 'Cancelled. Anything already uploaded stays on the table.' : e.message || 'That did not work', true);
  } finally {
    work.busy = false;
    stopper = null;
    $('#btnPickStop').classList.add('hidden');
    freeButtons();
    showPicks();
  }
});

// ======== calm mode

const CALM = { speed: 15, level: 25, rgb: [255, 110, 30], patterns: [20, 29, 32, 36, 38, 40, 46, 73] };
const showSlider = (id, v) => slideTo(id, id.replace('sld', 'says'), percent, v);
function setSound(i) {
  sound = i;
  $('#sndName').textContent = SOUNDS[i][0];
  playSound(SOUNDS[i][1]);
}
onFlip($('#swCalm'), Boolean(settings.calm), async on => {
  const sw = $('#swCalm');
  if (!deck.online) { flip(sw, !on); hint('Connect to the table first', true); return; }
  sw.disabled = true;
  try {
    if (on) {
      const s = deck.now;
      keep({ calm: { speed: Number($('#sldSpeed').value), level: s?.lamp || Number($('#sldLamp').value) || 60, rgb: s?.rgb || null,
        shifting: $('#swShift').classList.contains('on'), sound } });
      if (!sound) setSound(1);
      await deck.speed(CALM.speed); showSlider('#sldSpeed', CALM.speed);
      await deck.holdStill();
      if (deck.light) deck.light.fade = false;
      flip($('#swShift'), false);
      await deck.lamp(CALM.level); showSlider('#sldLamp', CALM.level);
      await softColour(CALM.rgb);
      if (deck.now && deck.now.motion !== 1) {
        const ids = CALM.patterns.filter(i => deck.slots.includes(i));
        // Not awaited: tapping outside the panel leaves the question unanswered.
        if (ids.length) sure('Start something calm?', 'Nothing is drawing right now. Starting a pattern clears the picture in the sand.', 'Start one')
          .then(yes => yes && playSlot(ids[Math.floor(Math.random() * ids.length)]));
      }
    } else {
      const b = settings.calm || {};
      keep({ calm: null });
      setSound(b.sound || 0);
      const speed = b.speed ?? 40, level = b.level || 60;
      await deck.speed(speed); showSlider('#sldSpeed', speed);
      await deck.lamp(level); showSlider('#sldLamp', level);
      if (b.rgb) await softColour([b.rgb.r, b.rgb.g, b.rgb.b]);
      if (b.shifting) flip($('#swShift'), true);
      if (b.shifting || settings.breath) await sendShift(Boolean(b.shifting));
    }
  } catch (e) { oops(e); }
  finally { sw.disabled = false; showEveBan(); }
});

// ======== guided breathing
// Phases: words, seconds, and where the breath ends up (1 full, 0 empty).
const BREATHS = [
  ['4-7-8', 'In for 4, hold for 7, out for 8. A popular one for winding down.', [['Breathe in', 4, 1], ['Hold', 7, 1], ['Breathe out', 8, 0]]],
  ['Box', 'Four equal sides of 4 seconds. Steady and easy to follow.', [['Breathe in', 4, 1], ['Hold', 4, 1], ['Breathe out', 4, 0], ['Rest', 4, 0]]],
  ['Even', 'In for 5, out for 5. No holding, so a gentle place to start.', [['Breathe in', 5, 1], ['Breathe out', 5, 0]]],
  ['Long out', 'In for 4, out for 6.', [['Breathe in', 4, 1], ['Breathe out', 6, 0]]],
];
let breathing = null;
const breathKind = () => BREATHS[settings.brKind] || BREATHS[2];
// Where the breath is, t seconds in: the phase, seconds left in it, and how full.
function breathAt(phases, t) {
  const whole = phases.reduce((n, p) => n + p[1], 0);
  let x = t % whole, from = phases.at(-1)[2];
  for (const [i, [word, len, to]] of phases.entries()) {
    if (x < len) return { i, word, left: Math.ceil(len - x), full: from + (to - from) * (1 - Math.cos(Math.PI * x / len)) / 2, whole };
    x -= len; from = to;
  }
  return { i: 0, word: phases[0][0], left: phases[0][1], full: 0, whole };
}
function showBreathe() {
  const seg = (sel, list, now, key) => $(sel).replaceChildren(...list.map(([t, v]) => {
    const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', v === now);
    b.addEventListener('click', () => { keep({ [key]: v }); showBreathe(); }); return b;
  }));
  seg('#brKind', BREATHS.map(([n], i) => [n, i]), BREATHS.indexOf(breathKind()), 'brKind');
  seg('#brLen', [['2 min', 2], ['5 min', 5], ['10 min', 10]], settings.brLen ?? 2, 'brLen');
  $('#brAbout').textContent = `${breathKind()[1]} If you feel dizzy, stop and breathe normally.`;
}
function paintBreath(full) {
  $('#brOrb').style.transform = `scale(${.42 + .58 * full})`;
  $('#brGlow').style.transform = `scale(${.5 + .5 * full})`;
  $('#brGlow').style.opacity = .12 + .38 * full;
}
function openBreathe() { showBreathe(); paintBreath(0); $('#brWord').textContent = 'Ready'; $('#brNum').textContent = ''; $('#brLeft').textContent = deck.online ? '' : 'Table not connected'; $('#brGo').textContent = 'Begin'; $('#breathe').classList.remove('hidden', 'run'); }
function closeBreathe() { if (breathing) breathing.stop = true; $('#breathe').classList.add('hidden'); }
function breathTone() {
  openAudio();
  const g = audio.createGain(), low = audio.createBiquadFilter(), v = [1, 1.5].map((m, i) => { const o = audio.createOscillator(), a = audio.createGain(); o.type = 'sine'; a.gain.value = i ? .3 : 1; o.connect(a); a.connect(low); o.start(); return [o, m]; });
  low.type = 'lowpass'; low.frequency.value = 900; g.gain.value = 0; low.connect(g); g.connect(master);
  return {
    phase(from, to, len) {
      const t = audio.currentTime, hz = f => 196 * 2 ** (f * 7 / 12);      // up a fifth on the in breath
      for (const [o, m] of v) { o.frequency.cancelScheduledValues(t); o.frequency.setValueAtTime(hz(from) * m, t); o.frequency.linearRampToValueAtTime(hz(to) * m, t + len); }
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(from === to ? .05 : .2, t, .5);
    },
    end() { const t = audio.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .4); for (const [o] of v) o.stop(t + 2.5); },
  };
}
async function runBreathe() {
  const me = breathing = { stop: false }, [, , phases] = breathKind(), total = (settings.brLen ?? 2) * 60;
  const pulse = settings.pulse, own = Boolean(settings.breath), useLamp = () => deck.online && deck.ready && !work.busy && !colourBusy && lampLevel() > 0;
  $('#breathe').classList.add('run'); $('#brGo').textContent = 'Stop';
  const tone = settings.brTone !== false ? breathTone() : null;
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim */ }
  if ((pulse || own) && deck.online) await setPulse(null);
  const fading = $('#swShift').classList.contains('on');      // the table's own fading would fight the breath
  if (fading && deck.online) try { await sendShift(false); } catch { /* breathe anyway */ }
  let levels = 0, misses = 0, lastMiss = '';
  const why = () => !deck.online ? 'Table not connected' : work.busy ? 'The light joins in when the upload is done' : deck.now?.lamp === 0 || !lampLevel() ? 'Turn the light up to see it on the table' : colourBusy ? 'Waiting for the colour to change' : misses > 8 && misses > levels ? 'The table is not answering' : '';
  const whole = phases.reduce((n, p) => n + p[1], 0), length = Math.max(1, Math.round(total / whole)) * whole;      // always ends on a finished breath
  for (let k = 3; k > 0 && !me.stop; k--) { $('#brWord').textContent = 'Get comfortable'; $('#brNum').textContent = k; await sleep(1000); }
  const began = performance.now();
  let last = -1, sent = -1, sending = false, touched = false;
  while (!me.stop) {
    const t = (performance.now() - began) / 1000;
    if (t >= length) break;
    const b = breathAt(phases, t);
    if (b.i !== last) {
      last = b.i;
      $('#brWord').textContent = b.word;
      tone?.phase(phases.at(b.i - 1)[2], phases[b.i][2], phases[b.i][1]);
      if (settings.brBuzz) navigator.vibrate?.(35);
    }
    $('#brNum').textContent = b.left;
    const left = Math.ceil(length - t); $('#brLeft').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    paintBreath(b.full);
    const hint = why(); if ($('#brHint').textContent !== hint) $('#brHint').textContent = hint;
    // The lamp is sent without waiting, so a slow link never drags the breath.
    if (!sending && useLamp()) {
      // Sent a little ahead, for the time it takes to reach the lamp.
      const v = Math.max(1, Math.round(lampLevel() * (.05 + .95 * breathAt(phases, Math.min(length - .01, t + .22)).full ** 1.5)));
      if (v !== sent) { sending = touched = true; sent = v; showLevel(v); deck.send(say.lamp(v)).then(() => { levels++; }, e => { misses++; lastMiss = e.message; }).finally(() => setTimeout(() => { sending = false; }, 60)); }
    }
    await new Promise(q => document.hidden ? setTimeout(q, 250) : requestAnimationFrame(q));
  }
  tone?.end();
  try { lock?.release(); } catch { /* already gone */ }
  const done = !me.stop;
  if (breathing === me) breathing = null;
  while (sending) await sleep(30);
  deck.note('LIGHT', `breathe: ${levels} levels sent, ${misses} failed ${lastMiss}`);
  $('#brHint').textContent = '';
  if (touched) await restLamp();
  if (fading && deck.online) try { await sendShift(true); } catch { /* the switch still shows it */ }
  if ((pulse && pulse !== 'music') || own) await setPulse(own ? 'own' : pulse);
  if (!$('#breathe').classList.contains('hidden') && !breathing) { openBreathe(); if (done) { $('#brWord').textContent = 'Nicely done'; $('#brGo').textContent = 'Again'; } }
}
$('#btnBreathe').addEventListener('click', openBreathe);
$('#brClose').addEventListener('click', closeBreathe);
$('#brGo').addEventListener('click', () => { if (breathing) breathing.stop = true; else runBreathe(); });
onFlip($('#brTone'), settings.brTone !== false, on => keep({ brTone: on }));
onFlip($('#brBuzz'), Boolean(settings.brBuzz), on => keep({ brBuzz: on }));

// ======== sand diary
// Every finished picture, with the day it was drawn, your photo and a few words.
const diaryTx = (mode, fn) => use('diary', mode, fn);
const isDay = d => d && Number.isFinite(d.id) && typeof d.name === 'string' && ['img', 'photo'].every(k => !d[k] || /^(data:image\/(jpeg|webp|png);base64,|\.\/gallery\/[\w-]+\.jpg)/.test(d[k]));
const allDays = async () => { try { return (await diaryTx('readonly', st => st.getAll())).sort((a, b) => b.id - a.id); } catch { return []; } };
const DULL = /^(clean|erase|clear|reset|wipe)\b/i;
async function addDay(slot, at = Date.now()) {
  const rec = known(slot), name = rec?.name || `Pattern ${slot}`, days = await allDays();
  if (DULL.test(name) || days.some(d => d.slot === slot && Math.abs(at - d.id) < 30 * 60000)) return;
  let img = picOf(rec);
    if (rec?.geometry && !img) { const c = make('canvas', { width: 480, height: 480 }); lineDrawing(c, pathOf(rec).xy); img = c.toDataURL('image/webp', .8); }
  // A photo already used as this pattern's picture was of an earlier drawing.
  await diaryTx('readwrite', st => st.put({ id: at, slot, name, img }));
  showDiary();
}
// Notice when a drawing ends. The last sighting is kept, so one that ended while
// the app was closed is written down when the table is next seen.
let seenSave = 0, seenNow = null;
function watchFinish(s) {
  if (SLOTS.includes(s.id)) return;
  const was = seenNow || settings.drawing, p = s.done ?? 0, now = Date.now();
  if (s.motion === 1 && s.id) {
    if (was && was.slot !== s.id) { ended(was, now); if (seenNow && was.p >= 9300) buzz(was.slot); }      // straight on to the next
    if (was?.slot === s.id && p < was.p - 2000) ended(was, now);        // the same one, started over
    seenNow = { slot: s.id, p, at: now };
    if (!was || was.slot !== s.id || now - seenSave > 20000 || p < was.p) { seenSave = now; keep({ drawing: seenNow }); }
  } else if (was && !s.id) { ended(was, now); if (was.p >= 9300) buzz(was.slot); seenNow = null; keep({ drawing: null }); }
}
// Finished, or skipped? Nearly done when last seen counts, and so does having had
// enough time since then at the pace it needs even at full speed.
function ended(was, now) {
  const rec = shelf.find(q => q.slot === was.slot), full = drawMins(rec);
  const gone = (now - was.at) / 60000;
  if (was.p >= 9300 || (gone > 5 && gone >= full * (1 - was.p / 10000) * .8)) addDay(was.slot, now).catch(() => {});
}
deck.addEventListener('now', e => watchFinish(e.detail));
const readPhoto = file => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => { const k = Math.min(1, 1200 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .84)); };
  i.onerror = () => { URL.revokeObjectURL(u); no(new Error('That photo could not be opened')); };
  i.src = u;
});
let dayFor = null;
const pickDayPhoto = id => { dayFor = id; $('#diaryPhoto').click(); };
$('#diaryPhoto').addEventListener('change', async () => {
  const f = $('#diaryPhoto').files[0], id = dayFor;
  $('#diaryPhoto').value = '';
  if (!f) return;
  try {
    const photo = await readPhoto(f), days = await allDays();
    const d = id === null ? { id: f.lastModified && f.lastModified < Date.now() ? f.lastModified : Date.now(), slot: null, name: 'My picture', img: null } : days.find(x => x.id === id);
    if (!d) return;
    while (id === null && days.some(x => x.id === d.id)) d.id++;
    d.photo = photo;
    await diaryTx('readwrite', st => st.put({ ...d, at: Date.now() }));
    await showDiary();
    if (id === null) daySheet(d); else hint('Photo added');
  } catch (e) { oops(e); }
});
const dayText = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
async function showDiary() {
  const days = await allDays(), n = days.length;
  if (n) $('#diaryCover').src = days[0].photo || days[0].img || './gallery/temple-elephant.jpg';
  $('#diaryNote').textContent = n ? `${n} picture${n === 1 ? '' : 's'} so far. Tap one to add your photo or a few words.` : 'When a picture finishes, it is saved here with the date. Tap Add to put in photos of ones you have already made.';
  const groups = new Map();
  for (const d of days) { const k = new Date(d.id).toLocaleDateString([], { month: 'long', year: 'numeric' }); groups.set(k, [...(groups.get(k) || []), d]); }
  $('#diaryList').replaceChildren(...[...groups].flatMap(([month, list]) => {
    const h = document.createElement('div'), g = document.createElement('div');
    h.className = 'dmonth'; h.textContent = month; g.className = 'dgrid';
    g.append(...list.map(d => {
      const b = document.createElement('button'), pic = document.createElement(d.photo || d.img ? 'img' : 'div'), nm = document.createElement('b'), when = document.createElement('span');
      if (d.photo || d.img) { pic.src = d.photo || d.img; pic.alt = ''; pic.loading = 'lazy'; if (d.photo) pic.className = 'shot'; } else pic.className = 'ph';
      nm.textContent = d.name; when.textContent = d.note ? `${dayText(d.id)}. ${d.note.slice(0, 40)}` : dayText(d.id);
      b.append(pic, nm, when); b.addEventListener('click', () => daySheet(d)); return b;
    }));
    return [h, g];
  }));
}
function daySheet(d) {
  panel(dayText(d.id), body => {
    body.innerHTML = `<img alt="" id="dyPic" style="display:block;width:100%;max-height:46vh;object-fit:contain;border-radius:18px;margin-bottom:14px">
      <button class="chip hidden" id="dyDeep" style="display:block;margin:0 auto 14px">Show the grooves</button>
      <label class="fld"><span>Name</span><input type="text" id="dyName" maxlength="60"></label>
      <label class="fld"><span>A few words</span><input type="text" id="dyNote" maxlength="200" placeholder="What was going on that day"></label>
      <button class="btn full" id="dyPhoto" style="margin-bottom:8px"></button>
      <button class="btn full hidden" id="dyPlay" style="margin-bottom:8px">Draw it again</button>
      <button class="btn ghost full danger" id="dyDel">Remove from the diary</button>`;
    const src = d.photo || d.img; $('#dyPic').classList.toggle('hidden', !src); if (src) $('#dyPic').src = src;
    $('#dyDeep').classList.toggle('hidden', !d.photo);
    let deep = null;                      // only shown, never kept: the photo itself stays as it was
    $('#dyDeep').addEventListener('click', () => {
      const on = $('#dyDeep').classList.toggle('on'), pic = $('#dyPic');
      try { deep ||= grooves(pic).toDataURL('image/jpeg', .85); pic.src = on ? deep : d.photo; } catch { hint('That photo could not be worked on', true); }
      $('#dyDeep').textContent = on ? 'Show the photo' : 'Show the grooves';
    });
    $('#dyName').value = d.name; $('#dyNote').value = d.note || '';
    const save = async o => { Object.assign(d, o); await diaryTx('readwrite', st => st.put({ ...d, at: Date.now() })); showDiary(); };
    $('#dyName').addEventListener('change', e => save({ name: e.target.value.trim() || d.name }));
    $('#dyNote').addEventListener('change', e => save({ note: e.target.value.trim() }));
    $('#dyPhoto').textContent = d.photo ? 'Change the photo' : 'Add a photo';
    $('#dyPhoto').addEventListener('click', () => { shut(); pickDayPhoto(d.id); });
    if (d.slot && deck.online && deck.slots.includes(d.slot) && (d.slot < OWN_FROM || nameOf(d.slot) === d.name)) { $('#dyPlay').classList.remove('hidden'); $('#dyPlay').addEventListener('click', () => { shut(); playSlot(d.slot); go('table'); }); }
    $('#dyDel').addEventListener('click', async () => {
      shut();
      if (!await sure('Remove this day?', `\u201c${d.name}\u201d and its photo will be removed from the diary.`, 'Remove')) return;
      await diaryTx('readwrite', st => st.delete(d.id)); gone(settings, `d:${d.id}`); keep({}); showDiary();
    });
  });
}
$('#btnDiary').addEventListener('click', () => { go('diary'); showDiary(); });
$('#btnDiaryAdd').addEventListener('click', () => pickDayPhoto(null));
setTimeout(showDiary, 0);

// ======== evening
// One tap: a playlist, a warm lamp and a sound. Near bedtime the phone dims both,
// and at bedtime the light goes out and the ball stops. Everything is worked out
// from the clock, so if the phone naps for a while the lamp still lands right.
const EVE = { list: 'r:0', color: [255, 120, 40], level: 45, slow: true, sound: 1, bed: '22:30', fade: 30, stop: true };
const EVE_COLOURS = [['Amber', [255, 120, 40]], ['Candle', [255, 80, 15]], ['Rose', [255, 70, 90]], ['Lavender', [150, 90, 255]], ['Moonlight', [120, 160, 255]]];
const eveSet = () => ({ ...EVE, ...(settings.eveSet || {}) });
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function bedtime(hm, now = new Date()) {
  const [h, m] = hm.split(':').map(Number), d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const eveListName = k => k === 'keep' ? 'whatever is drawing now' : k.startsWith('r:') ? READY[k.slice(2)]?.[0] || READY[0][0] : listTitle(k.slice(2));
// The pictures of the chosen list that are really on the table.
async function eveIds(key) {
  if (key.startsWith('l:')) return (deck.lists || []).find(l => l.name === key.slice(2))?.ids || [];
  await loadGallery();
  return (READY[key.slice(2)] || READY[0])[2].map(x => typeof x === 'number' ? x : slotFor(`g:${x}`, galItems?.find(g => g.id === x)?.name)).filter(x => deck.slots.includes(x));
}
function setDim(v) { dim = v; if (master) master.gain.value = volume(); }
let eveBusy = false, eveLooping = false;
function showEveBan() {
  const e = settings.eve, ban = $('#eveBan'), on = Boolean(e?.on), calm = !e && Boolean(settings.calm);
  ban.classList.toggle('hidden', !e && !calm);
  if (!e && !calm) return;
  ban.querySelector('span').textContent = on ? `Lights out at ${clock(e.end)}` : calm ? 'Calm mode is on' : eveBusy ? 'Waking up\u2026' : e?.late ? 'The evening did not finish' : 'Asleep';
  const b = ban.querySelector('button');
  b.textContent = on || calm ? 'Open' : 'Wake it up';
  b.classList.toggle('hidden', eveBusy && !on);
  b.disabled = eveBusy;
  b.onclick = () => on || calm ? go('evening') : $('#btnEve').click();
}
function showEve() {
  const e = settings.eve, c = eveSet(), btn = $('#btnEve'), note = $('#eveNote'), on = Boolean(e?.on);
  setTimeout(showEveBan, 0);
  $('#btnEveSet').classList.toggle('hidden', on || Boolean(e?.before));
  $('#btnEveMore').classList.toggle('hidden', !on);
  $('#eveBar').classList.toggle('hidden', !on);
  $('#napCard').classList.toggle('hidden', on || Boolean(e?.before));
  $('#btnNap').disabled = eveBusy || !deck.online;
  $('#swCalm').disabled = on;
  btn.classList.toggle('primary', !on);
  btn.disabled = eveBusy || (!on && !deck.online);
  if (on) {
    btn.textContent = 'End it now';
    const now = Date.now(), from = e.end - e.fade * 60000;
    note.textContent = !deck.online ? 'Waiting for the table to reconnect.' : now < from ? `Starts dimming at ${clock(from)}. Lights out at ${clock(e.end)}.` : `Dimming now. Lights out at ${clock(e.end)}.`;
    $('#eveBar i').style.width = `${Math.max(0, Math.min(1, (now - e.start) / (e.end - e.start))) * 100}%`;
  } else if (e?.before) {
    btn.textContent = e.before.playing !== undefined ? 'Wake it up' : 'Turn the light back on';
    note.textContent = e.late ? 'Your phone went to sleep before bedtime, so the evening did not finish.' : e.before.playing !== undefined ? 'Asleep. Waking it brings back the light and carries on with the picture.' : 'Lights out. Good night.';
  } else {
    btn.textContent = eveBusy ? 'Starting\u2026' : deck.online ? 'Start the evening' : 'Connect to start the evening';
    note.textContent = `${eveListName(c.list)[0].toUpperCase()}${eveListName(c.list).slice(1)}, ${SOUNDS[c.sound][1] ? SOUNDS[c.sound][0].toLowerCase() : 'no sound'}, lights out at ${clock(bedtime(c.bed))}.${c.list === 'keep' ? '' : ' Starting clears the picture in the sand.'}`.replace('..', '.');
  }
}
const eveDim = (e, now = Date.now()) => Math.max(0, Math.min(1, (e.end - now) / (e.fade * 60000)));
async function eveLoop() {
  if (eveLooping) return;
  eveLooping = true;
  let sent = -1;
  while (settings.eve?.on) {
    const e = settings.eve, now = Date.now();
    showEve();
    if (now > e.end + 2 * 3600000) {              // woke up long after: leave the table alone
      setDim(1); keep({ eve: { on: false, before: e.before, late: true } }); break;
    }
    if (deck.online && deck.ready && !work.busy) {
      if (now >= e.end) { await lightsOut(e); break; }
      // Dimmed evenly to the eye, never quite dark before bedtime.
      setDim(Math.max(.02, eveDim(e, now) ** 1.6));
      const v = Math.max(1, Math.round(lampLevel()));
      if (!settings.pulse && dim < 1 && v !== sent) { try { await deck.send(say.lamp(v)); sent = v; if (!document.hidden) showLevel(v); } catch { /* next time round */ } }
      if (dim === 1 && sent !== -1) { if (!settings.pulse) try { await deck.send(say.lamp(v)); if (!document.hidden) showLevel(v); } catch { continue; } sent = -1; }      // more time: back up to where it was
    }
    await tick(Math.min(5000, Math.max(250, e.end - Date.now())), false);
  }
  eveLooping = false;
  if (!settings.eve?.on && !settings.pulse) keepAwake(false);
  showEve();
}
async function lightsOut(e) {
  // A nap keeps its place in the playlist; the end of an evening does not.
  if (settings.run) { if (e.before?.playing !== undefined) setRun({ asleep: true }); else if (e.stop) stopRun(); }
  if (settings.pulse || settings.breath) await setPulse(null);
  if (e.stop) try {
    await deck.look();
    for (let k = 0; k < 2 && deck.now?.motion === 1; k++) { await deck.playPause(); await tick(700, false); await deck.look(); }
  } catch { /* the light still goes out */ }
  setDim(0);
  for (let k = 0; k < 3; k++) { try { await deck.ask(say.lamp(0), 'lights out'); break; } catch { await tick(1500, false); } }
  showLevel(0);
  setSound(0);
  keep({ eve: { on: false, before: e.before } });
}
async function softColour(rgb) {
  try { await deck.colour(rgb); } catch (e) { if (!deck.online) throw e; hint('The colour did not take, everything else did', true); }
}
async function eveRestore(before) {
  setDim(1);
  if (settings.run?.asleep) setRun({ asleep: false });
  keep({ eve: null });
  if (!before) return;
  await deck.speed(before.speed); showSlider('#sldSpeed', before.speed);
  // Light first: a colour the table will not take must never leave it dark.
  await deck.lamp(before.level); showSlider('#sldLamp', before.level);
  if (before.rgb) await softColour([before.rgb.r, before.rgb.g, before.rgb.b]);
  if (before.shifting) { flip($('#swShift'), true); await sendShift(true); }
  if (before.playing) { await deck.look(); if (deck.now && deck.now.motion !== 1) await deck.playPause(); }      // carry on with the picture
}
async function startEvening() {
  const c = eveSet(), end = bedtime(c.bed), s = deck.now;
  if (end - Date.now() > 8 * 3600000) { hint(`${clock(end)} is more than 8 hours away. Tap Change to pick another time`, true); return; }
  if (!idle()) return;
  const ids = c.list === 'keep' ? null : await eveIds(c.list);
  if (ids) stopRun();
  if (ids && !ids.length) { hint('None of those pictures are on the table yet. Tap Change to pick another list', true); return; }
  eveBusy = true; showEve();
  setSound(c.sound);                          // straight away, while the tap still counts for the browser
  openAudio();
  const before = settings.calm || { speed: Number($('#sldSpeed').value), level: s?.lamp || Number($('#sldLamp').value) || 60, rgb: s?.rgb || null, shifting: $('#swShift').classList.contains('on') };
  try {
    if (settings.calm) { keep({ calm: null }); flip($('#swCalm'), false); }
    await deck.holdStill();
    if (deck.light) deck.light.fade = false;
    flip($('#swShift'), false);
    await deck.lamp(c.level); showSlider('#sldLamp', c.level);
    await softColour(c.color);
    if (c.slow) { await deck.speed(CALM.speed); showSlider('#sldSpeed', CALM.speed); }
    if (ids) {
      const name = c.list.startsWith('l:') ? c.list.slice(2) : EVE_LIST;
      if (!c.list.startsWith('l:')) {
        const now = (deck.lists || []).find(l => l.name === name)?.ids || [];
        if (now.join() !== ids.join()) { await deck.saveList(name, ids); await sleep(400); }
      }
      await deck.drive({ random: false, carryOn: true });
      await deck.playList(name);
    }
    keep({ eve: { on: true, start: Date.now(), end, fade: Math.min(c.fade, (end - Date.now()) / 60000), stop: c.stop, before } });
    keepAwake(true);
    eveLoop();
  } catch (e) { hint(`The evening did not start. ${e.message}`, true); setSound(0); eveRestore(before).catch(() => {}); }
  finally { eveBusy = false; showEve(); }
}
$('#btnEve').addEventListener('click', async () => {
  const e = settings.eve;
  if (!e) { startEvening(); return; }
  if (!deck.online) {
    if (e.on) { setDim(1); setSound(0); keep({ eve: { on: false, before: e.before } }); showEve(); } else hint('Connect to the table first', true);
    return;
  }
  const btn = $('#btnEve');
  eveBusy = true; btn.disabled = true; btn.textContent = e.on ? 'Ending\u2026' : 'Waking up\u2026'; showEveBan();
  try { if (e.on) setSound(0); keep({ eve: { on: false, before: e.before } }); await eveRestore(e.before); }
  catch (x) { keep({ eve: { on: false, before: e.before } }); hint(x.message, true); }
  finally { eveBusy = false; showEve(); }
});
// Light off, ball stopped, sound off, straight away. The same button that ends an
// evening brings it all back.
$('#btnNap').addEventListener('click', async () => {
  if (!deck.online || eveBusy) return;
  if (!idle()) return;
  const s = deck.now;
  eveBusy = true; showEve();
  const before = settings.calm || { speed: Number($('#sldSpeed').value), level: s?.lamp || Number($('#sldLamp').value) || 60, rgb: s?.rgb || null, shifting: $('#swShift').classList.contains('on') };
  before.playing = s?.motion === 1 && Boolean(s?.id);
  try {
    if (settings.calm) { keep({ calm: null }); flip($('#swCalm'), false); }
    if (before.shifting) { await deck.holdStill(); flip($('#swShift'), false); }
    await lightsOut({ stop: true, before });
  } catch (e) { oops(e); }
  finally { eveBusy = false; if (!settings.pulse) keepAwake(false); showEve(); }
});
$('#btnEveMore').addEventListener('click', () => {
  const e = settings.eve;
  if (!e?.on) return;
  keep({ eve: { ...e, end: e.end + 15 * 60000, fade: Math.max(15, e.fade) } });
  showEve(); hint(`Lights out at ${clock(settings.eve.end)}`);
});
$('#btnEveSet').addEventListener('click', () => panel('Evening', body => {
  const c = eveSet(), change = o => { keep({ eveSet: { ...eveSet(), ...o } }); showEve(); };
  body.innerHTML = `<label class="fld"><span>Play</span><select id="evList"></select></label>
    <label class="fld"><span>Sound</span><select id="evSound"></select></label>
    <div class="fld"><span>Light</span><div class="seg" id="evCol"></div></div>
    <div class="sl"><div class="top"><b>Brightness to start</b><span id="evLevelVal"></span></div><input type="range" id="evLevel" min="10" max="100" step="5"></div>
    <label class="fld"><span>Lights out at</span><input type="time" id="evBed" style="width:100%;min-height:48px;padding:0 12px;border-radius:14px;border:1px solid var(--line2);background:var(--bg2);color:var(--text);font:inherit;color-scheme:dark"></label>
    <div class="fld"><span>Dim slowly over</span><div class="seg" id="evFade"></div></div>
    <div class="toggle"><div><b>Slow ball</b><div class="tiny">Quieter, and pictures last longer</div></div><button class="sw" id="evSlow"></button></div>
    <div class="toggle"><div><b>Stop the ball at lights out</b><div class="tiny">Off means it keeps drawing in the dark</div></div><button class="sw" id="evStop"></button></div>
    <div class="note" style="margin:10px 0 14px">Your phone does the dimming, so leave it near the table and plugged in if you can.</div>
    <button class="btn primary full" id="evDone">Done</button>`;
  const opt = (sel, list, now) => { for (const [v, t] of list) { const o = document.createElement('option'); o.value = v; o.textContent = t; $(sel).appendChild(o); } $(sel).value = now; if ($(sel).selectedIndex < 0) $(sel).selectedIndex = 0; };
  const lost = c.list.startsWith('l:') && !deck.names.includes(c.list.slice(2));
  opt('#evList', [...(lost ? [[c.list, `${listTitle(c.list.slice(2))} (${deck.online ? 'not on the table any more' : 'connect to see your playlists'})`]] : []), ...deck.names.filter(n => n !== EVE_LIST).map(n => [`l:${n}`, listTitle(n)]), ...READY.map(([n], i) => [`r:${i}`, n]), ['keep', 'Keep drawing what is on now']], c.list);
  opt('#evSound', SOUNDS.map(([n, k], i) => [String(i), k ? n : 'No sound']), String(c.sound));
  const seg = (sel, list, now, fn) => $(sel).replaceChildren(...list.map(([t, v]) => {
    const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', String(v) === String(now));
    b.addEventListener('click', () => { $(sel).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(v); });
    return b;
  }));
  seg('#evCol', EVE_COLOURS, c.color, v => change({ color: v }));
  seg('#evFade', [['10 min', 10], ['30 min', 30], ['1 hour', 60]], c.fade, v => change({ fade: v }));
  $('#evList').addEventListener('change', e => change({ list: e.target.value }));
  $('#evSound').addEventListener('change', e => change({ sound: Number(e.target.value) }));
  $('#evBed').value = c.bed; $('#evBed').addEventListener('change', e => e.target.value && change({ bed: e.target.value }));
  $('#evLevel').value = c.level; onSlide('#evLevel', '#evLevelVal', v => `${v}%`, v => change({ level: v }));
  onFlip($('#evSlow'), c.slow, on => change({ slow: on }));
  onFlip($('#evStop'), c.stop, on => change({ stop: on }));
  $('#evDone').addEventListener('click', shut);
}));
deck.addEventListener('link', showEve);
deck.addEventListener('lists', showEve);
if (settings.eve?.on) setTimeout(eveLoop, 0);
setTimeout(showEve, 0);

// ======== sleep at night

const toMin = v => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
let schedEdited = false;
function showSched(on) {
  flip($('#swSched'), on);
  $('#schedTimes').classList.toggle('hidden', !on);
}
function schedSay(t) { $('#schedNote').textContent = t; $('#schedNote').classList.toggle('hidden', !t); }
const schedEdit = () => { schedEdited = true; $('#btnSched').classList.remove('hidden'); schedSay('Not saved yet.'); };
onFlip($('#swSched'), false, async on => { showSched(on); schedEdit(); });
['#schedWake', '#schedSleep'].forEach(id => $(id).addEventListener('input', schedEdit));
deck.addEventListener('hours', e => {
  if (schedEdited) return;
  const on = deck.hours.filter(d => d.on), first = on[0];
  showSched(on.length > 0);
  if (!first) { schedSay(''); return; }
  $('#schedWake').value = toTime(first.start); $('#schedSleep').value = toTime(first.end);
  const same = on.length === 7 && on.every(d => d.start === first.start && d.end === first.end);
  schedSay(same ? 'Saved on the table, every day.' : 'Your table has different times on different days. Saving here uses the same times every day.');
});
$('#btnSched').addEventListener('click', async () => {
  if (!linked()) return;
  if (!idle()) return;
  const on = $('#swSched').classList.contains('on'), start = toMin($('#schedWake').value || '08:00');
  const end = toMin($('#schedSleep').value || '22:30') || 23 * 60 + 59;     // midnight is the end of the day
  if (on && end <= start) { schedSay('The table can only sleep before midnight, so the sleep time has to be later in the day than the wake time. Try 11:59 PM.'); return; }
  const btn = $('#btnSched');
  btn.disabled = true;
  schedSay('Saving…');
  try {
    const ok = await deck.setHours(Array.from({ length: 7 }, () => on ? { on, start, end } : { on: false, start: 720, end: 720 }));
    if (!ok) { schedSay('The table did not confirm it. Try again.'); return; }
    schedEdited = false;
    btn.classList.add('hidden');
    schedSay(on ? 'Saved on the table, every day.' : 'Schedule cleared.');
  } catch (e) { schedSay(e.message); }
  finally { btn.disabled = false; }
});
// ======== studio

let galPick = 0;     // bumps on every choice, so a slow download cannot replace a newer one

const shapePick = $('#shapePick');
shapePick.append(...Object.entries(SHAPES).map(([key, s]) => new Option(s.name, key)));
function showKnobs() {
  const s = SHAPES[shapePick.value];
  $('#shapeAbout').textContent = s.about;
  $('#shapeKnobs').replaceChildren(...Object.entries(s.knobs).map(([key, [label, min, max, first, step = 1]]) => {
    const says = make('span', { textContent: first }), bar = make('input', { type: 'range' });
    Object.assign(bar, { min, max, step, value: first }); bar.dataset.knob = key;
    bar.addEventListener('input', () => { says.textContent = bar.value; buildSoon(); });
    return make('div', { className: 'sl' }, make('div', { className: 'top' }, make('b', { textContent: label }), says), bar);
  }));
  named($('#shapeKnobs'));
  $('#workName').value = s.name;
  buildSoon();
}
shapePick.addEventListener('change', showKnobs);
const knobs = () => Object.fromEntries($$('#shapeKnobs input').map(i => [i.dataset.knob, +i.value]));

// Which card belongs to which way of making something. Messages and drawings have a picture of their own.
const CARDS = { generator: '#panelGenerator', gallery: '#panelGallery', message: '#panelMessage', draw: '#panelDraw', logo: '#panelLogo', file: '#panelFile', image: '#panelFile' };
const FILES = {
  file: ['Pattern file', 'Choose a file', 'A .thr sand table file, or a line drawing saved as SVG', '.thr,.txt,.svg,text/plain,image/svg+xml'],
  image: ['Photo', 'Choose a photo', 'One clear subject, close up, comes out best', 'image/*'],
};
$$('#srcSeg button').forEach(b => b.addEventListener('click', () => {
  const src = b.dataset.src, file = FILES[src];
  $('#v-studio').classList.remove('home');
  $$('#srcSeg button').forEach(x => flip(x, x === b));
  $$('#galGrid .tile').forEach(t => t.classList.remove('playing'));
  galPick++;
  work = { source: src, sourceName: '', rows: null, points: null, busy: work.busy };
  $('#workName').value = '';              // the last thing's name does not belong to this one
  nextSpot();
  for (const id of new Set(Object.values(CARDS))) $(id).classList.toggle('hidden', id !== CARDS[src]);
  $('#tray').classList.toggle('hidden', src === 'message' || src === 'draw' || src === 'logo');
  $('#photoKnobs').classList.toggle('hidden', src !== 'image');
  $('#linkRow').classList.toggle('hidden', work.source !== 'file');
  if (file) { [$('#fileTitle').textContent, $('#fileAsk').textContent, $('#fileHelp').textContent, $('#pickFile').accept] = file; $('#pickFile').value = ''; $('#fileSays').textContent = ''; $('#workName').value = ''; }
  ({ generator: showKnobs, gallery: loadGallery, message: queueMessage, draw: drawChanged, logo: logoSoon, image: () => { if (photo) photoAgain(); } })[src]?.();
  showTray(); showSize(); freeButtons();
}));


// ---- gallery. Files live in gallery/ and are only fetched when asked for.
let galItems = null;
let galLoading = null;
// Where each design belongs, and which ones are two versions of the same thing.
const GROUPS = [
  ['Animals', 'temple-elephant ram mountain-ram wild-horse fox lion tiger great-owl night-owl eagle peacock hummingbird howling-wolf bear sleeping-fox rubber-duck frog elephant-and-balloon cat-and-moon night-cat two-swans penguin dinosaur butterfly dragonfly bumblebee coiled-snake hare stag moose snail swallow owl-and-moon puppy robin'],
  ['Sea', 'spiral-shell octopus seahorse sea-turtle little-turtle two-koi whale-tail dolphin crab jellyfish nautilus great-wave surf beach-sunset tall-ship sailboat lighthouse anchor kraken loon turtle-from-above tide happy-whale two-dolphins'],
  ['Flowers', 'rose blossom lotus-wheel golden-bloom sunflower tree-of-life bonsai tulips'],
  ['Love', 'love-tree two-birds linked-hearts forever heart-mandala echo-of-a-heart heartbeat'],
  ['Patterns', 'mandala lotus-mandala sun-mandala eight-point-star rose-window dahlia kaleidoscope celtic-wreath labyrinth vortex pinwheel whirling-square whirling-triangle two-stones hill-map silk woven-petals triangles-in-triangles flowsnake trefoil-knot yin-yang honeycomb'],
  ['Places', 'skyline castle volcano mountain-lake palm-island campsite desert-cactus moonlit-dunes balanced-stones mushroom-house canoe pines cabin'],
  ['Sky', 'sun-and-moon rocket astronaut ringed-planet crescent-moon hot-air-balloon paper-plane good-morning-sun cratered-moon saturn'],
  ['Seasons', 'maple-leaf snow-crystal snowman christmas-tree pumpkin acorn'],
  ['Things', 'guitar music steam-train old-car bicycle hourglass hockey pineapple chess-king chess-queen chess-knight coffee-cup compass-rose giant-eye feather potted-cactus lantern stick-and-puck teapot camera pickup-truck cheers'],
  ['Legends', 'dragon phoenix medusa forest-king skull dreamer'],
].map(([n, ids]) => [n, ids.split(' ')]);
const BOLD_OF = { 'temple-elephant': 'elephant-bold', 'great-owl': 'owl-bold' };
const boldOf = it => galItems?.find(x => x.id === (BOLD_OF[it.id] || `${it.id}-bold`)) || null;
let newGroup = 'All';
function renderNew() {
  const items = galItems || [], placed = new Set(), kids = [];
  const isBold = it => /-bold$/.test(it.id) && items.some(x => boldOf(x) === it);
  const lists = [...GROUPS.map(([n, ids]) => [n, ids.map(id => items.find(x => x.id === id)).filter(Boolean)])];
  lists.forEach(([, l]) => l.forEach(it => placed.add(it)));
  const rest = items.filter(it => !placed.has(it) && !isBold(it));
  if (rest.length) lists.push(['More', rest]);
  for (const [name, list] of lists) {
    const h = document.createElement('h3'); h.className = 'ghead'; h.textContent = name; h.dataset.group = name; kids.push(h);
    for (const it of list) {
      const t = galTile(it, viewDesign), b = boldOf(it);
      t.dataset.group = name;
      if (it.group === 'Jan 2') { t.dataset.fresh = ''; t.querySelector('.id').textContent = `New, ${minsOf(it)} min`; }
      if (b) { t.dataset.also = `${b.name}|g:${b.id}`; t.querySelector('.id').textContent = `${it.minutes} min, 2 versions`; }
      kids.push(t);
      // A new bold version of an older design has a picture of its own, shown only among what was just added.
      if (b?.group === 'Jan 2' && it.group !== 'Jan 2') { const n = galTile(b, viewDesign); Object.assign(n.dataset, { group: name, fresh: '', only: '' }); n.querySelector('.id').textContent = `New, ${minsOf(b)} min`; kids.push(n); }
    }
  }
  $('#newGrid').replaceChildren(...kids);
  $('#newGroups').replaceChildren(...['All', 'Just added', ...lists.map(l => l[0])].map(n => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.classList.toggle('on', n === newGroup);
    b.addEventListener('click', () => { newGroup = n; $$('#newGroups .chip').forEach(x => x.classList.toggle('on', x === b)); filterPatterns(); showAll(); }); return b;
  }));
  $('#newInfo').textContent = 'Tap one to see it large. Some come in two versions, detailed and bold.';
}
function galTile(it, onTap) {
  const t = document.createElement('button');
  t.className = 'tile';
  t.dataset.gal = it.id;
  t.innerHTML = '<img alt=""><div class="meta"><div class="nm"></div><div class="id"></div></div>';
  const img = t.querySelector('img');
  img.loading = 'lazy';
  // One retry past any cache, so a dropped download does not leave a blank tile.
  if (!it.img) img.addEventListener('error', () => { img.src = `./gallery/${it.id}.jpg?r=${Date.now()}`; }, { once: true });
  img.src = it.img || `./gallery/${it.id}.jpg`;
  t.querySelector('.nm').textContent = it.name;
  t.querySelector('.id').textContent = `about ${it.minutes} min`;
  t.addEventListener('click', () => onTap(it, t));
  t.appendChild(heartFor((it.thr ? 'm:' : 'g:') + it.id));
  return t;
}
function loadGallery() {
  if (galItems) return Promise.resolve(true);
  return galLoading ||= (async () => {
    try {
      const res = await fetch('./gallery/index.json');
      if (!res.ok) throw new Error('gallery list not found');
      const items = await res.json();
      $('#galGrid').replaceChildren(...items.map(it => galTile(it, pickGallery)));
      $('#galInfo').textContent = 'Tap a picture to load it, then press Upload and play below.';
      galItems = items;
      renderNew();
      showHero();
      filterPatterns();
      return true;
    } catch (e) {
      const m = 'Could not load the designs. Check your internet, then open this tab again.';
      $('#galInfo').textContent = m; $('#newInfo').textContent = m;
      return false;
    } finally { galLoading = null; }
  })();
}

// ---- my pictures. Personal designs, kept in this browser only: the app's web
// page is public, so these are added from a file and never uploaded anywhere.
const mineTx = (mode, fn) => use('pictures', mode, fn);
// Times saved before the speed was measured came out nearly double.
const mineAll = async () => (await mineTx('readonly', b => b.getAll())).map(it => it.timed === 2 || !(it.minutes > 0) ? it : { ...it, minutes: Math.max(1, Math.round(it.minutes * MIN_PER / .27)), timed: 2 }), minePut = it => mineTx('readwrite', b => b.put({ ...it, at: Date.now() }));
async function renderMine() {
  let items = [];
  try { items = await mineAll(); } catch { /* shown as empty */ }
  // Messages share the store but have a section of their own.
  const isMessage = it => /^(msg-|mine-yulia)/.test(it.id);
  const msgs = items.filter(isMessage).sort((a, b) => (b.made || 0) - (a.made || 0));
  items = items.filter(it => !isMessage(it));
  const tiles = msgs.map(it => galTile(it, viewDesign));
  // Messages sent before this section existed are only known by their slot.
  for (const rec of shelf) {
    if (rec.source !== 'message' || !rec.thumb || msgs.some(m => rec.design === `m:${m.id}` || m.name === rec.name)) continue;
    const t = galTile({ id: `slot-${rec.slot}`, name: rec.name, img: rec.thumb, minutes: 0 }, (_, tile) => viewSlot(rec.slot, tile));
    t.querySelector('.id').textContent = 'on the table';
    t.querySelector('.heart').replaceWith(heartFor(`s:${rec.slot}`));
    tiles.push(t);
  }
  $('#msgGrid').replaceChildren(...tiles);
  $('#msgInfo').textContent = tiles.length ? 'Only on this phone. Tap one to draw it again.' : 'Messages you save or send to the table are kept here.';
  $('#mineGrid').replaceChildren(...items.map(it => galTile(it, viewDesign)));
  $('#mineInfo').textContent = items.length
    ? 'Only on this phone. Tap one to put it on the table.'
    : 'Drawings, photos and logos you save in Studio are kept here, only on this device.';
  filterPatterns();
}
$('#btnWriteMsg').addEventListener('click', () => { go('studio'); $('#srcSeg button[data-src=message]').click(); $('#msgText').focus(); });
// ---- draw. Lines are kept in table units, radius 1, y up.
const pad = $('#drawPad'), PAD = 720;
let lines = [], live = null, drawSym = 1, drawBack = null, drawItem = null;
let steps = [], rub = null;               // what the drawing was before each change, and whether a finger takes lines away
const step = () => { steps.push(lines.slice()); if (steps.length > 80) steps.shift(); };
function rubbing(on) { rub = on ? { down: null } : null; $('#btnDrawRub').classList.toggle('on', !!on); $('#btnDrawRub').setAttribute('aria-pressed', !!on); $('#btnDrawRub').textContent = on ? 'Done' : 'Rub out'; if (on) $('#drawNote').textContent = 'Tap a line to take it away.'; }
function rubAt([x, y]) {
  let best = .07, hit = -1;
  lines.forEach((l, i) => { for (const c of drawCopies(l)) for (const q of c) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < best) { best = d; hit = i; } } });
  if (hit < 0) return;
  if (!rub.took) { step(); rub.took = true; }
  lines = lines.filter((_, i) => i !== hit); drawChanged(); if (lines.length) $('#drawNote').textContent = 'Tap a line to take it away.'; else rubbing(false);
}
const LIMIT = .92;                        // keeps the groove off the rim
function drawCopies(line) {
  const turn = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  if (line.sym === 2) return [line.p, line.p.map(([x, y]) => [-x, y])];
  return Array.from({ length: line.sym }, (_, i) => line.p.map(p => turn(p, i * 2 * Math.PI / line.sym)));
}
function paintPad() {
  const g = pad.getContext('2d');
  g.clearRect(0, 0, PAD, PAD);
  if (drawBack) { g.globalAlpha = .55; g.drawImage(drawBack, 0, 0, PAD, PAD); g.globalAlpha = 1; }
  // The faint ring marks how far the ball can draw.
  g.strokeStyle = 'rgba(40,34,26,.25)'; g.lineWidth = 2;
  g.beginPath(); g.arc(PAD / 2, PAD / 2, LIMIT * PAD / 2, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(52,43,30,.85)'; g.lineWidth = .075 * PAD / 2; g.lineCap = g.lineJoin = 'round';
  for (const line of live ? [...lines, live] : lines) for (const c of drawCopies(line)) {
    g.beginPath();
    c.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + 1) * PAD / 2, (1 - y) * PAD / 2));
    if (c.length === 1) g.lineTo((c[0][0] + 1) * PAD / 2 + .1, (1 - c[0][1]) * PAD / 2);
    g.stroke();
  }
  if (liveBall) paintBall(g);
}
function paintBall(g) {
  const [x, y] = liveBall, X = (x + 1) * PAD / 2, Y = (1 - y) * PAD / 2, R = .04 * PAD / 2, f = g.createRadialGradient(X - R * .35, Y - R * .4, R * .1, X, Y, R);
  f.addColorStop(0, '#fff'); f.addColorStop(.45, '#b9c4c6'); f.addColorStop(1, '#46545a');
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = R; g.fillStyle = f; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); g.restore();
  g.strokeStyle = 'rgba(20,60,60,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, R * 2, 0, 7); g.stroke();
}
// Any change to the drawing makes the last result out of date.
function drawChanged() {
  drawItem = null; work.rows = null; work.points = null; work.img = null; work.design = null;
  ['#btnDrawRub', '#btnDrawClear', '#btnDrawShow'].forEach(id => { $(id).disabled = !lines.length; });
  $('#btnDrawUndo').disabled = !steps.length;
  $('#drawPic').classList.add('hidden'); $('#btnDrawSave').classList.add('hidden');
  $('#drawNote').textContent = 'Simple shapes with some space between the lines come out best.';
  freeButtons(); paintPad();
}
function padPoint(e) {
  const b = pad.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 2 - 1, y = 1 - (e.clientY - b.top) / b.height * 2;
  const k = Math.min(1, LIMIT / Math.max(1e-6, Math.hypot(x, y)));
  return [x * k, y * k];
}
pad.addEventListener('pointerdown', e => {
  if (live || (work.busy && !liveRun?.on)) return;         // one finger at a time
  e.preventDefault();
  pad.setPointerCapture(e.pointerId);
  if (rub && !liveRun?.on) { rub.down = e.pointerId; rub.took = false; rubAt(padPoint(e)); return; }
  live = { id: e.pointerId, sym: drawSym, p: [padPoint(e)] };
  if (liveRun?.on) { liveRun.lift(live.p[0]); liveBall = null; }
  paintPad();
});
pad.addEventListener('pointermove', e => {
  if (rub?.down === e.pointerId) { rubAt(padPoint(e)); return; }
  if (!live || e.pointerId !== live.id) return;
  for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const q = padPoint(ev), l = live.p[live.p.length - 1];
    if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .012) { live.p.push(q); if (liveRun?.on) liveRun.add(q); }
  }
  paintPad();
});
const padUp = e => {
  if (rub?.down === e.pointerId) { rub.down = null; return; }
  if (!live || e.pointerId !== live.id) return;
  let p = live.p;
  // A tap is a dot, drawn as a tiny ring so the ball leaves a proper dimple.
  if (p.every(q => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) < .035)) p = Array.from({ length: 17 }, (_, i) => [p[0][0] + .03 * Math.cos(i * Math.PI / 8), p[0][1] + .03 * Math.sin(i * Math.PI / 8)]);
  // Even spacing first: a quick stroke arrives as a few far-apart points, and
  // smoothing those directly would cut its corners off.
  p = p.flatMap((q, i) => {
    if (!i) return [q];
    const o = p[i - 1], n = Math.max(1, Math.round(Math.hypot(q[0] - o[0], q[1] - o[1]) / .012));
    return Array.from({ length: n }, (_, k) => [o[0] + (q[0] - o[0]) * (k + 1) / n, o[1] + (q[1] - o[1]) * (k + 1) / n]);
  });
  // Two light passes take the shake out of a finger without rounding the shape off.
  for (let k = 0; k < 2; k++) p = p.map((q, i) => i && i < p.length - 1 ? [0, 1].map(j => (p[i - 1][j] + 2 * q[j] + p[i + 1][j]) / 4) : q);
  // Ends that nearly meet are meant to: close the shape.
  const a = p[0], z = p[p.length - 1], long = p.length > 25;
  if (long && Math.hypot(a[0] - z[0], a[1] - z[1]) < .07) p.push([...a]);
  step(); lines = [...lines, { sym: live.sym, p }];
  live = null;
  drawChanged();
};
pad.addEventListener('pointerup', padUp);
pad.addEventListener('pointercancel', padUp);
// ---- live drawing (experimental): the table follows the finger a few seconds behind
let liveRun = null, liveBall = null;
// Where the ball is now, worked out from how far the table says it has come, or null when the picture is not known here.
function ballAt() {
  const s = deck.now; if (!s?.id) return null;
  if (SLOTS.includes(s.id)) return liveRun?.pts.at(-1) || null;
  const rec = known(s.id); if (!rec?.geometry) return null;
  const p = pathOf(rec), far = s.done >= 9950 ? 1 : Math.max(0, (s.done || 0) / 10000 - p.behind); let i = p.at.length - 1; while (i > 0 && p.at[i] > far) i--;
  return [p.xy[i * 2], p.xy[i * 2 + 1]];
}
$('#btnLive').addEventListener('click', async () => {
  const btn = $('#btnLive'), note = $('#liveNote');
  if (liveRun?.on) {
    btn.disabled = true; note.textContent = 'Finishing what the table has left…';
    await liveRun.stop(); return;
  }
  if (!linked() || !idle()) return;
  if (settings.eve?.on) { hint('End the evening first', true); return; }
  stopRun();
  liveRun = new LiveDraw(deck, lay, (what, v) => {
    if (what === 'piece') note.textContent = `Drawing live. ${v} piece${v === 1 ? '' : 's'} sent so far. Keep going, or press Stop.`;
    if (what === 'end') {
      work.busy = false; liveBall = null; paintPad(); freeButtons(); if (deck.online) keep({ liveOn: null });
      btn.disabled = false; btn.textContent = 'Draw live on the table (experimental)';
      note.textContent = v ? `Live drawing stopped: ${v.message}` : 'Live drawing finished. The table is back to its usual settings.';
      if (v) hint(v.message, true);
    }
  });
  lines = []; steps = []; rubbing(false); $('#drawSym button[data-n="1"]').click(); drawChanged();      // one line only: no repeats while live
  work.busy = true; freeButtons();
  // The ball waits where it is, so that the dot on the pad stays true.
  if (deck.now?.motion === 1) { await deck.playPause().catch(() => {}); await deck.until(() => deck.now?.motion !== 1, 3000); }
  liveBall = ballAt(); paintPad();
  keep({ liveOn: { carryOn: deck.now?.carryOn !== false }, lastSlot: 0 });
  try {
    await liveRun.start();
    btn.textContent = 'Stop live drawing';
    note.textContent = `Live. Draw slowly on the pad above: the ball is slower than a finger and about 6 seconds behind. It cannot lift, so start each line near where the last one ended.${liveBall ? ' The silver ball shows where the real one is: start there and there is no stray line.' : ''}`;
  } catch (e) { hint(e.message, true); liveRun = null; liveBall = null; paintPad(); work.busy = false; freeButtons(); keep({ liveOn: null }); }
});
// Undo goes back through everything done to the drawing: lines drawn, rubbed out or cleared.
$('#btnDrawUndo').addEventListener('click', () => { if (steps.length) lines = steps.pop(); drawChanged(); });
$('#btnDrawClear').addEventListener('click', () => { step(); lines = []; $('#workName').value = ''; drawChanged(); });
$('#btnDrawRub').addEventListener('click', () => rubbing(!rub));
$$('#drawSym button').forEach(b => b.addEventListener('click', () => {
  drawSym = Number(b.dataset.n);
  $$('#drawSym button').forEach(x => x.classList.toggle('on', x === b));
}));
$('#btnDrawPhoto').addEventListener('click', () => {
  if (drawBack) { drawBack = null; $('#btnDrawPhoto').textContent = 'Trace a photo'; paintPad(); } else $('#drawPhoto').click();
});
$('#drawPhoto').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const bmp = await createImageBitmap(f), side = Math.min(bmp.width, bmp.height);
    const c = document.createElement('canvas'); c.width = c.height = PAD;
    c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, PAD, PAD);
    drawBack = c;
    $('#btnDrawPhoto').textContent = 'Remove photo';
    paintPad();
  } catch { hint('Could not read that photo', true); }
});
$('#btnDrawShow').addEventListener('click', async () => {
  const btn = $('#btnDrawShow'), note = $('#drawNote');
  btn.disabled = true;
  note.textContent = 'Raking…';
  await sleep(30);
  try {
    const all = lines.flatMap(drawCopies);
    const length = all.reduce((t, p) => t + p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0), 0);
    if (length > 60) { note.textContent = 'That is too much for one drawing. Undo a few lines and try again.'; return; }
    const { p, T } = MSG.sketch(all), pic = MSG.sandPicture(p, 420), rows = MSG.rowsOf(p), minutes = Math.round(T * MIN_PER);
    const typed = $('#workName').value.trim(), name = typed && work.source === 'draw' ? typed : `Drawing ${new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
    $('#drawPic').getContext('2d').drawImage(pic, 0, 0);
    $('#drawPic').classList.remove('hidden');
    drawItem = { id: `draw-${Date.now().toString(36)}`, made: Date.now(), name, minutes, timed: 2, strokes: lines.map(l => ({ sym: l.sym, p: l.p.map(q => q.map(v => +v.toFixed(3))) })), img: pic.toDataURL('image/jpeg', .85),
      thr: rows.map(([t, r]) => `${t.toFixed(4)} ${r.toFixed(4)}`).join('\n') };
    work.rows = rows; work.sniff = null; work.sourceName = name; work.img = drawItem.img; work.design = `m:${drawItem.id}`;
    $('#workName').value = name;
    nextSpot();
    note.textContent = `About ${minutes} minutes. Name it below, then press + Play.`
      + (length > 28 ? ' There are a lot of lines here, so close ones may run together.' : '');
    $('#btnDrawSave').classList.remove('hidden'); $('#btnDrawSave').disabled = false;
    build();
  } catch { note.textContent = 'Could not turn that into a pattern. Try undoing the last line.'; }
  finally { btn.disabled = !lines.length; }
});
$('#btnDrawSave').addEventListener('click', async () => {
  if (!drawItem) return;
  try {
    await mineTx('readwrite', st => st.put({ ...drawItem, name: $('#workName').value.trim() || drawItem.name }));
    navigator.storage?.persist?.().catch(() => {});
    await renderMine();
    $('#btnDrawSave').disabled = true;
    hint('Saved in Patterns, under Mine');
  } catch { hint('Could not save that', true); }
});

// ---- logo. A flat picture becomes lines, the owner taps away what is not wanted, and words can go under it.
const logoPad = $('#logoPad');
let logo = null, logoItem = null, logoTimer = null, logoTurn = 0;
// One row of words if it fits, else two. Returns the lines and how low the picture may come.
function logoWords(text) {
  const t = text.trim().replace(/\s+/g, ' '); if (!t) return { lines: [], low: -1 };
  const one = MSG.row(t, -.60, .32); if (one?.length) return { lines: one, low: -.18 };
  let best = null;
  for (let i = 1; i < t.length - 1; i++) if (' -\u2013'.includes(t[i])) {
    const a = t.slice(0, i).replace(/[ \-\u2013]+$/, ''), b = t.slice(i + 1).replace(/^[ \-\u2013]+/, ''), up = MSG.row(a, -.355, .27), down = MSG.row(b, -.745, .27);
    if (up?.length && down?.length && (!best || Math.abs(a.length - b.length) < best.odd)) best = { lines: [...up, ...down], low: .02, odd: Math.abs(a.length - b.length) };
  }
  return best;
}
const badged = () => $('#swLogoBadge').classList.contains('on');
const logoSeen = () => logo ? [...logo.lines.filter((_, i) => !logo.off.includes(i)), ...logo.words] : [];
function logoFit() {                      // what is left fills the table, above the words
  const w = logoWords($('#logoWords').value), move = filling(logo.raw.filter((_, i) => !logo.off.includes(i)), w?.low ?? -1);
  logo.lines = logo.raw.map(l => l.map(move)); logo.words = w?.lines || []; logo.tooLong = !w;
  paintLogo(); logoSoon();
}
function paintLogo() {
  const g = logoPad.getContext('2d'), Z = logoPad.width; g.clearRect(0, 0, Z, Z);
  g.strokeStyle = 'rgba(40,34,26,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(Z / 2, Z / 2, .92 * Z / 2, 0, 7); g.stroke();
  g.lineWidth = .075 * Z / 2; g.lineCap = g.lineJoin = 'round';
  const put = (l, c) => { g.strokeStyle = c; g.beginPath(); l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + 1) * Z / 2, (1 - y) * Z / 2)); g.stroke(); };
  logo?.lines.forEach((l, i) => { if (logo.off.includes(i)) put(l, 'rgb(190,174,139)'); });
  logo?.lines.forEach((l, i) => { if (!logo.off.includes(i)) put(l, 'rgb(70,61,45)'); });
  logo?.words.forEach(l => put(l, 'rgb(112,99,75)'));
  $('#btnLogoUndo').disabled = !logo?.off.length;
}
function logoTrace() {                    // find the lines again; what was tapped away belongs to the old ones
  if (!logo) return;
  try {
    const t = trace(logo.picture, { look: logo.look, detail: $('#logoDetail').value / 100 });
    Object.assign(logo, { raw: t.lines, off: [] });
    $('#logoSays').textContent = 'Tap a line to remove it. Tap it again to bring it back.' + (t.left ? ` ${t.left === 1 ? 'One part was' : `${t.left} parts were`} too small and left out.` : '') + (t.noName ? ' The small words were left out: letters that size cannot be read in sand. You can type your own in Words underneath.' : '') + (t.crowded ? ' This emblem has finer detail than the ball can draw, so you get its outline and the lines that fit.' : '');
  } catch (e) { Object.assign(logo, { raw: [], off: [] }); $('#logoSays').textContent = e.message; }
  logoFit();
}
function logoSoon() {
  clearTimeout(logoTimer); const mine = ++logoTurn;
  work.rows = null; work.points = null; if (work.source === 'logo') freeButtons();
  if (!logoSeen().length) { $('#logoPic').classList.add('hidden'); $('#btnLogoSave').classList.add('hidden'); $('#btnLogoDraw').classList.add('hidden'); $('#logoNote').textContent = ''; return; }
  $('#logoNote').textContent = 'Raking\u2026';
  logoTimer = setTimeout(async () => {
    await sleep(20); if (mine !== logoTurn || work.source !== 'logo') return;
    try {
      const b = badged() && badge(logoSeen()), { p, T } = b ? MSG.relief(b.lift, b.lines) : MSG.sketch(logoSeen()), pic = MSG.sandPicture(p, 420), rows = MSG.rowsOf(p), minutes = Math.round(T * MIN_PER), name = logo.name;
      $('#logoPic').getContext('2d').drawImage(pic, 0, 0); $('#logoPic').classList.remove('hidden');
      logoItem = { id: `logo-${Date.now().toString(36)}`, made: Date.now(), name, minutes, timed: 2, img: pic.toDataURL('image/jpeg', .85), thr: rows.map(([t, r]) => `${t.toFixed(4)} ${r.toFixed(4)}`).join('\n') };
      Object.assign(work, { rows, sniff: null, sourceName: name, img: logoItem.img, design: `m:${logoItem.id}` });
      if (!$('#workName').value.trim()) $('#workName').value = name;
      $('#logoNote').textContent = `About ${minutes} minutes.${logo.tooLong ? ' Those words are too long to read in sand, so they are left out. Try fewer.' : ''}`;
      $('#btnLogoSave').classList.remove('hidden'); $('#btnLogoDraw').classList.remove('hidden'); $('#btnLogoSave').disabled = false;
      build();
    } catch { $('#logoNote').textContent = 'Could not turn that into a pattern. Try removing a few lines.'; }
  }, 350);
}
$('#logoSpot').addEventListener('click', () => $('#logoFile').click());
$('#btnLogoNew').addEventListener('click', () => $('#logoFile').click());
$('#logoFile').addEventListener('change', async e => {
  const [f] = e.target.files; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = url; await i.decode();
    // Some SVG files have no size of their own.
    const c = document.createElement('canvas'), k = 900 / Math.max(i.naturalWidth || 900, i.naturalHeight || 900); c.width = Math.round((i.naturalWidth || 900) * k); c.height = Math.round((i.naturalHeight || 900) * k);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    logo = { picture: c, name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Logo', look: logo?.look || 'auto', raw: [], lines: [], words: [], off: [] };
    $('#workName').value = ''; $('#logoWork').classList.remove('hidden'); $('#logoSpot').classList.add('hidden');
    logoTrace();
  } catch { hint('Could not read that picture', true); } finally { URL.revokeObjectURL(url); }
});
logoPad.addEventListener('click', e => {
  if (!logo) return;
  const r = logoPad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
  let best = .09, hit = -1;
  logo.lines.forEach((l, n) => { for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))), d = Math.hypot(x - a[0] - t * u, y - a[1] - t * v); if (d < best) { best = d; hit = n; } } });
  if (hit < 0) return;
  logo.off = logo.off.includes(hit) ? logo.off.filter(i => i !== hit) : [...logo.off, hit];
  logoFit();
});
$('#btnLogoUndo').addEventListener('click', () => { if (!logo) return; logo.off = logo.off.slice(0, -1); logoFit(); });
$$('#logoLook button').forEach(b => b.addEventListener('click', () => { $$('#logoLook button').forEach(x => x.classList.toggle('on', x === b)); if (logo) { logo.look = b.dataset.n; logoTrace(); } }));
const logoSize = () => { const v = +$('#logoDetail').value; $('#logoDetailVal').textContent = v < 34 ? 'Leave out' : v < 67 ? 'Some' : 'Keep'; };
$('#logoDetail').addEventListener('input', logoSize); $('#logoDetail').addEventListener('change', logoTrace); logoSize();
$('#swLogoBadge').addEventListener('click', () => { $('#swLogoBadge').classList.toggle('on', !badged()); logoSoon(); });
let wordsTimer = null; $('#logoWords').addEventListener('input', () => { clearTimeout(wordsTimer); wordsTimer = setTimeout(() => { if (logo) logoFit(); }, 500); });
$('#btnLogoSave').addEventListener('click', async () => {
  if (!logoItem) return;
  try { await mineTx('readwrite', st => st.put({ ...logoItem, name: $('#workName').value.trim() || logoItem.name })); navigator.storage?.persist?.().catch(() => {}); await renderMine(); $('#btnLogoSave').disabled = true; hint('Saved in Patterns, under Mine'); } catch { hint('Could not save that', true); }
});

const isPicture = it => it && typeof it.id === 'string' && /^[\w-]+$/.test(it.id) && typeof it.name === 'string'
  && typeof it.thr === 'string' && /^data:image\/jpeg;base64,/.test(it.img) && Number.isFinite(it.minutes);
$('#btnAddMine').addEventListener('click', () => $('#mineFile').click());
$('#mineFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    let pack = null;
    try { pack = JSON.parse(await file.text()); } catch { /* reported below */ }
    if (pack?.format !== 'drift-my-pictures' || !Array.isArray(pack.items) || !pack.items.every(isPicture)) {
      throw new Error('That is not a My pictures file');
    }
    await mineTx('readwrite', st => { pack.items.forEach(it => st.put(it)); });
    navigator.storage?.persist?.().catch(() => {});
    await renderMine();
    // Names and pictures for patterns that shipped with the table. Anything the
    // owner already named, photographed or uploaded into a slot is left alone.
    let named = 0;
    for (const b of Array.isArray(pack.slots) ? pack.slots : []) {
      if (!Number.isInteger(b.slot) || b.slot < 1 || b.slot >= OWN_FROM || typeof b.name !== 'string'
        || !/^data:image\/(jpeg|webp);base64,/.test(b.thumb)) continue;
      const rec = shelf.find(x => x.slot === b.slot);
      if (rec?.geometry) continue;
      const own = rec?.name && rec.name !== `Pattern ${b.slot}` && rec.name !== `Slot ${b.slot}`;
      await patterns.put({ source: 'builtin', ...(rec || {}), slot: b.slot, name: own ? rec.name : b.name, thumb: rec?.thumb || b.thumb,
        path: typeof b.path === 'string' && /^[A-Za-z0-9+/=]+$/.test(b.path) ? b.path : rec?.path || null });
      named++;
    }
    if (named) { await readShelf(); drawSlots(); sandAll(); }
    hint(`Added ${pack.items.length} pictures${named ? ` and named ${named} built-in patterns` : ''}`);
  } catch (err) { hint(err.message || 'Could not add that file', true); }
});

let msgItem = null, msgTimer = null, msgSeq = 0;
function queueMessage() {
  clearTimeout(msgTimer);
  msgSeq++;
  msgItem = null; work.rows = null; work.points = null; work.img = null;
  $('#btnMsgSave').disabled = true;
  freeButtons();
  if (!$('#msgText').value.trim()) { $('#msgNote').textContent = 'Type something to see it in sand.'; $('#msgPic').classList.add('hidden'); return; }
  $('#msgNote').textContent = 'Raking…';
  msgTimer = setTimeout(makeMessage, 450);
}
async function makeMessage() {
  const mine = msgSeq, text = $('#msgText').value.trim();
  await sleep(20);                       // let "Raking…" show before the heavy part
  if (mine !== msgSeq || work.source !== 'message') return;
  try {
    const o = msgLook(), { fine } = o, bare = text.replace(/<3|\u2764\ufe0f?|\u2665\ufe0f?/g, '');
    const { text: plain, missing } = fine ? { text: bare, missing: [] } : MSG.clean(bare, o.look === 'small');
    if (!plain.trim()) { $('#msgNote').textContent = 'I can only draw letters, numbers and basic punctuation.'; $('#msgPic').classList.add('hidden'); return; }
    if (fine) { await MSG.loadFont(); if (mine !== msgSeq || work.source !== 'message') return; }
    const { p, T, size } = MSG.path(plain, o);
    const pic = MSG.sandPicture(p, 420), out = $('#msgPic');
    out.getContext('2d').drawImage(pic, 0, 0);
    out.classList.remove('hidden');
    const rows = MSG.rowsOf(p), name = text.replace(/\s+/g, ' ').slice(0, 40), minutes = Math.round(T * MIN_PER);
    // Same words in the same style replace the earlier copy instead of piling up.
    const key = [...`${Object.values(o).join('|')}|${text}`].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
    msgItem = { id: `msg-${key.toString(36)}`, made: Date.now(), name, minutes, timed: 2, text, style: o, img: pic.toDataURL('image/jpeg', .85),
      thr: rows.map(([t, r]) => `${t.toFixed(4)} ${r.toFixed(4)}`).join('\n') };
    work.rows = rows; work.sniff = null; work.sourceName = name; work.img = msgItem.img; work.design = `m:${msgItem.id}`;
    $('#workName').value = name;
    nextSpot();
    $('#msgNote').textContent = `About ${minutes} minutes.` + (MSG.onBadge(o) && size < .24 ? ' These letters are crowded on a badge. Five or fewer to a line come out clearest.' : size < (fine ? .20 : o.look === 'small' ? .13 : .115) ? ' This will not be readable in sand. Use shorter words, or fewer of them.'
      : size < (fine ? .30 : o.look === 'small' ? .18 : .165) ? ' These letters are small and may be hard to read in sand. Fewer or shorter words come out clearer.' : '')
      + (missing.length ? ` Left out: ${missing.join(' ')}` : '');
    $('#btnMsgSave').disabled = false;
    build();
  } catch (e) { $('#msgNote').textContent = 'Could not draw that. Try different words.'; }
}
$('#msgText').addEventListener('input', queueMessage);
function msgLook() {
  const pickOf = id => $(`${id} .on`).dataset.style;
  return { fine: pickOf('#msgStyle') === 'fine', look: pickOf('#msgFont'), shape: pickOf('#msgShape'), shapeStyle: pickOf('#msgShape') === 'heart' ? pickOf('#msgHearts') : 'bold', border: pickOf('#msgBorder') };
}
for (const [id, key, first] of [['#msgStyle', 'msgStyle', 'bold'], ['#msgFont', 'msgFont', 'caps'], ['#msgShape', 'msgShape', settings.msgHearts === 'none' ? 'none' : 'heart'],
  ['#msgHearts', 'msgHearts', 'bold'], ['#msgBorder', 'msgBorder', 'none']]) {
  const show = () => {
    const want = settings[key] || first, all = $$(`${id} button`), on = all.find(b => b.dataset.style === want) || all[0];
    all.forEach(b => b.classList.toggle('on', b === on));
    // Hide choices that would do nothing. Only hearts survive being drawn in fine lines.
    $('#msgFontRow').classList.toggle('hidden', settings.msgStyle === 'fine'); $('#msgBadge').classList.toggle('hidden', settings.msgStyle === 'fine');
    $('#msgHeartsRow').classList.toggle('hidden', $('#msgShape .on')?.dataset.style !== 'heart');
  };
  $$(`${id} button`).forEach(b => b.addEventListener('click', () => { keep({ [key]: b.dataset.style }); show(); queueMessage(); }));
  show();
}
$('#btnMsgSave').addEventListener('click', async () => {
  if (!msgItem) return;
  try {
    await mineTx('readwrite', st => st.put(msgItem));
    navigator.storage?.persist?.().catch(() => {});
    await renderMine();
    $('#btnMsgSave').disabled = true;
    hint('Saved in Patterns, under Messages');
  } catch { hint('Could not save that', true); }
});

// Where a design already sits on the table. Uploads from before designs were
// tagged are recognised by name.
function slotFor(key, name) {
  const on = shelf.filter(x => deck.slots.includes(x.slot));
  return (on.find(x => x.design === key) || on.find(x => !x.design && x.upright && x.source === 'gallery' && x.sourceName === name))?.slot;
}

// ---- one pattern, full screen. Arrows and swipes walk the grid it came from.
let vTile = null;
const closeViewer = () => { $('#viewer').classList.add('hidden'); vTile = null; };
function openViewer(tile, { name, img, info, heart, label, ready, play, more }) {
  $('#vAlt').classList.add('hidden'); $('#vPace').classList.add('hidden');
  vTile = tile;
  $('#vImg').src = img; $('#vImg').alt = name;
  $('#vName').textContent = name; $('#vInfo').textContent = info;
  $('#vHeart').replaceChildren(heartFor(heart));
  $('#vPlay').textContent = label; $('#vPlay').disabled = !ready;
  $('#vPlay').onclick = () => { closeViewer(); play(); };
  $('#vMore').onclick = () => { closeViewer(); more(); };
  const near = step => { let t = tile; do t = step(t); while (t && (t.classList.contains('hidden') || !t.classList.contains('tile'))); return t; };
  for (const [id, step] of [['#vPrev', t => t.previousElementSibling], ['#vNext', t => t.nextElementSibling]]) {
    const to = tile && near(step);
    $(id).disabled = !to;
    $(id).onclick = () => to?.click();
  }
  $('#viewer').classList.remove('hidden');
}
$('#vClose').addEventListener('click', closeViewer);
{
  let x0 = null, y0 = 0;
  $('#viewer').addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  $('#viewer').addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) $(dx < 0 ? '#vNext' : '#vPrev').click();
  });
}
function viewDesign(it, tile) {
  const key = (it.thr ? 'm:' : 'g:') + it.id, there = slotFor(key, it.name), ready = deck.online && !work.busy;
  openViewer(tile, { name: it.name, img: it.img || `./gallery/${it.id}.jpg`, heart: key, ready,
    info: `About ${minsOf(it)} minutes at full speed. Clears the sand first.`,
    label: work.busy ? 'Upload running' : !ready ? 'Not connected' : there ? 'Play' : 'Upload and play',
    play: () => there ? playSlot(there) : useDesign(it, true), more: () => designSheet(it) });
  $('#vPace').classList.toggle('hidden', !it.lines || !!there);
  [...$('#vPace').children].forEach((b, i) => { b.classList.toggle('on', !!settings.quick === !!i); b.onclick = () => { setQuick(!!i); renderNew(); filterPatterns(); viewDesign(it, $(`#newGrid [data-gal="${it.id}"]`) || tile); }; });
  const base = it.thr ? null : galItems?.find(x => boldOf(x) === it) || (boldOf(it) ? it : null);
  if (!base) return;
  $('#vAlt').classList.remove('hidden');
  [base, boldOf(base)].forEach((v, i) => { const b = $('#vAlt').children[i]; b.classList.toggle('on', v === it); b.onclick = () => viewDesign(v, tile); });
}
function viewSlot(slot, tile) {
  const rec = known(slot), there = deck.slots.includes(slot);
  let img = picOf(rec);
    if (rec?.geometry && !img) { const c = make('canvas', { width: 480, height: 480 }); lineDrawing(c, pathOf(rec).xy); img = c.toDataURL('image/webp', .8); }
  if (!img) { slotSheet(slot); return; }       // nothing worth showing large
  openViewer(tile, { name: rec.name, img, heart: `s:${slot}`, ready: deck.online && there,
    info: there ? 'On the table. Playing it clears the sand first.' : 'Not seen on the table yet. Connect to check.',
    label: !deck.online ? 'Not connected' : there ? 'Play' : 'Not on the table', play: () => playSlot(slot), more: () => slotSheet(slot) });
}

// ---- everything at once. One after another, skipping what is already there, so
// stopping half way or losing the connection only means carrying on later.
let allRun = null;
async function leftToSend() {
  let mine = [];
  try { mine = await mineTx('readonly', st => st.getAll()); } catch { /* none */ }
  if (!await loadGallery()) return null;
  // With a group chosen, only that group goes.
  const some = newGroup !== 'All' && patTab === 'new', ids = GROUPS.find(g => g[0] === newGroup)?.[1];
  const inGroup = it => newGroup === 'Just added' ? it.group === 'Jan 2' : ids ? ids.includes(it.id) : !GROUPS.some(g => g[1].includes(it.id)) && !/-bold$/.test(it.id);
  return [...galItems.filter(it => !some || inGroup(it)).map(it => ['g:' + it.id, it]), ...(some ? [] : mine).map(it => ['m:' + it.id, it])].filter(([key, it]) => !slotFor(key, it.name));
}
async function showAll() {
  if (allRun) return;
  const btn = $('#btnAll'), left = await leftToSend();
  if (allRun || !left) return;
  btn.classList.remove('busy');
  // Pictures put there by another phone or computer: this one cannot tell which are up already.
  const strange = deck.online ? deck.slots.filter(n => n >= OWN_FROM && !known(n) && !SLOTS.includes(n)).length : 0;
  if (strange && left.length) {
    btn.disabled = true; btn.textContent = 'Bring in your backup first';
    $('#allNote').textContent = `The table already has ${strange} of your own pictures, put there from another device. Restore your backup in Settings so this one knows them, or they would go up twice.`;
    return;
  }
  btn.disabled = !deck.online || !left.length || work.busy;
  btn.textContent = !deck.online ? 'Connect to put them all on the table' : left.length > 1 ? `Put ${newGroup !== 'All' && patTab === 'new' ? 'these' : 'all'} ${left.length} on the table` : left.length ? `Put “${left[0][1].name}” on the table` : 'Everything is on your table \u2713';
  $('#allNote').textContent = left.length && deck.online ? `Do it once and they start straight away from then on. Takes about ${Math.max(1, Math.round(left.reduce((n, x) => n + (x[1].points || 15000) / 275 + 2, 0) / 60))} minutes, best while nothing is drawing.` : '';
}
$('#btnAll').addEventListener('click', async () => {
  const btn = $('#btnAll'), note = $('#allNote'), bar = $('#allBar');
  if (allRun) { allRun.abort(); btn.disabled = true; btn.textContent = 'Stopping…'; return; }
  if (!deck.online || work.busy) return;
  const left = await leftToSend();
  if (!left?.length) { showAll(); return; }
  if (deck.now?.motion === 1 && !await sure('The table is drawing', 'Uploading at the same time may slow it down or upset the drawing. It is safer to wait until it finishes.', 'Upload anyway')) return;
  allRun = stopper = new AbortController();
  const { signal } = allRun, began = Date.now();
  work.busy = true; freeButtons();
  btn.classList.add('busy'); btn.textContent = 'Stop'; bar.classList.remove('hidden');
  let lock = null, sent = 0, failed = [], inRow = 0, why = '';
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the note asks for the screen to stay on */ }
  try {
    for (const [i, [key, it]] of left.entries()) {
      if (signal.aborted) break;
      if (!deck.online) { why = 'The connection dropped.'; break; }
      const say = pct => {
        const part = (i + pct) / left.length, mins = part > .02 ? Math.ceil((Date.now() - began) / part * (1 - part) / 60000) : null;
        bar.firstElementChild.style.width = `${part * 100}%`;
        note.textContent = `${i + 1} of ${left.length}: ${it.name}.${mins ? ` About ${mins} min left.` : ''} Keep this screen open and your phone near the table.`;
      };
      say(0);
      try {
        await uploadDesign(key, { name: it.name, img: it.img || `./gallery/${it.id}.jpg`, it }, signal, p => say(p.part));
        sent++; inRow = 0;
      } catch (e) {
        if (signal.aborted) break;
        failed.push(it.name);
        deck.note('UPLOAD', `all: ${it.name} failed: ${e.message}`);
        if (/storage|free slot/i.test(e.message)) { why = 'The table is full. Delete a few patterns you do not need to make room.'; break; }
        if (++inRow >= 2) { why = `It stopped after two in a row did not go through. ${e.message}`; break; }
        await sleep(6000);              // let the table give up on that one
      }
      await sleep(900);                 // it ignores a new start sent too soon
    }
  } finally {
    const stopped = signal.aborted;
    allRun = null; stopper = null; work.busy = false;
    try { lock?.release(); } catch { /* already gone */ }
    bar.classList.add('hidden');
    freeButtons(); drawSlots(); renderMine();
    await showAll();
    const more = ($('#btnAll').disabled && deck.online) || /full/.test(why) ? '' : ' Tap the button to carry on with the rest.';
    note.textContent = `${sent} uploaded.${failed.length ? ` Did not go through: ${failed.join(', ')}.` : ''}${why ? ` ${why}` : stopped ? ' Stopped.' : ''}${more}`;
  }
});
deck.addEventListener('link', () => { showAll(); });
deck.addEventListener('slots', () => { showAll(); });

function designSheet(it) {
  panel(it.name, body => {
    body.innerHTML = '<img alt="" style="display:block;width:100%;max-width:340px;margin:0 auto 12px;border-radius:14px"><div class="note" style="margin-bottom:14px"></div><button class="btn primary full" style="margin-bottom:8px"></button><button class="btn ghost full">Just open it in Studio</button>';
    body.querySelector('img').src = it.img || `./gallery/${it.id}.jpg`;
    body.querySelector('.note').textContent = `Takes about ${minsOf(it)} minutes and clears whatever is on the sand now. It stays in the sand when it is done.`;
    const [go, open] = body.querySelectorAll('button');
    const ready = deck.online && !work.busy;
    // Already uploaded: play that copy rather than filling another slot.
    const design = (it.thr ? 'm:' : 'g:') + it.id;
    const there = slotFor(design, it.name);
    go.textContent = work.busy ? 'An upload is already running' : ready ? (there ? 'Play' : 'Upload and play') : 'Connect to the table first';
    go.disabled = !ready;
    go.addEventListener('click', () => { shut(); if (there) playSlot(there); else useDesign(it, true); });
    open.disabled = work.busy;
    open.addEventListener('click', () => { shut(); useDesign(it, false); });
    if (/^msg-/.test(it.id) || Array.isArray(it.strokes)) {
      const change = make('button', { className: 'btn ghost full', textContent: Array.isArray(it.strokes) ? 'Change this drawing' : it.text ? 'Change the words' : 'Write it again with the newest letters' });
      change.style.marginTop = '8px';
      change.addEventListener('click', () => { shut(); changeIt(it); });
      body.appendChild(change);
    }
    if (it.thr) {
      const rm = document.createElement('button');
      rm.className = 'btn ghost full danger';
      rm.style.marginTop = '8px';
      rm.textContent = 'Remove from this device';
      rm.addEventListener('click', async () => { shut(); await mineTx('readwrite', st => st.delete(it.id)); gone(settings, `m:${it.id}`); keep({}); renderMine(); });
      body.appendChild(rm);
    }
  });
}

// Opens what you made where you made it, to change it. Messages from before this was kept only have their name.
function changeIt(it) {
  go('studio');
  if (Array.isArray(it.strokes)) {
    $('#srcSeg button[data-src=draw]').click(); $('#drawSym button[data-n="1"]').click(); drawBack = null; $('#btnDrawPhoto').textContent = 'Trace a photo';
    steps = []; rubbing(false); lines = it.strokes.filter(l => Array.isArray(l?.p) && l.p.length).map(l => ({ sym: [1, 2, 4, 6].includes(l.sym) ? l.sym : 1, p: l.p })); drawChanged(); scrollTo(0, 0); return;
  }
  $('#srcSeg button[data-src=message]').click();
  const s = it.style;
  if (s) for (const [id, v] of [['#msgStyle', s.fine ? 'fine' : 'bold'], ['#msgFont', s.look], ['#msgShape', s.shape], ['#msgHearts', s.shapeStyle], ['#msgBorder', s.border]]) $$(`${id} button`).find(b => b.dataset.style === v)?.click();
  $('#msgText').value = String(it.text || it.name); queueMessage(); scrollTo(0, 0);
}
async function useDesign(it, play) {
  go('studio');
  $('#srcSeg button[data-src=gallery]').click();
  if (!await loadGallery()) return;
  const mine = await pickGallery(it, $(`#galGrid [data-gal="${it.id}"]`));
  if (!play || !mine) return;
  // The converter runs a moment after the file lands.
  for (let i = 0; i < 60 && mine === galPick && !work.points?.length; i++) await sleep(150);
  if (mine !== galPick || !work.points?.length || !deck.online || work.busy) return;
  const sending = sendWork(true);
  $('#sendBox').scrollIntoView({ block: 'center' });
  await sending;
}

async function pickGallery(it, tile) {
  const mine = ++galPick;
  $$('#galGrid .tile').forEach(t => t.classList.toggle('playing', t === tile));
  $('#galInfo').textContent = `Getting ${it.name}\u2026`;
  work.rows = work.points = null; freeButtons();
  try {
    const { rows } = readTrack(it.thr || await designText(it));
    if (mine !== galPick) return null;
    if (!rows.length) throw new Error('That pattern is empty');
    Object.assign(work, { rows, sourceName: it.name, img: it.img || `./gallery/${it.id}.jpg`, design: (it.thr ? 'm:' : 'g:') + it.id });
    $('#workName').value = it.name; nextSpot();
    $('#galInfo').textContent = `${it.name} is ready. Send it with the button below.`;
    buildSoon();
    return mine;
  } catch (e) {
    if (mine !== galPick) return null;
    tile?.classList.remove('playing');
    $('#galInfo').textContent = 'Tap a picture to load it.';
    oops(e); showTray();
    return null;
  }
}
// The newer designs are kept as their lines and raked here, so they can be had in the quicker way too.
async function designText(it) {
  const got = await fetch(`./gallery/${it.id}.${it.lines ? 'json' : 'thr'}`); if (!got.ok) throw new Error(`${it.name} did not download`);
  if (!it.lines) return got.text();
  const lines = (await got.json()).flatMap(l => typeof l[0] === 'string' ? MSG.row(...l) || [] : [l]);
  return MSG.rowsOf(MSG.sketch(lines).p).map(([t, r]) => `${t.toFixed(5)} ${r.toFixed(5)}`).join('\n');
}
const minsOf = it => it.lines && settings.quick ? Math.round(it.minutes * .67) : it.minutes;
const pickFile = $('#pickFile'), fileSpot = $('#fileSpot');
fileSpot.addEventListener('click', () => pickFile.click());
for (const [what, over] of [['dragenter', true], ['dragover', true], ['dragleave', false], ['drop', false]]) fileSpot.addEventListener(what, e => { e.preventDefault(); fileSpot.classList.toggle('over', over); });
fileSpot.addEventListener('drop', e => openFile(e.dataTransfer.files[0]));
pickFile.addEventListener('change', () => openFile(pickFile.files[0]));
// The photo being turned into sand: the picture, which part of it fills the table, and the lines found in it.
let photo = null, photoSoon = 0, photoAuto = false;
const photoPad = $('#photoPad'), photoStyle = () => $('#photoStyle .on').dataset.style, shaded = () => photoStyle() === 'shade', bust = () => $('#photoBust .on').dataset.style === 'bust';
const photoFrame = () => { const words = !!photoRow(), f = frameOn(photo.people, words); return bust() ? frameRelief(photo.people, f, words) : f; };
function photoPick(style) {
  $$('#photoStyle button').forEach(x => x.classList.toggle('on', x.dataset.style === style));
  $('#photoLineKnobs').classList.toggle('hidden', shaded()); $('#photoShadeKnobs').classList.toggle('hidden', !shaded());
  $('#photoTip').textContent = style === 'subject' ? 'Tap something else to add it, tap it again to take it away. Drag to move, pinch or slide to zoom.' : 'Drag to move it, pinch or slide to zoom.';
  $('#photoWordsRow').classList.toggle('hidden', style !== 'portrait'); $('#photoBust').classList.toggle('hidden', style !== 'portrait' && style !== 'subject'); $('#photoDetailRow').classList.toggle('hidden', style === 'portrait');
}
// A portrait has a picture and a framing of its own; each style keeps where it was left.
function photoSide(side) {
  if (photo.side === side) return;
  (photo.left ||= {})[photo.side] = { zoom: photo.zoom, at: photo.at }; photo.side = side;
  photo.pic = side === 'people' || side === 'bust' ? photo.people.picture || photo.whole : photo.whole;
  Object.assign(photo, photo.left[side] || (side === 'people' || side === 'bust' ? photoFrame() : side === 'thing' ? frameSubject(photo.whole, photo.things) : { zoom: 1, at: [0, 0] })); showZoom();
}
// One row under the faces, as large as fits. False if there are too many letters.
function photoRow() {
  const t = $('#photoWords').value.trim(); if (!t) return null;
  for (const [y, h] of [[-.74, .24], [-.70, .26], [-.64, .26]]) { const r = MSG.row(t, y, h); if (r?.length) return { lines: r, low: y + h + .11 }; }
  return false;
}
async function takePhoto(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
  photo = { file, pic: c, whole: c, side: 'whole', at: [0, 0], zoom: 1, lines: [] };
  if (photoAuto) photoPick('portrait');          // it fell back to lines for the photo before, not because someone asked
  $('#photoZoom').value = 100; $('#photoZoomVal').textContent = '100%';
}
function photoCut(Z) {                    // the part inside the circle, as a square picture
  const c = document.createElement('canvas'), { pic, at, zoom } = photo, k = Z / Math.min(pic.width, pic.height) * zoom; c.width = c.height = Z;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, Z, Z); g.imageSmoothingQuality = 'high';
  g.drawImage(pic, Z / 2 - pic.width * k / 2 - at[0] * Z / 2, Z / 2 - pic.height * k / 2 + at[1] * Z / 2, pic.width * k, pic.height * k);
  return c;
}
function paintPhoto() {
  $('#photoWork').classList.toggle('hidden', !photo); $('#btnPhotoDraw').classList.toggle('hidden', !photo?.lines.length);
  if (!photo) return;
  const g = photoPad.getContext('2d'), Z = photoPad.width, soft = photo.lines.length && !shaded();
  g.drawImage(photoCut(Z), 0, 0); if (!soft) return;
  g.fillStyle = 'rgba(232,222,198,.5)'; g.fillRect(0, 0, Z, Z);
  g.strokeStyle = 'rgb(44,36,24)'; g.lineWidth = .07 * Z / 2; g.lineCap = g.lineJoin = 'round';
  for (const l of photo.lines) { g.beginPath(); l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + 1) * Z / 2, (1 - y) * Z / 2)); g.stroke(); }
}
async function photoRows() {
  photo.lines = []; paintPhoto(); await sleep(20);
  if (shaded()) photoSide('whole');
  if (shaded()) return fromPhoto(photoCut(600), { lines: +$('#imgTurns').value, depth: +$('#imgAmp').value / 100, flip: $('#swInvert').classList.contains('on') });
  if (photoStyle() === 'portrait') {
    if (photo.people === undefined) {
      const mine = photo; $('#fileSays').textContent = fetched() ? 'Looking for faces\u2026' : 'Getting the face finder, about 8 MB, the first time only\u2026'; await sleep(20);
      let found = null, lost = false; try { found = await findPeople(mine.whole); } catch (e) { console.warn(e); lost = true; }
      mine.people = found?.faces.length ? found : lost ? undefined : null; if (mine !== photo) return [];
      if (lost) hint('Could not get the face finder, so faces are left out. Check your internet and tap Portrait to try again.', true);
      else if (!mine.people) hint('No face found, so this is the main thing in the photo');
    }
    if (photo.people) {
      photoSide(bust() ? 'bust' : 'people'); const row = photoRow();
      if (row === false) hint('Too many letters for one row. Up to about 8 fit.', true);
      if (bust()) {
        const see = { zoom: photo.zoom, at: photo.at, low: row ? row.low : -1 }, lift = portraitRelief(photo.people, { ...see, cut: true }); if (!lift) throw new Error('The face is too small there. Zoom in on it.'); paintPhoto();
        // The head is raised, and the ball draws eyes, brows, nose and mouth on it: a dent alone hardly shows in real sand.
        return MSG.rowsOf(MSG.relief(lift, row ? row.lines : [], raised(portraitLines(photo.people, { ...see, inner: true }), lift)).p);
      }
      const lines = portraitLines(photo.people, { zoom: photo.zoom, at: photo.at, low: row ? row.low : -1 });
      if (!lines.length) throw new Error('The face is outside the circle. Drag it back to the middle.');
      photo.lines = [...lines, ...(row ? row.lines : [])]; paintPhoto();
      return MSG.rowsOf(MSG.sketch(photo.lines).p);
    }
    photoPick('subject'); photoAuto = true;
  }
  const how = () => ({ detail: $('#photoDetail').value / 100, zoom: photo.zoom, at: photo.at });
  if (photoStyle() === 'subject') {
    if (!photo.things) {
      const mine = photo; $('#fileSays').textContent = got() ? 'Looking for the main thing\u2026' : 'Getting the subject finder, the first time only\u2026'; await sleep(20);
      try { mine.things = await findSubject(mine.whole); } catch (e) { console.warn(e); } if (mine !== photo) return [];
      if (!mine.things) { hint('Could not get the subject finder, so it is drawn as lines. Check your internet and tap Subject to try again.', true); photoPick('lines'); photoAuto = true; }
    }
    if (photo.things) {
      photoSide('thing'); if (!photo.things.length) throw new Error('Nothing stands out there. Tap the thing you want drawn.');
      if (bust()) {
        const at = [photo.at[0], photo.at[1] + .06], see = { ...how(), at };                  // low, as the rows push it up
        photo.lines = []; paintPhoto(); return MSG.rowsOf(MSG.relief(subjectRelief(photo.pic, subjectThere(photo.pic, photo.things, see), see)).p);
      }
      const lines = subjectLines(photo.pic, photo.things, how());
      if (!lines.length) throw new Error('It is outside the circle. Drag it back to the middle.');
      photo.lines = lines; paintPhoto(); return MSG.rowsOf(MSG.sketch(lines).p);
    }
  }
  photoSide('whole');
  const found = photoLines(photo.pic, how());
  if (!found.length) throw new Error('No clear lines in that part of the photo. Try more detail, or Shading.');
  photo.lines = found; paintPhoto();
  return MSG.rowsOf(MSG.sketch(found).p);
}
// ---- a pattern file from a link: pasted, or in the address as #add=https://...
async function openLink(words) {
  let url;
  try { url = new URL(words.trim()); } catch { throw new Error('That is not a link'); }
  if (url.protocol !== 'https:') throw new Error('The link has to start with https://');
  // GitHub shows a page about the file; the file itself is next door.
  if (url.hostname === 'github.com') { url.pathname = url.pathname.replace(/^(\/[^/]+\/[^/]+)\/(?:blob|raw)\//, '$1/'); url.hostname = 'raw.githubusercontent.com'; }
  $('#fileSays').textContent = 'Fetching it\u2026';
  let got;
  try { got = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch { $('#fileSays').textContent = ''; throw new Error('That site does not let other apps fetch its files. Download the file and choose it here.'); }
  $('#fileSays').textContent = '';
  if (!got.ok) throw new Error(`Nothing found at that link (${got.status})`);
  if (+got.headers.get('content-length') > 8e6) throw new Error('That file is too big for a pattern');
  const text = await got.text();
  if (text.length > 8e6) throw new Error('That file is too big for a pattern');
  if (/^\s*</.test(text)) throw new Error('That link opens a web page, not a pattern file');
  let name = url.pathname.split('/').pop() || 'Pattern.thr';
  try { name = decodeURIComponent(name); } catch { /* odd name: as it is */ }
  await openFile(new File([text], name));
}
press('#btnFetch', () => openLink($('#linkBox').value));
function linkInAddress() {
  const m = /^#add=(.+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  let link = m[1]; try { link = decodeURIComponent(link); } catch { /* as it is */ }
  go('studio'); $('#srcSeg button[data-src=file]').click(); $('#linkBox').value = link;
  openLink(link).catch(oops);
}
addEventListener('hashchange', linkInAddress);
async function openFile(file, again = false) {
  if (!file) return;
  const src = work.source, mine = ++galPick, says = t => { $('#fileSays').textContent = t; };
  says(src === 'image' ? 'Turning it into sand\u2026' : 'Reading it\u2026');
  await sleep(20);                                 // let that show before the heavy part
  try {
    let rows, laid = null;
    if (src === 'image') { if (!again) await takePhoto(file); rows = await photoRows(); }
    else if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml') rows = MSG.ahead(fromSVG(await file.text()));
    else { const t = readTrack(await file.text()); if (!t.rows.length) throw new Error('There is no pattern in that file'); if (t.ready) laid = { points: t.rows, was: { turn: 0, mirror: false } }; else rows = t.rows; }
    if (mine !== galPick) return;                  // something else was chosen meanwhile
    Object.assign(work, { rows: rows || null, points: null, laid, sourceName: file.name });
    if (!again) $('#workName').value = file.name.replace(/\.\w+$/, '').slice(0, 40);
    says(file.name);
    buildSoon();
  } catch (e) { if (mine !== galPick) return; work.rows = work.points = work.laid = null; says(''); oops(e); showTray(); freeButtons(); }
}
const photoAgain = () => { clearTimeout(photoSoon); photoSoon = setTimeout(() => { if (work.source === 'image' && photo) openFile(photo.file, true); }, 250); };
$$('#photoStyle button').forEach(b => b.addEventListener('click', () => {
  photoAuto = false; photoPick(b.dataset.style); if (photo?.people === null && b.dataset.style === 'portrait') photo.people = undefined; photoAgain();
}));
onSlide('#photoDetail', '#photoDetailVal', percent, photoAgain);
let photoHad = false; $('#photoWords').addEventListener('input', () => { clearTimeout(photoSoon); photoSoon = setTimeout(() => {
  if (!photo?.people) return; const has = !!photoRow(); if (has !== photoHad) { delete photo.left?.people; delete photo.left?.bust; if (photo.side !== 'whole' && photo.side !== 'thing') { Object.assign(photo, photoFrame()); showZoom(); } } photoHad = has; photoAgain(); }, 500); });
photoPick('portrait');
$$('#photoBust button').forEach(b => b.addEventListener('click', () => { $$('#photoBust button').forEach(x => x.classList.toggle('on', x === b)); photoAgain(); }));
const photoMoved = () => {                // never so far that the photo leaves the middle of the circle
  const { pic, at } = photo, s = Math.min(pic.width, pic.height); [pic.width, pic.height].forEach((n, i) => { const most = n / s * photo.zoom; at[i] = Math.max(-most, Math.min(most, at[i])); });
  photo.lines = []; paintPhoto(); photoAgain();
};
const photoTo = z => { const was = photo.zoom; photo.zoom = Math.max(.6, Math.min(8, z)); photo.at = photo.at.map(v => v * photo.zoom / was); photoMoved(); };
onSlide('#photoZoom', '#photoZoomVal', percent, v => { if (photo) photoTo(v / 100); });
const showZoom = () => { $('#photoZoom').value = photo.zoom * 100; $('#photoZoomVal').textContent = percent(Math.round(photo.zoom * 100)); };
const touching = new Map();
let photoTap = null;
photoPad.addEventListener('pointerdown', e => { e.preventDefault(); photoPad.setPointerCapture(e.pointerId); photoTap = touching.size ? null : [e.clientX, e.clientY]; touching.set(e.pointerId, [e.clientX, e.clientY]); });
photoPad.addEventListener('pointerup', async e => {
  if (!photoTap || !photo || photoStyle() !== 'subject' || !photo.things || Math.hypot(e.clientX - photoTap[0], e.clientY - photoTap[1]) > 8) return;
  const r = photoPad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, k = 2 / Math.min(photo.whole.width, photo.whole.height) * photo.zoom, u = ((x + photo.at[0]) / k) / photo.whole.width + .5, v = -((y + photo.at[1]) / k) / photo.whole.height + .5;
  if (Math.min(u, v, 1 - u, 1 - v) < 0) return; const mine = photo;
  try { const now = await tapSubject(mine.whole, mine.things, u, v); if (now === mine.things) return hint('Nothing stands out there'); mine.things = now; if (mine !== photo) return; if (now.length) { Object.assign(photo, frameSubject(photo.whole, now)); showZoom(); } photoAgain(); } catch (q) { oops(q); }
});
photoPad.addEventListener('pointermove', e => {
  const was = touching.get(e.pointerId); if (!was || !photo) return;
  if (photoTap && Math.hypot(e.clientX - photoTap[0], e.clientY - photoTap[1]) < 6) return;          // a finger is never quite still
  photoTap = null;
  const now = [e.clientX, e.clientY], half = photoPad.clientWidth / 2, other = [...touching].find(([id]) => id !== e.pointerId)?.[1], n = touching.size;
  const far = other && Math.hypot(was[0] - other[0], was[1] - other[1]), wide = other && Math.hypot(now[0] - other[0], now[1] - other[1]);
  touching.set(e.pointerId, now);
  photo.at = [photo.at[0] - (now[0] - was[0]) / half / n, photo.at[1] + (now[1] - was[1]) / half / n];
  if (far > 20 && wide > 20) { photoTo(photo.zoom * wide / far); showZoom(); } else photoMoved();
});
for (const up of ['pointerup', 'pointercancel']) photoPad.addEventListener(up, e => touching.delete(e.pointerId));
photoPad.addEventListener('wheel', e => { if (!photo) return; e.preventDefault(); photoTo(photo.zoom * Math.exp(-e.deltaY / 600)); showZoom(); }, { passive: false });
// Lines found in a photo or logo go to the drawing pad, to add to or take away from.
function toPad(found, back, name) {
  $('#srcSeg button[data-src=draw]').click(); $('#drawSym button[data-n="1"]').click();
  steps = []; rubbing(false); lines = found.map(p => ({ sym: 1, p })); drawBack = back; $('#btnDrawPhoto').textContent = back ? 'Remove photo' : 'Trace a photo'; drawChanged();
  if (name) $('#workName').value = name; $('#drawPad').scrollIntoView({ block: 'center' });
}
$('#btnPhotoDraw').addEventListener('click', () => toPad(photo.lines, photoCut(PAD), photo.file.name.replace(/\.\w+$/, '').slice(0, 40)));
$('#btnLogoDraw').addEventListener('click', () => toPad(logoSeen(), null, logo.name));
onSlide('#imgTurns', '#imgTurnsVal', String, photoAgain);
onSlide('#imgAmp', '#imgAmpVal', percent, photoAgain);
onFlip($('#swInvert'), false, photoAgain); paintPhoto();

// ---- how it lies on the table
const degrees = v => `${v}\u00b0`;
slideTo('#layTurn', '#layTurnVal', degrees, settings.rotationDeg);
slideTo('#layMost', '#layMostVal', count, settings.maxPoints);
onSlide('#layTurn', '#layTurnVal', degrees, v => { keep({ rotationDeg: v }); build(); });
onSlide('#layMost', '#layMostVal', count, v => { keep({ maxPoints: v }); build(); });
onFlip($('#layMirror'), settings.reverseWinding, v => { keep({ reverseWinding: v }); build(); });
const lay = () => ({ turn: settings.rotationDeg, mirror: settings.reverseWinding, most: settings.maxPoints });

// ---- which way is up: match the picture to the sand, and read the angle off it
const round180 = v => { const x = ((v + 180) % 360 + 360) % 360 - 180; return x === -180 ? 180 : x; };
press('#btnUp', () => {
  const slot = deck.now?.id || settings.lastSlot, rec = slot ? known(slot) : null;
  let pic = null;
  if (rec?.geometry) pic = sandOf(unpack(rec.geometry), rec.settings, 420).toDataURL('image/webp', .8);
  else pic = picOf(rec);
  if (!pic) { hint('Draw a picture with a clear top first, like an animal or a word', true); return; }
  const had = settings.lastTurn ?? (rec.geometry ? layOf(rec).turn : 0);       // turned already when it was drawn
  panel('Which way is up?', box => {
    remark(box, `This is \u201c${nameOf(slot)}\u201d the right way up. Stand where you usually look at the table and slide until it matches the sand.`);
    const img = make('img', { src: pic, alt: '', id: 'upPic' }), dial = make('input', { type: 'range', id: 'upDial', min: -180, max: 180, step: 1, value: 0 }), says = remark(box, '');
    says.id = 'upSays'; says.style.textAlign = 'center';
    img.style.cssText = 'display:block;width:min(260px,70%);aspect-ratio:1;object-fit:cover;border-radius:50%;margin:0 auto 14px';
    dial.style.cssText = 'width:100%;margin-bottom:12px'; dial.setAttribute('aria-label', 'Turn the picture');
    box.append(img, dial, says);
    // Clockwise is plus here. What is left after taking out our own turn is the table's.
    const off = () => round180(+dial.value + had);
    const look = () => {
      img.style.transform = `rotate(${dial.value}deg)`;
      const o = off();
      says.textContent = o ? `Your table sits ${Math.abs(o)}\u00b0 ${o > 0 ? 'clockwise' : 'counter-clockwise'} of upright.` : 'Your table is upright.';
      turnIt.textContent = o ? `I will turn the table ${Math.abs(o)}\u00b0 ${o > 0 ? 'counter-clockwise' : 'clockwise'}` : 'It is upright';
      sendIt.classList.toggle('hidden', !o);
    };
    const set = (deg, words) => { keep({ rotationDeg: deg }); slideTo('#layTurn', '#layTurnVal', degrees, deg); if (work.rows?.length || work.laid) build(); shut(); hint(words); showTurn(); };
    const turnIt = button(box, '', 'primary', () => set(0, off() ? 'Turn the whole table by hand. Every picture then comes out upright.' : 'Good, nothing to change'));
    const sendIt = button(box, 'Turn my new pictures instead', 'ghost', () => set(off(), 'Pictures you upload from now on are turned to match'));
    remark(box, 'Turning the table fixes everything, also the pictures it came with. The other way only changes pictures you upload from now on.');
    dial.addEventListener('input', look); look();
  });
});

// ---- the ones already on the table: send each again, turned the way new ones are now
const layOf = rec => ({ turn: rec.settings?.rotationDeg ?? 0, mirror: Boolean(rec.settings?.reverseWinding) });
function toTurn() {
  const { turn, mirror } = lay();
  return shelf.filter(q => q.slot >= OWN_FROM && q.geometry && (deck.slots.includes(q.slot) || settings.turnMid === q.slot) && (round180(layOf(q).turn - turn) !== 0 || layOf(q).mirror !== mirror));
}
let turnStop = null;
function showTurn() {
  if (turnStop) return;
  const n = deck.online ? toTurn() : [], mins = Math.ceil(n.reduce((t, q) => t + q.geometry.length / 80 * .13 + 6, 0) / 60);
  $('#turnBox').classList.toggle('hidden', !n.length);
  $('#upShort').textContent = n.length ? `${n.length} to turn` : ''; if (n.length) $('#setUp').open = true;
  $('#turnNote').textContent = n.length ? `${n.length} of your pictures on the table ${n.length === 1 ? 'was' : 'were'} sent before you changed the turn. Sending ${n.length === 1 ? 'it' : 'them'} again takes about ${mins > 90 ? `${(mins / 60).toFixed(1)} hours` : `${mins} minute${mins === 1 ? '' : 's'}`}. Keep Sandwake open and near the table. You can stop and carry on later.` : '';
}
press('#btnTurnAll', async () => {
  if (turnStop) { turnStop.abort(); $('#btnTurnAll').disabled = true; $('#turnNote').textContent = 'Stopping after this one\u2026'; return; }
  if (!linked() || !idle()) return;
  if (settings.eve?.on) { hint('End the evening first', true); return; }
  const list = toTurn(), { turn, mirror } = lay(), missed = [], went = Boolean(deck.now?.id && deck.now.carryOn);
  if (!list.length) return showTurn();
  if (went && !await sure('Stop after this picture?', 'The table must not move on to a picture while it is being sent. It finishes the one it is drawing, and goes on as before when all are done.', 'Go ahead')) return;
  turnStop = new AbortController(); work.busy = true; freeButtons();
  $('#btnTurnAll').textContent = 'Stop'; $('#turnBar').parentElement.classList.remove('hidden');
  let lock = null, done = 0; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim */ }
  try {
    if (went) await deck.carryOn(false);
    for (const rec of list) {
      if (turnStop.signal.aborted) break;
      $('#turnNote').textContent = `Sending ${rec.name}, ${done + missed.length + 1} of ${list.length}`;
      const points = relay(unpack(rec.geometry), layOf(rec), { turn, mirror });
      let sent = false;
      keep({ turnMid: rec.slot });                    // if this is cut off, it is still offered next time
      for (let go = 0; go < 2 && !sent; go++) {
        if (!deck.online && !await deck.until(() => deck.online && deck.ready, 180000)) throw new Error('The connection dropped. Connect again and press the button to carry on.');
        try { await deck.put(rec.slot, points, { step: p => { $('#turnBar').style.width = percent((done + missed.length + p.part) / list.length * 100); } }); sent = true; }
        catch (e) { deck.note('TURN', `${rec.name}: ${e.message}`); if (/drawing that one/.test(e.message)) break; await sleep(2000); }
      }
      if (sent) {
        const now = await patterns.one(rec.slot);       // the name or picture may have changed meanwhile
        if (now) await patterns.put({ ...now, geometry: pack(points), settings: { rotationDeg: turn, reverseWinding: mirror } });
        keep({ turnMid: 0 }); done++;
      }
      else missed.push(rec.name);
      await sleep(400);
    }
    hint(missed.length ? `${done} turned. Not done: ${missed.slice(0, 3).join(', ')}${missed.length > 3 ? ` and ${missed.length - 3} more` : ''}. Press the button again for those.` : turnStop.signal.aborted ? `${done} turned. Press the button again to carry on.` : done === 1 ? 'That one is turned' : `All ${done} are turned`, missed.length > 0);
  } finally {
    turnStop = null; work.busy = false; lock?.release?.().catch(() => {});
    if (went && deck.online) await deck.carryOn(true).catch(() => {});
    $('#btnTurnAll').disabled = false; $('#btnTurnAll').textContent = 'Turn the ones on the table'; $('#turnBar').parentElement.classList.add('hidden'); $('#turnBar').style.width = '0';
    await readShelf(); drawSlots(); freeButtons(); await sleep(1500); showTurn();
  }
});
deck.addEventListener('slots', () => { if (isOpen('settings')) showTurn(); });
$$('nav button[data-view=settings]').forEach(b => b.addEventListener('click', showTurn));

let buildLater = 0;
function buildSoon() { clearTimeout(buildLater); buildLater = setTimeout(build, 150); }
function build() {
  clearTimeout(buildLater);
  if (work.source === 'generator') { work.rows = drawShape(shapePick.value, knobs()); work.sourceName = SHAPES[shapePick.value].name; }
  if (work.rows?.length) work.points = toPoints(work.rows, lay());
  else if (work.laid) work.points = relay(work.laid.points, work.laid.was, lay());      // already the table's own points
  showTray(); showSize(); freeButtons();
}
function showSize() {
  const n = work.points?.length || 0, secs = Math.ceil(n / 40) * .13 + 5;
  $('#workSize').textContent = n ? `${count(n)} points, about ${secs < 90 ? `${Math.round(secs)} seconds` : `${Math.round(secs / 60)} minutes`} to upload and ${(m => m < 1.5 ? 'a minute' : `${Math.round(m)} minutes`)(drawMins({ geometry: pack(work.points) }))} to draw at full speed.` : '';
}
// The sand as it will lie, right way up whatever the settings for the table are.
let trayNo = 0;
async function showTray() {
  const mine = ++trayNo, says = $('#traySays'), canvas = $('#trayPic');
  if (canvas.closest('.hidden')) return;
  const g = canvas.getContext('2d');
  says.classList.remove('hidden');
  if (!work.points?.length) { g.clearRect(0, 0, canvas.width, canvas.height); says.textContent = work.source === 'gallery' ? 'Tap a picture below' : 'It shows here once you choose something'; return; }
  says.textContent = 'Raking the sand\u2026';
  await sleep(30);
  if (mine !== trayNo) return;
  try { g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(sandOf(work.points, { rotationDeg: settings.rotationDeg, reverseWinding: settings.reverseWinding }), 0, 0, canvas.width, canvas.height); says.classList.add('hidden'); }
  catch { says.textContent = 'This one cannot be shown, but it can be sent'; }
}
function sandOf(points, settings, size = 420) {
  const { xy } = pathOf({ geometry: pack(points), settings }), sand = MSG.liveSand(size);
  for (let i = 0; i < xy.length; i += 2) sand.feed(xy[i], xy[i + 1]);
  return sand.render();
}

function raked() { return work.source === 'draw' || work.source === 'message' && !MSG.onBadge(msgLook()) || work.source === 'logo' && !badged() || work.source === 'image' && !shaded() && !(bust() && ['portrait', 'subject'].includes(photoStyle())); }
function freeButtons() { showPulse(); $('#quickRow').classList.toggle('hidden', !raked()); for (const id of ['#btnUpload', '#btnUploadStart']) $(id).disabled = !deck.online || work.busy || !work.points?.length; for (const id of ['#sendCard', '#sendTurn']) $(id).classList.toggle('hidden', !work.points?.length && !work.busy); }
// A free number, worked out again when the table tells what it holds, unless one was chosen by hand.
let ownSpot = false;
function nextSpot() { ownSpot = false; const n = freeNumber(deck.slots, shelf.map(q => q.slot)); if (n) $('#workSlot').value = n; return n; }
$('#workSlot').addEventListener('input', () => { ownSpot = true; });
deck.addEventListener('slots', () => { if (!ownSpot && !work.busy) nextSpot(); });


// Puts one pattern on the table and remembers its name and picture.
async function sendPattern({ slot, name, points, img = null, source, sourceName, design = null, signal, onProgress }) {
  const { turn, mirror } = lay();
  await deck.put(slot, points, { step: onProgress, stop: signal, onTry: (n, all) => hint(`That did not go through. Trying another way, ${n} of ${all}`) });
  // Ready-made ones bring their picture; for the rest it is worked out in sand.
  const thumb = img || sandOf(points, { rotationDeg: turn, reverseWinding: mirror }, 340).toDataURL('image/webp', .8);
  if (settings.took?.[slot]) { const { [slot]: _, ...took } = settings.took; keep({ took }); }      // timed with what was there before
  await patterns.put({ slot, name, thumb, upright: true, drawn: null, pointCount: points.length, source, sourceName, design, geometry: pack(points), settings: { rotationDeg: turn, reverseWinding: mirror } });
  await readShelf();
  drawSlots();
}
async function sendWork(thenPlay) {
  if (!work.points?.length || !linked() || !idle()) return;
  if (!ownSpot) nextSpot();
  const slot = Math.round(+$('#workSlot').value);
  if (!(slot >= 1 && slot <= OWN_TO)) { hint(`The number has to be from 1 to ${OWN_TO}`, true); return; }
  if (deck.now?.motion === 1 && deck.now.id === slot) { hint('The table is drawing that one right now. Play something else first.', true); return; }
  if (deck.slots.includes(slot) && !await sure('Replace that one?', `${nameOf(slot)} is on the table under number ${slot}. This puts the new one in its place.`, 'Replace it')) return;
  const { points, img = null, source, sourceName, design = null } = work, name = $('#workName').value.trim() || sourceName || `Pattern ${slot}`;
  const kept = source === 'message' ? msgItem : source === 'draw' ? drawItem : source === 'logo' ? logoItem : null;
  work.busy = true; freeButtons();
  stopper = new AbortController();
  $('#sendBox').classList.remove('hidden');
  const STEPS = { start: 'Asking the table', pages: 'Sending', saving: 'The table is saving it', done: 'Done' };
  try {
    const told = deck.seen.slotsAll;
    await sendPattern({ slot, name, points, img, source, sourceName, design, signal: stopper.signal, onProgress: p => {
      $('#sendBar').style.width = percent(p.part * 100);
      $('#sendSays').textContent = STEPS[p.at];
      $('#sendLeft').textContent = p.left > 90 ? `${Math.round(p.left / 60)} min left` : p.left > 1 ? `${Math.round(p.left)} s left` : '';
    } });
    // The name typed above the button wins over the words of the message.
    if (kept) { await minePut({ ...kept, name }).catch(() => {}); renderMine(); }
    hint(`${name} is on the table`);
    if (thenPlay) { await deck.until(() => deck.seen.slotsAll > told, 1500); await playSlot(slot); }
    nextSpot();
  } catch (e) { oops(e); }
  finally { work.busy = false; stopper = null; freeButtons(); setTimeout(() => { if (!work.busy) $('#sendBox').classList.add('hidden'); }, 2000); }
}
// Passes from the rim inwards, to spread sand that has crept outward. Kept on the table once sent.
async function levelSand() {
  if (!linked() || work.busy || !idle()) return;
  const name = 'Level the sand', had = shelf.find(q => (q.design === 'level' || q.name === name) && deck.slots.includes(q.slot));
  if (had && deck.now?.motion === 1 && deck.now.id === had.slot) { hint('It is levelling now'); return; }
  if (!await sure('Level the sand?', 'It draws over what is in the sand now and takes about 29 minutes.', 'Level it')) return;
  const says = $('#levelSays'), tell = words => { says.textContent = words; says.classList.toggle('hidden', !words); };
  work.busy = true; freeButtons(); $('#btnLevel').disabled = true;
  try {
    let slot = had?.slot;
    if (!slot) {
      const got = await fetch('./gallery/level.thr'); if (!got.ok) throw new Error('The levelling path did not download');
      const points = toPoints(readTrack(await got.text()).rows, lay());
      slot = freeNumber(deck.slots, shelf.map(q => q.slot));
      if (!slot) throw new Error('No free slot left on the table');
      const told = deck.seen.slotsAll;
      await sendPattern({ slot, name, points, source: 'file', sourceName: name, design: 'level', onProgress: p => tell(`Sending ${Math.round(p.part * 100)}%. Stay near the table.`) });
      await deck.until(() => deck.seen.slotsAll > told, 1500);
    }
    tell('');
    await playSlot(slot);
  } catch (e) { tell(''); oops(e); }
  finally { work.busy = false; $('#btnLevel').disabled = false; freeButtons(); }
}
$('#btnLevel').addEventListener('click', levelSand);
// How far apart the rake lines lie, for everything this app rakes itself.
MSG.quick(!!settings.quick);
const setQuick = on => { keep({ quick: on }); MSG.quick(on); flip($('#swQuick'), on); };
onFlip($('#swQuick'), !!settings.quick, on => {
  setQuick(on);
  ({ message: queueMessage, logo: logoSoon, image: photoAgain, draw: () => { if (drawItem) $('#btnDrawShow').click(); } })[work.source]?.();
});
$('#btnUpload').addEventListener('click', () => sendWork(false));
$('#btnUploadStart').addEventListener('click', () => sendWork(true));
$('#btnCancelUp').addEventListener('click', () => { stopper?.abort(); hint('Cancelling\u2026'); });


const showBackup = () => {
  $('#backShort').textContent = settings.lastBackup ? new Date(settings.lastBackup).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Not yet';
  $('#backupWhen').textContent = settings.lastBackup
    ? `Last backup on this device: ${new Date(settings.lastBackup).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}.` : 'Not backed up yet.';
};
showBackup();
const saveAs = (name, blob) => { const a = make('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
press('#btnExport', async () => {
  const all = { ...await bundle(), pictures: await mineAll(), diary: await allDays(), colours: favs };
  saveAs(`sandwake-backup-${new Date().toLocaleDateString('en-CA')}.json`, new Blob([JSON.stringify(all)], { type: 'application/json' }));
  keep({ lastBackup: Date.now() }); showBackup();
  hint(`Backed up ${all.patterns.length} patterns and ${all.pictures.length} pictures and messages`);
});
async function bringIn(all) {
  const n = await unbundle(all), list = x => (Array.isArray(x) ? x : []);
  const pics = list(all.pictures).filter(isPicture), days = list(all.diary).filter(isDay), inks = list(all.colours);
  await use('pictures', 'readwrite', b => { pics.forEach(p => b.put({ ...p, at: Date.now() })); });      // newer than any mark that says it was deleted
  await use('diary', 'readwrite', b => { days.forEach(d => b.put({ ...d, at: Date.now() })); });
  settings = readSettings();
  if (inks.length && inks.every(c => c === null || /^#[0-9a-f]{6}$/i.test(c))) localStorage.setItem(FAV_KEY, JSON.stringify(inks));
  hint(`Brought in ${n} patterns and ${pics.length} pictures and messages`);
  setTimeout(() => location.reload(), 1600);       // so every screen picks up what came in
}
$('#btnImport').addEventListener('click', () => $('#importInput').click());
$('#importInput').addEventListener('change', async e => {
  const [file] = e.target.files; e.target.value = '';
  if (!file) return;
  try { let all; try { all = JSON.parse(await file.text()); } catch { throw new Error('That is not a backup file'); } await bringIn(all); } catch (x) { oops(x); }
});

// ======== how long a picture takes. The first guess comes from the length of the line;
// after that the table teaches the app, picture by picture.
const lengthOf = rec => {
  if (!rec?.geometry) return 0;
  return drawMins(rec) / MIN_PER;
};
const motorAt = pct => (30 + .45 * pct) / 75;          // 1 at full speed
function minutesFor(slot, pct) {
  const own = settings.took?.[slot], length = own ? 0 : lengthOf(known(slot));
  return (own || (length ? length * (settings.beat || MIN_PER) : 90)) / motorAt(pct);
}
let timing = null;
function watchTime(s) {
  const p = s.done ?? 0, now = Date.now();
  if (s.motion === 1 && s.id) {
    if (!timing || timing.id !== s.id || p < timing.p) timing = p < 400 ? { id: s.id, speed: s.speed, from: now, p } : null;
    else if (timing.speed !== s.speed || now - timing.seen > 120000) { timing = null; return; }
    if (timing) { timing.p = p; timing.seen = now; }
  } else if (s.id) timing = null;                       // paused: the clock is no use now
  else if (timing) {
    const t = timing; timing = null;
    if (t.p < 9500) return;
    const full = (now - t.from) / 60000 * motorAt(t.speed), length = lengthOf(known(t.id));
    if (full < 1) return;
    keep({ took: { ...settings.took, [t.id]: Math.round(full * 10) / 10 }, ...(length > 20 ? { beat: ((settings.beat || full / length) + full / length) / 2 } : {}) });
  }
}
deck.addEventListener('now', e => watchTime(e.detail));

// ======== a picture for the morning. Drawn while everyone sleeps and ready at a set
// time. The table cannot do this alone, so this phone has to be on and near it.
const MORN = { slot: 0, at: '07:30', daily: false, light: true, on: false, next: 0 };
const morn = () => ({ ...MORN, ...settings.morn });
const setMorn = o => { keep({ morn: { ...morn(), ...o } }); showMorn(); };
function nextTime(at, after = Date.now()) {
  const [h, m] = at.split(':').map(Number), d = new Date(after);
  d.setHours(h, m, 0, 0);
  if (d <= after) d.setDate(d.getDate() + 1);
  return +d;
}
const mornSpeed = () => settings.eve?.before?.speed ?? settings.lastSpeed ?? 100;
// A little early, because a finished picture waits and a late one is a disappointment.
const mornStart = m => m.next - (minutesFor(m.slot, mornSpeed()) * 1.12 + 2) * 60000;
const mornSoon = () => Boolean(settings.morn?.on && settings.morn.next - Date.now() < 14 * 3600000);
function showMorn() {
  const m = morn(), box = $('#mornBox'), rec = known(m.slot), pic = picOf(rec);
  flip($('#swMorn'), m.on);
  box.classList.toggle('hidden', !m.on && !m.open);
  $('#mornPic').classList.toggle('hidden', !pic); if (pic) $('#mornPic').src = pic;
  $('#mornName').textContent = m.slot ? nameOf(m.slot) : 'Choose a picture';
  if (document.activeElement !== $('#mornAt')) $('#mornAt').value = m.at;
  flip($('#swMornDaily'), m.daily); flip($('#swMornLight'), m.light);
  const from = m.slot && m.next ? mornStart(m) : 0;
  const says = !m.slot ? 'Pick the picture that should be ready.'
    : !m.on ? ''
    : m.drawing ? `Drawing now, ready by ${clock(m.next)}.`
    : `${from < Date.now() ? 'Starts as soon as the table is free' : `Starts about ${clock(from)}`}, ready by ${clock(m.next)}. Leave this phone or computer on and near the table, with Sandwake open. It clears whatever is in the sand.`;
  $('#mornNote').textContent = says.replace(/\.\. ?/g, '. ').trim();      // a clock that says a.m. brings its own full stop
  $('#mornMissed').textContent = m.missed || '';
}
async function mornDraw(m) {
  // Whatever was paused for the night makes way, and the light stays as it is.
  const dark = Boolean(settings.eve?.before) && !settings.eve.on;
  stopRun();
  if (dark) keep({ eve: { ...settings.eve, before: { ...settings.eve.before, playing: undefined } } });
  await deck.speed(mornSpeed());
  const took = await deck.draw(m.slot);
  if (took === false) throw new Error('the table did not start it');
  await deck.carryOn(false);
  if (dark) await deck.ask(say.lamp(0), 'stay dark');
  setMorn({ drawing: true, missed: '' });
}
let mornLooping = false;
async function mornLoop() {
  if (mornLooping) return;
  mornLooping = true;
  let tries = 0, hummed = false;
  while (settings.morn?.on) {
    const m = morn(), now = Date.now();
    if (!hummed && mornSoon()) { hummed = true; try { keepAwake(true); } catch { /* needs a tap first */ } }
    if (now >= m.next) {
      const late = now - m.next > 40 * 60000, dark = Boolean(settings.eve?.before) && !settings.eve.on;
      if (m.drawing && !late && m.light && dark && deck.online) { try { await eveRestore(settings.eve.before); showEve(); } catch (e) { deck.note('MORNING', e.message); } }
      const missed = m.drawing ? '' : `${nameOf(m.slot)} was not drawn for ${clock(m.next)}. ${late ? 'The phone paused Sandwake overnight.' : m.why || 'The table could not be reached.'}`;
      setMorn({ drawing: false, why: '', missed, on: m.daily, next: m.daily ? nextTime(m.at) : 0 });
      tries = 0; hummed = false;
    } else if (!m.drawing && now >= mornStart(m) && tries < 4) {
      if (!deck.online || !deck.ready || work.busy) { if (!deck.online) m.why !== 'The table was not connected.' && setMorn({ why: 'The table was not connected.' }); }
      else if (!deck.slots.includes(m.slot)) { tries = 9; setMorn({ why: 'That picture is not on the table any more.' }); }
      else if (settings.eve?.on) { /* the evening goes first */ }
      else { tries++; try { await mornDraw(m); } catch (e) { deck.note('MORNING', e.message); setMorn({ why: `${e.message[0].toUpperCase()}${e.message.slice(1)}.` }); } }
    }
    showMorn();
    await tick(15000, false);
  }
  mornLooping = false;
  if (!settings.eve?.on && !settings.pulse && !settings.run) keepAwake(false);
}
function mornArm(change = {}) {
  const m = { ...morn(), ...change };
  if (m.on && !m.slot) { setMorn({ ...change, on: false, open: true }); mornPick(); return; }
  setMorn({ ...change, next: m.on ? nextTime(m.at) : 0, drawing: false, missed: '', why: '' });
  if (m.on) { keepAwake(true); mornLoop(); }
}
function mornPick() {
  panel('Which picture should be ready?', box => {
    const all = (deck.slots.length ? deck.slots : shelf.map(q => q.slot)).slice().sort((a, b) => b - a);
    if (!all.length) { remark(box, 'Connect to the table first, so I can see what is on it.'); return; }
    const grid = make('div', { className: 'grid' });
    grid.append(...all.map(slot => {
      const pic = picOf(known(slot)), t = make('button', { className: 'tile' }, pic ? make('img', { src: pic, alt: '', loading: 'lazy' }) : make('div', { className: 'ph', textContent: slot }), make('div', { className: 'meta' }, make('div', { className: 'nm', textContent: nameOf(slot) })));
      t.addEventListener('click', () => { shut(); mornArm({ slot, on: true, open: true }); });
      return t;
    }));
    box.append(grid);
  });
}
$('#swMorn').addEventListener('click', () => { const on = !morn().on; mornArm({ on, open: on }); });
$('#btnMornPick').addEventListener('click', mornPick);
$('#mornAt').addEventListener('change', e => { if (e.target.value) mornArm({ at: e.target.value }); });
$('#swMornDaily').addEventListener('click', () => setMorn({ daily: !morn().daily }));
$('#swMornLight').addEventListener('click', () => setMorn({ light: !morn().light }));
setTimeout(() => { showMorn(); if (settings.morn?.on) mornLoop(); }, 0);

// ======== a nudge when a picture is finished and waiting
onFlip($('#swBuzz'), Boolean(settings.buzz), async on => {
  if (on && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  if (on && 'Notification' in window && Notification.permission === 'denied') { flip($('#swBuzz'), false); hint('Notifications are blocked for Sandwake in your browser settings', true); return; }
  keep({ buzz: on });
  if (on) { try { navigator.vibrate?.(120); } catch { /* no motor */ } keepAwake(true); }
});
async function buzz(slot) {
  if (!settings.buzz || settings.morn?.drawing || settings.eve?.before) return;      // not while people sleep
  const words = `${nameOf(slot)} is finished`, hour = new Date().getHours();
  if (hour >= 22 || hour < 8) { if (!document.hidden) hint(words); return; }
  try { navigator.vibrate?.([180, 90, 180]); } catch { /* no motor */ }
  if (!document.hidden) { hint(words); return; }
  try { await (await navigator.serviceWorker.ready).showNotification(words, { body: 'It is waiting in the sand.', icon: 'logo-192.png', tag: 'sandwake-done' }); } catch (e) { deck.note('BUZZ', e.message); }
}

// ======== one shared file for two devices, in a folder that both can reach
const canShare = 'showOpenFilePicker' in window;
const KIND = { types: [{ description: 'Sandwake shared file', accept: { 'application/json': ['.json'] } }] };
async function showShare() {
  const file = canShare ? await linkedFile() : null;
  $('#shareNone').classList.toggle('hidden', canShare);
  $('#shareNew').classList.toggle('hidden', !canShare || Boolean(file)); $('#shareHave').classList.toggle('hidden', !file);
  $('#bothShort').textContent = file ? 'On' : '';
  $('#shareWhen').textContent = file ? `${file.name}, ${settings.lastShare ? `last matched ${new Date(settings.lastShare).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'not matched yet'}` : '';
}
let sharing = false;
async function share(quiet = false) {
  if (sharing) return;
  const file = await linkedFile();
  if (!file) return;
  sharing = true; $('#btnShare').disabled = true;
  try {
    const may = quiet ? await file.queryPermission?.({ mode: 'readwrite' }) : await file.requestPermission?.({ mode: 'readwrite' });
    if (may !== undefined && may !== 'granted') { if (!quiet) hint('Sandwake needs to be allowed to change that file', true); return; }
    if (!quiet) hint('Matching the two\u2026');
    const got = await matchUp(file, { favs, isPicture, isDay });
    settings = readSettings(); hearts.clear(); (settings.hearts || []).forEach(h => hearts.add(h));
    keep({ lastShare: Date.now() });
    if (got.colours) { favs = got.colours; localStorage.setItem(FAV_KEY, JSON.stringify(favs)); }
    slideTo('#layTurn', '#layTurnVal', degrees, settings.rotationDeg); flip($('#layMirror'), Boolean(settings.reverseWinding)); if (work.rows?.length || work.laid) build();
    await readShelf(); drawSlots(); renderMine(); showDiary(); renderLists(); showTurn();
    if (!quiet || got.in) hint(got.in || got.out ? `${got.in} came in, ${got.out} went out` : 'Both are already the same');
  } catch (e) { if (!quiet) oops(e); else deck.note('SHARE', e.message); }
  finally { sharing = false; $('#btnShare').disabled = false; showShare(); }
}
const pickShare = (how) => async () => {
  try { await linkFile(how === 'new' ? await window.showSaveFilePicker({ ...KIND, suggestedName: 'Sandwake shared.json' }) : (await window.showOpenFilePicker(KIND))[0]); await share(); }
  catch (e) { if (e.name !== 'AbortError') oops(e); }
};
$('#btnShareMake').addEventListener('click', pickShare('new'));
$('#btnShareOpen').addEventListener('click', pickShare('open'));
$('#btnShare').addEventListener('click', () => share());
$('#btnShareStop').addEventListener('click', async () => { await linkFile(null); showShare(); });
setTimeout(() => showShare().then(() => share(true)).catch(() => {}), 1500);

// ======== starting up

addEventListener('beforeunload', e => { if (work.busy) e.preventDefault(); });
// Fetch everything fresh. Only this app's own copies are thrown away.
async function freshCopy() {
  hint('Getting the newest version\u2026');
  try {
    for (const name of await caches.keys()) if (name.startsWith('sandwake-')) await caches.delete(name);
    await (await navigator.serviceWorker.getRegistration('./'))?.unregister();
  } catch { /* reload anyway */ }
  location.replace(`${location.pathname}?v=${Date.now()}`);
}
$('#btnForceUpdate').addEventListener('click', freshCopy);
$('#buildStamp').textContent = BUILD; $('#newShort').textContent = BUILD;

await readShelf();
drawSlots(); showChosen(); showKnobs(); nextSpot();
slideTo('#sldSpeed', '#saysSpeed', percent, settings.lastSpeed ?? 40);
slideTo('#sldLamp', '#saysLamp', percent, settings.lastBrightness);
linkLook('off');
navigator.serviceWorker?.register('./sw.js').catch(() => { /* it only means no offline copy */ });
if (Deck.helper) rejoin(); else connect({ auto: true });
linkInAddress();
