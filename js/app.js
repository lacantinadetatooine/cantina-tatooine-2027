// La Cantina de Tatooine · Datapad 2027 — Aplicación principal
import {
  store,
  READING_OPTIONS,
  REVIEW_OPTIONS,
  CONTENT_OPTIONS,
  MOVIE_STATUS_OPTIONS,
  BOOK_SUBTYPES,
  COMIC_UNIVERSES,
  PURCHASE_CATEGORIES,
  PLATFORMS,
  todayISO,
  formatEUR,
  formatDateES
} from './store.js';
import { cloudSync } from './sync.js';
import { icon, hydrateIcons, REBEL_EMBLEM_SVG, TWIN_SUNS_SVG, generatePosterDataUrl } from './icons.js';
import { computeRecapStats, openWrappedDeck, downloadRecapPNG } from './recap.js';
import { lookupMediaData, isProbablyImageUrl, loadPlanetaCatalog, searchPlanetaCatalog } from './lookup.js?v=19';

const ROUTES = {
  home: { title: 'Cantina', kicker: 'PANEL DE MANDO FULCRUM' },
  comics: { title: 'Cómics', kicker: 'ARCHIVO DE CÓMICS · STAR WARS Y MARVEL' },
  books: { title: 'Libros', kicker: 'BIBLIOTECA STAR WARS · ARTE Y ESTUDIO' },
  movies: { title: 'Películas de cine', kicker: 'CARTELERA Y ESTRENOS EN SALAS' },
  purchases: { title: 'Compras', kicker: 'CONTROL DE CRÉDITOS E INVERSIÓN' },
  droides: { title: 'Café con Droides', kicker: 'ARTISTAS INVITADOS · FASE 2' },
  recap: { title: 'Recap 2027', kicker: 'RESUMEN ANUAL ESTILO WRAPPED' },
  settings: { title: 'Nube y ajustes', kicker: 'SINCRONIZACIÓN, COPIAS Y TEMA' },
  hub: { title: 'Más secciones', kicker: 'NAVEGACIÓN DE LA CANTINA' }
};

const ui = {
  route: 'home',
  search: '',
  sort: 'recent',
  viewMode: 'grid', // grid | list
  filters: {
    comicUniverse: 'all',
    comicReading: 'all',
    comicReview: 'all',
    comicContent: 'all',
    bookSubtype: 'all',
    bookReading: 'all',
    bookReview: 'all',
    bookContent: 'all',
    movieStatus: 'all',
    movieReview: 'all',
    movieContent: 'all',
    purchaseCat: 'all'
  },
  deferredInstallPrompt: null,
  sqlCache: ''
};

function esc(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg, variant = '') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${variant}`;
  el.innerHTML = `${icon(variant === 'error' ? 'info' : variant === 'sage' ? 'check' : 'sparkles', 16)}<span>${esc(msg)}</span>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2900);
}

function getCoverSrc(item) {
  if (item.coverUrl) return item.coverUrl;
  const map = {
    comic: { badge: item.universe || 'Cómic', accent: item.universe === 'Marvel' ? '#D95B55' : '#F06A28' },
    book: {
      badge: BOOK_SUBTYPES.find((b) => b.value === item.bookSubtype)?.label || 'Libro SW',
      accent: item.bookSubtype === 'estudio' ? '#569ED6' : item.bookSubtype === 'arte' ? '#E0A83B' : '#5BA375'
    },
    movie: { badge: 'Cine', accent: '#E0A83B' },
    purchase: { badge: 'Compra', accent: '#9D7FD1' },
    content: { badge: item.platform || 'Contenido', accent: '#569ED6' }
  };
  const meta = map[item.type] || { badge: 'Cantina', accent: '#F06A28' };
  return generatePosterDataUrl({
    title: item.title || 'Sin título',
    badge: meta.badge,
    accent: meta.accent,
    subtitle: item.subtitle || 'La Cantina de Tatooine'
  });
}

function getBadgeHTML(item) {
  if (item.type === 'comic') {
    const u = item.universe || 'Star Wars';
    const cls = u === 'Marvel' ? 'badge-marvel' : u === 'Star Wars' ? 'badge-sw' : 'badge-other';
    return `<span class="badge ${cls}">${esc(u)}</span>`;
  }
  if (item.type === 'book') {
    const sub = item.bookSubtype || 'novela';
    const label = BOOK_SUBTYPES.find((b) => b.value === sub)?.label || 'Libro';
    const cls = sub === 'arte' ? 'badge-arte' : sub === 'estudio' ? 'badge-estudio' : sub === 'novela' ? 'badge-novela' : 'badge-other';
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }
  if (item.type === 'movie') {
    return `<span class="badge badge-sw">${esc(item.cinema || 'Cine')}</span>`;
  }
  if (item.type === 'purchase') {
    const cat = PURCHASE_CATEGORIES.find((c) => c.value === item.purchaseCategory)?.label || 'Compra';
    return `<span class="badge badge-other">${esc(cat)}</span>`;
  }
  return `<span class="badge badge-estudio">${esc(item.platform || 'Redes')}</span>`;
}

function contentStatusLabel(val) {
  return CONTENT_OPTIONS.find((c) => c.value === val)?.label || 'Guardado';
}

function applyTheme() {
  const theme = store.settings.theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#F1F6FC' : '#090C18');

  const btnIcon = theme === 'light' ? icon('moon', 17) : icon('sun', 17);
  const dBtn = document.getElementById('themeToggleDesktop');
  const mBtn = document.getElementById('themeToggleMobile');
  if (dBtn) dBtn.innerHTML = btnIcon;
  if (mBtn) mBtn.innerHTML = btnIcon;

  updateHoloHeaderButtons();
}

function updateHoloHeaderButtons() {
  const holoOn = store.settings.hologramMode !== false;
  const spinOn = store.settings.hologramSpin !== false;
  const holoBtn = document.getElementById('topbarHoloToggle');
  const spinBtn = document.getElementById('topbarSpinToggle');
  const spinLbl = document.getElementById('topbarSpinLabel');
  if (holoBtn) {
    holoBtn.classList.toggle('active', holoOn);
    holoBtn.title = holoOn ? 'Holograma activado (pulsa para ver color original)' : 'Color original (pulsa para activar holograma)';
  }
  if (spinBtn) {
    spinBtn.classList.toggle('active', spinOn && holoOn);
    spinBtn.style.opacity = holoOn ? '1' : '0.5';
    spinBtn.disabled = !holoOn;
  }
  if (spinLbl) {
    spinLbl.textContent = spinOn ? 'Girar ON' : 'Frontal';
  }
}

function renderHoloCoverHTML(item, idx = 0, overrides = null) {
  const holoOn = overrides ? overrides.holo : (store.settings.hologramMode !== false);
  const spinOn = overrides ? overrides.spin : (store.settings.hologramSpin !== false);
  const delay = -((idx * 1.4) % 9);
  const dur = 8.5 + (idx % 3) * 1.2;
  const sub = item.type === 'comic'
    ? (item.universe || 'Star Wars')
    : item.type === 'book'
      ? (BOOK_SUBTYPES.find((b) => b.value === item.bookSubtype)?.label || 'Libro')
      : item.type === 'movie'
        ? 'Película de cine'
        : 'La Cantina 2027';

  return `
    <div class="holo-stage-card ${holoOn ? '' : 'is-color'}" data-detail="${esc(item.id)}">
      <div class="holo-scene ${spinOn && holoOn ? 'is-spinning' : 'is-paused'}" style="--spin-dur:${dur}s;--spin-delay:${delay}s;">
        <div class="holo-rotor">
          <div class="holo-face holo-front">
            <img src="${esc(getCoverSrc(item))}" alt="${esc(item.title)}" loading="lazy">
            <div class="holo-scanlines"></div>
          </div>
          <div class="holo-face holo-back">
            ${REBEL_EMBLEM_SVG}
            <div class="holo-back-label">La Cantina</div>
            <div class="holo-back-sub">${esc(sub)}</div>
            <div class="holo-scanlines"></div>
          </div>
        </div>
      </div>
      <div class="holo-beam"></div>
      <div class="holo-pedestal"></div>
      <div class="cover-badges-top">
        ${getBadgeHTML(item)}
        ${item.price ? `<span class="badge badge-price">${formatEUR(item.price)}</span>` : ''}
      </div>
      <div class="cover-rating-bottom">
        ${item.rating ? `<span class="rating-pill">${icon('star', 11)} ${item.rating}/5</span>` : '<span></span>'}
        <span class="content-pill ${esc(item.contentStatus || 'guardado')}">${esc(contentStatusLabel(item.contentStatus))}</span>
      </div>
    </div>
  `;
}

function updateSyncUI() {
  const pill = document.getElementById('sidebarSyncPill');
  const dot = document.getElementById('headerSyncDot');
  let label = 'Modo local';
  let cls = '';
  if (cloudSync.status === 'syncing') {
    label = 'Sincronizando…';
    cls = 'syncing';
  } else if (cloudSync.status === 'synced' && cloudSync.user) {
    label = 'Nube activa';
    cls = 'synced';
  } else if (cloudSync.status === 'error') {
    label = 'Error de nube';
    cls = 'error';
  } else if (cloudSync.isConfigured() && !cloudSync.user) {
    label = 'Sin sesión';
  }

  if (pill) {
    pill.className = `sync-pill ${cls}`;
    const txt = pill.querySelector('.sync-text');
    if (txt) txt.textContent = label;
  }
  if (dot) {
    dot.className = `sync-dot-inline ${cls}`;
  }
}

function updateBadgesAndHeader() {
  const year = store.settings.activeYear;
  const items = store.activeItems(year);

  const setBadge = (key, val) => {
    const el = document.querySelector(`[data-badge="${key}"]`);
    if (el) el.textContent = val;
  };
  setBadge('comics', items.filter((i) => i.type === 'comic').length);
  setBadge('books', items.filter((i) => i.type === 'book').length);
  setBadge('movies', items.filter((i) => i.type === 'movie').length);

  const r = ROUTES[ui.route] || ROUTES.home;
  const pageTitle = document.getElementById('pageTitle');
  const pageKicker = document.getElementById('pageKicker');
  const topbarTitle = document.getElementById('topbarTitle');
  const topbarYear = document.getElementById('topbarYear');
  const yearLbl = document.getElementById('activeYearLabel');

  if (pageTitle) pageTitle.textContent = ui.route === 'recap' ? `Recap ${year}` : r.title;
  if (pageKicker) pageKicker.textContent = r.kicker;
  if (topbarTitle) topbarTitle.textContent = ui.route === 'home' ? 'La Cantina de Tatooine' : (ui.route === 'recap' ? `Recap ${year}` : r.title);
  if (topbarYear) topbarYear.textContent = year;
  if (yearLbl) yearLbl.textContent = year;

  // Demo banner visibility
  const banner = document.getElementById('demoBanner');
  if (banner) banner.classList.toggle('hidden', !store.hasDemoItems());

  // Nav active states
  document.querySelectorAll('#sideNav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === ui.route);
  });
  document.querySelectorAll('#bottomNav .bnav-item').forEach((btn) => {
    const dr = btn.dataset.route;
    const isHubRoute = ['movies', 'purchases', 'droides', 'recap', 'settings', 'hub'].includes(ui.route);
    btn.classList.toggle('active', dr === ui.route || (dr === 'hub' && isHubRoute));
  });
}

function navigate(route) {
  if (!ROUTES[route]) route = 'home';
  ui.route = route;
  ui.search = '';
  if (window.location.hash !== `#${route}`) {
    history.replaceState(null, '', `#${route}`);
  }
  updateBadgesAndHeader();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function sortItems(list) {
  const arr = [...list];
  if (ui.sort === 'title') arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'es'));
  else if (ui.sort === 'price') arr.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
  else if (ui.sort === 'rating') arr.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  else arr.sort((a, b) => String(b.updatedAt || b.dateAdded || '').localeCompare(String(a.updatedAt || a.dateAdded || '')));
  return arr;
}

function matchesSearch(item) {
  const q = ui.search.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    item.title,
    item.subtitle,
    item.universe,
    item.store,
    item.cinema,
    item.notes,
    (item.tags || []).join(' ')
  ].join(' ').toLowerCase();
  return hay.includes(q);
}

// ==========================================================================
// RENDERERS
// ==========================================================================

function renderCurrentView() {
  const root = document.getElementById('viewRoot');
  if (!root) return;

  switch (ui.route) {
    case 'home': renderHome(root); break;
    case 'comics': renderComics(root); break;
    case 'books': renderBooks(root); break;
    case 'movies': renderMovies(root); break;
    case 'purchases': renderPurchases(root); break;
    case 'droides': renderDroides(root); break;
    case 'recap': renderRecap(root); break;
    case 'settings': renderSettings(root); break;
    case 'hub': renderHub(root); break;
    default: renderHome(root);
  }
  bindDynamicInputs();
}

function renderHome(root) {
  const year = store.settings.activeYear;
  const items = store.activeItems(year);
  const stats = computeRecapStats(items, year);
  const readingNow = items.filter((i) => (i.type === 'comic' || i.type === 'book') && i.readingStatus === 'en_lectura').slice(0, 5);
  const pendingReview = items.filter((i) => i.reviewStatus === 'reseñar').slice(0, 5);
  const goals = store.settings.goals;

  const pct = (val, goal) => Math.min(100, Math.round((val / Math.max(1, goal)) * 100));
  const maxBar = Math.max(...stats.monthlyCounts, 1);

  root.innerHTML = `
    <section class="hero-card">
      <div>
        <span class="hero-tag">${icon('sparkles', 13)} BASE YAVIN · TEMPORADA ${year}</span>
        <h2 class="hero-title">¡Que la Fuerza guíe tu ${year}, piloto!</h2>
        <p class="hero-subtitle">Tu centro rebelde para registrar cómics de Star Wars y Marvel, libros de arte y estudio, películas de cine, compras y todo el contenido de La Cantina de Tatooine.</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-action="new-item" data-type="comic">${icon('plus', 17)} Añadir registro</button>
          <button type="button" class="btn btn-gold" data-action="open-wrapped">${icon('sparkles', 17)} Ver Recap ${year}</button>
        </div>
      </div>
      <div class="hero-art">${TWIN_SUNS_SVG}</div>
    </section>

    <section class="quick-add-strip" aria-label="Atajos para añadir">
      <button type="button" class="quick-add-btn" data-action="new-item" data-type="comic">
        <span class="qa-icon qa-orange">${icon('comic', 18)}</span>
        <span class="qa-text"><strong>+ Cómic</strong><small>SW / Marvel</small></span>
      </button>
      <button type="button" class="quick-add-btn" data-action="new-item" data-type="book">
        <span class="qa-icon qa-sage">${icon('book', 18)}</span>
        <span class="qa-text"><strong>+ Libro</strong><small>Arte / Estudio</small></span>
      </button>
      <button type="button" class="quick-add-btn" data-action="new-item" data-type="movie">
        <span class="qa-icon qa-gold">${icon('film', 18)}</span>
        <span class="qa-text"><strong>+ Peli cine</strong><small>Estreno / Sala</small></span>
      </button>
      <button type="button" class="quick-add-btn" data-action="new-item" data-type="purchase">
        <span class="qa-icon qa-sky">${icon('bag', 18)}</span>
        <span class="qa-text"><strong>+ Compra</strong><small>Precio €</small></span>
      </button>
    </section>

    <section class="kpi-grid">
      <div class="kpi-card" data-nav="comics">
        <div class="kpi-top"><span>Cómics leídos</span>${icon('comic', 16)}</div>
        <div class="kpi-value" style="color:var(--rebel)">${stats.comicsReadCount}</div>
        <div class="kpi-foot">${stats.comicsSW} Star Wars · ${stats.comicsMarvel} Marvel</div>
        <div class="kpi-bar"><span style="width:${pct(stats.comicsReadCount, goals.comics)}%;background:var(--rebel)"></span></div>
      </div>
      <div class="kpi-card" data-nav="books">
        <div class="kpi-top"><span>Libros Star Wars</span>${icon('book', 16)}</div>
        <div class="kpi-value" style="color:var(--sage)">${stats.booksTotal}</div>
        <div class="kpi-foot">${stats.booksArt} arte · ${stats.booksStudy} estudio · ${stats.booksReadCount} leídos</div>
        <div class="kpi-bar"><span style="width:${pct(stats.booksReadCount, goals.books)}%;background:var(--sage)"></span></div>
      </div>
      <div class="kpi-card" data-nav="movies">
        <div class="kpi-top"><span>Películas de cine</span>${icon('film', 16)}</div>
        <div class="kpi-value" style="color:var(--sky)">${stats.moviesWatchedCount}</div>
        <div class="kpi-foot">${stats.moviesPendingCount} por ver en salas</div>
        <div class="kpi-bar"><span style="width:${pct(stats.moviesWatchedCount, goals.movies)}%;background:var(--sky)"></span></div>
      </div>
      <div class="kpi-card" data-nav="purchases">
        <div class="kpi-top"><span>Inversión ${year}</span>${icon('bag', 16)}</div>
        <div class="kpi-value" style="color:var(--gold)">${formatEUR(stats.totalSpend)}</div>
        <div class="kpi-foot">${stats.pendingReviewCount} pendientes de reseñar</div>
        <div class="kpi-bar"><span style="width:${stats.totalSpend > 0 ? 100 : 0}%;background:var(--gold)"></span></div>
      </div>
    </section>

    <div class="dash-grid">
      <section class="panel">
        <div class="panel-head">
          <h3 class="panel-title">${icon('book', 18)} En lectura ahora</h3>
          <button type="button" class="panel-link" data-nav="comics">Ver cómics ${icon('chevronRight', 14)}</button>
        </div>
        ${readingNow.length ? `
          <div class="mini-list">
            ${readingNow.map((i) => `
              <div class="mini-row">
                <img class="mini-thumb" src="${esc(getCoverSrc(i))}" alt="${esc(i.title)}" loading="lazy">
                <div class="mini-info" data-detail="${esc(i.id)}">
                  <strong>${esc(i.title)}</strong>
                  <div class="mini-meta">${getBadgeHTML(i)}<span>${esc(i.subtitle || '')}</span></div>
                </div>
                <button type="button" class="btn btn-sm btn-secondary" data-quick-read="${esc(i.id)}" data-val="leido">${icon('check', 14)} Leído</button>
              </div>
            `).join('')}
          </div>
        ` : `<p style="color:var(--text-muted);font-size:13.5px">No tienes nada marcado como <strong>En lectura</strong> ahora mismo. Toca el botón en cualquier cómic o libro para seguirlo aquí.</p>`}
      </section>

      <section class="panel">
        <div class="panel-head">
          <h3 class="panel-title">${icon('pen', 18)} Pendientes de reseñar</h3>
          <button type="button" class="panel-link" data-nav="comics">Ver cómics ${icon('chevronRight', 14)}</button>
        </div>
        ${pendingReview.length ? `
          <div class="mini-list">
            ${pendingReview.map((i) => `
              <div class="mini-row">
                <img class="mini-thumb" src="${esc(getCoverSrc(i))}" alt="${esc(i.title)}" loading="lazy">
                <div class="mini-info" data-detail="${esc(i.id)}">
                  <strong>${esc(i.title)}</strong>
                  <div class="mini-meta">${getBadgeHTML(i)}<span>${esc(contentStatusLabel(i.contentStatus))}</span></div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" data-quick-review="${esc(i.id)}" data-val="reseñado">Reseñado</button>
              </div>
            `).join('')}
          </div>
        ` : `<p style="color:var(--text-muted);font-size:13.5px">¡Todo al día! No tienes registros marcados como <strong>Reseñar</strong>.</p>`}
      </section>
    </div>

    <section class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${icon('sparkles', 18)} Actividad mensual ${year}</h3>
        <button type="button" class="panel-link" data-nav="recap">Abrir Recap ${icon('chevronRight', 14)}</button>
      </div>
      <div class="month-bars">
        ${stats.monthlyCounts.map((cnt, idx) => `
          <div class="mbar-col" title="${stats.monthsLabels[idx]}: ${cnt}">
            <div class="mbar-track">
              <div class="mbar-fill ${cnt === 0 ? 'zero' : ''}" style="height:${Math.round((cnt / maxBar) * 100)}%"></div>
            </div>
            <span class="mbar-label">${stats.monthsLabels[idx]}</span>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function renderToolbar({ placeholder, selects = [], addType, addLabel }) {
  return `
    <div class="toolbar">
      <div class="toolbar-top">
        <div class="search-box">
          ${icon('search', 16)}
          <input type="search" class="search-input" id="viewSearchInput" placeholder="${esc(placeholder)}" value="${esc(ui.search)}">
        </div>
        <select class="select-ctrl" id="viewSortSelect" aria-label="Ordenar por">
          <option value="recent" ${ui.sort === 'recent' ? 'selected' : ''}>Recientes</option>
          <option value="title" ${ui.sort === 'title' ? 'selected' : ''}>Título (A–Z)</option>
          <option value="price" ${ui.sort === 'price' ? 'selected' : ''}>Mayor precio</option>
          <option value="rating" ${ui.sort === 'rating' ? 'selected' : ''}>Mejor nota</option>
        </select>
        <div class="segmented-toggle" role="group" aria-label="Vista">
          <button type="button" data-view-mode="grid" class="${ui.viewMode === 'grid' ? 'active' : ''}" title="Tarjetas">${icon('grid', 15)}</button>
          <button type="button" data-view-mode="list" class="${ui.viewMode === 'list' ? 'active' : ''}" title="Lista">${icon('list', 15)}</button>
        </div>
        <button type="button" class="btn btn-primary" data-action="new-item" data-type="${addType}">
          ${icon('plus', 16)} <span>${esc(addLabel)}</span>
        </button>
      </div>
      ${selects.length ? `<div class="filter-selects-row">${selects.join('')}</div>` : ''}
    </div>
  `;
}

function renderFilterSelect(groupLabel, filterKey, options) {
  return `
    <div class="filter-select-wrap">
      <label>${esc(groupLabel)}</label>
      <select class="select-ctrl" data-select-filter="${filterKey}">
        ${options.map((opt) => `
          <option value="${esc(opt.value)}" ${ui.filters[filterKey] === opt.value ? 'selected' : ''}>
            ${esc(opt.label)}${opt.count !== undefined ? ` (${opt.count})` : ''}
          </option>
        `).join('')}
      </select>
    </div>
  `;
}

function renderCardReadingAndReview(item) {
  const showRead = item.type === 'comic' || item.type === 'book';
  const showMovie = item.type === 'movie';
  const showReview = showRead || showMovie;

  return `
    <div class="card-selects">
      ${showRead ? `
        <div class="card-select-row">
          <label>Lectura</label>
          <select class="status-select state-${esc(item.readingStatus || 'no_leido')}" data-select-read="${esc(item.id)}">
            ${READING_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.readingStatus || 'no_leido') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      ${showMovie ? `
        <div class="card-select-row">
          <label>Cine</label>
          <select class="status-select state-${esc(item.movieStatus || 'por_ver')}" data-select-movie="${esc(item.id)}">
            ${MOVIE_STATUS_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.movieStatus || 'por_ver') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      ${showReview ? `
        <div class="card-select-row">
          <label>Reseña</label>
          <select class="status-select state-${esc(item.reviewStatus || 'no_reseña')}" data-select-review="${esc(item.id)}">
            ${REVIEW_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.reviewStatus || 'no_reseña') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
          </select>
        </div>
        <div class="card-select-row">
          <label>Contenido</label>
          <select class="status-select state-${esc(item.contentStatus || 'guardado')}" data-select-content="${esc(item.id)}">
            ${CONTENT_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.contentStatus || 'guardado') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
          </select>
        </div>
      ` : ''}
    </div>
  `;
}

function renderItemsCollection(items, emptyConfig) {
  if (!items.length) {
    return `
      <div class="empty-state">
        <div class="empty-icon">${icon(emptyConfig.icon || 'comic', 26)}</div>
        <h3>${esc(emptyConfig.title)}</h3>
        <p>${esc(emptyConfig.desc)}</p>
        <button type="button" class="btn btn-primary" data-action="new-item" data-type="${emptyConfig.type}">
          ${icon('plus', 16)} ${esc(emptyConfig.cta)}
        </button>
      </div>
    `;
  }

  if (ui.viewMode === 'list') {
    return `
      <div class="items-list">
        ${items.map((item) => `
          <article class="list-card">
            <img class="list-thumb" src="${esc(getCoverSrc(item))}" alt="${esc(item.title)}" data-detail="${esc(item.id)}" loading="lazy">
            <div class="list-main">
              <div class="list-title-row">
                <strong data-detail="${esc(item.id)}">${esc(item.title)}</strong>
                ${getBadgeHTML(item)}
                ${item.price ? `<span class="badge badge-price">${formatEUR(item.price)}</span>` : ''}
              </div>
              <div class="mini-meta" style="margin-top:4px">
                ${item.subtitle ? `<span>${esc(item.subtitle)}</span>` : ''}
                ${item.rating ? `<span style="color:var(--gold)">${'★'.repeat(item.rating)}</span>` : ''}
                ${item.dateFinished ? `<span>Fin: ${formatDateES(item.dateFinished)}</span>` : ''}
              </div>
            </div>
            <div class="list-controls">
              ${(item.type === 'comic' || item.type === 'book') ? `
                <select class="status-select state-${esc(item.readingStatus || 'no_leido')}" data-select-read="${esc(item.id)}" aria-label="Lectura">
                  ${READING_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.readingStatus || 'no_leido') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
                <select class="status-select state-${esc(item.reviewStatus || 'no_reseña')}" data-select-review="${esc(item.id)}" aria-label="Reseña">
                  ${REVIEW_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.reviewStatus || 'no_reseña') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
                <select class="status-select state-${esc(item.contentStatus || 'guardado')}" data-select-content="${esc(item.id)}" aria-label="Contenido">
                  ${CONTENT_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.contentStatus || 'guardado') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
              ` : item.type === 'movie' ? `
                <select class="status-select state-${esc(item.movieStatus || 'por_ver')}" data-select-movie="${esc(item.id)}" aria-label="Cine">
                  ${MOVIE_STATUS_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.movieStatus || 'por_ver') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
                <select class="status-select state-${esc(item.reviewStatus || 'no_reseña')}" data-select-review="${esc(item.id)}" aria-label="Reseña">
                  ${REVIEW_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.reviewStatus || 'no_reseña') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
                <select class="status-select state-${esc(item.contentStatus || 'guardado')}" data-select-content="${esc(item.id)}" aria-label="Contenido">
                  ${CONTENT_OPTIONS.map((opt) => `<option value="${opt.value}" ${(item.contentStatus || 'guardado') === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
                </select>
              ` : ''}
              <div class="card-actions">
                <button type="button" class="tiny-btn" data-edit="${esc(item.id)}" title="Editar">${icon('edit', 15)}</button>
                <button type="button" class="tiny-btn danger" data-delete="${esc(item.id)}" title="Eliminar">${icon('trash', 15)}</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="items-grid">
      ${items.map((item, idx) => `
        <article class="item-card">
          ${renderHoloCoverHTML(item, idx)}
          <div class="card-body">
            <h3 class="card-title" data-detail="${esc(item.id)}">${esc(item.title)}</h3>
            ${item.subtitle ? `<div class="card-subtitle">${esc(item.subtitle)}</div>` : ''}
            ${renderCardReadingAndReview(item)}
            <div class="card-foot">
              <span>${item.dateFinished ? `Fin: ${formatDateES(item.dateFinished)}` : formatDateES(item.dateAdded)}</span>
              <div class="card-actions">
                <button type="button" class="tiny-btn" data-edit="${esc(item.id)}" title="Editar">${icon('edit', 15)}</button>
                <button type="button" class="tiny-btn danger" data-delete="${esc(item.id)}" title="Eliminar">${icon('trash', 15)}</button>
              </div>
            </div>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderComics(root) {
  const all = store.activeItems(store.settings.activeYear).filter((i) => i.type === 'comic');
  const count = (fn) => all.filter(fn).length;

  let filtered = all.filter(matchesSearch);
  if (ui.filters.comicUniverse !== 'all') filtered = filtered.filter((i) => (i.universe || 'Star Wars') === ui.filters.comicUniverse);
  if (ui.filters.comicReading !== 'all') filtered = filtered.filter((i) => i.readingStatus === ui.filters.comicReading);
  if (ui.filters.comicReview !== 'all') filtered = filtered.filter((i) => i.reviewStatus === ui.filters.comicReview);
  if (ui.filters.comicContent !== 'all') filtered = filtered.filter((i) => i.contentStatus === ui.filters.comicContent);
  filtered = sortItems(filtered);

  const selects = [
    renderFilterSelect('Universo', 'comicUniverse', [
      { value: 'all', label: 'Todos', count: all.length },
      ...COMIC_UNIVERSES.map((u) => ({ value: u, label: u, count: count((i) => (i.universe || 'Star Wars') === u) }))
    ]),
    renderFilterSelect('Lectura', 'comicReading', [
      { value: 'all', label: 'Todos' },
      ...READING_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => i.readingStatus === o.value) }))
    ]),
    renderFilterSelect('Reseña', 'comicReview', [
      { value: 'all', label: 'Todas' },
      ...REVIEW_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => i.reviewStatus === o.value) }))
    ]),
    renderFilterSelect('Contenido', 'comicContent', [
      { value: 'all', label: 'Todos' },
      ...CONTENT_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => (i.contentStatus || 'guardado') === o.value) }))
    ])
  ];

  root.innerHTML = renderToolbar({
    placeholder: 'Buscar cómic, autor, editorial, etiqueta…',
    selects,
    addType: 'comic',
    addLabel: 'Añadir cómic'
  }) + renderItemsCollection(filtered, {
    icon: 'comic',
    title: 'No hay cómics con este filtro',
    desc: 'Añade tu primer cómic de Star Wars o Marvel. Por defecto entra como No leído y puedes cambiar lectura, reseña y contenido con los desplegables.',
    type: 'comic',
    cta: 'Añadir cómic'
  });
}

function renderBooks(root) {
  const all = store.activeItems(store.settings.activeYear).filter((i) => i.type === 'book');
  const count = (fn) => all.filter(fn).length;

  let filtered = all.filter(matchesSearch);
  if (ui.filters.bookSubtype !== 'all') filtered = filtered.filter((i) => (i.bookSubtype || 'novela') === ui.filters.bookSubtype);
  if (ui.filters.bookReading !== 'all') filtered = filtered.filter((i) => i.readingStatus === ui.filters.bookReading);
  if (ui.filters.bookReview !== 'all') filtered = filtered.filter((i) => i.reviewStatus === ui.filters.bookReview);
  if (ui.filters.bookContent !== 'all') filtered = filtered.filter((i) => (i.contentStatus || 'guardado') === ui.filters.bookContent);
  filtered = sortItems(filtered);

  const selects = [
    renderFilterSelect('Tipo', 'bookSubtype', [
      { value: 'all', label: 'Todos', count: all.length },
      ...BOOK_SUBTYPES.map((s) => ({ value: s.value, label: s.label, count: count((i) => (i.bookSubtype || 'novela') === s.value) }))
    ]),
    renderFilterSelect('Lectura', 'bookReading', [
      { value: 'all', label: 'Todos' },
      ...READING_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => i.readingStatus === o.value) }))
    ]),
    renderFilterSelect('Reseña', 'bookReview', [
      { value: 'all', label: 'Todas' },
      ...REVIEW_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => i.reviewStatus === o.value) }))
    ]),
    renderFilterSelect('Contenido', 'bookContent', [
      { value: 'all', label: 'Todos' },
      ...CONTENT_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => (i.contentStatus || 'guardado') === o.value) }))
    ])
  ];

  root.innerHTML = renderToolbar({
    placeholder: 'Buscar novela, libro de arte, guía de estudio…',
    selects,
    addType: 'book',
    addLabel: 'Añadir libro'
  }) + renderItemsCollection(filtered, {
    icon: 'book',
    title: 'Tu biblioteca Star Wars espera',
    desc: 'Registra aquí tus novelas, libros de arte y guías de estudio de Star Wars con sus desplegables de lectura, reseña y contenido.',
    type: 'book',
    cta: 'Añadir libro'
  });
}

function renderMovies(root) {
  const all = store.activeItems(store.settings.activeYear).filter((i) => i.type === 'movie');
  const count = (fn) => all.filter(fn).length;

  let filtered = all.filter(matchesSearch);
  if (ui.filters.movieStatus !== 'all') filtered = filtered.filter((i) => (i.movieStatus || 'por_ver') === ui.filters.movieStatus);
  if (ui.filters.movieReview !== 'all') filtered = filtered.filter((i) => i.reviewStatus === ui.filters.movieReview);
  if (ui.filters.movieContent !== 'all') filtered = filtered.filter((i) => (i.contentStatus || 'guardado') === ui.filters.movieContent);
  filtered = sortItems(filtered);

  const selects = [
    renderFilterSelect('Estado en cine', 'movieStatus', [
      { value: 'all', label: 'Todas', count: all.length },
      ...MOVIE_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => (i.movieStatus || 'por_ver') === o.value) }))
    ]),
    renderFilterSelect('Reseña', 'movieReview', [
      { value: 'all', label: 'Todas' },
      ...REVIEW_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => i.reviewStatus === o.value) }))
    ]),
    renderFilterSelect('Contenido', 'movieContent', [
      { value: 'all', label: 'Todos' },
      ...CONTENT_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count((i) => (i.contentStatus || 'guardado') === o.value) }))
    ])
  ];

  root.innerHTML = renderToolbar({
    placeholder: 'Buscar película, director o cine…',
    selects,
    addType: 'movie',
    addLabel: 'Añadir película'
  }) + renderItemsCollection(filtered, {
    icon: 'film',
    title: 'No hay películas de cine todavía',
    desc: 'Apunta los estrenos que quieres ver en el cine y gestiona su estado, reseña y contenido con los desplegables.',
    type: 'movie',
    cta: 'Añadir película'
  });
}

function getPurchaseCategoryKey(item) {
  if (item.type === 'purchase') return item.purchaseCategory || 'otro';
  if (item.type === 'comic') return 'comic';
  if (item.type === 'book') return item.bookSubtype === 'arte' ? 'arte' : item.bookSubtype === 'estudio' ? 'estudio' : 'libro';
  if (item.type === 'movie') return 'cine';
  return 'otro';
}

function renderPurchases(root) {
  const year = store.settings.activeYear;
  const includeLinked = store.settings.includeLinkedPrices !== false;
  const allYear = store.activeItems(year);

  const purchaseEntries = allYear.filter((i) => {
    if (i.type === 'purchase') return true;
    return includeLinked && i.price !== null && i.price !== undefined && Number(i.price) > 0;
  });

  const totalsByCat = {};
  PURCHASE_CATEGORIES.forEach((c) => (totalsByCat[c.value] = 0));
  purchaseEntries.forEach((i) => {
    const key = getPurchaseCategoryKey(i);
    totalsByCat[key] = (totalsByCat[key] || 0) + (Number(i.price) || 0);
  });
  const total = Object.values(totalsByCat).reduce((a, b) => a + b, 0);

  let filtered = purchaseEntries.filter(matchesSearch);
  if (ui.filters.purchaseCat !== 'all') {
    filtered = filtered.filter((i) => getPurchaseCategoryKey(i) === ui.filters.purchaseCat);
  }
  filtered = sortItems(filtered);

  const breakdownHtml = PURCHASE_CATEGORIES
    .filter((c) => totalsByCat[c.value] > 0)
    .map((c) => {
      const pct = total ? (totalsByCat[c.value] / total) * 100 : 0;
      return `<div style="width:${pct}%;background:${c.color}" title="${c.label}: ${formatEUR(totalsByCat[c.value])}"></div>`;
    }).join('');

  root.innerHTML = `
    <div class="purchase-hero">
      <div class="panel">
        <span class="page-kicker">TOTAL ACUMULADO · ${year}</span>
        <div class="spend-total">${formatEUR(total)}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${purchaseEntries.length} movimiento(s) registrados en tu economía rebelde.</p>
        <div class="cat-bar-stack">${breakdownHtml}</div>
        <div class="cat-legend">
          ${PURCHASE_CATEGORIES.filter((c) => totalsByCat[c.value] > 0).map((c) => `
            <span><i class="cat-dot" style="background:${c.color}"></i>${c.label}: <strong>${formatEUR(totalsByCat[c.value])}</strong></span>
          `).join('')}
        </div>
      </div>

      <div class="panel" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
        <div>
          <h3 class="panel-title" style="margin-bottom:8px">${icon('bag', 18)} Registro de compras</h3>
          <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">Pon el precio manual al comprar cada cómic, libro o entrada y todo suma automáticamente para tu Recap ${year}.</p>
          <label class="switch-row">
            <span>Sumar precios de cómics, libros y pelis</span>
            <input type="checkbox" id="toggleLinkedPrices" ${includeLinked ? 'checked' : ''}>
          </label>
        </div>
        <button type="button" class="btn btn-primary btn-block" data-action="new-item" data-type="purchase">
          ${icon('plus', 16)} Añadir compra manual
        </button>
      </div>
    </div>

    <div class="toolbar">
      <div class="toolbar-top">
        <div class="search-box">
          ${icon('search', 16)}
          <input type="search" class="search-input" id="viewSearchInput" placeholder="Buscar compra o tienda…" value="${esc(ui.search)}">
        </div>
        <select class="select-ctrl" id="viewSortSelect">
          <option value="recent" ${ui.sort === 'recent' ? 'selected' : ''}>Recientes</option>
          <option value="price" ${ui.sort === 'price' ? 'selected' : ''}>Mayor precio</option>
          <option value="title" ${ui.sort === 'title' ? 'selected' : ''}>Título</option>
        </select>
      </div>
      <div class="filter-selects-row" style="max-width:260px">
        ${renderFilterSelect('Categoría', 'purchaseCat', [
          { value: 'all', label: 'Todas', count: purchaseEntries.length },
          ...PURCHASE_CATEGORIES.map((c) => ({ value: c.value, label: c.label, count: purchaseEntries.filter((i) => getPurchaseCategoryKey(i) === c.value).length }))
        ])}
      </div>
    </div>

    ${filtered.length ? `
      <div class="items-list">
        ${filtered.map((item) => {
          const catKey = getPurchaseCategoryKey(item);
          const cat = PURCHASE_CATEGORIES.find((c) => c.value === catKey) || PURCHASE_CATEGORIES[6];
          return `
            <article class="list-card">
              <img class="list-thumb" src="${esc(getCoverSrc(item))}" alt="${esc(item.title)}" data-detail="${esc(item.id)}" loading="lazy">
              <div class="list-main">
                <div class="list-title-row">
                  <strong data-detail="${esc(item.id)}">${esc(item.title)}</strong>
                  <span class="badge badge-other" style="border-color:${cat.color};color:${cat.color}">${esc(cat.label)}</span>
                </div>
                <div class="mini-meta" style="margin-top:4px">
                  ${item.store ? `<span>${esc(item.store)}</span>` : ''}
                  <span>${formatDateES(item.purchaseDate || item.dateAdded)}</span>
                  ${item.type !== 'purchase' ? `<span>· Vinculado desde ${item.type === 'comic' ? 'Cómics' : item.type === 'book' ? 'Libros' : 'Películas'}</span>` : ''}
                </div>
              </div>
              <div class="list-controls">
                <strong style="font-family:var(--font-mono);font-size:19px;color:var(--gold);margin-right:6px">${formatEUR(item.price || 0)}</strong>
                <button type="button" class="tiny-btn" data-edit="${esc(item.id)}" title="Editar">${icon('edit', 15)}</button>
                <button type="button" class="tiny-btn danger" data-delete="${esc(item.id)}" title="Eliminar">${icon('trash', 15)}</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="empty-state">
        <div class="empty-icon">${icon('bag', 26)}</div>
        <h3>Sin compras en esta categoría</h3>
        <p>Añade una compra suelta o pon el precio en cualquier cómic, libro o película de cine.</p>
        <button type="button" class="btn btn-primary" data-action="new-item" data-type="purchase">${icon('plus', 16)} Añadir compra</button>
      </div>
    `}
  `;
}

function renderContent(root) {
  const all = store.activeItems(store.settings.activeYear).filter((i) => i.type !== 'purchase');
  const count = (v) => all.filter((i) => (i.contentStatus || 'guardado') === v).length;

  let filtered = all.filter(matchesSearch);
  if (ui.filters.contentStatus !== 'all') {
    filtered = filtered.filter((i) => (i.contentStatus || 'guardado') === ui.filters.contentStatus);
  }
  filtered = sortItems(filtered);

  root.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-top">
        <div class="search-box">
          ${icon('search', 16)}
          <input type="search" class="search-input" id="viewSearchInput" placeholder="Buscar idea, post, cómic o referencia…" value="${esc(ui.search)}">
        </div>
        <button type="button" class="btn btn-primary" data-action="new-item" data-type="content">
          ${icon('plus', 16)} Nueva idea
        </button>
      </div>
      ${renderFilterChips('Estado de contenido', 'contentStatus', [
        { value: 'all', label: 'Todos', count: all.length },
        ...CONTENT_OPTIONS.map((o) => ({ value: o.value, label: o.label, count: count(o.value) }))
      ])}
    </div>

    ${filtered.length ? `
      <div class="items-list">
        ${filtered.map((item) => `
          <article class="list-card">
            <img class="list-thumb" src="${esc(getCoverSrc(item))}" alt="${esc(item.title)}" data-detail="${esc(item.id)}" loading="lazy">
            <div class="list-main">
              <div class="list-title-row">
                <strong data-detail="${esc(item.id)}">${esc(item.title)}</strong>
                ${getBadgeHTML(item)}
              </div>
              <div class="mini-meta" style="margin-top:4px">
                ${item.subtitle ? `<span>${esc(item.subtitle)}</span>` : ''}
                ${item.link ? `<a href="${esc(item.link)}" target="_blank" rel="noopener" style="color:var(--sky);display:inline-flex;align-items:center;gap:3px">${icon('external', 12)} Enlace</a>` : ''}
              </div>
            </div>
            <div class="list-controls">
              <div class="status-pills" style="width:270px">
                ${CONTENT_OPTIONS.map((opt) => `
                  <button type="button" class="spill ${item.contentStatus === opt.value ? (opt.value === 'revisado' ? 'active-leido' : opt.value === 'quiero_revisar' ? 'active-reseñado' : 'active-no_leido') : ''}" data-quick-content="${esc(item.id)}" data-val="${opt.value}">${opt.label}</button>
                `).join('')}
              </div>
              <button type="button" class="tiny-btn" data-edit="${esc(item.id)}" title="Editar">${icon('edit', 15)}</button>
            </div>
          </article>
        `).join('')}
      </div>
    ` : `
      <div class="empty-state">
        <div class="empty-icon">${icon('bookmark', 26)}</div>
        <h3>Sin ideas en este estado</h3>
        <p>Guarda ideas sueltas para redes sociales o cambia el estado de tus cómics, libros y películas.</p>
        <button type="button" class="btn btn-primary" data-action="new-item" data-type="content">${icon('plus', 16)} Nueva idea</button>
      </div>
    `}
  `;
}

function renderDroides(root) {
  const guests = store.activeGuests();
  root.innerHTML = `
    <section class="droides-hero">
      <span class="droides-badge">${icon('coffee', 14)} PRÓXIMAMENTE · FASE 2</span>
      <h2>Café con Droides</h2>
      <p>Este espacio está reservado para gestionar a los <strong>artistas invitados</strong>, fechas de grabación, preguntas y episodios. Mientras llega la Fase 2, puedes ir apuntando nombres candidatos aquí abajo.</p>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${icon('sparkles', 18)} Lista de posibles invitados</h3>
        <span class="nav-badge">${guests.length}</span>
      </div>
      <form class="guest-form" id="guestForm">
        <input class="input" type="text" id="guestName" placeholder="Nombre del artista / creador" required>
        <input class="input" type="text" id="guestRole" placeholder="Ilustrador, podcast, @usuario…">
        <button type="submit" class="btn btn-primary">${icon('plus', 16)} Apuntar</button>
      </form>
      ${guests.length ? `
        <div class="mini-list">
          ${guests.map((g) => `
            <div class="mini-row">
              <div class="qa-icon qa-gold">${icon('coffee', 17)}</div>
              <div class="mini-info">
                <strong>${esc(g.name)}</strong>
                <div class="mini-meta">${esc(g.role || 'Candidato · Fase 2')}</div>
              </div>
              <button type="button" class="tiny-btn danger" data-delete-guest="${esc(g.id)}" title="Quitar">${icon('trash', 15)}</button>
            </div>
          `).join('')}
        </div>
      ` : `<p style="color:var(--text-muted);font-size:13.5px">Todavía no has apuntado ningún artista invitado.</p>`}
    </section>
  `;
}

function renderRecap(root) {
  const year = store.settings.activeYear;
  const stats = computeRecapStats(store.activeItems(year), year);
  const maxBar = Math.max(...stats.monthlyCounts, 1);

  root.innerHTML = `
    <section class="recap-banner">
      <div>
        <span class="hero-tag">${icon('sparkles', 13)} TU WRAPPED REBELDE</span>
        <h2>Recap ${year} · La Cantina de Tatooine</h2>
        <p>Se actualiza en vivo con cada cómic leído, libro de arte o estudio, película de cine, compra y reseña que registras. A final de año tendrás todo listo para compartirlo.</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-gold btn-lg" data-action="open-wrapped">${icon('sparkles', 18)} Abrir presentación Stories</button>
          <button type="button" class="btn btn-secondary btn-lg" style="background:rgba(255,255,255,0.1);color:#F6EDDC;border-color:rgba(255,255,255,0.22)" data-action="download-recap">${icon('download', 17)} Descargar tarjeta PNG</button>
        </div>
      </div>
      <div style="width:118px;height:118px;color:#F06A28;flex-shrink:0">${REBEL_EMBLEM_SVG}</div>
    </section>

    <section class="recap-stats-grid">
      <div class="recap-stat-card">
        <span class="page-kicker">CÓMICS LEÍDOS</span>
        <div class="rs-num">${stats.comicsReadCount}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.comicsSW} Star Wars · ${stats.comicsMarvel} Marvel · ${stats.comicsOther} Otros</p>
      </div>
      <div class="recap-stat-card">
        <span class="page-kicker">LIBROS STAR WARS</span>
        <div class="rs-num" style="color:var(--sage)">${stats.booksTotal}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.booksNovel} novelas · ${stats.booksArt} arte · ${stats.booksStudy} estudio</p>
      </div>
      <div class="recap-stat-card">
        <span class="page-kicker">PELÍCULAS DE CINE</span>
        <div class="rs-num" style="color:var(--sky)">${stats.moviesWatchedCount}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.moviesPendingCount} por ver · ${stats.avgRating ? `Media ${stats.avgRating.toFixed(1)}★` : 'Sin notas aún'}</p>
      </div>
      <div class="recap-stat-card">
        <span class="page-kicker">INVERSIÓN TOTAL</span>
        <div class="rs-num" style="color:var(--gold)">${formatEUR(stats.totalSpend)}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.biggestPurchase ? `Mayor: ${esc(stats.biggestPurchase.title)} (${formatEUR(stats.biggestPurchase.price)})` : 'Sin compras aún'}</p>
      </div>
      <div class="recap-stat-card">
        <span class="page-kicker">RESEÑAS HECHAS</span>
        <div class="rs-num">${stats.reviewedCount}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.pendingReviewCount} pendientes de reseñar</p>
      </div>
      <div class="recap-stat-card">
        <span class="page-kicker">MES MÁS ACTIVO</span>
        <div class="rs-num" style="font-size:24px;padding-top:8px;color:var(--gold)">${esc(stats.peakMonthLabel)}</div>
        <p style="font-size:13px;color:var(--text-secondary)">${stats.peakMonthCount} registro(s) en ese mes</p>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h3 class="panel-title">Ritmo mensual ${year}</h3>
      </div>
      <div class="month-bars" style="height:150px">
        ${stats.monthlyCounts.map((cnt, idx) => `
          <div class="mbar-col">
            <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-secondary)">${cnt || ''}</span>
            <div class="mbar-track">
              <div class="mbar-fill ${cnt === 0 ? 'zero' : ''}" style="height:${Math.round((cnt / maxBar) * 100)}%"></div>
            </div>
            <span class="mbar-label">${stats.monthsLabels[idx]}</span>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function renderHub(root) {
  const year = store.settings.activeYear;
  root.innerHTML = `
    <div class="hub-grid">
      <button type="button" class="hub-card" data-nav="movies">
        <span class="qa-icon qa-gold">${icon('film', 20)}</span>
        <strong>Películas de cine</strong>
        <small>Por ver, vistas y reseñas</small>
      </button>
      <button type="button" class="hub-card" data-nav="purchases">
        <span class="qa-icon qa-sky">${icon('bag', 20)}</span>
        <strong>Compras</strong>
        <small>Precios € y total ${year}</small>
      </button>
      <button type="button" class="hub-card" data-nav="droides">
        <span class="qa-icon qa-gold">${icon('coffee', 20)}</span>
        <strong>Café con Droides</strong>
        <small>Invitados · Fase 2</small>
      </button>
      <button type="button" class="hub-card" data-nav="recap" style="border-color:var(--gold-border)">
        <span class="qa-icon qa-gold">${icon('sparkles', 20)}</span>
        <strong>Recap ${year}</strong>
        <small>Resumen tipo Wrapped y PNG</small>
      </button>
      <button type="button" class="hub-card" data-nav="settings">
        <span class="qa-icon qa-sage">${icon('cloud', 20)}</span>
        <strong>Nube y ajustes</strong>
        <small>Supabase, copias y tema</small>
      </button>
    </div>
  `;
}

function renderSettings(root) {
  const s = store.settings;
  const isLoggedIn = Boolean(cloudSync.user);
  const totalCount = store.activeItems().length;

  root.innerHTML = `
    <div class="settings-grid">
      <!-- Catálogo Planeta Cómic Star Wars -->
      <section class="settings-card">
        <h3>${icon('book', 20)} Catálogo automático Planeta Cómic</h3>
        <p id="planetaCatalogInfo">Cargando estado del catálogo local…</p>
        <p style="font-size:12.5px;color:var(--text-muted)">Se actualiza solo cada lunes desde <strong>planetadelibros.com</strong> mediante GitHub Actions (libros, novelas, arte, estudio y cómics de Star Wars con sus portadas oficiales).</p>
        <div class="settings-actions">
          <a class="btn btn-primary btn-sm" href="https://github.com/lacantinadetatooine/cantina-tatooine-2027/actions/workflows/sync-planeta.yml" target="_blank" rel="noopener">${icon('refresh', 14)} Actualizar catálogo en GitHub</a>
        </div>
      </section>

      <!-- Cloud Sync (Supabase) -->
      <section class="settings-card">
        <h3>${icon('cloud', 20)} Sincronización en la nube (Supabase)</h3>
        <p>Estado actual: <strong>${isLoggedIn ? `Conectado como ${esc(cloudSync.user.email)}` : cloudSync.isConfigured() ? 'Configurado (falta iniciar sesión)' : 'Modo local (IndexedDB en este dispositivo)'}</strong>${s.lastSyncedAt ? `<br><small style="color:var(--text-muted)">Última sync: ${new Date(s.lastSyncedAt).toLocaleString('es-ES')}</small>` : ''}</p>
        ${cloudSync.lastError ? `<p style="color:var(--danger);font-size:12.5px">${esc(cloudSync.lastError)}</p>` : ''}

        <div class="form-field">
          <label for="sbUrlInput">Supabase Project URL</label>
          <input class="input" id="sbUrlInput" type="url" placeholder="https://tu-proyecto.supabase.co" value="${esc(s.supabaseUrl)}">
        </div>
        <div class="form-field">
          <label for="sbKeyInput">Supabase Anon Public Key</label>
          <input class="input" id="sbKeyInput" type="password" placeholder="eyJhbGciOi..." value="${esc(s.supabaseAnonKey)}">
        </div>
        <div class="settings-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="saveSupabaseCfgBtn">Guardar conexión</button>
          ${cloudSync.isConfigured() ? `<button type="button" class="btn btn-ghost btn-sm" id="clearSupabaseCfgBtn">Desconectar</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" id="copySchemaBtn">${icon('copy', 14)} Copiar schema.sql</button>
        </div>

        ${cloudSync.isConfigured() ? `
          <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:4px;display:flex;flex-direction:column;gap:9px">
            ${isLoggedIn ? `
              <div class="settings-actions">
                <button type="button" class="btn btn-primary" id="syncNowBtn">${icon('refresh', 16)} Sincronizar ahora</button>
                <button type="button" class="btn btn-ghost-danger btn-sm" id="sbSignOutBtn">Cerrar sesión</button>
              </div>
            ` : `
              <div class="form-grid">
                <div class="form-field">
                  <label for="authEmail">Email</label>
                  <input class="input" id="authEmail" type="email" placeholder="tu@email.com">
                </div>
                <div class="form-field">
                  <label for="authPassword">Contraseña</label>
                  <input class="input" id="authPassword" type="password" placeholder="••••••••">
                </div>
              </div>
              <div class="settings-actions">
                <button type="button" class="btn btn-primary btn-sm" id="sbSignInBtn">Entrar</button>
                <button type="button" class="btn btn-secondary btn-sm" id="sbSignUpBtn">Crear cuenta</button>
                <button type="button" class="btn btn-ghost btn-sm" id="sbMagicBtn">Enlace mágico</button>
              </div>
            `}
          </div>
        ` : `
          <ol class="steps-list">
            <li>Crea un proyecto gratis en <strong>supabase.com</strong>.</li>
            <li>Pega <code>supabase/schema.sql</code> en el SQL Editor y ejecútalo.</li>
            <li>Copia aquí tu <em>Project URL</em> y tu <em>anon public key</em>.</li>
          </ol>
        `}
      </section>

      <!-- Account-to-account Transfer & Backup -->
      <section class="settings-card">
        <h3>${icon('download', 20)} Traspaso de cuenta y copias</h3>
        <p>Tienes <strong>${totalCount} registros</strong> guardados. Exporta una copia completa en <code>.json</code> (incluye portadas subidas y notas) para pasar tus datos de una cuenta a otra o a otro móvil en segundos.</p>
        <div class="settings-actions">
          <button type="button" class="btn btn-primary" id="exportJsonBtn">${icon('download', 16)} Exportar copia (.json)</button>
          <button type="button" class="btn btn-secondary" id="exportCsvBtn">${icon('download', 16)} Exportar tabla (.csv)</button>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:12px">
          <label style="display:block;font-size:12px;font-weight:700;color:var(--text-secondary);margin-bottom:8px">Importar copia desde otra cuenta (.json)</label>
          <div class="settings-actions">
            <label class="btn btn-secondary btn-sm" style="cursor:pointer">
              ${icon('upload', 15)} Fusionar datos
              <input type="file" accept=".json,application/json" id="importMergeInput" hidden>
            </label>
            <label class="btn btn-ghost-danger btn-sm" style="cursor:pointer">
              ${icon('upload', 15)} Reemplazar todo
              <input type="file" accept=".json,application/json" id="importReplaceInput" hidden>
            </label>
          </div>
        </div>
      </section>

      <!-- Theme, Holograms & Goals -->
      <section class="settings-card">
        <h3>${icon('palette', 20)} Hologramas, tema y objetivos ${s.activeYear}</h3>
        <div class="settings-actions">
          <button type="button" class="btn ${s.theme === 'dark' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-set-theme="dark">${icon('moon', 15)} Fulcrum Noche</button>
          <button type="button" class="btn ${s.theme === 'light' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-set-theme="light">${icon('sun', 15)} Fulcrum Día</button>
        </div>
        <label class="switch-row">
          <span>Convertir todas las portadas en hologramas</span>
          <input type="checkbox" id="toggleHoloModeSetting" ${s.hologramMode !== false ? 'checked' : ''}>
        </label>
        <label class="switch-row">
          <span>Giro 3D automático (al pausar vuelve al frontal)</span>
          <input type="checkbox" id="toggleHoloSpinSetting" ${s.hologramSpin !== false ? 'checked' : ''}>
        </label>
        <div class="form-grid" style="margin-top:6px">
          <div class="form-field">
            <label>Meta cómics</label>
            <input class="input" type="number" min="1" id="goalComics" value="${s.goals.comics}">
          </div>
          <div class="form-field">
            <label>Meta libros</label>
            <input class="input" type="number" min="1" id="goalBooks" value="${s.goals.books}">
          </div>
          <div class="form-field">
            <label>Meta películas de cine</label>
            <input class="input" type="number" min="1" id="goalMovies" value="${s.goals.movies}">
          </div>
        </div>
        <div class="settings-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="saveGoalsBtn">Guardar metas</button>
        </div>
      </section>

      <!-- Install on Mobile & Demo Data -->
      <section class="settings-card">
        <h3>${icon('smartphone', 20)} Instalar en el móvil (PWA)</h3>
        <p>Puedes llevar La Cantina de Tatooine como app nativa en tu teléfono sin pasar por tiendas.</p>
        ${ui.deferredInstallPrompt ? `<button type="button" class="btn btn-gold" id="installPwaBtn">${icon('download', 16)} Instalar app ahora</button>` : ''}
        <ul class="steps-list">
          <li><strong>Android (Chrome):</strong> menú ⋮ → <em>Instalar aplicación</em>.</li>
          <li><strong>iPhone (Safari):</strong> botón <em>Compartir</em> → <em>Añadir a pantalla de inicio</em>.</li>
        </ul>
        <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:auto" class="settings-actions">
          ${store.hasDemoItems()
            ? `<button type="button" class="btn btn-ghost-danger btn-sm" id="settingsClearDemoBtn">Borrar registros de ejemplo</button>`
            : `<button type="button" class="btn btn-ghost btn-sm" id="settingsLoadDemoBtn">Cargar registros de ejemplo</button>`}
        </div>
      </section>
    </div>
  `;
}

// ==========================================================================
// MODALS (CREATE / EDIT / DETAIL / YEAR PICKER)
// ==========================================================================

function openModal(html) {
  const backdrop = document.getElementById('modalBackdrop');
  const sheet = document.getElementById('modalSheet');
  if (!backdrop || !sheet) return;
  sheet.innerHTML = html;
  backdrop.classList.remove('hidden');
  backdrop.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  const backdrop = document.getElementById('modalBackdrop');
  const sheet = document.getElementById('modalSheet');
  if (!backdrop || !sheet) return;
  backdrop.classList.add('hidden');
  backdrop.setAttribute('aria-hidden', 'true');
  sheet.innerHTML = '';
}

function openItemFormModal(existing = null, defaultType = 'comic') {
  const isEdit = Boolean(existing);
  const state = {
    type: existing?.type || defaultType,
    coverMode: existing?.coverSource === 'upload' ? 'upload' : 'url',
    coverUrl: existing?.coverUrl || '',
    coverSource: existing?.coverSource || null,
    rating: Number(existing?.rating) || 0,
    readingStatus: existing?.readingStatus || 'no_leido',
    reviewStatus: existing?.reviewStatus || 'no_reseña',
    movieStatus: existing?.movieStatus || 'por_ver',
    contentStatus: existing?.contentStatus || 'guardado'
  };

  function renderForm() {
    const t = state.type;
    const isComic = t === 'comic';
    const isBook = t === 'book';
    const isMovie = t === 'movie';
    const isPurchase = t === 'purchase';
    const isContent = t === 'content';

    openModal(`
      <div class="modal-head">
        <h2 id="modalTitle">${isEdit ? 'Editar registro' : 'Nuevo registro'}</h2>
        <button type="button" class="icon-btn" id="modalCloseBtn" aria-label="Cerrar">${icon('x', 18)}</button>
      </div>
      <form class="modal-body" id="itemForm">
        ${!isEdit ? `
          <div class="type-selector" role="tablist">
            <button type="button" class="type-tab ${isComic ? 'active' : ''}" data-pick-type="comic">${icon('comic', 17)} Cómic</button>
            <button type="button" class="type-tab ${isBook ? 'active' : ''}" data-pick-type="book">${icon('book', 17)} Libro</button>
            <button type="button" class="type-tab ${isMovie ? 'active' : ''}" data-pick-type="movie">${icon('film', 17)} Peli cine</button>
            <button type="button" class="type-tab ${isPurchase ? 'active' : ''}" data-pick-type="purchase">${icon('bag', 17)} Compra</button>
          </div>
        ` : ''}

        ${(isComic || isBook) ? `
          <!-- Instant Visual Picker: Planeta Cómic Star Wars Catalog + Online Search -->
          <div class="lookup-box">
            <div class="lookup-head">${icon('sparkles', 14)} Buscador visual (Planeta Cómic · sin copiar URL)</div>
            <div class="lookup-row">
              <input class="input" type="text" id="lookupQueryInput" placeholder="Escribe título o autor (ej: Honor, Máscara, Vader, Andor…)">
              <button type="button" class="btn btn-primary btn-sm" id="lookupRunBtn" style="height:40px">${icon('search', 14)} Buscar</button>
            </div>
            <div class="lookup-note" id="lookupStatus">Marca una o varias portadas (ideal para colecciones enteras) y añádelas todas de golpe.</div>
            <div class="lookup-batch-bar hidden" id="lookupBatchBar"></div>
            <div class="lookup-results hidden" id="lookupResults"></div>
          </div>
        ` : ''}

        <!-- Cover picker (URL or Upload) -->
        <div class="cover-picker">
          <div class="cover-preview" id="coverPreviewBox">
            ${state.coverUrl ? `<img src="${esc(state.coverUrl)}" alt="Vista previa">` : icon('image', 28)}
          </div>
          <div class="cover-controls">
            <div class="segmented-toggle" style="align-self:flex-start">
              <button type="button" class="${state.coverMode === 'url' ? 'active' : ''}" data-cover-mode="url">${icon('link', 14)} URL internet</button>
              <button type="button" class="${state.coverMode === 'upload' ? 'active' : ''}" data-cover-mode="upload">${icon('upload', 14)} Subir foto</button>
            </div>
            ${state.coverMode === 'url' ? `
              <input class="input" type="url" id="fCoverUrl" placeholder="Pega URL directa de la imagen o pulsa Ctrl+V con una foto copiada" value="${esc(state.coverSource === 'url' ? state.coverUrl : '')}">
              <small style="font-size:11.5px;color:var(--text-muted)" id="coverHint">Tip: clic derecho → «Copiar imagen» en la web y pulsa <strong>Ctrl+V</strong> aquí.</small>
            ` : `
              <label class="drop-zone" id="coverDropZone">
                <strong>Toca para elegir foto</strong>, arrástrala o pulsa Ctrl+V
                <input type="file" accept="image/*" id="fCoverFile" hidden>
              </label>
              <small style="font-size:11.5px;color:var(--text-muted)" id="coverHint">${cloudSync.user ? 'Se subirá a tu nube Supabase.' : 'Se comprimirá y guardará en tu dispositivo.'}</small>
            `}
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${(isComic || isBook) ? `<button type="button" class="btn btn-sm btn-secondary" id="findCoverImagesBtn">${icon('search', 13)} Buscar portada</button>` : ''}
              ${state.coverUrl ? `<button type="button" class="btn btn-sm btn-ghost" id="removeCoverBtn">Quitar portada</button>` : ''}
            </div>
          </div>
        </div>

        <div class="form-grid">
          <div class="form-field full">
            <label for="fTitle">Título *</label>
            <input class="input" id="fTitle" required placeholder="Ej: Star Wars #1, The Art of Andor…" value="${esc(existing?.title || '')}">
          </div>
          <div class="form-field full">
            <label for="fSubtitle">${isMovie ? 'Director / reparto' : isPurchase ? 'Descripción breve' : isContent ? 'Resumen / gancho' : 'Autor / editorial / colección'}</label>
            <input class="input" id="fSubtitle" placeholder="Opcional" value="${esc(existing?.subtitle || '')}">
          </div>

          ${isComic ? `
            <div class="form-field">
              <label for="fUniverse">Categoría / Universo</label>
              <select class="select" id="fUniverse">
                ${COMIC_UNIVERSES.map((u) => `<option value="${u}" ${(existing?.universe || 'Star Wars') === u ? 'selected' : ''}>${u}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${isBook ? `
            <div class="form-field">
              <label for="fBookSubtype">Tipo de libro (Star Wars)</label>
              <select class="select" id="fBookSubtype">
                ${BOOK_SUBTYPES.map((b) => `<option value="${b.value}" ${(existing?.bookSubtype || 'novela') === b.value ? 'selected' : ''}>${b.label}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${isMovie ? `
            <div class="form-field">
              <label for="fCinema">Cine / Sala</label>
              <input class="input" id="fCinema" placeholder="Ej: IMAX, Cinesa…" value="${esc(existing?.cinema || '')}">
            </div>
          ` : ''}

          ${isPurchase ? `
            <div class="form-field">
              <label for="fPurchaseCat">Categoría de compra</label>
              <select class="select" id="fPurchaseCat">
                ${PURCHASE_CATEGORIES.map((c) => `<option value="${c.value}" ${(existing?.purchaseCategory || 'comic') === c.value ? 'selected' : ''}>${c.label}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${isContent ? `
            <div class="form-field">
              <label for="fPlatform">Plataforma</label>
              <select class="select" id="fPlatform">
                ${PLATFORMS.map((p) => `<option value="${p}" ${(existing?.platform || 'Instagram') === p ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="fLink">Enlace (opcional)</label>
              <input class="input" id="fLink" type="url" placeholder="https://…" value="${esc(existing?.link || '')}">
            </div>
          ` : ''}

          ${(isComic || isBook) ? `
            <div class="form-field">
              <label for="fReading">Estado de lectura</label>
              <select class="select" id="fReading">
                ${READING_OPTIONS.map((o) => `<option value="${o.value}" ${state.readingStatus === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${isMovie ? `
            <div class="form-field">
              <label for="fMovieStatus">Estado en cine</label>
              <select class="select" id="fMovieStatus">
                ${MOVIE_STATUS_OPTIONS.map((o) => `<option value="${o.value}" ${state.movieStatus === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          ${(isComic || isBook || isMovie) ? `
            <div class="form-field">
              <label for="fReview">Apartado de reseña</label>
              <select class="select" id="fReview">
                ${REVIEW_OPTIONS.map((o) => `<option value="${o.value}" ${state.reviewStatus === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="fContent">Contenido (para redes)</label>
              <select class="select" id="fContent">
                ${CONTENT_OPTIONS.map((o) => `<option value="${o.value}" ${state.contentStatus === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="form-field">
            <label for="fPrice">Precio manual (€)</label>
            <input class="input" id="fPrice" type="number" step="0.01" min="0" placeholder="Ej: 16.95" value="${existing?.price ?? ''}">
          </div>
          <div class="form-field">
            <label for="fStore">Tienda / origen</label>
            <input class="input" id="fStore" placeholder="Librería, Amazon, Planeta…" value="${esc(existing?.store || '')}">
          </div>

          <div class="form-field">
            <label for="fYear">Temporada / año</label>
            <input class="input" id="fYear" type="number" min="2020" max="2035" value="${existing?.year || store.settings.activeYear}">
          </div>
          <div class="form-field">
            <label for="fDate">Fecha</label>
            <input class="input" id="fDate" type="date" value="${esc(existing?.purchaseDate || existing?.dateAdded || todayISO())}">
          </div>

          ${!isPurchase ? `
            <div class="form-field full">
              <label>Valoración</label>
              <div class="star-picker">
                ${[1, 2, 3, 4, 5].map((n) => `
                  <button type="button" class="star-btn ${state.rating >= n ? 'filled' : ''}" data-star="${n}" aria-label="${n} estrellas">${icon('star', 16)}</button>
                `).join('')}
                ${state.rating ? `<button type="button" class="btn btn-sm btn-ghost" data-star="0">Quitar</button>` : ''}
              </div>
            </div>
          ` : ''}

          <div class="form-field full">
            <label for="fTags">Etiquetas (separadas por comas)</label>
            <input class="input" id="fTags" placeholder="Ej: Canon, Grapa, Tapa dura, Vídeo" value="${esc((existing?.tags || []).join(', '))}">
          </div>
          <div class="form-field full">
            <label for="fNotes">Notas / ideas de reseña</label>
            <textarea class="textarea" id="fNotes" placeholder="Apunta lo que quieras recordar para tus redes o reseña…">${esc(existing?.notes || '')}</textarea>
          </div>
        </div>
      </form>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" id="modalCancelBtn">Cancelar</button>
        <button type="button" class="btn btn-primary" id="modalSaveBtn">${icon('check', 16)} ${isEdit ? 'Guardar cambios' : 'Guardar registro'}</button>
      </div>
    `);

    const sheet = document.getElementById('modalSheet');
    sheet.querySelector('#modalCloseBtn')?.addEventListener('click', closeModal);
    sheet.querySelector('#modalCancelBtn')?.addEventListener('click', closeModal);

    sheet.querySelectorAll('[data-pick-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.type = btn.dataset.pickType;
        renderForm();
      });
    });

    sheet.querySelectorAll('[data-cover-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.coverMode = btn.dataset.coverMode;
        renderForm();
      });
    });

    sheet.querySelector('#removeCoverBtn')?.addEventListener('click', () => {
      state.coverUrl = '';
      state.coverSource = null;
      renderForm();
    });

    sheet.querySelector('#findCoverImagesBtn')?.addEventListener('click', () => {
      const tVal = sheet.querySelector('#fTitle')?.value.trim() || sheet.querySelector('#lookupQueryInput')?.value.trim() || 'Star Wars portada';
      const q = encodeURIComponent(`${tVal} portada`);
      window.open(`https://www.google.com/search?tbm=isch&q=${q}`, '_blank', 'noopener');
    });

    // Visual Catalog Picker with Multi-Select Batch Add (ideal for full collections like all 14 Doctora Aphra!)
    let lookupSeq = 0;
    let debounceTimer = null;
    let currentResults = [];
    const selectedIndices = new Set();

    const applyPickedResult = (picked) => {
      if (!picked) return;
      const titleEl = sheet.querySelector('#fTitle');
      const subEl = sheet.querySelector('#fSubtitle');
      const notesEl = sheet.querySelector('#fNotes');
      const storeEl = sheet.querySelector('#fStore');
      const priceEl = sheet.querySelector('#fPrice');
      const subtypeEl = sheet.querySelector('#fBookSubtype');
      const box = sheet.querySelector('#coverPreviewBox');
      const urlInp = sheet.querySelector('#fCoverUrl');
      const cHint = sheet.querySelector('#coverHint');
      const statusEl = sheet.querySelector('#lookupStatus');
      const resultsEl = sheet.querySelector('#lookupResults');
      const bar = sheet.querySelector('#lookupBatchBar');

      if (titleEl) titleEl.value = picked.title || '';
      if (subEl) subEl.value = picked.subtitle || '';
      if (storeEl) storeEl.value = picked.store || '';
      if (priceEl && picked.price !== null && picked.price !== undefined) priceEl.value = picked.price;
      if (subtypeEl && picked.bookSubtype) subtypeEl.value = picked.bookSubtype;
      if (notesEl) notesEl.value = picked.notes || '';

      if (picked.coverUrl) {
        state.coverUrl = picked.coverUrl;
        state.coverSource = 'url';
        state.coverMode = 'url';
        if (box) box.innerHTML = `<img src="${esc(picked.coverUrl)}" alt="Vista previa">`;
        if (urlInp) urlInp.value = picked.coverUrl;
        if (cHint) cHint.textContent = `Portada oficial cargada desde ${picked.source}.`;
      } else {
        state.coverUrl = '';
        state.coverSource = null;
        if (box) box.innerHTML = icon('image', 28);
        if (urlInp) urlInp.value = '';
        if (cHint) cHint.textContent = 'Sin portada en esta ficha. Usa «Buscar portada» o pega una imagen con Ctrl+V.';
      }

      if (statusEl) {
        statusEl.textContent = `Perfil rellenado desde ${picked.source}. Solo revisa el precio si lo compraste diferente y pulsa Guardar.`;
      }
      if (resultsEl) resultsEl.classList.add('hidden');
      if (bar) bar.classList.add('hidden');
      showToast(picked.coverUrl ? 'Perfil y portada rellenados.' : 'Perfil rellenado (falta portada).', 'sage');
    };

    const updateBatchBar = () => {
      const bar = sheet.querySelector('#lookupBatchBar');
      if (!bar) return;
      if (!currentResults.length) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
      }
      const n = selectedIndices.size;
      const typeLabel = state.type === 'book' ? (n === 1 ? 'libro' : 'libros') : (n === 1 ? 'cómic' : 'cómics');
      bar.classList.remove('hidden');
      bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <strong>${n > 0 ? `${n} seleccionado(s)` : `${currentResults.length} disponible(s)`}</strong>
          <button type="button" class="btn btn-sm btn-ghost" id="lookupSelectAllBtn">${n === currentResults.length ? 'Ninguno' : 'Seleccionar todos'}</button>
          ${n > 0 ? `<button type="button" class="btn btn-sm btn-ghost" id="lookupClearSelBtn">Limpiar</button>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${n === 1 ? `<button type="button" class="btn btn-sm btn-secondary" id="lookupFillOneBtn">Rellenar ficha</button>` : ''}
          ${n > 0 ? `<button type="button" class="btn btn-sm btn-primary" id="lookupAddBatchBtn">${icon('check', 14)} Añadir ${n} ${typeLabel}</button>` : ''}
        </div>
      `;

      bar.querySelector('#lookupSelectAllBtn')?.addEventListener('click', () => {
        if (selectedIndices.size === currentResults.length) selectedIndices.clear();
        else currentResults.forEach((_, idx) => selectedIndices.add(idx));
        sheet.querySelectorAll('.lookup-card').forEach((c) => {
          c.classList.toggle('selected', selectedIndices.has(Number(c.dataset.pickResult)));
        });
        updateBatchBar();
      });

      bar.querySelector('#lookupClearSelBtn')?.addEventListener('click', () => {
        selectedIndices.clear();
        sheet.querySelectorAll('.lookup-card').forEach((c) => c.classList.remove('selected'));
        updateBatchBar();
      });

      bar.querySelector('#lookupFillOneBtn')?.addEventListener('click', () => {
        const firstIdx = Array.from(selectedIndices)[0];
        if (firstIdx !== undefined) applyPickedResult(currentResults[firstIdx]);
      });

      bar.querySelector('#lookupAddBatchBtn')?.addEventListener('click', async () => {
        const pickedList = Array.from(selectedIndices).sort((a, b) => a - b).map((i) => currentResults[i]).filter(Boolean);
        if (!pickedList.length) return;
        const yearVal = Number(sheet.querySelector('#fYear')?.value) || store.settings.activeYear;
        const payloads = pickedList.map((p) => ({
          type: state.type,
          title: p.title,
          subtitle: p.subtitle || '',
          universe: state.type === 'comic' ? 'Star Wars' : 'Star Wars',
          bookSubtype: state.type === 'book' ? (p.bookSubtype || 'novela') : '',
          readingStatus: 'no_leido',
          reviewStatus: 'no_reseña',
          contentStatus: 'guardado',
          price: p.price !== null && p.price !== undefined ? p.price : null,
          store: p.store || 'Planetadelibros',
          year: yearVal,
          dateAdded: todayISO(),
          purchaseDate: p.price ? todayISO() : '',
          notes: p.notes || '',
          link: p.link || '',
          coverUrl: p.coverUrl || '',
          coverSource: p.coverUrl ? 'url' : null
        }));
        await store.addItemsBatch(payloads);
        closeModal();
        showToast(`¡${payloads.length} ${payloads.length === 1 ? 'registro añadido' : 'registros añadidos'} a La Cantina!`, 'sage');
        if (cloudSync.user) cloudSync.syncAll().catch(() => {});
      });
    };

    const renderLookupCards = (results) => {
      const resultsEl = sheet.querySelector('#lookupResults');
      if (!resultsEl) return;
      currentResults = results;
      selectedIndices.clear();
      resultsEl.innerHTML = results.map((r, idx) => `
        <button type="button" class="lookup-card" data-pick-result="${idx}">
          <span class="lookup-check">${icon('check', 13)}</span>
          ${r.coverUrl
            ? `<img class="lookup-card-img" src="${esc(r.coverUrl)}" alt="${esc(r.title)}" loading="lazy">`
            : `<div class="lookup-card-ph">${icon(r.type === 'comic' ? 'comic' : 'book', 22)}</div>`}
          <span class="lookup-card-tag">${esc(r.fromPlanetaCatalog ? (r.price ? `${formatEUR(r.price)}` : 'PLANETA') : r.source.toUpperCase())}</span>
          <strong>${esc(r.title)}</strong>
          <small>${esc(r.subtitle || '')}</small>
        </button>
      `).join('');
      resultsEl.classList.remove('hidden');

      resultsEl.querySelectorAll('[data-pick-result]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.pickResult);
          if (selectedIndices.has(idx)) selectedIndices.delete(idx);
          else selectedIndices.add(idx);
          btn.classList.toggle('selected', selectedIndices.has(idx));
          updateBatchBar();
        });
      });
      updateBatchBar();
    };

    const runCatalogOnly = async (rawQ) => {
      const statusEl = sheet.querySelector('#lookupStatus');
      const resultsEl = sheet.querySelector('#lookupResults');
      if (!statusEl || !resultsEl) return;
      const mySeq = ++lookupSeq;
      const hits = await searchPlanetaCatalog(rawQ, state.type);
      if (mySeq !== lookupSeq || !document.body.contains(resultsEl)) return;
      if (hits.length) {
        const label = state.type === 'book' ? 'libro(s)' : 'cómic(s)';
        statusEl.textContent = `${hits.length} ${label} en el catálogo de Planeta Cómic. Toca la portada que tienes:`;
        renderLookupCards(hits);
      } else {
        resultsEl.classList.add('hidden');
        statusEl.textContent = `No aparece en ${state.type === 'book' ? 'Libros' : 'Cómics'} de Planeta Cómic. Pulsa «Buscar» para ampliar a Google Books y Open Library.`;
      }
    };

    const runLookup = async (rawVal) => {
      const q = String(rawVal ?? sheet.querySelector('#lookupQueryInput')?.value ?? '').trim();
      const statusEl = sheet.querySelector('#lookupStatus');
      const resultsEl = sheet.querySelector('#lookupResults');
      if (!q || !statusEl || !resultsEl) return;

      const mySeq = ++lookupSeq;
      statusEl.textContent = 'Buscando en Planeta Cómic, Google Books y Open Library…';
      resultsEl.classList.add('hidden');
      resultsEl.innerHTML = '';

      try {
        const isUrl = /^https?:\/\//i.test(q);
        const [catalogHits, webRes] = await Promise.all([
          isUrl ? Promise.resolve([]) : searchPlanetaCatalog(q, state.type),
          state.type === 'comic' && !isUrl ? Promise.resolve({ results: [] }) : lookupMediaData(q)
        ]);
        if (mySeq !== lookupSeq || !document.body.contains(resultsEl)) return;

        const seen = new Set();
        const combined = [];
        for (const r of [...catalogHits, ...(webRes.results || [])]) {
          const k = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 34);
          if (seen.has(k)) continue;
          seen.add(k);
          combined.push(r);
        }

        if (!combined.length) {
          statusEl.textContent = `No encontramos resultados para "${q}". Prueba con palabras más cortas o el ISBN.`;
          return;
        }

        statusEl.textContent = `Encontramos ${combined.length} opción(es). Marca las portadas que quieras añadir:`;
        renderLookupCards(combined.slice(0, 60));
      } catch {
        if (mySeq !== lookupSeq || !document.body.contains(statusEl)) return;
        statusEl.textContent = 'No se pudo completar la búsqueda ahora mismo.';
      }
    };

    const lookupBtn = sheet.querySelector('#lookupRunBtn');
    const lookupInput = sheet.querySelector('#lookupQueryInput');
    if (lookupBtn) {
      lookupBtn.addEventListener('click', () => runLookup());
    }
    if (lookupInput) {
      lookupInput.addEventListener('input', () => {
        const val = lookupInput.value.trim();
        if (/^https?:\/\//i.test(val)) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => runCatalogOnly(val), 140);
      });
      lookupInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runLookup();
        }
      });
      lookupInput.addEventListener('paste', () => {
        setTimeout(() => {
          const val = lookupInput.value.trim();
          if (/^https?:\/\//i.test(val)) runLookup(val);
        }, 60);
      });
      // Immediately show latest Planeta Cómic Star Wars catalog covers when opening modal!
      if (!isEdit) runCatalogOnly('');
    }

    // Live URL preview (and auto-detect webpage URLs mistakenly pasted as cover images!)
    const urlInput = sheet.querySelector('#fCoverUrl');
    if (urlInput) {
      urlInput.addEventListener('input', () => {
        const val = urlInput.value.trim();
        state.coverUrl = val;
        state.coverSource = val ? 'url' : null;
        const box = sheet.querySelector('#coverPreviewBox');
        const hint = sheet.querySelector('#coverHint');
        if (!val) {
          box.innerHTML = icon('image', 28);
          hint.textContent = 'Ideal para coger portadas directamente de internet.';
          return;
        }
        // If user pastes a store/page URL (not an image), offer 1-click lookup!
        if (/^https?:\/\//i.test(val) && !isProbablyImageUrl(val) && (isComic || isBook)) {
          box.innerHTML = icon('link', 24);
          hint.innerHTML = 'Parece el enlace de una página, no una imagen directa. <button type="button" id="redirectToLookupBtn" style="color:var(--rebel);font-weight:700;text-decoration:underline;cursor:pointer">Buscar datos de este enlace</button>';
          hint.querySelector('#redirectToLookupBtn')?.addEventListener('click', () => {
            if (lookupInput) lookupInput.value = val;
            urlInput.value = '';
            state.coverUrl = '';
            state.coverSource = null;
            runLookup(val);
          });
          return;
        }
        const img = new Image();
        img.onload = () => {
          box.innerHTML = `<img src="${esc(val)}" alt="Vista previa">`;
          hint.textContent = 'Portada cargada correctamente.';
        };
        img.onerror = () => {
          box.innerHTML = icon('image', 28);
          if ((isComic || isBook) && /^https?:\/\//i.test(val)) {
            hint.innerHTML = 'No es un enlace directo de imagen. <button type="button" id="redirectToLookupBtn" style="color:var(--rebel);font-weight:700;text-decoration:underline;cursor:pointer">Buscar datos del libro</button>';
            hint.querySelector('#redirectToLookupBtn')?.addEventListener('click', () => {
              if (lookupInput) lookupInput.value = val;
              urlInput.value = '';
              state.coverUrl = '';
              state.coverSource = null;
              runLookup(val);
            });
          } else {
            hint.textContent = 'No se pudo cargar esa imagen. Comprueba el enlace directo.';
          }
        };
        img.src = val;
      });
    }

    // Upload image file (click or drag & drop)
    const handleFile = async (file) => {
      if (!file || !file.type.startsWith('image/')) {
        showToast('Selecciona un archivo de imagen válido.', 'error');
        return;
      }
      const hint = sheet.querySelector('#coverHint');
      if (hint) hint.textContent = 'Procesando imagen…';
      try {
        const res = await cloudSync.uploadCoverImage(file);
        state.coverUrl = res.url;
        state.coverSource = 'upload';
        // Update preview in-place so auto-filled title/author/store are NOT wiped!
        const box = sheet.querySelector('#coverPreviewBox');
        if (box) box.innerHTML = `<img src="${esc(res.url)}" alt="Vista previa">`;
        if (hint) hint.textContent = res.storage === 'supabase' ? 'Portada subida a tu nube Supabase.' : 'Portada pegada y optimizada en tu dispositivo.';
        showToast(res.storage === 'supabase' ? 'Portada subida a tu nube Supabase.' : 'Portada añadida.', 'sage');
      } catch {
        showToast('No se pudo procesar la imagen.', 'error');
      }
    };

    const fileInput = sheet.querySelector('#fCoverFile');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => handleFile(e.target.files?.[0]));
    }
    const dz = sheet.querySelector('#coverDropZone');
    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        handleFile(e.dataTransfer?.files?.[0]);
      });
    }

    // Paste copied image directly from clipboard (Ctrl+V) inside modal!
    const formEl = sheet.querySelector('#itemForm');
    if (formEl) {
      formEl.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const it of items) {
          if (it.type && it.type.startsWith('image/')) {
            const file = it.getAsFile();
            if (file) {
              e.preventDefault();
              handleFile(file);
              return;
            }
          }
        }
      });
    }

    // Status dropdowns inside modal
    sheet.querySelector('#fReading')?.addEventListener('change', (e) => { state.readingStatus = e.target.value; });
    sheet.querySelector('#fMovieStatus')?.addEventListener('change', (e) => { state.movieStatus = e.target.value; });
    sheet.querySelector('#fReview')?.addEventListener('change', (e) => { state.reviewStatus = e.target.value; });
    sheet.querySelector('#fContent')?.addEventListener('change', (e) => { state.contentStatus = e.target.value; });

    // Stars
    sheet.querySelectorAll('[data-star]').forEach((b) => {
      b.addEventListener('click', () => {
        state.rating = Number(b.dataset.star);
        sheet.querySelectorAll('.star-btn').forEach((s) => {
          s.classList.toggle('filled', Number(s.dataset.star) <= state.rating);
        });
      });
    });

    // Save
    sheet.querySelector('#modalSaveBtn')?.addEventListener('click', async () => {
      const title = sheet.querySelector('#fTitle').value.trim();
      if (!title) {
        showToast('Escribe un título para guardar.', 'error');
        sheet.querySelector('#fTitle').focus();
        return;
      }

      const rawPrice = sheet.querySelector('#fPrice')?.value;
      const tagsRaw = sheet.querySelector('#fTags')?.value || '';
      const dateVal = sheet.querySelector('#fDate')?.value || todayISO();

      const payload = {
        type: state.type,
        title,
        subtitle: sheet.querySelector('#fSubtitle')?.value.trim() || '',
        universe: sheet.querySelector('#fUniverse')?.value || 'Star Wars',
        bookSubtype: sheet.querySelector('#fBookSubtype')?.value || 'novela',
        cinema: sheet.querySelector('#fCinema')?.value.trim() || '',
        purchaseCategory: sheet.querySelector('#fPurchaseCat')?.value || 'otro',
        platform: sheet.querySelector('#fPlatform')?.value || 'Instagram',
        link: sheet.querySelector('#fLink')?.value.trim() || '',
        readingStatus: state.readingStatus,
        reviewStatus: state.reviewStatus,
        movieStatus: state.movieStatus,
        contentStatus: state.contentStatus,
        price: rawPrice !== '' ? Number(rawPrice) : null,
        store: sheet.querySelector('#fStore')?.value.trim() || '',
        year: Number(sheet.querySelector('#fYear')?.value) || store.settings.activeYear,
        dateAdded: existing?.dateAdded || dateVal,
        purchaseDate: rawPrice !== '' ? dateVal : (existing?.purchaseDate || ''),
        rating: state.rating,
        tags: tagsRaw.split(',').map((x) => x.trim()).filter(Boolean),
        notes: sheet.querySelector('#fNotes')?.value.trim() || '',
        coverUrl: state.coverUrl,
        coverSource: state.coverSource
      };

      if (isEdit) {
        await store.updateItem(existing.id, payload);
        showToast('Registro actualizado.', 'sage');
      } else {
        await store.addItem(payload);
        showToast('Añadido a La Cantina.', 'sage');
      }
      closeModal();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  }

  renderForm();
}

function openDetailModal(item) {
  if (!item) return;
  let localHolo = store.settings.hologramMode !== false;
  let localSpin = store.settings.hologramSpin !== false;

  function renderDetail() {
    const fresh = store.getById(item.id) || item;
    openModal(`
      <div class="modal-head">
        <h2 id="modalTitle">Proyección del registro</h2>
        <button type="button" class="icon-btn" id="modalCloseBtn">${icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="detail-top">
          <div class="detail-holo-wrap" id="detailHoloStage">
            ${renderHoloCoverHTML(fresh, 0, { holo: localHolo, spin: localSpin })}
          </div>
          <div class="detail-meta">
            <div style="display:flex;gap:6px;flex-wrap:wrap">${getBadgeHTML(fresh)}${fresh.price ? `<span class="badge badge-price">${formatEUR(fresh.price)}</span>` : ''}</div>
            <h3>${esc(fresh.title)}</h3>
            ${fresh.subtitle ? `<p style="color:var(--text-secondary);font-size:13.5px">${esc(fresh.subtitle)}</p>` : ''}
            ${fresh.rating ? `<div style="color:var(--gold);font-size:15px">${'★'.repeat(fresh.rating)}${'☆'.repeat(5 - fresh.rating)}</div>` : ''}
            <div style="font-size:12.5px;color:var(--text-muted)">
              ${fresh.store ? `Tienda: ${esc(fresh.store)} · ` : ''}Año ${fresh.year}
              ${fresh.dateFinished ? `<br>Terminado: ${formatDateES(fresh.dateFinished)}` : ''}
            </div>
            <div class="holo-controls-bar" style="margin-top:4px">
              <button type="button" class="holo-chip-btn ${localHolo ? 'active' : ''}" id="detailToggleHoloBtn">${icon('sparkles', 13)} ${localHolo ? 'Holograma ON' : 'Color original'}</button>
              <button type="button" class="holo-chip-btn ${localSpin && localHolo ? 'active' : ''}" id="detailToggleSpinBtn" ${localHolo ? '' : 'disabled'}>${localSpin ? 'Pausar (frontal)' : 'Reanudar giro'}</button>
            </div>
            ${fresh.link ? `<a class="btn btn-sm btn-ghost" style="align-self:flex-start" href="${esc(fresh.link)}" target="_blank" rel="noopener">${icon('external', 14)} Abrir enlace</a>` : ''}
          </div>
        </div>

        ${renderCardReadingAndReview(fresh)}

        ${fresh.tags?.length ? `<div class="filter-row">${fresh.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
        ${fresh.notes ? `<div class="detail-notes">${esc(fresh.notes)}</div>` : ''}
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost-danger btn-sm" id="detailDeleteBtn">${icon('trash', 15)} Eliminar</button>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-secondary btn-sm" id="detailEditBtn">${icon('edit', 15)} Editar</button>
          <button type="button" class="btn btn-primary btn-sm" id="detailDoneBtn">Cerrar</button>
        </div>
      </div>
    `);

    const sheet = document.getElementById('modalSheet');
    sheet.querySelector('#modalCloseBtn')?.addEventListener('click', closeModal);
    sheet.querySelector('#detailDoneBtn')?.addEventListener('click', closeModal);
    sheet.querySelector('#detailToggleHoloBtn')?.addEventListener('click', () => {
      localHolo = !localHolo;
      renderDetail();
    });
    sheet.querySelector('#detailToggleSpinBtn')?.addEventListener('click', () => {
      localSpin = !localSpin;
      // Smoothly pause back to front face without full modal re-render flicker
      const scene = sheet.querySelector('#detailHoloStage .holo-scene');
      const btn = sheet.querySelector('#detailToggleSpinBtn');
      if (scene) {
        scene.classList.toggle('is-spinning', localSpin);
        scene.classList.toggle('is-paused', !localSpin);
      }
      if (btn) {
        btn.classList.toggle('active', localSpin);
        btn.textContent = localSpin ? 'Pausar (frontal)' : 'Reanudar giro';
      }
    });
    sheet.querySelector('#detailEditBtn')?.addEventListener('click', () => {
      openItemFormModal(fresh, fresh.type);
    });
    sheet.querySelector('#detailDeleteBtn')?.addEventListener('click', async () => {
      if (confirm(`¿Eliminar "${fresh.title}"?`)) {
        await store.deleteItem(fresh.id);
        closeModal();
        showToast('Registro eliminado.');
      }
    });
    bindQuickStatusHandlers(sheet, renderDetail);
  }

  renderDetail();
}

function openYearPickerModal() {
  const years = store.getAvailableYears();
  openModal(`
    <div class="modal-head">
      <h2 id="modalTitle">Seleccionar temporada</h2>
      <button type="button" class="icon-btn" id="modalCloseBtn">${icon('x', 18)}</button>
    </div>
    <div class="modal-body">
      <div class="hub-grid">
        ${years.map((y) => `
          <button type="button" class="hub-card" data-pick-year="${y}" style="${Number(store.settings.activeYear) === y ? 'border-color:var(--rebel);background:var(--rebel-soft)' : ''}">
            <strong style="font-family:var(--font-mono);font-size:24px">${y}</strong>
            <small>${store.activeItems(y).length} registros</small>
          </button>
        `).join('')}
      </div>
    </div>
  `);
  const sheet = document.getElementById('modalSheet');
  sheet.querySelector('#modalCloseBtn')?.addEventListener('click', closeModal);
  sheet.querySelectorAll('[data-pick-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.saveSettings({ activeYear: Number(btn.dataset.pickYear) });
      closeModal();
      showToast(`Temporada ${btn.dataset.pickYear} seleccionada.`);
    });
  });
}

// ==========================================================================
// EVENT DELEGATION & BINDINGS
// ==========================================================================

function bindQuickStatusHandlers(container, afterChange = null) {
  container.querySelectorAll('[data-quick-read]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.quickRead;
      const val = btn.dataset.val;
      await store.updateItem(id, { readingStatus: val });
      const lbl = READING_OPTIONS.find((o) => o.value === val)?.label || val;
      showToast(`Lectura: ${lbl}`, val === 'leido' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-quick-review]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.quickReview;
      const val = btn.dataset.val;
      await store.updateItem(id, { reviewStatus: val });
      const lbl = REVIEW_OPTIONS.find((o) => o.value === val)?.label || val;
      showToast(`Reseña: ${lbl}`, val === 'reseñado' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-quick-movie]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.quickMovie;
      const val = btn.dataset.val;
      await store.updateItem(id, { movieStatus: val });
      showToast(val === 'vista' ? 'Película marcada como Vista.' : 'Película marcada Por ver.', val === 'vista' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-quick-content]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.quickContent;
      const val = btn.dataset.val;
      await store.updateItem(id, { contentStatus: val });
      showToast(`Contenido: ${contentStatusLabel(val)}`, val === 'revisado' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  // Dropdown <select> handlers on cards, list rows & detail modal
  container.querySelectorAll('[data-select-read]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = sel.dataset.selectRead;
      const val = sel.value;
      await store.updateItem(id, { readingStatus: val });
      const lbl = READING_OPTIONS.find((o) => o.value === val)?.label || val;
      showToast(`Lectura: ${lbl}`, val === 'leido' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-select-review]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = sel.dataset.selectReview;
      const val = sel.value;
      await store.updateItem(id, { reviewStatus: val });
      const lbl = REVIEW_OPTIONS.find((o) => o.value === val)?.label || val;
      showToast(`Reseña: ${lbl}`, val === 'reseñado' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-select-movie]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = sel.dataset.selectMovie;
      const val = sel.value;
      await store.updateItem(id, { movieStatus: val });
      showToast(val === 'vista' ? 'Película marcada como Vista.' : 'Película marcada Por ver.', val === 'vista' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });

  container.querySelectorAll('[data-select-content]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const id = sel.dataset.selectContent;
      const val = sel.value;
      await store.updateItem(id, { contentStatus: val });
      showToast(`Contenido: ${contentStatusLabel(val)}`, val === 'revisado' ? 'sage' : '');
      if (afterChange) afterChange();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    });
  });
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindViewEvents() {
  const root = document.getElementById('viewRoot');
  if (!root) return;

  root.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) { navigate(navBtn.dataset.nav); return; }

    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const act = actionBtn.dataset.action;
      if (act === 'new-item') openItemFormModal(null, actionBtn.dataset.type || 'comic');
      if (act === 'open-wrapped') openWrappedDeck(computeRecapStats(store.activeItems(store.settings.activeYear), store.settings.activeYear));
      if (act === 'download-recap') {
        downloadRecapPNG(computeRecapStats(store.activeItems(store.settings.activeYear), store.settings.activeYear));
        showToast('Tarjeta Recap PNG descargada.', 'sage');
      }
      return;
    }

    const filterBtn = e.target.closest('[data-filter-key]');
    if (filterBtn) {
      ui.filters[filterBtn.dataset.filterKey] = filterBtn.dataset.filterVal;
      renderCurrentView();
      return;
    }

    const viewModeBtn = e.target.closest('[data-view-mode]');
    if (viewModeBtn) {
      ui.viewMode = viewModeBtn.dataset.viewMode;
      renderCurrentView();
      return;
    }

    const themeBtn = e.target.closest('[data-set-theme]');
    if (themeBtn) {
      store.saveSettings({ theme: themeBtn.dataset.setTheme });
      applyTheme();
      return;
    }

    const detailBtn = e.target.closest('[data-detail]');
    if (detailBtn) {
      const item = store.getById(detailBtn.dataset.detail);
      if (item) openDetailModal(item);
      return;
    }

    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const item = store.getById(editBtn.dataset.edit);
      if (item) openItemFormModal(item, item.type);
      return;
    }

    const delBtn = e.target.closest('[data-delete]');
    if (delBtn) {
      const item = store.getById(delBtn.dataset.delete);
      if (item && confirm(`¿Eliminar "${item.title}"?`)) {
        await store.deleteItem(item.id);
        showToast('Registro eliminado.');
        if (cloudSync.user) cloudSync.syncAll().catch(() => {});
      }
      return;
    }

    const delGuest = e.target.closest('[data-delete-guest]');
    if (delGuest) {
      await store.deleteGuest(delGuest.dataset.deleteGuest);
      showToast('Candidato eliminado.');
      return;
    }

    // Settings buttons
    if (e.target.closest('#saveSupabaseCfgBtn')) {
      const url = document.getElementById('sbUrlInput').value.trim();
      const key = document.getElementById('sbKeyInput').value.trim();
      store.saveSettings({ supabaseUrl: url, supabaseAnonKey: key });
      cloudSync.resetClient();
      if (url && key) {
        try {
          await cloudSync.ensureClient();
          showToast('Conexión Supabase guardada.', 'sage');
        } catch {
          showToast('Configuración guardada, revisa la URL/key.', 'error');
        }
      }
      renderCurrentView();
      return;
    }

    if (e.target.closest('#clearSupabaseCfgBtn')) {
      await cloudSync.signOut();
      store.saveSettings({ supabaseUrl: '', supabaseAnonKey: '', lastSyncedAt: null });
      cloudSync.resetClient();
      showToast('Desconectado de Supabase.');
      return;
    }

    if (e.target.closest('#copySchemaBtn')) {
      try {
        if (!ui.sqlCache) {
          const res = await fetch('./supabase/schema.sql');
          ui.sqlCache = await res.text();
        }
        await navigator.clipboard.writeText(ui.sqlCache);
        showToast('schema.sql copiado al portapapeles.', 'sage');
      } catch {
        showToast('No se pudo copiar automáticamente. Abre supabase/schema.sql en el repo.', 'error');
      }
      return;
    }

    if (e.target.closest('#sbSignInBtn')) {
      const email = document.getElementById('authEmail').value.trim();
      const pw = document.getElementById('authPassword').value;
      try {
        await cloudSync.signIn(email, pw);
        showToast('Sesión iniciada y datos sincronizados.', 'sage');
      } catch (err) {
        showToast(err.message || 'No se pudo iniciar sesión.', 'error');
      }
      return;
    }

    if (e.target.closest('#sbSignUpBtn')) {
      const email = document.getElementById('authEmail').value.trim();
      const pw = document.getElementById('authPassword').value;
      try {
        await cloudSync.signUp(email, pw);
        showToast('Cuenta creada. Revisa tu correo si pide confirmación.', 'sage');
      } catch (err) {
        showToast(err.message || 'Error al crear cuenta.', 'error');
      }
      return;
    }

    if (e.target.closest('#sbMagicBtn')) {
      const email = document.getElementById('authEmail').value.trim();
      try {
        await cloudSync.signInMagicLink(email);
        showToast('Te enviamos un enlace mágico a tu email.', 'sage');
      } catch (err) {
        showToast(err.message || 'Error enviando enlace.', 'error');
      }
      return;
    }

    if (e.target.closest('#sbSignOutBtn')) {
      await cloudSync.signOut();
      showToast('Sesión cerrada.');
      return;
    }

    if (e.target.closest('#syncNowBtn')) {
      const res = await cloudSync.syncAll();
      if (res.ok) showToast(`Sincronizado (${res.count} registros).`, 'sage');
      else showToast(res.reason || 'Error al sincronizar.', 'error');
      return;
    }

    if (e.target.closest('#exportJsonBtn')) {
      downloadFile(`cantina-tatooine-backup-${todayISO()}.json`, store.exportJSON(), 'application/json');
      showToast('Copia completa JSON descargada.', 'sage');
      return;
    }

    if (e.target.closest('#exportCsvBtn')) {
      downloadFile(`cantina-tatooine-${store.settings.activeYear}.csv`, store.exportCSV(store.settings.activeYear), 'text/csv;charset=utf-8');
      showToast('Tabla CSV exportada.', 'sage');
      return;
    }

    if (e.target.closest('#saveGoalsBtn')) {
      store.saveSettings({
        goals: {
          comics: Number(document.getElementById('goalComics').value) || 40,
          books: Number(document.getElementById('goalBooks').value) || 12,
          movies: Number(document.getElementById('goalMovies').value) || 15
        }
      });
      showToast('Objetivos actualizados.', 'sage');
      return;
    }

    if (e.target.closest('#installPwaBtn') && ui.deferredInstallPrompt) {
      ui.deferredInstallPrompt.prompt();
      await ui.deferredInstallPrompt.userChoice;
      ui.deferredInstallPrompt = null;
      renderCurrentView();
      return;
    }

    if (e.target.closest('#settingsClearDemoBtn')) {
      await store.clearDemoItems();
      showToast('Registros de ejemplo eliminados.');
      return;
    }

    if (e.target.closest('#settingsLoadDemoBtn')) {
      await store.loadDemoItems();
      showToast('Registros de ejemplo cargados.', 'sage');
      return;
    }
  });
}

function bindDynamicInputs() {
  const root = document.getElementById('viewRoot');
  if (!root) return;

  bindQuickStatusHandlers(root);

  root.querySelectorAll('[data-select-filter]').forEach((sel) => {
    sel.addEventListener('change', () => {
      ui.filters[sel.dataset.selectFilter] = sel.value;
      renderCurrentView();
    });
  });

  const searchInput = root.querySelector('#viewSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      ui.search = searchInput.value;
      const pos = searchInput.selectionStart;
      renderCurrentView();
      const ref = document.getElementById('viewSearchInput');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(pos, pos);
      }
    });
  }

  const sortSel = root.querySelector('#viewSortSelect');
  if (sortSel) {
    sortSel.addEventListener('change', () => {
      ui.sort = sortSel.value;
      renderCurrentView();
    });
  }

  const linkedToggle = root.querySelector('#toggleLinkedPrices');
  if (linkedToggle) {
    linkedToggle.addEventListener('change', () => {
      store.saveSettings({ includeLinkedPrices: linkedToggle.checked });
    });
  }

  const holoSetToggle = root.querySelector('#toggleHoloModeSetting');
  if (holoSetToggle) {
    holoSetToggle.addEventListener('change', () => {
      store.saveSettings({ hologramMode: holoSetToggle.checked });
      updateHoloHeaderButtons();
    });
  }

  const catInfo = root.querySelector('#planetaCatalogInfo');
  if (catInfo) {
    loadPlanetaCatalog().then((cat) => {
      if (!document.body.contains(catInfo)) return;
      const dateStr = cat.updatedAt ? new Date(cat.updatedAt).toLocaleString('es-ES') : 'Pendiente de primera sincronización';
      catInfo.innerHTML = `<strong>${cat.count} título(s)</strong> disponibles para búsqueda instantánea.<br><small style="color:var(--text-muted)">Última actualización: ${esc(dateStr)}</small>`;
    });
  }

  const spinSetToggle = root.querySelector('#toggleHoloSpinSetting');
  if (spinSetToggle) {
    spinSetToggle.addEventListener('change', () => {
      store.saveSettings({ hologramSpin: spinSetToggle.checked });
      updateHoloHeaderButtons();
    });
  }

  const guestForm = root.querySelector('#guestForm');
  if (guestForm) {
    guestForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = guestForm.querySelector('#guestName').value.trim();
      const role = guestForm.querySelector('#guestRole').value.trim();
      if (!name) return;
      await store.addGuest(name, role);
      showToast('Invitado apuntado para Café con Droides.', 'sage');
    });
  }

  const bindImport = (id, mode) => {
    const inp = root.querySelector(id);
    if (!inp) return;
    inp.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (mode === 'replace' && !confirm('Esto reemplazará tus datos locales actuales por los del archivo. ¿Continuar?')) {
        inp.value = '';
        return;
      }
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const items = Array.isArray(data) ? data : (data.items || []);
        const guests = Array.isArray(data.guests) ? data.guests : [];
        await store.mergeRemoteData(items, guests, mode);
        if (data.goals) store.saveSettings({ goals: data.goals });
        showToast(`Copia importada (${items.length} registros).`, 'sage');
        if (cloudSync.user) cloudSync.syncAll().catch(() => {});
      } catch {
        showToast('El archivo JSON no es válido.', 'error');
      }
      inp.value = '';
    });
  };
  bindImport('#importMergeInput', 'merge');
  bindImport('#importReplaceInput', 'replace');
}

// ==========================================================================
// BOOTSTRAP
// ==========================================================================

async function bootstrap() {
  // Hydrate brand emblems & static icons
  const se = document.getElementById('sidebarEmblem');
  const me = document.getElementById('mobileEmblem');
  if (se) se.innerHTML = REBEL_EMBLEM_SVG;
  if (me) me.innerHTML = REBEL_EMBLEM_SVG;
  document.querySelector('.topbar-settings-btn').innerHTML = icon('settings', 17);
  hydrateIcons(document);

  // Global navigation clicks
  document.querySelectorAll('[data-route]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.route));
  });

  document.getElementById('sidebarAddBtn')?.addEventListener('click', () => {
    const t = ['comic', 'book', 'movie', 'purchase'].includes(ui.route) ? ui.route : 'comic';
    openItemFormModal(null, t);
  });
  document.getElementById('mobileAddBtn')?.addEventListener('click', () => {
    const t = ['comic', 'book', 'movie', 'purchase'].includes(ui.route) ? ui.route : 'comic';
    openItemFormModal(null, t);
  });

  const toggleTheme = () => {
    store.saveSettings({ theme: store.settings.theme === 'dark' ? 'light' : 'dark' });
    applyTheme();
  };
  document.getElementById('themeToggleDesktop')?.addEventListener('click', toggleTheme);
  document.getElementById('themeToggleMobile')?.addEventListener('click', toggleTheme);

  document.getElementById('topbarHoloToggle')?.addEventListener('click', () => {
    const next = !(store.settings.hologramMode !== false);
    store.saveSettings({ hologramMode: next });
    updateHoloHeaderButtons();
    showToast(next ? 'Modo Holograma activado.' : 'Portadas a color original.');
  });

  document.getElementById('topbarSpinToggle')?.addEventListener('click', () => {
    const next = !(store.settings.hologramSpin !== false);
    // Toggle classes in place first so every card smoothly glides back to front face (0deg)!
    document.querySelectorAll('.holo-scene').forEach((sc) => {
      sc.classList.toggle('is-spinning', next && store.settings.hologramMode !== false);
      sc.classList.toggle('is-paused', !next || store.settings.hologramMode === false);
    });
    store.settings = { ...store.settings, hologramSpin: next };
    try {
      localStorage.setItem('cantina_settings_v1', JSON.stringify(store.settings));
    } catch {}
    updateHoloHeaderButtons();
    showToast(next ? 'Giro 3D reanudado.' : 'Giro pausado en vista frontal.');
  });

  document.getElementById('sidebarSyncPill')?.addEventListener('click', () => navigate('settings'));
  document.getElementById('headerSyncBtn')?.addEventListener('click', () => navigate('settings'));
  document.getElementById('yearPickerBtn')?.addEventListener('click', openYearPickerModal);

  document.getElementById('clearDemoBtn')?.addEventListener('click', async () => {
    if (confirm('¿Borrar todos los registros de ejemplo? Podrás empezar limpio con tus propios cómics y libros.')) {
      await store.clearDemoItems();
      showToast('Ejemplos borrados. ¡Listo para tu 2027!');
    }
  });

  // Backdrop click closes modal
  document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    if (ui.route === 'settings') renderCurrentView();
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Subscribe to store & sync changes
  bindViewEvents();
  store.subscribe(() => {
    updateBadgesAndHeader();
    renderCurrentView();
  });
  cloudSync.subscribe(() => {
    updateSyncUI();
    if (ui.route === 'settings') {
      renderCurrentView();
    }
  });

  await store.init();
  applyTheme();

  // Initial route from hash
  const hash = (window.location.hash || '#home').replace('#', '');
  ui.route = ROUTES[hash] ? hash : 'home';
  updateBadgesAndHeader();
  renderCurrentView();

  // Background check if Supabase is already configured
  if (cloudSync.isConfigured()) {
    cloudSync.ensureClient().then(() => {
      updateSyncUI();
      if (cloudSync.user) cloudSync.syncAll().catch(() => {});
    }).catch(() => {});
  }
}

bootstrap();
