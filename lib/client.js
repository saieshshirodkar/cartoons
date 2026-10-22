export const SITE = 'https://toonix.bond';
export const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export const SHOWS = [
  { slug: 'doraemon', title: 'Doraemon', tag: 'main' },
  { slug: 'shin-chan', title: 'Shin Chan', tag: 'main' },
  { slug: 'doraemon-server-2', title: 'Doraemon More', tag: 'alt' },
  { slug: 'shin-chan-server-2', title: 'Shin Chan More', tag: 'alt' },
  { slug: 'doraemon-list-c', title: 'Doraemon More 2', tag: 'alt' },
  { slug: 'shin-chan-list-c', title: 'Shin Chan More 2', tag: 'alt' }
];

const headers = () => ({
  'User-Agent': UA,
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: SITE + '/'
});

export async function fetchText(url) {
  const r = await fetch(url, { headers: headers(), redirect: 'follow' });
  const text = await r.text();
  if (!r.ok) throw new Error('fetch ' + r.status + ' ' + url);
  return text;
}

const unesc = (t) => t.replace(/\\"/g, '"');

function decodeEntities(s) {
  return s
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&');
}

export const clean = (s) =>
  decodeEntities(s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

export function braceJson(s, from) {
  const i = s.indexOf('[', from);
  if (i < 0) return null;
  let depth = 0;
  let instr = false;
  let esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (instr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') instr = false;
      continue;
    }
    if (c === '"') instr = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) {
      try {
        return JSON.parse(s.slice(i, j + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function parseShow(slug) {
  const html = unesc(await fetchText(`${SITE}/show/${slug}`));
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const title = h1 ? clean(h1[1]).replace(/\s*\(\d{4}\)\s*$/, '') : slug;
  const re = new RegExp(`<a[^>]+href="/show/${slug}/(\\d+)"[^>]*>([\\s\\S]*?)<\\/a>`, 'g');
  const seen = new Map();
  let m;
  while ((m = re.exec(html))) {
    const n = Number(m[1]);
    if (seen.has(n)) continue;
    const body = m[2];
    const img = body.match(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"/);
    const cnt = body.match(/>(\d+)<!-- --> episodes/);
    const lab = body.match(/<span class="text-2xl[^"]*">([\s\S]*?)<\/span>/);
    seen.set(n, {
      n,
      label: lab ? clean(lab[1]) : n === 0 ? 'Specials' : `Season ${n}`,
      count: cnt ? Number(cnt[1]) : 0,
      poster: img ? img[1] : null
    });
  }
  return { slug, title, seasons: [...seen.values()].sort((a, b) => a.n - b.n) };
}

export async function parseSeason(slug, season) {
  const html = unesc(await fetchText(`${SITE}/show/${slug}/${season}`));
  const re = new RegExp(`<a[^>]+href="/show/${slug}/${season}/(\\d+)"[^>]*>([\\s\\S]*?)<\\/a>`, 'g');
  const seen = new Map();
  let m;
  while ((m = re.exec(html))) {
    const e = Number(m[1]);
    if (seen.has(e)) continue;
    const body = m[2];
    const img = body.match(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"/);
    const dur = body.match(/<p class="mt-0\.5 text-xs text-zinc-500">([\s\S]*?)<\/p>/);
    seen.set(e, {
      e,
      title: img ? decodeEntities(img[2]) : `Episode ${e}`,
      thumb: img ? img[1] : null,
      dur: dur ? clean(dur[1]) : null
    });
  }
  return { slug, season, episodes: [...seen.values()].sort((a, b) => a.e - b.e) };
}

export async function parseEpisode(slug, season, ep) {
  const page = `${SITE}/show/${slug}/${season}/${ep}`;
  const html = unesc(await fetchText(page));
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const pos = html.indexOf('"servers":');
  const servers = (pos >= 0 ? braceJson(html, pos + 10) : null) || [];
  const leg = html.match(/"legacySrc":"([^"]*)"/);
  const poster = html.match(/"poster":"([^"]*)"/);
  return {
    page,
    title: h1 ? clean(h1[1]) : `Episode ${ep}`,
    poster: poster ? poster[1] : null,
    servers,
    legacySrc: leg && leg[1] ? leg[1] : null
  };
}

export async function resolveSources(ep) {
  const out = [];
  for (const s of ep.servers) {
    const src = String(s.src || '');
    if (!src) continue;
    const abs = src.startsWith('http') ? src : SITE + src;
    if (abs.includes('/api/hydrax/')) {
      try {
        const data = JSON.parse(await fetchText(abs));
        for (const q of data.qualities || []) {
          out.push({ label: q.label, kind: 'mp4', url: q.src });
        }
      } catch {}
    } else {
      out.push({ label: s.key === 'ra' ? 'Server' : s.key || 'Server', kind: 'hls', url: abs });
    }
  }
  if (ep.legacySrc) {
    out.push({
      label: 'Legacy',
      kind: /\.mp4(\?|$)/i.test(ep.legacySrc) ? 'mp4' : 'hls',
      url: ep.legacySrc
    });
  }
  const seen = new Set();
  return out.filter((s) => (seen.has(s.url) ? false : seen.add(s.url)));
}
