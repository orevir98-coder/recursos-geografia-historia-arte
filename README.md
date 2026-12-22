# Recursos de Geografía, Historia e Historia del Arte

Portal docente de estética editorial publicado en GitHub Pages para el curso del Centro de Profesores y Recursos de la Región de Murcia.

**Dirección pública:** https://orevir98-coder.github.io/recursos-geografia-historia-arte/

## Estructura del proyecto

- `index.html`, `css/estilos.css`: interfaz editorial en paleta papel cálido (`#FAF9F6`), blanco puro (`#FFFFFF`), líneas divisorias finas (`#E5E2DA`), texto antracita (`#1A1A1A`) y acento azul marino académico (`#1B365D`), con tipografías *Newsreader* e *Inter*.
- `data/recursos.json`: catálogo completo desacoplado del código (**16 categorías** y **188 recursos**).
- `assets/img/`: **48 fotografías reales, obras de arte y mapas históricos** descargados de Wikimedia Commons con licencias abiertas verificadas y optimizados localmente en formato `.webp` (ancho máximo de 1200 px, entre 31 KB y 150 KB por archivo).
- `archivos/`: documentos locales migrados desde Wakelet (`licencias-de-uso.pdf`, `maldita-fakes.pdf` e `infografia-herramientas-digitales.png`).
- `js/app.js` y `js/github-api.js`: buscador en tiempo real, filtros combinables por disciplina, categoría y tipo, y sistema de edición directa desde el navegador mediante la API REST de GitHub (Contents API) con redimensionado y compresión WebP en el cliente.
- `.pages.yml`: configuración alternativa compatible con [Pages CMS](https://pagescms.org/).
- `scripts/migrar_y_descargar_imagenes.py`: script empleado para la migración íntegra de datos y la descarga y optimización verificada de imágenes.

## Cómo administrar el catálogo desde el navegador

1. Pulsa **Administrar catálogo** en el pie de página.
2. Introduce un *GitHub Fine-Grained Personal Access Token* con permiso de lectura y escritura sobre *Contents* únicamente para el repositorio `orevir98-coder/recursos-geografia-historia-arte`. El token se almacena solo en `localStorage` del navegador.
3. Usa la barra superior fija para añadir recursos (con subida de imagen optimizada a WebP mediante HTML5 Canvas), gestionar categorías, reordenar o eliminar tarjetas, exportar una copia JSON y pulsar **Publicar cambios en GitHub**.
4. Cada publicación consulta siempre el `sha` actualizado de los archivos antes del commit para evitar conflictos.
5. Pulsa **Cerrar sesión de edición** para borrar el token del navegador cuando termines.

## Alternativa con Pages CMS

Puedes conectar este mismo repositorio en `pagescms.org`, que leerá automáticamente el archivo `.pages.yml` de la raíz para editar `./data/recursos.json` y subir imágenes a `./assets/img/`.

## Rama de respaldo

La versión anterior del portal se conserva intacta en la rama `respaldo-original`.

## Incidencia heredada de Wakelet

El recurso *Licencias y derechos de autor.pdf* (en *Licencias de uso*) devuelve `HTTP 403 AccessDenied` en el almacenamiento S3 original de Wakelet, por lo que no se pudo descargar. Permanece señalado con aviso en su tarjeta para que puedas sustituirlo por tu copia local desde **Administrar catálogo**.
