// Remote keys and typing over the TV's own WebSocket (Samsung Tizen).
const NAME = btoa('TV Voice Remote');

export function createRemote({ getIp, getToken, setToken, isAllowed, setAllowed, onState }) {
  let socket = null;
  let pending = null;
  let retryTimer;
  let retryDelay = 1000;

  // Reconnect by ourselves only once the TV has said "Allow", so it never nags with pop-ups.
  function retryLater() {
    clearTimeout(retryTimer);
    if (!isAllowed() || document.hidden) return;
    retryTimer = setTimeout(() => connect().catch(retryLater), retryDelay);
    retryDelay = Math.min(retryDelay * 2, 15000);
  }

  function connect() {
    if (socket?.readyState === WebSocket.OPEN) return Promise.resolve(socket);
    if (pending) return pending;
    const ip = getIp();
    if (!ip) return Promise.reject(new Error('no-ip'));
    const token = getToken();
    const url = `wss://${ip}:8002/api/v2/channels/samsung.remote.control?name=${NAME}${token ? `&token=${token}` : ''}`;

    pending = new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(url); } catch { return reject(new Error('unreachable')); }
      const fail = (reason) => { clearTimeout(timer); reject(new Error(reason)); };
      // First time: long enough to press "Allow" on the TV. After that: fail fast and retry.
      const timer = setTimeout(() => { ws.close(); fail('timeout'); }, isAllowed() ? 5000 : 30000);
      ws.onmessage = ({ data }) => {
        let message;
        try { message = JSON.parse(data); } catch { return; }
        if (message.event === 'ms.channel.connect') {
          clearTimeout(timer);
          if (message.data?.token) setToken(message.data.token);
          setAllowed(true);
          socket = ws;
          retryDelay = 1000;
          onState(true);
          resolve(ws);
        } else if (message.event === 'ms.channel.unauthorized') {
          setToken('');
          setAllowed(false);
          ws.close();
          fail('denied');
        }
      };
      ws.onclose = () => {
        if (socket === ws) {
          socket = null;
          onState(false);
          retryLater();
        }
        fail('unreachable');
      };
    }).finally(() => { pending = null; });
    return pending;
  }

  function disconnect() {
    clearTimeout(retryTimer);
    const old = socket;
    socket = null;
    old?.close();
    onState(false);
  }

  // A socket left open while the phone slept is often dead without saying so: start a fresh one.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return disconnect();
    retryDelay = 1000;
    if (isAllowed()) connect().catch(retryLater);
  });

  const send = (ws, params) => ws.send(JSON.stringify({ method: 'ms.remote.control', params }));
  const base64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

  return {
    connect,
    async key(code) {
      send(await connect(), { Cmd: 'Click', DataOfCmd: code, Option: 'false', TypeOfRemote: 'SendRemoteKey' });
    },
    // Fills whatever text box is open on the TV.
    async type(text) {
      const ws = await connect();
      send(ws, { Cmd: base64(text), DataOfCmd: 'base64', TypeOfRemote: 'SendInputString' });
      send(ws, { TypeOfRemote: 'SendInputEnd' });
    },
  };
}
