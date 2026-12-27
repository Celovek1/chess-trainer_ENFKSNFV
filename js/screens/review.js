// Интервальные повторения: позиции из всех уроков, у которых подошёл срок.
import * as db from '../db.js';
import { buildLines } from '../variations.js';
import { Chess } from '../../vendor/chess.js';
import { key, load, buildGraph, createTrainBoard, sameMove, saveAnswer } from './common.js';
import { play } from '../sound.js';

export async function showReview(screen, isActive, repertoireId, setHeader) {
  const [repertoire, lessons, records] = await Promise.all([
    db.getRepertoire(repertoireId), db.getLessons(repertoireId), db.getProgress(repertoireId)]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setHeader('Повторения', `rep/${repertoireId}`);

  const graph = {};
  const titles = {};
  const before = {}; // откуда пришли в позицию: чтобы показать ход соперника
  for (const lesson of lessons) {
    buildGraph(lesson.positions, graph);
    for (const fen of Object.keys(lesson.positions)) titles[fen] ??= lesson.title;
    const own = buildGraph(lesson.positions);
    for (const line of buildLines(own, key(new Chess(lesson.startFen)))) {
      for (const { fen, move } of line) before[move.next] ??= { fen, san: move.san };
    }
  }

  const progress = new Map(records.map((r) => [r.fen, r]));
  const queue = records.filter((r) => graph[r.fen] && r.due <= Date.now())
    .sort((a, b) => a.due - b.due || Math.random() - 0.5);

  if (!queue.length) {
    screen.innerHTML = `<p class="pad">Сейчас повторять нечего. Новые позиции
      появятся здесь после тренировки уроков.</p>`;
    return;
  }

  screen.innerHTML = `<p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p>
    <div class="pad"><button class="btn hint">Подсказка</button><button class="btn primary" hidden></button></div>`;
  const [lineText, status, button] =
    ['.line', '.main', '.primary'].map((s) => screen.querySelector(s));
  const board = createTrainBoard(screen, repertoire.color, onUserMove);
  let index = 0, errors = 0, failed, hinted, level, ready, game, fen, timer;
  const hintButton = screen.querySelector('.hint');

  function next() {
    fen = queue[index].fen;
    failed = false;
    hinted = false;
    level = 0;
    ready = !before[fen];
    hintButton.hidden = true;
    lineText.textContent = `${index + 1} из ${queue.length} · ${titles[fen]}`;
    status.textContent = 'Ваш ход';
    const prev = before[fen];
    game = load(prev?.fen ?? fen);
    board.show(game, !prev);
    if (prev) {
      timer = setTimeout(() => {
        game.move(prev.san);
        ready = true;
        hintButton.hidden = false;
        board.show(game, true);
      }, 500);
    } else hintButton.hidden = false;
  }

  function onUserMove(played) {
    const moves = graph[fen];
    if (!moves.some((m) => sameMove(played, m))) {
      if (!failed) {
        failed = true;
        errors++;
        saveAnswer(progress, progress.get(fen), false, { repertoireId,
          lesson: titles[fen], fen, played: played.san, expected: moves.map((m) => m.san) });
      }
      play('error');
      showHint('Ошибка. ');
      return;
    }
    ready = false;
    hintButton.hidden = true;
    if (!failed && !hinted) saveAnswer(progress, progress.get(fen), true);
    game.move(played);
    board.show(game, false);
    status.textContent = 'Верно!';
    timer = setTimeout(() => {
      if (++index < queue.length) return next();
      status.textContent = `Готово! Повторено: ${queue.length}, с ошибками: ${errors}`;
      if (errors) {
        button.textContent = 'Повторить ошибки';
        button.hidden = false;
        button.onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    }, 700);
  }

  function showHint(prefix = '') {
    const moves = graph[fen];
    level = Math.min(level + 1, 2);
    board.show(game, true, { moves, level });
    status.textContent = prefix + (level === 1 ? 'Ходит подсвеченная фигура.'
      : `Нужно: ${moves.map((m) => m.san).join(' или ')}.`);
  }
  hintButton.onclick = () => { if (ready) { hinted = true; showHint(); } else hintButton.hidden = true; };

  next();
  return () => { clearTimeout(timer); board.destroy(); };
}
