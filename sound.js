// The knock of a wooden piece on a wooden board. Computed, not recorded: the tones a board of this size rings at,
// each as loud as the contact wakes it up, and each dying away as fast as it does in wood.
const TONES = [170, 330, 520, 790, 1070, 1460, 1890, 2430, 3120, 3980, 5100, 6400]; // Hz
const DRY = .032; // how much of a tone the wood swallows: higher is duller and shorter
export const HITS = [ // [when (s), how long the two touch (s): shorter = harder and brighter, how loud]
  [[0, .0005, 1], [.031, .0004, .1]], // a move: the piece is put down and settles
  [[0, .0002, 1.15], [.04, .0005, .6]], // a capture: wood on wood, then the piece lands
];
export function knock(rate, hits) {
  const out = new Float32Array(rate * .2);
  for (const [at, touch, loud] of hits) for (const f of TONES) {
    const x = 2 * f * touch, push = Math.abs(Math.cos(Math.PI * x / 2) / (1 - x * x)) * Math.min(1, f / 700); // spectrum of a short push; a board hardly radiates its lowest tones
    for (let n = Math.ceil(at * rate); n < out.length; n++) { const t = n / rate - at; out[n] += loud * push * Math.exp(-(Math.PI * f * DRY + 25) * t) * Math.sin(2 * Math.PI * f * t); }
  }
  return out.map(v => v * .17); // the capture peaks at .88, so nothing is clipped
}

let ctx, knocks, last = 0;
export function wake() { // browsers keep a page silent until a key, a click or a lifted finger
  ctx ??= new AudioContext();
  knocks ??= HITS.map(hits => { const x = knock(ctx.sampleRate, hits), b = ctx.createBuffer(1, x.length, ctx.sampleRate); b.copyToChannel(x, 0); return b; });
  return ctx.resume();
}
export async function tap(capture) {
  const now = performance.now();
  if (now - last < 90) return; // a held arrow key would rattle
  last = now;
  await wake();
  if (performance.now() - now > 500) return; // it was not allowed to sound until now, too late for this move
  const s = new AudioBufferSourceNode(ctx, { buffer: knocks[+capture], playbackRate: .97 + Math.random() * .06 }); // no two knocks are quite the same
  s.connect(ctx.destination); s.start();
}
