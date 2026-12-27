// Репертуар -> PGN с вариантами. Все уроки объединяются в одно дерево.
import { Chess } from '../vendor/chess.js';
import { buildLines } from './variations.js';
import { buildGraph, key } from './screens/common.js';

function movetext(tree, ply) {
  const write = (san, at, needNumber) => {
    const number = Math.floor(at / 2) + 1;
    if (at % 2 === 0) return `${number}. ${san}`;
    return needNumber ? `${number}... ${san}` : san;
  };
  const walk = (node, at, needNumber) => {
    const [main, ...others] = [...node];
    if (!main) return [];
    const out = [write(main[0], at, needNumber)];
    for (const [san, child] of others) {
      out.push(`(${[write(san, at, true), ...walk(child, at + 1, false)].join(' ')})`);
    }
    return [...out, ...walk(main[1], at + 1, others.length > 0)];
  };
  return walk(tree, ply, true).join(' ');
}

export function repertoireToPgn(name, lessons) {
  const starts = new Map(); // начальная позиция -> объединённые ходы
  for (const lesson of lessons) {
    starts.set(lesson.startFen, buildGraph(lesson.positions, starts.get(lesson.startFen) ?? {}));
  }
  const standard = new Chess().fen();
  const title = name.replace(/["\\]/g, "'");
  const games = [];
  for (const [fen, graph] of starts) {
    const tree = new Map();
    for (const line of buildLines(graph, key(new Chess(fen)))) {
      let node = tree;
      for (const { move } of line) {
        if (!node.has(move.san)) node.set(move.san, new Map());
        node = node.get(move.san);
      }
    }
    if (!tree.size) continue;
    const [, turn, , , , fullmove] = fen.split(' ');
    const headers = [`[Event "${title}"]`];
    if (fen !== standard) headers.push('[SetUp "1"]', `[FEN "${fen}"]`);
    const ply = (Number(fullmove) - 1) * 2 + (turn === 'b' ? 1 : 0);
    games.push(`${headers.join('\n')}\n\n${movetext(tree, ply)} *\n`);
  }
  return games.join('\n');
}
