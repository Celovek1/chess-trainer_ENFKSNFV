import * as db from '../db.js';
import { askConfirm, openDialog } from '../dialog.js';
import { gear, openMenu } from '../menu.js';
import { allLines, repertoireLines, countSelect } from '../linestore.js';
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

const report = ({ warnings }) => {
  if (warnings.length) {
    alert(`Файл загружен, но есть замечания:\n\n${warnings.slice(0, 10).join('\n')}`);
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
  const [repertoire, lessons, all] = await Promise.all(
    [db.getRepertoire(id), db.getLessons(id), allLines()]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setTitle(repertoire.name);
  const lines = repertoireLines(all, id);
  const learned = lines.filter((l) => l.record?.step > 0).length;
  const due = lines.filter((l) => l.record && l.record.due <= Date.now()).length;
  screen.innerHTML = `<div class="pad">
    <div class="row2"><p>Вы играете за: ${colorName(repertoire.color)}</p>${gear('', 'Настройки репертуара')}</div>
    <section class="box"><h2>Выучено ${learned} из ${lines.length} линий</h2>
      <progress aria-label="Выучено" value="${learned}" max="${lines.length || 1}"></progress>
      ${lines.length ? `<small>К повторению по сроку: ${due}</small><button class="btn primary repeat">Повторить линии</button>`
        : '<p>Линий пока нет. Добавьте их через настройки ⚙.</p>'}</section>
    <a class="btn" href="#stats/${id}">Статистика</a>
    <button class="btn export">Сохранить в PGN (для generate.py)</button>
    <label class="btn">Обновить из PGN<input type="file" accept=".pgn" hidden></label></div>`;

  const refresh = () => { if (isActive()) showOne(screen, isActive, id, setTitle); };
  const repeat = screen.querySelector('.repeat');
  if (repeat) repeat.onclick = async () => {
    const { box, result } = openDialog('Повторение линий', `${countSelect(lines.length)}
      <div class="pair"><button type="button" class="btn cancel">Отмена</button><button class="btn primary" value="ok">Начать</button></div>`, 'bottom setup');
    box.querySelector('.cancel').onclick = () => box.close();
    if (await result === 'ok') location.hash = `drill/r/${box.querySelector('.count').value}/${id}`;
  };
  const fromCourse = async () => {
    const { addFromCourse } = await import('../fromcourse.js');
    try {
      if (await addFromCourse(repertoire, lessons)) refresh();
    } catch (error) {
      console.error(error);
      alert('Не удалось добавить линии.');
    }
  };
  const dropCourse = async () => {
    if (!await askConfirm('Убрать линии из курсов?', 'Линии, добавленные из курсов, исчезнут из репертуара. Сами курсы не изменятся.', 'Убрать')) return;
    await db.saveRepertoire(repertoire, lessons.filter((l) => !l.source));
    refresh();
  };
  const remove = async () => {
    if (!await askConfirm('Удалить репертуар?', `«${repertoire.name}» будет удалён вместе с прогрессом.`)) return;
    await db.deleteRepertoire(id);
    location.replace('#repertoires');
  };
  screen.querySelector('.gear').onclick = () => openMenu([
    ['Добавить ветки на доске', () => { location.hash = `build/${id}`; }],
    ['Добавить линии из курса', fromCourse],
    ...(lessons.some((l) => l.source) ? [['Убрать добавленное из курсов', dropCourse]] : []),
    ['Удалить репертуар', remove, true]], 'Настройки репертуара');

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
}
