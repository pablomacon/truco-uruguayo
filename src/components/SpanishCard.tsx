import { formatCard, getCardDisplayRole, isAlcahuete } from '../game/cards';
import type { Card, Suit } from '../game/types';

interface SpanishCardProps {
  card?: Card;
  faceDown?: boolean;
  muestra?: Card;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  played?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const SUIT_COLOR: Record<Suit, string> = {
  espadas: 'var(--suit-espadas)',
  bastos: 'var(--suit-bastos)',
  oros: 'var(--suit-oros)',
  copas: 'var(--suit-copas)',
};

function SuitIcon({ suit, size = 20 }: { suit: Suit; size?: number }) {
  switch (suit) {
    case 'oros':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#f0c24b" stroke="#9e6a08" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="5" fill="none" stroke="#9e6a08" strokeWidth="1.2" />
          <path d="M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2" stroke="#9e6a08" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'copas':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M7 4h10v4c0 3.2-2.2 5.7-5 6-2.8-.3-5-2.8-5-6V4Z"
            fill="#c93636"
            stroke="#741515"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="10.7" y="13.8" width="2.6" height="4.2" fill="#d69c2f" stroke="#741515" strokeWidth="1" />
          <path d="M7.5 19.5h9" stroke="#741515" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'espadas':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2.5 14.3 6v9.2h-4.6V6L12 2.5Z"
            fill="#4d82b3"
            stroke="#163552"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M7.5 15.2h9" stroke="#c9952a" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="10.9" y="15.4" width="2.2" height="4.3" fill="#6b3e1f" />
          <circle cx="12" cy="20.4" r="1.4" fill="#c9952a" stroke="#163552" strokeWidth="0.9" />
        </svg>
      );
    case 'bastos':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M9 19.5 12.6 5.2a2.1 2.1 0 0 1 3.7.7L12.8 20a1.9 1.9 0 0 1-3.8-.5Z"
            fill="#4f8f41"
            stroke="#1b4322"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="11.2" cy="11.5" r="1.2" fill="#8d6229" />
          <circle cx="14.2" cy="14" r="1.1" fill="#8d6229" />
          <path d="M8.5 7.2c1.4-.4 2.3.1 2.8 1.2M15.8 9.2c1.1-.4 1.9-.1 2.4.7" stroke="#2c6f33" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
  }
}

export function SpanishCard({
  card,
  faceDown = false,
  muestra,
  size = 'lg',
  playable = false,
  played = false,
  onClick,
  ariaLabel,
}: SpanishCardProps) {
  const sizeClass = size === 'sm' ? 'playing-card--sm' : size === 'md' ? 'playing-card--md' : '';

  if (faceDown || !card) {
    return (
      <div
        className={`playing-card playing-card--back ${sizeClass}`}
        aria-label={ariaLabel ?? 'Carta boca abajo'}
        role="img"
      >
        <div className="card-back-medallion">TU</div>
      </div>
    );
  }

  const role = muestra ? getCardDisplayRole(card, muestra) : 'comun';
  const alcahuete = muestra ? isAlcahuete(card, muestra) : false;
  const roleClass =
    role === 'pieza' ? 'playing-card--pieza' : role === 'mata' ? 'playing-card--mata' : '';
  const centerSize = size === 'sm' ? 22 : size === 'md' ? 30 : 38;
  const cornerSize = size === 'sm' ? 10 : size === 'md' ? 12 : 14;

  const badgeText =
    size === 'sm' ? null : alcahuete ? 'Alcahuete' : role === 'pieza' ? 'Pieza' : role === 'mata' ? 'Mata' : null;

  const inner = (
    <div
      className={`playing-card ${sizeClass} ${roleClass} ${played ? 'playing-card--played' : ''}`}
      style={{ color: SUIT_COLOR[card.suit] }}
    >
      <div className="card-corner">
        <span className="card-rank">{card.rank}</span>
        <SuitIcon suit={card.suit} size={cornerSize} />
      </div>

      <div className="card-center">
        <SuitIcon suit={card.suit} size={centerSize} />
      </div>

      {badgeText && (
        <span
          className={`card-role-pill ${role === 'pieza' ? 'card-role-pill--pieza' : 'card-role-pill--mata'}`}
        >
          {badgeText}
        </span>
      )}

      <div className="card-corner card-corner--bottom" aria-hidden="true">
        <span className="card-rank">{card.rank}</span>
        <SuitIcon suit={card.suit} size={cornerSize} />
      </div>
    </div>
  );

  if (playable || onClick) {
    return (
      <button
        type="button"
        className="card-btn"
        onClick={onClick}
        disabled={!playable}
        aria-label={ariaLabel ?? `Jugar ${formatCard(card)}${alcahuete ? ' (alcahuete, pieza)' : role === 'pieza' ? ' (pieza)' : ''}`}
      >
        {inner}
      </button>
    );
  }

  return inner;
}
