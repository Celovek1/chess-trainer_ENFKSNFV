// Главные вкладки: «Сегодня», «Курсы», список статистики.
import * as db from '../db.js';
import { allLines, dueLines, hardLines, dailyStats, practiceLines, learnedLines, countSelect } from '../linestore.js';
import { prefs } from '../prefs.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function loadSummaries() {
  return Promise.all((await db.getRepertoires()).map(async (r) => {
    const [lessons, records] = await Promise.all([db.getLessons(r.id), db.getProgress(r.id)]);
    const fens = lessons.flatMap((l) => Object.keys(l.positions));
    const mine = new Set(fens.filter((f) => f.split(' ')[1] === r.color[0]));
    const known = records.filter((p) => mine.has(p.fen));
    return { ...r, total: mine.size,
      learned: known.filter((p) => p.step > 0).length,
      due: known.filter((p) => p.due <= Date.now()).length,
      preview: fens[Math.min(3, fens.length - 1)] };
  }));
}

// маленькая доска: использует выбранные фигуры и картинку доски
function miniBoard(fen = '8/8/8/8/8/8/8/8', color) {
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  let html = '';
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let x = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') { x += Number(c); continue; }
      const [left, top] = color === 'black' ? [7 - x, 7 - y] : [x, y];
      html += `<piece class="${names[c.toLowerCase()]} ${c === c.toLowerCase() ? 'black' : 'white'}"
        style="left:${left * 12.5}%;top:${top * 12.5}%"></piece>`;
      x++;
    }
  });
  return `<div class="cg-wrap mini">${html}</div>`;
}

export const card = (r, link) => `<a class="btn card" href="#${link}">
  ${miniBoard(r.preview, r.color)}
  <span><b>${esc(r.name)}</b><small>за ${r.color === 'white' ? 'белых' : 'чёрных'} ·
    ${r.learned} из ${r.total} позиций</small>
  <progress value="${r.learned}" max="${r.total || 1}"></progress></span></a>`;

const todayTabs = (active) => `<nav class="tabs">
  <a href="#" class="${active ? '' : 'on'}">Обзор</a>
  <a href="#practice" class="${active ? 'on' : ''}">Тренировка</a></nav>`;

export async function showPractice(screen, isActive) {
  const [lines, stats] = await Promise.all([allLines(), dailyStats()]);
  if (!isActive()) return;
  const total = learnedLines(lines).length;
  screen.innerHTML = `${todayTabs(true)}<div class="pad">
    <p>Дневная цель: <b>${stats.today} из ${prefs.goal}</b> линий.
      К повторению по сроку: <b>${dueLines(lines).length}</b>.</p>
    ${total ? `${countSelect(total)}<button class="btn primary">Начать</button>`
      : '<p>Сначала пройдите хотя бы одну линию в уроке.</p>'}</div>`;
  const button = screen.querySelector('button');
  if (button) button.onclick = () => {
    location.hash = `drill/n/${screen.querySelector('.count').value}`;
  };
}

export async function showToday(screen, isActive) {
  const [list, lines, stats] = await Promise.all([loadSummaries(), allLines(), dailyStats()]);
  if (!isActive()) return;
  const due = dueLines(lines).length, hard = hardLines(lines).length;
  screen.innerHTML = `${todayTabs(false)}<div class="pad">
    <div class="btn item row2"><div class="item"><b>Дневная цель: ${stats.today} из ${prefs.goal} линий</b>
      <progress value="${Math.min(stats.today, prefs.goal)}" max="${prefs.goal}"></progress></div>
      <div class="streak"><b>${stats.streak}</b><small>дней подряд</small></div></div>
    ${due ? `<a class="btn primary big" href="#drill/due">Повторить линий: ${due}</a>`
      : '<p class="btn">Линий к повторению нет. Новые появятся после уроков.</p>'}
    ${hard ? `<a class="btn" href="#drill/hard">Трудные линии: ${hard}</a>` : ''}
    <h2>Позиции</h2>
    ${list.filter((r) => r.due).map((r) =>
      `<a class="btn" href="#review/${r.id}">${esc(r.name)}: ${r.due}</a>`).join('')
      || '<p>Позиций к повторению нет.</p>'}
    <h2>Мои репертуары</h2>
    ${list.map((r) => card(r, `rep/${r.id}`)).join('')
      || '<a class="btn primary" href="#new">Создать репертуар</a>'}</div>`;
}

export function showCourses(screen) {
  screen.innerHTML = `<div class="pad"><p class="btn">Курсы с главами и уроками
    появятся на следующем этапе.</p></div>`;
}

export async function showStatsList(screen, isActive) {
  const list = await loadSummaries();
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">${list.map((r) => card(r, `stats/${r.id}`)).join('')
    || '<p>Статистика появится после создания репертуара.</p>'}</div>`;
}
