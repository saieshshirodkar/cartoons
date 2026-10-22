const $ = (s) => document.querySelector(s);
const video = $('#video');
const overlay = $('#overlay');
const showsEl = $('#shows');
const seasonsEl = $('#seasons');
const epsEl = $('#eps');
const srcEl = $('#sources');
const srcInfo = $('#srcinfo');
const qEl = $('#q');
const titleEl = $('#ep-title');
const subEl = $('#ep-sub');

const LS = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  }
};

const state = {
  catalog: [],
  show: null,
  season: null,
  ep: null,
  episodes: [],
  sources: [],
  sourceIdx: 0,
  hls: null,
  filter: '',
  progress: LS.get('progress', {})
};

const api = async (p) => {
  const r = await fetch(p);
  if (!r.ok) throw new Error(p + ' ' + r.status);
  return await r.json();
};

const key = (slug, n, e) => `${slug}:${n}:${e}`;
const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

function setHash(slug, n, e) {
  const h = `#/${slug}/${n}/${e}`;
  if (location.hash !== h) location.hash = h;
}

function parseHash() {
  const m = location.hash.match(/^#\/([^/]+)\/(\d+)\/(\d+)/);
  return m ? { slug: m[1], n: Number(m[2]), e: Number(m[3]) } : null;
}

function renderShows() {
  showsEl.innerHTML = '';
  for (const s of state.catalog) {
    const b = document.createElement('button');
    b.textContent = s.title;
    b.className = (state.show?.slug === s.slug ? 'on' : '') + (s.tag === 'alt' ? ' alt' : '');
    b.onclick = () => {
      state.show = s;
      const first = s.seasons[0];
      state.season = first?.n ?? 1;
      renderShows();
      renderSeasons();
      loadSeason(state.season).then(() => {
        if (state.episodes.length) setHash(s.slug, state.season, state.episodes[0].e);
      });
    };
    showsEl.appendChild(b);
  }
}

function renderSeasons() {
  seasonsEl.innerHTML = '';
  const seasons = state.show?.seasons || [];
  for (const s of seasons) {
    const b = document.createElement('button');
    b.textContent = `${s.label} · ${s.count}`;
    b.className = state.season === s.n ? 'on' : '';
    b.onclick = () => {
      state.season = s.n;
      renderSeasons();
      loadSeason(s.n).then(() => {
        if (state.episodes.length) setHash(state.show.slug, s.n, state.episodes[0].e);
      });
    };
    seasonsEl.appendChild(b);
  }
}

function epProgress(ep) {
  const p = state.progress[key(state.show.slug, state.season, ep.e)];
  if (!p || !p.d) return 0;
  return Math.min(100, (p.t / p.d) * 100);
}

function renderEps() {
  epsEl.innerHTML = '';
  const list = state.episodes.filter((x) => !state.filter || x.title.toLowerCase().includes(state.filter));
  if (!list.length) {
    epsEl.innerHTML = '<div class="empty">no episodes</div>';
    return;
  }
  for (const ep of list) {
    const card = document.createElement('button');
    card.className = 'card' + (state.ep === ep.e ? ' on' : '');
    const pct = epProgress(ep);
    card.innerHTML = `
      <img loading="lazy" src="${ep.thumb || ''}" alt="">
      <div class="txt">
        <span class="num">E${ep.e}</span>
        <span class="ttl">${ep.title.replace(/</g, '&lt;')}</span>
        <span class="time">${ep.dur || ''}${pct > 2 ? ' · ' + Math.round(pct) + '%' : ''}</span>
      </div>
      <span class="bar" style="width:${pct}%"></span>`;
    card.onclick = () => loadEpisode(ep.e);
    epsEl.appendChild(card);
  }
}

async function loadCatalog() {
  state.catalog = await api('/api/catalog');
  const r = parseHash();
  state.show = state.catalog.find((s) => s.slug === r?.slug) || state.catalog[0];
  state.season = r?.n ?? state.show.seasons[0]?.n ?? 1;
  renderShows();
  renderSeasons();
  await loadSeason(state.season);
  if (r) await loadEpisode(r.e);
}

async function loadSeason(n) {
  epsEl.innerHTML = '<div class="loading">loading episodes…</div>';
  const d = await api(`/api/season?slug=${encodeURIComponent(state.show.slug)}&n=${n}`);
  state.episodes = d.episodes;
  renderEps();
}

function clearVideo() {
  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }
  video.removeAttribute('src');
  video.load();
}

function renderSources() {
  srcEl.innerHTML = '';
  state.sources.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = s.label;
    b.className = i === state.sourceIdx ? 'on' : '';
    b.onclick = () => {
      state.sourceIdx = i;
      renderSources();
      playSource();
    };
    srcEl.appendChild(b);
  });
}

function playSource(saveTime = true) {
  const src = state.sources[state.sourceIdx];
  if (!src) return;
  const at = saveTime ? state.progress[key(state.show.slug, state.season, state.ep)]?.t || 0 : 0;
  clearVideo();
  overlay.classList.add('hide');
  srcInfo.textContent = `${src.kind} · ${src.label} · ${src.url}`;
  const start = () => {
    if (at > 2) video.currentTime = at;
    video.play().catch(() => {});
  };
  if (src.kind === 'hls') {
    if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ maxBufferLength: 40, backBufferLength: 30 });
      hls.loadSource(src.url);
      hls.attachMedia(video);
      hls.on(window.Hls.Events.MANIFEST_PARSED, start);
      hls.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          hls.destroy();
          state.hls = null;
          if (state.sourceIdx < state.sources.length - 1) {
            state.sourceIdx++;
            renderSources();
            playSource(false);
          }
        }
      });
      state.hls = hls;
    } else {
      video.src = src.url;
      video.addEventListener('loadedmetadata', start, { once: true });
    }
  } else {
    video.src = src.url;
    video.addEventListener('loadedmetadata', start, { once: true });
    video.addEventListener('error', () => {
      if (state.sourceIdx < state.sources.length - 1) {
        state.sourceIdx++;
        renderSources();
        playSource(false);
      }
    }, { once: true });
  }
}

async function loadEpisode(e) {
  state.ep = e;
  renderEps();
  const ep = state.episodes.find((x) => x.e === e);
  titleEl.textContent = ep?.title || `Episode ${e}`;
  subEl.textContent = `${state.show.title} · ${state.show.seasons.find((s) => s.n === state.season)?.label || 'Season ' + state.season} · E${e}`;
  setHash(state.show.slug, state.season, e);
  srcEl.innerHTML = '<span class="loading">resolving…</span>';
  try {
    const d = await api(`/api/watch?slug=${encodeURIComponent(state.show.slug)}&n=${state.season}&e=${e}`);
    state.sources = d.sources || [];
    state.sourceIdx = 0;
    if (ep) titleEl.textContent = d.title || ep.title;
    renderSources();
    if (!state.sources.length) {
      srcInfo.textContent = 'no playable source';
      overlay.textContent = 'no source';
      overlay.classList.remove('hide');
      return;
    }
    playSource();
  } catch (err) {
    srcInfo.textContent = String(err.message || err);
    overlay.textContent = 'resolve failed';
    overlay.classList.remove('hide');
  }
}

function step(delta) {
  const idx = state.episodes.findIndex((x) => x.e === state.ep);
  const next = state.episodes[idx + delta];
  if (next) loadEpisode(next.e);
}

video.addEventListener('timeupdate', () => {
  if (!state.ep || !video.duration || !isFinite(video.duration)) return;
  const k = key(state.show.slug, state.season, state.ep);
  state.progress[k] = { t: video.currentTime, d: video.duration };
  LS.set('progress', state.progress);
});

video.addEventListener('ended', () => step(1));

video.addEventListener('error', () => {
  if (state.sources.length && state.sourceIdx < state.sources.length - 1) {
    state.sourceIdx++;
    renderSources();
    playSource(false);
  }
});

document.addEventListener('keydown', (ev) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const k = ev.key.toLowerCase();
  if (k === ' ') {
    ev.preventDefault();
    video.paused ? video.play() : video.pause();
  } else if (k === 'arrowright') video.currentTime += 10;
  else if (k === 'arrowleft') video.currentTime -= 10;
  else if (k === 'arrowup') video.volume = Math.min(1, video.volume + 0.05);
  else if (k === 'arrowdown') video.volume = Math.max(0, video.volume - 0.05);
  else if (k === 'f') video.requestFullscreen?.();
  else if (k === 'm') video.muted = !video.muted;
  else if (k === 'n') step(1);
  else if (k === 'p') step(-1);
});

$('#next').onclick = () => step(1);
$('#prev').onclick = () => step(-1);

qEl.addEventListener('input', () => {
  state.filter = qEl.value.trim().toLowerCase();
  renderEps();
});

window.addEventListener('hashchange', async () => {
  const r = parseHash();
  if (!r) return;
  if (r.slug !== state.show?.slug) {
    state.show = state.catalog.find((s) => s.slug === r.slug) || state.show;
    state.season = r.n;
    renderShows();
    renderSeasons();
    await loadSeason(r.n);
  } else if (r.n !== state.season) {
    state.season = r.n;
    renderSeasons();
    await loadSeason(r.n);
  }
  if (r.e !== state.ep) await loadEpisode(r.e);
});

loadCatalog().catch((e) => {
  overlay.textContent = 'catalog failed';
  srcInfo.textContent = String(e.message || e);
});
