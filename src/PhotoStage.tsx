import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { FlipHorizontal2, Shirt, UserCheck } from 'lucide-react'
import { cuts, type Piece, type Slot, type Worn } from './closet'
import {
  getCatalogMeta,
  type AntigravityCatalog,
  type ModularStack,
  type RealGarmentMeta,
} from './antigravity'

const ASSET_BASE = import.meta.env.BASE_URL
const EDGE_GUARD = 24
const CLOTH_FADE_MS = 120

export type PhotoStageHandle = {
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
  flipSide: () => void
  captureLook: (targetWorn: Worn, targetStack?: ModularStack, forceBoard?: boolean, full?: boolean) => Promise<string>
}

type Props = {
  worn: Worn
  catalog: AntigravityCatalog | null
  modularStack?: ModularStack
  viewMode: 'person' | 'board'
  trayOpen: boolean
  menuOpen: boolean
  ariaLabel: string
  onStep: (dir: 1 | -1) => void
  onQuickSave: () => void
  onSwipeUp: () => void
  onSwipeDown: () => void
  onTapOutside: () => void
  onDragBar: (offsetPx: number | null) => void
  onPause: () => void
  onInspect: (piece: Piece) => void
  onZoomChange: (zoomed: boolean) => void
  onSwitchToPerson?: () => void
}

const decodedUrls = new Set<string>()

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

async function preloadAndDecode(src: string): Promise<void> {
  if (!src || decodedUrls.has(src)) return
  try {
    const img = await loadImg(src)
    if (typeof img.decode === 'function') {
      await img.decode().catch(() => {})
    }
    decodedUrls.add(src)
  } catch {
    // Allow swap even if decode fails
  }
}

function pieceImageUrl(piece: Piece, meta: RealGarmentMeta | undefined, side: 'front' | 'back'): string | null {
  if (meta) {
    return side === 'back' ? meta.backPhoto || meta.frontPhoto : meta.thumbnail || meta.frontPhoto
  }
  return piece.photo ?? null
}

function SpriteFallback({ piece }: { piece: Piece }) {
  if (piece.sprite != null) {
    const pos = piece.sprite % 9
    return (
      <span
        aria-hidden="true"
        className="board-sprite"
        style={{
          backgroundImage: piece.sprite < 9 ? `url(${ASSET_BASE}basics.webp)` : `url(${ASSET_BASE}catalog.webp)`,
          backgroundPosition: `${(pos % 3) * 50}% ${Math.floor(pos / 3) * 50}%`,
        }}
      />
    )
  }
  return <span className="board-swatch" style={{ background: piece.color }} />
}

type CommittedSlot = {
  curr: string
  prev: string
  gen: number
}

const emptySlot = (): CommittedSlot => ({ curr: '', prev: '', gen: 0 })

export const PhotoStage = forwardRef<PhotoStageHandle, Props>(function PhotoStage(
  {
    worn,
    catalog,
    modularStack,
    viewMode,
    trayOpen,
    menuOpen,
    ariaLabel,
    onStep,
    onQuickSave,
    onSwipeUp,
    onSwipeDown,
    onTapOutside,
    onDragBar,
    onPause,
    onInspect,
    onZoomChange,
    onSwitchToPerson,
  },
  ref
) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [draggingZoom, setDraggingZoom] = useState(false)

  // Atomic pre-decoded O(N) layer state (120ms direct crossfade ONLY on changed slots)
  const [layers, setLayers] = useState<Record<Slot, CommittedSlot>>(() => ({
    shoes: { curr: modularStack?.shoes ?? '', prev: '', gen: 0 },
    pants: { curr: modularStack?.pants ?? '', prev: '', gen: 0 },
    top: { curr: modularStack?.top ?? '', prev: '', gen: 0 },
    outer: { curr: modularStack?.outer ?? '', prev: '', gen: 0 },
  }))
  const [committedOuterStyle, setCommittedOuterStyle] = useState<'open' | 'closed' | undefined>(
    modularStack?.outerStyle
  )

  const reqIdRef = useRef(0)
  const committedUrlsRef = useRef<Record<Slot, string>>({
    shoes: modularStack?.shoes ?? '',
    pants: modularStack?.pants ?? '',
    top: modularStack?.top ?? '',
    outer: modularStack?.outer ?? '',
  })
  const cleanupTimerRef = useRef<number | null>(null)
  const backdropCanvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Gesture tracking refs
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map())
  const gestureStart = useRef<{
    x: number
    y: number
    axis: 'none' | 'x' | 'y'
    fromSideEdge: boolean
    fromBottomEdge: boolean
    moved: boolean
    wasMultiTouch: boolean
  } | null>(null)
  const lastTapRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const pinchDistRef = useRef<number>(0)
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  // Cancel any pending double-tap whenever tray, menu, zoom, or viewMode changes (P1-2)
  useEffect(() => {
    lastTapRef.current = null
  }, [trayOpen, menuOpen, viewMode])

  const activePieces = useMemo(
    () => (['outer', 'top', 'pants', 'shoes'] as const).map((s) => worn[s]).filter((p): p is Piece => Boolean(p)),
    [worn]
  )

  // Detect user-uploaded personal photo without a 170 cm layer so we never mislead with base clothing
  const personalUnlayeredPiece = useMemo(
    () =>
      activePieces.find((p) => {
        const meta = getCatalogMeta(catalog, p.id)
        return Boolean(p.photo && !meta?.personLayer && p.sprite == null)
      }),
    [activePieces, catalog]
  )

  const showPerson = Boolean(modularStack && viewMode === 'person' && !personalUnlayeredPiece)

  const hasAnyBack = useMemo(() => {
    if (showPerson) return false
    return activePieces.some((p) => {
      const m = getCatalogMeta(catalog, p.id)
      return Boolean(m && m.backPhoto && m.backPhoto !== m.frontPhoto)
    })
  }, [showPerson, activePieces, catalog])

  // Draw seamless edge-to-edge studio backdrop canvas (P3 fix: zero horizontal desktop stripes, zero 360x680 bottom band!)
  useEffect(() => {
    const baseSrc = modularStack?.basePerson ?? catalog?.basePerson
    if (!baseSrc) return
    let cancelled = false
    loadImg(baseSrc)
      .then((og) => {
        if (cancelled) return
        const canvas = backdropCanvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        // Canvas: 2592 x 2100; native 864x1152 centered at x=864, y=438
        const CX = 864
        const CY = 438
        const W = 864
        const H = 1152
        const HORIZON = Math.round(H * 0.878) // exact wall-to-floor meeting line
        ctx.clearRect(0, 0, 2592, 2100)

        // Sample average RGB from an offscreen copy of og so extended cyclorama matches studio lighting seamlessly
        const srcC = document.createElement('canvas')
        srcC.width = W
        srcC.height = H
        const srcCtx = srcC.getContext('2d')!
        srcCtx.drawImage(og, 0, 0, W, H)

        const sampleAvg = (sx: number, sy: number, sw: number, sh: number): string => {
          try {
            const d = srcCtx.getImageData(sx, sy, sw, sh).data
            let r = 0,
              g = 0,
              b = 0,
              n = 0
            for (let i = 0; i < d.length; i += 4) {
              r += d[i]
              g += d[i + 1]
              b += d[i + 2]
              n += 1
            }
            return n ? `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})` : '#e7e4dc'
          } catch {
            return '#e7e4dc'
          }
        }

        const wallTopL = sampleAvg(6, 16, 20, 48)
        const wallBotL = sampleAvg(6, HORIZON - 70, 20, 48)
        const wallTopR = sampleAvg(W - 26, 16, 20, 48)
        const wallBotR = sampleAvg(W - 26, HORIZON - 70, 20, 48)
        const floorTopL = sampleAvg(6, HORIZON + 8, 24, 24)
        const floorBotL = sampleAvg(6, H - 32, 24, 24)
        const floorTopR = sampleAvg(W - 30, HORIZON + 8, 24, 24)
        const floorBotR = sampleAvg(W - 30, H - 32, 24, 24)
        const floorMidBot = sampleAvg(Math.round(W * 0.35), H - 28, Math.round(W * 0.3), 24)

        // 1. Seamless Left Wall cyclorama gradient (zero horizontal scanlines!)
        const lwGrad = ctx.createLinearGradient(0, CY, 0, CY + HORIZON)
        lwGrad.addColorStop(0, wallTopL)
        lwGrad.addColorStop(1, wallBotL)
        ctx.fillStyle = lwGrad
        ctx.fillRect(0, 0, CX + 40, CY + HORIZON + 4)

        // 2. Seamless Right Wall cyclorama gradient
        const rwGrad = ctx.createLinearGradient(0, CY, 0, CY + HORIZON)
        rwGrad.addColorStop(0, wallTopR)
        rwGrad.addColorStop(1, wallBotR)
        ctx.fillStyle = rwGrad
        ctx.fillRect(CX + W - 40, 0, CX + 40, CY + HORIZON + 4)

        // 3. Center top wall extension (smooth blend between left & right top wall tones)
        const topMidGrad = ctx.createLinearGradient(CX, 0, CX + W, 0)
        topMidGrad.addColorStop(0, wallTopL)
        topMidGrad.addColorStop(1, wallTopR)
        ctx.fillStyle = topMidGrad
        ctx.fillRect(CX, 0, W, CY + 24)

        // 4. Seamless Left & Right concrete floor gradients (horizon down to y=2100 — ZERO vertical barcode stretch!)
        const lfGrad = ctx.createLinearGradient(0, CY + HORIZON, 0, 2100)
        lfGrad.addColorStop(0, floorTopL)
        lfGrad.addColorStop(0.24, floorBotL)
        lfGrad.addColorStop(1, floorMidBot)
        ctx.fillStyle = lfGrad
        ctx.fillRect(0, CY + HORIZON, CX + 40, 2100 - (CY + HORIZON))

        const rfGrad = ctx.createLinearGradient(0, CY + HORIZON, 0, 2100)
        rfGrad.addColorStop(0, floorTopR)
        rfGrad.addColorStop(0.24, floorBotR)
        rfGrad.addColorStop(1, floorMidBot)
        ctx.fillStyle = rfGrad
        ctx.fillRect(CX + W - 40, CY + HORIZON, CX + 40, 2100 - (CY + HORIZON))

        // 5. Center bottom floor continuation smoothly matching concrete tone down to y=2100
        const cfGrad = ctx.createLinearGradient(0, CY + H - 24, 0, 2100)
        cfGrad.addColorStop(0, floorMidBot)
        cfGrad.addColorStop(1, floorMidBot)
        ctx.fillStyle = cfGrad
        ctx.fillRect(CX, CY + H - 24, W, 2100 - (CY + H - 24))

        // Subtle soft horizon contact line across full width matching the real studio floor seam
        const seamGrad = ctx.createLinearGradient(0, CY + HORIZON - 2, 0, CY + HORIZON + 10)
        seamGrad.addColorStop(0, 'rgba(65, 58, 48, 0.14)')
        seamGrad.addColorStop(1, 'rgba(65, 58, 48, 0)')
        ctx.fillStyle = seamGrad
        ctx.fillRect(0, CY + HORIZON - 2, 2592, 12)

        // 6. Feather ONLY the outermost 38px left/right edges and outermost 24px top/bottom edges of og so it melts invisibly!
        srcCtx.globalCompositeOperation = 'destination-in'
        const hMask = srcCtx.createLinearGradient(0, 0, W, 0)
        hMask.addColorStop(0, 'rgba(0,0,0,0)')
        hMask.addColorStop(0.055, 'rgba(0,0,0,1)')
        hMask.addColorStop(0.945, 'rgba(0,0,0,1)')
        hMask.addColorStop(1, 'rgba(0,0,0,0)')
        srcCtx.fillStyle = hMask
        srcCtx.fillRect(0, 0, W, H)

        const vMask = srcCtx.createLinearGradient(0, 0, 0, H)
        vMask.addColorStop(0, 'rgba(0,0,0,0)')
        vMask.addColorStop(0.025, 'rgba(0,0,0,1)')
        vMask.addColorStop(0.97, 'rgba(0,0,0,1)')
        vMask.addColorStop(1, 'rgba(0,0,0,0)')
        srcCtx.fillStyle = vMask
        srcCtx.fillRect(0, 0, W, H)

        ctx.drawImage(srcC, CX, CY, W, H)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [modularStack?.basePerson, catalog?.basePerson, showPerson])

  // Atomic pre-decode and commit for 120ms direct garment/outfit transitions
  useEffect(() => {
    const nextUrls: Record<Slot, string> = {
      shoes: modularStack?.shoes ?? '',
      pants: modularStack?.pants ?? '',
      top: modularStack?.top ?? '',
      outer: modularStack?.outer ?? '',
    }
    const nextOuterStyle = modularStack?.outerStyle
    const reqId = ++reqIdRef.current

    const urlsToDecode = Object.values(nextUrls).filter((u) => Boolean(u && !decodedUrls.has(u)))

    const commit = () => {
      if (reqId !== reqIdRef.current) return
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current)
        cleanupTimerRef.current = null
      }

      const prevCommitted = committedUrlsRef.current
      const hadPrev = (['shoes', 'pants', 'top', 'outer'] as const).some(
        (s) => prevCommitted[s] !== nextUrls[s] && Boolean(prevCommitted[s])
      )
      committedUrlsRef.current = nextUrls

      setLayers((old) => {
        const updated = { ...old }
        for (const s of ['shoes', 'pants', 'top', 'outer'] as const) {
          if (old[s].curr !== nextUrls[s]) {
            updated[s] = {
              curr: nextUrls[s],
              prev: old[s].curr,
              gen: old[s].gen + 1,
            }
          }
        }
        return updated
      })
      setCommittedOuterStyle(nextOuterStyle)

      if (hadPrev) {
        const reduced =
          typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        cleanupTimerRef.current = window.setTimeout(() => {
          cleanupTimerRef.current = null
          setLayers((cur) => ({
            shoes: cur.shoes.prev ? { ...cur.shoes, prev: '' } : cur.shoes,
            pants: cur.pants.prev ? { ...cur.pants, prev: '' } : cur.pants,
            top: cur.top.prev ? { ...cur.top, prev: '' } : cur.top,
            outer: cur.outer.prev ? { ...cur.outer, prev: '' } : cur.outer,
          }))
        }, reduced ? 16 : CLOTH_FADE_MS + 20)
      }
    }

    if (!urlsToDecode.length) {
      commit()
    } else {
      void Promise.all(urlsToDecode.map(preloadAndDecode)).then(commit)
    }
  }, [modularStack?.shoes, modularStack?.pants, modularStack?.top, modularStack?.outer, modularStack?.outerStyle])

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) window.clearTimeout(cleanupTimerRef.current)
    }
  }, [])

  // Polite batched background decode of all WebP layers after initial paint (~18 KB each)
  useEffect(() => {
    if (!catalog) return
    let cancelled = false
    const urls = new Set<string>()
    if (catalog.basePerson) urls.add(catalog.basePerson)
    for (const e of Object.values(catalog.allEntries ?? {})) {
      if (e.meta.personLayer) urls.add(e.meta.personLayer)
    }
    for (const m of Object.values(catalog.byId)) {
      if (m.personLayer) urls.add(m.personLayer)
    }
    const queue = Array.from(urls)
    const startTimer = window.setTimeout(() => {
      let cursor = 0
      const pump = () => {
        if (cancelled) return
        const batch = queue.slice(cursor, cursor + 6)
        cursor += 6
        if (!batch.length) return
        void Promise.all(batch.map(preloadAndDecode)).then(() => {
          if (!cancelled && cursor < queue.length) {
            window.setTimeout(pump, 30)
          }
        })
      }
      pump()
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(startTimer)
    }
  }, [catalog])

  const lookKey = useMemo(() => activePieces.map((p) => p.id).join('|'), [activePieces])
  useEffect(() => {
    setSide('front')
  }, [lookKey])

  useEffect(() => {
    onZoomChange(zoom > 1.03)
  }, [zoom, onZoomChange])

  const clampZoom = (v: number) => Math.max(1, Math.min(2.6, v))

  const clampPan = (x: number, y: number, z: number) => {
    const el = containerRef.current
    if (!el || z <= 1.01) return { x: 0, y: 0 }
    const maxX = (el.clientWidth * (z - 1)) / 2
    const maxY = (el.clientHeight * (z - 1)) / 2
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    }
  }

  const topClipMode: 'none' | 'open-outer' | 'closed-outer' = layers.outer.curr
    ? committedOuterStyle === 'open'
      ? 'open-outer'
      : 'closed-outer'
    : 'none'

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () =>
        setZoom((z) => {
          onPause()
          const next = clampZoom(z * 1.32)
          setPan((p) => clampPan(p.x, p.y, next))
          return next
        }),
      zoomOut: () =>
        setZoom((z) => {
          onPause()
          const next = clampZoom(z / 1.32)
          setPan((p) => clampPan(p.x, p.y, next))
          return next
        }),
      reset: () => {
        onPause()
        setZoom(1)
        setPan({ x: 0, y: 0 })
        setSide('front')
      },
      flipSide: () => {
        onPause()
        if (hasAnyBack) setSide((s) => (s === 'front' ? 'back' : 'front'))
      },
      captureLook: async (targetWorn, targetStack, forceBoard = false, full = true) => {
        const W = full ? 864 : 360
        const H = full ? 1152 : 480
        const c = document.createElement('canvas')
        c.width = W
        c.height = H
        const ctx = c.getContext('2d')!

        const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.08, W * 0.5, H * 0.5, W * 0.85)
        grad.addColorStop(0, '#f3f1ec')
        grad.addColorStop(1, '#e6e3db')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, W, H)

        const targetHasPersonalUnlayered = Object.values(targetWorn).some((p) => {
          if (!p) return false
          const meta = getCatalogMeta(catalog, p.id)
          return Boolean(p.photo && !meta?.personLayer && p.sprite == null)
        })
        const renderAsPerson = Boolean(targetStack && !forceBoard && !targetHasPersonalUnlayered)

        try {
          if (renderAsPerson && targetStack) {
            const baseImg = await loadImg(targetStack.basePerson)
            ctx.drawImage(baseImg, 0, 0, W, H)
            if (targetStack.shoes) ctx.drawImage(await loadImg(targetStack.shoes), 0, 0, W, H)
            if (targetStack.pants) ctx.drawImage(await loadImg(targetStack.pants), 0, 0, W, H)
            if (targetStack.top) {
              const topImg = await loadImg(targetStack.top)
              ctx.save()
              if (targetStack.outer) {
                if (targetStack.outerStyle === 'open') {
                  ctx.beginPath()
                  ctx.rect(W * 0.415, H * 0.19, W * 0.17, H * 0.37)
                  ctx.clip()
                } else {
                  ctx.beginPath()
                  ctx.rect(W * 0.445, H * 0.19, W * 0.11, H * 0.07)
                  ctx.clip()
                }
              }
              ctx.drawImage(topImg, 0, 0, W, H)
              ctx.restore()
            }
            if (targetStack.outer) ctx.drawImage(await loadImg(targetStack.outer), 0, 0, W, H)
          } else {
            // Editorial flatlay capture: ALWAYS includes top, outer, pants, AND shoes!
            const drawSlot = async (piece: Piece | undefined, rx: number, ry: number, rw: number, rh: number) => {
              if (!piece) return
              const meta = getCatalogMeta(catalog, piece.id)
              const url = pieceImageUrl(piece, meta, side)
              if (!url) return
              const img = await loadImg(url)
              const sc = Math.min(rw / img.width, rh / img.height)
              const dw = img.width * sc
              const dh = img.height * sc
              ctx.save()
              ctx.shadowColor = 'rgba(20, 22, 26, 0.14)'
              ctx.shadowBlur = full ? 26 : 10
              ctx.shadowOffsetY = full ? 12 : 5
              ctx.drawImage(img, rx + (rw - dw) / 2, ry + (rh - dh) / 2, dw, dh)
              ctx.restore()
            }

            const hasBothUpper = Boolean(targetWorn.top && targetWorn.outer)
            const hasUpper = Boolean(targetWorn.top || targetWorn.outer)
            const hasPants = Boolean(targetWorn.pants)
            const hasShoes = Boolean(targetWorn.shoes)
            const hasLower = hasPants || hasShoes

            if (hasBothUpper) {
              await drawSlot(targetWorn.top, W * 0.05, H * 0.05, W * 0.44, hasLower ? H * 0.4 : H * 0.72)
              await drawSlot(targetWorn.outer, W * 0.46, H * 0.04, W * 0.48, hasLower ? H * 0.43 : H * 0.76)
            } else if (hasUpper) {
              await drawSlot(targetWorn.outer ?? targetWorn.top, W * 0.14, H * 0.05, W * 0.72, hasLower ? H * 0.42 : H * 0.8)
            }

            if (hasPants && hasShoes) {
              await drawSlot(targetWorn.pants, W * 0.08, hasUpper ? H * 0.47 : H * 0.1, W * 0.56, hasUpper ? H * 0.47 : H * 0.78)
              await drawSlot(targetWorn.shoes, W * 0.62, hasUpper ? H * 0.68 : H * 0.55, W * 0.33, H * 0.25)
            } else if (hasPants) {
              await drawSlot(targetWorn.pants, W * 0.16, hasUpper ? H * 0.47 : H * 0.08, W * 0.68, hasUpper ? H * 0.48 : H * 0.82)
            } else if (hasShoes) {
              await drawSlot(targetWorn.shoes, W * 0.2, hasUpper ? H * 0.55 : H * 0.25, W * 0.6, H * 0.36)
            }
          }
        } catch {
          // Graceful fallback
        }

        return c.toDataURL(full ? 'image/png' : 'image/webp', 0.88)
      },
    }),
    [catalog, side, hasAnyBack, onPause]
  )

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, a')) return
    onPause()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values())
      pinchDistRef.current = Math.hypot(a.x - b.x, a.y - b.y)
      lastTapRef.current = null
      onDragBar(null)
      if (gestureStart.current) gestureStart.current.wasMultiTouch = true
      setDraggingZoom(true)
      return
    }

    if (pointers.current.size === 1) {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 412
      const vh = typeof window !== 'undefined' ? window.innerHeight : 915
      gestureStart.current = {
        x: e.clientX,
        y: e.clientY,
        axis: 'none',
        fromSideEdge: e.clientX < EDGE_GUARD || e.clientX > vw - EDGE_GUARD,
        fromBottomEdge: e.clientY > vh - EDGE_GUARD,
        moved: false,
        wasMultiTouch: false,
      }
      panStartRef.current = { ...pan }
      if (zoom > 1.03) setDraggingZoom(true)
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values())
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinchDistRef.current > 0) {
        const ratio = dist / pinchDistRef.current
        setZoom((z) => {
          const next = clampZoom(z * ratio)
          setPan((p) => clampPan(p.x, p.y, next))
          return next
        })
      }
      pinchDistRef.current = dist
      return
    }

    const start = gestureStart.current
    if (!start || start.wasMultiTouch) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    const dist = Math.hypot(dx, dy)
    if (dist > 9) {
      start.moved = true
      lastTapRef.current = null
    }

    if (zoom > 1.03) {
      lastTapRef.current = null
      setPan(clampPan(panStartRef.current.x + dx, panStartRef.current.y + dy, zoom))
      return
    }

    if (start.axis === 'none' && dist > 9) {
      start.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'
    }

    // Smooth finger-follow on the floating bottom capsule for vertical drag
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (start.axis === 'y' && !start.fromBottomEdge && !reduced && !menuOpen) {
      const up = Math.min(56, Math.max(-48, start.y - e.clientY))
      onDragBar(-up * 0.34)
    }
  }

  const cancelGesture = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    onDragBar(null)
    if (pointers.current.size < 2) pinchDistRef.current = 0
    if (pointers.current.size === 0) {
      gestureStart.current = null
      lastTapRef.current = null
      setDraggingZoom(false)
    }
  }

  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = gestureStart.current
    const wasPinch = start?.wasMultiTouch || pointers.current.size > 1
    pointers.current.delete(e.pointerId)
    onDragBar(null)

    if (pointers.current.size < 2) pinchDistRef.current = 0
    if (pointers.current.size > 0) return

    gestureStart.current = null
    setDraggingZoom(false)

    if (wasPinch || !start) {
      lastTapRef.current = null
      return
    }

    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    const absX = Math.abs(dx)
    const absY = Math.abs(dy)
    const dist = Math.hypot(dx, dy)

    // If zoomed, dragging only pans — never triggers outfit switch or save
    if (zoom > 1.03) {
      lastTapRef.current = null
      return
    }

    if (menuOpen) {
      lastTapRef.current = null
      if (!start.moved && dist <= 9) onTapOutside()
      return
    }

    // P1-2: Once a gesture has begun as a drag (> 9px), NEVER count it as a tap on release!
    if (start.moved || dist > 9) {
      lastTapRef.current = null
      if (Math.max(absX, absY) > 29) {
        if (start.axis === 'y' || absY > absX) {
          if (start.fromBottomEdge) return
          if (dy < -29) onSwipeUp()
          else if (dy > 29) onSwipeDown()
        } else if (!trayOpen && !start.fromSideEdge) {
          onStep(dx < 0 ? 1 : -1)
        }
      }
      return
    }

    // Genuine stationary tap (dist <= 9px, !start.moved)
    if (trayOpen) {
      lastTapRef.current = null
      onTapOutside()
      return
    }

    const now = performance.now()
    const prev = lastTapRef.current
    if (prev && now - prev.t < 310 && Math.hypot(prev.x - e.clientX, prev.y - e.clientY) < 36) {
      lastTapRef.current = null
      onQuickSave()
    } else {
      lastTapRef.current = { x: e.clientX, y: e.clientY, t: now }
    }
  }

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 1) return
    onPause()
    const factor = Math.exp(-Math.max(-140, Math.min(140, e.deltaY)) * 0.0024)
    setZoom((z) => {
      const next = clampZoom(z * factor)
      setPan((p) => clampPan(p.x, p.y, next))
      return next
    })
  }

  const renderSlotLayers = (slot: Slot, alt: string, clipCls = '') => {
    const st = layers[slot] ?? emptySlot()
    return (
      <>
        {st.prev && (
          <img
            key={`${slot}-prev-${st.gen}`}
            className={`cm-layer layer-${slot} ${clipCls} is-prev`}
            src={st.prev}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        )}
        {st.curr && (
          <img
            key={`${slot}-curr-${st.gen}`}
            className={`cm-layer layer-${slot} ${clipCls} is-curr ${st.gen > 0 ? 'direct-in' : ''}`}
            src={st.curr}
            alt={alt}
            draggable={false}
          />
        )}
      </>
    )
  }

  const topClipCls =
    topClipMode === 'open-outer' ? 'clip-under-open' : topClipMode === 'closed-outer' ? 'clip-under-closed' : ''

  const hasBothUpper = Boolean(worn.top && worn.outer)
  const hasUpper = Boolean(worn.top || worn.outer)
  const hasLower = Boolean(worn.pants || worn.shoes)

  const renderBoardPiece = (piece: Piece, roleClass: string) => {
    const meta = getCatalogMeta(catalog, piece.id)
    const url = pieceImageUrl(piece, meta, side)
    const isBackCard = Boolean(meta && side === 'back')
    const tagSize = piece.size ? ` · ${piece.size}` : ''
    const cutLabel = meta?.cutLabel ?? (cuts[piece.slot] as Record<string, string>)[piece.cut] ?? piece.cut

    return (
      <button
        type="button"
        key={piece.id + '-' + side}
        className={`board-piece ${roleClass} ${isBackCard ? 'is-studio-card' : 'is-cutout'}`}
        onClick={() => onInspect(piece)}
        title={`Ver ficha de ${piece.name}`}
      >
        {url ? (
          <img
            src={url}
            alt={`${piece.name} (${side === 'back' ? 'espalda' : 'frente'})`}
            draggable={false}
          />
        ) : (
          <SpriteFallback piece={piece} />
        )}
        <span className="board-tag">
          <b>
            {piece.brand ? `${piece.brand} ` : ''}
            {cutLabel}
            {tagSize}
          </b>
        </span>
      </button>
    )
  }

  const zoomStyle =
    zoom > 1.01
      ? {
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transition: draggingZoom ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : undefined

  return (
    <div
      ref={containerRef}
      className={`cm-stage ${showPerson ? 'is-person' : 'is-board'} ${zoom > 1.03 ? 'is-zoomed' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={cancelGesture}
      onWheel={handleWheel}
      role="region"
      aria-label={ariaLabel}
    >
      <div className="cm-zoom-wrap" style={zoomStyle}>
        {showPerson && modularStack ? (
          <div className="cm-photo" data-engine="modular-O-N">
            <canvas
              ref={backdropCanvasRef}
              className="cm-backdrop"
              width={2592}
              height={2100}
              aria-hidden="true"
            />
            <div className="cm-look">
              {/* z=1: Native sharp base person 170 cm */}
              <img
                className="cm-layer layer-base"
                src={modularStack.basePerson}
                alt="Silueta real de 170 cm"
                fetchPriority="high"
                draggable={false}
              />
              {/* z=2..5: Modular layers in strict order: shoes -> pants -> top -> outer */}
              {renderSlotLayers('shoes', worn.shoes?.name ?? 'Calzado')}
              {renderSlotLayers('pants', worn.pants?.name ?? 'Pantalón')}
              {renderSlotLayers('top', worn.top?.name ?? 'Playera', topClipCls)}
              {renderSlotLayers('outer', worn.outer?.name ?? 'Capa exterior')}
            </div>
          </div>
        ) : (
          <div className="board-stage-inner">
            <div className="board-top-pills">
              {personalUnlayeredPiece && (
                <span className="board-notice-pill" role="status">
                  Foto personal sin capa 170 cm · Vista de prendas
                </span>
              )}
              {!personalUnlayeredPiece && onSwitchToPerson && modularStack && (
                <button type="button" className="board-pill-btn" onClick={onSwitchToPerson}>
                  <UserCheck />
                  <span>Ver en persona</span>
                </button>
              )}
              {hasAnyBack && (
                <button
                  type="button"
                  className={`board-pill-btn ${side === 'back' ? 'active' : ''}`}
                  onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}
                >
                  <FlipHorizontal2 />
                  <span>{side === 'front' ? 'Espalda' : 'Frente'}</span>
                </button>
              )}
            </div>

            <div className={`editorial-board ${hasUpper && hasLower ? 'has-both' : 'is-single-row'}`}>
              {hasUpper && (
                <div className={`board-row upper ${hasBothUpper ? 'paired' : 'single'}`}>
                  {worn.top && renderBoardPiece(worn.top, hasBothUpper ? 'role-top-under' : 'role-hero-upper')}
                  {worn.outer && renderBoardPiece(worn.outer, hasBothUpper ? 'role-outer-over' : 'role-hero-upper')}
                </div>
              )}
              {hasLower && (
                <div className={`board-row lower ${worn.pants && worn.shoes ? 'with-shoes' : 'single'}`}>
                  {worn.pants && renderBoardPiece(worn.pants, 'role-pants')}
                  {worn.shoes && renderBoardPiece(worn.shoes, 'role-shoes')}
                </div>
              )}
              {!activePieces.length && (
                <div className="board-empty">
                  <Shirt />
                  <strong>Tu probador está listo</strong>
                  <p>Abre Clóset abajo para elegir tu primera prenda.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
})
