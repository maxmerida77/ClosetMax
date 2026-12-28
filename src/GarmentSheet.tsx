import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ExternalLink,
  FlipHorizontal2,
  Lock,
  Plus,
  ShoppingBag,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react'
import { cuts, labels, type Piece } from './closet'
import type { RealGarmentMeta } from './antigravity'

type Props = {
  piece: Piece
  meta?: RealGarmentMeta
  isWorn: boolean
  isOwned: boolean
  isLocked?: boolean
  priority?: 'alta' | 'media' | 'baja'
  impactSummary?: string
  onTryOn: () => void
  onToggleOwned?: () => void
  onToggleLock?: () => void
  onEdit: () => void
  onClose: () => void
}

const zoneLabels: Record<string, string> = {
  body_and_sleeves: 'Cuerpo y mangas',
  crewneck_collar: 'Cuello acanalado',
  main_trouser: 'Tejido principal',
  front_button: 'Botón frontal',
  denim_shell_and_pockets: 'Mezclilla y bolsillos',
  waist_tack_button: 'Botón de cintura',
  pocket_rivets: 'Remaches',
  rear_waist_patch: 'Parche trasero',
  quilted_body_and_stand_collar: 'Cuerpo acolchado y cuello',
  knit_sleeves_and_cuffs: 'Mangas y puños de punto',
  front_zipper: 'Cremallera frontal',
  upper_leather: 'Empeine de piel',
  t_toe_overlay: 'Puntera en T',
  v_logo_and_heel: 'Logotipo V y talón',
  upper_suede: 'Empeine de gamuza',
  stripes_and_heel: 'Franjas, lengüeta y talón',
  outsole: 'Suela',
  fleece_body: 'Felpa exterior e interior',
  hood_and_drawstrings: 'Capucha y cordones',
  rib_trim: 'Puños, cuello y pretina',
  outer_shell_nylon: 'Exterior de nylon técnico',
  mesh_lining: 'Forro de malla y ventilación',
  front_zipper_and_pockets: 'Cierre, cuello y bolsillos',
  tailored_check_fabric: 'Tejido sastrero de cuadros',
  polo_pique_knit: 'Tejido piqué',
  polo_cotton_knit: 'Punto de algodón ligero',
  collar_and_placket: 'Cuello, aletilla y mangas',
  chest_embroidery: 'Detalle en pecho',
  formstrip_and_laces: 'Formstrip, agujetas y sello',
}

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'

export function GarmentSheet({
  piece,
  meta,
  isWorn,
  isOwned,
  isLocked = false,
  priority,
  impactSummary,
  onTryOn,
  onToggleOwned,
  onToggleLock,
  onEdit,
  onClose,
}: Props) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const sheetRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  const hasBack = Boolean(meta?.backPhoto && meta.backPhoto !== meta.frontPhoto)
  const displayUrl = meta ? (side === 'back' ? meta.backPhoto : meta.frontPhoto) : piece.photo
  const cutLabel = meta?.cutLabel ?? (cuts[piece.slot] as Record<string, string>)[piece.cut] ?? piece.cut

  // P1 Accessibility Fix: Move focus inside modal on open, trap Tab/Shift+Tab, restore trigger focus on close!
  useEffect(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const container = sheetRef.current
    const firstBtn = container?.querySelector<HTMLElement>(FOCUSABLE)
    firstBtn?.focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !container) return
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null
      )
      if (!focusables.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus({ preventScroll: true })
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus({ preventScroll: true })
      }
    }

    container?.addEventListener('keydown', onKeyDown)
    return () => {
      container?.removeEventListener('keydown', onKeyDown)
      const prev = triggerRef.current
      if (prev && prev.isConnected) {
        window.requestAnimationFrame(() => prev.focus({ preventScroll: true }))
      }
    }
  }, [])

  return (
    <div
      className="sheet-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="garment-sheet-title"
    >
      <div className="garment-sheet" ref={sheetRef} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <span className="sheet-eyebrow">
              {piece.brand || labels[piece.slot]}
              {meta?.reference ? ` · ${meta.reference}` : ''}
            </span>
            <h2 id="garment-sheet-title">{piece.name}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar ficha">
            <X />
          </button>
        </header>

        <div className="sheet-body">
          <div className="sheet-gallery">
            {displayUrl ? (
              <img src={displayUrl} alt={`${piece.name} (${side === 'back' ? 'espalda' : 'frente'})`} />
            ) : (
              <div className="sheet-swatch" style={{ background: piece.color }} />
            )}

            {hasBack && (
              <div className="sheet-side-toggle" role="group" aria-label="Ángulo de fotografía">
                <button type="button" aria-pressed={side === 'front'} onClick={() => setSide('front')}>
                  Frente
                </button>
                <button type="button" aria-pressed={side === 'back'} onClick={() => setSide('back')}>
                  <FlipHorizontal2 /> Espalda
                </button>
              </div>
            )}
          </div>

          <div className="sheet-info">
            <div className="sheet-chips">
              <span className={`spec-chip ${isOwned ? 'owned' : 'plan'}`}>
                {isOwned ? (
                  <>
                    <Check /> En mi clóset
                  </>
                ) : (
                  <>
                    <ShoppingBag /> Por comprar
                  </>
                )}
              </span>
              {!isOwned && priority && (
                <span className="spec-chip">
                  {priority === 'alta' ? 'Hueco real' : priority === 'media' ? 'Versatilidad' : 'Opcional'}
                </span>
              )}
              <span className="spec-chip">
                <i style={{ background: piece.color }} />
                {meta?.colorName || piece.color}
              </span>
              <span className="spec-chip">{cutLabel}</span>
              {piece.size && (
                <span className="spec-chip">
                  Talla {piece.size}
                  {meta?.sizeConfirmed ? ' confirmada' : ''}
                </span>
              )}
            </div>

            {!isOwned && impactSummary && (
              <div className="sheet-impact">
                <Sparkles />
                <div>
                  <strong>Impacto en tu clóset</strong>
                  <p>{impactSummary}</p>
                </div>
              </div>
            )}

            {meta && meta.materials.length > 0 && (
              <div className="sheet-section">
                <h3>Materiales y confección</h3>
                <ul className="material-list">
                  {meta.materials.map((m, idx) => (
                    <li key={idx}>
                      <strong>{zoneLabels[m.zone] ?? m.zone.replace(/_/g, ' ')}</strong>
                      <span>{m.composition}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {meta?.notes && (
              <div className="sheet-section">
                <h3>Ajuste y referencias</h3>
                <p>{meta.notes}</p>
              </div>
            )}

            <div className="sheet-actions">
              <button type="button" className={isWorn ? 'outline' : 'primary'} onClick={onTryOn}>
                {isWorn ? (
                  <>
                    <Check /> Quitar del outfit
                  </>
                ) : (
                  <>
                    <Plus /> Probar en mi outfit
                  </>
                )}
              </button>

              {isWorn && onToggleLock && (
                <button
                  type="button"
                  className={`outline ${isLocked ? 'is-locked-btn' : ''}`}
                  aria-pressed={isLocked}
                  onClick={onToggleLock}
                >
                  {isLocked ? (
                    <>
                      <Lock /> Desbloquear
                    </>
                  ) : (
                    <>
                      <Unlock /> Fijar prenda
                    </>
                  )}
                </button>
              )}

              {onToggleOwned && (
                <button type="button" className="outline" onClick={onToggleOwned}>
                  {isOwned ? (
                    <>
                      <ShoppingBag /> Pasar a Por comprar
                    </>
                  ) : (
                    <>
                      <Check /> Ya la tengo
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                className="outline"
                onClick={onEdit}
              >
                Editar
              </button>

              {meta?.officialUrl && (
                <a className="link" href={meta.officialUrl} target="_blank" rel="noreferrer">
                  <ExternalLink /> Tienda
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
