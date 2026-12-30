// Добавление линии в урок ходами на доске.
import * as db from '../db.js';
import { askText } from '../dialog.js';
import { Chess } from '../../vendor/chess.js';
import { key, createTrainBoard } from './common.js';

// Ставит позицию урока на самый поздний старт, от которого черновик продолжается без ошибок.
function placeDraft(lesson, draft) {
  const starts = [...new Set(lesson.lines.map((l) => l.start).filter((s) => typeof s === 'string'))];
  const positions = [key(new Chess())]; // ключ позиции после первых k ходов черновика
  const probe = new Chess();
  for (const san of draft) {
    try { probe.move(san); } catch { break; }
    positions.push(key(probe));
  }
  let start = null, skip = 0;
  for (const candidate of starts) {
    let startKey;
    try { startKey = key(new Chess(candidate)); } catch { continue; }
    for (let k = Math.min(positions.length, draft.length) - 1; k >= 0; k--) {
      if (positions[k] !== startKey) continue;
      if (!start || k > skip) { start = candidate; skip = k; }
      break;
    }
  }
  // ни один старт урока не подошёл — черновик из партии начинается с начальной позиции
  if (!start) { start = new Chess().fen(); skip = 0; }
  let game;
  try { game = new Chess(start); } catch { start = new Chess().fen(); game = new Chess(start); skip = 0; }
  let replayError = false;
  for (const san of draft.slice(skip)) {
    try { game.move(san); } catch { replayError = true; break; }
  }
  return { game, start, replayError };
}

export async function showEditor(screen, isActive, id, c, n, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  if (!lesson) return location.replace('#courses');
  // заготовка из разбора партий
  let draft = [];
  try {
    const value = JSON.parse(sessionStorage.getItem('draft') ?? '[]');
    if (Array.isArray(value)) draft = value.filter((san) => typeof san === 'string');
  } catch { /* битый черновик игнорируем */ }
  sessionStorage.removeItem('draft');
  // из разбора партии возвращаемся к списку отклонений
  setHeader('Новая линия', draft.length ? 'games' : `lesson/${id}/${c}/${n}`);
  screen.innerHTML = `<div class="board"></div><p class="moves"></p><p class="status comment"></p>
    <div class="pad"><div class="pair"><button class="btn undo">Назад</button><button class="btn reset">Сначала</button></div>
    <button class="btn note">Комментарий к позиции</button><button class="btn primary save">Сохранить линию</button>
    <p class="status main"></p></div>`;
  const $ = (s) => screen.querySelector(s);
  const { game, start: startFen, replayError } = placeDraft(lesson, draft);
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
    const text = await askText('Комментарий', lesson.comments[key(game)] ?? '', true);
    if (text === null) return;
    lesson.comments[key(game)] = text.trim();
    await db.saveCourse(course);
    render();
  };
  $('.save').onclick = async () => {
    const moves = game.history();
    if (!moves.length) return;
    const starts = (a, b) => b.every((m, i) => a[i] === m);
    if (lesson.lines.some((l) => l.start === startFen && starts(l.moves, moves))) {
      $('.main').textContent = 'Такая линия уже есть.';
      return;
    }
    // продолжение существующей линии заменяет её
    const short = lesson.lines.find((l) => l.start === startFen && starts(moves, l.moves));
    if (short) Object.assign(short, { moves, learned: false, practiced: false });
    else lesson.lines.push({ start: startFen, moves });
    await db.saveCourse(course);
    $('.main').textContent = short ? 'Линия продлена.' : 'Линия добавлена.';
  };
  render();
  if (replayError) $('.main').textContent = 'Не удалось перенести партию в линию.';
  return () => board.destroy();
}
