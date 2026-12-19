// Needle — Settings window
(async function () {
  const platform = N.platformClass();
  const IS_MAC = platform === 'darwin';
  const IS_WIN = platform === 'win32';
  const q = new URLSearchParams(location.search);
  if (['vibrancy', 'acrylic'].includes(q.get('material'))) document.documentElement.classList.add('material');

  const state = await needle.getState();
  let S = state.settings;
  let media = state.media;
  let lyr = state.lyrics;
  let audio = state.audio || { devices: [], apps: [], brightness: null };

  // ------------------------------------------------------------------ helpers
  const get = (key) => key.split('.').reduce((o, k) => o?.[k], S);
  const setLocal = (key, value) => { const ks = key.split('.'); let o = S; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] ??= {}; o[ks.at(-1)] = value; };
  const set = (key, value) => { setLocal(key, value); needle.set(key, value); refresh(); };
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; }
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  const icon = (name) => { const t = document.createElement('template'); t.innerHTML = ICONS[name] || ''; return t.content.firstChild || document.createTextNode(''); };
  let updaters = [];
  const bind = (fn) => { updaters.push(fn); fn(); return fn; };
  function refresh() { updaters.forEach((f) => f()); updateBadges(); }
  function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200); }
  const MOD = IS_MAC ? '⌘ ⌥ L' : 'Ctrl + Alt + L';

  // ------------------------------------------------------------------ controls
  function Toggle(key) {
    const b = h('button', { class: 'toggle', role: 'switch', 'aria-label': key, onclick: () => set(key, !get(key)) });
    bind(() => { b.classList.toggle('on', !!get(key)); b.setAttribute('aria-checked', String(!!get(key))); });
    return b;
  }
  const IBox = (ic) => ic ? h('div', { class: 'ibox' }, icon(ic)) : null;
  // A settings row: icon, label + caption, then a control on the right.
  function Row(ic, label, sub, ...right) {
    return h('div', { class: 'row' }, IBox(ic), h('div', { class: 'rlabel' }, label, sub && h('small', null, sub)), ...right);
  }
  const ToggleRow = (ic, label, key, sub) => Row(ic, label, sub, Toggle(key));
  function Seg(key, options, cls = '') {
    const wrap = h('div', { class: 'seg ' + cls, role: 'radiogroup' });
    const thumb = h('div', { class: 'thumb' });
    wrap.append(thumb);
    const btns = options.map(([v, label]) => { const b = h('button', { role: 'radio', onclick: () => set(key, v) }, label); b._v = v; wrap.append(b); return b; });
    const place = (animate) => {
      const cur = btns.find((b) => b._v === get(key)) || btns[0];
      btns.forEach((b) => { b.classList.toggle('on', b === cur); b.setAttribute('aria-checked', String(b === cur)); });
      if (!cur.offsetWidth) return;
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
  function RawSlider(min, max, getV, onInput, onChange, cls = '') {
    const inp = h('input', { type: 'range', min, max, step: 1 });
    const paint = () => inp.style.setProperty('--p', ((inp.value - min) / (max - min)) * 100 + '%');
    inp.addEventListener('input', () => { paint(); onInput?.(Number(inp.value)); });
    inp.addEventListener('change', () => onChange?.(Number(inp.value)));
    const upd = () => { if (document.activeElement !== inp) { const v = getV(); if (v != null) { inp.value = v; paint(); } } };
    bind(upd);
    return h('div', { class: 'slider ' + cls }, inp);
  }
  function Slider(key, min, max, onInput, cls) {
    return RawSlider(min, max, () => get(key), (v) => { setLocal(key, v); needle.set(key, v); onInput?.(v); updaters.forEach((f) => !f._live && f()); }, null, cls);
  }
  function SliderRow(ic, label, key, min, max, opts = {}) {
    const val = h('span', { class: 'rval' });
    const fn = () => { val.textContent = opts.fmt ? opts.fmt(get(key)) : ''; };
    fn._live = true; updaters.push(fn); fn();
    if (opts.inline) return Row(ic, label, opts.sub, Slider(key, min, max, fn, 'inline'), opts.fmt && val);
    return h('div', { class: 'row col' },
      h('div', { class: 'rhead' }, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } }, IBox(ic), label), opts.hint ? h('span', null, opts.hint) : val),
      Slider(key, min, max, fn),
      (opts.left || opts.right) && h('div', { class: 'slider-ends' }, h('span', null, opts.left || ''), h('span', null, opts.right || '')),
      opts.reset != null && h('button', { class: 'reset-btn', onclick: () => set(key, opts.reset) }, 'Reset to Default'));
  }
  function Tiles(key, options, cls = '') {
    const wrap = h('div', { class: 'tiles ' + cls });
    const els = options.map(([v, label, ic]) => { const b = h('button', { class: 'tile', onclick: () => set(key, v) }, h('div', { class: 'tic' }, icon(ic)), label); b._v = v; wrap.append(b); return b; });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  function PTiles(key, options, cols = 2, { radio = false, onPick, short = false } = {}) {
    const wrap = h('div', { class: 'ptiles', style: { '--cols': cols } });
    const els = options.map(([v, label, sub, pic]) => {
      const b = h('button', { class: 'ptile' + (short ? ' short' : ''), onclick: () => { set(key, v); onPick?.(v); } },
        h('div', { class: 'pic' }, pic()), h('b', null, radio && h('span', { class: 'radio' }), label), sub && h('small', null, sub));
      b._v = v; wrap.append(b); return b;
    });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  function Colors(key, options, cls = '') {
    const wrap = h('div', { class: 'colors ' + cls });
    const els = options.map(([v, color]) => {
      const b = h('button', { class: 'swatch' + (v === 'album' ? ' album' : ''), title: v === 'album' ? 'From the album' : v, 'aria-label': v, style: v === 'album' ? null : { background: color }, onclick: () => set(key, v) });
      b._v = v; wrap.append(b); return b;
    });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === get(key))));
    return wrap;
  }
  const Label = (t) => h('div', { class: 'label' }, t);
  const Note = (t, small) => h('div', { class: 'note' + (small ? ' small' : '') }, t);
  const Card = (...rows) => h('div', { class: 'card' }, ...rows);
  const ShowIf = (pred, elx) => { bind(() => { elx.style.display = pred() ? '' : 'none'; }); return elx; };
  const EnableIf = (pred, elx) => { bind(() => elx.classList.toggle('disabled', !pred())); return elx; };
  const DynNote = (fn) => { const n = Note(''); bind(() => { n.textContent = fn(); }); return n; };

  // ------------------------------------------------------------------ mock-ups for picture tiles
  const desk = 'linear-gradient(160deg, #3b6fd8, #6aa2f5 45%, #9cc4ff)';
  const mockIsland = (floating) => () => h('div', { class: 'mock', style: { background: desk } },
    h('div', { style: { position: 'absolute', left: '50%', top: floating ? '7px' : '0', transform: 'translateX(-50%)', width: '52%', height: '17px', background: '#000', borderRadius: floating ? '10px' : '0 0 10px 10px', boxShadow: '0 4px 10px rgba(0,0,0,.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' } },
      h('i', { style: { width: '10px', height: '10px', borderRadius: '50%', background: 'linear-gradient(135deg,#9ca3af,#e5e7eb)' } }),
      h('i', { style: { width: '14px', height: '7px', background: 'repeating-linear-gradient(90deg,#fff 0 2px,transparent 2px 3.5px)', borderRadius: '1px' } })));
  const glowCss = {
    rim: (c) => ({ boxShadow: `inset 0 0 0 2px ${c}, inset 0 0 10px ${c}` }),
    edges: (c) => ({ boxShadow: `inset 0 0 18px 5px ${c}` }),
    corners: (c) => ({ background: `radial-gradient(circle at 0 0, ${c}, transparent 38%), radial-gradient(circle at 100% 0, ${c}, transparent 38%), radial-gradient(circle at 0 100%, ${c}, transparent 38%), radial-gradient(circle at 100% 100%, ${c}, transparent 38%)` }),
    sides: (c) => ({ background: `linear-gradient(90deg, ${c}, transparent 22%, transparent 78%, ${c})` }),
  };
  const mockGlow = (style) => () => h('div', { class: 'mock', style: { background: '#160b10', borderRadius: '9px' } },
    h('div', { class: 'mock', style: { ...glowCss[style]('#ff2d6f'), borderRadius: '9px', animation: 'glowpulse 1.1s ease-in-out infinite' } }),
    h('div', { style: { position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', width: '22%', height: '7px', background: '#000', borderRadius: '0 0 5px 5px' } }));
  const mockPod = (multi) => () => h('div', { class: 'mock', style: { background: 'linear-gradient(#2c2c2e,#1c1c1e)', display: 'grid', placeItems: 'center', color: '#f2f2f7' } },
    h('div', { style: { width: '46px', height: '46px', animation: multi ? '' : 'spin3d 3.2s linear infinite' } }, icon(multi ? 'airpods' : 'airpod')));
  const artNow = () => media.art || N.sample.art;
  const mockWall = (look) => () => {
    const art = artNow();
    if (look === 'blur') return h('div', { class: 'mock', style: { background: `url("${art}") center/cover` } }, h('div', { class: 'mock', style: { backdropFilter: 'blur(10px) brightness(.8)' } }), h('div', { style: { position: 'absolute', left: '50%', top: '50%', width: '34%', aspectRatio: '1', transform: 'translate(-50%,-50%)', background: `url("${art}") center/cover`, borderRadius: '4px', boxShadow: '0 6px 14px rgba(0,0,0,.4)' } }));
    if (look === 'poster') return h('div', { class: 'mock', style: { background: '#111' } }, h('div', { style: { position: 'absolute', left: '8%', top: '15%', height: '70%', aspectRatio: '1', background: `url("${art}") center/cover`, borderRadius: '3px' } }), h('div', { style: { position: 'absolute', right: '8%', top: '35%', width: '36%', height: '6px', borderRadius: '3px', background: '#fff' } }), h('div', { style: { position: 'absolute', right: '8%', top: '50%', width: '26%', height: '4px', borderRadius: '3px', background: '#777' } }));
    return h('div', { class: 'mock', style: { background: 'linear-gradient(135deg,#be123c,#f97316 50%,#7c3aed)' } });
  };
  const TB_PREVIEW = {
    normal: { background: 'rgba(32,32,32,.96)' },
    opaque: { background: '#3b3b3b' },
    clear: { background: 'transparent' },
    blur: { background: 'rgba(255,255,255,.08)', backdropFilter: 'blur(6px)' },
    acrylic: { background: 'rgba(40,40,40,.45)', backdropFilter: 'blur(8px) saturate(1.6)' },
  };
  const mockTaskbar = (style) => () => h('div', { class: 'mock', style: { background: `url("${artNow()}") center 30%/cover` } },
    h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '26%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', borderTop: '1px solid rgba(255,255,255,.08)', ...TB_PREVIEW[style] } },
      ...[0, 1, 2, 3, 4].map((i) => h('i', { style: { width: '9px', height: '9px', borderRadius: '2px', background: i === 0 ? '#4c8dff' : 'rgba(255,255,255,.75)' } }))));
  document.head.append(h('style', null, '@keyframes glowpulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } } @keyframes spin3d { from { transform: perspective(200px) rotateY(0) } to { transform: perspective(200px) rotateY(360deg) } }'));

  // ------------------------------------------------------------------ live bits
  let navigate = () => {};
  function NowPlayingCard() {
    const cover = h('div', { class: 'np-cover' }, h('div', { class: 'np-disc' }), h('div', { class: 'np-art' }));
    const title = h('div', { class: 'np-title' }), artist = h('div', { class: 'np-artist' });
    const inp = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Position' });
    let scrubbing = false;
    inp.addEventListener('input', () => { scrubbing = true; inp.style.setProperty('--p', inp.value / 10 + '%'); });
    inp.addEventListener('change', () => { needle.media('seek', (inp.value / 1000) * (media.duration || 0)); scrubbing = false; });
    const t1 = h('span'), t2 = h('span');
    const playBtn = h('button', { class: 'play', 'aria-label': 'Play or pause', onclick: () => needle.media('toggle') });
    const card = Card(h('div', { class: 'np' },
      h('div', { class: 'np-top' }, cover, h('div', { class: 'np-info' }, title, artist)),
      h('div', { class: 'np-bar slider' }, inp), h('div', { class: 'np-times' }, t1, t2),
      h('div', { class: 'np-ctl' }, h('button', { 'aria-label': 'Previous', onclick: () => needle.media('prev') }, icon('prev')), playBtn, h('button', { 'aria-label': 'Next', onclick: () => needle.media('next') }, icon('next')))));
    let lastArt, lastPlaying = null;
    const upd = () => {
      if (!card.isConnected) return;
      requestAnimationFrame(upd);
      const m = media;
      if (m.art !== lastArt) { lastArt = m.art; cover.querySelector('.np-art').style.backgroundImage = m.art ? `url("${m.art}")` : ''; cover.style.setProperty('--art', m.art ? `url("${m.art}")` : '#444'); }
      title.textContent = m.title || 'Nothing Playing';
      artist.textContent = m.title ? m.artist : (IS_MAC ? 'Play something in Spotify or Music.' : 'Play something in Spotify, Apple Music or your browser.');
      cover.classList.toggle('playing', !!m.playing);
      if (lastPlaying !== m.playing) { lastPlaying = m.playing; playBtn.replaceChildren(icon(m.playing ? 'pause' : 'play')); }
      const p = N.pos(m);
      if (!scrubbing) { const v = m.duration ? (p / m.duration) * 1000 : 0; inp.value = v; inp.style.setProperty('--p', v / 10 + '%'); }
      t1.textContent = N.fmt(p); t2.textContent = '-' + N.fmt((m.duration || 0) - p);
    };
    requestAnimationFrame(upd);
    return card;
  }
  function QuickTiles() {
    const tiles = [
      ['lock', 'Lock Screen', () => S.lockScreen.record ? 'Vinyl and player' : 'Player', () => true, 'lock'],
      ['beat', 'Beat Glow', () => S.beatGlow.enabled ? 'Screen edges' : 'Off', () => S.beatGlow.enabled, 'beat'],
      ['island', IS_MAC ? 'Notch Island' : 'Island', () => !S.island.enabled ? 'Off' : S.island.size === 'big' ? 'Big' : 'Compact', () => S.island.enabled, 'island'],
      ['desktop', 'Desktop', () => S.desktop.enabled ? ({ turntable: 'Turntable', sleeve: 'Sleeve', aura: 'Aura', lyrics: 'Lyrics', live: 'Live' }[S.desktop.style]) : (IS_WIN && S.taskbar.enabled ? 'Taskbar' : 'Off'), () => S.desktop.enabled || (IS_WIN && S.taskbar.enabled), 'desktop'],
    ];
    return h('div', { class: 'qtiles' }, tiles.map(([page, name, sub, on, ic]) => {
      const small = h('small'); const b = h('button', { class: 'qtile', onclick: () => navigate(page) }, h('div', { class: 'q' }, icon(ic)), h('div', { style: { minWidth: 0 } }, h('b', null, name), small));
      bind(() => { small.textContent = sub(); b.classList.toggle('off', !on()); });
      return b;
    }));
  }

  let indexing = false;
  let previews = [];
  function LyricsPreview() {
    if (indexing) return h('div');
    const box = h('div', { class: 'preview tall' });
    const lv = new LyricsView(box, { compact: true });
    let sample = null;
    const feed = () => {
      if (!media.title) {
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

  function LockPreview() {
    if (indexing) return h('div');
    const bg = h('div', { class: 'bg' }), tm = h('div', { class: 'tm' }), wd = h('div', { class: 'wd' });
    const pa = h('i'), pt = h('b'), pr = h('span');
    const plr = h('div', { class: 'plr' }, pa, h('div', { style: { minWidth: 0 } }, pt, pr));
    const ly = h('div', { class: 'ly' });
    const box = h('div', { class: 'lockprev' }, bg, h('div', { class: 'shade' }), h('div', { class: 'clk' }, wd, tm), ly, plr);
    let imgFor = {};
    const draw = async () => {
      const L = S.lockScreen;
      let src = artNow();
      if (L.background === 'desktop' || L.background === 'picture') {
        if (!(L.background in imgFor) || (L.background === 'picture' && imgFor._pic !== L.picture)) { imgFor[L.background] = await needle.lockImage?.(L.background); imgFor._pic = L.picture; }
        src = imgFor[L.background] || src;
      }
      bg.style.backgroundImage = L.background === 'live' ? `url("${artNow()}")` : `url("${src}")`;
      bg.style.filter = L.lyrics ? `blur(${(L.blur / 100) * 2}px) brightness(.5) saturate(1.15)` : `blur(${(L.blur / 100) * 14}px) brightness(.75) saturate(${L.background === 'live' ? 1.6 : 1.1})`;
      const d = new Date();
      tm.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
      wd.textContent = d.toLocaleDateString([], { weekday: 'long' });
      tm.className = 'tm cf-' + L.clockStyle + (L.glass ? ' glassy' : '');
      box.style.setProperty('--cs', L.clockSize / 100);
      ly.style.display = L.lyrics ? '' : 'none';
      ly.textContent = media.title && lyr?.synced?.length ? (lyr.synced[Math.max(0, N.lineIndex(lyr, N.pos(media)))]?.text || '♪') : 'Turn it up and drive away';
      pa.style.backgroundImage = `url("${artNow()}")`;
      pt.textContent = media.title || 'Golden Hour Drive'; pr.textContent = media.title ? media.artist : 'The Lanterns';
      const a = L.playerOpacity / 100;
      plr.style.background = L.player === 'dark' ? `rgba(0,0,0,${0.75 * a})` : L.player === 'frosted' ? `rgba(255,255,255,${0.16 * a})` : `rgba(255,255,255,${0.08 * a})`;
      plr.style.backdropFilter = L.player === 'dark' ? 'none' : 'blur(10px) saturate(1.6)';
      plr.style.boxShadow = L.player === 'liquid' ? 'inset 0 1px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.18)' : 'none';
    };
    bind(() => { draw(); });
    return box;
  }

  function ClockTiles() {
    const faces = [['rounded', 'Rounded'], ['classic', 'Classic'], ['light', 'Light'], ['serif', 'Serif'], ['mono', 'Mono'], ['tall', 'Tall']];
    const wrap = h('div', { class: 'clockgrid' });
    const els = faces.map(([v, name]) => { const b = h('button', { class: 'clocktile', onclick: () => set('lockScreen.clockStyle', v) }, h('div', { class: 't cf-' + v }, '9:41'), h('small', null, name)); b._v = v; wrap.append(b); return b; });
    bind(() => els.forEach((b) => b.classList.toggle('on', b._v === S.lockScreen.clockStyle)));
    return wrap;
  }

  function KeysTry() {
    const field = h('input', { class: 'tryfield', placeholder: 'Turn on Keyboard Sounds to try them here', 'aria-label': 'Try keyboard sounds' });
    const cap = h('div', { class: 'keycap' }, IS_MAC ? '⌘' : '⊞');
    field.addEventListener('keydown', (e) => {
      cap.textContent = e.key.length === 1 ? e.key.toUpperCase() : '⏎';
      cap.classList.add('press'); setTimeout(() => cap.classList.remove('press'), 110);
      if (S.keys.enabled) { KeySounds.setEq(S.sound.bands, S.sound.eq); KeySounds.play(S.keys.sound, S.keys.volume, e.key === ' ' ? 57 : e.key === 'Enter' ? 28 : 30); }
    });
    bind(() => { field.placeholder = S.keys.enabled ? 'Type here to hear them' : 'Turn on Keyboard Sounds to try them here'; });
    return { field, cap };
  }

  const PRESETS = { flat: [0, 0, 0, 0, 0], bass: [8, 5, 0, 0, 1], vocal: [-2, -1, 3, 5, 2], bright: [-1, 0, 1, 4, 7], night: [-4, -2, 1, 2, -2] };
  function EqBands() {
    const names = ['Sub', 'Low', 'Mid', 'Presence', 'Air'];
    const wrap = h('div', { class: 'vsliders' });
    names.forEach((n, i) => {
      const val = h('div', { class: 'val' });
      const inp = h('input', { type: 'range', min: -12, max: 12, step: 1, 'aria-label': n });
      const paint = () => { inp.style.setProperty('--p', ((Number(inp.value) + 12) / 24) * 100 + '%'); val.textContent = (inp.value > 0 ? '+' : '') + inp.value + ' dB'; };
      const commit = (v) => { const b = [...S.sound.bands]; b[i] = v; set('sound.bands', b); if (S.sound.preset !== 'custom') set('sound.preset', 'custom'); };
      inp.addEventListener('input', paint);
      inp.addEventListener('change', () => commit(Number(inp.value)));
      inp.addEventListener('dblclick', () => { inp.value = 0; paint(); commit(0); });
      bind(() => { if (document.activeElement !== inp) { inp.value = S.sound.bands[i]; paint(); } });
      wrap.append(h('div', { class: 'vslider' }, val, h('div', { class: 'slider' }, inp), h('div', { class: 'name' }, n)));
    });
    bind(() => wrap.classList.toggle('off', !S.sound.eq));
    return wrap;
  }

  // Output devices, system volume, brightness and per-app volume
  let macOutputs = [];
  async function loadMacOutputs() {
    try { macOutputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default').map((d) => ({ id: d.deviceId, name: d.label || 'Output', def: false })); } catch { macOutputs = []; }
  }
  const devIcon = (name) => /head|ear|buds|airpods|beats|wh-|wf-/i.test(name) ? 'headphone' : 'speaker';
  function OutputCard() {
    const list = h('div');
    const draw = () => {
      const devs = IS_WIN ? audio.devices || [] : macOutputs;
      list.replaceChildren(...(devs.length ? devs : [{ id: '', name: IS_WIN ? 'Looking for outputs…' : 'No outputs found', def: false }]).map((d) => {
        const r = Row(devIcon(d.name), d.name, null, d.def ? h('span', { class: 'check' }, icon('check')) : null);
        if (IS_WIN && d.id && !d.def) { r.classList.add('pick'); r.tabIndex = 0; r.onclick = () => { needle.sys('dev', d.id); audio.devices.forEach((x) => { x.def = x.id === d.id; }); draw(); toast('Sound now plays on ' + d.name); }; }
        return r;
      }));
    };
    draw(); outputDraw = draw;
    const volVal = h('span', { class: 'rval' });
    const vol = RawSlider(0, 100, () => media.volume != null ? Math.round(media.volume * 100) : null,
      throttle((v) => { needle.sys('vol', (v / 100).toFixed(2)); volVal.textContent = v + '%'; }, 60), null, 'inline');
    bind(() => { if (media.volume != null) volVal.textContent = Math.round(media.volume * 100) + '%'; });
    return Card(list, Row('volume', 'Volume', null, vol, volVal));
  }
  let outputDraw = () => {}, appsDraw = () => {};
  function AppsCard() {
    const box = h('div');
    let sig = '';
    const draw = () => {
      const apps = audio.apps || [];
      const nsig = apps.map((a) => a.pid + a.name).join('|');
      if (nsig === sig) return;
      sig = nsig;
      box.replaceChildren(...(apps.length ? apps : [{ pid: -1, name: 'No apps are playing sound', vol: null }]).map((a) => {
        if (a.vol == null) return Row('app', a.name, null);
        const val = h('span', { class: 'rval' }, Math.round(a.vol * 100) + '%');
        const sl = RawSlider(0, 100, () => { const x = (audio.apps || []).find((y) => y.pid === a.pid); return x ? Math.round(x.vol * 100) : null; },
          throttle((v) => { needle.sys('appvol', a.pid, (v / 100).toFixed(2)); val.textContent = v + '%'; const x = audio.apps.find((y) => y.pid === a.pid); if (x) x.vol = v / 100; }, 60), null, 'inline');
        return Row(a.sys ? 'bell' : 'app', a.name, a.sys ? 'Default' : null, sl, val);
      }));
    };
    draw(); appsDraw = draw;
    return Card(box);
  }
  function BrightnessRow() {
    const val = h('span', { class: 'rval' });
    const sl = RawSlider(0, 100, () => audio.brightness, throttle((v) => { needle.sys('bright', v); val.textContent = v + '%'; audio.brightness = v; }, 150), null, 'inline');
    bind(() => { val.textContent = audio.brightness != null ? audio.brightness + '%' : ''; });
    return Row('sun', 'Brightness', null, sl, val);
  }
  function throttle(fn, ms) { let t = 0, pending = null; return (v) => { pending = v; const now = Date.now(); if (now - t > ms) { t = now; fn(v); pending = null; } else setTimeout(() => { if (pending != null) { t = Date.now(); fn(pending); pending = null; } }, ms); }; }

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
  function playChime(kind) {
    try {
      const c = new AudioContext(), t = c.currentTime;
      const notes = kind === 'lock' ? [[880, 0], [660, 0.07]] : [[660, 0], [990, 0.08]];
      notes.forEach(([f, d]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.2, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + 0.3); });
    } catch {}
  }

  const TB_COLOR_OPTS = [['album'], ['grey', '#8e8e93'], ['black', '#111111'], ['night', '#1c1c2e'], ['blue', '#3b6fd8'], ['pink', '#d63384'], ['orange', '#e8892c'], ['teal', '#20a39e'], ['purple', '#8b5cf6']];
  const TB_STYLES = [['normal', 'Normal'], ['opaque', 'Opaque'], ['clear', 'Clear'], ['blur', 'Blur'], ['acrylic', 'Acrylic']];
  function TaskbarState(which, title, sub, ic, withToggle) {
    const k = `taskbar.${which}`;
    const body = h('div', null,
      h('div', { class: 'sub' }, Seg(k + '.style', TB_STYLES)),
      Row('palette', 'Color', 'Over the taskbar', Colors(k + '.color', TB_COLOR_OPTS)),
      SliderRow('drop', 'Opacity', k + '.opacity', 0, 100, { inline: true, fmt: (v) => v + '%' }));
    if (!withToggle) return h('div', null, body);
    return h('div', null, ToggleRow(ic, title, k + '.on', sub), ShowIf(() => get(k + '.on'), body));
  }

  // ------------------------------------------------------------------ pages
  const PAGES = [
    { id: 'now', title: 'Now Playing', icon: 'music', build: () => [
      NowPlayingCard(),
      QuickTiles(),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => needle.open('lyrics') }, 'Open Lyrics'), h('button', { class: 'btn', onclick: () => needle.open('lock') }, 'Lock with Needle')),
      Note(IS_MAC ? 'Needle follows Spotify and Apple Music. Lyrics come from LRCLIB, a free open lyrics library.' : 'Needle follows any app in Windows’ media controls — Spotify, Apple Music, YouTube in your browser. Lyrics come from LRCLIB.', true),
    ] },
    { id: 'island', title: 'Island', icon: 'island', off: () => !S.island.enabled, build: () => [
      Card(ToggleRow('island', IS_MAC ? 'Notch Island' : 'Island', 'island.enabled', IS_MAC ? 'The music, the weather and more around the notch' : 'The music, the weather and more at the top of your screen')),
      Label('Style'),
      Card(Row('size', 'Size', null, Seg('island.size', [['compact', 'Compact'], ['big', 'Big']], 'mini')),
        SliderRow('size', 'Scale', 'island.scale', 70, 140, { fmt: (v) => v + '%', left: 'Smaller', right: 'Larger' })),
      Label('Glass'),
      Card(Row('glass', 'Look', null, Seg('island.look', [['black', 'Black'], ['glass', 'Glass']], 'mini')),
        ShowIf(() => S.island.look === 'glass', SliderRow('drop', 'Glass', 'island.tint', 0, 100, { fmt: (v) => v < 25 ? 'Clear' : v < 55 ? 'Lightly tinted' : v < 80 ? 'Tinted' : 'Dark', left: 'Clear', right: 'Dark' }))),
      Label('Shape'),
      Card(PTiles('island.shape', [['classic', 'Classic', IS_MAC ? 'Around the notch, from the top edge' : 'From the top edge of the screen', mockIsland(false)], ['floating', 'Floating', 'An island just below the top, like on a phone', mockIsland(true)]])),
      Label('Pages'),
      Card(ToggleRow('weather', 'Weather', 'island.weather', 'Now and the next six hours'),
        ShowIf(() => S.island.weather, Row('pin', 'Place', 'Leave empty to use where you are', (() => { const f = h('input', { class: 'field', placeholder: 'Current location', 'aria-label': 'Weather place' }); bind(() => { if (document.activeElement !== f) f.value = S.island.place || ''; }); f.addEventListener('change', () => set('island.place', f.value.trim())); return f; })())),
        ToggleRow('calendar', 'Calendar', 'island.calendar', 'This week at a glance'),
        ToggleRow('cpu', 'System', 'island.cpu', 'How busy your processor and memory are'),
        ToggleRow('timer', 'Timer', 'island.timer', 'Set the minutes, then start'),
        ToggleRow('notes', 'Notes', 'island.notes', 'A note to yourself, kept on this computer')),
      Note('Open the island and scroll sideways, or click the icons on its right edge, to switch pages. The arrow in its corner makes it wide.'),
      Label('Videos'),
      Card(ToggleRow('live', 'Videos in the Browser', 'island.videos', IS_MAC ? 'YouTube in Chrome, Brave or Edge' : 'YouTube and the rest, in Chrome, Edge or Firefox')),
      Note('A video playing in your browser shows in the island like a song: its picture, the site, 10 seconds back or on. Paused, it steps away.'),
      Label('Moments'),
      Card(ToggleRow('volume', 'Volume & Brightness', 'island.volume', 'Each change as a level'), ToggleRow('battery', 'Charging', 'island.charging', 'The battery filling up'),
        ToggleRow('headphone', 'Headphones', 'headphones.showInIsland', 'When they connect'),
        ShowIf(() => S.headphones.showInIsland, Row('airpods', 'Headphones Look', null, Seg('headphones.style', [['360', '360°'], ['icon', 'Icon']], 'mini')))),
      Note('The island shows these for a moment, then gets out of the way.'),
      Label('Screen'),
      Card(Row('monitor', 'Island On', null, Seg('island.screen', [['main', 'Main Display'], ['mouse', 'With the Mouse']], 'mini')),
        ToggleRow('maximize', 'Away in Full Screen', 'island.awayFullscreen', 'Out of the way of games and full-screen videos'),
        ToggleRow('sparkle', 'Open on Hover', 'island.hoverToOpen', 'Otherwise, click to open')),
    ] },
    { id: 'lock', title: 'Lock Screen', icon: 'lock', build: () => [
      LockPreview(),
      Label('Background'),
      Card(h('div', { class: 'sub', style: { paddingLeft: '14px', paddingTop: '12px' } }, Seg('lockScreen.background', [['cover', 'Cover'], ['desktop', 'Desktop'], ['picture', 'Picture'], ['live', 'Live']])),
        ShowIf(() => S.lockScreen.background === 'picture', Row('picture', 'Picture', null, h('button', { class: 'btn', onclick: async () => { const f = await needle.pickPicture?.(); if (f) toast('Picture set'); } }, 'Choose…'))),
        SliderRow('blur', 'Blur', 'lockScreen.blur', 0, 100, { fmt: (v) => v + '%', left: 'Sharp', right: 'Soft' })),
      DynNote(() => ({ cover: 'Behind the clock and the player: the album’s cover.', desktop: 'Behind the clock and the player: your desktop picture.', picture: 'Behind the clock and the player: a picture you choose.', live: 'Behind the clock and the player: the cover, slowly moving.' }[S.lockScreen.background])),
      Label('Clock'),
      Card(ClockTiles(), ToggleRow('glass', 'Glass', 'lockScreen.glass', 'See-through figures with lit edges'),
        SliderRow('size', 'Size', 'lockScreen.clockSize', 60, 140, { fmt: (v) => v + '%', left: 'Smaller', right: 'Larger' })),
      Label('Sounds'),
      Card(Row('bell', 'Lock Sound', 'A click as your screen locks, like a phone', h('button', { class: 'btn icon', 'aria-label': 'Play lock sound', onclick: () => playChime('lock') }, icon('play')), Toggle('lockScreen.lockSound')),
        Row('unlock', 'Unlock Sound', 'Light chimes as it opens', h('button', { class: 'btn icon', 'aria-label': 'Play unlock sound', onclick: () => playChime('unlock') }, icon('play')), Toggle('lockScreen.unlockSound'))),
      Label('Lyrics'),
      Card(ToggleRow('lyrics', 'Lyrics on the Lock Screen', 'lockScreen.lyrics', 'The words play between the clock and the player'),
        ShowIf(() => S.lockScreen.lyrics, Row('stars', 'Style', null, h('button', { class: 'btn', onclick: () => navigate('lyrics') }, 'Change in Lyrics…')))),
      Label('Player'),
      Card(ToggleRow('vinyl', 'Record', 'lockScreen.record', 'A record spins out from the cover'),
        Row('glass', 'Glass', null, Seg('lockScreen.player', [['liquid', 'Liquid'], ['frosted', 'Frosted'], ['dark', 'Dark']], 'mini')),
        SliderRow('drop', 'Opacity', 'lockScreen.playerOpacity', 0, 100, { fmt: (v) => v + '%', left: 'No Card', right: 'Full Card' })),
      Label('Tips'),
      Card(Row('sparkle', 'Click the cover', 'The lyrics take the screen'), Row('play', 'Click the player', 'Play, pause, skip — without unlocking')),
      Label('Needle Lock'),
      Card(Row('hotkey', 'Lock with Needle', 'Needle’s lock screen, anytime', h('span', { class: 'kbd' }, MOD), Toggle('lockScreen.hotkey')),
        Row('idle', 'Lock When Idle', null, Seg('lockScreen.idleLock', [['off', 'Off'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min']], 'mini')),
        ToggleRow('camera', 'Pause When You Walk Away', 'faceUnlock.enabled', 'The camera notices when you leave')),
      ShowIf(() => S.faceUnlock.enabled, FaceCamera()),
      Note(`Needle Lock covers your screen with your music. A click on the background or Esc brings you back. It doesn’t replace your ${IS_MAC ? 'Mac' : 'PC'}’s own password.`),
      Note(IS_MAC ? 'macOS doesn’t let apps change the real lock screen, so Needle shows its own.' : 'Windows doesn’t let Needle change the real lock screen picture, so Needle shows its own.', true),
    ] },
    { id: 'desktop', title: 'Desktop', icon: 'desktop', off: () => !S.desktop.enabled && !(IS_WIN && S.taskbar.enabled), build: () => [
      Label('Player'),
      Card(ToggleRow('vinyl', 'Player on the Desktop', 'desktop.enabled', 'The cover, the song and its buttons on your wallpaper'),
        EnableIf(() => S.desktop.enabled, Tiles('desktop.style', [['turntable', 'Turntable', 'turntable'], ['sleeve', 'Sleeve', 'sleeve'], ['aura', 'Aura', 'aura'], ['lyrics', 'Lyrics', 'bigwords'], ['live', 'Live', 'live']], 'plain'))),
      Note('Drag it anywhere on your desktop. It sits behind your windows.'),
      ...(IS_WIN ? [
        Label('Taskbar'),
        Card(ToggleRow('start', 'Style the Taskbar', 'taskbar.enabled', 'See-through, blurred or tinted with the album')),
        EnableIf(() => S.taskbar.enabled, h('div', null,
          Label('On an Empty Desktop'),
          Card(PTiles('taskbar.empty.style', TB_STYLES.map(([v, n]) => [v, n, null, mockTaskbar(v)]), 5, { short: true }),
            Row('palette', 'Color', 'Over the taskbar', Colors('taskbar.empty.color', TB_COLOR_OPTS)),
            SliderRow('drop', 'Opacity', 'taskbar.empty.opacity', 0, 100, { inline: true, fmt: (v) => v + '%' })),
          Label('While Something’s Open'),
          Card(TaskbarState('open', 'A Window Is Open', 'Any window on the taskbar’s screen', 'windowOpen', true)),
          Card(TaskbarState('max', 'A Window Is Maximized', 'Or covers the whole screen', 'maximize', true)),
          Card(ToggleRow('start', 'Start Is Open', 'taskbar.start', 'Back to normal while the Start menu is open'),
            ToggleRow('search', 'Search Is Open', 'taskbar.search', 'Windows Search'),
            ToggleRow('taskview', 'Task View Is Open', 'taskbar.taskview', 'All your windows side by side')),
          Note('Windows redraws the taskbar often; Needle keeps your look on it. Turn this off and the taskbar is back to normal right away.', true))),
      ] : []),
    ] },
    { id: 'lyrics', title: 'Lyrics', icon: 'lyrics', build: () => [
      LyricsPreview(),
      Label('Style'),
      Card(Tiles('lyrics.style', [['lines', 'Lines', 'lines'], ['bigwords', 'Big Words', 'bigwords'], ['lens', 'Lens', 'lens'], ['stars', 'Stars', 'stars'], ['constellation', 'Constellation', 'constellation'], ['terminal', 'Terminal', 'terminal']])),
      Note('Click the cover on the lock screen to open the lyrics.'),
      Label('Background'),
      Card(h('div', { class: 'row col' }, Seg('lyrics.background', [['black', 'Black'], ['white', 'White'], ['cover', 'Cover'], ['aura', 'Aura'], ['live', 'Live']], 'accent wrap'))),
      DynNote(() => ({ black: 'Pure black, nothing else', white: 'Clean and bright', cover: 'The album’s cover, still', aura: 'The album’s colours, drifting', live: 'The cover, slowly moving' }[S.lyrics.background])),
      Label('Text Color'),
      Card(h('div', { class: 'row col' }, Colors('lyrics.textColor', [['album'], ...Object.entries(LYRIC_COLORS)], 'big'), (() => { const c = h('div', { class: 'swatch-caption' }); bind(() => { c.textContent = S.lyrics.textColor === 'album' ? 'From the album' : '\u00a0'; }); return c; })())),
      Label('Movement'),
      Card(SliderRow('stars', 'Scatter', 'lyrics.scatter', 0, 100, { hint: 'How far words stray from the middle', reset: 45 })),
      Label('Where'),
      Card(ToggleRow('lock', 'Open When Locked', 'lyrics.openWhenLocked', `Your ${IS_MAC ? 'Mac' : 'PC'} locks straight into the words`),
        ToggleRow('desktop', 'On the Desktop', 'lyrics.onDesktop', 'The words sit behind your windows while music plays'),
        ToggleRow('sun', 'Keep Screen On', 'lyrics.keepScreenOn', `Your ${IS_MAC ? 'Mac' : 'PC'}’s screen won’t dim while the words play`)),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => needle.open('lyrics') }, 'Open Lyrics')),
    ] },
    { id: 'sound', title: 'Sound', icon: 'sound', build: () => [
      Label('Output'),
      OutputCard(),
      IS_MAC && Note('To switch where sound plays, use the sound menu in Control Center.', true),
      ...(IS_WIN ? [
        Label('Display'),
        Card((() => { const r = BrightnessRow(); bind(() => r.classList.toggle('disabled', audio.brightness == null)); return r; })()),
        DynNote(() => audio.brightness == null ? 'Brightness works on laptop and built-in screens. Monitors set it with their own buttons.' : ''),
        Label('Apps'),
        AppsCard(),
        Note('Each app’s own volume. An app shows here while it has sound open.'),
      ] : []),
      Label('Needle’s Own Sounds'),
      Card(ToggleRow('sound', 'Equalizer', 'sound.eq', 'Shapes keyboard sounds and chimes'), h('div', { class: 'row col' }, EqBands(), Seg('sound.preset', [['flat', 'Flat'], ['bass', 'Bass'], ['vocal', 'Vocal'], ['bright', 'Bright'], ['night', 'Night'], ['custom', 'Custom']], 'mini'))),
      Note('Drag a slider up to hear more of it. Double-click one to put it back to 0.', true),
    ] },
    { id: 'beat', title: 'Beat Glow', icon: 'beat', off: () => !S.beatGlow.enabled, build: () => [
      Card(ToggleRow('beat', 'Beat Glow', 'beatGlow.enabled', 'Light on your screen, flaring to the beat')),
      Label('Style'),
      Card(PTiles('beatGlow.style', [['rim', 'Rim', 'A line of light running round the screen', mockGlow('rim')], ['edges', 'Edges', 'Light along every edge', mockGlow('edges')], ['corners', 'Corners', 'Out of the four corners', mockGlow('corners')], ['sides', 'Sides', 'Smooth lines down both sides', mockGlow('sides')]], 4, { onPick: () => toast(S.beatGlow.enabled ? 'Watch the edges of your screen' : 'Turn on Beat Glow to see it on your screen') })),
      Note('Pick one to see it flash on your screen.'),
      Label('Light'),
      Card(SliderRow('size', 'Thickness', 'beatGlow.thickness', 5, 100, { inline: true }), SliderRow('sun', 'Brightness', 'beatGlow.brightness', 10, 100, { inline: true }),
        Row('beat', 'Motion', null, Seg('beatGlow.motion', [['beat', 'To the Beat'], ['steady', 'Steady']], 'mini')),
        Row('palette', 'Colors', null, ShowIf(() => S.beatGlow.colors === 'own', (() => { const c = h('input', { type: 'color', 'aria-label': 'Glow colour' }); c.addEventListener('input', () => set('beatGlow.ownColor', c.value)); bind(() => { c.value = S.beatGlow.ownColor; }); return c; })()), Seg('beatGlow.colors', [['album', 'From the Album'], ['own', 'My Own']], 'mini')),
        ToggleRow('lock', 'On the Lock Screen', 'beatGlow.onLock', 'The light keeps going while you’re away')),
      Note(IS_MAC ? 'Beat Glow listens to the sound your Mac plays (macOS asks for Screen & System Audio Recording once). Nothing is recorded.' : 'Beat Glow listens to the sound your PC plays. Nothing is recorded.'),
    ] },
    { id: 'keys', title: 'Keys', icon: 'keys', off: () => !S.keys.enabled, build: () => {
      const { field, cap } = KeysTry();
      return [
        Card(ToggleRow('keys', 'Keyboard Sounds', 'keys.enabled', 'A soft sound for every key you press'),
          EnableIf(() => S.keys.enabled, h('div', null, Row('sound', 'Sound', null, Seg('keys.sound', [['soft', 'Soft'], ['typewriter', 'Typewriter'], ['bubble', 'Bubble']], 'mini')), SliderRow('volume', 'Volume', 'keys.volume', 0, 100, { inline: true, fmt: (v) => v + '%' })))),
        h('div', { class: 'card', style: { marginTop: '10px' } }, h('div', { class: 'row' }, cap, h('div', { class: 'rlabel' }, 'Michael', h('small', null, 'A keycap that types along with you')), Toggle('keys.michael'))),
        field,
        Note('Needle only notices which key you press. Nothing is recorded or sent anywhere.'),
        Note(IS_MAC ? 'macOS asks for Input Monitoring the first time.' : 'Keys typed into apps running as administrator aren’t heard, and the keys go quiet while a full-screen game is in front.', true),
      ];
    } },
    { spacer: true },
    { id: 'wallpapers', title: 'Wallpapers', icon: 'wallpaper', isNew: true, build: () => [
      Card(ToggleRow('wallpaper', 'Album Wallpaper', 'wallpapers.enabled', 'Your desktop wears the album you’re playing')),
      Label('Look'),
      Card(PTiles('wallpapers.look', [['blur', 'Blur', 'The cover, soft behind itself', mockWall('blur')], ['poster', 'Poster', 'Cover and title, like a print', mockWall('poster')], ['gradient', 'Gradient', 'Just its colours', mockWall('gradient')]], 3)),
      Card(ToggleRow('picture', 'Put My Wallpaper Back', 'wallpapers.restoreOnQuit', 'When Needle quits')),
    ] },
    { id: 'general', title: 'General', icon: 'gear', build: () => [
      Card(h('div', { class: 'about' }, h('div', { class: 'logo' }), h('div', null, h('b', null, 'Needle'), h('div', { class: 'note', style: { margin: '2px 0 0' } }, `Version ${state.version} · ${IS_MAC ? 'macOS' : 'Windows'}`)))),
      Label('Startup'),
      Card(ToggleRow('sparkle', 'Open at Login', 'general.launchAtLogin'), ToggleRow('monitor', IS_MAC ? 'Show in Menu Bar' : 'Show in System Tray', 'general.tray'), IS_MAC && ToggleRow('desktop', 'Hide Dock Icon', 'general.hideDock', 'When this window is closed')),
      Label('Appearance'),
      Card(Row('moon', 'Theme', null, Seg('general.appearance', [['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], 'mini'))),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn danger', onclick: () => { if (confirm('Reset every Needle setting?')) { needle.reset(); toast('Settings reset'); } } }, 'Reset All Settings')),
    ] },
  ];

  // ------------------------------------------------------------------ sidebar
  const nav = document.getElementById('nav');
  const pill = document.getElementById('navPill');
  const host = document.getElementById('host');
  document.querySelector('.search-ic').replaceWith(icon('search'));
  const items = {};
  for (const p of PAGES) {
    if (p.spacer) { nav.append(h('div', { class: 'nav-gap' })); continue; }
    const off = h('span', { class: 'off' });
    const b = h('button', { class: 'nav-item', onclick: () => go(p.id) }, h('span', { class: 'badge-ic' }, icon(p.icon)), p.title,
      p.isNew && h('span', { class: 'new' }, 'NEW'), off, p.isNew && h('span', { class: 'ext' }, icon('external')));
    b._off = off; items[p.id] = b; nav.append(b);
  }
  function updateBadges() { for (const p of PAGES) if (p.id) items[p.id]._off.textContent = p.off?.() ? 'Off' : ''; }
  function placePill() {
    const a = nav.querySelector('.nav-item.active');
    if (!a || a.classList.contains('hidden')) { pill.style.opacity = 0; return; }
    pill.style.opacity = 1; pill.style.transform = `translateY(${a.offsetTop}px)`;
  }

  let current = null, pageEl = null;
  function go(id, instant) {
    if (current === id) return;
    current = id;
    Object.values(items).forEach((b) => b.classList.toggle('active', b === items[id]));
    placePill();
    const p = PAGES.find((x) => x.id === id);
    updaters = []; previews = []; outputDraw = () => {}; appsDraw = () => {};
    if (id === 'sound') { needle.sys('audio'); if (IS_MAC) loadMacOutputs().then(() => outputDraw()); }
    const el = h('div', { class: 'page' + (instant ? '' : ' enter') }, h('div', { class: 'page-title' }, h('span', { class: 'tbadge' }, icon(p.icon)), p.title));
    p.build().flat().filter(Boolean).forEach((k, i) => { k.style?.setProperty('--n', i + 1); el.append(k); });
    if (pageEl) { const old = pageEl; old.classList.add('leave'); setTimeout(() => old.remove(), 220); }
    host.append(el); pageEl = el;
    updateBadges();
    try { localStorage.setItem('needle-page', id); } catch {}
  }
  navigate = go;

  // search across every page's words
  const searchIndex = {};
  indexing = true;
  for (const p of PAGES) if (p.id) { updaters = []; searchIndex[p.id] = (p.title + ' ' + h('div', null, ...p.build().flat().filter(Boolean)).textContent).toLowerCase(); }
  updaters = []; indexing = false;
  const search = document.getElementById('search');
  search.addEventListener('input', () => {
    const qv = search.value.trim().toLowerCase();
    let first = null;
    for (const p of PAGES) if (p.id) { const hit = !qv || searchIndex[p.id].includes(qv); items[p.id].classList.toggle('hidden', !hit); if (hit && !first) first = p.id; }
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
  needle.onGo?.((pg) => { if (items[pg]) go(pg); });
  needle.onAudio?.((a) => { audio = { ...audio, ...a }; outputDraw(); appsDraw(); updaters.forEach((f) => f()); });
  navigator.mediaDevices?.addEventListener('devicechange', () => { if (IS_MAC && current === 'sound') loadMacOutputs().then(() => outputDraw()); });
  const origSet = needle.set;
  needle.set = (k, v) => {
    origSet(k, v);
    if (k === 'sound.preset' && PRESETS[v]) { S.sound.bands = [...PRESETS[v]]; origSet('sound.bands', [...PRESETS[v]]); refresh(); }
  };
  if (needle.demo) needle.onSettings((s) => { try { localStorage.setItem('needle-demo', JSON.stringify(s)); } catch {} });

  let start = 'now';
  try { start = q.get('page') || localStorage.getItem('needle-page') || 'now'; } catch {}
  go(items[start] ? start : 'now', true);
  window.addEventListener('resize', placePill);
})();
