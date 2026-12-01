// Mesa de som com a cara do Apple Music: player na barra de cima, saídas como capas e apps como lista de músicas
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

$('bPrev').innerHTML = ic('prev', 18);
$('bNext').innerHTML = ic('next', 18);
$('bOutputs').innerHTML = ic('airplay', 17);
$('btnMore').innerHTML = ic('more', 18);
$('keysClose').innerHTML = ic('close', 14);

let state = { devices: [], apps: [], skip: [], hidden: [] };
let media = null, mediaAt = 0, art = { key: null, data: '' };
const holds = new Map(); // chave -> até quando o valor da tela vale mais que o do Windows
const held = (key) => (holds.get(key) || 0) > Date.now();
const def = () => state.devices.find((d) => d.default);

// ---------- Barras finas ----------

function setHs(el, v) {
  v = Math.min(1, Math.max(0, v));
  el.querySelector('.hs-fill').style.width = `${v * 100}%`;
  el.querySelector('.hs-knob').style.left = `${v * 100}%`;
}
function wireHs(el, onChange) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    el.classList.add('drag');
    const val = (ev) => { const r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); };
    onChange(val(e));
    const move = (ev) => onChange(val(ev));
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.classList.remove('drag'); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); onChange(null, e.deltaY < 0 ? 0.02 : -0.02); }, { passive: false });
  el.addEventListener('dblclick', () => onChange(1));
}

// manda no máximo a cada 30 ms enquanto arrasta
const throttles = new Map();
function sendLater(kind, id, value) {
  const k = kind + id;
  const t = throttles.get(k);
  if (t) { t.value = value; return; }
  const entry = { value };
  throttles.set(k, entry);
  setTimeout(() => { throttles.delete(k); som.set(kind, id, entry.value); }, 30);
}

// ---------- Volume geral (barra de cima) ----------

wireHs($('masterVol'), (v, delta) => {
  const d = def();
  if (!d) return;
  d.vol = Math.min(1, Math.max(0, v ?? d.vol + delta));
  holds.set('master', Date.now() + 1200);
  if (d.mute && d.vol > 0) { d.mute = false; som.set('devmute', d.id, false); }
  sendLater('devvol', d.id, d.vol.toFixed(3));
  renderMaster();
});
$('bMute').onclick = () => {
  const d = def();
  if (!d) return;
  d.mute = !d.mute;
  holds.set('master', Date.now() + 1200);
  som.set('devmute', d.id, d.mute);
  renderMaster();
};
function renderMaster() {
  const d = def();
  setHs($('masterVol'), d ? (d.mute ? 0 : d.vol) : 0);
  $('bMute').innerHTML = ic(d?.mute || d?.vol === 0 ? 'mute' : 'volHigh', 17);
  $('bMute').classList.toggle('red', !!d?.mute);
  $('bMute').title = d?.mute ? 'Ativar som' : 'Silenciar';
}

$('bOutputs').onclick = () => {
  const r = $('bOutputs').getBoundingClientRect();
  openMenu(r.right - 260, r.bottom + 8, [
    { title: 'Tocar em' },
    ...state.devices.map((d) => ({ label: d.desc || d.name, checked: d.default, click: () => som.set('default', d.id) })),
  ]);
};

// ---------- Música tocando (visor e destaque) ----------

const pos = () => (media?.playing ? media.pos + (Date.now() - mediaAt) / 1000 : media?.pos || 0);
const hasMedia = () => media && !media.none && (media.title || media.artist);
const artFor = () => (hasMedia() && art.key === `${media.app}|${media.title}|${media.artist}` ? art.data : '');

function sourceName(app) {
  const a = (app || '').toLowerCase();
  if (a.includes('spotify')) return 'Spotify';
  if (a.includes('chrome')) return 'Google Chrome';
  if (a.includes('msedge') || a.includes('edge')) return 'Microsoft Edge';
  if (a.includes('firefox')) return 'Firefox';
  if (a.includes('apple')) return 'Apple Music';
  return (app || '').replace(/\.exe$/i, '').split('!').pop();
}

$('bPlay').onclick = () => {
  som.media('play');
  if (media) { media.pos = pos(); mediaAt = Date.now(); media.playing = !media.playing; renderMedia(); }
};
$('bPrev').onclick = () => som.media('prev');
$('bNext').onclick = () => som.media('next');
$('lcdBar').onclick = (e) => {
  if (!hasMedia() || !media.canSeek || !media.dur) return;
  const r = e.currentTarget.getBoundingClientRect();
  const sec = ((e.clientX - r.left) / r.width) * media.dur;
  som.seek(sec.toFixed(1));
  media.pos = sec;
  mediaAt = Date.now();
};

function renderMedia() {
  const d = def();
  const has = hasMedia();
  const a = artFor();
  const devName = d ? d.desc || d.name : 'Sem saída de áudio';
  const artist = has ? [media.artist, media.album].filter(Boolean).join(' — ') || sourceName(media.app) : '';

  // visor da barra de cima
  $('lcdTitle').textContent = has ? media.title : devName;
  $('lcdSub').textContent = has ? artist : 'Nada tocando agora';
  $('lcdArt').innerHTML = a ? `<img src="${a}" alt="">` : has ? ic('music', 20) : d ? deviceIcon(d, 20) : ic('wave', 20);
  $('lcdBar').style.visibility = has && media.dur > 0 ? 'visible' : 'hidden';
  $('bPlay').innerHTML = ic(has && media.playing ? 'pause' : 'play', 22);
  $('bPlay').disabled = !has;
  $('bPrev').disabled = !(has && media.canPrev);
  $('bNext').disabled = !(has && media.canNext);

  // destaque grande
  const hero = $('hero');
  hero.classList.toggle('plain', !a);
  $('heroBg').style.backgroundImage = a ? `url("${a}")` : 'none';
  $('heroArt').innerHTML = a ? `<img src="${a}" alt="">` : has ? ic('music', 56) : d ? deviceIcon(d, 56) : ic('wave', 56);
  $('heroEyebrow').textContent = has ? (media.playing ? 'Tocando agora' : 'Pausado') : 'Saída atual';
  $('heroTitle').textContent = has ? media.title : devName;
  $('heroArtist').textContent = has ? artist : 'Nada tocando agora';
  $('heroSrc').innerHTML = has
    ? `no ${esc(sourceName(media.app))} · saindo em ${esc(devName)}`
    : `${state.apps.filter((x) => x.active).length} apps usando o som`;
}

(function tickTime() {
  if (hasMedia() && media.dur > 0) $('lcdBar').firstElementChild.style.width = `${Math.min(100, (pos() / media.dur) * 100)}%`;
  setTimeout(tickTime, 500);
})();

// ---------- Saídas (capas) ----------

function renderOutputs() {
  const skip = new Set(state.skip);
  const box = $('outputs');
  box.innerHTML = state.devices.map((d) => `
    <button class="card${d.default ? ' on' : ''}" data-id="${esc(d.id)}" title="${esc(d.name)}">
      <div class="tile">
        ${deviceIcon(d, 52)}
        ${d.default ? '<span class="eq"><i></i><i></i><i></i><i></i></span>' : `<span class="go">${ic('play', 16)}</span>`}
      </div>
      <div class="card-name">${esc(d.desc || d.name)}</div>
      <div class="card-sub">${d.default ? `Tocando aqui · ${d.mute ? 'mudo' : Math.round(d.vol * 100) + '%'}` : skip.has(d.id) ? 'Fora do atalho' : esc(kindOf(d))}</div>
    </button>`).join('');
  for (const b of box.querySelectorAll('.card')) b.onclick = () => { if (!b.classList.contains('on')) som.set('default', b.dataset.id); };
}

function kindOf(d) {
  const n = (d.desc || '').toLowerCase();
  if (/fone|head|airpod|buds/.test(n) || d.form === 3 || d.form === 5) return /caix/.test(n) ? 'Caixa de som' : 'Fone de ouvido';
  if (d.form === 8 || d.form === 9) return 'Monitor';
  if (/caix|speak|alto-f/.test(n)) return 'Caixa de som';
  return d.form === 1 ? 'Alto-falantes' : 'Saída de áudio';
}

// ---------- Apps (lista) ----------

const rows = new Map(); // chave do app -> { el, app }

function renderApps() {
  const hidden = new Set(state.hidden);
  const apps = state.apps
    .filter((a) => !hidden.has(a.key))
    .sort((a, b) => (b.active - a.active) || (a.system - b.system) || a.name.localeCompare(b.name, 'pt-BR'));
  const box = $('apps');
  $('appCount').textContent = apps.length ? `${apps.length} ${apps.length === 1 ? 'app' : 'apps'}` : '';
  const keep = new Set();
  for (const a of apps) {
    keep.add(a.key);
    let r = rows.get(a.key);
    if (!r) {
      const el = document.createElement('div');
      el.className = 'track';
      el.innerHTML = `
        <div class="t-ic${a.system || !a.icon ? ' glyph' : ''}">${a.system ? ic('bell', 18) : a.icon ? `<img src="${a.icon}" alt="">` : ic('app', 18)}</div>
        <div class="t-text"><div class="t-name">${esc(a.name)}</div><div class="t-sub"></div></div>
        <button class="route" title="Escolher por onde o som deste app sai"></button>
        <div class="hs"><div class="lvl"></div><div class="hs-fill"></div><div class="hs-knob"></div></div>
        <span class="t-pct"></span>
        <button class="tb sm mute"></button>`;
      r = { el, app: a };
      rows.set(a.key, r);
      wireRow(r);
    }
    if (!held('app:' + a.key)) r.app = a;
    else r.app = { ...a, vol: r.app.vol, mute: r.app.mute, route: r.app.route };
    box.appendChild(r.el); // mantém a ordem
    paintRow(r);
  }
  for (const [k, r] of rows) if (!keep.has(k)) { r.el.remove(); rows.delete(k); }
  let empty = box.querySelector('.empty');
  if (!apps.length && !empty) box.insertAdjacentHTML('beforeend', '<div class="empty">Nenhum app usando o som agora</div>');
  if (apps.length && empty) empty.remove();
}

function paintRow(r) {
  const a = r.app, el = r.el;
  el.classList.toggle('idle', !a.active);
  el.classList.toggle('muted', !!a.mute);
  el.querySelector('.t-sub').className = `t-sub${a.active ? ' live' : ''}`;
  el.querySelector('.t-sub').innerHTML = a.active ? '<span class="mini-eq"><i></i><i></i><i></i></span>Tocando' : 'Em silêncio';
  if (!el.querySelector('.hs').classList.contains('drag')) setHs(el.querySelector('.hs'), a.mute ? 0 : a.vol);
  el.querySelector('.t-pct').textContent = a.mute ? 'mudo' : `${Math.round(a.vol * 100)}%`;
  el.querySelector('.mute').innerHTML = ic(a.mute || a.vol === 0 ? 'mute' : 'speaker', 16);
  el.querySelector('.mute').title = a.mute ? 'Ativar som' : 'Silenciar';
  const route = el.querySelector('.route');
  const routable = state.routing && !a.system;
  route.hidden = !routable;
  if (routable) {
    const d = state.devices.find((x) => x.id === a.route);
    route.classList.toggle('custom', !!a.route);
    route.innerHTML = `${ic('airplay', 13)}<span>${esc(!a.route ? 'Padrão' : d ? d.desc || d.name : 'Outra saída')}</span>`;
  }
}

function wireRow(r) {
  const el = r.el;
  wireHs(el.querySelector('.hs'), (v, delta) => {
    const a = r.app;
    a.vol = Math.min(1, Math.max(0, v ?? a.vol + delta));
    holds.set('app:' + a.key, Date.now() + 1200);
    if (a.mute && a.vol > 0) { a.mute = false; som.set('appmute', a.key, false); }
    sendLater('appvol', a.key, a.vol.toFixed(3));
    paintRow(r);
  });
  el.querySelector('.mute').onclick = () => {
    const a = r.app;
    a.mute = !a.mute;
    holds.set('app:' + a.key, Date.now() + 1200);
    som.set('appmute', a.key, a.mute);
    paintRow(r);
  };
  el.querySelector('.route').onclick = (e) => {
    const a = r.app;
    const b = e.currentTarget.getBoundingClientRect();
    const d = def();
    const pick = (id) => { a.route = id; holds.set('app:' + a.key, Date.now() + 2500); paintRow(r); som.set('route', a.key, id); };
    openMenu(b.left, b.bottom + 6, [
      { title: `Tocar ${a.name} em` },
      { label: `Padrão${d ? ` (${d.desc || d.name})` : ''}`, checked: !a.route, click: () => pick('') },
      { sep: true },
      ...state.devices.map((x) => ({ label: x.desc || x.name, checked: a.route === x.id, click: () => pick(x.id) })),
    ]);
  };
  el.addEventListener('contextmenu', (e) => {
    if (r.app.system) return;
    e.preventDefault();
    openMenu(e.clientX, e.clientY, [
      { label: `Esconder ${r.app.name} da lista`, click: () => som.setList('hidden', [...state.hidden, r.app.key]) },
    ]);
  });
}

// ---------- Dados do Windows ----------

function render(s) {
  const old = def();
  if (old && held('master')) { const d = s.devices.find((x) => x.id === old.id); if (d) { d.vol = old.vol; d.mute = old.mute; } }
  state = s;
  renderMaster();
  renderOutputs();
  renderApps();
  renderMedia();
}
som.getState().then(render);
som.onState(render);
som.getMedia().then((m) => { if (m.media) { media = m.media; mediaAt = Date.now(); } if (m.art) art = m.art; renderMedia(); });
som.onMedia((m) => {
  const changed = !media || media.title !== m.title || media.playing !== m.playing || media.none !== m.none;
  media = m;
  mediaAt = Date.now();
  if (changed) renderMedia();
});
som.onArt((a) => { art = a; renderMedia(); });

// ---------- Medidores ----------

const peaks = new Map(), shown = new Map();
som.onLevels((lv) => {
  const d = def();
  peaks.set('master', d ? lv.d[d.id] || 0 : 0);
  for (const [k, p] of Object.entries(lv.a)) peaks.set(k, p);
});
// Escala em decibéis (-54 dB a 0 dB), caindo devagar como um VU de verdade
const toMeter = (p) => (p <= 0.002 ? 0 : Math.max(0, 1 + (20 * Math.log10(p)) / 54));
const fall = (key) => {
  const target = toMeter(peaks.get(key) || 0);
  const cur = shown.get(key) || 0;
  const next = target > cur ? target : Math.max(target, cur - 0.025);
  shown.set(key, next);
  return next;
};
(function tick() {
  for (const [key, r] of rows) r.el.querySelector('.lvl').style.width = `${(fall(key) * 100).toFixed(1)}%`;
  const m = fall('master');
  const t = Date.now() / 140;
  document.querySelectorAll('.card.on .eq i').forEach((b, i) => {
    b.style.transform = `scaleY(${(0.2 + 0.8 * m * (0.6 + 0.4 * Math.sin(t + i * 1.7))).toFixed(3)})`;
  });
  requestAnimationFrame(tick);
})();

// ---------- Menu ⋯ ----------

function openMenu(x, y, items) {
  const m = $('menu');
  m.innerHTML = items.map((it, i) => {
    if (it.sep) return '<div class="menu-sep"></div>';
    if (it.title) return `<div class="menu-title">${esc(it.title)}</div>`;
    const tick = it.checked !== undefined ? `<span class="tick">${it.checked ? ic('check', 15) : ''}</span>` : it.icon ? ic(it.icon, 16) : '';
    return `<button class="menu-item${it.danger ? ' danger' : ''}" data-i="${i}">${tick}<span class="lbl">${esc(it.label)}</span></button>`;
  }).join('');
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  for (const b of m.querySelectorAll('.menu-item')) {
    b.onclick = () => { closeMenu(); items[b.dataset.i].click(); };
  }
}
function closeMenu() { $('menu').hidden = true; }
document.addEventListener('pointerdown', (e) => { if (!$('menu').hidden && !$('menu').contains(e.target)) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); if (!recording) $('keysModal').hidden = true; } });

$('btnMore').onclick = async () => {
  const prefs = await som.getPrefs();
  const skip = new Set(state.skip);
  const hiddenApps = state.hidden;
  const r = $('btnMore').getBoundingClientRect();
  openMenu(r.right - 280, r.bottom + 8, [
    { title: 'Saídas que entram no atalho' },
    ...state.devices.map((d) => ({
      label: d.desc || d.name, checked: !skip.has(d.id),
      click: () => som.setList('skip', skip.has(d.id) ? state.skip.filter((x) => x !== d.id) : [...state.skip, d.id]),
    })),
    { sep: true },
    { label: 'Atalhos do teclado…', icon: 'keyboard', click: openKeys },
    { label: 'Ilha no topo da tela', checked: prefs.dock, click: () => som.setDock(!prefs.dock) },
    { label: 'Iniciar com o Windows', checked: prefs.login, click: () => som.setLogin(!prefs.login) },
    ...(hiddenApps.length ? [{ sep: true }, { title: 'Apps escondidos' },
      ...hiddenApps.map((k) => ({ label: `Mostrar ${state.apps.find((a) => a.key === k)?.name || k.replace(/\.exe$/, '')}`, icon: 'plus', click: () => som.setList('hidden', state.hidden.filter((x) => x !== k)) }))] : []),
    { sep: true },
    { label: 'Fechar o DH Som', icon: 'power', danger: true, click: () => som.quit() },
  ]);
};

// ---------- Atalhos ----------

// "Shift+numadd" → "Shift + Num +"
function prettyKey(acc) {
  const names = { numadd: 'Num +', numsub: 'Num −', Control: 'Ctrl', CommandOrControl: 'Ctrl', '-': '−', Up: '↑', Down: '↓', Left: '←', Right: '→' };
  return acc.split('+').map((p) => names[p] || p.replace(/^num(\d)$/, 'Num $1')).join(' + ');
}

function renderHint(keys) {
  const k = (a) => keys[a][0] ? `<kbd>${esc(prettyKey(keys[a][0]))}</kbd>` : '';
  $('hint').innerHTML = keys.next[0] || keys.prev[0] ? `Trocar saída: ${k('next')}${keys.next[0] && keys.prev[0] ? ' · ' : ''}${k('prev')}` : '';
}
som.getPrefs().then((p) => renderHint(p.keys));

let keys = null, recording = null;
async function openKeys() {
  const p = await som.getPrefs();
  keys = JSON.parse(JSON.stringify(p.keys));
  $('keysWarn').hidden = true;
  renderKeys();
  $('keysModal').hidden = false;
  $('keysReset').onclick = () => { keys = JSON.parse(JSON.stringify(p.defaults)); renderKeys(); };
}

function renderKeys() {
  for (const box of document.querySelectorAll('.chips')) {
    const action = box.dataset.action;
    box.innerHTML = keys[action].map((k, i) => `<span class="chip">${esc(prettyKey(k))}<button data-i="${i}" title="Remover">${ic('close', 11)}</button></span>`).join('')
      + (recording === action ? '<span class="chip rec">Aperte as teclas…</span>' : `<button class="chip add">${ic('plus', 13)}</button>`);
    for (const b of box.querySelectorAll('.chip button')) b.onclick = () => { keys[action].splice(+b.dataset.i, 1); renderKeys(); };
    const add = box.querySelector('.add');
    if (add) add.onclick = () => { recording = action; som.pauseKeys(true); renderKeys(); };
  }
}

// Monta o atalho no formato do Electron a partir da tecla apertada
function accelerator(e) {
  const map = { NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', Equal: '=', Minus: '-', Comma: ',', Period: '.', Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'PageUp', PageDown: 'PageDown', Home: 'Home', End: 'End', Insert: 'Insert' };
  let key = map[e.code];
  if (!key && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  if (!key && /^Digit\d$/.test(e.code)) key = e.code.slice(5);
  if (!key && /^Numpad\d$/.test(e.code)) key = 'num' + e.code.slice(6);
  if (!key && /^F\d{1,2}$/.test(e.code)) key = e.code;
  if (!key) return null;
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
  // sem modificador só vale para teclas que não servem para digitar
  if (!mods.length && !/^(F\d+|num|Pause|Insert)/.test(key)) return null;
  return [...mods, key].join('+');
}

document.addEventListener('keydown', (e) => {
  if (!recording) return;
  e.preventDefault();
  if (e.key === 'Escape') { recording = null; som.pauseKeys(false); renderKeys(); return; }
  const acc = accelerator(e);
  if (!acc) return; // ainda só os modificadores
  if (!keys[recording].includes(acc)) keys[recording].push(acc);
  recording = null;
  renderKeys();
  som.pauseKeys(false);
}, true);

$('keysDone').onclick = async () => {
  const r = await som.setKeys(keys);
  renderHint(keys);
  if (r.failed.length) {
    $('keysWarn').textContent = `Outro programa já usa: ${r.failed.map(prettyKey).join(', ')}. Escolha outra combinação.`;
    $('keysWarn').hidden = false;
    return;
  }
  $('keysModal').hidden = true;
};
$('keysClose').onclick = () => { $('keysModal').hidden = true; recording = null; som.pauseKeys(false); };
