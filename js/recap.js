// Recap / Wrapped 2027: cálculo de métricas anuales, presentación tipo Stories y exportador PNG para redes
import { formatEUR } from './store.js';
import { icon, REBEL_EMBLEM_SVG } from './icons.js';

const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTHS_FULL_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export function computeRecapStats(items, year) {
  const yearItems = items.filter((i) => Number(i.year) === Number(year));
  const comics = yearItems.filter((i) => i.type === 'comic');
  const books = yearItems.filter((i) => i.type === 'book');
  const movies = yearItems.filter((i) => i.type === 'movie');
  const standalonePurchases = yearItems.filter((i) => i.type === 'purchase');
  const contentItems = yearItems.filter((i) => i.type === 'content');

  const comicsRead = comics.filter((c) => c.readingStatus === 'leido');
  const comicsReading = comics.filter((c) => c.readingStatus === 'en_lectura');
  const comicsUnread = comics.filter((c) => c.readingStatus === 'no_leido');
  const comicsSW = comicsRead.filter((c) => (c.universe || 'Star Wars') === 'Star Wars').length;
  const comicsMarvel = comicsRead.filter((c) => c.universe === 'Marvel').length;
  const comicsOther = comicsRead.length - comicsSW - comicsMarvel;

  const booksRead = books.filter((b) => b.readingStatus === 'leido');
  const booksArt = books.filter((b) => b.bookSubtype === 'arte').length;
  const booksStudy = books.filter((b) => b.bookSubtype === 'estudio').length;
  const booksNovel = books.filter((b) => b.bookSubtype === 'novela').length;

  const moviesWatched = movies.filter((m) => m.movieStatus === 'vista');
  const moviesPending = movies.filter((m) => m.movieStatus !== 'vista');

  const reviewedCount = yearItems.filter((i) => i.reviewStatus === 'reseñado').length;
  const pendingReviewCount = yearItems.filter((i) => i.reviewStatus === 'reseñar').length;

  const savedContentCount = yearItems.filter((i) => i.contentStatus === 'guardado').length;
  const toReviewContentCount = yearItems.filter((i) => i.contentStatus === 'quiero_revisar').length;
  const reviewedContentCount = yearItems.filter((i) => i.contentStatus === 'revisado').length;

  // Spending calculation
  const pricedItems = yearItems.filter((i) => i.price !== null && i.price !== undefined && Number(i.price) > 0);
  const totalSpend = pricedItems.reduce((sum, i) => sum + (Number(i.price) || 0), 0);
  const biggestPurchase = pricedItems.reduce((best, cur) => (!best || Number(cur.price) > Number(best.price) ? cur : best), null);

  // Average rating
  const rated = yearItems.filter((i) => Number(i.rating) > 0);
  const avgRating = rated.length ? rated.reduce((s, i) => s + Number(i.rating), 0) / rated.length : 0;

  // Monthly activity (completed items + added items)
  const monthlyCounts = new Array(12).fill(0);
  yearItems.forEach((i) => {
    const dt = i.dateFinished || i.purchaseDate || i.dateAdded;
    if (!dt || dt.length < 7) return;
    const m = Number(dt.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthlyCounts[m] += 1;
  });
  const maxMonthVal = Math.max(...monthlyCounts, 0);
  const peakMonthIdx = maxMonthVal > 0 ? monthlyCounts.indexOf(maxMonthVal) : -1;

  // Favorite comic universe
  let favoriteUniverse = 'Star Wars';
  if (comicsMarvel > comicsSW) favoriteUniverse = 'Marvel';
  else if (comicsSW === comicsMarvel && comicsSW > 0) favoriteUniverse = 'Empate SW / Marvel';

  const activeMonths = monthlyCounts.filter((c) => c > 0).length || 1;
  const avgMonthlySpend = totalSpend / Math.max(1, activeMonths);

  return {
    year,
    totalItems: yearItems.length,
    comicsTotal: comics.length,
    comicsReadCount: comicsRead.length,
    comicsReadingCount: comicsReading.length,
    comicsUnreadCount: comicsUnread.length,
    comicsSW,
    comicsMarvel,
    comicsOther,
    booksTotal: books.length,
    booksReadCount: booksRead.length,
    booksArt,
    booksStudy,
    booksNovel,
    moviesTotal: movies.length,
    moviesWatchedCount: moviesWatched.length,
    moviesPendingCount: moviesPending.length,
    standalonePurchasesCount: standalonePurchases.length,
    contentItemsCount: contentItems.length,
    reviewedCount,
    pendingReviewCount,
    savedContentCount,
    toReviewContentCount,
    reviewedContentCount,
    totalSpend,
    avgMonthlySpend,
    biggestPurchase,
    pricedCount: pricedItems.length,
    avgRating,
    ratedCount: rated.length,
    monthlyCounts,
    monthsLabels: MONTHS_ES,
    peakMonthLabel: peakMonthIdx >= 0 ? MONTHS_FULL_ES[peakMonthIdx] : 'Sin datos aún',
    peakMonthCount: maxMonthVal,
    favoriteUniverse
  };
}

function buildSlides(stats) {
  return [
    {
      bg: 'linear-gradient(155deg, #2A1912 0%, #151C24 52%, #242115 100%)',
      kicker: `LA CANTINA DE TATOOINE · ${stats.year}`,
      emblem: true,
      big: `${stats.year}`,
      title: 'Tu año en la Alianza Rebelde',
      desc: `Has registrado ${stats.totalItems} elementos entre cómics, libros, películas de cine, compras y contenido.`,
      breakdown: [
        { val: stats.comicsReadCount, label: 'Cómics leídos' },
        { val: stats.booksTotal, label: 'Libros SW' }
      ]
    },
    {
      bg: 'linear-gradient(155deg, #331B12 0%, #1B212A 58%, #161C22 100%)',
      kicker: 'SECTOR CÓMICS',
      big: `${stats.comicsReadCount}`,
      title: stats.comicsReadCount === 1 ? 'Cómic leído' : 'Cómics leídos',
      desc: `Universo dominante: ${stats.favoriteUniverse}. Aún tienes ${stats.comicsReadingCount} en lectura y ${stats.comicsUnreadCount} sin empezar.`,
      breakdown: [
        { val: stats.comicsSW, label: 'Star Wars' },
        { val: stats.comicsMarvel, label: 'Marvel' }
      ]
    },
    {
      bg: 'linear-gradient(155deg, #172721 0%, #18212A 60%, #242318 100%)',
      kicker: 'BIBLIOTECA STAR WARS',
      big: `${stats.booksTotal}`,
      title: 'Libros en tu colección',
      desc: `${stats.booksReadCount} ya leídos · una colección pensada para documentar y disfrutar la galaxia.`,
      breakdown: [
        { val: stats.booksArt, label: 'Libros de arte' },
        { val: stats.booksStudy, label: 'Estudio / Ref.' }
      ]
    },
    {
      bg: 'linear-gradient(155deg, #1B2430 0%, #151C24 56%, #2B1F16 100%)',
      kicker: 'PELÍCULAS DE CINE',
      big: `${stats.moviesWatchedCount}`,
      title: stats.moviesWatchedCount === 1 ? 'Película vista en cine' : 'Películas vistas en cine',
      desc: stats.ratedCount
        ? `Tu nota media de la temporada ha sido ${stats.avgRating.toFixed(1)} / 5 estrellas.`
        : `Tienes ${stats.moviesPendingCount} película(s) en cola para ir a las salas.`,
      breakdown: [
        { val: stats.moviesPendingCount, label: 'Por ver' },
        { val: stats.avgRating ? `${stats.avgRating.toFixed(1)}★` : '—', label: 'Nota media' }
      ]
    },
    {
      bg: 'linear-gradient(155deg, #2D2212 0%, #1B2129 58%, #261C15 100%)',
      kicker: 'CRÉDITOS INVERTIDOS',
      big: formatEUR(stats.totalSpend),
      title: 'Tu inversión en la Cantina',
      desc: stats.biggestPurchase
        ? `Mayor compra: ${stats.biggestPurchase.title} (${formatEUR(stats.biggestPurchase.price)}).`
        : 'Añade precios a tus cómics, libros o compras para seguir el total del año.',
      breakdown: [
        { val: formatEUR(stats.avgMonthlySpend), label: 'Media / mes activo' },
        { val: stats.pricedCount, label: 'Con precio' }
      ]
    },
    {
      bg: 'linear-gradient(155deg, #1B2624 0%, #161C22 52%, #2B1D14 100%)',
      kicker: 'RESUMEN PARA REDES',
      emblem: true,
      big: `${stats.reviewedCount}`,
      title: 'Reseñas publicadas',
      desc: `Mes más activo: ${stats.peakMonthLabel}${stats.peakMonthCount ? ` (${stats.peakMonthCount} registros)` : ''}. Te quedan ${stats.pendingReviewCount} por reseñar.`,
      breakdown: [
        { val: stats.reviewedContentCount, label: 'Revisados' },
        { val: stats.toReviewContentCount, label: 'Quiero revisar' }
      ],
      isFinal: true
    }
  ];
}

export function openWrappedDeck(stats) {
  const overlay = document.getElementById('wrappedOverlay');
  if (!overlay) return;

  const slides = buildSlides(stats);
  let index = 0;

  function renderSlide() {
    const s = slides[index];
    overlay.innerHTML = `
      <div class="wrapped-phone" style="background: ${s.bg}">
        <div class="wrapped-progress">
          ${slides.map((_, i) => `<div class="wprog-bar ${i < index ? 'done' : i === index ? 'active' : ''}"><span></span></div>`).join('')}
        </div>
        <button type="button" class="wrapped-close" id="wrappedCloseBtn" aria-label="Cerrar Recap">${icon('x', 18)}</button>

        <div class="wrapped-slide">
          ${s.emblem ? `<div style="width:68px;height:68px;margin:0 auto 4px;color:#F06A28">${REBEL_EMBLEM_SVG}</div>` : ''}
          <div class="wrapped-kicker">${s.kicker}</div>
          <div class="wrapped-big">${s.big}</div>
          <div class="wrapped-title">${s.title}</div>
          <p class="wrapped-desc">${s.desc}</p>
          <div class="wrapped-breakdown">
            ${s.breakdown.map((b) => `<div class="wb-box"><strong>${b.val}</strong><span>${b.label}</span></div>`).join('')}
          </div>
          ${s.isFinal ? `
            <div style="margin-top:12px">
              <button type="button" class="btn btn-gold btn-block" id="downloadRecapCardBtn">
                ${icon('download', 17)}
                <span>Descargar tarjeta PNG (${stats.year})</span>
              </button>
            </div>
          ` : ''}
        </div>

        <div class="wrapped-nav">
          <button type="button" class="btn btn-sm btn-ghost" style="color:#F6EDDC;border-color:rgba(255,255,255,0.22)" id="wrappedPrevBtn" ${index === 0 ? 'disabled' : ''}>
            ${icon('chevronLeft', 16)} Anterior
          </button>
          <span style="font-family:var(--font-mono);font-size:12px;opacity:.75">${index + 1} / ${slides.length}</span>
          <button type="button" class="btn btn-sm btn-primary" id="wrappedNextBtn">
            ${index === slides.length - 1 ? 'Cerrar' : 'Siguiente'} ${index === slides.length - 1 ? '' : icon('chevronRight', 16)}
          </button>
        </div>
      </div>
    `;

    overlay.querySelector('#wrappedCloseBtn')?.addEventListener('click', close);
    overlay.querySelector('#wrappedPrevBtn')?.addEventListener('click', () => {
      if (index > 0) {
        index -= 1;
        renderSlide();
      }
    });
    overlay.querySelector('#wrappedNextBtn')?.addEventListener('click', () => {
      if (index < slides.length - 1) {
        index += 1;
        renderSlide();
      } else {
        close();
      }
    });
    overlay.querySelector('#downloadRecapCardBtn')?.addEventListener('click', () => downloadRecapPNG(stats));
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight' && index < slides.length - 1) {
      index += 1;
      renderSlide();
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      index -= 1;
      renderSlide();
    }
  }

  function close() {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = '';
    document.removeEventListener('keydown', onKey);
  }

  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');
  document.addEventListener('keydown', onKey);
  renderSlide();
}

// Genera una tarjeta PNG vertical (1080×1350) lista para compartir en Instagram / X
export function downloadRecapPNG(stats) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Warm Rebel Alliance Twilight Gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1D1814');
  bg.addColorStop(0.5, '#141B23');
  bg.addColorStop(1, '#1E241C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Twin suns glow
  const g1 = ctx.createRadialGradient(860, 220, 20, 860, 220, 340);
  g1.addColorStop(0, 'rgba(240, 106, 40, 0.36)');
  g1.addColorStop(1, 'rgba(240, 106, 40, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(200, 1140, 20, 200, 1140, 320);
  g2.addColorStop(0, 'rgba(224, 168, 59, 0.28)');
  g2.addColorStop(1, 'rgba(224, 168, 59, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Outer frame
  ctx.strokeStyle = 'rgba(240, 106, 40, 0.42)';
  ctx.lineWidth = 4;
  roundRect(ctx, 48, 48, W - 96, H - 96, 40);
  ctx.stroke();

  // Header kicker
  ctx.fillStyle = '#E0A83B';
  ctx.font = '700 28px ui-monospace, monospace';
  ctx.fillText(`ALIANZA REBELDE · RECAP ${stats.year}`, 100, 150);

  // Title
  ctx.fillStyle = '#F6EDDC';
  ctx.font = '800 66px system-ui, -apple-system, sans-serif';
  ctx.fillText('La Cantina', 100, 240);
  ctx.fillText('de Tatooine', 100, 314);

  ctx.fillStyle = '#B8AA96';
  ctx.font = '500 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Resumen de contenido y lecturas · ${stats.year}`, 100, 372);

  // Stats cards grid (2x3)
  const cards = [
    { label: 'CÓMICS LEÍDOS', value: String(stats.comicsReadCount), sub: `${stats.comicsSW} Star Wars · ${stats.comicsMarvel} Marvel`, color: '#F06A28' },
    { label: 'LIBROS STAR WARS', value: String(stats.booksTotal), sub: `${stats.booksArt} arte · ${stats.booksStudy} estudio`, color: '#5BA375' },
    { label: 'PELÍCULAS DE CINE', value: String(stats.moviesWatchedCount), sub: `${stats.moviesPendingCount} por ver`, color: '#569ED6' },
    { label: 'RESEÑAS HECHAS', value: String(stats.reviewedCount), sub: `${stats.pendingReviewCount} pendientes`, color: '#E0A83B' },
    { label: 'INVERSIÓN TOTAL', value: formatEUR(stats.totalSpend), sub: `${stats.pricedCount} registros con precio`, color: '#F06A28' },
    { label: 'MES MÁS ACTIVO', value: stats.peakMonthLabel.toUpperCase().slice(0, 10), sub: stats.peakMonthCount ? `${stats.peakMonthCount} movimientos` : 'Arrancando', color: '#E0A83B' }
  ];

  const cardW = 420;
  const cardH = 195;
  const gapX = 40;
  const gapY = 34;
  const startX = 100;
  const startY = 440;

  cards.forEach((c, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    ctx.fillStyle = 'rgba(255, 246, 230, 0.06)';
    ctx.strokeStyle = 'rgba(244, 234, 216, 0.16)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, cardW, cardH, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#C9BA9F';
    ctx.font = '700 21px ui-monospace, monospace';
    ctx.fillText(c.label, x + 32, y + 52);

    ctx.fillStyle = c.color;
    ctx.font = '800 58px ui-monospace, monospace';
    ctx.fillText(c.value, x + 32, y + 124);

    ctx.fillStyle = '#B8AA96';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(c.sub, x + 32, y + 164);
  });

  // Footer
  ctx.fillStyle = '#E0A83B';
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText('@lacantinadetatooine · Datapad 2027', 100, 1218);

  const link = document.createElement('a');
  link.download = `recap-cantina-tatooine-${stats.year}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
