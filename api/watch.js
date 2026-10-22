import { parseEpisode, resolveSources } from '../lib/client.js';
import { getOrSet } from '../lib/cache.js';
import { send, fail } from '../lib/http.js';

const TTL = 5 * 60 * 1000;

export default async function handler(req, res) {
  const slug = String(req.query.slug || '');
  const n = Number(req.query.n);
  const e = Number(req.query.e);

  if (!slug || !Number.isInteger(n) || !Number.isInteger(e) || n < 0 || e < 1) {
    return fail(res, 'slug, n, e required');
  }

  try {
    const data = await getOrSet(`watch:${slug}:${n}:${e}`, TTL, async () => {
      const ep = await parseEpisode(slug, n, e);
      ep.sources = await resolveSources(ep);
      return ep;
    });
    send(res, data, 200, 300);
  } catch (err) {
    fail(res, err.message, 502);
  }
}
