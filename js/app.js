(function () {
  "use strict";

  const CLAVE_VISTA = "recursos_cpr_vista_editorial_v1";
  const VERSION_ASSETS = "20261223final";
  const RESPALDO_IMAGEN = "./assets/img/hero-cartografia.webp?v=" + VERSION_ASSETS;

  const ORDEN_DISCIPLINAS = [
    "Geografía",
    "Historia",
    "Historia del Arte",
    "Mundo actual",
    "Repositorios de recursos",
    "Creación y curación de contenido",
    "Utilidades digitales",
    "Inteligencia artificial"
  ];

  const ORDEN_NIVELES = [
    "ESO",
    "1.º de Bachillerato",
    "2.º de Bachillerato (PAU)",
    "Secundaria y Bachillerato",
    "Universidad / UNED",
    "Profesorado",
    "Profesorado y alumnado",
    "Todos los niveles"
  ];

  function leerVistaPreferida() {
    try {
      const v = localStorage.getItem(CLAVE_VISTA);
      if (v === "lista" || v === "cuadricula") return v;
    } catch (_err) {
      // Sin acción.
    }
    return "cuadricula";
  }

  function prefiereMovimientoReducido() {
    return Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  const estado = {
    datos: null,
    sesion: window.GitHubAdmin.leerSesion(),
    contadorCambios: 0,
    imagenesPendientes: new Map(),
    imagenSeleccionadaRecurso: null,
    imagenSeleccionadaCategoria: null,
    imagenSeleccionadaPortada: null,
    filtroDisciplina: "todas",
    filtroCategoria: "todas",
    filtroNivel: "todos",
    filtroTipo: "todos",
    orden: "editorial",
    vista: leerVistaPreferida(),
    consulta: ""
  };

  const disparadoresModal = new WeakMap();

  // Referencias DOM
  const elBarraAdmin = document.getElementById("barra-admin");
  const elAdminEstado = document.getElementById("admin-estado-texto");
  const elAdminProgreso = document.getElementById("admin-progreso");
  const elBtnAdminAnadir = document.getElementById("btn-admin-anadir");
  const elBtnAdminCategorias = document.getElementById("btn-admin-categorias");
  const elBtnAdminPortada = document.getElementById("btn-admin-portada");
  const elBtnAdminExportar = document.getElementById("btn-admin-exportar");
  const elBtnAdminImportar = document.getElementById("btn-admin-importar");
  const elInputImportarJson = document.getElementById("input-importar-json");
  const elBtnAdminPublicar = document.getElementById("btn-admin-publicar");
  const elBtnAdminCerrarSesion = document.getElementById("btn-admin-cerrar-sesion");

  const elHeroImagen = document.getElementById("hero-imagen");
  const elHeroTitulo = document.getElementById("titulo-principal");
  const elHeroSubtitulo = document.getElementById("hero-subtitulo");
  const elHeroAutor = document.getElementById("hero-autor");
  const elHeroEnlaces = document.getElementById("hero-enlaces");
  const elHeroCredito = document.getElementById("hero-credito");

  const elInputBuscar = document.getElementById("input-buscar");
  const elBtnLimpiarBusqueda = document.getElementById("btn-limpiar-busqueda");
  const elFiltrosDisciplinas = document.getElementById("filtros-disciplinas");
  const elFiltrosDesplegable = document.getElementById("filtros-desplegable");
  const elFiltrosDesplegableTexto = document.getElementById("filtros-desplegable-texto");
  const elSelectCategoria = document.getElementById("select-categoria");
  const elSelectNivel = document.getElementById("select-nivel");
  const elSelectTipo = document.getElementById("select-tipo");
  const elSelectOrden = document.getElementById("select-orden");
  const elBtnVistaCuadricula = document.getElementById("btn-vista-cuadricula");
  const elBtnVistaLista = document.getElementById("btn-vista-lista");
  const elBtnLimpiarFiltros = document.getElementById("btn-limpiar-filtros");
  const elBtnCopiarVista = document.getElementById("btn-copiar-vista");
  const elContador = document.getElementById("contador-resultados");
  const elEstadoCarga = document.getElementById("estado-carga");
  const elListado = document.getElementById("listado-catalogo");
  const elPieActualizacion = document.getElementById("pie-actualizacion");
  const elToast = document.getElementById("aviso-toast");

  const modalFicha = document.getElementById("modal-ficha");
  const modalAdmin = document.getElementById("modal-admin");
  const formAdmin = document.getElementById("form-admin");
  const elAdminError = document.getElementById("admin-error");
  const elBtnModalCerrarSesion = document.getElementById("btn-modal-cerrar-sesion");

  const modalPortada = document.getElementById("modal-portada");
  const formPortada = document.getElementById("form-portada");
  const elPortadaArchivo = document.getElementById("portada-imagen-archivo");
  const elPortadaEstado = document.getElementById("portada-imagen-estado");
  const elPortadaUrl = document.getElementById("portada-imagen-url");
  const elPortadaEncuadre = document.getElementById("portada-encuadre");
  const elPortadaCredito = document.getElementById("portada-credito");
  const elPortadaPreviewWrap = document.getElementById("portada-imagen-preview-wrap");
  const elPortadaPreview = document.getElementById("portada-imagen-preview");

  const modalRecurso = document.getElementById("modal-recurso");
  const formRecurso = document.getElementById("form-recurso");
  const elRecImagenArchivo = document.getElementById("rec-imagen-archivo");
  const elRecImagenEstado = document.getElementById("rec-imagen-estado");
  const elRecImagenUrl = document.getElementById("rec-imagen-url");
  const elRecEncuadre = document.getElementById("rec-encuadre");
  const elRecCredito = document.getElementById("rec-credito-imagen");
  const elRecPreviewWrap = document.getElementById("rec-imagen-preview-wrap");
  const elRecPreview = document.getElementById("rec-imagen-preview");

  const modalCategorias = document.getElementById("modal-categorias");
  const formCategoria = document.getElementById("form-categoria");
  const elCatArchivo = document.getElementById("cat-imagen-archivo");
  const elCatEstado = document.getElementById("cat-imagen-estado");
  const elCatImagen = document.getElementById("cat-imagen");
  const elCatPreviewWrap = document.getElementById("cat-imagen-preview-wrap");
  const elCatPreview = document.getElementById("cat-imagen-preview");
  const elListaCategorias = document.getElementById("lista-gestion-categorias");
  const elBtnCancelarEditCat = document.getElementById("btn-cancelar-edit-cat");
  const elBtnGuardarCat = document.getElementById("btn-guardar-cat");

  const elBtnSubir = document.getElementById("btn-subir");
  const mqMovil = window.matchMedia("(max-width: 768px)");
  let toastTimer = null;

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

  function svgLinea(paths, size) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths;
    return svg;
  }

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function slugify(texto) {
    return normalizarTexto(texto)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function generarId(prefijo) {
    return prefijo + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function encuadreValido(valor) {
    if (valor === "top" || valor === "bottom" || valor === "center") return valor;
    return "center";
  }

  function asignarFallbackImagen(img) {
    img.addEventListener("error", () => {
      if (img.dataset.fallbackAplicado === "1") {
        img.style.visibility = "hidden";
        return;
      }
      img.dataset.fallbackAplicado = "1";
      img.src = RESPALDO_IMAGEN;
    });
  }

  function establecerPreview(imgEl, wrapEl, src, encuadre) {
    imgEl.dataset.fallbackAplicado = "";
    imgEl.style.visibility = "";
    if (src) {
      imgEl.src = src;
      imgEl.style.objectPosition = encuadreValido(encuadre);
      wrapEl.hidden = false;
    } else {
      imgEl.removeAttribute("src");
      wrapEl.hidden = true;
    }
  }

  function abrirModal(dlg, focoInicial) {
    if (document.activeElement && typeof document.activeElement.focus === "function") {
      disparadoresModal.set(dlg, document.activeElement);
    }
    if (!dlg.open) dlg.showModal();
    if (focoInicial && typeof focoInicial.focus === "function") {
      focoInicial.focus();
    }
  }

  function registrarCierreAccesibleModal(dlg, onCloseExtra) {
    dlg.addEventListener("click", (e) => {
      if (e.target !== dlg) return;
      if (e.clientX === 0 && e.clientY === 0) return;
      const rect = dlg.getBoundingClientRect();
      const fuera =
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom;
      if (fuera) dlg.close();
    });
    dlg.addEventListener("close", () => {
      if (typeof onCloseExtra === "function") onCloseExtra();
      const origen = disparadoresModal.get(dlg);
      if (origen && origen.isConnected && typeof origen.focus === "function") {
        origen.focus();
      }
    });
  }

  function obtenerDisciplinas() {
    const set = new Set();
    (estado.datos.categorias || []).forEach((c) => {
      if (c.disciplina) set.add(c.disciplina);
    });
    (estado.datos.recursos || []).forEach((r) => {
      if (r.disciplina) set.add(r.disciplina);
    });
    const lista = Array.from(set);
    lista.sort((a, b) => {
      const ia = ORDEN_DISCIPLINAS.indexOf(a);
      const ib = ORDEN_DISCIPLINAS.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b, "es");
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return lista;
  }

  function obtenerNiveles() {
    const set = new Set();
    (estado.datos.recursos || []).forEach((r) => {
      if (r.nivel) set.add(r.nivel);
    });
    const lista = Array.from(set);
    lista.sort((a, b) => {
      const ia = ORDEN_NIVELES.indexOf(a);
      const ib = ORDEN_NIVELES.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b, "es");
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return lista;
  }

  function contarFiltrosSecundariosActivos() {
    let n = 0;
    if (estado.filtroCategoria !== "todas") n += 1;
    if (estado.filtroNivel !== "todos") n += 1;
    if (estado.filtroTipo !== "todos") n += 1;
    if (estado.orden !== "editorial") n += 1;
    return n;
  }

  function sincronizarDesplegableFiltros(forzarEstado) {
    const activos = contarFiltrosSecundariosActivos();
    elFiltrosDesplegableTexto.textContent =
      activos > 0 ? "Más filtros y vista (" + activos + ")" : "Más filtros y vista";
    if (!mqMovil.matches) {
      elFiltrosDesplegable.open = true;
    } else if (forzarEstado) {
      elFiltrosDesplegable.open = activos > 0 || estado.vista === "lista";
    }
  }

  function leerParametrosUrl() {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const disc = params.get("disciplina");
    const cat = params.get("categoria");
    const nivel = params.get("nivel");
    const tipo = params.get("tipo");
    const orden = params.get("orden");
    const vista = params.get("vista");

    if (q !== null) {
      estado.consulta = q;
      elInputBuscar.value = q;
    }
    if (disc) estado.filtroDisciplina = disc;
    if (cat) estado.filtroCategoria = cat;
    if (nivel) {
      estado.filtroNivel =
        nivel === "2.º de Bachillerato" ? "2.º de Bachillerato (PAU)" : nivel;
    }
    if (tipo) estado.filtroTipo = tipo;
    if (orden === "editorial" || orden === "az" || orden === "recientes") estado.orden = orden;
    if (vista === "lista" || vista === "cuadricula") estado.vista = vista;
  }

  function sincronizarUrl() {
    const params = new URLSearchParams();
    if (estado.consulta.trim()) params.set("q", estado.consulta.trim());
    if (estado.filtroDisciplina !== "todas") params.set("disciplina", estado.filtroDisciplina);
    if (estado.filtroCategoria !== "todas") params.set("categoria", estado.filtroCategoria);
    if (estado.filtroNivel !== "todos") params.set("nivel", estado.filtroNivel);
    if (estado.filtroTipo !== "todos") params.set("tipo", estado.filtroTipo);
    if (estado.orden !== "editorial") params.set("orden", estado.orden);
    if (estado.vista !== "cuadricula") params.set("vista", estado.vista);

    const qs = params.toString();
    const nuevaUrl = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
    window.history.replaceState(null, "", nuevaUrl);
  }

  function marcarCambioLocal() {
    estado.contadorCambios += 1;
    estado.datos.meta.actualizado = new Date().toISOString().slice(0, 10);
    actualizarBarraAdmin();
  }

  function contarImagenesReferenciadasPendientes() {
    const refs = new Set();
    if (estado.datos && estado.datos.meta && estado.datos.meta.imagen_cabecera) {
      refs.add(estado.datos.meta.imagen_cabecera);
    }
    if (estado.datos) {
      (estado.datos.categorias || []).forEach((c) => {
        if (c.imagen) refs.add(c.imagen);
      });
      (estado.datos.recursos || []).forEach((r) => {
        if (r.imagen) refs.add(r.imagen);
      });
    }
    let count = 0;
    for (const ruta of estado.imagenesPendientes.keys()) {
      if (refs.has(ruta)) count += 1;
    }
    return count;
  }

  function actualizarBarraAdmin() {
    const activa = Boolean(estado.sesion);
    elBarraAdmin.hidden = !activa;
    elBtnModalCerrarSesion.hidden = !activa;
    if (!activa) {
      elAdminProgreso.hidden = true;
      return;
    }
    const base =
      "Edición activa en " +
      estado.sesion.owner +
      "/" +
      estado.sesion.repo +
      " (" +
      estado.sesion.branch +
      ")";
    if (estado.contadorCambios > 0) {
      const nImg = contarImagenesReferenciadasPendientes();
      const txtCambios =
        estado.contadorCambios === 1
          ? "1 cambio sin publicar"
          : estado.contadorCambios + " cambios sin publicar";
      const txtImg =
        nImg > 0
          ? " · " + nImg + (nImg === 1 ? " imagen pendiente" : " imágenes pendientes")
          : "";
      elAdminEstado.textContent = base + " · " + txtCambios + txtImg;
    } else {
      elAdminEstado.textContent = base;
    }
  }

  function obtenerSrcImagen(ruta) {
    if (!ruta) return "";
    const pendiente = estado.imagenesPendientes.get(ruta);
    if (pendiente && pendiente.dataUrl) {
      return pendiente.dataUrl;
    }
    if (ruta === "./assets/img/hero-cartografia.webp") {
      return ruta + "?v=" + VERSION_ASSETS;
    }
    return ruta;
  }

  function renderizarCreditoPortada(credito) {
    elHeroCredito.textContent = "";
    const limpio = String(credito || "")
      .replace(/^(Cartografía|Fotografía):\s*/i, "")
      .trim();
    if (!limpio) return;
    elHeroCredito.appendChild(document.createTextNode("Cartografía: "));
    const marca = "Typus Orbis Terrarum";
    const idx = limpio.indexOf(marca);
    if (idx >= 0) {
      if (idx > 0) {
        elHeroCredito.appendChild(document.createTextNode(limpio.slice(0, idx)));
      }
      elHeroCredito.appendChild(crearEl("em", "", marca));
      const resto = limpio.slice(idx + marca.length);
      if (resto) {
        elHeroCredito.appendChild(document.createTextNode(resto));
      }
    } else {
      elHeroCredito.appendChild(document.createTextNode(limpio));
    }
  }

  function renderizarPortada() {
    const meta = estado.datos.meta || {};
    document.title = meta.titulo || "Recursos de Geografía, Historia e Historia del Arte";
    elHeroTitulo.textContent = meta.titulo || "";
    elHeroSubtitulo.textContent = meta.subtitulo || "";
    elHeroAutor.textContent = meta.autor || "";
    if (meta.imagen_cabecera) {
      elHeroImagen.dataset.fallbackAplicado = "";
      elHeroImagen.style.visibility = "";
      elHeroImagen.src = obtenerSrcImagen(meta.imagen_cabecera);
      elHeroImagen.alt = meta.titulo || "Mapamundi Typus Orbis Terrarum de Abraham Ortelius (1570)";
    }
    elHeroImagen.style.objectPosition = encuadreValido(meta.encuadre_cabecera);
    renderizarCreditoPortada(meta.credito_cabecera);

    elHeroEnlaces.innerHTML = "";
    (meta.enlaces_institucionales || []).forEach((item, idx) => {
      if (idx > 0) elHeroEnlaces.appendChild(crearEl("span", "sep", "·"));
      const a = crearEl("a", "", item.etiqueta);
      a.href = item.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      elHeroEnlaces.appendChild(a);
    });

    elPieActualizacion.textContent = "Última actualización: " + (meta.actualizado || "—");
  }

  function actualizarBotonesVista() {
    const esLista = estado.vista === "lista";
    elListado.classList.toggle("modo-lista", esLista);
    elBtnVistaCuadricula.setAttribute("aria-pressed", String(!esLista));
    elBtnVistaLista.setAttribute("aria-pressed", String(esLista));
  }

  function renderizarFiltros() {
    const disciplinas = obtenerDisciplinas();
    elFiltrosDisciplinas.innerHTML = "";

    const btnTodas = crearEl("button", "btn-disciplina", "Todas");
    btnTodas.type = "button";
    btnTodas.setAttribute("aria-pressed", String(estado.filtroDisciplina === "todas"));
    btnTodas.addEventListener("click", () => {
      estado.filtroDisciplina = "todas";
      estado.filtroCategoria = "todas";
      renderizarTodo();
    });
    elFiltrosDisciplinas.appendChild(btnTodas);

    disciplinas.forEach((disc) => {
      const btn = crearEl("button", "btn-disciplina", disc);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(estado.filtroDisciplina === disc));
      btn.addEventListener("click", () => {
        estado.filtroDisciplina = disc;
        estado.filtroCategoria = "todas";
        renderizarTodo();
      });
      elFiltrosDisciplinas.appendChild(btn);
    });

    // Categorías combinables según disciplina seleccionada
    const categoriasDisponibles = [];
    const seenCat = new Set();
    (estado.datos.categorias || []).forEach((c) => {
      if (estado.filtroDisciplina === "todas" || c.disciplina === estado.filtroDisciplina) {
        if (!seenCat.has(c.nombre)) {
          seenCat.add(c.nombre);
          categoriasDisponibles.push(c.nombre);
        }
      }
    });
    (estado.datos.recursos || []).forEach((r) => {
      if (estado.filtroDisciplina === "todas" || r.disciplina === estado.filtroDisciplina) {
        if (r.categoria && !seenCat.has(r.categoria)) {
          seenCat.add(r.categoria);
          categoriasDisponibles.push(r.categoria);
        }
      }
    });

    if (estado.filtroCategoria !== "todas" && !seenCat.has(estado.filtroCategoria)) {
      estado.filtroCategoria = "todas";
    }

    elSelectCategoria.innerHTML = "";
    const optAllCat = document.createElement("option");
    optAllCat.value = "todas";
    optAllCat.textContent = "Todas las categorías";
    elSelectCategoria.appendChild(optAllCat);

    categoriasDisponibles.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      if (cat === estado.filtroCategoria) opt.selected = true;
      elSelectCategoria.appendChild(opt);
    });

    // Niveles educativos sincronizados con data/recursos.json
    const niveles = obtenerNiveles();
    if (estado.filtroNivel !== "todos" && !niveles.includes(estado.filtroNivel)) {
      estado.filtroNivel = "todos";
    }
    elSelectNivel.innerHTML = "";
    const optAllNiv = document.createElement("option");
    optAllNiv.value = "todos";
    optAllNiv.textContent = "Todos los niveles";
    elSelectNivel.appendChild(optAllNiv);

    niveles.forEach((niv) => {
      const opt = document.createElement("option");
      opt.value = niv;
      opt.textContent = niv;
      if (niv === estado.filtroNivel) opt.selected = true;
      elSelectNivel.appendChild(opt);
    });

    elSelectTipo.value = estado.filtroTipo;
    elSelectOrden.value = estado.orden;
    elBtnLimpiarBusqueda.hidden = estado.consulta.length === 0;
    elBtnLimpiarFiltros.hidden = !(
      estado.filtroDisciplina !== "todas" ||
      estado.filtroCategoria !== "todas" ||
      estado.filtroNivel !== "todos" ||
      estado.filtroTipo !== "todos" ||
      estado.orden !== "editorial" ||
      estado.consulta.trim() !== ""
    );

    actualizarBotonesVista();
    sincronizarDesplegableFiltros(false);
    sincronizarUrl();
  }

  function recursoCoincide(r) {
    if (estado.filtroDisciplina !== "todas" && r.disciplina !== estado.filtroDisciplina) return false;
    if (estado.filtroCategoria !== "todas" && r.categoria !== estado.filtroCategoria) return false;
    if (estado.filtroNivel !== "todos" && r.nivel !== estado.filtroNivel) return false;
    if (estado.filtroTipo !== "todos" && r.tipo !== estado.filtroTipo) return false;
    if (estado.consulta.trim()) {
      const q = normalizarTexto(estado.consulta.trim());
      const etiquetasTxt = Array.isArray(r.etiquetas) ? r.etiquetas.join(" ") : "";
      const pajar = normalizarTexto(
        [r.titulo, r.descripcion, etiquetasTxt, r.disciplina, r.categoria, r.nivel, r.tipo, r.url].join(" ")
      );
      if (!pajar.includes(q)) return false;
    }
    return true;
  }

  function abrirFichaRecurso(rec) {
    document.getElementById("ficha-titulo").textContent = rec.titulo;

    const img = document.getElementById("ficha-imagen");
    img.dataset.fallbackAplicado = "";
    img.style.visibility = "";
    const src = obtenerSrcImagen(rec.imagen) || (estado.datos.meta && estado.datos.meta.imagen_cabecera) || "";
    if (src) {
      img.src = src;
      img.alt = rec.titulo;
      img.style.objectPosition = encuadreValido(rec.encuadre_imagen);
    } else {
      img.removeAttribute("src");
    }

    const credEl = document.getElementById("ficha-credito");
    credEl.textContent = rec.credito_imagen ? "Fotografía: " + rec.credito_imagen : "";
    credEl.hidden = !rec.credito_imagen;

    const etiqEl = document.getElementById("ficha-etiquetas");
    etiqEl.innerHTML = "";
    const tagDisc = crearEl("span", "etiqueta etiqueta-disciplina", rec.disciplina);
    tagDisc.setAttribute("data-disc", slugify(rec.disciplina));
    etiqEl.appendChild(tagDisc);
    if (rec.categoria && rec.categoria !== rec.disciplina) {
      etiqEl.appendChild(crearEl("span", "etiqueta", rec.categoria));
    }

    document.getElementById("ficha-descripcion").textContent =
      rec.descripcion || "Sin descripción detallada registrada.";

    const avisoEl = document.getElementById("ficha-aviso");
    if (rec.aviso_origen) {
      avisoEl.textContent = rec.aviso_origen;
      avisoEl.hidden = false;
    } else {
      avisoEl.textContent = "";
      avisoEl.hidden = true;
    }

    const tagsLista = document.getElementById("ficha-tags-lista");
    tagsLista.innerHTML = "";
    if (Array.isArray(rec.etiquetas) && rec.etiquetas.length > 0) {
      rec.etiquetas.forEach((tag) => {
        tagsLista.appendChild(crearEl("span", "etiqueta", tag));
      });
    }

    document.getElementById("ficha-url-texto").textContent = rec.url;

    const enlace = document.getElementById("ficha-enlace");
    enlace.href = rec.url;
    enlace.textContent = rec.tipo === "Documento PDF" ? "Abrir documento" : "Abrir recurso";

    abrirModal(modalFicha, modalFicha.querySelector(".btn-cerrar"));
  }

  function renderizarTarjeta(rec, idxGlobal, totalGlobal) {
    const li = crearEl("li", "tarjeta-recurso");

    // Imagen 16:9 con encuadre configurable y respaldo onerror
    const linkImg = crearEl("a", "tarjeta-imagen-enlace");
    linkImg.href = rec.url;
    linkImg.target = "_blank";
    linkImg.rel = "noopener noreferrer";
    linkImg.setAttribute("tabindex", "-1");
    linkImg.setAttribute("aria-hidden", "true");

    const img = crearEl("img", "tarjeta-imagen");
    img.src = obtenerSrcImagen(rec.imagen) || RESPALDO_IMAGEN;
    img.alt = rec.titulo;
    img.loading = "lazy";
    img.decoding = "async";
    img.style.objectPosition = encuadreValido(rec.encuadre_imagen);
    asignarFallbackImagen(img);
    linkImg.appendChild(img);
    li.appendChild(linkImg);

    // Cuerpo
    const cuerpo = crearEl("div", "tarjeta-cuerpo");

    const tags = crearEl("div", "tarjeta-etiquetas");
    const tagDisc = crearEl("span", "etiqueta etiqueta-disciplina", rec.disciplina);
    tagDisc.setAttribute("data-disc", slugify(rec.disciplina));
    tags.appendChild(tagDisc);
    if (rec.categoria && rec.categoria !== rec.disciplina) {
      tags.appendChild(crearEl("span", "etiqueta", rec.categoria));
    }
    cuerpo.appendChild(tags);

    const h3 = crearEl("h3", "tarjeta-titulo");
    const aTit = crearEl("a", "", rec.titulo);
    aTit.href = rec.url;
    aTit.target = "_blank";
    aTit.rel = "noopener noreferrer";
    h3.appendChild(aTit);
    cuerpo.appendChild(h3);

    if (rec.descripcion) {
      cuerpo.appendChild(crearEl("p", "tarjeta-descripcion", rec.descripcion));
    }

    if (rec.aviso_origen) {
      cuerpo.appendChild(crearEl("p", "tarjeta-aviso", rec.aviso_origen));
    }

    li.appendChild(cuerpo);

    // Pie con enlaces, ficha, controles de edición y crédito fotográfico
    const pie = crearEl("div", "tarjeta-pie");
    const filaAcc = crearEl("div", "tarjeta-acciones-fila");

    const enlacesPrimarios = crearEl("div", "tarjeta-enlaces-primarios");

    const enlaceAbrir = crearEl("a", "tarjeta-enlace");
    enlaceAbrir.href = rec.url;
    enlaceAbrir.target = "_blank";
    enlaceAbrir.rel = "noopener noreferrer";
    enlaceAbrir.appendChild(
      crearEl("span", "", rec.tipo === "Documento PDF" ? "Abrir documento" : "Abrir recurso")
    );
    enlaceAbrir.appendChild(svgLinea('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>', 13));
    enlacesPrimarios.appendChild(enlaceAbrir);

    const btnFicha = crearEl("button", "btn-ver-ficha", "Ver ficha");
    btnFicha.type = "button";
    btnFicha.setAttribute("aria-label", "Ver ficha de " + rec.titulo);
    btnFicha.addEventListener("click", () => abrirFichaRecurso(rec));
    enlacesPrimarios.appendChild(btnFicha);

    filaAcc.appendChild(enlacesPrimarios);

    if (estado.sesion) {
      const ctrl = crearEl("div", "tarjeta-controles-admin");

      const bUp = crearEl("button", "btn-mini", "Subir");
      bUp.type = "button";
      bUp.disabled = idxGlobal <= 0 || estado.orden !== "editorial";
      bUp.setAttribute("aria-label", "Subir orden de " + rec.titulo);
      bUp.addEventListener("click", () => moverRecurso(rec.id, -1));

      const bDown = crearEl("button", "btn-mini", "Bajar");
      bDown.type = "button";
      bDown.disabled = idxGlobal >= totalGlobal - 1 || estado.orden !== "editorial";
      bDown.setAttribute("aria-label", "Bajar orden de " + rec.titulo);
      bDown.addEventListener("click", () => moverRecurso(rec.id, 1));

      const bEdit = crearEl("button", "btn-mini", "Editar");
      bEdit.type = "button";
      bEdit.addEventListener("click", () => abrirModalRecurso(rec));

      const bDel = crearEl("button", "btn-mini btn-mini-peligro", "Eliminar");
      bDel.type = "button";
      bDel.addEventListener("click", () => eliminarRecurso(rec.id));

      ctrl.append(bUp, bDown, bEdit, bDel);
      filaAcc.appendChild(ctrl);
    }

    pie.appendChild(filaAcc);

    if (rec.credito_imagen) {
      pie.appendChild(crearEl("p", "tarjeta-credito", "Fotografía: " + rec.credito_imagen));
    }

    li.appendChild(pie);
    return li;
  }

  function renderizarCatalogo() {
    elListado.innerHTML = "";
    actualizarBotonesVista();

    const todos = estado.datos.recursos || [];
    const filtrados = todos.filter(recursoCoincide);

    elContador.textContent =
      "Mostrando " +
      filtrados.length +
      " de " +
      todos.length +
      (todos.length === 1 ? " recurso" : " recursos");

    if (filtrados.length === 0) {
      const vacio = crearEl("div", "estado-vacio");
      vacio.appendChild(crearEl("h2", "", "No se encontraron recursos"));
      vacio.appendChild(
        crearEl(
          "p",
          "",
          "Prueba con otro término de búsqueda o pulsa «Restablecer filtros» para volver al catálogo completo."
        )
      );
      elListado.appendChild(vacio);
      return;
    }

    if (estado.orden === "az" || estado.orden === "recientes") {
      const ordenados = filtrados.slice();
      if (estado.orden === "az") {
        ordenados.sort((a, b) =>
          String(a.titulo || "").localeCompare(String(b.titulo || ""), "es", { sensitivity: "base" })
        );
      } else {
        const indices = new Map(todos.map((item, idx) => [item.id, idx]));
        ordenados.sort((a, b) => {
          const fa = a.fecha_alta || "";
          const fb = b.fecha_alta || "";
          if (fa !== fb) return fb.localeCompare(fa);
          return (indices.get(b.id) || 0) - (indices.get(a.id) || 0);
        });
      }

      const sec = crearEl("section", "seccion-categoria");
      const cab = crearEl("div", "categoria-cabecera");
      const meta = crearEl("div", "categoria-meta");
      meta.appendChild(
        crearEl("h2", "categoria-titulo", estado.orden === "az" ? "Índice alfabético" : "Recursos más recientes")
      );
      cab.appendChild(meta);
      cab.appendChild(
        crearEl("span", "categoria-cuenta", ordenados.length === 1 ? "1 recurso" : ordenados.length + " recursos")
      );
      sec.appendChild(cab);

      const ul = crearEl("ul", "rejilla-recursos");
      ordenados.forEach((rec) => {
        const idxGlobal = todos.findIndex((x) => x.id === rec.id);
        ul.appendChild(renderizarTarjeta(rec, idxGlobal, todos.length));
      });
      sec.appendChild(ul);
      elListado.appendChild(sec);
      return;
    }

    const mapaCat = new Map();
    (estado.datos.categorias || []).forEach((c) => {
      mapaCat.set(c.disciplina + "||" + c.nombre, c);
    });

    const grupos = new Map();
    filtrados.forEach((rec) => {
      const key = rec.disciplina + "||" + rec.categoria;
      if (!grupos.has(key)) {
        const infoCat = mapaCat.get(key) || {
          nombre: rec.categoria,
          disciplina: rec.disciplina,
          descripcion: ""
        };
        grupos.set(key, { info: infoCat, items: [] });
      }
      grupos.get(key).items.push(rec);
    });

    for (const grupo of grupos.values()) {
      const sec = crearEl("section", "seccion-categoria");

      const cab = crearEl("div", "categoria-cabecera");
      const meta = crearEl("div", "categoria-meta");
      meta.appendChild(crearEl("p", "categoria-disciplina", grupo.info.disciplina));
      meta.appendChild(crearEl("h2", "categoria-titulo", grupo.info.nombre));
      if (grupo.info.descripcion) {
        meta.appendChild(crearEl("p", "categoria-descripcion", grupo.info.descripcion));
      }
      cab.appendChild(meta);
      cab.appendChild(
        crearEl(
          "span",
          "categoria-cuenta",
          grupo.items.length === 1 ? "1 recurso" : grupo.items.length + " recursos"
        )
      );
      sec.appendChild(cab);

      const ul = crearEl("ul", "rejilla-recursos");
      grupo.items.forEach((rec) => {
        const idxGlobal = todos.findIndex((x) => x.id === rec.id);
        ul.appendChild(renderizarTarjeta(rec, idxGlobal, todos.length));
      });
      sec.appendChild(ul);
      elListado.appendChild(sec);
    }
  }

  function renderizarTodo() {
    if (!estado.datos) return;
    actualizarBarraAdmin();
    renderizarPortada();
    renderizarFiltros();
    renderizarCatalogo();
  }

  function desplazarAlCatalogo() {
    const target = document.querySelector(".barra-filtros");
    if (target) {
      target.scrollIntoView({
        behavior: prefiereMovimientoReducido() ? "auto" : "smooth",
        block: "start"
      });
    }
  }

  // Operaciones CRUD en memoria
  function moverRecurso(id, delta) {
    const arr = estado.datos.recursos;
    const i = arr.findIndex((r) => r.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= arr.length) return;
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
    marcarCambioLocal();
    renderizarCatalogo();
  }

  function eliminarRecurso(id) {
    const rec = estado.datos.recursos.find((r) => r.id === id);
    if (!rec) return;
    if (!window.confirm("¿Eliminar el recurso «" + rec.titulo + "»?")) return;
    estado.datos.recursos = estado.datos.recursos.filter((r) => r.id !== id);
    marcarCambioLocal();
    renderizarTodo();
    mostrarToast("Recurso eliminado. Pulsa «Publicar cambios en GitHub» para guardar.");
  }

  function poblarSelectDisciplinas(selectEl, seleccionada) {
    selectEl.innerHTML = "";
    const lista = obtenerDisciplinas();
    ORDEN_DISCIPLINAS.forEach((d) => {
      if (!lista.includes(d)) lista.push(d);
    });
    lista.forEach((disc) => {
      const opt = document.createElement("option");
      opt.value = disc;
      opt.textContent = disc;
      if (disc === seleccionada) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  function poblarDatalistCategorias() {
    const dl = document.getElementById("datalist-categorias");
    dl.innerHTML = "";
    const set = new Set();
    (estado.datos.categorias || []).forEach((c) => set.add(c.nombre));
    set.forEach((nombre) => {
      const opt = document.createElement("option");
      opt.value = nombre;
      dl.appendChild(opt);
    });
  }

  function abrirModalPortada() {
    const meta = estado.datos.meta || {};
    estado.imagenSeleccionadaPortada = null;
    elPortadaArchivo.value = "";
    elPortadaEstado.textContent = "";
    document.getElementById("portada-titulo").value = meta.titulo || "";
    document.getElementById("portada-subtitulo").value = meta.subtitulo || "";
    document.getElementById("portada-autor").value = meta.autor || "";
    elPortadaUrl.value = meta.imagen_cabecera || "";
    elPortadaEncuadre.value = encuadreValido(meta.encuadre_cabecera);
    elPortadaCredito.value = meta.credito_cabecera || "";
    establecerPreview(
      elPortadaPreview,
      elPortadaPreviewWrap,
      obtenerSrcImagen(meta.imagen_cabecera),
      elPortadaEncuadre.value
    );
    abrirModal(modalPortada, document.getElementById("portada-titulo"));
  }

  function abrirModalRecurso(rec) {
    estado.imagenSeleccionadaRecurso = null;
    elRecImagenArchivo.value = "";
    elRecImagenEstado.textContent = "";

    const selDisc = document.getElementById("rec-disciplina");
    poblarSelectDisciplinas(
      selDisc,
      rec ? rec.disciplina : estado.filtroDisciplina !== "todas" ? estado.filtroDisciplina : "Geografía"
    );
    poblarDatalistCategorias();

    document.getElementById("modal-recurso-titulo").textContent = rec ? "Editar recurso" : "Añadir recurso";
    document.getElementById("rec-id").value = rec ? rec.id : "";
    document.getElementById("rec-titulo").value = rec ? rec.titulo : "";
    document.getElementById("rec-url").value = rec ? rec.url : "";
    document.getElementById("rec-categoria").value = rec
      ? rec.categoria
      : estado.filtroCategoria !== "todas"
      ? estado.filtroCategoria
      : "";

    const selNivel = document.getElementById("rec-nivel");
    const nivelRaw = rec && rec.nivel ? rec.nivel : "Secundaria y Bachillerato";
    const nivelVal =
      nivelRaw === "2.º de Bachillerato" ? "2.º de Bachillerato (PAU)" : nivelRaw;
    if (!Array.from(selNivel.options).some((o) => o.value === nivelVal)) {
      const optExtra = document.createElement("option");
      optExtra.value = nivelVal;
      optExtra.textContent = nivelVal;
      selNivel.appendChild(optExtra);
    }
    selNivel.value = nivelVal;

    document.getElementById("rec-tipo").value = rec ? rec.tipo || "Enlace web" : "Enlace web";
    document.getElementById("rec-descripcion").value = rec ? rec.descripcion || "" : "";
    document.getElementById("rec-etiquetas").value =
      rec && Array.isArray(rec.etiquetas) ? rec.etiquetas.join(", ") : "";
    elRecImagenUrl.value = rec ? rec.imagen || "" : "";
    elRecEncuadre.value = encuadreValido(rec && rec.encuadre_imagen);
    elRecCredito.value = rec ? rec.credito_imagen || "" : "";

    establecerPreview(
      elRecPreview,
      elRecPreviewWrap,
      rec ? obtenerSrcImagen(rec.imagen) : "",
      elRecEncuadre.value
    );
    abrirModal(modalRecurso, document.getElementById("rec-titulo"));
  }

  function renderizarListaCategorias() {
    elListaCategorias.innerHTML = "";
    (estado.datos.categorias || []).forEach((cat) => {
      const li = crearEl("li", "item-gestion-cat");
      const info = crearEl("div", "item-gestion-cat-info");
      info.appendChild(crearEl("p", "item-gestion-cat-nombre", cat.nombre));
      const count = estado.datos.recursos.filter(
        (r) => r.disciplina === cat.disciplina && r.categoria === cat.nombre
      ).length;
      info.appendChild(
        crearEl(
          "p",
          "item-gestion-cat-meta",
          cat.disciplina + " · " + count + (count === 1 ? " recurso" : " recursos")
        )
      );
      li.appendChild(info);

      const acc = crearEl("div", "item-gestion-cat-acciones");
      const bEd = crearEl("button", "btn-mini", "Editar");
      bEd.type = "button";
      bEd.addEventListener("click", () => {
        estado.imagenSeleccionadaCategoria = null;
        elCatArchivo.value = "";
        elCatEstado.textContent = "";
        document.getElementById("cat-id-edit").value = cat.id;
        document.getElementById("cat-nombre").value = cat.nombre;
        poblarSelectDisciplinas(document.getElementById("cat-disciplina"), cat.disciplina);
        document.getElementById("cat-descripcion").value = cat.descripcion || "";
        elCatImagen.value = cat.imagen || "";
        document.getElementById("cat-credito").value = cat.credito_imagen || "";
        establecerPreview(elCatPreview, elCatPreviewWrap, obtenerSrcImagen(cat.imagen), "center");
        elBtnGuardarCat.textContent = "Guardar categoría";
        elBtnCancelarEditCat.hidden = false;
        document.getElementById("cat-nombre").focus();
      });

      const bDel = crearEl("button", "btn-mini btn-mini-peligro", "Eliminar");
      bDel.type = "button";
      bDel.addEventListener("click", () => {
        const msg =
          count > 0
            ? "¿Eliminar la categoría «" + cat.nombre + "» y sus " + count + " recursos asociados?"
            : "¿Eliminar la categoría «" + cat.nombre + "»?";
        if (!window.confirm(msg)) return;
        estado.datos.categorias = estado.datos.categorias.filter((c) => c.id !== cat.id);
        if (count > 0) {
          estado.datos.recursos = estado.datos.recursos.filter(
            (r) => !(r.disciplina === cat.disciplina && r.categoria === cat.nombre)
          );
        }
        if (estado.filtroCategoria === cat.nombre) estado.filtroCategoria = "todas";
        marcarCambioLocal();
        renderizarListaCategorias();
        renderizarTodo();
        mostrarToast("Categoría eliminada.");
      });

      acc.append(bEd, bDel);
      li.appendChild(acc);
      elListaCategorias.appendChild(li);
    });
  }

  function resetearFormCategoria() {
    formCategoria.reset();
    estado.imagenSeleccionadaCategoria = null;
    elCatArchivo.value = "";
    elCatEstado.textContent = "";
    document.getElementById("cat-id-edit").value = "";
    poblarSelectDisciplinas(document.getElementById("cat-disciplina"), "Geografía");
    establecerPreview(elCatPreview, elCatPreviewWrap, "", "center");
    elBtnGuardarCat.textContent = "Añadir categoría";
    elBtnCancelarEditCat.hidden = true;
  }

  function validarEsquemaJson(data) {
    if (!data || typeof data !== "object") {
      return "el archivo no contiene un objeto JSON válido.";
    }
    if (!data.meta || typeof data.meta !== "object" || !data.meta.titulo) {
      return "falta el bloque «meta» con el campo «titulo».";
    }
    if (!Array.isArray(data.categorias)) {
      return "el campo «categorias» debe ser una lista.";
    }
    if (!Array.isArray(data.recursos)) {
      return "el campo «recursos» debe ser una lista.";
    }
    const catInvalida = data.categorias.find(
      (c) => !c || typeof c !== "object" || !c.nombre || !c.disciplina
    );
    if (catInvalida) {
      return "todas las categorías deben incluir «nombre» y «disciplina».";
    }
    const recInvalido = data.recursos.find(
      (r) => !r || typeof r !== "object" || !r.titulo || !r.url || !r.disciplina || !r.categoria
    );
    if (recInvalido) {
      return "todos los recursos deben incluir «titulo», «url», «disciplina» y «categoria».";
    }
    return null;
  }

  function exportarJson() {
    const contenido = JSON.stringify(estado.datos, null, 2) + "\n";
    const blob = new Blob([contenido], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "recursos.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    mostrarToast("Copia de recursos.json descargada.");
  }

  async function copiarEnlaceVista() {
    const url = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const tmp = document.createElement("textarea");
        tmp.value = url;
        tmp.setAttribute("readonly", "");
        tmp.style.position = "absolute";
        tmp.style.left = "-9999px";
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        tmp.remove();
      }
      mostrarToast("Enlace de esta vista copiado al portapapeles.");
    } catch (_err) {
      mostrarToast("No se pudo copiar el enlace automáticamente.");
    }
  }

  function abrirModalAdmin() {
    elAdminError.hidden = true;
    const cfg = estado.sesion || window.GitHubAdmin.CONFIG_DEFECTO;
    document.getElementById("gh-owner").value = cfg.owner || "orevir98-coder";
    document.getElementById("gh-repo").value = cfg.repo || "recursos-geografia-historia-arte";
    document.getElementById("gh-branch").value = cfg.branch || "main";
    document.getElementById("gh-token").value = cfg.token || "";
    elBtnModalCerrarSesion.hidden = !estado.sesion;
    abrirModal(modalAdmin, document.getElementById("gh-token"));
  }

  function cerrarSesionEdicion() {
    if (
      estado.contadorCambios > 0 &&
      !window.confirm("Hay cambios sin publicar en GitHub. ¿Cerrar la sesión de edición igualmente?")
    ) {
      return;
    }
    window.GitHubAdmin.borrarSesion();
    estado.sesion = null;
    estado.contadorCambios = 0;
    estado.imagenesPendientes.clear();
    elAdminProgreso.hidden = true;
    actualizarBarraAdmin();
    renderizarCatalogo();
    if (modalAdmin.open) modalAdmin.close();
    mostrarToast("Sesión de edición cerrada y token borrado.");
  }

  async function manejarArchivoWebP(file, prefijo, nombreBase, estadoEl, urlEl, previewImg, previewWrap, opciones) {
    const maxAncho = (opciones && opciones.maxAncho) || 1200;
    const maxBytes = (opciones && opciones.maxBytes) || 150 * 1024;
    const encuadreFn = opciones && opciones.encuadreFn;
    estadoEl.textContent = "Optimizando imagen a formato WebP (máx. " + maxAncho + " px)…";
    const opt = await window.GitHubAdmin.comprimirImagenAWebP(file, {
      maxAncho: maxAncho,
      maxBytes: maxBytes
    });
    const baseSlug = slugify(nombreBase || file.name.replace(/\.[^.]+$/, "")).slice(0, 32) || "imagen";
    const rutaNueva = "./assets/img/" + prefijo + "-" + baseSlug + "-" + Date.now().toString(36) + ".webp";
    urlEl.value = rutaNueva;
    establecerPreview(previewImg, previewWrap, opt.dataUrl, encuadreFn ? encuadreFn() : "center");
    estadoEl.textContent =
      "Lista para subir: " + opt.width + "×" + opt.height + " px · " + Math.round(opt.sizeBytes / 1024) + " KB (WebP).";
    return {
      ruta: rutaNueva,
      base64: opt.base64,
      dataUrl: opt.dataUrl
    };
  }

  // Fallback limpio en imágenes estáticas del documento
  asignarFallbackImagen(elHeroImagen);
  asignarFallbackImagen(document.getElementById("ficha-imagen"));
  asignarFallbackImagen(elRecPreview);
  asignarFallbackImagen(elCatPreview);
  asignarFallbackImagen(elPortadaPreview);

  // Cierre accesible por fondo exterior y retorno de foco en todos los modales
  registrarCierreAccesibleModal(modalFicha, () => {
    document.getElementById("ficha-imagen").removeAttribute("src");
  });
  registrarCierreAccesibleModal(modalAdmin);
  registrarCierreAccesibleModal(modalPortada);
  registrarCierreAccesibleModal(modalRecurso);
  registrarCierreAccesibleModal(modalCategorias);

  // Ajuste responsive del desplegable de filtros (abierto en >= 769px, plegado en <= 768px)
  sincronizarDesplegableFiltros(true);
  if (typeof mqMovil.addEventListener === "function") {
    mqMovil.addEventListener("change", () => sincronizarDesplegableFiltros(true));
  } else if (typeof mqMovil.addListener === "function") {
    mqMovil.addListener(() => sincronizarDesplegableFiltros(true));
  }

  // Botón flotante para volver arriba
  function actualizarBotonSubir() {
    if (!elBtnSubir) return;
    elBtnSubir.hidden = window.scrollY <= 500;
  }
  if (elBtnSubir) {
    elBtnSubir.addEventListener("click", () => {
      window.scrollTo({
        top: 0,
        behavior: prefiereMovimientoReducido() ? "auto" : "smooth"
      });
    });
    window.addEventListener("scroll", actualizarBotonSubir, { passive: true });
    actualizarBotonSubir();
  }

  // Aviso al cerrar la pestaña con cambios pendientes
  window.addEventListener("beforeunload", (e) => {
    if (estado.contadorCambios > 0 || contarImagenesReferenciadasPendientes() > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  // Listeners de interfaz pública
  const elNavCatalogo = document.getElementById("nav-catalogo");
  if (elNavCatalogo) {
    elNavCatalogo.addEventListener("click", (e) => {
      e.preventDefault();
      desplazarAlCatalogo();
    });
  }

  elInputBuscar.addEventListener("input", (e) => {
    estado.consulta = e.target.value;
    elBtnLimpiarBusqueda.hidden = estado.consulta.length === 0;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elBtnLimpiarBusqueda.addEventListener("click", () => {
    estado.consulta = "";
    elInputBuscar.value = "";
    elBtnLimpiarBusqueda.hidden = true;
    renderizarFiltros();
    renderizarCatalogo();
    elInputBuscar.focus();
  });

  elSelectCategoria.addEventListener("change", (e) => {
    estado.filtroCategoria = e.target.value;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elSelectNivel.addEventListener("change", (e) => {
    estado.filtroNivel = e.target.value;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elSelectTipo.addEventListener("change", (e) => {
    estado.filtroTipo = e.target.value;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elSelectOrden.addEventListener("change", (e) => {
    estado.orden = e.target.value;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elBtnVistaCuadricula.addEventListener("click", () => {
    estado.vista = "cuadricula";
    try { localStorage.setItem(CLAVE_VISTA, "cuadricula"); } catch (_err) {}
    renderizarFiltros();
    renderizarCatalogo();
  });

  elBtnVistaLista.addEventListener("click", () => {
    estado.vista = "lista";
    try { localStorage.setItem(CLAVE_VISTA, "lista"); } catch (_err) {}
    renderizarFiltros();
    renderizarCatalogo();
  });

  elBtnLimpiarFiltros.addEventListener("click", () => {
    estado.filtroDisciplina = "todas";
    estado.filtroCategoria = "todas";
    estado.filtroNivel = "todos";
    estado.filtroTipo = "todos";
    estado.orden = "editorial";
    estado.consulta = "";
    elInputBuscar.value = "";
    renderizarTodo();
    sincronizarDesplegableFiltros(true);
  });

  elBtnCopiarVista.addEventListener("click", copiarEnlaceVista);

  // Listeners de administración
  document.getElementById("btn-abrir-admin").addEventListener("click", abrirModalAdmin);
  elBtnAdminCerrarSesion.addEventListener("click", cerrarSesionEdicion);
  elBtnModalCerrarSesion.addEventListener("click", cerrarSesionEdicion);
  elBtnAdminAnadir.addEventListener("click", () => abrirModalRecurso(null));
  elBtnAdminPortada.addEventListener("click", abrirModalPortada);
  elBtnAdminExportar.addEventListener("click", exportarJson);
  elBtnAdminImportar.addEventListener("click", () => elInputImportarJson.click());

  elBtnAdminCategorias.addEventListener("click", () => {
    resetearFormCategoria();
    renderizarListaCategorias();
    abrirModal(modalCategorias, document.getElementById("cat-nombre"));
  });

  elBtnCancelarEditCat.addEventListener("click", resetearFormCategoria);

  // Importar copia JSON con validación estricta del esquema
  elInputImportarJson.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const errEsquema = validarEsquemaJson(parsed);
        if (errEsquema) {
          mostrarToast("JSON no válido: " + errEsquema);
          return;
        }
        const ok = window.confirm(
          "¿Reemplazar el catálogo en memoria con " +
            parsed.recursos.length +
            " recursos y " +
            parsed.categorias.length +
            " categorías? Después podrás revisarlo y publicarlo en GitHub."
        );
        if (!ok) return;
        estado.datos = parsed;
        estado.filtroDisciplina = "todas";
        estado.filtroCategoria = "todas";
        estado.filtroNivel = "todos";
        estado.filtroTipo = "todos";
        marcarCambioLocal();
        renderizarTodo();
        mostrarToast("Copia JSON importada. Pulsa «Publicar cambios en GitHub» para guardar.");
      } catch (_err) {
        mostrarToast("El archivo seleccionado no es un JSON válido.");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  });

  document.querySelectorAll("[data-cerrar-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dlg = document.getElementById(btn.getAttribute("data-cerrar-modal"));
      if (dlg) dlg.close();
    });
  });

  // Conexión con GitHub API
  formAdmin.addEventListener("submit", async (e) => {
    e.preventDefault();
    elAdminError.hidden = true;
    const cfg = {
      owner: document.getElementById("gh-owner").value.trim(),
      repo: document.getElementById("gh-repo").value.trim(),
      branch: document.getElementById("gh-branch").value.trim(),
      token: document.getElementById("gh-token").value.trim()
    };
    const btn = document.getElementById("btn-conectar-gh");
    btn.disabled = true;
    btn.textContent = "Verificando…";
    try {
      await window.GitHubAdmin.validarConexion(cfg);
      estado.sesion = window.GitHubAdmin.guardarSesion(cfg);
      modalAdmin.close();
      actualizarBarraAdmin();
      renderizarCatalogo();
      mostrarToast("Sesión de edición activada.");
    } catch (err) {
      elAdminError.textContent = err && err.message ? err.message : "No se pudo validar el token.";
      elAdminError.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Activar edición";
    }
  });

  // Portada: subida WebP hasta 1600 px y encuadre vertical
  elPortadaArchivo.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      estado.imagenSeleccionadaPortada = await manejarArchivoWebP(
        file,
        "hero",
        document.getElementById("portada-titulo").value || "cabecera",
        elPortadaEstado,
        elPortadaUrl,
        elPortadaPreview,
        elPortadaPreviewWrap,
        {
          maxAncho: 1600,
          maxBytes: 280 * 1024,
          encuadreFn: () => elPortadaEncuadre.value
        }
      );
    } catch (err) {
      estado.imagenSeleccionadaPortada = null;
      elPortadaEstado.textContent = err && err.message ? err.message : "Error al procesar la imagen.";
    }
  });

  elPortadaEncuadre.addEventListener("change", () => {
    elPortadaPreview.style.objectPosition = encuadreValido(elPortadaEncuadre.value);
  });

  elPortadaUrl.addEventListener("input", () => {
    const v = elPortadaUrl.value.trim();
    if (!estado.imagenSeleccionadaPortada || v !== estado.imagenSeleccionadaPortada.ruta) {
      establecerPreview(elPortadaPreview, elPortadaPreviewWrap, v, elPortadaEncuadre.value);
    }
  });

  formPortada.addEventListener("submit", (e) => {
    e.preventDefault();
    const titulo = document.getElementById("portada-titulo").value.trim();
    const subtitulo = document.getElementById("portada-subtitulo").value.trim();
    const autor = document.getElementById("portada-autor").value.trim();
    const imagen = elPortadaUrl.value.trim();
    const encuadre = encuadreValido(elPortadaEncuadre.value);
    const credito = elPortadaCredito.value.trim();
    if (!titulo) return;

    if (estado.imagenSeleccionadaPortada && imagen === estado.imagenSeleccionadaPortada.ruta) {
      estado.imagenesPendientes.set(imagen, {
        base64: estado.imagenSeleccionadaPortada.base64,
        dataUrl: estado.imagenSeleccionadaPortada.dataUrl
      });
    }

    estado.datos.meta.titulo = titulo;
    estado.datos.meta.subtitulo = subtitulo;
    estado.datos.meta.autor = autor;
    if (imagen) estado.datos.meta.imagen_cabecera = imagen;
    estado.datos.meta.encuadre_cabecera = encuadre;
    estado.datos.meta.credito_cabecera = credito;

    estado.imagenSeleccionadaPortada = null;
    marcarCambioLocal();
    modalPortada.close();
    renderizarPortada();
    mostrarToast("Portada actualizada. Pulsa «Publicar cambios en GitHub» para guardar.");
  });

  // Recurso: subida WebP hasta 1200 px y encuadre vertical
  elRecImagenArchivo.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      estado.imagenSeleccionadaRecurso = await manejarArchivoWebP(
        file,
        "subida",
        document.getElementById("rec-titulo").value,
        elRecImagenEstado,
        elRecImagenUrl,
        elRecPreview,
        elRecPreviewWrap,
        {
          maxAncho: 1200,
          maxBytes: 150 * 1024,
          encuadreFn: () => elRecEncuadre.value
        }
      );
    } catch (err) {
      estado.imagenSeleccionadaRecurso = null;
      elRecImagenEstado.textContent = err && err.message ? err.message : "Error al procesar la imagen.";
    }
  });

  elRecEncuadre.addEventListener("change", () => {
    elRecPreview.style.objectPosition = encuadreValido(elRecEncuadre.value);
  });

  elRecImagenUrl.addEventListener("input", () => {
    const v = elRecImagenUrl.value.trim();
    if (!estado.imagenSeleccionadaRecurso || v !== estado.imagenSeleccionadaRecurso.ruta) {
      establecerPreview(elRecPreview, elRecPreviewWrap, v, elRecEncuadre.value);
    }
  });

  formRecurso.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("rec-id").value;
    const titulo = document.getElementById("rec-titulo").value.trim();
    const url = document.getElementById("rec-url").value.trim();
    const disciplina = document.getElementById("rec-disciplina").value.trim();
    const categoria = document.getElementById("rec-categoria").value.trim();
    const nivel = document.getElementById("rec-nivel").value;
    const tipo = document.getElementById("rec-tipo").value;
    const descripcion = document.getElementById("rec-descripcion").value.trim();
    const etiquetas = document
      .getElementById("rec-etiquetas")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const imagenRuta = elRecImagenUrl.value.trim() || RESPALDO_IMAGEN;
    const encuadre = encuadreValido(elRecEncuadre.value);
    const creditoImagen = elRecCredito.value.trim();

    if (!titulo || !url || !disciplina || !categoria) return;

    if (estado.imagenSeleccionadaRecurso && imagenRuta === estado.imagenSeleccionadaRecurso.ruta) {
      estado.imagenesPendientes.set(imagenRuta, {
        base64: estado.imagenSeleccionadaRecurso.base64,
        dataUrl: estado.imagenSeleccionadaRecurso.dataUrl
      });
    }

    const existeCat = estado.datos.categorias.some(
      (c) => c.disciplina === disciplina && c.nombre === categoria
    );
    if (!existeCat) {
      estado.datos.categorias.push({
        id: generarId("cat"),
        nombre: categoria,
        disciplina: disciplina,
        descripcion: "",
        imagen: imagenRuta,
        credito_imagen: creditoImagen
      });
    }

    const previo = id ? estado.datos.recursos.find((r) => r.id === id) : null;
    const nuevo = {
      id: id || generarId("rec"),
      titulo: titulo,
      url: url,
      descripcion: descripcion,
      disciplina: disciplina,
      categoria: categoria,
      nivel: nivel,
      tipo: tipo,
      etiquetas: etiquetas,
      imagen: imagenRuta,
      encuadre_imagen: encuadre,
      credito_imagen: creditoImagen,
      es_local: /^\.\/archivos\//.test(url),
      aviso_origen: previo ? previo.aviso_origen || "" : "",
      fecha_alta: previo && previo.fecha_alta ? previo.fecha_alta : new Date().toISOString().slice(0, 10)
    };

    if (id) {
      const idx = estado.datos.recursos.findIndex((r) => r.id === id);
      if (idx >= 0) estado.datos.recursos[idx] = nuevo;
      mostrarToast("Recurso actualizado. Pulsa «Publicar cambios en GitHub» para guardar.");
    } else {
      estado.datos.recursos.unshift(nuevo);
      mostrarToast("Recurso añadido. Pulsa «Publicar cambios en GitHub» para guardar.");
    }

    estado.imagenSeleccionadaRecurso = null;
    marcarCambioLocal();
    modalRecurso.close();
    renderizarTodo();
  });

  // Categoría: subida WebP hasta 1200 px
  elCatArchivo.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      estado.imagenSeleccionadaCategoria = await manejarArchivoWebP(
        file,
        "cat",
        document.getElementById("cat-nombre").value,
        elCatEstado,
        elCatImagen,
        elCatPreview,
        elCatPreviewWrap,
        { maxAncho: 1200, maxBytes: 150 * 1024 }
      );
    } catch (err) {
      estado.imagenSeleccionadaCategoria = null;
      elCatEstado.textContent = err && err.message ? err.message : "Error al procesar la imagen.";
    }
  });

  elCatImagen.addEventListener("input", () => {
    const v = elCatImagen.value.trim();
    if (!estado.imagenSeleccionadaCategoria || v !== estado.imagenSeleccionadaCategoria.ruta) {
      establecerPreview(elCatPreview, elCatPreviewWrap, v, "center");
    }
  });

  formCategoria.addEventListener("submit", (e) => {
    e.preventDefault();
    const idEdit = document.getElementById("cat-id-edit").value;
    const nombre = document.getElementById("cat-nombre").value.trim();
    const disciplina = document.getElementById("cat-disciplina").value.trim();
    const descripcion = document.getElementById("cat-descripcion").value.trim();
    const imagen = elCatImagen.value.trim() || RESPALDO_IMAGEN;
    const credito = document.getElementById("cat-credito").value.trim();

    if (!nombre || !disciplina) return;

    if (estado.imagenSeleccionadaCategoria && imagen === estado.imagenSeleccionadaCategoria.ruta) {
      estado.imagenesPendientes.set(imagen, {
        base64: estado.imagenSeleccionadaCategoria.base64,
        dataUrl: estado.imagenSeleccionadaCategoria.dataUrl
      });
    }

    if (idEdit) {
      const cat = estado.datos.categorias.find((c) => c.id === idEdit);
      if (cat) {
        const oldNombre = cat.nombre;
        const oldDisc = cat.disciplina;
        cat.nombre = nombre;
        cat.disciplina = disciplina;
        cat.descripcion = descripcion;
        cat.imagen = imagen;
        cat.credito_imagen = credito;
        estado.datos.recursos.forEach((r) => {
          if (r.disciplina === oldDisc && r.categoria === oldNombre) {
            r.disciplina = disciplina;
            r.categoria = nombre;
          }
        });
      }
      mostrarToast("Categoría actualizada.");
    } else {
      estado.datos.categorias.push({
        id: generarId("cat"),
        nombre: nombre,
        disciplina: disciplina,
        descripcion: descripcion,
        imagen: imagen,
        credito_imagen: credito
      });
      mostrarToast("Categoría añadida.");
    }

    marcarCambioLocal();
    resetearFormCategoria();
    renderizarListaCategorias();
    renderizarTodo();
  });

  // Publicar cambios en GitHub con comprobación de SHA actualizado
  elBtnAdminPublicar.addEventListener("click", async () => {
    if (!estado.sesion) {
      abrirModalAdmin();
      return;
    }
    elBtnAdminPublicar.disabled = true;
    elAdminProgreso.hidden = false;
    elAdminProgreso.textContent = "Iniciando publicación en GitHub…";
    try {
      const res = await window.GitHubAdmin.publicarCambios(
        estado.sesion,
        estado.datos,
        estado.imagenesPendientes,
        (msg) => {
          elAdminProgreso.textContent = msg;
        }
      );
      estado.contadorCambios = 0;
      estado.imagenesPendientes.clear();
      actualizarBarraAdmin();
      elAdminProgreso.innerHTML = "";
      elAdminProgreso.appendChild(
        document.createTextNode(
          "Cambios publicados correctamente" +
            (res.commitSha ? " (commit " + res.commitSha + ")" : "") +
            ". GitHub Pages tardará entre 30 y 60 segundos en reflejarlos. "
        )
      );
      if (res.commitUrl) {
        const a = crearEl("a", "", "Ver commit en GitHub");
        a.href = res.commitUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        elAdminProgreso.appendChild(a);
      }
      mostrarToast("Cambios publicados en GitHub.");
    } catch (err) {
      elAdminProgreso.textContent =
        "No se pudo publicar: " + (err && err.message ? err.message : "error desconocido.");
      mostrarToast("Error al publicar en GitHub.");
    } finally {
      elBtnAdminPublicar.disabled = false;
    }
  });

  // Carga inicial desde ./data/recursos.json
  async function iniciar() {
    try {
      const resp = await fetch("./data/recursos.json", { cache: "no-cache" });
      if (!resp.ok) {
        throw new Error("HTTP " + resp.status);
      }
      const data = await resp.json();
      if (!data || !Array.isArray(data.recursos) || !Array.isArray(data.categorias)) {
        throw new Error("estructura JSON no válida");
      }
      estado.datos = data;
      leerParametrosUrl();
      elBtnLimpiarBusqueda.hidden = estado.consulta.length === 0;
      elEstadoCarga.hidden = true;
      renderizarTodo();
      sincronizarDesplegableFiltros(true);
    } catch (err) {
      elEstadoCarga.textContent =
        "No se pudo cargar la selección de recursos (" +
        (err && err.message ? err.message : "error de red") +
        "). Abre el portal desde un servidor web o GitHub Pages.";
    }
  }

  iniciar();
})();
