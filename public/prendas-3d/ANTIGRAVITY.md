# ClosetMax · Encargo para Antigravity

Prepara los recursos visuales del probador de hombre a partir de las **15 piezas confirmadas** de la primera tabla. Usa las fichas enlazadas como referencia de forma, materiales y color. Antes de generar una prenda, verifica su número de artículo. Si Zara abre otro color, selecciona el que figura en la tabla. Para detalles sin confirmar, conserva el dato pendiente y pide una referencia cuando afecte a la fidelidad.

## Inventario confirmado

Hay 7 playeras, 2 pantalones, 2 sudaderas, 1 chamarra y 3 pares de tenis. Cada par cuenta como una pieza. La raya en la columna de talla significa que faltan datos. Los códigos de la primera columna identifican esta selección y son independientes de los ejemplos de la aplicación.

| ID | Grupo | Marca y modelo | Talla | Artículo y fotos | Detalles |
|---|---|---|---|---|---|
| A1 | top | H&M · Playera slim negra | S | [1380354001](https://www2.hm.com/es_mx/productpage.1380354001.html) | Algodón con 5 % de elastano. Cuello redondo y manga corta. |
| A2 | top | H&M · Playera slim negra | S | [1207724001](https://www2.hm.com/es_mx/productpage.1207724001.html) | Algodón 100 %. Hombro ligeramente caído, cuello redondo y manga corta. |
| B | top | Zara · Playera blanca slim básica /01 | S | [5584/401/250](https://www.zara.com/mx/es/playera-slim-fit-basica--01-p05584401.html) | Punto ligero de algodón con 5 % de elastano. Manga corta. |
| K1 | top | H&M · Playera Relaxed Fit blanca | — | [1309319011](https://www2.hm.com/es_mx/productpage.1309319011.html) | Algodón 100 % de peso medio. Hombros caídos. |
| K2 | top | H&M · Playera Relaxed Fit azul | — | [1309319003](https://www2.hm.com/es_mx/productpage.1309319003.html) | Mismo corte que K1. Color de catálogo azul. |
| K3 | top | H&M · Playera Relaxed Fit gris oscuro | — | [1309319012](https://www2.hm.com/es_mx/productpage.1309319012.html) | Mismo corte que K1. Color sólido. |
| K4 | top | H&M · Playera Regular Fit gris jaspeado | — | [0685816053](https://www2.hm.com/es_mx/productpage.0685816053.html) | Punto ligero, 95 % algodón y 5 % viscosa. Corte estándar y jaspeado visible. |
| C1 | pants | Zara · Pantalón Técnico Confort negro | — | [4391/440/800](https://www.zara.com/mx/es/pantalon-tecnico-confort-p04391440.html?v1=548066493) | Corte regular según Zara. Ligero, cintura elástica y cierre con botón. Sin bolsas cargo. |
| D2 | pants | Zara · Jeans slim azul lavado | — | [0774/333/400](https://www.zara.com/mx/es/jeans-slim-fit-basico-p00774333.html) | Mezclilla elástica, tiro medio, cinco bolsillos y desgaste en muslos. |
| H1 | outer | H&M · Sudadera negra de cuello redondo | — | [1308076013](https://www2.hm.com/es_mx/productpage.1308076013.html) | Hombros caídos, cuello y puños acanalados. Sin capucha. |
| H4 | outer | H&M · Sudadera negra con capucha | — | [0970819001](https://www2.hm.com/es_mx/productpage.0970819001.html) | Corte relajado, capucha forrada con cordón, bolsa frontal tipo canguro. |
| L1 | outer | Zara · Chamarra combinada acolchada negra | — | [6096/800/800](https://www.zara.com/mx/es/chamarra-combinada-acolchada-p06096800.html?v1=605305811&v2=2600615) | Cuello alto, cierre frontal, torso acolchado de poliéster y mangas de 63 % algodón y 37 % poliéster. |
| M1 | shoes | adidas · Samba blancos | — | Por confirmar | Versión, franjas y suela por confirmar. |
| M2 | shoes | VEJA · Tenis blancos | — | Por confirmar | Modelo, color de la V y suela por confirmar. |
| M3 | shoes | adidas · Gazelle negros | — | Por confirmar | Franjas blancas confirmadas. Versión y suela por confirmar. |

## Decisiones de modelado

- Conserva por separado las dos playeras negras A1 y A2. Difieren en la tela y el hombro. B y K1 también son diferentes aunque ambas sean blancas.
- K1, K2 y K3 comparten patrón de manga corta, cuello redondo, hombros caídos y bastilla recta. Reutiliza la geometría entre colores si el tallaje lo permite. K4 tiene corte regular, tejido más ligero y textura jaspeada. El corte relajado no coincide con el corte extragrande del catálogo de muestra.
- Para el pantalón C1 conserva la caída del Técnico Confort. D2 corresponde al lavado azul de la referencia 400. La muestra índigo oscuro y los jeans negros del proyecto no representan las dos prendas de pantalón confirmadas.
- En L1 diferencia el volumen del torso acolchado y las mangas flexibles. L2 es el mismo diseño en marino y solo figura entre los intereses.
- Para el calzado conserva tres identidades distintas. Antes de cerrar la apariencia de M1, M2 y M3, confirma las variantes con la etiqueta o una foto. Evita inventar logotipos o colores secundarios.

## Entrega técnica

1. Revisa en modo lectura `src/closet.ts`, `src/three/avatar.ts` y `src/three/tailor.ts`. La estatura confirmada es de 170 cm. Pecho, cintura y cadera son ajustables. Los valores de prueba del proyecto carecen de confirmación personal.
2. Mantén el origen al nivel del suelo entre los pies, +Y hacia arriba y +Z al frente. El avatar usa una base de 180 unidades y el grupo raíz se escala con `body.height / 180`. Para GLB en metros a 1.70 m, el factor dentro de ese grupo es `180 / 1.70`.
3. Entrega modelos ligeros reutilizables compatibles con Three.js, materiales PBR y vistas PNG de frente y espalda hechas con las mallas. Comprueba la carga con GLTFLoader, las proporciones y las uniones de cuello, mangas, cintura y calzado desde varios ángulos.
4. Guarda los nuevos recursos en una subcarpeta propia de `public/prendas-3d/`. Conserva los archivos existentes. Las muestras `s0` a `s4` son aproximaciones anteriores a esta selección. Evita cambios en el avatar, la interfaz, las dependencias y la configuración compartida.
5. Documenta la relación entre los identificadores de la tabla y los archivos resultantes. Señala cualquier variante pendiente y las aproximaciones utilizadas.

## Referencias fuera del inventario

Estas secciones documentan preferencias. Quedan fuera de la producción inicial y de los conjuntos de ropa disponible.

### Por confirmar

- G7 · H&M · [Rompevientos negro de nylon, 1320535001](https://www2.hm.com/es_mx/productpage.1320535001.html).
- H3 · Zara · [Sudadera negra con capucha, 0761/350/800](https://www.zara.com/mx/es/sudadera-hoodie-relaxed-fit-basica-p00761350.html).

### Lista de interés

| ID | Marca | Modelo | Referencia |
|---|---|---|---|
| L2 | Zara | Chamarra combinada acolchada azul marino | [6096/800/401](https://www.zara.com/mx/es/chamarra-combinada-acolchada-p06096800.html?v1=605305808&v2=2600615) |
| C2 | Zara | Pantalón Slim Fit Confort negro | [6861/331/800](https://www.zara.com/mx/es/pantalon-slim-fit-confort-p06861331.html?v1=607258279) |
| E1 | Zara | Jeans slim negros | [0774/333/800](https://www.zara.com/mx/es/jeans-slim-fit-basico-p00774333.html?v1=605259716) |
| F1 | Zara | Bomber técnica negra | [4302/360/800](https://www.zara.com/mx/es/chamarra-bomber-tecnica-p04302360.html?v1=545456342) |
| F2 | H&M | Bomber ligera negra | [1318394001](https://www2.hm.com/es_mx/productpage.1318394001.html) |
| F5 | H&M | Chamarra acolchada negra | [1295999001](https://www2.hm.com/es_mx/productpage.1295999001.html) |
| G1 | H&M | Chamarra corta de sarga negra | [1372056001](https://www2.hm.com/es_mx/productpage.1372056001.html) |
| G2 | Zara | Chamarra de antelina negra | [8281/600/800](https://www.zara.com/mx/es/chamarra-relax-fit-antelina-p08281600.html?v1=545470265&v2=2600615) |
| H2 | H&M | Sudadera negra con medio cierre | [1353878009](https://www2.hm.com/es_mx/productpage.1353878009.html) |
| H5 | H&M | Sudadera negra con cierre completo | [0852614001](https://www2.hm.com/es_mx/productpage.0852614001.html) |
| H6 | Zara | Sudadera negra de corte cuadrado | [3443/333/800](https://www.zara.com/mx/es/hoodie-boxy-fit-zipper-basica-p03443333.html) |
| I1 | H&M | Suéter negro de punto fino | [1286500001](https://www2.hm.com/es_mx/productpage.1286500001.html) |
| I3 | H&M | Suéter negro de cuello alto | [1286503001](https://www2.hm.com/es_mx/productpage.1286503001.html) |
| I4 | H&M | Suéter negro con medio cierre | [1304711001](https://www2.hm.com/es_mx/productpage.1304711001.html) |
| I5 | Zara | Suéter azul marino oscuro | [5755/360/422](https://www.zara.com/mx/es/sueter-cuello-zipper-soft-p05755360.html) |

Las referencias descartadas en la selección anterior son G3, G4, G5, G6, G8, H7, I2 e I6. Las opciones sin revisar quedan fuera.

Este documento sirve para el trabajo local. Exclúyelo de cualquier publicación del sitio porque contiene el inventario personal.
