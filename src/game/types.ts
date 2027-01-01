export type Suit = 'espadas' | 'bastos' | 'oros' | 'copas';

export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export type PlayerId = 'human' | 'cpu';

export type EnvidoCallType = 'ENVIDO' | 'REAL_ENVIDO' | 'FALTA_ENVIDO';

export type FlorCallType = 'FLOR' | 'CONTRAFLOR' | 'CONTRAFLOR_AL_RESTO';

export type TrucoLevel = 0 | 1 | 2 | 3; // 0: none(1), 1: truco(2), 2: retruco(3), 3: vale cuatro(4)

export type Phase =
  | 'PLAYING'
  | 'ENVIDO_PENDING'
  | 'FLOR_PENDING'
  | 'TRUCO_PENDING'
  | 'ROUND_END'
  | 'MATCH_END';

export interface TrickPlay {
  player: PlayerId;
  card: Card;
}

export interface TrickState {
  plays: TrickPlay[];
  winner: PlayerId | 'parda' | null;
}

export interface EnvidoState {
  resolved: boolean;
  calls: EnvidoCallType[];
  pendingCaller: PlayerId | null;
  totalPointsIfAccepted: number;
  pointsIfRejected: number;
  winner: PlayerId | null;
  resultPoints: number;
  humanPointsShown: number | null;
  cpuPointsShown: number | null;
  accepted: boolean | null;
}

export interface FlorState {
  humanHasFlor: boolean;
  cpuHasFlor: boolean;
  humanDeclared: boolean;
  cpuDeclared: boolean;
  resolved: boolean;
  currentCall: FlorCallType | null;
  pendingCaller: PlayerId | null;
  totalPointsIfAccepted: number;
  pointsIfRejected: number;
  winner: PlayerId | null;
  resultPoints: number;
  accepted: boolean | null;
  humanPointsShown: number | null;
  cpuPointsShown: number | null;
}

export interface TrucoState {
  level: TrucoLevel;
  acceptedValue: number; // 1, 2, 3, or 4
  pendingLevel: TrucoLevel | null;
  pendingCaller: PlayerId | null;
  owner: PlayerId | null; // player who holds the right to raise next (actually opponent of last caller)
}

export interface LogEntry {
  id: number;
  round: number;
  actor: PlayerId | 'system';
  text: string;
}

export interface RoundSummary {
  winner: PlayerId | null;
  reason: string;
  trucoPoints: number;
  envidoSummary: string | null;
  florSummary: string | null;
}

export interface RoundState {
  number: number;
  mano: PlayerId;
  turn: PlayerId;
  muestra: Card;
  hands: Record<PlayerId, Card[]>;
  initialHands: Record<PlayerId, Card[]>;
  tricks: TrickState[];
  currentTrickIndex: number;
  envido: EnvidoState;
  flor: FlorState;
  truco: TrucoState;
  phase: Exclude<Phase, 'MATCH_END'>;
  /** Phase to return to after resolving an interrupting envido/flor call (e.g., 'TRUCO_PENDING') */
  returnPhase: 'PLAYING' | 'TRUCO_PENDING';
  returnTurn: PlayerId | null;
  summary: RoundSummary | null;
}

export interface ActorSnapshot {
  remainingHand: Card[];
  initialHand: Card[];
  envidoValue: number;
  hasFlor: boolean;
  florValue: number | null;
  avgTrucoPower: number;
  maxTrucoPower: number;
  minTrucoPower: number;
}

export interface MatchEvent {
  id: number;
  timestamp: string;
  roundNumber: number;
  mano: PlayerId;
  trickIndex: number;
  phaseBefore: RoundState['phase'];
  phaseAfter: RoundState['phase'];
  actor: PlayerId;
  actionType: GameAction['type'];
  callLabel: string;
  detail: string;
  muestra: Card;
  scoresBefore: Record<PlayerId, number>;
  scoresAfter: Record<PlayerId, number>;
  actorSnapshot: ActorSnapshot;
  isBluffCandidate: boolean;
  bluffReason: string | null;
  /** If this event responded to a preceding call, records the reaction kind */
  reactionKind: 'accept' | 'reject' | 'raise' | null;
  /** Event id of the call being responded to, if any */
  respondsToEventId: number | null;
}

export interface RoundArchive {
  roundNumber: number;
  mano: PlayerId;
  muestra: Card;
  initialHands: Record<PlayerId, Card[]>;
  summary: RoundSummary;
}

export interface MatchArchive {
  matchId: string;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
  targetScore: number;
  conFlor: boolean;
  scores: Record<PlayerId, number>;
  matchWinner: PlayerId | null;
  rounds: RoundArchive[];
  events: MatchEvent[];
}

export interface GameState {
  matchId: string;
  startedAt: string;
  targetScore: number;
  scores: Record<PlayerId, number>;
  matchWinner: PlayerId | null;
  round: RoundState;
  log: LogEntry[];
  nextLogId: number;
  events: MatchEvent[];
  nextEventId: number;
  roundArchives: RoundArchive[];
  config: {
    conFlor: boolean;
  };
}

export type GameAction =
  | { type: 'PLAY_CARD'; player: PlayerId; cardId: string }
  | { type: 'CALL_ENVIDO'; player: PlayerId; call: EnvidoCallType }
  | { type: 'RESPOND_ENVIDO'; player: PlayerId; accept: boolean }
  | { type: 'CALL_FLOR'; player: PlayerId; call: FlorCallType }
  | { type: 'RESPOND_FLOR'; player: PlayerId; accept: boolean }
  | { type: 'CALL_TRUCO'; player: PlayerId; level: 1 | 2 | 3 }
  | { type: 'RESPOND_TRUCO'; player: PlayerId; accept: boolean }
  | { type: 'FOLD'; player: PlayerId }
  | { type: 'NEXT_ROUND' }
  | { type: 'NEW_MATCH' };
