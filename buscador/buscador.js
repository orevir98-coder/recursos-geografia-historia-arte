(function () {
  "use strict";

  const TIMEOUT_MS = 10000;
  const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos por sesión
  const CACHE_PREFIX = "buscador_cpr_cache_v2:";

  const TABS_CONFIG = {
    bibliografia: {
      id: "bibliografia",
      nombre: "Bibliografía",
      boton: "Buscar bibliografía",
      placeholder: "Ej.: Cantón de Cartagena, reforma agraria, Barroco murciano…",
      mostrarAnios: true,
      mostrarIdioma: true,
      mostrarSoloOA: true,
      mostrarIndicadores: false,
      mostrarOficiales: false,
      nota: "Consulta en paralelo en repositorios académicos abiertos y catálogos bibliográficos. Deduplicación automática por DOI y título.",
      limites: [10, 15],
      fuentes: [
        { id: "openalex", nombre: "OpenAlex", tipo: "Bibliografía académica" },
        { id: "crossref", nombre: "Crossref", tipo: "Bibliografía académica" },
        { id: "doaj", nombre: "DOAJ", tipo: "Artículo en acceso abierto" },
        { id: "zenodo", nombre: "Zenodo", tipo: "Repositorio de investigación" },
        { id: "openlibrary", nombre: "Open Library", tipo: "Catálogo bibliográfico" }
      ]
    },
    arte: {
      id: "arte",
      nombre: "Arte y patrimonio",
      boton: "Buscar obras y patrimonio",
      placeholder: "Ej.: Velázquez, Goya, Alhambra, Retablo…",
      mostrarAnios: false,
      mostrarIdioma: false,
      mostrarSoloOA: true,
      mostrarIndicadores: false,
      mostrarOficiales: false,
      nota: "Colecciones abiertas con miniatura verificada, autoría, datación, licencia y enlace oficial. Las obras se muestran íntegras sin recorte.",
      limites: [6, 10],
      fuentes: [
        { id: "met", nombre: "Met Museum", tipo: "Colección de museo" },
        { id: "aic", nombre: "Art Institute of Chicago", tipo: "Colección de museo" },
        { id: "cleveland", nombre: "Cleveland Museum of Art", tipo: "Colección de museo" },
        { id: "vam", nombre: "Victoria and Albert Museum", tipo: "Colección de museo" },
        { id: "commons", nombre: "Wikimedia Commons", tipo: "Archivo multimedia libre" }
      ]
    },
    estadistica: {
      id: "estadistica",
      nombre: "Estadística y datos",
      boton: "Buscar tablas e indicadores",
      placeholder: "Ej.: población, desempleo, PIB, esperanza de vida, turismo…",
      mostrarAnios: true,
      mostrarIdioma: false,
      mostrarSoloOA: false,
      mostrarIndicadores: true,
      mostrarOficiales: false,
      nota: "Combina búsqueda de conjuntos de datos oficiales con series reales de España y la Unión Europea mediante los indicadores clave.",
      limites: [8, 12],
      fuentes: [
        { id: "eurostat", nombre: "Eurostat", tipo: "Estadística europea" },
        { id: "worldbank", nombre: "Banco Mundial", tipo: "Indicador internacional" },
        { id: "ine", nombre: "INE (servicios.ine.es)", tipo: "Estadística oficial española" },
        { id: "datosgob", nombre: "datos.gob.es", tipo: "Datos abiertos de España" }
      ]
    },
    entidades: {
      id: "entidades",
      nombre: "Entidades y archivos",
      boton: "Buscar entidades",
      placeholder: "Ej.: Cantón de Cartagena, Murcia, Alfonso X…",
      mostrarAnios: false,
      mostrarIdioma: true,
      mostrarSoloOA: false,
      mostrarIndicadores: false,
      mostrarOficiales: true,
      nota: "Wikidata se etiqueta como base de datos estructurada y Wikipedia en español como obra de consulta general (no bibliografía revisada por pares).",
      limites: [10, 15],
      fuentes: [
        { id: "wikidata", nombre: "Wikidata", tipo: "Base de datos estructurada" },
        { id: "wikipedia", nombre: "Wikipedia en español", tipo: "Obra de consulta general" }
      ]
    }
  };

  const FUENTES_INFO = {};
  Object.values(TABS_CONFIG).forEach((t) => {
    t.fuentes.forEach((f) => {
      FUENTES_INFO[f.id] = f;
    });
  });

  // Indicadores clave verificados en vivo para España / UE
  const INDICADORES_CLAVE = {
    poblacion: {
      etiqueta: "Población total",
      termino: "población",
      eurostat: "tps00001",
      eurostatNombre: "Población a 1 de enero (España)",
      eurostatUnidad: "habitantes",
      wb: "SP.POP.TOTL",
      wbNombre: "Población total (España)",
      wbUnidad: "habitantes",
      ineTerm: "población"
    },
    desempleo: {
      etiqueta: "Tasa de desempleo",
      termino: "desempleo",
      eurostat: "une_rt_a",
      eurostatNombre: "Tasa de desempleo anual (España)",
      eurostatUnidad: "%",
      wb: "SL.UEM.TOTL.ZS",
      wbNombre: "Desempleo total (% población activa, España)",
      wbUnidad: "%",
      ineTerm: "población activa"
    },
    pib: {
      etiqueta: "PIB per cápita",
      termino: "PIB",
      eurostat: "sdg_08_10",
      eurostatNombre: "PIB real per cápita (España)",
      eurostatUnidad: "€ por habitante",
      wb: "NY.GDP.PCAP.CD",
      wbNombre: "PIB per cápita a precios actuales (España)",
      wbUnidad: "USD",
      ineTerm: "contabilidad"
    },
    esperanza_vida: {
      etiqueta: "Esperanza de vida",
      termino: "esperanza de vida",
      eurostat: "demo_mlexpec",
      eurostatNombre: "Esperanza de vida al nacer (España)",
      eurostatUnidad: "años",
      wb: "SP.DYN.LE00.IN",
      wbNombre: "Esperanza de vida al nacer (España)",
      wbUnidad: "años",
      ineTerm: "mortalidad"
    },
    fecundidad: {
      etiqueta: "Tasa de fecundidad",
      termino: "fecundidad",
      eurostat: "demo_frate",
      eurostatNombre: "Tasa de fecundidad (España)",
      eurostatUnidad: "hijos por mujer",
      wb: "SP.DYN.TFRT.IN",
      wbNombre: "Tasa de fertilidad total (España)",
      wbUnidad: "hijos por mujer",
      ineTerm: "movimiento natural"
    }
  };

  const ES_EN_EUROSTAT = {
    poblacion: "population",
    demografia: "demographic",
    desempleo: "unemployment",
    paro: "unemployment",
    empleo: "employment",
    pib: "gdp",
    economia: "economy",
    "esperanza de vida": "life expectancy",
    fecundidad: "fertility",
    mortalidad: "mortality",
    natalidad: "birth",
    inflacion: "inflation",
    precios: "price",
    turismo: "tourism",
    energia: "energy",
    agricultura: "agriculture",
    educacion: "education",
    migracion: "migration",
    inmigracion: "immigration",
    vivienda: "housing",
    comercio: "trade",
    clima: "climate",
    emisiones: "emission"
  };

  // Portales oficiales en español (Pestaña 4)
  const PORTALES_OFICIALES = [
    {
      id: "bne-bdh",
      nombre: "Biblioteca Digital Hispánica (BNE)",
      descripcion: "Manuscritos, libros antiguos, grabados, cartografía histórica y fotografía digitalizada.",
      directo: true,
      urlBase: "https://bnedigital.bne.es/bd/es/simple",
      urlBusqueda: (q) => "https://bnedigital.bne.es/bd/es/results?o=&w=" + encodeURIComponent(q) + "&f=text"
    },
    {
      id: "bne-hemeroteca",
      nombre: "Hemeroteca Digital (BNE)",
      descripcion: "Prensa y revistas históricas españolas de los siglos XVII al XX para análisis de fuentes primarias.",
      directo: true,
      urlBase: "https://hemerotecadigital.bne.es/hd/es/advanced",
      urlBusqueda: (q) => "https://hemerotecadigital.bne.es/hd/es/results?o=&w=" + encodeURIComponent(q) + "&f=text"
    },
    {
      id: "bvph",
      nombre: "Biblioteca Virtual de Prensa Histórica",
      descripcion: "Hemeroteca cooperativa del Ministerio de Cultura con cabeceras nacionales y regionales.",
      directo: true,
      urlBase: "https://prensahistorica.mcu.es/",
      urlBusqueda: (q) => "https://prensahistorica.mcu.es/es/consulta/resultados_busqueda.do?busq_texto=" + encodeURIComponent(q).replace(/%20/g, "+")
    },
    {
      id: "dialnet",
      nombre: "Dialnet",
      descripcion: "Portal bibliográfico de producción científica hispana en historia, geografía y arte.",
      directo: true,
      urlBase: "https://dialnet.unirioja.es/",
      urlBusqueda: (q) => "https://dialnet.unirioja.es/buscar/documentos?querysDismax.DOCUMENTAL_TODO=" + encodeURIComponent(q).replace(/%20/g, "+")
    },
    {
      id: "hispana",
      nombre: "Hispana",
      descripcion: "Agregador nacional del patrimonio cultural digital español y nodo hacia Europeana.",
      directo: true,
      urlBase: "https://hispana.mcu.es/es/inicio/inicio.do",
      urlBusqueda: (q) => "https://hispana.mcu.es/es/consulta/resultados_busqueda.do?busq_texto=" + encodeURIComponent(q).replace(/%20/g, "+")
    },
    {
      id: "europeana",
      nombre: "Europeana",
      descripcion: "Repositorio europeo de patrimonio cultural, mapas, prensa y obras artísticas (sin clave privada).",
      directo: true,
      urlBase: "https://www.europeana.eu/es",
      urlBusqueda: (q) => "https://www.europeana.eu/es/search?query=" + encodeURIComponent(q)
    },
    {
      id: "pares",
      nombre: "PARES (Portal de Archivos Españoles)",
      descripcion: "Documentos digitalizados de los archivos estatales. Pega la consulta en su buscador oficial.",
      directo: false,
      urlBase: "https://pares.cultura.gob.es/inicio.html"
    },
    {
      id: "ceres",
      nombre: "CER.ES (Colecciones de Museos de España)",
      descripcion: "Catálogo colectivo de museos españoles. Pega la consulta en su buscador oficial.",
      directo: false,
      urlBase: "https://ceres.mcu.es/"
    },
    {
      id: "rah",
      nombre: "Historia Hispánica (RAH)",
      descripcion: "Atlas y diccionario biográfico de la Real Academia de la Historia. Pega la consulta en su buscador.",
      directo: false,
      urlBase: "https://historia-hispanica.rah.es/"
    },
    {
      id: "aemet",
      nombre: "AEMET (Datos y climatología)",
      descripcion: "Series climatológicas, mapas y predicción oficial de España (la API OpenData exige clave privada).",
      directo: false,
      urlBase: "https://www.aemet.es/es/portada"
    },
    {
      id: "datos-bne",
      nombre: "datos.bne.es (Catálogo semántico BNE)",
      descripcion: "Su endpoint SPARQL no envía cabecera CORS para consultas desde navegador; abre su portal oficial.",
      directo: false,
      urlBase: "https://datos.bne.es/"
    }
  ];

  // Cachés ligeras en memoria de sesión para catálogos grandes
  const memCache = {
    eurostatCatalog: null,
    wbCatalog: null,
    ineOps: null
  };

  function crearEstadoPestana(tabId) {
    return {
      termino: "",
      anioDesde: "",
      anioHasta: "",
      idioma: "es",
      limite: TABS_CONFIG[tabId].limites[0],
      indicadorActivo: null,
      activas: new Set(TABS_CONFIG[tabId].fuentes.map((f) => f.id)),
      resultados: [],
      visibles: [],
      seleccionados: new Set(),
      filtroFuente: "todas",
      soloOA: false,
      orden: "relevancia",
      estadosFuentes: {},
      haBuscado: false
    };
  }

  const estado = {
    tabActiva: "bibliografia",
    buscando: false,
    porPestana: {
      bibliografia: crearEstadoPestana("bibliografia"),
      arte: crearEstadoPestana("arte"),
      estadistica: crearEstadoPestana("estadistica"),
      entidades: crearEstadoPestana("entidades")
    }
  };

  // Referencias DOM
  const elTabs = Array.from(document.querySelectorAll(".btn-pestana"));
  const elTabPanel = document.getElementById("panel-resultados-general");
  const elForm = document.getElementById("form-busqueda");
  const elTermino = document.getElementById("campo-termino");
  const elBtnBuscar = document.getElementById("btn-buscar");
  const elTextoBtnBuscar = document.getElementById("texto-btn-buscar");
  const elBandaIndicadores = document.getElementById("banda-indicadores");
  const elBtnsIndicador = Array.from(document.querySelectorAll(".btn-indicador"));
  const elGrupoAnioDesde = document.getElementById("grupo-anio-desde");
  const elGrupoAnioHasta = document.getElementById("grupo-anio-hasta");
  const elAnioDesde = document.getElementById("campo-anio-desde");
  const elAnioHasta = document.getElementById("campo-anio-hasta");
  const elGrupoIdioma = document.getElementById("grupo-idioma");
  const elIdioma = document.getElementById("campo-idioma");
  const elLimite = document.getElementById("campo-limite");
  const elNotaTab = document.getElementById("nota-tab");
  const elFuentesCasillas = document.getElementById("fuentes-casillas");
  const elValidacion = document.getElementById("mensaje-validacion");

  const elPanelEstados = document.getElementById("panel-estados");
  const elListaEstados = document.getElementById("lista-estados");
  const elSeccionResultados = document.getElementById("seccion-resultados");
  const elFiltroFuente = document.getElementById("filtro-fuente-rapido");
  const elWrapSoloOA = document.getElementById("wrap-solo-oa");
  const elSoloOA = document.getElementById("filtro-solo-oa");
  const elOrden = document.getElementById("orden-resultados");
  const elContador = document.getElementById("contador-resultados");
  const elBtnSelVisibles = document.getElementById("btn-seleccionar-visibles");
  const elBtnLimpiarSel = document.getElementById("btn-limpiar-seleccion");
  const elEstadoVacio = document.getElementById("estado-vacio-resultados");
  const elTextoVacio = document.getElementById("texto-vacio-resultados");
  const elListaResultados = document.getElementById("lista-resultados");

  const elPanelOficiales = document.getElementById("panel-oficiales");
  const elConsultaPreparada = document.getElementById("texto-consulta-preparada");
  const elBtnCopiarConsulta = document.getElementById("btn-copiar-consulta");
  const elRejillaOficiales = document.getElementById("rejilla-oficiales");

  const elBarraExportacion = document.getElementById("barra-exportacion");
  const elResumenSel = document.getElementById("resumen-seleccion");
  const elBtnCsv = document.getElementById("btn-exportar-csv");
  const elBtnMd = document.getElementById("btn-exportar-md");
  const elBtnApa = document.getElementById("btn-copiar-apa");
  const elNotaExportacion = document.getElementById("nota-exportacion");
  const elToast = document.getElementById("aviso-toast");

  let toastTimer = null;

  function st() {
    return estado.porPestana[estado.tabActiva];
  }

  function mostrarToast(texto) {
    elToast.textContent = texto;
    elToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 3200);
  }

  function crearEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function limpiarHtml(raw) {
    if (!raw) return "";
    const tmp = document.createElement("div");
    tmp.innerHTML = String(raw);
    return (tmp.textContent || "").replace(/\s+/g, " ").trim();
  }

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizarDoi(doi) {
    if (!doi) return "";
    return String(doi)
      .trim()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .replace(/^doi:\s*/i, "")
      .toLowerCase();
  }

  function normalizarTitulo(titulo) {
    return normalizarTexto(titulo).replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function similitudJaccard(a, b) {
    const wa = a.split(" ").filter((w) => w.length > 2);
    const wb = b.split(" ").filter((w) => w.length > 2);
    if (wa.length < 4 || wb.length < 4) return 0;
    const sa = new Set(wa);
    const sb = new Set(wb);
    let inter = 0;
    sa.forEach((w) => {
      if (sb.has(w)) inter += 1;
    });
    const union = sa.size + sb.size - inter;
    return union > 0 ? inter / union : 0;
  }

  function recortarTexto(texto, max) {
    const limpio = String(texto || "").replace(/\s+/g, " ").trim();
    if (limpio.length <= max) return limpio;
    return limpio.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  function formatearNumero(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return String(n);
    if (Math.abs(n) >= 1000) {
      return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(n);
    }
    return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(n);
  }

  // Caché temporal en sessionStorage
  function claveCache(tab, fid, params) {
    return (
      CACHE_PREFIX +
      [
        tab,
        fid,
        normalizarTexto(params.termino),
        params.anioDesde || "",
        params.anioHasta || "",
        params.idioma || "",
        params.limite || "",
        params.indicadorClave || ""
      ].join("|")
    );
  }

  function leerCache(clave) {
    try {
      const raw = sessionStorage.getItem(clave);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || Date.now() - obj.ts > CACHE_TTL_MS) {
        sessionStorage.removeItem(clave);
        return null;
      }
      return obj.items;
    } catch (_err) {
      return null;
    }
  }

  function guardarCache(clave, items) {
    try {
      sessionStorage.setItem(clave, JSON.stringify({ ts: Date.now(), items }));
    } catch (_err) {
      // Cuota excedida o navegación privada: ignorar silenciosamente
    }
  }

  async function fetchConTimeout(url, timeoutMs, opciones, externalSignal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    try {
      return await fetch(url, Object.assign({ signal: controller.signal }, opciones || {}));
    } finally {
      clearTimeout(timer);
    }
  }

  function clasificarError(err) {
    if (err && err.name === "AbortError") return "tiempo agotado";
    if (err && (err.codigoEstado === 429 || err.codigoEstado === 403 || err.codigoEstado === 410)) {
      return "bloqueada por CORS o límite de uso";
    }
    if (err instanceof TypeError) return "bloqueada por CORS o límite de uso";
    return "bloqueada por CORS o límite de uso";
  }

  function reconstruirResumenOpenAlex(index) {
    if (!index || typeof index !== "object") return "";
    const pares = [];
    Object.keys(index).forEach((palabra) => {
      const pos = index[palabra];
      if (Array.isArray(pos)) pos.forEach((p) => pares.push([p, palabra]));
    });
    if (!pares.length) return "";
    pares.sort((a, b) => a[0] - b[0]);
    return pares.map((p) => p[1]).join(" ").replace(/\s+/g, " ").trim();
  }

  function formatearAutorApa(nombre) {
    const limpio = String(nombre || "").replace(/\s+/g, " ").trim();
    if (!limpio) return "";
    if (limpio.includes(",")) {
      const partes = limpio.split(",");
      const ape = partes[0].trim();
      const inic = partes
        .slice(1)
        .join(" ")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0].toUpperCase() + ".")
        .join(" ");
      return inic ? ape + ", " + inic : ape;
    }
    const tokens = limpio.split(/\s+/).filter(Boolean);
    if (tokens.length === 1) return tokens[0];
    const ape = tokens[tokens.length - 1];
    const inic = tokens
      .slice(0, -1)
      .map((n) => n[0].toUpperCase() + ".")
      .join(" ");
    return ape + ", " + inic;
  }

  function formatearAutoresListaApa(autores) {
    if (!Array.isArray(autores) || !autores.length) return "";
    const form = autores.map(formatearAutorApa).filter(Boolean);
    if (!form.length) return "";
    if (form.length === 1) return form[0];
    if (form.length === 2) return form[0] + " y " + form[1];
    if (form.length <= 20) return form.slice(0, -1).join(", ") + " y " + form[form.length - 1];
    return form.slice(0, 19).join(", ") + ", … " + form[form.length - 1];
  }

  function generarCitaApa(item) {
    const enlace = item.doi ? "https://doi.org/" + item.doi : item.url || "";
    if (item.dominio === "arte") {
      const autor = item.autores && item.autores.length ? item.autores[0] : "Autoría desconocida";
      const dat = item.datacion || "s. f.";
      return (
        autor +
        ". (" +
        dat +
        "). " +
        (item.titulo || "Obra sin título") +
        " [" +
        (item.licencia || "Licencia por verificar") +
        "]. " +
        (item.museo || "") +
        "." +
        (enlace ? " " + enlace : "")
      )
        .replace(/\s+/g, " ")
        .trim();
    }
    if (item.dominio === "estadistica") {
      const per = item.periodo || "s. f.";
      const org = item.organismo || "Organismo oficial";
      const cod = item.codigoTabla ? " (" + item.codigoTabla + ")" : "";
      return (org + ". (" + per + "). " + item.titulo + cod + "." + (enlace ? " " + enlace : ""))
        .replace(/\s+/g, " ")
        .trim();
    }
    const anio = item.anio ? String(item.anio) : "s. f.";
    const titulo = item.titulo || "Sin título";
    if (item.tipoRegistro === "Base de datos estructurada") {
      return "Wikidata. (" + anio + "). " + titulo + " [base de datos estructurada]. Fundación Wikimedia." + (enlace ? " " + enlace : "");
    }
    if (item.tipoRegistro === "Obra de consulta general") {
      return titulo + ". (" + anio + "). En Wikipedia, la enciclopedia libre." + (enlace ? " " + enlace : "");
    }
    const autoresStr = formatearAutoresListaApa(item.autores);
    const pub = item.publicacion ? " " + item.publicacion + "." : "";
    const inicio = autoresStr ? autoresStr + " (" + anio + "). " : titulo + ". (" + anio + "). ";
    const cuerpo = autoresStr ? titulo + "." : "";
    return (inicio + cuerpo + pub + (enlace ? " " + enlace : "")).replace(/\s+/g, " ").trim();
  }

  // ==================== CONECTORES PESTAÑA 1: BIBLIOGRAFÍA ====================

  async function consultarOpenAlex(p) {
    const filtros = [];
    if (p.anioDesde || p.anioHasta) {
      filtros.push("publication_year:" + (p.anioDesde || "1400") + "-" + (p.anioHasta || "2026"));
    }
    if (p.idioma === "es") filtros.push("language:es");
    const select = "id,doi,display_name,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index,type";
    const qs = new URLSearchParams({ search: p.termino, "per-page": String(p.limite), select });
    if (filtros.length) qs.set("filter", filtros.join(","));

    let resp = await fetchConTimeout("https://api.openalex.org/works?" + qs.toString(), TIMEOUT_MS);
    if (resp.status === 429) {
      const qsFb = new URLSearchParams({ filter: ["title.search:" + p.termino].concat(filtros).join(","), "per-page": String(p.limite), select });
      resp = await fetchConTimeout("https://api.openalex.org/works?" + qsFb.toString(), TIMEOUT_MS);
    }
    if (!resp.ok) {
      const e = new Error("OpenAlex HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    return (Array.isArray(data.results) ? data.results : []).map((w, idx) => {
      const doi = normalizarDoi(w.doi);
      const autores = (Array.isArray(w.authorships) ? w.authorships : [])
        .map((a) => (a && a.author && a.author.display_name ? a.author.display_name.trim() : ""))
        .filter(Boolean);
      const loc = w.primary_location || {};
      const src = loc.source || {};
      const oa = w.open_access || {};
      const esOA = Boolean(oa.is_oa);
      return {
        id: "oa-" + (w.id ? w.id.split("/").pop() : idx),
        dominio: "bibliografia",
        fuentes: ["openalex"],
        tipoRegistro: "Bibliografía académica",
        titulo: (w.display_name || w.title || "Sin título").trim(),
        autores,
        anio: w.publication_year ? Number(w.publication_year) : null,
        publicacion: src.display_name || "",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto" : "No abierto / consultar",
        doi,
        doiOId: doi || (w.id ? w.id.split("/").pop() : ""),
        resumen: recortarTexto(reconstruirResumenOpenAlex(w.abstract_inverted_index), 300),
        url: oa.oa_url || loc.landing_page_url || (doi ? "https://doi.org/" + doi : w.id || ""),
        ordenOriginal: idx
      };
    });
  }

  async function consultarCrossref(p) {
    const qs = new URLSearchParams({ query: p.termino, rows: String(p.limite) });
    const filtros = [];
    if (p.anioDesde) filtros.push("from-pub-date:" + p.anioDesde + "-01-01");
    if (p.anioHasta) filtros.push("until-pub-date:" + p.anioHasta + "-12-31");
    if (filtros.length) qs.set("filter", filtros.join(","));

    const resp = await fetchConTimeout("https://api.crossref.org/works?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Crossref HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const items = (data && data.message && Array.isArray(data.message.items)) ? data.message.items : [];
    return items.map((it, idx) => {
      const doi = normalizarDoi(it.DOI);
      const autores = (Array.isArray(it.author) ? it.author : [])
        .map((a) => {
          const g = (a.given || "").trim();
          const f = (a.family || "").trim();
          return f && g ? f + ", " + g : f || g || (a.name || "").trim();
        })
        .filter(Boolean);
      const dp = (it["published-print"] && it["published-print"]["date-parts"]) ||
        (it["published-online"] && it["published-online"]["date-parts"]) ||
        (it.issued && it.issued["date-parts"]) ||
        (it.created && it.created["date-parts"]) || [];
      const anio = dp[0] && dp[0][0] ? Number(dp[0][0]) : null;
      const pub = (Array.isArray(it["container-title"]) && it["container-title"][0]) || it.publisher || "";
      const esOA = (Array.isArray(it.license) ? it.license : []).some((l) => /creativecommons\.org/i.test(l && l.URL ? l.URL : ""));
      return {
        id: "cr-" + (doi || idx),
        dominio: "bibliografia",
        fuentes: ["crossref"],
        tipoRegistro: "Bibliografía académica",
        titulo: (Array.isArray(it.title) && it.title[0] ? limpiarHtml(it.title[0]) : "Sin título").trim(),
        autores,
        anio,
        publicacion: limpiarHtml(pub),
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (CC)" : "No especificado",
        doi,
        doiOId: doi,
        resumen: recortarTexto(limpiarHtml(it.abstract || ""), 300),
        url: doi ? "https://doi.org/" + doi : (it.URL || ""),
        ordenOriginal: idx + 0.2
      };
    });
  }

  async function consultarDoaj(p) {
    const url = "https://doaj.org/api/search/articles/" + encodeURIComponent(p.termino) + "?pageSize=" + p.limite;
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("DOAJ HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const lista = [];
    (Array.isArray(data.results) ? data.results : []).forEach((r, idx) => {
      const b = r.bibjson || {};
      const anio = b.year ? Number(b.year) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const doiObj = (Array.isArray(b.identifier) ? b.identifier : []).find((id) => (id.type || "").toLowerCase() === "doi");
      const doi = doiObj ? normalizarDoi(doiObj.id) : "";
      const linkObj = (Array.isArray(b.link) ? b.link : []).find((l) => l.type === "fulltext") || (b.link && b.link[0]);
      const urlFinal = (linkObj && linkObj.url) || (doi ? "https://doi.org/" + doi : "");
      lista.push({
        id: "doaj-" + (r.id || idx),
        dominio: "bibliografia",
        fuentes: ["doaj"],
        tipoRegistro: "Artículo en acceso abierto",
        titulo: limpiarHtml(b.title || "Sin título"),
        autores: (Array.isArray(b.author) ? b.author : []).map((a) => (a.name || "").trim()).filter(Boolean),
        anio,
        publicacion: (b.journal && b.journal.title) || "",
        accesoAbierto: true,
        accesoAbiertoTexto: "Acceso abierto (DOAJ)",
        doi,
        doiOId: doi || r.id || "",
        resumen: recortarTexto(limpiarHtml(b.abstract || ""), 300),
        url: urlFinal,
        ordenOriginal: idx + 0.35
      });
    });
    return lista;
  }

  async function consultarZenodo(p) {
    const url = "https://zenodo.org/api/records?q=" + encodeURIComponent(p.termino) + "&size=" + p.limite;
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Zenodo HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const hits = (data && data.hits && Array.isArray(data.hits.hits)) ? data.hits.hits : [];
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const out = [];
    hits.forEach((h, idx) => {
      const m = h.metadata || {};
      const anio = m.publication_date ? Number(String(m.publication_date).slice(0, 4)) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const doi = normalizarDoi(h.doi || m.doi || "");
      const esOA = m.access_right === "open";
      const pub = (m.journal && m.journal.title) || (m.resource_type && m.resource_type.title) || "Zenodo";
      out.push({
        id: "zen-" + (h.id || idx),
        dominio: "bibliografia",
        fuentes: ["zenodo"],
        tipoRegistro: "Repositorio de investigación",
        titulo: limpiarHtml(m.title || "Sin título"),
        autores: (Array.isArray(m.creators) ? m.creators : []).map((c) => (c.name || "").trim()).filter(Boolean),
        anio,
        publicacion: pub,
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (Zenodo)" : "Acceso restringido",
        doi,
        doiOId: doi || String(h.id || ""),
        resumen: recortarTexto(limpiarHtml(m.description || ""), 300),
        url: (h.links && h.links.self_html) || ("https://zenodo.org/records/" + h.id),
        ordenOriginal: idx + 0.5
      });
    });
    return out;
  }

  async function consultarOpenLibrary(p) {
    const qs = new URLSearchParams({
      q: p.termino,
      limit: String(p.limite),
      fields: "key,title,author_name,first_publish_year,publisher,language,cover_i,ebook_access"
    });
    if (p.idioma === "es") qs.set("language", "spa");
    const resp = await fetchConTimeout("https://openlibrary.org/search.json?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Open Library HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const out = [];
    (Array.isArray(data.docs) ? data.docs : []).forEach((doc, idx) => {
      const anio = doc.first_publish_year ? Number(doc.first_publish_year) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const esOA = doc.ebook_access === "public";
      out.push({
        id: "ol-" + (doc.key || idx).replace(/\//g, "_"),
        dominio: "bibliografia",
        fuentes: ["openlibrary"],
        tipoRegistro: "Catálogo bibliográfico",
        titulo: (doc.title || "Sin título").trim(),
        autores: Array.isArray(doc.author_name) ? doc.author_name : [],
        anio,
        publicacion: (Array.isArray(doc.publisher) && doc.publisher[0]) || "Open Library",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Lectura abierta" : (doc.ebook_access === "borrowable" ? "Préstamo digital" : "Referencia catalográfica"),
        doi: "",
        doiOId: doc.key || "",
        resumen: "",
        url: "https://openlibrary.org" + (doc.key || ""),
        ordenOriginal: idx + 0.65
      });
    });
    return out;
  }

  // ==================== CONECTORES PESTAÑA 2: ARTE Y PATRIMONIO ====================

  async function consultarMet(p) {
    // Endpoint oficial vigente v1.1/search (v1/search retirado con HTTP 410 el 01/10/2026)
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({
        hasImages: "true",
        q: p.termino,
        limit: String(Math.min(p.limite, 8)),
        offset: "0"
      });
      const resp = await fetch("https://collectionapi.metmuseum.org/public/collection/v1.1/search?" + qs.toString(), {
        signal: controller.signal
      });
      if (!resp.ok) {
        const e = new Error("Met HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      const data = await resp.json();
      const ids = Array.isArray(data.objectIDs) ? data.objectIDs.slice(0, Math.min(p.limite, 8)) : [];
      if (!ids.length) return [];
      const detalles = await Promise.all(
        ids.map((id) =>
          fetch("https://collectionapi.metmuseum.org/public/collection/v1/objects/" + id, { signal: controller.signal })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        )
      );
      return detalles
        .filter((obj) => obj && (obj.primaryImageSmall || obj.primaryImage))
        .map((obj, idx) => {
          const esPD = Boolean(obj.isPublicDomain);
          return {
            id: "met-" + obj.objectID,
            dominio: "arte",
            fuentes: ["met"],
            tipoRegistro: "Colección de museo",
            titulo: (obj.title || "Obra sin título").trim(),
            autores: obj.artistDisplayName ? [obj.artistDisplayName] : ["Autoría desconocida"],
            datacion: obj.objectDate || "",
            anio: obj.objectBeginDate ? Number(obj.objectBeginDate) : null,
            museo: "The Metropolitan Museum of Art",
            publicacion: obj.medium || obj.department || "",
            licencia: esPD ? "Dominio público (CC0)" : "Consulta en museo",
            accesoAbierto: esPD,
            accesoAbiertoTexto: esPD ? "Dominio público (CC0)" : "Uso restringido",
            miniatura: obj.primaryImageSmall || obj.primaryImage,
            url: obj.objectURL || ("https://www.metmuseum.org/art/collection/search/" + obj.objectID),
            doi: "",
            doiOId: "MET-" + obj.objectID,
            resumen: obj.medium || "",
            ordenOriginal: idx
          };
        });
    } finally {
      clearTimeout(timer);
    }
  }

  async function consultarAic(p) {
    const qs = new URLSearchParams({
      q: p.termino,
      limit: String(p.limite),
      fields: "id,title,artist_display,date_display,image_id,is_public_domain,place_of_origin,medium_display"
    });
    const resp = await fetchConTimeout("https://api.artic.edu/api/v1/artworks/search?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("AIC HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const iiifBase = (data.config && data.config.iiif_url) || "https://www.artic.edu/iiif/2";
    return (Array.isArray(data.data) ? data.data : [])
      .filter((it) => Boolean(it.image_id))
      .map((it, idx) => {
        const esPD = Boolean(it.is_public_domain);
        const anioM = String(it.date_display || "").match(/\d{3,4}/);
        return {
          id: "aic-" + it.id,
          dominio: "arte",
          fuentes: ["aic"],
          tipoRegistro: "Colección de museo",
          titulo: (it.title || "Obra sin título").trim(),
          autores: it.artist_display ? [String(it.artist_display).split("\n")[0]] : ["Autoría desconocida"],
          datacion: it.date_display || "",
          anio: anioM ? Number(anioM[0]) : null,
          museo: "Art Institute of Chicago",
          publicacion: it.medium_display || it.place_of_origin || "",
          licencia: esPD ? "Dominio público (CC0)" : "Consulta en museo",
          accesoAbierto: esPD,
          accesoAbiertoTexto: esPD ? "Dominio público (CC0)" : "Uso restringido",
          miniatura: iiifBase + "/" + it.image_id + "/full/400,/0/default.jpg",
          url: "https://www.artic.edu/artworks/" + it.id,
          doi: "",
          doiOId: "AIC-" + it.id,
          resumen: it.medium_display || "",
          ordenOriginal: idx + 0.15
        };
      });
  }

  async function consultarCleveland(p) {
    const qs = new URLSearchParams({ q: p.termino, has_image: "1", limit: String(p.limite) });
    const resp = await fetchConTimeout("https://openaccess-api.clevelandart.org/api/artworks/?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Cleveland HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    return (Array.isArray(data.data) ? data.data : [])
      .filter((it) => it.images && it.images.web && it.images.web.url)
      .map((it, idx) => {
        const esCC0 = String(it.share_license_status || "").toUpperCase() === "CC0";
        const anioM = String(it.creation_date || "").match(/\d{3,4}/);
        const autores = (Array.isArray(it.creators) ? it.creators : []).map((c) => c.description || "").filter(Boolean);
        return {
          id: "cle-" + it.id,
          dominio: "arte",
          fuentes: ["cleveland"],
          tipoRegistro: "Colección de museo",
          titulo: (it.title || "Obra sin título").trim(),
          autores: autores.length ? autores : ["Autoría desconocida"],
          datacion: it.creation_date || "",
          anio: anioM ? Number(anioM[0]) : null,
          museo: "Cleveland Museum of Art",
          publicacion: it.technique || "",
          licencia: esCC0 ? "CC0 (Open Access)" : (it.share_license_status || "Consulta en museo"),
          accesoAbierto: esCC0,
          accesoAbiertoTexto: esCC0 ? "Dominio público (CC0)" : (it.share_license_status || "Uso restringido"),
          miniatura: it.images.web.url,
          url: it.url || ("https://www.clevelandart.org/art/" + it.accession_number),
          doi: "",
          doiOId: "CMA-" + (it.accession_number || it.id),
          resumen: it.technique || "",
          ordenOriginal: idx + 0.3
        };
      });
  }

  async function consultarVam(p) {
    const qs = new URLSearchParams({ q: p.termino, images_exist: "1", page_size: String(p.limite) });
    const resp = await fetchConTimeout("https://api.vam.ac.uk/v2/objects/search?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("V&A HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    return (Array.isArray(data.records) ? data.records : [])
      .filter((r) => Boolean(r._primaryImageId))
      .map((r, idx) => {
        const anioM = String(r._primaryDate || "").match(/\d{3,4}/);
        const autor = (r._primaryMaker && r._primaryMaker.name) || "Autoría desconocida";
        return {
          id: "vam-" + r.systemNumber,
          dominio: "arte",
          fuentes: ["vam"],
          tipoRegistro: "Colección de museo",
          titulo: (r._primaryTitle || r.objectType || "Objeto sin título").trim(),
          autores: [autor],
          datacion: r._primaryDate || "",
          anio: anioM ? Number(anioM[0]) : null,
          museo: "Victoria and Albert Museum",
          publicacion: r.objectType || "",
          licencia: "Colección V&A (uso educativo)",
          accesoAbierto: false,
          accesoAbiertoTexto: "Uso educativo / consultar",
          miniatura: "https://framemark.vam.ac.uk/collections/" + r._primaryImageId + "/full/!400,400/0/default.jpg",
          url: "https://collections.vam.ac.uk/item/" + r.systemNumber,
          doi: "",
          doiOId: r.systemNumber || "",
          resumen: [r.objectType, r._primaryPlace].filter(Boolean).join(" · "),
          ordenOriginal: idx + 0.45
        };
      });
  }

  async function consultarCommons(p) {
    const qs = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrsearch: p.termino + " filetype:bitmap",
      gsrlimit: String(p.limite),
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata",
      iiurlwidth: "400"
    });
    const resp = await fetchConTimeout("https://commons.wikimedia.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Commons HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    if (data && data.error) {
      const e = new Error("Commons " + (data.error.code || "error"));
      e.codigoEstado = 429;
      throw e;
    }
    const pages = (data && data.query && data.query.pages) ? Object.values(data.query.pages) : [];
    return pages
      .filter((pg) => pg.imageinfo && pg.imageinfo[0] && /^image\/(jpeg|png|webp)$/.test(pg.imageinfo[0].mime || ""))
      .map((pg, idx) => {
        const ii = pg.imageinfo[0];
        const ext = ii.extmetadata || {};
        const lic = limpiarHtml((ext.LicenseShortName && ext.LicenseShortName.value) || "Licencia por verificar");
        const art = recortarTexto(limpiarHtml((ext.Artist && ext.Artist.value) || "Wikimedia Commons"), 80);
        const dat = limpiarHtml((ext.DateTimeOriginal && ext.DateTimeOriginal.value) || "");
        const anioM = dat.match(/\d{4}/);
        const esLibre = /(public\s*domain|\bpd\b|cc0|cc[\s-]*by)/i.test(lic) && !/(\bnc\b|\bnd\b)/i.test(lic);
        const titulo = String(pg.title || "").replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
        return {
          id: "wmc-" + pg.pageid,
          dominio: "arte",
          fuentes: ["commons"],
          tipoRegistro: "Archivo multimedia libre",
          titulo: titulo || "Archivo sin título",
          autores: [art],
          datacion: dat ? dat.slice(0, 24) : "",
          anio: anioM ? Number(anioM[0]) : null,
          museo: "Wikimedia Commons",
          publicacion: (ii.width || 0) + "×" + (ii.height || 0) + " px",
          licencia: lic,
          accesoAbierto: esLibre,
          accesoAbiertoTexto: lic,
          miniatura: ii.thumburl || ii.url,
          url: ii.descriptionurl || ii.url,
          doi: "",
          doiOId: "pageid:" + pg.pageid,
          resumen: "",
          ordenOriginal: idx + 0.6
        };
      });
  }

  // ==================== CONECTORES PESTAÑA 3: ESTADÍSTICA Y DATOS ====================

  function traducirTerminoEurostat(termino) {
    const t = normalizarTexto(termino);
    for (const [es, en] of Object.entries(ES_EN_EUROSTAT)) {
      if (t.includes(es)) return en;
    }
    return t;
  }

  async function consultarEurostatSerie(code, nombre, unidad) {
    const url = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/" + code + "?geo=ES&lastTimePeriod=6&lang=EN";
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Eurostat HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const d = await resp.json();
    const dim = d.dimension || {};
    const timeCat = (dim.time && dim.time.category) || {};
    const timeIdx = timeCat.index || {};
    const sizes = d.size || [];
    const ids = d.id || [];
    const tPos = ids.indexOf("time");
    const vals = d.value || {};
    const keys = Object.keys(vals).map(Number).filter((k) => Number.isFinite(vals[k]));

    let periodo = "serie reciente";
    let ultimoDato = "";
    if (tPos >= 0 && Object.keys(timeIdx).length && keys.length) {
      const tiemposOrden = Object.entries(timeIdx).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
      // Calcular stride de la dimensión tiempo
      let stride = 1;
      for (let i = tPos + 1; i < sizes.length; i += 1) stride *= sizes[i];
      const tSize = sizes[tPos];
      const porAnio = new Map();
      keys.forEach((flat) => {
        const ti = Math.floor(flat / stride) % tSize;
        const an = tiemposOrden[ti];
        if (an && !porAnio.has(an)) porAnio.set(an, vals[flat]);
      });
      const aniosOrden = Array.from(porAnio.keys()).sort();
      if (aniosOrden.length) {
        periodo = aniosOrden[0] + "–" + aniosOrden[aniosOrden.length - 1];
        const ultAnio = aniosOrden[aniosOrden.length - 1];
        ultimoDato = "Último dato disponible (" + ultAnio + "): " + formatearNumero(porAnio.get(ultAnio)) + " " + unidad;
      }
    }
    return [
      {
        id: "est-ind-" + code,
        dominio: "estadistica",
        fuentes: ["eurostat"],
        tipoRegistro: "Serie estadística",
        organismo: "Eurostat",
        codigoTabla: code,
        titulo: nombre,
        periodo,
        anio: Number(periodo.slice(-4)) || null,
        ultimoDato,
        accesoAbierto: true,
        accesoAbiertoTexto: "Datos abiertos (Eurostat)",
        autores: ["Eurostat"],
        publicacion: "Eurostat Data Browser",
        resumen: d.label ? "Tabla oficial: " + d.label + "." : "",
        url: "https://ec.europa.eu/eurostat/databrowser/view/" + code + "/default/table?lang=en",
        doi: "",
        doiOId: code,
        ordenOriginal: 0
      }
    ];
  }

  async function consultarEurostat(p) {
    if (p.indicadorClave && INDICADORES_CLAVE[p.indicadorClave]) {
      const ind = INDICADORES_CLAVE[p.indicadorClave];
      return consultarEurostatSerie(ind.eurostat, ind.eurostatNombre, ind.eurostatUnidad);
    }
    if (!memCache.eurostatCatalog) {
      const resp = await fetchConTimeout(
        "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/dataflow/ESTAT/all?detail=allstubs&format=JSON",
        TIMEOUT_MS
      );
      if (!resp.ok) {
        const e = new Error("Eurostat cat HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      const d = await resp.json();
      memCache.eurostatCatalog = (d && d.link && Array.isArray(d.link.item)) ? d.link.item : [];
    }
    const qEn = traducirTerminoEurostat(p.termino);
    const qEs = normalizarTexto(p.termino);
    const matches = [];
    for (const item of memCache.eurostatCatalog) {
      const lbl = String(item.label || "");
      const code = (item.extension && item.extension.id) || "";
      const haystack = normalizarTexto(lbl + " " + code);
      if (haystack.includes(qEn) || haystack.includes(qEs)) {
        matches.push({
          id: "est-" + code,
          dominio: "estadistica",
          fuentes: ["eurostat"],
          tipoRegistro: "Tabla estadística",
          organismo: "Eurostat",
          codigoTabla: code,
          titulo: lbl || code,
          periodo: "Catálogo Eurostat vigente",
          anio: null,
          ultimoDato: "",
          accesoAbierto: true,
          accesoAbiertoTexto: "Datos abiertos (Eurostat)",
          autores: ["Eurostat"],
          publicacion: "Eurostat SDMX",
          resumen: "Conjunto de datos europeo oficial. Abre el visor interactivo para filtrar España, comunidades autónomas o UE-27.",
          url: "https://ec.europa.eu/eurostat/databrowser/view/" + encodeURIComponent(code) + "/default/table?lang=en",
          doi: "",
          doiOId: code,
          ordenOriginal: matches.length
        });
        if (matches.length >= p.limite) break;
      }
    }
    return matches;
  }

  async function consultarBancoMundialSerie(code, nombre, unidad, desde, hasta) {
    const rDesde = desde || "2015";
    const rHasta = hasta || "2025";
    const url = "https://api.worldbank.org/v2/country/ESP/indicator/" + code + "?format=json&date=" + rDesde + ":" + rHasta + "&per_page=20";
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("WorldBank HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const d = await resp.json();
    const rows = (Array.isArray(d) && Array.isArray(d[1]) ? d[1] : []).filter((r) => r.value !== null && r.value !== undefined);
    let periodo = rDesde + "–" + rHasta;
    let ultimoDato = "";
    let ultAnioNum = null;
    if (rows.length) {
      rows.sort((a, b) => Number(a.date) - Number(b.date));
      periodo = rows[0].date + "–" + rows[rows.length - 1].date;
      const ult = rows[rows.length - 1];
      ultAnioNum = Number(ult.date);
      ultimoDato = "España (" + ult.date + "): " + formatearNumero(Number(ult.value)) + " " + unidad;
    }
    return [
      {
        id: "wb-ind-" + code,
        dominio: "estadistica",
        fuentes: ["worldbank"],
        tipoRegistro: "Serie estadística",
        organismo: "Banco Mundial",
        codigoTabla: code,
        titulo: nombre,
        periodo,
        anio: ultAnioNum,
        ultimoDato,
        accesoAbierto: true,
        accesoAbiertoTexto: "Datos abiertos (CC BY 4.0)",
        autores: ["Banco Mundial"],
        publicacion: "World Development Indicators",
        resumen: "Serie histórica anual para España comparable internacionalmente.",
        url: "https://datos.bancomundial.org/indicador/" + code + "?locations=ES",
        doi: "",
        doiOId: code,
        ordenOriginal: 0.1
      }
    ];
  }

  async function consultarBancoMundial(p) {
    if (p.indicadorClave && INDICADORES_CLAVE[p.indicadorClave]) {
      const ind = INDICADORES_CLAVE[p.indicadorClave];
      return consultarBancoMundialSerie(ind.wb, ind.wbNombre, ind.wbUnidad, p.anioDesde, p.anioHasta);
    }
    if (!memCache.wbCatalog) {
      const resp = await fetchConTimeout("https://api.worldbank.org/v2/es/indicator?format=json&per_page=400", TIMEOUT_MS);
      if (!resp.ok) {
        const e = new Error("WorldBank cat HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      const d = await resp.json();
      memCache.wbCatalog = Array.isArray(d) && Array.isArray(d[1]) ? d[1] : [];
    }
    const q = normalizarTexto(p.termino);
    const out = [];
    // Priorizar indicadores clave si coinciden
    for (const ind of Object.values(INDICADORES_CLAVE)) {
      if (normalizarTexto(ind.etiqueta + " " + ind.wbNombre).includes(q)) {
        const s = await consultarBancoMundialSerie(ind.wb, ind.wbNombre, ind.wbUnidad, p.anioDesde, p.anioHasta);
        out.push(...s);
      }
    }
    for (const it of memCache.wbCatalog) {
      if (out.length >= p.limite) break;
      if (out.some((x) => x.codigoTabla === it.id)) continue;
      if (normalizarTexto((it.name || "") + " " + (it.id || "")).includes(q)) {
        out.push({
          id: "wb-" + it.id,
          dominio: "estadistica",
          fuentes: ["worldbank"],
          tipoRegistro: "Indicador internacional",
          organismo: "Banco Mundial",
          codigoTabla: it.id,
          titulo: it.name || it.id,
          periodo: "Serie histórica internacional",
          anio: null,
          ultimoDato: "",
          accesoAbierto: true,
          accesoAbiertoTexto: "Datos abiertos (CC BY 4.0)",
          autores: ["Banco Mundial"],
          publicacion: (it.source && it.source.value) || "World Bank Open Data",
          resumen: recortarTexto(it.sourceNote || "", 260),
          url: "https://datos.bancomundial.org/indicador/" + it.id + "?locations=ES",
          doi: "",
          doiOId: it.id,
          ordenOriginal: out.length + 0.25
        });
      }
    }
    return out;
  }

  const ES_INE_MAP = {
    desempleo: "población activa",
    paro: "población activa",
    empleo: "población activa",
    pib: "contabilidad",
    inflacion: "precios",
    fecundidad: "movimiento natural",
    natalidad: "movimiento natural",
    "esperanza de vida": "mortalidad"
  };

  async function consultarIne(p) {
    if (!memCache.ineOps) {
      const resp = await fetchConTimeout("https://servicios.ine.es/wstempus/js/ES/OPERACIONES_DISPONIBLES", TIMEOUT_MS);
      if (!resp.ok) {
        const e = new Error("INE HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      memCache.ineOps = await resp.json();
    }
    const qBase = (p.indicadorClave && INDICADORES_CLAVE[p.indicadorClave]) ? INDICADORES_CLAVE[p.indicadorClave].ineTerm : p.termino;
    const qNorm = normalizarTexto(qBase);
    const q = normalizarTexto(ES_INE_MAP[qNorm] || qBase);
    const opsMatch = (Array.isArray(memCache.ineOps) ? memCache.ineOps : [])
      .filter((op) => {
        const hay = normalizarTexto((op.Nombre || "") + " " + (op.Descripcion || ""));
        return hay.includes(q) || hay.includes(qNorm);
      })
      .slice(0, 2);
    if (!opsMatch.length) return [];

    const tablasProm = opsMatch.map((op) =>
      fetchConTimeout("https://servicios.ine.es/wstempus/js/ES/TABLAS_OPERACION/" + op.Id, TIMEOUT_MS)
        .then((r) => (r.ok ? r.json() : []))
        .then((tablas) => ({ op, tablas: Array.isArray(tablas) ? tablas : [] }))
        .catch(() => ({ op, tablas: [] }))
    );
    const resultadosOps = await Promise.all(tablasProm);
    const out = [];
    for (const { op, tablas } of resultadosOps) {
      for (const t of tablas) {
        if (out.length >= p.limite) break;
        const per = t.Anyo_Inicio ? t.Anyo_Inicio + "–actual" : "Consultar periodicidad";
        out.push({
          id: "ine-" + t.Id,
          dominio: "estadistica",
          fuentes: ["ine"],
          tipoRegistro: "Tabla estadística oficial",
          organismo: "INE",
          codigoTabla: "Tabla " + t.Id + (op.Cod_IOE ? " · IOE " + op.Cod_IOE : ""),
          titulo: t.Nombre || op.Nombre,
          periodo: per,
          anio: t.Anyo_Inicio ? Number(t.Anyo_Inicio) : null,
          ultimoDato: "",
          accesoAbierto: true,
          accesoAbiertoTexto: "Datos abiertos (INE)",
          autores: ["Instituto Nacional de Estadística"],
          publicacion: op.Nombre || "INEbase",
          resumen: recortarTexto(op.Descripcion || "", 240),
          url: "https://www.ine.es/jaxiT3/Tabla.htm?t=" + t.Id,
          doi: "",
          doiOId: "INE-" + t.Id,
          ordenOriginal: out.length + 0.4
        });
      }
    }
    return out;
  }

  function extraerTextoLang(val) {
    if (!val) return "";
    if (typeof val === "string") return val;
    if (Array.isArray(val)) {
      const es = val.find((v) => v && v._lang === "es");
      const pick = es || val[0];
      return pick && pick._value ? String(pick._value) : String(pick || "");
    }
    return val._value ? String(val._value) : "";
  }

  async function consultarDatosGob(p) {
    const q = encodeURIComponent(p.termino);
    const url = "https://datos.gob.es/apidata/catalog/dataset/title/" + q + ".json?_pageSize=" + p.limite + "&_page=0";
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("datos.gob.es HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const items = (data && data.result && Array.isArray(data.result.items)) ? data.result.items : [];
    return items.map((it, idx) => {
      const titulo = extraerTextoLang(it.title) || "Conjunto de datos sin título";
      const desc = recortarTexto(limpiarHtml(extraerTextoLang(it.description)), 240);
      const fechaMod = it.modified ? String(it.modified).slice(0, 10) : (it.issued ? String(it.issued).slice(0, 10) : "");
      const pubRaw = typeof it.publisher === "string" ? it.publisher.split("/").pop() : "Administración pública";
      const urlFinal = it._about || "https://datos.gob.es/";
      const cod = String(it.identifier || urlFinal.split("/").pop() || "").slice(0, 48);
      return {
        id: "dg-" + idx + "-" + urlFinal,
        dominio: "estadistica",
        fuentes: ["datosgob"],
        tipoRegistro: "Conjunto de datos abiertos",
        organismo: "datos.gob.es",
        codigoTabla: cod,
        titulo,
        periodo: fechaMod ? "Act. " + fechaMod : "Consultar vigencia",
        anio: fechaMod ? Number(fechaMod.slice(0, 4)) : null,
        ultimoDato: "",
        accesoAbierto: true,
        accesoAbiertoTexto: "Datos abiertos públicos",
        autores: [pubRaw || "datos.gob.es"],
        publicacion: "Catálogo Nacional de Datos Abiertos",
        resumen: desc,
        url: urlFinal,
        doi: "",
        doiOId: cod,
        ordenOriginal: idx + 0.65
      };
    });
  }

  // ==================== CONECTORES PESTAÑA 4: ENTIDADES Y ARCHIVOS ====================

  async function consultarWikidata(p) {
    const lang = p.idioma === "es" ? "es" : "en";
    const qs = new URLSearchParams({
      action: "wbsearchentities",
      search: p.termino,
      language: lang,
      uselang: "es",
      format: "json",
      limit: String(p.limite),
      origin: "*"
    });
    const resp = await fetchConTimeout("https://www.wikidata.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Wikidata HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    return (Array.isArray(data.search) ? data.search : []).map((ent, idx) => ({
      id: "wd-" + ent.id,
      dominio: "entidades",
      fuentes: ["wikidata"],
      tipoRegistro: "Base de datos estructurada",
      titulo: (ent.label || ent.id || "Sin etiqueta").trim(),
      autores: ["Wikidata"],
      anio: null,
      publicacion: "Wikidata (base de datos estructurada)",
      accesoAbierto: true,
      accesoAbiertoTexto: "Acceso abierto (CC0)",
      doi: "",
      doiOId: ent.id || "",
      resumen: recortarTexto(ent.description || "Entidad estructurada sin descripción breve en español.", 300),
      url: ent.concepturi || ("https://www.wikidata.org/wiki/" + encodeURIComponent(ent.id || "")),
      ordenOriginal: idx
    }));
  }

  async function consultarWikipedia(p) {
    const qs = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: p.termino,
      srlimit: String(p.limite),
      utf8: "1",
      format: "json",
      origin: "*"
    });
    const resp = await fetchConTimeout("https://es.wikipedia.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Wikipedia HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const lista = (data && data.query && Array.isArray(data.query.search)) ? data.query.search : [];
    return lista.map((art, idx) => {
      const titulo = (art.title || "Sin título").trim();
      const anioMod = art.timestamp ? Number(String(art.timestamp).slice(0, 4)) : null;
      return {
        id: "wp-" + art.pageid,
        dominio: "entidades",
        fuentes: ["wikipedia"],
        tipoRegistro: "Obra de consulta general",
        titulo,
        autores: ["Wikipedia en español"],
        anio: anioMod,
        publicacion: "Wikipedia, la enciclopedia libre",
        accesoAbierto: true,
        accesoAbiertoTexto: "Acceso abierto (CC BY-SA)",
        doi: "",
        doiOId: "pageid:" + art.pageid,
        resumen: recortarTexto(limpiarHtml(art.snippet || ""), 300),
        url: "https://es.wikipedia.org/wiki/" + encodeURIComponent(titulo.replace(/ /g, "_")),
        ordenOriginal: idx + 0.3
      };
    });
  }

  const EJECUTORES = {
    openalex: consultarOpenAlex,
    crossref: consultarCrossref,
    doaj: consultarDoaj,
    zenodo: consultarZenodo,
    openlibrary: consultarOpenLibrary,
    met: consultarMet,
    aic: consultarAic,
    cleveland: consultarCleveland,
    vam: consultarVam,
    commons: consultarCommons,
    eurostat: consultarEurostat,
    worldbank: consultarBancoMundial,
    ine: consultarIne,
    datosgob: consultarDatosGob,
    wikidata: consultarWikidata,
    wikipedia: consultarWikipedia
  };

  // ==================== DEDUPLICACIÓN ====================

  function fusionarRegistros(base, extra) {
    extra.fuentes.forEach((f) => {
      if (!base.fuentes.includes(f)) base.fuentes.push(f);
    });
    if ((!base.resumen || base.resumen.length < 40) && extra.resumen) base.resumen = extra.resumen;
    if (!base.accesoAbierto && extra.accesoAbierto) {
      base.accesoAbierto = true;
      base.accesoAbiertoTexto = extra.accesoAbiertoTexto;
      if (extra.url) base.url = extra.url;
    }
    if ((extra.autores || []).length > (base.autores || []).length) base.autores = extra.autores;
    if (!base.publicacion && extra.publicacion) base.publicacion = extra.publicacion;
    if (!base.anio && extra.anio) base.anio = extra.anio;
    if (!base.doi && extra.doi) {
      base.doi = extra.doi;
      base.doiOId = extra.doi;
    }
    base.citaApa = generarCitaApa(base);
  }

  function deduplicar(lista, tabId) {
    if (tabId !== "bibliografia") {
      return lista.map((it) => {
        it.citaApa = generarCitaApa(it);
        return it;
      });
    }
    const salida = [];
    const porDoi = new Map();
    lista.forEach((item) => {
      item.citaApa = generarCitaApa(item);
      const doiNorm = normalizarDoi(item.doi);
      const titNorm = normalizarTitulo(item.titulo);
      if (doiNorm && porDoi.has(doiNorm)) {
        fusionarRegistros(porDoi.get(doiNorm), item);
        return;
      }
      const match = salida.find((ex) => {
        const tEx = normalizarTitulo(ex.titulo);
        if (titNorm && tEx === titNorm && (!ex.anio || !item.anio || ex.anio === item.anio)) return true;
        if (!ex.anio || !item.anio || ex.anio === item.anio) {
          return similitudJaccard(tEx, titNorm) >= 0.88;
        }
        return false;
      });
      if (match) {
        fusionarRegistros(match, item);
        if (doiNorm) porDoi.set(doiNorm, match);
        return;
      }
      salida.push(item);
      if (doiNorm) porDoi.set(doiNorm, item);
    });
    return salida;
  }

  // ==================== RENDERIZADO DE INTERFAZ ====================

  function construirConsultaPreparada() {
    const term = elTermino.value.trim();
    const desde = elAnioDesde.value.trim();
    const hasta = elAnioHasta.value.trim();
    if (!term) return "";
    if (desde && hasta) return term + " (" + desde + "-" + hasta + ")";
    if (desde) return term + " (desde " + desde + ")";
    if (hasta) return term + " (hasta " + hasta + ")";
    return term;
  }

  function renderizarPortalesOficiales() {
    const term = elTermino.value.trim();
    const preparada = construirConsultaPreparada();
    elConsultaPreparada.textContent = preparada || "Introduce un tema arriba para preparar la consulta";
    elBtnCopiarConsulta.disabled = !preparada;
    elRejillaOficiales.innerHTML = "";

    PORTALES_OFICIALES.forEach((portal) => {
      const card = crearEl("article", "tarjeta-oficial");
      const top = crearEl("div", "tarjeta-oficial-top");
      top.appendChild(
        crearEl(
          "span",
          "oficial-modo " + (portal.directo ? "oficial-modo-directo" : "oficial-modo-manual"),
          portal.directo ? "Enlace directo con consulta" : "Pegar consulta en buscador oficial"
        )
      );
      top.appendChild(crearEl("h3", "oficial-nombre", portal.nombre));
      top.appendChild(crearEl("p", "oficial-nota", portal.descripcion));
      card.appendChild(top);

      const acciones = crearEl("div", "oficial-acciones");
      const a = crearEl("a", "btn-primario", portal.directo && term ? "Buscar en portal" : "Abrir portal oficial");
      a.href = portal.directo && term ? portal.urlBusqueda(term) : portal.urlBase;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      acciones.appendChild(a);

      const bCopy = crearEl("button", "btn-secundario", "Copiar consulta");
      bCopy.type = "button";
      bCopy.disabled = !preparada;
      bCopy.addEventListener("click", () => copiarAlPortapapeles(preparada, "Consulta copiada para " + portal.nombre + "."));
      acciones.appendChild(bCopy);

      card.appendChild(acciones);
      elRejillaOficiales.appendChild(card);
    });
  }

  function renderizarCasillasFuentes() {
    const cfg = TABS_CONFIG[estado.tabActiva];
    const s = st();
    elFuentesCasillas.innerHTML = "";
    cfg.fuentes.forEach((f) => {
      const lbl = crearEl("label", "casilla-fuente");
      lbl.setAttribute("for", "src-" + f.id);
      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.id = "src-" + f.id;
      chk.value = f.id;
      chk.checked = s.activas.has(f.id);
      chk.addEventListener("change", () => {
        if (chk.checked) s.activas.add(f.id);
        else s.activas.delete(f.id);
      });
      lbl.appendChild(chk);
      lbl.appendChild(crearEl("span", "", f.nombre));
      elFuentesCasillas.appendChild(lbl);
    });
  }

  function renderizarFiltroFuentes() {
    const cfg = TABS_CONFIG[estado.tabActiva];
    const s = st();
    elFiltroFuente.innerHTML = "";
    const optAll = document.createElement("option");
    optAll.value = "todas";
    optAll.textContent = "Todas las fuentes";
    elFiltroFuente.appendChild(optAll);
    cfg.fuentes.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.nombre;
      if (s.filtroFuente === f.id) opt.selected = true;
      elFiltroFuente.appendChild(opt);
    });
    if (!cfg.fuentes.some((f) => f.id === s.filtroFuente)) s.filtroFuente = "todas";
    elFiltroFuente.value = s.filtroFuente;
  }

  function renderizarEstados() {
    const s = st();
    elListaEstados.innerHTML = "";
    const claves = Object.keys(s.estadosFuentes);
    if (!claves.length) {
      elPanelEstados.hidden = true;
      return;
    }
    elPanelEstados.hidden = false;
    claves.forEach((k) => {
      const info = s.estadosFuentes[k];
      const li = crearEl("li", "estado-item");
      li.appendChild(crearEl("span", "estado-nombre", FUENTES_INFO[k] ? FUENTES_INFO[k].nombre : k));
      let clase = "estado-sin";
      if (info.estado === "correcta") clase = "estado-ok";
      else if (info.estado === "tiempo agotado") clase = "estado-aviso";
      else if (info.estado === "bloqueada por CORS o límite de uso") clase = "estado-error";
      else if (info.estado === "consultando…") clase = "estado-cargando";
      let texto = info.estado;
      if (info.estado === "correcta") {
        texto = "correcta (" + info.cantidad + (info.desdeCache ? ", caché" : "") + ")";
      }
      li.appendChild(crearEl("span", "estado-badge " + clase, texto));
      elListaEstados.appendChild(li);
    });
  }

  function actualizarBarraExportacion() {
    const s = st();
    const n = s.seleccionados.size;
    elBarraExportacion.hidden = n === 0;
    document.body.classList.toggle("con-barra-exportacion", n > 0);
    elResumenSel.textContent = n === 1 ? "1 registro seleccionado" : n + " registros seleccionados";

    if (estado.tabActiva === "arte") {
      elNotaExportacion.textContent = "El CSV incluye obra, museo y licencia; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else if (estado.tabActiva === "estadistica") {
      elNotaExportacion.textContent = "El CSV incluye organismo, código de tabla y periodo; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else {
      elNotaExportacion.textContent = "Importa el archivo .csv en Google Sheets mediante Archivo > Importar, o sube el archivo .md como fuente directa en Gemini Notebook y Google Docs.";
    }
  }

  function renderizarResultados() {
    const s = st();
    if (!s.haBuscado) {
      elSeccionResultados.hidden = true;
      return;
    }
    elSeccionResultados.hidden = false;

    const filtrados = s.resultados.filter((it) => {
      if (s.filtroFuente !== "todas" && !it.fuentes.includes(s.filtroFuente)) return false;
      if (TABS_CONFIG[estado.tabActiva].mostrarSoloOA && s.soloOA && !it.accesoAbierto) return false;
      return true;
    });

    if (s.orden === "anio_desc") {
      filtrados.sort((a, b) => (b.anio || -9999) - (a.anio || -9999) || a.ordenOriginal - b.ordenOriginal);
    } else if (s.orden === "anio_asc") {
      filtrados.sort((a, b) => (a.anio || 9999) - (b.anio || 9999) || a.ordenOriginal - b.ordenOriginal);
    } else {
      filtrados.sort((a, b) => a.ordenOriginal - b.ordenOriginal);
    }

    s.visibles = filtrados;
    elListaResultados.innerHTML = "";
    const total = s.resultados.length;
    elContador.textContent = "Mostrando " + filtrados.length + " de " + total + (total === 1 ? " registro" : " registros");

    if (!filtrados.length) {
      elEstadoVacio.hidden = false;
      elTextoVacio.textContent = total === 0
        ? "No se obtuvieron registros para esta consulta. Revisa el estado de cada fuente arriba."
        : "Ningún registro coincide con los filtros rápidos seleccionados.";
      return;
    }

    elEstadoVacio.hidden = true;
    filtrados.forEach((it) => {
      const sel = s.seleccionados.has(it.id);
      const tieneMiniatura = it.dominio === "arte" && Boolean(it.miniatura);
      const li = crearEl(
        "li",
        "tarjeta-resultado" + (tieneMiniatura ? " con-miniatura" : "") + (sel ? " seleccionada" : "")
      );

      const wrapChk = crearEl("label", "tarjeta-check-wrap");
      wrapChk.setAttribute("aria-label", "Seleccionar " + it.titulo);
      const chk = crearEl("input", "tarjeta-check");
      chk.type = "checkbox";
      chk.checked = sel;
      chk.addEventListener("change", () => {
        if (chk.checked) s.seleccionados.add(it.id);
        else s.seleccionados.delete(it.id);
        li.classList.toggle("seleccionada", chk.checked);
        actualizarBarraExportacion();
      });
      wrapChk.appendChild(chk);
      li.appendChild(wrapChk);

      if (tieneMiniatura) {
        const mw = crearEl("a", "tarjeta-miniatura-wrap");
        mw.href = it.url || it.miniatura;
        mw.target = "_blank";
        mw.rel = "noopener noreferrer";
        mw.setAttribute("tabindex", "-1");
        mw.setAttribute("aria-hidden", "true");
        const img = crearEl("img", "tarjeta-miniatura");
        img.src = it.miniatura;
        img.alt = it.titulo;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", () => {
          mw.style.visibility = "hidden";
        });
        mw.appendChild(img);
        li.appendChild(mw);
      }

      const cuerpo = crearEl("div", "tarjeta-cuerpo");
      const tags = crearEl("div", "tarjeta-cabecera-tags");
      const fuentesTxt = it.fuentes.map((f) => (FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f)).join(" · ");
      tags.appendChild(crearEl("span", "etiqueta etiqueta-fuente", fuentesTxt));
      if (it.tipoRegistro === "Base de datos estructurada" || it.tipoRegistro === "Obra de consulta general") {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-referencia", it.tipoRegistro));
      } else if (it.tipoRegistro) {
        tags.appendChild(crearEl("span", "etiqueta", it.tipoRegistro));
      }
      if (it.dominio === "arte" && it.licencia) {
        tags.appendChild(crearEl("span", "etiqueta " + (it.accesoAbierto ? "etiqueta-oa" : ""), it.licencia));
      } else if (it.accesoAbierto) {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-oa", it.accesoAbiertoTexto));
      }
      cuerpo.appendChild(tags);

      const h3 = crearEl("h3", "tarjeta-titulo");
      if (it.url) {
        const a = crearEl("a", "", it.titulo);
        a.href = it.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        h3.appendChild(a);
      } else {
        h3.textContent = it.titulo;
      }
      cuerpo.appendChild(h3);

      const meta = [];
      if (it.dominio === "arte") {
        if (it.autores && it.autores.length) meta.push(it.autores.join("; "));
        if (it.datacion) meta.push(it.datacion);
        if (it.museo) meta.push(it.museo);
      } else if (it.dominio === "estadistica") {
        if (it.organismo) meta.push(it.organismo);
        if (it.codigoTabla) meta.push("Código: " + it.codigoTabla);
        if (it.periodo) meta.push(it.periodo);
      } else {
        if (it.autores && it.autores.length) {
          meta.push(it.autores.length > 4 ? it.autores.slice(0, 4).join("; ") + " et al." : it.autores.join("; "));
        }
        if (it.anio) {
          meta.push(it.tipoRegistro === "Obra de consulta general" ? "últ. rev. " + it.anio : String(it.anio));
        }
        if (it.publicacion && it.tipoRegistro !== "Obra de consulta general" && it.tipoRegistro !== "Base de datos estructurada") {
          meta.push(it.publicacion);
        }
      }
      if (meta.length) cuerpo.appendChild(crearEl("p", "tarjeta-metadatos", meta.join(" · ")));

      if (it.dominio === "estadistica" && it.ultimoDato) {
        cuerpo.appendChild(crearEl("p", "tarjeta-dato-destacado", it.ultimoDato));
      }
      if (it.resumen) {
        cuerpo.appendChild(crearEl("p", "tarjeta-resumen", it.resumen));
      }

      const apaBox = crearEl("div", "tarjeta-apa-box");
      apaBox.appendChild(crearEl("p", "tarjeta-apa-texto", it.citaApa));
      apaBox.appendChild(
        crearEl("p", "tarjeta-apa-aviso", "Borrador automático en formato APA 7.ª edición: revísalo manualmente antes de un uso académico formal.")
      );
      cuerpo.appendChild(apaBox);

      const pie = crearEl("div", "tarjeta-pie");
      if (it.url) {
        const link = crearEl("a", "tarjeta-enlace", it.dominio === "arte" ? "Ver ficha oficial" : (it.dominio === "estadistica" ? "Abrir tabla o serie" : "Abrir fuente"));
        link.href = it.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        pie.appendChild(link);
      }
      if (it.doiOId) {
        pie.appendChild(crearEl("span", "tarjeta-doi", it.doi ? "DOI: " + it.doi : it.doiOId));
      }
      cuerpo.appendChild(pie);

      li.appendChild(cuerpo);
      elListaResultados.appendChild(li);
    });
  }

  function activarPestana(tabId) {
    if (!TABS_CONFIG[tabId]) return;
    estado.tabActiva = tabId;
    const cfg = TABS_CONFIG[tabId];
    const s = st();

    elTabs.forEach((btn) => {
      const activo = btn.dataset.tab === tabId;
      btn.setAttribute("aria-selected", String(activo));
    });
    elTabPanel.setAttribute("aria-labelledby", "tab-" + tabId);

    elTermino.placeholder = cfg.placeholder;
    elTermino.value = s.termino;
    elAnioDesde.value = s.anioDesde;
    elAnioHasta.value = s.anioHasta;
    elIdioma.value = s.idioma;
    elTextoBtnBuscar.textContent = cfg.boton;

    elGrupoAnioDesde.hidden = !cfg.mostrarAnios;
    elGrupoAnioHasta.hidden = !cfg.mostrarAnios;
    elGrupoIdioma.hidden = !cfg.mostrarIdioma;
    elBandaIndicadores.hidden = !cfg.mostrarIndicadores;
    elWrapSoloOA.hidden = !cfg.mostrarSoloOA;
    elPanelOficiales.hidden = !cfg.mostrarOficiales;

    elLimite.innerHTML = "";
    cfg.limites.forEach((n) => {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = n + " resultados";
      if (s.limite === n) opt.selected = true;
      elLimite.appendChild(opt);
    });

    elNotaTab.textContent = cfg.nota;
    elNotaTab.hidden = false;
    elValidacion.hidden = true;
    elSoloOA.checked = s.soloOA;
    elOrden.value = s.orden;

    elBtnsIndicador.forEach((b) => {
      b.classList.toggle("activo", b.dataset.indicador === s.indicadorActivo);
    });

    renderizarCasillasFuentes();
    renderizarFiltroFuentes();
    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
    if (cfg.mostrarOficiales) renderizarPortalesOficiales();
  }

  // ==================== EXPORTACIÓN CSV / MARKDOWN / APA ====================

  function escaparCsv(val) {
    const s = String(val === null || val === undefined ? "" : val);
    if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function descargarArchivo(contenido, nombre, mime) {
    const blob = new Blob([contenido], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function obtenerSeleccionados() {
    const s = st();
    return s.resultados.filter((it) => s.seleccionados.has(it.id));
  }

  function exportarCsv() {
    const items = obtenerSeleccionados();
    if (!items.length) return;
    const tab = estado.tabActiva;
    const fecha = new Date().toISOString().slice(0, 10);
    let filas = [];

    if (tab === "arte") {
      filas.push(["id", "fuente", "obra", "autoria", "datacion", "museo_o_coleccion", "licencia", "miniatura_url", "cita_apa_borrador", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.fuentes.map((f) => FUENTES_INFO[f].nombre).join(" | "),
          it.titulo,
          (it.autores || []).join("; "),
          it.datacion || "",
          it.museo || "",
          it.licencia || "",
          it.miniatura || "",
          it.citaApa,
          it.url
        ].map(escaparCsv).join(","));
      });
    } else if (tab === "estadistica") {
      filas.push(["id", "organismo", "codigo_tabla", "titulo", "periodo", "ultimo_dato", "acceso_abierto", "cita_apa_borrador", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.organismo || "",
          it.codigoTabla || "",
          it.titulo,
          it.periodo || "",
          it.ultimoDato || "",
          it.accesoAbiertoTexto || "",
          it.citaApa,
          it.url
        ].map(escaparCsv).join(","));
      });
    } else {
      filas.push(["id", "fuente", "tipo_registro", "titulo", "autores", "anio", "publicacion", "acceso_abierto", "doi_o_id", "cita_apa_borrador", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.fuentes.map((f) => FUENTES_INFO[f].nombre).join(" | "),
          it.tipoRegistro,
          it.titulo,
          (it.autores || []).join("; "),
          it.anio || "",
          it.publicacion || "",
          it.accesoAbiertoTexto || "",
          it.doiOId || "",
          it.citaApa,
          it.url
        ].map(escaparCsv).join(","));
      });
    }

    descargarArchivo("\uFEFF" + filas.join("\r\n") + "\r\n", "busqueda-" + tab + "-" + fecha + ".csv", "text/csv;charset=utf-8");
    mostrarToast("Archivo CSV exportado (" + items.length + " registros).");
  }

  function exportarMarkdown() {
    const items = obtenerSeleccionados();
    if (!items.length) return;
    const s = st();
    const tab = estado.tabActiva;
    const fecha = new Date().toISOString().slice(0, 10);
    const L = [];
    L.push("# Dosier de " + TABS_CONFIG[tab].nombre.toLowerCase() + ": " + (s.termino || "consulta"));
    L.push("");
    L.push("1. Datos de la consulta");
    L.push("");
    L.push("1.1. Ámbito: " + TABS_CONFIG[tab].nombre + ".");
    L.push("1.2. Término consultado: " + s.termino + ".");
    L.push("1.3. Fecha de exportación: " + fecha + ".");
    L.push("1.4. Registros incluidos: " + items.length + ".");
    L.push("");
    L.push("2. Fichas seleccionadas");
    L.push("");

    items.forEach((it, idx) => {
      L.push("2." + (idx + 1) + ". " + it.titulo);
      L.push("");
      if (tab === "arte") {
        L.push("Museo o colección: " + (it.museo || "sin especificar") + ".");
        L.push("Autoría: " + ((it.autores || []).join("; ") || "desconocida") + ".");
        if (it.datacion) L.push("Datación: " + it.datacion + ".");
        if (it.licencia) L.push("Licencia: " + it.licencia + ".");
        if (it.miniatura) L.push("Miniatura: " + it.miniatura);
      } else if (tab === "estadistica") {
        L.push("Organismo: " + (it.organismo || "sin especificar") + ".");
        if (it.codigoTabla) L.push("Código de tabla o indicador: " + it.codigoTabla + ".");
        if (it.periodo) L.push("Periodo: " + it.periodo + ".");
        if (it.ultimoDato) L.push("Serie reciente: " + it.ultimoDato + ".");
      } else {
        L.push("Fuente: " + it.fuentes.map((f) => FUENTES_INFO[f].nombre).join(" y ") + " (" + it.tipoRegistro.toLowerCase() + ").");
        if ((it.autores || []).length) L.push("Autorías: " + it.autores.join("; ") + ".");
        if (it.anio) L.push("Año: " + it.anio + ".");
        if (it.publicacion) L.push("Publicación: " + it.publicacion + ".");
        L.push("Condición de acceso: " + (it.accesoAbiertoTexto || "consultar").toLowerCase() + ".");
      }
      if (it.url) L.push("Enlace oficial: " + it.url);
      if (it.resumen) L.push("Resumen: " + it.resumen);
      L.push("Borrador APA 7.ª edición (revisar manualmente): " + it.citaApa);
      L.push("");
    });

    L.push("3. Listado de referencias (borrador APA 7.ª edición)");
    L.push("");
    items.forEach((it, idx) => L.push(String(idx + 1) + ". " + it.citaApa));
    L.push("");

    descargarArchivo(L.join("\n"), "dosier-" + tab + "-" + fecha + ".md", "text/markdown;charset=utf-8");
    mostrarToast("Dosier Markdown exportado (" + items.length + " registros).");
  }

  async function copiarAlPortapapeles(texto, mensajeOk) {
    if (!texto) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const tmp = document.createElement("textarea");
        tmp.value = texto;
        tmp.setAttribute("readonly", "");
        tmp.style.position = "absolute";
        tmp.style.left = "-9999px";
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        tmp.remove();
      }
      mostrarToast(mensajeOk);
    } catch (_err) {
      mostrarToast("No se pudo copiar automáticamente; selecciona el texto de forma manual.");
    }
  }

  function copiarCitasApa() {
    const items = obtenerSeleccionados();
    if (!items.length) return;
    const texto = items.map((it, idx) => String(idx + 1) + ". " + it.citaApa).join("\n");
    copiarAlPortapapeles(texto, items.length === 1 ? "1 cita APA copiada al portapapeles." : items.length + " citas APA copiadas al portapapeles.");
  }

  // ==================== EJECUCIÓN DE BÚSQUEDA ====================

  async function ejecutarBusqueda(e, indicadorClaveOpcional) {
    if (e) e.preventDefault();
    if (estado.buscando) return;

    const tab = estado.tabActiva;
    const cfg = TABS_CONFIG[tab];
    const s = st();
    elValidacion.hidden = true;

    const indicadorClave = indicadorClaveOpcional || null;
    const termino = indicadorClave ? INDICADORES_CLAVE[indicadorClave].termino : elTermino.value.trim();
    const anioDesde = elAnioDesde.value.trim();
    const anioHasta = elAnioHasta.value.trim();
    const idioma = elIdioma.value;
    const limite = Number(elLimite.value) || cfg.limites[0];
    const activas = cfg.fuentes.map((f) => f.id).filter((id) => s.activas.has(id));

    if (!termino) {
      elValidacion.textContent = "Escribe un tema o palabra clave antes de iniciar la búsqueda.";
      elValidacion.hidden = false;
      elTermino.focus();
      return;
    }
    if (cfg.mostrarAnios && anioDesde && anioHasta && Number(anioDesde) > Number(anioHasta)) {
      elValidacion.textContent = "El año inicial no puede ser posterior al año final.";
      elValidacion.hidden = false;
      elAnioDesde.focus();
      return;
    }
    if (!activas.length) {
      elValidacion.textContent = "Activa al menos una fuente de esta pestaña para consultar.";
      elValidacion.hidden = false;
      return;
    }

    s.termino = termino;
    s.anioDesde = anioDesde;
    s.anioHasta = anioHasta;
    s.idioma = idioma;
    s.limite = limite;
    s.indicadorActivo = indicadorClave;
    s.haBuscado = true;
    s.seleccionados.clear();
    s.resultados = [];
    s.estadosFuentes = {};
    activas.forEach((f) => {
      s.estadosFuentes[f] = { estado: "consultando…", cantidad: 0, desdeCache: false };
    });

    if (indicadorClave) {
      elTermino.value = INDICADORES_CLAVE[indicadorClave].etiqueta;
      s.termino = INDICADORES_CLAVE[indicadorClave].etiqueta;
    }
    elBtnsIndicador.forEach((b) => b.classList.toggle("activo", b.dataset.indicador === indicadorClave));

    estado.buscando = true;
    elBtnBuscar.disabled = true;
    elTextoBtnBuscar.textContent = "Buscando…";
    elSeccionResultados.hidden = false;
    elEstadoVacio.hidden = true;
    elListaResultados.innerHTML = "";
    renderizarEstados();
    actualizarBarraExportacion();
    if (cfg.mostrarOficiales) renderizarPortalesOficiales();

    const params = { termino, anioDesde, anioHasta, idioma, limite, indicadorClave };
    const promesas = activas.map((fid) => {
      const ck = claveCache(tab, fid, params);
      const cached = leerCache(ck);
      if (cached) {
        return Promise.resolve({ fid, ok: true, items: cached, desdeCache: true });
      }
      return EJECUTORES[fid](params).then(
        (items) => {
          guardarCache(ck, items);
          return { fid, ok: true, items, desdeCache: false };
        },
        (err) => ({ fid, ok: false, error: clasificarError(err), desdeCache: false })
      );
    });

    const respuestas = await Promise.all(promesas);
    const crudos = [];
    respuestas.forEach((r) => {
      if (r.ok) {
        s.estadosFuentes[r.fid] = {
          estado: r.items.length > 0 ? "correcta" : "sin resultados",
          cantidad: r.items.length,
          desdeCache: r.desdeCache
        };
        crudos.push(...r.items);
      } else {
        s.estadosFuentes[r.fid] = { estado: r.error, cantidad: 0, desdeCache: false };
      }
    });

    s.resultados = deduplicar(crudos, tab);
    estado.buscando = false;
    elBtnBuscar.disabled = false;
    elTextoBtnBuscar.textContent = cfg.boton;

    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
  }

  // ==================== EVENTOS ====================

  elTabs.forEach((btn) => {
    btn.addEventListener("click", () => activarPestana(btn.dataset.tab));
  });

  elBtnsIndicador.forEach((btn) => {
    btn.addEventListener("click", () => {
      ejecutarBusqueda(null, btn.dataset.indicador);
    });
  });

  elForm.addEventListener("submit", (e) => ejecutarBusqueda(e, null));
  elTermino.addEventListener("input", () => {
    st().termino = elTermino.value;
    st().indicadorActivo = null;
    elBtnsIndicador.forEach((b) => b.classList.remove("activo"));
    if (TABS_CONFIG[estado.tabActiva].mostrarOficiales) renderizarPortalesOficiales();
  });
  elAnioDesde.addEventListener("input", () => {
    st().anioDesde = elAnioDesde.value;
    if (TABS_CONFIG[estado.tabActiva].mostrarOficiales) renderizarPortalesOficiales();
  });
  elAnioHasta.addEventListener("input", () => {
    st().anioHasta = elAnioHasta.value;
    if (TABS_CONFIG[estado.tabActiva].mostrarOficiales) renderizarPortalesOficiales();
  });
  elIdioma.addEventListener("change", () => {
    st().idioma = elIdioma.value;
  });
  elLimite.addEventListener("change", () => {
    st().limite = Number(elLimite.value);
  });

  elFiltroFuente.addEventListener("change", () => {
    st().filtroFuente = elFiltroFuente.value;
    renderizarResultados();
  });
  elSoloOA.addEventListener("change", () => {
    st().soloOA = elSoloOA.checked;
    renderizarResultados();
  });
  elOrden.addEventListener("change", () => {
    st().orden = elOrden.value;
    renderizarResultados();
  });

  elBtnSelVisibles.addEventListener("click", () => {
    const s = st();
    s.visibles.forEach((it) => s.seleccionados.add(it.id));
    renderizarResultados();
    actualizarBarraExportacion();
  });
  elBtnLimpiarSel.addEventListener("click", () => {
    st().seleccionados.clear();
    renderizarResultados();
    actualizarBarraExportacion();
  });

  elBtnCsv.addEventListener("click", exportarCsv);
  elBtnMd.addEventListener("click", exportarMarkdown);
  elBtnApa.addEventListener("click", copiarCitasApa);
  elBtnCopiarConsulta.addEventListener("click", () => {
    copiarAlPortapapeles(construirConsultaPreparada(), "Consulta preparada copiada al portapapeles.");
  });

  // Arranque inicial en pestaña 1
  activarPestana("bibliografia");
})();
