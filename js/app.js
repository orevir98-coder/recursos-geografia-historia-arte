(function () {
  "use strict";

  const CLAVE_STORAGE = "recursos_cpr_catalogo_v2";
  const CLAVE_VISTA = "recursos_cpr_vista_v1";

  const ETIQUETAS_TIPO = {
    web: "Enlace web",
    video: "Vídeo o canal",
    pdf: "Documento PDF",
    interactivo: "Recurso interactivo",
    imagen: "Imagen"
  };

  const ICONOS_SVG_AREA = {
    "utilidades-digitales":
      '<path d="M12 2 4 6v6c0 5 3.4 9.3 8 10 4.6-.7 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/>',
    "creacion-y-curacion-de-contenido":
      '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    "repositorios-de-recursos":
      '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    "historia":
      '<path d="M3 21h18"/><path d="M5 21V9"/><path d="M9 21V9"/><path d="M15 21V9"/><path d="M19 21V9"/><path d="M2 9l10-6 10 6H2Z"/>',
    "geografia":
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/>',
    "historia-del-arte":
      '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5L5 20"/>',
    "mundo-actual":
      '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/><path d="M4.6 9h14.8"/><path d="M4.6 15h14.8"/>',
    "inteligencia-artificial":
      '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/><circle cx="12" cy="12" r="2"/>',
    default:
      '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>'
  };

  const ICONOS_SVG_TIPO = {
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>',
    video: '<rect x="2" y="5" width="20" height="14" rx="3"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/>',
    pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    interactivo: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    imagen: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5L5 20"/>'
  };

  function slugify(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function svgIcono(paths, size) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths;
    return svg;
  }

  function clonar(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function cargarEstadoInicial() {
    const base = window.DATOS_INICIALES;
    try {
      const guardado = localStorage.getItem(CLAVE_STORAGE);
      if (guardado) {
        const parsed = JSON.parse(guardado);
        if (parsed && Array.isArray(parsed.colecciones) && parsed.meta) {
          return { datos: parsed, hayCambiosLocales: true };
        }
      }
    } catch (_err) {
      // Si localStorage falla o contiene JSON inválido, se usa la copia original.
    }
    return { datos: clonar(base), hayCambiosLocales: false };
  }

  function cargarVistaInicial() {
    try {
      const v = localStorage.getItem(CLAVE_VISTA);
      if (v === "lista" || v === "tarjetas") return v;
    } catch (_err) {
      // Sin acción.
    }
    return "tarjetas";
  }

  const cargado = cargarEstadoInicial();

  const estado = {
    datos: cargado.datos,
    hayCambiosLocales: cargado.hayCambiosLocales,
    modoEditar: false,
    vista: cargarVistaInicial(),
    filtroColeccion: "todas",
    filtroSeccion: "todas",
    filtroTipo: "todos",
    filtroVista: "todos",
    consulta: ""
  };

  // Referencias al DOM
  const elEstadoGuardado = document.getElementById("estado-guardado");
  const elBarraEditor = document.getElementById("barra-editor");
  const elBtnModoEditar = document.getElementById("btn-modo-editar");
  const elBtnImprimir = document.getElementById("btn-imprimir");
  const elAreasGrid = document.getElementById("areas-grid");
  const elIndiceNav = document.getElementById("indice-nav");
  const elIndiceContenido = document.getElementById("indice-contenido");
  const elBtnToggleIndice = document.getElementById("btn-toggle-indice");
  const elPortadaSub = document.getElementById("portada-subtitulo");
  const elPortadaAutor = document.getElementById("portada-autor");
  const elPortadaEnlaces = document.getElementById("portada-enlaces");
  const elMetSecciones = document.getElementById("metrica-secciones");
  const elMetColecciones = document.getElementById("metrica-colecciones");
  const elMetRecursos = document.getElementById("metrica-recursos");
  const elMetLocales = document.getElementById("metrica-locales");
  const elInputBuscar = document.getElementById("input-buscar");
  const elSelectTipo = document.getElementById("select-tipo");
  const elSelectVista = document.getElementById("select-vista");
  const elBtnLimpiar = document.getElementById("btn-limpiar-filtros");
  const elBtnVistaTarjetas = document.getElementById("btn-vista-tarjetas");
  const elBtnVistaLista = document.getElementById("btn-vista-lista");
  const elResultadoEstado = document.getElementById("resultado-estado");
  const elListado = document.getElementById("listado-colecciones");
  const elPieAct = document.getElementById("pie-actualizacion");
  const elToast = document.getElementById("aviso-toast");

  const modalRecurso = document.getElementById("modal-recurso");
  const formRecurso = document.getElementById("form-recurso");
  const modalColeccion = document.getElementById("modal-coleccion");
  const formColeccion = document.getElementById("form-coleccion");
  const modalLightbox = document.getElementById("modal-lightbox");

  let toastTimer = null;

  function mostrarToast(texto) {
    elToast.textContent = texto;
    elToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 3200);
  }

  function guardarLocal() {
    estado.datos.meta.actualizado = new Date().toISOString().slice(0, 10);
    estado.hayCambiosLocales = true;
    try {
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(estado.datos));
    } catch (_err) {
      mostrarToast("No se pudo guardar en el almacenamiento local.");
    }
    actualizarEstadoGuardado();
  }

  function actualizarEstadoGuardado() {
    if (estado.hayCambiosLocales) {
      elEstadoGuardado.textContent = "Cambios sin exportar";
      elEstadoGuardado.classList.add("con-cambios");
    } else {
      elEstadoGuardado.textContent = "CPR Región de Murcia";
      elEstadoGuardado.classList.remove("con-cambios");
    }
  }

  function esArchivoLocal(url, rec) {
    if (rec && rec.esLocal) return true;
    return /^(archivos|\.\/archivos)\//.test(url || "");
  }

  function esAlojadoEnWakelet(url) {
    return /media\.wakelet\.com|images\.wakelet\.com|wakelet\.com\/wake\//.test(url || "");
  }

  function extraerDominio(url, rec) {
    if (esArchivoLocal(url, rec)) return "Archivo local";
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./, "");
    } catch (_err) {
      return "";
    }
  }

  function crearEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function obtenerSeccionesAgrupadas() {
    const mapa = new Map();
    for (const col of estado.datos.colecciones) {
      const sec = col.seccion || "Sin área";
      if (!mapa.has(sec)) mapa.set(sec, []);
      mapa.get(sec).push(col);
    }
    return mapa;
  }

  function desplazarAlContenido() {
    const target = document.getElementById("contenido-principal");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (rect.top < 0 || window.scrollY > 360) {
      const offset = target.getBoundingClientRect().top + window.scrollY - 82;
      window.scrollTo({ top: Math.max(0, offset), behavior: "smooth" });
    }
  }

  function actualizarConmutadorVista() {
    const esLista = estado.vista === "lista";
    elListado.classList.toggle("modo-lista", esLista);
    elBtnVistaTarjetas.setAttribute("aria-pressed", String(!esLista));
    elBtnVistaLista.setAttribute("aria-pressed", String(esLista));
  }

  function sincronizarOpcionWakelet(totalWakelet) {
    let opt = elSelectVista.querySelector('option[value="wakelet"]');
    if (totalWakelet > 0 && !opt) {
      opt = document.createElement("option");
      opt.value = "wakelet";
      opt.textContent = "Pendientes de Wakelet";
      elSelectVista.appendChild(opt);
    } else if (totalWakelet === 0 && opt) {
      if (estado.filtroVista === "wakelet") {
        estado.filtroVista = "todos";
        elSelectVista.value = "todos";
      }
      opt.remove();
    }
  }

  function renderizarCabeceraYMetricas() {
    const { meta, colecciones } = estado.datos;
    document.getElementById("titulo-principal").textContent = meta.titulo;
    elPortadaSub.textContent = meta.subtitulo;
    elPortadaAutor.textContent = meta.autor;

    elPortadaEnlaces.innerHTML = "";
    (meta.enlacesInstitucionales || []).forEach((item, idx) => {
      if (idx > 0) elPortadaEnlaces.appendChild(crearEl("span", "sep", "·"));
      const a = crearEl("a", "", item.etiqueta);
      a.href = item.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      elPortadaEnlaces.appendChild(a);
    });

    const secciones = obtenerSeccionesAgrupadas();
    let totalRec = 0;
    let totalLocales = 0;
    let totalWakelet = 0;
    for (const col of colecciones) {
      totalRec += col.recursos.length;
      for (const r of col.recursos) {
        if (esArchivoLocal(r.url, r)) totalLocales += 1;
        if (r.alojadoEnWakelet || esAlojadoEnWakelet(r.url)) totalWakelet += 1;
      }
    }

    elMetSecciones.textContent = String(secciones.size);
    elMetColecciones.textContent = String(colecciones.length);
    elMetRecursos.textContent = String(totalRec);
    elMetLocales.textContent = String(totalLocales);
    elPieAct.textContent = "Última actualización: " + (meta.actualizado || "—");
    sincronizarOpcionWakelet(totalWakelet);
    actualizarEstadoGuardado();
  }

  function renderizarAreasRapidas() {
    elAreasGrid.innerHTML = "";
    const grupos = obtenerSeccionesAgrupadas();

    for (const [seccion, cols] of grupos.entries()) {
      const slug = slugify(seccion);
      const total = cols.reduce((acc, c) => acc + c.recursos.length, 0);
      const activa = estado.filtroSeccion === seccion && estado.filtroColeccion === "todas";

      const btn = crearEl("button", "area-tarjeta");
      btn.type = "button";
      btn.setAttribute("data-area", slug);
      btn.setAttribute("aria-pressed", String(activa));

      const icono = crearEl("span", "area-icono");
      icono.appendChild(svgIcono(ICONOS_SVG_AREA[slug] || ICONOS_SVG_AREA.default, 18));

      const info = crearEl("span", "area-info");
      info.appendChild(crearEl("span", "area-nombre", seccion));
      info.appendChild(crearEl("span", "area-cuenta", total === 1 ? "1 recurso" : total + " recursos"));

      btn.append(icono, info);
      btn.addEventListener("click", () => {
        if (estado.filtroSeccion === seccion && estado.filtroColeccion === "todas") {
          estado.filtroSeccion = "todas";
        } else {
          estado.filtroSeccion = seccion;
          estado.filtroColeccion = "todas";
          if (estado.filtroVista === "wakelet") {
            estado.filtroVista = "todos";
            elSelectVista.value = "todos";
          }
        }
        renderizarTodo();
        desplazarAlContenido();
      });

      elAreasGrid.appendChild(btn);
    }
  }

  function crearBotonIndice(etiqueta, cuenta, activo, onClick, claseExtra) {
    const li = document.createElement("li");
    const btn = crearEl("button", claseExtra ? "indice-boton " + claseExtra : "indice-boton");
    btn.type = "button";
    if (activo) btn.setAttribute("aria-current", "true");
    btn.appendChild(crearEl("span", "", etiqueta));
    btn.appendChild(crearEl("span", "indice-cuenta", String(cuenta)));
    btn.addEventListener("click", () => {
      onClick();
      desplazarAlContenido();
      if (window.innerWidth <= 1024) {
        elIndiceContenido.classList.remove("abierto");
        elBtnToggleIndice.setAttribute("aria-expanded", "false");
      }
    });
    li.appendChild(btn);
    return li;
  }

  function renderizarIndice() {
    elIndiceNav.innerHTML = "";
    const totalRecursos = estado.datos.colecciones.reduce((acc, c) => acc + c.recursos.length, 0);
    const totalLocales = estado.datos.colecciones.reduce(
      (acc, c) => acc + c.recursos.filter((r) => esArchivoLocal(r.url, r)).length,
      0
    );
    const totalWakelet = estado.datos.colecciones.reduce(
      (acc, c) => acc + c.recursos.filter((r) => r.alojadoEnWakelet || esAlojadoEnWakelet(r.url)).length,
      0
    );

    const ulGen = crearEl("ul", "indice-lista indice-filtro-general");
    ulGen.appendChild(
      crearBotonIndice(
        "Todas las colecciones",
        totalRecursos,
        estado.filtroColeccion === "todas" &&
          estado.filtroSeccion === "todas" &&
          estado.filtroVista === "todos",
        () => {
          estado.filtroColeccion = "todas";
          estado.filtroSeccion = "todas";
          estado.filtroVista = "todos";
          elSelectVista.value = "todos";
          renderizarTodo();
        }
      )
    );
    if (totalLocales > 0) {
      ulGen.appendChild(
        crearBotonIndice(
          "Archivos locales",
          totalLocales,
          estado.filtroVista === "locales",
          () => {
            estado.filtroColeccion = "todas";
            estado.filtroSeccion = "todas";
            estado.filtroVista = "locales";
            elSelectVista.value = "locales";
            renderizarTodo();
          }
        )
      );
    }
    if (totalWakelet > 0) {
      ulGen.appendChild(
        crearBotonIndice(
          "Pendientes de Wakelet",
          totalWakelet,
          estado.filtroVista === "wakelet",
          () => {
            estado.filtroColeccion = "todas";
            estado.filtroSeccion = "todas";
            estado.filtroVista = "wakelet";
            elSelectVista.value = "wakelet";
            renderizarTodo();
          },
          "indice-boton-alerta"
        )
      );
    }
    elIndiceNav.appendChild(ulGen);

    const grupos = obtenerSeccionesAgrupadas();
    for (const [seccion, cols] of grupos.entries()) {
      const slug = slugify(seccion);
      const bloque = crearEl("div", "indice-grupo");
      bloque.setAttribute("data-area", slug);

      const titulo = crearEl("h2", "indice-grupo-titulo");
      titulo.appendChild(crearEl("span", "indice-punto"));
      titulo.appendChild(document.createTextNode(seccion));
      bloque.appendChild(titulo);

      const ul = crearEl("ul", "indice-lista");
      for (const col of cols) {
        ul.appendChild(
          crearBotonIndice(
            col.titulo,
            col.recursos.length,
            estado.filtroColeccion === col.id,
            () => {
              estado.filtroColeccion = col.id;
              estado.filtroSeccion = "todas";
              if (estado.filtroVista === "wakelet") {
                estado.filtroVista = "todos";
                elSelectVista.value = "todos";
              }
              renderizarTodo();
            }
          )
        );
      }
      bloque.appendChild(ul);
      elIndiceNav.appendChild(bloque);
    }
  }

  function recursoCoincide(recurso, col) {
    if (estado.filtroColeccion !== "todas" && col.id !== estado.filtroColeccion) return false;
    if (estado.filtroSeccion !== "todas" && col.seccion !== estado.filtroSeccion) return false;
    if (estado.filtroTipo !== "todos" && recurso.tipo !== estado.filtroTipo) return false;
    if (estado.filtroVista === "con-descripcion" && !recurso.descripcion) return false;
    if (estado.filtroVista === "locales" && !esArchivoLocal(recurso.url, recurso)) return false;
    if (estado.filtroVista === "wakelet" && !(recurso.alojadoEnWakelet || esAlojadoEnWakelet(recurso.url))) {
      return false;
    }
    if (estado.consulta) {
      const q = estado.consulta.toLowerCase();
      const texto = [
        recurso.titulo,
        recurso.descripcion,
        recurso.url,
        recurso.fuente,
        col.titulo,
        col.seccion
      ]
        .join(" ")
        .toLowerCase();
      if (!texto.includes(q)) return false;
    }
    return true;
  }

  function hayFiltrosActivos() {
    return (
      estado.filtroColeccion !== "todas" ||
      estado.filtroSeccion !== "todas" ||
      estado.filtroTipo !== "todos" ||
      estado.filtroVista !== "todos" ||
      estado.consulta.trim() !== ""
    );
  }

  function abrirLightbox(recurso) {
    const img = document.getElementById("lightbox-img");
    document.getElementById("lightbox-titulo").textContent = recurso.titulo;
    img.src = recurso.url;
    img.alt = recurso.titulo;
    document.getElementById("lightbox-pie").textContent = recurso.descripcion || "";
    const enlace = document.getElementById("lightbox-enlace");
    enlace.href = recurso.url;
    modalLightbox.showModal();
  }

  function renderizarListado() {
    elListado.innerHTML = "";
    elBtnLimpiar.hidden = !hayFiltrosActivos();
    actualizarConmutadorVista();

    let visibles = 0;
    let colVisibles = 0;

    for (const col of estado.datos.colecciones) {
      const slug = slugify(col.seccion);
      const mostrarColeccionVacia =
        estado.modoEditar &&
        col.recursos.length === 0 &&
        (estado.filtroColeccion === "todas" || estado.filtroColeccion === col.id) &&
        (estado.filtroSeccion === "todas" || estado.filtroSeccion === col.seccion) &&
        !estado.consulta;

      const items = col.recursos.filter((r) => recursoCoincide(r, col));
      if (items.length === 0 && !mostrarColeccionVacia) continue;

      colVisibles += 1;
      visibles += items.length;

      const section = crearEl("section", "bloque-coleccion");
      section.id = col.id;
      section.setAttribute("data-area", slug);

      const cabecera = crearEl("div", "coleccion-cabecera");
      const titulos = crearEl("div", "coleccion-titulos");

      const areaFila = crearEl("p", "coleccion-area-fila");
      areaFila.appendChild(svgIcono(ICONOS_SVG_AREA[slug] || ICONOS_SVG_AREA.default, 14));
      areaFila.appendChild(document.createTextNode(col.seccion));
      titulos.appendChild(areaFila);
      titulos.appendChild(crearEl("h2", "coleccion-titulo", col.titulo));
      cabecera.appendChild(titulos);

      const meta = crearEl("div", "coleccion-meta");
      meta.appendChild(
        crearEl("span", "", items.length === 1 ? "1 recurso" : items.length + " recursos")
      );

      if (estado.modoEditar) {
        const bAdd = crearEl("button", "btn-mini", "Añadir aquí");
        bAdd.type = "button";
        bAdd.addEventListener("click", () => abrirModalRecurso(col.id, null));
        const bEdit = crearEl("button", "btn-mini", "Editar");
        bEdit.type = "button";
        bEdit.addEventListener("click", () => abrirModalColeccion(col));
        const bDel = crearEl("button", "btn-mini btn-mini-peligro", "Eliminar");
        bDel.type = "button";
        bDel.addEventListener("click", () => eliminarColeccion(col.id));
        meta.append(bAdd, bEdit, bDel);
      }

      cabecera.appendChild(meta);
      section.appendChild(cabecera);

      if (col.descripcion) {
        section.appendChild(crearEl("p", "coleccion-descripcion", col.descripcion));
      }

      if (items.length > 0) {
        const ul = crearEl("ul", "lista-recursos");
        items.forEach((rec) => {
          const idxReal = col.recursos.findIndex((x) => x.id === rec.id);
          const local = esArchivoLocal(rec.url, rec);
          const enWakelet = rec.alojadoEnWakelet || esAlojadoEnWakelet(rec.url);
          const li = crearEl("li", "recurso-item");

          const principal = crearEl("div", "recurso-principal");

          const cabMeta = crearEl("div", "recurso-cabecera-meta");
          const tipoIcon = crearEl("span", "recurso-tipo-icono");
          tipoIcon.appendChild(svgIcono(ICONOS_SVG_TIPO[rec.tipo] || ICONOS_SVG_TIPO.web, 14));
          cabMeta.appendChild(tipoIcon);

          const fuente = rec.fuente || extraerDominio(rec.url, rec);
          if (fuente) cabMeta.appendChild(crearEl("span", "", fuente));
          cabMeta.appendChild(crearEl("span", "sep", "·"));
          cabMeta.appendChild(crearEl("span", "", ETIQUETAS_TIPO[rec.tipo] || "Enlace web"));

          if (local) {
            cabMeta.appendChild(crearEl("span", "sep", "·"));
            cabMeta.appendChild(crearEl("span", "estado-local", "Archivo local"));
          } else if (enWakelet) {
            cabMeta.appendChild(crearEl("span", "sep", "·"));
            cabMeta.appendChild(crearEl("span", "estado-alerta", "Error en Wakelet"));
          }
          principal.appendChild(cabMeta);

          const h3 = crearEl("h3", "recurso-titulo");
          const a = crearEl("a", "", rec.titulo);
          a.href = rec.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          h3.appendChild(a);
          principal.appendChild(h3);

          if (rec.descripcion) {
            principal.appendChild(crearEl("p", "recurso-descripcion", rec.descripcion));
          }

          if (rec.tipo === "imagen" && local) {
            const btnPrev = crearEl("button", "recurso-preview-btn");
            btnPrev.type = "button";
            btnPrev.setAttribute("aria-label", "Ampliar " + rec.titulo);
            const img = crearEl("img", "recurso-preview-img");
            img.src = rec.url;
            img.alt = rec.titulo;
            img.loading = "lazy";
            btnPrev.appendChild(img);
            btnPrev.addEventListener("click", () => abrirLightbox(rec));
            principal.appendChild(btnPrev);
          }

          li.appendChild(principal);

          const pie = crearEl("div", "recurso-pie");
          if (rec.tipo === "imagen" && local) {
            const verBtn = crearEl("button", "enlace-abrir", "Ver imagen");
            verBtn.type = "button";
            verBtn.addEventListener("click", () => abrirLightbox(rec));
            pie.appendChild(verBtn);
          } else {
            const textoAccion = rec.tipo === "pdf" ? "Abrir PDF ↗" : "Abrir recurso ↗";
            const abrir = crearEl("a", "enlace-abrir", textoAccion);
            abrir.href = rec.url;
            abrir.target = "_blank";
            abrir.rel = "noopener noreferrer";
            abrir.setAttribute("aria-label", "Abrir " + rec.titulo);
            pie.appendChild(abrir);
          }

          if (estado.modoEditar) {
            const ctrl = crearEl("div", "controles-item");
            const bUp = crearEl("button", "btn-mini", "↑");
            bUp.type = "button";
            bUp.title = "Subir orden";
            bUp.disabled = idxReal <= 0;
            bUp.addEventListener("click", () => moverRecurso(col.id, rec.id, -1));

            const bDown = crearEl("button", "btn-mini", "↓");
            bDown.type = "button";
            bDown.title = "Bajar orden";
            bDown.disabled = idxReal >= col.recursos.length - 1;
            bDown.addEventListener("click", () => moverRecurso(col.id, rec.id, 1));

            const bEd = crearEl("button", "btn-mini", "Editar");
            bEd.type = "button";
            bEd.addEventListener("click", () => abrirModalRecurso(col.id, rec));

            const bEl = crearEl("button", "btn-mini btn-mini-peligro", "Eliminar");
            bEl.type = "button";
            bEl.addEventListener("click", () => eliminarRecurso(col.id, rec.id));

            ctrl.append(bUp, bDown, bEd, bEl);
            pie.appendChild(ctrl);
          }

          li.appendChild(pie);
          ul.appendChild(li);
        });
        section.appendChild(ul);
      }

      elListado.appendChild(section);
    }

    if (colVisibles === 0) {
      const vacio = crearEl("div", "estado-vacio");
      vacio.appendChild(crearEl("h2", "", "No hay recursos que coincidan"));
      vacio.appendChild(
        crearEl(
          "p",
          "",
          "Prueba a cambiar las palabras de búsqueda o pulsa «Limpiar filtros» para volver a mostrar el catálogo completo."
        )
      );
      elListado.appendChild(vacio);
    }

    elResultadoEstado.textContent =
      "Mostrando " +
      visibles +
      (visibles === 1 ? " recurso en " : " recursos en ") +
      colVisibles +
      (colVisibles === 1 ? " colección." : " colecciones.");
  }

  function renderizarTodo() {
    renderizarCabeceraYMetricas();
    renderizarAreasRapidas();
    renderizarIndice();
    renderizarListado();
  }

  // Gestión de edición
  function moverRecurso(colId, recId, delta) {
    const col = estado.datos.colecciones.find((c) => c.id === colId);
    if (!col) return;
    const i = col.recursos.findIndex((r) => r.id === recId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= col.recursos.length) return;
    const tmp = col.recursos[i];
    col.recursos[i] = col.recursos[j];
    col.recursos[j] = tmp;
    guardarLocal();
    renderizarListado();
  }

  function eliminarRecurso(colId, recId) {
    const col = estado.datos.colecciones.find((c) => c.id === colId);
    if (!col) return;
    const rec = col.recursos.find((r) => r.id === recId);
    if (!rec) return;
    if (!window.confirm("¿Eliminar el recurso «" + rec.titulo + "»?")) return;
    col.recursos = col.recursos.filter((r) => r.id !== recId);
    guardarLocal();
    renderizarTodo();
    mostrarToast("Recurso eliminado.");
  }

  function eliminarColeccion(colId) {
    const col = estado.datos.colecciones.find((c) => c.id === colId);
    if (!col) return;
    const aviso =
      col.recursos.length > 0
        ? "¿Eliminar la colección «" + col.titulo + "» junto con sus " + col.recursos.length + " recursos?"
        : "¿Eliminar la colección vacía «" + col.titulo + "»?";
    if (!window.confirm(aviso)) return;
    estado.datos.colecciones = estado.datos.colecciones.filter((c) => c.id !== colId);
    if (estado.filtroColeccion === colId) estado.filtroColeccion = "todas";
    guardarLocal();
    renderizarTodo();
    mostrarToast("Colección eliminada.");
  }

  function poblarSelectColecciones(seleccionada) {
    const sel = document.getElementById("rec-coleccion");
    sel.innerHTML = "";
    for (const col of estado.datos.colecciones) {
      const opt = document.createElement("option");
      opt.value = col.id;
      opt.textContent = col.seccion + " · " + col.titulo;
      if (col.id === seleccionada) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function poblarDatalistSecciones() {
    const dl = document.getElementById("lista-secciones");
    dl.innerHTML = "";
    for (const sec of obtenerSeccionesAgrupadas().keys()) {
      const opt = document.createElement("option");
      opt.value = sec;
      dl.appendChild(opt);
    }
  }

  function abrirModalRecurso(colId, recurso) {
    if (estado.datos.colecciones.length === 0) {
      mostrarToast("Crea primero una colección.");
      return;
    }
    const idCol = colId || estado.datos.colecciones[0].id;
    poblarSelectColecciones(idCol);
    document.getElementById("modal-recurso-titulo").textContent = recurso
      ? "Editar recurso"
      : "Añadir recurso";
    document.getElementById("rec-id").value = recurso ? recurso.id : "";
    document.getElementById("rec-col-origen").value = recurso ? idCol : "";
    document.getElementById("rec-titulo").value = recurso ? recurso.titulo : "";
    document.getElementById("rec-url").value = recurso ? recurso.url : "";
    document.getElementById("rec-tipo").value = recurso ? recurso.tipo : "web";
    document.getElementById("rec-descripcion").value = recurso ? recurso.descripcion || "" : "";
    modalRecurso.showModal();
    document.getElementById("rec-titulo").focus();
  }

  function abrirModalColeccion(col) {
    poblarDatalistSecciones();
    document.getElementById("modal-coleccion-titulo").textContent = col
      ? "Editar colección"
      : "Nueva colección";
    document.getElementById("col-id").value = col ? col.id : "";
    document.getElementById("col-seccion").value = col ? col.seccion : "";
    document.getElementById("col-titulo").value = col ? col.titulo : "";
    document.getElementById("col-descripcion").value = col ? col.descripcion || "" : "";
    modalColeccion.showModal();
    document.getElementById("col-seccion").focus();
  }

  function generarId(prefijo) {
    return prefijo + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function descargarArchivo(nombre, contenido, mime) {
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

  // Eventos de formulario
  formRecurso.addEventListener("submit", (e) => {
    e.preventDefault();
    const recId = document.getElementById("rec-id").value;
    const colOrigenId = document.getElementById("rec-col-origen").value;
    const colDestinoId = document.getElementById("rec-coleccion").value;
    const titulo = document.getElementById("rec-titulo").value.trim();
    const url = document.getElementById("rec-url").value.trim();
    const tipo = document.getElementById("rec-tipo").value;
    const descripcion = document.getElementById("rec-descripcion").value.trim();

    if (!titulo || !url) return;

    const colDestino = estado.datos.colecciones.find((c) => c.id === colDestinoId);
    if (!colDestino) return;

    const esLocal = /^(archivos|\.\/archivos)\//.test(url);
    const nuevoObj = {
      id: recId || generarId("rec"),
      titulo,
      url,
      descripcion,
      tipo,
      fuente: esLocal ? "Archivo local" : extraerDominio(url),
      esLocal,
      alojadoEnWakelet: esAlojadoEnWakelet(url)
    };

    if (recId && colOrigenId) {
      const colOrigen = estado.datos.colecciones.find((c) => c.id === colOrigenId);
      if (colOrigenId === colDestinoId && colOrigen) {
        const idx = colOrigen.recursos.findIndex((r) => r.id === recId);
        if (idx >= 0) colOrigen.recursos[idx] = nuevoObj;
      } else {
        if (colOrigen) colOrigen.recursos = colOrigen.recursos.filter((r) => r.id !== recId);
        colDestino.recursos.push(nuevoObj);
      }
      mostrarToast("Recurso actualizado.");
    } else {
      colDestino.recursos.unshift(nuevoObj);
      mostrarToast("Recurso añadido.");
    }

    guardarLocal();
    modalRecurso.close();
    renderizarTodo();
  });

  formColeccion.addEventListener("submit", (e) => {
    e.preventDefault();
    const colId = document.getElementById("col-id").value;
    const seccion = document.getElementById("col-seccion").value.trim();
    const titulo = document.getElementById("col-titulo").value.trim();
    const descripcion = document.getElementById("col-descripcion").value.trim();

    if (!seccion || !titulo) return;

    if (colId) {
      const col = estado.datos.colecciones.find((c) => c.id === colId);
      if (col) {
        col.seccion = seccion;
        col.titulo = titulo;
        col.descripcion = descripcion;
      }
      mostrarToast("Colección actualizada.");
    } else {
      estado.datos.colecciones.push({
        id: generarId("col"),
        seccion,
        titulo,
        descripcion,
        urlOrigen: null,
        recursos: []
      });
      mostrarToast("Colección creada.");
    }

    guardarLocal();
    modalColeccion.close();
    renderizarTodo();
  });

  // Botones cerrar modal
  document.querySelectorAll("[data-cerrar-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-cerrar-modal");
      const dlg = document.getElementById(id);
      if (dlg) dlg.close();
    });
  });

  // Cerrar lightbox al hacer clic fuera del contenido
  modalLightbox.addEventListener("click", (e) => {
    if (e.target === modalLightbox) modalLightbox.close();
  });

  // Eventos de interfaz
  elBtnModoEditar.addEventListener("click", () => {
    estado.modoEditar = !estado.modoEditar;
    elBtnModoEditar.setAttribute("aria-pressed", String(estado.modoEditar));
    elBtnModoEditar.textContent = estado.modoEditar ? "Salir de edición" : "Editar catálogo";
    elBarraEditor.hidden = !estado.modoEditar;
    renderizarListado();
  });

  elBtnImprimir.addEventListener("click", () => window.print());

  elBtnToggleIndice.addEventListener("click", () => {
    const abierto = elIndiceContenido.classList.toggle("abierto");
    elBtnToggleIndice.setAttribute("aria-expanded", String(abierto));
  });

  elBtnVistaTarjetas.addEventListener("click", () => {
    estado.vista = "tarjetas";
    try { localStorage.setItem(CLAVE_VISTA, "tarjetas"); } catch (_err) {}
    actualizarConmutadorVista();
  });

  elBtnVistaLista.addEventListener("click", () => {
    estado.vista = "lista";
    try { localStorage.setItem(CLAVE_VISTA, "lista"); } catch (_err) {}
    actualizarConmutadorVista();
  });

  document.getElementById("btn-nuevo-recurso").addEventListener("click", () => {
    const colId = estado.filtroColeccion !== "todas" ? estado.filtroColeccion : null;
    abrirModalRecurso(colId, null);
  });

  document.getElementById("btn-nueva-coleccion").addEventListener("click", () => {
    abrirModalColeccion(null);
  });

  document.getElementById("btn-exportar-js").addEventListener("click", () => {
    const contenido =
      "/* Archivo de datos editable del repositorio.\n" +
      "   Puedes modificarlo a mano o exportarlo desde el botón 'Editar catálogo' de la propia web. */\n" +
      "window.DATOS_INICIALES = " +
      JSON.stringify(estado.datos, null, 2) +
      ";\n";
    descargarArchivo("datos.js", contenido, "text/javascript;charset=utf-8");
    mostrarToast("Descargado datos.js.");
  });

  document.getElementById("btn-exportar-json").addEventListener("click", () => {
    descargarArchivo(
      "recursos.json",
      JSON.stringify(estado.datos, null, 2),
      "application/json;charset=utf-8"
    );
    mostrarToast("Descargado recursos.json.");
  });

  document.getElementById("input-importar-json").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.colecciones) || !parsed.meta) {
          throw new Error("Formato no válido");
        }
        estado.datos = parsed;
        estado.filtroColeccion = "todas";
        estado.filtroSeccion = "todas";
        guardarLocal();
        renderizarTodo();
        mostrarToast("Catálogo importado correctamente.");
      } catch (_err) {
        mostrarToast("El archivo JSON no tiene el formato esperado.");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  });

  document.getElementById("btn-restaurar").addEventListener("click", () => {
    if (!window.confirm("¿Restaurar el catálogo al contenido original de datos.js y descartar cambios locales?")) {
      return;
    }
    try {
      localStorage.removeItem(CLAVE_STORAGE);
    } catch (_err) {
      // Sin acción.
    }
    estado.datos = clonar(window.DATOS_INICIALES);
    estado.hayCambiosLocales = false;
    estado.filtroColeccion = "todas";
    estado.filtroSeccion = "todas";
    estado.filtroVista = "todos";
    elSelectVista.value = "todos";
    renderizarTodo();
    mostrarToast("Catálogo restaurado.");
  });

  // Filtros en tiempo real
  elInputBuscar.addEventListener("input", (e) => {
    estado.consulta = e.target.value;
    renderizarListado();
  });

  elSelectTipo.addEventListener("change", (e) => {
    estado.filtroTipo = e.target.value;
    renderizarListado();
  });

  elSelectVista.addEventListener("change", (e) => {
    estado.filtroVista = e.target.value;
    if (estado.filtroVista === "wakelet" || estado.filtroVista === "locales") {
      estado.filtroColeccion = "todas";
      estado.filtroSeccion = "todas";
    }
    renderizarTodo();
  });

  elBtnLimpiar.addEventListener("click", () => {
    estado.consulta = "";
    estado.filtroTipo = "todos";
    estado.filtroVista = "todos";
    estado.filtroColeccion = "todas";
    estado.filtroSeccion = "todas";
    elInputBuscar.value = "";
    elSelectTipo.value = "todos";
    elSelectVista.value = "todos";
    renderizarTodo();
  });

  renderizarTodo();
})();
