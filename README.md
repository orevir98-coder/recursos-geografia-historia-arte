# Recursos de Geografía, Historia y Arte · CPR Región de Murcia

Portal web interactivo, estático y editable que reúne **8 áreas temáticas, 16 colecciones y 188 recursos** para el curso del Centro de Profesores y Recursos de la Región de Murcia.

**Acceso público (GitHub Pages):** https://orevir98-coder.github.io/recursos-geografia-historia-arte/

## Características principales

1. **Identidad visual diferenciada por áreas temáticas:** cabecera institucional en azul marino y dorado, con paleta cromática propia para cada disciplina (*Utilidades digitales*, *Creación y curación de contenido*, *Repositorios de recursos*, *Historia*, *Geografía*, *Historia del Arte*, *Mundo actual* e *Inteligencia artificial*).
2. **Navegación y filtrado rápido:** acceso directo por área, índice lateral colapsable en móvil, buscador por título/tema/dominio, filtro por tipo de recurso, filtro de archivos locales y conmutador de vista (**Tarjetas** / **Lista**).
3. **Documentos locales integrados:** los archivos descargados de Wakelet se sirven directamente desde `archivos/` (`licencias-de-uso.pdf`, `maldita-fakes.pdf` e `infografia-herramientas-digitales.png` con visor ampliado *lightbox*).
4. **Colección incorporada:** los 16 enlaces de *Repositorios de Historia del Arte* están integrados como colección nativa dentro de *Historia del Arte*.
5. **Impresión en DIN A4:** el botón **Imprimir DIN A4** genera un dossier limpio con todas las URL visibles.

## Cómo modificar los contenidos

1. **Desde la propia web (sin tocar código):**
   - Pulsa **Editar catálogo** en la cabecera.
   - Añade, edita, mueve de colección, reordena (`↑` / `↓`) o elimina recursos y colecciones.
   - Los cambios se guardan temporalmente en el navegador (`localStorage`).
   - Pulsa **Exportar datos.js** y sustituye el archivo `js/datos.js` en este repositorio (también puedes usar **Exportar JSON** e **Importar JSON**).
2. **Editando directamente el archivo de datos:**
   - Modifica `js/datos.js` (y mantén `datos/recursos.json` si usas copia JSON) y sube el cambio a la rama `main` de GitHub para que GitHub Pages se actualice automáticamente.

## Cómo cambiar colores o tipografías

Todas las variables visuales y los colores de las 8 áreas temáticas están agrupados al principio de `css/estilos.css` en `:root` y `[data-area="..."]`.

## Incidencia conocida heredada de Wakelet

El PDF *Licencias y derechos de autor.pdf* (en *Licencias de uso*) devuelve un error `HTTP 403 AccessDenied` desde el almacenamiento S3 de Wakelet (`201806-dcs-uploaded-doc`), por lo que no se pudo descargar. Permanece señalado en el filtro **Pendientes de Wakelet** para sustituirlo fácilmente por una copia local desde **Editar catálogo**.
