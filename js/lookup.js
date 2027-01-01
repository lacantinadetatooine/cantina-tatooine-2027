// Buscador inteligente de libros y cómics (Google Books + Open Library)
// Extrae ISBN y título desde URLs de tiendas (Amazon, Planetadelibros, Casa del Libro, FNAC, etc.)
// con fallback automático si el ISBN exacto no está indexado.

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif|bmp|svg)(\?.*|#.*)?$/i;
const ISBN13_RE = /(97[89]\d{10})/;
const AMAZON_DP_RE = /\/(?:dp|gp\/product|product)\/([0-9X]{10})/i;

export function isProbablyImageUrl(url = '') {
  const s = String(url).trim();
  if (!s) return false;
  if (s.startsWith('data:image/')) return true;
  if (IMAGE_EXT_RE.test(s)) return true;
  if (/images-na\.ssl-images-amazon|m\.media-amazon\.com\/images|books\.googleusercontent|covers\.openlibrary\.org|cloudfront\.net|gstatic\.com\/images/i.test(s)) {
    return true;
  }
  return false;
}

function extractSlugFromParsedUrl(parsed) {
  const segments = decodeURIComponent(parsed.pathname)
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s.length > 3)
    .filter((s) => !/^(libro|libros|comic|comics|dp|gp|product|ref|es|en|book|show|title|articulo|fichas|comprar|ebook|tapa-dura|tapa-blanda|wiki|p|detail|item)$/i.test(s))
    .filter((s) => !/^\d{6,}$/.test(s))
    .filter((s) => !/^[0-9a-f-]{20,}$/i.test(s));

  segments.sort((a, b) => b.length - a.length);
  const raw = (segments[0] || '')
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/^\d+[-_]+/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/^(libro|libros|comic|comics|novela|novelas|pelicula|producto|articulo|comprar|el libro|la novela)\s+/i, '')
    .replace(/\b(tapa dura|tapa blanda|rustica|rústica|edicion|edición|especial|ebook|kindle|isbn|spanish edition|paperback|hardcover|vol|volumen|num|nº)\b/gi, ' ')
    .replace(/\b(97[89]\d{10})\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return raw.length >= 3 ? raw : '';
}

export function extractHintFromUrl(raw = '') {
  const input = String(raw).trim();
  if (!input) return { kind: 'empty', query: '', slug: '', isbn: '' };

  // Raw ISBN typed directly
  const digits = input.replace(/[-\s]/g, '');
  if (/^(97[89]\d{10}|\d{9}[\dX])$/i.test(digits)) {
    return { kind: 'isbn', query: digits, slug: '', isbn: digits };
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
    return { kind: 'query', query: input, slug: input, isbn: '' };
  }

  // Google Books direct volume id
  const gbId = parsed.searchParams.get('id');
  if (parsed.hostname.includes('google.') && gbId) {
    return { kind: 'google_id', query: gbId, slug: '', isbn: '' };
  }

  // Extract BOTH ISBN and readable slug so we can fall back to slug if ISBN isn't found!
  const cleanedPath = decodeURIComponent(parsed.pathname + ' ' + parsed.search).replace(/-/g, '');
  const m13 = cleanedPath.match(ISBN13_RE);
  const mAmz = parsed.pathname.match(AMAZON_DP_RE);
  const isbn = m13 ? m13[1] : (mAmz && /^\d{9}[\dX]$/i.test(mAmz[1]) ? mAmz[1].toUpperCase() : '');
  const slug = extractSlugFromParsedUrl(parsed);

  // Also check common query params (?q=..., ?k=..., ?keywords=...)
  const qParam = parsed.searchParams.get('q') || parsed.searchParams.get('k') || parsed.searchParams.get('keywords') || '';
  const bestText = slug || qParam.trim();

  if (isbn) {
    return { kind: 'isbn', query: bestText || isbn, slug: bestText, isbn };
  }
  if (bestText) {
    return { kind: 'slug', query: bestText, slug: bestText, isbn: '' };
  }

  return { kind: 'unknown_url', query: '', slug: '', isbn: '' };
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
      url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(q)}&maxResults=6`;
    } else {
      url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6`;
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
        const cover = upgradeGoogleThumb(
          v.imageLinks?.medium ||
          v.imageLinks?.thumbnail ||
          v.imageLinks?.smallThumbnail ||
          ''
        );
        const yearMatch = String(v.publishedDate || '').match(/^\d{4}/);
        return {
          source: 'Google Books',
          title: v.title + (v.subtitle ? `: ${v.subtitle}` : ''),
          subtitle: [authors, pub].filter(Boolean).join(' · '),
          coverUrl: cover,
          year: yearMatch ? Number(yearMatch[0]) : null,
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
    const url = `https://openlibrary.org/search.json?${param}&limit=6&fields=title,subtitle,author_name,publisher,cover_i,first_publish_year,isbn`;
    const res = await fetch(url);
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
          title: d.title + (d.subtitle ? `: ${d.subtitle}` : ''),
          subtitle: [authors, pub].filter(Boolean).join(' · '),
          coverUrl,
          year: d.first_publish_year ? Number(d.first_publish_year) : null,
          notes: ''
        };
      });
  } catch {
    return [];
  }
}

function dedupeAndSort(list) {
  const seen = new Set();
  const out = [];
  for (const r of list) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 38);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  out.sort((a, b) => (b.coverUrl ? 1 : 0) - (a.coverUrl ? 1 : 0));
  return out.slice(0, 8);
}

export async function lookupMediaData(rawInput) {
  const hint = extractHintFromUrl(rawInput);
  if (hint.kind === 'empty' || hint.kind === 'unknown_url') {
    return { hint, results: [] };
  }

  let collected = [];

  // 1. Direct Google Books volume id
  if (hint.kind === 'google_id') {
    collected = await fetchGoogleBooksQuery(hint.query, 'google_id');
    return { hint, results: dedupeAndSort(collected) };
  }

  // 2. Try ISBN first when present (both providers in parallel)
  if (hint.isbn) {
    const [gb, ol] = await Promise.all([
      fetchGoogleBooksQuery(hint.isbn, 'isbn'),
      fetchOpenLibraryQuery(hint.isbn, 'isbn')
    ]);
    collected.push(...gb, ...ol);
  }

  // 3. Fallback to slug / title search if ISBN returned nothing (very common for Spanish editions!)
  if (collected.length === 0 && hint.slug) {
    const [gb, ol] = await Promise.all([
      fetchGoogleBooksQuery(hint.slug, 'query'),
      fetchOpenLibraryQuery(hint.slug, 'query')
    ]);
    collected.push(...gb, ...ol);
  }

  // 4. Progressive trimming if a long slug still returned nothing (keep first 4-5 meaningful words)
  if (collected.length === 0 && hint.slug) {
    const words = hint.slug.split(/\s+/).filter((w) => w.length > 2);
    if (words.length > 4) {
      const shorter = words.slice(0, 4).join(' ');
      const [gb, ol] = await Promise.all([
        fetchGoogleBooksQuery(shorter, 'query'),
        fetchOpenLibraryQuery(shorter, 'query')
      ]);
      collected.push(...gb, ...ol);
    }
  }

  return { hint, results: dedupeAndSort(collected) };
}
