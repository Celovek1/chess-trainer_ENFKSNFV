// Добавление линии в урок ходами на доске.
import * as db from '../db.js';
import { Chess } from '../../vendor/chess.js';
import { key, createTrainBoard } from './common.js';

export async function showEditor(screen, isActive, id, c, n, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  if (!lesson) return location.replace('#courses');
  setHeader('Новая линия', `lesson/${id}/${c}/${n}`);
  screen.innerHTML = `<div class="board"></div><p class="moves"></p><p class="status comment"></p>
    <div class="pad"><div class="pair"><button class="btn undo">Назад</button><button class="btn reset">Сначала</button></div>
    <button class="btn note">Комментарий к позиции</button><button class="btn primary save">Сохранить линию</button>
    <p class="status main"></p></div>`;
  const $ = (s) => screen.querySelector(s);
  const game = new Chess(lesson.lines[0]?.start);
  // заготовка из разбора партий
  const draft = JSON.parse(sessionStorage.getItem('draft') ?? '[]');
  sessionStorage.removeItem('draft');
  draft.forEach((san) => game.move(san));
  const board = createTrainBoard(screen, course.color, (m) => { game.move(m.san); render(); });
  function render() {
    board.show(game, 'any');
    $('.moves').textContent = game.history().join(' ');
    $('.comment').textContent = lesson.comments[key(game)] ?? '';
    $('.main').textContent = '';
  }
  $('.undo').onclick = () => { game.undo(); render(); };
  $('.reset').onclick = () => { while (game.undo()); render(); };
  $('.note').onclick = async () => {
    const text = prompt('Комментарий', lesson.comments[key(game)] ?? '');
    if (text === null) return;
    lesson.comments[key(game)] = text.trim();
    await db.saveCourse(course);
    render();
  };
  $('.save').onclick = async () => {
    const moves = game.history();
    if (!moves.length) return;
    const start = lesson.lines[0]?.start ?? new Chess().fen();
    const starts = (a, b) => b.every((m, i) => a[i] === m);
    if (lesson.lines.some((l) => l.start === start && starts(l.moves, moves))) {
      $('.main').textContent = 'Такая линия уже есть.';
      return;
    }
    // продолжение существующей линии заменяет её
    const short = lesson.lines.find((l) => l.start === start && starts(moves, l.moves));
    if (short) Object.assign(short, { moves, learned: false, practiced: false });
    else lesson.lines.push({ start, moves });
    await db.saveCourse(course);
    $('.main').textContent = short ? 'Линия продлена.' : 'Линия добавлена.';
  };
  render();
  return () => board.destroy();
}
