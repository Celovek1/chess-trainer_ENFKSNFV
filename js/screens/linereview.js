// Тренировка целых линий: по сроку («due») или трудных («hard»).
import { allLines, dueLines, hardLines, recordLine, practiceLines, courseLines } from '../linestore.js';
import { play } from '../sound.js';
import { Chess } from '../../vendor/chess.js';
import { createTrainBoard, sameMove } from './common.js';

export async function showLineReview(screen, isActive, mode, count, courseId, setHeader) {
  const all = await allLines();
  if (!isActive()) return;
  const back = { n: 'practice', c: `course/${courseId}` }[mode] ?? '';
  setHeader(mode === 'hard' ? 'Трудные линии' : 'Повторение линий', back);
  const queue = mode === 'n' ? practiceLines(all, Number(count))
    : mode === 'c' ? courseLines(all, courseId, Number(count))
    : (mode === 'hard' ? hardLines : dueLines)(all);
  if (!queue.length) {
    screen.innerHTML = '<p class="pad">Сейчас таких линий нет.</p>';
    return;
  }
  screen.innerHTML = `<p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p>
    <div class="pad"><button class="btn hint">Подсказка</button><button class="btn primary next" hidden></button><a class="btn" href="#${back}">Выйти</a></div>`;
  const [lineText, status, hintButton, next] =
    ['.line', '.main', '.hint', '.next'].map((s) => screen.querySelector(s));
  let index = 0, board, game, move, ply, level, clean, saved, timer;

  function startLine() {
    const line = queue[index];
    board?.destroy();
    board = createTrainBoard(screen, line.color, onMove); // цвет у линий разный
    game = new Chess(line.start);
    ply = 0;
    clean = true;
    saved = false;
    next.hidden = true;
    lineText.textContent = `${index + 1} из ${queue.length} · ${line.title}`;
    turn();
  }

  function turn() {
    const line = queue[index];
    hintButton.hidden = true;
    if (ply === line.moves.length) return endLine();
    const { from, to, promotion, san } = new Chess(game.fen()).move(line.moves[ply]);
    move = { from, to, promotion, san };
    const mine = (game.turn() === 'w' ? 'white' : 'black') === line.color;
    level = 0;
    hintButton.hidden = !mine;
    status.textContent = mine ? 'Ваш ход' : 'Ходит соперник…';
    board.show(game, mine);
    if (!mine) timer = setTimeout(advance, 600);
  }

  function advance() {
    game.move(move.san);
    ply++;
    turn();
  }

  function showHint(prefix = '') {
    clean = false;
    level = Math.min(level + 1, 2);
    board.show(game, true, { moves: [move], level });
    status.textContent = prefix + (level === 1 ? 'Ходит подсвеченная фигура.' : `Нужен ход ${move.san}.`);
  }

  function onMove(played) {
    if (sameMove(played, move)) return advance();
    play('error');
    showHint('Ошибка. ');
  }

  async function endLine() {
    board.show(game, false);
    const last = index === queue.length - 1;
    status.textContent = clean ? 'Линия пройдена без ошибок!' : 'Пройдена с ошибками: вернётся на повторение.';
    saved = true;
    await recordLine(queue[index].key, clean);
    next.textContent = last ? 'Готово' : 'Следующая линия';
    next.hidden = false;
    next.onclick = () => {
      if (last) return void (location.hash = back);
      index++;
      startLine();
    };
  }

  hintButton.onclick = () => showHint();
  startLine();
  return () => {
    // вышли посреди линии после ошибки: ошибку запоминаем, в цель не считаем
    if (!clean && !saved) recordLine(queue[index].key, false, false);
    clearTimeout(timer);
    board.destroy();
  };
}
