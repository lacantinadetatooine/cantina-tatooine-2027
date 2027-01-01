// Iconos SVG limpios + Emblema Alianza Rebelde + Portadas SVG de reserva

export const REBEL_EMBLEM_SVG = `
<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="rebel-emblem-svg">
  <circle cx="32" cy="32" r="29" stroke="currentColor" stroke-opacity="0.28" stroke-width="2"/>
  <path fill="currentColor" d="M32 10.5C29.4 14.4 28.2 17.8 28.2 21.5C28.2 24.6 29.8 27.2 32 29C34.2 27.2 35.8 24.6 35.8 21.5C35.8 17.8 34.6 14.4 32 10.5Z"/>
  <path fill="currentColor" d="M32 49.5C20 49.5 12 40.8 12 29.8C12 22.4 16 16 21.8 12.2C19.2 16 17.8 20.8 18.1 25.8C18.6 34.5 24.2 40.4 30.8 40.9C28.7 38.2 27.4 35.1 27.4 31.6C27.4 29 28.4 26.4 30 24.5C29.4 29 30.2 32.9 32 35.9C33.8 32.9 34.6 29 34 24.5C35.6 26.4 36.6 29 36.6 31.6C36.6 35.1 35.3 38.2 33.2 40.9C39.8 40.4 45.4 34.5 45.9 25.8C46.2 20.8 44.8 16 42.2 12.2C48 16 52 22.4 52 29.8C52 40.8 44 49.5 32 49.5Z"/>
</svg>`;

export const TWIN_SUNS_SVG = `
<svg viewBox="0 0 120 56" fill="none" xmlns="http://www.w3.org/2000/svg" class="twin-suns-svg">
  <circle cx="72" cy="24" r="14" fill="#E0A83B" fill-opacity="0.85"/>
  <circle cx="44" cy="34" r="8" fill="#F06A28" fill-opacity="0.82"/>
  <path d="M4 46 Q34 38 62 45 T116 42" stroke="currentColor" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const ICONS = {
  home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 001 1h11a1 1 0 001-1V9.5"/><path d="M9.5 21v-6h5v6"/>',
  comic: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/><path d="M9 7h7M9 11h5"/>',
  book: '<path d="M2 5.5A2.5 2.5 0 014.5 3H12v18H4.5A2.5 2.5 0 002 21V5.5z"/><path d="M22 5.5A2.5 2.5 0 0019.5 3H12v18h7.5a2.5 2.5 0 012.5 0V5.5z"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10"/>',
  bag: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 016 0"/>',
  bookmark: '<path d="M6 4a2 2 0 012-2h8a2 2 0 012 2v18l-6-4-6 4V4z"/>',
  coffee: '<path d="M17 8h1a4 4 0 010 8h-1"/><path d="M3 8h14v7a4 4 0 01-4 4H7a4 4 0 01-4-4V8z"/><path d="M6 2v3M10 2v3M14 2v3"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8L19 3z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.08a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.08a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.08a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 00.6-8.96A6 6 0 006.3 9.2 4 4 0 006.5 19h11z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  edit: '<path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>',
  upload: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
  link: '<path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14l-5-4.87 6.91-1.01L12 2z"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  chevronRight: '<path d="M9 18l6-6-6-6"/>',
  chevronLeft: '<path d="M15 18l-6-6 6-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>',
  smartphone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2a10 10 0 100 20 2 2 0 002-2v-.5a1.5 1.5 0 011.5-1.5H17a5 5 0 005-5C22 6.5 17.5 2 12 2z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  external: '<path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><path d="M15 3h6v6M10 14L21 3"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>'
};

export function icon(name, size = 18, cls = '') {
  const path = ICONS[name] || ICONS.info;
  return `<svg class="svg-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const name = el.getAttribute('data-icon');
    const size = Number(el.getAttribute('data-size')) || 18;
    el.innerHTML = icon(name, size);
  });
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Genera portadas SVG estilo póster Alianza Rebelde (para ejemplos o elementos sin imagen)
export function generatePosterDataUrl({ title = '', badge = 'STAR WARS', accent = '#F06A28', bg1 = '#212A34', bg2 = '#121820', subtitle = '' }) {
  const cleanTitle = String(title).trim();
  const words = cleanTitle.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 15 && lines.length < 3) {
      lines.push(line.trim());
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) lines.push(line);

  const titleSvg = lines
    .slice(0, 4)
    .map((l, idx) => `<text x="26" y="${258 + idx * 34}" fill="#F6EDDC" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="800" letter-spacing="-0.3">${escapeXml(l)}</text>`)
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 440">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="72%" cy="24%" r="55%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="320" height="440" fill="url(#bg)"/>
    <rect width="320" height="440" fill="url(#glow)"/>
    <rect x="14" y="14" width="292" height="412" rx="14" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5"/>
    <circle cx="230" cy="118" r="56" fill="${accent}" fill-opacity="0.18"/>
    <circle cx="174" cy="152" r="22" fill="#E0A83B" fill-opacity="0.28"/>
    <path d="M16 392 Q104 358 190 384 T304 374 L304 426 L16 426 Z" fill="#0E1318" fill-opacity="0.45"/>
    <g transform="translate(22, 66) scale(1.65)" opacity="0.24" color="${accent}">
      <path fill="${accent}" d="M32 10.5C29.4 14.4 28.2 17.8 28.2 21.5C28.2 24.6 29.8 27.2 32 29C34.2 27.2 35.8 24.6 35.8 21.5C35.8 17.8 34.6 14.4 32 10.5Z"/>
      <path fill="${accent}" d="M32 49.5C20 49.5 12 40.8 12 29.8C12 22.4 16 16 21.8 12.2C19.2 16 17.8 20.8 18.1 25.8C18.6 34.5 24.2 40.4 30.8 40.9C28.7 38.2 27.4 35.1 27.4 31.6C27.4 29 28.4 26.4 30 24.5C29.4 29 30.2 32.9 32 35.9C33.8 32.9 34.6 29 34 24.5C35.6 26.4 36.6 29 36.6 31.6C36.6 35.1 35.3 38.2 33.2 40.9C39.8 40.4 45.4 34.5 45.9 25.8C46.2 20.8 44.8 16 42.2 12.2C48 16 52 22.4 52 29.8C52 40.8 44 49.5 32 49.5Z"/>
    </g>
    <rect x="26" y="30" rx="6" ry="6" width="${Math.min(220, Math.max(84, badge.length * 9 + 24))}" height="26" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.5"/>
    <text x="38" y="47" fill="#FBEAD0" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700" letter-spacing="1.2">${escapeXml(badge.toUpperCase())}</text>
    ${titleSvg}
    <line x1="26" y1="392" x2="294" y2="392" stroke="${accent}" stroke-opacity="0.4" stroke-width="1"/>
    <text x="26" y="411" fill="#C9BA9F" font-family="ui-monospace, monospace" font-size="11" letter-spacing="0.8">${escapeXml((subtitle || 'LA CANTINA DE TATOOINE').toUpperCase().slice(0, 30))}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
