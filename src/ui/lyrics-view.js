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
      r.style.setProperty('--lv-accent', c?.vibrant || '#a855f7');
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
      if (!lines) return this._empty();
      const cur = lines[Math.max(0, idx)];
      const text = idx < 0 ? '♪' : (cur.text || '♪');
      if (st === 'lines' || st === 'lens') return this._renderList(lines, idx, st === 'lens');
      if (st === 'terminal') return this._renderTerminal(lines, idx);
      if (st === 'bigwords') return this._renderBig(text, idx);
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
      if ((st === 'bigwords' || st === 'stars') && this._words) {
        const n = this._words.length;
        this._words.forEach((w, i) => w.classList.toggle('lit', f * n * 1.15 >= i));
      } else if (st === 'terminal' && this._typing) {
        const full = this._typing.dataset.full;
        const k = Math.min(full.length, Math.ceil(Math.min(1, f * 2.2) * full.length));
        if (this._typing.textContent.length !== k) this._typing.textContent = full.slice(0, k);
      }
    }
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  window.LyricsView = LyricsView;
  window.LYRIC_COLORS = PALETTE;
})();
