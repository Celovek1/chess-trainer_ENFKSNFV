// Переключение экранов по адресу после знака #
import { loadPrefs } from './prefs.js';
import { showList, showNew, showOne } from './screens/repertoires.js';

const screen = document.getElementById('screen');
const title = document.getElementById('title');
const back = document.getElementById('back');
let close = null; // убирает доску и таймеры прошлого экрана
let visit = 0;    // чтобы медленный экран не нарисовался поверх нового

const setHeader = (text, parent) => {
  title.textContent = text;
  if (parent !== undefined) back.href = '#' + parent;
};

const lazy = (file, fn) => async (isActive, ...ids) => {
  const module = await import(`./screens/${file}.js`);
  if (!isActive()) return;
  return module[fn](screen, isActive, ...ids.map(Number), setHeader);
};

const lazyHome = (fn) => async (isActive) => {
  const module = await import('./screens/home.js');
  if (isActive()) return module[fn](screen, isActive);
};

const screens = {
  '': { title: 'Сегодня', tab: '', show: lazyHome('showToday') },
  practice: { title: 'Сегодня', tab: '', show: lazyHome('showPractice') },
  courses: { title: 'Курсы', tab: 'courses', show: lazy('courses', 'showCourses') },
  course: { title: 'Курс', show: lazy('courses', 'showCourse') },
  lesson: { title: 'Урок', show: lazy('courses', 'showLesson') },
  play: { title: 'Урок', show: lazy('player', 'showPlayer') },
  repertoires: { title: 'Репертуар', tab: 'repertoires', show: (isActive) => showList(screen, isActive) },
  new: { title: 'Новый репертуар', parent: 'repertoires', show: () => showNew(screen) },
  rep: { title: 'Репертуар', parent: 'repertoires',
    show: (isActive, id) => showOne(screen, isActive, Number(id), setHeader) },
  train: { title: 'Тренировка', show: lazy('training', 'showTraining') },
  drill: { title: 'Повторение линий', show: async (isActive, mode, count, courseId) => {
    const { showLineReview } = await import('./screens/linereview.js');
    if (isActive()) return showLineReview(screen, isActive, mode, count, courseId, setHeader);
  } },
  build: { title: 'Конструктор', show: lazy('builder', 'showBuilder') },
  review: { title: 'Повторения', show: lazy('review', 'showReview') },
  games: { title: 'Разбор партий', show: lazy('games', 'showGames') },
  comment: { title: 'Комментарии к ходам', show: lazy('comments', 'showComments') },
  add: { title: 'Новая линия', show: lazy('editor', 'showEditor') },
  bot: { title: 'Игра с компьютером', show: lazy('bot', 'showBot') },
  analysis: { title: 'Анализ партии', show: lazy('analysis', 'showAnalysis') },
  stats: { title: 'Статистика', tab: 'stats', show: (isActive, id) => (id
    ? lazy('stats', 'showStats')(isActive, id) : lazyHome('showStatsList')(isActive)) },
  settings: { title: 'Настройки', show: async (isActive, tab) => {
    const { showSettings } = await import('./screens/settings.js');
    if (isActive()) return showSettings(screen, tab);
  } },
};

async function route() {
  close?.();
  close = null;
  const [name, ...args] = location.hash.slice(1).split('/');
  const page = screens[name] ?? screens[''];
  const current = ++visit;
  const isActive = () => current === visit;
  title.textContent = page.title;
  const top = page.tab !== undefined && !args.length;
  back.hidden = top;
  document.getElementById('gear').hidden = !top;
  // во время тренировки нижнее меню скрыто, чтобы не отвлекать
  document.getElementById('tabs').hidden = ['train', 'review', 'play', 'drill', 'build', 'add', 'comment', 'bot', 'analysis'].includes(name);
  for (const link of document.querySelectorAll('#tabs a')) {
    link.classList.toggle('on', link.getAttribute('href') === '#' + (page.tab ?? name));
  }
  back.href = name === 'settings' && args.length ? '#settings' : '#' + (page.parent ?? '');
  screen.innerHTML = '';
  try {
    const result = await page.show(isActive, ...args);
    if (typeof result === 'function') isActive() ? (close = result) : result();
  } catch (error) {
    console.error(error);
    screen.textContent = 'Ошибка: ' + error.message;
  }
}

// офлайн-режим и просьба не удалять данные при нехватке места
navigator.serviceWorker?.register('sw.js').catch(console.error);
navigator.storage?.persist?.();

loadPrefs().catch(console.error).then(() => {
  window.addEventListener('hashchange', route);
  route();
});
