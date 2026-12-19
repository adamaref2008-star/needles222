// LyricsView — renders synced lyrics in five styles over five backgrounds.
(function () {
  const PALETTE = { white: '#ffffff', dark: '#1d1d1f', yellow: '#ffd60a', orange: '#ff9f0a', red: '#ff453a', pink: '#ff4fa3', purple: '#bf5af2', blue: '#0a84ff', teal: '#40e0d0', green: '#32d74b' };

  function el(tag, cls, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

  class LyricsView {
    constructor(root, opts = {}) {
      this.root = root; this.compact = !!opts.compact;
      root.classList.add('lv'); if (this.compact) root.classList.add('lv-compact');
      this.bg = el('div', 'lv-bg', root);
      this.bgImg = el('div', 'lv-bg-img', this.bg);
      this.bgAura = el('div', 'lv-bg-aura', this.bg);
      for (let i = 0; i < 4; i++) el('i', '', this.bgAura);
      this.bgShade = el('div', 'lv-bg-shade', this.bg);
      this.sky = el('div', 'lv-sky', root);
      this.stage = el('div', 'lv-stage', root);
      this.meta = el('div', 'lv-meta', root);
      this.settings = { style: 'stars', background: 'cover', textColor: 'album', scatter: 45 };
      this.media = null; this.lyrics = null; this.colors = null;
      this.idx = -2; this.styleRendered = null;
      for (let i = 0; i < 40; i++) { const s = el('i', '', this.sky); s.style.left = `${Math.random() * 100}%`; s.style.top = `${Math.random() * 100}%`; s.style.animationDelay = `${-Math.random() * 4}s`; s.style.setProperty('--sz', `${1 + Math.random() * 2}px`); }
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    }
    setSettings(s) { const prev = this.settings; this.settings = { ...this.settings, ...s }; this._applyLook(); if (prev.style !== this.settings.style || prev.scatter !== this.settings.scatter) this.idx = -2; }
    async setMedia(m) {
      const artChanged = !this.media || this.media.art !== m.art;
      this.media = m;
      if (artChanged) { this.colors = await N.colors(m.art); this._applyLook(); }
      this.meta.innerHTML = m.title ? `<b>${esc(m.title)}</b><span>${esc(m.artist || '')}</span>` : '';
    }
    setLyrics(l) { this.lyrics = l; this.idx = -2; }

    _textColor() {
      const t = this.settings.textColor;
      if (t === 'album') return this.settings.background === 'white' ? (this.colors?.dark || '#111') : (this.colors?.light || '#fff');
      return PALETTE[t] || t || '#fff';
    }
    _applyLook() {
      const s = this.settings, r = this.root, c = this.colors;
      r.dataset.bg = s.background; r.dataset.style = s.style;
      r.style.setProperty('--lv-text', this._textColor());
      r.style.setProperty('--lv-accent', readable(c?.vibrant || '#a855f7', s.background === 'white'));
      if (this.media?.art) this.bgImg.style.backgroundImage = `url("${this.media.art}")`;
      const pal = c?.palette || ['#7c3aed', '#db2777', '#f97316', '#0ea5e9'];
      [...this.bgAura.children].forEach((b, i) => { b.style.background = pal[i % pal.length]; });
    }

    _lines() {
      const l = this.lyrics;
      if (l?.synced?.length) return l.synced;
      if (l?.plain) {
        const lines = l.plain.split(/\r?\n/).filter(Boolean);
        const dur = this.media?.duration || 180;
        return lines.map((text, i) => ({ t: (i / lines.length) * dur * 0.95, text }));
      }
      return null;
    }

    _loop() {
      requestAnimationFrame(this._loop);
      if (!this.root.isConnected || this.root.offsetParent === null && !this.root.classList.contains('lv-full')) return;
      const lines = this._lines();
      const t = N.pos(this.media);
      let idx = -1;
      if (lines) idx = N.lineIndex({ synced: lines }, t);
      if (idx !== this.idx || this.styleRendered !== this.settings.style) {
        this.idx = idx; this.styleRendered = this.settings.style;
        this._render(lines, idx);
      }
      if (lines && idx >= 0) this._progress(lines, idx, t);
    }

    _empty() {
      const m = this.media;
      this.stage.innerHTML = '';
      const box = el('div', 'lv-empty', this.stage);
      if (!m?.title) box.innerHTML = '<b>Nothing playing</b><span>Play a song and its lyrics land here.</span>';
      else if (this.lyrics?.loading) box.innerHTML = `<b>${esc(m.title)}</b><span class="lv-dots"><i></i><i></i><i></i></span>`;
      else box.innerHTML = `<b>${esc(m.title)}</b><span>${esc(m.artist || '')} · no lyrics found</span>`;
    }

    _render(lines, idx) {
      const st = this.settings.style;
      if (this._stageStyle !== st) { this.stage.innerHTML = ''; this._stageStyle = st; this._words = null; this._links = null; this._constIdx = null; }
      if (!lines) { this._stageStyle = null; return this._empty(); }
      const cur = lines[Math.max(0, idx)];
      const text = idx < 0 ? '♪' : (cur.text || '♪');
      if (st === 'lines' || st === 'lens') return this._renderList(lines, idx, st === 'lens');
      if (st === 'terminal') return this._renderTerminal(lines, idx);
      if (st === 'bigwords') return this._renderBig(text, idx);
      if (st === 'constellation') return this._renderConstellation(text, idx);
      return this._renderStars(text, idx);
    }

    _renderList(lines, idx, lens) {
      let list = this.stage.querySelector('.lv-list');
      if (!list || list.dataset.n !== String(lines.length) || list.dataset.lens !== String(lens)) {
        this.stage.innerHTML = '';
        list = el('div', 'lv-list' + (lens ? ' lv-lens' : ''), this.stage);
        list.dataset.n = lines.length; list.dataset.lens = lens;
        lines.forEach((ln) => { const p = el('p', '', list); p.textContent = ln.text || '♪'; });
      }
      const ps = list.children; const i = Math.max(0, idx);
      for (let k = 0; k < ps.length; k++) {
        const d = k - i;
        ps[k].className = d === 0 ? 'on' : d < 0 ? 'past' : '';
        ps[k].style.setProperty('--d', Math.min(4, Math.abs(d)));
      }
      const target = ps[i];
      if (target) {
        const y = target.offsetTop + target.offsetHeight / 2;
        list.style.transform = `translateY(${-y}px)`;
      }
    }

    _renderBig(text, idx) {
      this.stage.innerHTML = '';
      const box = el('div', 'lv-big', this.stage);
      text.split(/\s+/).forEach((w, i) => { const s = el('span', '', box); s.textContent = w; s.style.setProperty('--i', i); });
      this._words = [...box.children];
    }

    _renderStars(text, idx) {
      const old = this.stage.querySelector('.lv-stars');
      if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 600); }
      const box = el('div', 'lv-stars', this.stage);
      const rnd = hash(text + idx);
      const spread = (this.settings.scatter ?? 45) / 100;
      const words = text.split(/\s+/);
      words.forEach((w, i) => {
        const s = el('span', '', box); s.textContent = w;
        const ang = rnd() * Math.PI * 2, rad = (0.15 + rnd() * 0.85) * spread;
        const x = 50 + Math.cos(ang) * rad * 42 + (i - (words.length - 1) / 2) * (1 - spread) * 13;
        const y = 50 + Math.sin(ang) * rad * 34;
        s.style.left = `${x}%`; s.style.top = `${y}%`;
        s.style.setProperty('--i', i);
        s.style.setProperty('--sc', (0.75 + rnd() * 0.6).toFixed(2));
        s.style.setProperty('--rot', `${((rnd() - 0.5) * 12 * spread).toFixed(1)}deg`);
      });
      this._words = [...box.children];
      this._unclash(box, rnd);
    }

    // Move words that would cover each other to the nearest clear spot.
    _unclash(box, rnd) {
      const W = box.clientWidth || 1000, H = box.clientHeight || 600;
      const placed = [];
      for (const s of this._words) {
        const sc = parseFloat(s.style.getPropertyValue('--sc')) || 1;
        const w = s.offsetWidth * sc + 16, h = s.offsetHeight * sc + 6;
        const x = parseFloat(s.style.left) / 100 * W, y = parseFloat(s.style.top) / 100 * H;
        const rectAt = (cx, cy) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        const clashes = (r) => placed.filter((q) => !(r[2] < q[0] || q[2] < r[0] || r[3] < q[1] || q[3] < r[1])).length;
        let best = rectAt(x, y), bestC = clashes(best), bx = x, by = y;
        for (let k = 0; k < 40 && bestC > 0; k++) {
          const ang = rnd() * Math.PI * 2, rad = (k + 1) * Math.max(10, h * 0.6);
          const cx = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, x + Math.cos(ang) * rad));
          const cy = Math.min(H - h / 2 - 4, Math.max(h / 2 + 4, y + Math.sin(ang) * rad * 0.6));
          const r = rectAt(cx, cy), c = clashes(r);
          if (c < bestC) { bestC = c; best = r; bx = cx; by = cy; }
        }
        placed.push(best);
        s.style.left = (bx / W * 100) + '%'; s.style.top = (by / H * 100) + '%';
      }
    }

    // Constellation: every word is a star. Each new line grows out of the last one, so the
    // song builds a web of small words joined by thin lines; the word being sung glows in
    // the album's colour with a ring on its star. Older lines fade, then drift away.
    _renderConstellation(text, idx) {
      let web = this.stage.querySelector('.lv-const');
      const restart = !web || this._constSong !== this.media?.title || idx < (this._constIdx ?? -1) || idx > (this._constIdx ?? -1) + 4;
      if (restart) {
        this.stage.innerHTML = '';
        web = el('div', 'lv-const', this.stage);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        web.appendChild(svg);
        this._web = { svg, nodes: [], lines: [] };
        this._constSong = this.media?.title;
      }
      this._constIdx = idx;
      const W = web.clientWidth || 1000, H = web.clientHeight || 600;
      const st = this._web, rnd = hash(text + idx), spread = 0.6 + ((this.settings.scatter ?? 45) / 100) * 0.8;

      // age what is already there: the line before stays dim, older ones leave
      for (const nd of st.nodes) nd.age++;
      for (const ln of st.lines) ln.age++;
      st.nodes = st.nodes.filter((nd) => { if (nd.age > 2) { nd.el.classList.add('gone'); setTimeout(() => nd.el.remove(), 900); return false; } nd.el.classList.toggle('old', nd.age > 0); nd.el.classList.remove('now'); return true; });
      st.lines = st.lines.filter((ln) => { if (ln.age > 2) { ln.el.classList.add('gone'); setTimeout(() => ln.el.remove(), 900); return false; } ln.el.classList.toggle('old', ln.age > 0); return true; });

      // place the new words by a wandering walk; each word's real size is measured so
      // labels never overlap one another, whatever the size of the view
      const words = text.split(/\s+/).filter(Boolean);
      const prev = st.nodes.filter((n) => n.age === 1).at(-1);
      const boxes = st.nodes.map((n) => n.box);
      const unit = Math.min(W, H), stepMax = Math.max(50, Math.min(220, Math.max(W, H) * 0.16)) * spread;
      let cur = prev ? [prev.x / 100 * W, prev.y / 100 * H] : [W * (0.2 + rnd() * 0.2), H * (0.3 + rnd() * 0.4)];
      let heading = rnd() * Math.PI * 2;
      const fresh = [];
      const hit = (r, q) => !(r[2] + 8 < q[0] || q[2] + 8 < r[0] || r[3] + 4 < q[1] || q[3] + 4 < r[1]);
      for (const w of words) {
        const node = { age: 0, el: el('div', 'cs', web) };
        el('i', '', node.el);
        const lab = el('span', '', node.el); lab.textContent = w;
        const lw = lab.offsetWidth * 1.75 + 16, lh = lab.offsetHeight * 1.5 || 20; // room for the bigger "now" size
        let best = null, bestScore = -Infinity;
        const all = boxes.concat(fresh.map((f) => f.box));
        const tryAt = (x, y, ang) => {
          const left = x + lw > W - 10;
          const r = left ? [x - lw, y - lh / 2, x + 6, y + lh / 2] : [x - 6, y - lh / 2, x + lw, y + lh / 2];
          if (r[0] < 6 || r[2] > W - 6 || r[1] < H * 0.06 || r[3] > H * 0.94) return;
          const clash = all.filter((q) => hit(r, q)).length;
          const gap = all.reduce((m, q) => Math.min(m, Math.hypot((q[0] + q[2]) / 2 - x, (q[1] + q[3]) / 2 - y)), unit);
          const centre = Math.hypot((x - W * 0.5) / W, (y - H * 0.5) / H);
          const score = -clash * 1000 + Math.min(gap, unit * 0.3) / unit * 40 - centre * 10 + rnd() * 4;
          if (score > bestScore) { bestScore = score; best = { x, y, ang, r, left }; }
        };
        for (let k = 0; k < 28; k++) {
          const ang = heading + (rnd() - 0.5) * (k < 14 ? 1.8 : 4.5), len = stepMax * (0.55 + rnd() * 0.45);
          tryAt(cur[0] + Math.cos(ang) * len, cur[1] + Math.sin(ang) * Math.min(len, H * 0.3), ang);
        }
        // nowhere clear along the walk: look anywhere on screen
        if (bestScore <= -1000 || !best) for (let k = 0; k < 60; k++) {
          const x = W * (0.06 + rnd() * 0.84), y = H * (0.1 + rnd() * 0.8);
          tryAt(x, y, Math.atan2(y - cur[1], x - cur[0]));
        }
        if (!best) { const x = W * (0.15 + rnd() * 0.55), y = H * (0.2 + rnd() * 0.6); best = { x, y, ang: heading, r: [x - 6, y - lh / 2, x + lw, y + lh / 2], left: false }; }
        heading = best.ang; cur = [best.x, best.y];
        node.x = best.x / W * 100; node.y = best.y / H * 100; node.box = best.r;
        node.el.style.left = node.x + '%'; node.el.style.top = node.y + '%';
        node.el.style.setProperty('--tw', (rnd() * 3).toFixed(2) + 's');
        if (best.left) node.el.classList.add('left');
        fresh.push(node);
      }
      // links: from the last star of the previous line, then star to star
      this._links = [];
      const chain = prev ? [prev, ...fresh] : fresh;
      for (let i = 1; i < chain.length; i++) {
        const a = chain[i - 1], b = chain[i];
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        ln.setAttribute('x1', a.x + '%'); ln.setAttribute('y1', a.y + '%'); ln.setAttribute('x2', b.x + '%'); ln.setAttribute('y2', b.y + '%');
        ln.style.setProperty('--L', (Math.hypot((b.x - a.x) / 100 * W, (b.y - a.y) / 100 * H) + 2).toFixed(1) + 'px');
        st.svg.appendChild(ln);
        st.lines.push({ el: ln, age: 0 });
        this._links.push(ln);
      }
      this._linkOffset = prev ? 0 : 1; // with a previous line, link i leads to word i
      st.nodes.push(...fresh);
      this._words = fresh.map((n) => n.el);
    }

    _renderTerminal(lines, idx) {
      let term = this.stage.querySelector('.lv-term');
      if (!term) { this.stage.innerHTML = ''; term = el('div', 'lv-term', this.stage); }
      term.innerHTML = '';
      const from = Math.max(0, idx - (this.compact ? 2 : 7));
      for (let k = from; k < idx; k++) { const p = el('p', 'done', term); p.textContent = `> ${lines[k].text || '♪'}`; }
      const p = el('p', 'typing', term);
      p.dataset.full = idx < 0 ? '> ♪' : `> ${lines[idx].text || '♪'}`;
      p.textContent = '';
      el('i', 'cursor', term);
      this._typing = p;
    }

    _progress(lines, idx, t) {
      const cur = lines[idx], nxt = lines[idx + 1];
      const span = Math.min(8, Math.max(1.2, (nxt ? nxt.t : cur.t + 4) - cur.t));
      const f = Math.max(0, Math.min(1, (t - cur.t) / span));
      const st = this.settings.style;
      if ((st === 'bigwords' || st === 'stars' || st === 'constellation') && this._words) {
        const n = this._words.length;
        this._words.forEach((w, i) => w.classList.toggle('lit', f * n * 1.15 >= i));
        if (st === 'constellation' && this._links) {
          this._links.forEach((l, i) => l.classList.toggle('lit', f * n * 1.15 >= i + this._linkOffset));
          let last = -1; this._words.forEach((w, i) => { if (w.classList.contains('lit')) last = i; });
          this._words.forEach((w, i) => w.classList.toggle('now', i === last));
        }
      } else if (st === 'terminal' && this._typing) {
        const full = this._typing.dataset.full;
        const k = Math.min(full.length, Math.ceil(Math.min(1, f * 2.2) * full.length));
        if (this._typing.textContent.length !== k) this._typing.textContent = full.slice(0, k);
      }
    }
  }

  // Keep the album's colour but make sure it stands out: bright on dark backgrounds, deep on white.
  function readable(hex, onWhite) {
    const n = parseInt(hex.slice(1, 7), 16); let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    const lum = () => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (onWhite) { while (lum() > 0.45) { r *= 0.85; g *= 0.85; b *= 0.85; } }
    else {
      const mx = Math.max(r, g, b) || 1; const k = 255 / mx; r *= k; g *= k; b *= k;   // full brightness, same hue
      while (lum() < 0.6) { r += (255 - r) * 0.18; g += (255 - g) * 0.18; b += (255 - b) * 0.18; }
    }
    return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  window.LyricsView = LyricsView;
  window.LYRIC_COLORS = PALETTE;
})();
