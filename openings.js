// Openings: names by position (openings.json, from Lichess, CC0), Greek names, and the idea behind the main ones.
import { Chess } from './vendor/chess/chess.js';
const key = fen => fen.split(' ').slice(0, 4).join(' ');

// moves | the idea in a sentence or two (`wNf3` = a move, w/b = who plays it)
const IDEAS = `
e4 e5|Και οι δύο πιάνουν το κέντρο και ανοίγουν δρόμο για βασίλισσα και αξιωματικό.
e4 e5 Nf3 Nc6|Ο Λευκός χτυπά το e5, ο Μαύρος το φυλάει. Από εδώ ξεκινούν Ιταλική, Ισπανική και Σκωτσέζικη.
e4 e5 Nf3 Nc6 Bc4|Ο αξιωματικός σημαδεύει το f7. Σχέδιο: ροκέ, \`wc3\` και μετά \`wd4\`.
e4 e5 Nf3 Nc6 Bc4 Bc5|Ήρεμη ανάπτυξη. Ο Λευκός ετοιμάζει \`wc3\` και \`wd4\`, ο Μαύρος \`bNf6\` και \`bd6\`.
e4 e5 Nf3 Nc6 Bc4 Bc5 b4|Ο Λευκός δίνει πιόνι για χρόνο: \`wc3\`, \`wd4\` και γρήγορη επίθεση.
e4 e5 Nf3 Nc6 Bc4 Nf6|Ο Μαύρος χτυπά το e4. Αν \`wNg5\`, απειλείται το f7 και η σωστή απάντηση είναι \`bd5\`.
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7|Ο Λευκός δίνει ίππο για να βγάλει τον βασιλιά στο κέντρο.
e4 e5 Nf3 Nc6 Bb5|Ο αξιωματικός πιέζει τον ίππο που φυλάει το e5. Σχέδιο: ροκέ, \`wc3\`, \`wd4\` και αργή πίεση.
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7|Κλειστή Ισπανική: ο Λευκός χτίζει κέντρο με \`wc3\` και \`wd4\`, ο Μαύρος παίρνει χώρο με \`bb5\`.
e4 e5 Nf3 Nc6 Bb5 Nf6|Ο Μαύρος χτυπά το e4. Συχνά φεύγουν νωρίς οι βασίλισσες και η θέση του είναι πολύ γερή.
e4 e5 Nf3 Nc6 d4|Ο Λευκός ανοίγει αμέσως το κέντρο. Τα κομμάτια βγαίνουν γρήγορα και για τους δύο.
e4 e5 Nf3 Nc6 Nc3 Nf6|Όλοι οι ίπποι έξω. Ήρεμο και ασφαλές στήσιμο.
e4 e5 Nf3 Nf6|Ο Μαύρος δεν φυλάει το e5, χτυπά το e4. Προσοχή: μετά το \`wNxe5\` πρώτα \`bd6\` και μετά \`bNxe4\`.
e4 e5 Nf3 d6|Γερό αλλά στενό: το πιόνι στο d6 κλείνει τον αξιωματικό του f8.
e4 e5 f4|Ο Λευκός δίνει πιόνι για το κέντρο και τη στήλη f, αλλά ανοίγει και τον βασιλιά του.
e4 e5 Nc3|Φυλάει το e4 και κρατά διαθέσιμο το \`wf4\`.
e4 e5 Bc4|Στόχος το f7, με τον ίππο του g1 ακόμα ελεύθερο να διαλέξει.
e4 c5|Ο Μαύρος χτυπά το d4 από το πλάι. Παίρνει τη στήλη c και κεντρικό πιόνι παραπάνω, ο Λευκός πιο γρήγορη ανάπτυξη.
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Το \`ba6\` κρατά τα λευκά κομμάτια μακριά από το b5 και ετοιμάζει \`be5\` ή \`bb5\`.
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Ο αξιωματικός στο g7 ελέγχει τη μεγάλη διαγώνιο. Συχνά ροκέ σε αντίθετες πλευρές και αγώνας ταχύτητας.
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5|Ο Μαύρος διώχνει τον ίππο και παίρνει χώρο, αλλά αφήνει αδύναμο το d5.
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6|Ευέλικτο στήσιμο: ο Μαύρος κρύβει πού θα πάνε τα κομμάτια του.
e4 c5 c3|Ετοιμάζει \`wd4\` με δύο πιόνια στο κέντρο. Ο Μαύρος απαντά με \`bNf6\` ή \`bd5\`.
e4 c5 Nc3|Ο Λευκός αφήνει το \`wd4\` και παίζει με \`wg3\`, \`wBg2\` και επίθεση στον βασιλιά.
e4 c5 d4 cxd4 c3|Ο Λευκός δίνει πιόνι για γρήγορη ανάπτυξη και ανοιχτές στήλες.
e4 e6|Ο Μαύρος ετοιμάζει \`bd5\`. Γερή θέση, αλλά ο αξιωματικός του c8 μένει κλεισμένος.
e4 e6 d4 d5 e5|Ο Λευκός παίρνει χώρο. Ο Μαύρος χτυπά τη βάση με \`bc5\`, \`bNc6\` και \`bQb6\`.
e4 e6 d4 d5 exd5 exd5|Συμμετρική θέση. Ο αξιωματικός του c8 ελευθερώνεται και το παιχνίδι είναι ήρεμο.
e4 e6 d4 d5 Nc3 Bb4|Ο αξιωματικός καρφώνει τον ίππο που φυλάει το e4.
e4 e6 d4 d5 Nd2|Ο ίππος φυλάει το e4 χωρίς να μπορεί να καρφωθεί από το b4.
e4 c6|Ετοιμάζει \`bd5\` χωρίς να κλείνει τον αξιωματικό του c8. Πολύ γερό.
e4 c6 d4 d5 e5|Ο Λευκός παίρνει χώρο. Ο Μαύρος βγάζει τον αξιωματικό στο f5, μετά \`be6\` και \`bc5\`.
e4 c6 d4 d5 exd5 cxd5|Ο Λευκός έχει τη στήλη e, ο Μαύρος τη στήλη c. Καθαρά σχέδια και για τους δύο.
e4 d5|Χτυπά αμέσως το κέντρο. Η βασίλισσα βγαίνει νωρίς και ο Λευκός κερδίζει χρόνο με \`wNc3\`.
e4 d6 d4 Nf6|Ο Μαύρος αφήνει το κέντρο και το χτυπά αργότερα με \`be5\` ή \`bc5\`.
e4 g6|Ο αξιωματικός πάει στο g7 και πιέζει από μακριά το κέντρο του Λευκού.
e4 Nf6|Προκαλεί τα λευκά πιόνια να προχωρήσουν, για να τα χτυπήσει μετά.
d4 d5|Κλειστό κέντρο. Το βασικό χτύπημα του Λευκού είναι το \`wc4\`.
d4 d5 c4|Ο Λευκός προσφέρει το c4 για να τραβήξει το πιόνι d5 από το κέντρο.
d4 d5 c4 e6|Κρατά γερά το d5. Το πρόβλημα του Μαύρου είναι ο αξιωματικός του c8.
d4 d5 c4 dxc4|Ο Μαύρος παίρνει το πιόνι αλλά δεν το κρατά: ετοιμάζει \`bc5\` ή \`be5\`.
d4 d5 c4 c6|Φυλάει το d5 χωρίς να κλείνει τον αξιωματικό του c8.
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6|Πολύ γερό κέντρο. Ο Μαύρος ετοιμάζει \`bdxc4\` και \`bb5\`.
d4 d5 Bf4|Στήνεται σχεδόν πάντα το ίδιο: \`wBf4\`, \`we3\`, \`wc3\`, \`wBd3\`, \`wNbd2\`. Γερό και εύκολο.
d4 d5 Nf3 Nf6 Bf4|Στήνεται σχεδόν πάντα το ίδιο: \`wBf4\`, \`we3\`, \`wc3\`, \`wBd3\`, \`wNbd2\`. Γερό και εύκολο.
d4 Nf6 Bf4|Στήνεται σχεδόν πάντα το ίδιο: \`wBf4\`, \`we3\`, \`wc3\`, \`wBd3\`, \`wNbd2\`. Γερό και εύκολο.
d4 Nf6|Ο Μαύρος εμποδίζει το \`we4\` χωρίς να δεσμεύσει πιόνια στο κέντρο.
d4 Nf6 Bg5|Απειλεί \`wBxf6\` για να χαλάσει τα πιόνια του Μαύρου.
d4 Nf6 c4 g6 Nc3 Bg7|Ο Μαύρος αφήνει χώρο και μετά χτυπά με \`be5\` ή \`bc5\`. Συχνά ακολουθεί επίθεση με \`bf5\`.
d4 Nf6 c4 g6 Nc3 d5|Ο Λευκός φτιάχνει μεγάλο κέντρο και ο Μαύρος το πιέζει με \`bBg7\` και \`bc5\`.
d4 Nf6 c4 e6 Nc3 Bb4|Το κάρφωμα στο c3 ελέγχει το e4. Συχνά ο Μαύρος δίνει τον αξιωματικό για να διπλώσει πιόνια.
d4 Nf6 c4 e6 Nf3 b6|Ο αξιωματικός στο b7 ελέγχει το e4 από μακριά.
d4 Nf6 c4 e6 g3|Ο αξιωματικός στο g2 πιέζει τη μεγάλη διαγώνιο ως την πτέρυγα της βασίλισσας.
d4 Nf6 c4 c5 d5|Ο Λευκός έχει χώρο στο κέντρο, ο Μαύρος παίζει στην πτέρυγα της βασίλισσας.
d4 Nf6 c4 c5 d5 b5|Ο Μαύρος δίνει πιόνι για μόνιμη πίεση στις στήλες a και b.
d4 f5|Ο Μαύρος πιάνει το e4 και κοιτά τον βασιλιά, αλλά αδυνατίζει τον δικό του.
c4|Ελέγχει το d5 από το πλάι. Συχνά γυρίζει σε ανοίγματα με \`wd4\`.
c4 e5|Σαν Σικελική με τα χρώματα ανάποδα και μία κίνηση παραπάνω για τον Λευκό.
Nf3|Ευέλικτη αρχή: εμποδίζει το \`be5\` και κρύβει το σχέδιο.
Nf3 d5 c4|Ο Λευκός χτυπά το κέντρο από το πλάι, με κομμάτια και \`wc4\`.
Nf3 d5 g3|Στήσιμο με \`wBg2\`, ροκέ, \`wd3\`, \`wNbd2\` και μετά \`we4\`.`.trim().split('\n').map(l => l.split('|'));

const FAMILY = {
  'Sicilian Defense': 'Σικελική Άμυνα', 'Ruy Lopez': 'Ισπανική Παρτίδα', 'French Defense': 'Γαλλική Άμυνα', 'Italian Game': 'Ιταλική Παρτίδα', 'English Opening': 'Αγγλικό Άνοιγμα',
  "Queen's Gambit": 'Γκαμπί της Βασίλισσας', "King's Gambit": 'Γκαμπί του Βασιλιά', "King's Indian Defense": 'Ινδική του Βασιλιά', "Queen's Indian Defense": 'Ινδική της Βασίλισσας', 'Caro-Kann Defense': 'Άμυνα Κάρο-Καν',
  'Nimzo-Indian Defense': 'Νιμζοϊνδική Άμυνα', 'Bogo-Indian Defense': 'Μπογκοϊνδική Άμυνα', 'Old Indian Defense': 'Παλιά Ινδική Άμυνα', 'Indian Defense': 'Ινδική Άμυνα', "Queen's Pawn Game": 'Άνοιγμα με το Πιόνι της Βασίλισσας', "King's Pawn Game": 'Άνοιγμα με το Πιόνι του Βασιλιά',
  'Semi-Slav Defense': 'Ημισλαβική Άμυνα', 'Slav Defense': 'Σλαβική Άμυνα', 'Dutch Defense': 'Ολλανδική Άμυνα', 'Benoni Defense': 'Άμυνα Μπενόνι', 'Alekhine Defense': 'Άμυνα Αλιέχιν', 'Scotch Game': 'Σκωτσέζικη Παρτίδα',
  "Petrov's Defense": 'Άμυνα Πετρόφ (Ρωσική)', 'Four Knights Game': 'Παρτίδα των Τεσσάρων Ίππων', 'Three Knights Opening': 'Άνοιγμα των Τριών Ίππων', 'Scandinavian Defense': 'Σκανδιναβική Άμυνα', 'Philidor Defense': 'Άμυνα Φιλιντόρ', 'Réti Opening': 'Άνοιγμα Ρέτι',
  "Bishop's Opening": 'Άνοιγμα του Αξιωματικού', 'Vienna Game': 'Βιεννέζικη Παρτίδα', 'Vienna Gambit': 'Βιεννέζικο Γκαμπί', 'Modern Defense': 'Μοντέρνα Άμυνα', 'Catalan Opening': 'Καταλανικό Άνοιγμα', 'Pirc Defense': 'Άμυνα Πιρτς', 'Tarrasch Defense': 'Άμυνα Τάρας', 'Polish Opening': 'Πολωνικό Άνοιγμα', 'Hungarian Opening': 'Ουγγρικό Άνοιγμα',
  "King's Indian Attack": 'Ινδική Επίθεση του Βασιλιά', 'Center Game': 'Κεντρική Παρτίδα', 'London System': 'Σύστημα του Λονδίνου', 'Benko Gambit': 'Γκαμπί Μπένκο', 'Danish Gambit': 'Δανέζικο Γκαμπί', 'English Defense': 'Αγγλική Άμυνα', 'Latvian Gambit': 'Λετονικό Γκαμπί', 'Portuguese Opening': 'Πορτογαλικό Άνοιγμα',
  'Elephant Gambit': 'Γκαμπί του Ελέφαντα', 'Hippopotamus Defense': 'Άμυνα του Ιπποπόταμου', "King's Knight Opening": 'Άνοιγμα του Ίππου του Βασιλιά', "King's Pawn Opening": 'Άνοιγμα με το Πιόνι του Βασιλιά', 'Grünfeld Defense': 'Άμυνα Γκρούνφελντ', 'Nimzowitsch Defense': 'Άμυνα Νίμτσοβιτς', 'Trompowsky Attack': 'Επίθεση Τρομπόφσκι',
};
const PART = {
  'Main Line': 'Κύρια Γραμμή', 'Exchange Variation': 'Βαριάντα της Αλλαγής', 'Advance Variation': 'Βαριάντα της Προώθησης', 'Classical Variation': 'Κλασική Βαριάντα', 'Modern Variation': 'Μοντέρνα Βαριάντα', 'Normal Variation': 'Κανονική Βαριάντα', 'Symmetrical Variation': 'Συμμετρική Βαριάντα', 'Dragon Variation': 'Βαριάντα του Δράκου', 'Accelerated Dragon': 'Επιταχυνόμενος Δράκος', 'Two Knights Defense': 'Άμυνα των Δύο Ίππων', 'Two Knights Variation': 'Βαριάντα των Δύο Ίππων', 'Four Knights Variation': 'Βαριάντα των Τεσσάρων Ίππων', 'Three Knights Variation': 'Βαριάντα των Τριών Ίππων', 'Berlin Defense': 'Βερολινέζικη Άμυνα',
  'Poisoned Pawn Variation': 'Βαριάντα του Δηλητηριασμένου Πιονιού', 'English Attack': 'Αγγλική Επίθεση', 'Sicilian Invitation': 'Πρόσκληση σε Σικελική', Closed: 'Κλειστή', Open: 'Ανοιχτή', Accepted: 'δεκτό', Declined: 'μη δεκτό', 'Open Variation': 'Ανοιχτή Βαριάντα', 'Closed Variation': 'Κλειστή Βαριάντα', 'Fianchetto Variation': 'Βαριάντα Φιανκέτο', 'Orthodox Defense': 'Ορθόδοξη Άμυνα', 'Modern Defense': 'Μοντέρνα Άμυνα',
};
const KIND = { Defense: 'Άμυνα', Variation: 'Βαριάντα', Attack: 'Επίθεση', Opening: 'Άνοιγμα', Gambit: 'Γκαμπί', Countergambit: 'Αντιγκαμπί', System: 'Σύστημα', Game: 'Παρτίδα', Line: 'Γραμμή', Formation: 'Σχηματισμός', Counterattack: 'Αντεπίθεση', Trap: 'Παγίδα' };
const part = p => PART[p] ?? FAMILY[p] ?? (p.startsWith('with ') ? 'με ' + part(p.slice(5)) : null) ?? p.replace(/^(.+) (Accepted|Declined)$/, (_, a, b) => `${part(a)}, ${PART[b]}`).replace(/^([^,]+) (\w+)$/, (all, a, b) => (KIND[b] ? `${KIND[b]} ${a}` : all));
export const greek = name => name.split(': ').map(p => p.split(', ').map(part).join(', ')).join(': ');

export const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
let all;
export const load = () => (all ??= (async () => { // -> { at(fen), idea(fens), next(fen), search(text), main }
  const r = await fetch(new URL('./openings.json', import.meta.url));
  if (!r.ok) throw new Error('openings.json ' + r.status);
  const rows = (await r.json()).map(([eco, name, moves, k]) => ({ eco, name: greek(name), en: name, moves, k, find: plain(`${eco} ${name} ${greek(name)}`) }));
  const by = new Map(rows.map(o => [o.k, o]));
  const ideas = new Map(IDEAS.map(([moves, text]) => { const c = new Chess(); moves.split(' ').forEach(m => c.move(m)); return [key(c.fen()), { text, moves }]; }));
  return {
    at: fen => by.get(key(fen)),
    idea: fens => fens.map(f => ideas.get(key(f))).findLast(Boolean), // the deepest one the game passed through
    next: fen => new Chess(fen).moves({ verbose: true }).map(m => ({ san: m.san, lan: m.lan, name: by.get(key(m.after))?.name })).filter(m => m.name),
    search: q => { const w = plain(q).split(/\s+/).filter(Boolean); return w.length ? rows.filter(o => w.every(x => o.find.includes(x))).sort((a, b) => a.moves.length - b.moves.length).slice(0, 40) : []; },
    main: [...ideas].map(([k, i]) => ({ ...i, k, eco: by.get(k)?.eco, name: by.get(k)?.name, en: by.get(k)?.en })).filter(o => o.name),
  };
})());

// What masters played from a position (Lichess database of master games): { total, moves: [{ san, lan, n, w, d, l }] }
const seen = new Map();
export async function masters(fen, signal) {
  if (seen.has(fen)) return seen.get(fen);
  const r = await fetch(`https://explorer.lichess.ovh/masters?${new URLSearchParams({ fen, moves: 8, topGames: 0 })}`, { signal });
  if (!r.ok) throw new Error(`lichess ${r.status}`);
  const d = await r.json(), sum = m => m.white + m.draws + m.black, out = { total: sum(d), moves: d.moves.map(m => ({ san: m.san, lan: m.uci, n: sum(m), w: m.white, d: m.draws, l: m.black })) };
  seen.set(fen, out);
  return out;
}
