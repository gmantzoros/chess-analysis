// How a whole game went, from White's winning chances after every move: how exactly each side played, and where the game was decided.
// Facts only, like explain.js; words.js says them. win[0] is the start, win[i] comes after move i; `first` = who moves first.
import { opp } from './explain.js';

// 0-100: the average of 100 * e^(-lost / 10) over a side's moves, lost = points of winning chances. Within about five points of chess.com's number.
export function accuracy(win, first = 'w') {
  const sum = { w: [], b: [] };
  for (let i = 1; i < win.length; i++) { const c = i % 2 ? first : opp(first), lost = c === 'w' ? win[i - 1] - win[i] : win[i] - win[i - 1]; sum[c].push(100 * Math.exp(-Math.max(0, lost) / 10)); }
  const mean = a => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null);
  return { w: mean(sum.w), b: mean(sum.b) };
}

const AHEAD = 60, WON = 75, MISTAKE = 10; // clearly better, winning, and a real mistake, in points of winning chances
// -> [key, { mine: is it about `me`, i: number of the deciding move, .. }]; won = the winner, null for a draw; how = how it ended ('mate', 'time', 'resign', ..)
export function course(win, me, won, how, first = 'w') {
  const n = win.length - 1, by = i => (i % 2 ? first : opp(first));
  const view = c => { const q = win.map(x => (c === 'w' ? x : 100 - x)); return [q, q.map((_, i) => { const r = Math.min(2, i, n - i); return q.slice(i - r, i + r + 1).sort((a, b) => a - b)[r]; })]; }; // the chances of c, and the same without what the next move or two gave back
  const [q, calm] = view(won ?? me), end = q[n];
  if (won) {
    const mine = won === me, L = opp(won);
    if (end < 45 || (end < AHEAD && how !== 'mate')) return ['offBoard', { mine, how, lead: end <= 100 - WON }]; // clock or resignation: `lead` = the loser was winning
    let from = n; while (from && calm[from - 1] >= AHEAD) from--; // from here on the winner was never in trouble again
    let i = 0; for (let k = Math.max(1, from - 1); k <= n; k++) if (by(k) === L && calm[k - 1] < WON && q[k] - q[k - 1] >= MISTAKE && !(i && q[k] - q[k - 1] <= q[i] - q[i - 1])) i = k;
    const had = Math.min(...calm.slice(0, i || from || 1)) <= 100 - WON; // the loser was winning at some point
    return i ? ['turn', { mine, i, had, was: q[i - 1] <= 100 - AHEAD ? 'ahead' : q[i - 1] < AHEAD ? 'even' : 'behind' }] : ['slowly', { mine, had, i: from }]; // was = how the loser stood just before
  }
  if (end >= WON || end <= 100 - WON) return ['offBoard', { mine: end >= WON, how, draw: true }];
  const mine = Math.max(...calm) >= WON, theirs = Math.min(...calm) <= 100 - WON;
  if (mine === theirs) return [mine ? 'both' : 'level', {}];
  const s = mine ? 1 : -1; // one side was winning and let it slip
  let i = 0; for (let k = 1; k <= n; k++) if (by(k) === (mine ? me : opp(me)) && (q[k - 1] - 50) * s >= AHEAD - 50 && calm.slice(k).every(x => (x - 50) * s < WON - 50) && !(i && (q[k - 1] - q[k]) * s <= (q[i - 1] - q[i]) * s)) i = k;
  return ['slipped', { mine, i }];
}
