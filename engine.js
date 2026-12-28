// Stockfish 19 Lite in a Web Worker. Single-threaded, so it needs no special server headers and runs on GitHub Pages.
const SRC = new URL('./vendor/stockfish/stockfish-19-lite-single.js', import.meta.url);

export async function makeEngine() {
  let worker, onLine = () => {}, onFail = () => {}, queue = Promise.resolve();
  const run = (cmds, done, each = () => {}) => new Promise((ok, no) => {
    let t;
    const wait = () => { clearTimeout(t); t = setTimeout(() => no(new Error('engine: no answer')), 60000); }; // a minute of silence
    onFail = err => { clearTimeout(t); no(err); };
    onLine = l => { wait(); each(l); if (l.startsWith(done)) { clearTimeout(t); ok(); } };
    wait();
    cmds.forEach(c => worker.postMessage(c));
  });
  const boot = () => {
    worker?.terminate();
    worker = new Worker(SRC);
    worker.onmessage = e => onLine(String(e.data));
    worker.onerror = e => onFail(new Error(`engine: ${e.message || 'could not start'}`));
    return run(['uci'], 'uciok');
  };
  // one job at a time; a job whose signal is aborted is skipped, or stopped if it is already running; after a crash the engine starts again
  const job = (fn, signal) => (queue = queue.catch(() => {}).then(async () => {
    signal?.throwIfAborted();
    try { return await fn(); } catch (err) { if (!signal?.aborted) await boot(); throw err; }
  }));
  await boot();

  // -> [{ cp, mate, pv: ['e2e4', ...], depth, nodes }], best first, scores from the side to move
  const go = (fen, { nodes = 200000, lines = 1, onInfo, signal } = {}) => job(async () => {
    const out = [], halt = () => worker.postMessage('stop');
    signal?.addEventListener('abort', halt);
    try {
      await run([`setoption name MultiPV value ${lines}`, `position fen ${fen}`, `go nodes ${nodes}`], 'bestmove', l => {
        const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*?nodes (\d+).*? pv (.+)$/);
        if (!m) return;
        out[m[2] - 1] = { depth: +m[1], cp: m[3] === 'cp' ? +m[4] : null, mate: m[3] === 'mate' ? +m[4] : null, pv: m[6].trim().split(' '), nodes: +m[5] };
        if (!signal?.aborted) onInfo?.(out.filter(Boolean));
      });
    } finally { signal?.removeEventListener('abort', halt); }
    signal?.throwIfAborted();
    return out.filter(Boolean).map(l => ({ ...l, nodes })); // finished: the last report comes some way before the end, but the whole search counts
  }, signal);

  // the engine's judgement of a position without searching, in pawns for White; null when the side to move is in check.
  // The position has to be legal: the engine crashes when the side that just moved is in check.
  const value = (fen, { signal } = {}) => job(async () => {
    let v = null;
    await run([`position fen ${fen}`, 'eval'], 'Final evaluation', l => { const m = l.match(/^NNUE evaluation\s+([+-][\d.]+) \(white/); if (m) v = +m[1]; });
    return v;
  }, signal);

  const fresh = () => job(() => run(['ucinewgame', 'isready'], 'readyok')); // forget earlier positions
  return { go, value, fresh, stop: () => worker.terminate() };
}
