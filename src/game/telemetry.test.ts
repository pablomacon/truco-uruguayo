import { describe, expect, it } from 'vitest';
import { createInitialGameState, dispatchGameAction } from './engine';
import {
  computeBluffSummary,
  exportEventsToCsv,
  exportMatchesToJson,
  toMatchArchive,
} from './telemetry';
import type { Card, GameState } from './types';

function c(rank: Card['rank'], suit: Card['suit']): Card {
  return { id: `${rank}-${suit}`, rank, suit };
}

describe('Truco Uruguayo telemetry & bluff detection', () => {
  it('flags low envido calls as bluff candidates and links opponent reaction', () => {
    const base = createInitialGameState({ targetScore: 40, conFlor: true, firstMano: 'human' });
    const muestra = c(7, 'copas');
    const state: GameState = {
      ...base,
      round: {
        ...base.round,
        muestra,
        hands: {
          human: [c(4, 'espadas'), c(5, 'oros'), c(12, 'bastos')], // envido = 5 (bluff!)
          cpu: [c(7, 'espadas'), c(6, 'espadas'), c(1, 'bastos')], // envido = 33
        },
        initialHands: {
          human: [c(4, 'espadas'), c(5, 'oros'), c(12, 'bastos')],
          cpu: [c(7, 'espadas'), c(6, 'espadas'), c(1, 'bastos')],
        },
        flor: {
          ...base.round.flor,
          humanHasFlor: false,
          cpuHasFlor: false,
        },
      },
    };

    const s1 = dispatchGameAction(state, { type: 'CALL_ENVIDO', player: 'human', call: 'ENVIDO' });
    expect(s1.events).toHaveLength(1);
    expect(s1.events[0].isBluffCandidate).toBe(true);
    expect(s1.events[0].actorSnapshot.envidoValue).toBe(5);
    expect(s1.events[0].reactionKind).toBeNull();

    const s2 = dispatchGameAction(s1, { type: 'RESPOND_ENVIDO', player: 'cpu', accept: true });
    expect(s2.events).toHaveLength(2);
    expect(s2.events[1].reactionKind).toBe('accept');
    expect(s2.events[1].respondsToEventId).toBe(s1.events[0].id);

    const archive = toMatchArchive(s2);
    const summary = computeBluffSummary([archive]);
    expect(summary.human.totalBluffs).toBe(1);
    expect(summary.human.envidoBluffs).toBe(1);
    expect(summary.human.accepted).toBe(1);
    expect(summary.cpu.totalBluffs).toBe(0);
  });

  it('exports valid JSON and CSV with bluff columns', () => {
    const base = createInitialGameState({ targetScore: 40, conFlor: true, firstMano: 'human' });
    const muestra = c(7, 'copas');
    const state: GameState = {
      ...base,
      round: {
        ...base.round,
        muestra,
        hands: {
          human: [c(4, 'espadas'), c(5, 'oros'), c(6, 'bastos')], // avg power 72 (bluff truco!)
          cpu: [c(1, 'espadas'), c(3, 'oros'), c(2, 'bastos')],
        },
        initialHands: {
          human: [c(4, 'espadas'), c(5, 'oros'), c(6, 'bastos')],
          cpu: [c(1, 'espadas'), c(3, 'oros'), c(2, 'bastos')],
        },
        flor: {
          ...base.round.flor,
          humanHasFlor: false,
          cpuHasFlor: false,
        },
      },
    };

    const s1 = dispatchGameAction(state, { type: 'CALL_TRUCO', player: 'human', level: 1 });
    expect(s1.events[0].isBluffCandidate).toBe(true);

    const s2 = dispatchGameAction(s1, { type: 'RESPOND_TRUCO', player: 'cpu', accept: false });
    expect(s2.roundArchives).toHaveLength(1);
    expect(s2.events[1].reactionKind).toBe('reject');

    const archive = toMatchArchive(s2);
    const json = exportMatchesToJson([archive]);
    const parsed = JSON.parse(json);
    expect(parsed.matchCount).toBe(1);
    expect(parsed.matches[0].events).toHaveLength(2);

    const csv = exportEventsToCsv([archive]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3); // header + 2 events
    expect(lines[0]).toContain('is_bluff_candidate');
    expect(lines[1]).toContain('true');
    expect(lines[2]).toContain('reject');
  });
});
