import { parse } from './commands.js';

const APPS = {
  youtube: { id: '111299001912', label: 'YouTube' },
  netflix: { id: '3201907018807', label: 'Netflix' },
  prime: { id: '3201910019365', label: 'Prime Video' },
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

async function control(action) {
  try {
    const result = await youtube(action);
    if (result === 'ok') say({ pause: 'Paused', resume: 'Playing', next: 'Next video' }[action]);
    if (result === 'offline') say('YouTube is not open on the TV.');
  } catch (err) {
    say(err.message);
  }
}

// ---- Search ----
let latestSearch = 0;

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
  $('#query').value = query;
  say(`Searching "${query}"…`);
  try {
    const { results } = await api(`/api/search?q=${encodeURIComponent(query)}`);
    if (mine !== latestSearch) return;
    render(results);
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
  if (cmd.type === 'control') return control(cmd.action);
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
  if (query) runSearch(query);
});
document.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => launchApp(b.dataset.app)));
document.querySelectorAll('[data-control]').forEach((b) => b.addEventListener('click', () => control(b.dataset.control)));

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
