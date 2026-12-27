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
import { FlipHorizontal2, Layers, Shirt, UserCheck } from 'lucide-react'
import { cuts, type Piece, type Worn } from './closet'
import { getCatalogMeta, type AntigravityCatalog, type ModularStack, type RealGarmentMeta } from './antigravity'

export type PhotoStageHandle = {
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
  flipSide: () => void
  capture: (full?: boolean) => Promise<string>
}

type Props = {
  worn: Worn
  catalog: AntigravityCatalog | null
  modularStack?: ModularStack
  lastActionLabel?: string
  onStep: (dir: number) => void
  onPause: () => void
  onInspect: (piece: Piece) => void
  onJumpToPerson?: () => void
  onZoomChange: (zoomed: boolean) => void
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function pieceImageUrl(piece: Piece, meta: RealGarmentMeta | undefined, side: 'front' | 'back'): string | null {
  if (meta) {
    return side === 'back' ? meta.backPhoto || meta.frontPhoto : meta.thumbnail || meta.frontPhoto
  }
  return piece.photo ?? null
}

const ASSET_BASE = import.meta.env.BASE_URL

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

/**
 * Independent zero-flicker crossfading garment layer (`z-index` stacked pixel-for-pixel).
 * Uses refs (not effect-coupled `curr` state) so rapid clicks never cancel the cleanup timer
 * that removes the previous garment layer from the DOM.
 */
function ModularSlotLayer({
  src,
  slotClass,
  alt,
  clipMode,
}: {
  src?: string
  slotClass: string
  alt: string
  clipMode?: 'none' | 'open-outer' | 'closed-outer'
}) {
  const [curr, setCurr] = useState(src ?? '')
  const [prev, setPrev] = useState('')
  const [animId, setAnimId] = useState(0)
  const currRef = useRef(src ?? '')
  const timerRef = useRef<number | null>(null)
  const reqIdRef = useRef(0)

  useEffect(() => {
    const next = src ?? ''
    if (next === currRef.current) return

    const reqId = ++reqIdRef.current
    const commit = () => {
      if (reqId !== reqIdRef.current) return
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      const old = currRef.current
      currRef.current = next
      setPrev(old)
      setCurr(next)
      setAnimId((n) => n + 1)

      if (old) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          setPrev('')
        }, 210)
      }
    }

    if (!next) {
      commit()
    } else {
      const im = new Image()
      im.onload = commit
      im.onerror = commit
      im.src = next
      if (im.complete) commit()
    }
  }, [src])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const clipCls = clipMode === 'open-outer' ? 'clip-under-open' : clipMode === 'closed-outer' ? 'clip-under-closed' : ''

  return (
    <>
      {prev && (
        <img
          key={`prev-${animId}`}
          className={`person-layer ${slotClass} ${clipCls} is-prev leaving`}
          src={prev}
          alt=""
          aria-hidden="true"
          draggable={false}
        />
      )}
      {curr && (
        <img
          key={`curr-${animId}`}
          className={`person-layer ${slotClass} ${clipCls} is-curr ${prev ? 'entering' : ''}`}
          src={curr}
          alt={alt}
          draggable={false}
        />
      )}
    </>
  )
}

export const PhotoStage = forwardRef<PhotoStageHandle, Props>(function PhotoStage(
  { worn, catalog, modularStack, lastActionLabel, onStep, onPause, onInspect, onJumpToPerson, onZoomChange },
  ref
) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [preferBoard, setPreferBoard] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [swipeDx, setSwipeDx] = useState(0)
  const [dragging, setDragging] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map())
  const startPt = useRef<{ x: number; y: number; t: number } | null>(null)
  const lastTap = useRef<number>(0)
  const pinchDist = useRef<number>(0)
  const panStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  const activePieces = useMemo(
    () => (['outer', 'top', 'pants', 'shoes'] as const).map((s) => worn[s]).filter((p): p is Piece => Boolean(p)),
    [worn]
  )
  const lookKey = useMemo(() => activePieces.map((p) => p.id).join('|'), [activePieces])

  const showPerson = Boolean(modularStack && !preferBoard)
  const hasAnyBack = useMemo(() => {
    if (showPerson) return false
    return activePieces.some((p) => {
      const m = getCatalogMeta(catalog, p.id)
      return Boolean(m && m.backPhoto && m.backPhoto !== m.frontPhoto)
    })
  }, [showPerson, activePieces, catalog])

  // Polite batched background preload of O(N) WebP layers (~18 KB each) after initial paint
  useEffect(() => {
    if (!catalog) return
    let cancelled = false
    const urls = new Set<string>()
    if (catalog.basePerson) urls.add(catalog.basePerson)
    for (const m of Object.values(catalog.byId)) {
      if (m.personLayer) urls.add(m.personLayer)
    }
    for (const w of catalog.wishlist) {
      if (w.personLayer) urls.add(w.personLayer)
    }
    for (const e of Object.values(catalog.allEntries ?? {})) {
      if (e.meta.personLayer) urls.add(e.meta.personLayer)
    }
    const queue = Array.from(urls)
    const startTimer = window.setTimeout(() => {
      let cursor = 0
      const pump = () => {
        if (cancelled) return
        const batch = queue.slice(cursor, cursor + 6)
        cursor += 6
        if (!batch.length) return
        let pending = batch.length
        const done = () => {
          pending -= 1
          if (pending <= 0 && !cancelled && cursor < queue.length) {
            window.setTimeout(pump, 35)
          }
        }
        for (const u of batch) {
          const im = new Image()
          im.decoding = 'async'
          im.onload = done
          im.onerror = done
          im.src = u
        }
      }
      pump()
    }, 450)
    return () => {
      cancelled = true
      window.clearTimeout(startTimer)
    }
  }, [catalog])

  useEffect(() => {
    setSide('front')
    setSwipeDx(0)
  }, [lookKey])

  useEffect(() => {
    onZoomChange(zoom > 1.04)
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

  const topClipMode: 'none' | 'open-outer' | 'closed-outer' = modularStack?.outer
    ? modularStack.outerStyle === 'open'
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
      capture: async (full = true) => {
        const W = full ? 864 : 360
        const H = full ? 1152 : 480
        const c = document.createElement('canvas')
        c.width = W
        c.height = H
        const ctx = c.getContext('2d')!

        const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.08, W * 0.5, H * 0.5, W * 0.85)
        grad.addColorStop(0, '#f6f5f2')
        grad.addColorStop(1, '#e7e5df')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, W, H)

        try {
          if (showPerson && modularStack) {
            // Composite the exact O(N) active layers in z-order: base -> shoes -> pants -> top -> outer
            const baseImg = await loadImg(modularStack.basePerson)
            ctx.drawImage(baseImg, 0, 0, W, H)
            if (modularStack.shoes) ctx.drawImage(await loadImg(modularStack.shoes), 0, 0, W, H)
            if (modularStack.pants) ctx.drawImage(await loadImg(modularStack.pants), 0, 0, W, H)
            if (modularStack.top) {
              const topImg = await loadImg(modularStack.top)
              ctx.save()
              if (topClipMode === 'open-outer') {
                ctx.beginPath()
                ctx.rect(W * 0.415, H * 0.19, W * 0.17, H * 0.37)
                ctx.clip()
              } else if (topClipMode === 'closed-outer') {
                ctx.beginPath()
                ctx.rect(W * 0.445, H * 0.19, W * 0.11, H * 0.07)
                ctx.clip()
              }
              ctx.drawImage(topImg, 0, 0, W, H)
              ctx.restore()
            }
            if (modularStack.outer) ctx.drawImage(await loadImg(modularStack.outer), 0, 0, W, H)
          } else {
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
            const hasBothUpper = Boolean(worn.top && worn.outer)
            const hasPants = Boolean(worn.pants)
            if (hasBothUpper) {
              await drawSlot(worn.top, W * 0.06, H * 0.06, W * 0.44, hasPants ? H * 0.42 : H * 0.72)
              await drawSlot(worn.outer, W * 0.44, H * 0.04, W * 0.5, hasPants ? H * 0.45 : H * 0.76)
            } else {
              await drawSlot(worn.outer ?? worn.top, W * 0.14, H * 0.05, W * 0.72, hasPants ? H * 0.44 : H * 0.8)
            }
            if (hasPants) {
              await drawSlot(
                worn.pants,
                W * 0.16,
                worn.top || worn.outer ? H * 0.47 : H * 0.08,
                W * 0.68,
                worn.top || worn.outer ? H * 0.48 : H * 0.82
              )
            }
          }
        } catch {
          // Graceful fallback
        }

        return c.toDataURL(full ? 'image/png' : 'image/webp', 0.88)
      },
    }),
    [showPerson, modularStack, topClipMode, side, worn, catalog, hasAnyBack, onPause]
  )

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    onPause()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size === 1) {
      const now = performance.now()
      if (now - lastTap.current < 270) {
        setZoom((z) => {
          const next = z > 1.15 ? 1 : 1.85
          if (next === 1) setPan({ x: 0, y: 0 })
          return next
        })
        lastTap.current = 0
      } else {
        lastTap.current = now
      }
      startPt.current = { x: e.clientX, y: e.clientY, t: now }
      panStart.current = { ...pan }
      setDragging(true)
    } else if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values())
      pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y)
      startPt.current = null
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values())
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinchDist.current > 4 && dist > 4) {
        const factor = dist / pinchDist.current
        setZoom((z) => {
          const next = clampZoom(z * factor)
          setPan((p) => clampPan(p.x, p.y, next))
          return next
        })
      }
      pinchDist.current = dist
      return
    }

    if (startPt.current) {
      const dx = e.clientX - startPt.current.x
      const dy = e.clientY - startPt.current.y
      if (zoom > 1.03) {
        setPan(clampPan(panStart.current.x + dx, panStart.current.y + dy, zoom))
      } else if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        setSwipeDx(dx * 0.42)
      }
    }
  }

  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)

    if (startPt.current && zoom <= 1.03) {
      const dx = e.clientX - startPt.current.x
      const dy = e.clientY - startPt.current.y
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if ('vibrate' in navigator) navigator.vibrate?.(8)
        onStep(dx < 0 ? 1 : -1)
      }
    }

    if (pointers.current.size === 0) {
      startPt.current = null
      setDragging(false)
      setSwipeDx(0)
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
        title={`Ver detalle de ${piece.name}`}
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
          <b>{piece.brand ? `${piece.brand} ` : ''}{cutLabel}{tagSize}</b>
        </span>
      </button>
    )
  }

  const transformStyle = {
    transform: `translate3d(${pan.x + swipeDx}px, ${pan.y}px, 0) scale(${zoom})`,
    transition: dragging ? 'none' : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
  }

  return (
    <div
      ref={containerRef}
      className={`photo-stage ${showPerson ? 'is-lookbook' : 'is-board'} ${zoom > 1.03 ? 'is-zoomed' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onWheel={handleWheel}
      role="region"
      aria-label="Probador modular por capas en persona de 170 cm"
    >
      <div className="photo-topbar">
        {modularStack ? (
          <div className="stage-switch" role="group" aria-label="Vista del outfit">
            <button
              type="button"
              aria-pressed={showPerson}
              onClick={() => setPreferBoard(false)}
            >
              <UserCheck />
              <span>En persona · 170 cm</span>
            </button>
            <button
              type="button"
              aria-pressed={!showPerson}
              onClick={() => setPreferBoard(true)}
            >
              <Layers />
              <span>Prendas ({activePieces.length})</span>
            </button>
          </div>
        ) : (
          <div className="pending-person-bar">
            <span className="meta-chip static">
              <Layers />
              <span>Vista de prendas</span>
            </span>
            {onJumpToPerson && (
              <button type="button" className="meta-chip action-jump" onClick={onJumpToPerson}>
                <UserCheck />
                <span>Volver a persona 170 cm</span>
              </button>
            )}
          </div>
        )}

        {hasAnyBack && (
          <button
            type="button"
            className={`flip-pill ${side === 'back' ? 'is-back' : ''}`}
            onClick={() => {
              if ('vibrate' in navigator) navigator.vibrate?.(8)
              setSide((s) => (s === 'front' ? 'back' : 'front'))
            }}
            aria-label={side === 'front' ? 'Ver espalda' : 'Ver frente'}
          >
            <FlipHorizontal2 />
            <span>{side === 'front' ? 'Espalda' : 'Frente'}</span>
          </button>
        )}
      </div>

      {showPerson && lastActionLabel && (
        <div className="live-swap-pill" key={lastActionLabel + lookKey}>
          {lastActionLabel}
        </div>
      )}

      <div className={`photo-canvas ${showPerson ? 'canvas-lookbook' : 'canvas-board'}`} style={transformStyle}>
        {showPerson && modularStack ? (
          <figure className="lookbook-frame dynamic-person" data-engine="modular-O-N">
            <div className="person-stack">
              {/* z=1: Fixed pixel-locked 170 cm person base */}
              <img
                className="person-layer layer-base"
                src={modularStack.basePerson}
                alt="Silueta base real de 170 cm"
                fetchPriority="high"
                draggable={false}
              />

              {/* z=2: Modular Footwear Layer */}
              <ModularSlotLayer
                src={modularStack.shoes}
                slotClass="layer-shoes"
                alt={worn.shoes?.name ?? 'Calzado'}
              />

              {/* z=3: Modular Pants Layer */}
              <ModularSlotLayer
                src={modularStack.pants}
                slotClass="layer-pants"
                alt={worn.pants?.name ?? 'Pantalón'}
              />

              {/* z=4: Modular Top Layer (automatically clipped inside open/closed outer!) */}
              <ModularSlotLayer
                src={modularStack.top}
                slotClass="layer-top"
                alt={worn.top?.name ?? 'Playera'}
                clipMode={topClipMode}
              />

              {/* z=5: Modular Outer Layer (open jacket with transparent center zipper or closed hoodie/windbreaker) */}
              <ModularSlotLayer
                src={modularStack.outer}
                slotClass="layer-outer"
                alt={worn.outer?.name ?? 'Capa exterior'}
              />
            </div>
          </figure>
        ) : activePieces.length ? (
          <div
            className={`editorial-board ${hasUpper && hasLower ? 'has-both' : 'is-single-row'} ${hasBothUpper ? 'has-layer' : ''}`}
            key={lookKey + '-' + side}
          >
            {hasUpper && (
              <div className={`board-row upper ${hasBothUpper ? 'paired' : 'solo'}`}>
                {worn.top && renderBoardPiece(worn.top, hasBothUpper ? 'role-top-under' : 'role-hero-upper')}
                {worn.outer && renderBoardPiece(worn.outer, hasBothUpper ? 'role-outer-over' : 'role-hero-upper')}
              </div>
            )}
            {hasLower && (
              <div className={`board-row lower ${worn.pants && worn.shoes ? 'with-shoes' : 'solo'}`}>
                {worn.pants && renderBoardPiece(worn.pants, 'role-pants')}
                {worn.shoes && renderBoardPiece(worn.shoes, 'role-shoes')}
              </div>
            )}
          </div>
        ) : (
          <div className="board-empty">
            <Shirt />
            <strong>Elige una prenda de tu clóset</strong>
            <p>Toca cualquier pieza para vestirla dinámicamente por capas en tu silueta de 170 cm.</p>
          </div>
        )}
      </div>
    </div>
  )
})
