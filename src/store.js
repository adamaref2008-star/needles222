// Tiny persistent settings store (JSON in the user's app-data folder).
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  nowPlaying: { source: 'auto', showArtistImage: true },
  island: {
    enabled: true, size: 'compact', scale: 100, look: 'black', cover: 'big',
    shape: 'classic', weather: false, timer: true, notes: true,
    videos: true, volume: true, charging: true, hoverToOpen: true,
    tint: 35, place: '', screen: 'main', awayFullscreen: true, wide: false,
    cpu: true, calendar: true, headphones: true,
  },
  lockScreen: {
    enabled: true, idleMinutes: 5, clock: true, look: 'cover', controls: true,
    background: 'cover', blur: 100, picture: null, clockStyle: 'rounded', glass: false, clockSize: 100,
    lockSound: true, unlockSound: true, player: 'dark', playerOpacity: 100, record: true,
    hotkey: true, idleLock: 'off', lyrics: true,
  },
  desktop: { enabled: false, style: 'aura', x: null, y: null },
  taskbar: {
    enabled: false, hideLine: false,
    empty: { style: 'acrylic', color: 'album', opacity: 0 },
    open: { on: false, style: 'blur', color: 'black', opacity: 40 },
    max: { on: true, style: 'acrylic', color: 'black', opacity: 80 },
    start: false, search: false, taskview: false,
  },

  lyrics: {
    style: 'stars', background: 'cover', textColor: 'album', scatter: 45,
    openWhenLocked: false, onDesktop: false, keepScreenOn: true,
  },
  sound: { eq: false, preset: 'flat', bands: [0, 0, 0, 0, 0] },
  beatGlow: {
    enabled: false, style: 'rim', thickness: 40, brightness: 70,
    motion: 'beat', colors: 'album', ownColor: '#ff2d6f', onLock: true,
  },
  keys: { enabled: false, michael: false, volume: 55, sound: 'soft' },
  headphones: { showInIsland: true, style: '360' },
  wallpapers: { enabled: false, look: 'blur', restoreOnQuit: true },
  faceUnlock: { enabled: false, pauseWhenAway: true, sensitivity: 50 },
  general: { launchAtLogin: false, tray: true, appearance: 'dark', accent: '#a855f7', hideDock: false },
  notes: { text: '' },
  schema: 2,
};

function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(over)) {
    if (base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k])) {
      out[k] = deepMerge(base[k], over[k]);
    } else out[k] = over[k];
  }
  return out;
}

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'needle-settings.json');
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {}
    this.data = deepMerge(DEFAULTS, saved);
    // v2: the dark design is the new default look
    if ((saved.schema || 1) < 2) { this.data.general.appearance = 'dark'; }
    this.data.schema = 2;
    this._t = null;
  }
  get() { return this.data; }
  set(keyPath, value) {
    const keys = keyPath.split('.');
    let o = this.data;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]] ??= {};
    o[keys.at(-1)] = value;
    clearTimeout(this._t);
    this._t = setTimeout(() => this.flush(), 250);
  }
  reset() { this.data = deepMerge(DEFAULTS, {}); this.flush(); }
  flush() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch (e) { console.error('settings save failed', e); }
  }
}

module.exports = { Store, DEFAULTS };
