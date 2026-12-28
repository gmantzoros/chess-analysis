# Chess Analysis

Ανάλυση σκακιού που εξηγεί στα ελληνικά, με λίγα λόγια και βέλη στη σκακιέρα, γιατί μια κίνηση είναι καλή ή κακή.

**https://gmantzoros.github.io/chess-analysis/**

- Παίξε από την αρχή, βάλε PGN ή FEN, ή φέρε τις παρτίδες σου από chess.com και Lichess.
- Για κάθε παρτίδα: οι κρίσιμες στιγμές, ο λόγος, και οι συνέχειες που παίζονται πάνω στη σκακιέρα.
- 3.865 ανοίγματα με ονόματα, στατιστικά από παρτίδες μετρ και τη βασική ιδέα για τα κυριότερα.

Η ανάλυση γίνεται στη συσκευή σου, χωρίς server και χωρίς λογαριασμό. Από το δίκτυο έρχονται μόνο οι παρτίδες που ζητάς (chess.com, Lichess) και τα στατιστικά ανοιγμάτων (Lichess).

## How it works

Plain JavaScript modules, no build step. The engine decides, the words only describe.

| File | Job |
|---|---|
| `engine.js` | Stockfish 19 Lite (WebAssembly) in Web Workers. Every evaluation and every best move comes from here. |
| `explain.js` | Follows the engine's lines and checks the board for the reason: what is lost, which tactic, what the move left unguarded. Returns facts, never sentences. |
| `words.js` | Facts to short Greek sentences. **To change the wording, edit only this file.** |
| `board.js` | The board ([chessground](https://github.com/lichess-org/chessground)) and the arrows, drawn from the same facts. |
| `sound.js` | The knock of a move and of a capture, computed from the tones of a wooden board (no recordings). |
| `openings.js`, `openings.json` | Opening names, Greek names, ideas, and the masters statistics from Lichess. |
| `sources.js` | Games from chess.com and Lichess, PGN and FEN. |
| `app.js` | The page. |

A move is an inaccuracy, a mistake or a blunder when it costs 5, 10 or 15 points of winning chances (the cut-offs of Lichess).

Run it locally: `python -m http.server 8765`, then open http://localhost:8765.

Check the explanations: `node test/run.mjs` explains 100 real mistakes whose right answer is known. `node test/run.mjs games 60 62` prints every mistake of ordinary games, to read.

Known limits: side lines inside an imported PGN are skipped, and for small positional slips the reason is often general.

## Licenses

GPL-3.0, because Stockfish and chessground are. Also inside: [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0), [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause), the cburnett pieces (GPL-2.0+, recoloured as wood), opening names from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0), test positions from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
