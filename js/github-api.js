(function () {
  "use strict";

  const CLAVE_SESION = "gh_admin_recursos_v1";
  const CONFIG_DEFECTO = {
    owner: "orevir98-coder",
    repo: "recursos-geografia-historia-arte",
    branch: "main",
    token: ""
  };

  function leerSesion() {
    try {
      const raw = localStorage.getItem(CLAVE_SESION);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.owner && parsed.repo && parsed.branch && parsed.token) {
        return parsed;
      }
    } catch (_err) {
      // Sin acción.
    }
    return null;
  }

  function guardarSesion(cfg) {
    const limpia = {
      owner: String(cfg.owner || "").trim(),
      repo: String(cfg.repo || "").trim(),
      branch: String(cfg.branch || "main").trim(),
      token: String(cfg.token || "").trim()
    };
    localStorage.setItem(CLAVE_SESION, JSON.stringify(limpia));
    return limpia;
  }

  function borrarSesion() {
    try {
      localStorage.removeItem(CLAVE_SESION);
    } catch (_err) {
      // Sin acción.
    }
  }

  function codificarBase64Bytes(uint8) {
    const chunk = 0x8000;
    let binary = "";
    for (let i = 0; i < uint8.length; i += chunk) {
      binary += String.fromCharCode.apply(null, uint8.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function codificarUtf8Base64(texto) {
    const bytes = new TextEncoder().encode(texto);
    return codificarBase64Bytes(bytes);
  }

  function normalizarRutaRepo(ruta) {
    return String(ruta || "").replace(/^\.\//, "").replace(/^\/+/, "");
  }

  function cabecerasApi(token) {
    return {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function codificarSegmentosRuta(ruta) {
    return normalizarRutaRepo(ruta)
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
  }

  async function interpretarError(resp) {
    let detalle = "";
    try {
      const json = await resp.json();
      detalle = json && json.message ? json.message : "";
    } catch (_err) {
      detalle = "";
    }
    if (resp.status === 401) {
      return "Token no válido o caducado (HTTP 401). Revisa tu token en GitHub.";
    }
    if (resp.status === 403) {
      return "Permisos insuficientes (HTTP 403). Asegúrate de otorgar acceso de lectura y escritura a Contents en este repositorio.";
    }
    if (resp.status === 409) {
      return "Conflicto de versión en GitHub (HTTP 409). Recarga la página e inténtalo de nuevo.";
    }
    return "Error de la API de GitHub (HTTP " + resp.status + ")" + (detalle ? ": " + detalle : ".");
  }

  async function validarConexion(cfg) {
    const url =
      "https://api.github.com/repos/" +
      encodeURIComponent(cfg.owner) +
      "/" +
      encodeURIComponent(cfg.repo);
    const resp = await fetch(url, {
      method: "GET",
      headers: cabecerasApi(cfg.token),
      cache: "no-store"
    });
    if (!resp.ok) {
      throw new Error(await interpretarError(resp));
    }
    const repoInfo = await resp.json();
    const urlBranch = url + "/branches/" + encodeURIComponent(cfg.branch);
    const respBranch = await fetch(urlBranch, {
      method: "GET",
      headers: cabecerasApi(cfg.token),
      cache: "no-store"
    });
    if (!respBranch.ok) {
      throw new Error("No se encontró la rama «" + cfg.branch + "» en " + cfg.owner + "/" + cfg.repo + ".");
    }
    return {
      fullName: repoInfo.full_name,
      canPush: repoInfo.permissions ? Boolean(repoInfo.permissions.push) : true
    };
  }

  async function obtenerShaArchivo(cfg, rutaRepo) {
    const pathEnc = codificarSegmentosRuta(rutaRepo);
    const url =
      "https://api.github.com/repos/" +
      encodeURIComponent(cfg.owner) +
      "/" +
      encodeURIComponent(cfg.repo) +
      "/contents/" +
      pathEnc +
      "?ref=" +
      encodeURIComponent(cfg.branch);
    const resp = await fetch(url, {
      method: "GET",
      headers: cabecerasApi(cfg.token),
      cache: "no-store"
    });
    if (resp.status === 404) {
      return null;
    }
    if (!resp.ok) {
      throw new Error(await interpretarError(resp));
    }
    const json = await resp.json();
    return json && json.sha ? json.sha : null;
  }

  async function subirArchivoBase64(cfg, rutaRepo, contentBase64, mensajeCommit) {
    const shaActual = await obtenerShaArchivo(cfg, rutaRepo);
    const pathEnc = codificarSegmentosRuta(rutaRepo);
    const url =
      "https://api.github.com/repos/" +
      encodeURIComponent(cfg.owner) +
      "/" +
      encodeURIComponent(cfg.repo) +
      "/contents/" +
      pathEnc;
    const body = {
      message: mensajeCommit,
      content: contentBase64,
      branch: cfg.branch
    };
    if (shaActual) {
      body.sha = shaActual;
    }
    const resp = await fetch(url, {
      method: "PUT",
      headers: Object.assign({ "Content-Type": "application/json" }, cabecerasApi(cfg.token)),
      body: JSON.stringify(body)
    });
    if (!resp.ok) {
      throw new Error(await interpretarError(resp));
    }
    return await resp.json();
  }

  function obtenerRutasReferenciadas(datosJson) {
    const set = new Set();
    if (datosJson && datosJson.meta && datosJson.meta.imagen_cabecera) {
      set.add(datosJson.meta.imagen_cabecera);
    }
    if (datosJson && Array.isArray(datosJson.categorias)) {
      datosJson.categorias.forEach((c) => {
        if (c && c.imagen) set.add(c.imagen);
      });
    }
    if (datosJson && Array.isArray(datosJson.recursos)) {
      datosJson.recursos.forEach((r) => {
        if (r && r.imagen) set.add(r.imagen);
      });
    }
    return set;
  }

  async function publicarCambios(cfg, datosJson, imagenesPendientes, onProgreso) {
    const progreso = typeof onProgreso === "function" ? onProgreso : function () {};
    const rutasSubidas = [];
    const referenciadas = obtenerRutasReferenciadas(datosJson);
    const entradasImg = Array.from(imagenesPendientes.entries()).filter((entry) =>
      referenciadas.has(entry[0])
    );

    for (let i = 0; i < entradasImg.length; i += 1) {
      const entry = entradasImg[i];
      const rutaRel = entry[0];
      const item = entry[1];
      const rutaRepo = normalizarRutaRepo(rutaRel);
      progreso("Subiendo imagen " + (i + 1) + " de " + entradasImg.length + ": " + rutaRepo + "…");
      await subirArchivoBase64(
        cfg,
        rutaRepo,
        item.base64,
        "chore: añade fotografía optimizada " + rutaRepo
      );
      rutasSubidas.push(rutaRel);
    }

    progreso("Consultando versión actual de data/recursos.json…");
    const jsonTexto = JSON.stringify(datosJson, null, 2) + "\n";
    const jsonBase64 = codificarUtf8Base64(jsonTexto);

    progreso("Publicando cambios en data/recursos.json…");
    const res = await subirArchivoBase64(
      cfg,
      "data/recursos.json",
      jsonBase64,
      "chore: actualiza catálogo editorial de recursos (" + (datosJson.recursos ? datosJson.recursos.length : 0) + " recursos)"
    );

    const commitUrl = res && res.commit && res.commit.html_url ? res.commit.html_url : "";
    const commitSha = res && res.commit && res.commit.sha ? res.commit.sha.slice(0, 7) : "";

    return {
      imagenesSubidas: rutasSubidas,
      commitUrl: commitUrl,
      commitSha: commitSha
    };
  }

  function cargarImagenDesdeFile(file) {
    return new Promise((resolve, reject) => {
      const urlObj = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(urlObj);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(urlObj);
        reject(new Error("No se pudo leer la imagen seleccionada."));
      };
      img.src = urlObj;
    });
  }

  function canvasABlobWebP(canvas, calidad) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/webp", calidad);
    });
  }

  async function comprimirImagenAWebP(file, opciones) {
    const maxAncho = (opciones && opciones.maxAncho) || 1200;
    const maxBytes = (opciones && opciones.maxBytes) || 150 * 1024;
    const img = await cargarImagenDesdeFile(file);

    const wOrig = img.naturalWidth || img.width;
    const hOrig = img.naturalHeight || img.height;
    if (!wOrig || !hOrig) {
      throw new Error("Dimensiones de imagen no válidas.");
    }

    const anchos = [Math.min(wOrig, maxAncho), Math.min(wOrig, 1024), Math.min(wOrig, 860)];
    const calidades = [0.82, 0.72, 0.62, 0.52];

    let mejorBlob = null;
    let mejorW = wOrig;
    let mejorH = hOrig;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    for (let i = 0; i < anchos.length; i += 1) {
      const tw = anchos[i];
      const th = Math.max(1, Math.round(hOrig * (tw / wOrig)));
      canvas.width = tw;
      canvas.height = th;
      ctx.fillStyle = "#FAF9F6";
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);

      for (let j = 0; j < calidades.length; j += 1) {
        const blob = await canvasABlobWebP(canvas, calidades[j]);
        if (!blob) continue;
        mejorBlob = blob;
        mejorW = tw;
        mejorH = th;
        if (blob.size <= maxBytes) {
          const arr = new Uint8Array(await blob.arrayBuffer());
          return {
            blob: blob,
            base64: codificarBase64Bytes(arr),
            dataUrl: URL.createObjectURL(blob),
            width: tw,
            height: th,
            sizeBytes: blob.size
          };
        }
      }
    }

    if (!mejorBlob) {
      throw new Error("El navegador no pudo convertir la imagen a formato WebP.");
    }
    const arrFinal = new Uint8Array(await mejorBlob.arrayBuffer());
    return {
      blob: mejorBlob,
      base64: codificarBase64Bytes(arrFinal),
      dataUrl: URL.createObjectURL(mejorBlob),
      width: mejorW,
      height: mejorH,
      sizeBytes: mejorBlob.size
    };
  }

  window.GitHubAdmin = {
    CLAVE_SESION: CLAVE_SESION,
    CONFIG_DEFECTO: CONFIG_DEFECTO,
    leerSesion: leerSesion,
    guardarSesion: guardarSesion,
    borrarSesion: borrarSesion,
    validarConexion: validarConexion,
    publicarCambios: publicarCambios,
    comprimirImagenAWebP: comprimirImagenAWebP
  };
})();
