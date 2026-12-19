// Beat Glow — screen-edge light that flares with the music.
// Called by the main process as a user gesture (activation lasts a few seconds).
window.startNeedleAudio = () => { window.__needleAudioWanted = true; };
(async function () {
  N.platformClass();
  const st = await needle.getState();
  let S = st.settings.beatGlow, media = st.media, colors = await N.colors(media.art);
  const glow = document.getElementById('glow');

  // ---------------- audio: system loopback → analyser
  let analyser = null, freq = null, live = false;
  async function startAudio() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (!stream.getAudioTracks().length) throw new Error('no audio track');
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser); // not connected to destination: we only listen
      freq = new Uint8Array(analyser.frequencyBinCount);
      live = true;
    } catch (e) { console.warn('Beat Glow: system audio unavailable, using tempo pulse', e?.message); live = false; }
  }
  window.startNeedleAudio = startAudio;
  if (window.__needleAudioWanted) startAudio();

  // ---------------- beat detection
  let avg = 0.2, flare = 0, smooth = 0, lastBeat = 0, phase = 0;
  const bandsOut = [0, 0, 0, 0, 0];
  const RANGES = [[20, 90], [90, 250], [250, 2000], [2000, 6000], [6000, 14000]];
  function analyse(dt) {
    if (live && analyser) {
      analyser.getByteFrequencyData(freq);
      const hz = analyser.context.sampleRate / analyser.fftSize;
      RANGES.forEach(([a, b], i) => {
        let s = 0, n = 0;
        for (let k = Math.floor(a / hz); k <= Math.min(freq.length - 1, Math.ceil(b / hz)); k++) { s += freq[k]; n++; }
        const v = n ? s / n / 255 : 0;
        bandsOut[i] += (Math.min(1, v * (1 + i * 0.35)) - bandsOut[i]) * 0.5;
      });
      const bass = (bandsOut[0] * 0.65 + bandsOut[1] * 0.35);
      avg += (bass - avg) * 0.03;
      const now = performance.now();
      if (bass > avg * 1.25 + 0.04 && now - lastBeat > 240) { lastBeat = now; flare = 1; }
      const level = Math.max(bass, (bandsOut[0] + bandsOut[1] + bandsOut[2]) / 3);
      return { level, silent: level < 0.02 };
    }
    // tempo pulse fallback (~118 BPM) while music plays
    if (!media.playing) return { level: 0, silent: true };
    phase += dt;
    const beatLen = 60 / 118;
    if (phase >= beatLen) { phase -= beatLen; flare = 1; }
    const v = Math.exp(-phase * 6);
    for (let i = 0; i < 5; i++) bandsOut[i] = Math.max(0.1, v * (1 - i * 0.12) + Math.random() * 0.12);
    return { level: v * 0.8, silent: false };
  }

  // ---------------- drawing
  function color(t) {
    if (S.colors === 'own') return S.ownColor;
    const p = colors.palette.length ? colors.palette : [colors.vibrant];
    return p[Math.floor(t / 4000) % Math.min(3, p.length)] || colors.vibrant;
  }
  function paint(c) {
    const T = 2 + (S.thickness / 100) * 22; // px base thickness
    const style = S.style;
    glow.className = 'g ' + style;
    glow.style.background = ''; glow.style.boxShadow = '';
    if (style === 'rim') glow.style.boxShadow = `inset 0 0 0 ${T / 3}px ${c}, inset 0 0 ${T * 1.4}px ${T / 4}px ${c}`;
    if (style === 'edges') glow.style.boxShadow = `inset 0 0 ${T * 5}px ${T * 1.3}px ${c}`;
    if (style === 'corners') { const r = 12 + S.thickness * 0.3; glow.style.background = [`0 0`, `100% 0`, `0 100%`, `100% 100%`].map((p) => `radial-gradient(circle at ${p}, ${c}, transparent ${r}%)`).join(','); }
    if (style === 'sides') { const w = 4 + S.thickness * 0.14; glow.style.background = `linear-gradient(90deg, ${c}, transparent ${w}%, transparent ${100 - w}%, ${c})`; }
  }

  let lastColor = '', lastStyleKey = '', last = performance.now(), sendAt = 0, preview = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const { level, silent } = analyse(dt);
    flare *= Math.pow(0.0025, dt); // fast decay
    smooth += (level - smooth) * 0.3;
    const c = color(Date.now());
    const key = `${c}|${S.style}|${S.thickness}`;
    if (key !== lastStyleKey) { lastStyleKey = key; paint(c); }
    let op;
    if (S.motion === 'steady') op = silent ? 0 : 0.85;
    else op = silent ? 0 : Math.min(1, 0.18 + smooth * 0.7 + flare * 0.55);
    if (preview > now) op = Math.max(op, 0.4 + 0.6 * Math.abs(Math.sin((preview - now) / 160)));
    glow.style.opacity = (op * (S.brightness / 100)).toFixed(3);
    if (S.style === 'corners' || S.style === 'sides') glow.style.transform = `scale(${1 + flare * 0.015})`;
    if (now > sendAt) { sendAt = now + 33; needle.sendBeat({ level: Math.min(1, smooth * 1.4 + flare * 0.3), bands: bandsOut.map((b) => Math.min(1, b * 1.3 + flare * 0.2)) }); }
  }
  requestAnimationFrame(frame);

  needle.onSettings(async (s) => {
    const prevStyle = S.style; S = s.beatGlow;
    if (S.style !== prevStyle) preview = performance.now() + 1600; // flash when a style is picked
  });
  needle.onMedia(async (m) => { const changed = m.art !== media.art; media = m; if (changed) colors = await N.colors(m.art); });
  preview = performance.now() + 1600;
})();
