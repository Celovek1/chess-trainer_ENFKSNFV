// Обмен курсами: в файле только содержимое курса, без вашего прогресса.
import { openDialog, esc } from './dialog.js';
import * as db from './db.js';

function clearProgress(course) {
  for (const lesson of course.chapters.flatMap((c) => c.lessons)) {
    delete lesson.done;
    delete lesson.playedAt;
    lesson.lines.forEach((l) => { delete l.learned; delete l.practiced; delete l.learnedAt; });
  }
}

export function exportCourse(course) {
  const { id, ...data } = structuredClone(course);
  clearProgress(data);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ app: 'chess-trainer-course', course: data })]));
  link.download = `${course.name.replace(/[\\/:*?"<>|]/g, '_')}.course.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const askUpdate = async (name) => (await openDialog('Такой курс уже есть', `<p>${esc(`Обновить курс «${name}», сохранив прогресс, или добавить копию?`)}</p>
  <div class="pair"><button class="btn" value="">Добавить копию</button><button class="btn primary" value="ok">Обновить</button></div>`).result) === 'ok';

// Возвращает id добавленного или обновлённого курса.
export async function importCourse(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (data?.app !== 'chess-trainer-course' || !db.isCourse(data.course)) {
    throw new Error('Это не файл курса.');
  }
  const { id, ...course } = data.course;
  clearProgress(course);
  course.chapters.forEach((ch) => ch.lessons.forEach((l) => { l.comments ??= {}; }));

  const old = (await db.getCourses()).find((c) => c.name === course.name && c.color === course.color);
  if (old && await askUpdate(course.name)) {
    course.id = old.id;
    // отметки переносим на те же самые линии
    const id = (l) => l.start + l.moves.join(' ');
    const before = new Map(old.chapters.flatMap((c) => c.lessons).flatMap((l) => l.lines).map((l) => [id(l), l]));
    for (const line of course.chapters.flatMap((c) => c.lessons).flatMap((l) => l.lines)) {
      const { learned, practiced, learnedAt } = before.get(id(line)) ?? {};
      Object.assign(line, { learned, practiced, learnedAt });
    }
  }
  return db.saveCourse(course);
}
