import { search } from '../lib/search.js';

export default async function handler(req, res) {
  const q = String(req.query?.q ?? '').trim().slice(0, 150);
  if (!q) return res.status(400).json({ error: 'Nothing to search for' });
  try {
    res.setHeader('cache-control', 's-maxage=300');
    return res.status(200).json({ results: await search(q) });
  } catch (err) {
    console.error(err);
    return res.status(502).json({ error: 'Search failed. Try again.' });
  }
}
