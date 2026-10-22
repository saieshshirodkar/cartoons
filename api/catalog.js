import { SHOWS, parseShow } from '../lib/client.js';
import { getOrSet } from '../lib/cache.js';
import { send, fail } from '../lib/http.js';

const TTL = 6 * 60 * 60 * 1000;

async function build() {
  const out = [];
  for (const show of SHOWS) {
    const entry = { ...show };
    try {
      const data = await parseShow(show.slug);
      entry.title = data.title;
      entry.seasons = data.seasons;
    } catch {
      entry.seasons = [];
    }
    out.push(entry);
  }
  return out;
}

export default async function handler(req, res) {
  try {
    const shows = await getOrSet('catalog', TTL, build, true);
    send(res, shows, 200, 21600);
  } catch (err) {
    fail(res, err.message, 502);
  }
}
