// Minimal client for YouTube's "Link with TV code" (Lounge) protocol.
// Unofficial API, modelled on github.com/FabioGNR/pyytlounge. Google can change it.
const BASE = 'https://www.youtube.com/api/lounge';
const NAME = 'TV Voice Remote';

async function form(url, body, headers = {}) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(8000),
  });
}

export async function pair(code) {
  const res = await form(`${BASE}/pairing/get_screen`, { pairing_code: code });
  if (!res.ok) return null;
  const { screen } = await res.json();
  return screen ? { screenId: screen.screenId, name: screen.name } : null;
}

async function loungeToken(screenId) {
  const res = await form(`${BASE}/pairing/get_lounge_token_batch`, { screen_ids: screenId });
  if (!res.ok) return null;
  const data = await res.json();
  return data.screens?.[0]?.loungeToken ?? null;
}

async function isOnline(token) {
  const res = await form(`${BASE}/pairing/get_screen_availability`, { lounge_token: token });
  if (!res.ok) return false;
  const data = await res.json();
  return data.screens?.[0]?.status === 'online';
}

// Connects, sends one command, disconnects. Returns 'ok', 'offline' or 'unpaired'.
export async function send(screenId, command, params = {}) {
  const token = await loungeToken(screenId);
  if (!token) return 'unpaired';
  if (!(await isOnline(token))) return 'offline';

  const connect = await form(`${BASE}/bc/bind?RID=1&VER=8&CVER=1&auth_failure_option=send_error`, {
    app: 'web',
    'mdx-version': '3',
    name: NAME,
    id: 'tv-voice-remote',
    device: 'REMOTE_CONTROL',
    capabilities: 'que,dsdtr,atp,vsp',
    magnaKey: 'cloudPairedDevice',
    ui: 'false',
    theme: 'cl',
    loungeIdToken: token,
  });
  if (!connect.ok) return 'offline';
  const text = await connect.text();
  const sid = text.match(/\["c","([^"]+)"/)?.[1];
  const gsessionid = text.match(/\["S","([^"]+)"/)?.[1];
  if (!sid || !gsessionid) return 'offline';

  const query = (rid) =>
    new URLSearchParams({
      name: NAME,
      loungeIdToken: token,
      SID: sid,
      gsessionid,
      device: 'REMOTE_CONTROL',
      app: 'youtube-desktop',
      VER: '8',
      v: '2',
      RID: String(rid),
    });

  const body = { count: '1', ofs: '1', req0__sc: command };
  for (const [key, value] of Object.entries(params)) body[`req0_${key}`] = String(value);
  const sent = await form(`${BASE}/bc/bind?${query(2)}`, body);

  await form(`${BASE}/bc/bind?${query(3)}`, {
    ui: '',
    TYPE: 'terminate',
    clientDisconnectReason: 'MDX_SESSION_DISCONNECT_REASON_DISCONNECTED_BY_USER',
  }).catch(() => {});

  return sent.ok ? 'ok' : 'offline';
}
