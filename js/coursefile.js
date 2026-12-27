// Обмен курсами: в файле только содержимое курса, без вашего прогресса.
import * as db from './db.js';

export function exportCourse(course) {
  const { id, ...data } = structuredClone(course);
  data.chapters.forEach((ch) => ch.lessons.forEach((l) => { l.done = 0; }));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ app: 'chess-trainer-course', course: data })]));
  link.download = `${course.name.replace(/[\\/:*?"<>|]/g, '_')}.course.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const isCourse = (c) => typeof c?.name === 'string' && ['white', 'black'].includes(c.color)
  && Array.isArray(c.chapters) && c.chapters.every((ch) => typeof ch.title === 'string'
  && Array.isArray(ch.lessons) && ch.lessons.every((l) => typeof l.title === 'string'
  && Array.isArray(l.lines) && l.lines.every((x) => typeof x.start === 'string' && Array.isArray(x.moves))));

// Возвращает id добавленного или обновлённого курса.
export async function importCourse(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (data?.app !== 'chess-trainer-course' || !isCourse(data.course)) {
    throw new Error('Это не файл курса.');
  }
  const { id, ...course } = data.course;
  course.chapters.forEach((ch) => ch.lessons.forEach((l) => { l.done = 0; l.comments ??= {}; }));

  const old = (await db.getCourses()).find((c) => c.name === course.name && c.color === course.color);
  if (old && confirm(`Курс «${course.name}» уже есть. Обновить его, сохранив прогресс?\n`
    + 'ОК — обновить, Отмена — добавить как копию.')) {
    course.id = old.id;
    // у неизменившихся уроков оставляем пройденные шаги
    for (const chapter of course.chapters) {
      const oldChapter = old.chapters.find((c) => c.title === chapter.title);
      for (const lesson of chapter.lessons) {
        const before = oldChapter?.lessons.find((l) => l.title === lesson.title);
        const moves = (l) => JSON.stringify(l.lines.map((x) => [x.start, x.moves]));
        if (before && moves(before) === moves(lesson)) lesson.done = before.done;
      }
    }
  }
  return db.saveCourse(course);
}
