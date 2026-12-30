import * as db from '../db.js';
import { buildLines } from '../variations.js';
import { Chess } from '../../vendor/chess.js';
import { key, buildGraph, createTrainBoard, sameMove, saveAnswer } from './common.js';
import { recordLine, lineKey } from '../linestore.js';
import { play } from '../sound.js';

// Возвращает функцию, которая закрывает тренировку.
export async function showTraining(screen, isActive, repertoireId, lessonId, setHeader) {
  const [repertoire, lessons, records] = await Promise.all([
    db.getRepertoire(repertoireId), db.getLessons(repertoireId), db.getProgress(repertoireId)]);
  if (!isActive()) return;
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!repertoire || !lesson) return location.replace('#repertoires');
  setHeader(lesson.title, `rep/${repertoireId}`);

  screen.innerHTML = `<p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p><p class="moves"></p>
    <div class="pad"><button class="btn hint">Подсказка</button><button class="btn primary" hidden></button></div>`;
  const [lineText, status, movesText, button] =
    ['.line', '.main', '.moves', '.primary'].map((s) => screen.querySelector(s));

  const userColor = repertoire.color;
  const graph = buildGraph(lesson.positions);
  const lines = buildLines(graph, key(new Chess(lesson.startFen)));
  const progress = new Map(records.map((r) => [r.fen, r]));
  const failed = new Set(); // ошибки этого занятия
  const noCredit = new Set(); // позиции с подсказкой
  let index = 0, ply, game, timer, level = 0;
  const hintButton = screen.querySelector('.hint');

  const board = createTrainBoard(screen, userColor, onUserMove);
  const myTurn = () => (game.turn() === 'w' ? 'white' : 'black') === userColor;
  const current = () => lines[index][ply];

  function startLine() {
    game = new Chess(lesson.startFen);
    ply = 0;
    button.hidden = true;
    lineText.textContent = `Ветка ${index + 1} из ${lines.length}`;
    step();
  }

  function step() {
    movesText.textContent = game.history().join(' ');
    if (ply === lines[index].length) return endLine();
    const mine = myTurn();
    level = 0;
    hintButton.hidden = !mine;
    status.textContent = mine ? 'Ваш ход' : 'Ходит соперник…';
    board.show(game, mine);
    if (!mine) timer = setTimeout(advance, 600);
  }

  function advance() {
    game.move(current().move.san);
    ply++;
    step();
  }

  function onUserMove(played) {
    const { fen, move } = current();
    if (sameMove(played, move)) {
      if (!failed.has(fen) && !noCredit.has(fen)) answer(true);
      return advance();
    }
    // ход из другой ветки: не ошибка, но сейчас нужен другой
    if (graph[fen].some((m) => sameMove(played, m))) {
      board.show(game, true);
      status.textContent = 'Это ход из другой ветки. Сыграйте другой.';
      return;
    }
    if (!failed.has(fen)) {
      failed.add(fen);
      answer(false, played.san);
    }
    play('error');
    showHint('Ошибка. ');
  }

  // сначала фигура, затем стрелка
  function showHint(prefix = '') {
    const { move } = current();
    level = Math.min(level + 1, 2);
    board.show(game, true, { moves: [move], level });
    status.textContent = prefix + (level === 1 ? 'Ходит подсвеченная фигура.' : `Нужен ход ${move.san}.`);
  }

  function answer(isCorrect, played) {
    const { fen, move } = current();
    saveAnswer(progress, progress.get(fen) ?? { repertoireId, fen }, isCorrect,
      { repertoireId, lesson: lesson.title, fen, played, expected: [move.san] });
  }

  function endLine() {
    const moves = lines[index].map((s) => s.move.san);
    const clean = !lines[index].some((s) => failed.has(s.fen) || noCredit.has(s.fen));
    recordLine(lineKey(`r${repertoireId}`, lesson.startFen, moves), clean);
    board.show(game, false);
    hintButton.hidden = true;
    const done = index === lines.length - 1;
    status.textContent = done
      ? `Урок пройден! Позиций с ошибками: ${failed.size}` : 'Ветка пройдена';
    button.textContent = done ? 'Пройти ещё раз' : 'Следующая ветка';
    button.hidden = false;
    button.onclick = () => {
      index = done ? 0 : index + 1;
      if (done) { failed.clear(); noCredit.clear(); }
      startLine();
    };
  }

  // после подсказки позиция не засчитывается, но и не считается ошибкой
  hintButton.onclick = () => { noCredit.add(current().fen); showHint(); };

  startLine();
  return () => { clearTimeout(timer); board.destroy(); };
}
