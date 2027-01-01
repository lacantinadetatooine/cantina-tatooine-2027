// Buscador inteligente de libros y cómics:
// 1. Si el usuario pega una URL de tienda (Planetadelibros, Casa del Libro, Amazon, FNAC, etc.),
//    intenta leer sus metadatos reales OpenGraph (título, portada oficial y sinopsis) vía Microlink (CORS-safe).
// 2. Consulta Google Books + Open Library (por ISBN y título limpio como respaldo).
// 3. Fallback garantizado: aunque el libro sea una novedad sin indexar, SIEMPRE rellena
//    el título limpio, tienda, editorial probable y subtipo (novela / arte / estudio) desde la propia URL.

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif|bmp|svg)(\?.*|#.*)?$/i;
const ISBN13_RE = /(97[89]\d{10})/;
const AMAZON_DP_RE = /\/(?:dp|gp\/product|product)\/([0-9X]{10})/i;

export function isProbablyImageUrl(url = '') {
  const s = String(url).trim();
  if (!s) return false;
  if (s.startsWith('data:image/')) return true;
  if (IMAGE_EXT_RE.test(s)) return true;
  if (/images-na\.ssl-images-amazon|m\.media-amazon\.com\/images|books\.googleusercontent|covers\.openlibrary\.org|planetadelibros\.com\/usuaris|cloudfront\.net|gstatic\.com\/images|imagessl\.casadellibro|static\.fnac-static/i.test(s)) {
    return true;
  }
  return false;
}

function titleCaseSpanish(str = '') {
  const small = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'en', 'a', 'por', 'para', 'con', 'sin']);
  return str
    .split(/\s+/)
    .map((w, i) => {
      const low = w.toLowerCase();
      if (low === 'nº') return 'nº';
      if (i > 0 && small.has(low)) return low;
      return low.charAt(0).toUpperCase() + low.slice(1);
    })
    .join(' ');
}

function detectStoreAndPublisher(hostname = '') {
  const h = hostname.toLowerCase();
  if (h.includes('planetadelibros')) return { store: 'Planetadelibros', publisher: 'Planeta Cómic' };
  if (h.includes('casadellibro')) return { store: 'Casa del Libro', publisher: '' };
  if (h.includes('fnac')) return { store: 'FNAC', publisher: '' };
  if (h.includes('amazon')) return { store: 'Amazon', publisher: '' };
  if (h.includes('panini')) return { store: 'Panini', publisher: 'Panini' };
  if (h.includes('norma')) return { store: 'Norma Editorial', publisher: 'Norma Editorial' };
  if (h.includes('goodreads')) return { store: 'Goodreads', publisher: '' };
  return { store: '', publisher: '' };
}

function detectBookSubtypeFromText(text = '') {
  const t = text.toLowerCase();
  if (/\b(the art of|art of|libro de arte|arte de|ilustraciones|concept art)\b/.test(t)) return 'arte';
  if (/\b(diccionario visual|enciclopedia|guia|guía|archivos|manual|atlas|estudio|referencia|cronologia|cronología|visual dictionary)\b/.test(t)) return 'estudio';
  if (/\b(novela|libro)\b/.test(t)) return 'novela';
  return '';
}

function extractSlugInfo(parsed) {
  const segments = decodeURIComponent(parsed.pathname)
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s.length > 3)
    .filter((s) => !/^(libro|libros|comic|comics|dp|gp|product|ref|es|en|book|show|title|articulo|fichas|comprar|ebook|tapa-dura|tapa-blanda|wiki|p|detail|item)$/i.test(s))
    .filter((s) => !/^\d{5,}$/.test(s))
    .filter((s) => !/^[0-9a-f-]{20,}$/i.test(s));

  segments.sort((a, b) => b.length - a.length);
  const originalSlug = (segments[0] || '')
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/^\d+[-_]+/, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  const subtypeHint = detectBookSubtypeFromText(originalSlug);

  // Clean display title (keeps "nº 01" nicely formatted!)
  const displayTitle = titleCaseSpanish(
    originalSlug
      .replace(/^(libro|libros|comic|comics|novela|novelas|pelicula|producto|articulo|comprar)\s+/i, '')
      .replace(/\s+(novela|comic|comics|libro|tapa dura|tapa blanda|rustica|rústica|edicion especial|ebook|kindle|spanish edition|paperback|hardcover)$/i, '')
      .replace(/\bn\s+(\d+)\b/gi, 'nº $1')
      .replace(/\b(97[89]\d{10})\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );

  // Cleaner search query (drops issue numbers like "nº 01" for better API matching)
  const searchSlug = originalSlug
    .replace(/^(libro|libros|comic|comics|novela|novelas|pelicula|producto|articulo|comprar)\s+/i, '')
    .replace(/\b(novela|comic|comics|libro|tapa dura|tapa blanda|rustica|rústica|edicion|edición|especial|ebook|kindle|isbn|spanish edition|paperback|hardcover|vol|volumen|num|nº|n\s+\d+)\b/gi, ' ')
    .replace(/\b(97[89]\d{10})\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    displayTitle: displayTitle.length >= 3 ? displayTitle : '',
    searchSlug: searchSlug.length >= 3 ? searchSlug : '',
    subtypeHint
  };
}

export function extractHintFromUrl(raw = '') {
  const input = String(raw).trim();
  if (!input) return { kind: 'empty', query: '', slug: '', displayTitle: '', isbn: '', url: '', store: '', publisher: '', subtypeHint: '' };

  const digits = input.replace(/[-\s]/g, '');
  if (/^(97[89]\d{10}|\d{9}[\dX])$/i.test(digits)) {
    return { kind: 'isbn', query: digits, slug: '', displayTitle: '', isbn: digits, url: '', store: '', publisher: '', subtypeHint: '' };
  }

  let parsed = null;
  if (/^https?:\/\//i.test(input)) {
    try {
      parsed = new URL(input);
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    return { kind: 'query', query: input, slug: input, displayTitle: input, isbn: '', url: '', store: '', publisher: '', subtypeHint: detectBookSubtypeFromText(input) };
  }

  const { store, publisher } = detectStoreAndPublisher(parsed.hostname);
  const gbId = parsed.searchParams.get('id');
  if (parsed.hostname.includes('google.') && gbId) {
    return { kind: 'google_id', query: gbId, slug: '', displayTitle: '', isbn: '', url: input, store: 'Google Books', publisher: '', subtypeHint: '' };
  }

  const cleanedPath = decodeURIComponent(parsed.pathname + ' ' + parsed.search).replace(/-/g, '');
  const m13 = cleanedPath.match(ISBN13_RE);
  const mAmz = parsed.pathname.match(AMAZON_DP_RE);
  const isbn = m13 ? m13[1] : (mAmz && /^\d{9}[\dX]$/i.test(mAmz[1]) ? mAmz[1].toUpperCase() : '');

  const { displayTitle, searchSlug, subtypeHint } = extractSlugInfo(parsed);
  const qParam = parsed.searchParams.get('q') || parsed.searchParams.get('k') || parsed.searchParams.get('keywords') || '';
  const bestText = searchSlug || qParam.trim();

  if (isbn) {
    return { kind: 'isbn', query: bestText || isbn, slug: bestText, displayTitle, isbn, url: input, store, publisher, subtypeHint };
  }
  if (bestText || displayTitle) {
    return { kind: 'slug', query: bestText || displayTitle, slug: bestText, displayTitle, isbn: '', url: input, store, publisher, subtypeHint };
  }
  return { kind: 'url', query: '', slug: '', displayTitle: '', isbn: '', url: input, store, publisher, subtypeHint: '' };
}

function stripFormatTags(title = '') {
  return String(title)
    .replace(/\s*\(\s*(novela|c[oó]mic|manga|tapa dura|tapa blanda|r[uú]stica|bolsillo|edici[oó]n[^)]*|ed\.[^)]*|spanish edition|ebook|kindle|integral|estuche|vol\.?\s*\d+)\s*\)/gi, '')
    .replace(/\s*\[\s*(novela|c[oó]mic|tapa dura|tapa blanda|ebook)\s*\]/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*[:\-–—]\s*$/, '')
    .trim();
}

function parseStoreTitleAndAuthor(rawTitle = '', rawDesc = '', hint = {}) {
  // 1. Remove trailing store branding ("| Planetadelibros", "| Casa del Libro", etc.)
  let t = String(rawTitle || '')
    .replace(/\s*[|·]\s*(planetadelibros|planeta de libros|casa del libro|fnac(\.es)?|amazon(\.es|\.com)?|goodreads|panini|norma.*|el corte ingl[eé]s).*$/i, '')
    .replace(/\s*:\s*Amazon\.es.*$/i, '')
    .replace(/\s*[-–—]\s*Amazon\.es.*$/i, '')
    .trim();

  // Detect subtype BEFORE stripping format tags
  const detectedSubtype = hint.subtypeHint || detectBookSubtypeFromText(t + ' ' + String(rawDesc || ''));

  // 2. Split trailing author from patterns like "Title (novela) - James S. A. Corey"
  let author = '';
  const isKnownBookstore = /planetadelibros|casadellibro|fnac|goodreads|amazon/i.test(hint.url || '');
  const dashParts = t.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    const candidate = dashParts[dashParts.length - 1].trim();
    // Accept initials like "James S. A. Corey", "J. R. R. Tolkien", or 2-4 capitalized words
    const looksLikePerson = /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*\s+){1,4}[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/.test(candidate)
      && !/\b(star wars|novela|volumen|edici[oó]n|tapa|libro|saga|trilog[ií]a|imperio|rep[uú]blica|guerra|alianza|rebelde|jedi|sith)\b/i.test(candidate);
    if (looksLikePerson || (isKnownBookstore && candidate.length >= 4 && candidate.length <= 42 && /^[A-ZÁÉÍÓÚÑ]/.test(candidate) && !/\d/.test(candidate))) {
      author = candidate.replace(/^(por|by)\s+/i, '').trim();
      t = dashParts.slice(0, -1).join(' - ').trim();
    }
  }

  // Also check "Title por Author" / "Title by Author" at the end
  if (!author) {
    const byMatch = t.match(/\s+(?:por|by)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*){1,4})$/);
    if (byMatch) {
      author = byMatch[1].trim();
      t = t.slice(0, byMatch.index).trim();
    }
  }

  // 3. Clean format tags like "(novela)", "(tapa dura)", "(Spanish Edition)" from the title
  t = stripFormatTags(t);

  // 4. Only trust description author when clearly labeled (NOT random "como Timothy Zahn"!)
  if (!author && rawDesc) {
    const desc = String(rawDesc);
    const explicit = desc.match(/(?:autor(?:a)?|escrit[oa]\s+por|written\s+by)\s*[:\-]?\s*([A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*){1,4})/i)
      || desc.match(/^[^.!?]{0,60}\b(?:de|by)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ.]*){1,4})\s*[.,]/);
    if (explicit) {
      const candidate = explicit[1].trim();
      if (!/\b(star wars|planeta|espana|españa|imperio|alianza|jedi)\b/i.test(candidate)) {
        author = candidate;
      }
    }
  }

  return { title: t, author, bookSubtype: detectedSubtype };
}

function isValidCoverImg(u = '') {
  if (!u || !/^https?:\/\//i.test(u)) return false;
  return !/\/logos?\/|logo[-_]|planeta-de-libros-desktop|favicon|sprite|default-cover|\/assets\/images\/|\.svg(\?|$)/i.test(u);
}

async function fetchJsonLinkMeta(hint) {
  if (!hint.url) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://jsonlink.io/api/extract?url=${encodeURIComponent(hint.url)}`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const d = await res.json();
    const coverUrl = (Array.isArray(d.images) && d.images.find((u) => isValidCoverImg(u))) || '';
    const parsed = parseStoreTitleAndAuthor(d.title || hint.displayTitle || '', d.description || '', hint);
    if (!parsed.title && !coverUrl) return null;
    return {
      source: hint.store || 'Enlace web',
      title: parsed.title || hint.displayTitle,
      subtitle: [parsed.author, hint.publisher || ''].filter(Boolean).join(' · '),
      store: hint.store || '',
      coverUrl,
      bookSubtype: parsed.bookSubtype,
      notes: d.description ? String(d.description).slice(0, 320) : '',
      link: hint.url
    };
  } catch {
    return null;
  }
}

async function fetchMicrolinkMeta(hint) {
  if (!hint.url) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(hint.url)}&meta=true`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    const d = json?.data;
    if (!d || (!d.title && !d.image?.url)) return null;

    const parsed = parseStoreTitleAndAuthor(d.title || hint.displayTitle || '', d.description || '', hint);
    // Prefer author parsed directly from the store title ("Title - Author") over noisy meta.author!
    const cleanMetaAuthor = d.author && !/planetadelibros|planeta|casadellibro|fnac|amazon/i.test(d.author) ? d.author.trim() : '';
    const author = parsed.author || cleanMetaAuthor;
    const subtitle = [author, hint.publisher || (d.publisher && !/planetadelibros/i.test(d.publisher) ? d.publisher : '')].filter(Boolean).join(' · ');
    const coverUrl = d.image?.url || '';
    const validCover = isValidCoverImg(coverUrl) ? coverUrl : '';

    if (!parsed.title) return null;
    return {
      source: hint.store || 'Enlace web',
      title: parsed.title,
      subtitle,
      store: hint.store || '',
      coverUrl: validCover,
      bookSubtype: parsed.bookSubtype,
      notes: d.description ? String(d.description).slice(0, 320) : '',
      link: hint.url
    };
  } catch {
    return null;
  }
}

function upgradeGoogleThumb(url = '') {
  if (!url) return '';
  return String(url).replace(/^http:\/\//i, 'https://').replace(/&edge=curl/gi, '');
}

async function fetchGoogleBooksQuery(q, mode = 'query') {
  try {
    let url = '';
    if (mode === 'google_id') {
      url = `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(q)}`;
    } else if (mode === 'isbn') {
      url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(q)}&maxResults=5`;
    } else {
      url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5`;
    }
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const list = mode === 'google_id' ? [data] : (data.items || []);

    return list
      .filter((item) => item && item.volumeInfo && item.volumeInfo.title)
      .map((item) => {
        const v = item.volumeInfo;
        const authors = Array.isArray(v.authors) ? v.authors.join(', ') : '';
        const pub = v.publisher || '';
        return {
          source: 'Google Books',
          title: stripFormatTags(v.title + (v.subtitle ? `: ${v.subtitle}` : '')),
          subtitle: [authors, pub].filter(Boolean).join(' · '),
          coverUrl: upgradeGoogleThumb(v.imageLinks?.medium || v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || ''),
          notes: v.description ? String(v.description).replace(/<[^>]+>/g, '').slice(0, 320) : ''
        };
      });
  } catch {
    return [];
  }
}

async function fetchOpenLibraryQuery(q, mode = 'query') {
  try {
    const param = mode === 'isbn' ? `isbn=${encodeURIComponent(q)}` : `q=${encodeURIComponent(q)}`;
    const res = await fetch(`https://openlibrary.org/search.json?${param}&limit=5&fields=title,subtitle,author_name,publisher,cover_i,first_publish_year,isbn`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.docs || [])
      .filter((d) => d && d.title)
      .map((d) => {
        const authors = Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ') : '';
        const pub = Array.isArray(d.publisher) ? d.publisher[0] : '';
        const coverUrl = d.cover_i
          ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`
          : (Array.isArray(d.isbn) && d.isbn[0] ? `https://covers.openlibrary.org/b/isbn/${d.isbn[0]}-L.jpg` : '');
        return {
          source: 'Open Library',
          title: stripFormatTags(d.title + (d.subtitle ? `: ${d.subtitle}` : '')),
          subtitle: [authors, pub].filter(Boolean).join(' · '),
          coverUrl,
          notes: ''
        };
      });
  } catch {
    return [];
  }
}

function dedupeAndSort(list, queryText = '') {
  const seen = new Set();
  const tokens = String(queryText || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scoreOf = (r) => {
    const hay = `${r.title} ${r.subtitle}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 3;
    }
    if (r.coverUrl) score += 2;
    if (!r.isUrlFallback && r.source && !r.source.includes('desde URL')) score += 1;
    if (/\bstar wars\b/i.test(queryText) && /\bstar wars\b/i.test(r.title)) score += 4;
    return score;
  };

  const out = [];
  for (const r of list) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 38);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...r, _score: scoreOf(r) });
  }
  out.sort((a, b) => b._score - a._score);
  return out.slice(0, 8).map(({ _score, ...rest }) => rest);
}

// ============================================================================
// CATÁLOGO LOCAL DE PLANETA CÓMIC (sincronizado automáticamente vía GitHub Actions)
// ============================================================================
let planetaCatalogCache = null;

function norm(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export async function loadPlanetaCatalog(force = false) {
  if (planetaCatalogCache && !force) return planetaCatalogCache;
  try {
    const res = await fetch('./data/planeta-starwars-catalog.json', { cache: 'no-cache' });
    if (!res.ok) return { updatedAt: null, items: [], count: 0 };
    const data = await res.json();
    planetaCatalogCache = {
      updatedAt: data.updatedAt || null,
      source: data.source || 'Planeta Cómic',
      count: Array.isArray(data.items) ? data.items.length : 0,
      items: Array.isArray(data.items) ? data.items : []
    };
    return planetaCatalogCache;
  } catch {
    return { updatedAt: null, items: [], count: 0 };
  }
}

export async function searchPlanetaCatalog(query = '', typeFilter = null) {
  const cat = await loadPlanetaCatalog();
  const q = norm(query).trim();
  const tokens = q.split(/\s+/).filter((t) => t.length > 1);

  // Strictly separate comics vs books so comics never appear in Libros and vice versa!
  let pool = (typeFilter === 'comic' || typeFilter === 'book')
    ? cat.items.filter((it) => it.type === typeFilter)
    : cat.items;
  if (!tokens.length) {
    // When empty, return latest releases with covers first
    return [...pool]
      .sort((a, b) => (b.coverUrl ? 1 : 0) - (a.coverUrl ? 1 : 0))
      .slice(0, 12)
      .map(mapCatalogEntry);
  }

  const scored = pool.map((it) => {
    const titleN = norm(it.title);
    const authorN = norm(it.author);
    const isbnN = norm(it.isbn);
    const hay = `${titleN} ${authorN} ${isbnN} ${norm(it.synopsis)}`;
    let score = 0;
    let matched = 0;
    for (const t of tokens) {
      if (titleN.includes(t)) { score += 5; matched += 1; }
      else if (authorN.includes(t)) { score += 4; matched += 1; }
      else if (isbnN.includes(t)) { score += 10; matched += 1; }
      else if (hay.includes(t)) { score += 1; matched += 1; }
    }
    if (matched === 0) return null;
    if (matched === tokens.length) score += 6;
    if (it.coverUrl) score += 2;
    if (typeFilter && it.type === typeFilter) score += 2;
    return { it, score };
  }).filter(Boolean);

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 12).map((x) => mapCatalogEntry(x.it));
}

function mapCatalogEntry(it) {
  return {
    source: 'Planeta Cómic',
    title: it.title || '',
    subtitle: [it.author, it.publisher || 'Planeta Cómic'].filter(Boolean).join(' · '),
    store: 'Planetadelibros',
    type: it.type || 'book',
    bookSubtype: it.bookSubtype || '',
    price: it.price !== null && it.price !== undefined ? Number(it.price) : null,
    isbn: it.isbn || '',
    coverUrl: isValidCoverImg(it.coverUrl || '') ? it.coverUrl : '',
    notes: [it.synopsis || '', it.isbn ? `ISBN: ${it.isbn}` : '', it.url ? `Ficha: ${it.url}` : ''].filter(Boolean).join('\n\n'),
    link: it.url || '',
    releaseDate: it.releaseDate || '',
    fromPlanetaCatalog: true
  };
}

export async function lookupMediaData(rawInput) {
  const hint = extractHintFromUrl(rawInput);
  if (hint.kind === 'empty') {
    return { hint, results: [] };
  }

  let collected = [];

  // 1. Direct Google Books volume id
  if (hint.kind === 'google_id') {
    collected = await fetchGoogleBooksQuery(hint.query, 'google_id');
    return { hint, results: dedupeAndSort(collected, hint.query) };
  }

  // 2. When a real webpage URL is pasted, try OpenGraph metadata via Microlink & JsonLink in parallel!
  const tasks = [];
  if (hint.url) {
    tasks.push(fetchMicrolinkMeta(hint).then((m) => (m ? [m] : [])));
    tasks.push(fetchJsonLinkMeta(hint).then((m) => (m ? [m] : [])));
  }

  if (hint.isbn) {
    tasks.push(fetchGoogleBooksQuery(hint.isbn, 'isbn'));
    tasks.push(fetchOpenLibraryQuery(hint.isbn, 'isbn'));
  } else if (hint.slug) {
    tasks.push(fetchGoogleBooksQuery(hint.slug, 'query'));
    tasks.push(fetchOpenLibraryQuery(hint.slug, 'query'));
  }

  const batches = await Promise.all(tasks);
  batches.forEach((b) => collected.push(...b));

  // 3. Fallback: if ISBN returned no catalog matches, try the slug title
  if (hint.isbn && hint.slug && collected.filter((r) => r.coverUrl).length === 0) {
    const [gb, ol] = await Promise.all([
      fetchGoogleBooksQuery(hint.slug, 'query'),
      fetchOpenLibraryQuery(hint.slug, 'query')
    ]);
    collected.push(...gb, ...ol);
  }

  // 4. Last-resort guaranteed URL-based prefill (handles brand-new Spanish releases not in Open Library yet!)
  if (collected.length === 0 && hint.displayTitle) {
    collected.push({
      source: hint.store ? `${hint.store} (desde URL)` : 'Desde el enlace',
      title: hint.displayTitle,
      subtitle: [hint.publisher].filter(Boolean).join(' · '),
      store: hint.store || '',
      coverUrl: '',
      bookSubtype: hint.subtypeHint || '',
      notes: hint.url ? `Enlace original: ${hint.url}` : '',
      link: hint.url || '',
      isUrlFallback: true
    });
  }

  // Make sure every result carries store/subtype/link hints when available
  collected = collected.map((r) => ({
    ...r,
    store: r.store || hint.store || '',
    bookSubtype: r.bookSubtype || hint.subtypeHint || '',
    link: r.link || hint.url || ''
  }));

  return { hint, results: dedupeAndSort(collected, hint.slug || hint.displayTitle || hint.query) };
}
