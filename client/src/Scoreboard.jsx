import { chase, chipOf, oversText, runRate, thisOver } from './score.js';

export default function Scoreboard({ score, balls, compact }) {
  const team = score.battingTeam;
  const c = chase(score);
  return (
    <section className="board" data-team={team.startsWith('Chennai') ? 'chennai' : 'mumbai'} data-compact={compact} aria-label="Scoreboard">
      <p className="board-team">{team} batting, innings {score.innings}</p>
      <p className="board-score" aria-label={`${score.runs} for ${score.wickets}`}>
        <span>{score.runs}</span><span className="slash" aria-hidden="true">/</span><span>{score.wickets}</span>
      </p>
      <dl className="board-stats">
        <div><dt>Overs</dt><dd>{oversText(score.legal)}</dd></div>
        <div><dt>Run rate</dt><dd>{runRate(score)}</dd></div>
        {c && <div><dt>Target</dt><dd>{score.target}</dd></div>}
        {c && <div><dt>To win</dt><dd>{c.need} off {c.ballsLeft}</dd></div>}
      </dl>
      {!compact && (
        <ol className="over" aria-label="This over">
          {thisOver(balls).map((b) => {
            const chip = chipOf(b);
            return <li key={b.seq} className={`chip ${chip.kind}`} aria-label={chip.text}>{chip.label}</li>;
          })}
        </ol>
      )}
    </section>
  );
}
