#!/usr/bin/env python3
"""
Sincronizador automático del catálogo Star Wars de Planeta Cómic (planetadelibros.com)
para La Cantina de Tatooine · Datapad 2027.

Solo usa librería estándar de Python (sin dependencias externas).
Actualiza data/planeta-starwars-catalog.json de forma incremental sin perder registros previos.
"""

from __future__ import annotations

import datetime as dt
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
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9",
}

COLLECTION_URLS = [
    # Buscador principal ordenado por novedades
    "https://www.planetadelibros.com/buscar/?q=star+wars&ord=fecha_desc",
    "https://www.planetadelibros.com/buscar/?q=star+wars+novela",
    "https://www.planetadelibros.com/buscar/?q=star+wars+comic",
    "https://www.planetadelibros.com/buscar/?q=star+wars+alta+republica",
    "https://www.planetadelibros.com/buscar/?q=star+wars+darth+vader",
    "https://www.planetadelibros.com/buscar/?q=star+wars+arte",
    "https://www.planetadelibros.com/buscar/?q=star+wars+guia",
    "https://www.planetadelibros.com/buscar/?q=star+wars+leyendas",
    # Colecciones oficiales
    "https://www.planetadelibros.com/coleccion-star-wars-novelas",
    "https://www.planetadelibros.com/coleccion-star-wars-comics-tomo-marvel",
    "https://www.planetadelibros.com/coleccion-star-wars-comics-leyendas",
    "https://www.planetadelibros.com/coleccion-star-wars-guias-ilustradas",
    "https://www.planetadelibros.com/coleccion-star-wars-comics-grapa-marvel",
    "https://www.planetadelibros.com/coleccion-star-wars-manga",
]

MAX_PAGES_PER_SOURCE = int(os.environ.get("MAX_PAGES", "8"))
MAX_NEW_DETAILS = int(os.environ.get("MAX_DETAILS", "180"))
DELAY_SEC = 0.25

BOOK_LINK_RE = re.compile(
    r'href=["\'](https?://(?:www\.)?planetadelibros\.com/libro-[^"\'#?]+/\d+|/libro-[^"\'#?]+/\d+)["\']',
    re.I,
)
JSON_LD_RE = re.compile(
    r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    re.I | re.S,
)
META_RE = re.compile(
    r'<meta[^>]+(?:property|name)=["\']([^"\']+)["\'][^>]+content=["\']([^"\']*)["\']',
    re.I,
)
META_REV_RE = re.compile(
    r'<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']([^"\']+)["\']',
    re.I,
)


def fetch_html(url: str, timeout: int = 18) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        return raw.decode("utf-8", errors="replace")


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
    blob = f"{title} {raw_title} {url} {description}".lower()
    if any(k in blob for k in ["the art of", "el arte de", "libro de arte", "concept art", "ilustraciones de"]):
        return "book", "arte"
    if any(k in blob for k in ["diccionario visual", "enciclopedia", "guía ilustrada", "guia ilustrada", "archivos de la", "atlas", "cronología", "cronologia", "manual de", "año a año"]):
        return "book", "estudio"
    if any(k in blob for k in ["(novela)", "-novela/", "novela oficial", "trilogía", "trilogia"]):
        return "book", "novela"
    if any(k in blob for k in ["cómic", "comic", "grapa", "tomo marvel", "comics-leyendas", "manga", "darth vader nº", "doctora aphra nº", "cazarrecompensas nº", "the high republic nº"]):
        return "comic", ""
    # Default heuristic: Planeta Cómic Star Wars without "novela" is often a comic
    if "novela" in blob:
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

    # Fallback title/author split if og:title has "Title (novela) - Author | Planetadelibros"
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

    # Fallback ISBN regex in HTML
    if not isbn:
        m_isbn = re.search(r"97[89][-\s]?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?\d", page_html)
        if m_isbn:
            isbn = re.sub(r"[^0-9]", "", m_isbn.group(0))

    # Fallback price regex in HTML
    if price is None:
        m_price = re.search(r"(\d{1,3}[.,]\d{2})\s*(?:€|&euro;)", page_html)
        if m_price:
            try:
                val = float(m_price.group(1).replace(",", "."))
                if 1.0 <= val <= 350.0:
                    price = round(val, 2)
            except ValueError:
                pass

    # Ensure https on cover URL and reject logos/placeholders
    if cover_url.startswith("//"):
        cover_url = "https:" + cover_url
    elif cover_url.startswith("/"):
        cover_url = "https://www.planetadelibros.com" + cover_url
    if any(bad in cover_url.lower() for bad in ["favicon", "logo_planeta", "default-cover"]):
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


def discover_urls() -> list[str]:
    found: list[str] = []
    seen: set[str] = set()

    for base in COLLECTION_URLS:
        for page in range(1, MAX_PAGES_PER_SOURCE + 1):
            if "buscar/" in base:
                sep = "&" if "?" in base else "?"
                page_url = base if page == 1 else f"{base}{sep}pag={page}"
            else:
                page_url = base if page == 1 else f"{base}/pagina-{page}"

            try:
                body = fetch_html(page_url, timeout=15)
            except Exception as exc:
                print(f"[warn] No se pudo leer {page_url}: {exc}", file=sys.stderr)
                break

            links = BOOK_LINK_RE.findall(body)
            new_on_page = 0
            for raw in links:
                full = urllib.parse.urljoin("https://www.planetadelibros.com", raw)
                # Keep only Star Wars product URLs
                if "star-wars" not in full.lower():
                    continue
                if full not in seen:
                    seen.add(full)
                    found.append(full)
                    new_on_page += 1

            print(f"[discover] {page_url} -> {new_on_page} enlaces nuevos Star Wars")
            if new_on_page == 0:
                break
            time.sleep(DELAY_SEC)

    return found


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

    discovered = discover_urls()
    print(f"[info] Total enlaces descubiertos: {len(discovered)} (en caché local: {len(by_url)})")

    fetched_count = 0
    added_or_updated = 0
    for url in discovered:
        prev = by_url.get(url)
        # Skip already complete entries to keep weekly runs super fast
        if prev and prev.get("coverUrl") and prev.get("author") and prev.get("price") is not None:
            continue
        if fetched_count >= MAX_NEW_DETAILS:
            break

        try:
            page_html = fetch_html(url, timeout=16)
            parsed = parse_book_page(url, page_html)
            fetched_count += 1
            if parsed:
                by_url[url] = parsed
                added_or_updated += 1
                print(f"[ok] {parsed['type']} | {parsed['title']} — {parsed['author']} ({parsed['price']} €)")
        except Exception as exc:
            print(f"[warn] Fallo leyendo ficha {url}: {exc}", file=sys.stderr)
        time.sleep(DELAY_SEC)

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
    print(f"[done] Guardados {len(items)} títulos ({added_or_updated} nuevos/actualizados) en {OUT_FILE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
