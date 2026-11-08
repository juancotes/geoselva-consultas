# GeoSelva · Consultas rápidas — prototipo v0.9

Aplicación web estática para consultar figuras territoriales de Colombia y componer mapas georreferenciados. Conserva MapBiomas Colombia (Colección 3, 2024) como fondo atenuado por defecto. No necesita cuenta, servidor de aplicación ni dependencias JavaScript instaladas.

**El uso experimental no sustituye la consulta oficial de límites, derechos o vigencia jurídica.** No se ha validado la lectura de GeoPDF en Avenza.

## Cómo abrir

1. Extrae **todo** el contenido del ZIP, conservando las carpetas `data/` y `data/context/`.
2. Abre PowerShell en la carpeta donde está `index.html` y ejecuta `python -m http.server 8000`.
3. En el navegador, visita `http://localhost:8000`. Para GitHub Pages, copia los mismos archivos a la raíz del repositorio.
4. Busca un lugar, revisa las figuras que se activan automáticamente y abre la vista de mapa. Usa GeoTIFF como exportación preferida.

No abras `index.html` mediante doble clic; se necesitan peticiones HTTP a los archivos locales (`fetch`). No hace falta conexión para cargar los archivos territoriales, los puntos poblados o las referencias cartográficas **incluidas**; sí puede necesitarse para los polígonos administrativos y para la búsqueda alternativa OSM.

## Cambios de v0.9

### Segunda etapa: menos controles

Se eliminó el esquema decorativo de «figuras seleccionadas». El panel de capas ocupa el espacio de trabajo. Por defecto se encienden **todas las capas temáticas con presencia detectada**, incluidas las extractivas; la persona usuaria puede apagar capas o categorías. El cruce usa intersección geométrica con el límite territorial cuando está disponible y con el encuadre en caso contrario. La presencia no equivale a derechos vigentes en todos los casos; revisar las fuentes antes de tomar decisiones.

### Lugares: límites versus puntos

- **Municipio o departamento:** cuando se dispone de su geometría, aparece su contorno **negro continuo** por encima de las figuras. El límite se preserva al modificar el encuadre sin cambiar de lugar. Los polígonos administrativos simplificados siguen consultándose del repositorio público `ytolosa/mapas-colombia`; **si ese recurso externo no carga**, se utiliza el recuadro aproximado y se advierte expresamente que el límite no está disponible. El ZIP **no incluye** esos polígonos administrativos; no fingir que el rectángulo de extensión equivale a un límite legal.
- **Centro poblado o cabecera:** se consulta como **punto de referencia** de la capa local y se encuadra a una escala cercana; se marca con un punto y su nombre. **No** se inventa un polígono de centro poblado.
- El recuadro pequeño de **Colombia** se integra ahora en el propio mapa, también en la exportación. Incluye punto de localización; una barra de escala aproximada acompaña la composición.

### Topónimos locales

Se reemplazó la consulta de topónimos al servicio DANE por `data/places.json`, construido a partir de la base de puntos preexistente aportada por el usuario (`base_unificada_centros_poblados_colombia_aislamiento_v2.json`). Tiene **7.549** puntos válidos: **1.103 cabeceras** y **6.446 centros poblados**. La posición representa la coordenada del punto y no necesariamente el límite o la extensión urbana.

Se priorizan cabeceras y luego centros poblados. Los rótulos tienen límites por zoom, márgenes libres, control de superposición, halo blanco y estilos distintos. Los rótulos temáticos usan el color oscuro del borde de su figura.

### Red vial y drenajes IGAC

Se prepararon archivos geográficos simplificados por cuadrículas de 1° a partir de los tres SHP adjuntados. El navegador solicita las cuadrículas necesarias **según la zona y el zoom**, sin cargar la red del país completa. Se clasificó `TIPO_VIA` siguiendo los tipos de vía de la cartografía básica IGAC: tipos 1–3 primero; tipos 4–5 al acercarse; tipos 6–8 únicamente a escala local. Referencia: https://apps.ant.gov.co/BARRIDO_PREDIAL/3-3-2-red-vial-igac/ y https://www.igac.gov.co/el-igac/areas-estrategicas/direccion-de-gestion-de-informacion-geografica/especificaciones-tecnicas-para-la-generacion-de-cartografia-basica

| Elemento | Zoom mínimo aproximado | Tratamiento |
|---|---:|---|
| Ríos principales (polígonos) | 7,0 | Azul discreto, sobre figuras |
| Cabeceras municipales | 7,45 | Punto y rótulo priorizado |
| Vías IGAC tipos 1–3 | 7,6 | Línea tierra, destacada sin saturar |
| Vías tipos 4–5 | 9,6 | Línea más fina |
| Drenajes sencillos con nombre | 10,1 | Azul tenue |
| Otros centros poblados | 10,65 | Puntos y etiquetas limitadas por densidad |
| Vías tipos 6–8 | 11,7 | Línea muy fina |
| Drenajes sencillos sin nombre | 12,25 | Azul muy tenue |

No se infieren jerarquías administrativas de las vías: los grupos por tipo sirven para controlar su presentación a diferentes escalas. Los ríos principales se dibujan como **polígonos** porque ese es el tipo de geometría del SHP suministrado; los drenajes secundarios son **líneas**. Hay simplificación y redondeo de coordenadas para el navegador: estos archivos no reemplazan cartografía vial, hidrográfica ni predial de detalle.

### Simbología y dispositivos móviles

- **Ley 2.ª:** verdes oliva con trama oblicua discreta y borde verde oscuro.
- **RUNAP:** verdes esmeralda y turquesa, sin la misma trama de Ley 2.ª. Las subcategorías mantienen una familia de colores y varían la luminosidad.
- **Resguardos:** violeta; **consejos comunitarios:** malva; **reservas campesinas:** ocre; **petróleo:** naranja tierra con borde discontinuo; **minería:** azules.
- Leyenda con tarjetas claras, etiquetas de mayor tamaño y contorno administrativo. Solo incluye las capas realmente representadas en la vista. En la vista previa angosta se priorizan cuatro entradas y se indica cuántas faltan; la exportación intenta incluir más cuando hay espacio.
- En pantalla móvil los nombres de las etapas siguen visibles, los controles se dimensionaron para tocar con los dedos y el mapa se coloca por delante de las opciones extensas. **El ensayo móvil fue una emulación de 390 × 844 px, no una prueba en teléfono físico.**

## Pruebas efectuadas en v0.9

Se probaron las interacciones en Chromium con archivos de muestra y **geometrías administrativas externas simuladas**: búsqueda y selección de Putumayo, detección de siete categorías temáticas, habilitación automática, ida/vuelta a las etapas, cambio a Guaviare con actualización del título, y apertura posterior en mapa, tanto a 1365 × 850 px como a 390 × 844 px, sin errores de JavaScript reportados.

También se comprobó la selección por nombre de un **centro poblado** (sin polígono), de un **municipio** (con contorno de geometría simulada) y la exportación GeoTIFF. El TIFF producido en la prueba se abrió con Rasterio: **3 bandas, EPSG:3857**. Estas pruebas funcionales no demuestran la disponibilidad en vivo del repositorio remoto de municipios y departamentos; la prueba no valida Avenza ni precisión cartográfica de campo.

## Limitaciones y fuentes

- MapBiomas Colombia, Colección 3 (2024), licencia CC BY-SA; conservar la atribución, el archivo de teselas y las condiciones de uso: https://colombia.mapbiomas.org/terminos-de-uso/. La versión atenuada se obtiene en el navegador sin cambiar la tesela original. Disponible opción a colores originales o sin fondo.
- Polígonos temáticos: archivos proporcionados para el prototipo con fuentes ANT, RUNAP, ANH, ANM y MinAmbiente; verificar fechas y vigencia por separado. Algunos registros están generalizados.
- Ríos y vías: archivos IGAC proporcionados por el usuario, preparados para presentación multiescala con geometrías simplificadas. El zoom no aumenta la precisión de la capa original (cartografía base 1:100.000).
- Puntos de cabeceras y centros poblados: base local previa, con nombres y coordenadas; los nombres pueden estar desactualizados y su ubicación no equivale a delimitación urbana.
- Límites municipales y departamentales: se descargan polígonos simplificados de `https://github.com/ytolosa/mapas-colombia`, no incluidos en este ZIP; sin conexión disponible puede quedar solamente un encuadre aproximado. La consulta OSM (Nominatim) solo se ejecuta al pulsar «Buscar en línea».
- GeoTIFF: imagen georreferenciada EPSG:3857. PDF geoespacial: **experimental**; contiene metadatos geoespaciales, pero no se ha demostrado compatibilidad con Avenza. Ambos contienen composición aplanada, no capas SIG interactivas.

## Estructura

- `index.html`, `styles.css`, `app.js`, `search-core.js`: aplicación.
- `data/*.geojson`: figuras temáticas. `data/places.json`: cabeceras y centros poblados (puntos). `data/territory_index.json`, `data/departments.json`, `data/colombia_outline.json`: índices locales.
- `data/context/manifest.json`: cuadrículas disponibles. `data/context/roads_*`, `streams_*`, `rivers_main.json`: referencias viales e hidrográficas simplificadas.
- `data/mb/`: metateselas MapBiomas.
- `tools/preparar_contexto.py`: script de preparación; para reproducirlo, extrae los SHP de los tres ZIP en `fuentes/roads/`, `fuentes/streams/` y `fuentes/mainrivers/`, o define `GEOSELVA_GIS_EXTRACT` con la ruta que contenga esas carpetas, y ejecuta `python tools/preparar_contexto.py roads streams mainrivers` con `pyshp`, `shapely` y `pyproj` instalados. El contenido generado ya está listo para uso: **no hace falta ejecutar este paso para abrir GeoSelva**.
