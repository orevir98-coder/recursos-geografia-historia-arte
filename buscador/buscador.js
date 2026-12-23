(function () {
  "use strict";

  const TIMEOUT_MS = 12000;
  const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos por sesión
  const CACHE_PREFIX = "buscador_cpr_cache_v3:";
  const MAX_TANDA_MUSEO_DOS_PASOS = 20;
  const CONCURRENCIA_DETALLE_MUSEO = 5;
  const UMBRAL_PINTADO = 40;
  const BLOQUE_PINTADO = 30;
  const LIMITES_VALIDOS = [15, 25, 50];

  const TABS_CONFIG = {
    bibliografia: {
      id: "bibliografia",
      nombre: "Bibliografía",
      boton: "Buscar bibliografía",
      placeholder: "Ej.: Guerra Civil española, Cantón de Cartagena, reforma agraria…",
      mostrarAnios: true,
      mostrarIdioma: true,
      mostrarSoloOA: true,
      mostrarIndicadores: false,
      mostrarOficiales: false,
      nota: "Consulta en paralelo en repositorios académicos abiertos con paginación acumulativa y deduplicación por DOI y título.",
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
      nota: "Colecciones abiertas con miniatura verificada (carga diferida), autoría, datación, licencia y enlace oficial.",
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
      nota: "Combina búsqueda paginada de catálogos oficiales con series reales de España y la UE mediante los indicadores clave.",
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
      fuentes: [
        { id: "wikidata", nombre: "Wikidata", tipo: "Base de datos estructurada" },
        { id: "wikipedia", nombre: "Wikipedia en español", tipo: "Obra de consulta general" }
      ]
    },
    rea: {
      id: "rea",
      nombre: "REA y transversalidad",
      boton: "Buscar REA y recursos",
      placeholder: "Ej.: Revolución Industrial, cambio climático, Barroco… (opcional)",
      mostrarAnios: false,
      mostrarIdioma: false,
      mostrarSoloOA: true,
      mostrarIndicadores: false,
      mostrarOficiales: false,
      mostrarRea: true,
      nota: "Capa en vivo con APIs abiertas sin clave (Procomún no dispone de endpoint SPARQL CORS público y se incluye en el panel asistido). Wikilibros, Wikiversidad y Wikimedia Commons se etiquetan como recursos colaborativos abiertos.",
      fuentes: [
        { id: "openalex_rea", nombre: "OpenAlex (REA y didáctica)", tipo: "Bibliografía y acceso abierto" },
        { id: "zenodo_rea", nombre: "Zenodo (abierto / docente)", tipo: "Repositorio abierto" },
        { id: "wikibooks_rea", nombre: "Wikilibros", tipo: "Recurso colaborativo abierto" },
        { id: "wikiversity_rea", nombre: "Wikiversidad", tipo: "Recurso colaborativo abierto" },
        { id: "commons_rea", nombre: "Wikimedia Commons", tipo: "Recurso colaborativo abierto" }
      ]
    }
  };

  const FUENTES_INFO = {};
  Object.values(TABS_CONFIG).forEach((t) => {
    t.fuentes.forEach((f) => {
      FUENTES_INFO[f.id] = f;
    });
  });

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

  // Portales oficiales asistidos para REA (Bloque 1) y temas transversales (Bloque 2), verificados el 2026-12-23
  const REA_PORTALES_REPOSITORIOS = [
    {
      id: "procomun",
      nombre: "Procomún (INTEF)",
      descripcion: "Red de recursos educativos abiertos del Ministerio. Sin endpoint SPARQL/CORS público; pega la consulta en su buscador.",
      directo: false,
      urlBase: "https://procomun.intef.es/"
    },
    {
      id: "cedec-edia",
      nombre: "Proyecto EDIA / CeDeC (INTEF)",
      descripcion: "Situaciones de aprendizaje y secuencias didácticas abiertas de Geografía e Historia en eXeLearning.",
      directo: true,
      urlBase: "https://cedec.intef.es/proyecto-edia/",
      urlBusqueda: (q) => "https://cedec.intef.es/?s=" + encodeURIComponent(q)
    },
    {
      id: "rea-andalucia",
      nombre: "Proyecto REA Andalucía",
      descripcion: "Banco público de recursos educativos abiertos de la Junta de Andalucía para Secundaria y Bachillerato.",
      directo: false,
      urlBase: "https://edea.juntadeandalucia.es/bancorecursos/"
    },
    {
      id: "crea-extremadura",
      nombre: "Proyecto CREA (Extremadura)",
      descripcion: "Secuencias eXeLearning y materiales abiertos de la Consejería de Educación de Extremadura.",
      directo: true,
      urlBase: "https://programacrea.educarex.es/",
      urlBusqueda: (q) => "https://programacrea.educarex.es/?s=" + encodeURIComponent(q)
    },
    {
      id: "educarm",
      nombre: "Recursos Educativos (Educarm)",
      descripcion: "Sección pública de recursos educativos de la Consejería de Educación de la Región de Murcia.",
      directo: false,
      urlBase: "https://recursoseducativos.carm.es/"
    },
    {
      id: "historiana",
      nombre: "Historiana (EuroClio)",
      descripcion: "Fuentes primarias europeas, actividades listas para clase y herramientas digitales de Historia.",
      directo: false,
      urlBase: "https://historiana.eu/"
    },
    {
      id: "ign-atlas",
      nombre: "Atlas Didáctico del IGN",
      descripcion: "Mapas temáticos interactivos de geografía física, humana y económica de España.",
      directo: false,
      urlBase: "https://educativo.ign.es/atlas-didactico/"
    },
    {
      id: "educathyssen",
      nombre: "EducaThyssen",
      descripcion: "Itinerarios didácticos y actividades sobre historia del arte del Museo Nacional Thyssen-Bornemisza.",
      directo: false,
      urlBase: "https://www.educathyssen.org/"
    },
    {
      id: "prado-educacion",
      nombre: "Prado Educación (Museo del Prado)",
      descripcion: "Programas escolares, guías didácticas e itinerarios artísticos del Museo Nacional del Prado.",
      directo: false,
      urlBase: "https://www.museodelprado.es/aprende/prado-educacion"
    }
  ];

  const REA_PORTALES_TRANSVERSALES = [
    {
      id: "ceneam",
      nombre: "CENEAM / MITECO",
      descripcion: "Centro Nacional de Educación Ambiental: materiales sobre sostenibilidad, emergencia climática y ODS.",
      directo: false,
      urlBase: "https://www.miteco.gob.es/es/ceneam/recursos.html"
    },
    {
      id: "inmujeres",
      nombre: "Instituto de las Mujeres (coeducación)",
      descripcion: "Guías didácticas, campañas y materiales educativos sobre igualdad de género y coeducación.",
      directo: false,
      urlBase: "https://www.inmujeres.gob.es/areasTematicas/educacion/home.htm"
    },
    {
      id: "onu-ods",
      nombre: "Naciones Unidas (ODS y derechos humanos)",
      descripcion: "Recursos oficiales sobre los Objetivos de Desarrollo Sostenible y la Declaración Universal.",
      directo: false,
      urlBase: "https://www.un.org/sustainabledevelopment/es/"
    },
    {
      id: "acnur",
      nombre: "ACNUR España",
      descripcion: "Portal en español de la Agencia de la ONU para los Refugiados (migraciones y asilo).",
      directo: false,
      urlBase: "https://www.acnur.org/es-es/"
    },
    {
      id: "incibe",
      nombre: "INCIBE (menores y alfabetización digital)",
      descripcion: "Materiales educativos de seguridad digital, desinformación y pensamiento crítico en red.",
      directo: false,
      urlBase: "https://www.incibe.es/menores"
    },
    {
      id: "amnistia",
      nombre: "Amnistía Internacional (Red Educativa)",
      descripcion: "Unidades didácticas y actividades de educación en derechos humanos, paz y convivencia.",
      directo: false,
      urlBase: "https://redescuelas.es.amnesty.org/"
    }
  ];

  const memCache = {
    eurostatCatalog: null,
    wbCatalog: null,
    ineOps: null,
    ineTablasPorQuery: new Map()
  };

  function crearEstadoPestana(tabId) {
    return {
      termino: "",
      anioDesde: "",
      anioHasta: "",
      idioma: "es",
      limite: 25,
      indicadorActivo: null,
      activas: new Set(TABS_CONFIG[tabId].fuentes.map((f) => f.id)),
      resultados: [],
      visibles: [],
      limitePintado: BLOQUE_PINTADO,
      seleccionados: new Set(),
      alcanceExportacion: "todos",
      filtroFuente: "todas",
      soloOA: false,
      orden: "relevancia",
      estadosFuentes: {},
      paginacion: {},
      ultimaConsultaParams: null,
      haBuscado: false,
      disciplina: "Geografía e Historia (ESO)",
      etapa: "Todas las etapas",
      transversal: "Ninguno en concreto",
      tipoMaterial: "Todos",
      idiomaRea: "es",
      priorizarLicencia: true,
      consultaEditadaManual: false,
      consultaManualTexto: ""
    };
  }

  const estado = {
    tabActiva: "bibliografia",
    buscando: false,
    cargandoMas: false,
    busquedaToken: 0,
    porPestana: {
      bibliografia: crearEstadoPestana("bibliografia"),
      arte: crearEstadoPestana("arte"),
      estadistica: crearEstadoPestana("estadistica"),
      entidades: crearEstadoPestana("entidades"),
      rea: crearEstadoPestana("rea")
    }
  };

  // Referencias DOM
  const elTabs = Array.from(document.querySelectorAll(".btn-pestana"));
  const elTabPanel = document.getElementById("panel-resultados-general");
  const elForm = document.getElementById("form-busqueda");
  const elTermino = document.getElementById("campo-termino");
  const elLabelTermino = document.getElementById("label-campo-termino");
  const elBtnBuscar = document.getElementById("btn-buscar");
  const elTextoBtnBuscar = document.getElementById("texto-btn-buscar");
  const elControlesRea = document.getElementById("controles-rea");
  const elReaDisciplina = document.getElementById("rea-disciplina");
  const elReaEtapa = document.getElementById("rea-etapa");
  const elReaTipo = document.getElementById("rea-tipo");
  const elReaIdioma = document.getElementById("rea-idioma");
  const elReaTransversal = document.getElementById("rea-transversal");
  const elReaChips = Array.from(document.querySelectorAll("#rea-chips-transversales .btn-indicador"));
  const elReaPriorizarLicencia = document.getElementById("rea-priorizar-licencia");
  const elReaConsultaConstruida = document.getElementById("rea-consulta-construida");
  const elBtnRegenerarRea = document.getElementById("btn-regenerar-consulta-rea");
  const elPanelReaAsistido = document.getElementById("panel-rea-asistido");
  const elTextoConsultaRea = document.getElementById("texto-consulta-rea");
  const elBtnCopiarConsultaRea = document.getElementById("btn-copiar-consulta-rea");
  const elRejillaReaRepos = document.getElementById("rejilla-rea-repositorios");
  const elRejillaReaTrans = document.getElementById("rejilla-rea-transversales");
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
  const elAvisoTopeMuseo = document.getElementById("aviso-tope-museo");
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

  const elZonaPaginacion = document.getElementById("zona-paginacion");
  const elInfoPaginacion = document.getElementById("info-paginacion");
  const elBtnMostrarMas = document.getElementById("btn-mostrar-mas");
  const elBtnCargarMas = document.getElementById("btn-cargar-mas");

  const elPanelOficiales = document.getElementById("panel-oficiales");
  const elConsultaPreparada = document.getElementById("texto-consulta-preparada");
  const elBtnCopiarConsulta = document.getElementById("btn-copiar-consulta");
  const elRejillaOficiales = document.getElementById("rejilla-oficiales");

  const elBarraExportacion = document.getElementById("barra-exportacion");
  const elResumenSel = document.getElementById("resumen-seleccion");
  const elPesoExportacion = document.getElementById("peso-exportacion");
  const elAlcanceExportacion = document.getElementById("alcance-exportacion");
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
    }, 3400);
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

  function formatearEntero(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "";
    return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" }).format(n);
  }

  function formatearPesoBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
  }

  // Ejecución controlada por lotes para evitar saturación en APIs de detalle (máx. 5 en paralelo)
  async function ejecutarEnLotes(items, tamLote, fn) {
    const salida = [];
    for (let i = 0; i < items.length; i += tamLote) {
      const lote = items.slice(i, i + tamLote);
      const res = await Promise.all(lote.map(fn));
      salida.push(...res);
    }
    return salida;
  }

  // Caché por página en sessionStorage
  function claveCache(tab, fid, params, cursor) {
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
        params.indicadorClave || "",
        cursor === null || cursor === undefined ? "init" : String(cursor)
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
      return obj.payload;
    } catch (_err) {
      return null;
    }
  }

  function guardarCache(clave, payload) {
    try {
      sessionStorage.setItem(clave, JSON.stringify({ ts: Date.now(), payload }));
    } catch (_err) {
      // Sin espacio en sessionStorage: ignorar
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
        autor + ". (" + dat + "). " + (item.titulo || "Obra sin título") +
        " [" + (item.licencia || "Licencia por verificar") + "]. " + (item.museo || "") + "." +
        (enlace ? " " + enlace : "")
      ).replace(/\s+/g, " ").trim();
    }
    if (item.dominio === "estadistica") {
      const per = item.periodo || "s. f.";
      const org = item.organismo || "Organismo oficial";
      const cod = item.codigoTabla ? " (" + item.codigoTabla + ")" : "";
      return (org + ". (" + per + "). " + item.titulo + cod + "." + (enlace ? " " + enlace : "")).replace(/\s+/g, " ").trim();
    }
    if (item.dominio === "rea") {
      const autor = item.autoriaOInstitucion || (item.autores && item.autores.join("; ")) || "Autoría sin especificar";
      const anioRea = item.anio ? String(item.anio) : "s. f.";
      const tipoTxt = item.tipoMaterial && item.tipoMaterial !== "Todos" ? " [" + item.tipoMaterial + "]" : "";
      const licTxt = item.licencia ? " · " + item.licencia : "";
      return (autor + ". (" + anioRea + "). " + (item.titulo || "Sin título") + tipoTxt + "." + licTxt + (enlace ? " " + enlace : "")).replace(/\s+/g, " ").trim();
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

  async function consultarOpenAlex(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const filtros = [];
    if (p.anioDesde || p.anioHasta) {
      filtros.push("publication_year:" + (p.anioDesde || "1400") + "-" + (p.anioHasta || "2026"));
    }
    if (p.idioma === "es") filtros.push("language:es");
    const select = "id,doi,display_name,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index,type";
    const qs = new URLSearchParams({ search: p.termino, "per-page": String(p.limite), page: String(page), select });
    if (filtros.length) qs.set("filter", filtros.join(","));

    let resp = await fetchConTimeout("https://api.openalex.org/works?" + qs.toString(), TIMEOUT_MS);
    if (resp.status === 429) {
      const qsFb = new URLSearchParams({ filter: ["title.search:" + p.termino].concat(filtros).join(","), "per-page": String(p.limite), page: String(page), select });
      resp = await fetchConTimeout("https://api.openalex.org/works?" + qsFb.toString(), TIMEOUT_MS);
    }
    if (!resp.ok) {
      const e = new Error("OpenAlex HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results : [];
    const total = data.meta && typeof data.meta.count === "number" ? data.meta.count : null;
    const baseOrd = (page - 1) * p.limite;
    const items = results.map((w, idx) => {
      const doi = normalizarDoi(w.doi);
      const autores = (Array.isArray(w.authorships) ? w.authorships : [])
        .map((a) => (a && a.author && a.author.display_name ? a.author.display_name.trim() : ""))
        .filter(Boolean);
      const loc = w.primary_location || {};
      const src = loc.source || {};
      const oa = w.open_access || {};
      const esOA = Boolean(oa.is_oa);
      return {
        id: "oa-" + (w.id ? w.id.split("/").pop() : baseOrd + idx),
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
        ordenOriginal: baseOrd + idx
      };
    });
    const hasMore = results.length > 0 && (total === null ? results.length === p.limite : page * p.limite < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarCrossref(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    const qs = new URLSearchParams({ query: p.termino, rows: String(p.limite), offset: String(offset) });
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
    const msg = data && data.message ? data.message : {};
    const rawItems = Array.isArray(msg.items) ? msg.items : [];
    const total = typeof msg["total-results"] === "number" ? msg["total-results"] : null;
    const items = rawItems.map((it, idx) => {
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
        id: "cr-" + (doi || offset + idx),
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
        ordenOriginal: offset + idx + 0.2
      };
    });
    const nextOff = offset + rawItems.length;
    const hasMore = rawItems.length > 0 && (total === null ? rawItems.length === p.limite : nextOff < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextOff : null, hasMore, bloqueUnico: false };
  }

  async function consultarDoaj(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const url = "https://doaj.org/api/search/articles/" + encodeURIComponent(p.termino) + "?pageSize=" + p.limite + "&page=" + page;
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("DOAJ HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const rawResults = Array.isArray(data.results) ? data.results : [];
    const total = typeof data.total === "number" ? data.total : null;
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const baseOrd = (page - 1) * p.limite;
    const items = [];
    rawResults.forEach((r, idx) => {
      const b = r.bibjson || {};
      const anio = b.year ? Number(b.year) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const doiObj = (Array.isArray(b.identifier) ? b.identifier : []).find((id) => (id.type || "").toLowerCase() === "doi");
      const doi = doiObj ? normalizarDoi(doiObj.id) : "";
      const linkObj = (Array.isArray(b.link) ? b.link : []).find((l) => l.type === "fulltext") || (b.link && b.link[0]);
      items.push({
        id: "doaj-" + (r.id || baseOrd + idx),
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
        url: (linkObj && linkObj.url) || (doi ? "https://doi.org/" + doi : ""),
        ordenOriginal: baseOrd + idx + 0.35
      });
    });
    const hasMore = rawResults.length > 0 && (total === null ? rawResults.length === p.limite : page * p.limite < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarZenodo(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    // La API anónima de Zenodo limita size a 25 registros (HTTP 400 con size=50)
    const size = Math.min(p.limite, 25);
    const url = "https://zenodo.org/api/records?q=" + encodeURIComponent(p.termino) + "&size=" + size + "&page=" + page;
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Zenodo HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const hitsObj = data && data.hits ? data.hits : {};
    const hits = Array.isArray(hitsObj.hits) ? hitsObj.hits : [];
    const total = typeof hitsObj.total === "number" ? hitsObj.total : (hitsObj.total && typeof hitsObj.total.value === "number" ? hitsObj.total.value : null);
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const baseOrd = (page - 1) * size;
    const items = [];
    hits.forEach((h, idx) => {
      const m = h.metadata || {};
      const anio = m.publication_date ? Number(String(m.publication_date).slice(0, 4)) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const doi = normalizarDoi(h.doi || m.doi || "");
      const esOA = m.access_right === "open";
      items.push({
        id: "zen-" + (h.id || baseOrd + idx),
        dominio: "bibliografia",
        fuentes: ["zenodo"],
        tipoRegistro: "Repositorio de investigación",
        titulo: limpiarHtml(m.title || "Sin título"),
        autores: (Array.isArray(m.creators) ? m.creators : []).map((c) => (c.name || "").trim()).filter(Boolean),
        anio,
        publicacion: (m.journal && m.journal.title) || (m.resource_type && m.resource_type.title) || "Zenodo",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (Zenodo)" : "Acceso restringido",
        doi,
        doiOId: doi || String(h.id || ""),
        resumen: recortarTexto(limpiarHtml(m.description || ""), 300),
        url: (h.links && h.links.self_html) || ("https://zenodo.org/records/" + h.id),
        ordenOriginal: baseOrd + idx + 0.5
      });
    });
    const hasMore = hits.length > 0 && (total === null ? hits.length === size : page * size < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarOpenLibrary(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    const qs = new URLSearchParams({
      q: p.termino,
      limit: String(p.limite),
      offset: String(offset),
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
    const docs = Array.isArray(data.docs) ? data.docs : [];
    const total = typeof data.numFound === "number" ? data.numFound : null;
    const desde = p.anioDesde ? Number(p.anioDesde) : null;
    const hasta = p.anioHasta ? Number(p.anioHasta) : null;
    const items = [];
    docs.forEach((doc, idx) => {
      const anio = doc.first_publish_year ? Number(doc.first_publish_year) : null;
      if (desde && anio && anio < desde) return;
      if (hasta && anio && anio > hasta) return;
      const esOA = doc.ebook_access === "public";
      items.push({
        id: "ol-" + (doc.key || offset + idx).replace(/\//g, "_"),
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
        ordenOriginal: offset + idx + 0.65
      });
    });
    const nextOff = offset + docs.length;
    const hasMore = docs.length > 0 && (total === null ? docs.length === p.limite : nextOff < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextOff : null, hasMore, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑA 2: ARTE Y PATRIMONIO ====================

  async function consultarMet(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    const tanda = Math.min(p.limite, MAX_TANDA_MUSEO_DOS_PASOS);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({ hasImages: "true", q: p.termino, limit: String(tanda), offset: String(offset) });
      const resp = await fetch("https://collectionapi.metmuseum.org/public/collection/v1.1/search?" + qs.toString(), {
        signal: controller.signal
      });
      if (!resp.ok) {
        const e = new Error("Met HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      const data = await resp.json();
      const total = typeof data.total === "number" ? data.total : null;
      const ids = Array.isArray(data.objectIDs) ? data.objectIDs.slice(0, tanda) : [];
      if (!ids.length) {
        return { items: [], totalEstimado: total, nextCursor: null, hasMore: false, bloqueUnico: false };
      }

      // Lotes de máximo 5 peticiones de detalle en paralelo
      const detalles = await ejecutarEnLotes(ids, CONCURRENCIA_DETALLE_MUSEO, (id) =>
        fetch("https://collectionapi.metmuseum.org/public/collection/v1/objects/" + id, { signal: controller.signal })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      );

      const items = detalles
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
            ordenOriginal: offset + idx
          };
        });
      const nextOff = offset + ids.length;
      const hasMore = ids.length > 0 && (total === null ? ids.length === tanda : nextOff < total);
      return { items, totalEstimado: total, nextCursor: hasMore ? nextOff : null, hasMore, bloqueUnico: false };
    } finally {
      clearTimeout(timer);
    }
  }

  async function consultarAic(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const qs = new URLSearchParams({
      q: p.termino,
      limit: String(p.limite),
      page: String(page),
      fields: "id,title,artist_display,date_display,image_id,is_public_domain,place_of_origin,medium_display"
    });
    const resp = await fetchConTimeout("https://api.artic.edu/api/v1/artworks/search?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("AIC HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const pag = data.pagination || {};
    const total = typeof pag.total === "number" ? pag.total : null;
    const totalPages = typeof pag.total_pages === "number" ? pag.total_pages : null;
    const iiifBase = (data.config && data.config.iiif_url) || "https://www.artic.edu/iiif/2";
    const baseOrd = (page - 1) * p.limite;
    const items = (Array.isArray(data.data) ? data.data : [])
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
          ordenOriginal: baseOrd + idx + 0.15
        };
      });
    const hasMore = totalPages !== null ? page < totalPages : items.length === p.limite;
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarCleveland(p, cursor) {
    const skip = cursor ? Number(cursor) : 0;
    const qs = new URLSearchParams({ q: p.termino, has_image: "1", limit: String(p.limite), skip: String(skip) });
    const resp = await fetchConTimeout("https://openaccess-api.clevelandart.org/api/artworks/?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Cleveland HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const raw = Array.isArray(data.data) ? data.data : [];
    const total = data.info && typeof data.info.total === "number" ? data.info.total : null;
    const items = raw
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
          ordenOriginal: skip + idx + 0.3
        };
      });
    const nextSkip = skip + raw.length;
    const hasMore = raw.length > 0 && (total === null ? raw.length === p.limite : nextSkip < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextSkip : null, hasMore, bloqueUnico: false };
  }

  async function consultarVam(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const qs = new URLSearchParams({ q: p.termino, images_exist: "1", page_size: String(p.limite), page: String(page) });
    const resp = await fetchConTimeout("https://api.vam.ac.uk/v2/objects/search?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("V&A HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const info = data.info || {};
    const total = typeof info.record_count === "number" ? info.record_count : null;
    const pages = typeof info.pages === "number" ? info.pages : null;
    const baseOrd = (page - 1) * p.limite;
    const items = (Array.isArray(data.records) ? data.records : [])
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
          ordenOriginal: baseOrd + idx + 0.45
        };
      });
    const hasMore = pages !== null ? page < pages : items.length === p.limite;
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarCommons(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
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
    if (offset > 0) qs.set("gsroffset", String(offset));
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
    const items = pages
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
          ordenOriginal: offset + idx + 0.6
        };
      });
    const nextOff = data.continue && typeof data.continue.gsroffset === "number" ? data.continue.gsroffset : null;
    return { items, totalEstimado: null, nextCursor: nextOff, hasMore: nextOff !== null, bloqueUnico: false };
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
    return {
      items: [{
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
      }],
      totalEstimado: 1,
      nextCursor: null,
      hasMore: false,
      bloqueUnico: true
    };
  }

  async function consultarEurostat(p, cursor) {
    if (p.indicadorClave && INDICADORES_CLAVE[p.indicadorClave]) {
      const ind = INDICADORES_CLAVE[p.indicadorClave];
      return consultarEurostatSerie(ind.eurostat, ind.eurostatNombre, ind.eurostatUnidad);
    }
    const offset = cursor ? Number(cursor) : 0;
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
    const allMatches = [];
    for (const item of memCache.eurostatCatalog) {
      const lbl = String(item.label || "");
      const code = (item.extension && item.extension.id) || "";
      const hay = normalizarTexto(lbl + " " + code);
      if (hay.includes(qEn) || hay.includes(qEs)) {
        allMatches.push({ lbl, code });
      }
    }
    const slice = allMatches.slice(offset, offset + p.limite);
    const items = slice.map((m, idx) => ({
      id: "est-" + m.code,
      dominio: "estadistica",
      fuentes: ["eurostat"],
      tipoRegistro: "Tabla estadística",
      organismo: "Eurostat",
      codigoTabla: m.code,
      titulo: m.lbl || m.code,
      periodo: "Catálogo Eurostat vigente",
      anio: null,
      ultimoDato: "",
      accesoAbierto: true,
      accesoAbiertoTexto: "Datos abiertos (Eurostat)",
      autores: ["Eurostat"],
      publicacion: "Eurostat SDMX",
      resumen: "Conjunto de datos europeo oficial. Abre el visor interactivo para filtrar España, comunidades autónomas o UE-27.",
      url: "https://ec.europa.eu/eurostat/databrowser/view/" + encodeURIComponent(m.code) + "/default/table?lang=en",
      doi: "",
      doiOId: m.code,
      ordenOriginal: offset + idx
    }));
    const nextOff = offset + slice.length;
    return {
      items,
      totalEstimado: allMatches.length,
      nextCursor: nextOff < allMatches.length ? nextOff : null,
      hasMore: nextOff < allMatches.length,
      bloqueUnico: false
    };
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
    return {
      items: [{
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
      }],
      totalEstimado: 1,
      nextCursor: null,
      hasMore: false,
      bloqueUnico: true
    };
  }

  async function consultarBancoMundial(p, cursor) {
    if (p.indicadorClave && INDICADORES_CLAVE[p.indicadorClave]) {
      const ind = INDICADORES_CLAVE[p.indicadorClave];
      return consultarBancoMundialSerie(ind.wb, ind.wbNombre, ind.wbUnidad, p.anioDesde, p.anioHasta);
    }
    const offset = cursor ? Number(cursor) : 0;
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
    const matches = memCache.wbCatalog.filter((it) => normalizarTexto((it.name || "") + " " + (it.id || "")).includes(q));
    const slice = matches.slice(offset, offset + p.limite);
    const items = slice.map((it, idx) => ({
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
      ordenOriginal: offset + idx + 0.25
    }));
    const nextOff = offset + slice.length;
    return {
      items,
      totalEstimado: matches.length,
      nextCursor: nextOff < matches.length ? nextOff : null,
      hasMore: nextOff < matches.length,
      bloqueUnico: false
    };
  }

  async function consultarIne(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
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
    const cacheKeyOps = qNorm + "|" + q;

    let allTablas = memCache.ineTablasPorQuery.get(cacheKeyOps);
    if (!allTablas) {
      const opsMatch = (Array.isArray(memCache.ineOps) ? memCache.ineOps : [])
        .filter((op) => {
          const hay = normalizarTexto((op.Nombre || "") + " " + (op.Descripcion || ""));
          return hay.includes(q) || hay.includes(qNorm);
        })
        .slice(0, 4);
      if (!opsMatch.length) {
        return { items: [], totalEstimado: 0, nextCursor: null, hasMore: false, bloqueUnico: false };
      }
      const resultadosOps = await Promise.all(
        opsMatch.map((op) =>
          fetchConTimeout("https://servicios.ine.es/wstempus/js/ES/TABLAS_OPERACION/" + op.Id, TIMEOUT_MS)
            .then((r) => (r.ok ? r.json() : []))
            .then((tablas) => ({ op, tablas: Array.isArray(tablas) ? tablas : [] }))
            .catch(() => ({ op, tablas: [] }))
        )
      );
      allTablas = [];
      resultadosOps.forEach(({ op, tablas }) => {
        tablas.forEach((t) => allTablas.push({ op, t }));
      });
      memCache.ineTablasPorQuery.set(cacheKeyOps, allTablas);
    }

    const slice = allTablas.slice(offset, offset + p.limite);
    const items = slice.map(({ op, t }, idx) => ({
      id: "ine-" + t.Id,
      dominio: "estadistica",
      fuentes: ["ine"],
      tipoRegistro: "Tabla estadística oficial",
      organismo: "INE",
      codigoTabla: "Tabla " + t.Id + (op.Cod_IOE ? " · IOE " + op.Cod_IOE : ""),
      titulo: t.Nombre || op.Nombre,
      periodo: t.Anyo_Inicio ? t.Anyo_Inicio + "–actual" : "Consultar periodicidad",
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
      ordenOriginal: offset + idx + 0.4
    }));
    const nextOff = offset + slice.length;
    return {
      items,
      totalEstimado: allTablas.length,
      nextCursor: nextOff < allTablas.length ? nextOff : null,
      hasMore: nextOff < allTablas.length,
      bloqueUnico: false
    };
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

  async function consultarDatosGob(p, cursor) {
    const page = cursor ? Number(cursor) : 0;
    const url = "https://datos.gob.es/apidata/catalog/dataset/title/" + encodeURIComponent(p.termino) + ".json?_pageSize=" + p.limite + "&_page=" + page;
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("datos.gob.es HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const resObj = data && data.result ? data.result : {};
    const rawItems = Array.isArray(resObj.items) ? resObj.items : [];
    const baseOrd = page * p.limite;
    const items = rawItems.map((it, idx) => {
      const titulo = extraerTextoLang(it.title) || "Conjunto de datos sin título";
      const desc = recortarTexto(limpiarHtml(extraerTextoLang(it.description)), 240);
      const fechaMod = it.modified ? String(it.modified).slice(0, 10) : (it.issued ? String(it.issued).slice(0, 10) : "");
      const pubRaw = typeof it.publisher === "string" ? it.publisher.split("/").pop() : "Administración pública";
      const urlFinal = it._about || "https://datos.gob.es/";
      const cod = String(it.identifier || urlFinal.split("/").pop() || "").slice(0, 48);
      return {
        id: "dg-" + page + "-" + idx + "-" + urlFinal,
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
        ordenOriginal: baseOrd + idx + 0.65
      };
    });
    const hasMore = Boolean(resObj.next) && rawItems.length > 0;
    return { items, totalEstimado: null, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑA 4: ENTIDADES Y ARCHIVOS ====================

  async function consultarWikidata(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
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
    if (offset > 0) qs.set("continue", String(offset));
    const resp = await fetchConTimeout("https://www.wikidata.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Wikidata HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const lista = Array.isArray(data.search) ? data.search : [];
    const items = lista.map((ent, idx) => ({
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
      ordenOriginal: offset + idx
    }));
    const nextCont = typeof data["search-continue"] === "number" ? data["search-continue"] : null;
    return { items, totalEstimado: null, nextCursor: nextCont, hasMore: nextCont !== null && lista.length > 0, bloqueUnico: false };
  }

  async function consultarWikipedia(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    const qs = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: p.termino,
      srlimit: String(p.limite),
      utf8: "1",
      format: "json",
      origin: "*"
    });
    if (offset > 0) qs.set("sroffset", String(offset));
    const resp = await fetchConTimeout("https://es.wikipedia.org/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Wikipedia HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const queryObj = data && data.query ? data.query : {};
    const lista = Array.isArray(queryObj.search) ? queryObj.search : [];
    const total = queryObj.searchinfo && typeof queryObj.searchinfo.totalhits === "number" ? queryObj.searchinfo.totalhits : null;
    const items = lista.map((art, idx) => {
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
        ordenOriginal: offset + idx + 0.3
      };
    });
    const nextOff = data.continue && typeof data.continue.sroffset === "number" ? data.continue.sroffset : null;
    return { items, totalEstimado: total, nextCursor: nextOff, hasMore: nextOff !== null && lista.length > 0, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑA 5: REA Y TRANSVERSALIDAD ====================

  const TRANSVERSAL_KW = {
    "Sostenibilidad, clima y ODS": "sostenibilidad clima ODS",
    "Igualdad de género y coeducación": "igualdad género coeducación",
    "Derechos humanos, paz y convivencia": "derechos humanos paz convivencia",
    "Memoria democrática y ciudadanía": "memoria democrática ciudadanía",
    "Alfabetización mediática y pensamiento crítico": "alfabetización mediática pensamiento crítico",
    "Migraciones e interculturalidad": "migraciones interculturalidad",
    "Patrimonio cultural y territorio": "patrimonio cultural territorio"
  };

  const TIPO_MATERIAL_KW = {
    "Situación de aprendizaje": "situación de aprendizaje",
    "Secuencia / eXeLearning": "secuencia didáctica eXeLearning",
    "Unidad o guía didáctica": "unidad didáctica guía",
    "Actividad interactiva": "actividad interactiva",
    "Fuente comentada / dosier": "fuente primaria dosier"
  };

  function construirConsultaRea(s) {
    const partesBool = [];
    const partesSimple = [];
    const libre = (s.termino || "").trim();
    if (libre) {
      partesBool.push('"' + libre + '"');
      partesSimple.push(libre);
    }
    if (s.disciplina && s.disciplina !== "Transversal / interdisciplinar") {
      const discLimpia = s.disciplina.replace(/\s*\(ESO\)/i, "").trim();
      partesBool.push('"' + s.disciplina + '"');
      partesSimple.push(discLimpia);
    }
    if (s.transversal && s.transversal !== "Ninguno en concreto") {
      partesBool.push('"' + s.transversal + '"');
      partesSimple.push(TRANSVERSAL_KW[s.transversal] || s.transversal);
    }
    if (s.etapa && s.etapa !== "Todas las etapas") {
      partesBool.push('"' + s.etapa + '"');
      partesSimple.push(/ESO/i.test(s.etapa) ? "educación secundaria" : "bachillerato");
    }
    if (s.tipoMaterial && s.tipoMaterial !== "Todos") {
      if (s.tipoMaterial === "Unidad o guía didáctica") {
        partesBool.push('("unidad didáctica" OR "guía didáctica")');
      } else {
        partesBool.push('"' + s.tipoMaterial + '"');
      }
      partesSimple.push(TIPO_MATERIAL_KW[s.tipoMaterial] || s.tipoMaterial);
    }
    const booleana = partesBool.join(" AND ") || "Geografía e Historia recursos educativos abiertos";
    const simple = partesSimple.join(" ").replace(/\s+/g, " ").trim() || "didáctica geografía historia";
    return { booleana, simple };
  }

  function obtenerMetaPedagogica(p) {
    return {
      disciplinaAmbito: p.disciplina || "Geografía e Historia (ESO)",
      etapa: p.etapa || "Todas las etapas",
      temaTransversal: p.transversal || "Ninguno en concreto",
      tipoMaterial: p.tipoMaterial || "Todos"
    };
  }

  async function consultarOpenAlexRea(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const ped = obtenerMetaPedagogica(p);
    const filtros = [];
    if (p.priorizarLicencia) filtros.push("is_oa:true");
    filtros.push(p.idiomaRea === "es_en" ? "language:es|en" : "language:es");

    const termApi = p.querySimple + " didáctica educación";
    const select = "id,doi,display_name,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index,type";
    const qs = new URLSearchParams({ search: termApi, "per-page": String(p.limite), page: String(page), select, filter: filtros.join(",") });

    let resp = await fetchConTimeout("https://api.openalex.org/works?" + qs.toString(), TIMEOUT_MS);
    if (resp.status === 429) {
      const baseFb = p.disciplina && p.disciplina !== "Transversal / interdisciplinar"
        ? p.disciplina.replace(/\s*\(ESO\)/i, "")
        : "educación";
      const qsFb = new URLSearchParams({
        filter: ["title.search:" + baseFb].concat(filtros).join(","),
        "per-page": String(p.limite),
        page: String(page),
        select
      });
      resp = await fetchConTimeout("https://api.openalex.org/works?" + qsFb.toString(), TIMEOUT_MS);
    }
    if (!resp.ok) {
      const e = new Error("OpenAlex HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results : [];
    const total = data.meta && typeof data.meta.count === "number" ? data.meta.count : null;
    const baseOrd = (page - 1) * p.limite;
    const items = results.map((w, idx) => {
      const doi = normalizarDoi(w.doi);
      const autores = (Array.isArray(w.authorships) ? w.authorships : [])
        .map((a) => (a && a.author && a.author.display_name ? a.author.display_name.trim() : ""))
        .filter(Boolean);
      const loc = w.primary_location || {};
      const src = loc.source || {};
      const oa = w.open_access || {};
      const esOA = Boolean(oa.is_oa);
      const lic = loc.license || (esOA ? "Acceso abierto (" + (oa.oa_status || "OA") + ")" : "Consultar licencia");
      return {
        id: "oa-rea-" + (w.id ? w.id.split("/").pop() : baseOrd + idx),
        dominio: "rea",
        fuentes: ["openalex_rea"],
        tipoRegistro: "Bibliografía y acceso abierto",
        titulo: (w.display_name || w.title || "Sin título").trim(),
        autores,
        autoriaOInstitucion: autores.length ? autores.slice(0, 3).join("; ") : (src.display_name || "OpenAlex"),
        anio: w.publication_year ? Number(w.publication_year) : null,
        publicacion: src.display_name || "",
        disciplinaAmbito: ped.disciplinaAmbito,
        etapa: ped.etapa,
        temaTransversal: ped.temaTransversal,
        tipoMaterial: ped.tipoMaterial !== "Todos" ? ped.tipoMaterial : (w.type || "Publicación abierta"),
        licencia: lic,
        accesoAbierto: esOA,
        accesoAbiertoTexto: lic,
        doi,
        doiOId: doi || (w.id ? w.id.split("/").pop() : ""),
        resumen: recortarTexto(reconstruirResumenOpenAlex(w.abstract_inverted_index), 300),
        url: oa.oa_url || loc.landing_page_url || (doi ? "https://doi.org/" + doi : w.id || ""),
        ordenOriginal: baseOrd + idx
      };
    });
    const hasMore = results.length > 0 && (total === null ? results.length === p.limite : page * p.limite < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarZenodoRea(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const size = Math.min(p.limite, 25);
    const ped = obtenerMetaPedagogica(p);
    const qBase = p.querySimple;

    async function fetchZen(typeParam) {
      const qs = new URLSearchParams({ q: qBase, size: String(size), page: String(page) });
      if (p.priorizarLicencia) qs.set("access_right", "open");
      if (typeParam) qs.set("type", typeParam);
      const resp = await fetchConTimeout("https://zenodo.org/api/records?" + qs.toString(), TIMEOUT_MS);
      if (!resp.ok) {
        const e = new Error("Zenodo HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      return resp.json();
    }

    let tipoPreferido = "";
    if (ped.tipoMaterial === "Situación de aprendizaje" || ped.tipoMaterial === "Secuencia / eXeLearning") tipoPreferido = "lesson";
    else if (ped.tipoMaterial === "Actividad interactiva") tipoPreferido = "presentation";

    let data = await fetchZen(tipoPreferido);
    let hitsObj = data && data.hits ? data.hits : {};
    let hits = Array.isArray(hitsObj.hits) ? hitsObj.hits : [];
    if (tipoPreferido && hits.length === 0 && page === 1) {
      data = await fetchZen("");
      hitsObj = data && data.hits ? data.hits : {};
      hits = Array.isArray(hitsObj.hits) ? hitsObj.hits : [];
    }

    const total = typeof hitsObj.total === "number" ? hitsObj.total : (hitsObj.total && typeof hitsObj.total.value === "number" ? hitsObj.total.value : null);
    const baseOrd = (page - 1) * size;
    const items = hits.map((h, idx) => {
      const m = h.metadata || {};
      const autores = (Array.isArray(m.creators) ? m.creators : []).map((c) => (c.name || "").trim()).filter(Boolean);
      const licId = (m.license && m.license.id) ? String(m.license.id).toUpperCase() : (m.access_right === "open" ? "Acceso abierto" : "Consultar");
      const rType = (m.resource_type && m.resource_type.title) || "Recurso educativo";
      return {
        id: "zen-rea-" + (h.id || baseOrd + idx),
        dominio: "rea",
        fuentes: ["zenodo_rea"],
        tipoRegistro: "Repositorio abierto",
        titulo: limpiarHtml(m.title || "Sin título"),
        autores,
        autoriaOInstitucion: autores.length ? autores.slice(0, 3).join("; ") : "Zenodo",
        anio: m.publication_date ? Number(String(m.publication_date).slice(0, 4)) : null,
        publicacion: (m.journal && m.journal.title) || "Zenodo",
        disciplinaAmbito: ped.disciplinaAmbito,
        etapa: ped.etapa,
        temaTransversal: ped.temaTransversal,
        tipoMaterial: ped.tipoMaterial !== "Todos" ? ped.tipoMaterial : rType,
        licencia: licId,
        accesoAbierto: m.access_right === "open",
        accesoAbiertoTexto: licId,
        doi: normalizarDoi(h.doi || m.doi || ""),
        doiOId: normalizarDoi(h.doi || m.doi || "") || String(h.id || ""),
        resumen: recortarTexto(limpiarHtml(m.description || ""), 300),
        url: (h.links && h.links.self_html) || ("https://zenodo.org/records/" + h.id),
        ordenOriginal: baseOrd + idx + 0.25
      };
    });
    const hasMore = hits.length > 0 && (total === null ? hits.length === size : page * size < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarMediaWikiRea(p, cursor, host, fuenteId, prefijoId, nombreInst) {
    const offset = cursor ? Number(cursor) : 0;
    const ped = obtenerMetaPedagogica(p);
    const termCorto = (p.termino && p.termino.trim())
      ? p.termino.trim()
      : (p.transversal !== "Ninguno en concreto"
        ? (TRANSVERSAL_KW[p.transversal] || p.transversal)
        : (p.disciplina || "Historia").replace(/\s*\(ESO\)/i, ""));
    const qs = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: termCorto,
      srlimit: String(p.limite),
      utf8: "1",
      format: "json",
      origin: "*"
    });
    if (offset > 0) qs.set("sroffset", String(offset));
    const resp = await fetchConTimeout("https://" + host + "/w/api.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error(nombreInst + " HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const queryObj = data && data.query ? data.query : {};
    const lista = Array.isArray(queryObj.search) ? queryObj.search : [];
    const total = queryObj.searchinfo && typeof queryObj.searchinfo.totalhits === "number" ? queryObj.searchinfo.totalhits : null;
    const items = lista.map((art, idx) => {
      const titulo = (art.title || "Sin título").trim();
      return {
        id: prefijoId + "-" + art.pageid,
        dominio: "rea",
        fuentes: [fuenteId],
        tipoRegistro: "Recurso colaborativo abierto",
        titulo,
        autores: [nombreInst],
        autoriaOInstitucion: nombreInst,
        anio: art.timestamp ? Number(String(art.timestamp).slice(0, 4)) : null,
        publicacion: nombreInst,
        disciplinaAmbito: ped.disciplinaAmbito,
        etapa: ped.etapa,
        temaTransversal: ped.temaTransversal,
        tipoMaterial: ped.tipoMaterial !== "Todos" ? ped.tipoMaterial : "Página formativa / guía",
        licencia: "CC BY-SA 4.0",
        accesoAbierto: true,
        accesoAbiertoTexto: "CC BY-SA 4.0",
        doi: "",
        doiOId: "pageid:" + art.pageid,
        resumen: recortarTexto(limpiarHtml(art.snippet || ""), 300),
        url: "https://" + host + "/wiki/" + encodeURIComponent(titulo.replace(/ /g, "_")),
        ordenOriginal: offset + idx + 0.5
      };
    });
    const nextOff = data.continue && typeof data.continue.sroffset === "number" ? data.continue.sroffset : null;
    return { items, totalEstimado: total, nextCursor: nextOff, hasMore: nextOff !== null && lista.length > 0, bloqueUnico: false };
  }

  async function consultarWikibooksRea(p, cursor) {
    return consultarMediaWikiRea(p, cursor, "es.wikibooks.org", "wikibooks_rea", "wbk", "Wikilibros en español");
  }

  async function consultarWikiversityRea(p, cursor) {
    return consultarMediaWikiRea(p, cursor, "es.wikiversity.org", "wikiversity_rea", "wvr", "Wikiversidad en español");
  }

  async function consultarCommonsRea(p, cursor) {
    const ped = obtenerMetaPedagogica(p);
    const termGraf = (p.termino && p.termino.trim())
      ? p.termino.trim()
      : (p.transversal !== "Ninguno en concreto"
        ? (TRANSVERSAL_KW[p.transversal] || p.transversal)
        : (p.disciplina || "Historia").replace(/\s*\(ESO\)/i, ""));
    const res = await consultarCommons({ termino: termGraf, limite: p.limite }, cursor);
    res.items = res.items.map((it) => Object.assign({}, it, {
      id: "cmr-" + it.id,
      dominio: "rea",
      fuentes: ["commons_rea"],
      tipoRegistro: "Recurso colaborativo abierto",
      autoriaOInstitucion: (it.autores && it.autores[0]) || "Wikimedia Commons",
      disciplinaAmbito: ped.disciplinaAmbito,
      etapa: ped.etapa,
      temaTransversal: ped.temaTransversal,
      tipoMaterial: "Material gráfico libre"
    }));
    return res;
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
    wikipedia: consultarWikipedia,
    openalex_rea: consultarOpenAlexRea,
    zenodo_rea: consultarZenodoRea,
    wikibooks_rea: consultarWikibooksRea,
    wikiversity_rea: consultarWikiversityRea,
    commons_rea: consultarCommonsRea
  };

  // ==================== DEDUPLICACIÓN ACUMULATIVA ====================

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

  function agregarSinDuplicados(existentes, nuevos, tabId) {
    const porId = new Map();
    const porDoi = new Map();
    existentes.forEach((ex) => {
      porId.set(ex.id, ex);
      const d = normalizarDoi(ex.doi);
      if (d) porDoi.set(d, ex);
    });

    let agregados = 0;
    nuevos.forEach((item) => {
      item.citaApa = generarCitaApa(item);
      if (porId.has(item.id)) {
        fusionarRegistros(porId.get(item.id), item);
        return;
      }
      const doiNorm = normalizarDoi(item.doi);
      if (tabId === "bibliografia" || tabId === "rea") {
        if (doiNorm && porDoi.has(doiNorm)) {
          fusionarRegistros(porDoi.get(doiNorm), item);
          return;
        }
        const titNorm = normalizarTitulo(item.titulo);
        const match = existentes.find((ex) => {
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
      }
      existentes.push(item);
      porId.set(item.id, item);
      if (doiNorm) porDoi.set(doiNorm, item);
      agregados += 1;
    });
    return agregados;
  }

  // ==================== RENDERIZADO ====================

  function actualizarAvisoTopeMuseo() {
    const s = st();
    const mostrar = estado.tabActiva === "arte" && s.activas.has("met") && Number(elLimite.value) > MAX_TANDA_MUSEO_DOS_PASOS;
    if (mostrar) {
      elAvisoTopeMuseo.textContent =
        "En fuentes museográficas de consulta en dos pasos (Met Museum) se aplica automáticamente un tope prudente de " +
        MAX_TANDA_MUSEO_DOS_PASOS +
        " obras por tanda (máximo " +
        CONCURRENCIA_DETALLE_MUSEO +
        " peticiones de detalle en paralelo) para evitar bloqueos y saturación.";
      elAvisoTopeMuseo.hidden = false;
    } else {
      elAvisoTopeMuseo.hidden = true;
    }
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

  function renderizarRejillaPortales(contenedor, lista, terminoSimple) {
    contenedor.innerHTML = "";
    const preparada = elReaConsultaConstruida.value.trim() || terminoSimple;
    lista.forEach((portal) => {
      const card = crearEl("article", "tarjeta-oficial");
      const top = crearEl("div", "tarjeta-oficial-top");
      top.appendChild(
        crearEl(
          "span",
          "oficial-modo " + (portal.directo ? "oficial-modo-directo" : "oficial-modo-manual"),
          portal.directo ? "Enlace directo con consulta" : "Pegar consulta en buscador oficial"
        )
      );
      top.appendChild(crearEl("h4", "oficial-nombre", portal.nombre));
      top.appendChild(crearEl("p", "oficial-nota", portal.descripcion));
      card.appendChild(top);

      const acciones = crearEl("div", "oficial-acciones");
      const a = crearEl("a", "btn-primario", portal.directo && terminoSimple ? "Buscar en portal" : "Abrir portal oficial");
      a.href = portal.directo && terminoSimple ? portal.urlBusqueda(terminoSimple) : portal.urlBase;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      acciones.appendChild(a);

      const bCopy = crearEl("button", "btn-secundario", "Copiar consulta");
      bCopy.type = "button";
      bCopy.disabled = !preparada;
      bCopy.addEventListener("click", () => copiarAlPortapapeles(preparada, "Consulta copiada para " + portal.nombre + "."));
      acciones.appendChild(bCopy);

      card.appendChild(acciones);
      contenedor.appendChild(card);
    });
  }

  function sincronizarConsultaRea(forzarRegeneracion) {
    const s = estado.porPestana.rea;
    const { booleana, simple } = construirConsultaRea(s);
    if (forzarRegeneracion || !s.consultaEditadaManual) {
      s.consultaEditadaManual = false;
      s.consultaManualTexto = booleana;
      elReaConsultaConstruida.value = booleana;
    }
    elTextoConsultaRea.textContent = elReaConsultaConstruida.value.trim() || booleana;
    renderizarRejillaPortales(elRejillaReaRepos, REA_PORTALES_REPOSITORIOS, simple);
    renderizarRejillaPortales(elRejillaReaTrans, REA_PORTALES_TRANSVERSALES, simple);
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
        actualizarAvisoTopeMuseo();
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
      const pag = s.paginacion[k];
      const li = crearEl("li", "estado-item");
      li.appendChild(crearEl("span", "estado-nombre", FUENTES_INFO[k] ? FUENTES_INFO[k].nombre : k));
      let clase = "estado-sin";
      if (info.estado === "correcta") clase = "estado-ok";
      else if (info.estado === "tiempo agotado") clase = "estado-aviso";
      else if (info.estado === "bloqueada por CORS o límite de uso") clase = "estado-error";
      else if (info.estado === "consultando…" || info.estado === "cargando más…") clase = "estado-cargando";
      let texto = info.estado;
      if (info.estado === "correcta") {
        texto = "correcta (" + info.cantidad;
        if (pag && pag.totalEstimado && pag.totalEstimado > info.cantidad) {
          texto += " de ~" + formatearEntero(pag.totalEstimado);
        }
        if (info.desdeCache) texto += ", caché";
        texto += ")";
      }
      li.appendChild(crearEl("span", "estado-badge " + clase, texto));
      elListaEstados.appendChild(li);
    });
  }

  // ==================== EXPORTACIÓN (SELECCIONADOS O TODOS LOS CARGADOS) ====================

  function obtenerItemsParaExportar() {
    const s = st();
    if (s.alcanceExportacion === "seleccionados" && s.seleccionados.size > 0) {
      return s.resultados.filter((it) => s.seleccionados.has(it.id));
    }
    return s.resultados.slice();
  }

  function generarCsvTexto(items, tab) {
    const filas = [];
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
    } else if (tab === "rea") {
      filas.push(["id", "fuente", "titulo", "autoria_o_institucion", "anio", "disciplina_o_ambito", "etapa", "tema_transversal", "tipo_material", "licencia", "resumen", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.fuentes.map((f) => FUENTES_INFO[f].nombre).join(" | "),
          it.titulo,
          it.autoriaOInstitucion || (it.autores || []).join("; "),
          it.anio || "",
          it.disciplinaAmbito || "",
          it.etapa || "",
          it.temaTransversal || "",
          it.tipoMaterial || "",
          it.licencia || "",
          it.resumen || "",
          it.url || ""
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
    return "\uFEFF" + filas.join("\r\n") + "\r\n";
  }

  function generarMarkdownTexto(items, tab, termino) {
    const fecha = new Date().toISOString().slice(0, 10);
    const L = [];
    if (tab === "rea") {
      const sRea = estado.porPestana.rea;
      L.push("# Dosier REA y transversalidad: " + (termino || sRea.disciplina));
      L.push("");
      L.push("1. Encuadre pedagógico");
      L.push("");
      L.push("1.1. Disciplina o ámbito: " + sRea.disciplina + ".");
      L.push("1.2. Etapa educativa: " + sRea.etapa + ".");
      L.push("1.3. Tema transversal: " + sRea.transversal + ".");
      L.push("1.4. Tipo de material: " + sRea.tipoMaterial + ".");
      L.push("1.5. Fecha de exportación: " + fecha + ".");
      L.push("1.6. Recursos incluidos: " + items.length + ".");
      L.push("");
      L.push("2. Recursos abiertos seleccionados");
      L.push("");
      items.forEach((it, idx) => {
        L.push("2." + (idx + 1) + ". " + it.titulo);
        L.push("");
        L.push("Fuente: " + it.fuentes.map((f) => FUENTES_INFO[f].nombre).join(" y ") + " (" + it.tipoRegistro.toLowerCase() + ").");
        if (it.autoriaOInstitucion) L.push("Autoría o institución: " + it.autoriaOInstitucion + ".");
        if (it.anio) L.push("Año: " + it.anio + ".");
        if (it.tipoMaterial) L.push("Tipo de material: " + it.tipoMaterial + ".");
        if (it.licencia) L.push("Licencia: " + it.licencia + ".");
        if (it.url) L.push("Enlace oficial: " + it.url);
        if (it.resumen) L.push("Resumen: " + it.resumen);
        L.push("Borrador APA 7.ª edición (revisar manualmente): " + it.citaApa);
        L.push("");
      });
      L.push("3. Referencias orientativas (borrador APA 7.ª edición)");
      L.push("");
      items.forEach((it, idx) => L.push(String(idx + 1) + ". " + it.citaApa));
      L.push("");
      return L.join("\n");
    }
    L.push("# Dosier de " + TABS_CONFIG[tab].nombre.toLowerCase() + ": " + (termino || "consulta"));
    L.push("");
    L.push("1. Datos de la consulta");
    L.push("");
    L.push("1.1. Ámbito: " + TABS_CONFIG[tab].nombre + ".");
    L.push("1.2. Término consultado: " + (termino || "") + ".");
    L.push("1.3. Fecha de exportación: " + fecha + ".");
    L.push("1.4. Registros incluidos: " + items.length + ".");
    L.push("");
    L.push("2. Fichas incluidas");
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
    return L.join("\n");
  }

  function actualizarBarraExportacion() {
    const s = st();
    const total = s.resultados.length;
    elBarraExportacion.hidden = total === 0;
    document.body.classList.toggle("con-barra-exportacion", total > 0);
    if (total === 0) return;

    const optSel = elAlcanceExportacion.querySelector('option[value="seleccionados"]');
    if (optSel) {
      optSel.disabled = s.seleccionados.size === 0;
      optSel.textContent = "Exportar seleccionados (" + s.seleccionados.size + ")";
    }
    const optTodos = elAlcanceExportacion.querySelector('option[value="todos"]');
    if (optTodos) {
      optTodos.textContent = "Exportar todos los cargados (" + total + ")";
    }

    if (s.seleccionados.size === 0 && s.alcanceExportacion === "seleccionados") {
      s.alcanceExportacion = "todos";
    }
    elAlcanceExportacion.value = s.alcanceExportacion;

    const itemsExp = obtenerItemsParaExportar();
    const nExp = itemsExp.length;
    elResumenSel.textContent =
      s.alcanceExportacion === "seleccionados"
        ? (nExp === 1 ? "1 registro seleccionado para exportar" : nExp + " registros seleccionados para exportar")
        : (nExp === 1 ? "1 registro cargado para exportar" : nExp + " registros cargados para exportar");

    // Estimación ligera en UTF-8
    const bytesCsv = Math.round(generarCsvTexto(itemsExp, estado.tabActiva).length * 1.04);
    const bytesMd = Math.round(generarMarkdownTexto(itemsExp, estado.tabActiva, s.termino).length * 1.04);
    elPesoExportacion.textContent =
      "Peso aproximado: ~" + formatearPesoBytes(bytesCsv) + " en CSV · ~" + formatearPesoBytes(bytesMd) + " en Markdown.";

    if (estado.tabActiva === "arte") {
      elNotaExportacion.textContent = "El CSV incluye obra, museo y licencia; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else if (estado.tabActiva === "estadistica") {
      elNotaExportacion.textContent = "El CSV incluye organismo, código de tabla y periodo; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else if (estado.tabActiva === "rea") {
      elNotaExportacion.textContent = "El CSV incluye disciplina, etapa, eje transversal, tipo y licencia; sube el .md a Google Docs o Gemini Notebook para diseñar situaciones de aprendizaje.";
    } else {
      elNotaExportacion.textContent = "Importa el archivo .csv en Google Sheets mediante Archivo > Importar, o sube el archivo .md como fuente directa en Gemini Notebook y Google Docs.";
    }
  }

  function renderizarResultados() {
    const s = st();
    if (!s.haBuscado) {
      elSeccionResultados.hidden = true;
      elZonaPaginacion.hidden = true;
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
    const totalAcum = s.resultados.length;

    // Pintado progresivo cuando se superan 40 tarjetas visibles
    const usarPaginacionPintado = filtrados.length > UMBRAL_PINTADO;
    const cantidadPintar = usarPaginacionPintado ? Math.min(s.limitePintado, filtrados.length) : filtrados.length;
    const aPintar = filtrados.slice(0, cantidadPintar);

    elContador.textContent =
      "Mostrando " + cantidadPintar + " de " + totalAcum + (totalAcum === 1 ? " registro acumulado" : " registros acumulados");

    if (!filtrados.length) {
      elEstadoVacio.hidden = false;
      elTextoVacio.textContent = totalAcum === 0
        ? "No se obtuvieron registros para esta consulta. Revisa el estado de cada fuente arriba."
        : "Ningún registro coincide con los filtros rápidos seleccionados.";
      elZonaPaginacion.hidden = true;
      return;
    }

    elEstadoVacio.hidden = true;
    aPintar.forEach((it) => {
      const sel = s.seleccionados.has(it.id);
      const tieneMiniatura = (it.dominio === "arte" || it.dominio === "rea") && Boolean(it.miniatura);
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
        if (chk.checked) {
          s.seleccionados.add(it.id);
          s.alcanceExportacion = "seleccionados";
        } else {
          s.seleccionados.delete(it.id);
          if (s.seleccionados.size === 0) s.alcanceExportacion = "todos";
        }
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
      if (it.tipoRegistro === "Base de datos estructurada" || it.tipoRegistro === "Obra de consulta general" || it.tipoRegistro === "Recurso colaborativo abierto") {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-referencia", it.tipoRegistro));
      } else if (it.tipoRegistro) {
        tags.appendChild(crearEl("span", "etiqueta", it.tipoRegistro));
      }
      if ((it.dominio === "arte" || it.dominio === "rea") && it.licencia) {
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
      } else if (it.dominio === "rea") {
        if (it.autoriaOInstitucion) meta.push(it.autoriaOInstitucion);
        if (it.anio) meta.push(String(it.anio));
        if (it.etapa && it.etapa !== "Todas las etapas") meta.push(it.etapa);
        if (it.tipoMaterial && it.tipoMaterial !== "Todos") meta.push(it.tipoMaterial);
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

    // Actualizar zona de paginación (pintado por bloques y "Cargar más resultados")
    const faltanPorPintar = filtrados.length - cantidadPintar;
    const fuentesConMas = Object.keys(s.paginacion).filter((fid) => s.paginacion[fid] && s.paginacion[fid].hasMore);
    const hayMasEnApi = fuentesConMas.length > 0;
    const hayMasEnPantalla = usarPaginacionPintado && faltanPorPintar > 0;

    elBtnMostrarMas.hidden = !hayMasEnPantalla;
    if (hayMasEnPantalla) {
      elBtnMostrarMas.textContent =
        faltanPorPintar > BLOQUE_PINTADO
          ? "Mostrar " + BLOQUE_PINTADO + " más (" + faltanPorPintar + " ocultas)"
          : "Mostrar " + faltanPorPintar + " más";
    }

    elBtnCargarMas.hidden = !hayMasEnApi;
    elBtnCargarMas.disabled = estado.cargandoMas;
    elBtnCargarMas.textContent = estado.cargandoMas ? "Cargando siguiente tanda…" : "Cargar más resultados";

    if (hayMasEnPantalla || hayMasEnApi) {
      elZonaPaginacion.hidden = false;
      const nombresMas = fuentesConMas.map((f) => (FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f)).join(", ");
      const partes = [];
      if (hayMasEnPantalla) {
        partes.push("Pintadas " + cantidadPintar + " de " + filtrados.length + " tarjetas filtradas.");
      }
      if (hayMasEnApi) {
        partes.push("Más páginas disponibles en: " + nombresMas + ".");
      }
      elInfoPaginacion.textContent = partes.join(" ");
    } else {
      elZonaPaginacion.hidden = true;
    }
  }

  function activarPestana(tabId) {
    if (!TABS_CONFIG[tabId]) return;
    estado.tabActiva = tabId;
    const cfg = TABS_CONFIG[tabId];
    const s = st();

    elTabs.forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.tab === tabId));
    });
    elTabPanel.setAttribute("aria-labelledby", "tab-" + tabId);

    elTermino.placeholder = cfg.placeholder;
    elTermino.value = s.termino;
    elLabelTermino.textContent = cfg.mostrarRea
      ? "Tema o palabra clave (opcional si eliges disciplina o tema transversal)"
      : "Tema o palabra clave";
    elAnioDesde.value = s.anioDesde;
    elAnioHasta.value = s.anioHasta;
    elIdioma.value = s.idioma;
    elLimite.value = String(LIMITES_VALIDOS.includes(s.limite) ? s.limite : 25);
    elTextoBtnBuscar.textContent = cfg.boton;

    elGrupoAnioDesde.hidden = !cfg.mostrarAnios;
    elGrupoAnioHasta.hidden = !cfg.mostrarAnios;
    elGrupoIdioma.hidden = !cfg.mostrarIdioma;
    elBandaIndicadores.hidden = !cfg.mostrarIndicadores;
    elControlesRea.hidden = !cfg.mostrarRea;
    elWrapSoloOA.hidden = !cfg.mostrarSoloOA;
    elPanelOficiales.hidden = !cfg.mostrarOficiales;
    elPanelReaAsistido.hidden = !cfg.mostrarRea;

    if (cfg.mostrarRea) {
      elReaDisciplina.value = s.disciplina;
      elReaEtapa.value = s.etapa;
      elReaTipo.value = s.tipoMaterial;
      elReaIdioma.value = s.idiomaRea;
      elReaTransversal.value = s.transversal;
      elReaPriorizarLicencia.checked = s.priorizarLicencia;
      elReaChips.forEach((b) => b.classList.toggle("activo", b.dataset.transversal === s.transversal));
      sincronizarConsultaRea(false);
    }

    elNotaTab.textContent = cfg.nota;
    elNotaTab.hidden = false;
    elValidacion.hidden = true;
    elSoloOA.checked = s.soloOA;
    elOrden.value = s.orden;

    elBtnsIndicador.forEach((b) => {
      b.classList.toggle("activo", b.dataset.indicador === s.indicadorActivo);
    });

    renderizarCasillasFuentes();
    actualizarAvisoTopeMuseo();
    renderizarFiltroFuentes();
    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
    if (cfg.mostrarOficiales) renderizarPortalesOficiales();
  }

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

  function exportarCsv() {
    const items = obtenerItemsParaExportar();
    if (!items.length) return;
    const fecha = new Date().toISOString().slice(0, 10);
    descargarArchivo(generarCsvTexto(items, estado.tabActiva), "busqueda-" + estado.tabActiva + "-" + fecha + ".csv", "text/csv;charset=utf-8");
    mostrarToast("Archivo CSV exportado (" + items.length + " registros).");
  }

  function exportarMarkdown() {
    const items = obtenerItemsParaExportar();
    if (!items.length) return;
    const fecha = new Date().toISOString().slice(0, 10);
    descargarArchivo(generarMarkdownTexto(items, estado.tabActiva, st().termino), "dosier-" + estado.tabActiva + "-" + fecha + ".md", "text/markdown;charset=utf-8");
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
    const items = obtenerItemsParaExportar();
    if (!items.length) return;
    const texto = items.map((it, idx) => String(idx + 1) + ". " + it.citaApa).join("\n");
    copiarAlPortapapeles(texto, items.length === 1 ? "1 cita APA copiada al portapapeles." : items.length + " citas APA copiadas al portapapeles.");
  }

  // ==================== BÚSQUEDA INICIAL Y CARGAR MÁS ====================

  async function consultarFuentesTanda(tab, s, fuentesLista, params, esCargaMas) {
    const promesas = fuentesLista.map((fid) => {
      const cursor = esCargaMas ? (s.paginacion[fid] ? s.paginacion[fid].nextCursor : null) : null;
      const ck = claveCache(tab, fid, params, cursor);
      const cached = leerCache(ck);
      if (cached) {
        return Promise.resolve({ fid, ok: true, payload: cached, desdeCache: true });
      }
      return EJECUTORES[fid](params, cursor).then(
        (payload) => {
          guardarCache(ck, payload);
          return { fid, ok: true, payload, desdeCache: false };
        },
        (err) => ({ fid, ok: false, error: clasificarError(err), desdeCache: false })
      );
    });

    const respuestas = await Promise.all(promesas);
    const nuevosCrudos = [];
    respuestas.forEach((r) => {
      const prevPag = s.paginacion[r.fid] || { nextCursor: null, hasMore: false, cargados: 0, totalEstimado: null, bloqueUnico: false };
      if (r.ok) {
        const pld = r.payload || { items: [], totalEstimado: null, nextCursor: null, hasMore: false, bloqueUnico: true };
        const nAcum = (esCargaMas ? prevPag.cargados : 0) + pld.items.length;
        s.paginacion[r.fid] = {
          nextCursor: pld.nextCursor,
          hasMore: Boolean(pld.hasMore),
          cargados: nAcum,
          totalEstimado: pld.totalEstimado !== null && pld.totalEstimado !== undefined ? pld.totalEstimado : prevPag.totalEstimado,
          bloqueUnico: Boolean(pld.bloqueUnico)
        };
        s.estadosFuentes[r.fid] = {
          estado: nAcum > 0 ? "correcta" : "sin resultados",
          cantidad: nAcum,
          desdeCache: r.desdeCache
        };
        nuevosCrudos.push(...pld.items);
      } else {
        s.paginacion[r.fid] = {
          nextCursor: prevPag.nextCursor,
          hasMore: false,
          cargados: prevPag.cargados,
          totalEstimado: prevPag.totalEstimado,
          bloqueUnico: prevPag.bloqueUnico
        };
        if (!esCargaMas || prevPag.cargados === 0) {
          s.estadosFuentes[r.fid] = { estado: r.error, cantidad: prevPag.cargados, desdeCache: false };
        }
      }
    });

    return agregarSinDuplicados(s.resultados, nuevosCrudos, tab);
  }

  async function ejecutarBusqueda(e, indicadorClaveOpcional) {
    if (e) e.preventDefault();
    if (estado.buscando || estado.cargandoMas) return;

    const tab = estado.tabActiva;
    const cfg = TABS_CONFIG[tab];
    const s = st();
    elValidacion.hidden = true;

    const indicadorClave = indicadorClaveOpcional || null;
    const termino = indicadorClave ? INDICADORES_CLAVE[indicadorClave].termino : elTermino.value.trim();
    const anioDesde = elAnioDesde.value.trim();
    const anioHasta = elAnioHasta.value.trim();
    const idioma = elIdioma.value;
    const limVal = Number(elLimite.value);
    const limite = LIMITES_VALIDOS.includes(limVal) ? limVal : 25;
    const activas = cfg.fuentes.map((f) => f.id).filter((id) => s.activas.has(id));

    if (!termino && !cfg.mostrarRea) {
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

    s.termino = indicadorClave ? INDICADORES_CLAVE[indicadorClave].etiqueta : termino;
    s.anioDesde = anioDesde;
    s.anioHasta = anioHasta;
    s.idioma = idioma;
    s.limite = limite;
    s.indicadorActivo = indicadorClave;
    s.haBuscado = true;
    s.seleccionados.clear();
    s.alcanceExportacion = "todos";
    s.resultados = [];
    s.limitePintado = BLOQUE_PINTADO;
    s.paginacion = {};
    s.estadosFuentes = {};
    activas.forEach((f) => {
      s.estadosFuentes[f] = { estado: "consultando…", cantidad: 0, desdeCache: false };
    });

    if (indicadorClave) elTermino.value = s.termino;
    elBtnsIndicador.forEach((b) => b.classList.toggle("activo", b.dataset.indicador === indicadorClave));

    const params = { termino, anioDesde, anioHasta, idioma, limite, indicadorClave };
    if (cfg.mostrarRea) {
      const built = construirConsultaRea(s);
      params.disciplina = s.disciplina;
      params.etapa = s.etapa;
      params.transversal = s.transversal;
      params.tipoMaterial = s.tipoMaterial;
      params.idiomaRea = s.idiomaRea;
      params.priorizarLicencia = s.priorizarLicencia;
      params.querySimple = s.consultaEditadaManual && elReaConsultaConstruida.value.trim()
        ? elReaConsultaConstruida.value.replace(/\b(AND|OR|NOT)\b/g, " ").replace(/["()]/g, " ").replace(/\s+/g, " ").trim()
        : built.simple;
      sincronizarConsultaRea(false);
    }
    s.ultimaConsultaParams = params;

    const miToken = ++estado.busquedaToken;
    estado.buscando = true;
    elBtnBuscar.disabled = true;
    elTextoBtnBuscar.textContent = "Buscando…";
    elSeccionResultados.hidden = false;
    elEstadoVacio.hidden = true;
    elListaResultados.innerHTML = "";
    elZonaPaginacion.hidden = true;
    actualizarAvisoTopeMuseo();
    renderizarEstados();
    actualizarBarraExportacion();
    if (cfg.mostrarOficiales) renderizarPortalesOficiales();

    await consultarFuentesTanda(tab, s, activas, params, false);

    if (miToken !== estado.busquedaToken) return;
    estado.buscando = false;
    elBtnBuscar.disabled = false;
    elTextoBtnBuscar.textContent = cfg.boton;

    if (estado.tabActiva === tab) {
      renderizarEstados();
      renderizarResultados();
      actualizarBarraExportacion();
    }
  }

  async function cargarMasResultados() {
    if (estado.buscando || estado.cargandoMas) return;
    const tab = estado.tabActiva;
    const s = st();
    if (!s.ultimaConsultaParams) return;

    const fuentesConMas = Object.keys(s.paginacion).filter((fid) => s.paginacion[fid] && s.paginacion[fid].hasMore);
    if (!fuentesConMas.length) return;

    estado.cargandoMas = true;
    elBtnCargarMas.disabled = true;
    elBtnCargarMas.textContent = "Cargando siguiente tanda…";
    fuentesConMas.forEach((fid) => {
      if (s.estadosFuentes[fid]) s.estadosFuentes[fid].estado = "cargando más…";
    });
    renderizarEstados();

    const agregados = await consultarFuentesTanda(tab, s, fuentesConMas, s.ultimaConsultaParams, true);

    estado.cargandoMas = false;
    if (agregados > 0) {
      s.limitePintado = Math.max(s.limitePintado, BLOQUE_PINTADO);
    }
    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
    mostrarToast(
      agregados === 0
        ? "No se encontraron registros nuevos sin duplicar en esta tanda."
        : "Se añadieron " + agregados + (agregados === 1 ? " registro nuevo." : " registros nuevos.")
    );
  }

  // ==================== EVENTOS ====================

  elTabs.forEach((btn) => {
    btn.addEventListener("click", () => activarPestana(btn.dataset.tab));
  });

  elBtnsIndicador.forEach((btn) => {
    btn.addEventListener("click", () => ejecutarBusqueda(null, btn.dataset.indicador));
  });

  elForm.addEventListener("submit", (e) => ejecutarBusqueda(e, null));
  elTermino.addEventListener("input", () => {
    st().termino = elTermino.value;
    st().indicadorActivo = null;
    elBtnsIndicador.forEach((b) => b.classList.remove("activo"));
    if (TABS_CONFIG[estado.tabActiva].mostrarOficiales) renderizarPortalesOficiales();
    if (TABS_CONFIG[estado.tabActiva].mostrarRea) sincronizarConsultaRea(false);
  });

  // Listeners específicos de la pestaña REA y transversalidad
  elReaDisciplina.addEventListener("change", () => {
    estado.porPestana.rea.disciplina = elReaDisciplina.value;
    sincronizarConsultaRea(false);
  });
  elReaEtapa.addEventListener("change", () => {
    estado.porPestana.rea.etapa = elReaEtapa.value;
    sincronizarConsultaRea(false);
  });
  elReaTipo.addEventListener("change", () => {
    estado.porPestana.rea.tipoMaterial = elReaTipo.value;
    sincronizarConsultaRea(false);
  });
  elReaIdioma.addEventListener("change", () => {
    estado.porPestana.rea.idiomaRea = elReaIdioma.value;
  });
  elReaTransversal.addEventListener("change", () => {
    estado.porPestana.rea.transversal = elReaTransversal.value;
    elReaChips.forEach((b) => b.classList.toggle("activo", b.dataset.transversal === elReaTransversal.value));
    sincronizarConsultaRea(false);
  });
  elReaChips.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.transversal;
      const sRea = estado.porPestana.rea;
      sRea.transversal = sRea.transversal === val ? "Ninguno en concreto" : val;
      elReaTransversal.value = sRea.transversal;
      elReaChips.forEach((b) => b.classList.toggle("activo", b.dataset.transversal === sRea.transversal));
      sincronizarConsultaRea(false);
    });
  });
  elReaPriorizarLicencia.addEventListener("change", () => {
    estado.porPestana.rea.priorizarLicencia = elReaPriorizarLicencia.checked;
  });
  elReaConsultaConstruida.addEventListener("input", () => {
    const sRea = estado.porPestana.rea;
    sRea.consultaEditadaManual = true;
    sRea.consultaManualTexto = elReaConsultaConstruida.value;
    elTextoConsultaRea.textContent = elReaConsultaConstruida.value.trim();
  });
  elBtnRegenerarRea.addEventListener("click", () => {
    sincronizarConsultaRea(true);
    mostrarToast("Consulta regenerada a partir de los filtros.");
  });
  elBtnCopiarConsultaRea.addEventListener("click", () => {
    copiarAlPortapapeles(elReaConsultaConstruida.value.trim(), "Consulta preparada copiada al portapapeles.");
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
    const val = Number(elLimite.value);
    st().limite = LIMITES_VALIDOS.includes(val) ? val : 25;
    actualizarAvisoTopeMuseo();
  });

  elFiltroFuente.addEventListener("change", () => {
    st().filtroFuente = elFiltroFuente.value;
    st().limitePintado = BLOQUE_PINTADO;
    renderizarResultados();
  });
  elSoloOA.addEventListener("change", () => {
    st().soloOA = elSoloOA.checked;
    st().limitePintado = BLOQUE_PINTADO;
    renderizarResultados();
  });
  elOrden.addEventListener("change", () => {
    st().orden = elOrden.value;
    st().limitePintado = BLOQUE_PINTADO;
    renderizarResultados();
  });

  elBtnSelVisibles.addEventListener("click", () => {
    const s = st();
    s.visibles.forEach((it) => s.seleccionados.add(it.id));
    if (s.seleccionados.size > 0) s.alcanceExportacion = "seleccionados";
    renderizarResultados();
    actualizarBarraExportacion();
  });
  elBtnLimpiarSel.addEventListener("click", () => {
    const s = st();
    s.seleccionados.clear();
    s.alcanceExportacion = "todos";
    renderizarResultados();
    actualizarBarraExportacion();
  });

  elAlcanceExportacion.addEventListener("change", () => {
    st().alcanceExportacion = elAlcanceExportacion.value;
    actualizarBarraExportacion();
  });

  elBtnMostrarMas.addEventListener("click", () => {
    st().limitePintado += BLOQUE_PINTADO;
    renderizarResultados();
  });

  elBtnCargarMas.addEventListener("click", cargarMasResultados);

  elBtnCsv.addEventListener("click", exportarCsv);
  elBtnMd.addEventListener("click", exportarMarkdown);
  elBtnApa.addEventListener("click", copiarCitasApa);
  elBtnCopiarConsulta.addEventListener("click", () => {
    copiarAlPortapapeles(construirConsultaPreparada(), "Consulta preparada copiada al portapapeles.");
  });

  activarPestana("bibliografia");
})();
