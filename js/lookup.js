// Buscador inteligente de libros y cómics (Google Books + Open Library) con extracción de ISBN / título desde URL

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

export function extractHintFromUrl(raw = '') {
  const input = String(raw).trim();
  if (!input) return { kind: 'empty', query: '', isbn: '' };

  // Raw ISBN typed directly (with or without dashes)
  const digits = input.replace(/[-\s]/g, '');
  if (/^(97[89]\d{10}|\d{9}[\dX])$/i.test(digits)) {
    return { kind: 'isbn', query: digits, isbn: digits };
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
    return { kind: 'query', query: input, isbn: '' };
  }

  // Google Books direct volume id
  const gbId = parsed.searchParams.get('id');
  if (parsed.hostname.includes('google.') && gbId) {
    return { kind: 'google_id', query: gbId, isbn: '' };
  }

  // Try ISBN-13 anywhere in URL
  const cleanedPath = decodeURIComponent(parsed.pathname + ' ' + parsed.search).replace(/-/g, '');
  const m13 = cleanedPath.match(ISBN13_RE);
  if (m13) {
    return { kind: 'isbn', query: m13[1], isbn: m13[1] };
  }

  // Amazon ASIN / ISBN-10
  const mAmz = parsed.pathname.match(AMAZON_DP_RE);
  if (mAmz && /^\d{9}[\dX]$/i.test(mAmz[1])) {
    return { kind: 'isbn', query: mAmz[1].toUpperCase(), isbn: mAmz[1].toUpperCase() };
  }

  // Extract readable slug from path (works great for Planetadelibros, Casa del Libro, Amazon, FNAC, Goodreads, etc.)
  const segments = decodeURIComponent(parsed.pathname)
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s.length > 3)
    .filter((s) => !/^(libro|libros|comic|comics|dp|gp|product|ref|es|en|book|show|title|articulo|fichas|comprar|ebook|tapa-dura|tapa-blanda|wiki|p)$/i.test(s))
    .filter((s) => !/^\d{6,}$/.test(s))
    .filter((s) => !/^[0-9a-f-]{20,}$/i.test(s));

  // Pick the most descriptive slug (usually longest with dashes/spaces)
  segments.sort((a, b) => b.length - a.length);
  const best = (segments[0] || '')
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/^\d+[-_]+/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/^(libro|libros|comic|comics|novela|novelas|pelicula|producto|articulo|comprar)\s+/i, '')
    .replace(/\b(tapa dura|tapa blanda|rustica|rústica|edicion|edición|especial|ebook|kindle|isbn)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (best.length >= 3) {
    return { kind: 'slug', query: best, isbn: '' };
  }

  return { kind: 'unknown_url', query: '', isbn: '' };
}

function upgradeGoogleThumb(url = '') {
  if (!url) return '';
  let u = String(url).replace(/^http:\/\//i, 'https://');
  u = u.replace(/&edge=curl/gi, '');
  return u;
}

async function fetchGoogleBooks(hint) {
  let url = '';
  if (hint.kind === 'google_id') {
    url = `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(hint.query)}`;
  } else if (hint.kind === 'isbn') {
    url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(hint.isbn)}&maxResults=6`;
  } else {
    url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(hint.query)}&maxResults=6`;
  }

  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  const list = hint.kind === 'google_id' ? [data] : (data.items || []);

  return list
    .filter((item) => item && item.volumeInfo && item.volumeInfo.title)
    .map((item) => {
      const v = item.volumeInfo;
      const authors = Array.isArray(v.authors) ? v.authors.join(', ') : '';
      const pub = v.publisher || '';
      const subtitle = [authors, pub].filter(Boolean).join(' · ');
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
        subtitle,
        coverUrl: cover,
        year: yearMatch ? Number(yearMatch[0]) : null,
        notes: v.description ? String(v.description).replace(/<[^>]+>/g, '').slice(0, 320) : ''
      };
    });
}

async function fetchOpenLibrary(hint) {
  if (hint.kind === 'google_id') return [];
  const q = hint.kind === 'isbn' ? `isbn:${hint.isbn}` : hint.query;
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=title,subtitle,author_name,publisher,cover_i,first_publish_year,isbn`;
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
}

export async function lookupMediaData(rawInput) {
  const hint = extractHintFromUrl(rawInput);
  if (hint.kind === 'empty' || hint.kind === 'unknown_url' || !hint.query) {
    return { hint, results: [] };
  }

  const [gbRes, olRes] = await Promise.allSettled([
    fetchGoogleBooks(hint),
    fetchOpenLibrary(hint)
  ]);

  const combined = [
    ...(gbRes.status === 'fulfilled' ? gbRes.value : []),
    ...(olRes.status === 'fulfilled' ? olRes.value : [])
  ];

  // Deduplicate loosely by lowercase title + prioritize results with cover images
  const seen = new Set();
  const deduped = [];
  for (const r of combined) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 36);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(r);
  }

  deduped.sort((a, b) => (b.coverUrl ? 1 : 0) - (a.coverUrl ? 1 : 0));
  return { hint, results: deduped.slice(0, 8) };
}
