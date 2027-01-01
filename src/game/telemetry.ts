import { calculateEnvido, calculateFlor, formatCard, getCardTrucoPower, hasFlor } from './cards';
import type {
  ActorSnapshot,
  Card,
  GameAction,
  GameState,
  MatchArchive,
  MatchEvent,
  PlayerId,
  RoundState,
} from './types';

export const STORAGE_KEY = 'truco_uruguayo_matches_v1';

export function generateMatchId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `m-${Date.now()}-${rand}`;
}

export function buildActorSnapshot(
  round: RoundState,
  player: PlayerId,
  conFlor: boolean,
): ActorSnapshot {
  const remainingHand = [...round.hands[player]];
  const initialHand = [...round.initialHands[player]];
  const muestra = round.muestra;
  const powers = remainingHand.map((c) => getCardTrucoPower(c, muestra));
  const avgTrucoPower =
    powers.length > 0 ? Math.round((powers.reduce((a, b) => a + b, 0) / powers.length) * 10) / 10 : 0;
  const maxTrucoPower = powers.length > 0 ? Math.max(...powers) : 0;
  const minTrucoPower = powers.length > 0 ? Math.min(...powers) : 0;

  const playerFlor = conFlor && hasFlor(initialHand, muestra);

  return {
    remainingHand,
    initialHand,
    envidoValue: calculateEnvido(initialHand, muestra),
    hasFlor: playerFlor,
    florValue: playerFlor ? calculateFlor(initialHand, muestra) : null,
    avgTrucoPower,
    maxTrucoPower,
    minTrucoPower,
  };
}

/**
 * Heuristic detector for "mentiras" (bluffs) when calling or raising.
 * - Envido / Real / Falta with envidoValue <= 23
 * - Truco / Retruco / Vale cuatro with no mata/pieza (maxTrucoPower < 87) and low avg (< 78.5)
 * - Raising a pending Truco (Retruco / Vale cuatro) with avg < 80 and no pieza
 */
export function evaluateBluff(
  action: GameAction,
  snapshot: ActorSnapshot,
  phaseBefore: RoundState['phase'],
): { isBluffCandidate: boolean; bluffReason: string | null } {
  if (action.type === 'CALL_ENVIDO') {
    if (snapshot.envidoValue <= 23) {
      return {
        isBluffCandidate: true,
        bluffReason: `Envido bajo (${snapshot.envidoValue})`,
      };
    }
    if (action.call !== 'ENVIDO' && snapshot.envidoValue <= 26) {
      return {
        isBluffCandidate: true,
        bluffReason: `Subida fuerte con envido medio-bajo (${snapshot.envidoValue})`,
      };
    }
  }

  if (action.type === 'CALL_TRUCO') {
    if (snapshot.maxTrucoPower < 87 && snapshot.avgTrucoPower < 78.5) {
      return {
        isBluffCandidate: true,
        bluffReason: `Truco sin mata/pieza y promedio bajo (${snapshot.avgTrucoPower})`,
      };
    }
    if (phaseBefore === 'TRUCO_PENDING' && action.level >= 2 && snapshot.maxTrucoPower < 96 && snapshot.avgTrucoPower < 80) {
      return {
        isBluffCandidate: true,
        bluffReason: `Subida a ${action.level === 2 ? 'Retruco' : 'Vale cuatro'} sin pieza (${snapshot.avgTrucoPower})`,
      };
    }
  }

  return { isBluffCandidate: false, bluffReason: null };
}

export function classifyReaction(
  action: GameAction,
  phaseBefore: RoundState['phase'],
): 'accept' | 'reject' | 'raise' | null {
  if (action.type === 'RESPOND_ENVIDO' || action.type === 'RESPOND_FLOR' || action.type === 'RESPOND_TRUCO') {
    return action.accept ? 'accept' : 'reject';
  }
  if (phaseBefore === 'ENVIDO_PENDING' && action.type === 'CALL_ENVIDO') return 'raise';
  if (phaseBefore === 'FLOR_PENDING' && action.type === 'CALL_FLOR') return 'raise';
  if (phaseBefore === 'TRUCO_PENDING' && action.type === 'CALL_TRUCO') return 'raise';
  return null;
}

export function toMatchArchive(state: GameState): MatchArchive {
  const now = new Date().toISOString();
  return {
    matchId: state.matchId,
    startedAt: state.startedAt,
    updatedAt: now,
    finishedAt: state.matchWinner ? now : null,
    targetScore: state.targetScore,
    conFlor: state.config.conFlor,
    scores: { ...state.scores },
    matchWinner: state.matchWinner,
    rounds: state.roundArchives.map((r) => ({ ...r })),
    events: state.events.map((e) => ({ ...e })),
  };
}

export function loadMatchArchives(): MatchArchive[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchArchive[]) : [];
  } catch {
    return [];
  }
}

export function isLocalStorageAvailable(): boolean {
  try {
    const key = '__truco_ls_test__';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function mergeMatchArchive(existing: MatchArchive[], archive: MatchArchive): MatchArchive[] {
  if (archive.events.length === 0) return existing;
  const idx = existing.findIndex((m) => m.matchId === archive.matchId);
  const updated =
    idx >= 0
      ? [...existing.slice(0, idx), archive, ...existing.slice(idx + 1)]
      : [archive, ...existing];
  // Keep up to 50 matches so storage stays healthy
  return updated.slice(0, 50);
}

export function upsertMatchArchive(state: GameState): MatchArchive[] {
  const archive = toMatchArchive(state);
  const existing = loadMatchArchives();
  const capped = mergeMatchArchive(existing, archive);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
  } catch {
    // Ignore storage quota / sandboxed iframe errors
  }
  return capped;
}

export function clearMatchArchives(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export interface BluffStats {
  totalBluffs: number;
  accepted: number;
  rejected: number;
  raised: number;
  unanswered: number;
  envidoBluffs: number;
  trucoBluffs: number;
}

export interface BluffSummary {
  human: BluffStats;
  cpu: BluffStats;
  totalMatches: number;
  totalEvents: number;
  recentBluffs: Array<{
    matchId: string;
    roundNumber: number;
    actor: PlayerId;
    callLabel: string;
    bluffReason: string;
    reaction: 'accept' | 'reject' | 'raise' | null;
    muestra: Card;
    hand: Card[];
    envidoValue: number;
  }>;
}

function emptyStats(): BluffStats {
  return {
    totalBluffs: 0,
    accepted: 0,
    rejected: 0,
    raised: 0,
    unanswered: 0,
    envidoBluffs: 0,
    trucoBluffs: 0,
  };
}

export function computeBluffSummary(matches: MatchArchive[]): BluffSummary {
  const human = emptyStats();
  const cpu = emptyStats();
  let totalEvents = 0;
  const recentBluffs: BluffSummary['recentBluffs'] = [];

  for (const match of matches) {
    totalEvents += match.events.length;
    const responseByEventId = new Map<number, MatchEvent>();
    for (const ev of match.events) {
      if (ev.respondsToEventId !== null) {
        responseByEventId.set(ev.respondsToEventId, ev);
      }
    }

    for (const ev of match.events) {
      if (!ev.isBluffCandidate) continue;
      const stats = ev.actor === 'human' ? human : cpu;
      stats.totalBluffs += 1;
      if (ev.actionType === 'CALL_ENVIDO') stats.envidoBluffs += 1;
      if (ev.actionType === 'CALL_TRUCO') stats.trucoBluffs += 1;

      const resp = responseByEventId.get(ev.id);
      const reaction = resp?.reactionKind ?? null;
      if (reaction === 'accept') stats.accepted += 1;
      else if (reaction === 'reject') stats.rejected += 1;
      else if (reaction === 'raise') stats.raised += 1;
      else stats.unanswered += 1;

      recentBluffs.push({
        matchId: match.matchId,
        roundNumber: ev.roundNumber,
        actor: ev.actor,
        callLabel: ev.callLabel,
        bluffReason: ev.bluffReason ?? '',
        reaction,
        muestra: ev.muestra,
        hand: ev.actorSnapshot.remainingHand,
        envidoValue: ev.actorSnapshot.envidoValue,
      });
    }
  }

  return {
    human,
    cpu,
    totalMatches: matches.length,
    totalEvents,
    recentBluffs: recentBluffs.slice(-25).reverse(),
  };
}

function csvEscape(value: string | number | boolean | null): string {
  const str = value === null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportEventsToCsv(matches: MatchArchive[]): string {
  const header = [
    'match_id',
    'timestamp',
    'round',
    'mano',
    'trick_index',
    'actor',
    'action_type',
    'call_label',
    'detail',
    'phase_before',
    'phase_after',
    'reaction_kind',
    'responds_to_event_id',
    'muestra',
    'remaining_hand',
    'initial_hand',
    'envido_value',
    'has_flor',
    'avg_truco_power',
    'max_truco_power',
    'is_bluff_candidate',
    'bluff_reason',
    'score_human_before',
    'score_cpu_before',
    'score_human_after',
    'score_cpu_after',
  ].join(',');

  const rows: string[] = [];
  for (const match of matches) {
    for (const ev of match.events) {
      rows.push(
        [
          match.matchId,
          ev.timestamp,
          ev.roundNumber,
          ev.mano,
          ev.trickIndex,
          ev.actor,
          ev.actionType,
          ev.callLabel,
          ev.detail,
          ev.phaseBefore,
          ev.phaseAfter,
          ev.reactionKind,
          ev.respondsToEventId,
          formatCard(ev.muestra),
          ev.actorSnapshot.remainingHand.map(formatCard).join(' | '),
          ev.actorSnapshot.initialHand.map(formatCard).join(' | '),
          ev.actorSnapshot.envidoValue,
          ev.actorSnapshot.hasFlor,
          ev.actorSnapshot.avgTrucoPower,
          ev.actorSnapshot.maxTrucoPower,
          ev.isBluffCandidate,
          ev.bluffReason,
          ev.scoresBefore.human,
          ev.scoresBefore.cpu,
          ev.scoresAfter.human,
          ev.scoresAfter.cpu,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
  }

  return [header, ...rows].join('\n');
}

export function exportMatchesToJson(matches: MatchArchive[]): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      matchCount: matches.length,
      matches,
    },
    null,
    2,
  );
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
