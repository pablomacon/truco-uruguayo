import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCard } from '../game/cards';
import { playerLabel } from '../game/engine';
import {
  clearMatchArchives,
  computeBluffSummary,
  exportEventsToCsv,
  exportMatchesToJson,
  triggerDownload,
} from '../game/telemetry';
import type { MatchArchive } from '../game/types';

interface DataDialogProps {
  open: boolean;
  matches: MatchArchive[];
  storageAvailable: boolean;
  onClose: () => void;
  onCleared: () => void;
}

const REACTION_LABEL: Record<string, string> = {
  accept: 'Aceptó (Quiero)',
  reject: 'Se achicó (No quiero)',
  raise: 'Subió la apuesta',
};

export function DataDialog({
  open,
  matches,
  storageAvailable,
  onClose,
  onCleared,
}: DataDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const summary = useMemo(() => computeBluffSummary(matches), [matches]);
  const jsonText = useMemo(() => exportMatchesToJson(matches), [matches]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setCopied(false);
      setConfirmClear(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without native closedby support
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleDownloadJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      jsonText,
      `truco-uruguayo-historial-${stamp}.json`,
      'application/json;charset=utf-8',
    );
  };

  const handleDownloadCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      exportEventsToCsv(matches),
      `truco-uruguayo-jugadas-${stamp}.csv`,
      'text/csv;charset=utf-8',
    );
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setShowRawJson(true);
      window.setTimeout(() => {
        textareaRef.current?.focus();
        textareaRef.current?.select();
      }, 0);
    }
  };

  const handleClear = () => {
    clearMatchArchives();
    setConfirmClear(false);
    setShowRawJson(false);
    onCleared();
  };

  return (
    <dialog
      ref={ref}
      id="data-dialog"
      className="rules-dialog data-dialog"
      aria-labelledby="data-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-header">
        <h1 id="data-dialog-title">Historial y Mentiras</h1>
        <form method="dialog">
          <button type="submit" className="icon-btn" value="close" autoFocus>
            Cerrar
          </button>
        </form>
      </div>

      <div className="data-body">
        <p className="data-intro">
          {storageAvailable ? (
            <>
              Todas las partidas se guardan automáticamente en este navegador (<code>localStorage</code>) con las
              cartas reales de cada jugador, la muestra y la reacción del rival ante cada canto.
            </>
          ) : (
            <>
              Este entorno bloquea <code>localStorage</code>, así que el historial se guarda{' '}
              <strong>en memoria durante esta sesión</strong>. Usá <strong>Ver JSON</strong> o{' '}
              <strong>Descargar</strong> antes de cerrar la ventana.
            </>
          )}
        </p>

        <div className="data-meta-row">
          <span className="envido-chip">
            {summary.totalMatches} partida{summary.totalMatches === 1 ? '' : 's'}
          </span>
          <span className="envido-chip">{summary.totalEvents} jugadas registradas</span>
        </div>

        <div className="bluff-grid">
          <div className="bluff-card">
            <h2>Tus mentiras ({summary.human.totalBluffs})</h2>
            <p className="bluff-sub">
              Envido: {summary.human.envidoBluffs} · Truco: {summary.human.trucoBluffs}
            </p>
            <ul className="bluff-stats-list">
              <li>La IA aceptó: <strong>{summary.human.accepted}</strong></li>
              <li>La IA se achicó: <strong>{summary.human.rejected}</strong></li>
              <li>La IA subió: <strong>{summary.human.raised}</strong></li>
            </ul>
          </div>

          <div className="bluff-card">
            <h2>Mentiras de la IA ({summary.cpu.totalBluffs})</h2>
            <p className="bluff-sub">
              Envido: {summary.cpu.envidoBluffs} · Truco: {summary.cpu.trucoBluffs}
            </p>
            <ul className="bluff-stats-list">
              <li>Vos aceptaste: <strong>{summary.cpu.accepted}</strong></li>
              <li>Vos te achicaste: <strong>{summary.cpu.rejected}</strong></li>
              <li>Vos subiste: <strong>{summary.cpu.raised}</strong></li>
            </ul>
          </div>
        </div>

        <div className="data-export-row">
          <button
            id="btn-export-json"
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadJson}
            disabled={summary.totalEvents === 0}
          >
            Descargar JSON
          </button>
          <button
            id="btn-export-csv"
            type="button"
            className="btn btn-envido"
            onClick={handleDownloadCsv}
            disabled={summary.totalEvents === 0}
          >
            Descargar CSV
          </button>
          <button
            id="btn-copy-json"
            type="button"
            className="btn btn-ghost"
            onClick={handleCopyJson}
            disabled={summary.totalEvents === 0}
          >
            {copied ? '¡Copiado!' : 'Copiar JSON'}
          </button>
          <button
            id="btn-toggle-json"
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowRawJson((v) => !v)}
            disabled={summary.totalEvents === 0}
          >
            {showRawJson ? 'Ocultar JSON' : 'Ver JSON'}
          </button>
        </div>

        {showRawJson && summary.totalEvents > 0 && (
          <textarea
            ref={textareaRef}
            readOnly
            value={jsonText}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="JSON completo de partidas"
            style={{
              width: '100%',
              minHeight: '140px',
              borderRadius: '8px',
              border: '1px solid rgba(246, 241, 227, 0.2)',
              background: 'rgba(0, 0, 0, 0.35)',
              color: 'var(--text-light)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '0.72rem',
              padding: '8px',
            }}
          />
        )}

        {summary.recentBluffs.length > 0 && (
          <div className="bluff-recent">
            <h2>Últimas mentiras detectadas</h2>
            <ul className="bluff-recent-list">
              {summary.recentBluffs.map((b, idx) => (
                <li key={`${b.matchId}-${b.roundNumber}-${idx}`} className="bluff-recent-item">
                  <div>
                    <strong className={b.actor === 'human' ? 'log-actor--human' : 'log-actor--cpu'}>
                      {playerLabel(b.actor)}
                    </strong>{' '}
                    cantó <strong>{b.callLabel}</strong> (Mano {b.roundNumber}) ·{' '}
                    <span className="bluff-reason">{b.bluffReason}</span>
                  </div>
                  <div className="bluff-recent-meta">
                    Cartas: {b.hand.map(formatCard).join(', ')} · Muestra: {formatCard(b.muestra)} · Reacción:{' '}
                    <strong>{b.reaction ? REACTION_LABEL[b.reaction] : 'Sin respuesta'}</strong>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="data-footer">
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setConfirmClear(true)}
              disabled={matches.length === 0}
            >
              Borrar historial guardado
            </button>
          ) : (
            <div className="confirm-clear-row">
              <span>¿Seguro que querés borrar todas las partidas guardadas?</span>
              <button type="button" className="btn btn-danger" onClick={handleClear}>
                Sí, borrar
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
