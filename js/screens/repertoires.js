import * as db from '../db.js';
import { buildLessons } from '../pgn.js';
import { loadSummaries, card } from './home.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (name, cls = '') =>
  `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const colorName = (c) => (c === 'white' ? 'белые' : 'чёрные');
const pct = (done, total) => (total ? Math.round((100 * done) / total) : 0);
const pbar = (p) => `<span class="pbar" aria-hidden="true"><i style="width:${p}%"></i></span>`;

async function readPgn(file) {
  const { Chess } = await import('../../vendor/chess.js');
  const result = buildLessons(await file.text(), Chess);
  if (!result.lessons.length) {
    throw new Error(['В файле не найдено ни одной линии.', ...result.warnings].join('\n'));
  }
  return result;
}

const report = ({ lessons, warnings }) => {
  if (warnings.length) {
    alert(`Загружено уроков: ${lessons.length}\n\n${warnings.slice(0, 10).join('\n')}`);
  }
};

export async function showList(screen, isActive) {
  const list = await loadSummaries();
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">
    ${list.length ? list.map((r) => card(r, `rep/${r.id}`)).join('')
      : '<p class="empty">Репертуаров пока нет. Создайте первый из PGN-файла.</p>'}
    <a class="btn primary big" href="#new">Создать</a></div>`;
}

export function showNew(screen) {
  screen.innerHTML = `<form class="pad">
    <label>Название <input name="name" required maxlength="60"></label>
    <label>Ваш цвет <select name="color">
      <option value="white">Белые</option><option value="black">Чёрные</option>
    </select></label>
    <label>PGN-файл (можно без него: соберёте ходами)
      <input name="file" type="file" accept=".pgn"></label>
    <p class="error"></p>
    <button class="btn primary big">Создать репертуар</button></form>`;
  const form = screen.querySelector('form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const { name, color, file } = form.elements;
      const result = file.files[0]
        ? await readPgn(file.files[0]) : { lessons: [], warnings: [] };
      const id = await db.saveRepertoire(
        { name: name.value.trim() || 'Без названия', color: color.value }, result.lessons);
      report(result);
      location.replace(file.files[0] ? `#rep/${id}` : `#build/${id}`);
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
      button.disabled = false;
    }
  };
}

export async function showOne(screen, isActive, id, setTitle) {
  const [repertoire, lessons, progress] = await Promise.all(
    [db.getRepertoire(id), db.getLessons(id), db.getProgress(id)]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setTitle(repertoire.name);
  const learned = new Set(progress.filter((p) => p.step > 0).map((p) => p.fen));
  screen.innerHTML = `<div class="pad">
    <p class="rep-color">Вы играете за: <b>${colorName(repertoire.color)}</b></p>
    ${lessons.length ? `<div class="rows">${lessons.map((l, n) => {
      const mine = Object.keys(l.positions)
        .filter((fen) => fen.split(' ')[1] === repertoire.color[0]);
      const done = mine.filter((fen) => learned.has(fen)).length;
      const complete = mine.length > 0 && done === mine.length;
      return `<a class="lrow" href="#train/${id}/${l.id}">
        <i class="lidx ${complete ? 'done' : ''}">${complete ? icon('check') : n + 1}</i>
        <span class="lbody"><b>${esc(l.title)}</b>
          <small>выучено ${done} из ${mine.length} позиций</small>
          ${pbar(pct(done, mine.length))}</span>
        ${icon('chevron-right', 'chev')}</a>`;
    }).join('')}</div>` : ''}
    <a class="btn primary big" href="#review/${id}">Повторить позиции</a>
    <a class="btn" href="#stats/${id}">Статистика</a>
    <a class="btn" href="#build/${id}">Добавить ветки на доске</a>
    <button class="btn export">Сохранить в PGN (для generate.py)</button>
    <label class="btn">Обновить из PGN<input type="file" accept=".pgn" hidden></label>
    <button class="btn danger">Удалить репертуар</button></div>`;

  screen.querySelector('.export').onclick = async () => {
    const { repertoireToPgn } = await import('../pgnexport.js');
    const pgn = repertoireToPgn(repertoire.name, lessons);
    if (!pgn) return alert('В репертуаре пока нет ходов.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn' }));
    link.download = 'base.pgn'; // это имя ждёт generate.py
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  screen.querySelector('input').onchange = async (e) => {
    try {
      const result = await readPgn(e.target.files[0]);
      // «Мои ветки» из конструктора при обновлении остаются
      await db.saveRepertoire(repertoire,
        [...result.lessons, ...lessons.filter((l) => l.builder)]);
      report(result);
      if (isActive()) showOne(screen, isActive, id, setTitle);
    } catch (error) {
      alert(error.message);
      e.target.value = '';
    }
  };
  screen.querySelector('.danger').onclick = async () => {
    if (!confirm(`Удалить «${repertoire.name}» вместе с прогрессом?`)) return;
    await db.deleteRepertoire(id);
    location.replace('#repertoires');
  };
}
