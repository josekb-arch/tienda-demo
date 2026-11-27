#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, html, re
from pathlib import Path

ROOT = Path(__file__).parent
data = json.loads((ROOT / "catalog.json").read_text())
IMAGE_MAP = json.loads((ROOT / "image-map.json").read_text())

def local_img(url: str) -> str:
    return IMAGE_MAP.get(url) or url

COUNTS = {
    "compromiso": 21,
    "clasicas": 14,
    "titanio": 50,
    "tungsteno": 607,
    "elyella": 110,
    "arras": 4,
    "churumbelas": 10,
}

COLLECTION_COPY = {
    "compromiso": {
        "nav": "Compromiso",
        "heading": "Anillos de compromiso",
        "lead": "Diseños para armar a tu medida: eliges material y tamaño de diamante. Calidad G VS2, según la ficha de cada modelo.",
    },
    "elyella": {
        "nav": "Él y ella",
        "heading": "Argollas él y ella",
        "lead": "Pares de argollas de matrimonio, en distintos metales y anchos.",
    },
    "clasicas": {
        "nav": "Clásicas",
        "heading": "Argollas clásicas de oro",
        "lead": "Argollas lisas en oro de 14k, perfil media caña o flat, con sistema Comfort Fit.",
    },
    "titanio": {
        "nav": "Titanio",
        "heading": "Argollas de titanio",
        "lead": "Ligeras y resistentes, con anchos desde 2 mm.",
    },
    "tungsteno": {
        "nav": "Tungsteno",
        "heading": "Argollas de tungsteno",
        "lead": "El catálogo más amplio de la tienda: 607 modelos activos en esta colección.",
    },
    "churumbelas": {
        "nav": "Churumbelas",
        "heading": "Churumbelas de diamante",
        "lead": "Anillos tipo churumbela en oro de 14k, con diamante natural calidad G VS2, según cada ficha.",
    },
    "arras": {
        "nav": "Arras",
        "heading": "Arras",
        "lead": "Arras de madera para la ceremonia.",
    },
}

# Light typography cleanup of existing copy only (no new claims).
TYPO_FIX = [
    (r"\bTAMANO\b", "TAMAÑO"),
    (r"\btamano\b", "tamaño"),
    (r"\b[Tt]amaño de diamante\b", "tamaño de diamante"),
    (r"\bdiseno\b", "diseño"),
    (r"\bDiseno\b", "Diseño"),
    (r"\btambien\b", "también"),
    (r"\bTambien\b", "También"),
    (r"\blinea\b", "línea"),
    (r"\bLinea\b", "Línea"),
    (r"\bChrumbela\b", "Churumbela"),
    (r"\bchrumbela\b", "churumbela"),
    (r"\bfabrica\b", "fabrica"),  # "se fabrica" is correct; "de fabrica" would be fábrica
    (r"\ben linea\b", "en línea"),
    (r"\bcomodi(?=\s|$)", "comodidad"),
    (r"\bconfo(?=\s|$)", "Comfort Fit"),
    (r"\bconfort fit\b", "Comfort Fit"),
    (r"\bConfort Fit\b", "Comfort Fit"),
    (r"\bconfort\b", "Comfort Fit"),
    (r"artÃ­culos", "artículos"),
    (r"tecnologÃ­a", "tecnología"),
    (r"artÃ\xadculos", "artículos"),
    (r"tecnologÃ\xada", "tecnología"),
]


def typo_fix(text: str) -> str:
    if not text:
        return text
    for pat, repl in TYPO_FIX:
        text = re.sub(pat, repl, text)
    return text


def sentence_case_if_all_caps(text: str) -> str:
    if not text:
        return text
    letters = [c for c in text if c.isalpha()]
    if letters and all(c.isupper() for c in letters):
        text = text.lower()
        # capitalize first letter and after sentence punctuation
        def cap(m):
            return m.group(1) + m.group(2).upper()
        text = re.sub(r"(^|[.!?]\s+)([a-záéíóúñü])", cap, text)
    return typo_fix(text)


def pretty_title(title: str) -> str:
    title = typo_fix(title.strip())
    letters = [c for c in title if c.isalpha()]
    if letters and all(c.isupper() for c in letters):
        title = title.title()
        title = re.sub(r"\bMm\b", "mm", title)
        title = re.sub(r"(\d)\s*Mm\b", r"\1 mm", title)
        title = re.sub(r"(\d)Mm\b", r"\1 mm", title)
        title = re.sub(r"\bDe\b", "de", title)
        title = re.sub(r"\bEn\b", "en", title)
        title = re.sub(r"\bY\b", "y", title)
        title = re.sub(r"\bLa\b", "la", title)
        title = re.sub(r"\bEl\b", "el", title)
        title = re.sub(r"\bTi\b", "Ti", title)
        title = re.sub(r"\bTr\b", "TR", title)
    # 3MM at end even if mixed
    title = re.sub(r"(\d)\s*MM\b", r"\1 mm", title)
    title = re.sub(r"(\d)MM\b", r"\1 mm", title)
    if title.startswith("Crown yellow"):
        title = "Crown Yellow"
    return title


def money(n: float) -> str:
    return f"${n:,.0f}"


def price_label(p) -> str:
    mn, mx = p["price_min"], p["price_max"]
    if abs(mx - mn) > 0.5:
        return f"Desde {money(mn)} MXN"
    return f"{money(mn)} MXN"


def esc(s: str) -> str:
    return html.escape(s or "")


def product_card(p, category_fallback=""):
    title = pretty_title(p["title"])
    typ = p["type"] or category_fallback
    desc = sentence_case_if_all_caps(p["desc"])
    img = local_img(p["image"])
    alt = p.get("alt") or title
    return f"""
    <article class="card" data-title="{esc(title)}" data-type="{esc(typ)}" data-price="{esc(price_label(p))}" data-desc="{esc(desc)}" data-img="{esc(img)}" data-url="{esc(p['url'])}" data-alt="{esc(alt)}">
      <button class="card-hit" type="button" aria-label="Ver {esc(title)}">
        <div class="card-media">
          <img src="{esc(img)}" alt="{esc(alt)}" loading="lazy" width="600" height="600">
        </div>
        <div class="card-body">
          <p class="eyebrow">{esc(typ)}</p>
          <h3>{esc(title)}</h3>
          <p class="price">{esc(price_label(p))}</p>
          <span class="text-link">Ver detalles</span>
        </div>
      </button>
    </article>
    """


def collection_section(key):
    meta = COLLECTION_COPY[key]
    col = data[key]
    cards = "\n".join(product_card(p, col["title"]) for p in col["products"])
    count = COUNTS[key]
    more = ""
    if count > len(col["products"]):
        more = f'<p class="section-more">Mostramos {len(col["products"])} de {count} productos de esta colección. <a href="https://littium.com/collections/{esc(col["handle"])}" target="_blank" rel="noopener">Ver todos en la tienda actual</a>.</p>'
    return f"""
    <section class="section" id="{key}">
      <div class="container">
        <header class="section-head">
          <p class="eyebrow">{count} modelos</p>
          <h2>{esc(meta["heading"])}</h2>
          <p class="lead">{esc(meta["lead"])}</p>
        </header>
        <div class="grid products">
          {cards}
        </div>
        {more}
      </div>
    </section>
    """


# Collection mosaic tiles
TILES = [
    ("compromiso", "Anillos de compromiso", "21 diseños para armar"),
    ("elyella", "Argollas él y ella", "110 pares"),
    ("clasicas", "Argollas clásicas", "14 modelos de oro 14k"),
    ("titanio", "Argollas de titanio", "50 modelos"),
    ("tungsteno", "Argollas de tungsteno", "607 modelos"),
    ("churumbelas", "Churumbelas", "10 diseños con diamante"),
    ("arras", "Arras", "4 modelos"),
]


def tile_html(key, title, subtitle):
    img = local_img(data[key]["products"][0]["image"])
    return f"""
    <a class="tile" href="#{key}">
      <img src="{esc(img)}" alt="{esc(title)}" loading="lazy" width="800" height="800">
      <div class="tile-overlay">
        <h3>{esc(title)}</h3>
        <p>{esc(subtitle)}</p>
      </div>
    </a>
    """


hero_img = local_img(data["compromiso"]["products"][0]["image"])  # The Setting White
gift = data["gift"]["products"][0]
gift_desc = sentence_case_if_all_caps(gift["desc"])

nav_items = "\n".join(
    f'<li><a href="#{k}">{esc(COLLECTION_COPY[k]["nav"])}</a></li>'
    for k in ["compromiso", "elyella", "clasicas", "titanio", "tungsteno", "churumbelas", "arras"]
)

sections = "\n".join(
    collection_section(k)
    for k in ["compromiso", "elyella", "clasicas", "titanio", "tungsteno", "churumbelas", "arras"]
)

tiles = "\n".join(tile_html(*t) for t in TILES)

html_out = f"""<!DOCTYPE html>
<html lang="es-MX">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Littium Joyeros — prueba de diseño</title>
  <meta name="description" content="Prueba de diseño para Littium Joyería: argollas de matrimonio y anillos de compromiso elaborados artesanalmente. Esta página no es la tienda en vivo.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
  <link rel="icon" href="logo.png">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <a class="skip" href="#contenido">Saltar al contenido</a>

  <div class="demo-banner">
    Esta es una prueba de cómo podría verse la tienda, hecha fuera de Shopify. No se cambió nada en la tienda en vivo.
    Precios y fotos son reales, tomados el 27 de noviembre de 2026 (hora de la Ciudad de México).
  </div>

  <header class="site-header">
    <div class="container header-row">
      <a class="logo" href="#inicio" aria-label="Littium Joyeros, inicio">
        <img src="logo.png" alt="Littium Joyeros" width="429" height="129">
      </a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Abrir menú">
        <span></span><span></span>
      </button>
      <nav id="menu" class="nav">
        <ul>
          {nav_items}
          <li><a href="#nosotros">Nosotros</a></li>
          <li><a class="nav-cta" href="#contacto">Cotizar</a></li>
        </ul>
      </nav>
    </div>
  </header>

  <main id="contenido">
    <section class="hero" id="inicio">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">Joyería para bodas · Ciudad de México</p>
          <h1>El anillo con el que van a decir que sí.</h1>
          <p class="lead">Somos fabricantes directos de argollas de matrimonio y anillos de compromiso, elaborados artesanalmente. Trabajamos con diamantes GIA y hacemos diseños a tu medida.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#compromiso">Ver anillos de compromiso</a>
            <a class="btn btn-ghost" href="#elyella">Ver argollas</a>
          </div>
        </div>
        <figure class="hero-photo">
          <img src="{esc(hero_img)}" alt="Anillo de compromiso The Setting White, oro blanco y diamante">
          <figcaption>The Setting White · desde {money(data['compromiso']['products'][0]['price_min'])} MXN</figcaption>
        </figure>
      </div>
    </section>

    <section class="facts" aria-label="Datos de la casa">
      <div class="container facts-row">
        <p><strong>Fabricantes directos</strong> Argollas y anillos elaborados artesanalmente</p>
        <p><strong>Diamantes GIA</strong> Según la ficha de cada modelo</p>
        <p><strong>25 años</strong> En joyería para bodas</p>
        <p><strong>Más de 900 diseños</strong> Argollas, anillos, churumbelas y arras</p>
      </div>
    </section>

    <section class="section" id="colecciones">
      <div class="container">
        <header class="section-head">
          <p class="eyebrow">Colecciones</p>
          <h2>Encuentra el estilo de su anillo.</h2>
          <p class="lead">Argollas, anillos de compromiso, churumbelas y arras, agrupados para que encuentres el tuyo más fácil.</p>
        </header>
        <div class="grid tiles">
          {tiles}
        </div>
      </div>
    </section>

    {sections}

    <section class="gift" id="regalo">
      <div class="container gift-grid">
        <figure>
          <img src="{esc(local_img(gift['image']))}" alt="{esc(gift['alt'] or 'Tarjeta de regalo Littium')}">
        </figure>
        <div>
          <p class="eyebrow">Un detalle</p>
          <h2>{esc(pretty_title(gift['title']))}</h2>
          <p class="lead">{esc(gift_desc)}</p>
          <p class="price">{esc(price_label(gift))}</p>
          <a class="btn btn-primary" href="{esc(gift['url'])}" target="_blank" rel="noopener">Ver tarjeta de regalo</a>
        </div>
      </div>
    </section>

    <section class="section about" id="nosotros">
      <div class="container about-grid">
        <div>
          <p class="eyebrow">Sobre Littium</p>
          <h2>25 años haciendo joyería para bodas.</h2>
          <p>Somos fabricantes directos de argollas de matrimonio y anillos de compromiso, todo elaborado artesanalmente. Trabajamos con diamantes GIA y hacemos diseños exclusivos.</p>
        </div>
        <blockquote>
          <p>Tenemos la misión de poner al alcance del consumidor final la mayor variedad de productos de joyería para bodas a precios competitivos, conservando la calidad y el diseño que siempre nos ha distinguido durante 25 años.</p>
          <cite>De la página Sobre Littium</cite>
        </blockquote>
      </div>
    </section>

    <section class="section contact" id="contacto">
      <div class="container contact-grid">
        <div>
          <p class="eyebrow">Hablemos</p>
          <h2>Pide una cotización o arma tu anillo.</h2>
          <p class="lead">Cuéntanos el modelo, la medida y el material que te interesa. Te respondemos con el precio y los tiempos.</p>
        </div>
        <div class="contact-card">
          <p><span class="label">Correo</span> <a href="mailto:Ventas@littium.com">Ventas@littium.com</a></p>
          <p><span class="label">Teléfono</span> <a href="tel:+525584218419">55 8421 8419</a></p>
          <p><span class="label">Dónde</span> Ciudad de México · tienda en línea</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="mailto:Ventas@littium.com?subject=Cotizaci%C3%B3n%20Littium">Escribir a ventas</a>
            <a class="btn btn-ghost" href="tel:+525584218419">Llamar</a>
          </div>
          <p class="note">También puedes pedir cotización por correo o teléfono. Un asesor te confirma medida, material y tiempos de entrega.</p>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div>
        <img class="logo-foot" src="logo.png" alt="Littium Joyeros" width="200" height="60">
        <p>Littium Joyería · Ciudad de México</p>
      </div>
      <nav>
        <p class="eyebrow">Colecciones</p>
        <ul>
          <li><a href="#compromiso">Anillos de compromiso</a></li>
          <li><a href="#elyella">Argollas él y ella</a></li>
          <li><a href="#clasicas">Argollas clásicas</a></li>
          <li><a href="#titanio">Titanio</a></li>
          <li><a href="#tungsteno">Tungsteno</a></li>
          <li><a href="#churumbelas">Churumbelas</a></li>
          <li><a href="#arras">Arras</a></li>
        </ul>
      </nav>
      <nav>
        <p class="eyebrow">Información</p>
        <ul>
          <li><a href="#nosotros">Sobre Littium</a></li>
          <li><a href="#contacto">Contacto</a></li>
          <li><a href="https://littium.com/pages/formas-de-pago" target="_blank" rel="noopener">Formas de pago</a></li>
          <li><a href="https://littium.com/pages/cambios-y-devoluciones" target="_blank" rel="noopener">Cambios y devoluciones</a></li>
          <li><a href="https://littium.com/pages/politica-de-privacidad" target="_blank" rel="noopener">Política de privacidad</a></li>
        </ul>
      </nav>
    </div>
    <div class="container legal">
      <p>Prueba de diseño. No es la tienda en vivo ni se puede comprar desde aquí. Los productos, precios e imágenes pertenecen a Littium Joyería (littium.com).</p>
    </div>
  </footer>

  <div class="modal" id="modal" hidden>
    <div class="modal-backdrop" data-close></div>
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button class="modal-close" type="button" data-close aria-label="Cerrar">×</button>
      <img id="modal-img" alt="">
      <div class="modal-body">
        <p class="eyebrow" id="modal-type"></p>
        <h2 id="modal-title"></h2>
        <p class="price" id="modal-price"></p>
        <p id="modal-desc"></p>
        <a class="btn btn-primary" id="modal-link" href="#" target="_blank" rel="noopener">Ver en la tienda actual</a>
      </div>
    </div>
  </div>

  <script src="app.js"></script>
</body>
</html>
"""

(ROOT / "index.html").write_text(html_out)
print("Wrote index.html", len(html_out), "chars")
