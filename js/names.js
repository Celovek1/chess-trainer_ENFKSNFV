// Понятное название линии: дебют и ход, которым она отличается от других.
import { loadOpenings } from './openings.js';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const isInitial = (start) => start.split(' ').slice(0, 4).join(' ') === INITIAL;

export async function lineNames(lines) {
  const openings = await loadOpenings().catch(() => new Map());
  return lines.map((line, i) => {
    if (line.name) return line.name;
    if (!line.moves.length) return `Линия ${i + 1}`;
    let opening;
    if (isInitial(line.start)) {
      for (let n = line.moves.length; n && !opening; n--) opening = openings.get(line.moves.slice(0, n).join(' '))?.name;
    }
    // сколько первых ходов совпадает с самой похожей другой линией
    let same = 0;
    lines.forEach((other, j) => {
      if (j === i) return;
      let n = 0;
      while (n < line.moves.length && line.moves[n] === other.moves[n]) n++;
      same = Math.max(same, n);
    });
    const at = Math.min(same, line.moves.length - 1);
    const [, turn, , , , full] = line.start.split(' ');
    const ply = at + (turn === 'b' ? 1 : 0);
    const move = `${Number(full) + Math.floor(ply / 2)}${ply % 2 ? '…' : '.'}${line.moves[at]}`;
    return `${opening ?? `Линия ${i + 1}`} · ${move}`;
  });
}
