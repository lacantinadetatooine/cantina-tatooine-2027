#!/usr/bin/env python3
"""
Sincronizador automático del catálogo Star Wars de Planeta Cómic (planetadelibros.com)
usando sitemaps oficiales + extracción JSON-LD/OpenGraph.

Solo usa librería estándar de Python (sin dependencias externas).
Actualiza data/planeta-starwars-catalog.json de forma incremental.
"""

from __future__ import annotations

import concurrent.futures
import datetime as dt
import gzip
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "data" / "planeta-starwars-catalog.json"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9",
    "Accept-Encoding": "gzip, identity",
}

MAX_NEW_DETAILS = int(os.environ.get("MAX_DETAILS", "1200"))
DELAY_SEC = float(os.environ.get("DELAY_SEC", "0.08"))
WORKERS = int(os.environ.get("WORKERS", "6"))

SITEMAP_LOC_RE = re.compile(r"<loc>\s*(https?://[^<\s]+)\s*</loc>", re.I)
BOOK_URL_RE = re.compile(r"^https?://(?:www\.)?planetadelibros\.com/libro-[^?#]*star-wars[^?#]*/\d+/?$", re.I)
BOOK_LINK_HTML_RE = re.compile(r'href=["\'](https?://(?:www\.)?planetadelibros\.com/libro-[^"\'#?]+/\d+|/libro-[^"\'#?]+/\d+)["\']', re.I)
JSON_LD_RE = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.I | re.S)
META_RE = re.compile(r'<meta[^>]+(?:property|name)=["\']([^"\']+)["\'][^>]+content=["\']([^"\']*)["\']', re.I)
META_REV_RE = re.compile(r'<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']([^"\']+)["\']', re.I)


def fetch_bytes(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
        enc = resp.headers.get("Content-Encoding", "").lower()
        if "gzip" in enc or url.lower().endswith(".gz"):
            try:
                data = gzip.decompress(data)
            except Exception:
                pass
        return data


def fetch_text(url: str, timeout: int = 20) -> str:
    return fetch_bytes(url, timeout=timeout).decode("utf-8", errors="replace")


def clean_text(s: str) -> str:
    if not s:
        return ""
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def strip_format_tags(title: str) -> str:
    t = re.sub(
        r"\s*\(\s*(novela|c[oó]mic|manga|tapa dura|tapa blanda|r[uú]stica|bolsillo|"
        r"edici[oó]n[^)]*|ed\.[^)]*|integral|estuche|ebook|vol\.?\s*\d+)\s*\)",
        "",
        title,
        flags=re.I,
    )
    t = re.sub(r"\s*\[\s*(novela|c[oó]mic|tapa dura|tapa blanda|ebook)\s*\]", "", t, flags=re.I)
    return re.sub(r"\s+", " ", t).strip(" :-–—")


def classify_item(title: str, raw_title: str, url: str, description: str) -> tuple[str, str]:
    title_blob = f"{title} {raw_title} {url}".lower()
    if any(k in title_blob for k in ["the art of", "el arte de", "arte en imágenes", "arte en imagenes", "libro de arte", "concept art", "ilustraciones de", "artbook"]):
        return "book", "arte"
    if any(k in title_blob for k in ["diccionario visual", "enciclopedia", "guía ilustrada", "guia ilustrada", "archivos de la", "atlas galáctico", "atlas galactico", "cronología", "cronologia", "manual de", "año a año", "artefactos jedi"]):
        return "book", "estudio"
    if any(k in title_blob for k in ["colorear", "cuentos de", "cuentos para", "dónde está", "donde esta", "dónde están", "donde estan", "libro de actividades", "pegatinas"]):
        return "book", "otros"
    if any(k in title_blob for k in ["(novela)", "-novela/", "la novela", "novela oficial"]):
        return "book", "novela"
    if any(k in title_blob for k in ["cómic", "comic", "grapa", "integral", "tomo marvel", "comics-leyendas", "(leyendas)", "manga", "era de la rebelión", "era de la republica", "era de la república"]):
        return "comic", ""
    # Check description only if title itself wasn't definitive
    desc_l = description.lower()
    if "novela" in desc_l and not any(k in desc_l for k in ["cómic", "comic", "grapa", "viñeta", "recopilatorio", "números"]):
        return "book", "novela"
    return "comic", ""


def extract_meta_map(page_html: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for k, v in META_RE.findall(page_html):
        out[k.lower()] = html.unescape(v).strip()
    for v, k in META_REV_RE.findall(page_html):
        if k.lower() not in out:
            out[k.lower()] = html.unescape(v).strip()
    return out


def parse_json_ld_books(page_html: str) -> list[dict]:
    items: list[dict] = []
    for block in JSON_LD_RE.findall(page_html):
        try:
            data = json.loads(block.strip())
        except Exception:
            continue
        nodes = data if isinstance(data, list) else (data.get("@graph", [data]) if isinstance(data, dict) else [])
        for n in nodes:
            if not isinstance(n, dict):
                continue
            t = str(n.get("@type", ""))
            if any(x in t for x in ["Book", "Product"]):
                items.append(n)
    return items


PORTADA_ABS_RE = re.compile(
    r'https?://(?:www\.)?planetadelibros\.com/usuaris/libros/thumbs/[^"\'\s<>)]+\.(?:webp|jpe?g|png)',
    re.I,
)
PORTADA_REL_RE = re.compile(
    r'(/usuaris/libros/thumbs/[^"\'\s<>)]+\.(?:webp|jpe?g|png))',
    re.I,
)
PORTADA_FOTOS_RE = re.compile(
    r'https?://(?:www\.)?planetadelibros\.com/usuaris/libros/fotos/[^"\'\s<>)]+\.(?:webp|jpe?g|png)',
    re.I,
)


def is_valid_cover_url(url: str) -> bool:
    if not url:
        return False
    low = url.lower()
    if any(bad in low for bad in [
        "/logos/", "logo_", "logo-", "planeta-de-libros-desktop",
        "favicon", "sprite", "default-cover", "/assets/images/", ".svg"
    ]):
        return False
    return low.startswith("http://") or low.startswith("https://")


def pick_best_planeta_cover(page_html: str) -> str:
    candidates: list[str] = []
    candidates.extend(PORTADA_ABS_RE.findall(page_html))
    candidates.extend("https://www.planetadelibros.com" + p for p in PORTADA_REL_RE.findall(page_html))
    candidates.extend(PORTADA_FOTOS_RE.findall(page_html))

    # Deduplicate keeping only real cover images
    unique: list[str] = []
    seen: set[str] = set()
    for c in candidates:
        c = c.replace("\\/", "/").strip()
        if c not in seen and is_valid_cover_url(c):
            seen.add(c)
            unique.append(c)

    if not unique:
        return ""

    def score(u: str) -> int:
        s = 0
        low = u.lower()
        if "portada_" in low:
            s += 100
        if "d_1200_1200" in low:
            s += 50
        elif "d_600" in low or "d_800" in low or "d_900" in low:
            s += 35
        elif "d_310" in low or "d_400" in low:
            s += 20
        if low.endswith(".webp"):
            s += 10
        elif low.endswith(".jpg") or low.endswith(".jpeg"):
            s += 8
        # Prefer cover matching the first path over contraportada/interior
        if "contraportada" in low or "interior" in low or "detalle" in low:
            s -= 80
        return s

    unique.sort(key=score, reverse=True)
    return unique[0]


def parse_book_page(url: str, page_html: str) -> dict | None:
    meta = extract_meta_map(page_html)
    ld_nodes = parse_json_ld_books(page_html)

    id_m = re.search(r"/(\d+)/?$", url)
    pid = id_m.group(1) if id_m else ""

    raw_title = meta.get("og:title", "")
    author = ""
    publisher = "Planeta Cómic"
    isbn = ""
    price = None
    release_date = ""
    cover_url = meta.get("og:image", "")
    description = clean_text(meta.get("og:description") or meta.get("description") or "")

    for n in ld_nodes:
        if n.get("name") and (not raw_title or len(str(n["name"])) < len(raw_title)):
            raw_title = clean_text(str(n["name"]))
        if n.get("isbn"):
            isbn = re.sub(r"[^0-9X]", "", str(n["isbn"]).upper())
        if n.get("image"):
            img = n["image"]
            if isinstance(img, list) and img:
                cover_url = str(img[0])
            elif isinstance(img, str):
                cover_url = img
        if n.get("datePublished"):
            release_date = str(n["datePublished"])[:10]
        if n.get("description") and len(str(n["description"])) > len(description):
            description = clean_text(str(n["description"]))
        if n.get("author") and not author:
            au = n["author"]
            if isinstance(au, list):
                names = [clean_text(a.get("name", "")) if isinstance(a, dict) else clean_text(str(a)) for a in au]
                author = ", ".join(x for x in names if x)
            elif isinstance(au, dict):
                author = clean_text(au.get("name", ""))
            else:
                author = clean_text(str(au))
        if n.get("publisher"):
            pub = n["publisher"]
            pub_name = clean_text(pub.get("name", "")) if isinstance(pub, dict) else clean_text(str(pub))
            if pub_name:
                publisher = pub_name
        offers = n.get("offers")
        if offers and price is None:
            off = offers[0] if isinstance(offers, list) else offers
            if isinstance(off, dict) and off.get("price") is not None:
                try:
                    price = round(float(str(off["price"]).replace(",", ".")), 2)
                except ValueError:
                    pass

    title_clean = re.sub(r"\s*[|·]\s*planetadelibros.*$", "", raw_title, flags=re.I).strip()
    if " - " in title_clean:
        parts = title_clean.split(" - ")
        if not author and len(parts[-1]) <= 48:
            author = clean_text(parts[-1])
            title_clean = " - ".join(parts[:-1]).strip()
        elif author and parts[-1].strip().lower() == author.lower():
            title_clean = " - ".join(parts[:-1]).strip()

    title = strip_format_tags(clean_text(title_clean))
    if not title or "star wars" not in f"{title} {url}".lower():
        return None

    if not isbn:
        m_isbn = re.search(r"97[89][-\s]?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?\d", page_html)
        if m_isbn:
            isbn = re.sub(r"[^0-9]", "", m_isbn.group(0))

    if price is None:
        m_price = re.search(r"(\d{1,3}[.,]\d{2})\s*(?:€|&euro;)", page_html)
        if m_price:
            try:
                val = float(m_price.group(1).replace(",", "."))
                if 1.0 <= val <= 350.0:
                    price = round(val, 2)
            except ValueError:
                pass

    # 1. Always prefer the REAL Planeta de Libros cover image from /usuaris/libros/thumbs/...
    real_cover = pick_best_planeta_cover(page_html)
    if real_cover:
        cover_url = real_cover
    else:
        if cover_url.startswith("//"):
            cover_url = "https:" + cover_url
        elif cover_url.startswith("/"):
            cover_url = "https://www.planetadelibros.com" + cover_url
        if not is_valid_cover_url(cover_url):
            cover_url = ""

    item_type, book_subtype = classify_item(title, raw_title, url, description)

    return {
        "id": f"planeta-{pid}" if pid else f"planeta-{re.sub(r'[^a-z0-9]+', '-', title.lower())[:40]}",
        "title": title,
        "author": author,
        "publisher": publisher or "Planeta Cómic",
        "type": item_type,
        "bookSubtype": book_subtype,
        "isbn": isbn,
        "price": price,
        "releaseDate": release_date,
        "coverUrl": cover_url,
        "synopsis": description[:360],
        "url": url,
    }


def discover_from_sitemaps() -> list[str]:
    roots = []
    try:
        robots = fetch_text("https://www.planetadelibros.com/robots.txt", timeout=15)
        for line in robots.splitlines():
            if line.lower().startswith("sitemap:"):
                sm = line.split(":", 1)[1].strip()
                if sm:
                    roots.append(sm)
        print(f"[robots] Sitemaps encontrados: {len(roots)} -> {roots[:6]}")
    except Exception as exc:
        print(f"[warn] robots.txt falló: {exc}", file=sys.stderr)

    if not roots:
        roots = [
            "https://www.planetadelibros.com/sitemap.xml",
            "https://www.planetadelibros.com/sitemap_index.xml",
        ]

    visited_sitemaps: set[str] = set()
    queue = list(roots)
    book_urls: set[str] = set()

    while queue and len(visited_sitemaps) < 40:
        sm_url = queue.pop(0)
        if sm_url in visited_sitemaps:
            continue
        visited_sitemaps.add(sm_url)

        try:
            xml = fetch_text(sm_url, timeout=25)
        except Exception as exc:
            print(f"[warn] sitemap {sm_url} falló: {exc}", file=sys.stderr)
            continue

        locs = SITEMAP_LOC_RE.findall(xml)
        sub_count = 0
        sw_count = 0
        for loc in locs:
            low = loc.lower()
            if (low.endswith(".xml") or low.endswith(".xml.gz")) and loc not in visited_sitemaps:
                # Prioritize book/product/general sitemaps
                if any(k in low for k in ["libro", "book", "product", "planeta", "sitemap", "index", "comic"]):
                    queue.append(loc)
                    sub_count += 1
            elif "star-wars" in low and "/libro-" in low and BOOK_URL_RE.match(loc):
                book_urls.add(loc)
                sw_count += 1

        print(f"[sitemap] {sm_url} -> {len(locs)} locs, {sub_count} sub-sitemaps, {sw_count} Star Wars")

    # Fallback: direct crawl of Star Wars hub / search HTML if sitemaps returned 0
    if not book_urls:
        for test_url in [
            "https://www.planetadelibros.com/seleccion-editorial/star-wars/111",
            "https://www.planetadelibros.com/buscar/?q=star+wars",
            "https://www.planetadelibros.com/libro-star-wars-honor-entre-ladrones-novela/435133",
        ]:
            try:
                body = fetch_text(test_url, timeout=15)
                print(f"[probe] {test_url} -> {len(body)} bytes, title={re.findall(r'<title[^>]*>(.*?)</title>', body, re.I|re.S)[:1]}")
                for raw in BOOK_LINK_HTML_RE.findall(body):
                    full = urllib.parse.urljoin("https://www.planetadelibros.com", raw)
                    if "star-wars" in full.lower():
                        book_urls.add(full)
            except Exception as exc:
                print(f"[warn] probe {test_url} falló: {exc}", file=sys.stderr)

    # Sort newest product IDs first (higher IDs = newer releases!)
    def id_key(u: str) -> int:
        m = re.search(r"/(\d+)/?$", u)
        return int(m.group(1)) if m else 0

    return sorted(book_urls, key=id_key, reverse=True)


def load_existing() -> dict:
    if OUT_FILE.exists():
        try:
            return json.loads(OUT_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"updatedAt": None, "source": "Planeta Cómic (planetadelibros.com)", "items": []}


def main() -> int:
    existing = load_existing()
    by_url: dict[str, dict] = {}
    for item in existing.get("items", []):
        if item.get("url"):
            by_url[item["url"]] = item

    discovered = discover_from_sitemaps()
    print(f"[info] Total enlaces Star Wars descubiertos: {len(discovered)} (en caché local: {len(by_url)})")

    pending = []
    for url in discovered:
        prev = by_url.get(url)
        # Re-fetch any entry missing a REAL cover (including old broken logo SVGs!)
        if prev and is_valid_cover_url(prev.get("coverUrl", "")) and prev.get("author") and prev.get("price") is not None:
            continue
        pending.append(url)
        if len(pending) >= MAX_NEW_DETAILS:
            break

    # Also repair existing cached items that previously saved a logo SVG instead of a real cover
    for url, prev in list(by_url.items()):
        if len(pending) >= MAX_NEW_DETAILS:
            break
        if prev and not is_valid_cover_url(prev.get("coverUrl", "")) and url not in pending:
            pending.append(url)

    print(f"[info] Fichas nuevas/por reparar en esta ejecución: {len(pending)} (workers={WORKERS})")

    def worker(target_url: str):
        time.sleep(DELAY_SEC)
        try:
            page_html = fetch_text(target_url, timeout=18)
            return target_url, parse_book_page(target_url, page_html), None
        except Exception as exc:
            return target_url, None, exc

    added_or_updated = 0
    if pending:
        with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as ex:
            for url, parsed, err in ex.map(worker, pending):
                if err:
                    print(f"[warn] Fallo ficha {url}: {err}", file=sys.stderr)
                    continue
                if parsed:
                    by_url[url] = parsed
                    added_or_updated += 1
                    if added_or_updated % 25 == 0 or added_or_updated <= 10:
                        print(f"[ok #{added_or_updated}] {parsed['type']} | {parsed['title']} — {parsed['author']} ({parsed['price']} €)")

    items = list(by_url.values())
    items.sort(key=lambda x: (x.get("releaseDate") or "0000-00-00", x.get("title") or ""), reverse=True)

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "source": "Planeta Cómic (planetadelibros.com)",
        "count": len(items),
        "items": items,
    }
    OUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[done] Guardados {len(items)} títulos ({added_or_updated} nuevos/actualizados)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
