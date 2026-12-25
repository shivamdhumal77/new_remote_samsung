// YouTube search without an API key (the same endpoint youtube.com itself calls).
const URL_ = 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false';

const textOf = (t) => t?.simpleText ?? t?.runs?.map((r) => r.text).join('') ?? '';

export function parseResults(data, limit = 15) {
  const out = [];
  const walk = (node) => {
    if (out.length >= limit || !node || typeof node !== 'object') return;
    const v = node.videoRenderer;
    if (v?.videoId) {
      out.push({
        id: v.videoId,
        title: textOf(v.title),
        channel: textOf(v.ownerText),
        length: textOf(v.lengthText) || 'LIVE',
      });
      return;
    }
    for (const child of Object.values(node)) walk(child);
  };
  walk(data);
  return out;
}

export async function search(query) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
      query,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`search ${res.status}`);
  return parseResults(await res.json());
}
