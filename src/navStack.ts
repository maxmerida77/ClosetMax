import { same, slots, type Look, type Piece, type Slot } from './closet.ts'

export type ScreenPage = 'stage' | 'closet' | 'saved'

export type OverlayLayer =
  | { type: 'more' }
  | { type: 'rack' }
  | { type: 'alts'; slot: Slot }
  | { type: 'closet'; returnTo?: 'rack' | 'alts' | 'stage'; fromSlot?: Slot }
  | { type: 'closet-cat'; slot: Slot }
  | { type: 'saved' }
  | { type: 'scope' }
  | { type: 'filters' }
  | { type: 'sheet'; pieceId: string }
  | { type: 'dialog'; dialog: 'piece' | 'body' | 'data' | 'help' | 'outfit' | 'install' }

/**
 * Pure Android-friendly screen/overlay stack (completely independent from outfit history).
 * Pushing adds one level; popping closes ONLY the top level so Back restores exact prior
 * context (sheet -> category -> closet -> stage, or category opened from tray -> tray -> stage).
 */
export function pushOverlay(stack: OverlayLayer[], layer: OverlayLayer): OverlayLayer[] {
  const top = stack[stack.length - 1]
  if (top && top.type === layer.type) {
    if (top.type === 'alts' && layer.type === 'alts') {
      if (top.slot === layer.slot) return stack
      return [...stack.slice(0, -1), layer]
    }
    if (top.type === 'closet-cat' && layer.type === 'closet-cat') {
      if (top.slot === layer.slot) return stack
      return [...stack.slice(0, -1), layer]
    }
    if (top.type === 'sheet' && layer.type === 'sheet' && top.pieceId === layer.pieceId) return stack
    if (top.type === 'dialog' && layer.type === 'dialog' && top.dialog === layer.dialog) return stack
    if (
      top.type === 'rack' ||
      top.type === 'closet' ||
      top.type === 'saved' ||
      top.type === 'more' ||
      top.type === 'scope' ||
      top.type === 'filters'
    ) {
      return stack
    }
  }
  return [...stack, layer]
}

export function popOverlay(stack: OverlayLayer[]): OverlayLayer[] {
  if (!stack.length) return stack
  return stack.slice(0, -1)
}

/**
 * Separate Outfit Session History (P1-1):
 * Keeps prev/next look traversal completely independent from screen history AND from saving.
 * Going forward from a saved outfit, single-piece edit, or random shuffle and then stepping
 * back ALWAYS recovers that exact 4-slot combination, even if unsaved.
 */
export type OutfitSession = {
  deck: Look[]
  deckIndex: number
  prev: Look[]
  next: Look[]
  lastOwned: Look
}

const MAX_OUTFIT_HISTORY = 30

export function isLookOwned(look: Look, ownedIds: Set<string>): boolean {
  const ids = Object.values(look).filter((v): v is string => Boolean(v))
  return ids.length > 0 && ids.every((id) => ownedIds.has(id))
}

function pushHistoryLook(arr: Look[], look: Look): Look[] {
  if (!Object.keys(look).length) return arr
  const top = arr[arr.length - 1]
  if (top && same(top, look)) return arr
  const next = [...arr, { ...look }]
  return next.length > MAX_OUTFIT_HISTORY ? next.slice(next.length - MAX_OUTFIT_HISTORY) : next
}

export function createOutfitSession(
  deck: Look[],
  currentLook: Look,
  persistedLastOwned?: Look,
  ownedIds?: Set<string>
): OutfitSession {
  const match = deck.findIndex((l) => same(l, currentLook))
  const currentIsOwned = ownedIds ? isLookOwned(currentLook, ownedIds) : true
  const validPersisted =
    persistedLastOwned && (!ownedIds || isLookOwned(persistedLastOwned, ownedIds))
      ? { ...persistedLastOwned }
      : undefined
  const lastOwned = currentIsOwned
    ? { ...currentLook }
    : validPersisted ?? (deck[0] ? { ...deck[0] } : { ...currentLook })
  return {
    deck: deck.map((l) => ({ ...l })),
    deckIndex: match >= 0 ? match : 0,
    prev: [],
    next: [],
    lastOwned,
  }
}

export function recordDirectLookChange(
  session: OutfitSession,
  fromLook: Look,
  toLook: Look,
  _fromOwned: boolean,
  toOwned: boolean
): OutfitSession {
  if (same(fromLook, toLook)) {
    return toOwned ? { ...session, lastOwned: { ...toLook } } : session
  }
  const prev = pushHistoryLook(session.prev, fromLook)
  const match = session.deck.findIndex((l) => same(l, toLook))
  return {
    ...session,
    prev,
    next: [],
    deckIndex: match >= 0 ? match : session.deckIndex,
    lastOwned: toOwned ? { ...toLook } : session.lastOwned,
  }
}

export function stepOutfitSession(
  session: OutfitSession,
  currentLook: Look,
  ownedIds: Set<string>,
  dir: 1 | -1
): { session: OutfitSession; look: Look | null } {
  const pool = dir === 1 ? [...session.next] : [...session.prev]
  let target: Look | undefined
  while (pool.length) {
    const candidate = pool.pop()!
    if (!same(candidate, currentLook)) {
      target = candidate
      break
    }
  }

  let nextDeckIndex = session.deckIndex
  if (!target) {
    const len = session.deck.length
    if (!len) return { session, look: null }
    let tries = 0
    let idx = nextDeckIndex
    do {
      idx = (idx + dir + len) % len
      tries += 1
    } while (tries < len && same(session.deck[idx], currentLook))
    nextDeckIndex = idx
    target = { ...session.deck[idx] }
  } else {
    const match = session.deck.findIndex((l) => same(l, target!))
    if (match >= 0) nextDeckIndex = match
  }

  const nextPrev = dir === 1 ? pushHistoryLook(session.prev, currentLook) : pool
  const nextNext = dir === -1 ? pushHistoryLook(session.next, currentLook) : pool
  const targetOwned = isLookOwned(target, ownedIds)

  return {
    look: target,
    session: {
      ...session,
      deckIndex: nextDeckIndex,
      prev: nextPrev,
      next: nextNext,
      lastOwned: targetOwned ? { ...target } : session.lastOwned,
    },
  }
}

export function revalidateOutfitSession(
  session: OutfitSession,
  freshDeck: Look[],
  currentLook: Look,
  ownedIds: Set<string>
): OutfitSession {
  const keepOwned = (l: Look) => isLookOwned(l, ownedIds)
  const prev = session.prev.filter(keepOwned)
  const next = session.next.filter(keepOwned)
  const match = freshDeck.findIndex((l) => same(l, currentLook))
  const lastOwned = keepOwned(currentLook)
    ? { ...currentLook }
    : keepOwned(session.lastOwned)
      ? session.lastOwned
      : freshDeck[0]
        ? { ...freshDeck[0] }
        : {}
  return {
    deck: freshDeck.map((l) => ({ ...l })),
    deckIndex: match >= 0 ? match : Math.min(session.deckIndex, Math.max(0, freshDeck.length - 1)),
    prev,
    next,
    lastOwned,
  }
}

export function stepStableDeck(
  deck: Look[],
  currentIndex: number,
  dir: 1 | -1
): { index: number; look: Look | null } {
  if (!deck.length) return { index: -1, look: null }
  const nextIndex =
    currentIndex < 0
      ? dir === 1
        ? 0
        : deck.length - 1
      : (currentIndex + dir + deck.length) % deck.length
  return { index: nextIndex, look: deck[nextIndex] }
}

/**
 * Strict Owned-Only Lock-Safe Smart Shuffle (P1-4):
 * - Preserves every explicitly locked slot (including an explicitly locked Por comprar piece).
 * - For every unlocked slot, selects STRICTLY from ownedPieces (never falls back to wishlist!).
 * - If an unlocked category has 0 owned items (e.g., 0 owned shoes), leaves that category empty.
 * - If ALL currently worn slots are locked, leaves the outfit 100% untouched.
 */
export function shuffleWithLocks(
  currentLook: Look,
  locked: Partial<Record<Slot, boolean>>,
  ownedPieces: Piece[],
  _unusedFallback?: Piece[],
  rng: () => number = Math.random
): { look: Look; changed: boolean; allLocked: boolean } {
  const activeSlots = slots.filter((s) => Boolean(currentLook[s]))
  if (activeSlots.length > 0 && activeSlots.every((s) => Boolean(locked[s]))) {
    return { look: { ...currentLook }, changed: false, allLocked: true }
  }

  const next: Look = {}
  for (const s of slots) {
    if (locked[s] && currentLook[s]) {
      next[s] = currentLook[s]
      continue
    }
    const ownedInSlot = ownedPieces.filter((p) => p.slot === s)
    if (!ownedInSlot.length) continue
    if (s === 'outer' && rng() <= 0.42) continue
    const different = ownedInSlot.filter((p) => p.id !== currentLook[s])
    const pickFrom = different.length ? different : ownedInSlot
    next[s] = pickFrom[Math.floor(rng() * pickFrom.length)].id
  }

  return {
    look: next,
    changed: !same(next, currentLook),
    allLocked: false,
  }
}

/**
 * Truncates strictly at whole-word boundaries (P3 fix — never cuts "Gazelle" into "Gazel").
 */
export function truncateWholeWords(text: string, maxChars: number): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= maxChars) return clean
  const slice = clean.slice(0, maxChars)
  const lastSep = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('·'))
  if (lastSep > Math.floor(maxChars * 0.45)) {
    return slice.slice(0, lastSep).replace(/[·,\-–—]+$/, '').trim()
  }
  return slice.trim()
}

export function buildProvisionalLookName(pieces: Piece[], ownedIds: Set<string>): string {
  const unowned = pieces.filter((p) => !ownedIds.has(p.id))
  if (unowned.length) {
    const names = unowned.map((p) => p.name.replace(/^(Pantalón|Chamarra|Sudadera|Playera)\s+/i, '').trim())
    return truncateWholeWords(`Plan · ${names.slice(0, 2).join(' + ')}`, 44)
  }
  const ordered = (['outer', 'top', 'pants', 'shoes'] as const)
    .map((s) => pieces.find((p) => p.slot === s))
    .filter((p): p is Piece => Boolean(p))
  const shortParts = ordered.slice(0, 3).map((p) => {
    const cleaned = p.name
      .replace(/^(Playera|Pantalón|Jeans|Chamarra|Sudadera|Tenis)\s+/i, '')
      .replace(/\s+básica\s+\/01/i, '')
      .replace(/\s+clásicos?/i, '')
      .replace(/\s+Classic\s+XXI/i, '')
      .replace(/\s+OG/i, '')
      .replace(/\s+\([^)]+\)/g, '')
      .trim()
    return truncateWholeWords(cleaned, 16)
  })
  return truncateWholeWords(shortParts.filter(Boolean).join(' · ') || 'Mi outfit', 44)
}
