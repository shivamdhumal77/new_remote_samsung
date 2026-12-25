import { parse } from './commands.js';
import { createRemote } from './remote.js';

const APPS = {
  youtube: { id: '111299001912', label: 'YouTube' },
  netflix: { id: '3201907018807', label: 'Netflix' },
  prime: { id: '3201910019365', label: 'Prime Video' },
  tvplus: { id: 'org.tizen.tv-viewer', label: 'Samsung TV Plus' },
  disney: { id: '3201901017640', label: 'Disney+' },
};

const $ = (sel) => document.querySelector(sel);
const store = {
  get: (key, fallback = '') => localStorage.getItem(key) ?? fallback,
  set: (key, value) => localStorage.setItem(key, value),
};
const say = (message) => { $('#status').textContent = message; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, body) {
  const res = await fetch(path, body && {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Server error. Try again.');
  return data;
}

// ---- TV apps (direct over Wi-Fi) ----
function isLanIp(ip) {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d{1,3}(\.\d{1,3}){0,2}$/.test(ip) && ip.split('.').length === 4;
}

async function launchApp(key) {
  const ip = store.get('tvip');
  if (!ip) { openSettings('Add your TV IP address first.'); return false; }
  try {
    // no-cors: the TV sends no CORS headers, so the reply can't be read.
    // targetAddressSpace lets Chrome ask for "local network" permission instead of blocking http.
    await fetch(`http://${ip}:8001/api/v2/applications/${APPS[key].id}`, {
      method: 'POST',
      mode: 'no-cors',
      targetAddressSpace: 'local',
      signal: AbortSignal.timeout(20000),
    });
    say(`Opening ${APPS[key].label} on TV`);
    return true;
  } catch {
    say('Cannot reach the TV. Is it on, on the same Wi-Fi, and is "local network" allowed for this site?');
    return false;
  }
}

// ---- YouTube (through our server, using the TV code link) ----
async function youtube(action, extra = {}) {
  const screenId = store.get('screenId');
  if (!screenId) { openSettings('Link YouTube with the TV code first.'); return null; }
  const { result } = await api('/api/youtube', { action, screenId, ...extra });
  if (result === 'unpaired') {
    localStorage.removeItem('screenId');
    openSettings('The TV link expired. Enter a new code.');
  }
  return result;
}

async function playOnTv(video) {
  if (!store.get('screenId')) { openSettings('Link YouTube with the TV code first.'); return; }
  say(`Sending "${video.title}" to TV`);
  if (store.get('tvip')) await launchApp('youtube');
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = await youtube('play', { videoId: video.id });
      if (result === 'ok') return say(`Playing "${video.title}"`);
      if (result !== 'offline') return;
      say('Waiting for YouTube on the TV…');
      await wait(2500);
    }
    say('YouTube is not open on the TV. Open it and tap the video again.');
  } catch (err) {
    say(err.message);
  }
}

const VOICE_KEYS = {
  pause: 'KEY_PAUSE', resume: 'KEY_PLAY', volumeUp: 'KEY_VOLUP', volumeDown: 'KEY_VOLDOWN',
  mute: 'KEY_MUTE', home: 'KEY_HOME', back: 'KEY_RETURN',
};

async function pressMany(codes) {
  for (const code of codes) {
    if (!(await press(code))) return false;
    await wait(150);
  }
  return true;
}

async function control(action, times = 1) {
  if (VOICE_KEYS[action] && (await pressMany(Array(times).fill(VOICE_KEYS[action])))) return;
  if (!['pause', 'resume', 'next'].includes(action)) return;
  try {
    const result = await youtube(action);
    if (result === 'ok') say({ pause: 'Paused', resume: 'Playing', next: 'Next video' }[action]);
    if (result === 'offline') say('YouTube is not open on the TV.');
  } catch (err) {
    say(err.message);
  }
}

// ---- Remote keys and typing ----
const remote = createRemote({
  getIp: () => store.get('tvip'),
  getToken: () => store.get('token'),
  setToken: (token) => store.set('token', token),
  isAllowed: () => store.get('allowed') === '1',
  setAllowed: (yes) => store.set('allowed', yes ? '1' : ''),
  onState: (on) => $('#dot').classList.toggle('on', on),
});

function remoteProblem(err) {
  if (err.message === 'no-ip') return openSettings('Add your TV IP address first.');
  if (err.message === 'denied') return say('The TV refused. On the TV allow "TV Voice Remote" in Device Connection Manager.');
  $('#certLink').href = `https://${store.get('tvip')}:8002/api/v2/`;
  open$('#connectHelp');
}

async function press(code) {
  try {
    await remote.key(code);
    return true;
  } catch (err) {
    remoteProblem(err);
    return false;
  }
}

async function typeOnTv(text) {
  try {
    await remote.type(text);
    say('Typed on the TV. It only appears if a TV text box is open.');
    $('#keyboard').close();
  } catch (err) {
    $('#keyboard').close();
    remoteProblem(err);
  }
}

function open$(sel) {
  const dialog = $(sel);
  if (!dialog.open) dialog.showModal();
}

// ---- Search ----
let latestSearch = 0;

function recentSearches() {
  try { return JSON.parse(store.get('recent', '[]')); } catch { return []; }
}

function showRecent() {
  $('#recent').replaceChildren(...recentSearches().map((query) => {
    const chip = Object.assign(document.createElement('button'), { type: 'button', textContent: query });
    chip.addEventListener('click', () => { $('#keyboard').close(); runSearch(query); });
    return chip;
  }));
}

function remember(query) {
  store.set('recent', JSON.stringify([query, ...recentSearches().filter((q) => q !== query)].slice(0, 6)));
  showRecent();
}

function render(results) {
  $('#results').replaceChildren(...results.map((video) => {
    const img = Object.assign(document.createElement('img'), {
      src: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`, alt: '', loading: 'lazy',
    });
    const title = Object.assign(document.createElement('b'), { textContent: video.title });
    const meta = Object.assign(document.createElement('small'), { textContent: `${video.channel} · ${video.length}` });
    const text = document.createElement('span');
    text.append(title, meta);
    const button = document.createElement('button');
    button.append(img, text);
    button.addEventListener('click', () => playOnTv(video));
    const li = document.createElement('li');
    li.append(button);
    return li;
  }));
}

async function runSearch(query, autoplay = false) {
  const mine = ++latestSearch;
  remember(query);
  $('#query').value = query;
  say(`Searching "${query}"…`);
  try {
    const { results } = await api(`/api/search?q=${encodeURIComponent(query)}`);
    if (mine !== latestSearch) return;
    render(results);
    if (results.length && !autoplay) open$('#resultsSheet');
    if (!results.length) return say(`Nothing found for "${query}"`);
    if (autoplay) return playOnTv(results[0]);
    say('Tap a video to play it on the TV');
  } catch (err) {
    if (mine === latestSearch) say(err.message);
  }
}

async function handle(said) {
  const cmd = parse(said);
  if (cmd.type === 'open') return launchApp(cmd.app);
  if (cmd.type === 'control') return control(cmd.action, cmd.times);
  if (cmd.type === 'channel') return pressMany([...[...cmd.number].map((n) => `KEY_${n}`), 'KEY_ENTER']);
  if (cmd.type === 'search') return runSearch(cmd.query, cmd.autoplay);
  if (cmd.type === 'appSearch' && (await launchApp(cmd.app))) {
    say(`Opened ${APPS[cmd.app].label}. It does not allow searching from outside, so search there with your remote.`);
  }
}

// ---- Voice ----
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = null;

function toggleMic() {
  if (!Recognition) return say('This browser has no voice input. Use Chrome, or type below.');
  if (listening) return listening.stop();
  const rec = new Recognition();
  rec.lang = store.get('lang', 'en-IN');
  rec.interimResults = true;
  rec.onresult = (event) => {
    const result = event.results[event.results.length - 1];
    say(`“${result[0].transcript}”`);
    if (result.isFinal) handle(result[0].transcript);
  };
  rec.onerror = (event) => {
    say({
      'not-allowed': 'Allow the microphone for this site.',
      'no-speech': 'I did not hear anything. Tap and speak again.',
      network: 'Voice needs internet.',
    }[event.error] ?? `Voice error: ${event.error}`);
  };
  rec.onend = () => { listening = null; $('#mic').classList.remove('listening'); };
  listening = rec;
  $('#mic').classList.add('listening');
  say('Listening…');
  rec.start();
}

// ---- Settings ----
function showPairState(message) {
  $('#pairState').textContent = message
    ?? (store.get('screenId') ? `Linked to ${store.get('screenName', 'TV')}` : 'Not linked yet');
}

function openSettings(reason) {
  if (reason) say(reason);
  $('#tvip').value = store.get('tvip');
  $('#lang').value = store.get('lang', 'en-IN');
  showPairState(reason);
  if (!$('#settings').open) $('#settings').showModal();
}

$('#tvip').addEventListener('change', (e) => {
  const ip = e.target.value.trim();
  if (ip && !isLanIp(ip)) return showPairState('That is not a home network IP, like 192.168.1.4.');
  store.set('tvip', ip);
});
$('#lang').addEventListener('change', (e) => store.set('lang', e.target.value));
$('#pair').addEventListener('click', async () => {
  showPairState('Linking…');
  try {
    const screen = await api('/api/youtube', { action: 'pair', code: $('#code').value });
    store.set('screenId', screen.screenId);
    store.set('screenName', screen.name || 'TV');
    $('#code').value = '';
    showPairState();
  } catch (err) {
    showPairState(err.message);
  }
});

$('#openSettings').addEventListener('click', () => openSettings());
$('#mic').addEventListener('click', toggleMic);
$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const query = $('#query').value.trim();
  if (!query) return;
  $('#keyboard').close();
  runSearch(query);
});
$('#typeTv').addEventListener('click', () => {
  const text = $('#query').value;
  if (text) typeOnTv(text);
});
document.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => {
  $('#more').close();
  launchApp(b.dataset.app);
}));
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
  $('#more').close();
  open$(b.dataset.open);
}));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

// Remote keys. Holding volume, channel or an arrow repeats it.
document.querySelectorAll('[data-key]').forEach((button) => {
  let timer;
  let repeated = false;
  const stop = () => { clearTimeout(timer); clearInterval(timer); };
  button.addEventListener('pointerdown', () => {
    repeated = false;
    if (!button.hasAttribute('data-repeat')) return;
    timer = setTimeout(() => {
      repeated = true;
      timer = setInterval(() => press(button.dataset.key), 180);
    }, 450);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => button.addEventListener(type, stop));
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  button.addEventListener('click', () => {
    navigator.vibrate?.(15);
    if (!repeated) press(button.dataset.key);
  });
});

// ---- Swipe pad: slide to move, tap for OK ----
const dpad = $('.dpad');
let swipe = store.get('swipe') === '1';
let origin = null;

function showSwipe() {
  dpad.classList.toggle('swipe', swipe);
  $('#swipeToggle').setAttribute('aria-pressed', String(swipe));
}
$('#swipeToggle').addEventListener('click', () => {
  swipe = !swipe;
  store.set('swipe', swipe ? '1' : '');
  showSwipe();
});
dpad.addEventListener('pointerdown', (e) => {
  if (!swipe) return;
  dpad.setPointerCapture(e.pointerId);
  origin = { x: e.clientX, y: e.clientY, moved: false };
});
dpad.addEventListener('pointermove', (e) => {
  if (!swipe || !origin) return;
  const dx = e.clientX - origin.x;
  const dy = e.clientY - origin.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
  const code = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'KEY_RIGHT' : 'KEY_LEFT') : dy > 0 ? 'KEY_DOWN' : 'KEY_UP';
  origin = { x: e.clientX, y: e.clientY, moved: true };
  navigator.vibrate?.(10);
  press(code);
});
dpad.addEventListener('pointerup', () => {
  if (swipe && origin && !origin.moved) { navigator.vibrate?.(20); press('KEY_ENTER'); }
  origin = null;
});
dpad.addEventListener('pointercancel', () => { origin = null; });
showSwipe();
showRecent();

// ---- Install as an app ----
let installPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', async () => {
  await installPrompt?.prompt();
  $('#install').hidden = true;
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
if (!store.get('tvip') && !store.get('screenId')) openSettings();
else if (store.get('allowed') === '1') remote.connect().catch(() => {});
// Long-press the app icon → "Voice search" opens straight into listening.
if (new URLSearchParams(location.search).has('voice') && store.get('tvip')) toggleMic();
