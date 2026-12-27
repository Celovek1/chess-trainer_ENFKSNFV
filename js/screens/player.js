// Прохождение одного шага урока.
import * as db from '../db.js';
import { buildSteps } from '../steps.js';
import { recordLine, lineKey } from '../linestore.js';
import { play } from '../sound.js';
import { Chess } from '../../vendor/chess.js';
import { key, buildGraph, createTrainBoard, sameMove } from './common.js';

export async function showPlayer(screen, isActive, id, c, n, stepIndex, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  const step = lesson && buildSteps(lesson.lines.length)[stepIndex];
  if (!step) return location.replace('#courses');
  setHeader(step.title, `lesson/${id}/${c}/${n}`);

  const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
  // при изучении каждая линия идёт дважды: с показом, затем самому
  const queue = step.type === 'learn'
    ? step.lines.flatMap((i) => [{ i, show: true }, { i, show: false }])
    : shuffle(step.lines).map((i) => ({ i, show: false }));

  screen.innerHTML = `<progress class="total" max="${queue.length}"></progress>
    <p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p><p class="status comment"></p>
    <div class="pad"><button class="btn hint">Подсказка</button><button class="btn primary next" hidden></button></div>`;
  const [bar, lineText, status, comment, hintButton, next] =
    ['.total', '.line', '.main', '.comment', '.hint', '.next'].map((s) => screen.querySelector(s));
  const board = createTrainBoard(screen, course.color, onMove);
  let index = 0, errors = 0, clean, game, move, ply, level, timer;

  function startLine() {
    const line = lesson.lines[queue[index].i];
    game = new Chess(line.start);
    ply = 0;
    clean = true;
    bar.value = index;
    next.hidden = true;
    lineText.textContent = `Линия ${queue[index].i + 1} · ${queue[index].show ? 'смотрим' : 'сами'}`;
    turn();
  }

  function turn() {
    const line = lesson.lines[queue[index].i];
    comment.textContent = queue[index].show ? lesson.comments[key(game)] ?? '' : '';
    hintButton.hidden = true;
    if (ply === line.moves.length) return endLine();
    const probe = new Chess(game.fen());
    const { from, to, promotion, san } = probe.move(line.moves[ply]);
    move = { from, to, promotion, san };
    const mine = (game.turn() === 'w' ? 'white' : 'black') === course.color;
    level = mine && queue[index].show ? 2 : 0;
    hintButton.hidden = !mine || step.type === 'test' || level > 0;
    status.textContent = !mine ? 'Ходит соперник…' : level ? `Сделайте ход ${san}` : 'Ваш ход';
    board.show(game, mine, { moves: [move], level, square: false });
    if (!mine) timer = setTimeout(advance, 900);
  }

  function advance() {
    game.move(move.san);
    ply++;
    turn();
  }

  function onMove(played) {
    if (sameMove(played, move)) return advance();
    errors++;
    clean = false;
    play('error');
    // в тесте сразу показываем правильный ход, чтобы можно было идти дальше
    level = step.type === 'test' ? 2 : Math.min(level + 1, 2);
    board.show(game, true, { moves: [move], level });
    status.textContent = level === 1 ? 'Ошибка. Ходит подсвеченная фигура.' : `Ошибка. Нужен ход ${move.san}.`;
  }

  hintButton.onclick = () => {
    clean = false;
    level = Math.min(level + 1, 2);
    board.show(game, true, { moves: [move], level });
    status.textContent = level === 1 ? 'Ходит подсвеченная фигура.' : `Нужен ход ${move.san}.`;
  };

  async function endLine() {
    board.show(game, false);
    if (!queue[index].show) {
      const l = lesson.lines[queue[index].i];
      await recordLine(lineKey(`c${id}`, l.start, l.moves), clean);
    }
    const last = index === queue.length - 1;
    const passed = step.type !== 'test' || !errors;
    if (last) {
      bar.value = queue.length;
      if (passed && lesson.done === stepIndex) {
        lesson.done++;
        await db.saveCourse(course);
      }
    }
    status.textContent = !last ? 'Линия пройдена'
      : passed ? 'Шаг пройден!' : `Тест не пройден, ошибок: ${errors}`;
    next.textContent = !last ? 'Дальше' : passed ? 'К уроку' : 'Ещё раз';
    next.hidden = false;
    next.onclick = () => {
      if (!last) index++;
      else if (passed) return void (location.hash = `lesson/${id}/${c}/${n}`);
      else { index = 0; errors = 0; }
      startLine();
    };
  }

  startLine();
  return () => { clearTimeout(timer); board.destroy(); };
}
