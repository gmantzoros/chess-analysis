// Where games come from: chess.com and Lichess by user name (public addresses, no login), or pasted PGN / FEN text.
import { Chess, validateFen } from './vendor/chess/chess.js';

async function get(url, opt) {
  let r;
  try { r = await fetch(url, opt); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('Δεν υπάρχει σύνδεση με τον ιστότοπο.'); }
  if (r.status === 404) throw new Error('Δεν βρέθηκε χρήστης με αυτό το όνομα.');
  if (r.status === 429) throw new Error('Πολλά αιτήματα μαζί. Δοκίμασε ξανά σε ένα λεπτό.');
  if (!r.ok) throw new Error(`Ο ιστότοπος απάντησε με σφάλμα ${r.status}.`);
  return r;
}

// Both return { games: [{ white, black, we, be, result, date, speed, pgn }], more } newest first; more() gives the next page, or is null
export async function chesscom(user) {
  const { archives } = await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`)).json();
  let left = [];
  const page = async () => {
    while (left.length < 25 && archives.length) {
      const { games } = await (await get(archives.at(-1))).json();
      archives.pop(); // only now: after a failed request the same month is asked for again
      left.push(...games.filter(g => g.rules === 'chess' && g.pgn).reverse());
    }
    const games = left.splice(0, 25).map(g => ({
      white: g.white.username, black: g.black.username, we: g.white.rating, be: g.black.rating, speed: g.time_class, date: g.end_time * 1000, pgn: g.pgn,
      result: g.white.result === 'win' ? '1-0' : g.black.result === 'win' ? '0-1' : '½-½',
    }));
    return { games, more: left.length || archives.length ? page : null };
  };
  return page();
}

export async function lichess(user, until) {
  const q = new URLSearchParams({ max: 25, pgnInJson: true, clocks: false, evals: false, perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence', ...(until && { until }) });
  const text = await (await get(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?${q}`, { headers: { Accept: 'application/x-ndjson' } })).text();
  const rows = text.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)), name = p => p.user?.name ?? (p.aiLevel ? `Stockfish ${p.aiLevel}` : 'Ανώνυμος');
  return {
    games: rows.filter(g => g.pgn).map(g => ({
      white: name(g.players.white), black: name(g.players.black), we: g.players.white.rating, be: g.players.black.rating, speed: g.speed, date: g.createdAt, pgn: g.pgn,
      result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '½-½',
    })),
    more: rows.length === 25 ? () => lichess(user, rows.at(-1).createdAt - 1) : null,
  };
}

// ---------- text ----------
const bare = t => { // moves only: no comments, side lines or symbols
  let depth = 0;
  return t.replace(/\{[^}]*\}|;[^\n]*/g, ' ').replace(/[()]|[^()]+/g, x => (x === '(' ? (depth++, '') : x === ')' ? (depth = Math.max(0, depth - 1), '') : depth ? '' : x)).replace(/\$\d+/g, ' ');
};

export function readPgn(text) { // -> { headers, start: fen, moves: ['e4', ...] }
  const tags = Object.fromEntries([...text.matchAll(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]/gm)].map(m => [m[1], m[2]]));
  if (tags.Variant && !/standard|chess$|from position/i.test(tags.Variant)) throw new Error('Αυτή η παρτίδα είναι παραλλαγή (π.χ. Chess960). Διαβάζονται μόνο κανονικές παρτίδες.');
  const from = tags.FEN && readFen(tags.FEN);
  if (from === null) throw new Error('Η αρχική θέση (FEN) της παρτίδας δεν διαβάζεται.');
  const c = new Chess(from || undefined), start = c.fen(), body = bare(text.replace(/^\s*\[.*\]\s*$/gm, ''));
  const moves = [];
  for (const t of body.replace(/\d+\s*\.(\.\.)?|\d+…/g, ' ').split(/\s+/)) {
    const s = t.replace(/[!?]+$/, '');
    if (!s || /^(1-0|0-1|1\/2-1\/2|½-½|\*|\.+|e\.p\.)$/.test(s)) continue;
    try { moves.push(c.move(s.replace(/0/g, m => (/^0-0/.test(s) ? 'O' : m))).san); } catch { throw new Error(`Δεν διαβάζεται η κίνηση ${moves.length >> 1 ? `${(moves.length >> 1) + 1}. ` : ''}«${s.slice(0, 12)}». Έλεγξε το PGN.`); }
  }
  if (!moves.length && !tags.FEN) throw new Error('Δεν βρέθηκαν κινήσεις στο κείμενο.');
  return { headers: tags, start, moves };
}

export const splitPgn = text => text.replace(/\r/g, '').split(/\n(?=\[Event\s)/).map(s => s.trim()).filter(Boolean);

export function readFen(text) { // -> a legal position, or null when the text is not a FEN at all
  let f = text.trim().split(/\s+/);
  if (f.length > 6 || !/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}$/.test(f[0])) return null;
  f = [f[0], f[1] ?? 'w', f[2] ?? '-', f[3] ?? '-', f[4] ?? '0', f[5] ?? '1'].join(' ');
  if (!validateFen(f).ok) throw new Error('Αυτή η θέση (FEN) δεν είναι σωστή.');
  const c = new Chess(f), k = c.board().flat().find(p => p?.type === 'k' && p.color !== c.turn());
  if (c.isAttacked(k.square, c.turn())) throw new Error('Σε αυτή τη θέση είναι σαχ ο παίκτης που δεν παίζει. Έλεγξε ποιος έχει σειρά.');
  return c.fen();
}
