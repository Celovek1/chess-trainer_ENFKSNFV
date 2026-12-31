import * as db from '../db.js';
import { askConfirm } from '../dialog.js';
import { buildLessons } from '../pgn.js';
import { loadSummaries, card } from './home.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const colorName = (c) => (c === 'white' ? 'белые' : 'чёрные');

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
    ${list.map((r) => card(r, `rep/${r.id}`)).join('')
      || '<p>Репертуаров пока нет. Создайте первый из PGN-файла.</p>'}
    <a class="btn primary" href="#new">Создать</a></div>`;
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
    <button class="btn primary">Создать репертуар</button></form>`;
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
    <p>Вы играете за: ${colorName(repertoire.color)}</p>
    ${lessons.map((l) => {
      const mine = Object.keys(l.positions)
        .filter((fen) => fen.split(' ')[1] === repertoire.color[0]);
      const done = mine.filter((fen) => learned.has(fen)).length;
      return `<a class="btn item" href="#train/${id}/${l.id}"><b>${esc(l.title)}</b>
        <small>выучено ${done} из ${mine.length} позиций</small>
        <progress value="${done}" max="${mine.length || 1}"></progress></a>`;
    }).join('')}
    <a class="btn primary" href="#review/${id}">Повторить позиции</a>
    <a class="btn" href="#stats/${id}">Статистика</a>
    <a class="btn" href="#build/${id}">Добавить ветки на доске</a>
    <button class="btn from-course">Добавить линии из курса</button>
    ${lessons.some((l) => l.source) ? '<button class="btn drop-course">Убрать добавленное из курсов</button>' : ''}
    <button class="btn export">Сохранить в PGN (для generate.py)</button>
    <label class="btn">Обновить из PGN<input type="file" accept=".pgn" hidden></label>
    <button class="btn danger">Удалить репертуар</button></div>`;

  const refresh = () => { if (isActive()) showOne(screen, isActive, id, setTitle); };
  screen.querySelector('.from-course').onclick = async () => {
    const { addFromCourse } = await import('../fromcourse.js');
    try {
      if (await addFromCourse(repertoire, lessons)) refresh();
    } catch (error) {
      console.error(error);
      alert('Не удалось добавить линии.');
    }
  };
  const drop = screen.querySelector('.drop-course');
  if (drop) drop.onclick = async () => {
    if (!await askConfirm('Убрать линии из курсов?', 'Уроки, добавленные из курсов, исчезнут из репертуара. Сами курсы не изменятся.', 'Убрать')) return;
    await db.saveRepertoire(repertoire, lessons.filter((l) => !l.source));
    refresh();
  };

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
      // «Мои ветки» и уроки из курсов при обновлении остаются
      await db.saveRepertoire(repertoire,
        [...result.lessons, ...lessons.filter((l) => l.builder || l.source)]);
      report(result);
      if (isActive()) showOne(screen, isActive, id, setTitle);
    } catch (error) {
      alert(error.message);
      e.target.value = '';
    }
  };
  screen.querySelector('.danger').onclick = async () => {
    if (!await askConfirm('Удалить репертуар?', `«${repertoire.name}» будет удалён вместе с прогрессом.`)) return;
    await db.deleteRepertoire(id);
    location.replace('#repertoires');
  };
}
