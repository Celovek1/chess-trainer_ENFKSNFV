// Повторение целыми линиями: все линии из репертуаров и курсов и их прогресс.
import { lineNames } from './names.js';
import * as db from './db.js';
import { review } from './srs.js';
import { prefs } from './prefs.js';

export const lineKey = (source, start, moves) => `${source}|${start}|${moves.join(' ')}`;

export async function allLines() {
  const [{ Chess }, { buildLines }, { buildGraph, key }] = await Promise.all([
    import('../vendor/chess.js'), import('./variations.js'), import('./screens/common.js')]);
  const lines = new Map();
  const add = (source, color, start, moves, title, passed = false, shapes = [], comments) => {
    const id = lineKey(source, start, moves);
    lines.set(id, { key: id, color, start, moves, title, passed, shapes, comments });
  };
  for (const r of await db.getRepertoires()) {
    // уроки репертуара объединяются: линии строятся из всех ходов сразу
    const starts = new Map();
    for (const l of await db.getLessons(r.id)) {
      const group = starts.get(l.startFen) ?? { graph: {}, comments: {}, arrows: {} };
      buildGraph(l.positions, group.graph);
      Object.assign(group.comments, l.comments);
      Object.assign(group.arrows, l.arrows);
      starts.set(l.startFen, group);
    }
    for (const [start, { graph, comments, arrows }] of starts) {
      const own = buildLines(graph, key(new Chess(start)))
        .map((line) => ({ start, moves: line.map((s) => s.move.san), end: line.at(-1).move.next }));
      const names = await lineNames(own);
      own.forEach((l, i) => add(`r${r.id}`, r.color, start, l.moves, `${r.name} · ${names[i]}`,
        false, arrows[l.end], comments));
    }
  }
  for (const c of await db.getCourses()) {
    for (const lesson of c.chapters.flatMap((ch) => ch.lessons)) {
      const names = await lineNames(lesson.lines);
      lesson.lines.forEach((l, i) => {
        const game = new Chess(l.start);
        l.moves.forEach((san) => game.move(san));
        add(`c${c.id}`, c.color, l.start, l.moves, `${lesson.title} · ${names[i]}`,
          l.learned, lesson.arrows?.[game.fen().split(' ').slice(0, 4).join(' ')], lesson.comments);
      });
    }
  }
  const records = new Map((await db.getLineRecords()).map((r) => [r.key, r]));
  return [...lines.values()].map((l) => ({ ...l, record: records.get(l.key) }));
}

const day = (shift = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - shift);
  return d.toLocaleDateString('sv'); // ГГГГ-ММ-ДД по местному времени
};

// Линия пройдена самостоятельно: clean = без ошибок и подсказок.
export async function recordLine(id, clean, count = true) {
  const record = (await db.getLineRecords()).find((r) => r.key === id);
  await db.saveLineRecord(review(record ?? { key: id }, clean));
  if (!count) return;
  const days = await db.getDays();
  days[day()] = (days[day()] ?? 0) + 1;
  await db.saveDays(days);
}

// Серия: сколько дней подряд выполнена цель (сегодняшний ещё не обязателен).
export async function dailyStats() {
  const days = await db.getDays();
  const done = (shift) => (days[day(shift)] ?? 0) >= prefs.goal;
  let streak = done(0) ? 1 : 0;
  while (done(streak + (done(0) ? 0 : 1))) streak++;
  return { today: days[day()] ?? 0, streak };
}

export const dueLines = (lines) => lines.filter((l) => l.record && l.record.due <= Date.now())
  .sort((a, b) => a.record.due - b.record.due);
export const hardLines = (lines) => lines.filter((l) => l.record?.wrong)
  .sort((a, b) => b.record.wrong - a.record.wrong).slice(0, 15);

export const shuffle = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
export const learnedLines = (lines) => lines.filter((l) => l.record || l.passed);

// сначала те, чей срок подошёл, потом ближайшие по сроку
export const practiceLines = (lines, count) => learnedLines(lines)
  .sort((a, b) => (a.record?.due ?? 0) - (b.record?.due ?? 0)).slice(0, count);

export const courseLines = (lines, id, count) =>
  shuffle(learnedLines(lines).filter((l) => l.key.startsWith(`c${id}|`))).slice(0, count);

// все линии репертуара: новые и те, чей срок подошёл, идут первыми
export const repertoireLines = (lines, id) => lines.filter((l) => l.key.startsWith(`r${id}|`))
  .sort((a, b) => (a.record?.due ?? 0) - (b.record?.due ?? 0));

export const countSelect = (total) => `<label>Количество линий<select class="count">
  ${[5, 10, 20, 30].filter((n) => n < total).map((n) => `<option>${n}</option>`).join('')}
  <option value="${total}">Все (${total})</option></select></label>`;
