(function () {
  "use strict";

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

  const estado = {
    datos: null,
    sesion: window.GitHubAdmin.leerSesion(),
    cambiosPendientes: false,
    imagenesPendientes: new Map(),
    imagenSeleccionadaEnForm: null,
    filtroDisciplina: "todas",
    filtroCategoria: "todas",
    filtroTipo: "todos",
    consulta: ""
  };

  // Referencias DOM
  const elBarraAdmin = document.getElementById("barra-admin");
  const elAdminEstado = document.getElementById("admin-estado-texto");
  const elAdminProgreso = document.getElementById("admin-progreso");
  const elBtnAdminAnadir = document.getElementById("btn-admin-anadir");
  const elBtnAdminCategorias = document.getElementById("btn-admin-categorias");
  const elBtnAdminExportar = document.getElementById("btn-admin-exportar");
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
  const elSelectCategoria = document.getElementById("select-categoria");
  const elSelectTipo = document.getElementById("select-tipo");
  const elBtnLimpiarFiltros = document.getElementById("btn-limpiar-filtros");
  const elContador = document.getElementById("contador-resultados");
  const elEstadoCarga = document.getElementById("estado-carga");
  const elListado = document.getElementById("listado-catalogo");
  const elPieActualizacion = document.getElementById("pie-actualizacion");
  const elToast = document.getElementById("aviso-toast");

  const modalAdmin = document.getElementById("modal-admin");
  const formAdmin = document.getElementById("form-admin");
  const elAdminError = document.getElementById("admin-error");
  const elBtnModalCerrarSesion = document.getElementById("btn-modal-cerrar-sesion");

  const modalRecurso = document.getElementById("modal-recurso");
  const formRecurso = document.getElementById("form-recurso");
  const elRecImagenArchivo = document.getElementById("rec-imagen-archivo");
  const elRecImagenEstado = document.getElementById("rec-imagen-estado");
  const elRecImagenUrl = document.getElementById("rec-imagen-url");
  const elRecCredito = document.getElementById("rec-credito-imagen");
  const elRecPreviewWrap = document.getElementById("rec-imagen-preview-wrap");
  const elRecPreview = document.getElementById("rec-imagen-preview");

  const modalCategorias = document.getElementById("modal-categorias");
  const formCategoria = document.getElementById("form-categoria");
  const elListaCategorias = document.getElementById("lista-gestion-categorias");
  const elBtnCancelarEditCat = document.getElementById("btn-cancelar-edit-cat");
  const elBtnGuardarCat = document.getElementById("btn-guardar-cat");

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

  function slugify(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function generarId(prefijo) {
    return prefijo + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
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

  function marcarCambiosPendientes() {
    estado.cambiosPendientes = true;
    estado.datos.meta.actualizado = new Date().toISOString().slice(0, 10);
    actualizarBarraAdmin();
  }

  function actualizarBarraAdmin() {
    const activa = Boolean(estado.sesion);
    elBarraAdmin.hidden = !activa;
    elBtnModalCerrarSesion.hidden = !activa;
    if (!activa) {
      elAdminProgreso.hidden = true;
      return;
    }
    const base = "Edición activa en " + estado.sesion.owner + "/" + estado.sesion.repo + " (" + estado.sesion.branch + ")";
    if (estado.cambiosPendientes) {
      const nImg = estado.imagenesPendientes.size;
      const extra = nImg > 0 ? " · " + nImg + (nImg === 1 ? " imagen pendiente" : " imágenes pendientes") : "";
      elAdminEstado.textContent = base + " · cambios sin publicar" + extra;
    } else {
      elAdminEstado.textContent = base;
    }
  }

  function renderizarPortada() {
    const meta = estado.datos.meta || {};
    document.title = meta.titulo || "Recursos de Geografía, Historia e Historia del Arte";
    elHeroTitulo.textContent = meta.titulo || "";
    elHeroSubtitulo.textContent = meta.subtitulo || "";
    elHeroAutor.textContent = meta.autor || "";
    if (meta.imagen_cabecera) {
      elHeroImagen.src = meta.imagen_cabecera;
      elHeroImagen.alt = meta.titulo || "Fotografía editorial de cabecera";
    }
    elHeroCredito.textContent = meta.credito_cabecera ? "Fotografía: " + meta.credito_cabecera : "";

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

  function sincronizarNavSuperior() {
    document.querySelectorAll("[data-nav-disciplina]").forEach((btn) => {
      const disc = btn.getAttribute("data-nav-disciplina");
      btn.setAttribute("aria-current", String(disc === estado.filtroDisciplina));
    });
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
    const seen = new Set();
    (estado.datos.categorias || []).forEach((c) => {
      if (estado.filtroDisciplina === "todas" || c.disciplina === estado.filtroDisciplina) {
        if (!seen.has(c.nombre)) {
          seen.add(c.nombre);
          categoriasDisponibles.push(c.nombre);
        }
      }
    });
    (estado.datos.recursos || []).forEach((r) => {
      if (estado.filtroDisciplina === "todas" || r.disciplina === estado.filtroDisciplina) {
        if (r.categoria && !seen.has(r.categoria)) {
          seen.add(r.categoria);
          categoriasDisponibles.push(r.categoria);
        }
      }
    });

    elSelectCategoria.innerHTML = "";
    const optAll = document.createElement("option");
    optAll.value = "todas";
    optAll.textContent = "Todas las categorías";
    elSelectCategoria.appendChild(optAll);

    categoriasDisponibles.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      if (cat === estado.filtroCategoria) opt.selected = true;
      elSelectCategoria.appendChild(opt);
    });

    elSelectTipo.value = estado.filtroTipo;
    elBtnLimpiarBusqueda.hidden = !estado.consulta;
    elBtnLimpiarFiltros.hidden = !(
      estado.filtroDisciplina !== "todas" ||
      estado.filtroCategoria !== "todas" ||
      estado.filtroTipo !== "todos" ||
      estado.consulta.trim() !== ""
    );
    sincronizarNavSuperior();
  }

  function recursoCoincide(r) {
    if (estado.filtroDisciplina !== "todas" && r.disciplina !== estado.filtroDisciplina) return false;
    if (estado.filtroCategoria !== "todas" && r.categoria !== estado.filtroCategoria) return false;
    if (estado.filtroTipo !== "todos" && r.tipo !== estado.filtroTipo) return false;
    if (estado.consulta.trim()) {
      const q = estado.consulta.trim().toLowerCase();
      const etiquetasTxt = Array.isArray(r.etiquetas) ? r.etiquetas.join(" ") : "";
      const pajar = [r.titulo, r.descripcion, etiquetasTxt, r.disciplina, r.categoria, r.tipo, r.url]
        .join(" ")
        .toLowerCase();
      if (!pajar.includes(q)) return false;
    }
    return true;
  }

  function obtenerSrcImagen(ruta) {
    if (!ruta) return "";
    const pendiente = estado.imagenesPendientes.get(ruta);
    if (pendiente && pendiente.dataUrl) {
      return pendiente.dataUrl;
    }
    return ruta;
  }

  function renderizarTarjeta(rec, idxGlobal, totalGlobal) {
    const li = crearEl("li", "tarjeta-recurso");

    // Imagen 16:9
    const linkImg = crearEl("a", "tarjeta-imagen-enlace");
    linkImg.href = rec.url;
    linkImg.target = "_blank";
    linkImg.rel = "noopener noreferrer";
    linkImg.setAttribute("tabindex", "-1");
    linkImg.setAttribute("aria-hidden", "true");

    const img = crearEl("img", "tarjeta-imagen");
    img.src = obtenerSrcImagen(rec.imagen) || (estado.datos.meta && estado.datos.meta.imagen_cabecera) || "";
    img.alt = rec.titulo;
    img.loading = "lazy";
    img.decoding = "async";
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

    const metaTxt = [rec.tipo, rec.nivel, rec.es_local ? "Archivo local" : ""]
      .filter(Boolean)
      .join(" · ");
    cuerpo.appendChild(crearEl("p", "tarjeta-meta-linea", metaTxt));
    li.appendChild(cuerpo);

    // Pie con enlace, controles de edición y crédito fotográfico
    const pie = crearEl("div", "tarjeta-pie");
    const filaAcc = crearEl("div", "tarjeta-acciones-fila");

    const enlaceAbrir = crearEl("a", "tarjeta-enlace");
    enlaceAbrir.href = rec.url;
    enlaceAbrir.target = "_blank";
    enlaceAbrir.rel = "noopener noreferrer";
    enlaceAbrir.appendChild(crearEl("span", "", rec.tipo === "Documento PDF" ? "Abrir documento" : "Abrir recurso"));
    enlaceAbrir.appendChild(svgLinea('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>', 13));
    filaAcc.appendChild(enlaceAbrir);

    if (estado.sesion) {
      const ctrl = crearEl("div", "tarjeta-controles-admin");

      const bUp = crearEl("button", "btn-mini", "Subir");
      bUp.type = "button";
      bUp.disabled = idxGlobal <= 0;
      bUp.setAttribute("aria-label", "Subir orden de " + rec.titulo);
      bUp.addEventListener("click", () => moverRecurso(rec.id, -1));

      const bDown = crearEl("button", "btn-mini", "Bajar");
      bDown.type = "button";
      bDown.disabled = idxGlobal >= totalGlobal - 1;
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
    const todos = estado.datos.recursos || [];
    const filtrados = todos.filter(recursoCoincide);

    elContador.textContent =
      "Mostrando " + filtrados.length + " de " + todos.length + (todos.length === 1 ? " recurso" : " recursos");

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

    // Mapa de metadatos de categorías
    const mapaCat = new Map();
    (estado.datos.categorias || []).forEach((c) => {
      mapaCat.set(c.disciplina + "||" + c.nombre, c);
    });

    // Agrupar preservando el orden actual de recursos/categorías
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
      target.scrollIntoView({ behavior: "smooth", block: "start" });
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
    marcarCambiosPendientes();
    renderizarCatalogo();
  }

  function eliminarRecurso(id) {
    const rec = estado.datos.recursos.find((r) => r.id === id);
    if (!rec) return;
    if (!window.confirm("¿Eliminar el recurso «" + rec.titulo + "»?")) return;
    estado.datos.recursos = estado.datos.recursos.filter((r) => r.id !== id);
    marcarCambiosPendientes();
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

  function actualizarPreviewImagen(src) {
    if (src) {
      elRecPreview.src = src;
      elRecPreviewWrap.hidden = false;
    } else {
      elRecPreview.src = "";
      elRecPreviewWrap.hidden = true;
    }
  }

  function abrirModalRecurso(rec) {
    estado.imagenSeleccionadaEnForm = null;
    elRecImagenArchivo.value = "";
    elRecImagenEstado.textContent = "";

    const selDisc = document.getElementById("rec-disciplina");
    poblarSelectDisciplinas(selDisc, rec ? rec.disciplina : (estado.filtroDisciplina !== "todas" ? estado.filtroDisciplina : "Geografía"));
    poblarDatalistCategorias();

    document.getElementById("modal-recurso-titulo").textContent = rec ? "Editar recurso" : "Añadir recurso";
    document.getElementById("rec-id").value = rec ? rec.id : "";
    document.getElementById("rec-titulo").value = rec ? rec.titulo : "";
    document.getElementById("rec-url").value = rec ? rec.url : "";
    document.getElementById("rec-categoria").value = rec ? rec.categoria : (estado.filtroCategoria !== "todas" ? estado.filtroCategoria : "");
    document.getElementById("rec-nivel").value = rec ? (rec.nivel || "Secundaria y Bachillerato") : "Secundaria y Bachillerato";
    document.getElementById("rec-tipo").value = rec ? (rec.tipo || "Enlace web") : "Enlace web";
    document.getElementById("rec-descripcion").value = rec ? (rec.descripcion || "") : "";
    document.getElementById("rec-etiquetas").value = rec && Array.isArray(rec.etiquetas) ? rec.etiquetas.join(", ") : "";
    elRecImagenUrl.value = rec ? (rec.imagen || "") : "";
    elRecCredito.value = rec ? (rec.credito_imagen || "") : "";

    actualizarPreviewImagen(rec ? obtenerSrcImagen(rec.imagen) : "");
    modalRecurso.showModal();
    document.getElementById("rec-titulo").focus();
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
        document.getElementById("cat-id-edit").value = cat.id;
        document.getElementById("cat-nombre").value = cat.nombre;
        poblarSelectDisciplinas(document.getElementById("cat-disciplina"), cat.disciplina);
        document.getElementById("cat-descripcion").value = cat.descripcion || "";
        document.getElementById("cat-imagen").value = cat.imagen || "";
        document.getElementById("cat-credito").value = cat.credito_imagen || "";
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
        marcarCambiosPendientes();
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
    document.getElementById("cat-id-edit").value = "";
    poblarSelectDisciplinas(document.getElementById("cat-disciplina"), "Geografía");
    elBtnGuardarCat.textContent = "Añadir categoría";
    elBtnCancelarEditCat.hidden = true;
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

  function abrirModalAdmin() {
    elAdminError.hidden = true;
    const cfg = estado.sesion || window.GitHubAdmin.CONFIG_DEFECTO;
    document.getElementById("gh-owner").value = cfg.owner || "orevir98-coder";
    document.getElementById("gh-repo").value = cfg.repo || "recursos-geografia-historia-arte";
    document.getElementById("gh-branch").value = cfg.branch || "main";
    document.getElementById("gh-token").value = cfg.token || "";
    elBtnModalCerrarSesion.hidden = !estado.sesion;
    modalAdmin.showModal();
    document.getElementById("gh-token").focus();
  }

  function cerrarSesionEdicion() {
    window.GitHubAdmin.borrarSesion();
    estado.sesion = null;
    elAdminProgreso.hidden = true;
    actualizarBarraAdmin();
    renderizarCatalogo();
    if (modalAdmin.open) modalAdmin.close();
    mostrarToast("Sesión de edición cerrada y token borrado.");
  }

  // Listeners de interfaz
  document.querySelectorAll("[data-nav-disciplina]").forEach((btn) => {
    btn.addEventListener("click", () => {
      estado.filtroDisciplina = btn.getAttribute("data-nav-disciplina");
      estado.filtroCategoria = "todas";
      renderizarTodo();
      desplazarAlCatalogo();
    });
  });

  elInputBuscar.addEventListener("input", (e) => {
    estado.consulta = e.target.value;
    elBtnLimpiarBusqueda.hidden = !estado.consulta;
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

  elSelectTipo.addEventListener("change", (e) => {
    estado.filtroTipo = e.target.value;
    renderizarFiltros();
    renderizarCatalogo();
  });

  elBtnLimpiarFiltros.addEventListener("click", () => {
    estado.filtroDisciplina = "todas";
    estado.filtroCategoria = "todas";
    estado.filtroTipo = "todos";
    estado.consulta = "";
    elInputBuscar.value = "";
    renderizarTodo();
  });

  document.getElementById("btn-imprimir").addEventListener("click", () => window.print());
  document.getElementById("btn-abrir-admin").addEventListener("click", abrirModalAdmin);
  elBtnAdminCerrarSesion.addEventListener("click", cerrarSesionEdicion);
  elBtnModalCerrarSesion.addEventListener("click", cerrarSesionEdicion);
  elBtnAdminAnadir.addEventListener("click", () => abrirModalRecurso(null));
  elBtnAdminExportar.addEventListener("click", exportarJson);

  elBtnAdminCategorias.addEventListener("click", () => {
    resetearFormCategoria();
    renderizarListaCategorias();
    modalCategorias.showModal();
  });

  elBtnCancelarEditCat.addEventListener("click", resetearFormCategoria);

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

  // Selección y compresión WebP de imagen en el navegador
  elRecImagenArchivo.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    elRecImagenEstado.textContent = "Optimizando imagen a formato WebP (máx. 1200 px)…";
    try {
      const opt = await window.GitHubAdmin.comprimirImagenAWebP(file, {
        maxAncho: 1200,
        maxBytes: 150 * 1024
      });
      const baseSlug = slugify(document.getElementById("rec-titulo").value || file.name.replace(/\.[^.]+$/, "")).slice(0, 32) || "imagen";
      const rutaNueva = "./assets/img/subida-" + baseSlug + "-" + Date.now().toString(36) + ".webp";
      estado.imagenSeleccionadaEnForm = {
        ruta: rutaNueva,
        base64: opt.base64,
        dataUrl: opt.dataUrl,
        sizeKb: Math.round(opt.sizeBytes / 1024)
      };
      elRecImagenUrl.value = rutaNueva;
      actualizarPreviewImagen(opt.dataUrl);
      elRecImagenEstado.textContent =
        "Lista para subir: " + opt.width + "×" + opt.height + " px · " + Math.round(opt.sizeBytes / 1024) + " KB (WebP).";
    } catch (err) {
      estado.imagenSeleccionadaEnForm = null;
      elRecImagenEstado.textContent = err && err.message ? err.message : "Error al procesar la imagen.";
    }
  });

  elRecImagenUrl.addEventListener("input", () => {
    if (!estado.imagenSeleccionadaEnForm || elRecImagenUrl.value.trim() !== estado.imagenSeleccionadaEnForm.ruta) {
      actualizarPreviewImagen(elRecImagenUrl.value.trim());
    }
  });

  // Guardar recurso (alta o edición)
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
    const imagenRuta = elRecImagenUrl.value.trim() || (estado.datos.meta && estado.datos.meta.imagen_cabecera) || "";
    const creditoImagen = elRecCredito.value.trim();

    if (!titulo || !url || !disciplina || !categoria) return;

    if (estado.imagenSeleccionadaEnForm && imagenRuta === estado.imagenSeleccionadaEnForm.ruta) {
      estado.imagenesPendientes.set(imagenRuta, {
        base64: estado.imagenSeleccionadaEnForm.base64,
        dataUrl: estado.imagenSeleccionadaEnForm.dataUrl
      });
    }

    // Asegurar que la categoría exista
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
      credito_imagen: creditoImagen,
      es_local: /^\.\/archivos\//.test(url),
      aviso_origen: ""
    };

    if (id) {
      const idx = estado.datos.recursos.findIndex((r) => r.id === id);
      if (idx >= 0) estado.datos.recursos[idx] = nuevo;
      mostrarToast("Recurso actualizado. Pulsa «Publicar cambios en GitHub» para guardar.");
    } else {
      estado.datos.recursos.unshift(nuevo);
      mostrarToast("Recurso añadido. Pulsa «Publicar cambios en GitHub» para guardar.");
    }

    estado.imagenSeleccionadaEnForm = null;
    marcarCambiosPendientes();
    modalRecurso.close();
    renderizarTodo();
  });

  // Guardar categoría (alta o edición)
  formCategoria.addEventListener("submit", (e) => {
    e.preventDefault();
    const idEdit = document.getElementById("cat-id-edit").value;
    const nombre = document.getElementById("cat-nombre").value.trim();
    const disciplina = document.getElementById("cat-disciplina").value.trim();
    const descripcion = document.getElementById("cat-descripcion").value.trim();
    const imagen = document.getElementById("cat-imagen").value.trim() || (estado.datos.meta && estado.datos.meta.imagen_cabecera) || "";
    const credito = document.getElementById("cat-credito").value.trim();

    if (!nombre || !disciplina) return;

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

    marcarCambiosPendientes();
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
      estado.cambiosPendientes = false;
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
      const resp = await fetch("./data/recursos.json", { cache: "no-store" });
      if (!resp.ok) {
        throw new Error("HTTP " + resp.status);
      }
      const data = await resp.json();
      if (!data || !Array.isArray(data.recursos) || !Array.isArray(data.categorias)) {
        throw new Error("Estructura JSON no válida");
      }
      estado.datos = data;
      elEstadoCarga.hidden = true;
      renderizarTodo();
    } catch (err) {
      elEstadoCarga.textContent =
        "No se pudo cargar ./data/recursos.json (" +
        (err && err.message ? err.message : "error de red") +
        "). Abre el portal desde un servidor web o GitHub Pages.";
    }
  }

  iniciar();
})();
