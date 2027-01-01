import { envidoLabel, florLabel, getFaltaValue, trucoLabel } from '../game/engine';
import type { GameAction, GameState } from '../game/types';

interface ActionBarProps {
  state: GameState;
  actions: GameAction[];
  onAction: (action: GameAction) => void;
}

export function ActionBar({ state, actions, onAction }: ActionBarProps) {
  const { round, scores, targetScore } = state;
  const faltaVal = getFaltaValue(scores, targetScore);

  const nonCardActions = actions.filter((a) => a.type !== 'PLAY_CARD' && a.type !== 'NEXT_ROUND');

  if (nonCardActions.length === 0) {
    return null;
  }

  return (
    <div className="action-bar" role="group" aria-label="Acciones disponibles">
      {nonCardActions.map((action) => {
        if (action.type === 'CALL_FLOR') {
          const label =
            action.call === 'CONTRAFLOR_AL_RESTO'
              ? `${florLabel(action.call)} (${Math.max(4, faltaVal)} pts)`
              : `¡${florLabel(action.call)}!`;
          return (
            <button
              key={`flor-${action.call}`}
              id={`btn-flor-${action.call.toLowerCase()}`}
              type="button"
              className="btn btn-flor"
              onClick={() => onAction(action)}
            >
              {label}
            </button>
          );
        }

        if (action.type === 'RESPOND_FLOR') {
          const label = action.accept ? 'Quiero' : round.flor.currentCall === 'FLOR' ? 'Me achico' : 'No quiero';
          return (
            <button
              key={`resp-flor-${action.accept}`}
              id={`btn-flor-${action.accept ? 'quiero' : 'no-quiero'}`}
              type="button"
              className={`btn ${action.accept ? 'btn-success' : 'btn-danger'}`}
              onClick={() => onAction(action)}
            >
              {label}
            </button>
          );
        }

        if (action.type === 'CALL_ENVIDO') {
          const label =
            action.call === 'FALTA_ENVIDO'
              ? `Falta Envido (${faltaVal})`
              : envidoLabel(action.call);
          return (
            <button
              key={`envido-${action.call}`}
              id={`btn-envido-${action.call.toLowerCase()}`}
              type="button"
              className="btn btn-envido"
              onClick={() => onAction(action)}
            >
              {label}
            </button>
          );
        }

        if (action.type === 'RESPOND_ENVIDO') {
          return (
            <button
              key={`resp-envido-${action.accept}`}
              id={`btn-envido-${action.accept ? 'quiero' : 'no-quiero'}`}
              type="button"
              className={`btn ${action.accept ? 'btn-success' : 'btn-danger'}`}
              onClick={() => onAction(action)}
            >
              {action.accept ? `Quiero (${round.envido.totalPointsIfAccepted})` : 'No quiero'}
            </button>
          );
        }

        if (action.type === 'CALL_TRUCO') {
          return (
            <button
              key={`truco-${action.level}`}
              id={`btn-truco-${action.level}`}
              type="button"
              className="btn btn-truco"
              onClick={() => onAction(action)}
            >
              {trucoLabel(action.level)}
            </button>
          );
        }

        if (action.type === 'RESPOND_TRUCO') {
          return (
            <button
              key={`resp-truco-${action.accept}`}
              id={`btn-truco-${action.accept ? 'quiero' : 'no-quiero'}`}
              type="button"
              className={`btn ${action.accept ? 'btn-success' : 'btn-danger'}`}
              onClick={() => onAction(action)}
            >
              {action.accept ? 'Quiero' : 'No quiero'}
            </button>
          );
        }

        if (action.type === 'FOLD') {
          return (
            <button
              key="fold"
              id="btn-mazo"
              type="button"
              className="btn btn-ghost"
              onClick={() => onAction(action)}
            >
              Irse al mazo
            </button>
          );
        }

        return null;
      })}
    </div>
  );
}
