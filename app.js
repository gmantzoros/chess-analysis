// The page: the game as a tree of positions, the engines, and the score sheet. Every number and every best move on it comes from Stockfish.
import { Chess, explainMove, explainPosition, extra, grade, winPct, walk } from './explain.js';
import { accuracy, course } from './recap.js';
import { say, join, costs, state, tale, GRADE, ENDING } from './words.js';
import { makeEngine } from './engine.js';
import { makeBoard } from './board.js';
import * as book from './openings.js';
import { chesscom, lichess, readPgn, splitPgn, readFen } from './sources.js';
import { ready, tap, wake } from './sound.js';

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const h = (tag, props, ...kids) => { // text is always added as text, so names out of a PGN cannot inject anything
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
  return e;
};
const PIECE = /([KQRBN])/;
const img = (c, p, set = theme.pieces) => h('img', { src: `img/${set}/${c}${p.toLowerCase()}.webp`, alt: p, draggable: false });
const san = (c, s) => h('span', { className: 'san' }, s.split(PIECE).map(x => (PIECE.test(x) ? img(c, x) : x)));
const rich = s => s.split(/(\*[^*]+\*|`[^`]+`)/).filter(Boolean).map(x => (x[0] === '*' ? h('b', null, rich(x.slice(1, -1))) : x[0] === '`' ? san(x[1], x.slice(2, -1)) : x));
const draws = { play: '<path d="M3 1l11 7-11 7z"/>', bad: '<path fill="#c4261b" d="M1 8.500h15V4l12 7-12 7v-4.500H1z"/>', good: '<path fill="#1f7d48" d="M1 8.500h15V4l12 7-12 7v-4.500H1z"/>', since: '<path fill="none" stroke="#59616c" stroke-width="2.500" stroke-dasharray="5 4" d="M1 11h28"/><path fill="none" stroke="#c4261b" stroke-width="2.500" d="M11 7l8 8m0-8l-8 8"/>', idea: '<path fill="none" stroke="#35654a" stroke-width="1.800" d="M15 5C11 2 6 2 2 3.500v14C6 16 11 16 15 19c4-3 9-3 13-1.500v-14C24 2 19 2 15 5zm0 0v14"/>' };
const icon = k => { const t = h('template'); t.innerHTML = `<svg viewBox="0 0 ${k === 'play' ? '16 16' : '30 22'}" aria-hidden="true">${draws[k]}</svg>`; return t.content.firstChild; };
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(`chess-analysis.${k}`)); localStorage.setItem(`chess-analysis.${k}`, JSON.stringify(v)); } catch { return null; } };
const last = {}, changed = (k, v) => { const s = JSON.stringify(v); return last[k] !== s && ((last[k] = s), true); };

// ---------- the game ----------
const START = new Chess().fen(), NAG = ['', '?!', '?', '??'], SIDE = { w: 'Λευκός', b: 'Μαύρος' };
let ids = 0, game, node, line = null, before = null, tree = 0; // line = a sequence being shown without being part of the game
const make = (parent, move, fen = move.after) => ({ id: ++ids, parent, move, fen, kids: [] });
const add = (n, m) => n.kids.find(k => k.move.lan === m.lan) ?? (tree++, n.kids.push(make(n, m)), n.kids.at(-1));
const trail = n => { const a = []; for (; n; n = n.parent) a.unshift(n); return a; };
const mainline = () => { const a = [game.root]; while (a.at(-1).kids.length) a.push(a.at(-1).kids[0]); return a; };
const shown = () => (line ? (line.i < 0 ? line.steps[0].before : line.steps[line.i].after) : node.fen);
const no = n => n.move.before.split(' ')[5] + (n.move.color === 'w' ? '.' : '…');

function open({ tags = {}, start = START, moves = [], kids, path, me = null, shelf = false, from }) { // shelf = an opening from the list, shown from its last move; from = the listed game it is
  if (game?.root.kids.length && !game.shelf) before = { game, node };
  const root = make(null, null, start), c = new Chess(start), grow = (n, list) => list.forEach(([s, k]) => grow(add(n, new Chess(n.fen).move(s)), k));
  let n = root;
  for (const s of moves) n = add(n, c.move(s));
  if (kids) grow(root, kids);
  game = { root, tags, me, shelf, side: me, from, size: moves.length };
  node = shelf ? n : (path ?? []).reduce((x, i) => x.kids[i] ?? x, root);
  tree++;
  settle();
}
const wayBack = () => before && before.game !== game && h('p', null, link('Πίσω στην προηγούμενη παρτίδα', () => { ({ game, node } = before); tree++; settle(); turn('game'); }));
function settle() { board.flip(game.me === 'b'); go(node); scan(); }
function go(n) { halt(); if (n.move && n.fen !== shown() && !trail(node).includes(n)) hear(n.move); node = n; line = null; place(); } // no sound on the way back
function preview(l, i) { if (i > (line?.id === l.id ? line.i : -1)) hear(l.steps[i]); line = { ...l, i }; place(); }
const hear = m => theme.sound !== 'off' && tap(theme.sound, !!m.captured);
function place() { // something else is on the board
  const fen = shown(), c = new Chess(fen), m = line ? line.steps[line.i] : node.move, dests = new Map();
  for (const x of c.moves({ verbose: true })) dests.set(x.from, [...(dests.get(x.from) ?? []), x.to]);
  document.querySelector('.promote')?.remove();
  board.clear();
  board.set({ fen, turn: c.turn() === 'w' ? 'white' : 'black', dests, last: m && [m.from, m.to], check: c.inCheck() });
  draw(); look(); save();
}
function moved(from, to) {
  const all = new Chess(shown()).moves({ verbose: true }).filter(m => m.from === from && m.to === to);
  if (all.length < 2) return play(all[0]);
  const [x, y] = board.where(to), shut = e => { if (!box.contains(e.target)) { removeEventListener('pointerdown', shut, true); box.remove(); place(); } };
  const box = h('div', { className: 'promote', style: `left:${5.3333 + (x - .5) * 11.1667}%;${y < 4 ? 'top' : 'bottom'}:5.3333%` }, ['q', 'n', 'r', 'b'].map(p => h('button', { ariaLabel: { q: 'Βασίλισσα', n: 'Ίππος', r: 'Πύργος', b: 'Αξιωματικός' }[p], onclick: () => { removeEventListener('pointerdown', shut, true); play(all.find(m => m.promotion === p)); } }, img(all[0].color, p))));
  $('board').append(box);
  addEventListener('pointerdown', shut, true);
  box.firstChild.focus();
}
const taken = l => l.steps.slice(0, l.i + 1).reduce(add, l.base); // the moves of a shown line so far become part of the game, as a side line
const play = m => go(add(line ? taken(line) : node, m));

let timer;
const halt = () => { clearInterval(timer); timer = null; };
function run(l) { // plays a line on the board, one move at a time
  if (timer && line?.id === l.id) return halt();
  halt(); line = null;
  let i = l.base === node ? 0 : -1;
  preview(l, i);
  timer = setInterval(() => (++i < l.steps.length ? preview(l, i) : halt()), 1200);
}
function step(d) {
  halt();
  if (line) { const i = line.i + d; return i < (line.base === node ? 0 : -1) ? go(node) : i < line.steps.length && preview(line, i); }
  const n = d < 0 ? node.parent : node.kids[0];
  if (n) go(n);
}

let saving;
const pack = n => n.kids.map(k => [k.move.san, pack(k)]);
function save() {
  clearTimeout(saving);
  saving = setTimeout(() => store('game', {
    tags: game.tags, start: game.root.fen, me: game.me, kids: pack(game.root), path: trail(node).slice(1).map(n => n.parent.kids.indexOf(n)),
    evals: mainline().map(n => known(n.fen) && [n.fen, known(n.fen).q, known(n.fen).lines.map(l => ({ ...l, pv: l.pv.slice(0, 20) })), known(n.fen).full]).filter(Boolean),
  }), 800);
}

// ---------- what the engine has found so far ----------
const evals = new Map(), keyOf = fen => fen.split(' ').slice(0, 5).join(' '), known = fen => evals.get(keyOf(fen)); // -> { q, lines }, q = search effort per line
function keep(fen, lines, full = 0) { // full = how long the finished three-line search was
  const q = (lines[0]?.nodes ?? 0) / (lines.length > 1 ? 2.5 : 1), old = known(fen), had = old?.full ?? 0;
  if (lines.length && (full > had || !(old?.q > q))) evals.set(keyOf(fen), { q, lines, full: Math.max(full, had) });
}
const ends = new Map(), ended = fen => { // White's winning chances once the game is over, null while it goes on
  if (!ends.has(fen)) { const c = new Chess(fen); ends.set(fen, c.isCheckmate() ? (c.turn() === 'w' ? 0 : 100) : c.isGameOver() ? 50 : null); }
  return ends.get(fen);
};
const number = (l, turn) => { // from White's side
  const s = turn === 'w' ? 1 : -1, v = l.mate != null ? l.mate * s : Math.round(l.cp * s / 10) / 10;
  return (v < 0 ? '−' : v > 0 && l.mate == null ? '+' : '') + (l.mate != null ? `#${Math.abs(v)}` : Math.abs(v).toFixed(1));
};
function score(fen) {
  const over = ended(fen), turn = fen.split(' ')[1], l = known(fen)?.lines[0];
  return over != null ? { win: over, text: over === 50 ? '½' : over ? '1-0' : '0-1' } : l ? { win: turn === 'w' ? winPct(l) : 100 - winPct(l), text: number(l, turn) } : null;
}
function judge(n) { // what a move cost, in points of winning chances of the player who made it
  const b = n.move && known(n.parent.fen)?.lines[0], a = b && score(n.fen);
  if (!a) return null;
  const was = winPct(b), now = n.move.color === 'w' ? a.win : 100 - a.win, best = b.pv[0] === n.move.lan, drop = Math.max(0, was - now);
  const g = best ? 0 : grade(drop, b, ended(n.fen) == null ? known(n.fen).lines[0] : null), theory = g === 1 && !!bk?.at(n.fen); // a known opening is not an inaccuracy, only a real mistake counts there
  return { best, drop, was, now, theory, grade: theory ? 0 : g };
}

// ---------- engines: one follows the board, the others explain and go through the game ----------
const cores = navigator.hardwareConcurrency ?? 4, weak = cores < 6 || (navigator.deviceMemory ?? 8) < 4;
const LIVE = weak ? 2e6 : 4e6, FIRST = 2e5, SECOND = 6e5, THIRD = LIVE / 2.6; // positions to search: on the board, first pass over a game, second look at the mistakes, and a third
// where a real mistake still has no clear reason (THIRD stays just below what the three lines on the board get each, so those replace it)
const live = makeEngine(), idle = [], tasks = [];
let trouble = null, effort = 0, visit = new AbortController(), pass = new AbortController(), progress = null;
live.then(async () => { for (let i = weak ? 1 : Math.max(2, Math.min(4, Math.floor(cores / 3))); i; i--) { idle.push(await makeEngine()); pump(); } }).catch(err => fail(err));
const ask = (rank, signal, fn) => new Promise((ok, no) => { tasks.push({ rank, signal, fn, ok, no }); pump(); }); // lowest rank first
function pump() {
  while (idle.length && tasks.length) {
    const [t] = tasks.splice(tasks.reduce((b, x, i) => (x.rank < tasks[b].rank ? i : b), 0), 1);
    if (t.signal.aborted) { t.no(t.signal.reason); continue; }
    const e = idle.pop();
    t.fn(e).then(t.ok, t.no).finally(() => { idle.push(e); pump(); });
  }
}
function fail(err) { console.error(err); trouble = true; paint(); }

async function look(nodes = LIVE) { // think about the position on the board
  visit.abort(); visit = new AbortController();
  const { signal } = visit, fen = shown(), n = line ? null : node;
  effort = 0;
  if (n) study(n, signal);
  if (ended(fen) != null || known(fen)?.full >= nodes) return;
  effort = nodes;
  try {
    const found = await (await live).go(fen, { nodes, lines: 3, signal, onInfo: l => { keep(fen, l); paint(); } });
    trouble = null; effort = 0; keep(fen, found, nodes); paint(); save();
    if (n) study(n, signal);
  } catch (err) { if (!signal.aborted) fail(err); }
}
async function study(n, signal) { // explain the move that led to n, and the position itself
  try {
    const need = [n.parent?.fen, n.fen].filter(f => f && ended(f) == null && !(known(f)?.q >= 150e3));
    await Promise.all(need.map(f => ask(0, signal, async e => { keep(f, await e.go(f, { nodes: 5e5, signal })); paint(); })));
    if (n.move) await ask(0, signal, e => reason(e, n, signal));
    if (ended(n.fen) == null) await ask(0, signal, async e => { const l = known(n.fen).lines[0]; if (!n.state || !same(n.state.from, l)) n.state = { ...await explainPosition(helper(e, signal), n.fen, l), from: l, id: ++ids }; });
    n.failed = false;
  } catch (err) { if (signal.aborted) return; console.error(err); n.failed = true; }
  paint();
}
const same = (a, b) => a === b || (!!a && !!b && a.pv[0] === b.pv[0] && a.mate === b.mate && Math.abs((a.cp ?? 0) - (b.cp ?? 0)) < 80); // a longer search that finds the same move and about the same score does not change the reasons
const helper = (e, signal) => ({ go: (f, o) => e.go(f, { ...o, signal }), value: f => e.value(f, { signal }) });
async function reason(e, n, signal) {
  const best = known(n.parent.fen).lines[0], reply = known(n.fen)?.lines[0], { grade: g, theory } = judge(n);
  if (n.why && same(n.why.from[0], best) && same(n.why.from[1], reply) && (g > 0) === (n.why.kind !== 'good')) return;
  n.why = { ...await explainMove(helper(e, signal), n.parent.fen, n.move.san, { best, reply, theory, past: trail(n.parent).slice(1).map(x => x.move) }), from: [best, reply], id: ++ids };
}
async function scan() { // go through the whole game, then look longer at the moves that seem wrong
  pass.abort(); pass = new AbortController();
  const { signal } = pass, on = mainline().filter(n => ended(n.fen) == null), todo = on.filter(n => !(known(n.fen)?.q >= FIRST * .9)), p = progress = { done: 0, all: todo.length };
  try {
    await Promise.all(todo.map(n => ask(1, signal, async e => { keep(n.fen, await e.go(n.fen, { nodes: FIRST, signal })); p.done++; paint(); })));
    const slips = mainline().filter(n => judge(n)?.drop >= 4).sort((a, b) => judge(b).drop - judge(a).drop), q = progress = { done: 0, all: slips.length, why: true };
    await Promise.all(slips.map(n => ask(2, signal, async e => {
      for (const f of [n.parent.fen, n.fen]) if (ended(f) == null && !(known(f).q >= SECOND * .9)) keep(f, await e.go(f, { nodes: SECOND, signal }));
      if (judge(n).grade) await reason(e, n, signal);
      paint();
      if (judge(n).grade < 2 || !['quiet', 'unclear'].includes(n.why.kind)) return;
      for (const f of [n.parent.fen, n.fen]) if (ended(f) == null && !(known(f).q >= THIRD * .9)) keep(f, await e.go(f, { nodes: THIRD, signal }));
      await reason(e, n, signal);
    }).then(() => { q.done++; paint(); })));
    progress = null; paint(); save();
    if (game.from) keepNote(game.from, account(mainline().slice(0, game.size + 1), game.from)); // the list says the same as the game
  } catch (err) { if (!signal.aborted) fail(err); }
}

// ---------- drawing ----------
let due;
const paint = () => { due ??= setTimeout(draw, 50); };
function draw() {
  clearTimeout(due); due = null;
  const fen = shown(), now = score(fen), j = line ? null : judge(node), w = node.why;
  if (j && w && !node.again && (j.grade > 0) !== (w.kind !== 'good') && (w.from[0] !== known(node.parent.fen).lines[0] || w.from[1] !== known(node.fen)?.lines[0])) { // the engine has changed its mind about this move since it was explained
    node.again = true; study(node, visit.signal).finally(() => { node.again = false; });
  }
  if (now && changed('bar', [now, j?.grade && j.was])) { // until a position has a score, the bar stays where it was
    const bar = $('bar'), was = j?.grade ? (node.move.color === 'w' ? j.was : 100 - j.was) : now.win;
    bar.style.setProperty('--now', now.win); bar.style.setProperty('--was', was);
    bar.classList.toggle('black', now.win < 50);
    bar.lastElementChild.textContent = now.text;
    bar.ariaLabel = `Αξιολόγηση ${now.text}, πιθανότητα νίκης του Λευκού ${Math.round(now.win)}%`;
  }
  $('bar').classList.toggle('flip', flipped);
  const m = marks(j);
  if (changed('marks', [m, line?.id, line?.i, node.id])) board.marks(m);
  names(fen);
  if (tab === 'game') { linesView(); whyView(judge(node)); graphView(); movesView(); const o = bk && (node.parent ? trail(node) : mainline()).map(n => bk.at(n.fen)).findLast(Boolean); $('opening').textContent = [o && `${o.eco} ${o.name}`, game.tags.Date?.replace(/\.\?\?/g, ''), game.tags.Result !== '*' && game.tags.Result].filter(Boolean).join(' · '); }
  if (tab === 'book') bookView();
  const slip = nextSlip(), word = document.querySelector('[data-do=slip]');
  word.textContent = line ? 'Πίσω στην παρτίδα' : 'Επόμενο λάθος';
  word.disabled = !line && !slip;
  const off = (k, v) => { document.querySelector(`[data-do=${k}]`).disabled = v; };
  off('first', !line && !node.parent); off('back', !line && !node.parent); off('next', line ? line.i >= line.steps.length - 1 : !node.kids.length); off('last', !line && !node.kids.length);
}

function marks(j) { // the arrows that belong to what the sheet says
  const tone = (a, t) => (a ?? []).map(m => ({ ...m, tone: m.tone ?? t }));
  if (line) {
    if (line.i < 0) return tone(line.marks, line.tone);
    const next = line.steps[line.i + 1];
    return [...(line.i === line.point ? tone(line.marks?.filter(m => m.k === 'hit' || m.k === 'ring'), line.tone) : []), ...(next ? [{ k: 'reply', from: next.from, to: next.to }] : [])];
  }
  const w = node.why, best = known(node.fen)?.lines[0]?.pv[0], s = node.state?.from.pv[0] === best ? node.state : null;
  if (j?.grade) return [...(w && w.kind !== 'good' ? [...tone(w.marks, 'bad'), ...tone(w.bestMarks, 'good')] : []), { k: 'badge', at: node.move.to, text: NAG[j.grade], tone: 'bad' }];
  return [...(w?.kind === 'good' && !s?.marks.length ? tone(w.marks, 'good') : []), ...(s?.marks ?? []).map(m => ({ ...m, tone: m.good === false ? 'bad' : 'good' })), ...(best && !s?.marks.some(m => m.k === 'move') ? [{ k: 'move', from: best.slice(0, 2), to: best.slice(2, 4), n: 0, tone: 'next' }] : [])];
}

function names(fen) {
  const t = game.tags;
  if (!changed('names', [fen, flipped, t.White, t.Black])) return;
  for (const [box, c] of [['top', flipped ? 'w' : 'b'], ['bottom', flipped ? 'b' : 'w']]) {
    const x = extra(fen, c), name = c === 'w' ? t.White : t.Black, elo = c === 'w' ? t.WhiteElo : t.BlackElo;
    $(box).replaceChildren(h('span', null, name || SIDE[c]), h('small', null, /^\d+$/.test(elo) && elo), h('div', { className: 'up' }, x.won.map(p => img(opp(c), p)), x.v > 0 && h('b', null, `+${x.v}`)));
  }
}
const opp = c => (c === 'w' ? 'b' : 'w');

const steps = l => l.steps.map((s, i) => h('button', { className: 'step', 'data-step': `${l.id}/${i}`, onclick: () => { halt(); preview(l, i); } }, san(s.color, s.san)));
const lineView = l => h('div', { className: 'line' }, h('button', { className: 'play', title: 'Παίξε τη συνέχεια στη σκακιέρα', ariaLabel: 'Παίξε τη συνέχεια στη σκακιέρα', onclick: () => run(l) }, icon('play')), steps(l));
const reasonRow = (k, text, l) => h('div', { className: 'reason' }, icon(k), text && h('p', null, text), l?.steps.length ? lineView(l) : null);
const link = (text, onclick) => h('button', { className: 'link', onclick }, text);

function linesView() { // the lines of the position in the game: they stay in place while one of them is being shown
  const fen = node.fen, k = known(fen), [top, list] = $('lines').children, turn = fen.split(' ')[1], pvs = ended(fen) != null ? [] : k?.lines ?? [];
  if (changed('top', [node.id, k?.lines[0].depth, k?.full, effort, trouble, line?.id, line?.i])) top.replaceChildren(...[
    trouble ? ['Η μηχανή σταμάτησε. ', link('Ξεκίνα την ξανά', () => location.reload())]
      : line?.i >= 0 ? link('Εξήγησέ μου αυτή την κίνηση', () => go(taken(line)))
      : ended(fen) != null ? 'Τέλος παρτίδας' : k ? [`Stockfish 19, βάθος ${k.lines[0].depth}`, k.full === LIVE && !effort && [' · ', link('Σκέψου κι άλλο', () => look(LIVE * 5))]] : 'Φορτώνει η μηχανή…'].flat(3).filter(Boolean));
  if (last.linesFor === fen && list.matches(':hover') && matchMedia('(hover: hover)').matches) return; // do not pull the moves away from under the mouse
  if (!changed('lines', [node.id, pvs.map(l => [l.cp, l.mate, l.pv.slice(0, 9)])])) return;
  last.linesFor = fen;
  list.replaceChildren(...pvs.map((l, i) => h('div', { className: 'pv' }, h('b', null, number(l, turn)), steps({ id: `pv${i}`, base: node, steps: walk(fen, l.pv, 9), tone: 'next' }))));
}

function whyView(j) {
  const n = node, w = n.why, s = n.state, box = $('why'), idea = bk?.idea([n.fen]), slips = n.move ? null : [mainline().map(x => [judge(x)?.grade, x.why?.id, score(x.fen)?.text]), progress, game.side];
  if (changed('why', [n.id, tree, j && [j.grade, j.best, Math.round(j.was), Math.round(j.now)], w?.id, s?.id, n.failed, !!idea, slips, score(n.fen)?.text])) box.replaceChildren(...(n.move ? moveView(n, j, w, s, idea) : startView(s)).filter(Boolean));
  document.querySelectorAll('.step.on').forEach(e => e.classList.remove('on'));
  if (line) document.querySelector(`[data-step="${line.id}/${line.i}"]`)?.classList.add('on');
}
function moveView(n, j, w, s, idea) {
  const c = n.move.color, g = j?.grade ?? 0, a = score(n.parent.fen), b = score(n.fen), ok = w && j && (g > 0) === (w.kind !== 'good'); // the reasons can be older than the verdict for a moment
  const out = [h('h2', null, h('span', { className: 'no' }, no(n)), h('span', null, san(c, n.move.san), g > 0 && h('span', { className: `g${g}` }, ` ${NAG[g]}`)), b && h('small', { title: j ? `Πιθανότητα νίκης: ${Math.round(j.was)}% → ${Math.round(j.now)}%` : '' }, g ? `${a.text} → ${b.text}` : b.text))];
  if (n.failed) return [...out, h('p', { className: 'verdict' }, 'Η εξήγηση δεν βγήκε. ', link('Δοκίμασε ξανά', () => { n.failed = false; look(); }))];
  if (!ok) return [...out, h('p', { className: 'verdict wait' }, j ? [h('span', { className: `g${g}` }, GRADE[g]), '. '] : null, 'Υπολογίζω…')];
  out.push(h('p', { className: 'verdict' }, h('b', { className: `g${g}` }, j.best ? 'Η καλύτερη κίνηση' : j.theory ? 'Γνωστό άνοιγμα' : GRADE[g]), g && w.cost ? [': ', rich(low(costs(w)))] : '.'));
  if (g) {
    const good = { id: 'good', base: n.parent, steps: w.bestLine, tone: 'good', point: w.bestPoint, marks: w.bestMarks }, missed = w.kind === 'missed', plus = missed ? w.how.map(f => say(f, c)).join(' ') : join(w.better, c);
    if (!missed) out.push(reasonRow('bad', rich(w.how.map(f => say(f, c)).join(' ')), { id: 'bad', base: n, steps: w.line, tone: 'bad', point: w.point, marks: w.marks }));
    if (w.because) out.push(reasonRow('since', rich(say(w.because, c))));
    out.push(reasonRow('good', ['Καλύτερα ', san(c, w.bestSan), missed ? '. ' : plus ? ': ' : '.', rich(missed ? plus : low(plus))], good));
    return out;
  }
  out.push(h('p', null, rich(join(w.how, c)), !j.best && j.drop >= 1.5 && [' Λίγο καλύτερα ', san(c, w.bestSan), '.']));
  if (s) out.push(h('p', { style: 'margin-top:12px' }, stateText(s)), s.line.length ? reasonRow('good', '', { id: 'now', base: n, steps: s.line, tone: 'good', marks: s.marks, point: 0 }) : null);
  if (idea) out.push(reasonRow('idea', rich(idea.text)));
  return out;
}
const up = s => s.replace(/^(\*?)(.)/, (_, a, b) => a + b.toUpperCase()), low = s => s.replace(/^(\*?)(.)/, (_, a, b) => a + b.toLowerCase());
const stateText = s => { const [head, tail] = state(s); return [h('b', null, head), rich(tail)]; };

function startView(s) {
  const on = mainline().slice(1);
  if (!on.length && ended(game.root.fen) != null) return [h('h2', null, 'Η παρτίδα έχει τελειώσει'), h('p', { className: 'verdict' }, score(game.root.fen).text)];
  if (!on.length && game.root.fen !== START) return [
    h('h2', null, s ? state(s)[0] : 'Η θέση'), h('p', { className: s ? 'verdict' : 'verdict wait' }, s ? rich(up(state(s)[1].replace(/^[:,. ]+/, ''))) : 'Υπολογίζω…'), s?.line.length ? reasonRow('good', '', { id: 'now', base: node, steps: s.line, tone: 'good', marks: s.marks, point: 0 }) : null,
    h('p', { style: 'margin-top:14px' }, 'Παίξε μια κίνηση για να δεις γιατί είναι καλή ή κακή.')];
  if (!on.length || (!game.tags.White && on.length < 16)) return [
    h('h2', null, 'Παίξε μια κίνηση'), h('p', { className: 'verdict' }, 'Κάθε κίνηση παίρνει μια σύντομη εξήγηση, με βέλη στη σκακιέρα.'),
    h('p', { style: 'margin-top:14px' }, link('Φέρε τις παρτίδες σου', () => turn('load'))), h('p', { style: 'margin-top:4px' }, link('Διάλεξε ένα άνοιγμα', () => turn('book'))),
    h('p', { style: 'margin-top:4px' }, link('Δες ένα παράδειγμα', () => open({ ...readPgn(OPERA), tags: readPgn(OPERA).headers })))];
  const lost = c => critical(c).reduce((x, n) => x + judge(n).drop, 0), side = game.side ?? (lost('b') > lost('w') ? 'b' : 'w'), list = critical(side);
  return [
    h('h2', null, 'Κρίσιμες στιγμές'),
    h('div', { className: 'sides' }, ['w', 'b'].map(c => h('button', { ariaPressed: String(c === side), onclick: () => { game.side = c; paint(); } }, SIDE[c]))),
    progress && h('p', { className: 'wait', style: 'margin-top:8px' }, `${progress.why ? 'Εξηγώ' : 'Ψάχνω'} τα λάθη: ${progress.done} από ${progress.all}`),
    list.length ? h('ul', null, list.map(n => { const j = judge(n), w = n.why?.kind !== 'good' && n.why; return h('li', null, h('button', { onclick: () => go(n) }, h('span', null, no(n), ' ', san(side, n.move.san), h('b', { className: `g${j.grade}` }, NAG[j.grade]), h('small', null, `${score(n.parent.fen).text} → ${score(n.fen).text}`)), h('span', null, w ? rich(brief(w)) : progress ? 'Υπολογίζω…' : 'Πάτησε για την εξήγηση.'))); })) : !progress && h('p', { style: 'margin-top:8px' }, 'Δεν βρέθηκε λάθος εδώ.')];
}
const brief = w => { // a mistake in a list: what it costs, and what else goes wrong
  const best = `\`${w.color}${w.bestSan}\``, [first, also] = [w.cost ?? w.how[0], w.also].map(f => f && say([f[0], { ...f[1], listed: true }], w.color)), missed = w.kind === 'missed';
  return `${missed && !w.cost ? `Καλύτερα ${best}. ` : ''}${first}${!also ? '' : missed && w.cost && w.also[0] !== 'notAll' && !w.also[1].by ? ` Με ${best} ${low(also)}` : ` ${also}`}`;
};
const worse = (a, b) => judge(b).grade - judge(a).grade || judge(b).drop - judge(a).drop;
const critical = c => mainline().slice(1).filter(n => n.move.color === c && judge(n)?.grade).sort(worse)
  .filter((n, i) => i < (judge(n).grade > 1 ? 6 : 3)).sort((a, b) => a.id - b.id); // the six worst mistakes of one side; small slips only when there are few mistakes
const nextSlip = () => { const on = mainline(), i = on.findLastIndex(n => trail(node).includes(n)), list = game.side ? critical(game.side) : [...critical('w'), ...critical('b')]; return on.slice(i + 1).find(n => list.includes(n)); };

function curve(box, win, bad) { // White's winning chances through a game, with a dot on every mistake
  const N = win.length - 1;
  box.innerHTML = `<svg viewBox="0 0 ${N} 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100${win.map((w, i) => `L${i} ${(100 - w).toFixed(1)}`).join('')}L${N} 100Z"/></svg><div class="half"></div>`;
  box.append(...bad.map(i => h('i', { style: `left:${i / N * 100}%;top:${Math.min(94, Math.max(6, 100 - win[i]))}%` })));
  return box;
}
function graphView() {
  const on = mainline(), N = on.length - 1, box = $('graph'), trailed = trail(node), at = on.findLastIndex(n => trailed.includes(n));
  box.hidden = N < 2;
  if (N < 2) return;
  const win = []; on.forEach((n, i) => win.push(score(n.fen)?.win ?? win[i - 1] ?? 50));
  if (!changed('graph', [win.map(Math.round), at, on.map(n => judge(n)?.grade)])) return;
  curve(box, win, on.flatMap((n, i) => (judge(n)?.grade > 1 ? [i] : [])));
  box.append(h('div', { className: 'at', style: `left:${at / N * 100}%` }));
}
$('graph').onpointermove = e => {
  const on = mainline(), r = $('graph').getBoundingClientRect(), i = Math.max(0, Math.min(on.length - 1, Math.round((e.clientX - r.left) / r.width * (on.length - 1)))), n = on[i], s = score(n.fen);
  $('graph').querySelector('.tip')?.remove();
  $('graph').append(h('div', { className: 'tip', style: `left:${Math.min(88, Math.max(12, i / (on.length - 1) * 100))}%` }, n.move ? `${no(n)} ${n.move.san}` : 'Αρχή', s ? `  ${s.text}` : ''));
};
$('graph').onpointerleave = () => $('graph').querySelector('.tip')?.remove();
$('graph').onclick = e => { const on = mainline(), r = $('graph').getBoundingClientRect(); go(on[Math.max(0, Math.min(on.length - 1, Math.round((e.clientX - r.left) / r.width * (on.length - 1))))]); };

let cells = [];
function movesView() {
  if (changed('moves', tree)) {
    cells = [];
    const cell = n => { n.el = h('button', { className: 'mv', onclick: () => { go(n); scrollTo(0, 0); } }, san(n.move.color, n.move.san), h('sup')); cells.push(n); return n.el; }; // on a phone the board is far above this list
    const named = (n, force) => h('span', { className: 'named' }, (n.move.color === 'w' || force) && `${no(n)} `, cell(n)); // the number stays on the line of its move
    const inline = n => { // a side line, with its own side lines in brackets
      const out = [named(n, true)];
      for (let split = false; n.kids.length; n = n.kids[0]) {
        const others = n.kids.slice(1);
        out.push(' ', named(n.kids[0], split), others.map(o => [' (', inline(o), ')']));
        split = others.length > 0;
      }
      return out;
    };
    const box = h('div', { className: 'table2' });
    let open = false; // a row that still waits for Black's move
    for (let n = game.root.kids[0]; n; n = n.kids[0]) {
      const white = n.move.color === 'w', other = n.parent.kids.slice(1);
      if (!open) box.append(h('span', { className: 'no' }, no(n).replace('…', '.')), white ? '' : h('span', { className: 'mv' }, '…'));
      box.append(cell(n)); open = white;
      if (white && (other.length || !n.kids.length)) { box.append(h('span', { className: 'mv' }, other.length && n.kids.length ? '…' : '')); open = false; }
      if (other.length) box.append(h('div', { className: 'side' }, other.map(o => h('div', null, inline(o), h('button', { className: 'cut', title: 'Σβήσε αυτή τη βαριάντα', ariaLabel: 'Σβήσε αυτή τη βαριάντα', onclick: () => { o.parent.kids.splice(o.parent.kids.indexOf(o), 1); tree++; go(trail(node).includes(o) ? o.parent : node); } }, '×')))));
    }
    $('moves').replaceChildren(box);
  }
  for (const n of cells) {
    const g = judge(n)?.grade ?? 0, sup = n.el.lastElementChild;
    if (sup.textContent !== NAG[g]) { sup.textContent = NAG[g]; sup.className = `g${g}`; }
    n.el.classList.toggle('on', n === node);
  }
  const box = $('moves'), at = node.el?.isConnected && node.el.offsetTop - box.offsetTop; // keep the current move in sight, without moving the page
  if (changed('follow', [node.id, box.clientHeight])) box.scrollTop = at ? at - box.clientHeight / 2 : 0;
}

// ---------- openings ----------
let bk = null, stats = {}, asking;
book.load().then(b => { bk = b; paint(); if (tab === 'book') findView(); }).catch(err => console.error(err));
function bookView() {
  if (!bk) return $('here').replaceChildren(h('p', { className: 'wait' }, 'Φορτώνουν τα ανοίγματα…'));
  const fens = trail(node).map(n => n.fen), fen = node.fen;
  if (stats.fen !== fen) {
    stats = { fen }; asking?.abort(); asking = new AbortController();
    const mine = stats, { signal } = asking;
    setTimeout(async () => { if (signal.aborted) return; try { mine.data = await book.masters(fen, signal); } catch (err) { if (signal.aborted) return; mine.error = true; } paint(); }, 250); // one request, once the board has settled
  }
  if (!changed('book', [fen, !!stats.data, stats.error, tree])) return;
  const o = fens.map(bk.at).findLast(Boolean), idea = bk.idea(fens), next = new Map(bk.next(fen).map(m => [m.san, m.name])), d = stats.data, pct = (a, b) => Math.round(a / b * 100), mv = s => go(add(node, new Chess(node.fen).move(s))), turnNow = fen.split(' ')[1];
  const short = name => (o && name.startsWith(o.name) ? name.slice(o.name.length).replace(/^[:,]\s*/, '') : name);
  const row = (s, bar, small) => h('button', { className: 'stat', onclick: () => mv(s) }, san(turnNow, s), h('div', null, bar, next.get(s) && short(next.get(s)) && h('small', { style: 'display:block;text-align:left' }, short(next.get(s)))), h('small', null, small));
  $('here').replaceChildren(...[
    wayBack(), h('h2', null, o ? o.name : 'Αρχική θέση'), o && h('p', { className: 'fine', style: 'margin:0' }, `${o.eco} · ${o.en}`), idea && h('p', null, rich(idea.text)),
    d?.total ? [h('h3', null, `Τι έπαιξαν οι μετρ σε ${d.total.toLocaleString('el')} παρτίδες`), h('div', { className: 'stat head' }, h('small'), h('div', { className: 'wdl' }, h('i', { style: 'flex:1' }, 'Λευκός'), h('i', { style: 'flex:1' }, 'ισοπαλία'), h('i', { style: 'flex:1' }, 'Μαύρος')), h('small', null, 'συχνότητα'))] : stats.error ? h('h3', null, 'Τα στατιστικά των μετρ δεν φορτώνουν τώρα.') : d ? h('h3', null, 'Καμία παρτίδα μετρ από εδώ και πέρα.') : h('h3', null, 'Φορτώνουν τα στατιστικά…'),
    ...(d?.total ? d.moves.map(m => row(m.san, h('div', { className: 'wdl' }, [m.w, m.d, m.l].map(x => h('i', { style: `flex:${x || .01}` }, pct(x, m.n) >= 12 && `${pct(x, m.n)}%`))), `${pct(m.n, d.total) || '<1'}%`)) : stats.error ? [...next.keys()].map(s => row(s, null, '')) : [])].flat().filter(Boolean));
}
function findView() {
  const q = $('find').value.trim(), hits = bk ? (q ? bk.search(q) : bk.main) : [];
  $('found').replaceChildren(h('h3', null, q ? (hits.length ? '' : 'Δεν βρέθηκε άνοιγμα.') : 'Βασικά ανοίγματα'), h('div', { className: 'list names' }, hits.map(o => h('button', { onclick: () => { open({ moves: o.moves.split(' '), shelf: true }); $('page-book').scrollTop = 0; } }, h('small', null, o.eco), h('span', null, o.name), h('small', { className: 'full' }, o.moves.split(' ').map((m, i) => (i % 2 ? m : `${i / 2 + 1}. ${m}`)).join(' '))))));
}
$('find').oninput = findView;

// ---------- bringing games in ----------
const user = store('user');
if (user) { $('user').user.value = user.name; $('user').site.value = user.site; }
const tell = (text, how = 'bad') => $('news').replaceChildren(h('p', { className: how }, text));
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const whose = (g, name) => ({ ...g, me: !name ? null : g.white.toLowerCase() === name.toLowerCase() ? 'w' : g.black.toLowerCase() === name.toLowerCase() ? 'b' : null }), typed = () => $('user').user.value.trim();
const rival = g => (g.me === 'w' ? g.black : g.me === 'b' ? g.white : `${g.white} – ${g.black}`);

let list = null, hunt = 0; // list = { name: whose games, games, feed: where older ones come from, search: the same for one opponent, against: what that found, want: how many to show, shown, stop }; hunt = the newest request
function listGames(name, games, feed, search) {
  list = { name, games: games.map(g => whose(g, name)), feed, search, against: {}, want: 25, shown: [], stop: new AbortController() };
  $('rival').value = '';
  fill();
}
const clearList = () => { list?.stop.abort(); list = null; hunt++; $('games').replaceChildren(); $('seek').hidden = true; };
const sought = () => book.plain($('rival').value.trim());
const source = q => (q && list.search ? (list.against[q] ??= { only: q, games: [], feed: list.search(q) }) : list);
function found() { // the games against the opponent that is searched for, or all of them
  const q = sought(), more = list.against[q]?.games.filter(g => !list.games.some(x => x.id === g.id)) ?? [];
  return q ? [...list.games, ...more].filter(g => book.plain(rival(g)).includes(q)) : list.games;
}
const older = (src, { name } = list) => (src.asking ??= src.feed.next().then(got => {
  got = got.map(g => whose(g, name));
  if (src.only && got.some(g => book.plain(rival(g)) !== src.only)) src.feed = { done: true }; // not a player's full name, so Lichess sent everything
  else src.games.push(...got);
}).finally(() => { src.asking = null; }));
async function fill() { // show as many games as are wanted, asking for older ones until there are enough
  const me = ++hunt, src = source(sought());
  try {
    while (found().length < list.want && !src.feed.done) { showList('busy'); await older(src); if (me !== hunt) return; }
    showList();
  } catch (err) { if (me === hunt) showList('failed', err.message); }
}
function showList(state, text) {
  const q = sought(), rows = found(), { feed, games } = source(q), more = () => { list.want += 25; fill(); }, last = (games.at(-1) ?? rows.at(-1))?.date, since = last && new Date(last).toLocaleDateString('el', { month: 'numeric', year: 'numeric' }); // how far back the search has come
  const count = [['1', 'νίκη', 'νίκες'], ['½', 'ισοπαλία', 'ισοπαλίες'], ['0', 'ήττα', 'ήττες']].map(([s, ...w]) => [rows.filter(g => sign(g) === s).length, ...w]).filter(([n]) => n);
  list.shown = rows.slice(0, list.want); $('seek').hidden = !list.games.length;
  $('news').replaceChildren(...(q && rows.length ? [h('p', null, h('b', null, many(rows.length, 'παρτίδα', 'παρτίδες')), !feed.done && since && ` από ${since}`, count.length > 0 && `: ${count.map(c => many(...c)).join(', ')}`)] : []));
  $('games').replaceChildren(h('div', { className: 'cards' }, list.shown.map(card)), h('p', { className: 'more' },
    state === 'busy' ? [h('span', { className: 'wait' }, q ? `Ψάχνω και στις παλιότερες${since ? `, ως ${since}` : ''}… ` : 'Φέρνω τις παρτίδες…'), q && link('Σταμάτα', () => { clearTimeout(typing); hunt++; showList(); })]
      : state === 'failed' ? [h('span', { className: 'bad' }, text, ' '), link('Δοκίμασε ξανά', fill)]
      : rows.length > list.want || (!feed.done && rows.length === list.want) ? link('Περισσότερες παρτίδες', more)
      : !feed.done ? link('Ψάξε και στις παλιότερες', fill)
      : [!rows.length && (q ? `Δεν βρέθηκε παρτίδα με «${$('rival').value.trim()}». ` : 'Δεν βρέθηκαν παρτίδες.'), q && list.search && !list.against[q].games.length && 'Για παλιότερες παρτίδες γράψε ολόκληρο το όνομα.']));
  readOn();
}
let typing;
$('rival').oninput = () => { // what is here already at once, older games when the typing stops
  if (!list) return;
  hunt++; list.want = 25; clearTimeout(typing);
  const go = found().length < list.want && !source(sought()).feed.done;
  showList(go && 'busy');
  if (go) typing = setTimeout(fill, 600);
};

// ---------- a short account of every listed game ----------
const [QUICK, DOUBT] = weak ? [12e3, 6] : [25e3, 4]; // positions per move for the first look; a move that seems to cost this many points gets FIRST, like in an open game
const NOTES = 1; // raise it when the accounts change, so that the kept ones are made again
const kept = store('notes'), notes = new Map(kept?.v === NOTES ? kept.of : []), noteId = g => g.id && `${g.id} ${g.me}`, noteOf = g => g.note ?? notes.get(noteId(g)); // the same game reads differently from the other side
function keepNote(g, note) {
  g.note = note; g.state = null;
  if (g.id) { notes.delete(noteId(g)); notes.set(noteId(g), note); store('notes', { v: NOTES, of: [...notes].slice(-1000) }); }
  if (g.el) card(g);
}
const RESULT = { '1-0': 'w', '0-1': 'b', '½-½': null, '1/2-1/2': null };
const sign = g => (!g.me || !(g.result in RESULT) ? '' : RESULT[g.result] == null ? '½' : RESULT[g.result] === g.me ? '1' : '0');

async function digest(g, rank, signal) { // go through a listed game without opening it: quickly, then longer where something seems wrong
  await book.load().catch(() => {});
  let p; try { p = readPgn(g.pgn); } catch (err) { g.broken = err.message; throw err; }
  const c = new Chess(p.start), on = [make(null, null, p.start)];
  for (const s of p.moves) on.push(make(on.at(-1), c.move(s)));
  if (tiny(on)) return account(on, g);
  const think = (n, nodes) => ended(n.fen) == null && !(known(n.fen)?.q >= nodes * .9) && ask(rank, signal, async e => keep(n.fen, await e.go(n.fen, { nodes, signal })));
  await Promise.all(on.map(n => think(n, QUICK)));
  await Promise.all(on.filter((n, i) => !on[i + 1] || judge(n)?.drop >= DOUBT || judge(on[i + 1])?.drop >= DOUBT).map(n => think(n, FIRST)));
  if (events(on, g).story?.[0] === 'offBoard') await think(on.at(-1), SECOND); // "you resigned, but it was not lost" has to be certain
  await Promise.all(events(on, g).worst.map(n => ask(rank, signal, e => reason(e, n, signal))));
  return account(on, g);
}
const tiny = on => on.length < 3 || (on.length < 11 && ended(on.at(-1).fen) == null); // one side never moved, or given up within five moves: nothing to tell
function events(on, g) { // where the game was decided, and the worst mistakes of the player
  const win = on.map(n => score(n.fen).win), first = on[1].move.color, won = RESULT[g.result];
  const story = g.me && won !== undefined ? course(win, g.me, won, g.how, first) : null, key = on[story?.[1].i];
  const bad = on.filter(n => n.move && (!g.me || n.move.color === g.me) && judge(n)?.grade > 1).sort((a, b) => (b === key) - (a === key) || worse(a, b));
  return { win, first, story, key, bad: bad.length, worst: bad.slice(0, 3).sort((a, b) => a.id - b.id) };
}
function account(on, g) { // what the list says about a game
  const facts = { moves: Math.ceil((on.length - 1) / 2), name: on.map(n => bk?.at(n.fen)).findLast(Boolean)?.name, slips: [] };
  if (tiny(on)) return facts;
  const { win, first, story, key, bad, worst } = events(on, g);
  return {
    ...facts, win: win.map(Math.round), exact: accuracy(win, first), bad,
    tale: story && [story[0], { ...story[1], ...(key && { at: no(key), by: { color: key.move.color, san: key.move.san }, nag: NAG[judge(key).grade] }) }],
    slips: worst.map(n => ({ at: on.indexOf(n), no: no(n), color: n.move.color, san: n.move.san, grade: judge(n).grade, why: n.why ? brief(n.why) : '' })),
  };
}

function card(g) { // a game in the list
  const n = noteOf(g), me = g.me, mine = me && Object.assign(img(me, 'K'), { alt: SIDE[me], title: `Έπαιξες με τα ${me === 'w' ? 'Λευκά' : 'Μαύρα'}` }), elo = me === 'w' ? g.be : g.we, focus = g.el?.contains(document.activeElement), when = [g.speed, g.date && new Date(g.date).toLocaleDateString('el', { day: 'numeric', month: 'short', year: '2-digit' })].filter(Boolean).join(', ');
  g.el ??= h('div', { className: 'card', onclick: e => enter(g, +(e.target.closest('[data-at]')?.dataset.at ?? 0)) });
  g.el.replaceChildren(...[
    h('button', { className: `head s${sign(g)}` }, me && h('b', null, mine, sign(g)), h('span', null, rival(g), ' ', h('small', null, me ? /^\d+$/.test(elo) && elo : g.result)), h('small', null, when)),
    h('small', { className: 'facts' }, [n?.name, n && many(n.moves, 'κίνηση', 'κινήσεις'), ENDING[g.how]].filter(Boolean).join(' · ')),
    n?.win && curve(h('div', { className: 'graph' }), n.win, n.slips.map(s => s.at)),
    n?.win && h('p', null, n.tale && [rich(tale(n.tale)), h('br')], 'Ακρίβεια ', me ? [h('b', null, `${n.exact[me]}%`), `, αντίπαλος ${n.exact[opp(me)]}%`] : `Λευκού ${n.exact.w}%, Μαύρου ${n.exact.b}%`, `, ${n.bad ? many(n.bad, 'λάθος', 'λάθη') : 'κανένα μεγάλο λάθος'}.`),
    n?.slips.map(s => h('button', { className: 'slip', 'data-at': s.at }, `${s.no} `, san(s.color, s.san), h('b', { className: `g${s.grade}` }, NAG[s.grade]), ' ', rich(s.why))),
    !n && g.state === 'busy' && h('p', { className: 'wait' }, 'Τη διαβάζει η μηχανή…'),
    !n && g.state === 'failed' && h('p', { className: 'bad' }, g.broken ?? ['Η σύνοψη δεν βγήκε. ', link('Δοκίμασε ξανά', e => { e.stopPropagation(); g.state = null; card(g); readOn(); })]),
  ].flat().filter(Boolean));
  if (focus) g.el.firstChild.focus({ preventScroll: true });
  return g.el;
}
function enter(g, at) { // open a listed game, at one of its moves
  let p;
  try { p = readPgn(g.pgn); } catch (err) { g.broken = err.message; g.state = 'failed'; card(g); return; }
  open({ ...p, tags: p.headers, me: g.me, from: g, path: Array(at).fill(0) }); turn('game'); scrollTo(0, 0);
}

let reading = 0, order = 0;
const inSight = g => { const r = g.el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
function readOn() { // two games at a time, the ones in sight first; a small device reads only those
  while (list && reading < 2) {
    const left = list.shown.filter(g => !noteOf(g) && !g.state), g = left.find(inSight) ?? (weak ? null : left[0]), { signal } = list.stop;
    if (!g) return;
    reading++; g.state = 'busy'; card(g);
    digest(g, 3 + order++ / 1e5, signal).then(n => keepNote(g, n), err => { if (signal.aborted) return; if (!g.broken) console.error(err); g.state = 'failed'; card(g); }).finally(() => { reading--; readOn(); });
  }
}
for (const e of [$('page-load'), document]) e.addEventListener('scroll', readOn, { passive: true });

$('user').onsubmit = async e => {
  e.preventDefault();
  const name = typed(), site = $('user').site.value;
  if (!name) return;
  clearList(); tell('Φέρνω τις παρτίδες…', 'wait');
  const me = hunt;
  try {
    const feed = await (site === 'lichess' ? lichess : chesscom)(name), games = await feed.next();
    if (me !== hunt) return; // something else was asked for in the meantime
    store('user', { name, site });
    listGames(name, games, feed, site === 'lichess' && (vs => lichess(name, vs)));
  } catch (err) { if (me === hunt) tell(err.message); }
};
const own = on => { $('own').hidden = !on; document.querySelector('[data-do=paste]').ariaExpanded = String(on); if (on) $('text').focus(); }; // the box for PGN or FEN
function read(text) {
  try {
    const fen = readFen(text);
    if (fen) { open({ start: fen }); own(false); return turn('game'); }
    const all = splitPgn(text);
    if (!all.length) throw new Error('Δεν υπάρχει κείμενο.');
    if (all.length > 1) { clearList(); own(false); return listGames(typed(), all.map(pgn => { const t = k => pgn.match(new RegExp(`\\[${k} "([^"]*)"`))?.[1] ?? '?'; return { pgn, white: t('White'), black: t('Black'), we: t('WhiteElo'), be: t('BlackElo'), result: t('Result'), date: Date.parse(t('Date').replaceAll('.', '-')) || null }; }), { done: true }); }
    const p = readPgn(all[0]);
    open({ ...p, tags: p.headers, me: whose({ white: p.headers.White ?? '', black: p.headers.Black ?? '' }, typed()).me });
    own(false); turn('game');
  } catch (err) { tell(err.message); $('news').scrollIntoView({ block: 'nearest' }); }
}
$('paste').onsubmit = e => { e.preventDefault(); read($('text').value); };
$('file').onchange = async e => { const f = e.target.files[0]; if (f) read(await f.text()); e.target.value = ''; };

// ---------- how it looks and sounds ----------
const THEMES = { // the first of each is what a new visitor gets
  pieces: ['Κομμάτια', { wood: 'Ξύλινα', ink: 'Κλασικά', marble: 'Μαρμάρινα', ebony: 'Έβενος' }],
  board: ['Σκακιέρα', { wood: 'Ξύλινη', mat: 'Τουρνουά', marble: 'Μαρμάρινη', walnut: 'Καρυδιά' }],
  back: ['Φόντο', { green: 'Πράσινη τσόχα', blue: 'Μπλε τσόχα', linen: 'Λινό', table: 'Τραπέζι' }],
  sound: ['Ήχος', { deep: 'Βαθύς χτύπος', sharp: 'Κοφτός χτύπος', off: 'Χωρίς ήχο' }],
};
const wish = store('theme'), theme = Object.fromEntries(Object.entries(THEMES).map(([k, [, kinds]]) => [k, kinds[wish?.[k]] ? wish[k] : Object.keys(kinds)[0]]));
function dress() {
  const page = document.documentElement;
  Object.assign(page.dataset, theme); // style.css does the rest for the board and the background
  for (const c of 'wb') for (const p of 'pnbrqk') page.style.setProperty(`--${c}${p}`, `url(img/${theme.pieces}/${c}${p}.webp)`);
  document.querySelectorAll('img:not(.swatch img)').forEach(i => { i.src = i.getAttribute('src').replace(/\w+(?=\/\w+\.webp)/, theme.pieces); });
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(page).getPropertyValue('--cloth').trim();
  if (theme.sound !== 'off') ready(theme.sound);
}
function lookView() {
  const wave = { deep: 'M15.500 9.200a4 4 0 010 5.600', sharp: 'M15.500 9.200a4 4 0 010 5.600M18 6.500a7.800 7.800 0 010 11', off: 'M16 9.500l5 5m0-5l-5 5' };
  const show = { pieces: v => [img('b', 'n', v), img('w', 'n', v)], sound: v => { const t = h('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path class="thin" d="${wave[v]}"/></svg>`; return t.content.firstChild; } };
  $('page-look').replaceChildren(h('h2', null, 'Εμφάνιση και ήχος'), ...Object.entries(THEMES).map(([k, [title, kinds]]) => h('fieldset', null, h('legend', null, title), Object.entries(kinds).map(([v, name]) => h('label', null,
    h('input', { type: 'radio', name: k, value: v, checked: theme[k] === v }), h('span', { className: `swatch of-${k}`, style: k === 'board' || k === 'back' ? `background-image:url(img/${k}-${v}.webp)` : '' }, show[k]?.(v)), name)))));
}
$('page-look').onclick = ({ target: i }) => { // a click on the name or the picture arrives here as a click on its button
  if (i.type !== 'radio') return;
  theme[i.name] = i.value; store('theme', theme); dress();
  if (i.name === 'sound' && i.value !== 'off') { tap(i.value, false); setTimeout(() => tap(i.value, true), 550); }
  if (!i.matches(':focus-visible')) i.blur(); // after a mouse click the arrow keys belong to the game again
};

// ---------- buttons and keys ----------
let tab = 'game', flipped = false;
for (const e of ['mousedown', 'touchend', 'keydown']) addEventListener(e, () => theme.sound !== 'off' && wake(), true); // a tap on the board plays its move before the finger lifts, so the tap before it has to wake the sound
function turn(t) { // to another part of the sheet
  if (tab === 'load' && list) list.at = scrollY; // on a phone the list is one long page: come back to the same place
  tab = t;
  document.querySelectorAll('[data-tab], [data-do=look]').forEach(b => { b.ariaPressed = String((b.dataset.tab ?? 'look') === t); });
  for (const p of ['game', 'book', 'load', 'look']) $(`page-${p}`).hidden = p !== t;
  if (t === 'book' && !$('found').childElementCount) findView();
  if (t === 'look' && !$('page-look').childElementCount) lookView();
  if (t === 'load') {
    $('back').replaceChildren(wayBack() || '');
    if (!hunt && store('user')) $('user').requestSubmit(); // the games of a known player come by themselves
    if (list?.at) scrollTo(0, list.at);
    readOn();
  }
  draw();
}
const DO = {
  first: () => go(game.root), back: () => step(-1), next: () => step(1), last: () => { let n = node; while (n.kids[0]) n = n.kids[0]; go(n); },
  flip: () => { flipped = !flipped; board.flip(flipped); draw(); }, slip: () => (line ? go(node) : nextSlip() && go(nextSlip())),
  empty: () => { open({}); turn('game'); },
  paste: () => own($('own').hidden),
  look: () => turn(tab === 'look' ? 'game' : 'look'),
};
$('tabs').onclick = e => e.target.dataset.tab && turn(e.target.dataset.tab);
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](); });
document.addEventListener('keydown', e => {
  if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey || (tab === 'load' && /Up|Down/.test(e.key))) return; // up and down scroll the list of games
  const k = { ArrowLeft: 'back', ArrowRight: 'next', ArrowUp: 'first', ArrowDown: 'last', f: 'flip', φ: 'flip', n: 'slip', ν: 'slip' }[e.key.length > 1 ? e.key : e.key.toLowerCase()];
  if (e.key === 'Escape' && line) go(node); else if (k) { e.preventDefault(); DO[k](); }
});

const OPERA = `[White "Paul Morphy"]
[Black "Δούκας Καρλ & κόμης Ιζουάρ"]
[Date "1858"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

dress();
const made = makeBoard($('board'), moved), board = { ...made, flip: to => { flipped = to; made.flip(to); } };
const saved = store('game');
saved?.evals?.forEach(([fen, q, lines, full]) => evals.set(keyOf(fen), { q, lines, full }));
try { open(saved ?? {}); } catch (err) { console.error(err); open({}); }
