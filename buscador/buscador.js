(function () {
  "use strict";

  const TIMEOUT_MS = 10000;

  const FUENTES_META = {
    openalex: { id: "openalex", nombre: "OpenAlex", tipo: "Bibliografía académica" },
    crossref: { id: "crossref", nombre: "Crossref", tipo: "Bibliografía académica" },
    wikidata: { id: "wikidata", nombre: "Wikidata", tipo: "Base de datos estructurada" },
    wikipedia: { id: "wikipedia", nombre: "Wikipedia en español", tipo: "Obra de consulta general" }
  };

  // Portales oficiales verificados por HTTP real el 2026-12-23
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
      descripcion: "Portal bibliográfico de la producción científica hispana en historia, geografía y arte.",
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
      descripcion: "Repositorio europeo de patrimonio cultural, mapas, prensa, pintura y objetos históricos.",
      directo: true,
      urlBase: "https://www.europeana.eu/es",
      urlBusqueda: (q) => "https://www.europeana.eu/es/search?query=" + encodeURIComponent(q)
    },
    {
      id: "ine",
      nombre: "Instituto Nacional de Estadística (INE)",
      descripcion: "Series estadísticas oficiales de población, economía y territorio de España.",
      directo: true,
      urlBase: "https://www.ine.es/",
      urlBusqueda: (q) => "https://www.ine.es/buscar/searchResults.do?searchString=" + encodeURIComponent(q).replace(/%20/g, "+") + "&Menu_botonBuscador=&searchType=DEF_SEARCH&startat=0&L=0"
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
    }
  ];

  const estado = {
    termino: "",
    anioDesde: "",
    anioHasta: "",
    idioma: "es",
    limite: 10,
    resultados: [],
    visibles: [],
    seleccionados: new Set(),
    filtroFuente: "todas",
    soloOA: false,
    orden: "relevancia",
    buscando: false,
    estadosFuentes: {}
  };

  // Referencias DOM
  const elForm = document.getElementById("form-busqueda");
  const elTermino = document.getElementById("campo-termino");
  const elAnioDesde = document.getElementById("campo-anio-desde");
  const elAnioHasta = document.getElementById("campo-anio-hasta");
  const elIdioma = document.getElementById("campo-idioma");
  const elLimite = document.getElementById("campo-limite");
  const elBtnBuscar = document.getElementById("btn-buscar");
  const elValidacion = document.getElementById("mensaje-validacion");

  const elPanelEstados = document.getElementById("panel-estados");
  const elListaEstados = document.getElementById("lista-estados");
  const elSeccionResultados = document.getElementById("seccion-resultados");
  const elFiltroFuente = document.getElementById("filtro-fuente-rapido");
  const elSoloOA = document.getElementById("filtro-solo-oa");
  const elOrden = document.getElementById("orden-resultados");
  const elContador = document.getElementById("contador-resultados");
  const elBtnSelVisibles = document.getElementById("btn-seleccionar-visibles");
  const elBtnLimpiarSel = document.getElementById("btn-limpiar-seleccion");
  const elEstadoVacio = document.getElementById("estado-vacio-resultados");
  const elTextoVacio = document.getElementById("texto-vacio-resultados");
  const elListaResultados = document.getElementById("lista-resultados");

  const elBarraExportacion = document.getElementById("barra-exportacion");
  const elResumenSel = document.getElementById("resumen-seleccion");
  const elBtnCsv = document.getElementById("btn-exportar-csv");
  const elBtnMd = document.getElementById("btn-exportar-md");
  const elBtnApa = document.getElementById("btn-copiar-apa");

  const elConsultaPreparada = document.getElementById("texto-consulta-preparada");
  const elBtnCopiarConsulta = document.getElementById("btn-copiar-consulta");
  const elRejillaOficiales = document.getElementById("rejilla-oficiales");
  const elToast = document.getElementById("aviso-toast");

  let toastTimer = null;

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

  function normalizarDoi(doi) {
    if (!doi) return "";
    return String(doi)
      .trim()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .replace(/^doi:\s*/i, "")
      .toLowerCase();
  }

  function normalizarTitulo(titulo) {
    return String(titulo || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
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

  function reconstruirResumenOpenAlex(index) {
    if (!index || typeof index !== "object") return "";
    const pares = [];
    Object.keys(index).forEach((palabra) => {
      const posiciones = index[palabra];
      if (Array.isArray(posiciones)) {
        posiciones.forEach((pos) => {
          pares.push([pos, palabra]);
        });
      }
    });
    if (pares.length === 0) return "";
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
    if (!Array.isArray(autores) || autores.length === 0) return "";
    const form = autores.map(formatearAutorApa).filter(Boolean);
    if (form.length === 0) return "";
    if (form.length === 1) return form[0];
    if (form.length === 2) return form[0] + " y " + form[1];
    if (form.length <= 20) {
      return form.slice(0, -1).join(", ") + " y " + form[form.length - 1];
    }
    return form.slice(0, 19).join(", ") + ", … " + form[form.length - 1];
  }

  function generarCitaApa(item) {
    const anio = item.anio ? String(item.anio) : "s. f.";
    const titulo = item.titulo || "Sin título";
    const enlace = item.doi ? "https://doi.org/" + item.doi : item.url || "";

    if (item.tipoRegistro === "Base de datos estructurada") {
      return (
        "Wikidata. (" +
        anio +
        "). " +
        titulo +
        " [base de datos estructurada]. Fundación Wikimedia." +
        (enlace ? " " + enlace : "")
      );
    }

    if (item.tipoRegistro === "Obra de consulta general") {
      return (
        titulo +
        ". (" +
        anio +
        "). En Wikipedia, la enciclopedia libre." +
        (enlace ? " " + enlace : "")
      );
    }

    const autoresStr = formatearAutoresListaApa(item.autores);
    const pub = item.publicacion ? " " + item.publicacion + "." : "";
    const inicio = autoresStr ? autoresStr + " (" + anio + "). " : titulo + ". (" + anio + "). ";
    const cuerpo = autoresStr ? titulo + "." : "";
    return (inicio + cuerpo + pub + (enlace ? " " + enlace : "")).replace(/\s+/g, " ").trim();
  }

  async function fetchConTimeout(url, timeoutMs, opciones) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, Object.assign({ signal: controller.signal }, opciones || {}));
      return resp;
    } finally {
      clearTimeout(timer);
    }
  }

  function clasificarError(err) {
    if (err && err.name === "AbortError") {
      return "tiempo agotado";
    }
    if (err && err.codigoEstado === 429) {
      return "bloqueada por CORS o límite de uso";
    }
    if (err && err.codigoEstado === 403) {
      return "bloqueada por CORS o límite de uso";
    }
    if (err instanceof TypeError) {
      return "bloqueada por CORS o límite de uso";
    }
    return "bloqueada por CORS o límite de uso";
  }

  async function consultarOpenAlex(params) {
    const filtros = [];
    if (params.anioDesde || params.anioHasta) {
      const d = params.anioDesde || "1400";
      const h = params.anioHasta || "2026";
      filtros.push("publication_year:" + d + "-" + h);
    }
    if (params.idioma === "es") {
      filtros.push("language:es");
    }

    const select =
      "id,doi,display_name,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index,type";
    const qsPrincipal = new URLSearchParams();
    qsPrincipal.set("search", params.termino);
    if (filtros.length) qsPrincipal.set("filter", filtros.join(","));
    qsPrincipal.set("per-page", String(params.limite));
    qsPrincipal.set("select", select);

    const urlPrincipal = "https://api.openalex.org/works?" + qsPrincipal.toString();
    let resp = await fetchConTimeout(urlPrincipal, TIMEOUT_MS, {
      headers: { Accept: "application/json" }
    });

    // OpenAlex puede devolver 429 temporal en search=; reintento único con title.search
    if (resp.status === 429) {
      const filtrosFallback = ["title.search:" + params.termino].concat(filtros);
      const qsFb = new URLSearchParams();
      qsFb.set("filter", filtrosFallback.join(","));
      qsFb.set("per-page", String(params.limite));
      qsFb.set("select", select);
      resp = await fetchConTimeout("https://api.openalex.org/works?" + qsFb.toString(), TIMEOUT_MS, {
        headers: { Accept: "application/json" }
      });
    }

    if (!resp.ok) {
      const e = new Error("OpenAlex HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }

    const data = await resp.json();
    const lista = Array.isArray(data.results) ? data.results : [];
    return lista.map((w, idx) => {
      const doi = normalizarDoi(w.doi);
      const autores = Array.isArray(w.authorships)
        ? w.authorships
            .map((a) => (a && a.author && a.author.display_name ? a.author.display_name.trim() : ""))
            .filter(Boolean)
        : [];
      const loc = w.primary_location || {};
      const src = loc.source || {};
      const oa = w.open_access || {};
      const esOA = Boolean(oa.is_oa);
      const url = oa.oa_url || loc.landing_page_url || (doi ? "https://doi.org/" + doi : w.id || "");
      const resumen = recortarTexto(reconstruirResumenOpenAlex(w.abstract_inverted_index), 320);
      return {
        id: "oa-" + (w.id ? w.id.split("/").pop() : idx),
        fuentes: ["openalex"],
        tipoRegistro: "Bibliografía académica",
        titulo: (w.display_name || w.title || "Sin título").trim(),
        autores: autores,
        anio: w.publication_year ? Number(w.publication_year) : null,
        publicacion: src.display_name || "",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto" : "No abierto / consultar",
        doi: doi,
        doiOId: doi || (w.id ? w.id.split("/").pop() : ""),
        resumen: resumen,
        url: url,
        ordenOriginal: idx
      };
    });
  }

  async function consultarCrossref(params) {
    const qs = new URLSearchParams();
    qs.set("query", params.termino);
    qs.set("rows", String(params.limite));
    const filtros = [];
    if (params.anioDesde) filtros.push("from-pub-date:" + params.anioDesde + "-01-01");
    if (params.anioHasta) filtros.push("until-pub-date:" + params.anioHasta + "-12-31");
    if (filtros.length) qs.set("filter", filtros.join(","));

    const url = "https://api.crossref.org/works?" + qs.toString();
    const resp = await fetchConTimeout(url, TIMEOUT_MS, {
      headers: { Accept: "application/json" }
    });
    if (!resp.ok) {
      const e = new Error("Crossref HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }

    const data = await resp.json();
    const items = (data && data.message && Array.isArray(data.message.items)) ? data.message.items : [];
    return items.map((it, idx) => {
      const doi = normalizarDoi(it.DOI);
      const autores = Array.isArray(it.author)
        ? it.author
            .map((a) => {
              const g = (a.given || "").trim();
              const f = (a.family || "").trim();
              if (f && g) return f + ", " + g;
              return f || g || (a.name || "").trim();
            })
            .filter(Boolean)
        : [];
      const dp =
        (it["published-print"] && it["published-print"]["date-parts"]) ||
        (it["published-online"] && it["published-online"]["date-parts"]) ||
        (it.issued && it.issued["date-parts"]) ||
        (it.created && it.created["date-parts"]) ||
        [];
      const anio = dp[0] && dp[0][0] ? Number(dp[0][0]) : null;
      const pub =
        (Array.isArray(it["container-title"]) && it["container-title"][0]) ||
        it.publisher ||
        "";
      const licencias = Array.isArray(it.license) ? it.license : [];
      const esOA = licencias.some((l) => /creativecommons\.org/i.test(l && l.URL ? l.URL : ""));
      const resumen = recortarTexto(limpiarHtml(it.abstract || ""), 320);
      const titulo = (Array.isArray(it.title) && it.title[0] ? limpiarHtml(it.title[0]) : "Sin título").trim();
      const urlFinal = doi ? "https://doi.org/" + doi : (it.URL || "");
      return {
        id: "cr-" + (doi || idx),
        fuentes: ["crossref"],
        tipoRegistro: "Bibliografía académica",
        titulo: titulo,
        autores: autores,
        anio: anio,
        publicacion: limpiarHtml(pub),
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (CC)" : "No especificado",
        doi: doi,
        doiOId: doi,
        resumen: resumen,
        url: urlFinal,
        ordenOriginal: idx + 0.25
      };
    });
  }

  async function consultarWikidata(params) {
    const lang = params.idioma === "es" ? "es" : "en";
    const qs = new URLSearchParams({
      action: "wbsearchentities",
      search: params.termino,
      language: lang,
      uselang: "es",
      format: "json",
      limit: String(params.limite),
      origin: "*"
    });
    const resp = await fetchConTimeout("https://www.wikidata.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Wikidata HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const lista = Array.isArray(data.search) ? data.search : [];
    return lista.map((ent, idx) => ({
      id: "wd-" + ent.id,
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
      resumen: recortarTexto(ent.description || "Entidad estructurada sin descripción breve en español.", 320),
      url: ent.concepturi || ("https://www.wikidata.org/wiki/" + encodeURIComponent(ent.id || "")),
      ordenOriginal: idx + 0.6
    }));
  }

  async function consultarWikipedia(params) {
    const qs = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: params.termino,
      srlimit: String(params.limite),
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
        fuentes: ["wikipedia"],
        tipoRegistro: "Obra de consulta general",
        titulo: titulo,
        autores: ["Wikipedia en español"],
        anio: anioMod,
        publicacion: "Wikipedia, la enciclopedia libre",
        accesoAbierto: true,
        accesoAbiertoTexto: "Acceso abierto (CC BY-SA)",
        doi: "",
        doiOId: "pageid:" + art.pageid,
        resumen: recortarTexto(limpiarHtml(art.snippet || ""), 320),
        url: "https://es.wikipedia.org/wiki/" + encodeURIComponent(titulo.replace(/ /g, "_")),
        ordenOriginal: idx + 0.75
      };
    });
  }

  function fusionarRegistros(base, extra) {
    extra.fuentes.forEach((f) => {
      if (!base.fuentes.includes(f)) base.fuentes.push(f);
    });
    if ((!base.resumen || base.resumen.length < 40) && extra.resumen) {
      base.resumen = extra.resumen;
    }
    if (!base.accesoAbierto && extra.accesoAbierto) {
      base.accesoAbierto = true;
      base.accesoAbiertoTexto = extra.accesoAbiertoTexto;
      if (extra.url) base.url = extra.url;
    }
    if (extra.autores.length > base.autores.length) {
      base.autores = extra.autores;
    }
    if (!base.publicacion && extra.publicacion) base.publicacion = extra.publicacion;
    if (!base.anio && extra.anio) base.anio = extra.anio;
    if (!base.doi && extra.doi) {
      base.doi = extra.doi;
      base.doiOId = extra.doi;
    }
    if (base.tipoRegistro !== "Bibliografía académica" && extra.tipoRegistro === "Bibliografía académica") {
      base.tipoRegistro = extra.tipoRegistro;
    }
    base.citaApa = generarCitaApa(base);
  }

  function deduplicarResultados(lista) {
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

      const coincidencia = salida.find((existente) => {
        // Solo fusionar obras académicas entre sí o mismo tipo de entidad
        if (existente.tipoRegistro !== item.tipoRegistro) return false;
        const tEx = normalizarTitulo(existente.titulo);
        if (titNorm && tEx === titNorm) {
          if (!existente.anio || !item.anio || existente.anio === item.anio) return true;
        }
        if (
          item.tipoRegistro === "Bibliografía académica" &&
          (!existente.anio || !item.anio || existente.anio === item.anio)
        ) {
          return similitudJaccard(tEx, titNorm) >= 0.88;
        }
        return false;
      });

      if (coincidencia) {
        fusionarRegistros(coincidencia, item);
        if (doiNorm) porDoi.set(doiNorm, coincidencia);
        return;
      }

      salida.push(item);
      if (doiNorm) porDoi.set(doiNorm, item);
    });

    return salida;
  }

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
      const modo = crearEl(
        "span",
        "oficial-modo " + (portal.directo ? "oficial-modo-directo" : "oficial-modo-manual"),
        portal.directo ? "Enlace directo con consulta" : "Pegar consulta en buscador oficial"
      );
      top.appendChild(modo);
      top.appendChild(crearEl("h3", "oficial-nombre", portal.nombre));
      top.appendChild(crearEl("p", "oficial-nota", portal.descripcion));
      card.appendChild(top);

      const acciones = crearEl("div", "oficial-acciones");
      const a = crearEl("a", "btn-primario", portal.directo && term ? "Buscar en portal" : "Abrir buscador oficial");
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

  function renderizarEstados() {
    elListaEstados.innerHTML = "";
    const claves = Object.keys(estado.estadosFuentes);
    if (claves.length === 0) {
      elPanelEstados.hidden = true;
      return;
    }
    elPanelEstados.hidden = false;
    claves.forEach((k) => {
      const info = estado.estadosFuentes[k];
      const li = crearEl("li", "estado-item");
      li.appendChild(crearEl("span", "estado-nombre", FUENTES_META[k].nombre));
      let clase = "estado-sin";
      if (info.estado === "correcta") clase = "estado-ok";
      else if (info.estado === "tiempo agotado") clase = "estado-aviso";
      else if (info.estado === "bloqueada por CORS o límite de uso") clase = "estado-error";
      else if (info.estado === "consultando…") clase = "estado-cargando";
      const texto = info.estado === "correcta" ? "correcta (" + info.cantidad + ")" : info.estado;
      li.appendChild(crearEl("span", "estado-badge " + clase, texto));
      elListaEstados.appendChild(li);
    });
  }

  function actualizarBarraExportacion() {
    const n = estado.seleccionados.size;
    elBarraExportacion.hidden = n === 0;
    document.body.classList.toggle("con-barra-exportacion", n > 0);
    elResumenSel.textContent =
      n === 1 ? "1 registro seleccionado" : n + " registros seleccionados";
  }

  function renderizarResultados() {
    const filtrados = estado.resultados.filter((item) => {
      if (estado.filtroFuente !== "todas" && !item.fuentes.includes(estado.filtroFuente)) return false;
      if (estado.soloOA && !item.accesoAbierto) return false;
      return true;
    });

    if (estado.orden === "anio_desc") {
      filtrados.sort((a, b) => (b.anio || 0) - (a.anio || 0) || a.ordenOriginal - b.ordenOriginal);
    } else if (estado.orden === "anio_asc") {
      filtrados.sort((a, b) => (a.anio || 9999) - (b.anio || 9999) || a.ordenOriginal - b.ordenOriginal);
    } else {
      filtrados.sort((a, b) => a.ordenOriginal - b.ordenOriginal);
    }

    estado.visibles = filtrados;
    elListaResultados.innerHTML = "";

    const total = estado.resultados.length;
    elContador.textContent =
      "Mostrando " + filtrados.length + " de " + total + (total === 1 ? " registro único" : " registros únicos");

    if (filtrados.length === 0) {
      elEstadoVacio.hidden = false;
      elTextoVacio.textContent =
        total === 0
          ? "No se obtuvieron registros para esta consulta. Revisa el estado de cada fuente arriba o prueba los portales oficiales."
          : "Ningún registro coincide con los filtros rápidos seleccionados.";
      return;
    }

    elEstadoVacio.hidden = true;
    filtrados.forEach((item) => {
      const sel = estado.seleccionados.has(item.id);
      const li = crearEl("li", "tarjeta-resultado" + (sel ? " seleccionada" : ""));

      const wrapChk = crearEl("label", "tarjeta-check-wrap");
      wrapChk.setAttribute("aria-label", "Seleccionar " + item.titulo);
      const chk = crearEl("input", "tarjeta-check");
      chk.type = "checkbox";
      chk.checked = sel;
      chk.addEventListener("change", () => {
        if (chk.checked) estado.seleccionados.add(item.id);
        else estado.seleccionados.delete(item.id);
        li.classList.toggle("seleccionada", chk.checked);
        actualizarBarraExportacion();
      });
      wrapChk.appendChild(chk);
      li.appendChild(wrapChk);

      const cuerpo = crearEl("div", "tarjeta-cuerpo");

      const tags = crearEl("div", "tarjeta-cabecera-tags");
      const fuentesTexto = item.fuentes.map((f) => FUENTES_META[f].nombre).join(" · ");
      tags.appendChild(crearEl("span", "etiqueta etiqueta-fuente", fuentesTexto));
      if (item.tipoRegistro !== "Bibliografía académica") {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-referencia", item.tipoRegistro));
      } else {
        tags.appendChild(crearEl("span", "etiqueta", item.tipoRegistro));
      }
      if (item.accesoAbierto) {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-oa", item.accesoAbiertoTexto));
      }
      cuerpo.appendChild(tags);

      const h3 = crearEl("h3", "tarjeta-titulo");
      if (item.url) {
        const a = crearEl("a", "", item.titulo);
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        h3.appendChild(a);
      } else {
        h3.textContent = item.titulo;
      }
      cuerpo.appendChild(h3);

      const partesMeta = [];
      if (item.autores.length) {
        const autoresMostrar =
          item.autores.length > 4
            ? item.autores.slice(0, 4).join("; ") + " et al."
            : item.autores.join("; ");
        partesMeta.push(autoresMostrar);
      }
      if (item.anio) {
        partesMeta.push(
          item.tipoRegistro === "Obra de consulta general"
            ? "últ. rev. " + item.anio
            : String(item.anio)
        );
      }
      if (item.publicacion && item.tipoRegistro === "Bibliografía académica") {
        partesMeta.push(item.publicacion);
      }
      if (partesMeta.length) {
        cuerpo.appendChild(crearEl("p", "tarjeta-metadatos", partesMeta.join(" · ")));
      }

      if (item.resumen) {
        cuerpo.appendChild(crearEl("p", "tarjeta-resumen", item.resumen));
      }

      const apaBox = crearEl("div", "tarjeta-apa-box");
      apaBox.appendChild(crearEl("p", "tarjeta-apa-texto", item.citaApa));
      apaBox.appendChild(
        crearEl(
          "p",
          "tarjeta-apa-aviso",
          "Borrador automático en formato APA 7.ª edición: revísalo manualmente antes de un uso académico formal."
        )
      );
      cuerpo.appendChild(apaBox);

      const pie = crearEl("div", "tarjeta-pie");
      if (item.url) {
        const link = crearEl("a", "tarjeta-enlace", "Abrir fuente");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        pie.appendChild(link);
      }
      if (item.doiOId) {
        pie.appendChild(
          crearEl("span", "tarjeta-doi", item.doi ? "DOI: " + item.doi : item.doiOId)
        );
      }
      cuerpo.appendChild(pie);

      li.appendChild(cuerpo);
      elListaResultados.appendChild(li);
    });
  }

  function obtenerSeleccionadosOrdenados() {
    return estado.resultados.filter((it) => estado.seleccionados.has(it.id));
  }

  function escaparCsv(valor) {
    const s = String(valor === null || valor === undefined ? "" : valor);
    if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function descargarArchivo(contenido, nombre, tipoMime) {
    const blob = new Blob([contenido], { type: tipoMime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportarCsv() {
    const items = obtenerSeleccionadosOrdenados();
    if (!items.length) return;
    const cabeceras = [
      "id",
      "fuente",
      "tipo_registro",
      "titulo",
      "autores",
      "anio",
      "publicacion",
      "acceso_abierto",
      "doi_o_id",
      "cita_apa_borrador",
      "url"
    ];
    const filas = [cabeceras.join(",")];
    items.forEach((it) => {
      filas.push(
        [
          it.id,
          it.fuentes.map((f) => FUENTES_META[f].nombre).join(" | "),
          it.tipoRegistro,
          it.titulo,
          it.autores.join("; "),
          it.anio || "",
          it.publicacion,
          it.accesoAbiertoTexto,
          it.doiOId,
          it.citaApa,
          it.url
        ]
          .map(escaparCsv)
          .join(",")
      );
    });
    const fecha = new Date().toISOString().slice(0, 10);
    descargarArchivo("\uFEFF" + filas.join("\r\n") + "\r\n", "busqueda-fuentes-abiertas-" + fecha + ".csv", "text/csv;charset=utf-8");
    mostrarToast("Archivo CSV exportado (" + items.length + " registros).");
  }

  function exportarMarkdown() {
    const items = obtenerSeleccionadosOrdenados();
    if (!items.length) return;
    const fecha = new Date().toISOString().slice(0, 10);
    const lineas = [];
    lineas.push("# Dosier de búsqueda en fuentes abiertas: " + estado.termino);
    lineas.push("");
    lineas.push("1. Datos de la consulta");
    lineas.push("");
    lineas.push("1.1. Término consultado: " + estado.termino + ".");
    if (estado.anioDesde || estado.anioHasta) {
      lineas.push("1.2. Rango temporal: " + (estado.anioDesde || "sin inicio") + " a " + (estado.anioHasta || "sin límite") + ".");
    }
    lineas.push("1.3. Fecha de exportación: " + fecha + ".");
    lineas.push("1.4. Registros incluidos: " + items.length + ".");
    lineas.push("");
    lineas.push("2. Referencias y fichas seleccionadas");
    lineas.push("");

    items.forEach((it, idx) => {
      const n = idx + 1;
      lineas.push("2." + n + ". " + it.titulo);
      lineas.push("");
      lineas.push("Fuente: " + it.fuentes.map((f) => FUENTES_META[f].nombre).join(" y ") + " (" + it.tipoRegistro.toLowerCase() + ").");
      if (it.autores.length) lineas.push("Autorías: " + it.autores.join("; ") + ".");
      if (it.anio) lineas.push("Año: " + it.anio + ".");
      if (it.publicacion) lineas.push("Publicación: " + it.publicacion + ".");
      lineas.push("Condición de acceso: " + it.accesoAbiertoTexto.toLowerCase() + ".");
      if (it.url) lineas.push("Enlace directo: " + it.url);
      if (it.resumen) lineas.push("Resumen: " + it.resumen);
      lineas.push("Borrador APA 7.ª edición (revisar manualmente): " + it.citaApa);
      lineas.push("");
    });

    lineas.push("3. Listado de referencias (borrador APA 7.ª edición)");
    lineas.push("");
    items.forEach((it, idx) => {
      lineas.push(String(idx + 1) + ". " + it.citaApa);
    });
    lineas.push("");

    descargarArchivo(lineas.join("\n"), "dosier-busqueda-" + fecha + ".md", "text/markdown;charset=utf-8");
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
    const items = obtenerSeleccionadosOrdenados();
    if (!items.length) return;
    const texto = items.map((it, idx) => String(idx + 1) + ". " + it.citaApa).join("\n");
    copiarAlPortapapeles(
      texto,
      items.length === 1 ? "1 cita APA copiada al portapapeles." : items.length + " citas APA copiadas al portapapeles."
    );
  }

  function obtenerFuentesActivas() {
    return Array.from(document.querySelectorAll(".grupo-fuentes input[type='checkbox']:checked")).map(
      (chk) => chk.value
    );
  }

  async function ejecutarBusqueda(e) {
    if (e) e.preventDefault();
    if (estado.buscando) return;

    elValidacion.hidden = true;
    const termino = elTermino.value.trim();
    const anioDesde = elAnioDesde.value.trim();
    const anioHasta = elAnioHasta.value.trim();
    const idioma = elIdioma.value;
    const limite = Number(elLimite.value) === 15 ? 15 : 10;
    const activas = obtenerFuentesActivas();

    if (!termino) {
      elValidacion.textContent = "Escribe un tema o palabra clave antes de iniciar la búsqueda.";
      elValidacion.hidden = false;
      elTermino.focus();
      return;
    }
    if (anioDesde && anioHasta && Number(anioDesde) > Number(anioHasta)) {
      elValidacion.textContent = "El año inicial no puede ser posterior al año final.";
      elValidacion.hidden = false;
      elAnioDesde.focus();
      return;
    }
    if (activas.length === 0) {
      elValidacion.textContent = "Activa al menos una fuente abierta para consultar.";
      elValidacion.hidden = false;
      return;
    }

    estado.termino = termino;
    estado.anioDesde = anioDesde;
    estado.anioHasta = anioHasta;
    estado.idioma = idioma;
    estado.limite = limite;
    estado.buscando = true;
    estado.seleccionados.clear();
    estado.resultados = [];
    estado.estadosFuentes = {};
    activas.forEach((f) => {
      estado.estadosFuentes[f] = { estado: "consultando…", cantidad: 0 };
    });

    elBtnBuscar.disabled = true;
    elBtnBuscar.querySelector("span").textContent = "Buscando…";
    elSeccionResultados.hidden = false;
    elEstadoVacio.hidden = true;
    elListaResultados.innerHTML = "";
    renderizarEstados();
    renderizarPortalesOficiales();
    actualizarBarraExportacion();

    const params = { termino, anioDesde, anioHasta, idioma, limite };
    const ejecutores = {
      openalex: consultarOpenAlex,
      crossref: consultarCrossref,
      wikidata: consultarWikidata,
      wikipedia: consultarWikipedia
    };

    const promesas = activas.map((fid) =>
      ejecutores[fid](params).then(
        (items) => ({ fid, ok: true, items }),
        (err) => ({ fid, ok: false, error: clasificarError(err) })
      )
    );

    const respuestas = await Promise.all(promesas);
    const crudos = [];
    respuestas.forEach((r) => {
      if (r.ok) {
        estado.estadosFuentes[r.fid] = {
          estado: r.items.length > 0 ? "correcta" : "sin resultados",
          cantidad: r.items.length
        };
        crudos.push(...r.items);
      } else {
        estado.estadosFuentes[r.fid] = {
          estado: r.error,
          cantidad: 0
        };
      }
    });

    estado.resultados = deduplicarResultados(crudos);
    estado.buscando = false;
    elBtnBuscar.disabled = false;
    elBtnBuscar.querySelector("span").textContent = "Buscar en fuentes abiertas";

    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
  }

  // Eventos
  elForm.addEventListener("submit", ejecutarBusqueda);
  elTermino.addEventListener("input", renderizarPortalesOficiales);
  elAnioDesde.addEventListener("input", renderizarPortalesOficiales);
  elAnioHasta.addEventListener("input", renderizarPortalesOficiales);

  elFiltroFuente.addEventListener("change", () => {
    estado.filtroFuente = elFiltroFuente.value;
    renderizarResultados();
  });
  elSoloOA.addEventListener("change", () => {
    estado.soloOA = elSoloOA.checked;
    renderizarResultados();
  });
  elOrden.addEventListener("change", () => {
    estado.orden = elOrden.value;
    renderizarResultados();
  });

  elBtnSelVisibles.addEventListener("click", () => {
    estado.visibles.forEach((it) => estado.seleccionados.add(it.id));
    renderizarResultados();
    actualizarBarraExportacion();
  });

  elBtnLimpiarSel.addEventListener("click", () => {
    estado.seleccionados.clear();
    renderizarResultados();
    actualizarBarraExportacion();
  });

  elBtnCsv.addEventListener("click", exportarCsv);
  elBtnMd.addEventListener("click", exportarMarkdown);
  elBtnApa.addEventListener("click", copiarCitasApa);
  elBtnCopiarConsulta.addEventListener("click", () => {
    copiarAlPortapapeles(construirConsultaPreparada(), "Consulta preparada copiada al portapapeles.");
  });

  // Arranque inicial
  renderizarPortalesOficiales();
})();
