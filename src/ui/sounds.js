// Synthesised keyboard sounds (no audio files needed) routed through Needle's 5-band EQ.
(function () {
  let ctx = null, master = null, eqNodes = [];
  const EQ = [['lowshelf', 60], ['peaking', 250], ['peaking', 1000], ['peaking', 4000], ['highshelf', 12000]];
  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    let node = master;
    eqNodes = EQ.map(([type, f]) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = 0.9; node.connect(b); node = b; return b; });
    node.connect(ctx.destination);
  }
  let noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function burst(t, { f = 3000, q = 1, dur = 0.03, gain = 0.5, type = 'bandpass' }) {
    const s = ctx.createBufferSource(); s.buffer = noise();
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  function tone(t, { f = 200, f2 = f, dur = 0.06, gain = 0.4, type = 'sine' }) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  const BIG = new Set([57, 28, 14, 3612, 42, 54]); // space, enter, backspace (uiohook codes)
  window.KeySounds = {
    setEq(bands, on) { ensure(); eqNodes.forEach((n, i) => { n.gain.value = on ? (bands[i] || 0) : 0; }); },
    play(style = 'soft', volume = 55, code = 0) {
      ensure(); if (ctx.state === 'suspended') ctx.resume();
      master.gain.value = (volume / 100) * 0.9;
      const t = ctx.currentTime + 0.001, big = BIG.has(code), j = 0.9 + Math.random() * 0.2;
      if (style === 'typewriter') {
        burst(t, { f: 2600 * j, q: 3, dur: 0.025, gain: 0.9 }); tone(t, { f: 160, f2: 90, dur: 0.05, gain: 0.35, type: 'triangle' });
        if (code === 28 || code === 3612) { tone(t + 0.05, { f: 2093, dur: 0.6, gain: 0.18 }); tone(t + 0.05, { f: 4186, dur: 0.4, gain: 0.06 }); }
      } else if (style === 'bubble') {
        tone(t, { f: (big ? 420 : 620) * j, f2: (big ? 900 : 1300) * j, dur: 0.07, gain: 0.35 });
      } else {
        burst(t, { f: (big ? 900 : 1700) * j, q: 0.8, dur: big ? 0.05 : 0.028, gain: 0.55 });
        tone(t, { f: big ? 120 : 190, f2: 70, dur: 0.045, gain: big ? 0.45 : 0.25 });
        burst(t + 0.035, { f: 1100 * j, q: 1.2, dur: 0.02, gain: 0.18 });
      }
    },
  };
})();
