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
  const close = () => { document.body.style.transition = 'opacity .35s'; document.body.style.opacity = 0; setTimeout(() => needle.closeSelf(), 340); };
  $('close').onclick = close;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === ' ') needle.media('toggle');
    if (e.key === 'ArrowRight') needle.media('next');
    if (e.key === 'ArrowLeft') needle.media('prev');
  });

  function applySettings() {
    const look = lockMode ? { background: S.lockScreen.look === 'black' ? 'black' : S.lockScreen.look } : {};
    lv.setSettings({ ...S.lyrics, ...look });
    document.body.classList.toggle('lockmode', lockMode);
    $('lock').classList.toggle('gone', !lockMode);
    $('clock').style.display = S.lockScreen.clock ? '' : 'none';
    $('lctl').style.display = S.lockScreen.controls ? '' : 'none';
    $('hint').textContent = lockMode ? 'Click the cover twice for lyrics · Esc to close' : 'Esc to close · Space to play or pause';
  }
  function applyMedia() {
    lv.setMedia(media);
    const note = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b2a86"/><stop offset="1" stop-color="#c2366e"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><path d="M42 68V34l26-5v32" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="4" stroke-linejoin="round"/><circle cx="36" cy="68" r="7" fill="#fff" fill-opacity=".85"/><circle cx="62" cy="61" r="7" fill="#fff" fill-opacity=".85"/></svg>');
    const art = `url("${media.art || note}")`;
    $('bar').querySelector('.art').style.backgroundImage = art;
    $('cover').style.backgroundImage = art;
    $('cover').classList.toggle('paused', !media.playing);
    $('bar').querySelector('b').textContent = media.title || 'Nothing Playing';
    $('bar').querySelector('span').textContent = media.artist || '';
    $('lt').textContent = media.title || 'Nothing Playing';
    $('la').textContent = media.artist || '';
    const p = ic(media.playing ? 'pause' : 'play');
    $('bar').querySelector('.play').innerHTML = p; $('lctl').querySelector('.play').innerHTML = p;
  }
  // double-click the cover → lyrics
  $('cover').addEventListener('dblclick', () => { lockMode = false; applySettings(); });
  // click empty space on the away screen → leave
  $('lock').addEventListener('click', (e) => { if (e.target === $('lock')) close(); });

  // clock + progress
  function tick() {
    requestAnimationFrame(tick);
    const d = new Date();
    $('clock').querySelector('.time').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    $('clock').querySelector('.date').textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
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
  needle.onMedia((m) => { media = m; applyMedia(); });
  needle.onLyrics((l) => lv.setLyrics(l));
  applySettings(); applyMedia(); lv.setLyrics(st.lyrics);
})();
