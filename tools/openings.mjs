// Makes openings.json from the opening names of Lichess (CC0): node tools/openings.mjs <folder with a.tsv ... e.tsv from github.com/lichess-org/chess-openings>
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from '../vendor/chess/chess.js';
const rows = 'abcde'.split('').flatMap(f => readFileSync(`${process.argv[2]}/${f}.tsv`, 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split('\t')));
const out = rows.map(([eco, name, pgn]) => { const c = new Chess(); c.loadPgn(pgn); return [eco, name, c.history().join(' '), c.fen().split(' ').slice(0, 4).join(' ')]; });
writeFileSync(new URL('../openings.json', import.meta.url), '[\n' + out.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(out.length, 'openings');
