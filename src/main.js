// Needle — main process
const {
  app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, net,
  powerMonitor, powerSaveBlocker, session, desktopCapturer, shell, nativeTheme, globalShortcut, dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');
const { Store } = require('./store');

const IS_MAC = process.platform === 'darwin';
const IS_WIN = process.platform === 'win32';
const UI = (f) => path.join(__dirname, 'ui', f);
const ASSET = (f) => path.join(__dirname, '..', 'assets', f).replace('app.asar', 'app.asar.unpacked');

// Face detection (Shape Detection API) + loopback audio on macOS
app.commandLine.appendSwitch('enable-experimental-web-platform-features');
if (IS_MAC) app.commandLine.appendSwitch('enable-features', 'MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let store;
const wins = {};          // settings, island, glow, lyrics, desktop, lock, face
let tray = null;
let media = emptyMedia();
let lyrics = { key: '', synced: null, plain: null, loading: false };
let blockerId = null;

function emptyMedia() {
  return { title: '', artist: '', album: '', app: '', playing: false, position: 0, duration: 0, art: null, at: Date.now(), volume: null, muted: false };
}

// ---------------------------------------------------------------- broadcast
function broadcast(channel, payload) {
  for (const w of Object.values(wins)) if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
}
const publicMedia = () => ({ ...media });

// ---------------------------------------------------------------- windows
function winTransparentBase(extra = {}) {
  return {
    show: false, frame: false, transparent: true, resizable: false, hasShadow: false,
    skipTaskbar: true, focusable: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
    ...extra,
  };
}

function createSettings() {
  if (wins.settings && !wins.settings.isDestroyed()) { wins.settings.show(); wins.settings.focus(); return; }
  const opts = {
    width: 860, height: 640, minWidth: 720, minHeight: 500, show: false,
    title: 'Needle',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  };
  let material = 'none';
  if (IS_MAC) {
    Object.assign(opts, {
      titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 },
      vibrancy: 'under-window', visualEffectState: 'active', transparent: true, backgroundColor: '#00000000',
    });
    material = 'vibrancy';
  } else if (IS_WIN) {
    const build = parseInt(os.release().split('.')[2] || '0', 10);
    Object.assign(opts, {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#222222', height: 40 },
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1d22' : '#efedf1',
    });
    if (build >= 22621) { opts.backgroundMaterial = 'acrylic'; material = 'acrylic'; }
    opts.icon = ASSET('icon.png');
  } else {
    opts.backgroundColor = '#efedf1';
  }
  const w = new BrowserWindow(opts);
  wins.settings = w;
  w.loadFile(UI('settings.html'), { query: { platform: process.platform, material } });
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => { wins.settings = null; if (IS_MAC && store.get().general.hideDock) app.dock?.hide(); });
  if (IS_MAC) app.dock?.show();
  nativeTheme.on('updated', () => {
    if (IS_WIN && !w.isDestroyed()) w.setTitleBarOverlay?.({ symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#222222' });
  });
}

function primaryInfo() {
  const d = screen.getPrimaryDisplay();
  const menuBar = d.workArea.y - d.bounds.y;
  // Notched MacBooks report a taller menu bar (~37-44pt) than classic ones (24-25pt)
  const hasNotch = IS_MAC && menuBar >= 32;
  return { d, hasNotch, menuBar };
}

const ISLAND_W = 960, ISLAND_H = 440;
function createIsland() {
  const { d } = primaryInfo();
  const w = new BrowserWindow(winTransparentBase({
    width: ISLAND_W, height: ISLAND_H,
    x: Math.round(d.bounds.x + d.bounds.width / 2 - ISLAND_W / 2), y: d.bounds.y,
    alwaysOnTop: true, ...(IS_MAC ? { type: 'panel' } : {}),
    enableLargerThanScreen: true, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
  }));
  wins.island = w;
  w.setAlwaysOnTop(true, 'screen-saver');
  if (IS_MAC) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: !store.get().island.awayFullscreen });
  w.setIgnoreMouseEvents(true, { forward: true });
  w.loadFile(UI('island.html'), { query: { platform: process.platform, notch: String(primaryInfo().hasNotch) } });
  w.once('ready-to-show', () => { w.showInactive(); });
  w.on('closed', () => { wins.island = null; });
}

let islandDisplayId = null;
function islandDisplay() {
  if (store?.get().island.screen === 'mouse') return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return screen.getPrimaryDisplay();
}
function placeIsland() {
  const w = wins.island; if (!w || w.isDestroyed()) return;
  const d = islandDisplay(); islandDisplayId = d.id;
  w.setBounds({ x: Math.round(d.bounds.x + d.bounds.width / 2 - ISLAND_W / 2), y: d.bounds.y, width: ISLAND_W, height: ISLAND_H });
}

function fullscreenOverlay(file, query = {}, extra = {}) {
  const { d } = primaryInfo();
  const w = new BrowserWindow(winTransparentBase({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    enableLargerThanScreen: true, alwaysOnTop: true, ...(IS_MAC ? { type: 'panel' } : {}), ...extra,
  }));
  w.loadFile(UI(file), { query: { platform: process.platform, ...query } });
  return w;
}

function syncGlow() {
  const s = store.get().beatGlow;
  if (s.enabled && !wins.glow) {
    const w = fullscreenOverlay('glow.html');
    wins.glow = w;
    w.setAlwaysOnTop(true, 'screen-saver');
    if (IS_MAC) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    w.setIgnoreMouseEvents(true);
    w.once('ready-to-show', () => w.showInactive());
    // getDisplayMedia needs a user gesture; run the starter as one
    w.webContents.once('did-finish-load', () => w.webContents.executeJavaScript('window.startNeedleAudio && window.startNeedleAudio()', true).catch(() => {}));
    w.on('closed', () => { wins.glow = null; });
  } else if (!s.enabled && wins.glow) {
    wins.glow.destroy(); wins.glow = null;
  }
}

function syncDesktop() {
  const s = store.get().desktop;
  if (s.enabled && !wins.desktop) {
    const { d } = primaryInfo();
    const W = 340, H = 400;
    const x = s.x ?? d.workArea.x + d.workArea.width - W - 40;
    const y = s.y ?? d.workArea.y + 60;
    const w = new BrowserWindow(winTransparentBase({ width: W, height: H, x, y, focusable: true, movable: true }));
    wins.desktop = w;
    w.setAlwaysOnTop(false);
    if (IS_MAC) w.setVisibleOnAllWorkspaces(true);
    w.loadFile(UI('desktop.html'), { query: { platform: process.platform } });
    w.once('ready-to-show', () => w.showInactive());
    w.on('moved', () => { const [nx, ny] = w.getPosition(); store.set('desktop.x', nx); store.set('desktop.y', ny); });
    w.on('closed', () => { wins.desktop = null; });
  } else if (!s.enabled && wins.desktop) {
    wins.desktop.destroy(); wins.desktop = null;
  }
}

function openLyrics(mode = 'lyrics') {
  const key = mode === 'lock' ? 'lock' : 'lyrics';
  if (wins[key] && !wins[key].isDestroyed()) { wins[key].show(); wins[key].focus(); return; }
  const onDesktop = mode === 'lyrics' && store.get().lyrics.onDesktop;
  const w = fullscreenOverlay('lyrics.html', { mode }, {
    transparent: false, backgroundColor: '#000000', focusable: true, skipTaskbar: mode === 'lock',
    alwaysOnTop: !onDesktop, ...(onDesktop ? { type: undefined } : {}),
  });
  wins[key] = w;
  if (!onDesktop) w.setAlwaysOnTop(true, mode === 'lock' ? 'screen-saver' : 'floating');
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('closed', () => { wins[key] = null; updateScreenBlocker(); if (key === 'lock') wins.glow?.showInactive(); });
  if (key === 'lock' && !store.get().beatGlow.onLock) wins.glow?.hide();
  updateScreenBlocker();
}

function updateScreenBlocker() {
  const want = (wins.lyrics || wins.lock) && store.get().lyrics.keepScreenOn;
  if (want && blockerId === null) blockerId = powerSaveBlocker.start('prevent-display-sleep');
  if (!want && blockerId !== null) { powerSaveBlocker.stop(blockerId); blockerId = null; }
}

function syncFace() {
  const s = store.get().faceUnlock;
  if (s.enabled && !wins.face) {
    const w = new BrowserWindow({ show: false, width: 320, height: 240, webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false } });
    wins.face = w;
    w.loadFile(UI('face.html'));
    w.on('closed', () => { wins.face = null; });
  } else if (!s.enabled && wins.face) { wins.face.destroy(); wins.face = null; }
}

// ---------------------------------------------------------------- tray
function syncTray() {
  const want = store.get().general.tray;
  if (want && !tray) {
    let img = nativeImage.createFromPath(ASSET(IS_MAC ? 'trayTemplate.png' : 'tray.png'));
    if (IS_MAC) img.setTemplateImage(true);
    tray = new Tray(img);
    tray.setToolTip('Needle');
    const menu = () => Menu.buildFromTemplate([
      { label: media.title ? `${media.title} — ${media.artist}` : 'Nothing playing', enabled: false },
      { type: 'separator' },
      { label: media.playing ? 'Pause' : 'Play', click: () => mediaCommand('toggle') },
      { label: 'Next', click: () => mediaCommand('next') },
      { label: 'Previous', click: () => mediaCommand('prev') },
      { type: 'separator' },
      { label: 'Open Lyrics', click: () => openLyrics('lyrics') },
      { label: 'Show Island', type: 'checkbox', checked: store.get().island.enabled, click: (i) => setSetting('island.enabled', i.checked) },
      { label: 'Settings…', click: createSettings },
      { type: 'separator' },
      { label: 'Quit Needle', role: 'quit' },
    ]);
    tray.on('click', () => { if (IS_WIN) createSettings(); else tray.popUpContextMenu(menu()); });
    tray.on('right-click', () => tray.popUpContextMenu(menu()));
  } else if (!want && tray) { tray.destroy(); tray = null; }
}

// ---------------------------------------------------------------- settings
function setSetting(key, value) {
  store.set(key, value);
  const root = key.split('.')[0];
  broadcast('settings', store.get());
  if (root === 'beatGlow') syncGlow();
  if (root === 'desktop') syncDesktop();
  if (root === 'faceUnlock') syncFace();
  if (root === 'keys') syncKeys();
  if (root === 'lyrics') updateScreenBlocker();
  if (root === 'taskbar') syncTaskbar();
  if (root === 'lockScreen') syncHotkey();
  if (key === 'island.screen') placeIsland();
  if (key === 'island.awayFullscreen' && IS_MAC) wins.island?.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: !value });
  if (root === 'wallpapers') syncWallpaper(true);
  if (key === 'general.tray') syncTray();
  if (key === 'general.launchAtLogin') app.setLoginItemSettings({ openAtLogin: !!value, openAsHidden: true });
  if (key === 'general.appearance') nativeTheme.themeSource = value;
  if (key === 'general.hideDock' && IS_MAC) value && !wins.settings ? app.dock?.hide() : app.dock?.show();
}

// ---------------------------------------------------------------- media
let winProc = null;
let macTimer = null;
let lastArtKey = '';

function trackKey(m) { return `${m.title}|${m.artist}`; }

function applyMedia(raw) {
  const prevKey = trackKey(media);
  const prevVol = media.volume;
  const next = { ...media, volume: raw.volume ?? media.volume, muted: raw.muted ?? media.muted };
  if (raw.title) {
    Object.assign(next, {
      title: raw.title || '', artist: raw.artist || '', album: raw.album || '', app: raw.app || '',
      playing: !!raw.playing, position: Number(raw.position) || 0, duration: Number(raw.duration) || 0, at: Date.now(),
    });
    if ('art' in raw) next.art = raw.art || null;
  } else {
    Object.assign(next, { title: '', artist: '', album: '', app: '', playing: false, art: null, position: 0, duration: 0 });
  }
  media = next;
  const key = trackKey(media);
  if (key !== prevKey) { onTrackChange(); }
  broadcast('media', publicMedia());
  if (prevVol != null && media.volume != null && Math.abs(prevVol - media.volume) > 0.004) {
    broadcast('moment', { type: 'volume', value: media.volume, muted: media.muted });
  }
}

// If Windows gives no cover a few seconds into a song, look it up in the iTunes catalogue.
function winArtFallback(key) {
  setTimeout(async () => {
    if (trackKey(media) !== key || media.art) return;
    const art = await itunesArt(media.artist, media.title);
    if (art && trackKey(media) === key && !media.art) { media.art = art; broadcast('media', publicMedia()); onArtReady(); }
  }, 3500);
}

function startWindowsMedia() {
  const script = path.join(__dirname, 'media', 'win-media.ps1').replace('app.asar', 'app.asar.unpacked');
  winProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  let buf = '';
  winProc.stdout.setEncoding('utf8');
  winProc.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try {
        const j = JSON.parse(line);
        if (j.newTrack && !j.newArt) j.art = null;     // new song: drop the old cover until its own arrives
        else if (!j.newArt) delete j.art;               // art is only sent when it changes
        if (j.title && !store.get().island.videos && /chrome|edge|firefox|brave|opera/i.test(j.app || '')) { delete j.title; }
        if (j.devices || j.apps || j.brightness != null) {
          sysAudio = { ...sysAudio, ...(j.devices ? { devices: j.devices } : {}), ...(j.apps ? { apps: j.apps } : {}), ...(j.brightness != null ? { brightness: j.brightness } : {}) };
        }
        if (j.volume != null) sysAudio.volume = j.volume;
        if (j.muted != null) sysAudio.muted = j.muted;
        if (j.devices || j.apps || j.brightness != null) broadcast('audio', sysAudio);
        if (j.fullscreen != null && j.fullscreen !== fullscreenApp) { fullscreenApp = j.fullscreen; broadcast('fullscreen', fullscreenApp); }
        const before = media.art;
        applyMedia(j);
        if (j.newTrack && j.title) winArtFallback(trackKey(media));
        if (j.newArt && media.art && media.art !== before) onArtReady();
      } catch {}
    }
  });
  winProc.stderr.on('data', (d) => console.warn('[win-media]', String(d).trim()));
  winProc.on('exit', () => { winProc = null; if (!app.isQuitting) setTimeout(startWindowsMedia, 3000); });
  setTimeout(syncTaskbar, 2500); // after the helper has compiled its system code
}

// ---------------------------------------------------------------- system: audio, brightness, taskbar, CPU
let sysAudio = { devices: [], apps: [], brightness: null, volume: null, muted: false };
let fullscreenApp = false;
let albumColor = '#8b5cf6';

function sysCommand(cmd, args = []) {
  if (IS_WIN && winProc) { winProc.stdin.write([cmd, ...args].join(' ') + '\n'); return; }
  if (IS_MAC) {
    if (cmd === 'vol') execFile('osascript', ['-e', `set volume output volume ${Math.round(Number(args[0]) * 100)}`], () => {});
    if (cmd === 'mute') execFile('osascript', ['-e', `set volume output muted ${args[0] === '1'}`], () => {});
  }
}

const TB_STYLE = { normal: 0, opaque: 1, clear: 2, blur: 3, acrylic: 4 };
const TB_COLORS = { black: '#000000', grey: '#8e8e93', night: '#1c1c2e', blue: '#3b6fd8', pink: '#d63384', orange: '#e8892c', teal: '#20a39e', purple: '#8b5cf6' };
function tbColor(c, opacity) {
  const hex = c === 'album' ? albumColor : (TB_COLORS[c] || c || '#000000');
  const rgb = parseInt(hex.replace('#', '').slice(0, 6), 16) >>> 0;
  const a = Math.round(Math.max(0, Math.min(100, opacity)) * 2.55);
  return (((a << 24) >>> 0) + rgb) >>> 0;
}
function syncTaskbar() {
  if (!IS_WIN || !winProc) return;
  const t = store.get().taskbar;
  const S = (x) => TB_STYLE[x.style] ?? 0;
  sysCommand('tb', [t.enabled ? 1 : 0, S(t.empty), tbColor(t.empty.color, t.empty.opacity), S(t.open), tbColor(t.open.color, t.open.opacity), t.open.on ? 1 : 0,
    S(t.max), tbColor(t.max.color, t.max.opacity), t.max.on ? 1 : 0, t.start ? 1 : 0, t.search ? 1 : 0, t.taskview ? 1 : 0, process.pid]);
}

let cpuPrev = null;
function sampleSystem() {
  const cpus = os.cpus();
  const tot = cpus.reduce((a, c) => { const t = c.times; a.idle += t.idle; a.all += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { idle: 0, all: 0 });
  let cpu = 0;
  if (cpuPrev) { const dAll = tot.all - cpuPrev.all, dIdle = tot.idle - cpuPrev.idle; cpu = dAll > 0 ? 1 - dIdle / dAll : 0; }
  cpuPrev = tot;
  const mem = 1 - os.freemem() / os.totalmem();
  wins.island?.webContents.send('sys', { cpu: Math.max(0, Math.min(1, cpu)), mem });
}

// ---------------------------------------------------------------- Needle Lock
function syncHotkey() {
  globalShortcut.unregisterAll();
  if (store.get().lockScreen.hotkey) {
    try { globalShortcut.register('CommandOrControl+Alt+L', () => openLyrics('lock')); } catch {}
  }
}
async function imageDataUrl(file) {
  try {
    const buf = await fs.promises.readFile(file);
    const ext = path.extname(file).slice(1).toLowerCase();
    const type = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', bmp: 'bmp' }[ext] || 'jpeg';
    return `data:image/${type};base64,${buf.toString('base64')}`;
  } catch { return null; }
}

const MAC_JXA = `
ObjC.import('AppKit');
function run() {
  const out = { ok: true };
  try { const c = Application.currentApplication(); c.includeStandardAdditions = true; const v = c.getVolumeSettings(); out.volume = v.outputVolume / 100; out.muted = v.outputMuted; } catch (e) {}
  const ids = ObjC.deepUnwrap($.NSWorkspace.sharedWorkspace.runningApplications.valueForKey('bundleIdentifier')) || [];
  const read = (id, name, ms) => {
    if (ids.indexOf(id) < 0) return null;
    try {
      const a = Application(id); const st = a.playerState();
      if (st === 'stopped') return null;
      const t = a.currentTrack();
      const r = { title: t.name(), artist: t.artist(), album: t.album(), playing: st === 'playing', position: a.playerPosition(), app: name, duration: ms ? t.duration() / 1000 : t.duration() };
      if (ms) { try { r.artUrl = t.artworkUrl(); } catch (e) {} }
      return r;
    } catch (e) { return null; }
  };
  const list = [read('com.spotify.client', 'Spotify', true), read('com.apple.Music', 'Music', false)].filter(Boolean);
  const pick = list.find(x => x.playing) || list[0];
  if (pick) Object.assign(out, pick);
  return JSON.stringify(out);
}`;

let macCurrentApp = 'Music';
function startMacMedia() {
  const poll = () => {
    execFile('osascript', ['-l', 'JavaScript', '-e', MAC_JXA], { timeout: 4000 }, async (err, stdout) => {
      macTimer = setTimeout(poll, 800);
      if (err) return;
      try {
        const j = JSON.parse(stdout.trim());
        if (j.app) macCurrentApp = j.app;
        const key = `${j.title}|${j.artist}`;
        if (j.title && key !== lastArtKey) {
          lastArtKey = key;
          j.art = null;
          applyMedia(j);
          const art = j.artUrl ? await fetchDataUrl(j.artUrl) : await itunesArt(j.artist, j.title);
          if (trackKey(media) === key && art) { media.art = art; broadcast('media', publicMedia()); onArtReady(); }
          return;
        }
        applyMedia(j);
      } catch {}
    });
  };
  poll();
}

function mediaCommand(cmd, arg) {
  if (IS_WIN && winProc) { winProc.stdin.write(arg != null ? `${cmd} ${arg}\n` : `${cmd}\n`); }
  else if (IS_MAC) {
    const id = macCurrentApp === 'Spotify' ? 'com.spotify.client' : 'com.apple.Music';
    const js = {
      toggle: `Application('${id}').playpause()`, next: `Application('${id}').nextTrack()`,
      prev: `Application('${id}').previousTrack()`, seek: `Application('${id}').playerPosition = ${Number(arg) || 0}`,
    }[cmd];
    if (js) execFile('osascript', ['-l', 'JavaScript', '-e', js], () => {});
  }
  // optimistic UI
  if (cmd === 'toggle') { media.position = currentPosition(); media.at = Date.now(); media.playing = !media.playing; broadcast('media', publicMedia()); }
  if (cmd === 'seek') { media.position = Number(arg) || 0; media.at = Date.now(); broadcast('media', publicMedia()); }
}
function currentPosition() { return media.playing ? media.position + (Date.now() - media.at) / 1000 : media.position; }

async function fetchDataUrl(url) {
  try {
    const r = await net.fetch(url);
    if (!r.ok) return null;
    const type = r.headers.get('content-type') || 'image/jpeg';
    const b = Buffer.from(await r.arrayBuffer());
    return `data:${type};base64,${b.toString('base64')}`;
  } catch { return null; }
}
async function itunesArt(artist, title) {
  try {
    const q = encodeURIComponent(`${artist} ${title}`);
    const r = await net.fetch(`https://itunes.apple.com/search?term=${q}&entity=song&limit=1`);
    const j = await r.json();
    const u = j.results?.[0]?.artworkUrl100;
    return u ? fetchDataUrl(u.replace('100x100bb', '600x600bb')) : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- lyrics
function parseLrc(lrc) {
  const out = [];
  for (const line of lrc.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) out.push({ t: Number(t[1]) * 60 + Number(t[2]), text });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function loadLyrics() {
  const m = media; const key = trackKey(m);
  lyrics = { key, synced: null, plain: null, loading: !!m.title };
  broadcast('lyrics', lyrics);
  if (!m.title) return;
  const clean = (s) => (s || '').replace(/\s*[\(\[](feat|ft|with|official|lyrics?|video|audio|remaster)[^\)\]]*[\)\]]/gi, '').trim();
  const title = clean(m.title), artist = clean(m.artist).split(/,|&| x /i)[0].trim();
  const urls = [
    `https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}${m.album ? `&album_name=${encodeURIComponent(m.album)}` : ''}${m.duration ? `&duration=${Math.round(m.duration)}` : ''}`,
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(`${title} ${artist}`)}`,
  ];
  let found = null;
  for (const u of urls) {
    try {
      const r = await net.fetch(u, { headers: { 'User-Agent': 'Needle/1.0' } });
      if (!r.ok) continue;
      let j = await r.json();
      if (Array.isArray(j)) j = j.find((x) => x.syncedLyrics) || j[0];
      if (j && (j.syncedLyrics || j.plainLyrics)) { found = j; break; }
    } catch {}
  }
  if (trackKey(media) !== key) return;
  lyrics = {
    key, loading: false,
    synced: found?.syncedLyrics ? parseLrc(found.syncedLyrics) : null,
    plain: found?.plainLyrics || null,
  };
  broadcast('lyrics', lyrics);
}

// ---------------------------------------------------------------- wallpaper
let originalWallpaper = null;
let wallFlip = 0;
function onTrackChange() { loadLyrics(); if (media.art) onArtReady(); }
function onArtReady() { if (store.get().wallpapers.enabled) requestWallpaper(); }
function requestWallpaper() {
  if (!media.art || !wins.island) return;
  const { d } = primaryInfo();
  wins.island.webContents.send('render-wallpaper', {
    width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
    look: store.get().wallpapers.look, art: media.art, title: media.title, artist: media.artist,
  });
}
async function getWallpaper() {
  return new Promise((res) => {
    if (IS_WIN) execFile('reg', ['query', 'HKCU\\Control Panel\\Desktop', '/v', 'WallPaper'], (e, out) => res(e ? null : (out.match(/WallPaper\s+REG_SZ\s+(.+)/i)?.[1]?.trim() || null)));
    else if (IS_MAC) execFile('osascript', ['-e', 'tell application "System Events" to get picture of desktop 1'], (e, out) => res(e ? null : out.trim()));
    else res(null);
  });
}
function setWallpaper(file) {
  if (IS_WIN) {
    const ps = `Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class W { [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int SystemParametersInfo(int a, int b, string c, int d); }'; [W]::SystemParametersInfo(20, 0, '${file.replace(/'/g, "''")}', 3)`;
    execFile('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true }, () => {});
  } else if (IS_MAC) {
    execFile('osascript', ['-e', `tell application "System Events" to tell every desktop to set picture to POSIX file "${file.replace(/"/g, '\\"')}"`], () => {});
  }
}
async function syncWallpaper(changed) {
  const s = store.get().wallpapers;
  if (s.enabled) {
    if (!originalWallpaper) originalWallpaper = await getWallpaper();
    if (changed) requestWallpaper();
  } else if (originalWallpaper && changed) {
    setWallpaper(originalWallpaper); originalWallpaper = null;
  }
}

// ---------------------------------------------------------------- keyboard sounds
let uio = null; let uioRunning = false;
function syncKeys() {
  const s = store.get().keys;
  try { uio ??= require('uiohook-napi'); } catch (e) { console.warn('keyboard hook unavailable', e.message); return; }
  if (s.enabled && !uioRunning) {
    uio.uIOhook.removeAllListeners('keydown');
    uio.uIOhook.on('keydown', (e) => { if (wins.island) wins.island.webContents.send('key', { code: e.keycode }); });
    try { uio.uIOhook.start(); uioRunning = true; } catch (e) { console.warn(e); }
  } else if (!s.enabled && uioRunning) { uio.uIOhook.stop(); uioRunning = false; }
}

// ---------------------------------------------------------------- idle "lock screen"
function idleWatch() {
  setInterval(() => {
    const s = store.get().lockScreen;
    const idle = powerMonitor.getSystemIdleTime();
    const mins = Number(s.idleLock) || 0;
    if (mins && idle >= mins * 60 && !wins.lock) openLyrics('lock');
    if (store.get().island.screen === 'mouse') {
      const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      if (d.id !== islandDisplayId) placeIsland();
    }
  }, 1000);
}

// ---------------------------------------------------------------- IPC
function registerIpc() {
  ipcMain.handle('get-state', () => ({ settings: store.get(), media: publicMedia(), lyrics, platform: process.platform, version: app.getVersion(), notch: primaryInfo().hasNotch, audio: sysAudio, fullscreen: fullscreenApp }));
  ipcMain.on('sys', (_e, { cmd, args }) => {
    if (!['vol', 'mute', 'dev', 'appvol', 'bright', 'audio'].includes(cmd)) return;
    sysCommand(cmd, (args || []).map(String).map((a) => a.replace(/[\r\n]/g, '')));
  });
  ipcMain.on('album-color', (_e, c) => { if (/^#[0-9a-f]{6}$/i.test(c) && c !== albumColor) { albumColor = c; syncTaskbar(); } });
  ipcMain.on('open-calendar', () => {
    if (IS_WIN) shell.openExternal('outlookcal:').catch(() => shell.openExternal('ms-calendar:'));
    else if (IS_MAC) shell.openPath('/System/Applications/Calendar.app');
  });
  ipcMain.handle('pick-picture', async () => {
    const r = await dialog.showOpenDialog(wins.settings || undefined, { properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    setSetting('lockScreen.picture', r.filePaths[0]);
    return r.filePaths[0];
  });
  ipcMain.handle('lock-image', async (_e, kind) => {
    if (kind === 'picture') { const f = store.get().lockScreen.picture; return f ? imageDataUrl(f) : null; }
    if (kind === 'desktop') { const f = originalWallpaper || await getWallpaper(); return f ? imageDataUrl(f) : null; }
    return null;
  });
  ipcMain.on('set', (_e, { key, value }) => setSetting(key, value));
  ipcMain.on('reset', () => { store.reset(); broadcast('settings', store.get()); syncAll(); });
  ipcMain.on('media', (_e, { cmd, arg }) => mediaCommand(cmd, arg));
  ipcMain.on('open', (_e, what) => {
    if (what === 'settings') createSettings();
    if (typeof what === 'string' && what.startsWith('settings:')) {
      const page = what.slice(9).replace(/[^a-z]/g, '');
      const had = wins.settings && !wins.settings.isDestroyed();
      createSettings();
      const send = () => wins.settings?.webContents.send('go', page);
      if (had) send(); else wins.settings.webContents.once('did-finish-load', () => setTimeout(send, 300));
    }
    if (what === 'lyrics') openLyrics('lyrics');
    if (what === 'lock') openLyrics('lock');
  });
  ipcMain.on('close-self', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.on('island:mouse', (_e, inside) => {
    const w = wins.island; if (!w) return;
    if (inside) { w.setIgnoreMouseEvents(false); w.setFocusable(true); }
    else { w.setIgnoreMouseEvents(true, { forward: true }); w.setFocusable(false); }
  });
  ipcMain.on('island:focus', () => { const w = wins.island; if (w) { w.setFocusable(true); w.focus(); } });
  ipcMain.on('beat', (_e, levels) => { wins.island?.webContents.send('beat', levels); wins.desktop?.webContents.send('beat', levels); });
  ipcMain.on('face', (_e, state) => {
    broadcast('face', state);
    const s = store.get().faceUnlock;
    if (!s.pauseWhenAway) return;
    if (state.away && media.playing) { mediaCommand('toggle'); facePaused = true; }
    if (!state.away && facePaused && !media.playing) { mediaCommand('toggle'); facePaused = false; }
  });
  ipcMain.on('wallpaper-image', (_e, dataUrl) => {
    const file = path.join(app.getPath('userData'), `needle-wallpaper-${wallFlip++ % 2}.png`);
    fs.writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'), (err) => { if (!err) setWallpaper(file); });
  });
  ipcMain.on('link', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
  ipcMain.on('desktop:drag', (e, { dx, dy }) => {
    const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
    const [x, y] = w.getPosition(); w.setPosition(x + dx, y + dy);
  });
}
let facePaused = false;

function syncAll() {
  const s = store.get();
  nativeTheme.themeSource = s.general.appearance;
  syncGlow(); syncDesktop(); syncFace(); syncKeys(); syncTray(); syncWallpaper(false); updateScreenBlocker(); syncHotkey(); syncTaskbar(); placeIsland();
}

// ---------------------------------------------------------------- lifecycle
if (process.env.NEEDLE_DEBUG) {
  app.on('web-contents-created', (_e, wc) => {
    wc.on('console-message', (_ev, level, msg, line, src) => { if (level >= 2) console.log(`[renderer ${path.basename(src || '')}:${line}] ${msg}`); });
    wc.on('render-process-gone', (_ev, d) => console.log('[renderer gone]', d.reason));
  });
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  if (IS_WIN) app.setAppUserModelId('app.needle.desktop');

  // System-audio loopback for Beat Glow (Windows; macOS 13+ via ScreenCaptureKit)
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((src) => cb({ video: src[0], audio: 'loopback' })).catch(() => cb({}));
  });
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'display-capture', 'notifications'].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ['media', 'display-capture', 'notifications'].includes(perm));

  if (IS_MAC) {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' },
      { label: 'View', submenu: [{ label: 'Open Lyrics', accelerator: 'Cmd+L', click: () => openLyrics('lyrics') }, { type: 'separator' }, { role: 'togglefullscreen' }] },
      { role: 'windowMenu' },
    ]));
  } else Menu.setApplicationMenu(null);
  registerIpc();
  createIsland();
  syncAll();
  idleWatch();
  setInterval(sampleSystem, 2000); sampleSystem();
  if (IS_WIN) startWindowsMedia(); else if (IS_MAC) startMacMedia();
  screen.on('display-metrics-changed', placeIsland);
  screen.on('display-added', placeIsland);
  screen.on('display-removed', placeIsland);
  powerMonitor.on('on-ac', () => broadcast('moment', { type: 'charging', value: true }));
  powerMonitor.on('on-battery', () => broadcast('moment', { type: 'charging', value: false }));
  powerMonitor.on('lock-screen', () => { if (store.get().lyrics.openWhenLocked && media.playing) openLyrics('lock'); });

  // Test hook (developers only): NEEDLE_TEST_SONG=1 plays a fake song with lyrics; NEEDLE_TEST_LOCK=1 then opens the lock screen.
  if (process.env.NEEDLE_TEST_SONG) {
    setTimeout(async () => {
      const art = await imageDataUrl(path.join(__dirname, '..', 'assets', 'icon.png'));
      applyMedia({ title: 'Test Song', artist: 'Needle', album: 'Test', app: 'Test', playing: true, position: 3, duration: 120, art });
      setTimeout(() => {   // after the real lyrics lookup for the fake song has finished
        lyrics = { key: trackKey(media), loading: false, plain: null,
          synced: ['Under the city lights', 'We dance until the morning', 'Every star is calling', 'Hold on to the night'].map((t, i) => ({ t: i * 4, text: t })) };
        broadcast('lyrics', lyrics);
        if (process.env.NEEDLE_TEST_LOCK) openLyrics('lock');
      }, 2500);
    }, 1500);
  }
  const hidden = process.argv.includes('--hidden') || app.getLoginItemSettings().wasOpenedAsHidden;
  if (!hidden) createSettings();
  else if (IS_MAC && store.get().general.hideDock) app.dock?.hide();
});

app.on('second-instance', createSettings);
app.on('activate', createSettings);
app.on('window-all-closed', (e) => e?.preventDefault?.()); // keep running in the tray / menu bar
app.on('before-quit', () => {
  app.isQuitting = true;
  store?.flush();
  globalShortcut.unregisterAll();
  // give the taskbar back to Windows, then close the helper's input so it exits by itself
  if (winProc) { try { winProc.stdin.end('tb 0 0 0 0 0 0 0 0 0 0 0 0 0\n'); } catch { winProc.kill(); } }
  clearTimeout(macTimer);
  if (uioRunning) try { uio.uIOhook.stop(); } catch {}
  if (originalWallpaper && store?.get().wallpapers.restoreOnQuit) setWallpaper(originalWallpaper);
});
