// Shared helpers for every Needle window.
(function () {
  const N = {};

  // ---- sample song used by previews when nothing is playing
  const SAMPLE = (() => {
    const art = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 300;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 300, 300);
      gr.addColorStop(0, '#2b0f1e'); gr.addColorStop(0.55, '#c2410c'); gr.addColorStop(1, '#f59e0b');
      g.fillStyle = gr; g.fillRect(0, 0, 300, 300);
      g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${120 + i * 3},60,0.08)`; g.beginPath(); g.arc(150 + Math.sin(i) * 60, 170 + Math.cos(i * 1.3) * 50, 20 + i * 2, 0, 7); g.fill(); }
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(255,255,255,.92)'; g.font = 'bold 34px Georgia'; g.textAlign = 'center'; g.fillText('NIGHTFALL', 150, 262);
      return c.toDataURL();
    })();
    return {
      art,
      media: () => ({ title: 'Golden Hour Drive', artist: 'The Lanterns', album: 'Nightfall', app: 'Needle', playing: true, position: 0, duration: 72, art, at: Date.now(), sample: true }),
      lyrics: { key: 'demo', synced: [
        { t: 0, text: 'City lights are fading out' }, { t: 6, text: 'Roll the windows, let it in' },
        { t: 12, text: 'Every mile a different sound' }, { t: 18, text: 'Hold the wheel and hold me close' },
        { t: 24, text: 'Golden hour on the road' }, { t: 30, text: 'We were never meant to stay' },
        { t: 36, text: 'Chasing sunsets down the coast' }, { t: 42, text: 'Turn it up and drive away' },
        { t: 48, text: 'Neon hums a lullaby' }, { t: 54, text: 'Every heartbeat on the dash' },
        { t: 60, text: 'Golden hour, golden hour' }, { t: 66, text: 'Let the night come rushing back' },
      ] },
    };
  })();
  N.sample = SAMPLE;

  // ---- demo bridge (used when a page is opened outside Electron, e.g. for design previews)
  if (!window.needle) {
    const listeners = {};
    const emit = (ch, v) => (listeners[ch] || []).forEach((f) => f(v));
    const on = (ch) => (fn) => { (listeners[ch] ||= []).push(fn); return () => {}; };
    const state = {
      settings: null, platform: 'darwin', version: '1.0.0', notch: true,
      media: { ...SAMPLE.media(), position: 42, volume: 0.14 },
      audio: {
        devices: [{ id: 'a', name: 'Headphone (Realtek(R) Audio)', def: true }, { id: 'b', name: 'Speaker (Realtek(R) Audio)', def: false }],
        apps: [{ pid: 0, name: 'System Sounds', vol: 1, sys: true }, { pid: 42, name: 'Spotify.exe', vol: 0.8, sys: false }],
        brightness: 100,
      },
      lyrics: SAMPLE.lyrics,
    };
    window.needle = {
      demo: true,
      getState: async () => {
        if (!state.settings) {
          state.settings = JSON.parse(localStorage.getItem('needle-demo') || 'null') || window.NEEDLE_DEFAULTS;
        }
        return state;
      },
      set: (key, value) => {
        const ks = key.split('.'); let o = state.settings;
        for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
        o[ks.at(-1)] = value; emit('settings', state.settings);
      },
      reset: () => {}, open: () => {}, closeSelf: () => {}, islandMouse: () => {}, islandFocus: () => {},
      sendBeat: () => {}, sendFace: () => {}, sendWallpaper: () => {}, link: () => {}, dragBy: () => {},
      media: (cmd, arg) => {
        const m = state.media;
        if (cmd === 'toggle') { m.position = N.pos(m); m.at = Date.now(); m.playing = !m.playing; }
        if (cmd === 'seek') { m.position = arg; m.at = Date.now(); }
        if (cmd === 'next' || cmd === 'prev') { m.position = 0; m.at = Date.now(); }
        emit('media', { ...m });
      },
      sys: (cmd, ...a) => { if (cmd === 'vol') { state.media.volume = Number(a[0]); emit('media', { ...state.media }); } },
      albumColor: () => {}, openCalendar: () => {}, pickPicture: async () => null, lockImage: async () => null,
      onAudio: on('audio'), onSys: on('sys'), onFullscreen: on('fullscreen'),
      onSettings: on('settings'), onMedia: on('media'), onLyrics: on('lyrics'), onMoment: on('moment'),
      onBeat: on('beat'), onKey: on('key'), onFace: on('face'), onRenderWallpaper: on('render-wallpaper'),
      _emit: emit,
    };
    setInterval(() => emit('sys', { cpu: 0.04 + Math.random() * 0.08, mem: 0.48 + Math.random() * 0.03 }), 2000);
  }

  // ---- time
  N.pos = (m) => {
    if (!m) return 0;
    const p = m.playing ? m.position + (Date.now() - m.at) / 1000 : m.position;
    return m.duration ? Math.min(p, m.duration) : p;
  };
  N.fmt = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  // ---- lyrics
  N.lineIndex = (lyr, t) => {
    if (!lyr?.synced?.length) return -1;
    let lo = 0, hi = lyr.synced.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (lyr.synced[mid].t <= t + 0.25) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  };

  // ---- colour from album art
  const cache = new Map();
  N.colors = (src) => new Promise((resolve) => {
    const fallback = { main: '#8b5cf6', vibrant: '#a855f7', dark: '#1c1530', light: '#ede9fe', palette: ['#8b5cf6', '#ec4899', '#f97316'] };
    if (!src) return resolve(fallback);
    if (cache.has(src)) return resolve(cache.get(src));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 32, 32);
      let d; try { d = g.getImageData(0, 0, 32, 32).data; } catch { return resolve(fallback); }
      const buckets = new Map(); let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const R = d[i], G = d[i + 1], B = d[i + 2];
        r += R; gg += G; b += B; n++;
        const k = `${R >> 5},${G >> 5},${B >> 5}`;
        const e = buckets.get(k) || { r: 0, g: 0, b: 0, n: 0 };
        e.r += R; e.g += G; e.b += B; e.n++; buckets.set(k, e);
      }
      const hex = (R, G, B) => '#' + [R, G, B].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
      const sat = (R, G, B) => { const mx = Math.max(R, G, B), mn = Math.min(R, G, B); return mx ? (mx - mn) / mx : 0; };
      const list = [...buckets.values()].map((e) => ({ r: e.r / e.n, g: e.g / e.n, b: e.b / e.n, n: e.n }));
      list.forEach((e) => { e.s = sat(e.r, e.g, e.b); e.l = (e.r + e.g + e.b) / 765; e.score = e.n * (0.25 + e.s) * (e.l > 0.12 && e.l < 0.95 ? 1 : 0.15); });
      list.sort((a, b2) => b2.score - a.score);
      const v = list[0] || { r: 139, g: 92, b: 246 };
      // boost vibrancy for UI use
      const boost = (e, f) => { const avg = (e.r + e.g + e.b) / 3; return [e.r + (e.r - avg) * f, e.g + (e.g - avg) * f, e.b + (e.b - avg) * f]; };
      const palette = list.slice(0, 5).map((e) => hex(...boost(e, 0.6)));
      const res = {
        main: hex(r / n, gg / n, b / n), vibrant: hex(...boost(v, 0.8)),
        dark: hex(r / n * 0.25, gg / n * 0.25, b / n * 0.25), light: hex(...boost(v, 0.3).map((x) => x + (255 - x) * 0.7)),
        palette: palette.length ? palette : fallback.palette,
      };
      cache.set(src, res); resolve(res);
    };
    img.onerror = () => resolve(fallback);
    img.src = src;
  });

  N.platformClass = () => {
    const p = new URLSearchParams(location.search).get('platform') || (navigator.platform.includes('Mac') ? 'darwin' : 'win32');
    document.documentElement.classList.add(p === 'darwin' ? 'mac' : p === 'win32' ? 'win' : 'linux');
    return p;
  };

  // ---- reusable equaliser-style bars
  N.bars = (el, count = 5) => {
    el.innerHTML = '';
    const bars = Array.from({ length: count }, () => { const s = document.createElement('i'); el.appendChild(s); return s; });
    let levels = null, playing = true, phase = Math.random() * 10;
    const tick = (ts) => {
      phase += 0.016;
      bars.forEach((b, i) => {
        let h;
        if (!playing) h = 0.18;
        else if (levels) h = 0.15 + 0.85 * (levels.bands?.[i % levels.bands.length] ?? levels.level);
        else h = 0.25 + 0.75 * Math.abs(Math.sin(phase * (2.2 + i * 0.7) + i * 1.7) * Math.cos(phase * (1.3 + i * 0.4)));
        b.style.transform = `scaleY(${h.toFixed(3)})`;
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return { setLevels: (l) => { levels = l; }, setPlaying: (p) => { playing = p; } };
  };

  window.N = N;
})();
