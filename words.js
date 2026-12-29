// Facts from explain.js -> short Greek sentences. Nothing here decides anything about chess.
// Markup: *bold*, `wNf3` = a move (w/b = who plays it), drawn with a small piece by the page.
const W = { // nominative, accusative, gender, two or more
  p: ['πιόνι', 'πιόνι', 'n', 'πιόνια'], n: ['ίππος', 'ίππο', 'm', 'ίππους'], b: ['αξιωματικός', 'αξιωματικό', 'm', 'αξιωματικούς'],
  r: ['πύργος', 'πύργο', 'm', 'πύργους'], q: ['βασίλισσα', 'βασίλισσα', 'f', 'βασίλισσες'], k: ['βασιλιάς', 'βασιλιά', 'm', ''], Q: ['νέα βασίλισσα', 'νέα βασίλισσα', 'f', 'νέες βασίλισσες'],
};
const G = { m: ['ο', 'τον', 'τον', 'ος', 'του'], f: ['η', 'τη', 'την', 'η', 'της'], n: ['το', 'το', 'το', 'ο', 'του'] };
const g = t => G[W[t][2]];
const the = t => `${g(t)[0]} ${W[t][0]}`, them = t => `${g(t)[1]} ${W[t][1]}`; // ο ίππος, τον ίππο
const at = (p, whose = '') => `${the(p.type)}${whose}${p.square ? ` στο ${p.square}` : ''}`, atA = p => `${them(p.type)} στο ${p.square}`;
const it = t => g(t)[2], end = t => g(t)[3], his = t => g(t)[4]; // τον/την/το, -ος/-η/-ο, του/της
const SIDE = { w: ['ο Λευκός', 'τον Λευκό', 'του Λευκού'], b: ['ο Μαύρος', 'τον Μαύρο', 'του Μαύρου'] };
const NUM = ['', 'ένα', 'δύο', 'τρία', 'τέσσερα', 'πέντε', 'έξι'], MASC = { 3: 'τρεις', 4: 'τέσσερις' };
const and = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' και ' + a.at(-1));
const up = s => s && s.replace(/^(\*?)(.)/, (_, b, c) => b + c.toUpperCase());
const mv = s => `\`${s.color}${s.san}\``, mvs = a => a.map(mv).join(' ');
const rival = s => (s.piece === 'p' ? `το ${mv(s)} ${SIDE[s.color][2]}` : mv(s)); // a pawn move has no picture that shows whose it is
const pile = a => and([...new Set(a)].map(t => { const n = a.filter(x => x === t).length; return n > 1 ? `${(W[t][2] !== 'n' && MASC[n]) || NUM[n]} ${W[t][3]}` : W[t][1]; })); // πύργο και δύο πιόνια
const goods = h => (h.pawn ? `το ${h.free ? 'ελεύθερο ' : ''}πιόνι στο ${h.pawn}` : h.free ? 'ελεύθερο πιόνι' : pile(h.won) + (h.lost.length ? ` για ${pile(h.lost)}` : ''));
const get = h => [h.back && `να πάρει πίσω ${atA(h.back)}`, h.won.length && `να κερδίσει ${goods(h)}`].filter(Boolean).join(' και ');
const plus = h => (h.lost.length ? goods(h) : `${h.won.length > 1 ? pile(h.won) : { p: 'ένα πιόνι', n: 'έναν ίππο', b: 'έναν αξιωματικό', r: 'έναν πύργο', q: 'μία βασίλισσα' }[h.won[0]]} παραπάνω`);
const has = f => `${f.after ? 'μένει με' : 'έχει'} ${plus(f)}`; // `after` = once the exchange that is going on is over
const line = (a, b) => (a[0] === b[0] ? `τη στήλη ${a[0]}` : a[1] === b[1] ? `την ${a[1]}η γραμμή` : 'τη διαγώνιο');

// `me` = the side the sentence is about; the other side's things are marked "του Μαύρου"
const of = (f, me) => (f.c && f.c !== me ? ' ' + SIDE[f.c][2] : '');
const SAY = {
  // how something is won
  mate: f => (f.shut ? `*ματ τελευταίας γραμμής*${f.n > 1 ? ` σε ${f.n}` : ''}: ο βασιλιάς είναι κλεισμένος από τα ${f.shut === 'pawns' ? 'πιόνια' : 'κομμάτια'} του` : f.n === 1 ? `*ματ*${f.by ? ` με ${mv(f.by)}` : ''}` : `*ματ σε ${f.n}* κινήσεις`),
  promotion: f => `*προαγωγή*: το πιόνι φτάνει στο ${f.sq} και γίνεται ${W[f.type][0]}`,
  runner: f => `το πιόνι φτάνει στο ${f.sq}, και για να μη γίνει βασίλισσα χάνεται ${the(f.type)}`,
  free: ({ p }) => `${at(p)} είναι *απροστάτευτ${end(p.type)}*`,
  guardPinned: ({ p, guard }) => `${at(p)} μένει αφύλακτ${end(p.type)}: ${the(guard.type)} που ${it(p.type)} φυλάει είναι *καρφωμέν${end(guard.type)}*`,
  cheaper: ({ p, by }) => `${the(by.type)} κερδίζει ${atA(p)}`,
  outnumbered: ({ p, n, m }) => (n > m ? `${at(p)} δέχεται ${n} επιθέσεις και έχει ${m} ${m === 1 ? 'άμυνα' : 'άμυνες'}` : `${at(p)} δεν φυλάσσεται αρκετά`),
  discovered: ({ mover, by, p }) => `*αποκάλυψη*: φεύγει ${the(mover)} και ${at(by)} χτυπά ${atA(p)}`,
  fork: f => `*${'np'.includes(f.by.type) ? 'πιρούνι' : 'διπλό χτύπημα'}*: ${at(f.by)} χτυπά ${pile(f.at.map(p => p.type))}`,
  nailed: ({ by, p }) => `*κάρφωμα*: ${at(by)} καρφώνει ${atA(p)} στον βασιλιά`,
  held: ({ p, behind }) => `*κάρφωμα*: ${at(p)} δεν μπορεί να φύγει, πίσω ${his(p.type)} είναι ${the(behind.type)}`,
  skewer: ({ by, front, p }) => `*σούβλισμα*: ${at(by)} χτυπά ${them(front.type)}, και πίσω ${his(front.type)} πέφτει ${at(p)}`,
  mateThreat: f => `*απειλή ματ* με ${mv(f.by)}, και η άμυνα κοστίζει ${W[f.cost][1]}`,
  block: ({ p, took }) => (took ? `το σαχ απαντιέται μόνο με ${atA(p)}, και χάνεται εκεί` : `στο σαχ μπαίνει μπροστά ${at(p)}, και χάνεται εκεί`),
  removeDefender: ({ guard, p }) => `*φεύγει ο φύλακας*: ${at(guard)} κρατούσε ${atA(p)}`,
  deflection: ({ guard, p }) => `*αντιπερισπασμός*: ${the(guard.type)} αναγκάζεται να αφήσει ${atA(p)}`,
  trapped: ({ p }) => `*παγίδευση*: ${at(p)} δεν έχει ασφαλές τετράγωνο`,
  check: ({ p }) => `πρώτα απαντιέται το σαχ, και μετά πέφτει ${at(p)}`,
  attack: ({ by, p }) => `${at(by)} χτυπά ${atA(p)}, που δεν σώζεται`,
  cost: f => `για να σταματήσει η επίθεση, χάνεται ${W[f.type][0]}`,
  afterTrades: ({ p }) => `στο τέλος των αλλαγών πέφτει ${at(p)}`,
  line: ({ p }) => `${at(p)} δεν κρατιέται`,
  retake: f => `μετά το ${mv(f.by)}, αν ${mv(f.take)}, τότε ${mvs(f.line)}. ${up(raw(f.say))}`,
  retakeRuns: f => `αν ${mv(f.take)}, έρχεται ${mv(f.by)}`,
  // what the move did
  kingInto: f => `ο βασιλιάς πήγε στο ${f.square}, όπου δέχεται ${f.mate ? 'ματ' : 'σαχ'}`,
  wasHit: ({ p }) => `${at(p)} δεχόταν ήδη επίθεση και έμεινε εκεί`,
  intoTake: f => (f.took ? `${the(f.type)} πήρε στο ${f.square}, αλλά εκεί ${it(f.type)} παίρνουν` : `${the(f.type)} πήγε στο ${f.square}, όπου ${it(f.type)} παίρνουν`),
  threatWas: f => `η απειλή ${mv(f.by)} υπήρχε ήδη και έμεινε αναπάντητη`,
  intoTarget: f => `στο ${f.square} ${the(f.type)} γίνεται στόχος`,
  unguarded: f => `${the(f.type)} φύλαγε ${atA(f.p)} και έφυγε`,
  squareGiven: f => `${the(f.type)} φύλαγε το ${f.sq} και έφυγε`,
  opened: f => `${the(f.type)} έφυγε και άνοιξε ${line(f.a, f.b)} για ${them(f.by)}`,
  cutOff: f => `${at(f)} κόβει ${them(f.guard)} που φύλαγε το ${f.sq}`,
  intoFork: f => `${the(f.type)} μπήκε στο ${f.square}, μέσα στο διπλό χτύπημα`,
  flight: f => `${at(f)} κλείνει την έξοδο του βασιλιά`,
  // what it costs
  loses: f => `${f.won.includes('Q') ? 'δίνει' : 'χάνει'} ${goods(f)}${f.gain ? `, ενώ μπορούσε ${get(f.gain)}` : ''}`,
  missedGain: f => `μπορούσε ${get(f)}`,
  // longer stories
  uneven: f => `άνιση αλλαγή: ${goods(f)}, και εδώ συμφέρει ${SIDE[f.c][1]}`,
  perpetual: () => 'υπήρχε *διαρκές σαχ*, δηλαδή ισοπαλία',
  badTrade: f => `οδηγεί σε αλλαγές, και με λιγότερα κομμάτια κρίνει το επιπλέον υλικό ${SIDE[f.c][2]} (+${f.n})`,
  kingHunt: f => `τα σαχ βγάζουν τον βασιλιά στα ανοιχτά, στο ${f.sq}`,
  initiative: f => `${SIDE[f.c][0]} έχει λιγότερο υλικό και πρέπει να επιτίθεται· εδώ δίνει χρόνο για ${mv(f.by)}`,
  tradeOff: f => (f.bare ? `αλλάζονται όλα και μένει ${f.good ? 'κερδισμένο' : 'χαμένο'} φινάλε πιονιών` : `αλλάζονται ${f.type === 'q' ? 'οι βασίλισσες' : `οι ${{ r: 'πύργοι', b: 'αξιωματικοί', n: 'ίπποι' }[f.type]}`} και μένει ${f.good ? 'καλύτερ' : 'χειρότερ'}${f.few ? 'ο φινάλε' : 'η θέση'}`),
  threatens: f => `έρχεται ${mv(f.by)} με απειλή ${mv(f.next)}. ${up(raw(f.say))}`,
  chased: ({ p, by }) => `${the(by)} διώχνει ${atA(p)}, και χάνεται χρόνος`,
  couldChase: ({ p }) => `διώχνει ${atA(p)} και κερδίζει χρόνο`,
  notAll: f => (f.listed ? 'κι όχι μόνο' : 'η διαφορά είναι μεγαλύτερη από το υλικό'), // f.listed = in a list of mistakes, where there is no room
  noForce: f => (f.size > 2 ? `δεν βρέθηκε απλός λόγος${f.listed ? '' : '· δες τις δύο συνέχειες'}` : f.size > 1 ? 'η θέση χειροτερεύει, χωρίς να χάνεται κάτι άμεσα' : 'μικρή διαφορά, δεν χάνεται κάτι άμεσα'),
  answer: f => `η απάντηση ${mv(f.by)} ${raw(f.does)}`,
  runs: (f, me) => `το ${f.free ? 'ελεύθερο ' : ''}πιόνι${of(f, me)} στο ${f.sq} ${f.free ? '' : 'γίνεται ελεύθερο και '}φτάνει ως το ${f.to}`,
  // drawbacks of a quiet move
  noCastling: f => `χάνεται το ${f.short ? 'μικρό ' : ''}ροκέ`,
  movesAgain: f => `παίζει ξανά ${them(f.type)}, ενώ ${NUM[f.n] ?? f.n} κομμάτια δεν έχουν βγει ακόμα`,
  earlyQueen: f => `βγάζει νωρίς τη βασίλισσα, ενώ ${NUM[f.n] ?? f.n} κομμάτια δεν έχουν βγει ακόμα`,
  loosens: () => 'χαλαρώνει τα πιόνια μπροστά στον βασιλιά',
  bishopForKnight: () => 'δίνει αξιωματικό για ίππο',
  // what a move does
  castles: f => `βάζει τον βασιλιά σε ασφάλεια${f.more ? '' : ' και φέρνει τον πύργο στο παιχνίδι'}`,
  becomes: f => `το πιόνι γίνεται ${W[f.type][0]}`,
  stops: f => `σταματά ${rival(f.by)}${f.mate ? (f.mate > 1 ? ` (ματ σε ${f.mate})` : '') : f.won && f.won.won.length + f.won.lost.length < 4 ? `, που κέρδιζε ${goods({ ...f.won, pawn: null })}` : ''}`,
  takes: ({ p }) => `παίρνει ${atA(p)}`,
  takesBack: ({ p }) => `παίρνει πίσω στο ${p.square}`,
  saves: f => `βγάζει ${them(f.type)} από τον κίνδυνο`,
  guards: ({ p, took }) => `${took ? 'σώζει' : 'φυλάει'} ${atA(p)}`,
  hits: f => `χτυπά ${f.at.length > 1 ? pile(f.at.map(p => p.type)) : atA(f.at[0])}`,
  develops: f => `αναπτύσσει ${them(f.type)}`,
  space: () => 'πιάνει χώρο στο κέντρο',
  solid: f => ({ ahead: 'κρατά το πλεονέκτημα', edge: 'κρατά ένα μικρό πλεονέκτημα', even: 'κρατά την ισορροπία', falls: 'κάτι χάνεται έτσι κι αλλιώς', best: 'είναι η καλύτερη που υπάρχει', close: 'διαφέρει λίγο από την καλύτερη', same: 'δεν χάνει κάτι άμεσα' }[f.how]),
  isMate: () => '*ματ*',
  stalemate: () => '*πατ*: ο βασιλιάς δεν απειλείται, αλλά δεν υπάρχει νόμιμη κίνηση, άρα ισοπαλία',
  isDraw: () => 'η παρτίδα τελειώνει ισόπαλη',
  lostAnyway: f => `το ματ δεν σταματά· αυτό μόνο το καθυστερεί`,
  prevents: f => `δεν επιτρέπει ${rival(f.by)}`,
  // what the engine says about single pieces
  kingDanger: (f, me) => `${f.by ? `με ${mv(f.by)} ` : ''}ο βασιλιάς${of(f, me)} μένει εκτεθειμένος στην επίθεση`,
  attackGone: (f, me) => `με ${mv(f.by)} ο βασιλιάς${of(f, me)} θα έμενε εκτεθειμένος στην επίθεση`,
  staysPinned: ({ p, by }) => `${at(p)} μένει *καρφωμέν${end(p.type)}* από ${atA(by)}`,
  weaker: ({ p, than, go }) => (go ? `${the(p.type)} θα ήταν πιο δυνατ${{ ος: 'ός', η: 'ή', ο: 'ό' }[end(p.type)]} στο ${than}` : `${the(p.type)} είναι πιο αδύναμ${end(p.type)} στο ${p.square} παρά στο ${than}`),
  stronger: (f, me) => `${the(f.p.type)}${of(f, me)} γίνεται πιο δυνατ${{ ος: 'ός', η: 'ή', ο: 'ό' }[end(f.p.type)]} στο ${f.p.square}`,
  // why a position is better (`me` = the side that is better, none when it is even)
  now: f => `με ${mv(f.by)}. ${up(raw(f.say))}`,
  mateComes: f => `το ματ έρχεται σε ${f.n}`,
  ahead: f => has(f),
  imbalance: f => `${SIDE[f.c][0]} ${has(f)}`,
  drops: f => (f.won[0] === 'Q' ? `${f.same ? SIDE[f.by][0] + ' ' : ''}${f.won.length > 1 ? 'κερδίζει' : 'βγάζει'} ${goods(f)}` : `${f.same ? '' : SIDE[f.c][0] + ' '}χάνει ${goods(f)}`),
  kingOpen: (f, me) => `ο βασιλιάς${of(f, me)} είναι εκτεθειμένος`,
  kingSafer: (f, me) => `ο βασιλιάς${of(f, me)} είναι πιο ασφαλής`,
  strong: (f, me) => `${at(f.p, of(f, me))} είναι πολύ δυνατ${{ ος: 'ός', η: 'ή', ο: 'ό' }[end(f.p.type)]}`,
  idle: (f, me) => `${at(f.p, of(f, me))} ${{ home: 'δεν έχει βγει ακόμα', stuck: 'δεν παίζει', badly: 'στέκεται άσχημα' }[f.how]}`,
  developed: (f, me) => `${me ? '' : SIDE[f.c][0] + ' '}έχει βγάλει περισσότερα κομμάτια`,
  hasMove: () => 'έχει σειρά να παίξει',
  isolated: (f, me) => `το πιόνι${of(f, me)}${f.sq ? ` στο ${f.sq}` : ''} είναι απομονωμένο`,
  doubled: f => `${SIDE[f.c][0]} έχει διπλωμένα πιόνια${f.file ? ` στη στήλη ${f.file}` : ''}`,
  // what is better about a position than about another
  kingLeaves: (f, me) => `ο βασιλιάς${of(f, me)} φεύγει από το κέντρο`,
  kingCalmer: (f, me) => `ο βασιλιάς${of(f, me)} δέχεται λιγότερη πίεση`,
  kingCover: (f, me) => `ο βασιλιάς${of(f, me)} έχει καλύτερη κάλυψη από πιόνια`,
  active: (f, me) => (f.p ? `${at(f.p, of(f, me))} έχει περισσότερο χώρο` : `τα κομμάτια${of(f, me)} έχουν περισσότερο χώρο`),
  faster: (f, me) => `τα κομμάτια${of(f, me)} βγαίνουν πιο γρήγορα`,
  noIsolated: f => `δεν μένει απομονωμένο πιόνι στο ${f.sq}`,
  noDoubled: f => `δεν διπλώνουν πιόνια στη στήλη ${f.file}`,
  healthier: (f, me) => `τα πιόνια${of(f, me)} είναι πιο γερά`,
  passer: (f, me) => f.soon ? `${f.sq ? 'το' : 'ένα'} πιόνι${of(f, me)}${f.sq ? ` στο ${f.sq}` : ''} γίνεται ελεύθερο` : `το ελεύθερο πιόνι${of(f, me)}${f.sq ? ` στο ${f.sq}` : ''} ${f.further ? 'είναι πιο μπροστά' : 'μπορεί να τρέξει'}`,
  pawnsRun: (f, me) => `τα πιόνια${of(f, me)} προχωρούν περισσότερο`,
  centre: (f, me) => `τα πιόνια${of(f, me)} κρατούν το κέντρο${f.at.length ? ` (${f.at.join(', ')})` : ''}`,
  bishopPair: (f, me) => (f.still ? 'έχει το ζευγάρι των αξιωματικών' : `μένει το ζευγάρι των αξιωματικών${of(f, me)}`),
  rookFile: (f, me) => (f.file ? `ο πύργος${of(f, me)} ${f.still ? 'έχει' : 'παίρνει'} την ${f.full ? 'ανοιχτή' : 'ημιανοιχτή'} στήλη ${f.file}` : `οι πύργοι${of(f, me)} στέκονται καλύτερα`),
};
const raw = ([k, f], me) => SAY[k](f ?? {}, me);
export const say = (fact, me) => up(raw(fact, me)) + '.';
const pawn = ([, f]) => (f.say ? pawn(f.say) : f.p?.type === 'p');
export const costs = ({ cost: [k, h], how, kind, color }) => { // what a move costs; when the reason names a pawn with its square, this does not say the square as well
  const cut = x => (pawn(how[0]) ? { ...x, pawn: null } : x);
  return say([k, kind === 'missed' && h.gain ? { ...h, gain: cut(h.gain) } : cut(h)], color);
};
export const join = (facts, me) => (facts.length ? up(and(facts.map(([k, f]) => raw([k, { ...f, more: facts.length > 1 }], me)))) + '.' : ''); // what a move does, in one sentence
export const GRADE = ['Καλή κίνηση', 'Ανακρίβεια', 'Λάθος', 'Σοβαρό σφάλμα'];
export const plain = s => s.replace(/`[wb]([^`]+)`/g, '$1').replaceAll('*', '');
// "Καλύτερα ο Λευκός: έχει ένα πιόνι παραπάνω και ..." -> [who, why]
export const state = p => {
  const head = p.size ? `${['', 'Λίγο καλύτερα', 'Καλύτερα', 'Κερδίζει', 'Κερδίζει'][p.size]} ${SIDE[p.lead][0]}` : 'Ισορροπία', f = p.how.map(x => raw(x, p.lead));
  if (!f.length) return [head, p.but ? `, παρότι ${raw(p.but)}.` : '.'];
  if (p.how[0][0] === 'now') return [head, ` ${f[0]}.`];
  return [head, `: ${p.size ? and(f) : f.join(', αλλά ')}${p.but ? `, παρότι ${raw(p.but)}` : ''}.`];
};

// How a whole game went (recap.js), told to the player: "Κέρδιζες ως το 24. Qd2??"  f.mine = the player won it, or had the win in a draw; f.at, f.by, f.nag = the move that decided it
const that = (f, theirs) => `το ${f.at} ${mv(f.by)}${f.nag}${theirs ? ' του αντιπάλου' : ''}`;
const TALE = {
  turn: f => { // the loser's mistake; f.was, f.had = how the loser stood just before it, and whether the loser was winning at some point
    const m = that(f, f.mine), you = f.mine ? 'έχανες' : 'κέρδιζες', stood = `ήσουν ${(f.was === 'ahead') === f.mine ? 'χειρότερα' : 'καλύτερα'}`;
    if (f.had) return f.was === 'ahead' ? `${you} ως ${m}` : `${you} κάποια στιγμή, αλλά η παρτίδα κρίθηκε σ${m}`;
    return f.was === 'even' ? `ισορροπία ως ${m}` : f.was === 'ahead' ? `${stood} ως ${m}` : `${stood}, και ${m} έκρινε την παρτίδα`;
  },
  slowly: f => (f.mine ? (f.had ? 'έχανες, αλλά γύρισες την παρτίδα σιγά σιγά' : 'πήρες το πάνω χέρι σιγά σιγά') : f.had ? 'κέρδιζες, αλλά η παρτίδα γύρισε σιγά σιγά' : 'ο αντίπαλος πήρε το πάνω χέρι σιγά σιγά'),
  offBoard: f => {
    if (f.draw) return `ισοπαλία, ενώ ${f.mine ? 'κέρδιζες' : 'έχανες'}`;
    const theirs = f.mine && { resign: 'παραιτήθηκε', left: 'εγκατέλειψε' }[f.how];
    if (theirs) return `ο αντίπαλος ${theirs}, ενώ ${f.lead ? 'κέρδιζε' : 'η θέση του δεν ήταν χαμένη'}`;
    if (f.mine) return `κέρδισες${f.how === 'time' ? ' στον χρόνο' : ''}, ενώ ${f.lead ? 'έχανες' : 'η θέση δεν ήταν κερδισμένη'}`;
    return `${{ time: 'έχασες στον χρόνο', resign: 'παραιτήθηκες', left: 'εγκατέλειψες' }[f.how] ?? 'έχασες'}, ενώ ${f.lead ? 'κέρδιζες' : 'η θέση δεν ήταν χαμένη'}`;
  },
  level: () => 'ισορροπία ως το τέλος',
  both: () => 'και οι δύο είχατε κερδισμένη θέση',
  slipped: f => `${f.mine ? 'κέρδιζες' : 'έχανες'} ${f.i ? `ως ${that(f, !f.mine)}` : 'κάποια στιγμή'}, και βγήκε ισοπαλία`,
};
export const tale = ([k, f]) => up(TALE[k](f)).replace(/([^?])$/, '$1.');
export const ENDING = { mate: 'ματ', resign: 'παραίτηση', time: 'τέλος χρόνου', left: 'εγκατάλειψη', agreed: 'συμφωνία', repeat: 'επανάληψη θέσης', stalemate: 'πατ', material: 'ανεπαρκές υλικό', fifty: 'κανόνας των 50 κινήσεων' };
