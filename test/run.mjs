// Check the explainer against real mistakes.  node test/run.mjs                  100 positions with known answers (about a minute)
//                                             node test/run.mjs games 60 64      every mistake in games 60-63, in Greek, to read
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

globalThis.Worker = class { // Stockfish as a program instead of a browser worker, same messages
  constructor(url) {
    this.p = spawn(process.execPath, [fileURLToPath(url)], { stdio: ['pipe', 'pipe', 'ignore'] });
    let rest = '';
    this.p.stdout.on('data', d => { const l = (rest + d).split(/\r?\n/); rest = l.pop(); l.forEach(data => this.onmessage?.({ data })); });
    this.p.on('exit', code => code && this.onerror?.({ message: `stopped with code ${code}` }));
  }
  postMessage(s) { this.p.stdin.write(s + '\n'); }
  terminate() { this.p.kill(); }
};
const { makeEngine } = await import('../engine.js');
const { Chess, explainMove, explainPosition, winPct } = await import('../explain.js');
const { say, join, plain, state, GRADE } = await import('../words.js');

const puzzles = JSON.parse(readFileSync(new URL('./puzzles.json', import.meta.url)));
const pool = await Promise.all(Array.from({ length: +(process.env.ENGINES ?? 3) }, makeEngine));
export const each = async (items, fn) => { const out = []; let i = 0; await Promise.all(pool.map(async e => { while (i < items.length) { const k = i++; try { await e.fresh(); out[k] = await fn(items[k], e); } catch (err) { out[k] = { error: String(err.stack || err) }; } } })); return out; };

// the last move of each game is the mistake; Lichess supplies the right answer to it
export const runPuzzles = (a = 0, b = 100, explain = explainMove) => each(puzzles.slice(a, b), async (p, e) => {
  const s = p.pgn.split(' '), c = new Chess(); s.slice(0, -1).forEach(x => c.move(x));
  const fen = c.fen(), r = await explain(e, fen, s.at(-1)), after = c.move(s.at(-1)).after, l = (await e.go(after))[0], now = await explainPosition(e, after, l), v = l.mate ?? l.cp;
  return { id: p.id, state: plain(state(now).join('')), sideRight: !now.lead || now.lead === (v > 0 === (c.turn() === 'w') ? 'w' : 'b'), fen, themes: p.themes, agrees: [r.line, r.bestLine].some(l => l[0]?.lan === p.solution[0]) || r.reply === p.solution[0], ...r };
});
// ordinary games: every move that costs 5+ points of winning chances
export const runGames = async (a, b, explain = explainMove) => {
  const plies = [];
  puzzles.slice(a, b).forEach((p, g) => { const c = new Chess(); p.pgn.split(' ').forEach((s, i) => { plies.push({ g: a + g, i, fen: c.fen(), san: s }); c.move(s); }); });
  const ev = await each(plies, async (p, e) => (await e.go(p.fen, { nodes: 80000 }))[0]);
  const bad = plies.filter((p, k) => plies[k + 1]?.g === p.g && ev[k] && ev[k + 1] && winPct(ev[k]) - (100 - winPct(ev[k + 1])) >= 5);
  return each(bad, async (p, e) => ({ g: p.g, ply: p.i, fen: p.fen, ...(await explain(e, p.fen, p.san)) }));
};
export const done = () => pool.forEach(e => e.stop());

// everything the page would show for a move, as plain text
export const text = r => [r.cost && say(r.cost, r.color), ...(r.kind === 'good' ? [join(r.how, r.color)] : r.how.map(f => say(f, r.color))), r.because && say(r.because, r.color)].filter(Boolean).map(plain);
export const better = r => (r.kind === 'missed' || r.kind === 'good' ? '' : plain(join(r.better, r.color)));
const san = a => a.map(s => s.san).join(' ');
export const show = r => r.error ?? `${r.id ? '#' + r.id : `g${r.g}p${r.ply}`} ${r.kind}/${r.motif}/${r.cause} ${GRADE[r.grade]} ${Math.round(r.before)}>${Math.round(r.after)}  ${r.fen}\n  ${r.san}: ${r.kind === 'missed' ? `[${r.bestSan}] ` : ''}${text(r).join(' ')}\n  line ${san(r.line)} | best ${san(r.bestLine)} -> ${better(r)}`;

if (pathToFileURL(process.argv[1] ?? '').href === import.meta.url) {
  const [what = 'puzzles', a, b] = process.argv.slice(2), t = Date.now(), { knock, HITS } = await import('../sound.js');
  for (const h of HITS) { const x = knock(48000, h).map(Math.abs), top = Math.max(...x); assert(top > .2 && top < 1 && x.at(-1) < 1e-3, 'a knock is silent, clipped or cut off'); }
  const rows = what === 'games' ? await runGames(+a, +b) : await runPuzzles(+(a ?? 0), +(b ?? 100));
  done();
  if (what === 'games') console.log(rows.map(show).join('\n'));
  const errors = rows.filter(r => r.error), odd = rows.filter(r => !r.error && (!text(r).length || r.state === '' || /undefined|null|NaN|\[object/.test(text(r).join(' ') + better(r) + r.state) || r.sideRight === false));
  const wrong = what === 'games' ? [] : rows.filter(r => !r.error && !r.agrees);
  console.log(`${rows.length} explained, ${errors.length} errors, ${odd.length} with broken text${what === 'games' ? '' : `, ${wrong.length} that miss the known answer`}, ${Math.round((Date.now() - t) / 1000)} s`);
  [...errors, ...odd, ...wrong].slice(0, 5).forEach(r => console.log(show(r)));
  process.exitCode = errors.length || odd.length || wrong.length > 3 ? 1 : 0;
}
