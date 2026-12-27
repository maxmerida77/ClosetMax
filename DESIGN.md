---
name: "ClosetMax"
description: "Probador 3D para vestir, comparar y guardar combinaciones de tu clóset."
colors:
  accent: "#dafa75"
  accent-hover: "#e5ff92"
  accent-ink: "#131808"
  bg: "#17191d"
  text: "#f7f8fa"
  muted: "#b5b9c2"
  surface: "#21242a"
  line: "#41454e"
  ink: "#11151c"
  studio-light: "#e2e2e3"
  studio-mid: "#d5d6d9"
  studio-edge: "#bfc1c7"
  picture: "#d1d0d2"
  photo: "#ededee"
  dialog: "#1a1d22"
  search: "#202328"
  nav-idle: "#e1e3e8"
  studio-focus: "#25345b"
  danger: "#ffacac"
  error: "#ffb4aa"
  warning: "#ffe7b5"
typography:
  display:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.18
    letterSpacing: "-.038em"
  headline:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1.55rem"
    fontWeight: 800
    lineHeight: 1.18
    letterSpacing: "-.038em"
  title:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1.18rem"
    fontWeight: 800
    lineHeight: 1.18
    letterSpacing: "-.038em"
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 550
  label:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".92rem"
    fontWeight: 720
  action:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".99rem"
    fontWeight: 800
    lineHeight: 1.25
  secondary:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".99rem"
    fontWeight: 720
    lineHeight: 1.25
  helper:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".915rem"
    fontWeight: 510
    lineHeight: 1.52
  item:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 720
    lineHeight: "26px"
    letterSpacing: "-.017em"
rounded:
  compact: "8px"
  field: "9px"
  button: "10px"
  layer: "11px"
  radius: "12px"
  dialog: "18px"
  circle: "50%"
spacing:
  xs: "5px"
  sm: "8px"
  group: "10px"
  pair: "12px"
  md: "16px"
  compact: "18px"
  lg: "20px"
  dialog: "24px"
  pad: "clamp(20px, 2.1vw, 36px)"
  gap: "clamp(12px, 1.06vw, 22px)"
components:
  button-primary:
    typography: "{typography.action}"
    rounded: "{rounded.button}"
    padding: "9px 16px"
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-outline:
    typography: "{typography.secondary}"
    rounded: "{rounded.button}"
    padding: "9px 16px"
    textColor: "{colors.text}"
  button-danger:
    typography: "{typography.secondary}"
    rounded: "{rounded.button}"
    padding: "9px 16px"
    textColor: "{colors.danger}"
  button-link:
    textColor: "{colors.accent}"
  button-icon:
    width: "42px"
    height: "42px"
    rounded: "{rounded.button}"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    padding: "10px 11px"
    rounded: "{rounded.field}"
  input-search:
    backgroundColor: "{colors.search}"
    textColor: "{colors.text}"
    padding: "10px 15px 10px 48px"
    rounded: "{rounded.field}"
  nav-section:
    textColor: "{colors.nav-idle}"
    padding: "0 5px"
  nav-section-selected:
    textColor: "{colors.text}"
  category-tab:
    textColor: "{colors.nav-idle}"
    padding: "0 .58em 10px"
  garment-card:
    rounded: "{rounded.radius}"
    textColor: "{colors.text}"
    typography: "{typography.item}"
  garment-image:
    rounded: "{rounded.radius}"
    backgroundColor: "{colors.picture}"
  garment-selected:
    rounded: "{rounded.circle}"
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ink}"
    size: "27px"
  runway:
    rounded: "{rounded.radius}"
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
  dialog:
    backgroundColor: "{colors.dialog}"
    textColor: "{colors.text}"
    rounded: "{rounded.dialog}"
  toast:
    rounded: "{rounded.button}"
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ink}"
    padding: "13px 20px"
  toast-warning:
    backgroundColor: "{colors.warning}"
---

# Sistema de diseño de ClosetMax

## Overview

**Creative North Star: "Sastrería de tiza"**

El estudio gris plata deja ver el contorno de una playera blanca y los pliegues de una chamarra negra bajo la misma luz. El catálogo en grafito enmarca las prendas. La línea lima que subraya una categoría se repite en la marca de selección de cada prenda puesta.

El maniquí permanece a la vista mientras se recorre el clóset. Para comparar outfits, la pasarela lleva cada conjunto al centro y conserva los controles al pie. En una pantalla angosta, el estudio queda encima de la ropa y la búsqueda se abre al tocar la lupa.

**Key Characteristics:**

- Maniquí de cuerpo entero sobre un fondo claro y continuo.
- Prendas aisladas con el nombre debajo de la imagen.
- Selección visible en el catálogo, en las miniaturas y sobre el cuerpo.
- Controles agrupados por función al borde del estudio.

## Colors

### Acento principal

El lima une el gancho de la marca, el botón Guardar, las selecciones, los enlaces, las medidas activas y las confirmaciones. El botón principal se aclara al pasar el puntero. Su texto lleva una tinta verdosa oscura.

**Regla de selección visible.** Acompaña el color con una marca de verificación en la prenda o una línea bajo la pestaña activa.

### Neutros

El grafito sostiene la navegación y el catálogo. La tiza da contraste a los títulos y la ceniza distingue la ayuda. Los campos usan pizarra y un borde fino. En el estudio, la luz se concentra cerca del centro del degradado radial (50% y 48%). Las miniaturas de básicos usan gris uniforme y las fotos propias, un fondo más claro.

### Estados

El foco de teclado lleva un contorno de 3 px con 2 px de separación. Es lima sobre grafito y azul oscuro sobre plata. En los controles inferiores el contorno queda dentro del botón. El rosa identifica la eliminación, el coral los errores y el ámbar el aviso de que falló el guardado local.

## Typography

Manrope variable cubre la interfaz. Los títulos usan trazos gruesos, interlínea corta y espaciado cerrado. La jerarquía distingue el título del panel, los diálogos y los estados vacíos. La ayuda respira más que las etiquetas. Las medidas usan cifras tabulares para que la unidad se mantenga estable mientras se ajusta el valor.

**Regla de nombre junto a la prenda.** Deja el nombre sobre el fondo grafito y reserva espacio para el botón de edición.

## Layout

La aplicación ocupa la altura visible (100dvh). El catálogo tiene desplazamiento propio bajo la búsqueda y los filtros. La cabecera, el estudio y el catálogo comparten el margen lateral. La separación entre filas depende de la altura disponible.

| Ancho de pantalla | Estudio y catálogo | Columnas de prendas |
| --- | --- | --- |
| Desde 901 px | 52.35% y 47.65%, lado a lado | 3 |
| De 721 a 900 px | 55% y 45%, lado a lado | 2 |
| De 381 a 720 px | Estudio arriba y catálogo abajo | 3 |
| Hasta 380 px | Estudio arriba y catálogo abajo | 2 |

En móvil la cabecera ocupa dos filas (88 px). El estudio toma el 51% de la altura restante o el 49% en pantallas de hasta 740 px de alto. En horizontal con hasta 520 px de alto vuelven las dos zonas laterales (56% y 44%) y dos columnas de prendas. La vista amplia oculta el catálogo.

## Elevation & Depth

**Regla de sombra de contacto.** Apoya los pies en una sombra suave y deja planas las fichas del catálogo.

Las miniaturas extraíbles, el zoom, la pasarela y el botón de mezcla flotan sobre el estudio. Los diálogos proyectan la sombra más amplia. Desde 1000 px de ancho, el panel de medidas se desplaza a la derecha y su velo se aclara para ver el efecto de los ajustes en el cuerpo.

## Shapes

Los campos, botones, miniaturas y diálogos tienen esquinas redondeadas de menor a mayor radio. Las prendas puestas forman una tira de cuadrados con borde claro. La verificación y las muestras de color son circulares. Una línea inferior marca la sección o categoría activa (4 px en escritorio y 3 px en móvil).

## Components

- **Acciones.** Guardar usa un fondo sólido. Mis medidas y Agregar prenda llevan contorno. Eliminar pide confirmación. Un botón deshabilitado conserva su tamaño y reduce su opacidad al 43%.
- **Navegación y filtros.** Probador y Mis outfits comparten el subrayado con las categorías. En móvil la navegación pasa a la segunda fila y las categorías se pueden desplazar en horizontal.
- **Búsqueda.** La lupa queda dentro del campo a la izquierda. En móvil el campo se expande al recibir el foco y permanece abierto si contiene texto.
- **Ficha de prenda.** Al pulsar, la prenda se pone o se quita. Una marca arriba a la derecha indica que está puesta. Los tres puntos abren el editor. El nombre ocupa una línea en escritorio y hasta dos en móvil.
- **Estudio.** Arrastrar de lado gira el cuerpo. El gesto vertical cambia el outfit o desplaza la vista si hay zoom. La tira lateral permite quitar cada capa por separado.
- **Pasarela.** Las flechas cambian el conjunto y el botón central alterna entre reproducir y pausar. En vista amplia, con al menos tres combinaciones, un ancho mínimo de 901 px y una relación de aspecto de al menos 6/5, aparecen dos maniquíes laterales más pequeños. La reproducción avanza cada 5.9 s con la página visible. Con movimiento reducido se conserva el cambio de conjunto y se omiten las transiciones y el giro automático.
- **Guardado.** La vista previa reúne el maniquí y las prendas con muestras de color. Mis outfits presenta cada conjunto en una fila con imagen, nombre, prendas y acceso para probarlo. Si falla el guardado local, el aviso abre Mis datos para descargar un respaldo.

## Do's and Don'ts

### Aplicar

- Conserva la proporción de las fotos al colocarlas en una miniatura.
- Mantén los controles de zoom y pasarela al alcance durante la comparación.
- Identifica las medidas de ejemplo y presenta el ajuste como una aproximación.

### Evitar

- No apliques un tinte lima a la foto de una prenda seleccionada.
- No ocultes la acción de editar dentro de la acción de vestir.
- No presentes el guardado en este navegador como sincronización entre dispositivos.
