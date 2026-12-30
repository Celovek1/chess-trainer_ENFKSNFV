// Комментарии к ходам одной линии: листаем позиции и правим текст.
import * as db from '../db.js';
import { askText } from '../dialog.js';
import { Chess } from '../../vendor/chess.js';
import { key, createTrainBoard } from './common.js';

export async function showComments(screen, isActive, id, c, n, i, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  const line = lesson?.lines[i];
  if (!line) return location.replace('#courses');
  setHeader('Комментарии к ходам', `lesson/${id}/${c}/${n}`);
  screen.innerHTML = `<p class="status line" aria-live="polite"></p><div class="board"></div>
    <p class="status comment"></p><div class="pad">
    <div class="pair"><button class="btn prev" aria-label="Предыдущий ход">◀</button><button class="btn next" aria-label="Следующий ход">▶</button></div>
    <button class="btn primary edit"></button></div>`;
  const $ = (s) => screen.querySelector(s);
  const board = createTrainBoard(screen, course.color, () => {});
  let at = 0, game;

  function show() {
    game = new Chess(line.start);
    line.moves.slice(0, at).forEach((san) => game.move(san));
    board.show(game, false);
    const text = lesson.comments[key(game)] ?? '';
    $('.comment').textContent = text;
    $('.line').textContent = at ? `Ход ${at} из ${line.moves.length}: ${line.moves[at - 1]}` : 'Начальная позиция линии';
    $('.edit').textContent = text ? 'Изменить комментарий' : 'Добавить комментарий';
    $('.prev').disabled = !at;
    $('.next').disabled = at === line.moves.length;
  }
  $('.prev').onclick = () => { at--; show(); };
  $('.next').onclick = () => { at++; show(); };
  $('.edit').onclick = async () => {
    const fen = key(game);
    const text = await askText('Комментарий к ходу', lesson.comments[fen] ?? '', true);
    if (text === null) return;
    lesson.comments[fen] = text.trim();
    await db.saveCourse(course).catch(() => alert('Не удалось сохранить комментарий.'));
    if (isActive()) show();
  };
  show();
  return () => board.destroy();
}
