// Album on the Desktop
(async function () {
  N.platformClass();
  const st = await needle.getState();
  let S = st.settings, media = st.media, lyr = st.lyrics;
  const $ = (id) => document.getElementById(id);
  const obj = $('obj');
  $('prev').innerHTML = ICONS.prev; $('next').innerHTML = ICONS.next;
  $('prev').onclick = () => needle.media('prev'); $('next').onclick = () => needle.media('next'); $('play').onclick = () => needle.media('toggle');

  let style = null, bars = null, lv = null;
  function build() {
    style = S.desktop.style; bars = null; lv = null;
    obj.className = 'obj'; obj.innerHTML = '';
    if (style === 'turntable') { obj.classList.add('tt'); obj.innerHTML = '<div class="plinth"></div><div class="disc"></div><div class="pivot"></div><div class="arm"></div>'; }
    if (style === 'sleeve') { obj.classList.add('sl'); obj.innerHTML = '<div class="disc"></div><div class="cover"></div>'; }
    if (style === 'aura') { obj.classList.add('au'); obj.innerHTML = '<div class="halo"></div><div class="cover"></div>'; }
    if (style === 'live') { obj.classList.add('lvw'); obj.innerHTML = '<div class="cover"><div class="eq"></div></div>'; bars = N.bars(obj.querySelector('.eq'), 14); }
    if (style === 'lyrics') { obj.classList.add('ly'); obj.style.width = '300px'; obj.style.height = '260px'; obj.innerHTML = '<div class="lvh"></div>'; lv = new LyricsView(obj.firstChild, { compact: true }); obj.firstChild.style.position = 'absolute'; obj.firstChild.style.inset = 0; lv.setSettings({ ...S.lyrics, style: 'lines' }); lv.setMedia(media); lv.setLyrics(lyr); }
    else { obj.style.width = ''; obj.style.height = ''; }
    fill();
  }
  async function fill() {
    const art = media.art ? `url("${media.art}")` : 'none';
    obj.style.setProperty('--art', art);
    obj.querySelectorAll('.cover').forEach((c) => { c.style.backgroundImage = art; });
    const col = await N.colors(media.art);
    obj.style.setProperty('--c1', col.vibrant);
    document.body.classList.toggle('playing', !!media.playing);
    $('t').textContent = media.title || 'Nothing Playing';
    $('a').textContent = media.artist || '';
    $('play').innerHTML = ICONS[media.playing ? 'pause' : 'play'];
    bars?.setPlaying(media.playing);
    lv?.setMedia(media);
  }
  needle.onBeat((l) => { obj.style.setProperty('--b', (1 + l.level * 0.12).toFixed(3)); bars?.setLevels(l); });
  needle.onSettings((s) => { S = s; if (s.desktop.style !== style) build(); lv?.setSettings({ ...S.lyrics, style: 'lines' }); });
  needle.onMedia((m) => { media = m; fill(); });
  needle.onLyrics((l) => { lyr = l; lv?.setLyrics(l); });
  build();
})();
