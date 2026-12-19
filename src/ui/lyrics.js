// Full-screen lyrics + the "away" player screen
(async function () {
  N.platformClass();
  const params = new URLSearchParams(location.search);
  let lockMode = params.get('mode') === 'lock';
  const st = await needle.getState();
  let S = st.settings, media = st.media;
  const $ = (id) => document.getElementById(id);
  const lv = new LyricsView($('lv'));
  const ic = (n) => ICONS[n];

  $('close').innerHTML = ic('close');
  for (const root of [$('bar'), $('lctl')]) {
    root.querySelector('.prev').innerHTML = ic('prev');
    root.querySelector('.next').innerHTML = ic('next');
    root.querySelector('.prev').onclick = (e) => { e.stopPropagation(); needle.media('prev'); };
    root.querySelector('.next').onclick = (e) => { e.stopPropagation(); needle.media('next'); };
    root.querySelector('.play').onclick = (e) => { e.stopPropagation(); needle.media('toggle'); };
  }
  function chime(kind) {
    try {
      const c = new AudioContext(), t = c.currentTime;
      const notes = kind === 'lock' ? [[880, 0], [660, 0.07]] : [[660, 0], [990, 0.08]];
      notes.forEach(([f, d]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.2, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + 0.3); });
    } catch {}
  }
  const startedLocked = lockMode;
  const close = () => {
    if (startedLocked && S.lockScreen.unlockSound) chime('unlock');
    document.body.style.transition = 'opacity .35s'; document.body.style.opacity = 0; setTimeout(() => needle.closeSelf(), 380);
  };
  $('close').onclick = close;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === ' ') needle.media('toggle');
    if (e.key === 'ArrowRight') needle.media('next');
    if (e.key === 'ArrowLeft') needle.media('prev');
  });

  let lockImgs = {};
  async function applyLockLook() {
    const L = S.lockScreen, bg = $('lockbg');
    let src = media.art;
    if (L.background === 'desktop' || L.background === 'picture') {
      const k = L.background + (L.picture || '');
      if (!(k in lockImgs)) lockImgs[k] = await needle.lockImage?.(L.background);
      src = lockImgs[k] || media.art;
    }
    bg.style.backgroundImage = src ? `url("${src}")` : 'linear-gradient(135deg,#1d1530,#3a1424)';
    bg.classList.toggle('live', L.background === 'live');
    // With lyrics playing, the album stays clearly visible behind the words (only lightly softened and dimmed).
    const withLyrics = L.lyrics !== false;
    const blurPx = withLyrics ? (L.blur / 100) * 6 : (L.blur / 100) * 48;
    bg.style.filter = `blur(${blurPx}px) brightness(${withLyrics ? 0.5 : 0.72}) saturate(${L.background === 'live' ? 1.5 : 1.15})`;
    bg.classList.toggle('sharp', withLyrics);
    const tm = $('clock').querySelector('.time');
    tm.className = 'time cf-' + (L.clockStyle || 'rounded') + (L.glass ? ' glassy' : '');
    $('clock').style.setProperty('--cs', (L.clockSize || 100) / 100);
    const pl = $('lplayer');
    pl.className = `lplayer ${L.player || 'dark'}` + (L.record ? ' record' : '') + (media.playing ? ' playing' : '');
    pl.style.setProperty('--po', (L.playerOpacity ?? 100) / 100);
  }
  function applySettings() {
    lv.setSettings(S.lyrics);
    document.body.classList.toggle('lockmode', lockMode);
    document.body.classList.toggle('lylock', lockMode && S.lockScreen.lyrics !== false);
    $('lock').classList.toggle('gone', !lockMode);
    applyLockLook();
    $('hint').textContent = lockMode ? 'Click the cover for lyrics · click anywhere else or press Esc to unlock' : 'Esc to close · Space to play or pause';
  }
  function applyMedia() {
    lv.setMedia(media);
    const note = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b2a86"/><stop offset="1" stop-color="#c2366e"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><path d="M42 68V34l26-5v32" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="4" stroke-linejoin="round"/><circle cx="36" cy="68" r="7" fill="#fff" fill-opacity=".85"/><circle cx="62" cy="61" r="7" fill="#fff" fill-opacity=".85"/></svg>');
    const art = `url("${media.art || note}")`;
    $('bar').querySelector('.art').style.backgroundImage = art;
    $('cover').style.backgroundImage = art;
    $('lplayer').classList.toggle('playing', !!media.playing);
    $('lplayer').style.setProperty('--art', art);
    $('bar').querySelector('b').textContent = media.title || 'Nothing Playing';
    $('bar').querySelector('span').textContent = media.artist || '';
    $('lt').textContent = media.title || 'Nothing Playing';
    $('la').textContent = media.artist || '';
    const p = ic(media.playing ? 'pause' : 'play');
    $('bar').querySelector('.play').innerHTML = p; $('lctl').querySelector('.play').innerHTML = p;
  }
  // click the cover → the lyrics take the screen; the player's buttons work without unlocking
  $('cover').addEventListener('click', (e) => { e.stopPropagation(); lockMode = false; applySettings(); });
  $('lplayer').addEventListener('click', (e) => e.stopPropagation());
  // click anywhere else on the lock screen → unlock
  $('lock').addEventListener('click', () => close());
  if (lockMode && S.lockScreen.lockSound) chime('lock');

  // clock + progress
  function tick() {
    requestAnimationFrame(tick);
    const d = new Date();
    $('clock').querySelector('.time').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    $('clock').querySelector('.date').textContent = d.toLocaleDateString([], { weekday: 'long' });
    const pos = N.pos(media), f = media.duration ? (pos / media.duration) * 100 : 0;
    $('bar').querySelector('.prog i').style.width = f + '%';
    $('lprog').querySelector('i').style.width = f + '%';
    $('lprog').querySelector('.t1').textContent = N.fmt(pos);
    $('lprog').querySelector('.t2').textContent = '-' + N.fmt((media.duration || 0) - pos);
  }
  requestAnimationFrame(tick);

  // hide the chrome after a few still seconds
  let idleT;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2600); };
  window.addEventListener('mousemove', wake); wake();

  needle.onSettings((s) => { S = s; applySettings(); });
  needle.onMedia((m) => { const artChanged = m.art !== media.art; media = m; applyMedia(); if (artChanged) applyLockLook(); else $('lplayer').classList.toggle('playing', !!m.playing); });
  needle.onLyrics((l) => lv.setLyrics(l));
  applySettings(); applyMedia(); lv.setLyrics(st.lyrics);
})();
