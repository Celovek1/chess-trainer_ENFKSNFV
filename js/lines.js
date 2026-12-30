// Делит позиции урока на линии без развилок: в каждом месте ровно один ход.
// graph: { позиция: [{ san, next }] }  линия: [{ fen, move }]
export function buildLines(graph, startFen) {
  const lines = [];
  const expanded = new Set();
  const walk = (fen, path, seen) => {
    const moves = graph[fen];
    if (!moves || seen.has(fen)) {
      if (path.length) lines.push(path);
      return;
    }
    // в уже разобранной позиции (перестановка ходов) идём только по первому ходу
    const branches = expanded.has(fen) ? moves.slice(0, 1) : moves;
    expanded.add(fen);
    seen = new Set([...seen, fen]);
    for (const move of branches) walk(move.next, [...path, { fen, move }], seen);
  };
  walk(startFen, [], new Set());
  return lines;
}
