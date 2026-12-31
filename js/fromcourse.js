// Перенос линий из курса в репертуар: каждый урок курса становится уроком репертуара.
import * as db from './db.js';
import { openDialog, esc } from './dialog.js';
import { Chess } from '../vendor/chess.js';
import { key } from './screens/common.js';

// Из выбранных уроков курса делает уроки репертуара (отдельный на каждую начальную позицию).
export function toLessons(courseId, picked) {
  const result = new Map();
  for (const { chapter, lesson } of picked) {
    for (const line of lesson.lines) {
      const source = JSON.stringify([courseId, chapter.title, lesson.title, line.start]);
      const target = result.get(source) ?? { title: lesson.title, source, startFen: line.start,
        positions: {}, comments: { ...lesson.comments }, arrows: { ...lesson.arrows } };
      const game = new Chess(line.start);
      for (const san of line.moves) {
        const list = (target.positions[key(game)] ??= []);
        const move = game.move(san);
        if (!list.includes(move.san)) list.push(move.san);
      }
      if (line.moves.length) result.set(source, target);
    }
  }
  return [...result.values()];
}

// Возвращает true, если репертуар изменился.
export async function addFromCourse(repertoire, lessons) {
  const courses = (await db.getCourses()).filter((c) => c.color === repertoire.color);
  if (!courses.length) {
    alert(`Нет курсов за ${repertoire.color === 'white' ? 'белых' : 'чёрных'}. Добавить можно только линии своего цвета.`);
    return false;
  }
  const { box, result } = openDialog('Линии из курса', `
    <label>Курс<select class="course">${courses.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join('')}</select></label>
    <div class="lessons"></div>
    <div class="pair"><button type="button" class="btn cancel">Отмена</button><button class="btn primary" value="ok">Добавить</button></div>`, 'bottom setup');
  const select = box.querySelector('.course');
  let all = [];
  const draw = () => {
    all = courses[select.value].chapters.flatMap((chapter) => chapter.lessons
      .filter((lesson) => lesson.lines.length).map((lesson) => ({ chapter, lesson })));
    box.querySelector('.lessons').innerHTML = all.map(({ chapter, lesson }, i) => `<label class="btn toggle">
      <span>${esc(lesson.title)}<small>${esc(chapter.title)} · линий: ${lesson.lines.length}</small></span>
      <input type="checkbox" value="${i}" checked></label>`).join('') || '<p>В этом курсе пока нет линий.</p>';
  };
  select.onchange = draw;
  box.querySelector('.cancel').onclick = () => box.close();
  draw();
  if (await result !== 'ok') return false;
  const picked = [...box.querySelectorAll('.lessons input:checked')].map((input) => all[input.value]);
  let added;
  try {
    added = toLessons(courses[select.value].id, picked);
  } catch {
    alert('В курсе есть линия с недопустимым ходом, добавить не удалось.');
    return false;
  }
  if (!added.length) return false;
  // повторное добавление того же урока заменяет его, а не создаёт копию
  const sources = new Set(added.map((l) => l.source));
  await db.saveRepertoire(repertoire, [...lessons.filter((l) => !sources.has(l.source)), ...added]);
  return true;
}
