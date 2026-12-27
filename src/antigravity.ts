import { remove, same, slots, type Closet, type Look, type Outfit, type Piece, type Slot } from './closet.ts'

const BASE_URL = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/?$/, '/')
export const ANTIGRAVITY_BASE = `${BASE_URL}prendas-3d/antigravity/`
export const OWNERSHIP_STORAGE_KEY = 'closetmax.ownership.v1'

export type OwnershipState = 'owned' | 'wishlist'
export type OwnershipOverrides = Record<string, OwnershipState>

export type CatalogEntry = {
  id: string
  defaultOwned: boolean
  piece: Piece
  meta: RealGarmentMeta
  wishlistItem: WishlistItem
}

export type GarmentMaterial = {
  zone: string
  composition: string
  fabricType: string
}

export type RealGarmentMeta = {
  id: string
  brand: string
  name: string
  reference: string
  officialUrl?: string
  category: Slot
  cut: string
  cutLabel: string
  colorHex: string
  colorName: string
  size: string
  sizeConfirmed: boolean
  frontPhoto: string
  backPhoto: string
  thumbnail: string
  modelUrl?: string
  personLayer?: string
  outerStyle?: 'open' | 'closed'
  materials: GarmentMaterial[]
  notes: string
}

export type RealOutfitPhoto = {
  id: string
  name: string
  pieces: string[]
  render: string
  renderBack?: string
  modelHeightCm?: number
  notes?: string
}

export type PendingGarmentMeta = {
  id: string
  brand: string
  name?: string
  reference: string
  category: Slot
  size?: string
  status: string
}

export type WishlistItem = {
  id: string
  brand: string
  name: string
  reference: string
  category: Slot
  priority: 'alta' | 'media' | 'baja'
  gapNote: string
  officialUrl?: string
  thumbnail?: string
  frontPhoto?: string
  personLayer?: string
  outerStyle?: 'open' | 'closed'
}

export type ModularStack = {
  basePerson: string
  shoes?: string
  pants?: string
  top?: string
  outer?: string
  outerStyle?: 'open' | 'closed'
}

export type AntigravityCatalog = {
  phase: string
  deliveryMode: string
  basePerson: string
  pieces: Piece[]
  byId: Record<string, RealGarmentMeta>
  outfits: RealOutfitPhoto[]
  shoeOverlays: Record<string, string>
  pending: PendingGarmentMeta[]
  wishlist: WishlistItem[]
  allEntries?: Record<string, CatalogEntry>
  entryOrder?: string[]
}

export function loadOwnershipOverrides(): OwnershipOverrides {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(OWNERSHIP_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const clean: OwnershipOverrides = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'owned' || v === 'wishlist') clean[k] = v
    }
    return clean
  } catch {
    return {}
  }
}

export function saveOwnershipOverrides(overrides: OwnershipOverrides): void {
  try {
    if (typeof localStorage === 'undefined') return
    if (!Object.keys(overrides).length) localStorage.removeItem(OWNERSHIP_STORAGE_KEY)
    else localStorage.setItem(OWNERSHIP_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    /* noop */
  }
}

const resolve = (rel?: string, v?: string) => {
  if (!rel) return ''
  const url = `${ANTIGRAVITY_BASE}${rel.replace(/^\/+/, '')}`
  return v ? `${url}?v=${encodeURIComponent(v)}` : url
}

function normalizeCut(slot: Slot, rawCut: string): string {
  if (slot === 'top') {
    if (['slim', 'relaxed', 'regular', 'oversized', 'long'].includes(rawCut)) return rawCut
    return 'regular'
  }
  if (slot === 'pants') {
    if (['slim', 'tech', 'straight', 'wide', 'cargo'].includes(rawCut)) return rawCut
    return 'straight'
  }
  if (slot === 'outer') {
    if (['bomber', 'jacket', 'hoodie', 'crew'].includes(rawCut)) return rawCut
    return 'jacket'
  }
  if (['sneaker', 'runner', 'loafer', 'boot'].includes(rawCut)) return rawCut
  return 'sneaker'
}

export async function loadAntigravityCatalog(): Promise<AntigravityCatalog | null> {
  try {
    const res = await fetch(`${ANTIGRAVITY_BASE}manifest.json`, { cache: 'no-cache' })
    if (!res.ok) return null
    const raw = await res.json()
    const byId: Record<string, RealGarmentMeta> = {}
    const pieces: Piece[] = []
    const shoeOverlays: Record<string, string> = {}
    const allEntries: Record<string, CatalogEntry> = {}
    const entryOrder: string[] = []

    const v = raw.assetVersion ? String(raw.assetVersion) : ''
    const basePerson = resolve(raw.modularEngine?.basePerson ?? 'layers/person_base_170cm.webp', v)

    for (const [k, rel] of Object.entries((raw.shoeOverlays ?? {}) as Record<string, string>)) {
      if (rel) shoeOverlays[k] = resolve(rel, v)
    }

    for (const item of raw.confirmedInventory ?? []) {
      const slot = item.category as Slot
      if (!slots.includes(slot)) continue
      const colorHex = item.color?.hex ?? item.color?.hexBody ?? '#18191d'
      const frontPhoto = resolve(item.paths?.renders?.front, v)
      const backPhoto = resolve(item.paths?.renders?.back, v) || frontPhoto
      const thumbnail = resolve(item.paths?.thumbnail, v) || frontPhoto
      const modelUrl = item.paths?.model ? resolve(item.paths.model, v) : undefined
      const personLayer = item.paths?.personLayer
        ? resolve(item.paths.personLayer, v)
        : item.paths?.personOverlay
          ? resolve(item.paths.personOverlay, v)
          : slot === 'shoes'
            ? shoeOverlays[item.id]
            : undefined
      if (personLayer && slot === 'shoes') shoeOverlays[item.id] = personLayer
      const cut = normalizeCut(slot, item.cut ?? '')
      const outerStyle: 'open' | 'closed' | undefined =
        slot === 'outer'
          ? item.paths?.outerStyle === 'open' || item.paths?.outerStyle === 'closed'
            ? item.paths.outerStyle
            : cut === 'jacket' || cut === 'bomber'
              ? 'open'
              : 'closed'
          : undefined

      const meta: RealGarmentMeta = {
        id: item.id,
        brand: item.brand ?? '',
        name: item.name ?? item.id,
        reference: item.reference ?? '',
        officialUrl: item.officialUrl,
        category: slot,
        cut,
        cutLabel: item.cutLabel ?? cut,
        colorHex,
        colorName: item.color?.name ?? '',
        size: item.size ?? '',
        sizeConfirmed: Boolean(item.sizeConfirmed),
        frontPhoto,
        backPhoto,
        thumbnail,
        modelUrl,
        personLayer,
        outerStyle,
        materials: (item.materials ?? []).map((m: GarmentMaterial) => ({
          zone: m.zone ?? '',
          composition: m.composition ?? '',
          fabricType: m.fabricType ?? '',
        })),
        notes: item.notes ?? '',
      }
      byId[item.id] = meta
      const piece: Piece = {
        id: item.id,
        slot,
        cut,
        color: /^#[a-f0-9]{6}$/i.test(colorHex) ? colorHex : '#18191d',
        name: item.name ?? item.id,
        brand: item.brand ?? '',
        size: item.size ?? '',
        photo: thumbnail,
        modelUrl,
        source: item.officialUrl ?? '',
      }
      pieces.push(piece)
      allEntries[item.id] = {
        id: item.id,
        defaultOwned: true,
        piece,
        meta,
        wishlistItem: {
          id: item.id,
          brand: meta.brand,
          name: meta.name,
          reference: meta.reference,
          category: slot,
          priority: 'media',
          gapNote: meta.notes || 'Movida desde tu clóset a Por comprar.',
          officialUrl: meta.officialUrl,
          thumbnail: meta.thumbnail,
          frontPhoto: meta.frontPhoto,
          personLayer: meta.personLayer,
          outerStyle: meta.outerStyle,
        },
      }
      entryOrder.push(item.id)
    }

    const outfits: RealOutfitPhoto[] = (raw.outfitPreviews ?? [])
      .filter((o: { render?: string; pieces?: string[] }) => o.render && Array.isArray(o.pieces))
      .map((o: { id: string; name: string; pieces: string[]; render: string; renderBack?: string; modelHeightCm?: number; notes?: string }) => ({
        id: o.id,
        name: o.name,
        pieces: o.pieces,
        render: resolve(o.render),
        renderBack: o.renderBack ? resolve(o.renderBack) : undefined,
        modelHeightCm: o.modelHeightCm ?? 170,
        notes: o.notes,
      }))

    const pending: PendingGarmentMeta[] = (raw.pendingConfirmedInventory ?? []).map(
      (p: { id: string; brand?: string; name?: string; reference?: string; category: Slot; size?: string; status?: string }) => ({
        id: p.id,
        brand: p.brand ?? '',
        name: p.name,
        reference: p.reference ?? '',
        category: p.category,
        size: p.size,
        status: p.status ?? 'queued',
      })
    )

    const wishlist: WishlistItem[] = (raw.wishlist ?? []).map(
      (w: {
        id: string
        brand?: string
        name?: string
        reference?: string
        category: Slot
        priority?: string
        gapNote?: string
        officialUrl?: string
        paths?: {
          thumbnail?: string
          front?: string
          back?: string
          personLayer?: string
          outerStyle?: 'open' | 'closed'
        }
      }) => {
        const slot = w.category
        const thumb = w.paths?.thumbnail ? resolve(w.paths.thumbnail, v) : undefined
        const front = w.paths?.front ? resolve(w.paths.front, v) : thumb ?? ''
        const back = w.paths?.back ? resolve(w.paths.back, v) : front
        const personLayer = w.paths?.personLayer ? resolve(w.paths.personLayer, v) : undefined
        const outerStyle: 'open' | 'closed' | undefined =
          slot === 'outer' ? (w.paths?.outerStyle === 'open' ? 'open' : 'closed') : undefined
        const wishItem: WishlistItem = {
          id: w.id,
          brand: w.brand ?? '',
          name: w.name ?? w.id,
          reference: w.reference ?? '',
          category: slot,
          priority: w.priority === 'alta' || w.priority === 'media' || w.priority === 'baja' ? w.priority : 'media',
          gapNote: w.gapNote ?? '',
          officialUrl: w.officialUrl,
          thumbnail: thumb,
          frontPhoto: front || undefined,
          personLayer,
          outerStyle,
        }
        if (slots.includes(slot) && !allEntries[w.id]) {
          const lname = wishItem.name.toLowerCase()
          let rawCut = 'regular'
          let cutLabel = wishItem.brand || slot
          if (slot === 'pants') {
            if (/t[eé]cnico|confort/.test(lname)) {
              rawCut = 'tech'
              cutLabel = 'Técnico Confort'
            } else if (/jean|mezclilla|slim/.test(lname)) {
              rawCut = 'slim'
              cutLabel = 'Jeans Slim Fit'
            } else {
              rawCut = 'straight'
              cutLabel = 'Vestir / Recto'
            }
          } else if (slot === 'outer') {
            if (/hoodie|capucha|cierre completo|boxy/.test(lname)) {
              rawCut = 'hoodie'
              cutLabel = 'Hoodie'
            } else if (/su[eé]ter|punto/.test(lname)) {
              rawCut = 'crew'
              cutLabel = 'Suéter Punto'
            } else if (/sudadera/.test(lname)) {
              rawCut = 'crew'
              cutLabel = 'Sudadera'
            } else if (/bomber/.test(lname)) {
              rawCut = 'bomber'
              cutLabel = 'Bomber'
            } else {
              rawCut = 'jacket'
              cutLabel = 'Chamarra'
            }
          } else if (slot === 'top') {
            rawCut = /slim/.test(lname) ? 'slim' : /relaxed/.test(lname) ? 'relaxed' : 'regular'
            cutLabel = /polo/.test(lname) ? 'Polo' : rawCut === 'slim' ? 'Slim Fit' : rawCut === 'relaxed' ? 'Relaxed Fit' : 'Regular Fit'
          } else {
            rawCut = 'sneaker'
            cutLabel = 'Tenis'
          }
          const cut = normalizeCut(slot, rawCut)
          const detectedColor = detectColorFamily({ id: w.id, slot, cut, color: '#18191d', name: wishItem.name, brand: wishItem.brand, size: '' })
          const colorHex = detectedColor.swatch
          const meta: RealGarmentMeta = {
            id: w.id,
            brand: wishItem.brand,
            name: wishItem.name,
            reference: wishItem.reference,
            officialUrl: wishItem.officialUrl,
            category: slot,
            cut,
            cutLabel,
            colorHex,
            colorName: detectedColor.label,
            size: '',
            sizeConfirmed: false,
            frontPhoto: front,
            backPhoto: back,
            thumbnail: thumb ?? front,
            personLayer,
            outerStyle,
            materials: [],
            notes: wishItem.gapNote,
          }
          const piece: Piece = {
            id: w.id,
            slot,
            cut,
            color: colorHex,
            name: wishItem.name,
            brand: wishItem.brand,
            size: '',
            photo: thumb || front || undefined,
            source: wishItem.officialUrl ?? '',
          }
          allEntries[w.id] = {
            id: w.id,
            defaultOwned: false,
            piece,
            meta,
            wishlistItem: wishItem,
          }
          entryOrder.push(w.id)
        }
        return wishItem
      }
    )

    return {
      phase: raw.phase ?? '',
      deliveryMode: raw.deliveryMode ?? 'local_static_no_api',
      basePerson,
      pieces,
      byId,
      outfits,
      shoeOverlays,
      pending,
      wishlist,
      allEntries,
      entryOrder,
    }
  } catch {
    return null
  }
}

export function isRealPiece(p: Piece, catalog: AntigravityCatalog | null): boolean {
  return Boolean(catalog?.allEntries?.[p.id] ?? catalog?.byId[p.id])
}

export function getCatalogMeta(catalog: AntigravityCatalog | null, id: string): RealGarmentMeta | undefined {
  return catalog?.allEntries?.[id]?.meta ?? catalog?.byId[id]
}

export function isOwnedPiece(
  id: string,
  catalog: AntigravityCatalog | null,
  overrides: OwnershipOverrides
): boolean {
  if (overrides[id]) return overrides[id] === 'owned'
  const entry = catalog?.allEntries?.[id]
  if (entry) return entry.defaultOwned
  return true
}

export function computePurchaseImpact(
  piece: Piece,
  ownedPieces: Piece[]
): { combinations: number; summary: string } {
  const bySlot = (s: Slot) => ownedPieces.filter((p) => p.slot === s).length
  const tops = Math.max(1, bySlot('top'))
  const pants = Math.max(1, bySlot('pants'))
  const outers = bySlot('outer')
  const shoes = Math.max(1, bySlot('shoes'))

  if (piece.slot === 'pants') {
    const combos = tops * shoes
    return {
      combinations: combos,
      summary: `Combina directo con ${tops} prendas superiores y ${shoes} pares de tenis de tu clóset (+${combos} bases nuevas).`,
    }
  }
  if (piece.slot === 'outer') {
    const combos = tops * pants
    return {
      combinations: combos,
      summary: `Funciona sobre ${tops} playeras/polos y ${pants} pantalones que ya tienes (+${combos} looks en capas).`,
    }
  }
  if (piece.slot === 'top') {
    const combos = pants * shoes
    return {
      combinations: combos,
      summary: `Combina con tus ${pants} pantalones, ${outers} capas y ${shoes} pares de tenis (+${combos} looks base).`,
    }
  }
  const combos = tops * pants
  return {
    combinations: combos,
    summary: `Equilibra tus ${pants} pantalones y ${tops} prendas superiores (+${combos} combinaciones).`,
  }
}

/**
 * Applies interactive user ownership overrides (`owned` <-> `wishlist`) cleanly
 * without mutating manifest.json, preserving full 170 cm layers and thumbnails in BOTH lists.
 */
export function applyOwnership(
  base: AntigravityCatalog,
  overrides: OwnershipOverrides
): AntigravityCatalog {
  if (!base.allEntries || !Object.keys(overrides).length) return base

  const pieces: Piece[] = []
  const byId: Record<string, RealGarmentMeta> = {}
  const wishlist: WishlistItem[] = []
  const shoeOverlays: Record<string, string> = { ...base.shoeOverlays }

  const ids = base.entryOrder ?? Object.keys(base.allEntries)
  for (const id of ids) {
    const entry = base.allEntries[id]
    if (!entry) continue
    const state: OwnershipState = overrides[id] ?? (entry.defaultOwned ? 'owned' : 'wishlist')
    if (state === 'owned') {
      pieces.push(entry.piece)
      byId[id] = entry.meta
      if (entry.meta.category === 'shoes' && entry.meta.personLayer) {
        shoeOverlays[id] = entry.meta.personLayer
      }
    } else {
      wishlist.push(entry.wishlistItem)
    }
  }

  return {
    ...base,
    pieces,
    byId,
    wishlist,
    shoeOverlays,
  }
}

/**
 * Synchronizes the persisted Closet items & look when catalog items move between
 * "Mi clóset" (owned) and "Por comprar" (wishlist), always guaranteeing a valid Closet.
 */
export const RETIRED_CATALOG_IDS = new Set(['A2'])

export type ClosetSortMode = 'cut' | 'color' | 'brand' | 'status'

export type ClosetGroup = {
  key: string
  label: string
  swatch?: string
  items: Piece[]
}

export const COLOR_FAMILIES: Array<{ key: string; label: string; swatch: string; match: RegExp }> = [
  { key: 'negro', label: 'Negro', swatch: '#151619', match: /negr|black|obsidian/i },
  { key: 'gris', label: 'Gris', swatch: '#6d727a', match: /gris|gray|grey|carb[oó]n|grafito|jaspe|steel|antracita/i },
  { key: 'blanco', label: 'Blanco', swatch: '#f2f1ed', match: /blanc|white|crudo/i },
  { key: 'marino', label: 'Azul marino', swatch: '#1b263b', match: /marino|navy/i },
  { key: 'azul', label: 'Azul', swatch: '#4b698e', match: /azul|blue|[ií]ndigo/i },
  { key: 'crema', label: 'Crema y Arena', swatch: '#d8d0c1', match: /crema|arena|piedra|tostado|beige|khaki/i },
]

export function detectColorFamily(p: Piece, meta?: RealGarmentMeta): { key: string; label: string; swatch: string; rank: number } {
  const haystack = `${meta?.colorName ?? ''} ${p.name}`
  for (let i = 0; i < COLOR_FAMILIES.length; i++) {
    const f = COLOR_FAMILIES[i]
    if (f.match.test(haystack)) return { ...f, rank: i }
  }
  return { key: 'otro', label: 'Otros tonos', swatch: p.color || '#6d727a', rank: 99 }
}

export function detectCutGroup(
  p: Piece,
  meta: RealGarmentMeta | undefined,
  includeSlotPrefix: boolean
): { key: string; label: string; rank: number } {
  const text = `${meta?.cutLabel ?? ''} ${p.name}`.toLowerCase()
  if (p.slot === 'top') {
    const isPolo = /\bpolo\b/.test(text) || /^P\d+$/i.test(p.id)
    if (isPolo) return { key: 'top-polo', label: 'Polos', rank: 13 }
    if (p.cut === 'slim') return { key: 'top-slim', label: includeSlotPrefix ? 'Playeras · Slim Fit' : 'Slim Fit', rank: 10 }
    if (p.cut === 'regular') return { key: 'top-regular', label: includeSlotPrefix ? 'Playeras · Regular Fit' : 'Regular Fit', rank: 11 }
    if (p.cut === 'relaxed' || p.cut === 'oversized') {
      return { key: 'top-relaxed', label: includeSlotPrefix ? 'Playeras · Relaxed Fit' : 'Relaxed Fit', rank: 12 }
    }
    return { key: 'top-other', label: includeSlotPrefix ? 'Playeras · Otros' : 'Otros cortes', rank: 14 }
  }
  if (p.slot === 'pants') {
    if (p.cut === 'tech' || /t[eé]cnico|confort/.test(text)) {
      return { key: 'pants-tech', label: includeSlotPrefix ? 'Pantalones · Técnico Confort' : 'Técnico Confort', rank: 22 }
    }
    if (/standard/.test(text) || (/jean|mezclilla/.test(text) && (p.cut === 'straight' || /recto/.test(text)))) {
      return { key: 'pants-jeans-standard', label: includeSlotPrefix ? 'Pantalones · Jeans Standard' : 'Jeans Standard Fit', rank: 21 }
    }
    if (/jean|mezclilla/.test(text) || p.cut === 'slim') {
      return { key: 'pants-jeans', label: includeSlotPrefix ? 'Pantalones · Jeans Slim' : 'Jeans Slim Fit', rank: 20 }
    }
    return { key: 'pants-dress', label: includeSlotPrefix ? 'Pantalones · Vestir / Recto' : 'Vestir / Recto', rank: 23 }
  }
  if (p.slot === 'outer') {
    if (/su[eé]ter|punto/.test(text)) {
      return { key: 'outer-knit', label: includeSlotPrefix ? 'Capas · Suéteres' : 'Suéteres', rank: 33 }
    }
    if (p.cut === 'hoodie' || /hoodie|capucha|cierre completo|boxy/.test(text)) {
      return { key: 'outer-hoodie', label: includeSlotPrefix ? 'Capas · Hoodies' : 'Hoodies', rank: 31 }
    }
    if (p.cut === 'crew' || /sudadera/.test(text)) {
      return { key: 'outer-crew', label: includeSlotPrefix ? 'Capas · Sudaderas' : 'Sudaderas', rank: 32 }
    }
    return { key: 'outer-jacket', label: includeSlotPrefix ? 'Capas · Chamarras' : 'Chamarras y Rompevientos', rank: 30 }
  }
  return { key: 'shoes-all', label: 'Calzado · Tenis', rank: 40 }
}

export function groupClosetItems(
  items: Piece[],
  catalog: AntigravityCatalog | null,
  mode: ClosetSortMode,
  filter: Slot | 'all',
  ownedIds?: Set<string>
): ClosetGroup[] {
  const buckets = new Map<string, { label: string; rank: number; swatch?: string; items: Piece[] }>()
  const slotRank = (s: Slot) => (s === 'top' ? 0 : s === 'pants' ? 1 : s === 'outer' ? 2 : 3)

  for (const p of items) {
    const meta = getCatalogMeta(catalog, p.id)
    let g: { key: string; label: string; rank: number; swatch?: string }
    if (mode === 'color') {
      g = detectColorFamily(p, meta)
    } else if (mode === 'brand') {
      const b = (p.brand || 'Otros').trim()
      g = { key: `brand-${b.toLowerCase()}`, label: b, rank: b === 'Otros' ? 99 : 0 }
    } else if (mode === 'status') {
      const owned = ownedIds ? ownedIds.has(p.id) : true
      g = owned
        ? { key: 'status-owned', label: 'En mi clóset', rank: 0 }
        : { key: 'status-wish', label: 'Por comprar', rank: 1 }
    } else {
      g = detectCutGroup(p, meta, filter === 'all')
    }
    const existing = buckets.get(g.key)
    if (existing) existing.items.push(p)
    else buckets.set(g.key, { label: g.label, rank: g.rank, swatch: g.swatch, items: [p] })
  }

  const ordered = Array.from(buckets.entries()).sort((a, b) => {
    if (a[1].rank !== b[1].rank) return a[1].rank - b[1].rank
    return a[1].label.localeCompare(b[1].label, 'es')
  })

  return ordered.map(([key, bucket]) => ({
    key,
    label: bucket.label,
    swatch: bucket.swatch,
    items: [...bucket.items].sort((a, b) => {
      // Owned pieces surface first inside mixed groups when sorting by cut/color/brand
      if (ownedIds && mode !== 'status') {
        const oa = ownedIds.has(a.id) ? 0 : 1
        const ob = ownedIds.has(b.id) ? 0 : 1
        if (oa !== ob) return oa - ob
      }
      if (mode === 'color') {
        const sr = slotRank(a.slot) - slotRank(b.slot)
        if (sr !== 0) return sr
        const ca = detectCutGroup(a, getCatalogMeta(catalog, a.id), false).rank
        const cb = detectCutGroup(b, getCatalogMeta(catalog, b.id), false).rank
        if (ca !== cb) return ca - cb
      } else {
        const sr = slotRank(a.slot) - slotRank(b.slot)
        if (sr !== 0) return sr
        const ca = detectColorFamily(a, getCatalogMeta(catalog, a.id)).rank
        const cb = detectColorFamily(b, getCatalogMeta(catalog, b.id)).rank
        if (ca !== cb) return ca - cb
      }
      const br = (a.brand || '').localeCompare(b.brand || '', 'es')
      if (br !== 0) return br
      return a.name.localeCompare(b.name, 'es')
    }),
  }))
}

/**
 * Unified Catalog Merge: loads ALL catalog items (both owned and Por comprar)
 * directly into Closet.items so every piece can be worn, locked, shuffled, and
 * saved into planned outfits from a single unified menu.
 */
export function mergeUnifiedCloset(stored: Closet, catalog: AntigravityCatalog | null): Closet {
  if (!catalog) return stored
  const entryIds = catalog.entryOrder ?? Object.keys(catalog.allEntries ?? {})
  const allCatalogPieces: Piece[] = catalog.allEntries
    ? entryIds.map((id) => catalog.allEntries![id]?.piece).filter((p): p is Piece => Boolean(p))
    : catalog.pieces

  if (!allCatalogPieces.length) return stored

  const existingById = new Map(stored.items.map((p) => [p.id, p]))
  const catalogIdSet = new Set(allCatalogPieces.map((p) => p.id))

  const mergedCatalog = allCatalogPieces.map((fresh) => {
    const prev = existingById.get(fresh.id)
    if (!prev) return fresh
    return {
      ...fresh,
      size: prev.size || fresh.size,
      name: fresh.name || prev.name,
    }
  })

  const otherItems = stored.items.filter((p) => !catalogIdSet.has(p.id) && !RETIRED_CATALOG_IDS.has(p.id))
  const items = [...mergedCatalog, ...otherItems]

  const legacyDefault: Look = { top: 's1', pants: 's2', shoes: 's5', outer: 's6' }
  const hasRealClothing = (['top', 'pants', 'outer'] as const).some((s) =>
    Boolean(stored.look[s] && catalogIdSet.has(stored.look[s]!))
  )
  let nextLook: Look = {}
  for (const s of slots) {
    const id = stored.look[s]
    if (id && items.some((p) => p.id === id && p.slot === s)) nextLook[s] = id
  }

  if (!hasRealClothing && same(stored.look, legacyDefault)) {
    const hero: Look = {}
    if (catalogIdSet.has('A1')) hero.top = 'A1'
    if (catalogIdSet.has('D2')) hero.pants = 'D2'
    if (catalogIdSet.has('L1')) hero.outer = 'L1'
    if (catalogIdSet.has('M1')) hero.shoes = 'M1'
    if (Object.keys(hero).length) nextLook = hero
  } else if (hasRealClothing && (!nextLook.shoes || nextLook.shoes.startsWith('s')) && catalogIdSet.has('M1')) {
    nextLook.shoes = 'M1'
  }

  const nextSaved = stored.saved
    .map((o) => {
      const cleanLook: Look = {}
      let changed = false
      for (const s of slots) {
        const id = o.look[s]
        if (!id) continue
        if (items.some((p) => p.id === id && p.slot === s)) cleanLook[s] = id
        else changed = true
      }
      return changed ? { ...o, look: cleanLook, preview: undefined } : o
    })
    .filter((o) => Object.keys(o.look).length > 0)

  return { ...stored, items, look: nextLook, saved: nextSaved }
}

export function syncOwnedCloset(
  stored: Closet,
  effective: AntigravityCatalog | null,
  base: AntigravityCatalog | null = effective
): Closet {
  if (!effective) return stored
  const merged = mergeRealCloset(stored, effective)
  const wishlistIds = new Set(effective.wishlist.map((w) => w.id))
  const activeRealIds = new Set(effective.pieces.map((p) => p.id))

  let next = merged
  for (const p of merged.items) {
    const isWishlist = wishlistIds.has(p.id) && (!base?.allEntries || base.allEntries[p.id])
    const isRetired = RETIRED_CATALOG_IDS.has(p.id) && !activeRealIds.has(p.id)
    if (isWishlist || isRetired) {
      next = remove(next, p)
    }
  }
  return next
}

/**
 * Pure O(N) Modular Stack Resolver:
 * Maps each independent worn slot directly to its single pixel-locked RGBA layer
 * (`base -> shoes -> pants -> top -> outer`) — NO combinatorial lookup table required!
 * Adding 1 new garment in Phase 2 automatically combines with EVERY other garment in 0 ms.
 */
export function resolveModularStack(
  catalog: AntigravityCatalog | null,
  look: Look,
  wishPreview?: Partial<Record<Slot, WishlistItem>>
): ModularStack | undefined {
  if (!catalog?.basePerson) return undefined

  const activeReal = slots.filter((s) => look[s] && getCatalogMeta(catalog, look[s]!))
  const hasWish = Boolean(wishPreview && slots.some((s) => wishPreview[s]?.personLayer))
  if (!activeReal.length && !hasWish) return undefined

  const shoesMeta = look.shoes ? getCatalogMeta(catalog, look.shoes) : undefined
  const pantsMeta = look.pants ? getCatalogMeta(catalog, look.pants) : undefined
  const topMeta = look.top ? getCatalogMeta(catalog, look.top) : undefined
  const outerMeta = look.outer ? getCatalogMeta(catalog, look.outer) : undefined

  const wShoes = wishPreview?.shoes
  const wPants = wishPreview?.pants
  const wTop = wishPreview?.top
  const wOuter = wishPreview?.outer

  return {
    basePerson: catalog.basePerson,
    shoes: wShoes?.personLayer ?? shoesMeta?.personLayer ?? (look.shoes ? catalog.shoeOverlays[look.shoes] : undefined),
    pants: wPants?.personLayer ?? pantsMeta?.personLayer,
    top: wTop?.personLayer ?? topMeta?.personLayer,
    outer: wOuter?.personLayer ?? outerMeta?.personLayer,
    outerStyle: wOuter?.personLayer ? (wOuter.outerStyle ?? 'closed') : outerMeta?.outerStyle,
  }
}

/** Legacy helper preserved for tests & optional full-lookbook comparison. */
export function matchRealOutfit(
  catalog: AntigravityCatalog | null,
  look: Look
): RealOutfitPhoto | undefined {
  if (!catalog?.outfits.length) return undefined
  const activeClothing = (['top', 'pants', 'outer'] as const)
    .map((s) => look[s])
    .filter((x): x is string => Boolean(x))
  if (!activeClothing.length) return undefined
  const key = [...activeClothing].sort().join('+')
  return catalog.outfits.find((o) => {
    const oc = o.pieces.filter((id) => catalog.byId[id]?.category !== 'shoes')
    return [...oc].sort().join('+') === key
  })
}

export function getActiveShoeOverlay(
  catalog: AntigravityCatalog | null,
  look: Look
): string | undefined {
  if (!catalog || !look.shoes) return undefined
  return catalog.byId[look.shoes]?.personLayer ?? catalog.shoeOverlays[look.shoes]
}

export function mergeRealCloset(stored: Closet, catalog: AntigravityCatalog | null): Closet {
  if (!catalog?.pieces.length) return stored

  const existingById = new Map(stored.items.map((p) => [p.id, p]))
  const realIds = new Set(catalog.pieces.map((p) => p.id))

  const mergedReal = catalog.pieces.map((fresh) => {
    const prev = existingById.get(fresh.id)
    if (!prev) return fresh
    return {
      ...fresh,
      size: prev.size || fresh.size,
      name: fresh.name || prev.name,
    }
  })

  const otherItems = stored.items.filter((p) => !realIds.has(p.id))
  const items = [...mergedReal, ...otherItems]

  const legacyDefault: Look = { top: 's1', pants: 's2', shoes: 's5', outer: 's6' }
  const hasRealClothing = (['top', 'pants', 'outer'] as const).some((s) =>
    Boolean(stored.look[s] && realIds.has(stored.look[s]!))
  )
  let nextLook = { ...stored.look }

  if (!hasRealClothing && same(stored.look, legacyDefault)) {
    const hero: Look = {}
    if (realIds.has('A1')) hero.top = 'A1'
    if (realIds.has('D2')) hero.pants = 'D2'
    if (realIds.has('L1')) hero.outer = 'L1'
    if (realIds.has('M1')) hero.shoes = 'M1'
    if (Object.keys(hero).length) nextLook = hero
  } else if (hasRealClothing && (!nextLook.shoes || nextLook.shoes.startsWith('s')) && realIds.has('M1')) {
    nextLook.shoes = 'M1'
  }

  return { ...stored, items, look: nextLook }
}

/** Curated dynamic 170 cm combinations for the Runway carousel (all composed live via O(N) layers). */
export function buildRealRunwayOutfits(catalog: AntigravityCatalog | null, items: Piece[]): Outfit[] {
  if (!catalog?.pieces.length) return []
  const has = (id: string) => items.some((p) => p.id === id)
  const shoesOrder = ['M1', 'M3', 'M2', 'M4'].filter(has)
  const fallbackShoe = shoesOrder[0] ?? (has('s5') ? 's5' : undefined)

  const candidates: Array<{ id: string; name: string; ids: string[]; shoe?: string }> = [
    { id: 'real-k1-e2-m1', name: 'Contraste recto · Relaxed blanca XS + Standard negro Pull&Bear + Samba', ids: ['K1', 'E2'], shoe: 'M1' },
    { id: 'real-a1-e2-l1-m4', name: 'Monocromo denim · Slim S + Standard negro + L1 + PUMA Suede', ids: ['A1', 'E2', 'L1'], shoe: 'M4' },
    { id: 'real-p3-d2-m2', name: 'Smart-casual · Polo marino P3 + Jeans medio + VEJA', ids: ['P3', 'D2'], shoe: 'M2' },
    { id: 'real-a3-c1-m1', name: 'Limpio · Slim azul marino A3 + Técnico negro + Samba', ids: ['A3', 'C1'], shoe: 'M1' },
    { id: 'real-a1-d2-l1-m1', name: 'Capas casual · Slim S + Jeans medio + L1 + Samba OG', ids: ['A1', 'D2', 'L1'], shoe: 'M1' },
    { id: 'real-p2-c3-m2', name: 'Smart-casual · Polo algodón P2 + Vestir cuadros C3 + VEJA', ids: ['P2', 'C3'], shoe: 'M2' },
    { id: 'real-k5-c3-m4', name: 'Relajado sastrero · Relaxed negra XS + Vestir C3 + PUMA Suede', ids: ['K5', 'C3'], shoe: 'M4' },
    { id: 'real-p1-d2-m4', name: 'Casual limpio · Polo piqué P1 + Jeans + PUMA Suede gris', ids: ['P1', 'D2'], shoe: 'M4' },
    { id: 'real-k2-c1-l1-m2', name: 'Toque azul · Relaxed XS + Técnico + L1 + VEJA Campo', ids: ['K2', 'C1', 'L1'], shoe: 'M2' },
    { id: 'real-h3-d2-m3', name: 'Urbano limpio · Hoodie Zara H3 + Jeans + Gazelle', ids: ['H3', 'D2'], shoe: 'M3' },
    { id: 'real-g7-c1-m1', name: 'Técnico total · Rompevientos G7 + Técnico C1 + Samba', ids: ['G7', 'C1'], shoe: 'M1' },
    { id: 'real-b-c3-m1', name: 'Contraste nítido · Slim Zara blanca + Vestir C3 + Samba OG', ids: ['B', 'C3'], shoe: 'M1' },
    { id: 'real-p1-c1-l1-m4', name: 'Capas en negro · Polo P1 + Técnico + L1 + PUMA Suede', ids: ['P1', 'C1', 'L1'], shoe: 'M4' },
    { id: 'real-k4-c1-l1-m3', name: 'Capas en contraste · Gris jaspeado + Técnico + L1 + Gazelle', ids: ['K4', 'C1', 'L1'], shoe: 'M3' },
    { id: 'real-h1-c3-m2', name: 'Minimalista · Sudadera cuello redondo H1 + Vestir C3 + VEJA', ids: ['H1', 'C3'], shoe: 'M2' },
    { id: 'real-k3-d2-m4', name: 'Casual relajado · Gris carbón XS + Jeans + PUMA Suede', ids: ['K3', 'D2'], shoe: 'M4' },
    { id: 'real-h4-c1-m3', name: 'Monocromo relajado · Hoodie H&M H4 + Técnico + Gazelle', ids: ['H4', 'C1'], shoe: 'M3' },
    { id: 'real-k1-c1-l1-m3', name: 'Smart-casual · Relaxed blanca XS + Técnico + L1 + Gazelle', ids: ['K1', 'C1', 'L1'], shoe: 'M3' },
  ]

  const out: Outfit[] = []
  for (const c of candidates) {
    if (!c.ids.every(has)) continue
    const look: Look = {}
    for (const id of c.ids) {
      const slot = catalog.byId[id]?.category
      if (slot) look[slot] = id
    }
    const shoePick = c.shoe && has(c.shoe) ? c.shoe : fallbackShoe
    if (shoePick) look.shoes = shoePick
    if (!out.some((x) => same(x.look, look))) {
      out.push({ id: c.id, name: c.name, look })
    }
  }
  return out
}
