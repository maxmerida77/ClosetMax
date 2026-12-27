import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import {
  Plus, Minus, Maximize, Minimize, Search, Check, X, Bookmark, Ruler, Ellipsis, RotateCcw,
  ChevronLeft, ChevronRight, Pause, Play, Shuffle, Trash2, Download, Upload, Camera, CircleHelp,
  Database, Pencil, Eye, Smartphone, Shirt, Share, ChevronUp, ChevronDown, UserCheck,
  ShoppingBag, ExternalLink, Lock, Unlock, SlidersHorizontal
} from 'lucide-react'
import {
  defaultBody, labels, measurements, remove, runway, same, savePiece, slots, toggle, validate, wear,
  type Body, type Closet, type Look, type Outfit, type Piece, type Slot
} from './closet'
import {
  applyOwnership, buildRealRunwayOutfits, COLOR_FAMILIES, computePurchaseImpact,
  detectColorFamily, detectCutGroup, getCatalogMeta, groupClosetItems, isOwnedPiece, isRealPiece,
  resolveModularStack, saveOwnershipOverrides,
  type AntigravityCatalog, type ClosetSortMode, type OwnershipOverrides
} from './antigravity'
import { Editor, Modal, Thumbnail } from './Editor'
import { PhotoStage, type PhotoStageHandle } from './PhotoStage'
import { GarmentSheet } from './GarmentSheet'
import { backup, download, write } from './storage'

type Dialog = 'save' | 'piece' | 'body' | 'data' | 'help' | 'outfit' | 'install' | null
type MobileSplit = 'balanced' | 'focus-stage' | 'focus-closet'
type OwnershipFilter = 'all' | 'owned' | 'wishlist'
type SavedFilter = 'all' | 'owned' | 'planned'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const empty: Piece[] = []
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const ordering: Slot[] = ['outer', 'top', 'pants', 'shoes']

const haptic = (ms = 8) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try { navigator.vibrate(ms) } catch { /* noop */ }
  }
}

export default function App({
  start,
  catalog: baseCatalog = null,
  initialOverrides = {},
  readFailed = false,
}: {
  start: Closet
  catalog?: AntigravityCatalog | null
  initialOverrides?: OwnershipOverrides
  readFailed?: boolean
}) {
  const [overrides, setOverrides] = useState<OwnershipOverrides>(initialOverrides)
  const catalog = useMemo(
    () => (baseCatalog ? applyOwnership(baseCatalog, overrides) : null),
    [baseCatalog, overrides]
  )

  const [data, set] = useState(start)
  const [page, show] = useState<'closet' | 'saved'>('closet')
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all')
  const [filter, category] = useState<Slot | 'all'>('all')
  const [colorFilter, setColorFilter] = useState('')
  const [cutFilter, setCutFilter] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [sortMode, setSortMode] = useState<ClosetSortMode>('cut')
  const [showFilters, setShowFilters] = useState(false)
  const [showSamples, setShowSamples] = useState(false)
  const [savedFilter, setSavedFilter] = useState<SavedFilter>('all')
  const [locked, setLocked] = useState<Partial<Record<Slot, boolean>>>({})

  const [search, query] = useState('')
  const [playing, play] = useState(false)
  const [full, expand] = useState(false)
  const [mobileSplit, setMobileSplit] = useState<MobileSplit>('balanced')
  const [message, notify] = useState('')
  const [storageError, storageFail] = useState(readFailed)
  const [dialog, open] = useState<Dialog>(null)
  const [editing, edit] = useState<Piece>()
  const [inspecting, setInspecting] = useState<Piece | null>(null)
  const [selected, pick] = useState<Outfit>()
  const [draft, measure] = useState(data.body)
  const [rename, name] = useState('')
  const [restore, stage] = useState<Closet>()
  const [problem, warn] = useState('')
  const [confirm, ask] = useState(false)
  const [selectedId, highlight] = useState('')
  const [hero, setHero] = useState('')
  const [lastSwap, setLastSwap] = useState('')
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isStandalone, setIsStandalone] = useState(false)

  const photoRef = useRef<PhotoStageHandle>(null)
  const persisted = useRef<Closet | undefined>(undefined)
  const serial = useRef(Promise.resolve())
  const panelRef = useRef<HTMLDivElement>(null)

  const isIos = useMemo(
    () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent),
    []
  )

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    setIsStandalone(standalone)

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstallPrompt(null)
      setIsStandalone(true)
      notify('ClosetMax instalada en tu dispositivo')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // Active unified real items (exclude legacy sample sprites unless toggled on in Mis datos)
  const catalogItems = useMemo(
    () => data.items.filter((p) => showSamples || isRealPiece(p, baseCatalog) || p.sprite == null),
    [data.items, baseCatalog, showSamples]
  )

  const ownedIds = useMemo(() => {
    const setIds = new Set<string>()
    for (const p of catalogItems) {
      if (isOwnedPiece(p.id, baseCatalog, overrides)) setIds.add(p.id)
    }
    return setIds
  }, [catalogItems, baseCatalog, overrides])

  const ownedPieces = useMemo(() => catalogItems.filter((p) => ownedIds.has(p.id)), [catalogItems, ownedIds])
  const ownedCount = ownedPieces.length
  const wishlistCount = catalogItems.length - ownedCount

  // Dynamic cut & brand filter chips matching current category + ownership scope
  const scopedBaseItems = useMemo(
    () =>
      catalogItems.filter((p) => {
        if (ownershipFilter === 'owned' && !ownedIds.has(p.id)) return false
        if (ownershipFilter === 'wishlist' && ownedIds.has(p.id)) return false
        if (filter !== 'all' && p.slot !== filter) return false
        return true
      }),
    [catalogItems, ownershipFilter, ownedIds, filter]
  )

  const availableCuts = useMemo(() => {
    const map = new Map<string, { key: string; label: string; rank: number; count: number }>()
    for (const p of scopedBaseItems) {
      const g = detectCutGroup(p, getCatalogMeta(baseCatalog, p.id), false)
      const prev = map.get(g.key)
      if (prev) prev.count += 1
      else map.set(g.key, { ...g, count: 1 })
    }
    return Array.from(map.values()).sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, 'es'))
  }, [scopedBaseItems, baseCatalog])

  const availableBrands = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of scopedBaseItems) {
      const b = p.brand.trim()
      if (!b) continue
      counts.set(b, (counts.get(b) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
      .map(([brand, count]) => ({ brand, count }))
  }, [scopedBaseItems])

  const availableColors = useMemo(() => {
    const present = new Set<string>()
    for (const p of scopedBaseItems) {
      present.add(detectColorFamily(p, getCatalogMeta(baseCatalog, p.id)).key)
    }
    return COLOR_FAMILIES.filter((c) => present.has(c.key))
  }, [scopedBaseItems, baseCatalog])

  const activeFilterCount = (colorFilter ? 1 : 0) + (cutFilter ? 1 : 0) + (brandFilter ? 1 : 0)

  const items = useMemo(
    () =>
      scopedBaseItems.filter((p) => {
        const meta = getCatalogMeta(baseCatalog, p.id)
        if (colorFilter && detectColorFamily(p, meta).key !== colorFilter) return false
        if (cutFilter && detectCutGroup(p, meta, false).key !== cutFilter) return false
        if (brandFilter && p.brand.trim() !== brandFilter) return false
        const q = normalize(search.trim())
        if (!q) return true
        return normalize(
          p.name +
            ' ' +
            p.brand +
            ' ' +
            p.size +
            ' ' +
            labels[p.slot] +
            ' ' +
            (meta?.cutLabel ?? '') +
            ' ' +
            (meta?.colorName ?? '') +
            (p.slot === 'outer' ? ' sudadera hoodie chamarra rompevientos sueter' : '') +
            (meta?.reference ?? '') +
            (ownedIds.has(p.id) ? ' tengo closet' : ' por comprar wishlist')
        ).includes(q)
      }),
    [scopedBaseItems, baseCatalog, colorFilter, cutFilter, brandFilter, search, ownedIds]
  )

  const groupedItems = useMemo(
    () => groupClosetItems(items, baseCatalog, sortMode, filter, ownedIds),
    [items, baseCatalog, sortMode, filter, ownedIds]
  )

  const choices = useMemo(() => {
    const realDeck = buildRealRunwayOutfits(catalog, ownedPieces)
    const baseDeck = runway({ ...data, items: ownedPieces.length ? ownedPieces : data.items })
    const merged: Outfit[] = []
    for (const o of [...data.saved, ...realDeck, ...baseDeck]) {
      if (!merged.some((other) => same(other.look, o.look))) merged.push(o)
    }
    return merged
  }, [catalog, ownedPieces, data])

  const lookIndex = choices.findIndex((o) => same(data.look, o.look))
  const active = choices[lookIndex]

  const worn = useMemo(() => wear(data.items, data.look), [data.items, data.look])
  const modularStack = useMemo(() => resolveModularStack(baseCatalog, data.look), [baseCatalog, data.look])
  const order = ordering.flatMap((s) => (worn[s] ? [worn[s]!] : empty))
  const wornUnowned = useMemo(() => order.filter((p) => !ownedIds.has(p.id)), [order, ownedIds])
  const lockedCount = useMemo(() => slots.filter((s) => locked[s] && data.look[s]).length, [locked, data.look])

  const clearFilters = () => {
    setColorFilter('')
    setCutFilter('')
    setBrandFilter('')
    query('')
  }

  const close = () => {
    open(null)
    ask(false)
    stage(undefined)
    warn('')
  }
  const modal = (d: Dialog) => {
    play(false)
    open(d)
  }

  const select = (p: Piece) => {
    haptic(8)
    play(false)
    const wasOn = data.look[p.slot] === p.id
    const nextLook = toggle(data.look, p)
    set({ ...data, look: nextLook })
    if (wasOn && locked[p.slot]) {
      setLocked((prev) => ({ ...prev, [p.slot]: false }))
    }
    const tag = ownedIds.has(p.id) ? '⇄' : '★'
    setLastSwap(wasOn ? `− ${p.name}` : `${tag} ${p.brand ? `${p.brand} ` : ''}${p.name}`)
  }

  const toggleLock = (slot: Slot) => {
    haptic(6)
    setLocked((prev) => {
      const nextVal = !prev[slot]
      notify(nextVal ? `Prenda fijada para combinar al azar` : `Prenda desbloqueada`)
      return { ...prev, [slot]: nextVal }
    })
  }

  const toggleOwnership = useCallback(
    (id: string) => {
      const entry = baseCatalog?.allEntries?.[id]
      if (!entry) return
      haptic(10)
      play(false)
      const currentlyOwned = isOwnedPiece(id, baseCatalog, overrides)
      const target = currentlyOwned ? 'wishlist' : 'owned'
      const nextOverrides: OwnershipOverrides = { ...overrides }
      const isDefault = (target === 'owned') === entry.defaultOwned
      if (isDefault) delete nextOverrides[id]
      else nextOverrides[id] = target

      saveOwnershipOverrides(nextOverrides)
      setOverrides(nextOverrides)
      notify(
        target === 'owned'
          ? `✓ Ya la tengo · ${entry.meta.name}`
          : `Marcada «Por comprar» · ${entry.meta.name}`
      )
    },
    [baseCatalog, overrides]
  )

  const clearWornUnowned = () => {
    haptic(8)
    play(false)
    const nextLook: Look = { ...data.look }
    for (const p of wornUnowned) {
      delete nextLook[p.slot]
    }
    set({ ...data, look: nextLook })
    notify('Prendas «Por comprar» retiradas del probador')
  }

  const resetOwnership = useCallback(() => {
    if (!baseCatalog) return
    haptic(10)
    saveOwnershipOverrides({})
    setOverrides({})
    notify('Estado «Tengo / Por comprar» restablecido')
  }, [baseCatalog])

  const choose = useCallback((l: Look) => {
    set((old) => ({ ...old, look: l }))
  }, [])

  const step = useCallback(
    (dir: number) => {
      if (!choices.length) return
      const n =
        lookIndex === -1
          ? dir === 1
            ? 0
            : choices.length - 1
          : (lookIndex + dir + choices.length) % choices.length
      choose(choices[n].look)
    },
    [choices, lookIndex, choose]
  )

  const callbacks = useRef({ step })
  callbacks.current = { step }

  const advance = (dir: number) => {
    haptic(6)
    play(false)
    step(dir)
  }

  const jumpToHeroLookbook = useCallback(() => {
    if (!baseCatalog) return
    haptic(8)
    play(false)
    const has = (id: string) => Boolean(getCatalogMeta(baseCatalog, id))
    const next: Look = {}
    if (has('A1')) next.top = 'A1'
    if (has('D2')) next.pants = 'D2'
    if (has('L1')) next.outer = 'L1'
    if (has('M1')) next.shoes = 'M1'
    choose(next)
  }, [baseCatalog, choose])

  function toggleShow() {
    haptic(10)
    if (!playing && !order.length) step(1)
    play(!playing)
  }

  function switchView() {
    haptic(8)
    expand(!full)
    if (full) play(false)
  }

  /**
   * Smart Lockable Shuffle:
   * Preserves every locked slot (e.g. a Por comprar piece you want to evaluate!),
   * and shuffles all unlocked slots strictly from your owned wardrobe.
   */
  const mix = () => {
    haptic(12)
    play(false)
    const ownedPool = ownedPieces.length >= 2 ? ownedPieces : catalogItems
    const next: Look = {}
    for (const s of slots) {
      if (locked[s] && data.look[s]) {
        next[s] = data.look[s]
        continue
      }
      const group = ownedPool.filter((i) => i.slot === s)
      const fallback = catalogItems.filter((i) => i.slot === s)
      const src = group.length ? group : s === 'shoes' ? fallback : []
      if (src.length && (s !== 'outer' || Math.random() > 0.35)) {
        const different = src.filter((x) => x.id !== data.look[s])
        const pickFrom = different.length ? different : src
        next[s] = pickFrom[Math.floor(Math.random() * pickFrom.length)].id
      }
    }
    if (same(next, data.look)) step(1)
    else choose(next)
  }

  const pieceDialog = (p?: Piece) => {
    edit(p)
    modal('piece')
  }

  async function save() {
    haptic(10)
    const existing = data.saved.find((o) => same(data.look, o.look))
    pick(existing)
    const defaultName = wornUnowned.length
      ? `Planeado · ${wornUnowned.map((p) => p.name).slice(0, 2).join(' + ')}`
      : active?.name ?? 'Outfit ' + (data.saved.length + 1)
    name(existing?.name ?? defaultName.slice(0, 55))
    const preview = photoRef.current ? await photoRef.current.capture(false) : ''
    setHero(preview)
    modal('save')
  }

  async function screenshot() {
    haptic(10)
    const url = photoRef.current ? await photoRef.current.capture(true) : ''
    if (url) {
      download(url, `ClosetMax-${Date.now().toString().slice(-4)}.png`)
      notify('Captura descargada')
    }
  }

  async function shareApp() {
    haptic(8)
    const url = typeof window !== 'undefined' ? window.location.href : ''
    if (!url) return
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'ClosetMax · Mi Clóset Digital',
          text: 'Mira mi clóset digital y probador interactivo en 170 cm:',
          url,
        })
        return
      } catch {
        /* fallback to clipboard */
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      notify('Enlace copiado para compartir')
    } catch {
      notify(url)
    }
  }

  async function triggerInstall() {
    if (!installPrompt) {
      modal('install')
      return
    }
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') setInstallPrompt(null)
  }

  useEffect(() => {
    if (readFailed) return
    serial.current = serial.current
      .then(async () => {
        await write(data, persisted.current)
        persisted.current = data
        storageFail(false)
      })
      .catch(() => storageFail(true))
  }, [data, readFailed])

  useEffect(() => {
    if (playing) {
      const timer = setInterval(() => {
        if (!document.hidden) callbacks.current.step(1)
      }, 4500)
      return () => clearInterval(timer)
    }
  }, [playing])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => notify(''), 2700)
    return () => clearTimeout(timer)
  }, [message])

  useEffect(() => {
    if (!lastSwap) return
    const t = setTimeout(() => setLastSwap(''), 1800)
    return () => clearTimeout(t)
  }, [lastSwap])

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0
  }, [filter, search, page, ownershipFilter, colorFilter, cutFilter, brandFilter, sortMode])

  useEffect(() => {
    // Reset cutFilter if selected cut is no longer in the current category
    if (cutFilter && !availableCuts.some((c) => c.key === cutFilter)) setCutFilter('')
  }, [availableCuts, cutFilter])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (dialog || inspecting || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return
      if (e.key === 'Escape') {
        expand(false)
        play(false)
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        advance(e.key === 'ArrowRight' ? 1 : -1)
      }
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement) && choices.length) {
        e.preventDefault()
        toggleShow()
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })

  const changePage = (next: typeof page) => {
    haptic(6)
    show(next)
    expand(false)
    play(false)
    if (next === 'saved') setMobileSplit('focus-closet')
  }

  const cycleMobileSplit = () => {
    haptic(8)
    setMobileSplit((prev) =>
      prev === 'balanced' ? 'focus-closet' : prev === 'focus-closet' ? 'focus-stage' : 'balanced'
    )
  }

  const savedAnnotated = useMemo(
    () =>
      data.saved.map((o) => {
        const pieces = Object.values(wear(data.items, o.look)).filter((p): p is Piece => Boolean(p))
        const missing = pieces.filter((p) => !ownedIds.has(p.id))
        return { outfit: o, pieces, missing }
      }),
    [data.saved, data.items, ownedIds]
  )

  const filteredSaved = useMemo(
    () =>
      savedAnnotated.filter((entry) => {
        if (savedFilter === 'owned') return entry.missing.length === 0
        if (savedFilter === 'planned') return entry.missing.length > 0
        return true
      }),
    [savedAnnotated, savedFilter]
  )

  const bodyForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        set({ ...data, body: draft })
        close()
        notify('Perfil de medidas actualizado')
      }}
    >
      <div className="size-profile-box">
        <span><UserCheck /> <strong>Estatura base:</strong> 170 cm</span>
        <span><strong>Tallas confirmadas:</strong> Slim S · Relaxed XS · Regular/Polos/Capas S</span>
        <span><strong>Pantalón:</strong> caída limpia con quiebre ligero, sin doblez</span>
      </div>
      {(Object.keys(measurements) as (keyof Body)[]).map((k) => {
        const [label, min, max] = measurements[k]
        return (
          <label className="range" key={k}>
            <span className="row">
              {label}
              <b>{draft[k]} cm</b>
            </span>
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              value={draft[k]}
              onChange={(e) => measure({ ...draft, [k]: +e.target.value })}
            />
          </label>
        )
      })}
      <div className="actions">
        <button className="link push" type="button" onClick={() => measure(defaultBody)}>
          Restablecer
        </button>
        <button className="primary">Aplicar</button>
      </div>
    </form>
  )

  const inspectingMeta = inspecting ? getCatalogMeta(baseCatalog, inspecting.id) : undefined
  const inspectingOwned = inspecting ? ownedIds.has(inspecting.id) : true
  const inspectingEntry = inspecting ? baseCatalog?.allEntries?.[inspecting.id] : undefined
  const inspectingImpact = inspecting && !inspectingOwned ? computePurchaseImpact(inspecting, ownedPieces).summary : undefined

  return (
    <main className={`${full ? 'fullscreen' : ''} split-${mobileSplit}`}>
      <header className="app-header">
        <span className="brand">
          <img src={`${import.meta.env.BASE_URL}hanger.svg`} alt="" />
          ClosetMax
        </span>

        <nav className="desktop-nav" aria-label="Secciones">
          <button aria-pressed={page === 'closet'} onClick={() => changePage('closet')}>
            Probador
            <i className="badge-count">{catalogItems.length}</i>
          </button>
          <button aria-pressed={page === 'saved'} onClick={() => changePage('saved')}>
            Mis outfits
            {data.saved.length > 0 && <i className="badge-count">{data.saved.length}</i>}
          </button>
        </nav>

        <div className="header-actions">
          {!isStandalone && (
            <button
              className="outline install-btn"
              onClick={triggerInstall}
              title="Instalar ClosetMax como app en tu teléfono"
            >
              <Smartphone />
              <span>App móvil</span>
            </button>
          )}
          <button
            className="outline"
            onClick={() => {
              measure(data.body)
              modal('body')
            }}
          >
            <Ruler />
            <span>Mis tallas</span>
          </button>
          <button className="primary" disabled={!order.length} onClick={save}>
            <Bookmark />
            Guardar <span>outfit</span>
          </button>
        </div>
      </header>

      <div className="workspace">
        <section className="stage stage-editorial" aria-label="Probador editorial en persona de 170 cm">
          <PhotoStage
            ref={photoRef}
            worn={worn}
            catalog={baseCatalog}
            modularStack={modularStack}
            lastActionLabel={lastSwap}
            onStep={advance}
            onPause={() => play(false)}
            onInspect={(p) => setInspecting(p)}
            onJumpToPerson={baseCatalog ? jumpToHeroLookbook : undefined}
            onZoomChange={() => {}}
          />

          <div className="studio-actions">
            <button className="icon" title="Ayuda" aria-label="Ayuda" onClick={() => modal('help')}>
              <CircleHelp />
            </button>
            <button className="icon" title="Descargar captura" aria-label="Descargar captura" onClick={screenshot}>
              <Camera />
            </button>
            <button
              className="icon"
              title={full ? 'Salir de vista amplia' : 'Ampliar vista'}
              aria-label={full ? 'Salir de vista amplia' : 'Ampliar vista'}
              onClick={switchView}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>

          {/* Active worn layers rail with Lock button for Smart Shuffle */}
          <div className="stack">
            {order.map((p) => {
              const isWish = !ownedIds.has(p.id)
              const isLocked = Boolean(locked[p.slot])
              return (
                <div className={`layer-wrap ${isWish ? 'is-wish' : ''} ${isLocked ? 'is-locked' : ''}`} key={p.id}>
                  <button
                    className="layer"
                    aria-label={'Quitar ' + p.name}
                    title={`Quitar ${p.name}${isWish ? ' (Por comprar)' : ''}`}
                    onClick={() => select(p)}
                  >
                    <Thumbnail p={p} />
                    <X className="layer-remove" />
                  </button>
                  <button
                    type="button"
                    className={`layer-lock ${isLocked ? 'active' : ''}`}
                    aria-pressed={isLocked}
                    aria-label={isLocked ? `Desbloquear ${p.name}` : `Fijar ${p.name} al combinar al azar`}
                    title={isLocked ? 'Desbloquear prenda' : 'Fijar esta prenda al combinar al azar'}
                    onClick={() => toggleLock(p.slot)}
                  >
                    {isLocked ? <Lock /> : <Unlock />}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Bottom studio controls */}
          <div className="viewpad">
            <div className="zoom">
              <button className="icon" title="Alejar" aria-label="Alejar" onClick={() => photoRef.current?.zoomOut()}>
                <Minus />
              </button>
              <button className="icon" title="Acercar" aria-label="Acercar" onClick={() => photoRef.current?.zoomIn()}>
                <Plus />
              </button>
              <button className="icon" title="Restablecer vista" aria-label="Restablecer vista" onClick={() => photoRef.current?.reset()}>
                <RotateCcw />
              </button>
            </div>
            <div className="runway">
              <button
                className="icon"
                title="Outfit anterior"
                aria-label="Outfit anterior"
                disabled={!choices.length}
                onClick={() => advance(-1)}
              >
                <ChevronLeft />
              </button>
              <button className="autoplay" disabled={!choices.length} aria-pressed={playing} onClick={toggleShow}>
                {playing ? <Pause /> : <Play />}
                {playing ? 'Pausar' : 'Pasarela'}
              </button>
              <button
                className="icon"
                title="Siguiente outfit"
                aria-label="Siguiente outfit"
                disabled={!choices.length}
                onClick={() => advance(1)}
              >
                <ChevronRight />
              </button>
            </div>
            <button
              className={`shuffle icon ${lockedCount > 0 ? 'has-locks' : ''}`}
              title={
                lockedCount > 0
                  ? `Combinar al azar con tu ropa manteniendo ${lockedCount} fija(s)`
                  : 'Combinar al azar con tu clóset'
              }
              aria-label="Combinar al azar"
              disabled={!catalogItems.length}
              onClick={mix}
            >
              <Shuffle />
              {lockedCount > 0 && <i className="lock-count">{lockedCount}</i>}
            </button>
          </div>

          {wornUnowned.length > 0 ? (
            <div className="wish-tryon-banner" role="status">
              <ShoppingBag />
              <span>
                Incluye <b>{wornUnowned.length} por comprar</b>: {wornUnowned.map((p) => p.name).join(' + ')}
              </span>
              <button type="button" onClick={clearWornUnowned}>
                Quitar
              </button>
            </div>
          ) : (
            <div className="current" key={JSON.stringify(data.look)} aria-live="polite">
              <strong>{active?.name ?? (order.length ? order.map((p) => p.name).slice(0, 3).join(' + ') : 'Tu combinación')}</strong>
            </div>
          )}
        </section>

        <section className="panel" aria-label={page === 'closet' ? 'Catálogo unificado' : 'Outfits guardados'}>
          <button
            type="button"
            className="mobile-sheet-bar"
            onClick={cycleMobileSplit}
            aria-label="Cambiar tamaño del panel"
          >
            <span className="grabber-pill" aria-hidden="true" />
            <span className="grabber-label">
              {mobileSplit === 'focus-closet' ? (
                <>
                  <ChevronDown /> Ver probador
                </>
              ) : mobileSplit === 'focus-stage' ? (
                <>
                  <ChevronUp /> Subir catálogo
                </>
              ) : (
                <>
                  <ChevronUp /> Ampliar catálogo
                </>
              )}
            </span>
          </button>

          {page === 'closet' ? (
            <>
              <div className="panel-tools">
                <div className="row panel-head-row">
                  <div className="ownership-pills" role="group" aria-label="Filtrar por estado de propiedad">
                    <button
                      type="button"
                      aria-pressed={ownershipFilter === 'all'}
                      onClick={() => {
                        haptic(5)
                        setOwnershipFilter('all')
                      }}
                    >
                      Todas <em>{catalogItems.length}</em>
                    </button>
                    <button
                      type="button"
                      aria-pressed={ownershipFilter === 'owned'}
                      onClick={() => {
                        haptic(5)
                        setOwnershipFilter('owned')
                      }}
                    >
                      Mi clóset <em>{ownedCount}</em>
                    </button>
                    <button
                      type="button"
                      className="pill-wish"
                      aria-pressed={ownershipFilter === 'wishlist'}
                      onClick={() => {
                        haptic(5)
                        setOwnershipFilter('wishlist')
                      }}
                    >
                      Por comprar <em>{wishlistCount}</em>
                    </button>
                  </div>
                  <button className="outline add-piece-btn" onClick={() => pieceDialog()} title="Agregar prenda nueva">
                    <Plus />
                    <span>Nueva</span>
                  </button>
                </div>

                <div className="search-row">
                  <div className="search">
                    <Search />
                    <input
                      type="search"
                      aria-label="Buscar prendas"
                      value={search}
                      placeholder="Buscar prenda, corte, marca o color…"
                      onChange={(e) => query(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className={`outline filter-toggle-btn ${showFilters || activeFilterCount > 0 ? 'has-active' : ''}`}
                    aria-expanded={showFilters}
                    onClick={() => {
                      haptic(6)
                      setShowFilters((v) => !v)
                    }}
                  >
                    <SlidersHorizontal />
                    <span>Filtros</span>
                    {activeFilterCount > 0 && <i className="filter-dot">{activeFilterCount}</i>}
                  </button>
                </div>

                <div className="tabs" role="group" aria-label="Categorías">
                  {(['all', ...slots] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        haptic(5)
                        category(s)
                      }}
                      aria-pressed={s === filter}
                    >
                      {s === 'all' ? 'Todo' : s === 'outer' ? 'Capas' : labels[s]}
                    </button>
                  ))}
                </div>

                {/* Compact Sort + Instant Color Swatch Filter Strip */}
                <div className="toolbar-strip">
                  <div className="sort-bar" role="group" aria-label="Agrupar por">
                    {([
                      ['cut', 'Corte'],
                      ['color', 'Color'],
                      ['brand', 'Marca'],
                      ['status', 'Estado'],
                    ] as const).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={sortMode === m}
                        onClick={() => {
                          haptic(5)
                          setSortMode(m)
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {availableColors.length > 0 && (
                    <div className="color-dots" role="group" aria-label="Filtrar por color">
                      {availableColors.map((c) => {
                        const activeDot = colorFilter === c.key
                        return (
                          <button
                            key={c.key}
                            type="button"
                            className={`color-dot-btn ${activeDot ? 'is-selected' : ''}`}
                            aria-pressed={activeDot}
                            aria-label={`Color ${c.label}`}
                            title={activeDot ? `Quitar filtro ${c.label}` : `Filtrar: ${c.label}`}
                            onClick={() => {
                              haptic(5)
                              setColorFilter(activeDot ? '' : c.key)
                            }}
                          >
                            <i style={{ background: c.swatch }} />
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Expandable Combinable Cut & Brand Filters */}
                {showFilters && (
                  <div className="filter-drawer">
                    {availableCuts.length > 1 && (
                      <div className="filter-row">
                        <span className="filter-heading">Corte</span>
                        <div className="chip-list">
                          {availableCuts.map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              aria-pressed={cutFilter === c.key}
                              onClick={() => {
                                haptic(5)
                                setCutFilter((prev) => (prev === c.key ? '' : c.key))
                              }}
                            >
                              {c.label} <em>{c.count}</em>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {availableBrands.length > 1 && (
                      <div className="filter-row">
                        <span className="filter-heading">Marca</span>
                        <div className="chip-list">
                          {availableBrands.map((b) => (
                            <button
                              key={b.brand}
                              type="button"
                              aria-pressed={brandFilter === b.brand}
                              onClick={() => {
                                haptic(5)
                                setBrandFilter((prev) => (prev === b.brand ? '' : b.brand))
                              }}
                            >
                              {b.brand} <em>{b.count}</em>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {activeFilterCount > 0 && (
                      <button type="button" className="link clear-filters-btn" onClick={clearFilters}>
                        Limpiar filtros ({activeFilterCount})
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="scroll" ref={panelRef}>
                <div className="closet-groups">
                  {groupedItems.map((group) => (
                    <section className="closet-group" key={group.key}>
                      <header className="group-head">
                        <span className="group-title">
                          {group.swatch && <i className="group-swatch" style={{ background: group.swatch }} />}
                          {group.label}
                        </span>
                        <span className="group-count">{group.items.length}</span>
                      </header>
                      <div className="grid">
                        {group.items.map((p) => {
                          const on = data.look[p.slot] === p.id
                          const real = isRealPiece(p, baseCatalog)
                          const owned = ownedIds.has(p.id)
                          const meta = getCatalogMeta(baseCatalog, p.id)
                          const canToggleOwned = Boolean(baseCatalog?.allEntries?.[p.id])
                          const subParts = [p.brand, meta?.cutLabel, p.size].filter(Boolean)
                          return (
                            <article
                              className={`item ${real ? 'is-real' : ''} ${on ? 'is-worn' : ''} ${owned ? 'is-owned' : 'is-wish'}`}
                              key={p.id}
                            >
                              <button
                                className="card"
                                aria-pressed={on}
                                title={[p.name, p.brand, meta?.cutLabel, p.size, owned ? 'En tu clóset' : 'Por comprar']
                                  .filter(Boolean)
                                  .join(' · ')}
                                onClick={() => select(p)}
                              >
                                <span className={`picture ${real ? 'picture-editorial' : ''}`}>
                                  <Thumbnail p={p} />
                                  {on && (
                                    <span className={`tick ${owned ? '' : 'is-wish'}`}>
                                      <Check />
                                    </span>
                                  )}
                                </span>
                                <span className="item-name">{p.name}</span>
                                <span className="item-sub">{subParts.join(' · ') || labels[p.slot]}</span>
                              </button>

                              {/* Direct 1-tap ownership status pill right on the card */}
                              {canToggleOwned && (
                                <button
                                  type="button"
                                  className={`status-pill ${owned ? 'owned' : 'wish'}`}
                                  aria-label={owned ? `Pasar ${p.name} a Por comprar` : `Marcar ${p.name} como Ya la tengo`}
                                  title={owned ? 'La tienes · Toca para pasar a Por comprar' : 'Por comprar · Toca si ya la tienes'}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleOwnership(p.id)
                                  }}
                                >
                                  {owned ? (
                                    <>
                                      <Check /> Tengo
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingBag /> Comprar
                                    </>
                                  )}
                                </button>
                              )}

                              <div className="item-tools">
                                {real && (
                                  <button
                                    className="inspect-btn icon"
                                    aria-label={'Ver ficha de ' + p.name}
                                    title="Ver detalle, materiales y tienda"
                                    onClick={() => {
                                      haptic(6)
                                      setInspecting(p)
                                    }}
                                  >
                                    <Eye />
                                  </button>
                                )}
                                <button className="more icon" aria-label={'Editar ' + p.name} onClick={() => pieceDialog(p)}>
                                  <Ellipsis />
                                </button>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                {!items.length && (
                  <div className="blank">
                    <h3>Sin coincidencias con estos filtros</h3>
                    <p>Prueba quitando un filtro de color, corte o marca para ver todas tus prendas disponibles.</p>
                    <button
                      className="primary"
                      onClick={() => {
                        setOwnershipFilter('all')
                        category('all')
                        clearFilters()
                      }}
                    >
                      Mostrar todo ({catalogItems.length})
                    </button>
                  </div>
                )}

                <div className="catalog-foot">
                  <span className="foot-summary">
                    {ownedCount} en clóset · {wishlistCount} por comprar
                  </span>
                  <button className="link" onClick={() => modal('data')}>
                    <Database />
                    Mis datos
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="panel-tools">
                <div className="row">
                  <h1>Mis outfits</h1>
                  <button className="outline" onClick={() => modal('data')}>
                    <Database />
                    Mis datos
                  </button>
                </div>
                <div className="tabs" role="group" aria-label="Tipo de outfit guardado">
                  {([
                    ['all', `Todos (${savedAnnotated.length})`],
                    ['owned', `Con mi ropa (${savedAnnotated.filter((x) => !x.missing.length).length})`],
                    ['planned', `Planeados (${savedAnnotated.filter((x) => x.missing.length > 0).length})`],
                  ] as const).map(([k, lbl]) => (
                    <button key={k} aria-pressed={savedFilter === k} onClick={() => setSavedFilter(k)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="scroll saved-list">
                {!filteredSaved.length && (
                  <div className="blank">
                    <Bookmark />
                    <h3>{data.saved.length ? 'Sin outfits en este filtro' : 'Guarda tu primera combinación'}</h3>
                    <p>
                      Arma cualquier look con tu ropa —o mezclando piezas de <b>Por comprar</b> para planear tu siguiente compra— y guárdalo aquí.
                    </p>
                    <button className="primary" disabled={!order.length} onClick={save}>
                      Guardar outfit actual
                    </button>
                  </div>
                )}
                {filteredSaved.map(({ outfit: o, pieces, missing }) => (
                  <div className="saved" key={o.id}>
                    <div className="saved-main">
                      <button
                        className="load-look"
                        aria-pressed={same(o.look, data.look)}
                        onClick={() => {
                          haptic(8)
                          play(false)
                          choose(o.look)
                          highlight(o.id)
                          setMobileSplit('focus-stage')
                        }}
                      >
                        {o.preview ? (
                          <img alt="" src={o.preview} />
                        ) : (
                          <span className="fallback">
                            <Bookmark />
                          </span>
                        )}
                        <span>
                          <b>{o.name}</b>
                          {same(o.look, data.look) && <Check />}
                          <span className={`saved-state ${missing.length ? 'is-planned' : 'is-owned'}`}>
                            {missing.length ? `Falta comprar (${missing.length})` : 'Listo en tu clóset'}
                          </span>
                          <small>{pieces.map((p) => p.name).join(' · ')}</small>
                          <em>{selectedId === o.id && same(o.look, data.look) ? 'En el probador' : 'Probar outfit'}</em>
                        </span>
                      </button>
                      {missing.length > 0 && missing.some((m) => m.source) && (
                        <div className="saved-missing-links">
                          {missing.map((m) =>
                            m.source ? (
                              <a key={m.id} href={m.source} target="_blank" rel="noreferrer">
                                <ExternalLink /> {m.brand ? `${m.brand} · ` : ''}{m.name}
                              </a>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      className="icon"
                      title="Editar outfit"
                      aria-label={'Editar ' + o.name}
                      onClick={() => {
                        pick(o)
                        name(o.name)
                        modal('outfit')
                      }}
                    >
                      <Pencil />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Native-feel Mobile Bottom Tab Bar (4 clean tabs) */}
      <nav className="mobile-dock" aria-label="Navegación móvil">
        <button
          type="button"
          aria-pressed={page === 'closet' && mobileSplit !== 'focus-closet'}
          onClick={() => {
            haptic(6)
            show('closet')
            expand(false)
            setMobileSplit((prev) => (prev === 'balanced' ? 'focus-stage' : 'balanced'))
          }}
        >
          <UserCheck />
          <span>Probador</span>
        </button>
        <button
          type="button"
          aria-pressed={page === 'closet' && mobileSplit === 'focus-closet'}
          onClick={() => {
            haptic(6)
            show('closet')
            expand(false)
            setMobileSplit('focus-closet')
          }}
        >
          <Shirt />
          <span>Catálogo</span>
        </button>
        <button
          type="button"
          aria-pressed={page === 'saved'}
          onClick={() => changePage('saved')}
        >
          <Bookmark />
          <span>Outfits</span>
          {data.saved.length > 0 && <i className="dock-dot">{data.saved.length}</i>}
        </button>
        <button
          type="button"
          aria-pressed={dialog === 'install'}
          onClick={triggerInstall}
        >
          <Smartphone />
          <span>{isStandalone ? 'App' : 'Instalar'}</span>
        </button>
      </nav>

      {storageError && (
        <div className="warning" role="alert">
          No se pudieron guardar los cambios en este navegador. Descarga un respaldo desde Mis datos.
        </div>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}

      {inspecting && (
        <GarmentSheet
          piece={inspecting}
          meta={inspectingMeta}
          isWorn={data.look[inspecting.slot] === inspecting.id}
          isOwned={inspectingOwned}
          priority={inspectingEntry?.wishlistItem.priority}
          impactSummary={inspectingImpact}
          onToggleWear={() => select(inspecting)}
          onToggleOwned={inspectingEntry ? () => toggleOwnership(inspecting.id) : undefined}
          onEdit={() => pieceDialog(inspecting)}
          onClose={() => setInspecting(null)}
        />
      )}

      {dialog === 'piece' && (
        <Editor
          close={close}
          piece={editing}
          slot={filter === 'all' ? 'top' : filter}
          onSave={(p) => {
            set(savePiece(data, p))
            query('')
            category('all')
            close()
            notify('Prenda guardada y puesta')
          }}
          onDelete={(p) => {
            set(remove(data, p))
            close()
            notify('Prenda eliminada')
          }}
        />
      )}

      {dialog === 'body' && (
        <Modal title="Mis tallas y medidas" close={close}>
          {bodyForm}
        </Modal>
      )}

      {dialog === 'install' && (
        <Modal title="ClosetMax en tu teléfono" close={close}>
          {isStandalone ? (
            <div className="install-card ok">
              <Check />
              <div>
                <strong>Ya estás usando ClosetMax como app</strong>
                <p>Funciona a pantalla completa y guarda tus prendas y fotografías en caché local para abrir sin internet.</p>
              </div>
            </div>
          ) : (
            <>
              <p className="hint">
                ClosetMax está lista como aplicación instalable (PWA), 100 % local y sin APIs externas.
              </p>
              {installPrompt ? (
                <div className="actions data-actions">
                  <button className="primary" onClick={triggerInstall}>
                    <Smartphone /> Instalar ClosetMax ahora
                  </button>
                </div>
              ) : isIos ? (
                <ol className="help install-steps">
                  <li>Abre ClosetMax en <strong>Safari</strong> desde tu iPhone.</li>
                  <li>Toca el botón <strong>Compartir</strong> <Share className="inline-icon" /> en la barra inferior.</li>
                  <li>Elige <strong>«Agregar a pantalla de inicio»</strong> y confirma.</li>
                </ol>
              ) : (
                <ol className="help install-steps">
                  <li><strong>Android (Chrome):</strong> menú <code>⋮</code> → <strong>«Instalar aplicación»</strong>.</li>
                  <li><strong>iPhone (Safari):</strong> <strong>Compartir → Agregar a pantalla de inicio</strong>.</li>
                  <li><strong>URL actual:</strong> <code>{typeof window !== 'undefined' ? window.location.href : ''}</code></li>
                </ol>
              )}
            </>
          )}
          <div className="actions">
            <button type="button" className="outline push" onClick={shareApp}>
              <Share /> Compartir enlace
            </button>
            <button className="outline" onClick={close}>Entendido</button>
          </div>
        </Modal>
      )}

      {dialog === 'help' && (
        <Modal title="Cómo sacar el máximo a ClosetMax" close={close}>
          <ul className="help">
            <li>
              <strong>Catálogo unificado:</strong> prueba en 1 toque tanto tus prendas (<strong>Tengo</strong>) como candidatas de compra (<strong>Comprar</strong>) desde el mismo menú.
            </li>
            <li>
              <strong>Candado + Combinar al azar:</strong> toca el ícono de candado en la barra izquierda del probador para fijar una prenda (por ejemplo un pantalón de <em>Por comprar</em>) y girar al azar solo el resto de tu clóset real.
            </li>
            <li>
              <strong>Filtros combinables:</strong> mezcla categoría, color (bolitas), corte y marca, o agrupa por <strong>Corte / Color / Marca / Estado</strong>.
            </li>
            <li>
              <strong>Outfits planeados:</strong> guarda looks incluso si llevan prendas <em>Por comprar</em>; en <strong>Mis outfits</strong> te indica qué falta comprar con enlace directo a la tienda.
            </li>
          </ul>
          <button className="link" onClick={() => modal('data')}>
            <Database />
            Administrar mis datos
          </button>
        </Modal>
      )}

      {(dialog === 'save' || dialog === 'outfit') && (
        <Modal title={dialog === 'save' ? 'Guardar outfit' : 'Editar outfit'} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!rename.trim()) return
              const o: Outfit =
                dialog === 'outfit'
                  ? { ...selected!, name: rename.trim() }
                  : { id: selected?.id ?? crypto.randomUUID(), name: rename.trim(), look: data.look, preview: hero || undefined }
              set({ ...data, saved: [o, ...data.saved.filter((item) => item.id !== o.id)] })
              highlight(o.id)
              close()
              notify('Outfit guardado')
            }}
          >
            {dialog === 'save' && (
              <div className="save-preview">
                {hero && <img src={hero} alt="Vista previa del outfit" />}
                <div>
                  {order.map((p) => (
                    <span key={p.id}>
                      <i style={{ background: p.color }} />
                      {p.name}
                      {!ownedIds.has(p.id) && <em className="save-wish-tag">Por comprar</em>}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <label>
              Nombre del outfit
              <input
                autoFocus
                required
                maxLength={55}
                value={rename}
                onFocus={(e) => e.target.select()}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            {dialog === 'save' && selected && (
              <p className="hint">Ya guardaste esta combinación. Puedes actualizar el nombre y la captura.</p>
            )}
            <div className="actions">
              {dialog === 'outfit' && (
                <button
                  type="button"
                  className="danger push"
                  onClick={() => {
                    if (!confirm) {
                      ask(true)
                      return
                    }
                    set({ ...data, saved: data.saved.filter((o) => o.id !== selected?.id) })
                    close()
                    notify('Outfit eliminado')
                  }}
                >
                  <Trash2 />
                  {confirm ? 'Confirmar' : 'Eliminar'}
                </button>
              )}
              <button className="primary" disabled={!rename.trim()}>
                <Bookmark />
                {selected ? 'Actualizar' : 'Guardar'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === 'data' && (
        <Modal title="Mis datos" close={close}>
          <p className="hint">
            Tus {ownedCount} prendas propias, {wishlistCount} de Por comprar, medidas y {data.saved.length} outfits se guardan localmente en este dispositivo.
          </p>
          <div className="actions data-actions">
            <button className="primary" onClick={() => backup(data)}>
              <Download />
              Descargar respaldo
            </button>
            <label className="outline file">
              <Upload />
              Importar respaldo
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  if (f)
                    try {
                      warn('')
                      stage(validate(JSON.parse(await f.text())))
                    } catch {
                      stage(undefined)
                      warn('El archivo no es un respaldo válido de ClosetMax.')
                    }
                }}
              />
            </label>
            {Object.keys(overrides).length > 0 && (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  resetOwnership()
                  close()
                }}
              >
                <RotateCcw />
                Restablecer «Tengo / Por comprar» ({Object.keys(overrides).length})
              </button>
            )}
            <button
              type="button"
              className="outline"
              onClick={() => {
                setShowSamples((s) => !s)
                close()
              }}
            >
              {showSamples ? 'Ocultar prendas de muestra genéricas' : 'Mostrar prendas de muestra genéricas'}
            </button>
          </div>
          {restore && (
            <div className="confirm">
              <p>
                Se reemplazará tu clóset por {restore.items.length} prendas y {restore.saved.length} outfits.
              </p>
              <button
                className="primary"
                onClick={() => {
                  set(restore)
                  category('all')
                  query('')
                  close()
                  notify('Respaldo importado')
                }}
              >
                Reemplazar mi clóset
              </button>
            </div>
          )}
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
        </Modal>
      )}
    </main>
  )
}
