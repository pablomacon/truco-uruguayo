import { calculateEnvido, calculateFlor, getCardTrucoPower } from './cards';
import { getAvailableActions } from './engine';
import type { GameAction, GameState, PlayerId } from './types';

function averageHandStrength(hand: GameState['round']['hands']['cpu'], muestra: GameState['round']['muestra']): number {
  if (hand.length === 0) return 0;
  const total = hand.reduce((sum, c) => sum + getCardTrucoPower(c, muestra), 0);
  return total / hand.length;
}

function hasStrongCard(hand: GameState['round']['hands']['cpu'], muestra: GameState['round']['muestra']): boolean {
  return hand.some((c) => getCardTrucoPower(c, muestra) >= 87); // mata or pieza
}

export function chooseCpuAction(
  state: GameState,
  player: PlayerId = 'cpu',
  rng: () => number = Math.random,
): GameAction | null {
  const actions = getAvailableActions(state, player);
  if (actions.length === 0) return null;

  const { round } = state;
  const hand = round.hands[player];
  const initialHand = round.initialHands[player];
  const muestra = round.muestra;

  // 1. Mandatory Flor
  const florCall = actions.find((a) => a.type === 'CALL_FLOR' && a.call === 'FLOR');
  if (florCall && round.phase !== 'FLOR_PENDING') {
    return florCall;
  }

  // 2. Responding to Flor
  if (round.phase === 'FLOR_PENDING') {
    const florVal = calculateFlor(initialHand, muestra);
    const accept = actions.find((a) => a.type === 'RESPOND_FLOR' && a.accept);
    const reject = actions.find((a) => a.type === 'RESPOND_FLOR' && !a.accept);
    const contraflor = actions.find((a) => a.type === 'CALL_FLOR' && a.call === 'CONTRAFLOR');
    const alResto = actions.find((a) => a.type === 'CALL_FLOR' && a.call === 'CONTRAFLOR_AL_RESTO');

    if (alResto && florVal >= 38 && rng() < 0.75) return alResto;
    if (contraflor && florVal >= 32) return contraflor;
    if (accept && florVal >= 31) return accept;
    if (accept && florVal >= 28 && rng() < 0.5) return accept;
    return reject ?? accept ?? actions[0];
  }

  // 3. Responding to Envido
  if (round.phase === 'ENVIDO_PENDING') {
    const envVal = calculateEnvido(initialHand, muestra);
    const accept = actions.find((a) => a.type === 'RESPOND_ENVIDO' && a.accept);
    const reject = actions.find((a) => a.type === 'RESPOND_ENVIDO' && !a.accept);
    const envidoRaise = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'ENVIDO');
    const realRaise = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'REAL_ENVIDO');
    const faltaRaise = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'FALTA_ENVIDO');

    const isFalta = round.envido.calls.includes('FALTA_ENVIDO');

    if (isFalta) {
      if (envVal >= 33 || (envVal >= 30 && round.mano === player)) return accept ?? actions[0];
      if (envVal >= 29 && rng() < 0.3) return accept ?? actions[0];
      return reject ?? actions[0];
    }

    if (faltaRaise && envVal >= 36 && rng() < 0.6) return faltaRaise;
    if (realRaise && envVal >= 32 && rng() < 0.55) return realRaise;
    if (envidoRaise && envVal >= 29 && rng() < 0.5) return envidoRaise;
    if (envVal >= 27 || (envVal >= 25 && round.mano === player && rng() < 0.7)) {
      return accept ?? actions[0];
    }
    if (envVal >= 23 && rng() < 0.25) return accept ?? actions[0];
    return reject ?? accept ?? actions[0];
  }

  // 4. Responding to Truco
  if (round.phase === 'TRUCO_PENDING') {
    const envVal = calculateEnvido(initialHand, muestra);
    const envidoAction = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'ENVIDO');
    const realAction = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'REAL_ENVIDO');

    // "El envido está primero" if CPU has a great envido
    if (realAction && envVal >= 33 && rng() < 0.75) return realAction;
    if (envidoAction && envVal >= 28 && rng() < 0.75) return envidoAction;

    const avg = averageHandStrength(hand, muestra);
    const hasBig = hasStrongCard(hand, muestra);
    const trick0Won = round.tricks[0].winner === player;
    const trick0Lost = round.tricks[0].winner !== null && round.tricks[0].winner !== 'parda' && round.tricks[0].winner !== player;

    const accept = actions.find((a) => a.type === 'RESPOND_TRUCO' && a.accept);
    const reject = actions.find((a) => a.type === 'RESPOND_TRUCO' && !a.accept);
    const raise = actions.find((a) => a.type === 'CALL_TRUCO');

    let confidence = avg;
    if (hasBig) confidence += 7;
    if (trick0Won) confidence += 6;
    if (trick0Lost) confidence -= 5;

    const pendingLevel = round.truco.pendingLevel ?? 1;
    const raiseThreshold = pendingLevel === 1 ? 89 : 92;
    const acceptThreshold = pendingLevel === 1 ? 77 : pendingLevel === 2 ? 81 : 84;

    if (raise && confidence >= raiseThreshold && rng() < 0.65) {
      return raise;
    }
    if (accept && (confidence >= acceptThreshold || (confidence >= acceptThreshold - 4 && rng() < 0.35))) {
      return accept;
    }
    return reject ?? accept ?? actions[0];
  }

  // 5. PLAYING phase
  // Maybe call Envido on trick 0 if strong
  const envVal = calculateEnvido(initialHand, muestra);
  const envidoCall = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'ENVIDO');
  const realCall = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'REAL_ENVIDO');
  const faltaCall = actions.find((a) => a.type === 'CALL_ENVIDO' && a.call === 'FALTA_ENVIDO');

  if (envidoCall || realCall || faltaCall) {
    if (faltaCall && envVal >= 36 && rng() < 0.35) return faltaCall;
    if (realCall && envVal >= 32 && rng() < 0.45) return realCall;
    if (envidoCall && envVal >= 27 && rng() < 0.75) return envidoCall;
    if (envidoCall && envVal >= 24 && rng() < 0.25) return envidoCall;
  }

  // Maybe call Truco
  const trucoCall = actions.find((a) => a.type === 'CALL_TRUCO');
  if (trucoCall) {
    const avg = averageHandStrength(hand, muestra);
    const hasBig = hasStrongCard(hand, muestra);
    const trick0Won = round.tricks[0].winner === player;
    const shouldCallTruco =
      (hasBig && avg >= 83 && rng() < 0.55) ||
      (trick0Won && avg >= 81 && rng() < 0.5) ||
      (round.currentTrickIndex === 2 && hand.length === 1 && getCardTrucoPower(hand[0], muestra) >= 87 && rng() < 0.7);
    if (shouldCallTruco) return trucoCall;
  }

  // Choose which card to play
  const cardActions = actions.filter((a): a is Extract<GameAction, { type: 'PLAY_CARD' }> => a.type === 'PLAY_CARD');
  if (cardActions.length === 0) return actions[0];

  const cardsWithPower = cardActions
    .map((action) => {
      const card = hand.find((c) => c.id === action.cardId)!;
      return { action, card, power: getCardTrucoPower(card, muestra) };
    })
    .sort((a, b) => a.power - b.power);

  const currentTrick = round.tricks[round.currentTrickIndex];
  const opponentPlay = currentTrick.plays.find((p) => p.player !== player);

  if (opponentPlay) {
    const oppPower = getCardTrucoPower(opponentPlay.card, muestra);
    // Win with the weakest card that beats opponent
    const winning = cardsWithPower.find((c) => c.power > oppPower);
    if (winning) return winning.action;
    // Otherwise tie if possible (especially on trick 0 if we are mano)
    const tying = cardsWithPower.find((c) => c.power === oppPower);
    if (tying && (round.mano === player || round.currentTrickIndex >= 1)) {
      return tying.action;
    }
    // Otherwise throw weakest card
    return cardsWithPower[0].action;
  }

  // Leading a trick:
  if (round.currentTrickIndex === 0) {
    // Lead with middle or strongest if we have a decent hand, avoid wasting a pieza unnecessarily if we have 2 good cards
    if (cardsWithPower.length === 3) {
      return rng() < 0.55 ? cardsWithPower[1].action : cardsWithPower[2].action;
    }
  }

  // On trick 2+, lead strongest
  return cardsWithPower[cardsWithPower.length - 1].action;
}
