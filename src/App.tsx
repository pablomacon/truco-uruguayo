import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActionBar } from './components/ActionBar';
import { DataDialog } from './components/DataDialog';
import { RulesDialog } from './components/RulesDialog';
import { Scoreboard } from './components/Scoreboard';
import { SpanishCard } from './components/SpanishCard';
import { chooseCpuAction } from './game/ai';
import { calculateEnvido, calculateFlor, isPiezaRank, SUIT_LABELS } from './game/cards';
import {
  createInitialGameState,
  dispatchGameAction,
  envidoLabel,
  florLabel,
  getAvailableActions,
  playerLabel,
  trucoLabel,
} from './game/engine';
import {
  isLocalStorageAvailable,
  loadMatchArchives,
  mergeMatchArchive,
  toMatchArchive,
  upsertMatchArchive,
} from './game/telemetry';
import type { GameAction, GameState, MatchArchive } from './game/types';

function getStatusMessage(state: GameState): { text: string; pending: boolean } {
  const { round, matchWinner } = state;

  if (matchWinner) {
    return {
      text:
        matchWinner === 'human'
          ? `¡Ganaste la partida ${state.scores.human} a ${state.scores.cpu}!`
          : `Ganó el rival ${state.scores.cpu} a ${state.scores.human}.`,
      pending: true,
    };
  }

  if (round.phase === 'ROUND_END' && round.summary) {
    return {
      text: `${round.summary.reason} (+${round.summary.trucoPoints} pts).`,
      pending: false,
    };
  }

  if (round.phase === 'FLOR_PENDING') {
    const call = round.flor.currentCall ? florLabel(round.flor.currentCall) : 'Flor';
    if (round.turn === 'human') {
      return {
        text: `El rival cantó ${call} (${round.flor.totalPointsIfAccepted} pts). ¿Cómo respondés?`,
        pending: true,
      };
    }
    return { text: `Esperando respuesta del rival a tu ${call}...`, pending: false };
  }

  if (round.phase === 'ENVIDO_PENDING') {
    const last = round.envido.calls[round.envido.calls.length - 1];
    const callName = last ? envidoLabel(last) : 'Envido';
    if (round.turn === 'human') {
      return {
        text: `El rival cantó ${callName} (${round.envido.totalPointsIfAccepted} pts). ¿Querés?`,
        pending: true,
      };
    }
    return { text: `El rival está pensando tu ${callName}...`, pending: false };
  }

  if (round.phase === 'TRUCO_PENDING') {
    const callName = trucoLabel(round.truco.pendingLevel ?? 1);
    if (round.turn === 'human') {
      return {
        text: `El rival cantó ¡${callName}! ¿Querés?`,
        pending: true,
      };
    }
    return { text: `El rival está pensando tu ${callName}...`, pending: false };
  }

  if (round.turn === 'human') {
    if (round.flor.humanHasFlor && !round.flor.humanDeclared && round.currentTrickIndex === 0) {
      return { text: 'Tenés Flor obligatoria. Cantala para seguir jugando.', pending: true };
    }
    return { text: 'Tu turno: elegí una carta o cantá.', pending: false };
  }

  return { text: 'Turno del rival...', pending: false };
}

export function App() {
  const [state, setState] = useState<GameState>(() =>
    createInitialGameState({ targetScore: 40, conFlor: true, firstMano: 'human' }),
  );
  const [rulesOpen, setRulesOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [storageAvailable] = useState(() => isLocalStorageAvailable());
  const [archives, setArchives] = useState<MatchArchive[]>(() => loadMatchArchives());

  const handleAction = useCallback((action: GameAction) => {
    setState((prev) => {
      if (action.type === 'NEW_MATCH' && prev.events.length > 0) {
        const snapshot = toMatchArchive(prev);
        setArchives((curr) => mergeMatchArchive(curr, snapshot));
      }
      return dispatchGameAction(prev, action);
    });
  }, []);

  // Auto-save full match telemetry whenever new events are recorded
  useEffect(() => {
    if (state.events.length === 0) return;
    upsertMatchArchive(state);
  }, [state]);

  // CPU turn loop with brief natural delay
  useEffect(() => {
    if (state.matchWinner || state.round.phase === 'ROUND_END') return;
    if (state.round.turn !== 'cpu') return;

    const delay = state.round.phase === 'PLAYING' ? 750 : 900;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.matchWinner || prev.round.phase === 'ROUND_END' || prev.round.turn !== 'cpu') {
          return prev;
        }
        const cpuAction = chooseCpuAction(prev, 'cpu');
        if (!cpuAction) return prev;
        return dispatchGameAction(prev, cpuAction);
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [state]);

  const humanActions = useMemo(() => getAvailableActions(state, 'human'), [state]);
  const playableCardIds = useMemo(
    () =>
      new Set(
        humanActions
          .filter((a): a is Extract<GameAction, { type: 'PLAY_CARD' }> => a.type === 'PLAY_CARD')
          .map((a) => a.cardId),
      ),
    [humanActions],
  );

  const { round } = state;
  const humanHasFlor = round.flor.humanHasFlor;
  const humanPointsValue = humanHasFlor
    ? calculateFlor(round.initialHands.human, round.muestra)
    : calculateEnvido(round.initialHands.human, round.muestra);

  const status = getStatusMessage(state);
  const muestraIsPieza = isPiezaRank(round.muestra.rank);
  const recentLog = useMemo(() => [...state.log].reverse(), [state.log]);

  const mergedArchives = useMemo(() => {
    if (state.events.length === 0) return archives;
    return mergeMatchArchive(archives, toMatchArchive(state));
  }, [archives, state]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <h1>Truco Uruguayo</h1>
          <span className="brand-sub">1 vs 1 · Con flor</span>
        </div>
        <div className="top-actions">
          <button
            id="btn-data"
            type="button"
            className="icon-btn"
            onClick={() => {
              const fromDisk = loadMatchArchives();
              setArchives((curr) => {
                let next = curr;
                for (const m of fromDisk) next = mergeMatchArchive(next, m);
                return state.events.length > 0 ? mergeMatchArchive(next, toMatchArchive(state)) : next;
              });
              setDataOpen(true);
            }}
          >
            Datos / Mentiras ({state.events.length})
          </button>
          <button
            id="btn-rules"
            type="button"
            className="icon-btn"
            onClick={() => setRulesOpen(true)}
          >
            Reglas
          </button>
          <button
            id="btn-new-match"
            type="button"
            className="icon-btn"
            onClick={() => handleAction({ type: 'NEW_MATCH' })}
          >
            Nueva partida
          </button>
        </div>
      </header>

      <div className="game-layout">
        <main className="table-surface" aria-label="Mesa de truco">
          {/* CPU Zone */}
          <section className="zone" aria-label="Mano del rival">
            <div className="zone-header">
              <span className="zone-name">Rival (IA)</span>
              {round.mano === 'cpu' && <span className="mano-chip">Mano</span>}
              {round.turn === 'cpu' && round.phase !== 'ROUND_END' && !state.matchWinner && (
                <span className="turn-chip">Pensando</span>
              )}
              {round.envido.accepted && round.envido.cpuPointsShown !== null && (
                <span className="envido-chip">Envido: {round.envido.cpuPointsShown}</span>
              )}
              {round.flor.cpuDeclared && round.flor.cpuPointsShown !== null && (
                <span className="envido-chip flor-chip">Flor: {round.flor.cpuPointsShown}</span>
              )}
            </div>
            <div className="hand-row">
              {round.hands.cpu.map((card) => (
                <SpanishCard
                  key={card.id}
                  card={round.phase === 'ROUND_END' ? card : undefined}
                  faceDown={round.phase !== 'ROUND_END'}
                  muestra={round.muestra}
                  size="md"
                  ariaLabel="Carta del rival"
                />
              ))}
            </div>
          </section>

          {/* Center Arena: Muestra + Tricks */}
          <div className="center-arena">
            <div className="muestra-area">
              <span className="muestra-label">Muestra</span>
              <div className="muestra-stack">
                <div className="deck-shadow">
                  <SpanishCard faceDown size="sm" ariaLabel="Mazo" />
                </div>
                <div className="muestra-card-wrap">
                  <SpanishCard card={round.muestra} size="md" ariaLabel={`Muestra: ${round.muestra.rank} de ${SUIT_LABELS[round.muestra.suit]}`} />
                </div>
              </div>
              <span className="muestra-suit-hint">
                Piezas de {SUIT_LABELS[round.muestra.suit]}
                {muestraIsPieza ? ' (12 alcahuete)' : ''}
              </span>
            </div>

            <div className="tricks-board">
              <div className="tricks-grid" aria-label="Bazas de la mano">
                {round.tricks.map((trick, idx) => {
                  const cpuPlay = trick.plays.find((p) => p.player === 'cpu');
                  const humanPlay = trick.plays.find((p) => p.player === 'human');
                  const isActive = round.currentTrickIndex === idx && round.phase !== 'ROUND_END';
                  const winnerTagClass =
                    trick.winner === 'human'
                      ? 'trick-winner-tag trick-winner-tag--human'
                      : trick.winner === 'cpu'
                        ? 'trick-winner-tag trick-winner-tag--cpu'
                        : 'trick-winner-tag';

                  return (
                    <div
                      key={idx}
                      className={`trick-slot ${isActive ? 'trick-slot--active' : ''}`}
                    >
                      <span className="trick-slot-label">{idx + 1}ª baza</span>
                      <div className="trick-cards">
                        {cpuPlay && (
                          <div className="trick-card-cpu">
                            <SpanishCard card={cpuPlay.card} muestra={round.muestra} size="sm" played />
                          </div>
                        )}
                        {humanPlay && (
                          <div className={cpuPlay ? 'trick-card-human' : ''}>
                            <SpanishCard card={humanPlay.card} muestra={round.muestra} size="sm" played />
                          </div>
                        )}
                      </div>
                      {trick.winner && (
                        <span className={winnerTagClass}>
                          {trick.winner === 'parda' ? 'Parda' : `Gana ${playerLabel(trick.winner)}`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Status Banner */}
          <div
            className={`status-banner ${status.pending ? 'status-banner--pending' : ''}`}
            role="status"
            aria-live="polite"
          >
            {status.text}
          </div>

          {/* Round End / Match End Card OR Action Bar */}
          {round.phase === 'ROUND_END' || state.matchWinner ? (
            <div className="round-end-card">
              <h2>
                {state.matchWinner
                  ? state.matchWinner === 'human'
                    ? '¡Partida ganada!'
                    : 'Partida terminada'
                  : `Fin de la mano ${round.number}`}
              </h2>
              <div className="round-end-details">
                {round.summary?.florSummary && <span>Flor: {round.summary.florSummary}</span>}
                {round.summary?.envidoSummary && <span>Envido: {round.summary.envidoSummary}</span>}
                {round.summary && (
                  <span>
                    Mano: {round.summary.reason} (+{round.summary.trucoPoints} pts)
                  </span>
                )}
              </div>
              {state.matchWinner ? (
                <button
                  id="btn-play-again"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleAction({ type: 'NEW_MATCH' })}
                >
                  Jugar otra partida
                </button>
              ) : (
                <button
                  id="btn-next-round"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleAction({ type: 'NEXT_ROUND' })}
                >
                  Siguiente mano
                </button>
              )}
            </div>
          ) : (
            <ActionBar state={state} actions={humanActions} onAction={handleAction} />
          )}

          {/* Human Zone */}
          <section className="zone" aria-label="Tu mano">
            <div className="hand-row hand-row--human">
              {round.hands.human.map((card) => {
                const isPlayable = playableCardIds.has(card.id);
                return (
                  <SpanishCard
                    key={card.id}
                    card={card}
                    muestra={round.muestra}
                    size="lg"
                    playable={isPlayable}
                    onClick={
                      isPlayable
                        ? () => handleAction({ type: 'PLAY_CARD', player: 'human', cardId: card.id })
                        : undefined
                    }
                  />
                );
              })}
            </div>
            <div className="zone-header">
              <span className="zone-name">Vos</span>
              {round.mano === 'human' && <span className="mano-chip">Mano</span>}
              <span className={`envido-chip ${humanHasFlor ? 'flor-chip' : ''}`}>
                {humanHasFlor ? `Flor: ${humanPointsValue}` : `Envido: ${humanPointsValue}`}
              </span>
              {round.truco.level > 0 && (
                <span className="envido-chip">
                  {trucoLabel(round.truco.level)} ({round.truco.acceptedValue} pts)
                </span>
              )}
            </div>
          </section>
        </main>

        {/* Sidebar */}
        <aside className="sidebar" aria-label="Anotador e historial">
          <Scoreboard
            humanScore={state.scores.human}
            cpuScore={state.scores.cpu}
            targetScore={state.targetScore}
          />

          <section className="panel" aria-label="Historial de jugadas">
            <h2 className="panel-title">Historial · Mano {round.number}</h2>
            <ul className="log-list">
              {recentLog.map((entry) => (
                <li key={entry.id} className="log-item">
                  <span className={`log-actor log-actor--${entry.actor}`}>
                    {entry.actor === 'system' ? '•' : `${playerLabel(entry.actor)}:`}
                  </span>
                  {entry.text}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <RulesDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <DataDialog
        open={dataOpen}
        matches={mergedArchives}
        storageAvailable={storageAvailable}
        onClose={() => setDataOpen(false)}
        onCleared={() => setArchives([])}
      />
    </div>
  );
}

export default App;
