import type { Card, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['espadas', 'bastos', 'oros', 'copas'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

/** Ranks that become piezas when matching the muestra's suit, ordered from strongest to weakest */
export const PIEZA_RANKS: readonly Rank[] = [2, 4, 5, 11, 10];

export const SUIT_LABELS: Record<Suit, string> = {
  espadas: 'Espadas',
  bastos: 'Bastos',
  oros: 'Oros',
  copas: 'Copas',
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${rank}-${suit}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatCard(card: Card): string {
  return `${card.rank} de ${SUIT_LABELS[card.suit]}`;
}

export function isPiezaRank(rank: Rank): boolean {
  return PIEZA_RANKS.includes(rank);
}

/**
 * Returns the effective pieza rank if the card is a pieza given the muestra,
 * or null if it is not a pieza.
 *
 * In Truco Uruguayo:
 * - Cards of the muestra's suit with rank 2, 4, 5, 11, 10 are piezas.
 * - If the muestra itself is one of those ranks, the 12 (rey) of that suit
 *   replaces it (el alcahuete / perico).
 */
export function getPiezaEffectiveRank(card: Card, muestra: Card): Rank | null {
  if (card.suit !== muestra.suit) return null;
  if (isPiezaRank(card.rank)) return card.rank;
  if (card.rank === 12 && isPiezaRank(muestra.rank)) return muestra.rank;
  return null;
}

export function isPieza(card: Card, muestra: Card): boolean {
  return getPiezaEffectiveRank(card, muestra) !== null;
}

/**
 * Returns true if this card is the 12 replacing a pieza muestra.
 */
export function isAlcahuete(card: Card, muestra: Card): boolean {
  return card.suit === muestra.suit && card.rank === 12 && isPiezaRank(muestra.rank);
}

/**
 * Numeric power for trick comparison (higher wins, equal means parda).
 */
export function getCardTrucoPower(card: Card, muestra: Card): number {
  const piezaRank = getPiezaEffectiveRank(card, muestra);
  if (piezaRank !== null) {
    switch (piezaRank) {
      case 2:
        return 100;
      case 4:
        return 99;
      case 5:
        return 98;
      case 11:
        return 97;
      case 10:
        return 96;
      default:
        break;
    }
  }

  // Matas
  if (card.rank === 1 && card.suit === 'espadas') return 90;
  if (card.rank === 1 && card.suit === 'bastos') return 89;
  if (card.rank === 7 && card.suit === 'espadas') return 88;
  if (card.rank === 7 && card.suit === 'oros') return 87;

  // Comunes
  switch (card.rank) {
    case 3:
      return 80;
    case 2:
      return 79;
    case 1:
      return 78; // copas / oros
    case 12:
      return 77;
    case 11:
      return 76;
    case 10:
      return 75;
    case 7:
      return 74; // copas / bastos
    case 6:
      return 73;
    case 5:
      return 72;
    case 4:
      return 71;
  }
}

export function getCardSimpleEnvidoValue(card: Card): number {
  return card.rank >= 10 ? 0 : card.rank;
}

export function getCardPiezaEnvidoValue(card: Card, muestra: Card): number | null {
  const piezaRank = getPiezaEffectiveRank(card, muestra);
  if (piezaRank === null) return null;
  switch (piezaRank) {
    case 2:
      return 30;
    case 4:
      return 29;
    case 5:
      return 28;
    case 11:
      return 27;
    case 10:
      return 27;
    default:
      return null;
  }
}

/**
 * Determines whether a 3-card hand has Flor in Truco Uruguayo:
 * - 2 or more piezas, OR
 * - 1 pieza + the other 2 cards share the same suit, OR
 * - 3 cards of the same suit.
 */
export function hasFlor(hand: Card[], muestra: Card): boolean {
  if (hand.length !== 3) return false;
  const piezas = hand.filter((c) => isPieza(c, muestra));
  if (piezas.length >= 2) return true;
  if (piezas.length === 1) {
    const others = hand.filter((c) => !isPieza(c, muestra));
    return others.length === 2 && others[0].suit === others[1].suit;
  }
  return hand[0].suit === hand[1].suit && hand[1].suit === hand[2].suit;
}

/**
 * Calculates Envido points for a 3-card hand in Truco Uruguayo.
 */
export function calculateEnvido(hand: Card[], muestra: Card): number {
  const piezas = hand.filter((c) => isPieza(c, muestra));
  if (piezas.length >= 1) {
    const piezaVals = piezas
      .map((c) => getCardPiezaEnvidoValue(c, muestra) ?? 0)
      .sort((a, b) => b - a);
    const others = hand.filter((c) => !isPieza(c, muestra));
    if (piezas.length === 1) {
      const bestOther = Math.max(0, ...others.map(getCardSimpleEnvidoValue));
      return piezaVals[0] + bestOther;
    }
    // Fallback if called on a hand with 2+ piezas (in real play that's Flor)
    const restPiezas = piezaVals.slice(1).reduce((sum, v) => sum + (v - 20), 0);
    const restOthers = others.reduce((sum, c) => sum + getCardSimpleEnvidoValue(c), 0);
    return piezaVals[0] + restPiezas + restOthers;
  }

  // No piezas: check pairs of the same suit
  let best = Math.max(0, ...hand.map(getCardSimpleEnvidoValue));
  for (let i = 0; i < hand.length; i += 1) {
    for (let j = i + 1; j < hand.length; j += 1) {
      if (hand[i].suit === hand[j].suit) {
        const val = 20 + getCardSimpleEnvidoValue(hand[i]) + getCardSimpleEnvidoValue(hand[j]);
        if (val > best) best = val;
      }
    }
  }
  return best;
}

/**
 * Calculates Flor points for a 3-card hand in Truco Uruguayo.
 */
export function calculateFlor(hand: Card[], muestra: Card): number {
  const piezas = hand.filter((c) => isPieza(c, muestra));
  const others = hand.filter((c) => !isPieza(c, muestra));

  if (piezas.length >= 1) {
    const piezaVals = piezas
      .map((c) => getCardPiezaEnvidoValue(c, muestra) ?? 0)
      .sort((a, b) => b - a);
    const extraPiezas = piezaVals.slice(1).reduce((sum, v) => sum + (v - 20), 0);
    const othersSum = others.reduce((sum, c) => sum + getCardSimpleEnvidoValue(c), 0);
    return piezaVals[0] + extraPiezas + othersSum;
  }

  return 20 + hand.reduce((sum, c) => sum + getCardSimpleEnvidoValue(c), 0);
}

export function getCardDisplayRole(card: Card, muestra: Card): 'pieza' | 'mata' | 'comun' {
  if (isPieza(card, muestra)) return 'pieza';
  const power = getCardTrucoPower(card, muestra);
  if (power >= 87) return 'mata';
  return 'comun';
}
