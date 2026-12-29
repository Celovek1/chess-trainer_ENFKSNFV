// Курсы: курс → глава → урок. Здесь же редактор.
import { lineNames } from '../names.js';
import * as db from '../db.js';
import { buildSteps, stepDone } from '../steps.js';
import { gear, openMenu } from '../menu.js';
import { exportCourse, importCourse } from '../coursefile.js';
import { allLines, courseLines, countSelect, dueLines } from '../linestore.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (name, cls = '') =>
  `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const ask = (text, value = '') => prompt(text, value)?.trim();
const redraw = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const tones = ['g', 'b', 'a'];
const initial = (name) => (String(name).trim()[0] ?? '•').toUpperCase();
const pct = (done, total) => (total ? Math.round((100 * done) / total) : 0);
const pbar = (p) => `<span class="pbar" aria-hidden="true"><i style="width:${p}%"></i></span>`;
const on = (screen, action, fn) => screen.querySelectorAll(`[data-do="${action}"]`)
  .forEach((b) => { b.onclick = () => fn(Number(b.dataset.i)); });
const button = (action, text, extra = '', i = 0) =>
  `<button class="btn ${extra}" data-do="${action}" data-i="${i}">${text}</button>`;

export async function showCourses(screen, isActive) {
  const courses = await db.getCourses();
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">
    ${courses.length ? `<div class="rows">${courses.map((c, i) => `<a class="lrow" href="#course/${c.id}">
      <i class="lead ${tones[i % tones.length]}" aria-hidden="true">${esc(initial(c.name))}</i>
      <span class="lbody"><b>${esc(c.name)}</b>
        <small>за ${c.color === 'white' ? 'белых' : 'чёрных'} · глав: ${c.chapters.length}</small></span>
      ${icon('chevron-right', 'chev')}</a>`).join('')}</div>`
      : '<p class="empty">Курсов пока нет.</p>'}
    ${button('white', 'Новый курс за белых', 'primary')}${button('black', 'Новый курс за чёрных')}
    <label class="btn">Добавить курс из файла<input type="file" class="course-file" accept=".json" hidden></label>
    <h2>Загрузить из папки</h2>
    <label>Ваш цвет<select class="color"><option value="white">Белые</option>
      <option value="black">Чёрные</option></select></label>
    <label class="btn">Выбрать папку курса<input type="file" webkitdirectory hidden></label></div>`;
  screen.querySelector('.course-file').onchange = async (e) => {
    try {
      location.hash = `course/${await importCourse(e.target.files[0])}`;
    } catch (error) { alert(error.message); e.target.value = ''; }
  };
  screen.querySelector('[webkitdirectory]').onchange = async (e) => {
    try {
      const id = await importFolder([...e.target.files], screen.querySelector('.color').value);
      location.hash = `course/${id}`;
    } catch (error) { alert(error.message); }
  };
  for (const color of ['white', 'black']) {
    on(screen, color, async () => {
      const name = ask('Название курса');
      if (!name) return;
      const id = await db.saveCourse({ name, color, chapters: [] });
      location.hash = `course/${id}`;
    });
  }
}

// Курс / Глава / Урок / файл.pgn. Названия берутся из папок.
async function importFolder(files, color) {
  const byName = new Intl.Collator('ru', { numeric: true }).compare;
  const pgns = files.filter((f) => /\.pgn$/i.test(f.name))
    .sort((a, b) => byName(a.webkitRelativePath, b.webkitRelativePath));
  const course = { color, chapters: [] };
  const problems = [];
  for (const file of pgns) {
    const [root, ...path] = file.webkitRelativePath.split('/');
    course.name = root;
    if (path.length < 2) { problems.push(`${file.name}: лежит не в папке главы`); continue; }
    const chapterName = path[0];
    // если папки урока нет, уроком считается сам файл
    const lessonName = path.length > 2 ? path[1] : file.name.replace(/\.pgn$/i, '');
    try {
      const added = await readLines(await file.text(),
        (w) => problems.push(`${lessonName}: ${w[0]}`));
      let chapter = course.chapters.find((c) => c.title === chapterName);
      if (!chapter) course.chapters.push(chapter = { title: chapterName, lessons: [] });
      let lesson = chapter.lessons.find((l) => l.title === lessonName);
      if (!lesson) chapter.lessons.push(lesson = { title: lessonName, lines: [], comments: {}, arrows: {} });
      lesson.lines.push(...added.lines);
      Object.assign(lesson.comments, added.comments);
      Object.assign(lesson.arrows, added.arrows);
    } catch (error) {
      problems.push(`${lessonName}: ${error.message}`);
    }
  }
  if (!course.chapters.length) {
    throw new Error(['Не найдено ни одного урока. Нужно: курс / глава / урок / файл.pgn', ...problems].join('\n'));
  }
  if (problems.length) alert(problems.slice(0, 10).join('\n'));
  return db.saveCourse(course);
}

export async function showCourse(screen, isActive, id, setHeader) {
  const course = await db.getCourse(id);
  const all = await allLines();
  if (!isActive()) return;
  if (!course) return location.replace('#courses');
  setHeader(course.name, 'courses');
  const save = async () => { await db.saveCourse(course); redraw(); };
  const learned = courseLines(all, id, Infinity).length;
  const own = all.filter((l) => l.key.startsWith(`c${id}|`));
  const total = course.chapters.flatMap((ch) => ch.lessons).flatMap((l) => l.lines).length;
  screen.innerHTML = `<div class="pad">
    <section class="summary-strip">
      <div class="ss-top">
        <div class="ss-title"><span class="overline">Курс за ${course.color === 'white' ? 'белых' : 'чёрных'}</span>
          <b>${learned} из ${total} линий</b></div>
        ${gear('data-do="course"')}
      </div>
      ${pbar(pct(learned, total))}
      <div class="ss-meta"><span>к повторению: <b>${dueLines(own).length}</b></span>
        <span>трудных: <b>${own.filter((l) => l.record?.wrong).length}</b></span></div>
    </section>
    ${course.chapters.map((ch, c) => `<div class="head"><h2>${esc(ch.title)}</h2>${gear(`data-do="chapterMenu" data-i="${c}"`)}</div>
      ${ch.lessons.length ? `<div class="rows">${ch.lessons.map((l, n) => {
        const steps = buildSteps(l.lines.length);
        const passed = steps.filter((s) => stepDone(l, s)).length;
        const state = steps.length && passed === steps.length ? 'done' : passed ? 'part' : '';
        return `<a class="lrow" href="#lesson/${id}/${c}/${n}">
          <i class="lidx ${state}">${state === 'done' ? icon('check') : n + 1}</i>
          <span class="lbody"><b>${esc(l.title)}</b>
            <small>линий: ${l.lines.length} · шагов пройдено: ${passed} из ${steps.length}</small>
            ${pbar(pct(passed, steps.length))}</span>
          ${icon('chevron-right', 'chev')}</a>`;
      }).join('')}</div>` : ''}
      ${button('lesson', '+ Урок', 'dashed', c)}`).join('')}
    ${button('chapter', '+ Глава')}
    <h2>Повторить вперемешку</h2>
    ${learned ? `${countSelect(learned)}${button('mix', 'Повторить пройденные линии', 'primary big')}`
      : '<p class="empty">Здесь появятся линии после изучения уроков.</p>'}</div>`;
  on(screen, 'mix', () => {
    location.hash = `drill/c/${screen.querySelector('.count').value}/${id}`;
  });
  on(screen, 'chapter', () => {
    const title = ask('Название главы');
    if (title) { course.chapters.push({ title, lessons: [] }); save(); }
  });
  on(screen, 'lesson', (c) => {
    const title = ask('Название урока');
    if (title) { course.chapters[c].lessons.push({ title, lines: [], comments: {} }); save(); }
  });
  on(screen, 'course', () => openMenu([
    ['Переименовать курс', () => {
      const name = ask('Название курса', course.name);
      if (name) { course.name = name; save(); }
    }],
    ['Сохранить курс в файл', () => exportCourse(course)],
    ['Удалить курс', async () => {
      if (!confirm(`Удалить курс «${course.name}»?`)) return;
      await db.deleteCourse(id);
      location.replace('#courses');
    }, true]]));
  on(screen, 'chapterMenu', (c) => openMenu([
    ['Переименовать главу', () => {
      const title = ask('Название главы', course.chapters[c].title);
      if (title) { course.chapters[c].title = title; save(); }
    }],
    ['Удалить главу', () => {
      if (confirm('Удалить главу вместе с уроками?')) { course.chapters.splice(c, 1); save(); }
    }, true]]));
}

// разбирает PGN в отдельные линии
async function readLines(text, warn = (w) => alert(w.slice(0, 10).join('\n'))) {
  const [{ Chess }, { buildLessons }, { buildLines }, { buildGraph, key }] = await Promise.all([
    import('../../vendor/chess.js'), import('../pgn.js'),
    import('../variations.js'), import('./common.js')]);
  const { lessons, warnings } = buildLessons(text, Chess);
  const lines = [], comments = {}, arrows = {};
  for (const l of lessons) {
    Object.assign(comments, l.comments);
    Object.assign(arrows, l.arrows);
    for (const line of buildLines(buildGraph(l.positions), key(new Chess(l.startFen)))) {
      lines.push({ start: l.startFen, moves: line.map((s) => s.move.san) });
    }
  }
  if (!lines.length) throw new Error(['В PGN не найдено ни одной линии.', ...warnings].join('\n'));
  if (warnings.length) warn(warnings);
  return { lines, comments, arrows };
}

export async function showLesson(screen, isActive, id, c, n, setHeader) {
  const course = await db.getCourse(id);
  if (!isActive()) return;
  const lesson = course?.chapters[c]?.lessons[n];
  if (!lesson) return location.replace('#courses');
  setHeader(lesson.title, `course/${id}`);
  const save = async () => { await db.saveCourse(course); redraw(); };
  const steps = buildSteps(lesson.lines.length);
  const now = steps.findIndex((s) => !stepDone(lesson, s));
  const names = await lineNames(lesson.lines);
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">
    ${steps.map((s, i) => {
      const state = stepDone(lesson, s) ? 'done' : i === now ? 'now' : 'lock';
      const inner = `<i>${state === 'done' ? icon('check') : i + 1}</i><b>${s.title}</b>`;
      return state === 'lock' ? `<div class="step lock">${inner}</div>`
        : `<a class="step ${state}" href="#play/${id}/${c}/${n}/${i}">${inner}</a>`;
    }).join('') || '<p class="empty">Добавьте линии из PGN.</p>'}
    <div class="head"><h2>Линии</h2>${gear('data-do="lessonMenu"')}</div>
    <a class="btn" href="#add/${id}/${c}/${n}">Добавить линию на доске</a>
    <input class="search" placeholder="Поиск: дебют или ход">
    ${lesson.lines.map((l, i) => `<div class="row2 found"><div class="panel item"><b>${esc(names[i])}</b>
      <small>${esc(l.moves.join(' '))}</small></div>${gear(`data-do="line" data-i="${i}"`)}</div>`).join('')}
    <label>Вставьте PGN<textarea rows="4"></textarea></label>
    <label>или выберите файл<input type="file" accept=".pgn"></label>
    ${button('add', 'Добавить линии', 'primary big')}</div>`;
  screen.querySelector('.search').oninput = (e) => {
    const query = e.target.value.trim().toLowerCase();
    for (const row of screen.querySelectorAll('.found')) row.hidden = !row.textContent.toLowerCase().includes(query);
  };
  screen.querySelector('[type=file]').onchange = async (e) => {
    screen.querySelector('textarea').value = await e.target.files[0].text();
  };
  on(screen, 'add', async () => {
    try {
      const added = await readLines(screen.querySelector('textarea').value);
      const known = new Set(lesson.lines.map((l) => l.start + l.moves.join()));
      lesson.lines.push(...added.lines.filter((l) => !known.has(l.start + l.moves.join())));
      Object.assign(lesson.comments, added.comments);
      lesson.arrows = { ...lesson.arrows, ...added.arrows };
      save();
    } catch (error) { alert(error.message); }
  });
  on(screen, 'line', (i) => openMenu([
    ['Переименовать линию', () => {
      const name = prompt('Название линии', lesson.lines[i].name ?? '');
      if (name !== null) { lesson.lines[i].name = name.trim(); save(); }
    }],
    // отметки изучения хранятся в самих линиях и переезжают вместе с ними
    ['Поднять выше', () => {
      if (!i) return;
      lesson.lines.splice(i - 1, 0, ...lesson.lines.splice(i, 1));
      save();
    }],
    ['Удалить линию', () => {
      if (confirm('Удалить линию?')) { lesson.lines.splice(i, 1); save(); }
    }, true]]));
  on(screen, 'lessonMenu', () => openMenu([
    ['Переименовать урок', () => {
      const title = ask('Название урока', lesson.title);
      if (title) { lesson.title = title; save(); }
    }],
    ['Удалить урок', () => {
      if (!confirm('Удалить урок?')) return;
      course.chapters[c].lessons.splice(n, 1);
      db.saveCourse(course).then(() => location.replace(`#course/${id}`));
    }, true]]));
}
