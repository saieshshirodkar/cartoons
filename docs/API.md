# toonix API

The app is a static frontend plus a small Node backend. The backend exists because
toonix.bond serves its HTML and JSON without `Access-Control-Allow-Origin`, so a
browser cannot read the catalog or resolve stream URLs directly. Every `/api/*`
route below is served by `dev.js` from the handlers in `api/`.

Base URL in local development:

```
http://localhost:8787
```

`PORT` overrides the port (`PORT=3000 node dev.js`). All routes are plain HTTP GET,
return JSON, and send `access-control-allow-origin: *`.

## Quick start

```bash
npm run dev
```

Open `http://localhost:8787`. Node 20 or newer.

## Common behavior

| Property | Value |
| --- | --- |
| Methods | `GET` |
| Auth | none |
| Response type | `application/json; charset=utf-8` |
| CORS | `access-control-allow-origin: *` |
| Errors | `{ "error": "message" }` with status `400`, `404`, `502`, or `500` |

Validation failures return `400`. Upstream failures (toonix.bond down, network
timeout, parse failure) return `502`. Unknown `/api/*` paths return `404`.

## GET /api/catalog

Returns every configured show with its seasons. This is the first request the
frontend makes.

**Parameters:** none.

**Response:** an array, not an object.

```json
[
  {
    "slug": "doraemon",
    "title": "Doraemon",
    "tag": "main",
    "seasons": [
      {
        "n": 0,
        "label": "Special Episodes",
        "count": 71,
        "poster": "https://image.tmdb.org/t/p/w440_and_h660_face/9ZN1P32SHviL3SV51qLivxycvcx.jpg"
      },
      {
        "n": 1,
        "label": "Season 1",
        "count": 52,
        "poster": "https://image.tmdb.org/t/p/w440_and_h660_face/9ZN1P32SHviL3SV51qLivxycvcx.jpg"
      }
    ]
  }
]
```

| Field | Type | Meaning |
| --- | --- | --- |
| `slug` | string | Show identifier, used by every other route |
| `title` | string | Display title scraped from the show page |
| `tag` | string | `main` for the primary catalog, `alt` for the extra mirrors |
| `seasons[].n` | number | Season number, `0` means specials |
| `seasons[].label` | string | Human label, e.g. `Season 9` |
| `seasons[].count` | number | Episode count advertised on the index |
| `seasons[].poster` | string or null | Poster image URL |

A failure on one show does not fail the response. That show comes back with
`"seasons": []` and the rest load normally.

Configured shows:

| Slug | Title | Seasons | Episodes |
| --- | --- | --- | --- |
| `doraemon` | Doraemon | 23 (`0` to `22`) | 1097 |
| `shin-chan` | Shin Chan | 17 | 802 |
| `doraemon-server-2` | Doraemon More | 19 | 882 |
| `shin-chan-server-2` | Shin Chan More | 18 | 759 |
| `doraemon-list-c` | Doraemon More 2 | 2 | 44 |
| `shin-chan-list-c` | Shin Chan More 2 | 1 | 59 |

Season `0` only exists on `doraemon` and holds 71 specials. Shin Chan specials live
inside the `-server-2` and `-list-c` mirrors.

**Caching:** memory and disk, 6 hours. Response header:

```
cache-control: public, s-maxage=21600, stale-while-revalidate=21600
```

## GET /api/season

Returns the episode list for one season.

**Parameters:**

| Name | Type | Required | Notes |
| --- | --- | --- | --- |
| `slug` | string | yes | Show slug from `/api/catalog` |
| `n` | integer | yes | Season number, `0` or greater |

```
GET /api/season?slug=doraemon&n=9
```

**Response:**

```json
{
  "slug": "doraemon",
  "season": 9,
  "episodes": [
    {
      "e": 4,
      "title": "The Robot God of Happiness - Nakhre Karne Wali Robot Car",
      "thumb": "https://user-images.lasyhost.tech/images/2026/01/75b78fcc4fe6d7df15206fbe79f2bcc6.jpg",
      "dur": "21 min"
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `slug` | string | Show slug |
| `season` | number | Season number |
| `episodes[].e` | number | Episode number, 1-based |
| `episodes[].title` | string | Episode title |
| `episodes[].thumb` | string or null | Thumbnail URL |
| `episodes[].dur` | string or null | Duration string, e.g. `21 min` |

Missing or non-numeric parameters return `400`:

```json
{ "error": "slug and n required" }
```

**Caching:** memory and disk, 6 hours, same headers as the catalog.

## GET /api/watch

Resolves one episode page into a list of playable sources. This is the only route
that touches the episode page and the source endpoints.

**Parameters:**

| Name | Type | Required | Notes |
| --- | --- | --- | --- |
| `slug` | string | yes | Show slug |
| `n` | integer | yes | Season number, `0` or greater |
| `e` | integer | yes | Episode number, 1 or greater |

```
GET /api/watch?slug=doraemon-server-2&n=1&e=1
```

**Response:**

```json
{
  "page": "https://toonix.bond/show/doraemon-server-2/1/1",
  "title": "Dream Town, Nobita Land",
  "poster": "https://image.tmdb.org/t/p/w440_and_h660_face/9ZN1P32SHviL3SV51qLivxycvcx.jpg",
  "servers": [
    {
      "key": "ra",
      "src": "/api/stream/s/vVBslpXloDYq5LB?t=1792721219882.JQGgayeZtyfiAIwz-rF5aBSh28iza5ZBf-rqXnsgRZI",
      "versions": [
        {
          "label": "Default",
          "src": "/api/stream/s/vVBslpXloDYq5LB?t=1792721219882.JQGgayeZtyfiAIwz-rF5aBSh28iza5ZBf-rqXnsgRZI"
        }
      ]
    }
  ],
  "legacySrc": null,
  "sources": [
    {
      "label": "Server",
      "kind": "hls",
      "url": "https://toonix.bond/api/stream/s/vVBslpXloDYq5LB?t=1792721219882.JQGgayeZtyfiAIwz-rF5aBSh28iza5ZBf-rqXnsgRZI"
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `page` | string | Upstream episode page |
| `title` | string | Episode title |
| `poster` | string or null | Poster image |
| `servers` | array | Raw server list from the page, unmodified |
| `legacySrc` | string or null | Legacy fallback URL from the page |
| `sources` | array | Resolved, playable sources. Use this |

### Source objects

```json
{ "label": "480p", "kind": "mp4", "url": "https://v1.hlsfastcdn.workers.dev/hx?d=..." }
```

| Field | Type | Meaning |
| --- | --- | --- |
| `label` | string | `480p`, `360p`, `720p`, `Legacy`, or `Server` |
| `kind` | string | `mp4` or `hls` |
| `url` | string | Absolute, directly playable URL |

Sources are sorted by the order they appear upstream, deduplicated by URL. A typical
episode returns two or three: the quality variants first, then `Legacy` when the page
has one.

**Playing `mp4`:** assign `url` to a `<video>` element. Range requests are supported
by the host, so seeking works. No CORS headers are needed for plain playback.

**Playing `hls`:** use hls.js (or native HLS on Safari) against `url`. Playlist hosts
and segment hosts both send `access-control-allow-origin: *`, so no proxy is involved.

There is no media byte proxy in this app. Video traffic goes straight from the browser
to the source host.

**Caching:** memory only, 5 minutes. Short TTL because signed URLs expire. Response
header:

```
cache-control: public, s-maxage=300, stale-while-revalidate=300
```

## Data model

```js
Show    { slug, title, tag, seasons[] }
Season  { n, label, count, poster }
Episode { e, title, thumb, dur }
Source  { label, kind: 'mp4' | 'hls', url }
```

The season list inside a show only carries counts. Fetch `/api/season` for titles and
thumbnails, then `/api/watch` for playback.

## Upstream reference

These are toonix.bond routes the backend reads. They are not part of this app's public
API, but they explain the data and its limits.

| Upstream route | Used for |
| --- | --- |
| `GET /show/:slug` | Show title and season grid |
| `GET /show/:slug/:season` | Episode grid |
| `GET /show/:slug/:season/:ep` | Episode title, `servers`, `legacySrc` |
| `GET /api/hydrax/:id?t=` | Quality list for `ad-hx` servers |
| `GET /api/stream/s/:id?t=` | HLS playlist for `ra` servers |
| `POST /api/view` | View counter, not called |

Three server families appear in `servers`:

1. `ad-hx` entries point at `/api/hydrax/:id?t=`. The response is
   `{ qualities: [{ label, src }], default, hosts }`. Each `src` is a signed sora MP4.
2. `ra` entries point at `/api/stream/s/:id?t=`, an HLS playlist with absolute segment
   URLs.
3. `legacySrc` is either an HLS playlist or an archive.org MP4, used when `servers` is
   empty. Common on Shin Chan.

### Tokens

The `t` parameter is an HMAC bound to the episode or stream id, with an expiry of
roughly 6 hours encoded in the leading millisecond timestamp. It cannot be reused
across ids and cannot be forged, so the backend must read the episode page each time
it needs a source. The 5 minute watch cache keeps URLs valid without hammering the
site.

Sora MP4 URLs carry `d=` and `e=`. `d` is base64 JSON:

```json
[
  "https://ht54jbxon18.sssrr.org/sora/157736022/",
  157736022,
  2097152,
  76,
  23974440,
  3,
  "ece9e6e5d8e33839e5f4a2bb4db7d565"
]
```

Fields are origin, byte length, chunk size, chunk count, a numeric stream id, quality
tier, and md5. Tier 2 is 360p, 3 is 480p, 4 is 720p. `e` is the expiry in milliseconds.
Changing either value produces a 403, so URLs must be passed through untouched.

The origin host (`*.sssrr.org`) rejects direct listing requests. The worker URL in
`sources[].url` is the playable form.

## Cache

`lib/cache.js` keeps entries in memory and optionally mirrors them to
`$TMPDIR/toonix-cache/*.json`. Keys are `catalog`, `season:<slug>:<n>`, and
`watch:<slug>:<n>:<e>`. Restarting the process keeps disk entries. Deleting the
directory forces a cold fetch.

| Route | TTL | Disk |
| --- | --- | --- |
| `/api/catalog` | 6 h | yes |
| `/api/season` | 6 h | yes |
| `/api/watch` | 5 min | no |

## Frontend routes

The static app uses hash routing, so no server rewrite is needed:

```
/#/doraemon/9/4
```

That is show slug, season, episode. With no hash it opens the first show. Watch
progress is saved per episode in `localStorage` under `progress`, and resumed when
the same episode is opened again.

## File layout

```
api/
  catalog.js      GET /api/catalog
  season.js       GET /api/season
  watch.js        GET /api/watch
lib/
  client.js       toonix.bond fetch and parse, source resolution
  cache.js        memory + disk cache
  http.js         JSON response helper
public/
  index.html
  css/style.css
  js/app.js
dev.js            local server, routes /api/* and serves public/
package.json
```

## Limits

- Scraping depends on toonix.bond markup. A markup change breaks the parsers in
  `lib/client.js`.
- Signed URLs expire. Do not cache `/api/watch` responses longer than 5 minutes.
- `parseShow` returns an empty season list for a show that fails, rather than an error.
  If the whole catalog is empty, the upstream site is down or blocking the request.
- No rate limiting. Keep requests modest; the disk cache absorbs repeated lookups.
