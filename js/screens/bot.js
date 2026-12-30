// Партия с компьютером. По выбранным урокам бот ходит только по их веткам.
import * as db from '../db.js';
import { Chess } from '../../vendor/chess.js';
import { analyse } from '../engine.js';
import { key, createTrainBoard, movesByPosition } from './common.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// [умение Stockfish, глубина, доля случайных ходов]
const LEVELS = [[0, 1, .4], [0, 2, .2], [2, 3, 0], [5, 4, 0], [8, 6, 0], [12, 8, 0], [16, 11, 0], [20, 14, 0]];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export async function showBot(screen, isActive) {
  const courses = await db.getCourses();
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad setup"><div class="panel-sheet"><div class="head"><h2>Игра с компьютером</h2><a class="close" href="#" aria-label="Закрыть">×</a></div>
    <fieldset class="chips levels"><legend>Уровень бота</legend>${LEVELS.map((_, i) => `<label><input type="radio" name="level" value="${i}" ${i === 2 ? 'checked' : ''}><span>${i + 1}</span></label>`).join('')}</fieldset>
    <label>Дебют<select class="course"><option value="">Свободная игра</option>${courses.map((c, i) =>
      `<option value="${i}">${esc(c.name)}</option>`).join('')}</select></label>
    <div class="lessons"></div>
    <fieldset class="chips colorRow"><legend>Ваш цвет</legend><label><input type="radio" name="color" value="white" checked><span>Белые</span></label><label><input type="radio" name="color" value="black"><span>Чёрные</span></label></fieldset>
    <button class="btn primary">Начать партию</button></div></div>`;
  const $ = (s) => screen.querySelector(s);
  let lessons = [], board, over = false;
  $('.course').onchange = () => {
    const course = courses[$('.course').value];
    lessons = course ? course.chapters.flatMap((ch) => ch.lessons) : [];
    $('.colorRow').hidden = !!course;
    $('.lessons').innerHTML = lessons.map((l, i) => `<label class="btn toggle">${esc(l.title)}
      <input type="checkbox" value="${i}" checked></label>`).join('');
  };
  $('.btn.primary').onclick = () => {
    const course = courses[$('.course').value];
    const lines = [...screen.querySelectorAll('.lessons input:checked')].flatMap((b) => lessons[b.value].lines);
    if (course && !lines.length) return alert('Выберите хотя бы один урок.');
    play(course?.color ?? $('[name=color]:checked').value, LEVELS[$('[name=level]:checked').value], movesByPosition(lines), lines[0]?.start);
  };

  function play(color, [skill, depth, random], book, start) {
    screen.innerHTML = `<div class="board"></div><p class="status main"></p><p class="moves"></p>
      <div class="pad"><div class="pair"><button class="btn prev">◀</button><button class="btn next">▶</button></div>
      <button class="btn takeback">Вернуть ход</button><button class="btn retry" hidden>Повторить ход бота</button><button class="btn primary end">Закончить и разобрать</button></div>`;
    const [status, movesText, retry, end] = ['.main', '.moves', '.retry', '.end'].map((s) => screen.querySelector(s));
    const game = new Chess(start);
    const first = game.fen();
    const mine = () => (game.turn() === 'w' ? 'white' : 'black') === color;
    const [prev, next, takeback] = ['.prev', '.next', '.takeback'].map((s) => screen.querySelector(s));
    let view = null; // какой ход сейчас смотрим; null — текущая позиция
    let id = 0; // отменяет ход бота, если позиция уже изменилась
    board = createTrainBoard(screen, color, (m) => { game.move(m.san); view = null; turn(); });

    function render() {
      const total = game.history().length;
      let position = game;
      if (view !== null) {
        position = new Chess(first);
        game.history().slice(0, view).forEach((san) => position.move(san));
      }
      board.show(position, view === null && mine() && !game.isGameOver(), { silent: view !== null });
      prev.disabled = (view ?? total) === 0;
      next.disabled = view === null;
      takeback.disabled = !game.history({ verbose: true }).some((m) => m.color === color[0]);
    }
    const go = (step) => {
      const total = game.history().length;
      const n = Math.max(0, (view ?? total) + step);
      view = n >= total ? null : n;
      render();
    };
    prev.onclick = () => go(-1);
    next.onclick = () => go(1);
    takeback.onclick = () => {
      do game.undo(); while (!mine());
      view = null;
      turn();
    };
    end.onclick = () => {
      sessionStorage.setItem('game', JSON.stringify({ start: first, moves: game.history(), color }));
      location.hash = 'analysis';
    };
    async function turn() {
      const current = ++id;
      movesText.textContent = game.history().join(' ');
      retry.hidden = true;
      render();
      if (game.isGameOver()) {
        status.textContent = game.isCheckmate() ? (mine() ? 'Мат. Бот выиграл.' : 'Мат. Вы выиграли!') : 'Ничья.';
        return;
      }
      const known = book.get(key(game));
      const note = !book.size ? '' : known ? ' · по урокам' : ' · ветки закончились';
      status.textContent = (mine() ? 'Ваш ход' : 'Бот думает…') + note;
      if (mine()) return;
      try {
        let move;
        if (known) move = pick([...known]);
        else if (Math.random() < random) move = pick(game.moves());
        else {
          const { best } = await analyse(game.fen(), { depth, skill });
          move = { from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] };
        }
        await new Promise((r) => setTimeout(r, 500));
        if (over || current !== id) return;
        game.move(move);
        turn();
      } catch (error) {
        if (current !== id) return;
        status.textContent = error.message;
        retry.hidden = false;
        retry.onclick = turn;
      }
    }
    turn();
  }
  return () => { over = true; board?.destroy(); };
}
