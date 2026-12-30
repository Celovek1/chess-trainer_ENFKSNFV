// Курсы: курс → глава → урок. Здесь же редактор.
import { lineNames } from '../names.js';
import * as db from '../db.js';
import { buildSteps, stepDone } from '../steps.js';
import { gear, openMenu } from '../menu.js';
import { askText, askConfirm } from '../dialog.js';
import { exportCourse, importCourse } from '../coursefile.js';
import { allLines, courseLines, countSelect } from '../linestore.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ask = async (text, value = '') => (await askText(text, value))?.trim();
const redraw = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const item = (link, title, note) =>
  `<a class="btn item" href="#${link}"><b>${esc(title)}</b><small>${note}</small></a>`;
const on = (screen, action, fn) => screen.querySelectorAll(`[data-do="${action}"]`)
  .forEach((b) => { b.onclick = () => fn(Number(b.dataset.i)); });
const button = (action, text, extra = '', i = 0) =>
  `<button class="btn ${extra}" data-do="${action}" data-i="${i}">${text}</button>`;

export async function showCourses(screen, isActive) {
  const courses = await db.getCourses();
  if (!isActive()) return;
  screen.innerHTML = `<div class="pad">
    ${courses.map((c) => item(`course/${c.id}`, c.name,
      `за ${c.color === 'white' ? 'белых' : 'чёрных'} · глав: ${c.chapters.length}`)).join('')
      || '<p>Курсов пока нет.</p>'}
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
      const name = await ask('Название курса');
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
  const learned = course ? courseLines(await allLines(), id, Infinity).length : 0;
  if (!isActive()) return;
  if (!course) return location.replace('#courses');
  setHeader(course.name, 'courses');
  const save = async () => { await db.saveCourse(course); redraw(); };
  screen.innerHTML = `<div class="pad">
    <div class="head"><span class="dim">Курс за ${course.color === 'white' ? 'белых' : 'чёрных'}</span>${gear('data-do="course"', 'Действия с курсом')}</div>
    ${course.chapters.map((ch, c) => `<section><div class="head"><h2>${esc(ch.title)}</h2>${gear(`data-do="chapterMenu" data-i="${c}"`, `Действия с главой ${ch.title}`)}</div><div class="list">
      ${ch.lessons.map((l, n) => {
        const all = buildSteps(l.lines.length), done = all.filter((s) => stepDone(l, s)).length;
        return `<div class="row2">${item(`lesson/${id}/${c}/${n}`, l.title,
          `линий: ${l.lines.length} · шагов пройдено: ${done} из ${all.length}`)}
          ${gear(`data-do="lessonRow" data-i="${n}" data-c="${c}"`, `Действия с уроком ${l.title}`)}</div>`;
      }).join('') || '<p class="dim">В главе пока нет уроков.</p>'}
      ${button('lesson', '+ Урок', 'link', c)}</div></section>`).join('')}
    ${course.chapters.length ? '' : '<p>Начните с главы, затем добавьте в неё уроки.</p>'}
    ${button('chapter', '+ Глава')}
    ${course.chapters.length ? button('order', 'Изменить порядок') : ''}
    <section class="box"><h2>Повторить вперемешку</h2>
    ${learned ? `${countSelect(learned)}${button('mix', 'Повторить пройденные линии', 'primary')}`
      : '<p>Здесь появятся линии после изучения уроков.</p>'}</section></div>`;
  on(screen, 'mix', () => {
    location.hash = `drill/c/${screen.querySelector('.count').value}/${id}`;
  });
  on(screen, 'chapter', async () => {
    const title = await ask('Название главы');
    if (title) { course.chapters.push({ title, lessons: [] }); save(); }
  });
  on(screen, 'lesson', async (c) => {
    const title = await ask('Название урока');
    if (title) { const n = course.chapters[c].lessons.push({ title, lines: [], comments: {} }) - 1;
      await db.saveCourse(course);
      location.hash = `lesson/${id}/${c}/${n}`; // сразу к добавлению линий
    }
  });
  const order = () => showOrder(screen, course);
  on(screen, 'order', order);
  screen.querySelectorAll('[data-do="lessonRow"]').forEach((b) => {
    b.onclick = () => lessonMenu(course, Number(b.dataset.c), Number(b.dataset.i), save);
  });
  on(screen, 'course', () => openMenu([
    ['Изменить порядок глав и уроков', order],
    [`Сделать курсом за ${course.color === 'white' ? 'чёрных' : 'белых'}`, async () => {
      if (!await askConfirm('Сменить цвет курса?', 'Вы будете играть за другую сторону. Отметки об изучении сохранятся.', 'Сменить')) return;
      course.color = course.color === 'white' ? 'black' : 'white';
      save();
    }],
    ['Переименовать курс', async () => {
      const name = await ask('Название курса', course.name);
      if (name) { course.name = name; save(); }
    }],
    ['Сохранить курс в файл', () => exportCourse(course)],
    ['Удалить курс', async () => {
      if (!await askConfirm('Удалить курс?', `Курс «${course.name}» будет удалён.`)) return;
      await db.deleteCourse(id);
      location.replace('#courses');
    }, true]], course.name));
  on(screen, 'chapterMenu', (c) => openMenu([
    ['Переименовать главу', async () => {
      const title = await ask('Название главы', course.chapters[c].title);
      if (title) { course.chapters[c].title = title; save(); }
    }],
    ['Удалить главу', async () => {
      const { title, lessons } = course.chapters[c];
      if (await askConfirm('Удалить главу?', `Глава «${title}» будет удалена. Уроков в ней: ${lessons.length}.`)) { course.chapters.splice(c, 1); save(); }
    }, true]], course.chapters[c].title));
}

function lessonMenu(course, c, n, save) {
  const lessons = course.chapters[c].lessons, lesson = lessons[n];
  const others = course.chapters.map((ch, i) => [ch, i]).filter(([, i]) => i !== c);
  openMenu([
    ['Переименовать урок', async () => {
      const title = await ask('Название урока', lesson.title);
      if (title) { lesson.title = title; save(); }
    }],
    ...(others.length ? [['Переместить в другую главу', () => openMenu(others.map(([ch]) =>
      [esc(ch.title), () => { ch.lessons.push(...lessons.splice(n, 1)); save(); }]), 'В какую главу?')]] : []),
    ['Удалить урок', async () => {
      if (await askConfirm('Удалить урок?', `Урок «${lesson.title}» и его линии будут удалены.`)) { lessons.splice(n, 1); save(); }
    }, true]], lesson.title);
}

// Режим порядка: прогресс хранится внутри уроков и переезжает вместе с ними.
function showOrder(screen, course) {
  const arrow = (dir, c, n, name, off) => `<button type="button" class="arrow" data-dir="${dir}" data-c="${c}" data-n="${n}"
    aria-label="${dir < 0 ? 'Выше' : 'Ниже'}: ${esc(name)}" ${off ? 'disabled' : ''}>${dir < 0 ? '↑' : '↓'}</button>`;
  const last = course.chapters.length - 1;
  const row = (tag, c, n, name, first, end) => `<div class="order-row"><${tag}>${esc(name)}</${tag}>
    ${arrow(-1, c, n, name, first)}${arrow(1, c, n, name, end)}</div>`;
  const draw = () => {
    screen.innerHTML = `<div class="pad still"><p class="dim">Стрелки меняют порядок. Крайний урок переходит в соседнюю главу. Изменения сохраняются сразу.</p>
      ${course.chapters.map((ch, c) => `<section class="box">${row('h2', c, -1, ch.title, !c, c === last)}
        ${ch.lessons.map((l, n) => row('b', c, n, l.title, !c && !n, c === last && n === ch.lessons.length - 1)).join('')}</section>`).join('')}
      <button type="button" class="btn primary done">Готово</button></div>`;
    screen.querySelector('.done').onclick = redraw;
    screen.querySelectorAll('.arrow').forEach((b) => { b.onclick = () => move(b.dataset); });
  };
  const move = async (data) => {
    const dir = Number(data.dir), chapters = course.chapters;
    let c = Number(data.c), n = Number(data.n);
    if (n < 0) {
      chapters.splice(c + dir, 0, ...chapters.splice(c, 1));
      c += dir;
    } else {
      const [lesson] = chapters[c].lessons.splice(n, 1);
      n += dir;
      if (n < 0) { c -= 1; n = chapters[c].lessons.length; }
      else if (n > chapters[c].lessons.length) { c += 1; n = 0; }
      chapters[c].lessons.splice(n, 0, lesson);
    }
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
    // фокус остаётся на передвинутом, чтобы нажимать подряд и с клавиатуры
    const same = [...screen.querySelectorAll(`.arrow[data-c="${c}"][data-n="${n}"]`)];
    (same.find((b) => b.dataset.dir === data.dir && !b.disabled) ?? same.find((b) => !b.disabled))?.focus({ preventScroll: true });
    await db.saveCourse(course).catch(() => alert('Не удалось сохранить порядок.'));
  };
  draw();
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
    <section class="box">${steps.map((s, i) => {
      const state = stepDone(lesson, s) ? 'done' : i === now ? 'now' : 'lock';
      const inner = `<i>${state === 'done' ? '✓' : i + 1}</i><b>${s.title}</b>`;
      return state === 'lock' ? `<div class="step lock">${inner}</div>`
        : `<a class="step ${state}" href="#play/${id}/${c}/${n}/${i}">${inner}</a>`;
    }).join('') || '<p>Добавьте линии из PGN.</p>'}
    ${now < 0 ? '' : `<a class="btn primary" href="#play/${id}/${c}/${n}/${now}">Начать шаг ${now + 1}</a>`}</section>
    <section><div class="head"><h2>Линии</h2>${gear('data-do="lessonMenu"', 'Действия с уроком')}</div>
    <label>Поиск по дебюту или ходу<input class="search" type="search"></label>
    <div class="list">${lesson.lines.map((l, i) => `<div class="row2 found"><div class="item"><b>${esc(names[i])}</b>
      <small>${esc(l.moves.join(' '))}</small></div>${gear(`data-do="line" data-i="${i}"`, `Действия с линией ${names[i]}`)}</div>`).join('')}</div></section>
    <section><h2>Добавить линии</h2>
    <a class="btn" href="#add/${id}/${c}/${n}">На доске</a>
    <details><summary class="btn">Из PGN</summary>
    <label>Вставьте PGN<textarea rows="4"></textarea></label>
    <label>или выберите файл<input type="file" accept=".pgn"></label>
    ${button('add', 'Добавить линии', 'primary')}</details></section></div>`;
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
    ['Переименовать линию', async () => {
      const name = await askText('Название линии', lesson.lines[i].name ?? '');
      if (name !== null) { lesson.lines[i].name = name.trim(); save(); }
    }],
    // отметки изучения хранятся в самих линиях и переезжают вместе с ними
    ['Поднять выше', () => {
      if (!i) return;
      lesson.lines.splice(i - 1, 0, ...lesson.lines.splice(i, 1));
      save();
    }],
    ['Опустить ниже', () => {
      if (i >= lesson.lines.length - 1) return;
      lesson.lines.splice(i + 1, 0, ...lesson.lines.splice(i, 1));
      save();
    }],
    ['Удалить линию', async () => {
      if (await askConfirm('Удалить линию?', 'Вернуть её не получится.')) { lesson.lines.splice(i, 1); save(); }
    }, true]], names[i]));
  on(screen, 'lessonMenu', () => openMenu([
    ['Переименовать урок', async () => {
      const title = await ask('Название урока', lesson.title);
      if (title) { lesson.title = title; save(); }
    }],
    ['Удалить урок', async () => {
      if (!await askConfirm('Удалить урок?', 'Урок и его линии будут удалены.')) return;
      course.chapters[c].lessons.splice(n, 1);
      db.saveCourse(course).then(() => location.replace(`#course/${id}`));
    }, true]]));
}
