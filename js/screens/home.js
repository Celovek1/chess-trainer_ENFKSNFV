// Главные вкладки: «Сегодня», «Курсы», список статистики.
import * as db from '../db.js';
import { allLines, dueLines, hardLines, dailyStats, learnedLines, countSelect } from '../linestore.js';
import { buildSteps, stepDone } from '../steps.js';
import { calendar } from '../calendar.js';
import { prefs } from '../prefs.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (name, cls = '') =>
  `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const tones = ['g', 'b', 'a'];
const initial = (name) => (String(name).trim()[0] ?? '•').toUpperCase();
const pct = (done, total) => (total ? Math.round((100 * done) / total) : 0);
const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};
const pbar = (p) => `<span class="pbar" aria-hidden="true"><i style="width:${p}%"></i></span>`;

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

export const card = (r, link) => `<a class="card rep" href="#${link}">
  ${miniBoard(r.preview, r.color)}
  <span class="body"><b>${esc(r.name)}</b>
    <small>за ${r.color === 'white' ? 'белых' : 'чёрных'} · ${r.learned} из ${r.total} позиций</small>
    ${pbar(pct(r.learned, r.total))}</span></a>`;

// кнопка «Продолжить»: последний открытый незаконченный урок
function continueLink(courses) {
  const open = courses.flatMap((course) => course.chapters.flatMap((ch, c) => ch.lessons.map((lesson, n) => {
    const steps = buildSteps(lesson.lines.length);
    const i = steps.findIndex((s) => !stepDone(lesson, s));
    return i < 0 || !(lesson.playedAt > 0) ? null : { lesson, step: steps[i], link: `play/${course.id}/${c}/${n}/${i}` };
  }))).filter(Boolean).sort((a, b) => (b.lesson.playedAt ?? 0) - (a.lesson.playedAt ?? 0));
  const next = open[0];
  return next ? `<a class="btn cta primary" href="#${next.link}">
    <span class="cta-ic">${icon('play')}</span>
    <span class="cta-tx"><b>Продолжить урок</b>
      <small>${esc(next.lesson.title)} · ${next.step.title}</small></span>
    ${icon('chevron-right', 'chev')}</a>` : '';
}

const courseCards = (courses, lines) => courses.map((c, index) => {
  const all = c.chapters.flatMap((ch) => ch.lessons).flatMap((l) => l.lines);
  const learned = all.filter((l) => l.learned).length;
  const own = lines.filter((l) => l.key.startsWith(`c${c.id}|`));
  const p = pct(learned, all.length);
  return `<a class="card course" href="#course/${c.id}">
    <span class="lead ${tones[index % tones.length]}" aria-hidden="true">${esc(initial(c.name))}</span>
    <span class="body">
      <span class="ttl"><b>${esc(c.name)}</b><em>${p}%</em></span>
      <small>изучено ${learned} из ${all.length} линий · к повторению ${dueLines(own).length} ·
        трудных ${own.filter((l) => l.record?.wrong).length}</small>
      ${pbar(p)}
    </span></a>`;
}).join('');

const todayTabs = (active) => `<nav class="tabs">
  <a href="#" class="${active ? '' : 'on'}">Обзор</a>
  <a href="#practice" class="${active ? 'on' : ''}">Тренировка</a></nav>`;

export async function showPractice(screen, isActive) {
  const [lines, stats] = await Promise.all([allLines(), dailyStats()]);
  if (!isActive()) return;
  const total = learnedLines(lines).length;
  screen.innerHTML = `${todayTabs(true)}<div class="pad">
    <div class="panel">
      <p>Дневная цель: <b>${stats.today} из ${prefs.goal}</b> линий.
        К повторению по сроку: <b>${dueLines(lines).length}</b>.</p>
    </div>
    ${total ? `${countSelect(total)}<button class="btn primary big">Начать</button>`
      : '<p class="empty">Сначала пройдите хотя бы одну линию в уроке.</p>'}</div>`;
  const button = screen.querySelector('button');
  if (button) button.onclick = () => {
    location.hash = `drill/n/${screen.querySelector('.count').value}`;
  };
}

export async function showToday(screen, isActive) {
  const [list, lines, stats, courses] = await Promise.all([loadSummaries(), allLines(), dailyStats(), db.getCourses()]);
  if (!isActive()) return;
  const due = dueLines(lines).length, hard = hardLines(lines).length;
  const goalPct = pct(Math.min(stats.today, prefs.goal), prefs.goal || 1);
  const dueItems = list.filter((r) => r.due);
  screen.innerHTML = `${todayTabs(false)}<div class="pad">
    <section class="goal" aria-label="Дневная цель">
      <div class="goal-main">
        <div class="overline">Дневная цель</div>
        <div class="goal-num"><b>${stats.today}</b><span>из ${prefs.goal} линий</span></div>
        ${pbar(goalPct)}
      </div>
      <div class="streak">
        <span class="streak-ic">${icon('flame')}</span>
        <b>${stats.streak}</b><small>${plural(stats.streak, 'день', 'дня', 'дней')} подряд</small>
      </div>
    </section>
    ${continueLink(courses)}
    ${due || hard ? `<div class="cta-row">
      ${due ? `<a class="btn accent big" href="#drill/due">Повторить линий: ${due}</a>` : ''}
      ${hard ? `<a class="btn big" href="#drill/hard">Трудные линии: ${hard}</a>` : ''}
    </div>` : ''}
    ${due ? '' : '<p class="empty">Линий к повторению нет. Новые появятся после уроков.</p>'}
    ${courses.length ? `<h2>Мои курсы</h2>${courseCards(courses, lines)}` : ''}
    <div class="quick">
      <a class="tile" href="#bot"><span class="tile-ic g">${icon('monitor')}</span><b>Играть с компьютером</b></a>
      <a class="tile" href="#games"><span class="tile-ic b">${icon('search')}</span><b>Разобрать мои партии</b></a>
    </div>
    <h2>Позиции</h2>
    ${dueItems.length ? `<div class="rows">${dueItems.map((r) => `<a class="lrow" href="#review/${r.id}">
      <i class="lidx a" aria-hidden="true">${esc(initial(r.name))}</i>
      <span class="lbody"><b>${esc(r.name)}</b><small>позиций к повторению: ${r.due}</small></span>
      ${icon('chevron-right', 'chev')}</a>`).join('')}</div>`
      : '<p class="empty">Позиций к повторению нет</p>'}
    <h2>Мои репертуары</h2>
    ${list.map((r) => card(r, `rep/${r.id}`)).join('')
      || '<a class="btn primary" href="#new">Создать репертуар</a>'}
  </div>`;
}

export async function showStatsList(screen, isActive) {
  const [list, lines, courses] = await Promise.all([loadSummaries(), allLines(), db.getCourses()]);
  const history = await calendar(courses);
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">${history}
    ${courses.length ? `<h2>Мои курсы</h2>${courseCards(courses, lines)}` : ''}
    ${list.length ? `<h2>Мои репертуары</h2>${list.map((r) => card(r, `stats/${r.id}`)).join('')}` : ''}
    ${courses.length || list.length ? '' : '<p class="empty">Статистика появится после создания курса или репертуара.</p>'}</div>`;
}
