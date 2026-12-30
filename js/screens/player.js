import { askText } from '../dialog.js';
// Прохождение одного шага урока.
import * as db from '../db.js';
import { showSummary } from '../summary.js';
import { buildSteps, flag } from '../steps.js';
import { recordLine, lineKey, shuffle } from '../linestore.js';
import { play } from '../sound.js';
import { Chess } from '../../vendor/chess.js';
import { key, buildGraph, createTrainBoard, sameMove, movesByPosition } from './common.js';

export async function showPlayer(screen, isActive, id, c, n, stepIndex, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  const step = lesson && buildSteps(lesson.lines.length)[stepIndex];
  if (!step) return location.replace('#courses');
  setHeader(step.title, `lesson/${id}/${c}/${n}`);

  // при изучении каждая линия идёт дважды: с показом, затем самому
  let queue = step.type === 'learn'
    ? step.lines.flatMap((i) => [{ i, show: true }, { i, show: false }])
    : shuffle(step.lines).map((i) => ({ i, show: false }));

  const others = movesByPosition(course.chapters.flatMap((ch) => ch.lessons).flatMap((l) => l.lines));
  lesson.playedAt = Date.now();
  db.saveCourse(course);

  screen.innerHTML = `<progress class="total" max="${queue.length}"></progress>
    <p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p><p class="status comment"></p>
    <div class="pad"><button class="btn note" hidden>Комментарий</button><button class="btn hint">Подсказка</button><button class="btn primary next" hidden></button></div>`;
  const [bar, lineText, status, comment, hintButton, next] =
    ['.total', '.line', '.main', '.comment', '.hint', '.next'].map((s) => screen.querySelector(s));
  const board = createTrainBoard(screen, course.color, onMove);
  let index = 0, retry = false, bad = [], clean, game, move, ply, level, timer;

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

  let after, shownFen; // after — позиция после нужного хода; shownFen — чей комментарий сейчас на экране
  const note = screen.querySelector('.note');
  const explain = (fen) => {
    shownFen = fen;
    comment.textContent = lesson.comments[fen] ?? '';
  };
  note.onclick = async () => {
    const fen = shownFen ?? key(game);
    const text = await askText('Комментарий к ходу', lesson.comments[fen] ?? '', true);
    if (text === null) return;
    lesson.comments[fen] = text.trim();
    db.saveCourse(course);
    explain(fen);
  };

  function turn() {
    const line = lesson.lines[queue[index].i];
    if (queue[index].show) explain(key(game));
    else { shownFen = null; comment.textContent = ''; }
    note.hidden = !queue[index].show;
    hintButton.hidden = true;
    if (ply === line.moves.length) return endLine();
    const probe = new Chess(game.fen());
    const { from, to, promotion, san } = probe.move(line.moves[ply]);
    after = key(probe);
    move = { from, to, promotion, san };
    const mine = (game.turn() === 'w' ? 'white' : 'black') === course.color;
    level = mine && queue[index].show ? 2 : 0;
    hintButton.hidden = !mine || level > 0;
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
    if (others.get(key(game))?.has(played.san)) { // не ошибка, просто другая линия
      board.show(game, true, { moves: [move], level: 2 });
      status.textContent = `Это ход из другой линии. Здесь нужен ${move.san}.`;
      return;
    }
    clean = false;
    play('error');
    level = Math.min(level + 1, 2);
    note.hidden = false;
    explain(after);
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
    const { i, show } = queue[index];
    const line = lesson.lines[i];
    board.show(game, false, { shapes: lesson.arrows?.[key(game)] ?? [] });
    const last = index === queue.length - 1;
    note.hidden = false;
    explain(key(game));
    if (!show) {
      if (!clean) bad.push({ i, show: false });
      // повтор ошибок — только тренировка: линия всё равно вернётся по сроку
      if (!retry) await recordLine(lineKey(`c${id}`, line.start, line.moves), clean);
    }
    if (last) {
      bar.value = queue.length;
      if (!retry) {
        step.fresh.forEach((n) => {
          if (step.type === 'learn' && !lesson.lines[n].learned) lesson.lines[n].learnedAt = Date.now();
          lesson.lines[n][flag(step)] = true;
        });
        await db.saveCourse(course);
      }
    }
    status.textContent = 'Линия пройдена';
    next.textContent = last ? 'Результат' : 'Дальше';
    next.hidden = false;
    next.onclick = () => {
      if (!last) { index++; return startLine(); }
      showSummary(screen, queue.filter((q) => !q.show).length, bad.length, () => {
        queue = bad;
        bad = [];
        index = 0;
        retry = true;
        bar.max = queue.length;
        startLine();
      }, 'К уроку', () => { location.hash = `lesson/${id}/${c}/${n}`; });
    };
  }

  startLine();
  return () => { clearTimeout(timer); board.destroy(); };
}
