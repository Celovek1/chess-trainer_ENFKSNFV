// Календарь выполнения цели и рост числа изученных линий по неделям.
import * as db from './db.js';
import { prefs } from './prefs.js';

export async function calendar(courses) {
  const days = await db.getDays();
  const today = new Date();
  const shift = 28 + ((today.getDay() + 6) % 7); // сетка начинается с понедельника, сегодня = start + shift
  const cells = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - shift + i);
    const n = days[d.toLocaleDateString('sv')] ?? 0;
    return `<i class="${n >= prefs.goal ? 'full' : n ? 'part' : ''}${i > shift ? ' future' : ''}"
      title="${d.toLocaleDateString('ru')}: ${n}" aria-label="${d.toLocaleDateString('ru')}: ${n}${n >= prefs.goal ? ', цель выполнена' : ''}" role="img">${d.getDate()}${n >= prefs.goal ? '✓' : ''}</i>`;
  }).join('');
  const learned = courses.flatMap((c) => c.chapters).flatMap((ch) => ch.lessons)
    .flatMap((l) => l.lines).filter((l) => l.learned);
  const now = Date.now(); // без даты изучения старые линии считаем изученными давно — они есть во всех неделях
  const weeks = [4, 3, 2, 1, 0].map((w) => learned.filter((l) => (l.learnedAt ?? 0) <= now - w * 7 * 864e5).length);
  return `<h2>Занятия за 5 недель</h2><div class="cal">${cells}</div>
    <h2>Изучено линий по неделям</h2><div class="bars">${weeks.map((n) =>
      `<span><b>${n}</b><i style="height:${(80 * n) / (learned.length || 1)}px"></i></span>`).join('')}</div>`;
}
