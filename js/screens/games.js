// Разбор своих партий с lichess: где партия вышла из курсов.
import * as db from '../db.js';
import { Chess } from '../../vendor/chess.js';
import { key, movesByPosition } from './common.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NICK = 'chess-trainer:nick';
const CACHE = 'chess-trainer:games-result';

export function analyse(games, courses, nick) {
  const books = courses.map((course) => ({ course,
    map: movesByPosition(course.chapters.flatMap((ch) => ch.lessons).flatMap((l) => l.lines)) }));
  const found = new Map();
  let checked = 0;
  for (const g of games) {
    if (g.variant !== 'standard' || !g.moves) continue;
    const color = g.players.white.user?.name.toLowerCase() === nick.toLowerCase() ? 'white' : 'black';
    const colorBooks = books.filter((b) => b.course.color === color);
    if (!colorBooks.length) continue;
    checked++;
    const sans = g.moves.split(' ');
    const variants = [];
    for (const book of colorBooks) {
      const game = new Chess();
      let ply = 0;
      while (ply < sans.length && book.map.get(key(game))?.has(sans[ply])) game.move(sans[ply++]);
      const fen = key(game);
      const expected = book.map.get(fen);
      if (ply < sans.length && expected?.size) variants.push({ book, ply, fen, game, expected });
    }
    let best;
    for (const variant of variants) if (!best || variant.ply > best.ply) best = variant;
    if (!best) continue; // партия закончилась или все курсы в этой позиции закончились
    const mine = (best.game.turn() === 'w' ? 'white' : 'black') === color;
    const id = `${best.book.course.id} ${best.fen} ${sans[best.ply]}`;
    const old = found.get(id);
    found.set(id, { course: best.book.course, fen: best.fen, mine, played: sans[best.ply],
      expected: [...best.expected], path: sans.slice(0, best.ply), url: `https://lichess.org/${g.id}`,
      count: (old?.count ?? 0) + 1 });
  }
  return { checked, list: [...found.values()].sort((a, b) => b.count - a.count) };
}

// урок курса, линии которого проходят через позицию; если таких несколько,
// выбираем лучше всего совпадающий с путём партии
function lessonAt(course, fen, path = []) {
  const positions = [key(new Chess())];
  const probe = new Chess();
  for (const san of path) {
    try { probe.move(san); } catch { break; }
    positions.push(key(probe));
  }
  let best = null, bestAt = -1, fallback = null;
  for (const [c, chapter] of course.chapters.entries()) {
    for (const [n, lesson] of chapter.lessons.entries()) {
      const map = movesByPosition(lesson.lines);
      if (!map.has(fen)) continue;
      const link = `${course.id}/${c}/${n}`;
      fallback ??= link;
      // ищем старт линии на пути партии, от которого урок доводит до fen
      for (const line of lesson.lines) {
        let startKey;
        try { startKey = key(new Chess(line.start)); } catch { continue; }
        for (let k = positions.length - 1; k > bestAt; k--) {
          if (positions[k] !== startKey) continue;
          const game = new Chess(line.start);
          let ok = true;
          for (const san of path.slice(k)) {
            if (!map.get(key(game))?.has(san)) { ok = false; break; }
            try { game.move(san); } catch { ok = false; break; }
          }
          if (ok) { best = link; bestAt = k; break; }
        }
      }
    }
  }
  return best ?? fallback ?? undefined;
}

function readCache() {
  try {
    const data = JSON.parse(sessionStorage.getItem(CACHE) ?? 'null');
    return data && Array.isArray(data.list) ? data : null;
  } catch { return null; }
}

export async function showGames(screen) {
  screen.innerHTML = `<div class="pad"><label>Ваш ник на lichess<input class="nick"></label>
    <button class="btn primary">Разобрать последние 50 партий</button><div class="result"></div></div>`;
  const [input, button, result] = ['.nick', 'button', '.result'].map((s) => screen.querySelector(s));
  input.value = localStorage.getItem(NICK) ?? '';
  let list = [];
  const render = ({ checked, list: items }) => {
    list = items;
    result.innerHTML = `<p>Сверено партий: ${checked}</p>${list.map((d, i) => `<div class="panel item">
      <b>${d.mine ? `Вы сыграли ${esc(d.played)} вместо ${esc(d.expected.join(' / '))}`
        : `Нет ответа на ${esc(d.played)}`} (×${d.count})</b>
      <small>${esc(d.courseName)}: ${esc(d.path.join(' ') || 'начало')} ·
        <a href="${esc(d.url)}" target="_blank" rel="noopener">партия</a></small>
      <button class="btn" data-i="${i}">${d.mine ? 'Повторить эти линии' : 'Добавить ответ'}</button></div>`).join('')
      || '<p>Отклонений от курсов не найдено.</p>'}`;
  };
  result.onclick = async (e) => {
    const d = list[e.target.dataset.i];
    if (!d) return;
    if (d.mine) {
      sessionStorage.setItem('fen', d.fen);
      location.hash = `drill/g/0/${d.courseId}`;
      return;
    }
    const course = await db.getCourse(d.courseId);
    if (!course) return alert('Курс не найден.');
    const at = lessonAt(course, d.fen, d.path);
    if (!at) return alert('Не нашёл урок с этой позицией.');
    sessionStorage.setItem('draft', JSON.stringify([...d.path, d.played]));
    location.hash = `add/${at}`;
  };
  const cached = readCache();
  if (cached && cached.nick === input.value) render(cached);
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
      const { checked, list: found } = analyse(games, await db.getCourses(), nick);
      const data = { nick, checked, list: found.map((d) => ({
        courseId: d.course.id, courseName: d.course.name, fen: d.fen, mine: d.mine, played: d.played,
        expected: d.expected, path: d.path, url: d.url, count: d.count })) };
      try { sessionStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* переполнение кэша не мешает показу */ }
      render(data);
    } catch (error) {
      result.textContent = `Не получилось: ${error.message}`;
    }
    button.disabled = false;
  };
}
