// Доска: связывает chess.js (правила) и Chessground (картинка).
// Этот модуль пригодится и в тренировке.
import { Chess } from '../vendor/chess.js';
import { Chessground } from '../vendor/chessground.js';
import { askPromotion, isPromotion } from './promotion.js';

export function createBoard(element, onChange = () => {}) {
  const game = new Chess();
  let orientation = 'white';

  const ground = Chessground(element, {
    coordinates: true,
    highlight: { lastMove: true, check: true },
    movable: { free: false, showDests: true, events: { after: onMove } },
    draggable: { enabled: true, showGhost: true },
    selectable: { enabled: true }, // ход двумя тапами
  });

  // для каждой фигуры: на какие поля она может пойти
  function legalMoves() {
    const dests = new Map();
    for (const m of game.moves({ verbose: true })) {
      if (!dests.has(m.from)) dests.set(m.from, []);
      dests.get(m.from).push(m.to);
    }
    return dests;
  }

  function update() {
    const color = game.turn() === 'w' ? 'white' : 'black';
    const last = game.history({ verbose: true }).at(-1);
    ground.set({
      fen: game.fen(),
      orientation,
      turnColor: color,
      check: game.inCheck() ? color : false,
      lastMove: last ? [last.from, last.to] : [],
      movable: { color, dests: legalMoves() },
    });
    onChange(game);
  }

  async function onMove(from, to) {
    let promotion;
    if (isPromotion(game, from, to)) {
      const color = game.turn() === 'w' ? 'white' : 'black';
      promotion = await askPromotion(element.parentElement, color);
      if (!promotion) return update();
    }
    game.move({ from, to, promotion });
    update();
  }

  update();

  return {
    undo() { game.undo(); update(); },
    reset() { game.reset(); update(); },
    flip() { orientation = orientation === 'white' ? 'black' : 'white'; update(); },
    destroy() { ground.destroy(); },
  };
}
