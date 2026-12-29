# Chess Analysis

Ανάλυση σκακιού που εξηγεί στα ελληνικά, με λίγα λόγια και βέλη στη σκακιέρα, γιατί μια κίνηση είναι καλή ή κακή.

**https://gmantzoros.github.io/chess-analysis/**

- Παίξε από την αρχή, βάλε PGN ή FEN, ή φέρε τις παρτίδες σου από chess.com και Lichess.
- Κάθε παρτίδα στη λίστα έχει μια μικρή σύνοψη: πού κρίθηκε, ακρίβεια, και τα κύρια λάθη σου. Πάτα ένα λάθος και η παρτίδα ανοίγει εκεί. Υπάρχει και αναζήτηση αντιπάλου, και στις παλιότερες παρτίδες.
- Μέσα στην παρτίδα: οι κρίσιμες στιγμές, ο λόγος, και οι συνέχειες που παίζονται πάνω στη σκακιέρα.
- 3.865 ανοίγματα με ονόματα, στατιστικά από παρτίδες μετρ και τη βασική ιδέα για τα κυριότερα.
- Τέσσερις όψεις για τα κομμάτια, τη σκακιέρα και το φόντο, και ήχος στις κινήσεις (κουμπί με το γρανάζι).

Η ανάλυση γίνεται στη συσκευή σου, χωρίς server και χωρίς λογαριασμό. Από το δίκτυο έρχονται μόνο οι παρτίδες που ζητάς (chess.com, Lichess) και τα στατιστικά ανοιγμάτων (Lichess).

## How it works

Plain JavaScript modules, no build step. The engine decides, the words only describe.

| File | Job |
|---|---|
| `engine.js` | Stockfish 19 Lite (WebAssembly) in Web Workers. Every evaluation and every best move comes from here. |
| `explain.js` | Follows the engine's lines and checks the board for the reason: what is lost, which tactic, what the move left unguarded. Returns facts, never sentences. |
| `recap.js` | How a whole game went, from the winning chances after every move: the accuracy of each side, and the move that decided it. Facts too. |
| `words.js` | Facts to short Greek sentences. **To change the wording, edit only this file.** |
| `board.js` | The board ([chessground](https://github.com/lichess-org/chessground)) and the arrows, drawn from the same facts. |
| `sound.js`, `snd/` | The knock of a move and of a capture. |
| `openings.js`, `openings.json` | Opening names, Greek names, ideas, and the masters statistics from Lichess. |
| `sources.js` | Games from chess.com and Lichess, PGN and FEN. |
| `app.js` | The page. The looks to choose from are listed in `THEMES`. |
| `tools/art.py` | Draws every picture in `img/`: `python tools/art.py`, or only some of them: `python tools/art.py marble board-mat`. |

A move is an inaccuracy, a mistake or a blunder when it costs 5, 10 or 15 points of winning chances (the cut-offs of Lichess).

The games in the list are read quickly: 25,000 positions per move, then 200,000 wherever a move seems to cost 4 points or more. On ten games this found all 57 blunders and 84 of the 85 mistakes of the full analysis. Phones and small laptops use 12,000 and 6 points (57 and 79). Opening a game analyses it in full and corrects its synopsis.

The accuracy is the average of `100 · e^(−lost / 10)` over a side's moves, `lost` being the points of winning chances. It is not chess.com's formula; on 188 sides of reviewed games it was typically 4 points away from their number.

Run it locally: `python -m http.server 8765`, then open http://localhost:8765.

Check the explanations: `node test/run.mjs` explains 100 real mistakes whose right answer is known. `node test/run.mjs games 60 62` prints every mistake of ordinary games, to read. `node test/recap.mjs` checks the synopsis on made-up games.

Known limits: side lines inside an imported PGN are skipped, and for small positional slips the reason is often general.

## Licenses

GPL-3.0, because Stockfish and chessground are. Also inside: [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0), [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause), the cburnett pieces (GPL-2.0+, redrawn in wood, black and white, and marble; the ebony set has its own shapes, drawn by `tools/art.py`), opening names from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0), test positions from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0), and knocks cut from three recordings on Freesound, all CC0: [chess pieces on a board](https://freesound.org/people/JJTaynos/sounds/733927/) by JJTaynos, [chess pieces dropped on a board](https://freesound.org/people/IENBA/sounds/755250/) by IENBA, [a piece placed on a wooden board](https://freesound.org/people/el_boss/sounds/546119/) by el_boss.
