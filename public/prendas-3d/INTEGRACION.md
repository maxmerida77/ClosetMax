# ClosetMax · prendas de hombre

Aproximaciones originales sin logotipos. Las referencias son los básicos del catálogo, sin fotos ni fichas exactas del fabricante. Solo las playeras tienen talla confirmada. La estatura es de 170 cm. Los contornos son valores editables de `defaultBody` en centímetros (pecho 92, cintura 78, cadera 94).

## Archivos

Usa la base pública `/prendas-3d/`. Cada GLB contiene su geometría y sus materiales PBR, con texturas incrustadas. Los PNG se renderizaron en Blender Cycles importando esos mismos GLB.

| ID | Slot y corte | Referencia | Modelo | Catálogo | Triángulos |
|---|---|---|---|---|---:|
| s0 | top · slim | H&M negra S | [s0.glb](s0.glb) | [Frente](renders/s0.png) · [Espalda](renders/s0-reverso.png) | 47 220 |
| s1 | top · slim | Zara blanca S | [s1.glb](s1.glb) | [Frente](renders/s1.png) · [Espalda](renders/s1-reverso.png) | 47 220 |
| s2 | pants · tech | Zara técnico negro, sin cargo | [s2.glb](s2.glb) | [Frente](renders/s2.png) · [Espalda](renders/s2-reverso.png) | 48 418 |
| s3 | pants · slim | Zara índigo oscuro | [s3.glb](s3.glb) | [Frente](renders/s3.png) · [Espalda](renders/s3-reverso.png) | 63 418 |
| s4 | pants · slim | Zara mezclilla negra | [s4.glb](s4.glb) | [Frente](renders/s4.png) · [Espalda](renders/s4-reverso.png) | 63 418 |

[Vista conjunta](renders/coleccion.png) · [Combinaciones a escala](renders/conjuntos.png) · [Módulo opcional](ajuste.mjs)

## Escala y posición

- GLB en metros, +Y arriba, +Z al frente, X transversal. Origen común en el suelo entre los pies. Mantener la posición original al combinar prendas.
- En el grupo local `top` o `pants` de `buildAvatar`, el factor es `180 / 1.7`. El padre aplica `body.height / 180`. En una escena independiente en centímetros a 170 cm, el factor es 100.
- El módulo aplica la escala y adapta los contornos. Usar una instancia propia por maniquí y sustituir la malla del mismo slot para evitar superposiciones. El módulo no modifica el avatar.

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const url = '/prendas-3d/ajuste.mjs'
const { cargarPrenda, ajustar } = await import(/* @vite-ignore */ url)
const prenda = await cargarPrenda(new GLTFLoader(), 's0', body, 'avatar')
grupoTop.add(prenda)
// Al editar las medidas, actualizar también la escala del padre como en buildAvatar.
ajustar(prenda, 's0', bodyActualizado, 'avatar')
```

`ajustar` admite `'avatar'`, `'cm'` y `'m'`. Las medidas siguen el tipo `Body` del proyecto. Los pliegues son estáticos. El ajuste interpola la forma y no simula la tensión del tejido, las colisiones o el tallaje comercial. Revisar las mangas si se añade una chamarra y la holgura con contornos extremos.

## Comprobación

Desde la raíz del proyecto, `node public/prendas-3d/taller/verificar.mjs` prueba la lectura con Three.js, las texturas PNG, índices, normales, escala y cambio reversible de medidas. Los scripts de `taller/` son las fuentes del modelado y del render. El probador solo necesita los GLB y, opcionalmente, el módulo de ajuste.

