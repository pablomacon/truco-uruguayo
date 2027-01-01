import { describe, expect, it } from 'vitest';
import {
  calculateEnvido,
  calculateFlor,
  createDeck,
  getCardTrucoPower,
  getPiezaEffectiveRank,
  hasFlor,
  isAlcahuete,
  isPieza,
} from './cards';
import {
  createInitialGameState,
  dispatchGameAction,
  evaluateRoundWinner,
  getAvailableActions,
} from './engine';
import type { Card, GameState } from './types';

function c(rank: Card['rank'], suit: Card['suit']): Card {
  return { id: `${rank}-${suit}`, rank, suit };
}

describe('Truco Uruguayo cards & piezas', () => {
  it('creates a 40-card Spanish deck without 8 or 9', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(40);
    expect(deck.some((card) => (card.rank as number) === 8 || (card.rank as number) === 9)).toBe(false);
  });

  it('orders piezas above matas and comunes', () => {
    const muestra = c(7, 'copas');
    const p2 = getCardTrucoPower(c(2, 'copas'), muestra);
    const p4 = getCardTrucoPower(c(4, 'copas'), muestra);
    const p5 = getCardTrucoPower(c(5, 'copas'), muestra);
    const p11 = getCardTrucoPower(c(11, 'copas'), muestra);
    const p10 = getCardTrucoPower(c(10, 'copas'), muestra);
    const anchoEspada = getCardTrucoPower(c(1, 'espadas'), muestra);
    const anchoBasto = getCardTrucoPower(c(1, 'bastos'), muestra);
    const sieteEspada = getCardTrucoPower(c(7, 'espadas'), muestra);
    const sieteOro = getCardTrucoPower(c(7, 'oros'), muestra);
    const tres = getCardTrucoPower(c(3, 'oros'), muestra);

    expect(p2).toBeGreaterThan(p4);
    expect(p4).toBeGreaterThan(p5);
    expect(p5).toBeGreaterThan(p11);
    expect(p11).toBeGreaterThan(p10);
    expect(p10).toBeGreaterThan(anchoEspada);
    expect(anchoEspada).toBeGreaterThan(anchoBasto);
    expect(anchoBasto).toBeGreaterThan(sieteEspada);
    expect(sieteEspada).toBeGreaterThan(sieteOro);
    expect(sieteOro).toBeGreaterThan(tres);
  });

  it('handles el alcahuete (12 replacing a pieza muestra)', () => {
    const muestra = c(2, 'oros');
    const reyOro = c(12, 'oros');
    expect(isPieza(reyOro, muestra)).toBe(true);
    expect(isAlcahuete(reyOro, muestra)).toBe(true);
    expect(getPiezaEffectiveRank(reyOro, muestra)).toBe(2);
    expect(getCardTrucoPower(reyOro, muestra)).toBe(getCardTrucoPower(c(2, 'oros'), c(7, 'oros')));
    expect(getCardTrucoPower(reyOro, muestra)).toBeGreaterThan(getCardTrucoPower(c(4, 'oros'), muestra));

    // When muestra is NOT a pieza, 12 is NOT a pieza
    const muestraComun = c(7, 'oros');
    expect(isPieza(reyOro, muestraComun)).toBe(false);
    expect(isAlcahuete(reyOro, muestraComun)).toBe(false);
  });

  it('detects Flor accurately in Truco Uruguayo', () => {
    const muestra = c(7, 'espadas');

    // 3 cards same suit
    expect(hasFlor([c(1, 'copas'), c(3, 'copas'), c(6, 'copas')], muestra)).toBe(true);
    // 2 piezas + unrelated card
    expect(hasFlor([c(2, 'espadas'), c(5, 'espadas'), c(3, 'bastos')], muestra)).toBe(true);
    // 1 pieza + 2 cards of another same suit
    expect(hasFlor([c(4, 'espadas'), c(6, 'oros'), c(7, 'oros')], muestra)).toBe(true);
    // 1 pieza + 2 different suits -> NOT flor (just good envido)
    expect(hasFlor([c(4, 'espadas'), c(6, 'oros'), c(7, 'bastos')], muestra)).toBe(false);
  });

  it('calculates Envido and Flor values correctly', () => {
    const muestra = c(7, 'espadas');
    // 1 pieza (4 = 29) + 7 de oros = 36
    expect(calculateEnvido([c(4, 'espadas'), c(7, 'oros'), c(1, 'bastos')], muestra)).toBe(36);
    // Alcahuete replaces 5 de espadas (28) + 6 = 34
    expect(calculateEnvido([c(12, 'espadas'), c(6, 'oros'), c(1, 'bastos')], c(5, 'espadas'))).toBe(34);
    // Normal envido: 7 + 6 + 20 = 33
    expect(calculateEnvido([c(7, 'copas'), c(6, 'copas'), c(3, 'oros')], muestra)).toBe(33);
    // Normal flor: 20 + 7 + 6 + 1 = 34
    expect(calculateFlor([c(7, 'copas'), c(6, 'copas'), c(1, 'copas')], muestra)).toBe(34);
    // Flor with 2 piezas: 2 (30) + (4 -> 29-20=9) + 7 = 46
    expect(calculateFlor([c(2, 'espadas'), c(4, 'espadas'), c(7, 'bastos')], muestra)).toBe(46);
  });
});

describe('Truco Uruguayo engine state machine', () => {
  it('resolves pardas according to traditional rules', () => {
    expect(
      evaluateRoundWinner(
        [
          { plays: [], winner: 'parda' },
          { plays: [], winner: 'cpu' },
          { plays: [], winner: null },
        ],
        'human',
      ),
    ).toBe('cpu');

    expect(
      evaluateRoundWinner(
        [
          { plays: [], winner: 'human' },
          { plays: [], winner: 'parda' },
          { plays: [], winner: null },
        ],
        'cpu',
      ),
    ).toBe('human');

    expect(
      evaluateRoundWinner(
        [
          { plays: [], winner: 'parda' },
          { plays: [], winner: 'parda' },
          { plays: [], winner: 'parda' },
        ],
        'cpu',
      ),
    ).toBe('cpu');

    expect(
      evaluateRoundWinner(
        [
          { plays: [], winner: 'human' },
          { plays: [], winner: 'cpu' },
          { plays: [], winner: 'parda' },
        ],
        'cpu',
      ),
    ).toBe('human');
  });

  it('forces Flor before playing and cancels Envido if responder has Flor', () => {
    const base = createInitialGameState({ targetScore: 40, conFlor: true, firstMano: 'human' });
    const muestra = c(7, 'espadas');
    const state: GameState = {
      ...base,
      round: {
        ...base.round,
        muestra,
        hands: {
          human: [c(7, 'copas'), c(6, 'copas'), c(1, 'oros')],
          cpu: [c(2, 'espadas'), c(4, 'espadas'), c(3, 'bastos')], // Flor!
        },
        initialHands: {
          human: [c(7, 'copas'), c(6, 'copas'), c(1, 'oros')],
          cpu: [c(2, 'espadas'), c(4, 'espadas'), c(3, 'bastos')],
        },
        flor: {
          ...base.round.flor,
          humanHasFlor: false,
          cpuHasFlor: true,
        },
      },
    };

    const afterEnvido = dispatchGameAction(state, { type: 'CALL_ENVIDO', player: 'human', call: 'ENVIDO' });
    expect(afterEnvido.round.phase).toBe('ENVIDO_PENDING');
    const cpuActions = getAvailableActions(afterEnvido, 'cpu');
    expect(cpuActions).toEqual([{ type: 'CALL_FLOR', player: 'cpu', call: 'FLOR' }]);

    const afterFlor = dispatchGameAction(afterEnvido, { type: 'CALL_FLOR', player: 'cpu', call: 'FLOR' });
    expect(afterFlor.scores.cpu).toBe(3);
    expect(afterFlor.round.flor.resolved).toBe(true);
    expect(afterFlor.round.envido.resolved).toBe(true);
  });

  it('handles "el envido está primero" during Truco', () => {
    const base = createInitialGameState({ targetScore: 40, conFlor: true, firstMano: 'human' });
    const muestra = c(7, 'copas');
    const state: GameState = {
      ...base,
      round: {
        ...base.round,
        muestra,
        hands: {
          human: [c(1, 'espadas'), c(3, 'oros'), c(6, 'bastos')],
          cpu: [c(7, 'oros'), c(6, 'oros'), c(5, 'bastos')],
        },
        initialHands: {
          human: [c(1, 'espadas'), c(3, 'oros'), c(6, 'bastos')],
          cpu: [c(7, 'oros'), c(6, 'oros'), c(5, 'bastos')],
        },
        flor: {
          ...base.round.flor,
          humanHasFlor: false,
          cpuHasFlor: false,
        },
      },
    };

    const s1 = dispatchGameAction(state, { type: 'CALL_TRUCO', player: 'human', level: 1 });
    expect(s1.round.phase).toBe('TRUCO_PENDING');

    const s2 = dispatchGameAction(s1, { type: 'CALL_ENVIDO', player: 'cpu', call: 'ENVIDO' });
    expect(s2.round.phase).toBe('ENVIDO_PENDING');
    expect(s2.round.returnPhase).toBe('TRUCO_PENDING');

    // Human accepts envido: CPU wins envido (33 vs 6), then phase returns to TRUCO_PENDING for CPU
    const s3 = dispatchGameAction(s2, { type: 'RESPOND_ENVIDO', player: 'human', accept: true });
    expect(s3.scores.cpu).toBe(2);
    expect(s3.round.phase).toBe('TRUCO_PENDING');
    expect(s3.round.turn).toBe('cpu');
  });
});
