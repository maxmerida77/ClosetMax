import { useState } from 'react'
import { Check, ExternalLink, FlipHorizontal2, Plus, ShoppingBag, Sparkles, X } from 'lucide-react'
import { cuts, labels, type Piece } from './closet'
import type { RealGarmentMeta } from './antigravity'

type Props = {
  piece: Piece
  meta?: RealGarmentMeta
  isWorn: boolean
  isOwned: boolean
  priority?: 'alta' | 'media' | 'baja'
  impactSummary?: string
  onToggleWear: () => void
  onToggleOwned?: () => void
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

export function GarmentSheet({
  piece,
  meta,
  isWorn,
  isOwned,
  priority,
  impactSummary,
  onToggleWear,
  onToggleOwned,
  onEdit,
  onClose,
}: Props) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const hasBack = Boolean(meta?.backPhoto && meta.backPhoto !== meta.frontPhoto)
  const displayUrl = meta
    ? side === 'back'
      ? meta.backPhoto
      : meta.frontPhoto
    : piece.photo

  const cutLabel = meta?.cutLabel ?? (cuts[piece.slot] as Record<string, string>)[piece.cut] ?? piece.cut

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Detalle de ${piece.name}`}>
      <div className="garment-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <span className="sheet-eyebrow">
              {piece.brand || labels[piece.slot]}
              {meta?.reference ? ` · REF ${meta.reference}` : ''}
            </span>
            <h2>{piece.name}</h2>
          </div>
          <button type="button" className="icon" onClick={onClose} aria-label="Cerrar detalle">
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
                <button
                  type="button"
                  aria-pressed={side === 'front'}
                  onClick={() => setSide('front')}
                >
                  Frente
                </button>
                <button
                  type="button"
                  aria-pressed={side === 'back'}
                  onClick={() => setSide('back')}
                >
                  <FlipHorizontal2 /> Espalda
                </button>
              </div>
            )}
          </div>

          <div className="sheet-info">
            <div className="sheet-chips">
              <span className={`spec-chip ${isOwned ? 'owned' : 'wish'}`}>
                {isOwned ? <><Check /> En mi clóset</> : <><ShoppingBag /> Por comprar</>}
              </span>
              {!isOwned && priority && (
                <span className={`spec-chip prio-${priority}`}>
                  {priority === 'alta' ? 'Hueco real' : priority === 'media' ? 'Versatilidad' : 'Opcional'}
                </span>
              )}
              <span className="spec-chip">
                <i style={{ background: piece.color }} />
                {meta?.colorName || piece.color}
              </span>
              <span className="spec-chip">{cutLabel}</span>
              {piece.size && (
                <span className="spec-chip accent">
                  Talla {piece.size}{meta?.sizeConfirmed ? ' confirmada' : ''}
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
              <button
                type="button"
                className={isWorn ? 'outline' : 'primary'}
                onClick={() => {
                  onToggleWear()
                  onClose()
                }}
              >
                {isWorn ? <><Check /> Puesta en probador (quitar)</> : <><Plus /> Probar en mi outfit</>}
              </button>
              {onToggleOwned && (
                <button
                  type="button"
                  className={isOwned ? 'outline' : 'outline wish-promote'}
                  onClick={() => {
                    onToggleOwned()
                  }}
                >
                  {isOwned ? (
                    <>
                      <ShoppingBag /> Pasar a Por comprar
                    </>
                  ) : (
                    <>
                      <Check /> Marcar «Ya la tengo»
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                className="outline"
                onClick={() => {
                  onClose()
                  onEdit()
                }}
              >
                Editar
              </button>
              {meta?.officialUrl && (
                <a
                  className="link"
                  href={meta.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink /> Ficha oficial
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
