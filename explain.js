// Works out WHY a move is good or bad. The engine decides what is better; the board is then checked for the reason.
// Returns facts (pieces, squares, moves), never sentences: words.js turns them into Greek, and `marks` are drawn as arrows.
import { Chess } from './vendor/chess/chess.js';
export { Chess };

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100, Q: 8 }; // Q = a new queen
export const opp = c => (c === 'w' ? 'b' : 'w');
const pos = fen => new Chess(fen);
const toMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const pieces = c => c.board().flat().filter(Boolean);
const fell = m => (m.flags.includes('e') ? m.to[0] + m.from[1] : m.to); // where the captured piece stood

// ---------- board facts ----------
const F = s => s.charCodeAt(0) - 97, R = s => s[1] - 1;
const sq = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? null : 'abcdefgh'[f] + (r + 1));
const ALL = Array.from({ length: 64 }, (_, i) => sq(i % 8, i >> 3));
const around = k => [-1, 0, 1].flatMap(d => [-1, 0, 1].map(e => sq(F(k) + d, R(k) + e))).filter(s => s && s !== k);

function between(a, b) { // squares strictly between two aligned squares, null when not aligned
  const df = F(b) - F(a), dr = R(b) - R(a);
  if (a === b || (df && dr && Math.abs(df) !== Math.abs(dr))) return null;
  const out = [];
  for (let f = F(a) + Math.sign(df), r = R(a) + Math.sign(dr); f !== F(b) || r !== R(b); f += Math.sign(df), r += Math.sign(dr)) out.push(sq(f, r));
  return out;
}
const slides = (t, a, b) => 'brq'.includes(t) && !!between(a, b) && (t === 'q' || (F(a) !== F(b) && R(a) !== R(b) ? t === 'b' : t === 'r'));

export function flip(fen) { // same position, other side to move ("what if you had passed?")
  if (pos(fen).inCheck()) return null;
  const p = fen.split(' ');
  p[1] = opp(p[1]); p[3] = '-';
  return p.join(' ');
}

const balance = (c, me) => pieces(c).reduce((n, p) => n + (p.type === 'k' ? 0 : p.color === me ? VAL[p.type] : -VAL[p.type]), 0);

function winOn(fen, s) { // material the side to move nets by starting captures on square s
  const c = pos(fen), t = c.get(s), me = c.turn();
  if (!t || t.color === me || t.type === 'k') return 0;
  for (const from of c.attackers(s, me).sort((a, b) => VAL[c.get(a).type] - VAL[c.get(b).type])) {
    let m;
    try { m = c.move({ from, to: s, promotion: 'q' }); } catch { continue; } // pinned
    return Math.max(0, VAL[t.type] + (m.promotion ? 8 : 0) - winOn(c.fen(), s));
  }
  return 0;
}

function passers(c, me) { // pawns that no enemy pawn can stop any more, the most advanced first
  const pawns = pieces(c).filter(p => p.type === 'p'), up = me === 'w' ? 1 : -1;
  return pawns.filter(p => p.color === me && !pawns.some(q => q.color !== me && Math.abs(F(q.square) - F(p.square)) < 2 && (R(q.square) - R(p.square)) * up > 0)).map(p => p.square).sort((a, b) => (R(b) - R(a)) * up);
}

function pins(c, d) { // pieces of colour d that shield something bigger from a rook, bishop or queen
  const all = pieces(c), out = [];
  for (const by of all.filter(p => p.color !== d && 'brq'.includes(p.type)))
    for (const target of all.filter(p => p.color === d && 'kqr'.includes(p.type))) {
      if (!slides(by.type, by.square, target.square)) continue;
      const mid = between(by.square, target.square).filter(s => c.get(s)).map(s => ({ ...c.get(s), square: s }));
      if (mid.length === 1 && mid[0].color === d && VAL[mid[0].type] < VAL[target.type] && (target.type === 'k' || VAL[target.type] > VAL[by.type]))
        out.push({ piece: mid[0], by, target });
    }
  return out;
}

const targetsOf = (c, from) => { // enemy pieces a piece really threatens: king, bigger, or unprotected
  const p = c.get(from);
  const hit = pieces(c).filter(t => t.color !== p.color && c.attackers(t.square, p.color).includes(from)
    && (t.type === 'k' || VAL[t.type] > VAL[p.type] || !c.attackers(t.square, t.color).length));
  return hit.filter(t => t.type !== 'p').length > 1 ? hit.filter(t => t.type !== 'p') : hit;
};

// ---------- following a line ----------
export function walk(fen, pv, n = pv.length) {
  const c = pos(fen), out = [];
  for (const u of pv.slice(0, n)) {
    let m;
    try { m = c.move(toMove(u)); } catch { break; }
    out.push({ ...m, after: c.fen(), check: c.inCheck(), mate: c.isCheckmate() });
  }
  return out;
}

// What a line concretely leads to for `me`: material change once the captures are over, and where it settles.
// `was` = the score for `me` before it started: a side can have good play for the material it is down.
export function outcome(fen, line, me, n = 10, was) {
  const all = walk(fen, line.pv, n + 1), steps = all.slice(0, n), start = balance(pos(fen), me), cp = line.mate != null ? null : pos(fen).turn() === me ? line.cp : -line.cp;
  const races = steps.some((s, i) => s.promotion && all[i + 1]?.to !== s.to), off = Math.max(150, Math.abs(cp) / 4); // a new queen that stays is not worth 9 to the engine
  const fits = b => cp == null || !b || races || (b < 0 ? Math.max(start * 100, was ?? -1e9) + b * 100 >= cp - off : (start + b) * 100 <= cp + off); // the engine's number has to agree with what we say is won
  const bal = steps.map(s => balance(pos(s.after), me) - start);
  const quiet = steps.map((s, i) => !s.check && !all[i + 1]?.captured && !all[i + 1]?.promotion && winOn(s.after, s.to) === 0 && fits(bal[i]));
  let last = quiet.lastIndexOf(true), swing = last < 0 ? 0 : bal[last];
  if (last < 0 && steps.length) { // all checks and captures: take the end of the line, minus what can still be taken back there
    const z = steps.at(-1), b = bal.at(-1) + winOn(z.after, z.to) * (z.color === me ? -1 : 1);
    if (fits(b)) { last = steps.length - 1; swing = b; }
  }
  let key = last;
  for (let i = last; i >= 0; i--) if (quiet[i]) { if ((swing < 0 ? bal[i] <= swing : bal[i] >= swing) && Math.abs(bal[i] - swing) < 3) key = i; else break; } // a queen that is lost and made again is not the point
  return { steps, swing, key, last, at: key === last ? swing : bal[key], mate: line.mate }; // `at` = the balance at the key moment, where it can be bigger than in the end
}

function haul(steps, side, played = 0) { // `played` = how many of the steps are on the board already; net pieces won by `side`, equal trades cancelled, biggest first -> { won: ['r'], lost: ['n'], pawn: its square when it is just one, free: whether it is a passed pawn now, far: how much more it is worth for being one when it falls }
  const won = [], lost = [], minor = x => (x.t === 'b' ? 'n' : x.t), made = {};
  steps.forEach((s, i) => {
    const mine = s.color === side ? won : lost, theirs = s.color === side ? lost : won, was = s.captured && made[s.to];
    if (s.captured) mine.push({ t: was ? 'p' : s.captured, on: s.to, i });
    if (was) theirs.splice(theirs.indexOf(was), 1), delete made[s.to]; // a new queen that is taken at once was only a pawn
    if (made[s.from]) made[s.to] = made[s.from], delete made[s.from];
    if (s.promotion) mine.push(made[s.to] = { t: s.promotion === 'q' ? 'Q' : s.promotion });
  });
  const z = steps.at(-1);
  if (z?.captured && winOn(z.after, z.to) > 0) (z.color === side ? lost : won).push({ t: z.promotion ? 'Q' : z.piece, on: z.to }); // the line stops in the middle of an exchange
  const cancel = same => { for (let i = won.length - 1; i >= 0; i--) { const j = lost.findIndex(x => same(x, won[i])); if (j >= 0) { won.splice(i, 1); lost.splice(j, 1); } } };
  cancel((x, y) => x.t === y.t && x.on === y.on); // taken and taken back
  const n = won.length + lost.length === 1 && won[0]?.t === 'p' ? won[0].i : -1, one = steps[n];
  cancel((x, y) => minor(x) === minor(y));
  if (!won.length) return null;
  const big = a => a.map(x => x.t).sort((x, y) => VAL[y] - VAL[x]), out = { won: big(won), lost: big(lost), pawn: null, free: false, far: 0 };
  if (!one) return out;
  let sq = fell(one);
  if (passers(pos(one.before), opp(side)).includes(sq)) out.far = Math.max(0, Math.abs(R(sq) - (side === 'w' ? 7 : 0)) - 3);
  for (let i = n - 1; i >= played; i--) if (steps[i].to === sq) sq = steps[i].from; // name the square it stands on now, not the one it is taken on
  return { ...out, i: n, pawn: sq, free: passers(pos(steps[played].before), opp(side)).includes(sq) };
}
const arrival = (steps, i) => steps.slice(0, i).findLast(s => s.color !== steps[i].color && s.to === fell(steps[i])); // the move that brought the piece to where it falls
const gift = s => !!s && !bare(pos(s.before)) && !pos(s.before).attackers(s.from, opp(s.color)).length; // nothing attacked it where it stood: it is given on purpose

function decisive(steps, A, lead, pawns) { // the exchange that really wins material (recaptures on one square count as one exchange); `pawns` = the last pawn that is not paid for
  const groups = lead?.captured ? [{ on: lead.to, net: -VAL[lead.captured], i: -1, end: -1 }] : [];
  steps.forEach((s, i) => {
    const gain = ((s.captured ? VAL[s.captured] : 0) + (s.promotion ? VAL[s.promotion] - 1 : 0)) * (s.color === A ? 1 : -1), g = groups.at(-1);
    if (!gain) return;
    if (g && g.end === i - 1 && g.on === s.to) { g.net += gain; g.end = i; } else groups.push({ on: s.to, net: gain, i, end: i });
  });
  const z = steps.at(-1), tail = groups.at(-1);
  if (z && tail?.end === steps.length - 1) tail.net -= winOn(z.after, z.to) * (z.color === A ? 1 : -1); // what can still be taken back
  if (pawns) return steps.findLastIndex((s, i) => s.color === A && s.captured === 'p' && !(steps[i + 1]?.to === s.to && steps[i + 1].captured));
  const g = groups.filter(x => x.net > 0).sort((a, b) => b.net - a.net)[0];
  return g ? (steps[g.i]?.color === A ? g.i : g.i + 1) : -1;
}

// ---------- the idea behind a winning line (side A moves first) ----------
// -> { motif, say: [fact, details], at: index of the move that shows the point, target: square of what is lost, hits: [[from, to]] lines of attack }
export function idea(fen, out, lead) {
  const w = reason(fen, out, lead), traded = ['attack', 'cost', 'check', 'line', 'held', 'block'].includes(w.say?.[0]) && out.steps[w.cap].captured !== 'p';
  const won = traded && haul([lead, ...out.steps.slice(0, out.key + 1)].filter(Boolean), out.steps[0].color)?.won, x = won && won.every(t => t === 'p') && reason(fen, out, lead, true);
  return x && x.say ? x : w; // where only pawns are won in the end and the piece is just traded, talk about the pawn
}
function reason(fen, out, lead, pawns) {
  const { steps, key, mate } = out, s0 = steps[0], A = s0.color, D = opp(A), c0 = pos(fen), c1 = pos(s0.after), shown = steps.slice(0, key + 1);

  if (mate) {
    const end = steps.findIndex(s => s.mate), n = Math.abs(mate), e = end >= 0 && pos(steps[end].after), m = steps[end];
    const k = e && pieces(e).find(p => p.type === 'k' && p.color === D).square, home = D === 'w' ? 0 : 7, front = D === 'w' ? 1 : 6;
    const wall = e ? [-1, 0, 1].map(d => sq(F(k) + d, front)).filter(Boolean).map(s => e.get(s)) : [];
    const shut = e && R(k) === home && R(m.to) === home && 'rq'.includes(m.promotion ?? m.piece) && wall.every(p => p?.color === D);
    return { motif: shut ? 'backRank' : 'mate', at: 0, end: end < 0 ? steps.length - 1 : end, target: k || null, mateSquare: m?.to, hits: [],
      say: ['mate', { n, by: s0, shut: shut && (wall.every(p => p.type === 'p') ? 'pawns' : 'pieces') }] };
  }

  const i = decisive(shown, A, lead, pawns), cap = shown[i], res = (motif, at, say, more) => ({ motif, at, say, target: cap?.to, cap: i, end: key, hits: [], ...more });
  if (!cap) return res('none', 0, null);
  const stop = shown[i + 1], paid = cap.promotion && stop?.to === cap.to && steps[i + 2]?.to === cap.to; // taken at once, by a piece that is lost for it
  if (cap.promotion && !(cap.captured && VAL[cap.captured] >= 5)) return res('promotion', i, paid ? ['runner', { sq: cap.to, type: stop.piece }] : ['promotion', { sq: cap.to, type: cap.promotion }]);
  const p = { type: cap.captured, color: D, square: cap.to }, cb = i ? pos(steps[i - 1].after) : c0, prev = steps[i - 1];
  const now = (s, square = s.to) => ({ type: s.promotion ?? s.piece, color: s.color, square });

  if (i === 0) {
    const guards = c0.attackers(cap.to, D), stuck = guards.length === 1 && pins(c0, D).find(x => x.piece.square === guards[0] && !between(x.by.square, x.target.square).concat(x.by.square).includes(cap.to));
    if (VAL[cap.captured] > VAL[cap.piece]) return res('hanging', 0, ['cheaper', { p, by: now(cap, cap.from) }]);
    if (!guards.length) return res('hanging', 0, ['free', { p }]);
    if (stuck) return res('pin', 0, ['guardPinned', { p, guard: stuck.piece }], { hits: [[stuck.by.square, stuck.target.square]] });
    if (winOn(fen, cap.to) > 0) return res('hanging', 0, ['outnumbered', { p, n: c0.attackers(cap.to, A).length, m: guards.length }]);
  }

  const there = s => { const x = pos(s.after).get(cap.to); return x?.type === cap.captured && x.color === D; }; // it stands on that square by then
  const j = steps.slice(0, i).findIndex(s => s.color === A && there(s) && s.to !== cap.from && slides(cap.piece, cap.from, cap.to) && between(cap.from, cap.to).includes(s.from) && c0.get(cap.from)?.type === cap.piece && c0.get(cap.from)?.color === A);
  if (j >= 0) return res('discovered', j, ['discovered', { mover: steps[j].piece, by: now(cap, cap.from), p }], { hits: [[cap.from, cap.to]] });

  const came = arrival(steps, i);
  const fork = (n, s, hit, more) => res('fork', n, ['fork', { by: now(s), at: hit.sort((a, b) => VAL[b.type] - VAL[a.type]) }], { forked: hit.map(t => t.square), hits: hit.map(t => [s.to, t.square]), ...more });
  for (let n = i - 2; n >= 0; n -= 2) { // fork, possibly after preparing moves
    const s = steps[n], hit = targetsOf(pos(s.after), s.to);
    if (s.color === A && hit.length > 1 && cap.from === s.to && hit.some(t => t.square === cap.to))
      return fork(n, s, hit);
  }

  for (let n = i - 2; n >= 0; n -= 2) { // skewer: a line piece hits something big with something else behind it
    const s = steps[n], q = pos(s.after);
    if (s.color !== A || !'brq'.includes(s.piece) || (cap.from !== s.to && (prev?.to !== s.to || prev.piece === 'k'))) continue;
    const ray = pieces(q).filter(x => x.color === D && slides(s.piece, s.to, x.square)).map(x => ({ ...x, mid: between(s.to, x.square).filter(y => q.get(y)) }));
    const back = ray.find(x => x.mid.length === 1 && 'nbrq'.includes(x.type) && (VAL[x.type] > VAL[s.piece] || !q.attackers(x.square, D).some(y => y !== x.mid[0])) && ray.some(y => y.square === x.mid[0] && VAL[y.type] > VAL[s.piece] && VAL[y.type] >= VAL[x.type]));
    const nailed = pins(q, D).find(x => x.by.square === s.to && x.target.type === 'k' && VAL[x.piece.type] > VAL[s.piece]);
    if (nailed) return res('pin', n, ['nailed', { by: now(s), p: nailed.piece }], { hits: [[s.to, nailed.target.square]] });
    if (back) return res('skewer', n, ['skewer', { by: now(s), front: ray.find(y => y.square === back.mid[0]), p: back }], { hits: [[s.to, back.square]] });
  }
  if (prev?.color === D && prev.to !== cap.to && slides(cap.piece, cap.from, cap.to) && between(cap.from, cap.to).includes(prev.from))
    return res('skewer', i - 2, ['skewer', { by: now(cap, cap.from), front: now(prev, prev.from), p }], { hits: [[cap.from, cap.to]] });

  for (let n = 0; n < i; n += 2) {
    const f = !steps[n].check && flip(steps[n].after), m = f && pos(f).moves({ verbose: true }).find(x => x.san.endsWith('#'));
    if (m) return res('mateThreat', n, ['mateThreat', { by: m, cost: p.type }], { hits: [[m.from, m.to]] });
  }

  if (came?.captured === 'p' && R(came.to) === (A === 'w' ? 6 : 1) && came.piece !== 'p') return res('promotion', 0, ['runner', { sq: came.to, type: came.piece }], { paid: true });
  if (came && came.piece !== 'k') { // it was already lost where it stood before
    const n = steps.indexOf(came), x = steps[n - 1], both = x && !steps.slice(n, i).some(s => s.color === D && s.to === x.to) ? targetsOf(pos(x.after), x.to) : [];
    if (both.length > 1 && both.some(t => t.square === came.from)) return fork(n - 1, x, both, { target: came.from }); // hit together with something else
    const was = steps[n - 1]?.after, q = was && flip(was), hit = q && winOn(q, came.from) > 0 ? steps.slice(0, n).findLastIndex(s => s.color === A && pos(was).attackers(came.from, A).includes(s.to)) : -1;
    if (hit >= 0) return res('attack', hit, ['attack', { by: now(steps[hit]), p: now(came, came.from) }], { target: came.from, hits: [[steps[hit].to, came.from]] });
  }
  if (came && steps[steps.indexOf(came) - 1]?.check && came.piece !== 'k')
    return res('block', steps.indexOf(came) - 1, ['block', { p: now(came), took: !!came.captured }]);

  const held = pins(i > 1 ? pos(steps[i - 2].after) : c1, D).find(x => x.piece.square === cap.to);
  if (held) return res('pin', Math.max(0, i - 2), ['held', { p, behind: held.target, by: held.by }], { hits: [[held.by.square, held.target.square]] });

  const guard = steps.slice(0, i).findIndex(s => s.color === A && s.captured && c0.get(s.to)?.color === D && c0.get(cap.to)?.color === D && c0.attackers(cap.to, D).includes(s.to));
  if (guard >= 0) return res('removeDefender', guard, ['removeDefender', { guard: { type: steps[guard].captured, square: steps[guard].to }, p }]);
  if (prev?.color === D && i > 1 && prev.to !== cap.to) {
    const q = pos(steps[i - 2].after);
    if (q.attackers(cap.to, D).includes(prev.from) && !cb.attackers(cap.to, D).includes(prev.to)) return res('deflection', i - 2, ['deflection', { guard: now(prev, prev.from), p }]);
  }

  const still = c1.get(cap.to);
  if (still?.color === D && still.type !== 'p' && c1.attackers(cap.to, A).length && !c1.inCheck()
    && c1.moves({ square: cap.to, verbose: true }).every(m => winOn(m.after, m.to) >= Math.min(2, VAL[still.type] - 1) && VAL[m.captured] !== VAL[still.type]))
    return res('trapped', 0, ['trapped', { p }], { hits: c1.attackers(cap.to, A).slice(0, 1).map(s => [s, cap.to]) });

  if (prev && steps[i - 2]?.check) return res('check', i - 2, ['check', { p }]);
  const aims = s => s.color === A && there(s) && pos(s.after).attackers(cap.to, A).includes(s.to), own = steps.slice(0, i).findLastIndex(s => s.to === cap.from && aims(s)), hit = own >= 0 ? own : steps.slice(0, i).findLastIndex(aims); // the piece that takes it, or else the last one to attack it
  if (hit >= 0) return res('attack', hit, ['attack', { by: now(steps[hit]), p }], { hits: [[steps[hit].to, cap.to]] });
  if (came && p.type === 'p' && !came.captured) { let was = came.to; for (let n = i - 1; n >= 0; n--) if (steps[n].to === was) was = steps[n].from; return res('line', 0, ['line', { p: { ...p, square: was } }], { target: was, given: gift(came) }); } // name the square it stands on now
  if (came) return res('cost', 0, came.captured ? ['afterTrades', { p }] : ['cost', { type: p.type }]);
  return VAL[cap.captured] > VAL[cap.piece] ? res('hanging', 0, ['cheaper', { p, by: now(cap, cap.from) }]) : res('line', 0, ['line', { p }]);
}

// ---------- what the played move did to allow it ----------
// -> [kind, fact, details, link]: link = the guard line that was lost, [from, to]
function cause(fen, mv, steps, w, threat) {
  const D = mv.color, A = opp(D), b = pos(fen), a = pos(mv.after), T = w.target, f = flip(fen), first = steps[0];
  const me = { type: mv.piece, square: mv.to, took: !!mv.captured }, tp = T && a.get(T), p = tp && { ...tp, square: T };
  const same = tp && b.get(T)?.type === tp.type && b.get(T)?.color === tp.color;
  const left = s => b.attackers(s, D).includes(mv.from) && !a.attackers(s, D).includes(mv.to); // mv stopped covering s
  const mate = 'mateSquare' in w;

  if (mv.piece === 'k' && !mv.san.startsWith('O') && (mate || first.check || w.forked?.includes(mv.to))) return ['steppedInto', 'kingInto', { ...me, mate }];
  if (T !== mv.to && tp && same && tp.type !== 'k' && f && winOn(f, T) > 0) return ['ignored', 'wasHit', { p }];
  const swap = first.to === mv.to && T !== mv.to && VAL[mv.captured] >= VAL[mv.piece]; // an even trade is not what loses something elsewhere
  if (first.to === mv.to && !swap) return ['movedInto', 'intoTake', me];
  if (threat === first.lan) return ['ignored', 'threatWas', { by: first }];
  if (T === mv.to || !mate && steps.slice(swap ? 1 : 0, w.end + 1).some(s => s.color === A && s.to === mv.to && s.captured)) return ['movedInto', 'intoTarget', me];
  if (tp?.color === D && tp.type !== 'k' && left(T)) return ['unguarded', 'unguarded', { type: mv.piece, p }, [mv.from, T]];
  for (const s of steps.slice(0, w.at + 1).concat(mate ? steps.slice(0, w.end + 1) : []).filter(x => x.color === A))
    if (s.to !== mv.to && left(s.to)) return s.captured && a.get(s.to)?.color === D
      ? ['unguarded', 'unguarded', { type: mv.piece, p: { type: s.captured, square: s.to } }, [mv.from, s.to]]
      : ['squareGiven', 'squareGiven', { type: mv.piece, sq: s.to }, [mv.from, s.to]];
  if (mv.piece !== 'k') for (const s of steps.slice(0, w.end + 1).filter(x => x.color === A))
    if (slides(s.piece, s.from, s.to) && between(s.from, s.to).includes(mv.from) && !between(s.from, s.to).includes(mv.to))
      return ['opened', 'opened', { type: mv.piece, a: s.from, b: s.to, by: s.piece }];
  if (tp?.color === D) {
    const cut = b.attackers(T, D).find(s => s !== mv.from && between(s, T)?.includes(mv.to));
    if (cut) return ['blocked', 'cutOff', { ...me, guard: b.get(cut).type, sq: T }, [cut, T]];
  }
  if (w.forked?.includes(mv.to)) return ['steppedInto', 'intoFork', me];
  if (mate && pieces(a).some(q => q.type === 'k' && q.color === D && around(q.square).includes(mv.to))) return ['blocked', 'flight', me];
  return [null];
}

// ---------- quiet positions ----------
// ponytail: hand-set weights in centipawns; tune against the engine if the quiet explanations feel off.
export function features(fen) {
  const c = pos(fen), all = pieces(c), out = {}, moveNo = +fen.split(' ')[5], queens = all.some(p => p.type === 'q');
  const att = { w: {}, b: {} };
  for (const s of ALL) { att.w[s] = c.attackers(s, 'w'); att.b[s] = c.attackers(s, 'b'); }
  for (const me of ['w', 'b']) {
    const en = opp(me), up = me === 'w' ? 1 : -1, home = me === 'w' ? 0 : 7, f = {};
    const mine = all.filter(p => p.color === me), pawns = mine.filter(p => p.type === 'p'), their = all.filter(p => p.color === en && p.type === 'p');
    const k = mine.find(p => p.type === 'k').square, on = (ps, x) => ps.some(p => F(p.square) === x);
    f.cover = !queens ? 3 : [-1, 0, 1].map(d => F(k) + d).filter(x => x >= 0 && x < 8 && pawns.some(p => F(p.square) === x && (R(p.square) - R(k)) * up > 0 && (R(p.square) - R(k)) * up < 3)).length;
    f.near = !queens ? 0 : new Set(around(k).concat(k).flatMap(s => att[en][s]).filter(s => !'pk'.includes(c.get(s).type))).size;
    f.centreKing = queens && 'de'.includes(k[0]);
    f.king = !queens ? 0 : f.cover * 14 - Math.max(0, f.near - 2) * 20 - (f.centreKing ? 30 : 0);
    f.reach = mine.filter(p => 'nbrq'.includes(p.type)).map(p => ({ ...p, n: ALL.filter(s => s !== p.square && att[me][s].includes(p.square) && c.get(s)?.color !== me && !att[en][s].some(x => c.get(x).type === 'p')).length }));
    f.activity = f.reach.reduce((n, p) => n + p.n * { n: 5, b: 5, r: 3, q: 1 }[p.type], 0);
    f.home = mine.filter(p => 'nb'.includes(p.type) && R(p.square) === home).length;
    f.development = moveNo <= 14 ? -18 * f.home : 0;
    f.count = pawns.length;
    f.isolated = pawns.filter(p => !on(pawns, F(p.square) - 1) && !on(pawns, F(p.square) + 1)).map(p => p.square);
    f.doubled = pawns.filter(p => pawns.some(q => q !== p && F(q.square) === F(p.square))).map(p => p.square);
    f.pawns = -14 * f.isolated.length - 9 * f.doubled.length;
    f.free = passers(c, me);
    f.passed = f.free.reduce((n, s) => n + ([0, 5, 10, 20, 40, 75, 130][Math.abs(R(s) - home)] ?? 0), 0);
    f.middle = pawns.filter(p => ['d4', 'e4', 'd5', 'e5'].includes(p.square)).map(p => p.square);
    f.centre = f.middle.length * 14 + ['d4', 'e4', 'd5', 'e5'].reduce((n, s) => n + att[me][s].filter(x => c.get(x).type === 'p').length * 6, 0);
    f.bishops = mine.filter(p => p.type === 'b').length > 1 ? 30 : 0;
    f.open = mine.filter(p => p.type === 'r' && !on(pawns, F(p.square))).map(p => ({ square: p.square, full: !on(their, F(p.square)) }));
    f.rooks = f.open.reduce((n, r) => n + (r.full ? 22 : 10), 0);
    out[me] = f;
  }
  return out;
}
const KEYS = ['king', 'activity', 'development', 'pawns', 'passed', 'centre', 'bishops', 'rooks'];

// the fact behind "side c is better off on feature k in position g than in position b" (b = the other line, or the opponent)
function feat(k, g, b, c) {
  const minus = (x, y) => x.filter(s => !y.includes(s));
  if (k === 'king') return g.centreKing < b.centreKing ? ['kingLeaves', { c }] : g.near < b.near && b.near > 2 ? ['kingCalmer', { c }] : ['kingCover', { c }];
  if (k === 'activity') {
    const sum = (f, t) => f.reach.filter(p => p.type === t).reduce((n, p) => n + p.n, 0);
    const t = ['n', 'b', 'r', 'q'].sort((x, y) => (sum(g, y) - sum(b, y)) * (y === 'q' ? 0.3 : 1) - (sum(g, x) - sum(b, x)) * (x === 'q' ? 0.3 : 1))[0];
    const p = g.reach.filter(x => x.type === t).sort((x, y) => y.n - x.n)[0];
    return ['active', { c, p: p && sum(g, t) > sum(b, t) ? p : null }];
  }
  if (k === 'development') return ['faster', { c }];
  if (k === 'pawns') { const i = minus(b.isolated, g.isolated), d = minus(b.doubled, g.doubled); return g.count >= b.count && i.length ? ['noIsolated', { c, sq: i[0] }] : g.count >= b.count && d.length ? ['noDoubled', { c, file: d[0][0] }] : ['healthier', { c }]; }
  if (k === 'passed') return g.free[0] ? ['passer', { c, sq: g.free[0], further: b.free.length > 0 }] : ['pawnsRun', { c }];
  if (k === 'centre') return ['centre', { c, at: minus(g.middle, b.middle) }];
  if (k === 'bishops') return ['bishopPair', { c }];
  const o = g.open.find(r => !b.open.some(x => x.square[0] === r.square[0])) ?? g.open[0];
  return ['rookFile', { c, file: o?.square[0], full: o?.full }];
}

function quietDiff(goodFen, badFen, me) { // what `me` has in goodFen that is missing in badFen, biggest first
  const g = features(goodFen), b = features(badFen), en = opp(me);
  const rows = KEYS.map(k => { const mine = g[me][k] - b[me][k], theirs = b[en][k] - g[en][k]; return { k, by: mine + theirs, mine, theirs }; });
  return { total: rows.reduce((n, x) => n + x.by, 0), top: rows.filter(x => x.by >= 14).sort((x, y) => y.by - x.by).slice(0, 2).map(x => (x.mine >= x.theirs ? { better: feat(x.k, g[me], b[me], me) } : { worse: feat(x.k, b[en], g[en], en) })) };
}

function habits(fen, mv) { // principles a quiet move breaks, seen directly on the board
  const c = pos(fen), a = pos(mv.after), D = mv.color, no = +fen.split(' ')[5], g = features(fen)[D], home = D === 'w' ? '1' : '8', out = [];
  const had = c.getCastlingRights(D), has = a.getCastlingRights(D);
  if (!mv.san.startsWith('O') && no < 20 && (had.k || had.q) && (had.k ? !has.k : !has.q)) out.push(['noCastling', { short: has.q }]);
  if (no <= 10 && g.home >= 2) {
    if ('nb'.includes(mv.piece) && mv.from[1] !== home && !mv.captured) out.push(['movesAgain', { type: mv.piece, n: g.home }]);
    if (mv.piece === 'q' && !mv.captured) out.push(['earlyQueen', { n: g.home }]);
  }
  const k = pieces(c).find(p => p.type === 'k' && p.color === D).square;
  if (mv.piece === 'p' && !g.centreKing && Math.abs(F(mv.from) - F(k)) < 2 && Math.abs(R(mv.from) - R(k)) === 1 && pieces(c).some(p => p.type === 'q' && p.color !== D)) out.push(['loosens', {}]);
  if (mv.piece === 'b' && mv.captured === 'n' && winOn(mv.after, mv.to) > 0) out.push(['bishopForKnight', {}]);
  return out;
}

const bare = c => pieces(c).every(p => 'kp'.includes(p.type)); // kings and pawns only
const few = c => pieces(c).filter(p => !'kp'.includes(p.type)).length <= 6; // endgame, counted like Lichess does

export function purpose(fen, mv, threat, last) { // what a move achieves, most important first
  const c = pos(fen), a = pos(mv.after), D = mv.color, f = flip(fen), home = D === 'w' ? '1' : '8', out = [];
  if (mv.san.startsWith('O')) out.push(['castles', {}]);
  if (mv.promotion) out.push(['becomes', { type: mv.promotion }]);
  if (threat) return [...out, threat];
  if (mv.captured) out.push([last && last.to === mv.to ? 'takesBack' : 'takes', { p: { type: mv.captured, square: fell(mv) } }]);
  if (f && winOn(f, mv.from) > 0 && winOn(mv.after, mv.to) === 0 && !(mv.captured && c.attackers(mv.from, opp(D)).includes(mv.to))) out.push(['saves', { type: mv.piece }]); // not when it takes the piece that attacks it
  if (f && !a.inCheck()) for (const p of pieces(c)) if (p.color === D && p.square !== mv.from && p.type !== 'k' && winOn(f, p.square) > 0 && winOn(mv.after, p.square) === 0 && a.get(p.square)?.color === D) out.push(['guards', { p, took: !!mv.captured && c.attackers(p.square, opp(D)).includes(mv.to) }]);
  const hit = targetsOf(a, mv.to).filter(t => t.type !== 'k');
  if (hit.length && winOn(mv.after, mv.to) === 0) out.push(['hits', { at: hit }]);
  if ('nb'.includes(mv.piece) && mv.from[1] === home && !few(c)) out.push(['develops', { type: mv.piece }]);
  if (mv.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(mv.to)) out.push(['space', {}]);
  if (!out.length) {
    const g = features(mv.after)[D], b = features(fen)[D], k = KEYS.map(x => [x, g[x] - b[x]]).sort((x, y) => y[1] - x[1])[0];
    if (k[1] >= 10) out.push(feat(k[0], g, b, D));
  }
  return out;
}

// ---------- asking the engine's judgement about single pieces ----------
// Take something off the board and see how much the engine's judgement changes. `value` = engine.value.
async function without(value, fen, squares) {
  const c = pos(fen);
  squares.forEach(x => c.remove(x));
  if (c.isAttacked(pieces(c).find(p => p.type === 'k' && p.color !== c.turn()).square, c.turn())) return null; // it was shielding its king: not a legal position without it
  return value(c.fen());
}
async function worths(value, fen) { // [{ type, color, square, v }] for knights, bishops and rooks, v in pawns
  const base = await value(fen), out = [];
  if (base == null) return null;
  for (const p of pieces(pos(fen))) if ('nbr'.includes(p.type)) {
    const v = await without(value, fen, [p.square]);
    if (v != null) out.push({ ...p, v: (base - v) * (p.color === 'w' ? 1 : -1) });
  }
  return out;
}
async function queensHelp(value, fen, D) { // how much D gains from having the queens on: clearly negative = D's king is in danger
  const q = pieces(pos(fen)).filter(p => p.type === 'q').map(p => p.square);
  if (q.length !== 2) return null;
  const x = await value(fen), y = x == null ? null : await without(value, fen, q);
  return y == null ? null : (x - y) * (D === 'w' ? 1 : -1);
}
async function hunted(value, fen, other, D, min = 1) { // is D's king in danger here, and more than in the other position? The engine has to say so, and it has to be visible on the board
  const [q, q1] = [await queensHelp(value, fen, D), await queensHelp(value, other, D)], k = features(fen)[D];
  return q != null && q <= -min && (q1 == null ? q <= -1.8 : q1 - q >= .7) && (k.near > 0 || !k.cover) && k.near > k.cover - 2;
}
const calm = (l, n) => { const s = l[n - 1]; return !s.check && !l[n]?.captured && winOn(s.after, s.to) === 0; }; // nothing is going on after n moves of the line
async function kings(value, line, other, V) { // the same for two lines, after 6 moves or, when it is clear, after 10
  const at = (l, n) => { const m = [0, 1, 2, 3].map(d => Math.min(n, l.length) - d).filter(i => i > 0); return l[(m.find(i => calm(l, i)) ?? m.find(i => !l[i - 1].check) ?? m[0]) - 1].after; };
  return await hunted(value, at(line, 6), at(other, 6), V) || hunted(value, at(line, 10), at(other, 10), V, 1.8);
}
function track(fen, steps) { // where the pieces of `fen` stand after the steps: { square now: square then }
  const at = Object.fromEntries(pieces(pos(fen)).map(p => [p.square, p.square]));
  for (const s of steps) {
    if (s.captured) delete at[fell(s)];
    at[s.to] = at[s.from]; delete at[s.from];
    if (s.san.startsWith('O')) { const r = s.from[1], [a, b] = s.san.startsWith('O-O-O') ? ['a', 'd'] : ['h', 'f']; at[b + r] = at[a + r]; delete at[a + r]; }
  }
  return at;
}
const median = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;

const king = async (value, bad, good, D, by) => (await kings(value, bad, good, D) ? ['kingDanger', { c: D, by }] : await kings(value, good, bad, opp(D)) ? ['attackGone', { c: opp(D), by: good[0] }] : null);

// Follow both lines equally far, to a calm moment, and ask the engine what got worse for D -> facts
async function engineSays(value, fen, bad, good, D) {
  const out = [await king(value, bad, good, D)].filter(Boolean);
  let n = Math.min(6, bad.length, good.length);
  while (n > 1 && !(calm(bad, n) && calm(good, n))) n--;
  if (n < 2) return out;
  const ends = [bad, good].map(l => l[n - 1].after);
  const at = [bad, good].map(l => track(fen, l.slice(0, n)));
  const [wb, wg] = await Promise.all(ends.map(async (f, i) => { const w = await worths(value, f); return w && Object.fromEntries(w.map(p => [at[i][p.square], p])); }));
  if (!wb || !wg) return out;
  const both = Object.keys(wb).filter(k => wg[k]?.type === wb[k].type);
  const usual = Object.fromEntries(['w', 'b'].map(c => [c, median(both.filter(k => wb[k].color === c).map(k => wb[k].v - wg[k].v))])); // the whole side gained or lost this much
  const top = both.map(k => ({ p: wb[k], than: wg[k].square, by: (wb[k].v - wg[k].v - usual[wb[k].color]) * (wb[k].color === D ? -1 : 1) })).filter(x => x.by >= .7).sort((x, y) => y.by - x.by);
  for (const { p, than } of top.slice(0, 2)) {
    const pin = p.color === D && pins(pos(ends[0]), D).find(x => x.piece.square === p.square), free = !pins(pos(ends[1]), D).some(x => x.piece.square === than);
    if (pin && free) return [...out, ['staysPinned', { p, by: pin.by }]];
    const then = Object.entries(at[0]).find(([now]) => now === p.square)[1], went = bad.slice(0, n).find(s => s.from === then); // name the square it goes to first, not the one it ends up on
    if (p.square !== than) return [...out, [p.color === D ? 'weaker' : 'stronger', { c: p.color, p: { ...p, square: went?.to ?? p.square }, than, go: than !== then }]];
  }
  return out;
}

// The move costs clearly more than what falls. What else goes wrong for side V when `line` is played instead of `other`? -> fact or null
async function besides(value, fen, line, other, V, me) {
  const end = l => l.steps[Math.max(l.last, 0)].after, [here, there] = [end(line), end(other)], a = pos(here), b = pos(there), W = opp(V), far = s => (s ? (W === 'w' ? R(s) : 7 - R(s)) : 0);
  if (await hunted(value, here, there, V)) return ['kingDanger', { c: V }];
  const s = passers(a, W)[0], from = s && track(fen, line.steps.slice(0, line.last + 1))[s];
  if (far(s) >= 3 && far(s) > far(passers(b, W)[0]) && from !== s) { const v = await without(value, here, [s]), v1 = await value(here); if (v != null && (v1 - v) * (W === 'w' ? 1 : -1) >= 1.8) return ['runs', { c: W, sq: from, to: s, free: passers(pos(fen), W).includes(from) }]; }
  const queens = c => pieces(c).filter(p => p.type === 'q').length;
  if (bare(a) && !bare(b) && !bare(pos(fen))) return ['tradeOff', { bare: true, good: V !== me }];
  if (queens(pos(fen)) > 1 && !queens(a) && queens(b) && balance(a, V) <= -1) return ['tradeOff', { type: 'q', few: few(a), good: V !== me }];
  return null;
}

// ---------- arrows ----------
// What to draw for a line, on the board where it starts: its moves (numbered), lines of attack, a ring on what falls.
function draw(steps, w) {
  if (!steps.length) return [];
  const A = steps[0].color, last = Math.min(4, 'mateSquare' in w ? (w.end <= 4 ? w.end : 0) : w.hits.length ? w.at : Math.max(w.at, w.cap ?? 0));
  const own = steps.slice(0, last + 1).filter(s => s.color === A);
  return [
    ...own.map((s, i) => ({ k: 'move', from: s.from, to: s.to, n: own.length > 1 ? i + 1 : 0 })),
    ...(['deflection', 'block'].includes(w.motif) ? steps.slice(0, last).filter(s => s.color !== A).map(s => ({ k: 'reply', from: s.from, to: s.to })) : []),
    ...w.hits.filter(h => !own.some(s => s.from === h[0] && s.to === h[1])).map(([from, to]) => ({ k: 'hit', from, to })),
    ...(w.target ? [{ k: 'ring', at: w.target }] : []),
  ];
}

// ---------- putting it together ----------
export const winPct = l => (l.mate != null ? (l.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * l.cp)) - 1));
// 3 blunder, 2 mistake, 1 inaccuracy, by the points of winning chances that are lost; when a mate appears or gets away, by what the score was besides the mate. Cut-offs of Lichess.
export function grade(drop, best, reply) {
  const g = drop >= 15 ? 3 : drop >= 10 ? 2 : drop >= 5 ? 1 : 0, step = cp => (cp > 999 ? 1 : cp > 700 ? 2 : 3);
  if (reply?.mate > 0 && !(best.mate < 0)) return best.mate > 0 ? 3 : step(-best.cp); // walks into a mate
  if (reply && best.mate > 0 && best.mate <= 5 && !(reply.mate < 0)) return Math.max(g, step(-reply.cp)); // lets a mate go
  return g;
}

// engine = { go(fen, { nodes }) -> lines, value(fen) }. best / reply = engine lines already known for the positions before / after the move.
// -> facts: cost (what it loses), also (what else goes wrong), how (the reason), because (what the move did), better (what the best move does); line / bestLine; marks / bestMarks
export async function explainMove({ go, value }, fen, move, { best, reply, theory, past = [] } = {}) { // theory = a known opening move: say what it does, not what it costs; past = the moves before this one
  const c0 = pos(fen), c = pos(fen), D = c.turn(), A = opp(D), mv = c.move(move), over = c.isGameOver(), f = flip(fen);
  const last = past.at(-1), same = past.findLastIndex(m => !m.captured || m.to !== last.to) + 1, owed = past.slice(same).reduce((n, m) => n + (m.color === D ? -VAL[m.captured] : VAL[m.captured]), 0); // what D can still take back in the exchange that is going on
  best ??= (await go(fen))[0];
  if (!over) reply ??= (await go(c.fen()))[0];
  const th = f && !pos(f).isGameOver() ? (await go(f, { nodes: 60000 }))[0] : null;
  const before = winPct(best), after = over ? (c.isCheckmate() ? 100 : 50) : 100 - winPct(reply), drop = Math.max(0, before - after);
  const isBest = best.pv[0] === mv.lan, bad0 = isBest ? 0 : grade(drop, best, over ? null : reply);
  const near = (at, l) => (l?.mate != null && Math.abs(l.mate) > 5 && walk(at, l.pv).some(s => s.promotion && (s.color === pos(at).turn()) === l.mate > 0) ? { ...l, mate: null, cp: Math.sign(l.mate) * 2000 } : l); // a mate far away, after a new queen: the queen is the reason
  best = near(fen, best); if (!over) reply = near(mv.after, reply);
  const far = [best, reply].some(l => l?.pv.some(u => u[4])) ? 18 : drop < 10 ? 8 : 10; // a pawn race has to be followed until both sides have queened
  const threat = th && outcome(f, th, A);
  const back = l => { const x = owed > 0 && l.steps.slice(0, l.key + 1).find(s => s.color === D && s.captured && s.to === last.to); return x && VAL[x.captured] <= owed ? x : null; }; // the capture that only takes back
  const net = (l, ...skip) => { const steps = l.steps.map(s => (skip.includes(s) ? { ...s, captured: null } : s)); return { ...l, steps, won: haul(steps.slice(0, l.key + 1), D) }; }; // the line without the captures that do not count
  let good = outcome(fen, best, D, far);
  const g0 = good.steps[0], stops = (next, swing, from) => (threat && (th.mate > 0 || (threat.swing >= 1 && (threat.steps[0].captured || threat.steps[0].check || threat.key < 3))) && next !== th.pv[0] && swing >= 0 && threat.steps[0].to !== from ? ['stops', { by: threat.steps[0], mate: Math.max(0, th.mate), won: haul(threat.steps.slice(0, threat.key + 1), A) }] : null);
  const o = { san: mv.san, color: D, isBest, grade: bad0, drop, before, after, kind: 'good', motif: null, cause: null, cost: null, how: [], because: null, better: [], line: [], bestSan: g0.san, bestLine: good.steps.slice(0, Math.max(good.key + 1, 4)), marks: [], bestMarks: [{ k: 'move', from: g0.from, to: g0.to, n: 0 }] };
  if (over) return Object.assign(o, { kind: o.grade ? 'allowed' : 'good', how: [[c.isStalemate() ? 'stalemate' : c.isCheckmate() ? 'isMate' : 'isDraw', {}]] });
  const took = (mv.captured ? VAL[mv.captured] : 0) + (mv.promotion ? VAL[mv.promotion] - 1 : 0), after0 = n => { const x = outcome(mv.after, reply, D, n, best.mate != null ? undefined : best.cp + took * 100); return { ...x, raw: x.swing, swing: x.swing + took, at: x.at + took }; };
  let bad = after0(far); // raw = change after the move; swing = measured from before it, like good.swing
  o.line = bad.steps.slice(0, Math.max(bad.key + 1, 4));

  const mated = reply.mate > 0 && !(best.mate < 0), missedMate = best.mate > 0 && !(reply.mate < 0);
  if (isBest || theory || !o.grade) {
    if (best.mate < 0) return Object.assign(o, { how: [['lostAnyway', { c: D }]] });
    const b = back(good), l = b ? net(good, b) : good, x = isBest && (best.mate > 0 || (good.swing >= 1 && (!b || l.won))) ? idea(fen, l) : null, w = x && !x.given && (best.mate > 0 || x.cap === 0 || best.cp >= 80) ? x : null;
    const p = w?.say ? [w.say] : purpose(fen, mv, mv.captured && !(th?.mate > 0) ? null : stops(reply.pv[0], bad.swing, mv.from), owed > 0 && last).slice(0, 2), v = reply.mate != null ? -Math.sign(reply.mate) * 9999 : -reply.cp;
    return Object.assign(o, { motif: w?.motif ?? null, how: p.length ? p : [['solid', { how: v >= 100 ? 'ahead' : v >= 35 ? 'edge' : v > -35 && drop < 5 ? 'even' : bad.swing > -1 ? 'same' : v <= -100 && (isBest || good.swing <= -1) ? 'falls' : isBest ? 'best' : 'close' }]], marks: w?.say && w.at === 0 ? w.hits.map(([from, to]) => ({ k: 'hit', from, to })) : [] });
  }

  const allowed = (motif, how, more) => Object.assign(o, { kind: 'allowed', motif, how: [how], ...more }), missed = (motif, how, more) => Object.assign(o, { kind: 'missed', motif, how: [how], ...more });
  const first = (steps, n) => draw(steps, { at: n, hits: [], end: n }); // just the first moves of a line
  const high = Math.max(before, 50) - Math.max(after, 50), low = drop - high, chance = high > 2 * low; // how much of the drop was a better position getting away, and how much a worse one
  const r0 = bad.steps[0];
  const prevents = () => { // does the best move take away the reply that hurts?
    const s = g0.check ? good.steps[2] : g0; // a check has to be answered first
    if (!s || r0.from === s.to || r0.to === mv.to) return null;
    try { const x = pos(s.after).move(toMove(r0.lan)); return winOn(x.after, x.to) > winOn(r0.after, r0.to) ? ['prevents', { by: r0 }] : null; } catch { return g0.check ? null : ['prevents', { by: r0 }]; }
  };
  o.better = purpose(fen, g0, g0.captured && !(th?.mate > 0) ? null : stops(best.pv[1], good.swing, g0.from) ?? prevents(), owed > 0 && last).slice(0, 1);
  if (!mated && !missedMate && bad.swing >= good.swing) { // both lines end with the same material ...
    const g4 = outcome(fen, best, D, 4), b4 = after0(4), sum = a => a.reduce((n, t) => n + VAL[t], 0), uneven = t => !!t?.lost.length && ![...t.won, ...t.lost].includes('Q') && Math.abs(sum(t.won) - sum(t.lost)) < 2;
    const swap = (l, c, ...first) => { const h = n => haul([...first, ...l.steps.slice(0, n + 1)], c), n = first[0]?.captured ? 0 : l.steps.findIndex(s => s.captured); return n >= 0 && n < 5 && h(l.key)?.lost.length ? h(l.last) : null; }; // what is given for what, once all of it is over
    const x = swap(bad, A, mv), y = swap(good, D);
    if (b4.swing < g4.swing) { good = g4; bad = b4; } // ... but here it goes much sooner
    else if (drop >= 10 && uneven(x) !== uneven(y) && (uneven(x) || chance)) return uneven(x)
      ? allowed('unevenTrade', ['uneven', { c: A, ...x }], { marks: first(bad.steps, bad.key) })
      : missed('unevenTrade', ['uneven', { c: D, ...y }], { bestMarks: first(good.steps, good.key) });
  }
  const retake = async (start, line, w, L, ref) => { // "why can't I just take it?" - when the natural capture is not in the engine line, show what is wrong with it
    const x = line[0], take = line[1] && line[1].to !== x.to && winOn(x.after, x.to) > 0 && pos(x.after).moves({ verbose: true }).filter(m => m.to === x.to).sort((p, q) => VAL[p.piece] - VAL[q.piece])[0];
    if (!take || pos(take.after).isGameOver()) return w;
    const l = (await go(take.after, { nodes: 100000 }))[0], t = outcome(take.after, l, L), tw = l.mate > 0 || t.swing <= -1 ? idea(take.after, { ...t, mate: l.mate > 0 ? l.mate : null }, take) : null;
    if (tw?.say && tw.at < 3) {
      const steps = walk(start, [x.lan, take.lan, ...l.pv], tw.end + 3);
      return { ...w, motif: tw.motif, say: ['retake', { by: x, take, line: t.steps.slice(0, tw.at + 1), say: tw.say }], at: 0, show: { steps, w: { ...tw, at: tw.at + 2, cap: (tw.cap ?? 0) + 2, end: tw.end + 2 } } };
    }
    return winPct(l) >= winPct(ref) + 5 ? { ...w, also: ['retakeRuns', { take, by: t.steps[0] }] } : w;
  };
  const concrete = async (good, bad) => { // material or mate is at stake -> the explanation; null when nothing falls
    const falls = mated || (!missedMate && bad.raw <= -1 && bad.swing < good.swing), gains = missedMate || (good.swing >= 1 && good.swing > bad.swing);
    const G = good.steps.slice(0, good.key + 1), B = bad.steps.slice(0, bad.key + 1), both = mv.captured && !(r0.captured && r0.to === mv.to) ? G.find(s => s.captured === mv.captured && fell(s) === fell(mv)) : null; // both lines take this: it does not count
    const x = back(good), paid = x !== both ? x : null, rest = net(good, both, paid), won = gains && !missedMate ? rest.won : null; // ... and this is only taken back
    const w0 = falls ? idea(mv.after, { ...bad, mate: mated ? reply.mate : null }, mv) : null, w1 = gains ? idea(fen, { ...(won ? rest : good), mate: missedMate ? best.mate : null }) : null;
    const given = (w, other) => w?.given && (other?.say || w.cap > 4); // a pawn that is given on purpose is a reason only when there is no other, and it goes soon
    if (given(w0, w1)) w0.say = null; else if (given(w1, w0)) w1.say = null;
    const h0 = w0?.say && !mated ? (both ? haul(B, A) : haul([mv, ...B], A, 1)) : null;
    const h1 = gains && !missedMate && paid ? { won: [], lost: [], ...won, back: { type: paid.captured, square: paid.to } } : won;
    const had = good.at - (both ? took : 0), gone = (both ? took : 0) - bad.at, sure = best.cp >= (balance(c0, D) + good.at) * 100 - 60; // the two halves of the cost: what could have been won, and what falls after the move
    const weigh = (n, w, h) => n + (h?.far ?? 0) / 3 - w.cap / 4 - (w.motif === 'cost'); // what comes soon and has a clear reason explains more
    const second = w0?.say && w1?.say && !mated && (missedMate || !h0 || (h1 && !(both && w1.target === both.to) && weigh(had, w1, h1) + (high - low) / drop > weigh(gone, w0, h0) + .25)); // explain the bigger half
    const tell = (x, y) => x >= 1 && x >= y * .3, also = h1 && (second || (sure && w1?.cap <= 6 && tell(had, gone))) && String([h0?.won, h0?.lost, h0?.pawn]) !== String([h1.won, h1.lost, h1.pawn]);
    const cost = h0 && (!second || tell(gone, had)) ? ['loses', { ...h0, gain: also ? h1 : null }] : h1 && ['missedGain', h1];
    if (w0?.say && !second) { // it allows something
      const w = mated ? w0 : await retake(mv.after, bad.steps, w0, D, reply), [kind, fact, details, link] = cause(fen, mv, bad.steps, w, th?.pv[0]);
      const plain = w.motif === 'hanging' && kind === 'movedInto' && w.target === mv.to && r0.to === mv.to && !mv.captured && !pos(mv.after).attackers(mv.to, D).length;
      const show = w.show ?? { steps: bad.steps, w };
      return allowed(w.motif, w.say, { cause: kind, how: [w.say, w.also].filter(Boolean), because: fact && !plain ? [fact, details] : null, cost: mated || (w.motif === 'promotion' && !w.paid) ? null : cost,
        line: show.steps.slice(0, show.w.end + 1), point: show.w.at, marks: [...draw(show.steps, show.w), ...(link ? [{ k: 'guard', from: link[0], to: link[1] }] : [])] });
    }
    if (!w1) return null;
    if (missedMate && best.mate === 1) delete w1.say[1].by; // the text names this move already
    const w = missedMate ? w1 : await retake(fen, good.steps, w1, A, best), show = w.show ?? { steps: good.steps, w }; // it misses something
    return missed(w.motif, null, { how: [w.say ?? ['noForce', { size: 3 }], w.also].filter(Boolean), cost: missedMate || (w.motif === 'promotion' && !w.paid) ? null : cost,
      bestLine: show.steps.slice(0, show.w.end + 1), bestPoint: show.w.at, bestMarks: draw(show.steps, show.w) });
  };
  let deep = null; // the same two lines followed further, as long as the engine sees much more than what has fallen by then
  if (best.mate == null && reply.mate == null) for (let n = far + 4; n < 24; n += 4) {
    const [g, b] = deep ?? [good, bad], so = Math.max(0, g.at - b.at), all = (best.cp + reply.cp) / 100, x = outcome(fen, best, D, n), y = after0(n);
    if (all - so <= 2.5 || (so >= 2 && Math.max(g.at, -b.at) >= Math.max(2, all * .3))) break; // enough is explained by then
    if (x.at >= g.at && y.at <= b.at && x.at - y.at > so && (x.swing >= 1 || y.raw <= -1)) deep = [x, y];
  }
  const big = deep && (good.swing > bad.swing || deep[0].at - deep[1].at >= 2); // one pawn at the end of a long line is the last thing to name
  const found = await concrete(...(big ? deep : [good, bad]));
  if (found) {
    const [g, b] = big ? deep : [good, bad], gap = best.cp + reply.cp, sum = g.at - b.at;
    if (value && best.mate == null && reply.mate == null && sum <= 2 && gap >= 100 * sum + 150) { // little falls, and the engine sees much more
      const x = (found.kind === 'missed' ? await besides(value, fen, g, b, A, D) : await besides(value, mv.after, b, g, D, D)) ?? await king(value, [mv, ...b.steps], g.steps, D, found.kind === 'missed' ? mv : null) ?? (found.cost && gap >= 250 && sum * 200 < gap ? ['notAll', {}] : null); // the text is about the better line then: name the move that leads to the other one
      if (x) found.how.push(found.also = x);
    }
    return found;
  }

  const mine = good.steps.filter(s => s.color === D), end = bad.steps[Math.max(bad.key, 0)], trades = bad.steps.slice(0, bad.key + 1).filter(s => s.captured).length;
  if (Math.abs(best.cp) <= 25 && mine.length > 1 && mine.every(s => s.check)) return missed('perpetual', ['perpetual', {}], { bestMarks: first(good.steps, 2) });
  if (trades > 1 && balance(pos(end.after), D) <= -1) return allowed('badTrade', null, { how: [['badTrade', { c: A, n: -balance(pos(end.after), D) }], value && await king(value, [mv, ...bad.steps], good.steps, D)].filter(Boolean), line: bad.steps.slice(0, bad.key + 1), marks: first(bad.steps, bad.key) });

  const kingOut = fen => { const k = pieces(pos(fen)).find(p => p.type === 'k' && p.color === D).square; return { k, n: Math.abs(R(k) - (D === 'w' ? 0 : 7)) }; };
  const run = bad.steps.slice(0, 6).findLastIndex(s => s.color === D && s.piece === 'k');
  if (drop >= 10 && run >= 3 && bad.steps.slice(0, run).filter(s => s.check).length >= 2 && kingOut(bad.steps[run].after).n >= kingOut(fen).n + 2) {
    const [, fact, details] = cause(fen, mv, bad.steps, { at: run, end: run }, th?.pv[0]);
    return allowed('kingHunt', ['kingHunt', { sq: kingOut(bad.steps[run].after).k }], { because: fact ? [fact, details] : null, line: bad.steps.slice(0, Math.max(run + 1, 4)), marks: first(bad.steps, run) });
  }

  const down = -balance(pos(mv.after), D);
  if (drop >= 10 && before >= 35 && down >= 2 && (g0.check || g0.captured) && !r0.check && !r0.captured)
    return allowed('initiative', ['initiative', { c: D, by: r0 }], { marks: first(bad.steps, 0) });

  const off = bad.steps.findIndex((s, i) => i < 4 && s.captured && bad.steps[i - 1]?.to === s.to && bad.steps[i - 1].captured === s.captured && 'qrbn'.includes(s.captured));
  if (off > 0 && drop >= 10 && !good.steps.slice(0, 4).some(s => s.captured === bad.steps[off].captured)) {
    const f = features(bad.steps[off].after), k = ['king', 'activity', 'passed'].map(k => [k, f[A][k] - f[D][k]]).sort((x, y) => y[1] - x[1])[0], left = pos(bad.steps[off].after), off1 = ['tradeOff', { type: bad.steps[off].captured, bare: bare(left), few: few(left) }];
    return allowed('trade', off1, { how: [off1, value && await king(value, [mv, ...bad.steps], good.steps, D) || k[1] >= 10 && feat(k[0], f[A], f[D], A)].filter(Boolean), line: bad.steps.slice(0, Math.max(off + 1, 4)), marks: first(bad.steps, off) });
  }

  const late = deep && !big && await concrete(...deep);
  if (late) return late;

  // Nothing is won or lost by force in either line. First: does the reply carry a threat? Then: compare where the two lines end.
  const rf = !r0.check && !r0.captured && flip(r0.after), nx = rf && !pos(rf).isGameOver() ? (await go(rf, { nodes: 60000 }))[0] : null, no = nx && outcome(rf, nx, A);
  if (nx && th?.pv[0] !== nx.pv[0] && (nx.mate > 0 || no.swing >= 2)) {
    const w = idea(rf, { ...no, mate: nx.mate > 0 ? nx.mate : null });
    if ('mateSquare' in w ? nx.mate <= 3 : w.cap <= 2 && pos(rf).get(w.target)?.color === D)
      return Object.assign(o, { kind: 'pressure', motif: w.motif, how: [['threatens', { by: r0, next: no.steps[0], say: w.say }]], marks: [{ k: 'move', from: r0.from, to: r0.to, n: 1 }, ...draw(no.steps, w).map(m => (m.k === 'move' ? { ...m, n: (m.n || 1) + 1 } : m))] });
  }
  if (drop < 15) {
    const chased = (l, to, js) => js.find(i => l[i]?.from === to && !l[i].captured && !l.slice(js[0] - 1, i).some(s => s.to === to) && pos(l[i - 1].after).attackers(to, A).includes(l[i - 1].to)), j = 'nbrq'.includes(mv.piece) && !chased(good.steps, g0.to, [2, 4]) && chased(bad.steps, mv.to, [1, 3]);
    if (j) return allowed('tempo', ['chased', { p: { type: mv.piece, square: mv.to }, by: bad.steps[j - 1].piece }], { marks: [...first(bad.steps, j - 1), { k: 'hit', from: bad.steps[j - 1].to, to: mv.to }] });
    const kicks = (m, next) => !next?.captured && targetsOf(pos(m.after), m.to).find(t => t.square === next?.from && !'kp'.includes(t.type)), hit = !kicks(mv, r0) && kicks(g0, good.steps[1]);
    if (hit) return missed('tempo', ['couldChase', { p: hit }], { bestMarks: [...first(good.steps, 0), { k: 'hit', from: g0.to, to: hit.square }] });
  }
  const n = Math.min(6, good.steps.length, bad.steps.length) - 1, q = quietDiff(good.steps[n].after, bad.steps[n].after, D), h = drop >= 15 ? [] : habits(fen, mv);
  const clear = q.total >= 0.3 * Math.min(600, (best.cp ?? 600) + (reply.cp ?? 600)); // the difference on the board has to be big enough to explain the drop
  const says = value ? await engineSays(value, fen, [mv, ...bad.steps], good.steps, D) : [], worse = clear ? q.top.map(t => t.worse).filter(t => t && !['kingCover', 'kingCalmer'].includes(t[0])) : [] /* that the other king is a little safer is no reason */, more = clear ? q.top.map(t => t.better).filter(Boolean) : [];
  const here = after => ([k, f]) => { // the comparison looks a few moves ahead: name a square only if the piece already stands there
    const on = (x, t) => { const q = x && pos(after).get(x); return q?.type === t && q.color === f.c; };
    if (k === 'passer') { const free = passers(pos(after), f.c), sq = on(f.sq, 'p') ? f.sq : null; return [k, { ...f, sq, soon: sq ? !free.includes(sq) : !free.length }]; } // soon = the line has yet to make it a passed pawn
    return k === 'active' && f.p && !on(f.p.square, f.p.type) ? [k, { ...f, p: { ...f.p, square: null } }] : k === 'centre' ? [k, { ...f, at: f.at.filter(x => on(x, 'p')) }] : [k, f];
  };
  const how = [...h, ...says, ...worse.map(here(mv.after))].slice(0, 2);
  if (more.length && !['stops', 'prevents'].includes(o.better[0]?.[0])) o.better = more.map(here(g0.after));
  const does = r0.lan !== good.steps[1]?.lan && purpose(mv.after, r0).find(f => (r0.to === mv.to ? ['hits'] : ['takes', 'hits', 'guards', 'develops', 'space', 'castles']).includes(f[0])); // what the best reply does, when that can be seen on the board
  return Object.assign(o, { kind: how.length || more.length ? 'quiet' : 'unclear', how: how.length ? how : [['noForce', { size: o.grade }], does && ['answer', { by: r0, does }]].filter(Boolean) });
}

// ---------- why one side is better ----------
const tally = c => pieces(c).reduce((n, p) => (n[p.type] += p.color === 'w' ? 1 : -1, n), { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 });
export function extra(fen, c) { // pieces c has more of -> { won: ['r'], lost: ['n', 'p'], v: difference in points }; bishop for knight counts as equal
  const t = tally(pos(fen)), s = c === 'w' ? 1 : -1, won = [], lost = [], swap = Math.sign(t.n) === -Math.sign(t.b) ? Math.min(Math.abs(t.n), Math.abs(t.b)) : 0;
  t.n -= Math.sign(t.n) * swap; t.b -= Math.sign(t.b) * swap;
  for (const k of 'qrbnp') for (let i = Math.abs(t[k]); i > 0; i--) (t[k] * s > 0 ? won : lost).push(k);
  return { won, lost, v: [won, lost].map(a => a.reduce((n, x) => n + VAL[x], 0)).reduce((a, b) => a - b) };
}

// The engine says who is better and by how much; this looks for what it is based on: something being won, material, kings, single pieces, passed pawns, development.
// -> { lead: 'w' | 'b' | null, size: 0 equal .. 3 winning, 4 mate, how: [facts], but: fact|null, line: [steps], marks }
export async function explainPosition({ value }, fen, best) {
  const c = pos(fen), turn = c.turn(), cp = (best.mate != null ? Math.sign(best.mate) * 9999 : best.cp) * (turn === 'w' ? 1 : -1), a = Math.abs(cp);
  const L = cp >= 0 ? 'w' : 'b', E = opp(L), size = best.mate != null ? 4 : a < 35 ? 0 : a < 100 ? 1 : a < 250 ? 2 : 3, o = { lead: size ? L : null, size, how: [], but: null, line: [], marks: [] };
  const out = outcome(fen, best, L), s = out.steps, like = (p, q) => String([p.won, p.lost]) === String([q.won, q.lost]);
  const x0 = extra(fen, L), end = out.key < 0 ? null : extra(s[out.key].after, L), fair = !!end && like(end, x0); // material now, at the end of the line, and whether that is the same
  let n = 0;
  while (s[n] && ((s[n].captured && !fair) || pos(s[n].before).inCheck())) n++; // the exchange that is going on
  const at = n ? s[n - 1].after : fen, x = fair ? x0 : extra(at, L), then = fair || out.key < n ? 0 : end.v - x.v; // material once that is over, and what changes later in the line
  if (size === 4 && turn !== L) return Object.assign(o, { how: [['mateComes', { n: Math.abs(best.mate) }]], line: s });
  if (turn === L && (size === 4 || (size && out.swing >= 1 && x0.v < Math.max(1, out.swing) && !(s[0].captured && x0.v <= -1 && x.v + then < 1)))) { // it wins something right now, and it is not just taking back
    const w = idea(fen, out);
    if (w.say && !w.given) return Object.assign(o, { how: [size === 4 ? w.say : ['now', { by: s[0], say: w.say }]], line: s.slice(0, w.end + 1), marks: draw(s, w) });
  }
  const was = n ? track(fen, s.slice(0, n)) : null, here = q => (was ? was[q] : q), after = !like(x, x0);
  const up = x.v >= 1 && (size ? x.v + then >= 1 : !after), down = x.v <= -1 && (size > 0 || !after), who = size || down ? L : up ? E : null, en = who && opp(who); // whose good points to look for: in an even position, those of the side with less material
  const has = who === L ? x.v : -x.v, more1 = who === L ? then : -then, rest = s.slice(n, out.key + 1); // what this side has more of now, and what it still wins
  let won = who && more1 >= 1 && (size > 1 || has <= -1) && (has + more1) * 100 <= a * 1.25 + 60 ? haul(rest, who) : null;
  if (won && (won.won.length + won.lost.length >= (up ? 3 : 4) || (won.pawn && gift(arrival(rest, won.i))))) won = null; // too much to name in one sentence, or a pawn that is given on purpose
  if (size && up) o.how.push(['ahead', { c: L, ...x, after }]);
  if (!size && (up || down)) o.how.push(['imbalance', up ? { c: L, ...x, after } : { c: E, won: x.lost, lost: x.won, after }]);
  if (size && down && !(won && has + more1 >= 0)) o.but = ['imbalance', { c: E, won: x.lost, lost: x.won, after }];
  if (won) { o.how.push(['drops', { ...won, c: en, by: who, same: !size, pawn: here(won.pawn) === won.pawn ? won.pawn : null }]); o.line = s.slice(0, out.key + 1); }
  const told = o.how.length + !!o.but, base = !who || told > 1 || (size && ((up ? x.v : 0) + (won ? more1 : 0)) * 200 >= a) ? null : await value(at);
  if (base == null) return o;

  // the rest is asked from the engine: how much does it think of this king, this piece, this pawn?
  const f = features(at), sign = who === 'w' ? 1 : -1, no = +fen.split(' ')[5], more = [], add = (by, fact, sq, good) => more.push({ by, fact, sq, good });
  const [q, own] = [await queensHelp(value, at, en), await queensHelp(value, at, who)];
  if (q != null && q <= -1.2 && q < (own ?? 0) - .8) add(Math.min(3, -q), ['kingOpen', { c: en }], pieces(pos(at)).find(p => p.type === 'k' && p.color === en).square, false);
  const small = (await worths(value, at) ?? []).filter(p => 'nb'.includes(p.type)), mid = { w: 0, b: 0 };
  for (const k of ['w', 'b']) mid[k] = median(small.filter(p => p.color === k).map(p => p.v));
  for (const p of small) {
    const by = p.v - mid[p.color], home = p.square[1] === (p.color === 'w' ? '1' : '8'), n = f[p.color].reach.find(r => r.square === p.square)?.n ?? 9;
    if (p.color === en && by <= -1 && !(home && no <= 20 && f[en].home <= f[who].home)) add(-by, ['idle', { c: en, p: { ...p, square: here(p.square) }, how: home && no <= 20 ? 'home' : n < 3 ? 'stuck' : 'badly' }], p.square, false);
    if (p.color === who && by >= 1.2 && !home) add(by, ['strong', { c: who, p: { ...p, square: here(p.square) } }], p.square, true);
  }
  for (const s of f[who].free.slice(0, 2)) {
    const v = await without(value, at, [s]), by = v == null ? 0 : (base - v) * sign;
    if (by >= 1.8 && Math.abs(R(s) - (who === 'w' ? 0 : 7)) >= 3) add(by, ['passer', { c: who, sq: here(s), further: f[en].free.length > 0 }], s, true);
  }
  if (no <= 14 && f[en].home - f[who].home >= 2) add(1.5, ['developed', { c: who }]);
  if (!more.length && !n && turn === who && size === 1) { const z = flip(at), v = z && await value(z); if (v != null && (base - v) * sign >= .3) add(1, ['hasMove', { c: who }]); }
  if (!more.length && size && !won) { // last: what can be seen on the board, when it points the same way as the engine
    const rows = KEYS.map(k => [k, f[who][k] - f[en][k]]).sort((a, b) => b[1] - a[1]), [k, by] = rows[0];
    if (by >= 20 && (size < 3 || k === 'king') && rows.reduce((n, r) => n + r[1], 0) > 0) {
      const fact = k === 'king' ? ['kingSafer', { c: who }] : k === 'development' ? ['developed', { c: who }] : k === 'pawns' ? (f[en].isolated[0] ? ['isolated', { c: en, sq: here(f[en].isolated[0]) }] : ['doubled', { c: en, file: f[en].doubled[0]?.[0] }]) : feat(k, f[who], f[en], who);
      if (fact[0] === 'active' && fact[1].p) fact[1].p = { ...fact[1].p, square: here(fact[1].p.square) };
      add(0, [fact[0], { ...fact[1], still: true }]);
    }
  }
  more.sort((a, b) => b.by - a.by);
  if (size > 1 && !o.line.length && (size === 3 || !more[0]?.by)) o.line = s.slice(0, Math.max(out.key + 1, 6)); // no reason is big enough to explain it: show how it goes on
  for (const m of more.filter(m => size < 3 || up || m.by >= 2).filter((m, i, more) => more.findIndex(n => n.fact[0] === m.fact[0]) === i).slice(0, 2 - told)) {
    o.how.push(m.fact);
    if (m.sq && here(m.sq)) o.marks.push({ k: 'ring', at: here(m.sq), good: m.good });
  }
  if (!size && o.how.length === 1) o.line = s; // even in spite of the material, and nothing says why: show how it goes on
  return o;
}
