(function () {
  "use strict";

  // URL pública del puente en Cloudflare Workers (vacía mientras no se despliegue).
  // Cuando se configure, se consulta /api/health y se activan automáticamente CORE, Europeana, AEMET y respaldo de INE.
  const PROXY_BASE_URL = "https://proxy-cpr-worker.proxy-cpr-worker.workers.dev";

  const TIMEOUT_MS = 12000;
  const PROXY_HEALTH_TIMEOUT_MS = 6000;
  const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos por sesión
  const HEALTH_CACHE_TTL_MS = 5 * 60 * 1000;
  const CACHE_PREFIX = "buscador_cpr_cache_v7:";
  const HEALTH_CACHE_KEY = "buscador_cpr_proxy_health_v3";
  const MAX_TANDA_MUSEO_DOS_PASOS = 20;
  const CONCURRENCIA_DETALLE_MUSEO = 5;
  const UMBRAL_PINTADO = 40;
  const BLOQUE_PINTADO = 30;
  const LIMITES_VALIDOS = [15, 25, 50];

  const proxySalud = {
    cargado: false,
    urlBase: "",
    europeana: false,
    core: false,
    aemet: false,
    ine: false
  };

  let catalogoCurado = null;

  // ==================== CONFIGURACIÓN DE LAS CINCO PESTAÑAS ====================

  const TAB_ALIASES = {
    archivos: "historia",
    estadistica: "datos",
    geografia: "datos",
    geopolitica: "datos",
    transversales: "rea"
  };

  const TABS_CONFIG = {
    historia: {
      id: "historia",
      nombre: "Historia",
      boton: "Buscar en Historia",
      placeholder: "Ej.: Cantón de Cartagena, Guerra Civil española, Alfonso X, Ilustración…",
      mostrarAnios: true,
      mostrarIdioma: true,
      mostrarSoloOA: false,
      mostrarRea: false,
      mostrarComparador: false,
      tituloAsistido: "Archivos históricos, hemerotecas y fuentes primarias",
      descripcionAsistido: "Portales institucionales, archivos y hemerotecas de consulta directa o manual. Copia la consulta preparada en un clic o abre directamente cada repositorio.",
      nota: "Fuentes primarias, archivos históricos, prensa digitalizada, patrimonio documental y obras de referencia histórica.",
      fuentes: [
        { id: "europeana_hist", nombre: "Europeana (archivos y prensa)", tipo: "Patrimonio europeo (puente)", requiereProxy: "europeana" },
        { id: "archive_hist", nombre: "Internet Archive", tipo: "Archivo histórico abierto" },
        { id: "commons_hist", nombre: "Wikimedia Commons (mapas y archivos)", tipo: "Archivo histórico / multimedia" },
        { id: "datosgob_arch", nombre: "datos.gob.es", tipo: "Datos abiertos de España" },
        { id: "wikidata", nombre: "Wikidata", tipo: "Base de datos estructurada" },
        { id: "wikipedia", nombre: "Wikipedia en español", tipo: "Obra de consulta general" }
      ]
    },
    bibliografia: {
      id: "bibliografia",
      nombre: "Bibliografía",
      boton: "Buscar bibliografía",
      placeholder: "Ej.: reforma agraria Segunda República, Cantón de Cartagena, despoblación…",
      mostrarAnios: true,
      mostrarIdioma: true,
      mostrarSoloOA: true,
      mostrarRea: false,
      mostrarComparador: false,
      tituloAsistido: "Otras bases bibliográficas e institucionales",
      descripcionAsistido: "Bases académicas sin API pública abierta o con suscripción institucional. Copia la consulta preparada o abre cada buscador con tus propias credenciales.",
      nota: "Literatura científica y repositorios académicos en acceso abierto con deduplicación automática por DOI y título.",
      fuentes: [
        { id: "openalex", nombre: "OpenAlex", tipo: "Bibliografía académica" },
        { id: "crossref", nombre: "Crossref", tipo: "Bibliografía académica" },
        { id: "doaj", nombre: "DOAJ", tipo: "Artículo en acceso abierto" },
        { id: "openaire", nombre: "OpenAIRE", tipo: "Producción científica europea" },
        { id: "hal", nombre: "HAL-SHS", tipo: "Archivo abierto SHS" },
        { id: "zenodo", nombre: "Zenodo", tipo: "Repositorio de investigación" },
        { id: "openlibrary", nombre: "Open Library", tipo: "Catálogo bibliográfico" },
        { id: "core", nombre: "CORE", tipo: "Acceso abierto (puente)", requiereProxy: "core" }
      ]
    },
    arte: {
      id: "arte",
      nombre: "Arte, patrimonio e imagen",
      boton: "Buscar obras y archivos",
      placeholder: "Ej.: Velázquez, Goya, Alhambra, arquitectura romana, Cartagena…",
      mostrarAnios: false,
      mostrarIdioma: false,
      mostrarSoloOA: true,
      mostrarRea: false,
      mostrarComparador: false,
      tituloAsistido: "Museos, fototecas y filmotecas oficiales",
      descripcionAsistido: "Colecciones patrimoniales, fotografía histórica y archivos cinematográficos sin API abierta directa en navegador. Pulsa cualquier obra de la galería para abrir la vista ampliada.",
      nota: "Galería museográfica con miniaturas verificadas, fichas de Wikidata (Museo del Prado, Museo del Louvre y UNESCO), Internet Archive y Wikimedia Commons.",
      fuentes: [
        { id: "met", nombre: "Met Museum", tipo: "Colección de museo" },
        { id: "aic", nombre: "Art Institute of Chicago", tipo: "Colección de museo" },
        { id: "cleveland", nombre: "Cleveland Museum of Art", tipo: "Colección de museo" },
        { id: "vam", nombre: "Victoria and Albert Museum", tipo: "Colección de museo" },
        { id: "wikidata_arte", nombre: "Wikidata (Prado, Louvre, UNESCO)", tipo: "Pasarela patrimonial" },
        { id: "archive_arte", nombre: "Internet Archive (imagen y cine)", tipo: "Archivo histórico abierto" },
        { id: "commons", nombre: "Wikimedia Commons", tipo: "Archivo multimedia libre" },
        { id: "europeana", nombre: "Europeana", tipo: "Patrimonio europeo (puente)", requiereProxy: "europeana" }
      ]
    },
    datos: {
      id: "datos",
      nombre: "Datos, mapas y comparativas",
      boton: "Buscar tablas y estaciones",
      placeholder: "Ej.: población, desempleo, PIB, Cartagena, Murcia…",
      mostrarAnios: true,
      mostrarIdioma: false,
      mostrarSoloOA: false,
      mostrarRea: false,
      mostrarComparador: true,
      tituloAsistido: "Fuentes primarias de estadística, cartografía y geopolítica",
      descripcionAsistido: "Acceso directo a los organismos oficiales productores de datos, mapas y series geopolíticas. Las síntesis divulgativas se ofrecen solo como enlace secundario opcional.",
      nota: "Usa el comparador superior para graficar 14 indicadores oficiales, o busca aquí tablas en vivo de Eurostat, Banco Mundial, ONU, INE y estaciones AEMET.",
      fuentes: [
        { id: "eurostat", nombre: "Eurostat", tipo: "Estadística europea" },
        { id: "worldbank", nombre: "Banco Mundial", tipo: "Indicador internacional" },
        { id: "unsd", nombre: "ONU (UNSD SDG)", tipo: "Indicador ODS" },
        { id: "ine", nombre: "INE (servicios.ine.es)", tipo: "Estadística oficial española" },
        { id: "aemet", nombre: "AEMET (estaciones y climogramas)", tipo: "Climatología oficial (puente)", requiereProxy: "aemet" },
        { id: "wikidata_geo", nombre: "Wikidata", tipo: "Base de datos estructurada" }
      ]
    },
    rea: {
      id: "rea",
      nombre: "REA y temas transversales",
      boton: "Buscar REA y guías",
      placeholder: "Ej.: Revolución Industrial, emergencia climática, coeducación… (opcional)",
      mostrarAnios: false,
      mostrarIdioma: false,
      mostrarSoloOA: true,
      mostrarRea: true,
      mostrarComparador: false,
      tituloAsistido: "Repositorios públicos de REA y portales transversales",
      descripcionAsistido: "Bancos oficiales de recursos educativos abiertos (Procomún, EDIA/CeDeC, REARM, Educarm REA) y organismos para sostenibilidad, igualdad, derechos humanos y alfabetización mediática.",
      nota: "Panel unificado para buscar materiales didácticos y guías sobre disciplinas curriculares y ejes transversales con prioridad en licencias abiertas.",
      fuentes: [
        { id: "openalex_rea", nombre: "OpenAlex (REA y educación)", tipo: "Bibliografía y acceso abierto" },
        { id: "zenodo_rea", nombre: "Zenodo (abierto / docente)", tipo: "Repositorio abierto" },
        { id: "wikibooks_rea", nombre: "Wikilibros", tipo: "Recurso colaborativo abierto" },
        { id: "wikiversity_rea", nombre: "Wikiversidad", tipo: "Recurso colaborativo abierto" },
        { id: "commons_rea", nombre: "Wikimedia Commons", tipo: "Recurso colaborativo abierto" }
      ]
    }
  };

  const EJEMPLOS_POR_TAB = {
    historia: [
      { etiqueta: "Cantón de Cartagena", termino: "Cantón de Cartagena" },
      { etiqueta: "Guerra Civil española", termino: "Guerra Civil española" },
      { etiqueta: "Alfonso X el Sabio", termino: "Alfonso X" },
      { etiqueta: "Ilustración en España", termino: "Ilustración España" }
    ],
    bibliografia: [
      { etiqueta: "Reforma agraria Segunda República", termino: "reforma agraria Segunda República" },
      { etiqueta: "Cantón de Cartagena", termino: "Cantón de Cartagena" },
      { etiqueta: "Despoblación rural España", termino: "despoblación rural España" },
      { etiqueta: "Didáctica de la Historia", termino: "didáctica de la Historia" }
    ],
    arte: [
      { etiqueta: "Velázquez", termino: "Velázquez" },
      { etiqueta: "Goya", termino: "Goya" },
      { etiqueta: "Alhambra", termino: "Alhambra" },
      { etiqueta: "Arquitectura romana", termino: "roman architecture" }
    ],
    datos: [
      { etiqueta: "Clima Murcia (AEMET)", termino: "Murcia", soloAemet: true },
      { etiqueta: "Clima Cartagena (AEMET)", termino: "Cartagena", soloAemet: true },
      { etiqueta: "Desempleo", termino: "desempleo" },
      { etiqueta: "Población activa", termino: "población activa" }
    ],
    rea: [
      { etiqueta: "Revolución Industrial", termino: "Revolución Industrial", ambito: "disc:Historia" },
      { etiqueta: "Paisaje mediterráneo", termino: "paisaje mediterráneo", ambito: "disc:Geografía" },
      { etiqueta: "Emergencia climática", termino: "emergencia climática", ambito: "eje:Sostenibilidad, clima y ODS" },
      { etiqueta: "Coeducación", termino: "coeducación", ambito: "eje:Igualdad de género y coeducación" }
    ]
  };

  const FUENTES_INFO = {};
  Object.values(TABS_CONFIG).forEach((t) => {
    t.fuentes.forEach((f) => {
      FUENTES_INFO[f.id] = f;
    });
  });

  // ==================== COMPARADOR: 14 INDICADORES Y PAÍSES VERIFICADOS ====================

  const PAISES_COMPARADOR = [
    { iso3: "ESP", eu: "ES", nombre: "España", porDefecto: true },
    { iso3: "FRA", eu: "FR", nombre: "Francia", porDefecto: true },
    { iso3: "DEU", eu: "DE", nombre: "Alemania", porDefecto: true },
    { iso3: "ITA", eu: "IT", nombre: "Italia", porDefecto: true },
    { iso3: "EUU", eu: "EU27_2020", nombre: "Unión Europea", porDefecto: true },
    { iso3: "PRT", eu: "PT", nombre: "Portugal", porDefecto: false },
    { iso3: "POL", eu: "PL", nombre: "Polonia", porDefecto: false },
    { iso3: "GBR", eu: null, nombre: "Reino Unido", porDefecto: false },
    { iso3: "USA", eu: null, nombre: "Estados Unidos", porDefecto: false },
    { iso3: "CHN", eu: null, nombre: "China", porDefecto: false }
  ];

  const PALETA_COMPARADOR = ["#1B365D", "#9E4731", "#2D6A4F", "#B07D2B", "#5C4B7D"];

  const INDICADORES_COMPARADOR = [
    {
      id: "pib_pc",
      grupo: "Economía y sociedad",
      nombre: "PIB per cápita",
      fuentePreferida: "worldbank",
      wb: { code: "NY.GDP.PCAP.CD", unidad: "USD", decimales: 0 },
      eurostat: { code: "sdg_08_10", params: "unit=CLV20_EUR_HAB&na_item=B1GQ", unidad: "€ constantes 2020/hab.", decimales: 0 },
      ineUrl: "https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736165950&menu=ultiDatos&idp=1254735576581"
    },
    {
      id: "desempleo",
      grupo: "Economía y sociedad",
      nombre: "Tasa de desempleo",
      fuentePreferida: "worldbank",
      wb: { code: "SL.UEM.TOTL.ZS", unidad: "%", decimales: 1 },
      eurostat: { code: "une_rt_a", params: "sex=T&age=Y15-74&unit=PC_ACT", unidad: "% población activa", decimales: 1 },
      ineUrl: "https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736176918&menu=ultiDatos&idp=1254735976595"
    },
    {
      id: "inflacion",
      grupo: "Economía y sociedad",
      nombre: "Inflación anual",
      fuentePreferida: "worldbank",
      wb: { code: "FP.CPI.TOTL.ZG", unidad: "% anual", decimales: 2 },
      eurostat: { code: "tec00118", params: "", unidad: "% variación anual IPCA", decimales: 1 },
      ineUrl: "https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736176802&menu=ultiDatos&idp=1254735976607"
    },
    {
      id: "balanza_comercial",
      grupo: "Economía y sociedad",
      nombre: "Balanza comercial",
      fuentePreferida: "worldbank",
      wb: { code: "NE.RSB.GNFS.ZS", unidad: "% del PIB", decimales: 1 }
    },
    {
      id: "educacion_pib",
      grupo: "Economía y sociedad",
      nombre: "Gasto público en educación",
      fuentePreferida: "eurostat",
      wb: { code: "SE.XPD.TOTL.GD.ZS", unidad: "% del PIB", decimales: 2 },
      eurostat: { code: "gov_10a_exp", params: "cofog99=GF09&na_item=TE&sector=S13&unit=PC_GDP", unidad: "% del PIB", decimales: 1 }
    },
    {
      id: "internet",
      grupo: "Economía y sociedad",
      nombre: "Acceso a internet",
      fuentePreferida: "worldbank",
      wb: { code: "IT.NET.USER.ZS", unidad: "% de la población", decimales: 1 },
      eurostat: { code: "tin00028", params: "ind_type=IND_TOTAL&indic_is=I_IU3&unit=PC_IND", unidad: "% de personas", decimales: 1 }
    },
    {
      id: "poblacion",
      grupo: "Demografía y territorio",
      nombre: "Población total",
      fuentePreferida: "worldbank",
      wb: { code: "SP.POP.TOTL", unidad: "habitantes", decimales: 0 },
      eurostat: { code: "tps00001", params: "", unidad: "habitantes", decimales: 0 },
      ineUrl: "https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736177095&menu=ultiDatos&idp=1254735572981"
    },
    {
      id: "esperanza_vida",
      grupo: "Demografía y territorio",
      nombre: "Esperanza de vida",
      fuentePreferida: "worldbank",
      wb: { code: "SP.DYN.LE00.IN", unidad: "años", decimales: 1 },
      eurostat: { code: "demo_mlexpec", params: "sex=T&age=Y_LT1", unidad: "años", decimales: 1 }
    },
    {
      id: "fecundidad",
      grupo: "Demografía y territorio",
      nombre: "Tasa de fecundidad",
      fuentePreferida: "worldbank",
      wb: { code: "SP.DYN.TFRT.IN", unidad: "hijos por mujer", decimales: 2 },
      eurostat: { code: "demo_frate", params: "age=TOTAL", unidad: "hijos por mujer", decimales: 2 }
    },
    {
      id: "mayores_65",
      grupo: "Demografía y territorio",
      nombre: "Población mayor de 65 años",
      fuentePreferida: "worldbank",
      wb: { code: "SP.POP.65UP.TO.ZS", unidad: "% de la población", decimales: 1 },
      eurostat: { code: "tps00028", params: "", unidad: "% de la población", decimales: 1 }
    },
    {
      id: "urbana",
      grupo: "Demografía y territorio",
      nombre: "Población urbana",
      fuentePreferida: "worldbank",
      wb: { code: "SP.URB.TOTL.IN.ZS", unidad: "% de la población", decimales: 1 }
    },
    {
      id: "co2_pc",
      grupo: "Clima, energía y geopolítica",
      nombre: "Emisiones de CO₂ per cápita",
      fuentePreferida: "worldbank",
      wb: { code: "EN.GHG.CO2.PC.CE.AR5", unidad: "t CO₂ eq/hab.", decimales: 2 },
      eurostat: { code: "sdg_13_10", params: "src_crf=TOTXMEMO&unit=T_HAB", unidad: "t CO₂ eq/hab.", decimales: 2 },
      owidUrl: "https://ourworldindata.org/co2-emissions"
    },
    {
      id: "renovables",
      grupo: "Clima, energía y geopolítica",
      nombre: "Consumo de energías renovables",
      fuentePreferida: "eurostat",
      wb: { code: "EG.FEC.RNEW.ZS", unidad: "% consumo final", decimales: 1 },
      eurostat: { code: "sdg_07_40", params: "nrg_bal=REN", unidad: "% consumo bruto final", decimales: 1 }
    },
    {
      id: "militar_pib",
      grupo: "Clima, energía y geopolítica",
      nombre: "Gasto militar sobre el PIB",
      fuentePreferida: "worldbank",
      wb: { code: "MS.MIL.XPND.GD.ZS", unidad: "% del PIB", decimales: 2 },
      primariaExtra: { nombre: "SIPRI Databases", url: "https://www.sipri.org/databases" },
      owidUrl: "https://ourworldindata.org/military-spending"
    }
  ];

  const ES_EN_ESTADISTICA = {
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
    emisiones: "emission",
    pobreza: "poverty",
    agua: "water",
    igualdad: "gender equality",
    renovables: "renewable energy",
    desigualdad: "inequality"
  };

  const ES_EN_GEOPOLITICA = {
    "freedom house": "freedom house",
    "v-dem": "v-dem",
    conflictos: "conflict",
    conflicto: "conflict",
    guerra: "war",
    guerras: "war",
    democracia: "democracy",
    "gasto militar": "military expenditure",
    armamento: "arms",
    armas: "arms",
    "derechos humanos": "human rights",
    terrorismo: "terrorism",
    refugiados: "refugees",
    migraciones: "migration",
    elecciones: "elections",
    libertad: "freedom",
    paz: "peace",
    corrupcion: "corruption",
    desigualdad: "inequality",
    nuclear: "nuclear weapons"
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

  // ==================== BLOQUES DE CAPA ASISTIDA (URLs VERIFICADAS) ====================

  const ASISTIDOS_BIBLIOGRAFIA = [
    {
      titulo: "",
      items: [
        {
          id: "core-web",
          nombre: "CORE (búsqueda web)",
          acceso: "Acceso abierto",
          descripcion: "Agregador mundial de artículos en acceso abierto de repositorios universitarios y revistas.",
          directo: true,
          ocultarSiProxyActivo: "core",
          urlBase: "https://core.ac.uk/",
          urlBusqueda: (q) => "https://core.ac.uk/search?q=" + encodeURIComponent(q)
        },
        {
          id: "semantic-scholar",
          nombre: "Semantic Scholar",
          acceso: "Acceso abierto · búsqueda web",
          descripcion: "Motor académico con grafo de citas y resúmenes de artículos en ciencias sociales y humanidades.",
          directo: true,
          urlBase: "https://www.semanticscholar.org/",
          urlBusqueda: (q) => "https://www.semanticscholar.org/search?q=" + encodeURIComponent(q)
        },
        {
          id: "socarxiv",
          nombre: "SocArXiv (OSF Preprints)",
          acceso: "Acceso abierto · preprints",
          descripcion: "Servidor abierto de borradores e investigaciones en sociología, historia y ciencias políticas.",
          directo: true,
          urlBase: "https://osf.io/preprints/socarxiv/",
          urlBusqueda: (q) => "https://osf.io/preprints/socarxiv/discover?q=" + encodeURIComponent(q)
        },
        {
          id: "recolecta",
          nombre: "RECOLECTA (FECYT)",
          acceso: "Acceso abierto",
          descripcion: "Recolector nacional de ciencia abierta que agrupa repositorios de universidades y centros españoles.",
          directo: false,
          urlBase: "https://buscador.recolecta.fecyt.es/"
        },
        {
          id: "dialnet",
          nombre: "Dialnet",
          acceso: "Acceso abierto / registro institucional",
          descripcion: "Principal portal bibliográfico de producción científica hispana en Geografía, Historia e Historia del Arte.",
          directo: true,
          urlBase: "https://dialnet.unirioja.es/",
          urlBusqueda: (q) => "https://dialnet.unirioja.es/buscar/documentos?querysDismax.DOCUMENTAL_TODO=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "jstor",
          nombre: "JSTOR",
          acceso: "Suscripción institucional / acceso parcial",
          descripcion: "Biblioteca digital de revistas académicas y monografías clásicas en historia y ciencias sociales.",
          directo: true,
          urlBase: "https://www.jstor.org/",
          urlBusqueda: (q) => "https://www.jstor.org/action/doBasicSearch?Query=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "google-academico",
          nombre: "Google Académico",
          acceso: "Acceso abierto",
          descripcion: "Índice académico general con seguimiento de citas y versiones abiertas de repositorios.",
          directo: true,
          urlBase: "https://scholar.google.es/",
          urlBusqueda: (q) => "https://scholar.google.es/scholar?q=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "wos",
          nombre: "Web of Science",
          acceso: "Suscripción institucional",
          descripcion: "Base bibliométrica de referencia (acceso mediante biblioteca universitaria o institución suscrita).",
          directo: false,
          urlBase: "https://www.webofscience.com/"
        },
        {
          id: "scopus",
          nombre: "Scopus",
          acceso: "Suscripción institucional",
          descripcion: "Base de resúmenes y citas de Elsevier (acceso mediante biblioteca universitaria o institución suscrita).",
          directo: false,
          urlBase: "https://www.scopus.com/"
        }
      ]
    }
  ];

  const ASISTIDOS_HISTORIA = [
    {
      titulo: "1. Archivos, hemerotecas y fuentes primarias (escala estatal)",
      items: [
        {
          id: "pares",
          nombre: "PARES (Portal de Archivos Españoles)",
          acceso: "Acceso abierto",
          descripcion: "Documentos digitalizados de CDMH, AHN, AGA, AGS y AGI. Pega la consulta en su buscador oficial.",
          directo: false,
          urlBase: "https://pares.cultura.gob.es/inicio.html"
        },
        {
          id: "bne-bdh",
          nombre: "Biblioteca Digital Hispánica (BNE)",
          acceso: "Acceso abierto",
          descripcion: "Manuscritos, libros antiguos, grabados, cartografía histórica y fotografía digitalizada.",
          directo: true,
          urlBase: "https://bnedigital.bne.es/bd/es/simple",
          urlBusqueda: (q) => "https://bnedigital.bne.es/bd/es/results?o=&w=" + encodeURIComponent(q) + "&f=text"
        },
        {
          id: "bne-hemeroteca",
          nombre: "Hemeroteca Digital (BNE)",
          acceso: "Acceso abierto",
          descripcion: "Prensa y revistas históricas españolas de los siglos XVII al XX para análisis de fuentes primarias.",
          directo: true,
          urlBase: "https://hemerotecadigital.bne.es/hd/es/advanced",
          urlBusqueda: (q) => "https://hemerotecadigital.bne.es/hd/es/results?o=&w=" + encodeURIComponent(q) + "&f=text"
        },
        {
          id: "rah-historia-hispanica",
          nombre: "Historia Hispánica (Real Academia de la Historia)",
          acceso: "Acceso abierto",
          descripcion: "Biografías, acontecimientos históricos y cartografía interactiva de referencia elaborada por la Real Academia de la Historia.",
          directo: false,
          urlBase: "https://historia-hispanica.rah.es/"
        },
        {
          id: "bvph",
          nombre: "Biblioteca Virtual de Prensa Histórica",
          acceso: "Acceso abierto",
          descripcion: "Hemeroteca cooperativa del Ministerio de Cultura con cabeceras nacionales y regionales.",
          directo: true,
          urlBase: "https://prensahistorica.mcu.es/",
          urlBusqueda: (q) => "https://prensahistorica.mcu.es/es/consulta/resultados_busqueda.do?busq_texto=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "hispana",
          nombre: "Hispana",
          acceso: "Acceso abierto",
          descripcion: "Agregador nacional del patrimonio cultural digital español y nodo hacia Europeana.",
          directo: true,
          urlBase: "https://hispana.mcu.es/es/inicio/inicio.do",
          urlBusqueda: (q) => "https://hispana.mcu.es/es/consulta/resultados_busqueda.do?busq_texto=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "boe",
          nombre: "BOE y Gazeta histórica",
          acceso: "Acceso abierto",
          descripcion: "Legislación contemporánea e histórica española desde el siglo XVII (incluye Gaceta de Madrid).",
          directo: true,
          urlBase: "https://www.boe.es/buscar/boe.php",
          urlBusqueda: (q) => "https://www.boe.es/buscar/boe.php?campo%5B0%5D=DOC&dato%5B0%5D=" + encodeURIComponent(q).replace(/%20/g, "+")
        },
        {
          id: "defensa",
          nombre: "Biblioteca Virtual de Defensa",
          acceso: "Acceso abierto",
          descripcion: "Cartografía militar, planos de fortificaciones y documentación histórica naval y terrestre.",
          directo: false,
          urlBase: "https://bibliotecavirtual.defensa.gob.es/"
        },
        {
          id: "datos-bne",
          nombre: "datos.bne.es (BNE semántica)",
          acceso: "Acceso abierto · web",
          descripcion: "Catálogo de datos enlazados de la Biblioteca Nacional de España para consulta de autoridades y obras.",
          directo: false,
          urlBase: "https://datos.bne.es/"
        },
        {
          id: "ceres-arch",
          nombre: "CER.ES (Museos de España)",
          acceso: "Acceso abierto",
          descripcion: "Catálogo colectivo de colecciones de museos españoles con fichas técnicas e imágenes.",
          directo: false,
          urlBase: "https://ceres.mcu.es/"
        }
      ]
    },
    {
      titulo: "2. Escala Región de Murcia y Cartagena",
      items: [
        {
          id: "amc-cartagena",
          nombre: "Archivo Municipal de Cartagena",
          acceso: "Acceso abierto",
          descripcion: "Catálogo municipal y hemeroteca digitalizada de Cartagena (sistema Pandora) con texto completo.",
          directo: false,
          urlBase: "https://archivo.cartagena.es/"
        },
        {
          id: "agrm",
          nombre: "Archivo General de la Región de Murcia (AGRM)",
          acceso: "Acceso abierto",
          descripcion: "Fondos documentales y fotográficos históricos de la Región de Murcia.",
          directo: false,
          urlBase: "https://archivogeneral.carm.es/"
        },
        {
          id: "carmesi",
          nombre: "Proyecto CARMESÍ",
          acceso: "Acceso abierto",
          descripcion: "Patrimonio documental digitalizado de archivos municipales y colecciones murcianas.",
          directo: false,
          urlBase: "https://www.regmurcia.com/carmesi"
        },
        {
          id: "bdrm",
          nombre: "Biblioteca Digital de la Región de Murcia (BDRM)",
          acceso: "Acceso abierto",
          descripcion: "Prensa histórica regional, fondo antiguo y cartografía histórica murciana.",
          directo: false,
          urlBase: "https://bibliotecaregional.carm.es/"
        },
        {
          id: "iderm",
          nombre: "IDERM (Infraestructura de Datos Espaciales)",
          acceso: "Acceso abierto",
          descripcion: "Ortofotos históricas y servicios cartográficos territoriales de la Región de Murcia.",
          directo: false,
          urlBase: "https://iderm.imida.es/"
        },
        {
          id: "crem",
          nombre: "CREM (Centro Regional de Estadística)",
          acceso: "Acceso abierto",
          descripcion: "Series estadísticas municipales y regionales de la Región de Murcia y Cartagena.",
          directo: false,
          urlBase: "https://econet.carm.es/"
        }
      ]
    }
  ];

  const ASISTIDOS_DATOS = [
    {
      titulo: "1. Estadística oficial y cartografía",
      items: [
        {
          id: "eurostat-browser",
          nombre: "Eurostat Data Browser",
          acceso: "Acceso abierto",
          descripcion: "Visor y descarga oficial de series estadísticas europeas y comparativas de la Unión Europea.",
          directo: false,
          urlBase: "https://ec.europa.eu/eurostat/databrowser/"
        },
        {
          id: "inebase",
          nombre: "INEbase (Instituto Nacional de Estadística)",
          acceso: "Acceso abierto",
          descripcion: "Catálogo oficial de operaciones demográficas, económicas y sociales de España.",
          directo: false,
          urlBase: "https://www.ine.es/dyngs/INEbase/"
        },
        {
          id: "bancomundial-web",
          nombre: "Banco Mundial (datos abiertos)",
          acceso: "Acceso abierto (CC BY 4.0)",
          descripcion: "Indicadores de desarrollo mundial comparables entre países y series históricas desde 1960.",
          directo: false,
          urlBase: "https://data.worldbank.org/"
        },
        {
          id: "ign-iberpix",
          nombre: "IGN Iberpix",
          acceso: "Acceso abierto",
          descripcion: "Visor cartográfico oficial del Instituto Geográfico Nacional con mapas MTN, ortofotos PNOA y vuelo americano.",
          directo: false,
          urlBase: "https://www.ign.es/iberpix/visor/"
        },
        {
          id: "atlas-nacional-ign",
          nombre: "Atlas Nacional de España (IGN)",
          acceso: "Acceso abierto",
          descripcion: "Mapas temáticos, gráficos y textos científicos actualizados de geografía física, humana y económica.",
          directo: false,
          urlBase: "https://atlasnacional.ign.es/"
        },
        {
          id: "aemet-web",
          nombre: "AEMET (valores climatológicos)",
          acceso: "Acceso abierto · web",
          descripcion: "Series y valores climatológicos normales oficiales de estaciones españolas para climogramas.",
          directo: false,
          ocultarSiProxyActivo: "aemet",
          urlBase: "https://www.aemet.es/es/serviciosclimaticos/datosclimatologicos/valoresclimatologicos"
        },
        {
          id: "iderm-geo",
          nombre: "IDERM (Infraestructura de Datos Espaciales)",
          acceso: "Acceso abierto",
          descripcion: "Ortofotos históricas y servicios cartográficos territoriales de la Región de Murcia.",
          directo: false,
          urlBase: "https://iderm.imida.es/"
        },
        {
          id: "crem-geo",
          nombre: "CREM (Centro Regional de Estadística)",
          acceso: "Acceso abierto",
          descripcion: "Series estadísticas municipales y regionales de la Región de Murcia y Cartagena.",
          directo: false,
          urlBase: "https://econet.carm.es/"
        },
        {
          id: "cis",
          nombre: "CIS (Centro de Investigaciones Sociológicas)",
          acceso: "Acceso abierto",
          descripcion: "Catálogo oficial de encuestas, barómetros y series de opinión pública en España.",
          directo: false,
          urlBase: "https://www.cis.es/es/estudios/catalogo?catalogo=estudio&sort=publishDate-&t=0"
        },
        {
          id: "bde",
          nombre: "Banco de España (estadísticas)",
          acceso: "Acceso abierto",
          descripcion: "Series históricas, tipos de interés, deuda pública y boletines económicos oficiales.",
          directo: false,
          urlBase: "https://www.bde.es/wbe/es/estadisticas/"
        },
        {
          id: "bce",
          nombre: "Banco Central Europeo (BCE)",
          acceso: "Acceso abierto",
          descripcion: "Portal de datos monetarios y macroeconómicos de la eurozona (ECB Data Portal).",
          directo: false,
          urlBase: "https://data.ecb.europa.eu/"
        },
        {
          id: "eea",
          nombre: "Agencia Europea de Medio Ambiente (EEA)",
          acceso: "Acceso abierto",
          descripcion: "Datos ambientales, emisiones, calidad del aire y mapas temáticos de Europa.",
          directo: true,
          urlBase: "https://www.eea.europa.eu/en/datahub",
          urlBusqueda: (q) => "https://www.eea.europa.eu/en/datahub?search=" + encodeURIComponent(q)
        },
        {
          id: "copernicus",
          nombre: "Copernicus Climate Change Service",
          acceso: "Registro gratuito para descargas",
          descripcion: "Reanálisis climático europeo, anomalías térmicas y series para enseñanza del cambio climático.",
          directo: false,
          urlBase: "https://climate.copernicus.eu/"
        },
        {
          id: "ipcc",
          nombre: "IPCC (Data Distribution Centre)",
          acceso: "Acceso abierto",
          descripcion: "Escenarios y datos climáticos de referencia empleados en los informes de evaluación del IPCC.",
          directo: false,
          urlBase: "https://www.ipcc.ch/data/"
        },
        {
          id: "eurobarometro",
          nombre: "Eurobarómetro",
          acceso: "Acceso abierto",
          descripcion: "Encuestas periódicas de la Comisión Europea sobre actitudes y valores en los Estados miembros.",
          directo: false,
          urlBase: "https://europa.eu/eurobarometer/screen/home"
        },
        {
          id: "fmi",
          nombre: "FMI (IMF Data)",
          acceso: "Acceso abierto",
          descripcion: "Indicadores macroeconómicos internacionales, comercio y previsiones del Fondo Monetario Internacional.",
          directo: false,
          urlBase: "https://www.imf.org/en/Data"
        },
        {
          id: "ocde",
          nombre: "OCDE (Data Explorer)",
          acceso: "Acceso abierto",
          descripcion: "Series comparativas de economía, educación, desigualdad y demografía de los países de la OCDE.",
          directo: false,
          urlBase: "https://data-explorer.oecd.org/"
        }
      ]
    },
    {
      titulo: "2. Geopolítica, conflictos y democracia (fuentes primarias)",
      items: [
        {
          id: "ucdp",
          nombre: "Uppsala Conflict Data Program (UCDP)",
          acceso: "Acceso abierto · fuente primaria",
          descripcion: "Referencia científica sobre conflictos armados estatales, no estatales y violencia unilateral contra civiles.",
          directo: false,
          urlBase: "https://ucdp.uu.se/",
          owidUrl: "https://ourworldindata.org/war-and-peace"
        },
        {
          id: "vdem",
          nombre: "Varieties of Democracy (V-Dem)",
          acceso: "Acceso abierto · fuente primaria",
          descripcion: "Visor gráfico longitudinal de regímenes políticos y calidad democrática a escala mundial.",
          directo: false,
          urlBase: "https://www.v-dem.net/data_analysis/VariableGraph/",
          owidUrl: "https://ourworldindata.org/democracy"
        },
        {
          id: "gtd",
          nombre: "Global Terrorism Database (GTD)",
          acceso: "Registro académico gratuito para descargas",
          descripcion: "Base de incidentes terroristas globales de la Universidad de Maryland. Las descargas completas exigen registro académico gratuito.",
          directo: false,
          urlBase: "https://www.start.umd.edu/gtd/"
        },
        {
          id: "sipri",
          nombre: "SIPRI Databases",
          acceso: "Acceso abierto · fuente primaria",
          descripcion: "Bases de datos de gasto militar, comercio internacional de armas y control de armamento.",
          directo: false,
          urlBase: "https://www.sipri.org/databases",
          owidUrl: "https://ourworldindata.org/military-spending"
        },
        {
          id: "freedom-house",
          nombre: "Freedom House",
          acceso: "Acceso abierto · fuente primaria",
          descripcion: "Mapa interactivo y tablas anuales sobre derechos políticos y libertades civiles desde 1972.",
          directo: false,
          urlBase: "https://freedomhouse.org/explore-the-map"
        },
        {
          id: "acled",
          nombre: "ACLED",
          acceso: "Registro gratuito",
          descripcion: "Datos desagregados de conflictos políticos y protestas con actualización periódica.",
          directo: false,
          urlBase: "https://acleddata.com/"
        },
        {
          id: "gti",
          nombre: "Global Terrorism Index (IEP)",
          acceso: "Acceso abierto",
          descripcion: "Índice y cartografía comparada anual del impacto del terrorismo a escala mundial.",
          directo: false,
          urlBase: "https://www.visionofhumanity.org/maps/global-terrorism-index/"
        }
      ]
    }
  ];

  const ASISTIDOS_ARTE = [
    {
      titulo: "",
      items: [
        {
          id: "prado",
          nombre: "Museo Nacional del Prado",
          acceso: "Acceso abierto",
          descripcion: "Colección oficial con fichas catalográficas científicas y buscador por autor, escuela y técnica.",
          directo: false,
          urlBase: "https://www.museodelprado.es/coleccion"
        },
        {
          id: "louvre",
          nombre: "Museo del Louvre (Collections)",
          acceso: "Acceso abierto",
          descripcion: "Catálogo oficial en línea del Musée du Louvre con imágenes y fichas de investigación.",
          directo: true,
          urlBase: "https://collections.louvre.fr/",
          urlBusqueda: (q) => "https://collections.louvre.fr/en/recherche?q=" + encodeURIComponent(q)
        },
        {
          id: "ceres-arte",
          nombre: "CER.ES (Museos de España)",
          acceso: "Acceso abierto",
          descripcion: "Red Digital de Colecciones de Museos de España para pintura, escultura y arqueología.",
          directo: false,
          urlBase: "https://ceres.mcu.es/"
        },
        {
          id: "europeana-web",
          nombre: "Europeana",
          acceso: "Acceso abierto",
          descripcion: "Repositorio europeo de obras de arte, fotografía histórica, prensa y mapas patrimoniales.",
          directo: true,
          ocultarSiProxyActivo: "europeana",
          urlBase: "https://www.europeana.eu/es",
          urlBusqueda: (q) => "https://www.europeana.eu/es/search?query=" + encodeURIComponent(q)
        },
        {
          id: "unesco",
          nombre: "UNESCO (Patrimonio Mundial)",
          acceso: "Acceso abierto",
          descripcion: "Lista oficial del Patrimonio Mundial con criterios de inscripción, mapas y documentación histórica.",
          directo: false,
          urlBase: "https://whc.unesco.org/es/list/"
        },
        {
          id: "ipce",
          nombre: "Fototeca del IPCE",
          acceso: "Acceso abierto",
          descripcion: "Archivo de fotografía histórica del patrimonio arquitectónico y artístico español (Ministerio de Cultura).",
          directo: false,
          urlBase: "https://ipce.cultura.gob.es/documentacion/fototeca.html"
        },
        {
          id: "nodo",
          nombre: "NO-DO (Filmoteca / RTVE)",
          acceso: "Acceso abierto",
          descripcion: "Noticiarios y documentales cinematográficos históricos de España digitalizados para docencia.",
          directo: false,
          urlBase: "https://www.rtve.es/filmoteca/no-do/"
        },
        {
          id: "filmoteca-es",
          nombre: "Filmoteca Española",
          acceso: "Acceso abierto",
          descripcion: "Información catalográfica y programas de preservación del patrimonio cinematográfico español.",
          directo: false,
          urlBase: "https://www.cultura.gob.es/cultura/areas/cine/mc/fe/portada.html"
        },
        {
          id: "british-pathe",
          nombre: "British Pathé",
          acceso: "Consulta web gratuita",
          descripcion: "Archivo histórico de noticiarios y metraje documental internacional de los siglos XIX y XX.",
          directo: true,
          urlBase: "https://www.britishpathe.com/",
          urlBusqueda: (q) => "https://www.britishpathe.com/search/?q=" + encodeURIComponent(q)
        },
        {
          id: "bne-visual",
          nombre: "BNE visual (grabados, dibujos y mapas)",
          acceso: "Acceso abierto",
          descripcion: "Consulta directa de fondos gráficos, cartografía y fotografía en la Biblioteca Digital Hispánica.",
          directo: true,
          urlBase: "https://bnedigital.bne.es/bd/es/results?f=material&w=dibujos",
          urlBusqueda: (q) => "https://bnedigital.bne.es/bd/es/results?o=&w=" + encodeURIComponent(q) + "&f=text"
        }
      ]
    }
  ];

  const ASISTIDOS_REA = [
    {
      titulo: "",
      items: [
        {
          id: "procomun",
          nombre: "Procomún (INTEF)",
          acceso: "Acceso abierto",
          descripcion: "Red de recursos educativos abiertos del Ministerio. Pega la consulta preparada en su buscador oficial.",
          directo: false,
          urlBase: "https://procomun.intef.es/"
        },
        {
          id: "cedec-edia",
          nombre: "Proyecto EDIA / CeDeC (INTEF)",
          acceso: "Acceso abierto",
          descripcion: "Situaciones de aprendizaje y secuencias didácticas abiertas de Geografía e Historia en eXeLearning.",
          directo: true,
          urlBase: "https://cedec.intef.es/proyecto-edia/",
          urlBusqueda: (q) => "https://cedec.intef.es/?s=" + encodeURIComponent(q)
        },
        {
          id: "rea-andalucia",
          nombre: "Proyecto REA Andalucía",
          acceso: "Acceso abierto",
          descripcion: "Banco público de recursos educativos abiertos de la Junta de Andalucía para Secundaria y Bachillerato.",
          directo: false,
          urlBase: "https://edea.juntadeandalucia.es/bancorecursos/"
        },
        {
          id: "crea-extremadura",
          nombre: "Proyecto CREA (Extremadura)",
          acceso: "Acceso abierto",
          descripcion: "Secuencias eXeLearning y materiales abiertos de la Consejería de Educación de Extremadura.",
          directo: true,
          urlBase: "https://programacrea.educarex.es/",
          urlBusqueda: (q) => "https://programacrea.educarex.es/?s=" + encodeURIComponent(q)
        },
        {
          id: "rea-region-murcia",
          nombre: "REA Región de Murcia (REARM)",
          acceso: "Acceso abierto",
          descripcion: "Buscador de recursos educativos abiertos de la Región de Murcia organizados por etapa, materia y situación de aprendizaje.",
          directo: false,
          urlBase: "https://recursoseducativosabiertos.es/course/view.php?id=4"
        },
        {
          id: "educarm",
          nombre: "Recursos Educativos REA (Educarm)",
          acceso: "Acceso abierto",
          descripcion: "Sección pública de recursos educativos abiertos (REA) de la Consejería de Educación de la Región de Murcia.",
          directo: false,
          urlBase: "https://recursoseducativos.carm.es/recursos-rea"
        },
        {
          id: "historiana",
          nombre: "Historiana (EuroClio)",
          acceso: "Acceso abierto",
          descripcion: "Fuentes primarias europeas, actividades listas para clase y herramientas digitales de Historia.",
          directo: false,
          urlBase: "https://historiana.eu/"
        },
        {
          id: "ign-atlas",
          nombre: "Atlas Didáctico del IGN",
          acceso: "Acceso abierto",
          descripcion: "Mapas temáticos interactivos de geografía física, humana y económica de España.",
          directo: false,
          urlBase: "https://educativo.ign.es/atlas-didactico/"
        },
        {
          id: "educathyssen",
          nombre: "EducaThyssen",
          acceso: "Acceso abierto",
          descripcion: "Itinerarios didácticos y actividades sobre historia del arte del Museo Nacional Thyssen-Bornemisza.",
          directo: false,
          urlBase: "https://www.educathyssen.org/"
        },
        {
          id: "prado-educacion",
          nombre: "Prado Educación (Museo del Prado)",
          acceso: "Acceso abierto",
          descripcion: "Programas escolares, guías didácticas e itinerarios artísticos del Museo Nacional del Prado.",
          directo: false,
          urlBase: "https://www.museodelprado.es/aprende/prado-educacion"
        }
      ]
    }
  ];

  const ASISTIDOS_TRANSVERSALES = [
    {
      titulo: "",
      items: [
        {
          id: "ceneam",
          nombre: "CENEAM / MITECO",
          acceso: "Acceso abierto",
          descripcion: "Centro Nacional de Educación Ambiental: materiales sobre sostenibilidad, emergencia climática y ODS.",
          directo: false,
          urlBase: "https://www.miteco.gob.es/es/ceneam/recursos.html"
        },
        {
          id: "inmujeres",
          nombre: "Instituto de las Mujeres (coeducación)",
          acceso: "Acceso abierto",
          descripcion: "Guías didácticas, campañas y materiales educativos sobre igualdad de género y coeducación.",
          directo: false,
          urlBase: "https://www.inmujeres.gob.es/areasTematicas/educacion/home.htm"
        },
        {
          id: "onu-ods",
          nombre: "Naciones Unidas (ODS y derechos humanos)",
          acceso: "Acceso abierto",
          descripcion: "Recursos oficiales sobre los Objetivos de Desarrollo Sostenible y la Declaración Universal.",
          directo: false,
          urlBase: "https://www.un.org/sustainabledevelopment/es/"
        },
        {
          id: "ine-agenda2030",
          nombre: "Indicadores de la Agenda 2030 (INE)",
          acceso: "Acceso abierto",
          descripcion: "Panel oficial del Instituto Nacional de Estadística con los indicadores de seguimiento de los ODS en España.",
          directo: false,
          urlBase: "https://ine.es/dyngs/ODS/es/index.htm"
        },
        {
          id: "acnur",
          nombre: "ACNUR Educación",
          acceso: "Acceso abierto",
          descripcion: "Materiales didácticos en español sobre migraciones, refugio, asilo e interculturalidad.",
          directo: false,
          urlBase: "https://www.acnur.org/es-es/que-hacemos/educacion"
        },
        {
          id: "incibe",
          nombre: "INCIBE (menores y alfabetización digital)",
          acceso: "Acceso abierto",
          descripcion: "Materiales educativos de seguridad digital, desinformación y pensamiento crítico en red.",
          directo: false,
          urlBase: "https://www.incibe.es/menores"
        },
        {
          id: "efe-verifica",
          nombre: "EFE Verifica",
          acceso: "Acceso abierto",
          descripcion: "Servicio de verificación de hechos de la Agencia EFE útil para trabajar alfabetización mediática en el aula.",
          directo: false,
          urlBase: "https://verifica.efe.com/"
        },
        {
          id: "ue-zona-aprendizaje",
          nombre: "Zona de aprendizaje de la Unión Europea",
          acceso: "Acceso abierto",
          descripcion: "Juegos, mapas y unidades didácticas oficiales sobre ciudadanía europea, democracia y valores comunes.",
          directo: false,
          urlBase: "https://learning-corner.learning.europa.eu/index_es"
        }
      ]
    }
  ];

  const ASISTIDOS_POR_TAB = {
    historia: ASISTIDOS_HISTORIA,
    bibliografia: ASISTIDOS_BIBLIOGRAFIA,
    arte: ASISTIDOS_ARTE,
    datos: ASISTIDOS_DATOS,
    rea: [
      { titulo: "1. Bancos públicos de REA (Geografía, Historia e Historia del Arte)", items: ASISTIDOS_REA[0].items },
      { titulo: "2. Portales institucionales para temas transversales", items: ASISTIDOS_TRANSVERSALES[0].items }
    ]
  };

  // ==================== CACHÉS Y ESTADO ====================

  const memCache = {
    eurostatCatalog: null,
    wbCatalog: null,
    unsdIndicators: null,
    ineOps: null,
    ineTablasPorQuery: new Map()
  };

  function fuenteDisponible(f) {
    if (!f.requiereProxy) return true;
    return Boolean(proxySalud.urlBase && proxySalud[f.requiereProxy]);
  }

  function fuentesDisponiblesTab(tabId) {
    return TABS_CONFIG[tabId].fuentes.filter(fuenteDisponible);
  }

  function crearEstadoPestana(tabId) {
    return {
      termino: "",
      anioDesde: "",
      anioHasta: "",
      idioma: "es",
      limite: 25,
      indicadorActivo: null,
      activas: new Set(TABS_CONFIG[tabId].fuentes.filter((f) => !f.requiereProxy).map((f) => f.id)),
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
      transversal: "Todos los ejes",
      ambito: "disc:Geografía e Historia (ESO)",
      tipoMaterial: "Todos",
      idiomaRea: "es",
      priorizarLicencia: true,
      consultaEditadaManual: false,
      consultaManualTexto: ""
    };
  }

  const estado = {
    tabActiva: "historia",
    buscando: false,
    cargandoMas: false,
    busquedaToken: 0,
    porPestana: {
      historia: crearEstadoPestana("historia"),
      bibliografia: crearEstadoPestana("bibliografia"),
      arte: crearEstadoPestana("arte"),
      datos: crearEstadoPestana("datos"),
      rea: crearEstadoPestana("rea")
    }
  };

  // ==================== REFERENCIAS DOM ====================

  const elTabs = Array.from(document.querySelectorAll(".btn-pestana"));
  const elTabPanel = document.getElementById("panel-resultados-general");
  const elForm = document.getElementById("form-busqueda");
  const elTermino = document.getElementById("campo-termino");
  const elLabelTermino = document.getElementById("label-campo-termino");
  const elBtnBuscar = document.getElementById("btn-buscar");
  const elTextoBtnBuscar = document.getElementById("texto-btn-buscar");

  const elEjemplosLista = document.getElementById("ejemplos-busqueda");
  const elDesplegableFiltros = document.getElementById("filtros-fuentes-desplegable");
  const elDesplegableTexto = document.getElementById("filtros-fuentes-texto");

  const elControlesRea = document.getElementById("controles-rea");
  const elReaAmbito = document.getElementById("rea-ambito");
  const elReaEtapa = document.getElementById("rea-etapa");
  const elReaTipo = document.getElementById("rea-tipo");
  const elReaIdioma = document.getElementById("rea-idioma");
  const elReaPriorizarLicencia = document.getElementById("rea-priorizar-licencia");
  const elReaConsultaConstruida = document.getElementById("rea-consulta-construida");
  const elBtnRegenerarRea = document.getElementById("btn-regenerar-consulta-rea");

  const elGrupoAnioDesde = document.getElementById("grupo-anio-desde");
  const elGrupoAnioHasta = document.getElementById("grupo-anio-hasta");
  const elAnioDesde = document.getElementById("campo-anio-desde");
  const elAnioHasta = document.getElementById("campo-anio-hasta");
  const elGrupoIdioma = document.getElementById("grupo-idioma");
  const elIdioma = document.getElementById("campo-idioma");
  const elLimite = document.getElementById("campo-limite");
  const elNotaTab = document.getElementById("nota-tab");
  const elEstadoPuente = document.getElementById("estado-puente");
  const elAvisoTopeMuseo = document.getElementById("aviso-tope-museo");
  const elFuentesCasillas = document.getElementById("fuentes-casillas");
  const elValidacion = document.getElementById("mensaje-validacion");

  const elAvisoCatalogoCurado = document.getElementById("aviso-catalogo-curado");
  const elTextoCatalogoCurado = document.getElementById("texto-catalogo-curado");
  const elEnlaceVerEnCatalogo = document.getElementById("enlace-ver-en-catalogo");

  const elPanelComparador = document.getElementById("panel-comparador");
  const elCompIndicador = document.getElementById("comp-indicador");
  const elCompFuente = document.getElementById("comp-fuente");
  const elCompAnioDesde = document.getElementById("comp-anio-desde");
  const elCompAnioHasta = document.getElementById("comp-anio-hasta");
  const elCompPaises = document.getElementById("comp-paises");
  const elCompEstado = document.getElementById("comp-estado");
  const elCompLienzoWrap = document.getElementById("comp-lienzo-wrap");
  const elCompGrafico = document.getElementById("comp-grafico");
  const elCompTablaWrap = document.getElementById("comp-tabla-wrap");
  const elCompTablaScroll = document.getElementById("comp-tabla-scroll");
  const elBtnCompLineas = document.getElementById("btn-comp-lineas");
  const elBtnCompBarras = document.getElementById("btn-comp-barras");
  const elBtnCompPng = document.getElementById("btn-comp-png");
  const elBtnCompCsv = document.getElementById("btn-comp-csv");
  const elBtnCompTabla = document.getElementById("btn-comp-tabla");
  const elBtnCompApa = document.getElementById("btn-comp-apa");
  const elCompAtribucion = document.getElementById("comp-atribucion");

  const elPanelEstados = document.getElementById("panel-estados");
  const elListaEstados = document.getElementById("lista-estados");
  const elSkeletonResultados = document.getElementById("skeleton-resultados");
  const elSeccionResultados = document.getElementById("seccion-resultados");

  const modalObra = document.getElementById("modal-obra");
  const elObraTitulo = document.getElementById("obra-titulo");
  const elObraImagen = document.getElementById("obra-imagen");
  const elObraBadges = document.getElementById("obra-badges");
  const elObraMeta = document.getElementById("obra-meta");
  const elObraResumen = document.getElementById("obra-resumen");
  const elObraApa = document.getElementById("obra-apa");
  const elObraEnlace = document.getElementById("obra-enlace");
  const elBtnObraCopiarApa = document.getElementById("btn-obra-copiar-apa");
  const elBtnCerrarObra = document.getElementById("btn-cerrar-obra");
  const elBtnCerrarObraPie = document.getElementById("btn-cerrar-obra-pie");
  let obraModalApaActual = "";
  let obraModalOrigenFoco = null;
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

  const elPanelAsistido = document.getElementById("panel-asistido");
  const elTituloAsistido = document.getElementById("titulo-asistido");
  const elDescripcionAsistido = document.getElementById("descripcion-asistido");
  const elConsultaPreparada = document.getElementById("texto-consulta-preparada");
  const elBtnCopiarConsulta = document.getElementById("btn-copiar-consulta");
  const elContenedorBloquesAsistidos = document.getElementById("contenedor-bloques-asistidos");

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

  async function ejecutarEnLotes(items, tamLote, fn) {
    const salida = [];
    for (let i = 0; i < items.length; i += tamLote) {
      const lote = items.slice(i, i + tamLote);
      const res = await Promise.all(lote.map(fn));
      salida.push(...res);
    }
    return salida;
  }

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
        params.disciplina || "",
        params.transversal || "",
        params.etapa || "",
        params.tipoMaterial || "",
        params.priorizarLicencia ? "oa1" : "oa0",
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
    if (err && err.codigoEstado === 503) return "pendiente de clave en puente";
    if (err && (err.codigoEstado === 429 || err.codigoEstado === 403 || err.codigoEstado === 410)) {
      return "bloqueada por CORS o límite de uso";
    }
    return "bloqueada por CORS o límite de uso";
  }

  // ==================== PUENTE CLOUDFLARE (/api/health) ====================

  function actualizarNotaPuente() {
    if (!proxySalud.urlBase) {
      elEstadoPuente.hidden = true;
      return;
    }
    const activos = [];
    if (proxySalud.core) activos.push("CORE");
    if (proxySalud.europeana) activos.push("Europeana");
    if (proxySalud.aemet) activos.push("AEMET");
    if (proxySalud.ine) activos.push("respaldo INE");
    if (activos.length) {
      elEstadoPuente.textContent = "Fuentes adicionales activas: " + activos.join(", ") + ".";
      elEstadoPuente.hidden = false;
    } else {
      elEstadoPuente.hidden = true;
    }
  }

  async function comprobarSaludProxy() {
    const base = String(PROXY_BASE_URL || "").trim().replace(/\/+$/, "");
    if (!base) {
      proxySalud.cargado = true;
      proxySalud.urlBase = "";
      return;
    }
    proxySalud.urlBase = base;
    try {
      const raw = sessionStorage.getItem(HEALTH_CACHE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && obj.base === base && Date.now() - obj.ts < HEALTH_CACHE_TTL_MS && obj.data) {
          aplicarSaludProxy(obj.data);
          return;
        }
      }
    } catch (_err) {
      // Ignorar errores de caché
    }
    try {
      const resp = await fetchConTimeout(base + "/api/health", PROXY_HEALTH_TIMEOUT_MS);
      if (!resp.ok) throw new Error("health HTTP " + resp.status);
      const data = await resp.json();
      aplicarSaludProxy(data);
      try {
        sessionStorage.setItem(HEALTH_CACHE_KEY, JSON.stringify({ base, ts: Date.now(), data }));
      } catch (_err) {}
    } catch (_err) {
      proxySalud.cargado = true;
      proxySalud.core = false;
      proxySalud.europeana = false;
      proxySalud.aemet = false;
      proxySalud.ine = false;
    }
  }

  function aplicarSaludProxy(data) {
    proxySalud.cargado = true;
    proxySalud.core = Boolean(data && data.core);
    proxySalud.europeana = Boolean(data && data.europeana);
    proxySalud.aemet = Boolean(data && data.aemet);
    proxySalud.ine = Boolean(data && data.ine);

    Object.keys(TABS_CONFIG).forEach((tabId) => {
      TABS_CONFIG[tabId].fuentes.forEach((f) => {
        if (f.requiereProxy && proxySalud[f.requiereProxy]) {
          estado.porPestana[tabId].activas.add(f.id);
        }
      });
    });

    actualizarNotaPuente();
    activarPestana(estado.tabActiva, true);
  }

  // ==================== CATÁLOGO CURADO (../data/recursos.json) ====================

  function resolverUrlCatalogo(url) {
    const raw = String(url || "").trim();
    if (!raw) return "../";
    if (/^\.\//.test(raw)) return "../" + raw.slice(2);
    return raw;
  }

  async function cargarCatalogoCurado() {
    if (catalogoCurado !== null) return catalogoCurado;
    try {
      const resp = await fetchConTimeout("../data/recursos.json", 6000, { cache: "no-cache" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      catalogoCurado = Array.isArray(data && data.recursos) ? data.recursos : [];
    } catch (_err) {
      catalogoCurado = [];
    }
    return catalogoCurado;
  }

  function buscarEnCatalogoCurado(termino) {
    const q = normalizarTexto(termino);
    if (!q || !Array.isArray(catalogoCurado) || !catalogoCurado.length) return [];
    const tokens = q.split(" ").filter((t) => t.length >= 3);
    return catalogoCurado.filter((r) => {
      const etiquetasTxt = Array.isArray(r.etiquetas) ? r.etiquetas.join(" ") : "";
      const pajar = normalizarTexto([r.titulo, r.descripcion, etiquetasTxt, r.disciplina, r.categoria, r.url].join(" "));
      if (pajar.includes(q)) return true;
      if (tokens.length >= 2) return tokens.every((t) => pajar.includes(t));
      return false;
    });
  }

  function renderizarCatalogoCurado(termino) {
    const limpio = String(termino || "").trim();
    if (!limpio) {
      elAvisoCatalogoCurado.hidden = true;
      return;
    }
    const coincidencias = buscarEnCatalogoCurado(limpio);
    if (!coincidencias.length) {
      elAvisoCatalogoCurado.hidden = true;
      return;
    }
    elAvisoCatalogoCurado.hidden = false;
    elTextoCatalogoCurado.textContent =
      coincidencias.length === 1
        ? "También hay 1 recurso en el catálogo del portal relacionado con «" + limpio + "»."
        : "También hay " + coincidencias.length + " recursos en el catálogo del portal relacionados con «" + limpio + "».";
    elEnlaceVerEnCatalogo.href = "../?q=" + encodeURIComponent(limpio);
  }

  // ==================== UTILIDADES DE CITACIÓN APA 7 ====================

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
        " [" + (item.licencia || "licencia por verificar") + "]. " + (item.museo || "") + "." +
        (enlace ? " " + enlace : "")
      ).replace(/\s+/g, " ").trim();
    }
    if (item.dominio === "estadistica" || item.dominio === "geopolitica") {
      if (item.tipoRegistro === "Base de datos estructurada") {
        return "Wikidata. (s. f.). " + item.titulo + " [base de datos estructurada]. Fundación Wikimedia." + (enlace ? " " + enlace : "");
      }
      const per = item.periodo || (item.anio ? String(item.anio) : "s. f.");
      const org = item.organismo || "Organismo oficial";
      const cod = item.codigoTabla ? " (" + item.codigoTabla + ")" : "";
      return (org + ". (" + per + "). " + item.titulo + cod + "." + (enlace ? " " + enlace : "")).replace(/\s+/g, " ").trim();
    }
    if (item.dominio === "rea" || item.dominio === "transversales") {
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
        accesoAbiertoTexto: esOA ? "Acceso abierto" : "Suscripción / consultar",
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
        ordenOriginal: offset + idx + 0.15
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
        ordenOriginal: baseOrd + idx + 0.25
      });
    });
    const hasMore = rawResults.length > 0 && (total === null ? rawResults.length === p.limite : page * p.limite < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarOpenAIRE(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const size = Math.min(p.limite, 25);
    const qs = new URLSearchParams({
      search: p.termino,
      type: "publication",
      pageSize: String(size),
      page: String(page)
    });
    if (p.anioDesde) qs.set("fromPublicationDate", p.anioDesde + "-01-01");
    if (p.anioHasta) qs.set("toPublicationDate", p.anioHasta + "-12-31");

    const resp = await fetchConTimeout("https://api.openaire.eu/graph/v2/researchProducts?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("OpenAIRE HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results : [];
    const total = data.header && typeof data.header.numFound === "number" ? data.header.numFound : null;
    const baseOrd = (page - 1) * size;
    const items = results.map((it, idx) => {
      const autores = (Array.isArray(it.authors) ? it.authors : [])
        .map((a) => (a && a.fullName ? String(a.fullName).trim() : ""))
        .filter(Boolean);
      const pids = Array.isArray(it.pids) ? it.pids : [];
      const doiObj = pids.find((pid) => pid && String(pid.scheme || "").toLowerCase() === "doi");
      const doi = doiObj ? normalizarDoi(doiObj.value) : "";
      const pubDate = String(it.publicationDate || "");
      const anio = /^\d{4}/.test(pubDate) ? Number(pubDate.slice(0, 4)) : null;
      const bestAcc = it.bestAccessRight || {};
      const esOA = String(bestAcc.label || "").toUpperCase() === "OPEN";
      let url = "";
      (Array.isArray(it.instances) ? it.instances : []).forEach((inst) => {
        if (!url && inst && Array.isArray(inst.urls) && inst.urls[0]) url = inst.urls[0];
        if (inst && inst.accessRight && String(inst.accessRight.label || "").toUpperCase() === "OPEN" && Array.isArray(inst.urls) && inst.urls[0]) {
          url = inst.urls[0];
        }
      });
      const desc = Array.isArray(it.descriptions) && it.descriptions[0] ? limpiarHtml(it.descriptions[0]) : "";
      return {
        id: "oaire-" + (it.id || baseOrd + idx),
        dominio: "bibliografia",
        fuentes: ["openaire"],
        tipoRegistro: "Producción científica europea",
        titulo: limpiarHtml(it.mainTitle || "Sin título"),
        autores,
        anio,
        publicacion: (it.container && it.container.name) || it.publisher || "OpenAIRE",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (OpenAIRE)" : "Acceso restringido / consultar",
        doi,
        doiOId: doi || String(it.id || ""),
        resumen: recortarTexto(desc, 300),
        url: url || (doi ? "https://doi.org/" + doi : "https://explore.openaire.eu/"),
        ordenOriginal: baseOrd + idx + 0.35
      };
    });
    const hasMore = results.length > 0 && (total === null ? results.length === size : page * size < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarHal(p, cursor) {
    const start = cursor ? Number(cursor) : 0;
    const rows = Math.min(p.limite, 25);

    async function pedirHal(conIdioma) {
      const qs = new URLSearchParams({
        q: p.termino,
        rows: String(rows),
        start: String(start),
        wt: "json",
        fl: "docid,title_s,authFullName_s,producedDateY_i,journalTitle_s,doiId_s,uri_s,fileMain_s,abstract_s,language_s,openAccess_bool"
      });
      qs.append("fq", "domain_s:0.shs");
      if (p.anioDesde || p.anioHasta) {
        qs.append("fq", "producedDateY_i:[" + (p.anioDesde || "*") + " TO " + (p.anioHasta || "*") + "]");
      }
      if (conIdioma && p.idioma === "es") {
        qs.append("fq", "language_s:es");
      }
      const resp = await fetchConTimeout("https://api.archives-ouvertes.fr/search/?" + qs.toString(), TIMEOUT_MS);
      if (!resp.ok) {
        const e = new Error("HAL-SHS HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      return resp.json();
    }

    let data = await pedirHal(p.idioma === "es");
    let respObj = data && data.response ? data.response : {};
    let docs = Array.isArray(respObj.docs) ? respObj.docs : [];
    if (!docs.length && p.idioma === "es" && start === 0) {
      data = await pedirHal(false);
      respObj = data && data.response ? data.response : {};
      docs = Array.isArray(respObj.docs) ? respObj.docs : [];
    }

    const total = typeof respObj.numFound === "number" ? respObj.numFound : null;
    const items = docs.map((d, idx) => {
      const tit = Array.isArray(d.title_s) ? d.title_s[0] : d.title_s;
      const absRaw = Array.isArray(d.abstract_s) ? d.abstract_s[0] : d.abstract_s;
      const doi = normalizarDoi(d.doiId_s || "");
      const esOA = Boolean(d.openAccess_bool || d.fileMain_s);
      return {
        id: "hal-" + (d.docid || start + idx),
        dominio: "bibliografia",
        fuentes: ["hal"],
        tipoRegistro: "Archivo abierto SHS",
        titulo: limpiarHtml(tit || "Sin título"),
        autores: Array.isArray(d.authFullName_s) ? d.authFullName_s : [],
        anio: d.producedDateY_i ? Number(d.producedDateY_i) : null,
        publicacion: d.journalTitle_s || "HAL Archives Ouvertes",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (HAL)" : "Referencia HAL",
        doi,
        doiOId: doi || String(d.docid || ""),
        resumen: recortarTexto(limpiarHtml(absRaw || ""), 300),
        url: d.fileMain_s || d.uri_s || "",
        ordenOriginal: start + idx + 0.45
      };
    });
    const nextStart = start + docs.length;
    const hasMore = docs.length > 0 && (total === null ? docs.length === rows : nextStart < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextStart : null, hasMore, bloqueUnico: false };
  }

  async function consultarZenodo(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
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
        ordenOriginal: baseOrd + idx + 0.55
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

  async function consultarCoreProxy(p, cursor) {
    if (!proxySalud.urlBase || !proxySalud.core) {
      const e = new Error("CORE requiere puente activo");
      e.codigoEstado = 503;
      throw e;
    }
    const offset = cursor ? Number(cursor) : 0;
    const qs = new URLSearchParams({
      q: p.termino,
      limit: String(Math.min(p.limite, 25)),
      offset: String(offset)
    });
    if (p.anioDesde) qs.set("yearFrom", p.anioDesde);
    if (p.anioHasta) qs.set("yearTo", p.anioHasta);

    const resp = await fetchConTimeout(proxySalud.urlBase + "/api/core?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("CORE HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results : [];
    const total = typeof data.totalHits === "number" ? data.totalHits : null;
    const items = results.map((w, idx) => {
      const doi = normalizarDoi(w.doi || "");
      const autores = Array.isArray(w.authors) ? w.authors : [];
      const esOA = Boolean(w.isOa || w.downloadUrl);
      return {
        id: "core-" + (w.id || offset + idx),
        dominio: "bibliografia",
        fuentes: ["core"],
        viaPuente: true,
        tipoRegistro: "Acceso abierto (CORE)",
        titulo: limpiarHtml(w.title || "Sin título"),
        autores,
        anio: w.yearPublished ? Number(w.yearPublished) : null,
        publicacion: w.journal || w.publisher || "CORE",
        accesoAbierto: esOA,
        accesoAbiertoTexto: esOA ? "Acceso abierto (CORE)" : "Consultar en CORE",
        doi,
        doiOId: doi || String(w.id || ""),
        resumen: recortarTexto(limpiarHtml(w.abstract || ""), 300),
        url: w.downloadUrl || w.url || (doi ? "https://doi.org/" + doi : "https://core.ac.uk/"),
        ordenOriginal: offset + idx + 0.72
      };
    });
    const nextOff = offset + results.length;
    const hasMore = results.length > 0 && (total === null ? results.length === Math.min(p.limite, 25) : nextOff < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextOff : null, hasMore, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑA 2: ARCHIVOS Y TERRITORIO ====================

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

  async function consultarDatosGobArch(p, cursor) {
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
        id: "dg-arch-" + page + "-" + idx + "-" + urlFinal,
        dominio: "historia",
        fuentes: ["datosgob_arch"],
        tipoRegistro: "Datos abiertos de España",
        titulo,
        autores: [pubRaw || "datos.gob.es"],
        anio: fechaMod ? Number(fechaMod.slice(0, 4)) : null,
        publicacion: "Catálogo Nacional de Datos Abiertos",
        accesoAbierto: true,
        accesoAbiertoTexto: "Datos abiertos públicos",
        doi: "",
        doiOId: cod,
        resumen: desc,
        url: urlFinal,
        ordenOriginal: baseOrd + idx + 0.1
      };
    });
    const hasMore = Boolean(resObj.next) && rawItems.length > 0;
    return { items, totalEstimado: null, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarWikidata(p, cursor, fuenteId, dominio) {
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
      id: "wd-" + fuenteId + "-" + ent.id,
      dominio: dominio || "archivos",
      fuentes: [fuenteId || "wikidata"],
      tipoRegistro: "Base de datos estructurada",
      organismo: "Wikidata",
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
      ordenOriginal: offset + idx + 0.25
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
        dominio: "historia",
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
        ordenOriginal: offset + idx + 0.45
      };
    });
    const nextOff = data.continue && typeof data.continue.sroffset === "number" ? data.continue.sroffset : null;
    return { items, totalEstimado: total, nextCursor: nextOff, hasMore: nextOff !== null && lista.length > 0, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑA 3 Y 4: ESTADÍSTICA, CLIMA Y GEOPOLÍTICA ====================

  function traducirTermino(termino, diccionario) {
    const t = normalizarTexto(termino);
    for (const [es, en] of Object.entries(diccionario)) {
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
    const qEn = traducirTermino(p.termino, ES_EN_ESTADISTICA);
    const qEs = normalizarTexto(p.termino);
    const allMatches = [];
    for (const item of memCache.eurostatCatalog) {
      const lbl = String(item.label || "");
      const code = (item.extension && item.extension.id) || "";
      const hay = normalizarTexto(lbl + " " + code);
      if (hay.includes(qEn) || hay.includes(qEs)) allMatches.push({ lbl, code });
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
    return { items, totalEstimado: allMatches.length, nextCursor: nextOff < allMatches.length ? nextOff : null, hasMore: nextOff < allMatches.length, bloqueUnico: false };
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
      ordenOriginal: offset + idx + 0.2
    }));
    const nextOff = offset + slice.length;
    return { items, totalEstimado: matches.length, nextCursor: nextOff < matches.length ? nextOff : null, hasMore: nextOff < matches.length, bloqueUnico: false };
  }

  async function consultarUnsdSdg(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    if (!memCache.unsdIndicators) {
      const resp = await fetchConTimeout("https://unstats.un.org/sdgapi/v1/sdg/Indicator/List", TIMEOUT_MS);
      if (!resp.ok) {
        const e = new Error("UNSD HTTP " + resp.status);
        e.codigoEstado = resp.status;
        throw e;
      }
      const d = await resp.json();
      memCache.unsdIndicators = Array.isArray(d) ? d : [];
    }
    const baseTerm = p.termino;
    const qEn = traducirTermino(baseTerm, ES_EN_ESTADISTICA);
    const qEs = normalizarTexto(baseTerm);
    const matches = memCache.unsdIndicators.filter((it) => {
      const hay = normalizarTexto((it.code || "") + " " + (it.description || "") + " goal " + (it.goal || ""));
      return hay.includes(qEn) || hay.includes(qEs);
    });
    const slice = matches.slice(offset, offset + p.limite);

    // En la tanda inicial, consultar el último dato para España (areaCode=724) en los 2 primeros indicadores
    const datosEspana = new Map();
    if (offset === 0 && slice.length > 0) {
      await Promise.all(
        slice.slice(0, 2).map(async (ind) => {
          try {
            const urlD = "https://unstats.un.org/sdgapi/v1/sdg/Indicator/Data?indicator=" + encodeURIComponent(ind.code) + "&areaCode=724&pageSize=10";
            const r = await fetchConTimeout(urlD, 6000);
            if (!r.ok) return;
            const jd = await r.json();
            const rows = Array.isArray(jd && jd.data) ? jd.data : [];
            const validas = rows.filter((x) => x.value !== null && x.value !== undefined && x.timePeriodStart);
            if (!validas.length) return;
            validas.sort((a, b) => Number(b.timePeriodStart) - Number(a.timePeriodStart));
            const u = validas[0];
            datosEspana.set(ind.code, "España (" + u.timePeriodStart + "): " + u.value);
          } catch (_err) {
            // Ignorar si un indicador no devuelve serie nacional directa
          }
        })
      );
    }

    const items = slice.map((it, idx) => ({
      id: "unsd-" + it.code,
      dominio: "estadistica",
      fuentes: ["unsd"],
      tipoRegistro: "Indicador ODS",
      organismo: "ONU (UNSD)",
      codigoTabla: "ODS " + (it.goal || "") + " · Ind. " + (it.code || ""),
      titulo: it.description || it.code,
      periodo: "Agenda 2030",
      anio: null,
      ultimoDato: datosEspana.get(it.code) || "",
      accesoAbierto: true,
      accesoAbiertoTexto: "Datos abiertos (ONU SDG)",
      autores: ["Naciones Unidas (UNSD)"],
      publicacion: "UN Global SDG Database",
      resumen: "Indicador oficial del objetivo " + (it.goal || "") + ", meta " + (it.target || "") + ". Consulta los datos de España (código 724) y comparativas internacionales.",
      url: "https://unstats.un.org/sdgs/dataportal/database",
      doi: "",
      doiOId: it.code,
      ordenOriginal: offset + idx + 0.3
    }));
    const nextOff = offset + slice.length;
    return { items, totalEstimado: matches.length, nextCursor: nextOff < matches.length ? nextOff : null, hasMore: nextOff < matches.length, bloqueUnico: false };
  }

  async function fetchIneJson(ruta) {
    const directa = "https://servicios.ine.es/wstempus/js/ES/" + ruta;
    if (proxySalud.urlBase && proxySalud.ine) {
      try {
        const rp = await fetchConTimeout(proxySalud.urlBase + "/api/ine/" + ruta, TIMEOUT_MS);
        if (rp.ok) return await rp.json();
      } catch (_err) {
        // Reintento directo al INE si el puente no responde
      }
    }
    const resp = await fetchConTimeout(directa, TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("INE HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    return resp.json();
  }

  async function consultarIne(p, cursor) {
    const offset = cursor ? Number(cursor) : 0;
    if (!memCache.ineOps) {
      memCache.ineOps = await fetchIneJson("OPERACIONES_DISPONIBLES");
    }
    const qBase = p.termino;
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
          fetchIneJson("TABLAS_OPERACION/" + op.Id)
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
      viaPuente: Boolean(proxySalud.urlBase && proxySalud.ine),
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
      ordenOriginal: offset + idx + 0.45
    }));
    const nextOff = offset + slice.length;
    return { items, totalEstimado: allTablas.length, nextCursor: nextOff < allTablas.length ? nextOff : null, hasMore: nextOff < allTablas.length, bloqueUnico: false };
  }

  async function consultarAemetProxy(p) {
    if (!proxySalud.urlBase || !proxySalud.aemet) {
      const e = new Error("AEMET requiere puente activo");
      e.codigoEstado = 503;
      throw e;
    }
    const qs = new URLSearchParams({
      modo: "estaciones",
      q: p.termino,
      limit: String(Math.min(p.limite, 25))
    });
    const resp = await fetchConTimeout(proxySalud.urlBase + "/api/aemet?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("AEMET HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const estaciones = Array.isArray(data.estaciones) ? data.estaciones : [];
    const items = estaciones.map((est, idx) => ({
      id: "aemet-" + est.indicativo,
      dominio: "estadistica",
      fuentes: ["aemet"],
      viaPuente: true,
      esEstacionAemet: true,
      idema: est.indicativo,
      provincia: est.provincia || "",
      altitud: est.altitud || "",
      tipoRegistro: "Estación climatológica AEMET",
      organismo: "AEMET",
      codigoTabla: "IDEMA " + est.indicativo,
      titulo: (est.nombre || est.indicativo) + (est.provincia ? " (" + est.provincia + ")" : ""),
      periodo: "Valores normales climatológicos (1991–2020 / serie disponible)",
      anio: null,
      ultimoDato: "Altitud: " + (est.altitud || "—") + " m · Lat: " + (est.latitud || "—") + " · Lon: " + (est.longitud || "—"),
      accesoAbierto: true,
      accesoAbiertoTexto: "Datos abiertos (AEMET)",
      autores: ["Agencia Estatal de Meteorología"],
      publicacion: "AEMET OpenData",
      resumen: "Pulsa el botón inferior para recuperar los 12 meses de temperaturas medias y precipitación y preparar un climograma de aula.",
      url: "https://www.aemet.es/es/serviciosclimaticos/datosclimatologicos/valoresclimatologicos",
      doi: "",
      doiOId: "AEMET-" + est.indicativo,
      ordenOriginal: idx + 0.55
    }));
    return { items, totalEstimado: typeof data.total === "number" ? data.total : items.length, nextCursor: null, hasMore: false, bloqueUnico: true };
  }

  async function cargarNormalesAemet(idema, contenedor) {
    if (!proxySalud.urlBase || !proxySalud.aemet) return;
    contenedor.innerHTML = "";
    contenedor.appendChild(crearEl("p", "aemet-nota-normales", "Consultando valores normales mensuales en AEMET…"));
    try {
      const resp = await fetchConTimeout(
        proxySalud.urlBase + "/api/aemet?modo=normales&idema=" + encodeURIComponent(idema),
        TIMEOUT_MS
      );
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const filas = Array.isArray(data.normales) ? data.normales : [];
      if (!filas.length) {
        contenedor.innerHTML = "";
        contenedor.appendChild(crearEl("p", "aemet-nota-normales", "Esta estación no dispone de serie de valores normales en AEMET OpenData. Prueba con una estación sinóptica principal (por ejemplo, Murcia/Alcantarilla o San Javier)."));
        return;
      }
      const meses = ["E", "F", "M", "A", "My", "Jn", "Jl", "Ag", "S", "O", "N", "D", "Año"];
      const porMes = new Map();
      filas.forEach((f) => {
        const m = Number(f.mes);
        if (Number.isFinite(m)) porMes.set(m, f);
      });
      const wrap = crearEl("div", "aemet-tabla-scroll");
      const table = crearEl("table", "aemet-tabla");
      const thead = document.createElement("thead");
      const hr = document.createElement("tr");
      hr.appendChild(crearEl("th", "", "Variable"));
      meses.forEach((m) => hr.appendChild(crearEl("th", "", m)));
      thead.appendChild(hr);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      const filaT = document.createElement("tr");
      filaT.appendChild(crearEl("td", "", "Temp. media (°C)"));
      const filaP = document.createElement("tr");
      filaP.appendChild(crearEl("td", "", "Precip. (mm)"));
      for (let m = 1; m <= 13; m += 1) {
        const obj = porMes.get(m) || {};
        const tmRaw = obj.tm_mes_md !== undefined && obj.tm_mes_md !== null && obj.tm_mes_md !== ""
          ? obj.tm_mes_md
          : obj.tm_mes;
        const prRaw = obj.p_mes_md !== undefined && obj.p_mes_md !== null && obj.p_mes_md !== ""
          ? obj.p_mes_md
          : obj.p_mes;
        const tm = tmRaw !== undefined && tmRaw !== null && tmRaw !== "" ? String(tmRaw).replace(".", ",") : "—";
        const pr = prRaw !== undefined && prRaw !== null && prRaw !== "" ? String(prRaw).replace(".", ",") : "—";
        filaT.appendChild(crearEl("td", "", tm));
        filaP.appendChild(crearEl("td", "", pr));
      }
      tbody.append(filaT, filaP);
      table.appendChild(tbody);
      wrap.appendChild(table);

      contenedor.innerHTML = "";
      contenedor.appendChild(wrap);
      contenedor.appendChild(crearEl("p", "aemet-nota-normales", "Fuente: AEMET OpenData (estación " + idema + "). Valores convertidos a UTF-8 en el puente gratuito."));
    } catch (_err) {
      contenedor.innerHTML = "";
      contenedor.appendChild(crearEl("p", "aemet-nota-normales", "No se pudieron recuperar los valores normales de esta estación."));
    }
  }

  // ==================== CONECTORES PESTAÑA 5: ARTE, FOTOGRAFÍA Y CINE ====================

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
          ordenOriginal: baseOrd + idx + 0.12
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
          ordenOriginal: skip + idx + 0.24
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
          ordenOriginal: baseOrd + idx + 0.36
        };
      });
    const hasMore = pages !== null ? page < pages : items.length === p.limite;
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarWikidataArte(p) {
    const limpio = String(p.termino || "").replace(/["\\{}<>]/g, " ").replace(/\s+/g, " ").trim();
    if (!limpio) {
      return { items: [], totalEstimado: 0, nextCursor: null, hasMore: false, bloqueUnico: true };
    }
    const limite = Math.min(p.limite, 25);
    const sparql = [
      "SELECT DISTINCT ?item ?itemLabel ?creatorLabel ?colLabel ?inception ?img ?whcId WHERE {",
      "  SERVICE wikibase:mwapi {",
      '    bd:serviceParam wikibase:endpoint "www.wikidata.org";',
      '                    wikibase:api "Search";',
      '                    mwapi:srsearch "' + limpio + ' haswbstatement:P195=Q160112|P276=Q19675|P195=Q3044768|P1435=Q9259";',
      '                    mwapi:srlimit "' + limite + '".',
      "    ?item wikibase:apiOutputItem mwapi:title.",
      "  }",
      "  OPTIONAL { ?item wdt:P170 ?creator. }",
      "  OPTIONAL { ?item wdt:P195 ?col. }",
      "  OPTIONAL { ?item wdt:P571 ?inception. }",
      "  OPTIONAL { ?item wdt:P18 ?img. }",
      "  OPTIONAL { ?item wdt:P757 ?whcId. }",
      '  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }',
      "} LIMIT " + limite
    ].join("\n");

    const resp = await fetchConTimeout(
      "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(sparql),
      TIMEOUT_MS
    );
    if (!resp.ok) {
      const e = new Error("Wikidata SPARQL HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const bindings = (data && data.results && Array.isArray(data.results.bindings)) ? data.results.bindings : [];
    const vistos = new Set();
    const items = [];
    bindings.forEach((b, idx) => {
      const uri = b.item && b.item.value ? b.item.value : "";
      const qid = uri.split("/").pop();
      if (!qid || vistos.has(qid)) return;
      vistos.add(qid);

      const whcId = b.whcId && b.whcId.value ? b.whcId.value : "";
      const colRaw = b.colLabel && b.colLabel.value ? b.colLabel.value : "";
      const museo = whcId ? "UNESCO (Patrimonio Mundial)" : (colRaw || "Museo del Prado / Louvre / UNESCO");
      const rawImg = b.img && b.img.value ? b.img.value : "";
      const miniatura = rawImg
        ? rawImg.replace(/^http:\/\//i, "https://") + (rawImg.includes("?") ? "&width=400" : "?width=400")
        : "";
      const inc = b.inception && b.inception.value ? String(b.inception.value) : "";
      const anioM = inc.match(/^\d{3,4}/);
      const urlOficial = whcId ? "https://whc.unesco.org/es/list/" + encodeURIComponent(whcId) : uri;

      items.push({
        id: "wda-" + qid,
        dominio: "arte",
        fuentes: ["wikidata_arte"],
        tipoRegistro: "Pasarela patrimonial",
        titulo: (b.itemLabel && b.itemLabel.value) || qid,
        autores: [b.creatorLabel && b.creatorLabel.value ? b.creatorLabel.value : (whcId ? "UNESCO" : "Autoría por verificar")],
        datacion: anioM ? anioM[0] : "",
        anio: anioM ? Number(anioM[0]) : null,
        museo,
        publicacion: "Wikidata SPARQL (datos estructurados)",
        licencia: "Metadatos CC0 · verificar imagen",
        accesoAbierto: true,
        accesoAbiertoTexto: "CC0 (Wikidata)",
        miniatura,
        url: urlOficial,
        doi: "",
        doiOId: qid + (whcId ? " · WHC " + whcId : ""),
        resumen: whcId
          ? "Sitio inscrito en la Lista del Patrimonio Mundial de la UNESCO (ficha enlazada)."
          : "Registro catalográfico estructurado vinculado al Museo del Prado o al Museo del Louvre.",
        ordenOriginal: idx + 0.44
      });
    });
    return { items, totalEstimado: items.length, nextCursor: null, hasMore: false, bloqueUnico: true };
  }

  async function consultarInternetArchiveArte(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const rows = Math.min(p.limite, 25);
    const q = "(" + p.termino + ") AND mediatype:(image OR movies)";
    const qs = new URLSearchParams({
      q,
      rows: String(rows),
      page: String(page),
      output: "json"
    });
    ["identifier", "title", "creator", "date", "mediatype", "description", "licenseurl"].forEach((fl) => qs.append("fl[]", fl));
    const resp = await fetchConTimeout("https://archive.org/advancedsearch.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Internet Archive HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const rObj = data && data.response ? data.response : {};
    const docs = Array.isArray(rObj.docs) ? rObj.docs : [];
    const total = typeof rObj.numFound === "number" ? rObj.numFound : null;
    const baseOrd = (page - 1) * rows;
    const items = docs.map((d, idx) => {
      const id = String(d.identifier || "");
      const fecha = String(Array.isArray(d.date) ? d.date[0] : (d.date || ""));
      const anioM = fecha.match(/\d{4}/);
      const creador = Array.isArray(d.creator) ? d.creator[0] : (d.creator || "Internet Archive");
      const tipo = d.mediatype === "movies" ? "Cine / metraje histórico" : "Fotografía / imagen de archivo";
      const descRaw = Array.isArray(d.description) ? d.description.join(" ") : (d.description || "");
      const lic = String(d.licenseurl || "Revisar licencia en Internet Archive");
      const esLibre = /creativecommons\.org|publicdomain/i.test(lic);
      return {
        id: "ia-" + id,
        dominio: "arte",
        fuentes: ["archive_arte"],
        tipoRegistro: tipo,
        titulo: limpiarHtml(Array.isArray(d.title) ? d.title[0] : (d.title || id || "Documento sin título")),
        autores: [limpiarHtml(creador)],
        datacion: anioM ? anioM[0] : "",
        anio: anioM ? Number(anioM[0]) : null,
        museo: "Internet Archive",
        publicacion: tipo,
        licencia: esLibre ? "Acceso abierto / CC" : "Consultar derechos",
        accesoAbierto: esLibre,
        accesoAbiertoTexto: esLibre ? "Acceso abierto" : "Consultar en origen",
        miniatura: id ? "https://archive.org/services/img/" + encodeURIComponent(id) : "",
        url: id ? "https://archive.org/details/" + encodeURIComponent(id) : "https://archive.org/",
        doi: "",
        doiOId: id,
        resumen: recortarTexto(limpiarHtml(descRaw), 240),
        ordenOriginal: baseOrd + idx + 0.56
      };
    });
    const hasMore = docs.length > 0 && (total === null ? docs.length === rows : page * rows < total);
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
          ordenOriginal: offset + idx + 0.65
        };
      });
    const nextOff = data.continue && typeof data.continue.gsroffset === "number" ? data.continue.gsroffset : null;
    return { items, totalEstimado: null, nextCursor: nextOff, hasMore: nextOff !== null, bloqueUnico: false };
  }

  async function consultarInternetArchiveHistoria(p, cursor) {
    const page = cursor ? Number(cursor) : 1;
    const rows = Math.min(p.limite, 25);
    let q = "(" + p.termino + ") AND mediatype:(texts OR image)";
    if (p.anioDesde || p.anioHasta) {
      q += " AND year:[" + (p.anioDesde || "*") + " TO " + (p.anioHasta || "*") + "]";
    }
    const qs = new URLSearchParams({
      q,
      rows: String(rows),
      page: String(page),
      output: "json"
    });
    ["identifier", "title", "creator", "date", "mediatype", "description", "licenseurl"].forEach((fl) => qs.append("fl[]", fl));
    const resp = await fetchConTimeout("https://archive.org/advancedsearch.php?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Internet Archive HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const rObj = data && data.response ? data.response : {};
    const docs = Array.isArray(rObj.docs) ? rObj.docs : [];
    const total = typeof rObj.numFound === "number" ? rObj.numFound : null;
    const baseOrd = (page - 1) * rows;
    const items = docs.map((d, idx) => {
      const id = String(d.identifier || "");
      const fecha = String(Array.isArray(d.date) ? d.date[0] : (d.date || ""));
      const anioM = fecha.match(/\d{4}/);
      const creador = Array.isArray(d.creator) ? d.creator[0] : (d.creator || "Internet Archive");
      const tipo = d.mediatype === "image" ? "Imagen / documento gráfico" : "Documento histórico / texto";
      const descRaw = Array.isArray(d.description) ? d.description.join(" ") : (d.description || "");
      const lic = String(d.licenseurl || "Revisar licencia en Internet Archive");
      const esLibre = /creativecommons\.org|publicdomain/i.test(lic);
      return {
        id: "iah-" + id,
        dominio: "historia",
        fuentes: ["archive_hist"],
        tipoRegistro: tipo,
        titulo: limpiarHtml(Array.isArray(d.title) ? d.title[0] : (d.title || id || "Documento sin título")),
        autores: [limpiarHtml(creador)],
        datacion: anioM ? anioM[0] : "",
        anio: anioM ? Number(anioM[0]) : null,
        publicacion: "Internet Archive",
        licencia: esLibre ? "Acceso abierto / CC" : "Consultar derechos",
        accesoAbierto: esLibre,
        accesoAbiertoTexto: esLibre ? "Acceso abierto" : "Consultar en origen",
        miniatura: id ? "https://archive.org/services/img/" + encodeURIComponent(id) : "",
        url: id ? "https://archive.org/details/" + encodeURIComponent(id) : "https://archive.org/",
        doi: "",
        doiOId: id,
        resumen: recortarTexto(limpiarHtml(descRaw), 260),
        ordenOriginal: baseOrd + idx + 0.15
      };
    });
    const hasMore = docs.length > 0 && (total === null ? docs.length === rows : page * rows < total);
    return { items, totalEstimado: total, nextCursor: hasMore ? page + 1 : null, hasMore, bloqueUnico: false };
  }

  async function consultarCommonsHistoria(p, cursor) {
    const res = await consultarCommons({ termino: p.termino, limite: p.limite }, cursor);
    res.items = res.items.map((it) => Object.assign({}, it, {
      id: "cmh-" + it.id,
      dominio: "historia",
      fuentes: ["commons_hist"],
      tipoRegistro: "Archivo histórico / multimedia",
      publicacion: "Wikimedia Commons"
    }));
    return res;
  }

  async function consultarEuropeanaProxy(p, cursor, fuenteIdOpcional, dominioOpcional) {
    const fuenteId = fuenteIdOpcional || "europeana";
    const dominio = dominioOpcional || "arte";
    if (!proxySalud.urlBase || !proxySalud.europeana) {
      const e = new Error("Europeana requiere puente activo");
      e.codigoEstado = 503;
      throw e;
    }
    const start = cursor ? Number(cursor) : 1;
    const rows = Math.min(p.limite, 25);
    const qs = new URLSearchParams({
      q: p.termino,
      rows: String(rows),
      start: String(start)
    });
    const resp = await fetchConTimeout(proxySalud.urlBase + "/api/europeana?" + qs.toString(), TIMEOUT_MS);
    if (!resp.ok) {
      const e = new Error("Europeana HTTP " + resp.status);
      e.codigoEstado = resp.status;
      throw e;
    }
    const data = await resp.json();
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const total = typeof data.totalResults === "number" ? data.totalResults : null;
    const items = rawItems.map((it, idx) => {
      const lic = it.rights || "Consultar licencia";
      const esLibre = /creativecommons\.org|publicdomain/i.test(lic);
      const anioM = String(it.year || "").match(/\d{4}/);
      return {
        id: (dominio === "historia" ? "eurh-" : "eur-") + (it.id || start + idx),
        dominio,
        fuentes: [fuenteId],
        viaPuente: true,
        tipoRegistro: it.type || "Patrimonio europeo",
        titulo: limpiarHtml(it.title || "Sin título"),
        autores: it.creator ? [limpiarHtml(it.creator)] : [it.dataProvider || "Europeana"],
        datacion: anioM ? anioM[0] : "",
        anio: anioM ? Number(anioM[0]) : null,
        museo: it.dataProvider || "Europeana",
        publicacion: it.dataProvider || it.type || "Europeana",
        licencia: esLibre ? "Abierto / Creative Commons" : "Consultar derechos",
        accesoAbierto: esLibre,
        accesoAbiertoTexto: esLibre ? "Abierto / CC" : "Consultar en origen",
        miniatura: it.preview || "",
        url: it.url || "https://www.europeana.eu/es",
        doi: "",
        doiOId: String(it.id || ""),
        resumen: recortarTexto(limpiarHtml(it.description || ""), 220),
        ordenOriginal: start + idx + (dominio === "historia" ? 0.05 : 0.72)
      };
    });
    const nextStart = start + rawItems.length;
    const hasMore = rawItems.length > 0 && (total === null ? rawItems.length === rows : nextStart <= total);
    return { items, totalEstimado: total, nextCursor: hasMore ? nextStart : null, hasMore, bloqueUnico: false };
  }

  // ==================== CONECTORES PESTAÑAS 6 Y 7: REA Y TEMAS TRANSVERSALES ====================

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
    if (s.ambito && s.ambito.startsWith("eje:")) {
      const eje = s.ambito.slice(4);
      partesBool.push('"' + eje + '"');
      partesSimple.push(TRANSVERSAL_KW[eje] || eje);
    } else {
      const disc = (s.ambito && s.ambito.startsWith("disc:")) ? s.ambito.slice(5) : (s.disciplina || "Geografía e Historia (ESO)");
      const discLimpia = disc.replace(/\s*\(ESO\)/i, "").trim();
      partesBool.push('"' + disc + '"');
      partesSimple.push(discLimpia);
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
    const ambito = p.ambito || "";
    const esEje = ambito.startsWith("eje:");
    const disc = esEje
      ? "Temas transversales"
      : (ambito.startsWith("disc:") ? ambito.slice(5) : (p.disciplina || "Geografía e Historia (ESO)"));
    const tema = esEje ? ambito.slice(4) : "Todos los ejes";
    return {
      disciplinaAmbito: disc,
      etapa: p.etapa || "Todas las etapas",
      temaTransversal: tema,
      tipoMaterial: p.tipoMaterial || "Todos"
    };
  }

  async function consultarOpenAlexRea(p, cursor, fuenteIdOpcional, dominioOpcional) {
    const fuenteId = fuenteIdOpcional || "openalex_rea";
    const dominio = dominioOpcional || "rea";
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
      const baseFb = ped.temaTransversal && ped.temaTransversal !== "Todos los ejes"
        ? (TRANSVERSAL_KW[ped.temaTransversal] || "educación").split(" ")[0]
        : (ped.disciplinaAmbito ? ped.disciplinaAmbito.replace(/\s*\(ESO\)/i, "") : "educación");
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
        id: (dominio === "transversales" ? "oa-tr-" : "oa-rea-") + (w.id ? w.id.split("/").pop() : baseOrd + idx),
        dominio,
        fuentes: [fuenteId],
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

  async function consultarZenodoRea(p, cursor, fuenteIdOpcional, dominioOpcional) {
    const fuenteId = fuenteIdOpcional || "zenodo_rea";
    const dominio = dominioOpcional || "rea";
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
        id: (dominio === "transversales" ? "zen-tr-" : "zen-rea-") + (h.id || baseOrd + idx),
        dominio,
        fuentes: [fuenteId],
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

  async function consultarMediaWikiRea(p, cursor, host, fuenteId, prefijoId, nombreInst, dominioOpcional) {
    const dominio = dominioOpcional || "rea";
    const offset = cursor ? Number(cursor) : 0;
    const ped = obtenerMetaPedagogica(p);
    const termCorto = (p.termino && p.termino.trim())
      ? p.termino.trim()
      : (ped.temaTransversal && ped.temaTransversal !== "Todos los ejes"
        ? (TRANSVERSAL_KW[ped.temaTransversal] || ped.temaTransversal)
        : (ped.disciplinaAmbito || "Historia").replace(/\s*\(ESO\)/i, ""));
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
        dominio,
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

  async function consultarCommonsRea(p, cursor, fuenteIdOpcional, dominioOpcional) {
    const fuenteId = fuenteIdOpcional || "commons_rea";
    const dominio = dominioOpcional || "rea";
    const ped = obtenerMetaPedagogica(p);
    const termGraf = (p.termino && p.termino.trim())
      ? p.termino.trim()
      : (ped.temaTransversal && ped.temaTransversal !== "Todos los ejes"
        ? (TRANSVERSAL_KW[ped.temaTransversal] || ped.temaTransversal)
        : (ped.disciplinaAmbito || "Historia").replace(/\s*\(ESO\)/i, ""));
    const res = await consultarCommons({ termino: termGraf, limite: p.limite }, cursor);
    res.items = res.items.map((it) => Object.assign({}, it, {
      id: (dominio === "transversales" ? "cmt-" : "cmr-") + it.id,
      dominio,
      fuentes: [fuenteId],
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
    openaire: consultarOpenAIRE,
    hal: consultarHal,
    zenodo: consultarZenodo,
    openlibrary: consultarOpenLibrary,
    core: consultarCoreProxy,
    europeana_hist: (p, c) => consultarEuropeanaProxy(p, c, "europeana_hist", "historia"),
    archive_hist: consultarInternetArchiveHistoria,
    commons_hist: consultarCommonsHistoria,
    datosgob_arch: consultarDatosGobArch,
    wikidata: (p, c) => consultarWikidata(p, c, "wikidata", "historia"),
    wikipedia: consultarWikipedia,
    eurostat: consultarEurostat,
    worldbank: consultarBancoMundial,
    unsd: consultarUnsdSdg,
    ine: consultarIne,
    aemet: consultarAemetProxy,
    wikidata_geo: (p, c) => consultarWikidata(p, c, "wikidata_geo", "geopolitica"),
    met: consultarMet,
    aic: consultarAic,
    cleveland: consultarCleveland,
    vam: consultarVam,
    wikidata_arte: consultarWikidataArte,
    archive_arte: consultarInternetArchiveArte,
    commons: consultarCommons,
    europeana: (p, c) => consultarEuropeanaProxy(p, c, "europeana", "arte"),
    openalex_rea: (p, c) => consultarOpenAlexRea(p, c, "openalex_rea", "rea"),
    zenodo_rea: (p, c) => consultarZenodoRea(p, c, "zenodo_rea", "rea"),
    wikibooks_rea: (p, c) => consultarMediaWikiRea(p, c, "es.wikibooks.org", "wikibooks_rea", "wbk", "Wikilibros en español", "rea"),
    wikiversity_rea: (p, c) => consultarMediaWikiRea(p, c, "es.wikiversity.org", "wikiversity_rea", "wvr", "Wikiversidad en español", "rea"),
    commons_rea: (p, c) => consultarCommonsRea(p, c, "commons_rea", "rea")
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
      if (tabId === "bibliografia" || tabId === "rea" || tabId === "transversales") {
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
    if (estado.tabActiva === "rea") {
      return elReaConsultaConstruida.value.trim() || construirConsultaRea(estado.porPestana.rea).booleana;
    }
    const term = elTermino.value.trim();
    const desde = elAnioDesde.value.trim();
    const hasta = elAnioHasta.value.trim();
    if (!term) return "";
    if (desde && hasta) return term + " (" + desde + "-" + hasta + ")";
    if (desde) return term + " (desde " + desde + ")";
    if (hasta) return term + " (hasta " + hasta + ")";
    return term;
  }

  function actualizarTextoDesplegableFiltros() {
    if (!elDesplegableTexto) return;
    const s = st();
    const disponibles = fuentesDisponiblesTab(estado.tabActiva);
    const numActivas = disponibles.filter((f) => s.activas.has(f.id)).length;
    const extras = [];
    if (TABS_CONFIG[estado.tabActiva].mostrarAnios && (s.anioDesde || s.anioHasta)) extras.push("años");
    if (TABS_CONFIG[estado.tabActiva].mostrarIdioma && s.idioma !== "es") extras.push("idioma");
    if (s.limite !== 25) extras.push("límite " + s.limite);
    const prefijo = "Filtros y fuentes activas (" + numActivas + "/" + disponibles.length + ")";
    elDesplegableTexto.textContent = extras.length ? prefijo + " · " + extras.join(", ") : prefijo;
  }

  function renderizarEjemplos() {
    const tab = estado.tabActiva;
    const ejemplos = EJEMPLOS_POR_TAB[tab] || [];
    elEjemplosLista.innerHTML = "";
    ejemplos.forEach((ej) => {
      const btn = crearEl("button", "chip-ejemplo", ej.etiqueta);
      btn.type = "button";
      btn.addEventListener("click", () => {
        if (ej.ambito && tab === "rea") {
          estado.porPestana.rea.ambito = ej.ambito;
          elReaAmbito.value = ej.ambito;
          sincronizarConsultaRea(false);
        }
        elTermino.value = ej.termino;
        st().termino = ej.termino;
        ejecutarBusqueda(null, ej.soloAemet ? "soloAemet" : null);
      });
      elEjemplosLista.appendChild(btn);
    });
  }

  function renderizarEsqueletos(tab) {
    if (!elSkeletonResultados) return;
    elSkeletonResultados.innerHTML = "";
    if (tab === "arte") {
      const grid = crearEl("div", "skeleton-galeria");
      for (let i = 0; i < 6; i += 1) {
        const card = crearEl("div", "skeleton-tarjeta");
        card.append(
          crearEl("div", "skeleton-bloque skeleton-img"),
          crearEl("div", "skeleton-bloque skeleton-tag"),
          crearEl("div", "skeleton-bloque skeleton-titulo"),
          crearEl("div", "skeleton-bloque skeleton-linea-corta")
        );
        grid.appendChild(card);
      }
      elSkeletonResultados.appendChild(grid);
    } else {
      const list = crearEl("div", "skeleton-lista");
      for (let i = 0; i < 4; i += 1) {
        const card = crearEl("div", "skeleton-tarjeta");
        card.append(
          crearEl("div", "skeleton-bloque skeleton-tag"),
          crearEl("div", "skeleton-bloque skeleton-titulo"),
          crearEl("div", "skeleton-bloque skeleton-linea"),
          crearEl("div", "skeleton-bloque skeleton-linea-corta")
        );
        list.appendChild(card);
      }
      elSkeletonResultados.appendChild(list);
    }
    elSkeletonResultados.hidden = false;
  }

  function abrirModalObra(it) {
    if (!modalObra) return;
    obraModalOrigenFoco = document.activeElement;
    obraModalApaActual = it.citaApa || generarCitaApa(it);
    elObraTitulo.textContent = it.titulo || "Obra sin título";
    elObraImagen.src = it.miniatura || "";
    elObraImagen.alt = it.titulo || "Obra";
    elObraImagen.style.visibility = it.miniatura ? "" : "hidden";

    elObraBadges.innerHTML = "";
    const fuentesTxt = it.fuentes.map((f) => (FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f)).join(" · ");
    elObraBadges.appendChild(crearEl("span", "etiqueta etiqueta-fuente", fuentesTxt));
    if (it.viaPuente) elObraBadges.appendChild(crearEl("span", "etiqueta etiqueta-puente", "Vía Cloudflare"));
    if (it.licencia) elObraBadges.appendChild(crearEl("span", "etiqueta " + (it.accesoAbierto ? "etiqueta-oa" : ""), it.licencia));

    const meta = [];
    if (it.autores && it.autores.length) meta.push(it.autores.join("; "));
    if (it.datacion) meta.push(it.datacion);
    if (it.museo) meta.push(it.museo);
    elObraMeta.textContent = meta.join(" · ");
    elObraResumen.textContent = it.resumen || "Sin descripción técnica adicional en la fuente de origen.";
    elObraResumen.hidden = !it.resumen;
    elObraApa.textContent = obraModalApaActual;
    elObraEnlace.href = it.url || it.miniatura || "#";

    if (!modalObra.open) modalObra.showModal();
    if (elBtnCerrarObra) elBtnCerrarObra.focus();
  }

  function cerrarModalObra() {
    if (modalObra && modalObra.open) modalObra.close();
  }

  function renderizarPanelAsistido() {
    const tab = estado.tabActiva;
    const cfg = TABS_CONFIG[tab];
    const bloques = ASISTIDOS_POR_TAB[tab] || [];
    elPanelAsistido.hidden = bloques.length === 0;
    if (!bloques.length) return;

    elTituloAsistido.textContent = cfg.tituloAsistido;
    elDescripcionAsistido.textContent = cfg.descripcionAsistido;

    const termSimple = tab === "rea"
      ? construirConsultaRea(estado.porPestana.rea).simple
      : elTermino.value.trim();
    const preparada = construirConsultaPreparada();

    elConsultaPreparada.textContent = preparada || "Introduce un tema arriba para preparar la consulta";
    elBtnCopiarConsulta.disabled = !preparada;
    elContenedorBloquesAsistidos.innerHTML = "";

    bloques.forEach((bloque) => {
      const visibles = bloque.items.filter((p) => {
        if (p.ocultarSiProxyActivo && proxySalud.urlBase && proxySalud[p.ocultarSiProxyActivo]) return false;
        return true;
      });
      if (!visibles.length) return;

      const wrap = crearEl("div", "bloque-asistido");
      if (bloque.titulo) {
        wrap.appendChild(crearEl("h3", "titulo-bloque-asistido", bloque.titulo));
      }
      const grid = crearEl("div", "rejilla-oficiales");
      visibles.forEach((portal) => {
        const card = crearEl("article", "tarjeta-oficial");
        const top = crearEl("div", "tarjeta-oficial-top");
        const badges = crearEl("div", "oficial-badges");
        badges.appendChild(
          crearEl(
            "span",
            "oficial-modo " + (portal.directo ? "oficial-modo-directo" : "oficial-modo-manual"),
            portal.directo ? "Enlace directo con consulta" : "Pegar consulta en buscador oficial"
          )
        );
        if (portal.acceso) {
          badges.appendChild(crearEl("span", "oficial-acceso", portal.acceso));
        }
        top.appendChild(badges);
        top.appendChild(crearEl("h4", "oficial-nombre", portal.nombre));
        top.appendChild(crearEl("p", "oficial-nota", portal.descripcion));
        if (portal.owidUrl) {
          const secOwid = crearEl("p", "oficial-owid-sec");
          const aOwid = crearEl("a", "", "Ver síntesis en OWID");
          aOwid.href = portal.owidUrl;
          aOwid.target = "_blank";
          aOwid.rel = "noopener noreferrer";
          secOwid.appendChild(aOwid);
          top.appendChild(secOwid);
        }
        card.appendChild(top);

        const acciones = crearEl("div", "oficial-acciones");
        const a = crearEl("a", "btn-primario", portal.directo && termSimple ? "Buscar en portal" : "Abrir fuente oficial");
        a.href = portal.directo && termSimple ? portal.urlBusqueda(termSimple) : portal.urlBase;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        acciones.appendChild(a);

        const bCopy = crearEl("button", "btn-secundario", "Copiar consulta");
        bCopy.type = "button";
        bCopy.disabled = !preparada;
        bCopy.addEventListener("click", () => copiarAlPortapapeles(preparada, "Consulta copiada para " + portal.nombre + "."));
        acciones.appendChild(bCopy);

        card.appendChild(acciones);
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      elContenedorBloquesAsistidos.appendChild(wrap);
    });
  }

  function sincronizarConsultaRea(forzarRegeneracion) {
    const s = estado.porPestana.rea;
    const { booleana } = construirConsultaRea(s);
    if (forzarRegeneracion || !s.consultaEditadaManual) {
      s.consultaEditadaManual = false;
      s.consultaManualTexto = booleana;
      elReaConsultaConstruida.value = booleana;
    }
    if (estado.tabActiva === "rea") {
      renderizarPanelAsistido();
    }
  }

  function renderizarCasillasFuentes() {
    const s = st();
    const disponibles = fuentesDisponiblesTab(estado.tabActiva);
    elFuentesCasillas.innerHTML = "";
    disponibles.forEach((f) => {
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
        actualizarTextoDesplegableFiltros();
      });
      lbl.appendChild(chk);
      lbl.appendChild(crearEl("span", "", f.nombre));
      elFuentesCasillas.appendChild(lbl);
    });
    actualizarTextoDesplegableFiltros();
  }

  function renderizarFiltroFuentes() {
    const s = st();
    const disponibles = fuentesDisponiblesTab(estado.tabActiva);
    elFiltroFuente.innerHTML = "";
    const optAll = document.createElement("option");
    optAll.value = "todas";
    optAll.textContent = "Todas las fuentes";
    elFiltroFuente.appendChild(optAll);
    disponibles.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.nombre;
      if (s.filtroFuente === f.id) opt.selected = true;
      elFiltroFuente.appendChild(opt);
    });
    if (!disponibles.some((f) => f.id === s.filtroFuente)) s.filtroFuente = "todas";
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
      else if (info.estado === "tiempo agotado" || info.estado === "pendiente de clave en puente") clase = "estado-aviso";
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

  // ==================== COMPARADOR INTERACTIVO (APACHE ECHARTS) ====================

  const compEstado = {
    inicializado: false,
    indicadorId: "pib_pc",
    fuente: "worldbank",
    fuenteEfectiva: "worldbank",
    anioDesde: 2000,
    anioHasta: 2025,
    paisesActivos: ["ESP", "FRA", "DEU", "ITA", "EUU"],
    modo: "line",
    mostrarTabla: false,
    chart: null,
    resizeObserver: null,
    series: [],
    anios: [],
    unidad: "",
    notaEstado: "",
    urlOriginal: "",
    citaApa: ""
  };

  function obtenerIndicadorComp(id) {
    return INDICADORES_COMPARADOR.find((x) => x.id === id) || INDICADORES_COMPARADOR[0];
  }

  function poblarControlesComparador() {
    if (!elCompIndicador || !elCompPaises) return;
    elCompIndicador.innerHTML = "";
    const grupos = new Map();
    INDICADORES_COMPARADOR.forEach((ind) => {
      if (!grupos.has(ind.grupo)) grupos.set(ind.grupo, []);
      grupos.get(ind.grupo).push(ind);
    });
    grupos.forEach((lista, nombreGrupo) => {
      const og = document.createElement("optgroup");
      og.label = nombreGrupo;
      lista.forEach((ind) => {
        const opt = document.createElement("option");
        opt.value = ind.id;
        opt.textContent = ind.nombre;
        if (ind.id === compEstado.indicadorId) opt.selected = true;
        og.appendChild(opt);
      });
      elCompIndicador.appendChild(og);
    });

    renderizarChipsPaisesComp();
  }

  function renderizarChipsPaisesComp() {
    if (!elCompPaises) return;
    elCompPaises.innerHTML = "";
    PAISES_COMPARADOR.forEach((p) => {
      const activo = compEstado.paisesActivos.includes(p.iso3);
      const btn = crearEl("button", "chip-pais", p.nombre);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(activo));
      btn.addEventListener("click", () => {
        const idx = compEstado.paisesActivos.indexOf(p.iso3);
        if (idx >= 0) {
          if (compEstado.paisesActivos.length <= 2) {
            mostrarToast("Mantén al menos 2 países o ámbitos seleccionados para comparar.");
            return;
          }
          compEstado.paisesActivos.splice(idx, 1);
        } else {
          if (compEstado.paisesActivos.length >= 5) {
            mostrarToast("Puedes comparar un máximo de 5 países o ámbitos a la vez.");
            return;
          }
          compEstado.paisesActivos.push(p.iso3);
        }
        renderizarChipsPaisesComp();
        actualizarComparador();
      });
      elCompPaises.appendChild(btn);
    });
  }

  async function fetchSerieWorldBank(ind, paises, desde, hasta) {
    const codigos = paises.map((p) => p.iso3).join(";");
    const ck = CACHE_PREFIX + "comp|wb|" + ind.wb.code + "|" + codigos + "|" + desde + "|" + hasta;
    const cached = leerCache(ck);
    if (cached) return cached;

    const url =
      "https://api.worldbank.org/v2/country/" +
      codigos +
      "/indicator/" +
      ind.wb.code +
      "?format=json&date=" +
      desde +
      ":" +
      hasta +
      "&per_page=1000";
    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) throw new Error("Banco Mundial HTTP " + resp.status);
    const json = await resp.json();
    const rows = Array.isArray(json) && Array.isArray(json[1]) ? json[1] : [];

    const porPais = new Map();
    const setAnios = new Set();
    paises.forEach((p) => porPais.set(p.iso3, new Map()));
    rows.forEach((r) => {
      if (r.value === null || r.value === undefined) return;
      const iso = r.countryiso3code;
      const an = Number(r.date);
      if (!porPais.has(iso) || !Number.isFinite(an)) return;
      porPais.get(iso).set(an, Number(r.value));
      setAnios.add(an);
    });
    const anios = Array.from(setAnios).sort((a, b) => a - b);
    const series = paises
      .map((p) => ({
        codigo: p.iso3,
        nombre: p.nombre,
        valores: anios.map((an) => (porPais.get(p.iso3).has(an) ? porPais.get(p.iso3).get(an) : null))
      }))
      .filter((s) => s.valores.some((v) => v !== null));

    const payload = {
      fuente: "worldbank",
      fuenteNombre: "Banco Mundial (World Development Indicators)",
      codigo: ind.wb.code,
      unidad: ind.wb.unidad,
      decimales: ind.wb.decimales,
      anios,
      series,
      urlOriginal: "https://datos.bancomundial.org/indicador/" + ind.wb.code + "?locations=" + paises.map((p) => (p.iso3 === "EUU" ? "EU" : p.iso3.slice(0, 2))).join("-")
    };
    if (anios.length && series.length) guardarCache(ck, payload);
    return payload;
  }

  async function fetchSerieEurostat(ind, paises, desde, hasta) {
    if (!ind.eurostat) throw new Error("Sin tabla Eurostat equivalente");
    const euPaises = paises.filter((p) => Boolean(p.eu));
    if (euPaises.length === 0) throw new Error("Ningún país seleccionado está cubierto por Eurostat");

    const geoQs = euPaises.map((p) => "geo=" + encodeURIComponent(p.eu)).join("&");
    const ck = CACHE_PREFIX + "comp|eu|" + ind.eurostat.code + "|" + geoQs + "|" + desde + "|" + hasta;
    const cached = leerCache(ck);
    if (cached) return cached;

    const url =
      "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/" +
      ind.eurostat.code +
      "?" +
      geoQs +
      (ind.eurostat.params ? "&" + ind.eurostat.params : "") +
      "&sinceTimePeriod=" +
      desde +
      "&untilTimePeriod=" +
      hasta +
      "&lang=EN";

    const resp = await fetchConTimeout(url, TIMEOUT_MS);
    if (!resp.ok) throw new Error("Eurostat HTTP " + resp.status);
    const d = await resp.json();
    const ids = d.id || [];
    const sizes = d.size || [];
    const dim = d.dimension || {};
    const geoIdx = (dim.geo && dim.geo.category && dim.geo.category.index) || {};
    const timeIdx = (dim.time && dim.time.category && dim.time.category.index) || {};
    const vals = d.value || {};
    const gPos = ids.indexOf("geo");
    const tPos = ids.indexOf("time");
    if (gPos < 0 || tPos < 0) throw new Error("Estructura JSON-stat incompleta");

    const strides = new Array(sizes.length).fill(1);
    for (let i = sizes.length - 2; i >= 0; i -= 1) {
      strides[i] = strides[i + 1] * sizes[i + 1];
    }
    const gRev = {};
    Object.entries(geoIdx).forEach(([code, idx]) => { gRev[idx] = code; });
    const tRev = {};
    Object.entries(timeIdx).forEach(([t, idx]) => { tRev[idx] = t; });

    const porEu = new Map();
    const setAnios = new Set();
    euPaises.forEach((p) => porEu.set(p.eu, new Map()));

    Object.entries(vals).forEach(([flatStr, val]) => {
      if (val === null || val === undefined || !Number.isFinite(Number(val))) return;
      const flat = Number(flatStr);
      const gi = Math.floor(flat / strides[gPos]) % sizes[gPos];
      const ti = Math.floor(flat / strides[tPos]) % sizes[tPos];
      const gCode = gRev[gi];
      const an = Number(String(tRev[ti] || "").slice(0, 4));
      if (!porEu.has(gCode) || !Number.isFinite(an)) return;
      if (!porEu.get(gCode).has(an)) {
        porEu.get(gCode).set(an, Number(val));
        setAnios.add(an);
      }
    });

    const anios = Array.from(setAnios).sort((a, b) => a - b);
    const series = euPaises
      .map((p) => ({
        codigo: p.eu,
        nombre: p.nombre,
        valores: anios.map((an) => (porEu.get(p.eu).has(an) ? porEu.get(p.eu).get(an) : null))
      }))
      .filter((s) => s.valores.some((v) => v !== null));

    const payload = {
      fuente: "eurostat",
      fuenteNombre: "Eurostat",
      codigo: ind.eurostat.code,
      unidad: ind.eurostat.unidad,
      decimales: ind.eurostat.decimales,
      anios,
      series,
      urlOriginal: "https://ec.europa.eu/eurostat/databrowser/view/" + ind.eurostat.code + "/default/table?lang=en",
      omitidos: paises.filter((p) => !p.eu).map((p) => p.nombre)
    };
    if (anios.length && series.length) guardarCache(ck, payload);
    return payload;
  }

  function formatearValorComp(val, dec) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "—";
    return new Intl.NumberFormat("es-ES", { maximumFractionDigits: dec }).format(val);
  }

  function renderizarTablaComp(decimales) {
    if (!elCompTablaScroll) return;
    elCompTablaScroll.innerHTML = "";
    if (!compEstado.anios.length || !compEstado.series.length) return;

    const table = crearEl("table", "comp-tabla");
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    hr.appendChild(crearEl("th", "", "Año"));
    compEstado.series.forEach((s) => hr.appendChild(crearEl("th", "", s.nombre)));
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const aniosDesc = compEstado.anios.slice().reverse();
    aniosDesc.forEach((an) => {
      const idx = compEstado.anios.indexOf(an);
      const tr = document.createElement("tr");
      tr.appendChild(crearEl("td", "", String(an)));
      compEstado.series.forEach((s) => {
        tr.appendChild(crearEl("td", "", formatearValorComp(s.valores[idx], decimales)));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    elCompTablaScroll.appendChild(table);
  }

  function renderizarGraficoComp(ind, payload) {
    const tieneEcharts = Boolean(window.echarts && typeof window.echarts.init === "function");
    renderizarTablaComp(payload.decimales);

    if (!tieneEcharts) {
      elCompLienzoWrap.hidden = true;
      elCompTablaWrap.hidden = false;
      elBtnCompPng.disabled = true;
      elBtnCompTabla.setAttribute("aria-expanded", "true");
      elCompEstado.textContent = "La librería gráfica no está disponible ahora; se muestra la tabla de datos oficial como respaldo.";
      elCompEstado.hidden = false;
      return;
    }

    elCompLienzoWrap.hidden = false;
    elBtnCompPng.disabled = false;
    elCompTablaWrap.hidden = !compEstado.mostrarTabla;
    elBtnCompTabla.setAttribute("aria-expanded", String(compEstado.mostrarTabla));

    if (!compEstado.chart) {
      compEstado.chart = window.echarts.init(elCompGrafico);
      if (typeof ResizeObserver === "function") {
        compEstado.resizeObserver = new ResizeObserver(() => {
          if (compEstado.chart && !elPanelComparador.hidden) compEstado.chart.resize();
        });
        compEstado.resizeObserver.observe(elCompGrafico);
      }
    }

    const fmt = (v) => formatearValorComp(v, payload.decimales);

    if (compEstado.modo === "bar") {
      const ultimos = payload.series
        .map((s, idx) => {
          for (let i = payload.anios.length - 1; i >= 0; i -= 1) {
            if (s.valores[i] !== null) {
              return { nombre: s.nombre, anio: payload.anios[i], valor: s.valores[i], color: PALETA_COMPARADOR[idx % PALETA_COMPARADOR.length] };
            }
          }
          return null;
        })
        .filter(Boolean)
        .sort((a, b) => a.valor - b.valor);

      compEstado.chart.setOption({
        color: PALETA_COMPARADOR,
        animationDuration: 350,
        textStyle: { fontFamily: "Inter, sans-serif", color: "#1A1A1A" },
        title: {
          text: ind.nombre + " (último dato disponible)",
          left: 8,
          top: 4,
          textStyle: { fontFamily: "Newsreader, Georgia, serif", fontSize: 16, fontWeight: 500, color: "#1A1A1A" }
        },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: (params) => {
            const it = params && params[0];
            if (!it) return "";
            const d = it.data;
            return "<strong>" + d.nombre + "</strong> (" + d.anio + ")<br>" + fmt(d.value) + " " + payload.unidad;
          }
        },
        grid: { left: 120, right: 64, top: 48, bottom: 32 },
        xAxis: { type: "value", axisLabel: { formatter: (v) => fmt(v) }, splitLine: { lineStyle: { color: "#E5E2DA" } } },
        yAxis: {
          type: "category",
          data: ultimos.map((u) => u.nombre + " (" + u.anio + ")"),
          axisLine: { lineStyle: { color: "#CFCAC0" } }
        },
        series: [{
          type: "bar",
          barMaxWidth: 34,
          data: ultimos.map((u) => ({ value: u.valor, nombre: u.nombre, anio: u.anio, itemStyle: { color: u.color } })),
          label: { show: true, position: "right", formatter: (p) => fmt(p.value), fontSize: 11, color: "#1A1A1A" }
        }]
      }, true);
    } else {
      compEstado.chart.setOption({
        color: PALETA_COMPARADOR,
        animationDuration: 350,
        textStyle: { fontFamily: "Inter, sans-serif", color: "#1A1A1A" },
        title: {
          text: ind.nombre + " (" + payload.unidad + ")",
          left: 8,
          top: 4,
          textStyle: { fontFamily: "Newsreader, Georgia, serif", fontSize: 16, fontWeight: 500, color: "#1A1A1A" }
        },
        tooltip: {
          trigger: "axis",
          valueFormatter: (v) => (v === null || v === undefined ? "—" : fmt(Number(v)) + " " + payload.unidad)
        },
        legend: { top: 32, left: 6, icon: "roundRect", itemWidth: 14, itemHeight: 4, textStyle: { color: "#1A1A1A", fontSize: 12 } },
        grid: { left: 56, right: 24, top: 72, bottom: 34 },
        xAxis: { type: "category", data: payload.anios.map(String), axisLine: { lineStyle: { color: "#CFCAC0" } } },
        yAxis: { type: "value", scale: ind.id === "esperanza_vida" || ind.id === "fecundidad", axisLabel: { formatter: (v) => fmt(v) }, splitLine: { lineStyle: { color: "#E5E2DA" } } },
        series: payload.series.map((s) => ({
          name: s.nombre,
          type: "line",
          smooth: false,
          connectNulls: true,
          symbolSize: 6,
          lineStyle: { width: 2.3 },
          data: s.valores
        }))
      }, true);
    }
    compEstado.chart.resize();
  }

  function renderizarAtribucionComp(ind, payload) {
    if (!elCompAtribucion) return;
    const per = payload.anios.length ? payload.anios[0] + "–" + payload.anios[payload.anios.length - 1] : "s. f.";
    const cita = payload.fuenteNombre + ". (" + per + "). " + ind.nombre + " (" + payload.codigo + "). " + payload.urlOriginal;
    compEstado.citaApa = cita;
    compEstado.urlOriginal = payload.urlOriginal;

    elCompAtribucion.innerHTML = "";
    const pSrc = crearEl("p");
    pSrc.appendChild(document.createTextNode("Fuente primaria: " + payload.fuenteNombre + " (" + payload.codigo + "). "));
    const aOrig = crearEl("a", "", "Abrir serie original");
    aOrig.href = payload.urlOriginal;
    aOrig.target = "_blank";
    aOrig.rel = "noopener noreferrer";
    pSrc.appendChild(aOrig);
    if (ind.ineUrl) {
      pSrc.appendChild(document.createTextNode(" · "));
      const aIne = crearEl("a", "", "Ver en INEbase");
      aIne.href = ind.ineUrl;
      aIne.target = "_blank";
      aIne.rel = "noopener noreferrer";
      pSrc.appendChild(aIne);
    }
    if (ind.primariaExtra) {
      pSrc.appendChild(document.createTextNode(" · "));
      const aExt = crearEl("a", "", ind.primariaExtra.nombre);
      aExt.href = ind.primariaExtra.url;
      aExt.target = "_blank";
      aExt.rel = "noopener noreferrer";
      pSrc.appendChild(aExt);
    }
    if (ind.owidUrl) {
      pSrc.appendChild(document.createTextNode(" · "));
      const aOwid = crearEl("a", "", "Ver síntesis en OWID");
      aOwid.href = ind.owidUrl;
      aOwid.target = "_blank";
      aOwid.rel = "noopener noreferrer";
      pSrc.appendChild(aOwid);
    }
    elCompAtribucion.appendChild(pSrc);

    const pApa = crearEl("p", "comp-apa-texto", "Cita APA 7.ª edición (borrador): " + cita);
    elCompAtribucion.appendChild(pApa);
    elCompAtribucion.hidden = false;
  }

  async function actualizarComparador() {
    if (!elPanelComparador) return;
    const ind = obtenerIndicadorComp(compEstado.indicadorId);
    const paises = PAISES_COMPARADOR.filter((p) => compEstado.paisesActivos.includes(p.iso3));
    const desde = Math.max(1960, Number(elCompAnioDesde.value) || 2000);
    const hasta = Math.min(2026, Number(elCompAnioHasta.value) || 2025);
    compEstado.anioDesde = Math.min(desde, hasta);
    compEstado.anioHasta = Math.max(desde, hasta);

    const optEu = elCompFuente.querySelector('option[value="eurostat"]');
    if (optEu) optEu.disabled = !ind.eurostat;
    if (!ind.eurostat && compEstado.fuente === "eurostat") {
      compEstado.fuente = "worldbank";
      elCompFuente.value = "worldbank";
    }

    elCompEstado.textContent = "Cargando serie oficial de «" + ind.nombre + "»…";
    elCompEstado.hidden = false;
    elBtnCompPng.disabled = true;
    elBtnCompCsv.disabled = true;
    elBtnCompApa.disabled = true;

    let payload = null;
    let avisoRespaldo = "";
    const intentarEurostatPrimero = compEstado.fuente === "eurostat" && Boolean(ind.eurostat);

    try {
      if (intentarEurostatPrimero) {
        payload = await fetchSerieEurostat(ind, paises, compEstado.anioDesde, compEstado.anioHasta);
        if (!payload.anios.length || !payload.series.length) throw new Error("Sin datos en Eurostat");
        if (payload.omitidos && payload.omitidos.length) {
          avisoRespaldo = "Eurostat no cubre: " + payload.omitidos.join(", ") + ". Cambia a Banco Mundial para incluirlos.";
        }
      } else {
        payload = await fetchSerieWorldBank(ind, paises, compEstado.anioDesde, compEstado.anioHasta);
        if (!payload.anios.length || !payload.series.length) throw new Error("Sin datos en Banco Mundial");
      }
    } catch (_err1) {
      try {
        if (intentarEurostatPrimero) {
          payload = await fetchSerieWorldBank(ind, paises, compEstado.anioDesde, compEstado.anioHasta);
          avisoRespaldo = "Eurostat no respondió a tiempo; se muestra la serie equivalente del Banco Mundial.";
        } else if (ind.eurostat) {
          payload = await fetchSerieEurostat(ind, paises, compEstado.anioDesde, compEstado.anioHasta);
          avisoRespaldo = "Banco Mundial no respondió a tiempo; se muestra la serie equivalente de Eurostat.";
        } else {
          throw _err1;
        }
      } catch (_err2) {
        payload = null;
      }
    }

    if (!payload || !payload.anios.length || !payload.series.length) {
      compEstado.series = [];
      compEstado.anios = [];
      elCompLienzoWrap.hidden = true;
      elCompTablaWrap.hidden = true;
      elCompEstado.innerHTML = "";
      elCompEstado.appendChild(document.createTextNode("No se pudo recuperar ahora la serie en directo. "));
      const enlaceFb = crearEl("a", "", "Abrir el visor oficial de datos");
      enlaceFb.href = ind.eurostat
        ? "https://ec.europa.eu/eurostat/databrowser/view/" + ind.eurostat.code + "/default/table?lang=en"
        : "https://datos.bancomundial.org/indicador/" + ind.wb.code;
      enlaceFb.target = "_blank";
      enlaceFb.rel = "noopener noreferrer";
      elCompEstado.appendChild(enlaceFb);
      elCompEstado.hidden = false;
      elCompAtribucion.hidden = true;
      return;
    }

    compEstado.anios = payload.anios;
    compEstado.series = payload.series;
    compEstado.unidad = payload.unidad;
    compEstado.fuenteEfectiva = payload.fuente;
    elBtnCompCsv.disabled = false;
    elBtnCompApa.disabled = false;

    if (avisoRespaldo) {
      elCompEstado.textContent = avisoRespaldo;
      elCompEstado.hidden = false;
    } else {
      elCompEstado.hidden = true;
    }

    renderizarGraficoComp(ind, payload);
    renderizarAtribucionComp(ind, payload);
  }

  function exportarComparadorPng() {
    if (!compEstado.chart) return;
    const dataUrl = compEstado.chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#FFFFFF" });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "comparativa-" + compEstado.indicadorId + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    mostrarToast("Gráfico descargado en PNG.");
  }

  function exportarComparadorCsv() {
    if (!compEstado.anios.length || !compEstado.series.length) return;
    const ind = obtenerIndicadorComp(compEstado.indicadorId);
    const filas = [["pais", "codigo", "anio", "valor", "unidad", "indicador", "fuente"].join(",")];
    compEstado.series.forEach((s) => {
      compEstado.anios.forEach((an, i) => {
        const val = s.valores[i];
        if (val === null || val === undefined) return;
        filas.push([s.nombre, s.codigo, an, val, compEstado.unidad, ind.nombre, compEstado.fuenteEfectiva].map(escaparCsv).join(","));
      });
    });
    descargarArchivo("\uFEFF" + filas.join("\r\n") + "\r\n", "comparativa-" + ind.id + ".csv", "text/csv;charset=utf-8");
    mostrarToast("Tabla comparativa exportada en CSV.");
  }

  // ==================== EXPORTACIÓN CSV (BOM UTF-8) Y MARKDOWN ====================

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
          it.fuentes.map((f) => FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f).join(" | "),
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
    } else if (tab === "datos") {
      filas.push(["id", "organismo", "codigo_tabla", "titulo", "periodo", "ultimo_dato", "acceso_abierto", "csv_directo", "cita_apa_borrador", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.organismo || "",
          it.codigoTabla || "",
          it.titulo,
          it.periodo || "",
          it.ultimoDato || "",
          it.accesoAbiertoTexto || "",
          it.csvUrl || "",
          it.citaApa,
          it.url
        ].map(escaparCsv).join(","));
      });
    } else if (tab === "rea") {
      filas.push(["id", "fuente", "titulo", "autoria_o_institucion", "anio", "disciplina_o_ambito", "etapa", "tema_transversal", "tipo_material", "licencia", "resumen", "url"].join(","));
      items.forEach((it) => {
        filas.push([
          it.id,
          it.fuentes.map((f) => FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f).join(" | "),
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
          it.fuentes.map((f) => FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f).join(" | "),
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
      const ambTxt = sRea.ambito && sRea.ambito.startsWith("eje:") ? sRea.ambito.slice(4) : (sRea.ambito ? sRea.ambito.slice(5) : sRea.disciplina);
      L.push("# Dosier de REA y temas transversales: " + (termino || ambTxt));
      L.push("");
      L.push("## 1. Encuadre pedagógico");
      L.push("");
      L.push("1.1. Disciplina o eje transversal: " + ambTxt + ".");
      L.push("1.2. Etapa educativa: " + sRea.etapa + ".");
      L.push("1.3. Tipo de material: " + sRea.tipoMaterial + ".");
      L.push("1.4. Fecha de exportación: " + fecha + ".");
      L.push("1.5. Recursos incluidos: " + items.length + ".");
      L.push("");
      L.push("## 2. Recursos abiertos seleccionados");
      L.push("");
      items.forEach((it, idx) => {
        L.push("### 2." + (idx + 1) + ". " + it.titulo);
        L.push("");
        L.push("Fuente: " + it.fuentes.map((f) => FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f).join(" y ") + " (" + it.tipoRegistro.toLowerCase() + ").");
        if (it.autoriaOInstitucion) L.push("Autoría o institución: " + it.autoriaOInstitucion + ".");
        if (it.anio) L.push("Año: " + it.anio + ".");
        if (it.tipoMaterial) L.push("Tipo de material: " + it.tipoMaterial + ".");
        if (it.licencia) L.push("Licencia: " + it.licencia + ".");
        if (it.url) L.push("Enlace oficial: " + it.url);
        if (it.resumen) L.push("Resumen: " + it.resumen);
        L.push("Borrador APA 7.ª edición (revisar manualmente): " + it.citaApa);
        L.push("");
      });
      L.push("## 3. Referencias orientativas (borrador APA 7.ª edición)");
      L.push("");
      items.forEach((it, idx) => L.push(String(idx + 1) + ". " + it.citaApa));
      L.push("");
      return L.join("\n");
    }

    L.push("# Dosier de " + TABS_CONFIG[tab].nombre.toLowerCase() + ": " + (termino || "consulta"));
    L.push("");
    L.push("## 1. Datos de la consulta");
    L.push("");
    L.push("1.1. Ámbito: " + TABS_CONFIG[tab].nombre + ".");
    L.push("1.2. Término consultado: " + (termino || "") + ".");
    L.push("1.3. Fecha de exportación: " + fecha + ".");
    L.push("1.4. Registros incluidos: " + items.length + ".");
    L.push("");
    L.push("## 2. Fichas incluidas");
    L.push("");

    items.forEach((it, idx) => {
      L.push("### 2." + (idx + 1) + ". " + it.titulo);
      L.push("");
      if (tab === "arte") {
        L.push("Museo o colección: " + (it.museo || "sin especificar") + ".");
        L.push("Autoría: " + ((it.autores || []).join("; ") || "desconocida") + ".");
        if (it.datacion) L.push("Datación: " + it.datacion + ".");
        if (it.licencia) L.push("Licencia: " + it.licencia + ".");
        if (it.miniatura) L.push("Miniatura: " + it.miniatura);
      } else if (tab === "datos") {
        L.push("Organismo: " + (it.organismo || "sin especificar") + ".");
        if (it.codigoTabla) L.push("Código de tabla o indicador: " + it.codigoTabla + ".");
        if (it.periodo) L.push("Periodo: " + it.periodo + ".");
        if (it.ultimoDato) L.push("Dato destacado: " + it.ultimoDato + ".");
        if (it.csvUrl) L.push("Descarga CSV directa: " + it.csvUrl);
      } else {
        L.push("Fuente: " + it.fuentes.map((f) => FUENTES_INFO[f] ? FUENTES_INFO[f].nombre : f).join(" y ") + " (" + it.tipoRegistro.toLowerCase() + ").");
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

    L.push("## 3. Listado de referencias (borrador APA 7.ª edición)");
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

    const bytesCsv = Math.round(generarCsvTexto(itemsExp, estado.tabActiva).length * 1.04);
    const bytesMd = Math.round(generarMarkdownTexto(itemsExp, estado.tabActiva, s.termino).length * 1.04);
    elPesoExportacion.textContent =
      "Peso aproximado: ~" + formatearPesoBytes(bytesCsv) + " en CSV · ~" + formatearPesoBytes(bytesMd) + " en Markdown.";

    if (estado.tabActiva === "arte") {
      elNotaExportacion.textContent = "El CSV incluye obra, museo y licencia; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else if (estado.tabActiva === "datos") {
      elNotaExportacion.textContent = "El CSV incluye organismo, código de tabla y enlace directo; importa el .csv en Google Sheets o sube el .md a Gemini Notebook y Google Docs.";
    } else if (estado.tabActiva === "rea") {
      elNotaExportacion.textContent = "El CSV incluye ámbito o eje transversal, etapa, tipo y licencia; sube el .md a Google Docs o Gemini Notebook para diseñar situaciones de aprendizaje.";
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
    const esGaleriaArte = estado.tabActiva === "arte";
    elListaResultados.classList.toggle("galeria-museografica", esGaleriaArte);
    const totalAcum = s.resultados.length;

    const usarPaginacionPintado = filtrados.length > UMBRAL_PINTADO;
    const cantidadPintar = usarPaginacionPintado ? Math.min(s.limitePintado, filtrados.length) : filtrados.length;
    const aPintar = filtrados.slice(0, cantidadPintar);

    elContador.textContent =
      "Mostrando " + cantidadPintar + " de " + totalAcum + (totalAcum === 1 ? " registro acumulado" : " registros acumulados");

    if (!filtrados.length) {
      elEstadoVacio.hidden = false;
      elTextoVacio.textContent = totalAcum === 0
        ? "No se obtuvieron registros para esta consulta. Revisa el estado de cada fuente arriba o utiliza las fuentes primarias complementarias."
        : "Ningún registro coincide con los filtros rápidos seleccionados.";
      elZonaPaginacion.hidden = true;
      return;
    }

    elEstadoVacio.hidden = true;
    let primeraEstacionAemet = null;
    aPintar.forEach((it) => {
      const sel = s.seleccionados.has(it.id);

      if (esGaleriaArte) {
        const liObra = crearEl("li", "tarjeta-obra" + (sel ? " seleccionada" : ""));
        const btnImg = crearEl("button", "obra-imagen-btn");
        btnImg.type = "button";
        btnImg.setAttribute("aria-label", "Ampliar obra " + it.titulo);
        const imgObra = document.createElement("img");
        imgObra.src = it.miniatura || "";
        imgObra.alt = it.titulo;
        imgObra.loading = "lazy";
        imgObra.decoding = "async";
        imgObra.addEventListener("error", () => { imgObra.style.visibility = "hidden"; });
        btnImg.appendChild(imgObra);
        btnImg.addEventListener("click", () => abrirModalObra(it));
        liObra.appendChild(btnImg);

        const cObra = crearEl("div", "obra-cuerpo");
        const topRow = crearEl("div", "obra-top-fila");
        const h3Obra = crearEl("h3", "obra-titulo");
        const bTit = crearEl("button", "", it.titulo);
        bTit.type = "button";
        bTit.addEventListener("click", () => abrirModalObra(it));
        h3Obra.appendChild(bTit);
        topRow.appendChild(h3Obra);

        const chkObra = crearEl("input", "tarjeta-check");
        chkObra.type = "checkbox";
        chkObra.checked = sel;
        chkObra.setAttribute("aria-label", "Seleccionar " + it.titulo);
        chkObra.addEventListener("change", () => {
          if (chkObra.checked) { s.seleccionados.add(it.id); s.alcanceExportacion = "seleccionados"; }
          else { s.seleccionados.delete(it.id); if (s.seleccionados.size === 0) s.alcanceExportacion = "todos"; }
          liObra.classList.toggle("seleccionada", chkObra.checked);
          actualizarBarraExportacion();
        });
        topRow.appendChild(chkObra);
        cObra.appendChild(topRow);

        const pieTec = [];
        if (it.autores && it.autores.length) pieTec.push(it.autores[0]);
        if (it.museo) pieTec.push(it.museo);
        if (it.datacion) pieTec.push(it.datacion);
        if (pieTec.length) cObra.appendChild(crearEl("p", "obra-ficha-tecnica", pieTec.join(" · ")));
        if (it.licencia) {
          cObra.appendChild(crearEl("span", "etiqueta " + (it.accesoAbierto ? "etiqueta-oa" : ""), it.licencia));
        }
        liObra.appendChild(cObra);

        const pObra = crearEl("div", "obra-pie");
        const bAmp = crearEl("button", "tarjeta-btn-inline", "Ampliar obra");
        bAmp.type = "button";
        bAmp.addEventListener("click", () => abrirModalObra(it));
        pObra.appendChild(bAmp);
        if (it.url) {
          const aFic = crearEl("a", "tarjeta-enlace", "Ficha oficial");
          aFic.href = it.url;
          aFic.target = "_blank";
          aFic.rel = "noopener noreferrer";
          pObra.appendChild(aFic);
        }
        liObra.appendChild(pObra);
        elListaResultados.appendChild(liObra);
        return;
      }

      const tieneMiniatura = (it.dominio === "historia" || it.dominio === "rea") && Boolean(it.miniatura);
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
      if (it.viaPuente) {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-puente", "Vía Cloudflare"));
      }
      if (it.tipoRegistro === "Base de datos estructurada" || it.tipoRegistro === "Obra de consulta general" || it.tipoRegistro === "Recurso colaborativo abierto") {
        tags.appendChild(crearEl("span", "etiqueta etiqueta-referencia", it.tipoRegistro));
      } else if (it.tipoRegistro) {
        tags.appendChild(crearEl("span", "etiqueta", it.tipoRegistro));
      }
      if (it.dominio === "rea" && it.licencia) {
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
      if (it.dominio === "estadistica" || it.dominio === "geopolitica") {
        if (it.organismo) meta.push(it.organismo);
        if (it.codigoTabla) meta.push("Código: " + it.codigoTabla);
        if (it.periodo) meta.push(it.periodo);
      } else if (it.dominio === "rea") {
        if (it.autoriaOInstitucion) meta.push(it.autoriaOInstitucion);
        if (it.anio) meta.push(String(it.anio));
        if (it.temaTransversal && it.temaTransversal !== "Todos los ejes") meta.push(it.temaTransversal);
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

      if ((it.dominio === "estadistica" || it.dominio === "geopolitica") && it.ultimoDato) {
        cuerpo.appendChild(crearEl("p", "tarjeta-dato-destacado", it.ultimoDato));
      }
      if (it.resumen) {
        cuerpo.appendChild(crearEl("p", "tarjeta-resumen", it.resumen));
      }

      if (it.esEstacionAemet && it.idema) {
        const aemetWrap = crearEl("div", "aemet-climograma-wrap");
        const contTabla = crearEl("div", "aemet-tabla-contenedor");
        const btnNorm = crearEl("button", "btn-secundario btn-aemet-normales", "Cargar valores normales (climograma)");
        btnNorm.type = "button";
        btnNorm.addEventListener("click", () => {
          btnNorm.disabled = true;
          cargarNormalesAemet(it.idema, contTabla).finally(() => {
            btnNorm.disabled = false;
          });
        });
        aemetWrap.append(btnNorm, contTabla);
        cuerpo.appendChild(aemetWrap);
        if (!primeraEstacionAemet) primeraEstacionAemet = { idema: it.idema, contTabla };
      }

      const apaBox = crearEl("div", "tarjeta-apa-box");
      apaBox.appendChild(crearEl("p", "tarjeta-apa-texto", it.citaApa));
      apaBox.appendChild(
        crearEl("p", "tarjeta-apa-aviso", "Borrador automático en formato APA 7.ª edición: revísalo manualmente antes de un uso académico formal.")
      );
      cuerpo.appendChild(apaBox);

      const pie = crearEl("div", "tarjeta-pie");
      const accExtra = crearEl("div", "tarjeta-extra-acciones");
      if (it.url) {
        const link = crearEl("a", "tarjeta-enlace", (it.dominio === "estadistica" || it.dominio === "geopolitica") ? "Abrir tabla o serie" : "Abrir fuente");
        link.href = it.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        accExtra.appendChild(link);
      }
      const btnApaInline = crearEl("button", "tarjeta-btn-inline", "Copiar cita APA");
      btnApaInline.type = "button";
      btnApaInline.addEventListener("click", () => copiarAlPortapapeles(it.citaApa, "Cita APA copiada al portapapeles."));
      accExtra.appendChild(btnApaInline);
      if (it.csvUrl) {
        const aCsv = crearEl("a", "tarjeta-enlace", "Descargar CSV");
        aCsv.href = it.csvUrl;
        aCsv.target = "_blank";
        aCsv.rel = "noopener noreferrer";
        accExtra.appendChild(aCsv);
      }
      pie.appendChild(accExtra);
      if (it.doiOId) {
        pie.appendChild(crearEl("span", "tarjeta-doi", it.doi ? "DOI: " + it.doi : it.doiOId));
      }
      cuerpo.appendChild(pie);

      li.appendChild(cuerpo);
      elListaResultados.appendChild(li);
    });

    if (primeraEstacionAemet && proxySalud.aemet) {
      cargarNormalesAemet(primeraEstacionAemet.idema, primeraEstacionAemet.contTabla);
    }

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

  function activarPestana(tabId, mantenerCatalogo) {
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
      ? "Tema o palabra clave (opcional si eliges disciplina o eje transversal)"
      : "Tema o palabra clave";
    elAnioDesde.value = s.anioDesde;
    elAnioHasta.value = s.anioHasta;
    elIdioma.value = s.idioma;
    elLimite.value = String(LIMITES_VALIDOS.includes(s.limite) ? s.limite : 25);
    elTextoBtnBuscar.textContent = cfg.boton;

    elGrupoAnioDesde.hidden = !cfg.mostrarAnios;
    elGrupoAnioHasta.hidden = !cfg.mostrarAnios;
    elGrupoIdioma.hidden = !cfg.mostrarIdioma;
    elControlesRea.hidden = !cfg.mostrarRea;
    elWrapSoloOA.hidden = !cfg.mostrarSoloOA;
    if (elPanelComparador) elPanelComparador.hidden = !cfg.mostrarComparador;

    if (cfg.mostrarRea) {
      elReaAmbito.value = s.ambito || "disc:Geografía e Historia (ESO)";
      elReaEtapa.value = s.etapa;
      elReaTipo.value = s.tipoMaterial;
      elReaIdioma.value = s.idiomaRea;
      elReaPriorizarLicencia.checked = s.priorizarLicencia;
      sincronizarConsultaRea(false);
    }

    renderizarEjemplos();
    elNotaTab.textContent = cfg.nota;
    elNotaTab.hidden = false;
    actualizarNotaPuente();
    elValidacion.hidden = true;
    elSoloOA.checked = s.soloOA;
    elOrden.value = s.orden;

    renderizarCasillasFuentes();
    actualizarAvisoTopeMuseo();
    renderizarFiltroFuentes();
    if (!mantenerCatalogo) {
      renderizarCatalogoCurado(s.haBuscado ? s.termino : "");
    }
    if (elSkeletonResultados) elSkeletonResultados.hidden = true;
    renderizarEstados();
    renderizarResultados();
    actualizarBarraExportacion();
    renderizarPanelAsistido();

    if (cfg.mostrarComparador) {
      if (!compEstado.inicializado) {
        compEstado.inicializado = true;
        poblarControlesComparador();
        actualizarComparador();
      } else if (compEstado.chart) {
        compEstado.chart.resize();
      }
    }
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

  async function ejecutarBusqueda(e, modoEspecial) {
    if (e) e.preventDefault();
    if (estado.buscando || estado.cargandoMas) return;

    const tab = estado.tabActiva;
    const cfg = TABS_CONFIG[tab];
    const s = st();
    elValidacion.hidden = true;

    const soloAemet = modoEspecial === "soloAemet";
    const termino = elTermino.value.trim();
    const anioDesde = elAnioDesde.value.trim();
    const anioHasta = elAnioHasta.value.trim();
    const idioma = elIdioma.value;
    const limVal = Number(elLimite.value);
    const limite = LIMITES_VALIDOS.includes(limVal) ? limVal : 25;

    const disponibles = fuentesDisponiblesTab(tab);
    let activas = disponibles.map((f) => f.id).filter((id) => s.activas.has(id));
    if (soloAemet && proxySalud.aemet) {
      activas = ["aemet"];
      s.activas.add("aemet");
    }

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
      elValidacion.textContent = "Activa al menos una fuente dentro de «Filtros y fuentes activas».";
      elValidacion.hidden = false;
      return;
    }

    s.termino = termino;
    s.anioDesde = anioDesde;
    s.anioHasta = anioHasta;
    s.idioma = idioma;
    s.limite = limite;
    s.indicadorActivo = null;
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

    const params = { termino, anioDesde, anioHasta, idioma, limite, dominioOrigen: tab };
    if (cfg.mostrarRea) {
      const built = construirConsultaRea(s);
      params.ambito = s.ambito;
      params.etapa = s.etapa;
      params.tipoMaterial = s.tipoMaterial;
      params.idiomaRea = s.idiomaRea;
      params.priorizarLicencia = s.priorizarLicencia;
      params.querySimple = s.consultaEditadaManual && elReaConsultaConstruida.value.trim()
        ? elReaConsultaConstruida.value.replace(/\b(AND|OR|NOT)\b/g, " ").replace(/["()]/g, " ").replace(/\s+/g, " ").trim()
        : built.simple;
      sincronizarConsultaRea(false);
    }
    s.ultimaConsultaParams = params;

    cargarCatalogoCurado().then(() => {
      if (estado.tabActiva === tab) renderizarCatalogoCurado(termino);
    });

    const miToken = ++estado.busquedaToken;
    estado.buscando = true;
    elBtnBuscar.disabled = true;
    elTextoBtnBuscar.textContent = "Buscando…";
    elSeccionResultados.hidden = true;
    elEstadoVacio.hidden = true;
    elListaResultados.innerHTML = "";
    elZonaPaginacion.hidden = true;
    actualizarAvisoTopeMuseo();
    renderizarEsqueletos(tab);
    renderizarEstados();
    actualizarBarraExportacion();
    renderizarPanelAsistido();

    await consultarFuentesTanda(tab, s, activas, params, false);

    if (miToken !== estado.busquedaToken) return;
    estado.buscando = false;
    elBtnBuscar.disabled = false;
    elTextoBtnBuscar.textContent = cfg.boton;
    if (elSkeletonResultados) elSkeletonResultados.hidden = true;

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

  elForm.addEventListener("submit", (e) => ejecutarBusqueda(e, null));
  elTermino.addEventListener("input", () => {
    st().termino = elTermino.value;
    st().indicadorActivo = null;
    if (estado.tabActiva === "rea") sincronizarConsultaRea(false);
    else renderizarPanelAsistido();
  });

  elReaAmbito.addEventListener("change", () => {
    estado.porPestana.rea.ambito = elReaAmbito.value;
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
  elReaPriorizarLicencia.addEventListener("change", () => {
    estado.porPestana.rea.priorizarLicencia = elReaPriorizarLicencia.checked;
  });
  elReaConsultaConstruida.addEventListener("input", () => {
    const sRea = estado.porPestana.rea;
    sRea.consultaEditadaManual = true;
    sRea.consultaManualTexto = elReaConsultaConstruida.value;
    renderizarPanelAsistido();
  });
  elBtnRegenerarRea.addEventListener("click", () => {
    sincronizarConsultaRea(true);
    mostrarToast("Consulta regenerada a partir de los filtros.");
  });

  // Eventos del comparador interactivo
  if (elCompIndicador) {
    elCompIndicador.addEventListener("change", () => {
      compEstado.indicadorId = elCompIndicador.value;
      const ind = obtenerIndicadorComp(compEstado.indicadorId);
      compEstado.fuente = ind.fuentePreferida || "worldbank";
      elCompFuente.value = compEstado.fuente;
      actualizarComparador();
    });
  }
  if (elCompFuente) {
    elCompFuente.addEventListener("change", () => {
      compEstado.fuente = elCompFuente.value;
      actualizarComparador();
    });
  }
  if (elCompAnioDesde) {
    elCompAnioDesde.addEventListener("change", actualizarComparador);
  }
  if (elCompAnioHasta) {
    elCompAnioHasta.addEventListener("change", actualizarComparador);
  }
  if (elBtnCompLineas) {
    elBtnCompLineas.addEventListener("click", () => {
      compEstado.modo = "line";
      elBtnCompLineas.setAttribute("aria-pressed", "true");
      elBtnCompBarras.setAttribute("aria-pressed", "false");
      if (compEstado.anios.length) {
        renderizarGraficoComp(obtenerIndicadorComp(compEstado.indicadorId), {
          anios: compEstado.anios,
          series: compEstado.series,
          unidad: compEstado.unidad,
          decimales: compEstado.fuenteEfectiva === "eurostat"
            ? (obtenerIndicadorComp(compEstado.indicadorId).eurostat?.decimales ?? 1)
            : obtenerIndicadorComp(compEstado.indicadorId).wb.decimales
        });
      }
    });
  }
  if (elBtnCompBarras) {
    elBtnCompBarras.addEventListener("click", () => {
      compEstado.modo = "bar";
      elBtnCompLineas.setAttribute("aria-pressed", "false");
      elBtnCompBarras.setAttribute("aria-pressed", "true");
      if (compEstado.anios.length) {
        renderizarGraficoComp(obtenerIndicadorComp(compEstado.indicadorId), {
          anios: compEstado.anios,
          series: compEstado.series,
          unidad: compEstado.unidad,
          decimales: compEstado.fuenteEfectiva === "eurostat"
            ? (obtenerIndicadorComp(compEstado.indicadorId).eurostat?.decimales ?? 1)
            : obtenerIndicadorComp(compEstado.indicadorId).wb.decimales
        });
      }
    });
  }
  if (elBtnCompPng) elBtnCompPng.addEventListener("click", exportarComparadorPng);
  if (elBtnCompCsv) elBtnCompCsv.addEventListener("click", exportarComparadorCsv);
  if (elBtnCompTabla) {
    elBtnCompTabla.addEventListener("click", () => {
      compEstado.mostrarTabla = !compEstado.mostrarTabla;
      elCompTablaWrap.hidden = !compEstado.mostrarTabla;
      elBtnCompTabla.setAttribute("aria-expanded", String(compEstado.mostrarTabla));
      elBtnCompTabla.textContent = compEstado.mostrarTabla ? "Ocultar tabla de datos" : "Ver tabla de datos";
    });
  }
  if (elBtnCompApa) {
    elBtnCompApa.addEventListener("click", () => copiarAlPortapapeles(compEstado.citaApa, "Cita APA del comparador copiada."));
  }

  // Eventos del modal museográfico de obra
  if (elBtnCerrarObra) elBtnCerrarObra.addEventListener("click", cerrarModalObra);
  if (elBtnCerrarObraPie) elBtnCerrarObraPie.addEventListener("click", cerrarModalObra);
  if (elBtnObraCopiarApa) {
    elBtnObraCopiarApa.addEventListener("click", () => copiarAlPortapapeles(obraModalApaActual, "Cita APA de la obra copiada."));
  }
  if (modalObra) {
    modalObra.addEventListener("click", (e) => {
      if (e.target !== modalObra) return;
      const rect = modalObra.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
        modalObra.close();
      }
    });
    modalObra.addEventListener("close", () => {
      elObraImagen.removeAttribute("src");
      if (obraModalOrigenFoco && obraModalOrigenFoco.isConnected && typeof obraModalOrigenFoco.focus === "function") {
        obraModalOrigenFoco.focus();
      }
    });
  }

  elAnioDesde.addEventListener("input", () => {
    st().anioDesde = elAnioDesde.value;
    actualizarTextoDesplegableFiltros();
    renderizarPanelAsistido();
  });
  elAnioHasta.addEventListener("input", () => {
    st().anioHasta = elAnioHasta.value;
    actualizarTextoDesplegableFiltros();
    renderizarPanelAsistido();
  });
  elIdioma.addEventListener("change", () => {
    st().idioma = elIdioma.value;
    actualizarTextoDesplegableFiltros();
  });
  elLimite.addEventListener("change", () => {
    const val = Number(elLimite.value);
    st().limite = LIMITES_VALIDOS.includes(val) ? val : 25;
    actualizarAvisoTopeMuseo();
    actualizarTextoDesplegableFiltros();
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

  // ==================== INICIALIZACIÓN ====================

  async function inicializar() {
    const params = new URLSearchParams(window.location.search);
    const tabParamRaw = params.get("tab");
    const tabParam = tabParamRaw && TAB_ALIASES[tabParamRaw] ? TAB_ALIASES[tabParamRaw] : tabParamRaw;
    const qParam = params.get("q");
    const tabInicial = tabParam && TABS_CONFIG[tabParam] ? tabParam : "historia";

    activarPestana(tabInicial);

    // Cargar catálogo curado y comprobar puente en paralelo
    await Promise.all([cargarCatalogoCurado(), comprobarSaludProxy()]);

    if (qParam && qParam.trim()) {
      const qLimpia = qParam.trim();
      estado.porPestana[tabInicial].termino = qLimpia;
      elTermino.value = qLimpia;
      renderizarPanelAsistido();
      await ejecutarBusqueda(null, null);
    }
  }

  inicializar();
})();
