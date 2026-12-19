// Needle — Settings window
(async function () {
  const platform = N.platformClass();
  const IS_MAC = platform === 'darwin';
  const q = new URLSearchParams(location.search);
  if (['vibrancy', 'acrylic'].includes(q.get('material'))) document.documentElement.classList.add('material');

  const state = await needle.getState();
  let S = state.settings;
  let media = state.media;
  let lyr = state.lyrics;

  // ------------------------------------------------------------------ helpers
  const get = (key) => key.split('.').reduce((o, k) => o?.[k], S);
  const set = (key, value) => {
    const ks = key.split('.'); let o = S;
    for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    o[ks.at(-1)] = value;
    needle.set(key, value);
    refresh();
  };
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; }
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  const icon = (name) => { const t = document.createElement('template'); t.innerHTML = ICONS[name] || ''; return t.content.firstChild; };
  let updaters = [];
  const bind = (fn) => { updaters.push(fn); fn(); return fn; };
  function refresh() { updaters.forEach((f) => f()); updateBadges(); }
  function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200); }

  // ------------------------------------------------------------------ controls
  function Toggle(key) {
    const b = h('button', { class: 'toggle', role: 'switch', onclick: () => set(key, !get(key)) });
    bind(() => { b.classList.toggle('on', !!get(key)); b.setAttribute('aria-checked', !!get(key)); });
    return b;
  }
  function ToggleRow(label, key, sub) {
    return h('div', { class: 'row big' }, h('div', { class: 'rlabel' }, label, sub && h('small', null, sub)), Toggle(key));
  }
  function Seg(key, options, cls = '') {
    const wrap = h('div', { class: 'seg ' + cls });
    const thumb = h('div', { class: 'thumb' });
    wrap.append(thumb);
    const btns = options.map(([v, label]) => { const b = h('button', { onclick: () => set(key, v) }, label); b._v = v; wrap.append(b); return b; });
    const place = (animate) => {
      const cur = btns.find((b) => b._v === get(key)) || btns[0];
      btns.forEach((b) => b.classList.toggle('on', b === cur));
      if (!cur.offsetWidth) return requestAnimationFrame(() => place(false));
      if (!animate) thumb.style.transition = 'none';
      thumb.style.width = cur.offsetWidth + 'px'; thumb.style.height = cur.offsetHeight + 'px';
      thumb.style.transform = `translate(${cur.offsetLeft}px, ${cur.offsetTop}px)`;
      if (!animate) requestAnimationFrame(() => { thumb.style.transition = ''; });
    };
    let first = true;
    bind(() => { place(!first); first = false; });
    new ResizeObserver(() => place(false)).observe(wrap);
    return wrap;
  }
  function Slider(key, min, max, { step = 1, onInput } = {}) {
    const inp = h('input', { type: 'range', min, max, step });
    const paint = () => inp.style.setProperty('--p', ((inp.value - min) / (max - min)) * 100 + '%');
    inp.addEventListener('input', () => { paint(); onInput?.(Number(inp.value)); needle.set(key, Number(inp.value)); const ks = key.split('.'); let o = S; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks.at(-1)] = Number(inp.value); updaters.forEach((f) => f._slider !== key && f()); });
    bind(() => { if (document.activeElement !== inp) { inp.value = get(key); paint(); } });
    return h('div', { class: 'slider' }, inp);
  }
  function SliderRow(label, key, min, max, opts = {}) {
    const val = h('span');
    const fn = () => { val.textContent = opts.fmt ? opts.fmt(get(key)) : ''; }; fn._slider = key;
    updaters.push(fn); fn();
    if (opts.inline) {
      return h('div', { class: 'row' }, h('div', { class: 'rlabel', style: { flex: '0 0 92px' } }, label), Slider(key, min, max, { onInput: () => fn() }));
    }
    return h('div', { class: 'row col' },
      h('div', { class: 'rhead' }, label, opts.hint ? h('span', null, opts.hint) : val),
      Slider(key, min, max, { onInput: () => fn() }),
      (opts.left || opts.right) && h('div', { class: 'slider-ends' }, h('span', null, opts.left || ''), h('span', null, opts.right || '')),
      opts.reset != null && h('button', { class: 'reset-btn', onclick: () => set(key, opts.reset) }, 'Reset to Default'),
    );
  }
  function Tiles(key, options, cls = '') {
    const wrap = h('div', { class: 'tiles ' + cls });
    const els = options.map(([v, label, ic]) => {
      const b = h('button', { class: 'tile', onclick: () => set(key, v) }, h('div', { class: 'tic' }, icon(ic)), label);
      b._v = v; wrap.append(b); return b;
    });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  function PTiles(key, options, cols = 2, { radio = false, onPick } = {}) {
    const wrap = h('div', { class: 'ptiles', style: { '--cols': cols } });
    const els = options.map(([v, label, sub, pic]) => {
      const b = h('button', { class: 'ptile', onclick: () => { set(key, v); onPick?.(v); } },
        h('div', { class: 'pic' }, pic()), h('b', null, radio && h('span', { class: 'radio' }), label), sub && h('small', null, sub));
      b._v = v; wrap.append(b); return b;
    });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  function Colors(key, options) {
    const wrap = h('div', { class: 'colors' });
    const els = options.map(([v, color]) => {
      const b = h('button', { class: 'swatch' + (v === 'album' ? ' album' : ''), title: v, style: v === 'album' ? null : { background: color }, onclick: () => set(key, v) });
      b._v = v; wrap.append(b); return b;
    });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  const Label = (t) => h('div', { class: 'label' }, t);
  const Note = (t, small) => h('div', { class: 'note' + (small ? ' small' : '') }, t);
  const Card = (...rows) => h('div', { class: 'card' }, ...rows);
  const ShowIf = (pred, elx) => { bind(() => { elx.style.display = pred() ? '' : 'none'; }); return elx; };
  const DynNote = (fn) => { const n = Note(''); bind(() => { n.textContent = fn(); }); return n; };

  // ------------------------------------------------------------------ mini mock-ups for picture tiles
  const desk = 'linear-gradient(160deg, #3b6fd8, #6aa2f5 45%, #9cc4ff)';
  const mockIsland = (floating) => () => h('div', { class: 'mock', style: { background: desk } },
    h('div', { style: { position: 'absolute', left: '50%', top: floating ? '7px' : '0', transform: 'translateX(-50%)', width: '52%', height: '17px', background: '#000', borderRadius: floating ? '10px' : '0 0 10px 10px', boxShadow: '0 4px 10px rgba(0,0,0,.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' } },
      h('i', { style: { width: '10px', height: '10px', borderRadius: '3px', background: 'linear-gradient(135deg,#f97316,#be123c)' } }),
      h('i', { style: { width: '12px', height: '7px', background: 'repeating-linear-gradient(90deg,#ff6b9a 0 2px,transparent 2px 3.5px)', borderRadius: '1px' } })));
  const glowCss = {
    rim: (c) => ({ boxShadow: `inset 0 0 0 2px ${c}, inset 0 0 10px ${c}` }),
    edges: (c) => ({ boxShadow: `inset 0 0 18px 5px ${c}` }),
    corners: (c) => ({ background: `radial-gradient(circle at 0 0, ${c}, transparent 38%), radial-gradient(circle at 100% 0, ${c}, transparent 38%), radial-gradient(circle at 0 100%, ${c}, transparent 38%), radial-gradient(circle at 100% 100%, ${c}, transparent 38%)` }),
    sides: (c) => ({ background: `linear-gradient(90deg, ${c}, transparent 22%, transparent 78%, ${c})` }),
  };
  const mockGlow = (style) => () => h('div', { class: 'mock', style: { background: '#160b10', borderRadius: '9px' } },
    h('div', { class: 'mock glowpulse', style: { ...glowCss[style]('#ff2d6f'), borderRadius: '9px', animation: 'glowpulse 1.1s ease-in-out infinite' } }),
    h('div', { style: { position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', width: '22%', height: '7px', background: '#000', borderRadius: '0 0 5px 5px' } }));
  const mockPod = (multi) => () => h('div', { class: 'mock', style: { background: 'linear-gradient(#2c2c2e,#1c1c1e)', display: 'grid', placeItems: 'center', color: '#f2f2f7' } },
    h('div', { style: { width: '42px', height: '42px', animation: multi ? '' : 'spin3d 3.2s linear infinite', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.6))' } }, icon(multi ? 'airpods' : 'airpod')));
  const mockWall = (look) => () => {
    const art = media.art || N.sample.art;
    if (look === 'blur') return h('div', { class: 'mock', style: { background: `url("${art}") center/cover`, filter: 'none' } }, h('div', { class: 'mock', style: { backdropFilter: 'blur(10px) brightness(.8)' } }), h('div', { style: { position: 'absolute', left: '50%', top: '50%', width: '34%', aspectRatio: '1', transform: 'translate(-50%,-50%)', background: `url("${art}") center/cover`, borderRadius: '4px', boxShadow: '0 6px 14px rgba(0,0,0,.4)' } }));
    if (look === 'poster') return h('div', { class: 'mock', style: { background: '#111' } }, h('div', { style: { position: 'absolute', left: '8%', top: '15%', height: '70%', aspectRatio: '1', background: `url("${art}") center/cover`, borderRadius: '3px' } }), h('div', { style: { position: 'absolute', right: '8%', top: '35%', width: '36%', height: '6px', borderRadius: '3px', background: '#fff' } }), h('div', { style: { position: 'absolute', right: '8%', top: '50%', width: '26%', height: '4px', borderRadius: '3px', background: '#777' } }));
    return h('div', { class: 'mock', style: { background: 'linear-gradient(135deg,#be123c,#f97316 50%,#7c3aed)' } });
  };
  const mockLock = (look) => () => {
    const art = media.art || N.sample.art;
    const bg = look === 'black' ? '#000' : look === 'aura' ? 'radial-gradient(circle at 30% 30%, #f97316, transparent 60%), radial-gradient(circle at 70% 70%, #be123c, transparent 60%), #1a0a12' : `url("${art}") center/cover`;
    return h('div', { class: 'mock', style: { background: bg } },
      look === 'cover' && h('div', { class: 'mock', style: { backdropFilter: 'blur(12px) brightness(.6)' } }),
      h('div', { style: { position: 'absolute', left: '50%', top: '14%', transform: 'translateX(-50%)', color: '#fff', font: '600 15px var(--font)', opacity: .9 } }, '9:41'),
      h('div', { style: { position: 'absolute', left: '50%', top: '42%', transform: 'translateX(-50%)', width: '30%', aspectRatio: '1', background: `url("${art}") center/cover`, borderRadius: '4px', boxShadow: '0 4px 12px rgba(0,0,0,.5)' } }));
  };
  document.head.append(h('style', null, `@keyframes glowpulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } } @keyframes spin3d { from { transform: perspective(200px) rotateY(0) } to { transform: perspective(200px) rotateY(360deg) } }`));

  // ------------------------------------------------------------------ live bits
  function NowPlayingCard() {
    const art = h('div', { class: 'np-art' });
    const title = h('div', { class: 'np-title' }), artist = h('div', { class: 'np-artist' });
    const app = h('span', { class: 'chip' });
    const inp = h('input', { type: 'range', min: 0, max: 1000, value: 0 });
    let scrubbing = false;
    inp.addEventListener('input', () => { scrubbing = true; inp.style.setProperty('--p', inp.value / 10 + '%'); });
    inp.addEventListener('change', () => { needle.media('seek', (inp.value / 1000) * (media.duration || 0)); scrubbing = false; });
    const t1 = h('span'), t2 = h('span');
    const playBtn = h('button', { class: 'play', onclick: () => needle.media('toggle') });
    const card = Card(h('div', { class: 'np' }, art, h('div', { class: 'np-info' }, title, artist, h('div', { class: 'np-app' }, app),
      h('div', { class: 'np-bar slider' }, inp), h('div', { class: 'np-times' }, t1, t2),
      h('div', { class: 'np-ctl' }, h('button', { onclick: () => needle.media('prev') }, icon('prev')), playBtn, h('button', { onclick: () => needle.media('next') }, icon('next'))))));
    let lastArt = null, lastPlaying = null;
    const upd = () => {
      if (!card.isConnected) return;
      requestAnimationFrame(upd);
      const m = media;
      if (m.art !== lastArt) { lastArt = m.art; art.style.backgroundImage = m.art ? `url("${m.art}")` : ''; }
      title.textContent = m.title || 'Nothing Playing';
      artist.textContent = m.title ? `${m.artist}${m.album ? ' — ' + m.album : ''}` : (IS_MAC ? 'Play something in Spotify or Music.' : 'Play something in Spotify, Apple Music, your browser…');
      app.textContent = m.app ? prettyApp(m.app) : 'Waiting for music';
      art.classList.toggle('paused', !m.playing);
      if (lastPlaying !== m.playing) { lastPlaying = m.playing; playBtn.replaceChildren(icon(m.playing ? 'pause' : 'play')); }
      const p = N.pos(m);
      if (!scrubbing) { const v = m.duration ? (p / m.duration) * 1000 : 0; inp.value = v; inp.style.setProperty('--p', v / 10 + '%'); }
      t1.textContent = N.fmt(p); t2.textContent = '-' + N.fmt((m.duration || 0) - p);
    };
    requestAnimationFrame(upd);
    return card;
  }
  function prettyApp(a) {
    const s = a.toLowerCase();
    if (s.includes('spotify')) return 'Spotify';
    if (s.includes('applemusic') || s === 'music') return 'Apple Music';
    if (s.includes('chrome')) return 'Google Chrome'; if (s.includes('msedge')) return 'Microsoft Edge';
    if (s.includes('firefox')) return 'Firefox'; if (s.includes('brave')) return 'Brave';
    if (s.includes('zune') || s.includes('mediaplayer')) return 'Media Player';
    return a.split(/[!.\\]/).filter(Boolean).pop();
  }

  let indexing = false;
  function LyricsPreview() {
    if (indexing) return h('div');
    const box = h('div', { class: 'preview tall' });
    const lv = new LyricsView(box, { compact: true });
    let sample = null;
    const feed = () => {
      const useSample = !media.title;
      if (useSample) {
        if (!sample || N.pos(sample) >= sample.duration - 0.1) sample = N.sample.media();
        if (lv.media !== sample) { lv.setMedia(sample); lv.setLyrics(N.sample.lyrics); }
      } else if (lv.media !== media) { lv.setMedia(media); lv.setLyrics(lyr); }
    };
    bind(() => { lv.setSettings(S.lyrics); });
    const t = setInterval(() => { if (!box.isConnected) return clearInterval(t); feed(); }, 300);
    feed(); lv._feedLyrics = () => { if (media.title) lv.setLyrics(lyr); };
    previews.push(lv);
    return box;
  }
  let previews = [];

  function KeysTry() {
    const field = h('input', { class: 'tryfield', placeholder: 'Turn on Keyboard Sounds to try them here' });
    const cap = h('div', { class: 'keycap' }, '⌘');
    field.addEventListener('keydown', (e) => {
      cap.textContent = e.key.length === 1 ? e.key.toUpperCase() : '⏎';
      cap.classList.add('press'); setTimeout(() => cap.classList.remove('press'), 110);
      if (S.keys.enabled) { KeySounds.setEq(S.sound.bands, S.sound.eq); KeySounds.play(S.keys.sound, S.keys.volume, e.key === ' ' ? 57 : e.key === 'Enter' ? 28 : 30); }
    });
    bind(() => { field.placeholder = S.keys.enabled ? 'Type here to hear them' : 'Turn on Keyboard Sounds to try them here'; });
    return { field, cap };
  }

  function EqBands() {
    const names = ['Sub', 'Low', 'Mid', 'Presence', 'Air'];
    const wrap = h('div', { class: 'vsliders' });
    names.forEach((n, i) => {
      const val = h('div', { class: 'val' });
      const inp = h('input', { type: 'range', min: -12, max: 12, step: 1 });
      const paint = () => { inp.style.setProperty('--p', ((Number(inp.value) + 12) / 24) * 100 + '%'); val.textContent = (inp.value > 0 ? '+' : '') + inp.value + ' dB'; };
      const commit = (v) => { const b = [...S.sound.bands]; b[i] = v; set('sound.bands', b); if (S.sound.preset !== 'custom') set('sound.preset', 'custom'); };
      inp.addEventListener('input', () => { paint(); });
      inp.addEventListener('change', () => commit(Number(inp.value)));
      inp.addEventListener('dblclick', () => { inp.value = 0; paint(); commit(0); });
      bind(() => { if (document.activeElement !== inp) { inp.value = S.sound.bands[i]; paint(); } });
      wrap.append(h('div', { class: 'vslider' }, val, h('div', { class: 'slider' }, inp), h('div', { class: 'name' }, n)));
    });
    bind(() => wrap.classList.toggle('off', !S.sound.eq));
    return wrap;
  }
  const PRESETS = { flat: [0, 0, 0, 0, 0], bass: [8, 5, 0, 0, 1], vocal: [-2, -1, 3, 5, 2], bright: [-1, 0, 1, 4, 7], night: [-4, -2, 1, 2, -2] };

  function FaceCamera() {
    if (indexing) return h('div');
    const video = h('video', { autoplay: true, muted: true, playsinline: true });
    const box = h('div', { class: 'facebox', style: { display: 'none' } });
    const status = h('div', { class: 'cam-status' }, 'Camera off');
    const wrap = h('div', { class: 'camera' }, video, box, status);
    let stream = null, timer = null;
    const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; clearInterval(timer); status.textContent = 'Camera off'; box.style.display = 'none'; };
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
        video.srcObject = stream; status.textContent = 'Looking…';
        const fd = 'FaceDetector' in window ? new FaceDetector({ fastMode: true, maxDetectedFaces: 1 }) : null;
        if (!fd) { status.textContent = 'Face detection not available on this system'; return; }
        timer = setInterval(async () => {
          if (!wrap.isConnected) return stop();
          try {
            const faces = await fd.detect(video);
            if (faces[0]) {
              const r = faces[0].boundingBox, sx = wrap.clientWidth / video.videoWidth, sy = wrap.clientHeight / video.videoHeight;
              Object.assign(box.style, { display: '', left: (wrap.clientWidth - (r.x + r.width) * sx) + 'px', top: r.y * sy + 'px', width: r.width * sx + 'px', height: r.height * sy + 'px' });
              status.textContent = 'You’re here';
            } else { box.style.display = 'none'; status.textContent = 'No one here'; }
          } catch {}
        }, 250);
      } catch { status.textContent = 'Camera unavailable — check privacy settings'; }
    };
    const btn = h('button', { class: 'btn', onclick: () => { if (stream) { stop(); btn.textContent = 'Test Camera'; } else { start(); btn.textContent = 'Stop Test'; } } }, 'Test Camera');
    return h('div', null, wrap, h('div', { style: { textAlign: 'center' } }, btn));
  }

  // ------------------------------------------------------------------ pages
  const PAGES = [
    { id: 'now', title: 'Now Playing', icon: 'music', build: () => [
      NowPlayingCard(),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => needle.open('lyrics') }, 'Open Lyrics'), h('button', { class: 'btn', onclick: () => needle.open('lock') }, 'Show Player Screen')),
      Label('Where Music Comes From'),
      Card(h('div', { class: 'row' }, h('div', { class: 'rlabel' }, IS_MAC ? 'Spotify and Apple Music' : 'Every app in Windows media controls',
        h('small', null, IS_MAC ? 'Needle asks each app what it’s playing. macOS will ask you to allow it once.' : 'Spotify, Apple Music, Media Player, YouTube in Chrome, Edge or Firefox — anything that shows in the volume flyout.')), h('span', { class: 'chip' }, 'Auto'))),
      Note('Lyrics come from LRCLIB, a free open lyrics library. Album art and lyrics are fetched only for the song you’re playing.'),
    ] },
    { section: 'Features' },
    { id: 'island', title: 'Island', icon: 'island', off: () => !S.island.enabled, build: () => [
      Card(ToggleRow(IS_MAC ? 'Notch Island' : 'Top Island', 'island.enabled')),
      Note(IS_MAC ? 'The music, the weather and more around the notch' : 'The music, the weather and more at the top of your screen'),
      Label('Style'),
      Card(h('div', { class: 'row col' }, h('div', { class: 'rhead' }, 'Size'), Seg('island.size', [['compact', 'Compact'], ['big', 'Big']], 'big')),
        SliderRow('Scale', 'island.scale', 70, 140, { fmt: (v) => v + '%', left: 'Smaller', right: 'Larger' })),
      Label('Glass'),
      Card(h('div', { class: 'row col' }, h('div', { class: 'rhead' }, 'Look'), Seg('island.look', [['black', 'Black'], ['glass', 'Glass']], 'big'))),
      Label('Player'),
      Card(h('div', { class: 'row' }, h('div', { class: 'rlabel' }, 'Cover'), Seg('island.cover', [['big', 'Big Cover'], ['vinyl', 'Small Vinyl']], 'mini'))),
      Note('In the open island, the button on the right switches where the sound plays.'),
      Label('Shape'),
      Card(PTiles('island.shape', [['classic', 'Classic', 'Around the notch, from the top edge', mockIsland(false)], ['floating', 'Floating', 'An island just below the top, like on iPhone', mockIsland(true)]])),
      Label('Pages'),
      Card(ToggleRow('Weather', 'island.weather'), ToggleRow('Timer', 'island.timer'), ToggleRow('Notes', 'island.notes')),
      Note('Open the island and swipe sideways with two fingers (or scroll) to flip between pages.'),
      Label('Videos'),
      Card(ToggleRow('Videos in the Browser', 'island.videos', IS_MAC ? null : 'YouTube and the rest, in Chrome, Edge or Firefox')),
      IS_MAC
        ? h('div', null, h('ol', { class: 'steps card', style: { marginTop: '10px', paddingTop: '6px' } },
            h('li', null, 'In Chrome, Brave or Edge: View → Developer → Allow JavaScript from Apple Events.'),
            h('li', null, 'Play a video on YouTube: it shows in the island like a song.'),
            h('li', null, 'Needle changes nothing on your Mac. The browser only tells it which video is playing.')))
        : Note('A video playing in your browser shows in the island like a song: its picture, the site, 10 seconds back or on. Paused, it steps away.'),
      Label('Moments'),
      Card(ToggleRow('Volume', 'island.volume', 'The island shows the level when you change it'), ToggleRow('Charging', 'island.charging', 'A flash of green when you plug in'), ToggleRow('Open on Hover', 'island.hoverToOpen', 'Otherwise, click to open')),
    ] },
    { id: 'lock', title: 'Lock Screen', icon: 'lock', off: () => !S.lockScreen.enabled, build: () => [
      Card(ToggleRow('Player When You’re Away', 'lockScreen.enabled')),
      Note('Step away while music plays and Needle fills the screen with the album, the time and the controls. Move the mouse to come back.'),
      Label('Look'),
      Card(PTiles('lockScreen.look', [['cover', 'Cover', 'The album, blurred', mockLock('cover')], ['aura', 'Aura', 'Its colours, moving', mockLock('aura')], ['black', 'Black', 'Easy on OLED', mockLock('black')]], 3)),
      Label('When'),
      Card(SliderRow('After', 'lockScreen.idleMinutes', 1, 30, { fmt: (v) => `${v} min idle` }), ToggleRow('Big Clock', 'lockScreen.clock'), ToggleRow('Controls', 'lockScreen.controls')),
      Note('Click the cover twice on this screen to open the lyrics.'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => needle.open('lock') }, 'Preview')),
    ] },
    { id: 'desktop', title: 'Desktop', icon: 'desktop', off: () => !S.desktop.enabled, build: () => [
      Card(ToggleRow('Album on the Desktop', 'desktop.enabled')),
      Note('The cover lives on your desktop. Drag it anywhere.'),
      Label('Style'),
      Card(Tiles('desktop.style', [['turntable', 'Turntable', 'turntable'], ['sleeve', 'Sleeve', 'sleeve'], ['aura', 'Aura', 'aura'], ['lyrics', 'Lyrics', 'bigwords'], ['live', 'Live', 'live']], 'plain')),
    ] },
    { id: 'lyrics', title: 'Lyrics', icon: 'lyrics', build: () => [
      LyricsPreview(),
      Label('Style'),
      Card(Tiles('lyrics.style', [['lines', 'Lines', 'lines'], ['bigwords', 'Big Words', 'bigwords'], ['lens', 'Lens', 'lens'], ['stars', 'Stars', 'stars'], ['constellation', 'Constellation', 'constellation'], ['terminal', 'Terminal', 'terminal']])),
      Note('Click the cover twice on the lock screen to open the lyrics.'),
      Label('Background'),
      Card(h('div', { class: 'row col' }, Seg('lyrics.background', [['black', 'Black'], ['white', 'White'], ['cover', 'Cover'], ['aura', 'Aura'], ['live', 'Live']], 'accent wrap'))),
      DynNote(() => ({ black: 'Pure black, nothing else', white: 'Clean and bright', cover: 'The album’s cover, still', aura: 'The album’s colours, drifting', live: 'The cover, slowly moving' }[S.lyrics.background])),
      Label('Text Color'),
      Card(h('div', { class: 'row col' }, Colors('lyrics.textColor', [['album'], ...Object.entries(LYRIC_COLORS)]), (() => { const c = h('div', { class: 'swatch-caption' }); bind(() => { c.textContent = S.lyrics.textColor === 'album' ? 'From the album' : '\u00a0'; }); return c; })())),
      Label('Movement'),
      Card(SliderRow('Scatter', 'lyrics.scatter', 0, 100, { hint: 'How far words stray from the middle', reset: 45 })),
      Label('Where'),
      Card(ToggleRow('Open When Locked', 'lyrics.openWhenLocked'), ToggleRow('On the Desktop', 'lyrics.onDesktop', 'Lyrics stay behind your windows'), ToggleRow('Keep Screen On', 'lyrics.keepScreenOn')),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => needle.open('lyrics') }, 'Open Lyrics')),
    ] },
    { id: 'sound', title: 'Sound', icon: 'sound', off: () => !S.sound.eq, build: () => [
      Card(ToggleRow('Equalizer', 'sound.eq')),
      Note('Shape how your music sounds.'),
      Label('Bands'),
      Card(EqBands(), h('div', { class: 'row col' }, Seg('sound.preset', [['flat', 'Flat'], ['bass', 'Bass'], ['vocal', 'Vocal'], ['bright', 'Bright'], ['night', 'Night'], ['custom', 'Custom']], 'mini'))),
      Note('Drag a slider up to hear more of it, down to hear less. Double-click one to put it back to 0.'),
      Note(IS_MAC ? 'The curve shapes every sound Needle plays. To shape all of your Mac’s audio, Needle needs an audio device such as eqMac or BlackHole.' : 'The curve shapes every sound Needle plays. To shape all of Windows’ audio, pair it with Equalizer APO.', true),
    ] },
    { id: 'beat', title: 'Beat Glow', icon: 'beat', off: () => !S.beatGlow.enabled, build: () => [
      Card(ToggleRow('Beat Glow', 'beatGlow.enabled')),
      Note('Light on your screen, flaring to the beat'),
      Label('Style'),
      Card(PTiles('beatGlow.style', [['rim', 'Rim', 'A line of light running round the screen', mockGlow('rim')], ['edges', 'Edges', 'Light along every edge', mockGlow('edges')], ['corners', 'Corners', 'Out of the four corners', mockGlow('corners')], ['sides', 'Sides', 'Smooth lines down both sides', mockGlow('sides')]], 4, { onPick: () => S.beatGlow.enabled ? toast('Watch the edges of your screen') : toast('Turn on Beat Glow to see it on your screen') })),
      Note('Pick one to see it flash on your screen.'),
      Label('Light'),
      Card(SliderRow('Thickness', 'beatGlow.thickness', 5, 100, { inline: true }), SliderRow('Brightness', 'beatGlow.brightness', 10, 100, { inline: true }),
        h('div', { class: 'row' }, h('div', { class: 'rlabel' }, 'Motion'), Seg('beatGlow.motion', [['beat', 'To the Beat'], ['steady', 'Steady']], 'mini')),
        h('div', { class: 'row' }, h('div', { class: 'rlabel' }, 'Colors'), ShowIf(() => S.beatGlow.colors === 'own', (() => { const c = h('input', { type: 'color' }); c.addEventListener('input', () => set('beatGlow.ownColor', c.value)); bind(() => { c.value = S.beatGlow.ownColor; }); return c; })()), Seg('beatGlow.colors', [['album', 'From the Album'], ['own', 'My Own']], 'mini')),
        ToggleRow('On the Player Screen', 'beatGlow.onLock')),
      Note(IS_MAC ? 'Beat Glow listens to the sound your Mac plays (macOS asks for Screen & System Audio Recording once). Nothing is recorded.' : 'Beat Glow listens to the sound your PC plays. Nothing is recorded.'),
    ] },
    { id: 'keys', title: 'Keys', icon: 'keys', off: () => !S.keys.enabled, build: () => {
      const { field, cap } = KeysTry();
      return [
        Card(ToggleRow('Keyboard Sounds', 'keys.enabled')),
        Note('A soft sound for every key you press'),
        Label('Sound'),
        Card(h('div', { class: 'row col' }, Seg('keys.sound', [['soft', 'Soft'], ['typewriter', 'Typewriter'], ['bubble', 'Bubble']], 'big')), SliderRow('Volume', 'keys.volume', 0, 100, { inline: true })),
        h('div', { class: 'card', style: { marginTop: '10px' } }, h('div', { class: 'row big' }, cap, h('div', { class: 'rlabel' }, 'Michael', h('small', null, 'A keycap that types along with you, in the island')), Toggle('keys.michael'))),
        field,
        Note('Needle only notices which key you press. Nothing is recorded or sent anywhere.'),
        IS_MAC && Note('macOS asks for Input Monitoring the first time.', true),
      ];
    } },
    { id: 'headphones', title: 'Headphones', icon: 'headphones', build: () => [
      Label('When They Connect'),
      Card(ToggleRow('Show in the Island', 'headphones.showInIsland')),
      Label('In the Player'),
      Card(PTiles('headphones.style', [['360', '360°', 'The model turns', mockPod(false)], ['icon', 'Icon', 'A simple symbol', mockPod(true)]], 2, { radio: true })),
      Note('How your headphones show in the island when they connect, and while music plays in them.'),
    ] },
    { spacer: true },
    { id: 'wallpapers', title: 'Wallpapers', icon: 'wallpaper', off: () => !S.wallpapers.enabled, build: () => [
      Card(ToggleRow('Album Wallpaper', 'wallpapers.enabled')),
      Note('Your desktop wears the album you’re playing, and changes with every song.'),
      Label('Look'),
      Card(PTiles('wallpapers.look', [['blur', 'Blur', 'The cover, soft behind itself', mockWall('blur')], ['poster', 'Poster', 'Cover and title, like a print', mockWall('poster')], ['gradient', 'Gradient', 'Just its colours', mockWall('gradient')]], 3)),
      Card(ToggleRow('Put My Wallpaper Back When Needle Quits', 'wallpapers.restoreOnQuit')),
    ] },
    { id: 'face', title: 'Face Unlock', icon: 'face', beta: true, build: () => [
      Card(ToggleRow('Pause When You Walk Away', 'faceUnlock.enabled')),
      Note('Needle watches for your face with the camera. Leave, and the music pauses. Come back, and it plays on.'),
      FaceCamera(),
      Note('The camera picture never leaves this computer and nothing is saved.', true),
      Note(IS_MAC ? 'To unlock your Mac itself, use Touch ID or your Apple Watch.' : 'To sign in to Windows with your face, use Windows Hello.', true),
    ] },
    { id: 'general', title: 'General', icon: 'gear', build: () => [
      Card(h('div', { class: 'about' }, h('div', { class: 'logo' }), h('div', null, h('b', null, 'Needle'), h('div', { class: 'note', style: { margin: '2px 0 0' } }, `Version ${state.version} · ${IS_MAC ? 'macOS' : 'Windows'}`)))),
      Label('Startup'),
      Card(ToggleRow('Open at Login', 'general.launchAtLogin'), ToggleRow(IS_MAC ? 'Show in Menu Bar' : 'Show in System Tray', 'general.tray'), IS_MAC && ToggleRow('Hide Dock Icon', 'general.hideDock', 'When this window is closed')),
      Label('Appearance'),
      Card(h('div', { class: 'row col' }, Seg('general.appearance', [['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], 'big'))),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn danger', onclick: () => { if (confirm('Reset every Needle setting?')) { needle.reset(); toast('Settings reset'); } } }, 'Reset All Settings')),
    ] },
  ];

  // ------------------------------------------------------------------ sidebar
  const nav = document.getElementById('nav');
  const pill = document.getElementById('navPill');
  const host = document.getElementById('host');
  const searchIc = document.querySelector('.search-ic'); searchIc.replaceWith(icon('search'));
  const items = {};
  for (const p of PAGES) {
    if (p.section) { nav.append(h('div', { class: 'nav-head' }, p.section)); continue; }
    if (p.spacer) { nav.append(h('div', { class: 'nav-gap' })); continue; }
    const badge = h('span', { class: 'badge' });
    const b = h('button', { class: 'nav-item', onclick: () => go(p.id) }, icon(p.icon), p.title, p.beta && h('span', { class: 'beta' }, 'BETA'), badge);
    b._badge = badge; items[p.id] = b; nav.append(b);
  }
  function updateBadges() { for (const p of PAGES) if (p.id) items[p.id]._badge.textContent = p.off?.() ? 'Off' : ''; }
  function placePill() {
    const a = nav.querySelector('.nav-item.active');
    if (!a || a.classList.contains('hidden')) { pill.style.opacity = 0; return; }
    pill.style.opacity = 1; pill.style.transform = `translateY(${a.offsetTop}px)`;
  }

  let current = null; let pageEl = null;
  function go(id, instant) {
    if (current === id) return;
    current = id;
    Object.values(items).forEach((b) => b.classList.toggle('active', b === items[id]));
    placePill();
    const p = PAGES.find((x) => x.id === id);
    updaters = []; previews = [];
    const el = h('div', { class: 'page' + (instant ? '' : ' enter') }, h('div', { class: 'page-title' }, icon(p.icon), p.title));
    const kids = p.build().flat().filter(Boolean);
    kids.forEach((k, i) => { k.style?.setProperty('--n', i + 1); el.append(k); });
    if (pageEl) { const old = pageEl; old.classList.add('leave'); setTimeout(() => old.remove(), 230); }
    host.append(el); pageEl = el;
    updateBadges();
    try { localStorage.setItem('needle-page', id); } catch {}
  }

  // search
  const searchIndex = {};
  indexing = true;
  for (const p of PAGES) if (p.id) {
    updaters = [];
    const tmp = h('div', null, ...p.build().flat().filter(Boolean));
    searchIndex[p.id] = (p.title + ' ' + tmp.textContent).toLowerCase();
  }
  updaters = []; indexing = false;
  const search = document.getElementById('search');
  search.addEventListener('input', () => {
    const qv = search.value.trim().toLowerCase();
    let first = null;
    for (const p of PAGES) if (p.id) {
      const hit = !qv || searchIndex[p.id].includes(qv);
      items[p.id].classList.toggle('hidden', !hit);
      if (hit && !first) first = p.id;
    }
    nav.querySelectorAll('.nav-head').forEach((e) => { e.style.display = qv ? 'none' : ''; });
    if (first && items[current]?.classList.contains('hidden')) go(first);
    requestAnimationFrame(placePill);
  });
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); search.focus(); search.select(); }
    if (e.key === 'Escape' && document.activeElement === search) { search.value = ''; search.dispatchEvent(new Event('input')); search.blur(); }
    const ids = PAGES.filter((p) => p.id && !items[p.id].classList.contains('hidden')).map((p) => p.id);
    if (document.activeElement === document.body && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const i = ids.indexOf(current); go(ids[(i + (e.key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length]); e.preventDefault();
    }
  });

  // ------------------------------------------------------------------ live updates
  needle.onSettings((s) => { S = s; refresh(); });
  needle.onMedia((m) => { media = m; previews.forEach((p) => p.media && !p.media.sample && p.setMedia(m)); });
  needle.onLyrics((l) => { lyr = l; previews.forEach((p) => p._feedLyrics?.()); });
  const presetWatch = () => { const pr = PRESETS[S.sound.preset]; if (pr && JSON.stringify(pr) !== JSON.stringify(S.sound.bands)) { S.sound.bands = [...pr]; needle.set('sound.bands', [...pr]); refresh(); } };
  const origSet = needle.set; // react to preset picks
  needle.set = (k, v) => { origSet(k, v); if (k === 'sound.preset') setTimeout(presetWatch); };
  if (needle.demo) needle.onSettings((s) => { try { localStorage.setItem('needle-demo', JSON.stringify(s)); } catch {} });

  let start = 'now';
  try { start = q.get('page') || localStorage.getItem('needle-page') || 'now'; } catch {}
  go(items[start] ? start : 'now', true);
  updateBadges();
  window.addEventListener('resize', placePill);
})();
