#!/usr/bin/env python3
"""Migra datos/recursos.json a data/recursos.json y descarga/optimiza
fotografías reales verificadas desde la API oficial de Wikimedia Commons
en ./assets/img/*.webp (ancho máx. 1200 px, 5 KB < tamaño <= 150 KB).
"""

import html
import io
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_JSON = ROOT / "datos" / "recursos.json"
OUT_JSON = ROOT / "data" / "recursos.json"
IMG_DIR = ROOT / "assets" / "img"
MANIFEST_PATH = ROOT / "scripts" / "imagenes_manifest.json"

USER_AGENT = (
    "RecursosGHyA-CPR-Murcia/1.0 "
    "(https://github.com/orevir98-coder/recursos-geografia-historia-arte; portal docente CPR Murcia)"
)
COMMONS_API = "https://commons.wikimedia.org/w/api.php"

MIN_BYTES = 5 * 1024
MAX_BYTES = 150 * 1024
MAX_WIDTH = 1200

BAD_TITLE_WORDS = (
    "logo", "icon", "flag", "coat of arms", "coat_of_arms", "emblem", "seal ",
    "watermark", "screenshot", "cartoon", "comic", "clipart", "vector", "stamp",
    "banknote", "coin ", "ticket", "badge", "button", "banner", "template",
    "hearts of iron", "europa universalis", "total war", "victoria 2", "victoria ii",
    "fandom", "deviantart", "diagram", "chart", "plot", "graph", "histogram",
    "signature", "autograph", "barcode", "qr code", "plaque", "signpost", "memorial plaque",
    "book cover", "front cover", "magazine cover", "album cover", "movie poster",
    "manuscript page", "scan of", "page ", "p.", "fol.", "folio", "document ",
    "newspaper front", "stub", "disambig", "redlink", "shutterstock", "getty", "alamy",
)

ALLOWED_LICENSE_RE = re.compile(
    r"(public\s*domain|\bpd\b|cc0|cc[\s-]*by(?:\s*-\s*sa)?|creative\s+commons\s+attribution|attribution\s+[0-9]|no\s+known\s+copyright|us\s*gov)",
    re.I,
)
DISALLOWED_LICENSE_RE = re.compile(
    r"(\bnc\b|non[\s-]*commercial|\bnd\b|no[\s-]*deriv|fair\s*use|copyrighted|all\s+rights\s+reserved)",
    re.I,
)

# Catálogo de búsquedas por ranura temática (slug, grupo, consulta, kw_match_opcional)
IMAGE_SLOTS = [
    # Hero panorámico cartográfico
    ("hero-cartografia", "hero", ["Willem Blaeu Nova Totius Terrarum Orbis", "Ortelius Typus Orbis Terrarum", "old world map Blaeu 1635"]),

    # Geografía (10)
    ("geo-mapa-iberia", "geografia", ["Ortelius Hispania map", "Blaeu Hispania antique map", "old map Iberian peninsula"]),
    ("geo-tierra-satelite", "geografia", ["Earth from space NASA Blue Marble Mediterranean", "Mediterranean Sea satellite NASA", "Iberian peninsula from space NASA"]),
    ("geo-alpes-glaciar", "geografia", ["Aletsch glacier Switzerland landscape", "Swiss Alps glacier panorama", "Perito Moreno glacier landscape"]),
    ("geo-volcan", "geografia", ["Mount Etna eruption landscape", "Teide volcano Tenerife landscape", "volcano crater landscape Iceland"]),
    ("geo-costa-mediterranea", "geografia", ["Delta del Ebro aerial", "Cabo de Gata coast Almeria", "Mediterranean coast Spain cliffs"]),
    ("geo-atmosfera-nubes", "geografia", ["cumulonimbus clouds sky horizon", "storm clouds sunset landscape", "atmosphere Earth horizon NASA"]),
    ("geo-ciudad-aerea", "geografia", ["Barcelona Eixample aerial view", "Madrid aerial view skyline", "urban aerial grid city"]),
    ("geo-canon-karst", "geografia", ["Torcal de Antequera karst", "Grand Canyon landscape panoramic", "Hoces del Cabriel canyon"]),
    ("geo-instrumentos-cartografia", "geografia", ["antique brass compass old map", "nautical sextant antique", "astrolabe brass museum"]),
    ("geo-atlas-historico", "geografia", ["antique atlas open map", "Mercator atlas map Europe", "historical globe library"]),

    # Historia (12)
    ("hist-teatro-cartagena", "historia", ["Teatro Romano de Cartagena", "Roman Theatre Cartagena Spain"]),
    ("hist-foro-romano", "historia", ["Roman Forum Rome panoramic", "Foro Romano panorama"]),
    ("hist-archivo-indias", "historia", ["Archivo General de Indias Sevilla", "Archivo de Indias interior"]),
    ("hist-manuscrito-medieval", "historia", ["illuminated manuscript medieval open book", "Book of Kells page", "Codex illuminated medieval"]),
    ("hist-prensa-historica", "historia", ["vintage newspaper printing press", "Linotype printing press museum", "historic printing press"]),
    ("hist-mapa-europa", "historia", ["Blaeu Europa antique map", "old map Europe 17th century", "Homann map Europe"]),
    ("hist-castillo-medieval", "historia", ["Alcazar de Segovia landscape", "Castillo de Manzanares el Real", "medieval castle Spain landscape"]),
    ("hist-templo-egipto", "historia", ["Karnak temple Egypt columns", "Temple of Luxor Egypt", "Abu Simbel Egypt temple"]),
    ("hist-ferrocarril-s19", "historia", ["steam locomotive historic station 19th century", "Estacion de Atocha historic", "historic steam train railway"]),
    ("hist-parlamento-historico", "historia", ["Congreso de los Diputados Madrid facade", "Palace of Westminster Thames", "historic parliament hall"]),
    ("hist-sala-lectura", "historia", ["British Museum Reading Room", "Biblioteca Nacional de Espana reading room", "historic library reading room"]),
    ("hist-globo-antiguo", "historia", ["antique terrestrial globe museum", "Coronelli globe", "vintage globe library"]),

    # Historia del Arte (12)
    ("arte-partenon", "arte", ["Parthenon Athens Acropolis", "Parthenon west facade"]),
    ("arte-coliseo", "arte", ["Colosseum Rome exterior", "Colosseo Roma"]),
    ("arte-alhambra", "arte", ["Alhambra Granada Patio de los Leones", "Alhambra Granada landscape"]),
    ("arte-las-meninas", "arte", ["Las Meninas Velazquez Prado", "Las Meninas Diego Velazquez"]),
    ("arte-goya-tres-mayo", "arte", ["El tres de mayo de 1808 Goya", "Third of May 1808 Goya Prado"]),
    ("arte-san-pedro", "arte", ["St Peter Basilica Vatican Square", "Basilica San Pietro Vaticano"]),
    ("arte-acueducto-segovia", "arte", ["Acueducto de Segovia", "Aqueduct of Segovia"]),
    ("arte-mezquita-cordoba", "arte", ["Mezquita Cordoba arches interior", "Mosque Cathedral of Cordoba interior"]),
    ("arte-catedral-gotica", "arte", ["Catedral de Burgos facade", "Catedral de Leon facade", "Notre-Dame de Paris cathedral"]),
    ("arte-duomo-florencia", "arte", ["Florence Cathedral dome Brunelleschi", "Santa Maria del Fiore dome"]),
    ("arte-escultura-clasica", "arte", ["Discobolus marble sculpture museum", "Nike of Samothrace Louvre", "classical Greek marble statue museum"]),
    ("arte-galeria-museo", "arte", ["Museo del Prado Madrid facade", "Louvre museum gallery paintings", "Uffizi Gallery Florence corridor"]),

    # Mundo actual (8)
    ("act-parlamento-europeo", "mundo-actual", ["European Parliament Strasbourg building", "European Parliament Brussels Hemicycle"]),
    ("act-glaciar-retroceso", "mundo-actual", ["Rhone glacier Switzerland", "Greenland glacier iceberg NASA", "melting glacier Arctic"]),
    ("act-observatorio-clima", "mundo-actual", ["Mauna Loa Observatory Hawaii", "meteorological weather station mountain", "astronomical observatory dome"]),
    ("act-energia-renovable", "mundo-actual", ["wind turbines landscape Spain", "solar power plant Spain", "renewable energy solar panels"]),
    ("act-redaccion-prensa", "mundo-actual", ["newspapers bundle stack", "rotary printing press newspaper", "old newspapers archive"]),
    ("act-naciones-unidas", "mundo-actual", ["United Nations Headquarters New York", "UN General Assembly hall"]),
    ("act-costa-nivel-mar", "mundo-actual", ["Mediterranean coastline sea waves aerial", "lighthouse cliff sea coast", "coastal erosion cliff sea"]),
    ("act-puerto-globalizacion", "mundo-actual", ["container port aerial ships", "Cartagena port Spain", "shipping containers harbor"]),

    # Repositorios, REA, creación digital, utilidades, licencias e IA (12)
    ("repo-bne", "repositorios", ["Biblioteca Nacional de Espana Madrid", "Biblioteca Nacional Espana facade"]),
    ("repo-biblioteca-europea", "repositorios", ["Trinity College Dublin Long Room", "Austrian National Library State Hall", "Bibliotheque nationale France Richelieu"]),
    ("repo-imprenta-libro", "repositorios", ["Gutenberg Bible open book", "old books antique library shelves", "ancient book binding library"]),
    ("repo-sala-museo", "repositorios", ["Museo del Prado gallery interior", "museum exhibition room paintings", "British Museum Great Court"]),
    ("repo-estudio-cuaderno", "repositorios", ["open notebook fountain pen desk", "books desk wooden table study", "writing desk antique books"]),
    ("repo-camara-archivo", "repositorios", ["vintage film camera lens", "analog camera wooden table", "historic cinema camera museum"]),
    ("repo-informatica-historica", "repositorios", ["Babbage Difference Engine museum", "Enigma machine museum", "ENIAC computer historic"]),
    ("repo-tecnologia-arquitectura", "repositorios", ["modern data center server room", "fiber optic cables light", "supercomputer server racks"]),
    ("repo-escritorio-cartografico", "repositorios", ["old map magnifying glass desk", "wooden desk map compass", "cartographer desk tools"]),
    ("repo-aula-universidad", "repositorios", ["Universidad de Salamanca historic facade", "historic university lecture hall", "Oxford library interior"]),
    ("repo-archivo-estanterias", "repositorios", ["historical archive shelves boxes", "library bookshelves corridor", "manuscript archive room"]),
    ("repo-microscopio-ciencia", "repositorios", ["antique brass microscope museum", "telescope observatory vintage", "historic laboratory glass"]),
]


def strip_emojis(text: str) -> str:
    if not text:
        return ""
    emoji_re = re.compile(
        "["
        "\U0001F300-\U0001FAFF"
        "\U00002600-\U000027BF"
        "\U0001F1E0-\U0001F1FF"
        "\uFE0F"
        "\u200D"
        "]+",
        flags=re.UNICODE,
    )
    cleaned = emoji_re.sub("", text)
    return re.sub(r"\s+", " ", cleaned).strip()


def clean_html_text(val: str) -> str:
    if not val:
        return ""
    s = re.sub(r"<[^>]+>", " ", str(val))
    s = html.unescape(s)
    s = strip_emojis(s)
    return re.sub(r"\s+", " ", s).strip()


def sentence_case_first(s: str) -> str:
    s = s.strip()
    if not s:
        return s
    return s[0].upper() + s[1:]


def http_get_json(params: dict) -> dict:
    url = COMMONS_API + "?" + urllib.parse.urlencode(params)
    for attempt in range(4):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 504):
                wait = 2.0 * (attempt + 1)
                print(f"    [HTTP {e.code}] esperando {wait:.1f}s...", flush=True)
                time.sleep(wait)
                continue
            raise
        except Exception:
            if attempt < 3:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    return {}


def http_download_bytes(url: str) -> bytes:
    for attempt in range(4):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Referer": "https://commons.wikimedia.org/"})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
                if len(data) > 1000:
                    return data
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 504):
                wait = 2.5 * (attempt + 1)
                print(f"    [DL HTTP {e.code}] esperando {wait:.1f}s...", flush=True)
                time.sleep(wait)
                continue
            raise
        except Exception:
            if attempt < 3:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"No se pudo descargar {url}")


def is_good_candidate(title: str, ii: dict, used_titles: set) -> tuple[bool, str, str]:
    if title in used_titles:
        return False, "", ""
    t_low = title.lower()
    if any(bad in t_low for bad in BAD_TITLE_WORDS):
        return False, "", ""
    mime = (ii.get("mime") or "").lower()
    if mime not in ("image/jpeg", "image/png"):
        return False, "", ""
    w = int(ii.get("width") or 0)
    h = int(ii.get("height") or 0)
    if w < 1000 or h < 500:
        return False, "", ""
    ratio = w / h if h else 0
    if ratio < 1.15 or ratio > 2.6:
        return False, "", ""
    meta = ii.get("extmetadata") or {}
    lic_raw = clean_html_text((meta.get("LicenseShortName") or {}).get("value", ""))
    usage_raw = clean_html_text((meta.get("UsageTerms") or {}).get("value", ""))
    lic_check = f"{lic_raw} {usage_raw}"
    if not lic_check.strip():
        return False, "", ""
    if DISALLOWED_LICENSE_RE.search(lic_check):
        return False, "", ""
    if not ALLOWED_LICENSE_RE.search(lic_check):
        return False, "", ""
    artist = clean_html_text((meta.get("Artist") or {}).get("value", ""))
    credit = clean_html_text((meta.get("Credit") or {}).get("value", ""))
    author = artist or credit or "Wikimedia Commons"
    if len(author) > 85:
        author = author[:82].rstrip(" ,;.-") + "…"
    lic_label = lic_raw or "Dominio público"
    return True, author, lic_label


def encode_webp_under_limit(raw_bytes: bytes, out_path: pathlib.Path) -> tuple[int, int, int]:
    im = Image.open(io.BytesIO(raw_bytes))
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        bg = Image.new("RGB", im.size, (250, 249, 246))
        rgba = im.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[-1])
        im = bg
    else:
        im = im.convert("RGB")

    # Recorte suave para evitar panorámicas extremas o bandas vacías
    w, h = im.size
    target_widths = [MAX_WIDTH, 1100, 1000, 900]
    qualities = [82, 76, 70, 64, 58, 52, 46]

    for tw in target_widths:
        if w > tw:
            nh = max(1, round(h * (tw / w)))
            resized = im.resize((tw, nh), Image.Resampling.LANCZOS)
        else:
            resized = im
        for q in qualities:
            buf = io.BytesIO()
            resized.save(buf, format="WEBP", quality=q, method=6)
            data = buf.getvalue()
            if MIN_BYTES < len(data) <= MAX_BYTES:
                out_path.write_bytes(data)
                return resized.size[0], resized.size[1], len(data)

    # Último recurso con ancho 820 y calidad 44
    nh = max(1, round(h * (820 / w))) if w > 820 else h
    nw = 820 if w > 820 else w
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    resized.save(buf, format="WEBP", quality=44, method=6)
    data = buf.getvalue()
    out_path.write_bytes(data)
    return nw, nh, len(data)


def validate_webp_file(path: pathlib.Path) -> tuple[int, int, int]:
    data = path.read_bytes()
    size = len(data)
    if size <= MIN_BYTES:
        raise AssertionError(f"Imagen demasiado pequeña ({size} B): {path}")
    if size > MAX_BYTES:
        raise AssertionError(f"Imagen excede 150 KB ({size} B): {path}")
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise AssertionError(f"Cabecera WebP inválida: {path}")
    with Image.open(path) as im:
        im.verify()
    with Image.open(path) as im:
        w, h = im.size
    if w > MAX_WIDTH:
        raise AssertionError(f"Ancho > {MAX_WIDTH}px ({w}px): {path}")
    return w, h, size


def fetch_all_images() -> dict:
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}

    used_titles = {v.get("commons_title", "") for v in manifest.values()}

    for slug, group, queries in IMAGE_SLOTS:
        out_path = IMG_DIR / f"{slug}.webp"
        if slug in manifest and out_path.exists():
            try:
                validate_webp_file(out_path)
                print(f"[OK cache] {slug}.webp ({manifest[slug]['size_kb']} KB)")
                continue
            except AssertionError:
                pass

        found = False
        for query in queries:
            time.sleep(0.55)
            try:
                res = http_get_json({
                    "action": "query",
                    "generator": "search",
                    "gsrnamespace": "6",
                    "gsrlimit": "15",
                    "gsrsearch": f"{query} filetype:bitmap",
                    "prop": "imageinfo",
                    "iiprop": "url|size|mime|extmetadata",
                    "iiurlwidth": str(MAX_WIDTH),
                    "format": "json",
                })
            except Exception as e:
                print(f"  [ERR API] {slug} / '{query}': {e}", flush=True)
                continue

            pages = list((res.get("query") or {}).get("pages", {}).values())
            # Preferir imágenes cuya proporción se acerque más a 16:9 (1.5–1.9) y alta resolución
            def score(p):
                iis = p.get("imageinfo") or []
                if not iis:
                    return -999
                ii = iis[0]
                w, h = int(ii.get("width") or 0), int(ii.get("height") or 0)
                if h == 0:
                    return -999
                ratio = w / h
                s = -abs(ratio - 1.65) * 10
                if w >= 1600:
                    s += 3
                if (ii.get("mime") or "").lower() == "image/jpeg":
                    s += 2
                return s

            pages.sort(key=score, reverse=True)
            for page in pages:
                title = page.get("title", "")
                iis = page.get("imageinfo") or []
                if not iis:
                    continue
                ii = iis[0]
                ok, author, lic = is_good_candidate(title, ii, used_titles)
                if not ok:
                    continue
                dl_url = ii.get("thumburl") or ii.get("url")
                if not dl_url:
                    continue
                try:
                    time.sleep(0.35)
                    raw = http_download_bytes(dl_url)
                    w, h, size = encode_webp_under_limit(raw, out_path)
                    vw, vh, vsize = validate_webp_file(out_path)
                except Exception as e:
                    print(f"  [SKIP] {slug} -> {title}: {e}", flush=True)
                    if out_path.exists():
                        out_path.unlink(missing_ok=True)
                    continue

                author_clean = author.rstrip(".")
                lic_clean = lic.rstrip(".")
                credito = f"{author_clean} · {lic_clean} · Wikimedia Commons"
                manifest[slug] = {
                    "slug": slug,
                    "group": group,
                    "path": f"./assets/img/{slug}.webp",
                    "commons_title": title,
                    "source_url": ii.get("descriptionurl") or dl_url,
                    "author": author_clean,
                    "license": lic_clean,
                    "credito": credito,
                    "width": vw,
                    "height": vh,
                    "size_bytes": vsize,
                    "size_kb": round(vsize / 1024, 1),
                }
                used_titles.add(title)
                print(f"[DL OK] {slug}.webp ({vw}x{vh}, {round(vsize/1024,1)} KB) <- {title}", flush=True)
                found = True
                break
            if found:
                break

        if not found:
            print(f"[WARN] Sin imagen válida para {slug}", flush=True)

        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    return manifest


def normalize_url(url: str) -> str:
    u = (url or "").strip()
    if u.startswith("archivos/"):
        return "./" + u
    return u


def infer_level(disciplina: str, categoria: str, titulo: str) -> str:
    t = f"{categoria} {titulo}".lower()
    if "repositorios de historia del arte" in t or "2.º" in t or "2º" in t or "bach" in t:
        return "2.º de Bachillerato"
    if disciplina in ("Utilidades digitales", "Creación y curación de contenido", "Repositorios de recursos"):
        return "Profesorado"
    if disciplina in ("Inteligencia artificial",):
        return "Profesorado y alumnado"
    return "Secundaria y Bachillerato"


def build_tags(disciplina: str, categoria: str, tipo: str, titulo: str, descripcion: str) -> list[str]:
    tags = []
    text = f"{titulo} {descripcion}".lower()
    rules = [
        ("mapa", "Cartografía"),
        ("cartograf", "Cartografía"),
        ("atlas", "Atlas"),
        ("clima", "Clima"),
        ("cambio climático", "Cambio climático"),
        ("ods", "ODS"),
        ("agenda 2030", "Agenda 2030"),
        ("satelit", "Satélite"),
        ("estadístic", "Estadística"),
        ("ine", "Datos oficiales"),
        ("eurostat", "Datos oficiales"),
        ("europa", "Europa"),
        ("unión europea", "Unión Europea"),
        ("murcia", "Región de Murcia"),
        ("carmesí", "Región de Murcia"),
        ("hemeroteca", "Prensa histórica"),
        ("periódico", "Prensa histórica"),
        ("fake", "Verificación"),
        ("bulo", "Verificación"),
        ("licencia", "Licencias abiertas"),
        ("creative commons", "Licencias abiertas"),
        ("rea", "REA"),
        ("museo", "Museos"),
        ("patrimonio", "Patrimonio"),
        ("visita virtual", "Visita virtual"),
        ("youtube", "Audiovisual"),
        ("documental", "Audiovisual"),
        ("ia ", "IA educativa"),
        ("inteligencia artificial", "IA educativa"),
        ("prompt", "Prompts"),
        ("bachillerato", "Bachillerato"),
    ]
    for kw, tag in rules:
        if kw in text and tag not in tags:
            tags.append(tag)
        if len(tags) >= 3:
            break
    if not tags:
        cat_short = categoria.split(",")[0].split("(")[0].strip()
        if cat_short:
            tags.append(cat_short)
    return tags[:3]


KEYWORD_IMAGE_MAP = [
    (("nasa", "worldview", "satélite", "copernicus"), "geo-tierra-satelite"),
    (("keeling", "co2", "atmósfera", "meteorológica", "wmo"), "act-observatorio-clima"),
    (("sea level", "coastal", "flood", "costa"), "act-costa-nivel-mar"),
    (("huella ecológica", "footprint", "ipcc", "cambio climático", "glaciar"), "act-glaciar-retroceso"),
    (("sostenible", "ods", "agenda 2030", "naciones unidas", "un.org"), "act-naciones-unidas"),
    (("unión europea", "europa.eu", "eurostat", "european"), "act-parlamento-europeo"),
    (("carmesí", "regmurcia", "murcia"), "hist-teatro-cartagena"),
    (("basílica", "vatican"), "arte-san-pedro"),
    (("hemeroteca", "periódico", "newsreel", "efe verifica", "maldita", "fake", "bulo"), "hist-prensa-historica"),
    (("ign.es", "cartograf", "geografía infinita", "chronas", "seterra", "map"), "geo-mapa-iberia"),
    (("electoral", "congreso", "gobierno", "democracia", "freedom"), "hist-parlamento-historico"),
    (("europeana", "hispana"), "repo-bne"),
    (("artsandculture", "museo", "prado", "louvre"), "arte-galeria-museo"),
    (("biblioteca", "procomun", "intef", "cedec"), "repo-biblioteca-europea"),
    (("creative commons", "licencia", "propiedad intelectual"), "repo-imprenta-libro"),
    (("incibe", "is4k", "antibotnet", "ciberseguridad"), "repo-tecnologia-arquitectura"),
    (("gemini", "deepseek", "perplexity", "chatgpt", "prompt", "flowgpt", "openai"), "repo-informatica-historica"),
    (("ourworldindata", "ine.es", "datos", "estadístic"), "act-puerto-globalizacion"),
    (("earth", "nationalgeographic", "planeta"), "geo-atlas-historico"),
    (("acueducto", "romano", "clásico", "grecia", "roma"), "hist-foro-romano"),
    (("goya", "velázquez", "pintura"), "arte-las-meninas"),
    (("alhambra", "islámic", "córdoba"), "arte-alhambra"),
    (("catedral", "gótico", "románico"), "arte-catedral-gotica"),
    (("google sites", "edpuzzle", "quizizz", "genially", "canva"), "repo-estudio-cuaderno"),
    (("youtube", "video", "vídeo", "screen", "cortometraje", "documental"), "repo-camara-archivo"),
]

DISCIPLINA_TO_POOL = {
    "Geografía": "geografia",
    "Historia": "historia",
    "Historia del Arte": "arte",
    "Mundo actual": "mundo-actual",
    "Repositorios de recursos": "repositorios",
    "Creación y curación de contenido": "repositorios",
    "Utilidades digitales": "repositorios",
    "Inteligencia artificial": "repositorios",
}

TIPO_LABEL = {
    "web": "Enlace web",
    "video": "Vídeo o canal",
    "pdf": "Documento PDF",
    "interactivo": "Recurso interactivo",
    "imagen": "Imagen",
}

CATEGORY_DESCS = {
    "INCIBE": "Recursos del Instituto Nacional de Ciberseguridad para la seguridad digital en el aula.",
    "Extensiones de navegador": "Complementos útiles para investigación, síntesis, grabación de pantalla y gestión de pestañas.",
    "Imágenes, sonidos y vídeos libres de uso": "Bancos abiertos con licencias verificables para ilustrar materiales docentes.",
    "Licencias de uso": "Guías oficiales y herramientas para citar y licenciar correctamente obras educativas.",
    "Portafolio, creación de contenido y gamificación": "Aplicaciones para diseñar secuencias interactivas, mapas personalizados y evaluación activa.",
    "Grandes repositorios": "Portales institucionales de patrimonio digital, cultura y educación en España y Europa.",
    "Recursos educativos abiertos (REA)": "Guías de calidad, formación y ejemplos para crear y reutilizar REA.",
    "Historia": "Portales didácticos, hemerotecas, cartografía histórica y divulgación rigurosa.",
    "Geografía": "Cartografía oficial, datos estadísticos, observación satelital y recursos interactivos.",
    "Arte": "Museos digitales, visitas virtuales, colecciones de referencia y divulgación artística.",
    "Repositorios de Historia del Arte": "Selección de blogs docentes, temarios y bancos de recursos de Historia del Arte para 2.º de Bachillerato.",
    "Unión Europea": "Portales institucionales, datos y materiales educativos sobre la Unión Europea.",
    "Agenda 2030": "Indicadores científicos sobre cambio climático, sostenibilidad y desarrollo global.",
    "Bases de datos": "Series estadísticas internacionales, geopolítica y portales de datos abiertos.",
    "Desinformación y verificación (fakes)": "Herramientas de verificación informativa y alfabetización mediática.",
    "Inteligencia artificial (IA)": "Asistentes, repositorios de instrucciones y aplicaciones docentes de inteligencia artificial.",
}

DISCIPLINA_ORDER = [
    "Geografía",
    "Historia",
    "Historia del Arte",
    "Mundo actual",
    "Repositorios de recursos",
    "Creación y curación de contenido",
    "Utilidades digitales",
    "Inteligencia artificial",
]


def main():
    if not SRC_JSON.exists():
        print(f"No existe {SRC_JSON}", file=sys.stderr)
        sys.exit(1)

    print("=== Fase 3: descarga y optimización de imágenes reales (Wikimedia Commons) ===", flush=True)
    manifest = fetch_all_images()

    pools = {}
    for slug, info in manifest.items():
        g = info["group"]
        pools.setdefault(g, []).append(slug)

    if "hero-cartografia" not in manifest:
        # Respaldo de otro mapa histórico
        for alt in ("geo-mapa-iberia", "hist-mapa-europa", "geo-atlas-historico"):
            if alt in manifest:
                hero_info = manifest[alt]
                break
        else:
            raise RuntimeError("No se pudo obtener una imagen de cabecera cartográfica.")
    else:
        hero_info = manifest["hero-cartografia"]

    print(f"\nTotal de fotografías reales verificadas en ./assets/img/: {len(manifest)}", flush=True)

    # Leer el 100 % de las colecciones y recursos existentes
    src_data = json.loads(SRC_JSON.read_text(encoding="utf-8"))
    orig_urls = []
    for col in src_data["colecciones"]:
        for r in col["recursos"]:
            orig_urls.append(normalize_url(r["url"]))

    categorias_out = []
    recursos_out = []
    pool_idx = {}
    cat_img_idx = 0
    last_img_slug = None

    # Ordenar colecciones poniendo primero Geografía, Historia e Historia del Arte
    cols_sorted = sorted(
        src_data["colecciones"],
        key=lambda c: (
            DISCIPLINA_ORDER.index(c["seccion"]) if c["seccion"] in DISCIPLINA_ORDER else 99,
            src_data["colecciones"].index(c),
        ),
    )

    for col in cols_sorted:
        disc = col["seccion"]
        pool_name = DISCIPLINA_TO_POOL.get(disc, "repositorios")
        pool = pools.get(pool_name) or list(manifest.keys())

        # Elegir imagen de categoría
        cat_slug = pool[cat_img_idx % len(pool)]
        cat_img_idx += 1
        cat_info = manifest[cat_slug]
        cat_desc = strip_emojis(col.get("descripcion") or "") or CATEGORY_DESCS.get(col["titulo"], "")
        categorias_out.append({
            "id": col["id"],
            "nombre": col["titulo"],
            "disciplina": disc,
            "descripcion": sentence_case_first(cat_desc) if cat_desc else "",
            "imagen": cat_info["path"],
            "credito_imagen": cat_info["credito"],
        })

        for r in col["recursos"]:
            url = normalize_url(r["url"])
            titulo = strip_emojis(r.get("titulo") or "")
            desc = strip_emojis(r.get("descripcion") or "")
            # Limpiar pequeñas erratas o avisos
            aviso = ""
            if r.get("alojadoEnWakelet"):
                aviso = "Archivo inaccesible en Wakelet (error 403 en origen). Sustituible desde «Administrar catálogo»."

            # Emparejamiento semántico de fotografía real
            text_search = f"{titulo} {desc} {url}".lower()
            chosen_slug = None
            for kws, target_slug in KEYWORD_IMAGE_MAP:
                if target_slug in manifest and target_slug != last_img_slug:
                    if any(kw in text_search for kw in kws):
                        chosen_slug = target_slug
                        break

            if not chosen_slug:
                idx = pool_idx.get(pool_name, 0)
                chosen_slug = pool[idx % len(pool)]
                if chosen_slug == last_img_slug and len(pool) > 1:
                    idx += 1
                    chosen_slug = pool[idx % len(pool)]
                pool_idx[pool_name] = idx + 1

            last_img_slug = chosen_slug
            img_info = manifest[chosen_slug]
            tipo_label = TIPO_LABEL.get(r.get("tipo", "web"), "Enlace web")

            recursos_out.append({
                "id": r["id"],
                "titulo": titulo,
                "url": url,
                "descripcion": desc,
                "disciplina": disc,
                "categoria": col["titulo"],
                "nivel": infer_level(disc, col["titulo"], titulo),
                "tipo": tipo_label,
                "etiquetas": build_tags(disc, col["titulo"], tipo_label, titulo, desc),
                "imagen": img_info["path"],
                "credito_imagen": img_info["credito"],
                "es_local": bool(r.get("esLocal")) or url.startswith("./archivos/"),
                "aviso_origen": aviso,
            })

    out_data = {
        "meta": {
            "titulo": "Recursos de Geografía, Historia e Historia del Arte",
            "subtitulo": "Selección docente de fuentes digitales, cartografía, patrimonio y herramientas didácticas para el curso del Centro de Profesores y Recursos de la Región de Murcia.",
            "autor": "Alfredo Rivero Rodríguez · Profesor de Geografía e Historia (IES Juan Sebastián Elcano, Cartagena)",
            "actualizado": "2026-12-22",
            "imagen_cabecera": hero_info["path"],
            "credito_cabecera": hero_info["credito"],
            "enlaces_institucionales": src_data["meta"].get("enlacesInstitucionales", []),
        },
        "categorias": categorias_out,
        "recursos": recursos_out,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(out_data, ensure_ascii=False, indent=2), encoding="utf-8")

    # === Auditoría estricta ===
    assert len(recursos_out) == len(orig_urls), f"Pérdida de recursos: {len(recursos_out)} vs {len(orig_urls)}"
    out_urls = [r["url"] for r in recursos_out]
    assert sorted(orig_urls) == sorted(out_urls), "El conjunto de URLs no coincide al 100 % con el original"

    # Verificar todas las imágenes referenciadas y todas las de ./assets/img/
    referenced = {out_data["meta"]["imagen_cabecera"]}
    for c in categorias_out:
        referenced.add(c["imagen"])
    for r in recursos_out:
        referenced.add(r["imagen"])

    for rel in sorted(referenced):
        assert rel.startswith("./assets/img/") and rel.endswith(".webp"), f"Ruta inválida: {rel}"
        fp = ROOT / rel[2:]
        assert fp.exists(), f"Falta imagen: {fp}"
        validate_webp_file(fp)

    all_webps = sorted(IMG_DIR.glob("*.webp"))
    for fp in all_webps:
        w, h, sz = validate_webp_file(fp)

    # Verificar cero emojis en data/recursos.json
    raw_out = OUT_JSON.read_text(encoding="utf-8")
    leftover_emoji = re.findall(r"[\U0001F300-\U0001FAFF\U00002600-\U000027BF]", raw_out)
    assert not leftover_emoji, f"Se detectaron emojis residuales: {leftover_emoji}"

    sizes = [fp.stat().st_size for fp in all_webps]
    print("\n=== AUDITORÍA COMPLETADA CON ÉXITO ===")
    print(f"Recursos migrados: {len(recursos_out)} / {len(orig_urls)} (100 % de URLs preservadas)")
    print(f"Categorías: {len(categorias_out)}")
    print(f"Imágenes WebP verificadas en ./assets/img/: {len(all_webps)}")
    print(f"Tamaño mín.: {min(sizes)/1024:.1f} KB | máx.: {max(sizes)/1024:.1f} KB | total: {sum(sizes)/(1024*1024):.2f} MB")
    print(f"Cabecera: {out_data['meta']['imagen_cabecera']} ({out_data['meta']['credito_cabecera']})")


if __name__ == "__main__":
    main()
