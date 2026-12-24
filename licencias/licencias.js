(function () {
  "use strict";

  const NOMBRES_TIPO = {
    obra: "la obra de arte o fotografía histórica",
    mapa: "el mapa o cartografía oficial",
    texto: "el fragmento de libro o artículo",
    rea: "el recurso educativo abierto (REA)"
  };

  const EJEMPLOS_TASL = {
    prado: {
      titulo: "La rendición de Breda (Las lanzas)",
      autoria: "Diego Velázquez (1634-1635)",
      fuente: "Museo Nacional del Prado",
      licencia: "dominio público"
    },
    ign: {
      titulo: "Mapa Topográfico Nacional 1:50.000 (hoja 977, Cartagena)",
      autoria: "Instituto Geográfico Nacional",
      fuente: "Centro de Descargas del CNIG",
      licencia: "CC BY 4.0 (uso libre citando IGN)"
    },
    commons: {
      titulo: "Typus Orbis Terrarum",
      autoria: "Abraham Ortelius (1570)",
      fuente: "Wikimedia Commons",
      licencia: "dominio público"
    }
  };

  const REGLA_DP =
    "Referencia normativa: en España, una obra pasa al dominio público 70 años después del fallecimiento de su autor (o 80 años si falleció antes del 7 de diciembre de 1987, según el Texto Refundido de la Ley de Propiedad Intelectual).";

  const elTipo = document.getElementById("comp-tipo");
  const elLicencia = document.getElementById("comp-licencia");
  const elEntorno = document.getElementById("comp-entorno");
  const elResultado = document.getElementById("comp-resultado");
  const elDistintivo = document.getElementById("comp-distintivo");
  const elTitular = document.getElementById("comp-titular");
  const elExplicacion = document.getElementById("comp-explicacion");
  const elNorma = document.getElementById("comp-norma");

  const elTaslTitulo = document.getElementById("tasl-titulo");
  const elTaslAutoria = document.getElementById("tasl-autoria");
  const elTaslFuente = document.getElementById("tasl-fuente");
  const elTaslLicencia = document.getElementById("tasl-licencia");
  const elTaslSalida = document.getElementById("tasl-salida");
  const elBtnCopiar = document.getElementById("btn-copiar-tasl");
  const elBtnLimpiar = document.getElementById("btn-limpiar-tasl");
  const elToast = document.getElementById("aviso-toast");

  let toastTimer = null;

  function mostrarToast(mensaje) {
    if (!elToast) return;
    elToast.textContent = mensaje;
    elToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2600);
  }

  function evaluarComprobador(tipo, licencia, entorno) {
    const mat = NOMBRES_TIPO[tipo] || "este recurso";

    if (licencia === "dp") {
      return {
        clase: "estado-permitido",
        distintivo: "Permitido",
        titular: "Uso libre en " + (entorno === "cerrado" ? "el aula y Aula Virtual" : "web pública y repositorios abiertos"),
        explicacion:
          "Puedes proyectar, copiar, adaptar y redistribuir " +
          mat +
          " tanto en clase como en una publicación abierta. Como buena práctica docente y académica, conviene indicar siempre autoría, fecha y archivo o museo de procedencia.",
        norma: REGLA_DP + " Si se trata de una digitalización reciente, revisa que la institución no declare condiciones contractuales específicas sobre la reproducción."
      };
    }

    if (licencia === "cc_abierta") {
      const notaRea =
        tipo === "rea"
          ? " Al crear una versión modificada del REA, respeta las condiciones de no comercialidad (NC) y compartir igual (SA) si figuran en el original."
          : " Si integras este material en una presentación o unidad propia, indica el enlace a la licencia y señala si has recortado o editado la pieza.";

      return {
        clase: "estado-condiciones",
        distintivo: "Permitido con condiciones",
        titular: "Uso permitido respetando la atribución" + (entorno === "abierto" ? " y la compatibilidad" : ""),
        explicacion:
          "Puedes emplear, descargar y adaptar " +
          mat +
          " en " +
          (entorno === "cerrado" ? "el aula presencial o el Aula Virtual cerrada" : "una web pública o repositorio abierto") +
          " siempre que cites título, autoría, fuente y licencia (pie TASL)." +
          notaRea,
        norma:
          "Referencia normativa: la licencia Creative Commons autoriza estos usos de forma expresa en los términos indicados (CC BY, CC BY-SA, CC BY-NC o CC BY-NC-SA), sin necesidad de pedir permiso individual."
      };
    }

    if (licencia === "cc_nd") {
      if (entorno === "cerrado") {
        return {
          clase: "estado-condiciones",
          distintivo: "Permitido con condiciones",
          titular: "Compartir íntegro y sin modificaciones",
          explicacion:
            "Puedes mostrar o enlazar " +
            mat +
            " al alumnado en el aula o Aula Virtual cerrada siempre que mantengas la obra completa, sin recortes, traducciones ni ediciones, y cites su autoría y licencia original.",
          norma:
            "Referencia normativa: las licencias BY-ND y BY-NC-ND prohíben obra derivada; dentro de la enseñanza reglada, los fragmentos breves pueden apoyarse en el límite de cita e ilustración educativa (arts. 32.1 y 32.3 de la LPI) sin sustituir el manual."
        };
      }

      return {
        clase: "estado-condiciones",
        distintivo: "Permitido con condiciones",
        titular: "Publicación abierta solo en su forma íntegra",
        explicacion:
          "Puedes compartir o enlazar " +
          mat +
          " en una web pública únicamente si permanece intacto (sin editar, traducir ni incrustar como parte de una obra derivada) y con atribución completa. Para adaptar el contenido, elige una licencia sin ND.",
        norma:
          "Referencia normativa: las licencias Creative Commons BY-ND y BY-NC-ND impiden crear adaptaciones públicas. Si necesitas una versión modificada en abierto, solicita autorización o busca una alternativa con CC BY o CC BY-SA."
      };
    }

    // copyright
    if (entorno === "cerrado") {
      if (tipo === "texto") {
        return {
          clase: "estado-condiciones",
          distintivo: "Permitido con condiciones",
          titular: "Permitido solo como cita o pequeño fragmento en enseñanza reglada",
          explicacion:
            "En el aula presencial o en un Aula Virtual de acceso restringido al alumnado del curso puedes utilizar pequeños fragmentos del libro o artículo (nunca la obra completa ni un manual protegido) con fines exclusivamente ilustrativos y docentes, citando siempre la fuente y la autoría.",
          norma:
            "Referencia normativa: artículos 32.1 (derecho de cita) y 32.3 (ilustración con fines educativos en enseñanza reglada) del Texto Refundido de la Ley de Propiedad Intelectual. No cubre libros de texto ni manuales universitarios salvo acuerdos de licencia."
        };
      }

      if (tipo === "obra") {
        return {
          clase: "estado-condiciones",
          distintivo: "Permitido con condiciones",
          titular: "Ilustración educativa permitida en entorno cerrado",
          explicacion:
            "Puedes proyectar o compartir en el Aula Virtual cerrada reproducciones aisladas de " +
            mat +
            " cuando resulten imprescindibles para analizar un tema en clase, citando autoría, título e institución depositaria y sin finalidad lucrativa.",
          norma:
            "Referencia normativa: artículos 32.1 y 32.3 de la Ley de Propiedad Intelectual para obras plásticas o fotográficas aisladas empleadas en enseñanza reglada. " +
            REGLA_DP
        };
      }

      if (tipo === "mapa") {
        return {
          clase: "estado-condiciones",
          distintivo: "Permitido con condiciones",
          titular: "Solo para análisis puntual o mediante enlace oficial",
          explicacion:
            "Los mapas con copyright estricto no deben redistribuirse completos en abierto. En el aula cerrada puedes comentar un recorte ilustrativo citando la fuente, aunque es preferible utilizar cartografía oficial abierta (como el IGN) o enlazar el visor original.",
          norma:
            "Referencia normativa: artículos 32.1 y 32.3 de la Ley de Propiedad Intelectual (cita e ilustración educativa en enseñanza reglada, sin perjuicio injustificado al titular de los derechos)."
        };
      }

      return {
        clase: "estado-prohibido",
        distintivo: "No permitido sin autorización",
        titular: "Un material con copyright no es un REA libre",
        explicacion:
          "Si el recurso indica todos los derechos reservados, no puede redistribuirse ni modificarse como material del curso. En un entorno cerrado solo cabe enlazarlo o citar fragmentos breves justificados para análisis docente.",
        norma:
          "Referencia normativa: artículo 32.1 y 32.3 de la Ley de Propiedad Intelectual para citas breves; cualquier copia completa o adaptación requiere autorización expresa de la titularidad de derechos."
      };
    }

    // copyright + entorno abierto
    if (tipo === "texto") {
      return {
        clase: "estado-prohibido",
        distintivo: "No permitido sin autorización",
        titular: "No subas obras o capítulos protegidos a una web pública",
        explicacion:
          "La excepción educativa del aula cerrada no ampara la publicación de artículos, capítulos ni páginas escaneadas en un blog o repositorio abierto. Solo puedes enlazar a la fuente oficial o insertar una cita breve de análisis (artículo 32.1 de la LPI).",
        norma:
          "Referencia normativa: artículo 32.3 de la Ley de Propiedad Intelectual (exclusivamente enseñanza reglada en entorno cerrado) y artículo 32.1 (derecho de cita breve con fines docentes o de investigación, citando fuente y autor)."
      };
    }

    return {
      clase: "estado-prohibido",
      distintivo: "No permitido sin autorización",
      titular: "Publicación abierta prohibida sin permiso del titular",
      explicacion:
        "No puedes alojar ni redistribuir " +
        mat +
        " en una web pública, blog o repositorio abierto mientras conserve todos los derechos reservados. Enlaza siempre a la página oficial o sustituye la pieza por una alternativa en dominio público o con licencia Creative Commons.",
      norma:
        "Referencia normativa: la excepción de ilustración educativa (artículo 32.3 de la LPI) no se aplica a webs abiertas al público. " +
        REGLA_DP
    };
  }

  function actualizarComprobador() {
    const res = evaluarComprobador(elTipo.value, elLicencia.value, elEntorno.value);
    elResultado.className = "lic-resultado " + res.clase;
    elDistintivo.textContent = res.distintivo;
    elTitular.textContent = res.titular;
    elExplicacion.textContent = res.explicacion;
    elNorma.textContent = res.norma;
  }

  function construirTextoTasl() {
    const titulo = elTaslTitulo.value.trim();
    const autoria = elTaslAutoria.value.trim();
    const fuente = elTaslFuente.value.trim();
    const licencia = elTaslLicencia.value.trim();

    if (!titulo && !autoria && !fuente && !licencia) {
      return "Completa los campos superiores o pulsa un ejemplo para generar el pie de atribución.";
    }

    const partes = [];
    if (titulo && autoria) {
      partes.push("«" + titulo + "», de " + autoria);
    } else if (titulo) {
      partes.push("«" + titulo + "»");
    } else if (autoria) {
      partes.push(autoria);
    }

    if (fuente) partes.push(fuente);
    if (licencia) partes.push("licencia " + licencia);

    return partes.join(" · ") + ".";
  }

  function actualizarTasl() {
    elTaslSalida.textContent = construirTextoTasl();
  }

  function aplicarEjemploTasl(clave) {
    const ej = EJEMPLOS_TASL[clave];
    if (!ej) return;
    elTaslTitulo.value = ej.titulo;
    elTaslAutoria.value = ej.autoria;
    elTaslFuente.value = ej.fuente;
    elTaslLicencia.value = ej.licencia;
    actualizarTasl();
  }

  async function copiarTexto(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(texto);
        return true;
      } catch (e) {
        // Respaldo con textarea temporal
      }
    }
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  elTipo.addEventListener("change", actualizarComprobador);
  elLicencia.addEventListener("change", actualizarComprobador);
  elEntorno.addEventListener("change", actualizarComprobador);

  [elTaslTitulo, elTaslAutoria, elTaslFuente, elTaslLicencia].forEach((input) => {
    input.addEventListener("input", actualizarTasl);
  });

  document.querySelectorAll(".btn-tasl-ejemplo").forEach((btn) => {
    btn.addEventListener("click", () => {
      aplicarEjemploTasl(btn.dataset.ejemplo);
    });
  });

  elBtnCopiar.addEventListener("click", async () => {
    const hayDatos =
      elTaslTitulo.value.trim() ||
      elTaslAutoria.value.trim() ||
      elTaslFuente.value.trim() ||
      elTaslLicencia.value.trim();
    if (!hayDatos) {
      mostrarToast("Rellena al menos un campo o carga un ejemplo antes de copiar.");
      return;
    }
    const texto = construirTextoTasl();
    const ok = await copiarTexto(texto);
    mostrarToast(ok ? "Atribución copiada al portapapeles." : "No se pudo copiar automáticamente; selecciona el texto.");
  });

  elBtnLimpiar.addEventListener("click", () => {
    elTaslTitulo.value = "";
    elTaslAutoria.value = "";
    elTaslFuente.value = "";
    elTaslLicencia.value = "";
    actualizarTasl();
  });

  // Inicialización
  actualizarComprobador();
  aplicarEjemploTasl("prado");
})();
