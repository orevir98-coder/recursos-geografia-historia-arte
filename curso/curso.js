(function () {
  "use strict";

  const RESPALDO_IMAGEN = "../assets/img/hero-cartografia.webp?v=20261224u4";

  const estado = {
    bloques: [],
    herramientas: [],
    bloqueActivo: "todos"
  };

  const elFiltrosBloques = document.getElementById("filtros-bloques");
  const elContador = document.getElementById("contador-curso");
  const elEstadoCarga = document.getElementById("estado-carga-curso");
  const elListado = document.getElementById("listado-curso");
  const elMetaResumen = document.getElementById("curso-meta-resumen");
  const elActualizacion = document.getElementById("curso-actualizacion");
  const elSeccionDestacados = document.getElementById("seccion-destacados-catalogo");
  const elCuentaDestacados = document.getElementById("cuenta-destacados-catalogo");
  const elListaDestacados = document.getElementById("lista-destacados-catalogo");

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

  function resolverRutaCatalogo(ruta) {
    const raw = String(ruta || "").trim();
    if (!raw) return "";
    if (/^\.\//.test(raw)) return "../" + raw.slice(2);
    return raw;
  }

  function slugify(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function claseEtiquetaAcceso(etiqueta) {
    const txt = String(etiqueta || "").toLowerCase();
    if (txt.includes("sin programación")) return "etiqueta etiqueta-acceso-ok";
    if (txt.includes("oficial")) return "etiqueta etiqueta-acceso-oficial";
    return "etiqueta etiqueta-acceso";
  }

  function leerParametroUrl() {
    const params = new URLSearchParams(window.location.search);
    const b = params.get("bloque");
    if (b && estado.bloques.includes(b)) {
      estado.bloqueActivo = b;
    }
  }

  function sincronizarUrl() {
    const params = new URLSearchParams();
    if (estado.bloqueActivo !== "todos") {
      params.set("bloque", estado.bloqueActivo);
    }
    const qs = params.toString();
    const nueva = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
    window.history.replaceState(null, "", nueva);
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

    const cuerpo = crearEl("div", "herramienta-cuerpo");

    if (h.etiqueta_acceso) {
      const badges = crearEl("div", "herramienta-badges");
      badges.appendChild(crearEl("span", claseEtiquetaAcceso(h.etiqueta_acceso), h.etiqueta_acceso));
      cuerpo.appendChild(badges);
    }

    const h3 = crearEl("h3", "herramienta-titulo");
    const aTit = crearEl("a", "", h.titulo);
    aTit.href = h.url_herramienta;
    aTit.target = "_blank";
    aTit.rel = "noopener noreferrer";
    h3.appendChild(aTit);
    cuerpo.appendChild(h3);

    if (h.uso_aula) {
      cuerpo.appendChild(crearEl("p", "herramienta-uso", h.uso_aula));
    }

    if (h.etapa) {
      cuerpo.appendChild(crearEl("p", "herramienta-etapa", "Etapa recomendada: " + h.etapa));
    }

    li.appendChild(cuerpo);

    const pie = crearEl("div", "herramienta-pie");
    const aAbrir = crearEl("a", "btn-primario");
    aAbrir.href = h.url_herramienta;
    aAbrir.target = "_blank";
    aAbrir.rel = "noopener noreferrer";
    aAbrir.appendChild(crearEl("span", "", "Abrir herramienta"));
    aAbrir.appendChild(svgIcono('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>', 14));
    pie.appendChild(aAbrir);

    li.appendChild(pie);
    return li;
  }

  function renderizarHerramientas() {
    elListado.innerHTML = "";
    const filtradas = estado.bloqueActivo === "todos"
      ? estado.herramientas
      : estado.herramientas.filter((h) => h.bloque === estado.bloqueActivo);

    elContador.textContent =
      "Mostrando " +
      filtradas.length +
      " de " +
      estado.herramientas.length +
      (estado.herramientas.length === 1 ? " herramienta" : " herramientas");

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

      const ul = crearEl("ul", "curso-rejilla");
      items.forEach((h) => ul.appendChild(crearTarjetaHerramienta(h)));
      sec.appendChild(ul);
      elListado.appendChild(sec);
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
      img.src = resolverRutaCatalogo(rec.imagen_url || rec.imagen) || RESPALDO_IMAGEN;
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

  async function iniciar() {
    try {
      const [respCurso, respRec] = await Promise.all([
        fetch("../data/curso.json", { cache: "no-cache" }),
        fetch("../data/recursos.json", { cache: "no-cache" }).catch(() => null)
      ]);

      if (!respCurso.ok) throw new Error("HTTP " + respCurso.status);
      const dataCurso = await respCurso.json();
      estado.herramientas = Array.isArray(dataCurso.herramientas) ? dataCurso.herramientas : [];
      estado.bloques = Array.isArray(dataCurso.bloques) && dataCurso.bloques.length
        ? dataCurso.bloques
        : Array.from(new Set(estado.herramientas.map((h) => h.bloque)));

      if (dataCurso.meta && dataCurso.meta.actualizado) {
        elActualizacion.textContent = "Última actualización: " + dataCurso.meta.actualizado;
      }
      elMetaResumen.textContent =
        estado.herramientas.length +
        " herramientas gratuitas · " +
        estado.bloques.length +
        " bloques didácticos · uso directo en clase";

      leerParametroUrl();
      elEstadoCarga.hidden = true;
      renderizarFiltros();
      renderizarHerramientas();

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
