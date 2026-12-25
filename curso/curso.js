(function () {
  "use strict";

  const RESPALDO_IMAGEN = "../assets/img/hero-cartografia.webp?v=20261224u4";

  const estado = {
    bloques: [],
    herramientas: [],
    secuencias: [],
    bloqueActivo: "todos",
    disciplina: "todas",
    acceso: "todos",
    consulta: ""
  };

  const elFiltrosBloques = document.getElementById("filtros-bloques");
  const elBuscar = document.getElementById("curso-buscar");
  const elSelectDisc = document.getElementById("select-disciplina-curso");
  const elSelectAcceso = document.getElementById("select-acceso-curso");
  const elBtnLimpiar = document.getElementById("btn-limpiar-curso");
  const elBtnVacioLimpiar = document.getElementById("btn-vacio-limpiar");
  const elContador = document.getElementById("contador-curso");
  const elAnclaSecuencias = document.getElementById("ancla-secuencias");
  const elEstadoCarga = document.getElementById("estado-carga-curso");
  const elEstadoVacio = document.getElementById("estado-vacio-curso");
  const elListado = document.getElementById("listado-curso");
  const elMetaResumen = document.getElementById("curso-meta-resumen");
  const elActualizacion = document.getElementById("curso-actualizacion");
  const elSeccionSecuencias = document.getElementById("secuencias-aula");
  const elTituloSecuencias = document.getElementById("titulo-secuencias-aula");
  const elDescSecuencias = document.getElementById("desc-secuencias-aula");
  const elListaSecuencias = document.getElementById("lista-secuencias");
  const elSeccionDestacados = document.getElementById("seccion-destacados-catalogo");
  const elCuentaDestacados = document.getElementById("cuenta-destacados-catalogo");
  const elListaDestacados = document.getElementById("lista-destacados-catalogo");

  // Modal de ficha didáctica
  const elModal = document.getElementById("modal-herramienta");
  const elMhTitulo = document.getElementById("mh-titulo");
  const elMhImg = document.getElementById("mh-imagen");
  const elMhCredito = document.getElementById("mh-credito");
  const elMhBadges = document.getElementById("mh-badges");
  const elMhUso = document.getElementById("mh-uso");
  const elMhEtapa = document.getElementById("mh-etapa");
  const elMhTiempo = document.getElementById("mh-tiempo");
  const elMhRegistro = document.getElementById("mh-registro");
  const elMhCodigoAbierto = document.getElementById("mh-codigo-abierto");
  const elMhEjemplo = document.getElementById("mh-ejemplo");
  const elMhNecesitas = document.getElementById("mh-necesitas");
  const elMhResultado = document.getElementById("mh-resultado");
  const elMhPasos = document.getElementById("mh-pasos");
  const elMhEnlace = document.getElementById("mh-enlace");

  function crearEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function svgIcono(paths, size) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.65");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths;
    return svg;
  }

  function normalizar(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function slugify(texto) {
    return normalizar(texto)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function resolverRutaCatalogo(ruta) {
    const raw = String(ruta || "").trim();
    if (!raw) return "";
    if (/^\.\//.test(raw)) return "../" + raw.slice(2);
    return raw;
  }

  function claseEtiquetaAcceso(etiqueta) {
    const txt = normalizar(etiqueta);
    if (txt.includes("sin programacion")) return "etiqueta etiqueta-acceso-ok";
    if (txt.includes("oficial")) return "etiqueta etiqueta-acceso-oficial";
    return "etiqueta etiqueta-acceso";
  }

  function actualizarContadoresDinamicos() {
    const nHerr = estado.herramientas.length;
    const nBloq = estado.bloques.length;
    const nSec = estado.secuencias.length;

    if (elMetaResumen) {
      const partes = [
        nHerr + (nHerr === 1 ? " herramienta gratuita" : " herramientas gratuitas"),
        nBloq + (nBloq === 1 ? " bloque didáctico" : " bloques didácticos")
      ];
      if (nSec > 0) {
        partes.push(nSec + (nSec === 1 ? " secuencia lista para clase" : " secuencias listas para clase"));
      }
      elMetaResumen.textContent = partes.join(" · ");
    }

    if (elBtnVacioLimpiar) {
      elBtnVacioLimpiar.textContent =
        nHerr === 1 ? "Mostrar la herramienta" : "Mostrar las " + nHerr + " herramientas";
    }

    if (elAnclaSecuencias) {
      if (nSec > 0) {
        elAnclaSecuencias.hidden = false;
        elAnclaSecuencias.textContent =
          "Ver " + nSec + (nSec === 1 ? " secuencia lista para clase ↓" : " secuencias listas para clase ↓");
      } else {
        elAnclaSecuencias.hidden = true;
      }
    }

    if (elTituloSecuencias && nSec > 0) {
      elTituloSecuencias.textContent =
        "Cómo combinarlas: " + nSec + (nSec === 1 ? " secuencia lista para clase" : " secuencias listas para clase");
    }

    if (elDescSecuencias && nSec > 0) {
      elDescSecuencias.textContent =
        nSec +
        " propuestas breves que encadenan dos o tres herramientas gratuitas para resolver un proyecto completo de Geografía, Historia o Historia del Arte en pocas sesiones.";
    }
  }

  function abrirModalHerramienta(h) {
    if (!elModal || !h) return;
    elMhTitulo.textContent = h.titulo;
    elMhImg.src = h.imagen || RESPALDO_IMAGEN;
    elMhImg.alt = h.titulo;
    elMhImg.onerror = () => {
      if (elMhImg.dataset.fb === "1") return;
      elMhImg.dataset.fb = "1";
      elMhImg.src = RESPALDO_IMAGEN;
    };
    delete elMhImg.dataset.fb;
    elMhCredito.textContent = h.credito_imagen ? "Fotografía: " + h.credito_imagen : "";

    elMhBadges.innerHTML = "";
    if (h.disciplina) {
      const bDisc = crearEl("span", "etiqueta etiqueta-disciplina", h.disciplina);
      bDisc.setAttribute("data-disc", slugify(h.disciplina));
      elMhBadges.appendChild(bDisc);
    }
    if (h.bloque) {
      elMhBadges.appendChild(crearEl("span", "etiqueta", h.bloque));
    }
    if (h.etiqueta_acceso) {
      elMhBadges.appendChild(crearEl("span", claseEtiquetaAcceso(h.etiqueta_acceso), h.etiqueta_acceso));
    }

    elMhUso.textContent = h.uso_aula || "";
    elMhEtapa.textContent = h.etapa || "ESO y Bachillerato";
    elMhTiempo.textContent = h.tiempo || "15-20 min";
    elMhRegistro.textContent = h.registro || "Sin registro";
    if (elMhCodigoAbierto) {
      elMhCodigoAbierto.hidden = h.codigo_abierto !== true;
    }
    elMhEjemplo.textContent = h.ejemplo_aula || "";
    elMhNecesitas.textContent = h.necesitas || "";
    elMhResultado.textContent = h.resultado || "";

    elMhPasos.innerHTML = "";
    (Array.isArray(h.pasos_rapidos) ? h.pasos_rapidos : []).forEach((paso) => {
      elMhPasos.appendChild(crearEl("li", "", paso));
    });

    elMhEnlace.href = h.url_herramienta;

    if (typeof elModal.showModal === "function") {
      elModal.showModal();
    } else {
      elModal.setAttribute("open", "");
    }
  }

  function cerrarModal() {
    if (!elModal) return;
    if (typeof elModal.close === "function") {
      elModal.close();
    } else {
      elModal.removeAttribute("open");
    }
  }

  function hayFiltrosActivos() {
    return (
      estado.bloqueActivo !== "todos" ||
      estado.disciplina !== "todas" ||
      estado.acceso !== "todos" ||
      estado.consulta.trim() !== ""
    );
  }

  function limpiarFiltros() {
    estado.bloqueActivo = "todos";
    estado.disciplina = "todas";
    estado.acceso = "todos";
    estado.consulta = "";
    elBuscar.value = "";
    elSelectDisc.value = "todas";
    elSelectAcceso.value = "todos";
    sincronizarUrl();
    renderizarFiltros();
    renderizarHerramientas();
  }

  function leerParametroUrl() {
    const params = new URLSearchParams(window.location.search);
    const b = params.get("bloque");
    if (b && estado.bloques.includes(b)) {
      estado.bloqueActivo = b;
    }
    const q = params.get("q");
    if (q) {
      estado.consulta = q;
      elBuscar.value = q;
    }
  }

  function sincronizarUrl() {
    const params = new URLSearchParams();
    if (estado.bloqueActivo !== "todos") params.set("bloque", estado.bloqueActivo);
    if (estado.consulta.trim()) params.set("q", estado.consulta.trim());
    const qs = params.toString();
    const nueva = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
    window.history.replaceState(null, "", nueva);
  }

  function filtrarHerramientas() {
    const q = normalizar(estado.consulta.trim());
    return estado.herramientas.filter((h) => {
      if (estado.bloqueActivo !== "todos" && h.bloque !== estado.bloqueActivo) return false;
      if (estado.disciplina !== "todas" && h.disciplina !== estado.disciplina) return false;
      if (estado.acceso === "sin_registro" && !h.sin_registro) return false;
      if (estado.acceso === "sin_programacion" && !h.sin_programacion) return false;
      if (estado.acceso === "fuente_oficial" && !h.fuente_oficial) return false;
      if (q) {
        const blob = normalizar(
          [
            h.titulo,
            h.para_que,
            h.uso_aula,
            h.ejemplo_aula,
            h.disciplina,
            h.bloque,
            h.etapa,
            h.necesitas,
            h.resultado
          ].join(" ")
        );
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }

  function renderizarFiltros() {
    elFiltrosBloques.innerHTML = "";

    const btnTodos = crearEl("button", "btn-disciplina", "Todos los bloques");
    btnTodos.type = "button";
    btnTodos.setAttribute("aria-pressed", String(estado.bloqueActivo === "todos"));
    btnTodos.addEventListener("click", () => {
      estado.bloqueActivo = "todos";
      sincronizarUrl();
      renderizarFiltros();
      renderizarHerramientas();
    });
    elFiltrosBloques.appendChild(btnTodos);

    estado.bloques.forEach((bloque) => {
      const btn = crearEl("button", "btn-disciplina", bloque);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(estado.bloqueActivo === bloque));
      btn.addEventListener("click", () => {
        estado.bloqueActivo = bloque;
        sincronizarUrl();
        renderizarFiltros();
        renderizarHerramientas();
      });
      elFiltrosBloques.appendChild(btn);
    });
  }

  function crearTarjetaHerramienta(h) {
    const li = crearEl("li", "tarjeta-herramienta");
    li.id = "herr-" + h.id;

    // Cabecera visual clickable -> abre ficha didáctica
    const mediaBtn = crearEl("button", "herramienta-media");
    mediaBtn.type = "button";
    mediaBtn.setAttribute("aria-label", "Ver ejemplo de aula de " + h.titulo);
    const img = crearEl("img", "herramienta-img");
    img.src = h.imagen || RESPALDO_IMAGEN;
    img.alt = h.titulo;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      if (img.dataset.fb === "1") return;
      img.dataset.fb = "1";
      img.src = RESPALDO_IMAGEN;
    });
    mediaBtn.appendChild(img);
    mediaBtn.addEventListener("click", () => abrirModalHerramienta(h));
    li.appendChild(mediaBtn);

    const cuerpo = crearEl("div", "herramienta-cuerpo");

    const badges = crearEl("div", "herramienta-badges");
    if (h.disciplina) {
      const bDisc = crearEl("span", "etiqueta etiqueta-disciplina", h.disciplina);
      bDisc.setAttribute("data-disc", slugify(h.disciplina));
      badges.appendChild(bDisc);
    }
    if (h.etiqueta_acceso) {
      badges.appendChild(crearEl("span", claseEtiquetaAcceso(h.etiqueta_acceso), h.etiqueta_acceso));
    }
    cuerpo.appendChild(badges);

    const h3 = crearEl("h3", "herramienta-titulo");
    const aTit = crearEl("a", "", h.titulo);
    aTit.href = h.url_herramienta;
    aTit.target = "_blank";
    aTit.rel = "noopener noreferrer";
    h3.appendChild(aTit);
    cuerpo.appendChild(h3);

    if (h.para_que) {
      cuerpo.appendChild(crearEl("p", "herramienta-para-que", h.para_que));
    }

    if (h.uso_aula) {
      cuerpo.appendChild(crearEl("p", "herramienta-uso", h.uso_aula));
    }

    const metaFila = crearEl("p", "herramienta-meta-fila");
    const partes = [];
    if (h.etapa) partes.push("Etapa: " + h.etapa);
    if (h.tiempo) partes.push("Tiempo: " + h.tiempo);
    if (h.registro) partes.push(h.registro);
    metaFila.textContent = partes.join(" · ");
    cuerpo.appendChild(metaFila);

    li.appendChild(cuerpo);

    const pie = crearEl("div", "herramienta-pie");
    const acciones = crearEl("div", "herramienta-acciones");

    const aAbrir = crearEl("a", "btn-primario");
    aAbrir.href = h.url_herramienta;
    aAbrir.target = "_blank";
    aAbrir.rel = "noopener noreferrer";
    aAbrir.appendChild(crearEl("span", "", "Abrir herramienta"));
    aAbrir.appendChild(svgIcono('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>', 13));
    acciones.appendChild(aAbrir);

    const btnEj = crearEl("button", "btn-secundario", "Ejemplo de aula");
    btnEj.type = "button";
    btnEj.addEventListener("click", () => abrirModalHerramienta(h));
    acciones.appendChild(btnEj);

    pie.appendChild(acciones);

    if (h.credito_imagen) {
      pie.appendChild(crearEl("p", "herramienta-credito", "Fotografía: " + h.credito_imagen));
    }

    li.appendChild(pie);
    return li;
  }

  function renderizarHerramientas() {
    elListado.innerHTML = "";
    const filtradas = filtrarHerramientas();
    elBtnLimpiar.hidden = !hayFiltrosActivos();

    elContador.textContent =
      "Mostrando " +
      filtradas.length +
      " de " +
      estado.herramientas.length +
      (estado.herramientas.length === 1 ? " herramienta" : " herramientas");

    if (!filtradas.length) {
      elEstadoVacio.hidden = false;
      return;
    }
    elEstadoVacio.hidden = true;

    const bloquesMostrar = estado.bloqueActivo === "todos" ? estado.bloques : [estado.bloqueActivo];
    bloquesMostrar.forEach((bloque) => {
      const items = filtradas.filter((h) => h.bloque === bloque);
      if (!items.length) return;

      const sec = crearEl("section", "seccion-categoria");
      const cab = crearEl("div", "categoria-cabecera");
      const meta = crearEl("div", "categoria-meta");
      meta.appendChild(crearEl("p", "categoria-disciplina", "Bloque didáctico"));
      meta.appendChild(crearEl("h2", "categoria-titulo", bloque));
      cab.appendChild(meta);
      cab.appendChild(
        crearEl(
          "span",
          "categoria-cuenta",
          items.length === 1 ? "1 herramienta" : items.length + " herramientas"
        )
      );
      sec.appendChild(cab);

      const usarDosCols = items.length === 2 || items.length === 4;
      const ul = crearEl("ul", usarDosCols ? "curso-rejilla curso-rejilla-2" : "curso-rejilla");
      items.forEach((h) => ul.appendChild(crearTarjetaHerramienta(h)));
      sec.appendChild(ul);
      elListado.appendChild(sec);
    });
  }

  function enfocarHerramienta(id) {
    const tool = estado.herramientas.find((h) => h.id === id);
    if (!tool) return;
    if (hayFiltrosActivos()) {
      limpiarFiltros();
    }
    const card = document.getElementById("herr-" + id);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("tarjeta-destacada-pulso");
      setTimeout(() => card.classList.remove("tarjeta-destacada-pulso"), 1800);
    }
    abrirModalHerramienta(tool);
  }

  function renderizarSecuencias() {
    if (!Array.isArray(estado.secuencias) || !estado.secuencias.length) {
      elSeccionSecuencias.hidden = true;
      return;
    }
    elSeccionSecuencias.hidden = false;
    elListaSecuencias.innerHTML = "";

    estado.secuencias.forEach((seq) => {
      const li = crearEl("li", "secuencia-card");

      const meta = crearEl("div", "secuencia-meta");
      meta.appendChild(crearEl("span", "secuencia-num", "Secuencia " + seq.numero));
      if (seq.disciplina) meta.appendChild(crearEl("span", "secuencia-disc", seq.disciplina));
      li.appendChild(meta);

      li.appendChild(crearEl("h3", "secuencia-titulo", seq.titulo));
      li.appendChild(crearEl("p", "secuencia-objetivo", seq.objetivo));

      const ol = crearEl("ol", "secuencia-pasos");
      (Array.isArray(seq.pasos) ? seq.pasos : []).forEach((paso, idx) => {
        const pli = crearEl("li", "secuencia-paso");
        pli.appendChild(crearEl("span", "secuencia-paso-num", String(idx + 1)));

        const txtWrap = crearEl("div", "");
        if (paso.enlace_externo) {
          const a = crearEl("a", "secuencia-paso-btn", paso.herramienta);
          a.href = paso.enlace_externo;
          txtWrap.appendChild(a);
        } else if (paso.id) {
          const btn = crearEl("button", "secuencia-paso-btn", paso.herramienta);
          btn.type = "button";
          btn.addEventListener("click", () => enfocarHerramienta(paso.id));
          txtWrap.appendChild(btn);
        } else {
          txtWrap.appendChild(crearEl("strong", "", paso.herramienta));
        }
        txtWrap.appendChild(document.createTextNode(": " + paso.accion.charAt(0).toLowerCase() + paso.accion.slice(1)));
        pli.appendChild(txtWrap);
        ol.appendChild(pli);
      });
      li.appendChild(ol);
      elListaSecuencias.appendChild(li);
    });
  }

  function renderizarDestacadosCatalogo(recursos) {
    const destacados = (Array.isArray(recursos) ? recursos : []).filter(
      (r) => r && r.destacado_curso === true
    );
    if (!destacados.length) {
      elSeccionDestacados.hidden = true;
      elListaDestacados.innerHTML = "";
      return;
    }

    elSeccionDestacados.hidden = false;
    elCuentaDestacados.textContent =
      destacados.length === 1 ? "1 recurso destacado" : destacados.length + " recursos destacados";
    elListaDestacados.innerHTML = "";

    destacados.forEach((rec) => {
      const li = crearEl("li", "tarjeta-recurso");

      const linkImg = crearEl("a", "tarjeta-imagen-enlace");
      linkImg.href = resolverRutaCatalogo(rec.url) || "../";
      linkImg.target = "_blank";
      linkImg.rel = "noopener noreferrer";
      linkImg.setAttribute("tabindex", "-1");
      linkImg.setAttribute("aria-hidden", "true");

      const img = crearEl("img", "tarjeta-imagen");
      img.src = resolverRutaCatalogo(rec.imagen || rec.imagen_url) || RESPALDO_IMAGEN;
      img.alt = rec.titulo || "Recurso del catálogo";
      img.loading = "lazy";
      img.decoding = "async";
      if (rec.encuadre_imagen) img.style.objectPosition = rec.encuadre_imagen;
      img.addEventListener("error", () => {
        if (img.dataset.fb === "1") return;
        img.dataset.fb = "1";
        img.src = RESPALDO_IMAGEN;
      });
      linkImg.appendChild(img);
      li.appendChild(linkImg);

      const cuerpo = crearEl("div", "tarjeta-cuerpo");
      const tags = crearEl("div", "tarjeta-etiquetas");
      if (rec.disciplina) {
        const tagDisc = crearEl("span", "etiqueta etiqueta-disciplina", rec.disciplina);
        tagDisc.setAttribute("data-disc", slugify(rec.disciplina));
        tags.appendChild(tagDisc);
      }
      if (rec.categoria && rec.categoria !== rec.disciplina) {
        tags.appendChild(crearEl("span", "etiqueta", rec.categoria));
      }
      cuerpo.appendChild(tags);

      const h3 = crearEl("h3", "tarjeta-titulo");
      const aTit = crearEl("a", "", rec.titulo || "Recurso del catálogo");
      aTit.href = resolverRutaCatalogo(rec.url) || "../";
      aTit.target = "_blank";
      aTit.rel = "noopener noreferrer";
      h3.appendChild(aTit);
      cuerpo.appendChild(h3);

      if (rec.descripcion) {
        cuerpo.appendChild(crearEl("p", "tarjeta-descripcion", rec.descripcion));
      }
      li.appendChild(cuerpo);

      const pie = crearEl("div", "tarjeta-pie");
      const fila = crearEl("div", "tarjeta-acciones-fila");
      const enlace = crearEl("a", "tarjeta-enlace");
      enlace.href = resolverRutaCatalogo(rec.url) || "../";
      enlace.target = "_blank";
      enlace.rel = "noopener noreferrer";
      enlace.appendChild(crearEl("span", "", rec.tipo === "Documento PDF" ? "Abrir documento" : "Abrir recurso"));
      enlace.appendChild(svgIcono('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>', 13));
      fila.appendChild(enlace);
      pie.appendChild(fila);

      if (rec.credito_imagen) {
        pie.appendChild(crearEl("p", "tarjeta-credito", "Fotografía: " + rec.credito_imagen));
      }
      li.appendChild(pie);
      elListaDestacados.appendChild(li);
    });
  }

  // Eventos de filtros y modal
  elBuscar.addEventListener("input", () => {
    estado.consulta = elBuscar.value;
    sincronizarUrl();
    renderizarHerramientas();
  });

  elSelectDisc.addEventListener("change", () => {
    estado.disciplina = elSelectDisc.value;
    renderizarHerramientas();
  });

  elSelectAcceso.addEventListener("change", () => {
    estado.acceso = elSelectAcceso.value;
    renderizarHerramientas();
  });

  elBtnLimpiar.addEventListener("click", limpiarFiltros);
  elBtnVacioLimpiar.addEventListener("click", limpiarFiltros);

  document.getElementById("btn-cerrar-mh").addEventListener("click", cerrarModal);
  document.getElementById("btn-cerrar-mh-pie").addEventListener("click", cerrarModal);
  elModal.addEventListener("click", (ev) => {
    if (ev.target === elModal) cerrarModal();
  });

  async function iniciar() {
    try {
      const [respCurso, respRec] = await Promise.all([
        fetch("../data/curso.json", { cache: "no-cache" }),
        fetch("../data/recursos.json", { cache: "no-cache" }).catch(() => null)
      ]);

      if (!respCurso.ok) throw new Error("HTTP " + respCurso.status);
      const dataCurso = await respCurso.json();
      estado.herramientas = Array.isArray(dataCurso.herramientas) ? dataCurso.herramientas : [];
      estado.secuencias = Array.isArray(dataCurso.secuencias) ? dataCurso.secuencias : [];
      estado.bloques = Array.isArray(dataCurso.bloques) && dataCurso.bloques.length
        ? dataCurso.bloques
        : Array.from(new Set(estado.herramientas.map((h) => h.bloque)));

      if (dataCurso.meta && dataCurso.meta.actualizado) {
        elActualizacion.textContent = "Última actualización: " + dataCurso.meta.actualizado;
      }

      actualizarContadoresDinamicos();
      leerParametroUrl();
      elEstadoCarga.hidden = true;
      renderizarFiltros();
      renderizarHerramientas();
      renderizarSecuencias();

      if (respRec && respRec.ok) {
        const dataRec = await respRec.json();
        renderizarDestacadosCatalogo(dataRec && dataRec.recursos);
      }
    } catch (err) {
      elEstadoCarga.textContent =
        "No se pudieron cargar las herramientas (" +
        (err && err.message ? err.message : "error de red") +
        "). Abre el portal desde un servidor web activo.";
    }
  }

  iniciar();
})();
