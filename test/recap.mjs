// Check the story of a whole game (recap.js) on made-up games: White's winning chances after every move.  node test/recap.mjs
import assert from 'node:assert/strict';
import { accuracy, course } from '../recap.js';
import { tale } from '../words.js';

assert.deepEqual(accuracy([50, 50, 50, 50]), { w: 100, b: 100 });
assert.deepEqual(accuracy([50, 40, 40]), { w: 37, b: 100 }); // ten points lost in White's only move
assert.deepEqual(accuracy([50, 60], 'b'), { w: null, b: 37 }); // Black moved first
const GAMES = [ // chances, me, winner, how it ended -> the story, and how it is told
  [[50, 50, 50, 50, 80, 85, 90, 95, 99], 'w', 'w', 'resign', ['turn', { mine: true, i: 4, had: false, was: 'even' }], 'Ισορροπία ως το 2… Qd3?? του αντιπάλου.'],
  [[50, 50, 50, 50, 80, 85, 90, 95, 99], 'b', 'w', 'resign', ['turn', { mine: false, i: 4, had: false, was: 'even' }], 'Ισορροπία ως το 2… Qd3??'],
  [[50, 40, 25, 15, 12, 10, 10, 10, 85, 90, 95, 97, 99], 'b', 'w', 'mate', ['turn', { mine: false, i: 8, had: true, was: 'ahead' }], 'Κέρδιζες ως το 4… Qd3??'],
  [[50, 50, 50, 50, 80, 52, 50, 50, 50, 50, 50, 20, 18, 10, 5], 'w', 'b', 'resign', ['turn', { mine: false, i: 11, had: false, was: 'even' }], 'Ισορροπία ως το 6. Qd3??'], // a chance that was given back at once does not count
  [[50, 52, 55, 58, 62, 66, 70, 75, 80, 86, 92], 'b', 'w', 'resign', ['slowly', { mine: false, had: false, i: 4 }], 'Ο αντίπαλος πήρε το πάνω χέρι σιγά σιγά.'],
  [[50, 45, 30, 20, 15, 12, 10, 8], 'b', 'w', 'time', ['offBoard', { mine: false, how: 'time', lead: true }], 'Έχασες στον χρόνο, ενώ κέρδιζες.'],
  [[50, 45, 48, 50, 52, 50, 48, 50], 'b', 'w', 'resign', ['offBoard', { mine: false, how: 'resign', lead: false }], 'Παραιτήθηκες, ενώ η θέση δεν ήταν χαμένη.'],
  [[50, 52, 48, 50, 51, 50, 50], 'w', null, 'agreed', ['level', {}], 'Ισορροπία ως το τέλος.'],
  [[50, 60, 70, 80, 85, 88, 90, 52, 50, 50, 50, 50], 'w', null, 'repeat', ['slipped', { mine: true, i: 7 }], 'Κέρδιζες ως το 4. Qd3??, και βγήκε ισοπαλία.'],
];
for (const [win, me, won, how, story, text] of GAMES) {
  const got = course(win, me, won, how), i = got[1].i, by = i % 2 ? 'w' : 'b';
  assert.deepEqual(got, story);
  assert.equal(tale([got[0], { ...got[1], at: `${Math.ceil(i / 2)}${by === 'w' ? '.' : '…'}`, by: { color: by, san: 'Qd3' }, nag: '??' }]).replace(/`[wb]([^`]+)`/g, '$1'), text);
}
console.log(`${GAMES.length} stories fine`);
