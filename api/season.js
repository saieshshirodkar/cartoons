import { parseSeason } from '../lib/client.js';
import { getOrSet } from '../lib/cache.js';
import { send, fail } from '../lib/http.js';

const TTL = 6 * 60 * 60 * 1000;

export default async function handler(req, res) {
  const slug = String(req.query.slug || '');
  const n = Number(req.query.n);

  if (!slug || !Number.isInteger(n) || n < 0) return fail(res, 'slug and n required');

  try {
    const data = await getOrSet(`season:${slug}:${n}`, TTL, () => parseSeason(slug, n), true);
    send(res, data, 200, 21600);
  } catch (err) {
    fail(res, err.message, 502);
  }
}
