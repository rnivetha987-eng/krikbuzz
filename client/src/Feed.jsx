import { chipOf } from './score.js';

export default function Feed({ balls, lines, freshAfter }) {
  if (!balls.length) return <p className="empty">Waiting for the next ball.</p>;
  return (
    <>
      <h2>Ball by ball</h2>
      <ol className="feed">
        {[...balls].reverse().map((b) => {
          const chip = chipOf(b);
          const flash = b.seq > freshAfter && ['wicket', 'four', 'six'].includes(chip.kind);
          return (
            <li key={b.seq} className={flash ? 'row fresh' : 'row'}>
              <span className={`chip ${chip.kind}`} aria-label={chip.text}>{chip.label}</span>
              <div>
                <p className="row-text">{lines[b.seq] ?? <span className="pending">Commentary on its way</span>}</p>
                <p className="row-meta">Over {b.over}.{b.ball}, {b.bowler} to {b.batter}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
