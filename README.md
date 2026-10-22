# toonix ui

Personal browser for Doraemon and Shin Chan episodes, scraped from toonix.bond.

Plain HTML, CSS, and JS on the frontend. One small Node process serves the static
files and exposes three JSON endpoints that parse the upstream site. No framework,
no build step, no dependencies.

## Run

```bash
npm run dev
```

Then open `http://localhost:8787`. Node 20+.

`PORT=3000 npm run dev` changes the port.

## How it works

toonix.bond does not send CORS headers, so the browser cannot read its pages or API.
The Node backend does the scraping and returns normalized JSON. Video is not proxied:
playable URLs point straight at the source hosts, which do allow cross-origin media.

- `/api/catalog` lists shows and seasons.
- `/api/season?slug=&n=` lists episodes.
- `/api/watch?slug=&n=&e=` returns playable sources.

Full request and response documentation: [docs/API.md](docs/API.md).

## Layout

```
api/        route handlers
lib/        scraper, cache, response helper
public/     index.html, css, js
dev.js      local server
docs/       API reference
```

## Notes

- Doraemon season 0 holds the specials.
- Extra episode mirrors are exposed as separate shows.
- Watch progress is stored in `localStorage`.
