// Разбор своих партий с lichess: где партия вышла из курсов.
import * as db from '../db.js';
import { Chess } from '../../vendor/chess.js';
import { key, movesByPosition } from './common.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NICK = 'chess-trainer:nick';

export function analyse(games, courses, nick) {
  const books = courses.map((course) => ({ course,
    map: movesByPosition(course.chapters.flatMap((ch) => ch.lessons).flatMap((l) => l.lines)) }));
  const found = new Map();
  let checked = 0;
  for (const g of games) {
    if (g.variant !== 'standard' || !g.moves) continue;
    const color = g.players.white.user?.name.toLowerCase() === nick.toLowerCase() ? 'white' : 'black';
    const sans = g.moves.split(' ');
    let best;
    for (const book of books.filter((b) => b.course.color === color)) {
      const game = new Chess();
      let ply = 0;
      while (ply < sans.length && book.map.get(key(game))?.has(sans[ply])) game.move(sans[ply++]);
      if (!best || ply > best.ply) best = { book, ply, fen: key(game), game };
    }
    if (!best) continue;
    checked++;
    const expected = best.book.map.get(best.fen);
    if (!expected || best.ply >= sans.length) continue; // курс кончился или партия
    const mine = (best.game.turn() === 'w' ? 'white' : 'black') === color;
    const id = `${best.book.course.id} ${best.fen} ${sans[best.ply]}`;
    const old = found.get(id);
    found.set(id, { course: best.book.course, fen: best.fen, mine, played: sans[best.ply],
      expected: [...expected], path: sans.slice(0, best.ply), url: `https://lichess.org/${g.id}`,
      count: (old?.count ?? 0) + 1 });
  }
  return { checked, list: [...found.values()].sort((a, b) => b.count - a.count) };
}

// первый урок курса, линии которого проходят через позицию
function lessonAt(course, fen) {
  for (const [c, chapter] of course.chapters.entries()) {
    for (const [n, lesson] of chapter.lessons.entries()) {
      if (movesByPosition(lesson.lines).has(fen)) return `${course.id}/${c}/${n}`;
    }
  }
}

export async function showGames(screen) {
  screen.innerHTML = `<div class="pad"><label>Ваш ник на lichess<input class="nick"></label>
    <button class="btn primary">Разобрать последние 50 партий</button><div class="result"></div></div>`;
  const [input, button, result] = ['.nick', 'button', '.result'].map((s) => screen.querySelector(s));
  input.value = localStorage.getItem(NICK) ?? '';
  button.onclick = async () => {
    const nick = input.value.trim();
    if (!nick) return;
    localStorage.setItem(NICK, nick);
    button.disabled = true;
    result.textContent = 'Загружаю…';
    try {
      const res = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(nick)}?max=50`,
        { headers: { Accept: 'application/x-ndjson' } });
      if (!res.ok) throw new Error(res.status === 404 ? 'такого игрока нет' : `lichess ответил ${res.status}`);
      const games = (await res.text()).split('\n').filter(Boolean).map((row) => JSON.parse(row));
      const { checked, list } = analyse(games, await db.getCourses(), nick);
      result.innerHTML = `<p>Сверено партий: ${checked}</p>${list.map((d, i) => `<div class="panel item">
        <b>${d.mine ? `Вы сыграли ${esc(d.played)} вместо ${esc(d.expected.join(' / '))}`
          : `Нет ответа на ${esc(d.played)}`} (×${d.count})</b>
        <small>${esc(d.course.name)}: ${esc(d.path.join(' ') || 'начало')} ·
          <a href="${esc(d.url)}" target="_blank" rel="noopener">партия</a></small>
        <button class="btn" data-i="${i}">${d.mine ? 'Повторить эти линии' : 'Добавить ответ'}</button></div>`).join('')
        || '<p>Отклонений от курсов не найдено.</p>'}`;
      result.onclick = (e) => {
        const d = list[e.target.dataset.i];
        if (!d) return;
        if (d.mine) {
          sessionStorage.setItem('fen', d.fen);
          location.hash = `drill/g/0/${d.course.id}`;
          return;
        }
        const at = lessonAt(d.course, d.fen);
        if (!at) return alert('Не нашёл урок с этой позицией.');
        sessionStorage.setItem('draft', JSON.stringify([...d.path, d.played]));
        location.hash = `add/${at}`;
      };
    } catch (error) {
      result.textContent = `Не получилось: ${error.message}`;
    }
    button.disabled = false;
  };
}
