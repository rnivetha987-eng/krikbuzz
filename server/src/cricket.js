// Pure match logic: the scoreboard is always derived from the stored balls.
export const TEAMS = {
  'Chennai Chargers': ['Arun','Bala','Charan','Dinesh','Eswar','Farhan','Gokul','Hari','Irfan','Jeeva','Karthik'],
  'Mumbai Mariners': ['Rohan','Sameer','Tanmay','Uday','Varun','Yash','Zaid','Nikhil','Omkar','Pranav','Aditya'],
};
const NAMES = Object.keys(TEAMS);
const MAX_BALLS = 120;

export const newInnings = (game, innings, target = null) => ({
  game, innings, target, runs: 0, wickets: 0, balls: 0, striker: 0, nonStriker: 1, next: 2, deliveries: 0, done: false,
});

export const isLegal = (b) => b.extra !== 'wide' && b.extra !== 'noball';

export function apply(s, b) {
  s.runs += b.runs + b.extraRuns;
  s.deliveries++; // every delivery of the current over, including wides
  if (isLegal(b)) s.balls++;
  if (b.runs % 2) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  if (b.wicket) { s.wickets++; s.striker = s.next++; }
  if (isLegal(b) && s.balls % 6 === 0) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  if (isLegal(b) && s.balls % 6 === 0) s.deliveries = 0;
  s.done = s.wickets >= 10 || s.balls >= MAX_BALLS || (s.target !== null && s.runs >= s.target);
  return s;
}

export function nextState(s) {
  if (!s) return newInnings(1, 1);
  if (!s.done) return s;
  return s.innings === 1 ? newInnings(s.game, 2, s.runs + 1) : newInnings(s.game + 1, 1);
}

export function makeBall(s, seq, rnd = Math.random) {
  const bat = NAMES[(s.innings - 1) % 2], bowl = NAMES[s.innings % 2];
  const over = Math.floor(s.balls / 6) + 1;
  const r = rnd();
  let runs = 0, extra = null, extraRuns = 0, wicket = false;
  if (r < 0.04) { extra = rnd() < 0.7 ? 'wide' : 'noball'; extraRuns = 1; }
  else if (r < 0.09) wicket = true;
  else {
    const x = rnd();
    runs = x < 0.35 ? 0 : x < 0.70 ? 1 : x < 0.80 ? 2 : x < 0.82 ? 3 : x < 0.93 ? 4 : 6;
  }
  return {
    type: 'ball', seq, game: s.game, innings: s.innings, over, ball: (s.balls % 6) + 1, target: s.target,
    battingTeam: bat, batter: TEAMS[bat][s.striker], bowler: TEAMS[bowl][10 - ((over - 1) % 5)],
    runs, extra, extraRuns, wicket,
  };
}

export function scoreboard(s) {
  const overs = `${Math.floor(s.balls / 6)}.${s.balls % 6}`;
  return {
    game: s.game, innings: s.innings, battingTeam: NAMES[(s.innings - 1) % 2],
    runs: s.runs, wickets: s.wickets, overs, legalBalls: s.balls, target: s.target,
    runRate: s.balls ? Number((s.runs * 6 / s.balls).toFixed(2)) : 0,
  };
}

// The over fans may predict right now: the next over that has not started yet.
export function openOver(cur) {
  let s = cur ?? newInnings(1, 1);
  if (s.done) s = nextState(s);
  const over = Math.floor(s.balls / 6) + 1;
  if (s.deliveries === 0) return { game: s.game, innings: s.innings, over };
  if (over >= 20) { const n = nextState({ ...s, done: true }); return { game: n.game, innings: n.innings, over: 1 }; }
  return { game: s.game, innings: s.innings, over: over + 1 };
}
