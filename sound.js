// The knock of a piece on the board: real recordings (snd/, see README), one pair of files per kind of knock.
let ctx, knocks = {}, last = 0;
const load = name => fetch(new URL(`snd/${name}.wav`, import.meta.url)).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b));
export const ready = kind => knocks[kind] ??= Promise.all([load(`${kind}-move`), load(`${kind}-capture`)]).catch(() => { delete knocks[kind]; return []; }); // no connection: silent now, asked again next time
export function wake() { // browsers keep a page silent until a key, a click or a lifted finger
  ctx ??= new AudioContext();
  return ctx.resume();
}
export async function tap(kind, capture) {
  const now = performance.now();
  if (now - last < 90) return; // a held arrow key would rattle
  last = now;
  const [pair] = await Promise.all([ready(kind), wake()]);
  if (!pair[+capture] || performance.now() - now > 500) return; // not loaded, or not allowed to sound until now: too late for this move
  const s = new AudioBufferSourceNode(ctx, { buffer: pair[+capture], playbackRate: .97 + Math.random() * .06 }); // no two knocks are quite the same
  s.connect(ctx.destination); s.start();
}
