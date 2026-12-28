// The board: chessground moves the pieces; an SVG on top shows the explanation; the coordinates stand on the wooden frame.
import { Chessground } from './vendor/chessground/chessground.min.js';

export function makeBoard(el, onMove) {
  el.innerHTML = '<div class="cg"></div><svg class="marks" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="files" aria-hidden="true"></div><div class="ranks" aria-hidden="true"></div>';
  const [host, svg, files, ranks] = el.children;
  const cg = Chessground(host, {
    coordinates: false, premovable: { enabled: false }, movable: { free: false, events: { after: onMove } },
    animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 180 },
  });
  let flipped = false, list = [];
  const xy = s => { const f = s.charCodeAt(0) - 97, r = s[1] - 1; return flipped ? [7.5 - f, r + .5] : [f + .5, 7.5 - r]; };

  function arrow(m, half, head, gap = .3, tip = .06) { // outline of an arrow, and the point where it starts
    const [[x, y], [X, Y]] = [xy(m.from), xy(m.to)], len = Math.hypot(X - x, Y - y), ux = (X - x) / len, uy = (Y - y) / len;
    const at = (t, s) => `${(x + ux * t - uy * s).toFixed(3)} ${(y + uy * t + ux * s).toFixed(3)}`, neck = len - tip - head;
    return { d: `M${at(gap, half)}L${at(neck, half)}L${at(neck, head * .6)}L${at(len - tip, 0)}L${at(neck, -head * .6)}L${at(neck, -half)}L${at(gap, -half)}Z`, x: x + ux * gap, y: y + uy * gap, mx: (x + X) / 2, my: (y + Y) / 2 };
  }
  const text = (x, y, t, size) => `<text x="${x.toFixed(3)}" y="${(y + size * .35).toFixed(3)}" font-size="${size}">${t}</text>`;
  const SHAPE = {
    move: m => `<path d="${arrow(m, m.tone === 'next' ? .055 : .085, m.tone === 'next' ? .3 : .38).d}"/>`,
    number: m => { const a = arrow(m, 0, 0); return `<circle cx="${a.x.toFixed(3)}" cy="${a.y.toFixed(3)}" r=".17"/>${text(a.x, a.y, m.n, .25)}`; },
    reply: m => `<path d="${arrow(m, .035, .24).d}"/>`,
    hit: m => `<path d="${arrow(m, .028, .22, .36).d}"/>`,
    ring: m => { const [x, y] = xy(m.at); return `<circle class="halo" cx="${x}" cy="${y}" r=".445"/><circle class="line" cx="${x}" cy="${y}" r=".445"/>`; },
    guard: m => { const [x, y] = xy(m.from), [X, Y] = xy(m.to), a = arrow(m, 0, 0); return `<path class="halo" d="M${x} ${y}L${X} ${Y}"/><path class="line" d="M${x} ${y}L${X} ${Y}"/><path class="cut" d="M${a.mx - .12} ${a.my - .12}l.24 .24m0 -.24l-.24 .24"/>`; },
    badge: m => { const [x, y] = xy(m.at); return `<circle cx="${x + .36}" cy="${y - .36}" r=".22"/>${text(x + .36, y - .36, m.text, .27)}`; },
  };
  const paint = () => { svg.innerHTML = [...list, ...list.filter(m => m.n).map(m => ({ ...m, k: 'number' }))].map((m, i) => `<g class="${m.k} ${m.tone ?? ''}" style="--i:${m.n || (m.k === 'hit' || m.k === 'ring' ? 2 : i ? 1 : 0)}">${SHAPE[m.k](m)}</g>`).join(''); };
  const label = () => { const f = [...'abcdefgh'], r = [...'87654321'], put = (box, a) => box.replaceChildren(...(flipped ? a.toReversed() : a).map(x => Object.assign(document.createElement('span'), { textContent: x }))); put(files, f); put(ranks, r); };
  label();

  return {
    set({ fen, turn, dests, last, check }) {
      cg.set({ fen, turnColor: turn, lastMove: last, check, movable: { color: dests ? turn : undefined, dests } });
    },
    marks(m) { list = m; paint(); }, // [{ k: 'move' | 'reply' | 'hit' | 'ring' | 'guard' | 'badge', from, to, at, n, tone: 'bad' | 'good' | 'next' }]
    flip(to) { if (to === flipped) return; flipped = to; cg.set({ orientation: flipped ? 'black' : 'white' }); label(); paint(); },
    clear() { cg.setAutoShapes([]); cg.setShapes([]); },
    where: xy,
  };
}
