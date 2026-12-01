// Ícones em linha no estilo SF Symbols, com traço único e cantos arredondados
const LINE = {
  more: '<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  speaker: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/>',
  mute: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  headphones: '<path d="M4.5 15v-3a7.5 7.5 0 0115 0v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.6"/><rect x="16.5" y="14" width="4" height="6" rx="1.6"/>',
  headset: '<path d="M4.5 14v-2a7.5 7.5 0 0115 0v2"/><rect x="3.5" y="13" width="4" height="6" rx="1.6"/><rect x="16.5" y="13" width="4" height="6" rx="1.6"/><path d="M18.5 19c0 1.5-2 2-4.5 2"/>',
  speakers: '<rect x="6" y="3.5" width="12" height="17" rx="2.5"/><circle cx="12" cy="14.5" r="3"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16v4"/>',
  wave: '<path d="M4 12h1.5M8 8.5v7M11.5 5v14M15 8.5v7M18.5 11v2"/>',
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0111 0v5.5l1.5 1.5H5z"/><path d="M10 20a2 2 0 004 0"/>',
  app: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M9 12h6M12 9v6"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 9.5h.01M9.5 9.5h.01M13 9.5h.01M16.5 9.5h.01M6 12.5h.01M18 12.5h.01M9 15h6"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.5a7 7 0 1010 0"/>',
  music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.5" r="2.2"/><circle cx="16.8" cy="15.5" r="2.2"/>',
  // controles do player (cheios, como no Apple Music)
  play: '<path d="M7.5 5.2v13.6a.9.9 0 001.4.8l10.4-6.8a.9.9 0 000-1.6L8.9 4.4a.9.9 0 00-1.4.8z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
  prev: '<path d="M11.5 6.4v11.2a.8.8 0 01-1.3.6L3.6 12.6a.8.8 0 010-1.2l6.6-5.6a.8.8 0 011.3.6zM21 6.4v11.2a.8.8 0 01-1.3.6l-6.6-5.6a.8.8 0 010-1.2l6.6-5.6a.8.8 0 011.3.6z" fill="currentColor" stroke="none"/>',
  next: '<path d="M12.5 6.4v11.2a.8.8 0 001.3.6l6.6-5.6a.8.8 0 000-1.2l-6.6-5.6a.8.8 0 00-1.3.6zM3 6.4v11.2a.8.8 0 001.3.6l6.6-5.6a.8.8 0 000-1.2L4.3 5.8A.8.8 0 003 6.4z" fill="currentColor" stroke="none"/>',
  airplay: '<path d="M7 17H5.5a2 2 0 01-2-2V6.5a2 2 0 012-2h13a2 2 0 012 2V15a2 2 0 01-2 2H17"/><path d="M12 14.5l4.5 5.5h-9z" fill="currentColor"/>',
  queue: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1" fill="currentColor"/><circle cx="4.8" cy="12" r="1" fill="currentColor"/><circle cx="4.8" cy="17.5" r="1" fill="currentColor"/>',
  volLow: '<path d="M5 9.5h3l4.5-4v13l-4.5-4H5z"/><path d="M16 9.5a3.5 3.5 0 010 5"/>',
  volHigh: '<path d="M3.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M14.5 9a4 4 0 010 6M17.5 6.5a7.5 7.5 0 010 11"/>',
  expand: '<path d="M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5L13.5 10.5M4.5 19.5l6-6"/>',
  sliders:'<path d="M6 4v16M12 4v16M18 4v16"/><rect x="4" y="13" width="4" height="3" rx="1.2" fill="currentColor"/><rect x="10" y="7" width="4" height="3" rx="1.2" fill="currentColor"/><rect x="16" y="11" width="4" height="3" rx="1.2" fill="currentColor"/>',
};

function ic(name, size = 18) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${LINE[name] || ''}</svg>`;
}

// Ícone de cada tipo de saída (form factor que o Windows informa)
function deviceIcon(d, size) {
  const byForm = { 1: 'speakers', 3: 'headphones', 5: 'headset', 8: 'monitor', 9: 'monitor' };
  const n = (d.desc || '').toLowerCase();
  const guess = /fone|head|airpod|buds/.test(n) ? 'headphones' : /caix|speak|alto-f/.test(n) ? 'speakers' : null;
  return ic(guess || byForm[d.form] || 'wave', size);
}
