# ClosetMax

**Probador virtual fotorrealista y clóset digital personal** (estatura base **170 cm**, 44 prendas reales + candidatas de compra) desarrollado como **PWA 100 % estática, local y sin APIs externas**.

- **Demo en vivo (GitHub Pages):** https://maxmerida77.github.io/ClosetMax/
- **Instalable en teléfono (iOS / Android):** ábrelo desde Safari o Chrome y agrega a tu pantalla de inicio para usarlo como app nativa con caché offline.

<p align="center">
  <img src="docs/preview-desktop.webp" alt="ClosetMax en escritorio — Probador modular de 170 cm y catálogo unificado" width="72%" />
  <img src="docs/preview-mobile.webp" alt="ClosetMax en móvil — Catálogo unificado y filtros" width="24%" />
</p>

---

## Características principales

- **Motor modular `O(N)` sobre silueta real de 170 cm:** cada prenda vive como una única capa RGBA alineada al píxel (`base → calzado → pantalón → playera/polo → capa exterior`), permitiendo miles de combinaciones instantáneas sin generar combinaciones pre-renderizadas ni depender de servidores externos.
- **Catálogo unificado (`Todas · Mi clóset · Por comprar`):** prueba en 1 toque tanto tus prendas actuales (**`✓ Tengo`**) como candidatas de compra (**`🛍 Comprar`**) desde un solo menú, y cambia el estado de propiedad directamente en cada tarjeta.
- **Filtros combinables y 4 modos de agrupación:** filtra por categoría, bolitas de color al instante, **corte** y **marca**; agrupa por **Corte**, **Color**, **Marca** o **Estado**.
- **Candado por prenda + Combinar al azar inteligente:** fija cualquier prenda puesta en la barra izquierda (por ejemplo un pantalón de *Por comprar*) y mezcla automáticamente el resto únicamente con tu ropa propia.
- **Outfits planeados e impacto de compra:** guarda combinaciones reales o planeadas en **Mis outfits** con enlaces directos a tienda, y consulta en cada ficha cuántas bases nuevas desbloquea una prenda antes de comprarla.
- **Ultra ligero para móvil:** todas las capas, miniaturas y fichas están optimizadas en **WebP** con canal alfa limpio (sitio completo `< 3.2 MB`, ~18 KB por capa completa).
- **Privacidad total y respaldos JSON:** tus outfits, prendas personalizadas y estado *Tengo / Por comprar* se guardan localmente en `IndexedDB` / `localStorage`, con exportación e importación validada.

---

## Arquitectura

| Archivo | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Interfaz unificada, filtros combinables, candado de capas, shuffle inteligente, outfits planeados y dock móvil. |
| `src/PhotoStage.tsx` | Escenario editorial de 170 cm con apilado `O(N)`, recorte automático bajo chamarras abiertas/cerradas, zoom/paneo, captura PNG y precarga por lotes. |
| `src/antigravity.ts` | Carga de `manifest.json`, unificación del catálogo, agrupación, cálculo de impacto de compra y resolución modular. |
| `src/GarmentSheet.tsx` | Ficha editorial de prenda (frente/espalda, materiales, talla, impacto en el clóset y enlace oficial). |
| `src/closet.ts` | Modelo de datos, validación estricta de respaldos JSON y generador de pasarela. |
| `src/storage.ts` | Persistencia local en `IndexedDB` (`idb-keyval`). |
| `public/sw.js` & `manifest.webmanifest` | Service Worker offline (`stale-while-revalidate` + `network-first`) y manifiesto PWA compatible con subrutas. |

---

## Desarrollo local

Requisitos: **Node.js 22+** y **npm 10+**.

```bash
npm ci
npm run dev
```

Para abrirlo desde tu teléfono en la misma red Wi-Fi:

```bash
npm run phone
```

## Pruebas y compilación

```bash
npm test
npm run build
npm run preview
```

Para simular exactamente la compilación de GitHub Pages en subruta `/ClosetMax/`:

```powershell
$env:VITE_BASE='/ClosetMax/'
npm run build
npm run preview
```

El despliegue a **GitHub Pages** se ejecuta automáticamente en cada `push` a `main` mediante [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) tras pasar `npm test` y `tsc --noEmit && vite build`.
