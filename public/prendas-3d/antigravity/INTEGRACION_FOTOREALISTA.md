# ClosetMax · Guía de Integración Local (Sin API) — `antigravity/`

> **Propósito**: Documentar el contrato de archivos locales dentro de `public/prendas-3d/antigravity/` para que el probador web de ClosetMax cargue directamente las fotografías reales de catálogo, miniaturas transparentes PNG, outfits pre-generados en 170 cm y mallas 3D `.glb` **100 % en local, sin ninguna API externa**.

---

## 1. Filosofía de Integración (Confirmada por el Usuario)

- **Cero llamadas a APIs externas**: todo vive como recurso estático bajo `/prendas-3d/antigravity/`.
- **Perfil base del usuario**: Hombre, **170 cm**, medidas editables en `defaultBody`.
  - Tallas confirmadas: **Slim Fit (`A1`, `A2`, `B`) = S**, **Relaxed Fit (`K1`, `K2`, `K3`) = XS**, **Regular / Sudaderas / Chamarras (`K4`, `H1`, `H4`, `L1`) = S**.
  - Pantalones (`C1`, `D2`): caída limpia con quiebre ligero sobre el tenis, sin doblez.
- **Inventario confirmado total**: **17 piezas** (las 15 originales de `ANTIGRAVITY.md` + `G7` y `H3` confirmadas por el usuario). La lista de deseos se mantiene estrictamente separada.

---

## 2. Fuente Única de Verdad: `manifest.json`

Ruta pública: `/prendas-3d/antigravity/manifest.json`

Cada prenda completada en `confirmedInventory[]` expone:

```json
{
  "id": "A1",
  "status": "completed_phase1_photo",
  "brand": "H&M",
  "name": "Playera Slim Fit negra",
  "reference": "1380354001",
  "category": "top",
  "cut": "slim",
  "size": "S",
  "sizeConfirmed": true,
  "paths": {
    "renders": {
      "front": "renders/A1_front.png",
      "back": "renders/A1_back.png"
    },
    "thumbnail": "thumbnails/A1_thumb.png",
    "model": "models/A1.glb"
  }
}
```

Todas las rutas dentro de `paths` y `outfitPreviews` son relativas a `/prendas-3d/antigravity/`.

---

## 3. Cómo Conectar Cada Vista en la App (sin API)

### A. Tarjetas del Catálogo (`Mi clóset`)
- Usar `/prendas-3d/antigravity/${item.paths.thumbnail}` (`768×1024 px`, PNG RGBA verdadero con fondo transparente, sin halos ni sombras residuales).
- Se integra directamente en `Thumbnail` (`p.photo`) sobre el fondo neutro de tarjeta de ClosetMax.

### B. Ficha / Inspección Individual de Prenda (Frente y Espalda)
- Alternar entre:
  - Frente: `/prendas-3d/antigravity/${item.paths.renders.front}` (`864×1152`, estudio maniquí invisible)
  - Espalda: `/prendas-3d/antigravity/${item.paths.renders.back}` (`864×1152`, misma escala y luz)

### C. Escenario Principal ("Vestir" Outfits en Local)
Se recomienda un conmutador ligero en el escenario (`Vista Foto` / `Vista 3D`) que opere 100 % con archivos locales:

1. **Coincidencia directa con Outfit Pre-generado (`outfitPreviews[]`)**:
   - Comparar el conjunto de IDs actualmente activos (`top`, `pants`, `outer`, `shoes`) contra `outfit.pieces` en `manifest.json`.
   - Si existe coincidencia exacta, mostrar de inmediato `/prendas-3d/antigravity/${outfit.render}` (fotografía real en el modelo editorial consistente de 170 cm; con botón de giro a `renderBack` cuando esté disponible).
2. **Respaldo local para cualquier combinación sin foto pre-generada**:
   - **Opción 1 (3D 360° interactivo)**: cargar `/prendas-3d/antigravity/${item.paths.model}` (`GLTFLoader`) usando el helper opcional `/prendas-3d/antigravity/source/fit_helper.mjs` (compatible con `defaultBody`, escala `180 / 1.70` y sistema de coordenadas idéntico a `public/prendas-3d/INTEGRACION.md`).
   - **Opción 2 (Composición 2D instantánea)**: apilar las miniaturas transparentes (`thumbnails/`) en orden de capa `shoes → pants → top → outer` sobre un lienzo neutro de catálogo.

---

## 4. Ejemplo Mínimo de Carga en TypeScript

```ts
const BASE = '/prendas-3d/antigravity/'

export async function loadAntigravityManifest() {
  const res = await fetch(`${BASE}manifest.json`)
  if (!res.ok) throw new Error('No se pudo cargar manifest.json')
  return res.json()
}

export function findOutfitPhoto(manifest: any, selectedIds: string[]) {
  const target = [...selectedIds].sort().join('+')
  return manifest.outfitPreviews.find(
    (o: any) => [...o.pieces].sort().join('+') === target
  )
}
```

---

## 5. Estado Actual de Recursos

- **Fase 1 (Aprobada visualmente)**: `A1`, `K1`, `C1`, `D2`, `L1` — 10 fotos de estudio (frente/espalda), 5 miniaturas PNG RGBA, 5 modelos `.glb` verificados y 1 outfit ancla aprobado (`outfit_5_A1_D2_L1.png`).
- **Pendientes por generar tras reinicio de cuota de imagen**:
  - Outfits adicionales de Fase 1 en modelo de 170 cm (con `K1` ajustada a talla XS).
  - **Fase 2 (12 piezas restantes)**: `A2`, `B`, `K2`, `K3`, `K4`, `H1`, `H3`, `H4`, `G7`, `M1` (Samba OG), `M2` (VEJA Campo), `M3` (Gazelle clásicos) + combinaciones clave en modelo de 170 cm.
