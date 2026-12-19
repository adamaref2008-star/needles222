// Needle — the Island
(async function () {
  const platform = N.platformClass();
  const IS_MAC = platform === 'darwin';
  const st = await needle.getState();
  const hasNotch = new URLSearchParams(location.search).get('notch') === 'true' || (needle.demo && st.notch);
  let S = st.settings, media = st.media, lyr = st.lyrics;
  let colors = await N.colors(media.art);

  const $ = (id) => document.getElementById(id);
  const island = $('island'), stage = $('stage');
  const icon = (n) => ICONS[n];

  // ------------------------------------------------------------------ state machine
  let mode = 'idle';            // idle | compact | moment | open
  let moment = null, momentTimer = null;
  let hover = false, openTimer = null, closeTimer = null;
  let pageIdx = 0;

  const NOTCH_W = 200;
  function dims(m) {
    const big = S.island.size === 'big';
    const floating = S.island.shape === 'floating' || !hasNotch && S.island.shape === 'floating';
    const top = floating ? 8 : 0;
    const notch = hasNotch && !floating;
    const hc = notch ? 34 : big ? 40 : 34;
    switch (m) {
      case 'hidden': return { w: 120, h: 8, top, hc };
      case 'idle': return notch ? { w: NOTCH_W, h: 32, top, hc } : { w: 140, h: floating ? 8 : 6, top: floating ? 6 : 0, hc };
      case 'compact': return { w: notch ? NOTCH_W + 96 : big ? 340 : 240, h: hc, top, hc };
      case 'moment': return { w: notch ? NOTCH_W + 150 : 330, h: hc, top, hc };
      case 'open': return { w: big ? 500 : 460, h: (big ? 200 : 186) + (notch ? 26 : 0), top, hc };
    }
  }
  function apply() {
    const want = !S.island.enabled ? 'hidden' : mode;
    const d = dims(want);
    const floating = S.island.shape === 'floating';
    const r = want === 'open' ? 26 : want === 'idle' && !hasNotch ? 6 : Math.min(18, d.h / 2);
    island.style.setProperty('--w', d.w + 'px');
    island.style.setProperty('--h', d.h + 'px');
    island.style.setProperty('--top', d.top + 'px');
    island.style.setProperty('--r', r + 'px');
    island.style.setProperty('--r-top', floating ? r + 'px' : want === 'open' ? '0px' : '0px');
    island.style.setProperty('--h-compact', d.hc + 'px');
    island.style.setProperty('--pad-top', (hasNotch && !floating && want === 'open' ? 22 : 0) + 'px');
    stage.style.setProperty('--w', d.w + 'px');
    stage.style.setProperty('--top', d.top + 'px');
    stage.style.setProperty('--scale', S.island.scale / 100);
    island.className = `island state-${want} look-${S.island.look}` + (!hasNotch && want === 'idle' ? ' handle' : '');
    $('compact').classList.toggle('show', want === 'compact');
    $('moment').classList.toggle('show', want === 'moment');
    $('open').classList.toggle('show', want === 'open');
    $('cTitle').parentElement.style.display = (!hasNotch || floating) && S.island.size === 'big' ? '' : 'none';
    if (!hasNotch || floating) $('compact').style.justifyContent = 'space-between';
  }
  function baseMode() { return media.title || timer.running ? 'compact' : 'idle'; }
  function setMode(m) {
    if (mode === m) return;
    mode = m; apply();
    if (m === 'open') renderPages();
  }
  function settle() { if (mode !== 'open' && !moment) setMode(baseMode()); }

  // ------------------------------------------------------------------ hover / mouse
  island.addEventListener('mouseenter', () => {
    hover = true; needle.islandMouse(true);
    clearTimeout(closeTimer);
    if (S.island.hoverToOpen) openTimer = setTimeout(() => openIsland(), 140);
  });
  island.addEventListener('mouseleave', () => {
    hover = false; clearTimeout(openTimer);
    closeTimer = setTimeout(() => { if (!hover && !notesFocused()) { needle.islandMouse(false); if (mode === 'open') { setMode(moment ? 'moment' : baseMode()); } } }, 380);
  });
  island.addEventListener('click', (e) => { if (mode !== 'open') { openIsland(); e.stopPropagation(); } });
  const notesFocused = () => document.activeElement?.tagName === 'TEXTAREA';
  function openIsland() { if (!S.island.enabled) return; clearTimeout(momentTimer); moment = null; setMode('open'); }
  document.addEventListener('mousedown', (e) => { if (!island.contains(e.target)) { document.activeElement?.blur(); } });

  // page switching: horizontal swipe (trackpad) or wheel
  let wheelLock = 0;
  island.addEventListener('wheel', (e) => {
    if (mode !== 'open' || e.target.tagName === 'TEXTAREA') return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 12 || Date.now() < wheelLock) return;
    wheelLock = Date.now() + 450;
    goPage(pageIdx + (d > 0 ? 1 : -1));
  }, { passive: true });

  // ------------------------------------------------------------------ compact
  const cBars = N.bars($('cBars'), 4);
  let lastArt = null;
  function updateCompact() {
    const a = $('cArt');
    if (media.art !== lastArt) { a.style.backgroundImage = media.art ? `url("${media.art}")` : ''; }
    a.classList.toggle('paused', !media.playing);
    a.classList.toggle('vinyl', S.island.cover === 'vinyl');
    cBars.setPlaying(media.playing);
    $('cBars').style.display = media.title && !timer.running ? '' : 'none';
    a.style.visibility = media.title ? '' : 'hidden';
    const t = $('cTitle');
    t.textContent = media.title ? `${media.title} · ${media.artist}` : '';
    requestAnimationFrame(() => {
      const over = t.scrollWidth - t.parentElement.clientWidth;
      t.classList.toggle('marquee', over > 4);
      t.style.setProperty('--mq-x', -(over + 16) + 'px'); t.style.setProperty('--mq', Math.max(6, over / 18) + 's');
    });
  }
  async function updateColors() {
    colors = await N.colors(media.art);
    island.style.setProperty('--accent', colors.vibrant);
    document.documentElement.style.setProperty('--accent', colors.vibrant);
  }

  // ------------------------------------------------------------------ moments
  function showMoment(html, ms = 1800) {
    if (mode === 'open') return;
    moment = true;
    $('moment').innerHTML = html;
    setMode('moment');
    island.classList.add('bump'); setTimeout(() => island.classList.remove('bump'), 460);
    clearTimeout(momentTimer);
    momentTimer = setTimeout(() => { moment = null; setMode(hover && mode === 'open' ? 'open' : baseMode()); }, ms);
  }
  function updateMomentInPlace(html) { if (moment && mode === 'moment') { $('moment').innerHTML = html; clearTimeout(momentTimer); momentTimer = setTimeout(() => { moment = null; setMode(baseMode()); }, 1600); return true; } return false; }

  needle.onMoment(async (m) => {
    if (m.type === 'volume' && S.island.volume) {
      const v = Math.round((m.muted ? 0 : m.value) * 100);
      const html = `${icon(m.muted || v === 0 ? 'mute' : 'volume')}<div class="m-bar"><i style="width:${v}%"></i></div><span class="m-val">${v}</span>`;
      if (!updateMomentInPlace(html)) showMoment(html);
    }
    if (m.type === 'charging' && S.island.charging) {
      let pct = '';
      try { const b = await navigator.getBattery(); pct = Math.round(b.level * 100); } catch {}
      showMoment(m.value
        ? `<span class="green">${icon('bolt')}</span><span class="grow">Charging</span><span class="m-val green">${pct}%</span><div class="batt"><i style="width:${pct || 100}%"></i></div>`
        : `<span class="grow">On Battery</span><span class="m-val">${pct}%</span><div class="batt"><i style="width:${pct || 100}%;background:#fff"></i></div>`, 2400);
    }
  });

  // headphones
  let knownOutputs = null;
  const PHONES = /airpods|headphone|earbuds|buds|headset|beats|wh-|wf-|jabra|bose|sony|soundcore|jbl|sennheiser|pixel buds/i;
  async function scanOutputs(announce) {
    try {
      const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const names = new Set(list.map((d) => d.label));
      if (announce && knownOutputs && S.headphones.showInIsland) {
        for (const n of names) if (!knownOutputs.has(n) && PHONES.test(n)) {
          const clean = n.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^(Headphones|Headset|Kopfhörer)\s*/i, '').trim();
          const pod = S.headphones.style === '360' ? `<span class="pod">${icon('airpod')}</span>` : `<span class="pod still">${icon('airpods')}</span>`;
          showMoment(`${pod}<span class="grow">${esc(clean || 'Headphones')}</span><span class="m-val green">Connected</span>`, 3000);
          break;
        }
      }
      knownOutputs = names;
    } catch {}
  }
  navigator.mediaDevices?.addEventListener('devicechange', () => setTimeout(() => scanOutputs(true), 600));
  scanOutputs(false);

  // keys + Michael
  const mich = $('michael'); let michT = null;
  const KEYNAMES = { 57: '␣', 28: '⏎', 14: '⌫', 15: '⇥', 1: 'esc', 42: '⇧', 54: '⇧', 29: '⌃', 56: '⌥', 3675: '⌘', 3676: '⌘' };
  const QWERTY = '  1234567890-=  QWERTYUIOP[]  ASDFGHJKL;\'` \\ZXCVBNM,./';
  needle.onKey(({ code }) => {
    if (!S.keys.enabled) return;
    KeySounds.setEq(S.sound.bands, S.sound.eq);
    KeySounds.play(S.keys.sound, S.keys.volume, code);
    if (S.keys.michael && S.island.enabled) {
      mich.firstChild.textContent = KEYNAMES[code] || (QWERTY[code] && QWERTY[code].trim()) || '•';
      mich.classList.add('on', 'press');
      setTimeout(() => mich.classList.remove('press'), 70);
      clearTimeout(michT); michT = setTimeout(() => mich.classList.remove('on'), 1800);
    }
  });

  // beat levels (from Beat Glow's audio analyser, when it runs)
  let beatTimeout;
  needle.onBeat((l) => { cBars.setLevels(l); pBars?.setLevels(l); clearTimeout(beatTimeout); beatTimeout = setTimeout(() => { cBars.setLevels(null); pBars?.setLevels(null); }, 400); });

  // ------------------------------------------------------------------ open pages
  let pBars = null;
  function pageList() {
    const p = ['player'];
    if (S.island.weather) p.push('weather');
    if (S.island.timer) p.push('timer');
    if (S.island.notes) p.push('notes');
    return p;
  }
  function goPage(i) {
    const list = pageList();
    pageIdx = Math.max(0, Math.min(list.length - 1, i));
    [...$('pages').children].forEach((el, k) => { el.classList.toggle('left', k < pageIdx); el.classList.toggle('right', k > pageIdx); });
    [...$('dots').children].forEach((d, k) => d.classList.toggle('on', k === pageIdx));
    if (list[pageIdx] === 'weather') loadWeather();
  }
  function renderPages() {
    const list = pageList();
    const host = $('pages'); host.innerHTML = '';
    $('dots').innerHTML = list.length > 1 ? list.map(() => '<i></i>').join('') : '';
    for (const p of list) {
      const el = document.createElement('div'); el.className = 'page ' + p;
      host.appendChild(el);
      ({ player: buildPlayer, weather: buildWeather, timer: buildTimer, notes: buildNotes })[p](el);
    }
    goPage(Math.min(pageIdx, list.length - 1));
  }

  function buildPlayer(el) {
    if (!media.title) {
      el.innerHTML = `<div class="empty"><b>Nothing Playing</b>${IS_MAC ? 'Play something in Spotify or Music' : 'Play something in Spotify, Apple Music or your browser'}</div>`;
      pBars = null; return;
    }
    el.innerHTML = `
      <div class="p-top">
        <div class="p-art"></div>
        <div class="p-meta"><div class="p-title"></div><div class="p-artist"></div></div>
        <div class="p-side"><div class="bars"></div><button class="icon-btn lyr" title="Lyrics">${icon('quote')}</button></div>
      </div>
      <div class="p-prog"><span class="t1">0:00</span><div class="p-track"><i></i></div><span class="t2">0:00</span></div>
      <div class="p-ctl">
        <button class="prev">${icon('prev')}</button><button class="play">${icon(media.playing ? 'pause' : 'play')}</button><button class="next">${icon('next')}</button>
      </div>`;
    pBars = N.bars(el.querySelector('.bars'), 5);
    el.querySelector('.prev').onclick = () => needle.media('prev');
    el.querySelector('.next').onclick = () => needle.media('next');
    el.querySelector('.play').onclick = () => needle.media('toggle');
    el.querySelector('.lyr').onclick = () => needle.open('lyrics');
    const track = el.querySelector('.p-track');
    track.onclick = (e) => { const r = track.getBoundingClientRect(); needle.media('seek', ((e.clientX - r.left) / r.width) * media.duration); };
    fillPlayer();
  }
  function fillPlayer() {
    const el = $('pages').querySelector('.page.player'); if (!el || !el.querySelector('.p-art')) return;
    const a = el.querySelector('.p-art');
    const vinyl = S.island.cover === 'vinyl';
    a.classList.toggle('vinyl', vinyl);
    a.style.backgroundImage = vinyl ? '' : media.art ? `url("${media.art}")` : '';
    a.style.setProperty('--art', media.art ? `url("${media.art}")` : 'none');
    a.classList.toggle('paused', !media.playing);
    el.querySelector('.p-title').textContent = media.title;
    el.querySelector('.p-artist').textContent = media.artist;
    el.querySelector('.play').innerHTML = icon(media.playing ? 'pause' : 'play');
    pBars?.setPlaying(media.playing);
  }
  function tickPlayer() {
    requestAnimationFrame(tickPlayer);
    if (mode !== 'open') return;
    const el = $('pages').querySelector('.page.player .p-prog'); if (!el) return;
    const p = N.pos(media);
    el.querySelector('i').style.width = (media.duration ? (p / media.duration) * 100 : 0) + '%';
    el.querySelector('.t1').textContent = N.fmt(p);
    el.querySelector('.t2').textContent = '-' + N.fmt(media.duration - p);
  }
  requestAnimationFrame(tickPlayer);

  // weather (Open-Meteo, no key)
  let weather = null, weatherAt = 0;
  const WCODE = (c) => c <= 1 ? ['sun', 'Clear'] : c <= 3 ? ['cloud', 'Partly Cloudy'] : c <= 48 ? ['cloud', 'Fog'] : c <= 67 || (c >= 80 && c <= 82) ? ['rain', 'Rain'] : c <= 77 || c === 85 || c === 86 ? ['cloud', 'Snow'] : ['rain', 'Storms'];
  async function loadWeather() {
    if (weather && Date.now() - weatherAt < 15 * 60e3) return fillWeather();
    try {
      const loc = await (await fetch('https://ipwho.is/')).json();
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`)).json();
      const fahr = ['US', 'LR', 'MM'].includes(loc.country_code);
      const cv = (c) => Math.round(fahr ? c * 9 / 5 + 32 : c);
      weather = { city: loc.city, temp: cv(w.current.temperature_2m), code: w.current.weather_code, hi: cv(w.daily.temperature_2m_max[0]), lo: cv(w.daily.temperature_2m_min[0]) };
      weatherAt = Date.now();
    } catch { weather = null; }
    fillWeather();
  }
  function buildWeather(el) { el.innerHTML = '<div class="w"><div class="empty">Loading weather…</div></div>'; fillWeather(); }
  function fillWeather() {
    const el = $('pages').querySelector('.page.weather'); if (!el) return;
    if (!weather) { el.innerHTML = '<div class="w"><div class="empty" style="width:100%">Weather is on its way…</div></div>'; return; }
    const [ic, name] = WCODE(weather.code);
    el.innerHTML = `<div class="w"><div class="w-ic">${icon(ic)}</div><div class="w-temp">${weather.temp}°</div><div class="w-info"><b>${esc(weather.city || '')}</b>${name}<br>H:${weather.hi}°  L:${weather.lo}°</div></div>`;
  }

  // timer
  const timer = { running: false, end: 0, left: 300 };
  function buildTimer(el) {
    el.innerHTML = `<div class="t"><div class="t-digits"></div>
      <div class="t-row">${[1, 5, 10, 25].map((m) => `<button class="pill" data-m="${m}">${m} min</button>`).join('')}</div>
      <div class="t-row"><button class="pill orange go"></button><button class="pill reset">Reset</button></div></div>`;
    el.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { timer.left = b.dataset.m * 60; timer.running = true; timer.end = Date.now() + timer.left * 1000; fillTimer(); });
    el.querySelector('.go').onclick = () => {
      if (timer.running) { timer.left = Math.max(0, (timer.end - Date.now()) / 1000); timer.running = false; }
      else { timer.running = true; timer.end = Date.now() + timer.left * 1000; }
      fillTimer();
    };
    el.querySelector('.reset').onclick = () => { timer.running = false; timer.left = 300; fillTimer(); };
    fillTimer();
  }
  function timerLeft() { return timer.running ? Math.max(0, (timer.end - Date.now()) / 1000) : timer.left; }
  function fillTimer() {
    const el = $('pages').querySelector('.page.timer');
    if (el) { el.querySelector('.t-digits').textContent = N.fmt(Math.ceil(timerLeft())); el.querySelector('.go').textContent = timer.running ? 'Pause' : 'Start'; }
    $('cTimer').classList.toggle('on', timer.running);
    $('cTimer').textContent = N.fmt(Math.ceil(timerLeft()));
    updateCompact();
  }
  setInterval(() => {
    if (!timer.running) return;
    if (timerLeft() <= 0) {
      timer.running = false; timer.left = 300; fillTimer(); chime();
      showMoment(`<span style="color:#ffb340">${icon('timer')}</span><span class="grow">Time’s up</span>`, 4000);
      return;
    }
    fillTimer(); settle();
  }, 250);
  function chime() {
    try {
      const c = new AudioContext();
      [880, 1318.5, 1760].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, c.currentTime + i * 0.18); g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + i * 0.18 + 0.9); o.connect(g); g.connect(c.destination); o.start(c.currentTime + i * 0.18); o.stop(c.currentTime + i * 0.18 + 1); });
    } catch {}
  }

  // notes
  let noteSave;
  function buildNotes(el) {
    el.classList.add('notes');
    el.innerHTML = '<textarea placeholder="A note for later…" spellcheck="false"></textarea>';
    const ta = el.querySelector('textarea');
    ta.value = S.notes.text || '';
    ta.addEventListener('mousedown', () => needle.islandFocus());
    ta.addEventListener('input', () => { clearTimeout(noteSave); noteSave = setTimeout(() => needle.set('notes.text', ta.value), 400); });
    ta.addEventListener('blur', () => { if (!hover) island.dispatchEvent(new Event('mouseleave')); });
  }

  // ------------------------------------------------------------------ wallpaper renderer
  needle.onRenderWallpaper(async (req) => {
    const c = document.createElement('canvas'); c.width = req.width; c.height = req.height;
    const g = c.getContext('2d');
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = req.art; });
    if (!img) return;
    const col = await N.colors(req.art);
    const W = c.width, H = c.height;
    const cover = (blur, bright) => { const s = Math.max(W, H) * 1.2; g.filter = `blur(${blur}px) brightness(${bright}) saturate(1.3)`; g.drawImage(img, (W - s) / 2, (H - s) / 2, s, s); g.filter = 'none'; };
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    if (req.look === 'gradient') {
      const gr = g.createLinearGradient(0, 0, W, H);
      col.palette.forEach((p, i) => gr.addColorStop(i / Math.max(1, col.palette.length - 1), p));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.25; cover(Math.round(W / 20), 1); g.globalAlpha = 1;
    } else if (req.look === 'poster') {
      g.fillStyle = col.dark; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.35; cover(Math.round(W / 25), 0.6); g.globalAlpha = 1;
      const s = H * 0.5, x = W * 0.12, y = (H - s) / 2;
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = H * 0.05; g.shadowOffsetY = H * 0.015;
      g.save(); rr(x, y, s, s, s * 0.03); g.clip(); g.shadowColor = 'transparent'; g.drawImage(img, x, y, s, s); g.restore();
      g.shadowColor = 'transparent';
      g.fillStyle = '#fff'; g.font = `800 ${Math.round(H * 0.06)}px -apple-system, "Segoe UI", sans-serif`; g.textBaseline = 'top';
      g.fillText(req.title, x + s + W * 0.05, y + s * 0.3, W * 0.4);
      g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `500 ${Math.round(H * 0.032)}px -apple-system, "Segoe UI", sans-serif`;
      g.fillText(req.artist, x + s + W * 0.05, y + s * 0.3 + H * 0.085, W * 0.4);
    } else {
      cover(Math.round(W / 22), 0.7);
      const s = H * 0.38, x = (W - s) / 2, y = (H - s) / 2;
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = H * 0.06; g.shadowOffsetY = H * 0.02;
      g.fillStyle = '#000'; rr(x, y, s, s, s * 0.04); g.fill();
      g.shadowColor = 'transparent';
      g.save(); rr(x, y, s, s, s * 0.04); g.clip(); g.drawImage(img, x, y, s, s); g.restore();
    }
    needle.sendWallpaper(c.toDataURL('image/png'));
  });

  // ------------------------------------------------------------------ wiring
  needle.onSettings((s) => { const prevPages = pageList().join(); S = s; apply(); updateCompact(); if (mode === 'open') { if (pageList().join() !== prevPages) renderPages(); else fillPlayer(); } settle(); });
  needle.onMedia((m) => {
    const newTrack = m.title !== media.title || m.art !== media.art;
    const wasPlaying = media.playing;
    media = m;
    if (newTrack) updateColors();
    updateCompact();
    if (mode === 'open') { const el = $('pages').querySelector('.page.player'); if (el && (!!el.querySelector('.p-art')) !== !!m.title) renderPages(); else fillPlayer(); }
    settle();
    if (newTrack && m.title && mode === 'compact' && wasPlaying !== undefined) { island.classList.add('bump'); setTimeout(() => island.classList.remove('bump'), 460); }
  });
  needle.onLyrics((l) => { lyr = l; });

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  await updateColors();
  updateCompact();
  mode = baseMode();
  apply();
  if (needle.demo && new URLSearchParams(location.search).get('state') === 'open') { setMode('open'); }
})();
