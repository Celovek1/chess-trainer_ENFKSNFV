// Календарь выполнения цели и рост числа изученных линий по неделям.
import * as db from './db.js';
import { prefs } from './prefs.js';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const WEEK_LABELS = ['−4 нед', '−3 нед', '−2 нед', '−1 нед', 'сейчас'];

export async function calendar(courses) {
  const days = await db.getDays();
  const today = new Date();
  const shift = 28 + ((today.getDay() + 6) % 7); // сетка начинается с понедельника, сегодня = start + shift
  const cells = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - shift + i);
    const n = days[d.toLocaleDateString('sv')] ?? 0;
    return `<i class="${n >= prefs.goal ? 'full' : n ? 'part' : ''}${i === shift ? ' today' : ''}${i > shift ? ' future' : ''}"
      title="${d.toLocaleDateString('ru')}: ${n}">${d.getDate()}</i>`;
  }).join('');
  const learned = courses.flatMap((c) => c.chapters).flatMap((ch) => ch.lessons)
    .flatMap((l) => l.lines).filter((l) => l.learned);
  const now = Date.now(); // без даты изучения старые линии считаем изученными давно — они есть во всех неделях
  const weeks = [4, 3, 2, 1, 0].map((w) => learned.filter((l) => (l.learnedAt ?? 0) <= now - w * 7 * 864e5).length);
  return `<h2>Занятия за 5 недель</h2>
    <div class="cal-card">
      <div class="cal">${WEEKDAYS.map((d) => `<i class="dow">${d}</i>`).join('')}${cells}</div>
      <div class="cal-legend">
        <span><i class="full"></i>цель выполнена</span>
        <span><i class="part"></i>частично</span>
        <span><i class="today"></i>сегодня</span>
      </div>
    </div>
    <h2>Изучено линий по неделям</h2>
    <div class="bars" role="img" aria-label="Изучено линий по неделям: ${weeks.join(', ')}">${weeks.map((n, i) =>
      `<span><b>${n}</b><i style="height:${(80 * n) / (learned.length || 1)}px"></i><em>${WEEK_LABELS[i]}</em></span>`).join('')}</div>`;
}
