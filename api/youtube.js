import { pair, send } from '../lib/lounge.js';

const COMMANDS = { pause: 'pause', resume: 'play', next: 'next', play: 'setPlaylist' };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { action, code, screenId, videoId } = req.body ?? {};

  try {
    if (action === 'pair') {
      const digits = String(code ?? '').replace(/\D/g, '');
      if (digits.length !== 12) return res.status(400).json({ error: 'The TV code has 12 digits.' });
      const screen = await pair(digits);
      if (!screen) return res.status(400).json({ error: 'That code did not work. Get a new one on the TV.' });
      return res.status(200).json(screen);
    }

    if (!Object.hasOwn(COMMANDS, action)) return res.status(400).json({ error: 'Unknown action' });
    if (!/^[\w-]{10,100}$/.test(screenId ?? '')) return res.status(400).json({ error: 'Pair the TV first.' });
    if (action === 'play' && !/^[\w-]{11}$/.test(videoId ?? '')) return res.status(400).json({ error: 'Bad video' });

    const result = await send(screenId, COMMANDS[action], action === 'play' ? { videoId } : {});
    return res.status(200).json({ result });
  } catch (err) {
    console.error(err);
    return res.status(502).json({ error: 'YouTube did not answer. Try again.' });
  }
}
