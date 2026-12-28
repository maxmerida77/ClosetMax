import {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  Plus,
  Minus,
  Search,
  Check,
  X,
  Bookmark,
  Ruler,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Pause,
  Play,
  Shuffle,
  Trash2,
  Download,
  Upload,
  Camera,
  CircleHelp,
  Database,
  Pencil,
  Eye,
  Smartphone,
  Share,
  UserCheck,
  ShoppingBag,
  ExternalLink,
  Lock,
  Unlock,
  SlidersHorizontal,
  MoreVertical,
  LayoutGrid,
  Layers,
  Info,
  Shirt,
  Undo2,
} from 'lucide-react'
import {
  defaultBody,
  labels,
  measurements,
  remove,
  same,
  savePiece,
  slots,
  toggle,
  validate,
  wear,
  type Body,
  type Closet,
  type Look,
  type Outfit,
  type Piece,
  type Slot,
} from './closet'
import {
  applyOwnership,
  buildDailyOwnedRunway,
  COLOR_FAMILIES,
  computeMinimalLabels,
  computePurchaseImpact,
  detectCategorySubgroup,
  detectColorFamily,
  getCatalogMeta,
  isOwnedPiece,
  isRealPiece,
  loadLastOwnedLook,
  resolveModularStack,
  saveLastOwnedLook,
  saveOwnershipOverrides,
  shortGarmentCue,
  type AntigravityCatalog,
  type OwnershipOverrides,
} from './antigravity'
import {
  buildProvisionalLookName,
  createOutfitSession,
  isLookOwned,
  popOverlay,
  pushOverlay,
  recordDirectLookChange,
  revalidateOutfitSession,
  shuffleWithLocks,
  stepOutfitSession,
  type OutfitSession,
  type OverlayLayer,
  type ScreenPage,
} from './navStack'
import { Editor, Modal, Thumbnail } from './Editor'
import { PhotoStage, type PhotoStageHandle } from './PhotoStage'
import { GarmentSheet } from './GarmentSheet'
import { backup, download, write } from './storage'

type ScopeMode = 'owned' | 'wishlist' | 'all'
type SavedFilter = 'all' | 'owned' | 'planned'
type CollectionOrder = 'color' | 'brand' | 'cut' | 'name'
type CollectionGroupMode = 'cut' | 'color' | 'brand'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const rackOrder: Slot[] = ['top', 'pants', 'shoes', 'outer']
const slotTitles: Record<Slot, string> = {
  top: 'Playeras',
  pants: 'Pantalones',
  shoes: 'Calzado',
  outer: 'Capas',
}
const slotAddLabel: Record<Slot, string> = {
  top: 'Playera',
  pants: 'Pantalón',
  shoes: 'Calzado',
  outer: 'Capa',
}

const haptic = (ms = 8) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms)
    } catch {
      /* noop */
    }
  }
}

function HangerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.5 6.5a2.5 2.5 0 1 1 3.7 2.2Q12 9.4 12 11l9.5 6q1.7 2-1 2h-17q-2.6 0-1-2l9.5-6" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="5" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </svg>
  )
}

function OutfitsStackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="6" width="14" height="15" rx="2.8" />
      <path d="M8 3h10a3 3 0 0 1 3 3v10" />
    </svg>
  )
}

function BookmarkNavIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 20.3V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15.3a.5.5 0 0 1-.8.4L12 16.5l-6.2 4.2a.5.5 0 0 1-.8-.4Z" />
    </svg>
  )
}

const FOCUSABLE_SEL =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'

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
  const [overrides, setOverrides] = useState<OwnershipOverrides>(() =>
    Object.keys(initialOverrides).length ? initialOverrides : start.ownership ?? {}
  )
  const catalog = useMemo(
    () => (baseCatalog ? applyOwnership(baseCatalog, overrides) : null),
    [baseCatalog, overrides]
  )

  const [data, set] = useState<Closet>(() => ({
    ...start,
    lastOwnedLook: start.lastOwnedLook ?? loadLastOwnedLook(),
  }))
  const dataRef = useRef(data)
  dataRef.current = data

  // Screen & overlay stack (completely independent from outfit history!)
  // Empty stack = Probador (default opening screen per master prompt!)
  const [overlayStack, setOverlayStack] = useState<OverlayLayer[]>([])
  const overlayStackRef = useRef(overlayStack)
  overlayStackRef.current = overlayStack
  const historyDepthRef = useRef(0)
  const ignorePopRef = useRef(0)

  // Collection state (Phase 2 & 3 — opens on "Mi clóset" by default!)
  const [scope, setScope] = useState<ScopeMode>('owned')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, query] = useState('')
  const [colorFilter, setColorFilter] = useState('')
  const [cutFilter, setCutFilter] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [orderMode, setOrderMode] = useState<CollectionOrder>('color')
  const [groupMode, setGroupMode] = useState<CollectionGroupMode>('cut')
  const [showSamples, setShowSamples] = useState(false)
  const [savedFilter, setSavedFilter] = useState<SavedFilter>('all')

  // Remember exact vertical + horizontal scroll positions per closet view key
  const positionsRef = useRef<Record<string, { y: number; rows: Record<string, number> }>>({})
  const closetScrollRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const altsRailRef = useRef<HTMLDivElement>(null)
  const modalSheetRef = useRef<HTMLDivElement>(null)
  const modalTriggerRef = useRef<HTMLElement | null>(null)
  const rackHeadDragRef = useRef<{ y: number; x: number; id: number } | null>(null)

  // Stage & interactive states
  const [locked, setLocked] = useState<Partial<Record<Slot, boolean>>>({})
  const [viewMode, setViewMode] = useState<'person' | 'board'>('person')
  const [playing, play] = useState(false)
  const [isZoomed, setIsZoomed] = useState(false)
  const [barDragPx, setBarDragPx] = useState<number | null>(null)
  const [closedOuterHint, setClosedOuterHint] = useState(false)
  const [focusedPieceId, setFocusedPieceId] = useState('')
  const [moreExpanded, setMoreExpanded] = useState(false)
  const [closetOrigin, setClosetOrigin] = useState<{
    fromCloset: boolean
    catSlot: Slot | null
  }>({ fromCloset: false, catSlot: null })

  // Save state, reliability, retry & undo protection (P1-5)
  const [toast, setToast] = useState<{
    text: string
    undoId?: string
    retryId?: string
    isError?: boolean
  } | null>(null)
  const [savePulse, setSavePulse] = useState(0)
  const [pendingSaveIds, setPendingSaveIds] = useState<Set<string>>(() => new Set())
  const [failedSaveId, setFailedSaveId] = useState<string | null>(null)
  const undoneIdsRef = useRef<Set<string>>(new Set())
  const toastTimerRef = useRef<number | null>(null)
  const centerGuardUntilRef = useRef(0)

  // Dialog & editor transient states
  const [storageError, storageFail] = useState(readFailed)
  const [editing, edit] = useState<Piece>()
  const [selectedOutfit, pickOutfit] = useState<Outfit>()
  const [draftBody, measure] = useState(data.body)
  const [rename, setRename] = useState('')
  const [restore, stageRestore] = useState<Closet>()
  const [problem, warn] = useState('')
  const [confirmDelete, askConfirm] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isStandalone, setIsStandalone] = useState(false)

  const photoRef = useRef<PhotoStageHandle>(null)
  const persisted = useRef<Closet | undefined>(undefined)
  const serial = useRef<Promise<boolean>>(Promise.resolve(true))

  const isIos = useMemo(
    () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent),
    []
  )
  const isSamsungInternet = useMemo(
    () => typeof navigator !== 'undefined' && /SamsungBrowser/i.test(navigator.userAgent),
    []
  )

  const showToast = useCallback(
    (text: string, opts?: { undoId?: string; retryId?: string; isError?: boolean; duration?: number }) => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      setToast({ text, undoId: opts?.undoId, retryId: opts?.retryId, isError: opts?.isError })
      const ms = opts?.duration ?? (opts?.retryId ? 6000 : opts?.undoId ? 3200 : 2400)
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null
        setToast(null)
      }, ms)
    },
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
      showToast('ClosetMax instalada en tu dispositivo')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [showToast])

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Android Back / browser popstate sync (zero phantom entries!)
  useEffect(() => {
    const onPopState = () => {
      if (ignorePopRef.current > 0) {
        ignorePopRef.current -= 1
        return
      }
      if (historyDepthRef.current > 0) historyDepthRef.current -= 1
      setOverlayStack((prev) => popOverlay(prev))
      setMoreExpanded(false)
      askConfirm(false)
      stageRestore(undefined)
      warn('')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Snapshot closet scroll positions before navigating away
  const closetPosKey = useCallback(
    (sMode: ScopeMode, cat: Slot | null, sOpen: boolean) => `${sMode}-${cat ?? 'all'}-${Number(sOpen)}`,
    []
  )

  const rememberClosetPosition = useCallback((cat: Slot | null) => {
    const el = closetScrollRef.current
    if (!el) return
    const rows: Record<string, number> = {}
    el.querySelectorAll<HTMLElement>('[data-row]').forEach((node) => {
      if (node.dataset.row) rows[node.dataset.row] = node.scrollLeft
    })
    positionsRef.current[closetPosKey(scope, cat, searchOpen)] = { y: el.scrollTop, rows }
  }, [scope, searchOpen, closetPosKey])

  const openOverlay = useCallback((layer: OverlayLayer) => {
    play(false)
    setOverlayStack((prev) => {
      const next = pushOverlay(prev, layer)
      if (next.length > prev.length) {
        historyDepthRef.current += 1
        try {
          window.history.pushState({ cmDepth: historyDepthRef.current }, '')
        } catch {
          /* sandbox fallback */
        }
      }
      return next
    })
  }, [])

  const replaceTopOverlay = useCallback((layer: OverlayLayer) => {
    play(false)
    setMoreExpanded(false)
    askConfirm(false)
    stageRestore(undefined)
    warn('')
    setOverlayStack((prev) => {
      if (!prev.length) {
        historyDepthRef.current += 1
        try {
          window.history.pushState({ cmDepth: historyDepthRef.current }, '')
        } catch {
          /* sandbox fallback */
        }
        return [layer]
      }
      try {
        window.history.replaceState({ cmDepth: historyDepthRef.current }, '')
      } catch {
        /* sandbox fallback */
      }
      return [...prev.slice(0, -1), layer]
    })
  }, [])

  const stepBackOverlay = useCallback(() => {
    setMoreExpanded(false)
    askConfirm(false)
    stageRestore(undefined)
    warn('')
    setOverlayStack((prev) => {
      if (!prev.length) return prev
      if (historyDepthRef.current > 0) {
        historyDepthRef.current -= 1
        ignorePopRef.current += 1
        try {
          window.history.back()
        } catch {
          ignorePopRef.current = Math.max(0, ignorePopRef.current - 1)
        }
      }
      return popOverlay(prev)
    })
  }, [])

  const closeAllOverlays = useCallback(() => {
    setMoreExpanded(false)
    askConfirm(false)
    stageRestore(undefined)
    warn('')
    const depth = historyDepthRef.current
    if (depth > 0) {
      historyDepthRef.current = 0
      ignorePopRef.current += 1
      try {
        window.history.go(-depth)
      } catch {
        ignorePopRef.current = Math.max(0, ignorePopRef.current - 1)
      }
    }
    setOverlayStack([])
  }, [])

  // Derive active page, active closet category, quick tray, and modal states from overlayStack
  const topOverlay = overlayStack[overlayStack.length - 1]
  const moreOpen = topOverlay?.type === 'more'
  const scopeOpen = topOverlay?.type === 'scope'
  const filtersOpen = topOverlay?.type === 'filters'
  const activeDialog = topOverlay?.type === 'dialog' ? topOverlay.dialog : null
  const inspectingId = topOverlay?.type === 'sheet' ? topOverlay.pieceId : null

  const activeSurfaceLayer = useMemo(() => {
    for (let i = overlayStack.length - 1; i >= 0; i--) {
      const l = overlayStack[i]
      if (l.type === 'closet' || l.type === 'closet-cat' || l.type === 'saved' || l.type === 'rack' || l.type === 'alts') {
        return l
      }
    }
    return null
  }, [overlayStack])

  const page: ScreenPage =
    activeSurfaceLayer?.type === 'closet' || activeSurfaceLayer?.type === 'closet-cat'
      ? 'closet'
      : activeSurfaceLayer?.type === 'saved'
        ? 'saved'
        : 'stage'

  const activeCatSlot: Slot | null = activeSurfaceLayer?.type === 'closet-cat' ? activeSurfaceLayer.slot : null
  const rackMode: '' | 'all' | Slot =
    page === 'stage'
      ? activeSurfaceLayer?.type === 'rack'
        ? 'all'
        : activeSurfaceLayer?.type === 'alts'
          ? activeSurfaceLayer.slot
          : ''
      : ''
  const trayOpen = page === 'stage' && Boolean(rackMode)
  const anyModalOpen = Boolean(inspectingId || scopeOpen || filtersOpen || moreOpen || activeDialog)

  // Sync Samsung / Android status bar theme-color with active screen
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = page === 'stage' ? '#e6e3db' : '#fcfcfb'
  }, [page])

  // Restore exact scroll positions whenever returning to Clóset or a category
  useEffect(() => {
    if (page !== 'closet' || anyModalOpen) return
    const savedPos = positionsRef.current[closetPosKey(scope, activeCatSlot, searchOpen)]
    const el = closetScrollRef.current
    if (!el || !savedPos) return
    window.requestAnimationFrame(() => {
      el.scrollTop = savedPos.y
      el.querySelectorAll<HTMLElement>('[data-row]').forEach((node) => {
        const key = node.dataset.row
        if (key && savedPos.rows[key] != null) node.scrollLeft = savedPos.rows[key]
      })
    })
  }, [page, scope, activeCatSlot, searchOpen, anyModalOpen, closetPosKey])

  // P2 Fix: Auto-scroll selected item into visible center when opening category alternatives in Quick Tray
  useEffect(() => {
    if (!rackMode || rackMode === 'all') return
    const rail = altsRailRef.current
    if (!rail) return
    window.requestAnimationFrame(() => {
      const sel = rail.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!sel) return
      const target = sel.offsetLeft - rail.offsetLeft - (rail.clientWidth - sel.offsetWidth) / 2
      rail.scrollTo({ left: Math.max(0, target), behavior: 'auto' })
    })
  }, [rackMode])

  // P1 Accessibility Fix: Focus trap & focus restore for Scope, Filters, and More modal sheets
  useEffect(() => {
    const isLightSheet = scopeOpen || filtersOpen || moreOpen
    if (!isLightSheet) return
    modalTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const el = modalSheetRef.current
    const first = el?.querySelector<HTMLElement>(FOCUSABLE_SEL)
    first?.focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !el) return
      const focusables = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SEL)).filter(
        (node) => node.offsetParent !== null
      )
      if (!focusables.length) return
      const firstEl = focusables[0]
      const lastEl = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus({ preventScroll: true })
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus({ preventScroll: true })
      }
    }

    el?.addEventListener('keydown', onKeyDown)
    return () => {
      el?.removeEventListener('keydown', onKeyDown)
      const prev = modalTriggerRef.current
      if (prev && prev.isConnected) {
        window.requestAnimationFrame(() => prev.focus({ preventScroll: true }))
      }
    }
  }, [scopeOpen, filtersOpen, moreOpen])

  // Inventory & ownership
  const catalogItems = useMemo(
    () => data.items.filter((p) => showSamples || isRealPiece(p, baseCatalog) || p.sprite == null),
    [data.items, baseCatalog, showSamples]
  )

  const ownedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const p of catalogItems) {
      if (isOwnedPiece(p.id, baseCatalog, overrides)) ids.add(p.id)
    }
    return ids
  }, [catalogItems, baseCatalog, overrides])

  const ownedPieces = useMemo(() => catalogItems.filter((p) => ownedIds.has(p.id)), [catalogItems, ownedIds])
  const ownedCount = ownedPieces.length
  const wishlistCount = catalogItems.length - ownedCount

  // Phase 1: Separate Outfit History Engine (exact prev/next recovery + persisted lastOwned!)
  const ownedSignature = useMemo(() => ownedPieces.map((p) => p.id).join(','), [ownedPieces])

  const [outfitSession, setOutfitSession] = useState<OutfitSession>(() => {
    const deck = buildDailyOwnedRunway(catalog, ownedPieces, ownedIds, data.saved).map((o) => o.look)
    return createOutfitSession(deck, data.look, data.lastOwnedLook ?? loadLastOwnedLook(), ownedIds)
  })
  const outfitSessionRef = useRef(outfitSession)
  outfitSessionRef.current = outfitSession

  const lastOwnedSigRef = useRef(ownedSignature)
  useEffect(() => {
    if (lastOwnedSigRef.current === ownedSignature) return
    lastOwnedSigRef.current = ownedSignature
    const freshDeck = buildDailyOwnedRunway(catalog, ownedPieces, ownedIds, dataRef.current.saved).map((o) => o.look)
    setOutfitSession((old) => revalidateOutfitSession(old, freshDeck, dataRef.current.look, ownedIds))
  }, [ownedSignature, catalog, ownedPieces, ownedIds])

  // Persist lastOwnedLook whenever it updates to a valid owned combination
  useEffect(() => {
    const last = outfitSession.lastOwned
    if (!isLookOwned(last, ownedIds)) return
    saveLastOwnedLook(last)
    set((old) => (old.lastOwnedLook && same(old.lastOwnedLook, last) ? old : { ...old, lastOwnedLook: last }))
  }, [outfitSession.lastOwned, ownedIds])

  const worn = useMemo(() => wear(data.items, data.look), [data.items, data.look])
  const modularStack = useMemo(() => resolveModularStack(baseCatalog, data.look), [baseCatalog, data.look])
  const wornList = useMemo(
    () => (['outer', 'top', 'pants', 'shoes'] as const).map((s) => worn[s]).filter((p): p is Piece => Boolean(p)),
    [worn]
  )
  const wornUnowned = useMemo(() => wornList.filter((p) => !ownedIds.has(p.id)), [wornList, ownedIds])
  const isPlanLook = wornUnowned.length > 0

  const isCurrentSaved = useMemo(
    () => data.saved.some((o) => same(o.look, data.look) && o.id !== failedSaveId),
    [data.saved, data.look, failedSaveId]
  )
  const isCurrentSavePending = useMemo(
    () => data.saved.some((o) => same(o.look, data.look) && pendingSaveIds.has(o.id)),
    [data.saved, data.look, pendingSaveIds]
  )

  useEffect(() => {
    if (!modularStack?.outer || modularStack.outerStyle === 'open') {
      setClosedOuterHint(false)
    }
  }, [modularStack?.outer, modularStack?.outerStyle])

  const stageAriaLabel = useMemo(() => {
    if (!wornList.length) return 'Probador sin prendas seleccionadas'
    return `Outfit actual: ${wornList.map((p) => p.name).join(', ')}`
  }, [wornList])

  // Persist helper returning write success/failure so Save confirms ONLY after IndexedDB succeeds (P1-5)
  const persistCloset = useCallback(
    (next: Closet): Promise<boolean> => {
      if (readFailed) return Promise.resolve(false)
      const job = serial.current.then(async () => {
        try {
          await write(next, persisted.current)
          persisted.current = next
          storageFail(false)
          return true
        } catch {
          storageFail(true)
          return false
        }
      })
      serial.current = job
      return job
    },
    [readFailed]
  )

  useEffect(() => {
    const withMeta: Closet = {
      ...data,
      ownership: Object.keys(overrides).length ? overrides : undefined,
    }
    void persistCloset(withMeta)
  }, [data, overrides, persistCloset])

  // Apply direct look change (from Outfits, Clóset, single-piece edit, or shuffle) updating OutfitSession accurately!
  const applyDirectLook = useCallback(
    (nextLook: Look, focusId = '') => {
      const prevLook = dataRef.current.look
      const prevOwned = isLookOwned(prevLook, ownedIds)
      const nextOwned = isLookOwned(nextLook, ownedIds)
      setOutfitSession((old) => recordDirectLookChange(old, prevLook, nextLook, prevOwned, nextOwned))
      set((old) => ({ ...old, look: nextLook }))
      setFocusedPieceId(focusId)
    },
    [ownedIds]
  )

  // Step forward/back through OutfitSession (P1-1: exact recovery!)
  const stepRunway = useCallback(
    (dir: 1 | -1) => {
      haptic(6)
      const curLook = dataRef.current.look
      const res = stepOutfitSession(outfitSessionRef.current, curLook, ownedIds, dir)
      if (!res.look) return
      setOutfitSession(res.session)
      set((old) => ({ ...old, look: res.look! }))
      setFocusedPieceId('')
      setClosedOuterHint(false)
    },
    [ownedIds]
  )

  const stepRef = useRef(stepRunway)
  stepRef.current = stepRunway

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      if (!document.hidden) stepRef.current(1)
    }, 3600)
    return () => window.clearInterval(timer)
  }, [playing])

  // Reliable Storage-Confirmed Save + Retry + Undo Safety (P1-5)
  const persistSaveRecord = useCallback(
    async (recordId: string, snapLook: Look, snapWorn: Partial<Record<Slot, Piece>>) => {
      setPendingSaveIds((prev) => new Set(prev).add(recordId))
      const withLatest: Closet = {
        ...dataRef.current,
        ownership: Object.keys(overrides).length ? overrides : undefined,
      }
      const ok = await persistCloset(withLatest)
      setPendingSaveIds((prev) => {
        const next = new Set(prev)
        next.delete(recordId)
        return next
      })
      if (undoneIdsRef.current.has(recordId)) return

      if (!ok) {
        setFailedSaveId(recordId)
        showToast('No se pudo guardar', { retryId: recordId, isError: true })
        return
      }
      setFailedSaveId((cur) => (cur === recordId ? null : cur))
      showToast('Guardado', { undoId: recordId })

      // Capture thumbnail asynchronously for the exact visible look (including shoes in persona & Prendas!)
      const snapStack = resolveModularStack(baseCatalog, snapLook)
      const captureAsBoard = viewMode === 'board'
      try {
        const preview = await photoRef.current?.captureLook(snapWorn, snapStack, captureAsBoard, false)
        if (!preview || undoneIdsRef.current.has(recordId)) return
        set((old) => {
          if (!old.saved.some((o) => o.id === recordId)) return old
          return {
            ...old,
            saved: old.saved.map((o) => (o.id === recordId ? { ...o, preview } : o)),
          }
        })
      } catch {
        // Keep saved record intact even if thumbnail capture fails
      }
    },
    [overrides, persistCloset, showToast, baseCatalog, viewMode]
  )

  const quickSave = useCallback(() => {
    if (performance.now() < centerGuardUntilRef.current) return
    haptic(12)
    play(false)
    const snapData = dataRef.current
    const snapLook: Look = { ...snapData.look }
    const snapWorn = wear(snapData.items, snapLook)
    const snapPieces = Object.values(snapWorn).filter((p): p is Piece => Boolean(p))
    if (!snapPieces.length) {
      showToast('Elige al menos una prenda para guardar')
      return
    }

    // If this exact look previously failed to write, retry THAT same record instead of claiming duplicate!
    const existing = snapData.saved.find((o) => same(o.look, snapLook))
    if (existing) {
      if (existing.id === failedSaveId) {
        void persistSaveRecord(existing.id, snapLook, snapWorn)
        return
      }
      showToast('Ya está en Outfits')
      return
    }

    const newId = crypto.randomUUID()
    const provisionalName = buildProvisionalLookName(snapPieces, ownedIds)
    const newOutfit: Outfit = { id: newId, name: provisionalName, look: snapLook }
    undoneIdsRef.current.delete(newId)

    const nextCloset: Closet = { ...snapData, saved: [newOutfit, ...snapData.saved] }
    dataRef.current = nextCloset
    set(nextCloset)
    setSavePulse((n) => n + 1)

    void persistSaveRecord(newId, snapLook, snapWorn)
  }, [failedSaveId, ownedIds, persistSaveRecord, showToast])

  const undoSave = useCallback((undoId: string) => {
    haptic(8)
    undoneIdsRef.current.add(undoId)
    setFailedSaveId((cur) => (cur === undoId ? null : cur))
    setPendingSaveIds((prev) => {
      const next = new Set(prev)
      next.delete(undoId)
      return next
    })
    set((old) => ({ ...old, saved: old.saved.filter((o) => o.id !== undoId) }))
    setToast(null)
  }, [])

  const retrySave = useCallback(
    (retryId: string) => {
      const existing = dataRef.current.saved.find((o) => o.id === retryId)
      if (!existing) return
      const snapWorn = wear(dataRef.current.items, existing.look)
      void persistSaveRecord(retryId, existing.look, snapWorn)
    },
    [persistSaveRecord]
  )

  // Wear/swap a single garment cleanly (keeping tray open when swapping in tray; going to Probador when picked from Clóset!)
  const selectPiece = useCallback(
    (p: Piece, opts?: { allowToggleOff?: boolean; revealStage?: boolean }) => {
      haptic(8)
      play(false)
      const curLook = dataRef.current.look
      const wasOn = curLook[p.slot] === p.id
      if (wasOn && !opts?.allowToggleOff) {
        if (opts?.revealStage) {
          rememberClosetPosition(activeCatSlot)
          setClosetOrigin({ fromCloset: true, catSlot: activeCatSlot })
          setFocusedPieceId(p.id)
          centerGuardUntilRef.current = performance.now() + 260
          closeAllOverlays()
        }
        return
      }

      const nextLook = toggle(curLook, p)
      applyDirectLook(nextLook, wasOn ? '' : p.id)

      if (wasOn && locked[p.slot]) {
        setLocked((prev) => ({ ...prev, [p.slot]: false }))
      }

      // If user picked a top while wearing a closed outer, keep BOTH & offer temporary view without outer
      if (p.slot === 'top' && !wasOn && nextLook.outer) {
        const outerMeta = getCatalogMeta(baseCatalog, nextLook.outer)
        if (outerMeta?.outerStyle !== 'open') {
          setClosedOuterHint(true)
        }
      }

      if (opts?.revealStage) {
        rememberClosetPosition(activeCatSlot)
        setClosetOrigin({ fromCloset: page === 'closet', catSlot: activeCatSlot })
        centerGuardUntilRef.current = performance.now() + 260
        closeAllOverlays()
      }
    },
    [activeCatSlot, applyDirectLook, baseCatalog, closeAllOverlays, locked, page, rememberClosetPosition]
  )

  const removeSlot = useCallback(
    (slot: Slot) => {
      haptic(6)
      play(false)
      const cur = dataRef.current.look
      if (!cur[slot]) return
      const next = { ...cur }
      delete next[slot]
      applyDirectLook(next, '')
      setLocked((prev) => (prev[slot] ? { ...prev, [slot]: false } : prev))
      if (slot === 'outer') setClosedOuterHint(false)
    },
    [applyDirectLook]
  )

  const toggleLock = useCallback(
    (slot: Slot) => {
      haptic(6)
      setLocked((prev) => {
        const nextVal = !prev[slot]
        showToast(nextVal ? 'Prenda fijada' : 'Prenda desbloqueada')
        return { ...prev, [slot]: nextVal }
      })
    },
    [showToast]
  )

  // Strict Owned-Only Smart Shuffle (P1-4)
  const mixSmart = useCallback(() => {
    haptic(12)
    play(false)
    const res = shuffleWithLocks(dataRef.current.look, locked, ownedPieces)
    if (res.allLocked) {
      showToast('Todas las prendas están fijas')
      return
    }
    if (res.changed) {
      applyDirectLook(res.look, '')
      setClosedOuterHint(false)
    } else if (ownedPieces.length === 0) {
      showToast('No hay prendas propias para mezclar')
    } else {
      stepRunway(1)
    }
  }, [locked, ownedPieces, showToast, applyDirectLook, stepRunway])

  const returnToOwnedLook = useCallback(() => {
    haptic(8)
    play(false)
    const last = outfitSessionRef.current.lastOwned
    if (isLookOwned(last, ownedIds)) {
      set((old) => ({ ...old, look: { ...last } }))
      setFocusedPieceId('')
      setClosedOuterHint(false)
      showToast('De vuelta a tu look')
      return
    }
    const deckFirst = outfitSessionRef.current.deck[0]
    if (deckFirst && isLookOwned(deckFirst, ownedIds)) {
      set((old) => ({ ...old, look: { ...deckFirst } }))
      setFocusedPieceId('')
      showToast('De vuelta a tu clóset')
      return
    }
    const cleaned: Look = {}
    for (const s of slots) {
      const id = dataRef.current.look[s]
      if (id && ownedIds.has(id)) cleaned[s] = id
    }
    set((old) => ({ ...old, look: cleaned }))
    setFocusedPieceId('')
    showToast('De vuelta a tu clóset')
  }, [ownedIds, showToast])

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
      showToast(target === 'owned' ? `En tu clóset · ${entry.meta.name}` : `Por comprar · ${entry.meta.name}`)
    },
    [baseCatalog, overrides, showToast]
  )

  const resetOwnership = useCallback(() => {
    if (!baseCatalog) return
    haptic(10)
    saveOwnershipOverrides({})
    setOverrides({})
    showToast('Propiedad restablecida')
  }, [baseCatalog, showToast])

  async function screenshot() {
    haptic(10)
    const snapLook = dataRef.current.look
    const snapWorn = wear(dataRef.current.items, snapLook)
    const snapStack = resolveModularStack(baseCatalog, snapLook)
    const url = photoRef.current ? await photoRef.current.captureLook(snapWorn, snapStack, viewMode === 'board', true) : ''
    if (url) {
      download(url, `ClosetMax-${Date.now().toString().slice(-4)}.png`)
      showToast('Captura guardada')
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
          text: 'Mira mi clóset digital y probador en 170 cm:',
          url,
        })
        return
      } catch {
        /* fallback */
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      showToast('Enlace copiado')
    } catch {
      showToast(url)
    }
  }

  async function triggerInstall() {
    if (!installPrompt) {
      openOverlay({ type: 'dialog', dialog: 'install' })
      return
    }
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') setInstallPrompt(null)
  }

  // Navigation helpers for Contextual Floating Bottom Capsule (Phase 2)
  const goCloset = useCallback(() => {
    haptic(6)
    play(false)
    if (page === 'closet') {
      if (activeCatSlot || searchOpen) {
        rememberClosetPosition(activeCatSlot)
        if (searchOpen) {
          setSearchOpen(false)
          query('')
        } else {
          stepBackOverlay()
        }
      } else {
        closetScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      }
      return
    }
    if (page === 'saved') {
      if (closetOrigin.fromCloset && closetOrigin.catSlot) {
        replaceTopOverlay({ type: 'closet', returnTo: 'stage' })
        openOverlay({ type: 'closet-cat', slot: closetOrigin.catSlot })
      } else {
        replaceTopOverlay({ type: 'closet', returnTo: 'stage' })
      }
    } else if (closetOrigin.fromCloset && closetOrigin.catSlot) {
      // Restore directly into the exact category the user came from!
      openOverlay({ type: 'closet', returnTo: 'stage' })
      openOverlay({ type: 'closet-cat', slot: closetOrigin.catSlot })
    } else {
      openOverlay({ type: 'closet', returnTo: 'stage' })
    }
  }, [page, activeCatSlot, searchOpen, closetOrigin, rememberClosetPosition, stepBackOverlay, openOverlay, replaceTopOverlay])

  const goStage = useCallback(() => {
    haptic(6)
    if (page === 'closet') {
      rememberClosetPosition(activeCatSlot)
      setClosetOrigin({ fromCloset: true, catSlot: activeCatSlot })
    }
    // Prevent tap-through onto "Guardar" while center button swaps from "Probador" -> "Guardar"!
    centerGuardUntilRef.current = performance.now() + 260
    closeAllOverlays()
  }, [page, activeCatSlot, rememberClosetPosition, closeAllOverlays])

  const goSaved = useCallback(() => {
    haptic(6)
    play(false)
    if (page === 'saved') {
      closetScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (page === 'closet') {
      rememberClosetPosition(activeCatSlot)
      setClosetOrigin({ fromCloset: true, catSlot: activeCatSlot })
      replaceTopOverlay({ type: 'saved' })
    } else {
      openOverlay({ type: 'saved' })
    }
  }, [page, activeCatSlot, rememberClosetPosition, replaceTopOverlay, openOverlay])

  // Keyboard shortcuts for desktop accessibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Escape' && searchOpen && page === 'closet') {
          e.preventDefault()
          setSearchOpen(false)
          query('')
        }
        return
      }
      if (e.key === 'Escape') {
        if (overlayStackRef.current.length) {
          e.preventDefault()
          stepBackOverlay()
        } else if (playing) {
          play(false)
        } else if (isZoomed) {
          photoRef.current?.reset()
        }
        return
      }
      if (overlayStackRef.current.length) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        play(false)
        stepRunway(e.key === 'ArrowRight' ? 1 : -1)
      } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        play((p) => !p)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [stepBackOverlay, playing, isZoomed, stepRunway, searchOpen, page])

  // Quick Tray: horizontal alternatives for active slot + header drag-down gesture (P2)
  const activeAltsSlot: Slot = rackMode && rackMode !== 'all' ? rackMode : 'top'
  const altsForSlot = useMemo(() => {
    const inSlot = catalogItems.filter((p) => p.slot === activeAltsSlot)
    const ownedInSlot = inSlot.filter((p) => ownedIds.has(p.id))
    const wornInSlot = worn[activeAltsSlot]
    const list =
      wornInSlot && !ownedIds.has(wornInSlot.id)
        ? [wornInSlot, ...ownedInSlot]
        : ownedInSlot.length
          ? ownedInSlot
          : inSlot
    return [...list].sort((a, b) => {
      const oa = ownedIds.has(a.id) ? 0 : 1
      const ob = ownedIds.has(b.id) ? 0 : 1
      if (oa !== ob) return oa - ob
      const ca = detectCategorySubgroup(a, getCatalogMeta(baseCatalog, a.id)).rank
      const cb = detectCategorySubgroup(b, getCatalogMeta(baseCatalog, b.id)).rank
      if (ca !== cb) return ca - cb
      const fa = detectColorFamily(a, getCatalogMeta(baseCatalog, a.id)).rank
      const fb = detectColorFamily(b, getCatalogMeta(baseCatalog, b.id)).rank
      if (fa !== fb) return fa - fb
      return a.name.localeCompare(b.name, 'es')
    })
  }, [catalogItems, activeAltsSlot, ownedIds, worn, baseCatalog])

  const altsLabels = useMemo(() => computeMinimalLabels(altsForSlot, baseCatalog), [altsForSlot, baseCatalog])

  const handleRackHeadDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || (e.target as HTMLElement).closest('button')) return
    rackHeadDragRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handleRackHeadMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = rackHeadDragRef.current
    if (!start || start.id !== e.pointerId) return
    const dy = e.clientY - start.y
    const dx = e.clientX - start.x
    if (dy > 6 && dy > Math.abs(dx)) {
      setBarDragPx(Math.min(54, dy * 0.45))
    }
  }

  const handleRackHeadUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = rackHeadDragRef.current
    rackHeadDragRef.current = null
    setBarDragPx(null)
    if (!start || start.id !== e.pointerId) return
    const dy = e.clientY - start.y
    const dx = e.clientX - start.x
    if (dy > 28 && dy > Math.abs(dx)) {
      haptic(6)
      closeAllOverlays()
    }
  }

  // Full-Screen Collection Filtering & Grouping (Phases 2 & 3)
  const scopedCollectionItems = useMemo(
    () =>
      catalogItems.filter((p) => {
        if (scope === 'owned' && !ownedIds.has(p.id)) return false
        if (scope === 'wishlist' && ownedIds.has(p.id)) return false
        if (activeCatSlot && p.slot !== activeCatSlot) return false
        return true
      }),
    [catalogItems, scope, ownedIds, activeCatSlot]
  )

  const filterBrands = useMemo(
    () => Array.from(new Set(scopedCollectionItems.map((p) => p.brand.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es')),
    [scopedCollectionItems]
  )
  const filterCuts = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of scopedCollectionItems) {
      const g = detectCategorySubgroup(p, getCatalogMeta(baseCatalog, p.id))
      if (!map.has(g.label)) map.set(g.label, g.rank)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'es'))
      .map(([lbl]) => lbl)
  }, [scopedCollectionItems, baseCatalog])

  const filterColors = useMemo(() => {
    const setC = new Set<string>()
    for (const p of scopedCollectionItems) {
      setC.add(detectColorFamily(p, getCatalogMeta(baseCatalog, p.id)).key)
    }
    return COLOR_FAMILIES.filter((c) => setC.has(c.key))
  }, [scopedCollectionItems, baseCatalog])

  const hasActiveFilters = Boolean(
    brandFilter || cutFilter || colorFilter || orderMode !== 'color' || groupMode !== 'cut'
  )

  const visibleCollectionItems = useMemo(() => {
    const terms = normalize(search.trim()).split(/\s+/).filter(Boolean)
    const filtered = scopedCollectionItems.filter((p) => {
      const meta = getCatalogMeta(baseCatalog, p.id)
      if (brandFilter && p.brand.trim() !== brandFilter) return false
      if (cutFilter && detectCategorySubgroup(p, meta).label !== cutFilter) return false
      if (colorFilter && detectColorFamily(p, meta).key !== colorFilter) return false
      if (!terms.length) return true
      const hay = normalize(
        `${p.name} ${p.brand} ${p.size} ${labels[p.slot]} ${meta?.cutLabel ?? ''} ${meta?.colorName ?? ''} ${
          detectCategorySubgroup(p, meta).label
        } ${detectColorFamily(p, meta).label} ${p.slot === 'outer' ? 'sudadera hoodie chamarra rompevientos sueter' : ''}`
      )
      return terms.every((t) => hay.includes(t))
    })

    return [...filtered].sort((a, b) => {
      const ma = getCatalogMeta(baseCatalog, a.id)
      const mb = getCatalogMeta(baseCatalog, b.id)
      if (orderMode === 'brand') {
        const br = (a.brand || '').localeCompare(b.brand || '', 'es')
        if (br !== 0) return br
      } else if (orderMode === 'cut') {
        const cr = detectCategorySubgroup(a, ma).rank - detectCategorySubgroup(b, mb).rank
        if (cr !== 0) return cr
      } else if (orderMode === 'name') {
        return a.name.localeCompare(b.name, 'es')
      }
      // Default color order inside each group
      const fa = detectColorFamily(a, ma).rank
      const fb = detectColorFamily(b, mb).rank
      if (fa !== fb) return fa - fb
      return (a.brand || '').localeCompare(b.brand || '', 'es') || a.name.localeCompare(b.name, 'es')
    })
  }, [scopedCollectionItems, baseCatalog, brandFilter, cutFilter, colorFilter, search, orderMode])

  const isCompactOverview = !activeCatSlot && !searchOpen && !search.trim() && !hasActiveFilters

  const collectionGroups = useMemo(() => {
    if (isCompactOverview) {
      return rackOrder
        .map((slot) => ({
          key: slot,
          label: slotTitles[slot],
          slot,
          items: visibleCollectionItems.filter((p) => p.slot === slot),
        }))
        .filter((g) => g.items.length > 0)
    }

    const buckets = new Map<string, { label: string; rank: number; items: Piece[] }>()
    for (const p of visibleCollectionItems) {
      const meta = getCatalogMeta(baseCatalog, p.id)
      let key: string
      let label: string
      let rank: number
      if (groupMode === 'color') {
        const cf = detectColorFamily(p, meta)
        key = cf.key
        label = cf.label
        rank = cf.rank
      } else if (groupMode === 'brand') {
        const b = p.brand.trim() || 'Otros'
        key = `b-${b}`
        label = b
        rank = b === 'Otros' ? 99 : 0
      } else {
        const sg = detectCategorySubgroup(p, meta)
        const slotIdx = rackOrder.indexOf(p.slot)
        key = activeCatSlot ? sg.key : `${p.slot}-${sg.key}`
        label = activeCatSlot ? sg.label : `${slotTitles[p.slot]} · ${sg.label}`
        rank = (activeCatSlot ? 0 : slotIdx * 20) + sg.rank
      }
      const existing = buckets.get(key)
      if (existing) existing.items.push(p)
      else buckets.set(key, { label, rank, items: [p] })
    }
    return Array.from(buckets.entries())
      .sort((a, b) => a[1].rank - b[1].rank || a[1].label.localeCompare(b[1].label, 'es'))
      .map(([key, b]) => ({ key, label: b.label, slot: activeCatSlot, items: b.items }))
  }, [isCompactOverview, visibleCollectionItems, baseCatalog, groupMode, activeCatSlot])

  const clearAllFilters = () => {
    setBrandFilter('')
    setCutFilter('')
    setColorFilter('')
    setOrderMode('color')
    setGroupMode('cut')
    query('')
  }

  // Annotated saved outfits (no fake examples!)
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

  // Real pagination dots for daily owned runway
  const dotInfo = useMemo(() => {
    const total = outfitSession.deck.length
    if (total <= 1) return { count: 0, active: 0 }
    const count = Math.min(7, total)
    const idx = Math.max(0, Math.min(total - 1, outfitSession.deckIndex))
    const active = total <= 7 ? idx : Math.round((idx / (total - 1)) * (count - 1))
    return { count, active }
  }, [outfitSession.deck.length, outfitSession.deckIndex])

  const focusedPiece = focusedPieceId ? data.items.find((p) => p.id === focusedPieceId) ?? null : null
  const focusedMeta = focusedPiece ? getCatalogMeta(baseCatalog, focusedPiece.id) : undefined
  const focusedBrief = focusedPiece
    ? [focusedPiece.brand, shortGarmentCue(focusedPiece, focusedMeta), focusedPiece.size].filter(Boolean).join(' · ')
    : ''

  const inspectingPiece = inspectingId ? data.items.find((p) => p.id === inspectingId) ?? null : null
  const inspectingMeta = inspectingPiece ? getCatalogMeta(baseCatalog, inspectingPiece.id) : undefined
  const inspectingOwned = inspectingPiece ? ownedIds.has(inspectingPiece.id) : true
  const inspectingEntry = inspectingPiece ? baseCatalog?.allEntries?.[inspectingPiece.id] : undefined
  const inspectingImpact =
    inspectingPiece && !inspectingOwned ? computePurchaseImpact(inspectingPiece, ownedPieces).summary : undefined

  const activeAltsPiece = worn[activeAltsSlot]
  const activeAltsLocked = Boolean(locked[activeAltsSlot])

  const hasStageMod =
    page === 'stage' &&
    !trayOpen &&
    Boolean(isPlanLook || closedOuterHint || isZoomed || playing || focusedPiece)

  const dockStyle =
    barDragPx !== null && page === 'stage'
      ? { transform: `translate3d(0, ${barDragPx}px, 0)`, transition: 'none' }
      : undefined

  const scrollRowBy = (rowKey: string, dir: 1 | -1) => {
    const row = closetScrollRef.current?.querySelector<HTMLElement>(`[data-row="${rowKey}"]`)
    if (!row) return
    row.scrollBy({ left: dir * Math.max(220, row.clientWidth * 0.72), behavior: 'smooth' })
  }

  const scopeTitle = scope === 'owned' ? 'Mi clóset' : scope === 'wishlist' ? 'Por comprar' : 'Todas'

  return (
    <div
      className={`cm-app page-${page} ${trayOpen ? 'is-tray-open' : ''} ${
        rackMode && rackMode !== 'all' ? 'is-alts-open' : ''
      } ${hasStageMod ? 'has-stage-mod' : ''} ${toast ? 'has-toast' : ''}`}
    >
      {/* Main View Container (inert whenever a modal/sheet is open for true focus trapping!) */}
      <main className="cm-view" aria-hidden={anyModalOpen || undefined} inert={anyModalOpen || undefined}>
        {page === 'stage' ? (
          <div className="cm-stage-shell">
            <PhotoStage
              ref={photoRef}
              worn={worn}
              catalog={baseCatalog}
              modularStack={modularStack}
              viewMode={viewMode}
              trayOpen={trayOpen}
              menuOpen={moreOpen}
              ariaLabel={stageAriaLabel}
              onStep={stepRunway}
              onQuickSave={quickSave}
              onSwipeUp={() => {
                if (!trayOpen) {
                  haptic(8)
                  openOverlay({ type: 'rack' })
                }
              }}
              onSwipeDown={() => {
                if (trayOpen) {
                  haptic(6)
                  closeAllOverlays()
                }
              }}
              onTapOutside={() => {
                if (moreOpen) stepBackOverlay()
                else if (trayOpen) closeAllOverlays()
              }}
              onDragBar={(px) => setBarDragPx(px)}
              onPause={() => play(false)}
              onInspect={(p) => openOverlay({ type: 'sheet', pieceId: p.id })}
              onZoomChange={setIsZoomed}
              onSwitchToPerson={() => setViewMode('person')}
            />

            {/* Minimal Symmetric Stage Header: Left = Ropa puesta, Center = ClosetMax / Planeado, Right = ⋮ */}
            <header className="cm-stage-head">
              <button
                type="button"
                className="cm-head-btn"
                aria-label="Prendas puestas"
                aria-expanded={trayOpen}
                onClick={() => {
                  haptic(8)
                  if (trayOpen) closeAllOverlays()
                  else openOverlay({ type: 'rack' })
                }}
              >
                <span className={`cm-glint-glass ${trayOpen ? 'active' : ''}`}>
                  <Shirt />
                </span>
              </button>

              <h1 className="cm-brand">{isPlanLook ? 'Planeado' : 'ClosetMax'}</h1>

              <button
                type="button"
                className="cm-head-btn"
                aria-label="Más opciones"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => {
                  haptic(6)
                  if (moreOpen) stepBackOverlay()
                  else openOverlay({ type: 'more' })
                }}
              >
                <span className="cm-glint-glass">
                  <MoreVertical />
                </span>
              </button>
            </header>

            {/* Accessible Prev / Next Outfit Buttons (both Desktop and Mobile!) */}
            {!trayOpen && outfitSession.deck.length > 1 && (
              <>
                <button
                  type="button"
                  className="cm-edge-arrow is-prev"
                  aria-label="Outfit anterior"
                  onClick={() => {
                    play(false)
                    stepRunway(-1)
                  }}
                >
                  <span className="cm-arrow-circle">
                    <ChevronLeft />
                  </span>
                </button>
                <button
                  type="button"
                  className="cm-edge-arrow is-next"
                  aria-label="Outfit siguiente"
                  onClick={() => {
                    play(false)
                    stepRunway(1)
                  }}
                >
                  <span className="cm-arrow-circle">
                    <ChevronRight />
                  </span>
                </button>
              </>
            )}

            {/* Contextual Thumb-Zone Pill above Floating Bar (NEVER covers shoes or head!) */}
            {hasStageMod && (
              <div className="cm-mod-strip">
                {isPlanLook ? (
                  <button
                    type="button"
                    className="cm-mod-pill"
                    onClick={returnToOwnedLook}
                    aria-label="Volver a mi look propio"
                  >
                    <Undo2 />
                    <span>Volver a mi look</span>
                  </button>
                ) : closedOuterHint && worn.outer ? (
                  <button type="button" className="cm-mod-pill" onClick={() => removeSlot('outer')}>
                    <Eye />
                    <span>Ver sin capa</span>
                  </button>
                ) : isZoomed ? (
                  <button type="button" className="cm-mod-pill" onClick={() => photoRef.current?.reset()}>
                    <RotateCcw />
                    <span>Restablecer zoom</span>
                  </button>
                ) : playing ? (
                  <button type="button" className="cm-mod-pill is-blue" onClick={() => play(false)}>
                    <Pause />
                    <span>Pausar pasarela</span>
                  </button>
                ) : focusedPiece ? (
                  <button
                    type="button"
                    className="cm-mod-pill"
                    aria-label={`Ver ficha de ${focusedPiece.name}`}
                    onClick={() => openOverlay({ type: 'sheet', pieceId: focusedPiece.id })}
                  >
                    <span>{focusedBrief || focusedPiece.name}</span>
                    <Info />
                  </button>
                ) : null}
              </div>
            )}

            {/* Real Runway Pagination Dots (hidden when tray open or contextual pill active) */}
            {!trayOpen && !hasStageMod && dotInfo.count > 1 && (
              <div className="cm-dots" aria-hidden="true">
                {Array.from({ length: dotInfo.count }).map((_, i) => (
                  <i key={i} className={i === dotInfo.active ? 'on' : ''} />
                ))}
              </div>
            )}
          </div>
        ) : page === 'closet' ? (
          /* ================================================================
             PHASE 2 & 3: FULL-SCREEN CLOSET (04-closet-completo.html)
             ================================================================ */
          <section className="mx-screen" aria-label={activeCatSlot ? slotTitles[activeCatSlot] : scopeTitle}>
            <header className="mx-head">
              {searchOpen ? (
                <>
                  <label className="mx-search">
                    <Search />
                    <input
                      ref={searchInputRef}
                      type="search"
                      aria-label="Buscar ropa"
                      placeholder="Buscar prenda, marca, color o corte"
                      value={search}
                      autoFocus
                      onChange={(e) => query(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="mx-head-ico"
                    aria-label="Cerrar búsqueda"
                    onClick={() => {
                      haptic(5)
                      setSearchOpen(false)
                      query('')
                    }}
                  >
                    <span className="mx-glint">
                      <X />
                    </span>
                  </button>
                </>
              ) : (
                <>
                  {activeCatSlot && (
                    <button
                      type="button"
                      className="mx-back-btn"
                      aria-label="Volver al clóset"
                      onClick={() => {
                        haptic(5)
                        rememberClosetPosition(activeCatSlot)
                        stepBackOverlay()
                      }}
                    >
                      <ChevronLeft />
                    </button>
                  )}
                  <h1 className="mx-title">
                    {activeCatSlot ? (
                      slotTitles[activeCatSlot]
                    ) : (
                      <button
                        type="button"
                        className="mx-scope-btn"
                        aria-haspopup="dialog"
                        aria-expanded={scopeOpen}
                        onClick={() => {
                          haptic(5)
                          openOverlay({ type: 'scope' })
                        }}
                      >
                        <span>{scopeTitle}</span>
                        <ChevronDown />
                      </button>
                    )}
                  </h1>
                  <button
                    type="button"
                    className="mx-head-ico"
                    aria-label="Buscar ropa"
                    onClick={() => {
                      haptic(5)
                      rememberClosetPosition(activeCatSlot)
                      setSearchOpen(true)
                    }}
                  >
                    <span className="mx-glint">
                      <Search />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="mx-head-ico"
                    aria-label="Filtros y orden"
                    aria-expanded={filtersOpen}
                    onClick={() => {
                      haptic(5)
                      openOverlay({ type: 'filters' })
                    }}
                  >
                    <span className={`mx-glint ${hasActiveFilters ? 'active' : ''}`}>
                      <SlidersHorizontal />
                    </span>
                  </button>
                </>
              )}
            </header>

            <div className="mx-scroll" ref={closetScrollRef}>
              {hasActiveFilters && (
                <div className="mx-active-filter-bar">
                  <span>
                    {[
                      brandFilter,
                      cutFilter,
                      colorFilter ? COLOR_FAMILIES.find((c) => c.key === colorFilter)?.label : '',
                      orderMode !== 'color' ? `Orden: ${orderMode}` : '',
                      groupMode !== 'cut' ? `Agrupado: ${groupMode}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button type="button" className="mx-link-btn" onClick={clearAllFilters}>
                    Limpiar
                  </button>
                </div>
              )}

              {collectionGroups.length === 0 ? (
                <div className="mx-empty">
                  <p>
                    {scopedCollectionItems.length === 0
                      ? scope === 'wishlist'
                        ? 'No tienes prendas pendientes por comprar.'
                        : 'Aún no hay prendas en esta colección.'
                      : 'Sin coincidencias con los filtros actuales.'}
                  </p>
                  {hasActiveFilters || search.trim() ? (
                    <button type="button" className="mx-primary-btn" onClick={clearAllFilters}>
                      Limpiar filtros
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="mx-primary-btn"
                      onClick={() => {
                        edit(undefined)
                        openOverlay({ type: 'dialog', dialog: 'piece' })
                      }}
                    >
                      <Plus /> Añadir prenda
                    </button>
                  )}
                </div>
              ) : (
                collectionGroups.map((group) => {
                  const rawDisambig = isCompactOverview ? {} : computeMinimalLabels(group.items, baseCatalog)
                  const isFilteredView = Boolean(search.trim() || colorFilter || brandFilter || cutFilter)
                  const disambig: Record<string, string> = { ...rawDisambig }
                  if (!isCompactOverview && isFilteredView) {
                    for (const p of group.items) {
                      if (!disambig[p.id]) {
                        const meta = getCatalogMeta(baseCatalog, p.id)
                        disambig[p.id] = p.brand || shortGarmentCue(p, meta)
                      }
                    }
                  }
                  const anyNamed = Object.values(disambig).some(Boolean)
                  return (
                    <section className="mx-group" key={group.key}>
                      <div className="mx-group-head">
                        {isCompactOverview && group.slot ? (
                          <button
                            type="button"
                            className="mx-label"
                            aria-label={`Ver ${group.label}, ${group.items.length}`}
                            onClick={() => {
                              haptic(5)
                              rememberClosetPosition(null)
                              openOverlay({ type: 'closet-cat', slot: group.slot! })
                            }}
                          >
                            <span>{group.label}</span>
                            <span className="mx-count">{group.items.length}</span>
                            <ChevronRight className="mx-label-arrow" />
                          </button>
                        ) : (
                          <h2 className="mx-label is-static">
                            <span>{group.label}</span>
                            <span className="mx-count">{group.items.length}</span>
                          </h2>
                        )}

                        {/* Desktop accessible horizontal scroll controls for overview rows */}
                        {isCompactOverview && group.items.length > 3 && (
                          <div className="mx-row-arrows">
                            <button
                              type="button"
                              aria-label={`Desplazar ${group.label} a la izquierda`}
                              onClick={() => scrollRowBy(group.key, -1)}
                            >
                              <ChevronLeft />
                            </button>
                            <button
                              type="button"
                              aria-label={`Desplazar ${group.label} a la derecha`}
                              onClick={() => scrollRowBy(group.key, 1)}
                            >
                              <ChevronRight />
                            </button>
                          </div>
                        )}
                      </div>

                      <div
                        data-row={group.key}
                        className={isCompactOverview ? 'mx-row' : `mx-grid ${anyNamed ? 'has-named' : ''}`}
                      >
                        {group.items.map((p) => {
                          const isOn = data.look[p.slot] === p.id
                          const briefTag = disambig[p.id] ?? ''
                          const fullAria = [p.brand, p.name, p.size ? `Talla ${p.size}` : '', isOn ? 'Puesta' : '']
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <div
                              className={`mx-tile-wrap ${anyNamed ? 'is-named' : ''}`}
                              key={p.id}
                              data-type={p.slot}
                            >
                              <button
                                type="button"
                                className={`mx-tile ${isOn ? 'is-on' : ''} ${briefTag ? 'named' : ''}`}
                                data-type={p.slot}
                                aria-label={fullAria}
                                aria-pressed={isOn}
                                onClick={() => selectPiece(p, { allowToggleOff: false, revealStage: true })}
                              >
                                <span className="mx-tile-img">
                                  <Thumbnail p={p} />
                                </span>
                                {isOn && (
                                  <span className="mx-check" aria-hidden="true">
                                    <Check />
                                  </span>
                                )}
                                {!ownedIds.has(p.id) && scope === 'all' && (
                                  <span className="mx-wish-dot" aria-label="Por comprar">
                                    <ShoppingBag />
                                  </span>
                                )}
                              </button>

                              {/* In category/search/filter grid: minimal distinguishing label opens GarmentSheet cleanly! */}
                              {!isCompactOverview && anyNamed && (
                                <button
                                  type="button"
                                  className={`mx-tile-caption ${briefTag ? '' : 'is-subtle'}`}
                                  aria-label={`Ver ficha de ${p.brand ? `${p.brand} ` : ''}${p.name}`}
                                  onClick={() => {
                                    haptic(5)
                                    rememberClosetPosition(activeCatSlot)
                                    openOverlay({ type: 'sheet', pieceId: p.id })
                                  }}
                                >
                                  <span>{briefTag || p.brand || 'Ficha'}</span>
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  )
                })
              )}
            </div>
            <div className="mx-dim" aria-hidden="true" />
          </section>
        ) : (
          /* ================================================================
             PHASE 2 & 3: FULL-SCREEN EDITORIAL OUTFITS GALLERY
             ================================================================ */
          <section className="mx-screen" aria-label="Outfits guardados">
            <header className="mx-head">
              <h1 className="mx-title">Outfits</h1>
            </header>

            <div className="mx-saved-tabs" role="group" aria-label="Filtrar outfits guardados">
              {([
                ['all', `Todos (${savedAnnotated.length})`],
                ['owned', `Con mi ropa (${savedAnnotated.filter((x) => !x.missing.length).length})`],
                ['planned', `Planeados (${savedAnnotated.filter((x) => x.missing.length > 0).length})`],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={savedFilter === k}
                  onClick={() => {
                    haptic(5)
                    setSavedFilter(k)
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="mx-scroll" ref={closetScrollRef}>
              {!filteredSaved.length ? (
                <div className="mx-empty">
                  <Bookmark />
                  <p>
                    {data.saved.length
                      ? 'No hay outfits en este filtro.'
                      : 'Aún no has guardado outfits. Haz doble toque en la foto o pulsa Guardar en el probador.'}
                  </p>
                  <button type="button" className="mx-primary-btn" onClick={goStage}>
                    Volver al probador
                  </button>
                </div>
              ) : (
                <div className="mx-saved-grid">
                  {filteredSaved.map(({ outfit: o, pieces, missing }) => {
                    const isActive = same(o.look, data.look)
                    const secondaryLine = missing.length
                      ? `Falta comprar (${missing.length})`
                      : pieces
                          .slice(0, 3)
                          .map((p) => shortGarmentCue(p, getCatalogMeta(baseCatalog, p.id)))
                          .join(' · ')
                    return (
                      <article className={`mx-saved-card ${isActive ? 'is-active' : ''}`} key={o.id}>
                        <button
                          type="button"
                          className="mx-saved-hit"
                          aria-pressed={isActive}
                          aria-label={`Vestir ${o.name}`}
                          onClick={() => {
                            haptic(8)
                            play(false)
                            applyDirectLook(o.look, '')
                            centerGuardUntilRef.current = performance.now() + 260
                            closeAllOverlays()
                          }}
                        >
                          <span className="mx-saved-preview">
                            {o.preview ? (
                              <img src={o.preview} alt="" />
                            ) : (
                              <span className="mx-saved-fallback">
                                <Bookmark />
                              </span>
                            )}
                            {isActive && (
                              <span className="mx-check" aria-hidden="true">
                                <Check />
                              </span>
                            )}
                          </span>
                          <span className="mx-saved-title">{o.name}</span>
                          <span className={`mx-saved-sub ${missing.length ? 'is-missing' : ''}`}>
                            {missing.length > 0 && <ShoppingBag />}
                            <span>{secondaryLine}</span>
                          </span>
                        </button>

                        <div className="mx-saved-foot">
                          <div className="mx-saved-links">
                            {missing.map((m) =>
                              m.source ? (
                                <a key={m.id} href={m.source} target="_blank" rel="noreferrer">
                                  <ExternalLink /> {m.brand || shortGarmentCue(m)}
                                </a>
                              ) : null
                            )}
                          </div>
                          <button
                            type="button"
                            className="mx-saved-edit"
                            aria-label={`Editar ${o.name}`}
                            title="Renombrar o eliminar"
                            onClick={() => {
                              pickOutfit(o)
                              setRename(o.name)
                              openOverlay({ type: 'dialog', dialog: 'outfit' })
                            }}
                          >
                            <Pencil />
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="mx-dim" aria-hidden="true" />
          </section>
        )}
      </main>

      {/* Top Floating Status Toast (Guardado · Deshacer / Reintentar — never covers clothes!) */}
      {toast && (
        <div className={`cm-toast ${toast.isError ? 'is-error' : ''}`} role="status" aria-live="polite">
          <span>{toast.text}</span>
          {toast.undoId && (
            <button type="button" onClick={() => undoSave(toast.undoId!)}>
              Deshacer
            </button>
          )}
          {toast.retryId && (
            <button type="button" onClick={() => retrySave(toast.retryId!)}>
              Reintentar
            </button>
          )}
        </div>
      )}

      {/* ================================================================
          SINGLE CONTEXTUAL FLOATING BOTTOM DOCK + QUICK TRAY MORPH
          ================================================================ */}
      <nav
        className={`mx-dock ${trayOpen ? 'expanded' : ''} ${rackMode && rackMode !== 'all' ? 'is-alts' : ''}`}
        style={dockStyle}
        aria-label={trayOpen ? 'Ropa en este outfit' : 'Navegación principal'}
        aria-hidden={anyModalOpen || undefined}
        inert={anyModalOpen || undefined}
      >
        {!trayOpen ? (
          <div className="mx-dock-nav">
            <button
              type="button"
              aria-current={page === 'closet' ? 'page' : undefined}
              onClick={goCloset}
            >
              <HangerIcon />
              <span>Clóset</span>
            </button>

            {page === 'stage' ? (
              <button
                type="button"
                key="center-save"
                className={isCurrentSaved ? 'is-saved' : ''}
                aria-pressed={isCurrentSaved}
                onClick={quickSave}
              >
                <span className={`cm-save-icon ${savePulse ? 'pulsing' : ''}`} key={savePulse}>
                  <BookmarkNavIcon />
                </span>
                <span>{isCurrentSavePending ? 'Guardando' : isCurrentSaved ? 'Guardado' : 'Guardar'}</span>
              </button>
            ) : (
              <button type="button" key="center-stage" onClick={goStage}>
                <PersonIcon />
                <span>Probador</span>
              </button>
            )}

            <button
              type="button"
              aria-current={page === 'saved' ? 'page' : undefined}
              onClick={goSaved}
            >
              <OutfitsStackIcon />
              <span>Outfits</span>
            </button>
          </div>
        ) : rackMode === 'all' ? (
          <div className="mx-tray-inner">
            <div
              className="mx-rack-head"
              onPointerDown={handleRackHeadDown}
              onPointerMove={handleRackHeadMove}
              onPointerUp={handleRackHeadUp}
              onPointerCancel={() => {
                rackHeadDragRef.current = null
                setBarDragPx(null)
              }}
            >
              <button type="button" aria-label="Cerrar" onClick={closeAllOverlays}>
                <X />
              </button>
              <span className="mx-rack-title">
                {isPlanLook ? (
                  <>
                    <span>Plan</span>
                    <button type="button" className="mx-rack-plan-back" onClick={returnToOwnedLook}>
                      Volver a mi look
                    </button>
                  </>
                ) : (
                  'En este outfit'
                )}
              </span>
              <button
                type="button"
                aria-label="Abrir clóset completo"
                onClick={() => {
                  haptic(5)
                  openOverlay({ type: 'closet', returnTo: 'rack' })
                }}
              >
                <LayoutGrid />
              </button>
            </div>
            <div className="mx-rack-slots">
              {rackOrder.map((slot) => {
                const piece = worn[slot]
                const isLockedSlot = Boolean(locked[slot])
                return (
                  <button
                    type="button"
                    key={slot}
                    className={`mx-rack-tile ${isLockedSlot ? 'is-locked' : ''}`}
                    data-type={slot}
                    aria-label={piece ? `${slotTitles[slot]}: ${piece.name}` : `Añadir ${slotAddLabel[slot]}`}
                    onClick={() => {
                      haptic(6)
                      openOverlay({ type: 'alts', slot })
                    }}
                  >
                    {piece ? (
                      <>
                        <span className="mx-rack-img">
                          <Thumbnail p={piece} />
                        </span>
                        {isLockedSlot && (
                          <span className="mx-lock-pip" aria-label="Fijada">
                            <Lock />
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="mx-rack-add">
                        <Plus />
                        <span>{slotAddLabel[slot]}</span>
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="mx-tray-inner is-alts">
            <div
              className="mx-rack-head"
              onPointerDown={handleRackHeadDown}
              onPointerMove={handleRackHeadMove}
              onPointerUp={handleRackHeadUp}
              onPointerCancel={() => {
                rackHeadDragRef.current = null
                setBarDragPx(null)
              }}
            >
              <button type="button" aria-label="Volver a En este outfit" onClick={stepBackOverlay}>
                <ChevronLeft />
              </button>
              <span className="mx-rack-title">
                {isPlanLook ? (
                  <>
                    <span>{slotTitles[activeAltsSlot]}</span>
                    <button type="button" className="mx-rack-plan-back" onClick={returnToOwnedLook}>
                      Volver a mi look
                    </button>
                  </>
                ) : (
                  slotTitles[activeAltsSlot]
                )}
              </span>
              <button
                type="button"
                aria-label={`Ver ${slotTitles[activeAltsSlot]} en el clóset`}
                onClick={() => {
                  haptic(5)
                  openOverlay({ type: 'closet-cat', slot: activeAltsSlot })
                }}
              >
                <LayoutGrid />
              </button>
            </div>

            <div
              className="mx-alts-rail"
              ref={altsRailRef}
              role="listbox"
              aria-label={`Elegir ${slotTitles[activeAltsSlot]}`}
            >
              {altsForSlot.map((p) => {
                const picked = data.look[activeAltsSlot] === p.id
                const meta = getCatalogMeta(baseCatalog, p.id)
                const shortTxt = altsLabels[p.id] || shortGarmentCue(p, meta)
                const fullAria = [p.brand, p.name, p.size ? `Talla ${p.size}` : ''].filter(Boolean).join(' · ')
                return (
                  <button
                    type="button"
                    key={p.id}
                    role="option"
                    aria-selected={picked}
                    aria-label={fullAria}
                    className={`mx-alt-card ${picked ? 'picked' : ''}`}
                    data-type={p.slot}
                    onClick={() => selectPiece(p, { allowToggleOff: false })}
                  >
                    <span className="mx-rack-img">
                      <Thumbnail p={p} />
                    </span>
                    <span className="mx-alt-label">{shortTxt}</span>
                    {picked && (
                      <span className="mx-check" aria-hidden="true">
                        <Check />
                      </span>
                    )}
                  </button>
                )
              })}
              {worn[activeAltsSlot] && (
                <button
                  type="button"
                  className="mx-alt-card is-remove"
                  aria-label={`Quitar ${slotAddLabel[activeAltsSlot]}`}
                  onClick={() => removeSlot(activeAltsSlot)}
                >
                  <span className="mx-rack-add">
                    <Minus />
                    <span>Quitar</span>
                  </span>
                </button>
              )}
            </div>

            {activeAltsPiece && (
              <div className="mx-alts-bar">
                <button
                  type="button"
                  className={`mx-act-btn ${activeAltsLocked ? 'active' : ''}`}
                  aria-pressed={activeAltsLocked}
                  onClick={() => toggleLock(activeAltsSlot)}
                >
                  {activeAltsLocked ? <Lock /> : <Unlock />}
                  <span>{activeAltsLocked ? 'Desbloquear' : 'Fijar'}</span>
                </button>
                <button
                  type="button"
                  className="mx-act-btn"
                  onClick={() => openOverlay({ type: 'sheet', pieceId: activeAltsPiece.id })}
                >
                  <Info />
                  <span>Ficha</span>
                </button>
                <button type="button" className="mx-act-btn" onClick={() => removeSlot(activeAltsSlot)}>
                  <X />
                  <span>Quitar</span>
                </button>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* ================================================================
          MODAL SHEETS (Focus-Trapped + Inert Background!)
          ================================================================ */}
      {/* 1. Overflow Menu (⋮) — 4 Frequent Actions + "Más" Group */}
      {moreOpen && (
        <div className="mx-overlay is-top-right" onClick={stepBackOverlay}>
          <aside
            className="cm-options"
            ref={modalSheetRef}
            role="menu"
            aria-label="Herramientas del probador"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                stepBackOverlay()
                play((p) => !p)
              }}
            >
              {playing ? <Pause /> : <Play />}
              <span>{playing ? 'Pausar pasarela' : 'Pasarela'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                stepBackOverlay()
                mixSmart()
              }}
            >
              <Shuffle />
              <span>Combinar al azar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                stepBackOverlay()
                setViewMode((v) => (v === 'person' ? 'board' : 'person'))
              }}
            >
              {viewMode === 'person' ? <Layers /> : <UserCheck />}
              <span>{viewMode === 'person' ? 'Vista de prendas' : 'Ver en persona'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                stepBackOverlay()
                void screenshot()
              }}
            >
              <Camera />
              <span>Guardar captura PNG</span>
            </button>

            <hr className="cm-menu-sep" />
            <button
              type="button"
              role="menuitem"
              aria-expanded={moreExpanded}
              onClick={() => setMoreExpanded((v) => !v)}
            >
              <ChevronDown className={moreExpanded ? 'rot-180' : ''} />
              <span>Más</span>
            </button>

            {moreExpanded && (
              <div className="cm-more-group">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    measure(data.body)
                    replaceTopOverlay({ type: 'dialog', dialog: 'body' })
                  }}
                >
                  <Ruler />
                  <span>Mis tallas y medidas</span>
                </button>
                {!isStandalone && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      if (installPrompt) {
                        stepBackOverlay()
                        void triggerInstall()
                      } else {
                        replaceTopOverlay({ type: 'dialog', dialog: 'install' })
                      }
                    }}
                  >
                    <Smartphone />
                    <span>Instalar app</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    stepBackOverlay()
                    void shareApp()
                  }}
                >
                  <Share />
                  <span>Compartir enlace</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => replaceTopOverlay({ type: 'dialog', dialog: 'data' })}
                >
                  <Database />
                  <span>Respaldos y datos</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => replaceTopOverlay({ type: 'dialog', dialog: 'help' })}
                >
                  <CircleHelp />
                  <span>Ayuda y gestos</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* 2. Collection Scope Sheet ("Mi clóset", "Por comprar", "Todas", "Añadir prenda") */}
      {scopeOpen && (
        <div className="mx-overlay" onClick={stepBackOverlay}>
          <div
            className="mx-sheet"
            ref={modalSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Colección"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-sheet-line">
              <h2>Colección</h2>
              <button type="button" className="icon-btn" aria-label="Cerrar" onClick={stepBackOverlay}>
                <X />
              </button>
            </div>
            {(
              [
                ['owned', 'Mi clóset', ownedCount, <HangerIcon key="h" />],
                ['wishlist', 'Por comprar', wishlistCount, <ShoppingBag key="b" />],
                ['all', 'Todas', catalogItems.length, <LayoutGrid key="g" />],
              ] as const
            ).map(([id, txt, cnt, iconEl]) => (
              <button
                key={id}
                type="button"
                className="mx-choice"
                aria-pressed={scope === id}
                onClick={() => {
                  haptic(5)
                  rememberClosetPosition(activeCatSlot)
                  setScope(id)
                  clearAllFilters()
                  stepBackOverlay()
                }}
              >
                {iconEl}
                <strong>
                  {txt} <em>{cnt}</em>
                </strong>
                {scope === id && <Check className="mx-choice-check" />}
              </button>
            ))}
            <hr className="cm-menu-sep" />
            <button
              type="button"
              className="mx-choice"
              onClick={() => {
                edit(undefined)
                replaceTopOverlay({ type: 'dialog', dialog: 'piece' })
              }}
            >
              <Plus />
              <strong>Añadir prenda</strong>
            </button>
          </div>
        </div>
      )}

      {/* 3. Filters, Sort & Grouping Sheet */}
      {filtersOpen && (
        <div className="mx-overlay" onClick={stepBackOverlay}>
          <div
            className="mx-sheet"
            ref={modalSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Filtros y orden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-sheet-line">
              <h2>Filtros y orden</h2>
              <button type="button" className="icon-btn" aria-label="Cerrar" onClick={stepBackOverlay}>
                <X />
              </button>
            </div>

            <div className="mx-fields">
              <label>
                Colección
                <select value={scope} onChange={(e) => setScope(e.target.value as ScopeMode)}>
                  <option value="owned">Mi clóset ({ownedCount})</option>
                  <option value="wishlist">Por comprar ({wishlistCount})</option>
                  <option value="all">Todas ({catalogItems.length})</option>
                </select>
              </label>

              <label>
                Color
                <select value={colorFilter} onChange={(e) => setColorFilter(e.target.value)}>
                  <option value="">Todos</option>
                  {filterColors.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Corte
                <select value={cutFilter} onChange={(e) => setCutFilter(e.target.value)}>
                  <option value="">Todos</option>
                  {filterCuts.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Marca
                <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
                  <option value="">Todas</option>
                  {filterBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Ordenar por
                <select value={orderMode} onChange={(e) => setOrderMode(e.target.value as CollectionOrder)}>
                  <option value="color">Color</option>
                  <option value="brand">Marca</option>
                  <option value="cut">Corte</option>
                  <option value="name">Nombre</option>
                </select>
              </label>

              <label>
                Agrupar por
                <select value={groupMode} onChange={(e) => setGroupMode(e.target.value as CollectionGroupMode)}>
                  <option value="cut">Corte</option>
                  <option value="color">Color</option>
                  <option value="brand">Marca</option>
                </select>
              </label>
            </div>

            <div className="mx-sheet-actions">
              <button
                type="button"
                className="mx-link-btn"
                onClick={() => {
                  clearAllFilters()
                  stepBackOverlay()
                }}
              >
                Limpiar
              </button>
              <button type="button" className="mx-primary-btn" onClick={stepBackOverlay}>
                Ver prendas ({visibleCollectionItems.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Garment Detail Sheet (Modal with Focus Trap!) */}
      {inspectingPiece && (
        <GarmentSheet
          piece={inspectingPiece}
          meta={inspectingMeta}
          isWorn={data.look[inspectingPiece.slot] === inspectingPiece.id}
          isOwned={inspectingOwned}
          isLocked={Boolean(locked[inspectingPiece.slot])}
          priority={inspectingEntry?.wishlistItem.priority}
          impactSummary={inspectingImpact}
          onTryOn={() => {
            const wasOn = data.look[inspectingPiece.slot] === inspectingPiece.id
            selectPiece(inspectingPiece, { allowToggleOff: true, revealStage: !wasOn })
            if (wasOn) stepBackOverlay()
          }}
          onToggleOwned={inspectingEntry ? () => toggleOwnership(inspectingPiece.id) : undefined}
          onToggleLock={() => toggleLock(inspectingPiece.slot)}
          onEdit={() => {
            edit(inspectingPiece)
            replaceTopOverlay({ type: 'dialog', dialog: 'piece' })
          }}
          onClose={stepBackOverlay}
        />
      )}

      {/* 5. Native Dialog Modals (Editor, Body, Install, Help, Outfit Edit, Data/Backups) */}
      {activeDialog === 'piece' && (
        <Editor
          close={stepBackOverlay}
          piece={editing}
          slot={activeCatSlot ?? 'top'}
          onSave={(p) => {
            const nextData = savePiece(data, p)
            set(nextData)
            applyDirectLook(nextData.look, p.id)
            setSearchOpen(false)
            query('')
            centerGuardUntilRef.current = performance.now() + 260
            closeAllOverlays()
            showToast('Prenda guardada y puesta')
          }}
          onDelete={(p) => {
            set(remove(data, p))
            stepBackOverlay()
            showToast('Prenda eliminada')
          }}
        />
      )}

      {activeDialog === 'body' && (
        <Modal title="Mis tallas y medidas" close={stepBackOverlay}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              set({ ...data, body: draftBody })
              stepBackOverlay()
              showToast('Medidas actualizadas')
            }}
          >
            <div className="size-profile-box">
              <span>
                <UserCheck /> <strong>Estatura base:</strong> 170 cm
              </span>
              <span>
                <strong>Tallas confirmadas:</strong> Slim S · Relaxed XS · Regular/Polos/Capas S
              </span>
              <span>
                <strong>Pantalón:</strong> caída limpia con quiebre ligero, sin doblez
              </span>
            </div>
            {(Object.keys(measurements) as (keyof Body)[]).map((k) => {
              const [label, min, max] = measurements[k]
              return (
                <label className="range" key={k}>
                  <span className="row">
                    {label}
                    <b>{draftBody[k]} cm</b>
                  </span>
                  <input
                    aria-label={label}
                    type="range"
                    min={min}
                    max={max}
                    value={draftBody[k]}
                    onChange={(e) => measure({ ...draftBody, [k]: +e.target.value })}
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
        </Modal>
      )}

      {activeDialog === 'install' && (
        <Modal title="Instalar ClosetMax" close={stepBackOverlay}>
          {isStandalone ? (
            <div className="install-card">
              <Check />
              <div>
                <strong>Ya estás usando ClosetMax como app</strong>
                <p>Funciona a pantalla completa y guarda tus prendas en caché local para abrir sin conexión.</p>
              </div>
            </div>
          ) : (
            <>
              <p className="hint">
                Instala ClosetMax en tu pantalla de inicio para abrirla con una mano, a pantalla completa y sin conexión.
              </p>
              {installPrompt ? (
                <div className="actions data-actions">
                  <button type="button" className="primary" onClick={triggerInstall}>
                    <Smartphone /> Instalar ClosetMax ahora
                  </button>
                </div>
              ) : isSamsungInternet ? (
                <ol className="help">
                  <li>Toca el menú <strong>≡</strong> en <strong>Samsung Internet</strong>.</li>
                  <li>Elige <strong>«Añadir página a» → «Pantalla de inicio»</strong>.</li>
                  <li>Confirma para abrirla como aplicación.</li>
                </ol>
              ) : isIos ? (
                <ol className="help">
                  <li>Abre ClosetMax en <strong>Safari</strong>.</li>
                  <li>Toca <strong>Compartir</strong> en la barra inferior.</li>
                  <li>Elige <strong>«Agregar a pantalla de inicio»</strong>.</li>
                </ol>
              ) : (
                <ol className="help">
                  <li><strong>Android (Chrome):</strong> menú <code>⋮</code> → <strong>«Instalar aplicación»</strong>.</li>
                  <li><strong>Samsung Internet:</strong> menú <code>≡</code> → <strong>«Añadir página a» → «Pantalla de inicio»</strong>.</li>
                  <li><strong>URL actual:</strong> <code>{typeof window !== 'undefined' ? window.location.href : ''}</code></li>
                </ol>
              )}
            </>
          )}
          <div className="actions">
            <button type="button" className="outline push" onClick={shareApp}>
              <Share /> Compartir
            </button>
            <button type="button" className="primary" onClick={stepBackOverlay}>
              Entendido
            </button>
          </div>
        </Modal>
      )}

      {activeDialog === 'help' && (
        <Modal title="Gestos y funciones" close={stepBackOverlay}>
          <ul className="help">
            <li><strong>Deslizar a los lados:</strong> recorre combinaciones con tu ropa propia y regresa exactamente a la anterior.</li>
            <li><strong>Doble toque o «Guardar»:</strong> guarda al instante el outfit visible sin formulario, con «Deshacer».</li>
            <li><strong>Tocar «Clóset» abajo:</strong> abre tu colección completa a pantalla completa y vuelve donde estabas.</li>
            <li><strong>Subir sobre la foto (o ícono superior):</strong> abre la tira rápida <em>En este outfit</em> para cambiar una sola prenda.</li>
            <li><strong>Pellizcar con dos dedos:</strong> acerca la tela y arrastra para inspeccionar detalles.</li>
          </ul>
          <div className="actions">
            <button
              type="button"
              className="link push"
              onClick={() => replaceTopOverlay({ type: 'dialog', dialog: 'data' })}
            >
              <Database /> Respaldos y datos
            </button>
            <button type="button" className="primary" onClick={stepBackOverlay}>
              Listo
            </button>
          </div>
        </Modal>
      )}

      {activeDialog === 'outfit' && selectedOutfit && (
        <Modal title="Editar outfit" close={stepBackOverlay}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!rename.trim()) return
              set((old) => ({
                ...old,
                saved: old.saved.map((o) => (o.id === selectedOutfit.id ? { ...o, name: rename.trim() } : o)),
              }))
              stepBackOverlay()
              showToast('Nombre actualizado')
            }}
          >
            <label>
              Nombre del outfit
              <input
                autoFocus
                required
                maxLength={55}
                value={rename}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setRename(e.target.value)}
              />
            </label>
            <div className="actions">
              <button
                type="button"
                className="danger push"
                onClick={() => {
                  if (!confirmDelete) {
                    askConfirm(true)
                    return
                  }
                  set((old) => ({ ...old, saved: old.saved.filter((o) => o.id !== selectedOutfit.id) }))
                  stepBackOverlay()
                  showToast('Outfit eliminado')
                }}
              >
                <Trash2 />
                {confirmDelete ? 'Confirmar eliminación' : 'Eliminar'}
              </button>
              <button className="primary" disabled={!rename.trim()}>
                <Check /> Guardar
              </button>
            </div>
          </form>
        </Modal>
      )}

      {activeDialog === 'data' && (
        <Modal title="Respaldos y datos" close={stepBackOverlay}>
          <p className="hint">
            Tus {ownedCount} prendas propias, {wishlistCount} por comprar, medidas y {data.saved.length} outfits se
            guardan localmente en este dispositivo.
          </p>
          <div className="actions data-actions">
            <button
              type="button"
              className="primary"
              onClick={() =>
                backup({
                  ...data,
                  ownership: { ...overrides },
                  lastOwnedLook: outfitSession.lastOwned,
                })
              }
            >
              <Download /> Descargar respaldo JSON
            </button>
            <label className="outline file">
              <Upload /> Importar respaldo JSON
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  if (f) {
                    try {
                      warn('')
                      stageRestore(validate(JSON.parse(await f.text())))
                    } catch {
                      stageRestore(undefined)
                      warn('El archivo no es un respaldo válido de ClosetMax.')
                    }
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
                  stepBackOverlay()
                }}
              >
                <RotateCcw /> Restablecer propiedad ({Object.keys(overrides).length})
              </button>
            )}
            <button
              type="button"
              className="outline"
              onClick={() => {
                setShowSamples((s) => !s)
                stepBackOverlay()
              }}
            >
              {showSamples ? 'Ocultar prendas de muestra' : 'Mostrar prendas de muestra'}
            </button>
          </div>
          {restore && (
            <div className="confirm">
              <p>
                Se reemplazará tu clóset por {restore.items.length} prendas, {restore.saved.length} outfits
                {restore.ownership ? ` y ${Object.keys(restore.ownership).length} ajustes de propiedad` : ''}.
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const restoredOverrides: OwnershipOverrides = restore.ownership ?? {}
                  saveOwnershipOverrides(restoredOverrides)
                  setOverrides(restoredOverrides)
                  if (restore.lastOwnedLook) saveLastOwnedLook(restore.lastOwnedLook)
                  set(restore)
                  const restoredOwnedIds = new Set(
                    restore.items
                      .filter((p) => isOwnedPiece(p.id, baseCatalog, restoredOverrides))
                      .map((p) => p.id)
                  )
                  const restoredOwnedPieces = restore.items.filter((p) => restoredOwnedIds.has(p.id))
                  const freshDeck = buildDailyOwnedRunway(
                    baseCatalog ? applyOwnership(baseCatalog, restoredOverrides) : null,
                    restoredOwnedPieces,
                    restoredOwnedIds,
                    restore.saved
                  ).map((o) => o.look)
                  setOutfitSession(
                    createOutfitSession(freshDeck, restore.look, restore.lastOwnedLook, restoredOwnedIds)
                  )
                  setSearchOpen(false)
                  query('')
                  stepBackOverlay()
                  showToast('Respaldo importado')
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

      {storageError && !toast && (
        <div className="cm-storage-alert" role="alert">
          No se pudieron guardar los cambios en este navegador. Descarga un respaldo en Respaldos y datos.
        </div>
      )}
    </div>
  )
}
