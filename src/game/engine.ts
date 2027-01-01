import {
  calculateEnvido,
  calculateFlor,
  createDeck,
  formatCard,
  getCardTrucoPower,
  hasFlor,
  shuffleDeck,
} from './cards';
import {
  buildActorSnapshot,
  classifyReaction,
  evaluateBluff,
  generateMatchId,
} from './telemetry';
import type {
  EnvidoCallType,
  FlorCallType,
  GameAction,
  GameState,
  MatchEvent,
  PlayerId,
  RoundState,
  TrickState,
  TrucoLevel,
} from './types';

export const DEFAULT_TARGET_SCORE = 40;

export function opponent(player: PlayerId): PlayerId {
  return player === 'human' ? 'cpu' : 'human';
}

export function playerLabel(player: PlayerId): string {
  return player === 'human' ? 'Vos' : 'Rival';
}

export function trucoLabel(level: TrucoLevel): string {
  switch (level) {
    case 1:
      return 'Truco';
    case 2:
      return 'Retruco';
    case 3:
      return 'Vale cuatro';
    default:
      return '';
  }
}

export function envidoLabel(call: EnvidoCallType): string {
  switch (call) {
    case 'ENVIDO':
      return 'Envido';
    case 'REAL_ENVIDO':
      return 'Real Envido';
    case 'FALTA_ENVIDO':
      return 'Falta Envido';
  }
}

export function florLabel(call: FlorCallType): string {
  switch (call) {
    case 'FLOR':
      return 'Flor';
    case 'CONTRAFLOR':
      return 'Contraflor';
    case 'CONTRAFLOR_AL_RESTO':
      return 'Contraflor al resto';
  }
}

export function getFaltaValue(scores: Record<PlayerId, number>, targetScore: number): number {
  const leader = Math.max(scores.human, scores.cpu);
  return Math.max(1, targetScore - leader);
}

function appendLog(state: GameState, actor: PlayerId | 'system', text: string): GameState {
  return {
    ...state,
    nextLogId: state.nextLogId + 1,
    log: [
      ...state.log.slice(-39),
      {
        id: state.nextLogId,
        round: state.round.number,
        actor,
        text,
      },
    ],
  };
}

function awardPoints(state: GameState, winner: PlayerId, points: number): GameState {
  const nextScore = Math.min(state.targetScore, state.scores[winner] + points);
  const scores = { ...state.scores, [winner]: nextScore };
  const matchWinner = nextScore >= state.targetScore ? winner : state.matchWinner;
  return {
    ...state,
    scores,
    matchWinner,
    round:
      matchWinner !== null
        ? {
            ...state.round,
            phase: 'ROUND_END',
            summary: state.round.summary ?? {
              winner: matchWinner,
              reason: `${playerLabel(matchWinner)} llegó a ${state.targetScore} puntos`,
              trucoPoints: 0,
              envidoSummary: null,
              florSummary: null,
            },
          }
        : state.round,
  };
}

export function createRoundState(
  roundNumber: number,
  mano: PlayerId,
  conFlor: boolean,
  rng: () => number = Math.random,
): RoundState {
  const deck = shuffleDeck(createDeck(), rng);
  const humanHand = deck.slice(0, 3);
  const cpuHand = deck.slice(3, 6);
  const muestra = deck[6];

  const humanHasFlor = conFlor && hasFlor(humanHand, muestra);
  const cpuHasFlor = conFlor && hasFlor(cpuHand, muestra);

  return {
    number: roundNumber,
    mano,
    turn: mano,
    muestra,
    hands: {
      human: humanHand,
      cpu: cpuHand,
    },
    initialHands: {
      human: [...humanHand],
      cpu: [...cpuHand],
    },
    tricks: [
      { plays: [], winner: null },
      { plays: [], winner: null },
      { plays: [], winner: null },
    ],
    currentTrickIndex: 0,
    envido: {
      resolved: false,
      calls: [],
      pendingCaller: null,
      totalPointsIfAccepted: 0,
      pointsIfRejected: 0,
      winner: null,
      resultPoints: 0,
      humanPointsShown: null,
      cpuPointsShown: null,
      accepted: null,
    },
    flor: {
      humanHasFlor,
      cpuHasFlor,
      humanDeclared: false,
      cpuDeclared: false,
      resolved: false,
      currentCall: null,
      pendingCaller: null,
      totalPointsIfAccepted: 0,
      pointsIfRejected: 0,
      winner: null,
      resultPoints: 0,
      accepted: null,
      humanPointsShown: null,
      cpuPointsShown: null,
    },
    truco: {
      level: 0,
      acceptedValue: 1,
      pendingLevel: null,
      pendingCaller: null,
      owner: null,
    },
    phase: 'PLAYING',
    returnPhase: 'PLAYING',
    returnTurn: null,
    summary: null,
  };
}

export function createInitialGameState(
  options?: {
    targetScore?: number;
    conFlor?: boolean;
    firstMano?: PlayerId;
    rng?: () => number;
  },
): GameState {
  const targetScore = options?.targetScore ?? DEFAULT_TARGET_SCORE;
  const conFlor = options?.conFlor ?? true;
  const firstMano = options?.firstMano ?? 'human';
  const round = createRoundState(1, firstMano, conFlor, options?.rng);

  return {
    matchId: generateMatchId(),
    startedAt: new Date().toISOString(),
    targetScore,
    scores: { human: 0, cpu: 0 },
    matchWinner: null,
    round,
    log: [
      {
        id: 1,
        round: 1,
        actor: 'system',
        text: `Mano 1 · Muestra: ${formatCard(round.muestra)} · Mano: ${playerLabel(firstMano)}.`,
      },
    ],
    nextLogId: 2,
    events: [],
    nextEventId: 1,
    roundArchives: [],
    config: { conFlor },
  };
}

export function evaluateTrickWinner(
  trick: TrickState,
  muestra: RoundState['muestra'],
): PlayerId | 'parda' | null {
  if (trick.plays.length < 2) return null;
  const [first, second] = trick.plays;
  const p1 = getCardTrucoPower(first.card, muestra);
  const p2 = getCardTrucoPower(second.card, muestra);
  if (p1 > p2) return first.player;
  if (p2 > p1) return second.player;
  return 'parda';
}

export function evaluateRoundWinner(tricks: TrickState[], mano: PlayerId): PlayerId | null {
  const completed = tricks.filter((t) => t.winner !== null);
  if (completed.length < 2) return null;

  const humanWins = completed.filter((t) => t.winner === 'human').length;
  const cpuWins = completed.filter((t) => t.winner === 'cpu').length;
  if (humanWins >= 2) return 'human';
  if (cpuWins >= 2) return 'cpu';

  const t0 = tricks[0].winner;
  const t1 = tricks[1].winner;
  const t2 = tricks[2].winner;

  if (completed.length === 2) {
    if (t0 === 'parda' && t1 !== 'parda') return t1;
    if (t0 !== 'parda' && t1 === 'parda') return t0;
    return null;
  }

  // 3 tricks completed
  if (t2 !== 'parda') return t2;
  if (t0 !== 'parda') return t0;
  return mano;
}

export function playerHasFlor(round: RoundState, player: PlayerId): boolean {
  return player === 'human' ? round.flor.humanHasFlor : round.flor.cpuHasFlor;
}

function playerDeclaredFlor(round: RoundState, player: PlayerId): boolean {
  return player === 'human' ? round.flor.humanDeclared : round.flor.cpuDeclared;
}

export function canCallEnvido(state: GameState, player: PlayerId): boolean {
  const { round, config } = state;
  if (state.matchWinner) return false;
  if (round.currentTrickIndex !== 0) return false;
  if (round.envido.resolved || round.flor.resolved) return false;
  if (round.phase === 'FLOR_PENDING' || round.phase === 'ROUND_END') return false;
  if (round.turn !== player) return false;
  if (config.conFlor && playerHasFlor(round, player)) return false;

  // In 1v1, cannot call envido after you have already played a card
  // (though if you haven't played your card on trick 0, you can call it)
  const playerPlayedInTrick0 = round.tricks[0].plays.some((p) => p.player === player);
  if (round.phase === 'PLAYING' && playerPlayedInTrick0) return false;
  if (round.phase === 'TRUCO_PENDING' && round.truco.level !== 0) return false;
  if (round.phase === 'TRUCO_PENDING' && round.truco.pendingLevel !== 1) return false;
  if (round.phase === 'TRUCO_PENDING' && playerPlayedInTrick0) return false;

  return true;
}

export function getAllowedEnvidoRaises(calls: EnvidoCallType[]): EnvidoCallType[] {
  if (calls.length === 0) return ['ENVIDO', 'REAL_ENVIDO', 'FALTA_ENVIDO'];
  const last = calls[calls.length - 1];
  if (last === 'FALTA_ENVIDO') return [];
  if (last === 'REAL_ENVIDO') return ['FALTA_ENVIDO'];
  // last === 'ENVIDO'
  const envidoCount = calls.filter((c) => c === 'ENVIDO').length;
  if (envidoCount < 2) return ['ENVIDO', 'REAL_ENVIDO', 'FALTA_ENVIDO'];
  return ['REAL_ENVIDO', 'FALTA_ENVIDO'];
}

export function getAvailableActions(state: GameState, player: PlayerId): GameAction[] {
  const { round, config } = state;
  if (state.matchWinner || round.phase === 'ROUND_END') {
    return player === 'human' ? [{ type: 'NEXT_ROUND' }] : [];
  }
  if (round.turn !== player) return [];

  const actions: GameAction[] = [];

  if (round.phase === 'FLOR_PENDING') {
    const call = round.flor.currentCall;
    if (call === 'FLOR') {
      actions.push({ type: 'RESPOND_FLOR', player, accept: false });
      actions.push({ type: 'CALL_FLOR', player, call: 'CONTRAFLOR' });
      actions.push({ type: 'CALL_FLOR', player, call: 'CONTRAFLOR_AL_RESTO' });
    } else if (call === 'CONTRAFLOR') {
      actions.push({ type: 'RESPOND_FLOR', player, accept: true });
      actions.push({ type: 'RESPOND_FLOR', player, accept: false });
      actions.push({ type: 'CALL_FLOR', player, call: 'CONTRAFLOR_AL_RESTO' });
    } else if (call === 'CONTRAFLOR_AL_RESTO') {
      actions.push({ type: 'RESPOND_FLOR', player, accept: true });
      actions.push({ type: 'RESPOND_FLOR', player, accept: false });
    }
    return actions;
  }

  if (round.phase === 'ENVIDO_PENDING') {
    if (config.conFlor && playerHasFlor(round, player) && !playerDeclaredFlor(round, player)) {
      actions.push({ type: 'CALL_FLOR', player, call: 'FLOR' });
      return actions;
    }
    actions.push({ type: 'RESPOND_ENVIDO', player, accept: true });
    actions.push({ type: 'RESPOND_ENVIDO', player, accept: false });
    for (const raise of getAllowedEnvidoRaises(round.envido.calls)) {
      actions.push({ type: 'CALL_ENVIDO', player, call: raise });
    }
    return actions;
  }

  if (round.phase === 'TRUCO_PENDING') {
    // Flor overrides Truco!
    if (config.conFlor && round.currentTrickIndex === 0 && playerHasFlor(round, player) && !playerDeclaredFlor(round, player)) {
      actions.push({ type: 'CALL_FLOR', player, call: 'FLOR' });
      return actions;
    }
    actions.push({ type: 'RESPOND_TRUCO', player, accept: true });
    actions.push({ type: 'RESPOND_TRUCO', player, accept: false });
    const nextLevel = (round.truco.pendingLevel ?? 0) + 1;
    if (nextLevel <= 3) {
      actions.push({ type: 'CALL_TRUCO', player, level: nextLevel as 1 | 2 | 3 });
    }
    if (canCallEnvido(state, player)) {
      actions.push({ type: 'CALL_ENVIDO', player, call: 'ENVIDO' });
      actions.push({ type: 'CALL_ENVIDO', player, call: 'REAL_ENVIDO' });
      actions.push({ type: 'CALL_ENVIDO', player, call: 'FALTA_ENVIDO' });
    }
    return actions;
  }

  // PLAYING phase
  if (
    config.conFlor &&
    round.currentTrickIndex === 0 &&
    playerHasFlor(round, player) &&
    !playerDeclaredFlor(round, player)
  ) {
    actions.push({ type: 'CALL_FLOR', player, call: 'FLOR' });
    actions.push({ type: 'FOLD', player });
    return actions;
  }

  for (const card of round.hands[player]) {
    actions.push({ type: 'PLAY_CARD', player, cardId: card.id });
  }

  if (canCallEnvido(state, player)) {
    actions.push({ type: 'CALL_ENVIDO', player, call: 'ENVIDO' });
    actions.push({ type: 'CALL_ENVIDO', player, call: 'REAL_ENVIDO' });
    actions.push({ type: 'CALL_ENVIDO', player, call: 'FALTA_ENVIDO' });
  }

  if (round.truco.level < 3 && (round.truco.owner === null || round.truco.owner === player)) {
    actions.push({
      type: 'CALL_TRUCO',
      player,
      level: (round.truco.level + 1) as 1 | 2 | 3,
    });
  }

  actions.push({ type: 'FOLD', player });

  return actions;
}

function finishRound(
  state: GameState,
  winner: PlayerId,
  trucoPoints: number,
  reason: string,
): GameState {
  const envidoSummary = state.round.envido.resolved
    ? state.round.envido.accepted
      ? `${playerLabel(state.round.envido.winner!)} +${state.round.envido.resultPoints} (${state.round.envido.humanPointsShown} vs ${state.round.envido.cpuPointsShown})`
      : `${playerLabel(state.round.envido.winner!)} +${state.round.envido.resultPoints} (no querido)`
    : null;

  const florSummary = state.round.flor.resolved
    ? state.round.flor.accepted
      ? `${playerLabel(state.round.flor.winner!)} +${state.round.flor.resultPoints} (${state.round.flor.humanPointsShown} vs ${state.round.flor.cpuPointsShown})`
      : `${playerLabel(state.round.flor.winner!)} +${state.round.flor.resultPoints}`
    : null;

  const summary = {
    winner,
    reason,
    trucoPoints,
    envidoSummary,
    florSummary,
  };

  let next = appendLog(state, 'system', `${reason} (+${trucoPoints} para ${playerLabel(winner)}).`);
  next = {
    ...next,
    roundArchives: [
      ...next.roundArchives,
      {
        roundNumber: state.round.number,
        mano: state.round.mano,
        muestra: state.round.muestra,
        initialHands: {
          human: [...state.round.initialHands.human],
          cpu: [...state.round.initialHands.cpu],
        },
        summary,
      },
    ],
    round: {
      ...next.round,
      phase: 'ROUND_END',
      summary,
    },
  };
  return awardPoints(next, winner, trucoPoints);
}

function describeActionForEvent(
  state: GameState,
  action: GameAction,
): { callLabel: string; detail: string } {
  switch (action.type) {
    case 'PLAY_CARD': {
      const card = state.round.hands[action.player].find((c) => c.id === action.cardId);
      const text = card ? formatCard(card) : action.cardId;
      return { callLabel: 'Carta', detail: `Juega ${text}` };
    }
    case 'CALL_ENVIDO': {
      const label = envidoLabel(action.call);
      return { callLabel: label, detail: `¡${label}!` };
    }
    case 'RESPOND_ENVIDO':
      return {
        callLabel: action.accept ? 'Quiero' : 'No quiero',
        detail: action.accept ? '¡Quiero! (Envido)' : 'No quiero (Envido)',
      };
    case 'CALL_FLOR': {
      const label = florLabel(action.call);
      return { callLabel: label, detail: `¡${label}!` };
    }
    case 'RESPOND_FLOR':
      return {
        callLabel: action.accept ? 'Quiero' : 'Me achico',
        detail: action.accept ? '¡Quiero! (Flor)' : 'No quiero / Me achico (Flor)',
      };
    case 'CALL_TRUCO': {
      const label = trucoLabel(action.level);
      return { callLabel: label, detail: `¡${label}!` };
    }
    case 'RESPOND_TRUCO':
      return {
        callLabel: action.accept ? 'Quiero' : 'No quiero',
        detail: action.accept ? '¡Quiero! (Truco)' : 'No quiero (Truco)',
      };
    case 'FOLD':
      return { callLabel: 'Mazo', detail: '¡Me voy al mazo!' };
    default:
      return { callLabel: action.type, detail: action.type };
  }
}

function findRespondsToEventId(
  state: GameState,
  action: GameAction,
): number | null {
  const phase = state.round.phase;
  if (phase !== 'ENVIDO_PENDING' && phase !== 'FLOR_PENDING' && phase !== 'TRUCO_PENDING') {
    return null;
  }
  const targetTypes: Array<GameAction['type']> =
    phase === 'ENVIDO_PENDING'
      ? ['CALL_ENVIDO']
      : phase === 'FLOR_PENDING'
        ? ['CALL_FLOR']
        : ['CALL_TRUCO'];

  for (let i = state.events.length - 1; i >= 0; i -= 1) {
    const ev = state.events[i];
    if (ev.roundNumber !== state.round.number) break;
    if (targetTypes.includes(ev.actionType) && ev.actor !== ('player' in action ? action.player : null)) {
      return ev.id;
    }
  }
  return null;
}

export function dispatchGameAction(
  state: GameState,
  action: GameAction,
  rng: () => number = Math.random,
): GameState {
  const nextState = applyGameAction(state, action, rng);

  // Only record actual player/CPU gameplay actions (skip NEXT_ROUND / NEW_MATCH / no-op)
  if (
    nextState === state ||
    action.type === 'NEW_MATCH' ||
    action.type === 'NEXT_ROUND'
  ) {
    return nextState;
  }

  const snapshot = buildActorSnapshot(state.round, action.player, state.config.conFlor);
  const bluff = evaluateBluff(action, snapshot, state.round.phase);
  const reactionKind = classifyReaction(action, state.round.phase);
  const respondsToEventId = reactionKind !== null ? findRespondsToEventId(state, action) : null;
  const { callLabel, detail } = describeActionForEvent(state, action);

  const event: MatchEvent = {
    id: nextState.nextEventId,
    timestamp: new Date().toISOString(),
    roundNumber: state.round.number,
    mano: state.round.mano,
    trickIndex: state.round.currentTrickIndex,
    phaseBefore: state.round.phase,
    phaseAfter: nextState.round.phase,
    actor: action.player,
    actionType: action.type,
    callLabel,
    detail,
    muestra: state.round.muestra,
    scoresBefore: { ...state.scores },
    scoresAfter: { ...nextState.scores },
    actorSnapshot: snapshot,
    isBluffCandidate: bluff.isBluffCandidate,
    bluffReason: bluff.bluffReason,
    reactionKind,
    respondsToEventId,
  };

  return {
    ...nextState,
    nextEventId: nextState.nextEventId + 1,
    events: [...nextState.events, event],
  };
}

function applyGameAction(
  state: GameState,
  action: GameAction,
  rng: () => number = Math.random,
): GameState {
  if (action.type === 'NEW_MATCH') {
    return createInitialGameState({
      targetScore: state.targetScore,
      conFlor: state.config.conFlor,
      firstMano: 'human',
      rng,
    });
  }

  if (action.type === 'NEXT_ROUND') {
    if (state.matchWinner) return state;
    const nextMano = opponent(state.round.mano);
    const nextRound = createRoundState(state.round.number + 1, nextMano, state.config.conFlor, rng);
    const updated: GameState = {
      ...state,
      round: nextRound,
    };
    return appendLog(
      updated,
      'system',
      `Mano ${nextRound.number} · Muestra: ${formatCard(nextRound.muestra)} · Mano: ${playerLabel(nextMano)}.`,
    );
  }

  const { round } = state;
  if (state.matchWinner || round.phase === 'ROUND_END') return state;
  if (action.player !== round.turn) return state;

  const other = opponent(action.player);

  switch (action.type) {
    case 'FOLD': {
      const bonusNoEnvido =
        round.currentTrickIndex === 0 && !round.envido.resolved && !round.flor.resolved && round.truco.level === 0
          ? 1
          : 0;
      const pts = round.truco.acceptedValue + bonusNoEnvido;
      let next = appendLog(state, action.player, '¡Me voy al mazo!');
      return finishRound(
        next,
        other,
        pts,
        `${playerLabel(action.player)} se fue al mazo`,
      );
    }

    case 'CALL_FLOR': {
      const { call, player } = action;
      const faltaVal = getFaltaValue(state.scores, state.targetScore);

      if (call === 'FLOR') {
        const otherHas = playerHasFlor(round, other);
        const humanDeclared = player === 'human' ? true : round.flor.humanDeclared;
        const cpuDeclared = player === 'cpu' ? true : round.flor.cpuDeclared;

        // If interrupting an envido call, cancel envido
        const clearedEnvido =
          round.phase === 'ENVIDO_PENDING'
            ? { ...round.envido, resolved: true, calls: [], pendingCaller: null, accepted: null }
            : round.envido;

        const returnPhase =
          round.phase === 'TRUCO_PENDING' ? 'TRUCO_PENDING' : round.returnPhase;
        const returnTurn =
          round.phase === 'TRUCO_PENDING' ? player : round.returnTurn;

        let next = appendLog(state, player, '¡Flor!');

        if (!otherHas) {
          // Resolve immediately for 3 pts
          next = {
            ...next,
            round: {
              ...next.round,
              envido: clearedEnvido,
              flor: {
                ...next.round.flor,
                humanDeclared,
                cpuDeclared,
                resolved: true,
                currentCall: 'FLOR',
                pendingCaller: null,
                winner: player,
                resultPoints: 3,
                accepted: false,
                humanPointsShown: player === 'human' ? calculateFlor(next.round.initialHands.human, next.round.muestra) : null,
                cpuPointsShown: player === 'cpu' ? calculateFlor(next.round.initialHands.cpu, next.round.muestra) : null,
              },
              phase: returnPhase,
              turn: returnPhase === 'TRUCO_PENDING' ? returnTurn ?? player : player,
              returnPhase: 'PLAYING',
              returnTurn: null,
            },
          };
          next = appendLog(next, 'system', `${playerLabel(player)} suma 3 puntos por la Flor.`);
          return awardPoints(next, player, 3);
        }

        // Opponent ALSO has Flor -> pending Flor response
        return {
          ...next,
          round: {
            ...next.round,
            envido: clearedEnvido,
            flor: {
              ...next.round.flor,
              humanDeclared,
              cpuDeclared,
              currentCall: 'FLOR',
              pendingCaller: player,
              totalPointsIfAccepted: 3,
              pointsIfRejected: 3,
            },
            phase: 'FLOR_PENDING',
            turn: other,
            returnPhase,
            returnTurn,
          },
        };
      }

      if (call === 'CONTRAFLOR') {
        const next: GameState = {
          ...state,
          round: {
            ...round,
            flor: {
              ...round.flor,
              humanDeclared: player === 'human' ? true : round.flor.humanDeclared,
              cpuDeclared: player === 'cpu' ? true : round.flor.cpuDeclared,
              currentCall: 'CONTRAFLOR',
              pendingCaller: player,
              totalPointsIfAccepted: 6,
              pointsIfRejected: 4,
            },
            phase: 'FLOR_PENDING',
            turn: other,
          },
        };
        return appendLog(next, player, '¡Contraflor!');
      }

      // CONTRAFLOR_AL_RESTO
      const rejectedPts = round.flor.currentCall === 'CONTRAFLOR' ? 6 : 4;
      const next: GameState = {
        ...state,
        round: {
          ...round,
          flor: {
            ...round.flor,
            humanDeclared: player === 'human' ? true : round.flor.humanDeclared,
            cpuDeclared: player === 'cpu' ? true : round.flor.cpuDeclared,
            currentCall: 'CONTRAFLOR_AL_RESTO',
            pendingCaller: player,
            totalPointsIfAccepted: Math.max(4, faltaVal),
            pointsIfRejected: rejectedPts,
          },
          phase: 'FLOR_PENDING',
          turn: other,
        },
      };
      return appendLog(next, player, `¡Contraflor al resto (${Math.max(4, faltaVal)} pts)!`);
    }

    case 'RESPOND_FLOR': {
      const caller = round.flor.pendingCaller ?? other;
      const resumePhase = round.returnPhase;
      const resumeTurn = round.returnTurn ?? round.mano;

      if (!action.accept) {
        const pts = round.flor.pointsIfRejected;
        let next = appendLog(state, action.player, action.player === 'human' ? 'No quiero (me achico).' : 'Me achico.');
        next = {
          ...next,
          round: {
            ...next.round,
            flor: {
              ...next.round.flor,
              resolved: true,
              accepted: false,
              winner: caller,
              resultPoints: pts,
              pendingCaller: null,
            },
            phase: resumePhase,
            turn: resumeTurn,
            returnPhase: 'PLAYING',
            returnTurn: null,
          },
        };
        next = appendLog(next, 'system', `${playerLabel(caller)} gana ${pts} puntos de la Flor.`);
        return awardPoints(next, caller, pts);
      }

      // Accepted: compare Flor points
      const humanVal = calculateFlor(round.initialHands.human, round.muestra);
      const cpuVal = calculateFlor(round.initialHands.cpu, round.muestra);
      const winner: PlayerId =
        humanVal > cpuVal ? 'human' : cpuVal > humanVal ? 'cpu' : round.mano;
      const pts = round.flor.totalPointsIfAccepted;

      let next = appendLog(state, action.player, '¡Quiero!');
      next = {
        ...next,
        round: {
          ...next.round,
          flor: {
            ...next.round.flor,
            resolved: true,
            accepted: true,
            winner,
            resultPoints: pts,
            pendingCaller: null,
            humanPointsShown: humanVal,
            cpuPointsShown: cpuVal,
          },
          phase: resumePhase,
          turn: resumeTurn,
          returnPhase: 'PLAYING',
          returnTurn: null,
        },
      };
      next = appendLog(
        next,
        'system',
        `Flor: Vos ${humanVal} vs Rival ${cpuVal} → Gana ${playerLabel(winner)} (+${pts}).`,
      );
      return awardPoints(next, winner, pts);
    }

    case 'CALL_ENVIDO': {
      const { call, player } = action;
      const prevCalls = round.envido.calls;
      const prevTotal = round.envido.totalPointsIfAccepted;
      const faltaVal = getFaltaValue(state.scores, state.targetScore);

      const newRejected = prevCalls.length === 0 ? 1 : prevTotal;
      let newAccepted = prevTotal;
      if (call === 'ENVIDO') {
        newAccepted = prevTotal + 2;
      } else if (call === 'REAL_ENVIDO') {
        newAccepted = prevTotal + 3;
      } else {
        newAccepted = faltaVal;
      }

      const returnPhase =
        round.phase === 'ENVIDO_PENDING'
          ? round.returnPhase
          : round.phase === 'TRUCO_PENDING'
            ? 'TRUCO_PENDING'
            : 'PLAYING';
      const returnTurn =
        round.phase === 'ENVIDO_PENDING'
          ? round.returnTurn
          : round.phase === 'TRUCO_PENDING'
            ? player
            : round.turn;

      const next: GameState = {
        ...state,
        round: {
          ...round,
          envido: {
            ...round.envido,
            calls: [...prevCalls, call],
            pendingCaller: player,
            totalPointsIfAccepted: newAccepted,
            pointsIfRejected: newRejected,
          },
          phase: 'ENVIDO_PENDING',
          turn: other,
          returnPhase,
          returnTurn,
        },
      };
      const text = call === 'FALTA_ENVIDO' ? `¡Falta Envido (${newAccepted} pts)!` : `¡${envidoLabel(call)}!`;
      return appendLog(next, player, text);
    }

    case 'RESPOND_ENVIDO': {
      const caller = round.envido.pendingCaller ?? other;
      const resumePhase = round.returnPhase;
      const resumeTurn = round.returnTurn ?? round.mano;

      if (!action.accept) {
        const pts = round.envido.pointsIfRejected;
        let next = appendLog(state, action.player, 'No quiero.');
        next = {
          ...next,
          round: {
            ...next.round,
            envido: {
              ...next.round.envido,
              resolved: true,
              accepted: false,
              winner: caller,
              resultPoints: pts,
              pendingCaller: null,
            },
            phase: resumePhase,
            turn: resumeTurn,
            returnPhase: 'PLAYING',
            returnTurn: null,
          },
        };
        next = appendLog(next, 'system', `${playerLabel(caller)} gana ${pts} pt${pts === 1 ? '' : 's'} del envido.`);
        return awardPoints(next, caller, pts);
      }

      const humanVal = calculateEnvido(round.initialHands.human, round.muestra);
      const cpuVal = calculateEnvido(round.initialHands.cpu, round.muestra);
      const winner: PlayerId =
        humanVal > cpuVal ? 'human' : cpuVal > humanVal ? 'cpu' : round.mano;
      const pts = round.envido.totalPointsIfAccepted;

      let next = appendLog(state, action.player, '¡Quiero!');
      next = {
        ...next,
        round: {
          ...next.round,
          envido: {
            ...next.round.envido,
            resolved: true,
            accepted: true,
            winner,
            resultPoints: pts,
            pendingCaller: null,
            humanPointsShown: humanVal,
            cpuPointsShown: cpuVal,
          },
          phase: resumePhase,
          turn: resumeTurn,
          returnPhase: 'PLAYING',
          returnTurn: null,
        },
      };
      next = appendLog(
        next,
        'system',
        `Envido: Vos ${humanVal} vs Rival ${cpuVal} → Gana ${playerLabel(winner)} (+${pts}).`,
      );
      return awardPoints(next, winner, pts);
    }

    case 'CALL_TRUCO': {
      const { level, player } = action;
      // If raising a pending truco, the previous pending level becomes accepted first
      const newAcceptedValue =
        round.phase === 'TRUCO_PENDING' && round.truco.pendingLevel !== null
          ? round.truco.pendingLevel + 1
          : round.truco.acceptedValue;

      const returnTurn =
        round.phase === 'TRUCO_PENDING' ? (round.returnTurn ?? other) : player;

      const next: GameState = {
        ...state,
        round: {
          ...round,
          truco: {
            ...round.truco,
            acceptedValue: newAcceptedValue,
            pendingLevel: level,
            pendingCaller: player,
            owner: other,
          },
          phase: 'TRUCO_PENDING',
          turn: other,
          returnPhase: 'PLAYING',
          returnTurn,
        },
      };
      return appendLog(next, player, `¡${trucoLabel(level)}!`);
    }

    case 'RESPOND_TRUCO': {
      const caller = round.truco.pendingCaller ?? other;
      const pendingLevel = round.truco.pendingLevel ?? 1;

      if (!action.accept) {
        const pts = round.truco.acceptedValue;
        const next = appendLog(state, action.player, 'No quiero.');
        return finishRound(
          next,
          caller,
          pts,
          `${playerLabel(action.player)} no quiso el ${trucoLabel(pendingLevel).toLowerCase()}`,
        );
      }

      const acceptedValue = pendingLevel + 1;
      const resumeTurn = round.returnTurn ?? caller;
      const next: GameState = {
        ...state,
        round: {
          ...round,
          truco: {
            level: pendingLevel,
            acceptedValue,
            pendingLevel: null,
            pendingCaller: null,
            owner: action.player, // responder can raise next
          },
          phase: 'PLAYING',
          turn: resumeTurn,
          returnPhase: 'PLAYING',
          returnTurn: null,
        },
      };
      return appendLog(next, action.player, '¡Quiero!');
    }

    case 'PLAY_CARD': {
      const hand = round.hands[action.player];
      const cardIndex = hand.findIndex((c) => c.id === action.cardId);
      if (cardIndex === -1) return state;

      const card = hand[cardIndex];
      const newHand = [...hand.slice(0, cardIndex), ...hand.slice(cardIndex + 1)];
      const trickIndex = round.currentTrickIndex;
      const currentTrick = round.tricks[trickIndex];
      const updatedPlays = [...currentTrick.plays, { player: action.player, card }];
      const updatedTrick: TrickState = {
        ...currentTrick,
        plays: updatedPlays,
        winner: null,
      };
      const updatedTricks = [...round.tricks];
      updatedTricks[trickIndex] = updatedTrick;

      let next = appendLog(state, action.player, `Juega ${formatCard(card)}.`);

      if (updatedPlays.length < 2) {
        return {
          ...next,
          round: {
            ...next.round,
            hands: { ...round.hands, [action.player]: newHand },
            tricks: updatedTricks,
            turn: other,
          },
        };
      }

      // Trick complete
      const trickWinner = evaluateTrickWinner(updatedTrick, round.muestra);
      updatedTrick.winner = trickWinner;
      updatedTricks[trickIndex] = updatedTrick;

      const roundWinner = evaluateRoundWinner(updatedTricks, round.mano);
      if (roundWinner !== null) {
        next = {
          ...next,
          round: {
            ...next.round,
            hands: { ...round.hands, [action.player]: newHand },
            tricks: updatedTricks,
          },
        };
        return finishRound(
          next,
          roundWinner,
          round.truco.acceptedValue,
          `${playerLabel(roundWinner)} ganó la mano`,
        );
      }

      // Advance to next trick
      const nextTrickTurn = trickWinner === 'parda' ? round.mano : (trickWinner ?? round.mano);
      const trickLabel =
        trickWinner === 'parda'
          ? `Parda la ${trickIndex + 1}ª baza.`
          : `${playerLabel(trickWinner!)} gana la ${trickIndex + 1}ª baza.`;

      next = appendLog(next, 'system', trickLabel);
      return {
        ...next,
        round: {
          ...next.round,
          hands: { ...round.hands, [action.player]: newHand },
          tricks: updatedTricks,
          currentTrickIndex: trickIndex + 1,
          turn: nextTrickTurn,
        },
      };
    }
  }
}
