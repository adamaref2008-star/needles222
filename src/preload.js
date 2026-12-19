const { contextBridge, ipcRenderer } = require('electron');

const on = (ch) => (fn) => {
  const h = (_e, v) => fn(v);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('needle', {
  getState: () => ipcRenderer.invoke('get-state'),
  set: (key, value) => ipcRenderer.send('set', { key, value }),
  reset: () => ipcRenderer.send('reset'),
  media: (cmd, arg) => ipcRenderer.send('media', { cmd, arg }),
  open: (what) => ipcRenderer.send('open', what),
  closeSelf: () => ipcRenderer.send('close-self'),
  islandMouse: (inside) => ipcRenderer.send('island:mouse', inside),
  islandFocus: () => ipcRenderer.send('island:focus'),
  sendBeat: (levels) => ipcRenderer.send('beat', levels),
  sendFace: (state) => ipcRenderer.send('face', state),
  sendWallpaper: (dataUrl) => ipcRenderer.send('wallpaper-image', dataUrl),
  link: (url) => ipcRenderer.send('link', url),
  dragBy: (dx, dy) => ipcRenderer.send('desktop:drag', { dx, dy }),
  onSettings: on('settings'),
  onMedia: on('media'),
  onLyrics: on('lyrics'),
  onMoment: on('moment'),
  onBeat: on('beat'),
  onKey: on('key'),
  onFace: on('face'),
  onRenderWallpaper: on('render-wallpaper'),
});
