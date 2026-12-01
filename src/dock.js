// Ilha do topo: escondida → abinha (mouse no alto da tela) → painel (clique ou puxão para baixo)
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const island = $('island'), panel = $('panel');

$('bMore').innerHTML = ic('expand', 16);
$('bPrev').innerHTML = ic('prev', 22);
$('bNext').innerHTML = ic('next', 22);
$('bOutputs').innerHTML = ic('airplay', 18);
$('bMixer').innerHTML = ic('queue', 18);
$('vLow').innerHTML = ic('volLow', 14);
$('vHigh').innerHTML = ic('volHigh', 16);

let state = { devices: [], apps: [], hidden: [] };
let media = null, mediaAt = 0, art = { key: null, data: '' };
let mode = 'hidden', drawer = null; // drawer: null | 'mixer' | 'outputs'
const holds = new Map(); // chave -> até quando o valor da tela vale mais que o do Windows

// ---------- Abrir e fechar ----------

function setMode(m) {
  if (m === mode) return;
  mode = m;
  document.body.classList.toggle('peek', m === 'peek');
  document.body.classList.toggle('open', m === 'open');
  if (m === 'open') { render(); fit(); }
  if (m !== 'open') { drawer = null; renderDrawer(); }
  som.dockActive(m !== 'hidden');
}
function fit() { island.style.setProperty('--h', `${panel.offsetHeight}px`); }
new ResizeObserver(() => { if (mode === 'open') fit(); }).observe(panel);

let capturing = false, leaveTimer = null, dragging = false;
function capture(on) { if (on !== capturing) { capturing = on; som.dockMouse(on); } }

// O processo principal manda a posição do mouse; aqui decidimos se ele está "dentro" da ilha
som.onDockCursor(({ x, y }) => {
  const r = island.getBoundingClientRect();
  const pad = mode === 'open' ? 8 : 6;
  const inside = x >= r.left - 10 - pad && x <= r.right + 10 + pad && y >= -4 && y <= r.bottom + pad;
  capture(inside || dragging);
  // __pin: os testes seguram a ilha aberta
  if (inside || dragging || window.__pin) { clearTimeout(leaveTimer); leaveTimer = null; return; }
  if (!leaveTimer) {
    leaveTimer = setTimeout(() => {
      leaveTimer = null;
      setMode(mode === 'open' ? 'peek' : 'hidden');
    }, mode === 'open' ? 650 : 300);
  }
});
som.onDockPeek(() => { if (mode === 'hidden') setMode('peek'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMode('peek'); });

// Clique na abinha, ou puxar ela para baixo
$('tooth').addEventListener('pointerdown', (e) => {
  const y0 = e.clientY;
  const tooth = e.currentTarget;
  tooth.setPointerCapture(e.pointerId);
  document.body.classList.add('pulling');
  const move = (ev) => { if (ev.clientY - y0 > 10) done(); };
  const done = () => {
    tooth.removeEventListener('pointermove', move);
    tooth.removeEventListener('pointerup', done);
    document.body.classList.remove('pulling');
    setMode('open');
  };
  tooth.addEventListener('pointermove', move);
  tooth.addEventListener('pointerup', done);
});

// ---------- Barras finas (tempo e volume) ----------

function setHs(el, v) {
  v = Math.min(1, Math.max(0, v));
  el.querySelector('.hs-fill').style.width = `${v * 100}%`;
  el.querySelector('.hs-knob').style.left = `${v * 100}%`;
}
function wireHs(el, onChange, onDone) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    el.classList.add('drag');
    dragging = true;
    const val = (ev) => { const r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); };
    onChange(val(e));
    const move = (ev) => onChange(val(ev));
    const up = (ev) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.classList.remove('drag');
      dragging = false;
      onDone?.(val(ev));
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); onChange(null, e.deltaY < 0 ? 0.02 : -0.02); }, { passive: false });
}

// envia no máximo a cada 30 ms enquanto arrasta
const throttles = new Map();
function sendLater(kind, id, value) {
  const k = kind + id;
  const t = throttles.get(k);
  if (t) { t.value = value; return; }
  const entry = { value };
  throttles.set(k, entry);
  setTimeout(() => { throttles.delete(k); som.set(kind, id, entry.value); }, 30);
}
const held = (key) => (holds.get(key) || 0) > Date.now();

// ---------- Volume geral ----------

const def = () => state.devices.find((d) => d.default);
function setMaster(v, delta) {
  const d = def();
  if (!d) return;
  d.vol = Math.min(1, Math.max(0, v ?? d.vol + delta));
  holds.set('master', Date.now() + 1200);
  if (d.mute && d.vol > 0) { d.mute = false; som.set('devmute', d.id, false); }
  sendLater('devvol', d.id, d.vol.toFixed(3));
  renderVolume();
}
wireHs($('vol'), setMaster);
$('bMute').onclick = () => {
  const d = def();
  if (!d) return;
  d.mute = !d.mute;
  holds.set('master', Date.now() + 1200);
  som.set('devmute', d.id, d.mute);
  renderVolume();
};

function renderVolume() {
  const d = def();
  setHs($('vol'), d ? (d.mute ? 0 : d.vol) : 0);
  $('bMute').innerHTML = ic(d?.mute || d?.vol === 0 ? 'mute' : 'volHigh', 18);
  $('bMute').classList.toggle('red', !!d?.mute);
  $('bMute').title = d?.mute ? 'Ativar som' : 'Silenciar';
}

// ---------- Música tocando ----------

const fmt = (s) => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
const pos = () => (media?.playing ? media.pos + (Date.now() - mediaAt) / 1000 : media?.pos || 0);
let seeking = null;
wireHs($('seek'), (v, delta) => {
  if (!media?.dur) return;
  seeking = v ?? Math.min(1, Math.max(0, pos() / media.dur + delta));
  setHs($('seek'), seeking);
  $('tPos').textContent = fmt(seeking * media.dur);
}, () => {
  if (seeking !== null && media?.dur) {
    som.seek((seeking * media.dur).toFixed(1));
    media.pos = seeking * media.dur;
    mediaAt = Date.now();
  }
  seeking = null;
});

$('bPlay').onclick = () => { som.media('play'); if (media) { media.pos = pos(); mediaAt = Date.now(); media.playing = !media.playing; renderMedia(); } };
$('bPrev').onclick = () => som.media('prev');
$('bNext').onclick = () => som.media('next');
$('bMore').onclick = () => { som.openMain(); setMode('hidden'); };
$('badge').onclick = () => toggleDrawer('outputs');
$('bOutputs').onclick = () => toggleDrawer('outputs');
$('bMixer').onclick = () => toggleDrawer('mixer');

// Nome amigável do app de onde vem a música
function sourceName(app) {
  const a = (app || '').toLowerCase();
  if (a.includes('spotify')) return 'Spotify';
  if (a.includes('chrome')) return 'Google Chrome';
  if (a.includes('msedge') || a.includes('edge')) return 'Microsoft Edge';
  if (a.includes('firefox')) return 'Firefox';
  if (a.includes('applemusic') || a.includes('apple')) return 'Apple Music';
  return (app || '').replace(/\.exe$/i, '').split('!').pop();
}

function renderMedia() {
  const d = def();
  const has = media && !media.none && (media.title || media.artist);
  $('title').textContent = has ? media.title : (d ? d.desc || d.name : 'Sem saída de áudio');
  $('artist').textContent = has ? [media.artist, media.album].filter(Boolean).join(' — ') || sourceName(media.app) : 'Nada tocando agora';
  const artData = has && art.key === `${media.app}|${media.title}|${media.artist}` ? art.data : '';
  $('art').innerHTML = artData ? `<img src="${artData}" alt="">` : (has ? ic('wave', 30) : d ? deviceIcon(d, 30) : ic('wave', 30));
  $('badge').innerHTML = d ? `${deviceIcon(d, 12)}<span>${esc(d.desc || d.name)}</span>` : '';
  $('bPlay').innerHTML = ic(has && media.playing ? 'pause' : 'play', 26);
  for (const b of ['bPlay', 'bPrev', 'bNext']) $(b).disabled = !has;
  if (has && !media.canPrev) $('bPrev').disabled = true;
  if (has && !media.canNext) $('bNext').disabled = true;
  $('timeline').hidden = !(has && media.dur > 0);
  $('seek').classList.toggle('off', !(has && media.canSeek));
}

(function tickTime() {
  if (mode === 'open' && media?.dur > 0 && seeking === null) {
    const p = Math.min(pos(), media.dur);
    setHs($('seek'), p / media.dur);
    $('tPos').textContent = fmt(p);
    $('tLeft').textContent = `-${fmt(media.dur - p)}`;
  }
  setTimeout(tickTime, 250);
})();

// ---------- Gaveta: apps e saídas ----------

function toggleDrawer(name) {
  drawer = drawer === name ? null : name;
  renderDrawer();
}

function renderDrawer() {
  $('bOutputs').classList.toggle('on', drawer === 'outputs');
  $('bMixer').classList.toggle('on', drawer === 'mixer');
  const box = $('drawer');
  if (!drawer) { box.innerHTML = ''; return; }
  if (drawer === 'outputs') {
    box.innerHTML = '<div class="dh">Tocar em</div>' + state.devices.map((d) => `
      <button class="row pick" data-id="${esc(d.id)}" style="width:100%;text-align:left">
        <span class="ai">${deviceIcon(d, 18)}</span><span class="nm">${esc(d.desc || d.name)}</span>
        <span class="ck">${d.default ? ic('check', 16) : ''}</span>
      </button>`).join('');
    for (const b of box.querySelectorAll('.row')) b.onclick = () => {
      som.set('default', b.dataset.id);
      state.devices = state.devices.map((d) => ({ ...d, default: d.id === b.dataset.id }));
      renderDrawer(); renderMedia(); renderVolume();
    };
    return;
  }
  const hidden = new Set(state.hidden || []);
  const apps = state.apps.filter((a) => !hidden.has(a.key)).sort((a, b) => (b.active - a.active) || (a.system - b.system) || a.name.localeCompare(b.name, 'pt-BR'));
  box.innerHTML = '<div class="dh">Volume de cada app</div>' + (apps.length ? apps.map((a) => `
    <div class="row${a.active ? '' : ' idle'}${a.mute ? ' muted' : ''}" data-key="${esc(a.key)}">
      <button class="ai btn" title="${a.mute ? 'Ativar som' : 'Silenciar'}">${a.system ? ic('bell', 17) : a.icon ? `<img src="${a.icon}" alt="">` : ic('app', 17)}</button>
      <span class="nm">${esc(a.name)}</span>
      <div class="hs"><div class="hs-fill"></div><div class="hs-knob"></div></div>
      <span class="pc"></span>
    </div>`).join('') : '<div class="dh" style="padding:10px 6px">Nenhum app usando o som agora</div>');
  for (const row of box.querySelectorAll('.row[data-key]')) {
    const a = apps.find((x) => x.key === row.dataset.key);
    paintRow(row, a);
    wireHs(row.querySelector('.hs'), (v, delta) => {
      a.vol = Math.min(1, Math.max(0, v ?? a.vol + delta));
      holds.set('app:' + a.key, Date.now() + 1200);
      if (a.mute && a.vol > 0) { a.mute = false; som.set('appmute', a.key, false); }
      sendLater('appvol', a.key, a.vol.toFixed(3));
      paintRow(row, a);
    });
    row.querySelector('.ai').onclick = () => {
      a.mute = !a.mute;
      holds.set('app:' + a.key, Date.now() + 1200);
      som.set('appmute', a.key, a.mute);
      paintRow(row, a);
    };
  }
}
function paintRow(row, a) {
  setHs(row.querySelector('.hs'), a.mute ? 0 : a.vol);
  row.querySelector('.pc').textContent = a.mute ? 'mudo' : `${Math.round(a.vol * 100)}%`;
  row.classList.toggle('muted', a.mute);
}

// ---------- Dados do Windows ----------

function render() { renderMedia(); renderVolume(); }

som.getState().then((s) => { state = s; render(); });
som.getMedia().then((m) => { if (m.media) { media = m.media; mediaAt = Date.now(); } if (m.art) art = m.art; render(); });
som.onState((s) => {
  // enquanto você mexe, mantém o que está na tela
  const oldDef = def();
  if (held('master') && oldDef) { const d = s.devices.find((x) => x.id === oldDef.id); if (d) { d.vol = oldDef.vol; d.mute = oldDef.mute; } }
  for (const a of s.apps) {
    const old = state.apps.find((x) => x.key === a.key);
    if (old && held('app:' + a.key)) { a.vol = old.vol; a.mute = old.mute; }
  }
  const sameApps = s.apps.map((a) => a.key + a.active).join() === state.apps.map((a) => a.key + a.active).join();
  state = s;
  if (mode !== 'open') return;
  render();
  if (drawer === 'outputs' || !sameApps) renderDrawer();
  else if (drawer === 'mixer') {
    for (const row of $('drawer').querySelectorAll('.row[data-key]')) {
      const a = state.apps.find((x) => x.key === row.dataset.key);
      if (a && !held('app:' + a.key) && !row.querySelector('.hs.drag')) paintRow(row, a);
    }
  }
});
som.onMedia((m) => { media = m; mediaAt = Date.now(); if (mode === 'open') renderMedia(); });
som.onArt((a) => { art = a; if (mode === 'open') renderMedia(); });

// Barrinhas da abinha dançando com o volume do som que sai agora
let peak = 0, shown = 0;
som.onLevels((lv) => { const d = def(); peak = d ? lv.d[d.id] || 0 : 0; });
const bars = [...document.querySelectorAll('.bars i')];
(function dance() {
  if (mode === 'peek') {
    const lvl = peak <= 0.002 ? 0 : Math.max(0, 1 + (20 * Math.log10(peak)) / 48);
    shown = lvl > shown ? lvl : shown * 0.88;
    const t = Date.now() / 140;
    bars.forEach((b, i) => {
      const wobble = 0.65 + 0.35 * Math.sin(t + i * 1.9);
      b.style.transform = `scaleY(${(0.25 + 0.75 * shown * wobble).toFixed(3)})`;
    });
  }
  requestAnimationFrame(dance);
})();
