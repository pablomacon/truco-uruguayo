interface ScoreboardProps {
  humanScore: number;
  cpuScore: number;
  targetScore: number;
}

function MatchSquare({ count }: { count: number }) {
  // Traditional Uruguayan/Rioplatense 5-matchstick square:
  // 1: left, 2: top, 3: right, 4: bottom, 5: diagonal
  return (
    <svg className="match-square" viewBox="0 0 24 24" aria-hidden="true">
      {count >= 1 && (
        <g>
          <line x1="4" y1="20" x2="4" y2="5" stroke="#eadcc0" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="4" cy="4.2" r="2" fill="#d94f3a" />
        </g>
      )}
      {count >= 2 && (
        <g>
          <line x1="5" y1="4" x2="19" y2="4" stroke="#eadcc0" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="19.8" cy="4" r="2" fill="#d94f3a" />
        </g>
      )}
      {count >= 3 && (
        <g>
          <line x1="20" y1="5" x2="20" y2="19" stroke="#eadcc0" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="20" cy="19.8" r="2" fill="#d94f3a" />
        </g>
      )}
      {count >= 4 && (
        <g>
          <line x1="19" y1="20" x2="5" y2="20" stroke="#eadcc0" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="4.2" cy="20" r="2" fill="#d94f3a" />
        </g>
      )}
      {count >= 5 && (
        <g>
          <line x1="5" y1="19" x2="19" y2="5" stroke="#f0c86e" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="19.2" cy="4.8" r="1.8" fill="#d94f3a" />
        </g>
      )}
    </svg>
  );
}

function Fosforos({ points }: { points: number }) {
  const squares: number[] = [];
  let remaining = points;
  while (remaining > 0) {
    squares.push(Math.min(5, remaining));
    remaining -= 5;
  }
  return (
    <div className="fosforos-group" aria-label={`${points} puntos`}>
      {squares.length === 0 ? (
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>—</span>
      ) : (
        squares.map((count, i) => <MatchSquare key={i} count={count} />)
      )}
    </div>
  );
}

function ScoreColumn({ label, score, half }: { label: string; score: number; half: number }) {
  const malas = Math.min(half, score);
  const buenas = Math.max(0, score - half);
  return (
    <div className="score-col">
      <div className="score-col-header">
        <span className="score-col-name">{label}</span>
        <span className="score-col-total">{score}</span>
      </div>
      <span className="score-stage">Malas ({malas})</span>
      <Fosforos points={malas} />
      <div className="score-divider" />
      <span className="score-stage">Buenas ({buenas})</span>
      <Fosforos points={buenas} />
    </div>
  );
}

export function Scoreboard({ humanScore, cpuScore, targetScore }: ScoreboardProps) {
  const half = Math.floor(targetScore / 2);
  return (
    <section className="panel" aria-label="Marcador">
      <h2 className="panel-title">Anotador · A {targetScore}</h2>
      <div className="scoreboard-grid">
        <ScoreColumn label="Vos" score={humanScore} half={half} />
        <ScoreColumn label="Rival" score={cpuScore} half={half} />
      </div>
    </section>
  );
}
