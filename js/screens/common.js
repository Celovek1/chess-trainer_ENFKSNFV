// Общее для тренировки урока и интервальных повторений.
import * as db from '../db.js';
import { review } from '../srs.js';
import { prefs } from '../prefs.js';
import { userArrows } from '../arrows.js';
import { playMove } from '../sound.js';
import { askPromotion, isPromotion } from '../promotion.js';
import { Chess } from '../../vendor/chess.js';
import { Chessground } from '../../vendor/chessground.js';

export const key = (game) => game.fen().split(' ').slice(0, 4).join(' ');
export const load = (fen) => new Chess(`${fen} 0 1`);

export function buildGraph(positions, graph = {}) {
  for (const [fen, sans] of Object.entries(positions)) {
    for (const san of sans) {
      graph[fen] ??= [];
      if (graph[fen].some((m) => m.san === san)) continue;
      const game = load(fen);
      const { from, to, promotion } = game.move(san);
      graph[fen].push({ san, from, to, promotion, next: key(game) });
    }
  }
  return graph;
}

// onMove получает ход ученика: { from, to, promotion, san }
export function createTrainBoard(screen, color, onMove) {
  let game, shownFen;
  const element = screen.querySelector('.board');
  const arrows = userArrows(element);
  const ground = Chessground(element, {
    orientation: color,
    coordinates: true,
    drawable: arrows.drawable,
    movable: { free: false, events: { after: async (from, to) => {
      const current = game;
      let promotion;
      if (isPromotion(current, from, to)) {
        promotion = await askPromotion(screen, current.turn() === 'w' ? 'white' : 'black');
        if (!promotion) return show(current, true);
      }
      if (current !== game) return;
      const { san } = current.move({ from, to, promotion });
      current.undo();
      onMove({ from, to, promotion, san });
    } } },
  });

  // hint: { moves, level }; 1 — подсветить фигуру, 2 — ещё и стрелка; silent — без звука хода
  function show(next, canMove, { moves = [], level = 0, square = true, silent = false, shapes = [], badge } = {}) {
    game = next;
    const turn = game.turn() === 'w' ? 'white' : 'black';
    const last = game.history({ verbose: true }).at(-1);
    const dests = new Map();
    for (const m of game.moves({ verbose: true })) {
      dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
    }
    if (!silent && last && game.fen() !== shownFen) playMove(last.san);
    shownFen = game.fen();
    ground.set({
      fen: game.fen(),
      turnColor: turn,
      lastMove: last ? [last.from, last.to] : [],
      check: game.inCheck() ? turn : false,
      highlight: { custom: new Map(level && square ? moves.map((m) => [m.from, 'hint']) : []) },
      // 'any' — можно ходить за любую сторону (конструктор)
      movable: { color: canMove ? (canMove === 'any' ? turn : color) : undefined, dests },
    });
    arrows.sync(ground, game.fen());
    element.querySelector('.badge')?.remove();
    if (badge?.mark) { // значок оценки в правом верхнем углу клетки
      let x = badge.square.charCodeAt(0) - 97, y = 8 - Number(badge.square[1]);
      if (color === 'black') [x, y] = [7 - x, 7 - y];
      const kind = { '?!': 'soft', '?': 'bad', '??': 'worst' }[badge.mark];
      element.insertAdjacentHTML('beforeend', `<span class="badge ${kind}"
        style="left:${(x + 1) * 12.5}%;top:${y * 12.5}%">${badge.mark}</span>`);
    }
    const colors = { G: 'green', R: 'red', Y: 'yellow', B: 'blue' };
    ground.setAutoShapes([
      ...(level > 1 ? moves.map((m) => ({ orig: m.from, dest: m.to, brush: `h-${prefs.arrow}` })) : []),
      // стрелки и кружки из PGN
      ...shapes.map((s) => ({ orig: s.slice(1, 3), dest: s.slice(3, 5) || undefined, brush: `h-${colors[s[0]]}` })),
    ]);
  }

  return { show, destroy: () => ground.destroy() };
}

export const sameMove = (a, b) =>
  a.from === b.from && a.to === b.to && a.promotion === b.promotion;

export function saveAnswer(progress, record, isCorrect, mistake) {
  const updated = review(record, isCorrect);
  progress.set(updated.fen, updated);
  db.saveProgress(updated, isCorrect ? null : { ...mistake, time: Date.now() })
    .catch(() => alert('Не удалось сохранить прогресс.'));
}

// позиция -> все ходы, которые встречаются в ней в этих линиях
export function movesByPosition(lines) {
  const map = new Map();
  for (const { start, moves } of lines) {
    const game = new Chess(start);
    for (const san of moves) {
      const fen = key(game);
      if (!map.has(fen)) map.set(fen, new Set());
      map.get(fen).add(game.move(san).san);
    }
  }
  return map;
}
