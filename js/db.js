import { buildSteps, flag } from './steps.js';
// Всё, что связано с базой IndexedDB.
let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('chess-trainer', 4);
    req.onupgradeneeded = () => {
      const db = req.result;
      const auto = { keyPath: 'id', autoIncrement: true };
      // создаёт недостающие таблицы и индексы; сохранённые данные не трогает
      const create = (name, options, indexed) => {
        const store = db.objectStoreNames.contains(name)
          ? req.transaction.objectStore(name)
          : db.createObjectStore(name, options);
        if (indexed && !store.indexNames.contains('repertoireId')) {
          store.createIndex('repertoireId', 'repertoireId');
        }
      };
      create('repertoires', auto);
      create('lessons', auto, true);
      create('progress', { keyPath: ['repertoireId', 'fen'] });
      create('mistakes', auto, true);
      create('settings', { keyPath: 'key' });
      create('courses', auto);
      create('lines', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

// Выполняет действия в одной транзакции: либо всё сохранится, либо ничего.
async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const result = work(tx);
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// всё из progress, что относится к одному репертуару
const progressRange = (id) => IDBKeyRange.bound([id], [id, []]);

export const getRepertoires = () =>
  run('repertoires', 'readonly', (tx) => tx.objectStore('repertoires').getAll());
export const getRepertoire = (id) =>
  run('repertoires', 'readonly', (tx) => tx.objectStore('repertoires').get(id));
export const getLessons = async (id) =>
  (await run('lessons', 'readonly', (tx) =>
    tx.objectStore('lessons').index('repertoireId').getAll(id)))
    .filter((l) => l.positions && l.startFen) // пропускаем повреждённые уроки
    .sort((a, b) => a.order - b.order);
export const getProgress = (id) =>
  run('progress', 'readonly', (tx) => tx.objectStore('progress').getAll(progressRange(id)));

function deleteByRepertoire(store, id) {
  store.index('repertoireId').getAllKeys(id).onsuccess = (e) =>
    e.target.result.forEach((key) => store.delete(key));
}

// Удаляет записи повторения линий, относящиеся к репертуару или курсу.
function deleteLinesByPrefix(store, prefix) {
  store.openCursor().onsuccess = (e) => {
    const cursor = e.target.result;
    if (!cursor) return;
    if (String(cursor.key).startsWith(prefix)) cursor.delete();
    cursor.continue();
  };
}

// Создаёт репертуар или заменяет уроки существующего. Прогресс не трогает.
export function saveRepertoire(repertoire, lessons) {
  return run(['repertoires', 'lessons'], 'readwrite', (tx) => {
    const lessonStore = tx.objectStore('lessons');
    const req = tx.objectStore('repertoires').put({ ...repertoire, updatedAt: Date.now() });
    req.onsuccess = () => {
      const id = req.result;
      const add = () => lessons.forEach((l, order) =>
        lessonStore.add({ ...l, order, repertoireId: id }));
      lessonStore.index('repertoireId').getAllKeys(id).onsuccess = (e) => {
        e.target.result.forEach((key) => lessonStore.delete(key));
        add();
      };
    };
    return req;
  });
}

export function deleteRepertoire(id) {
  return run(['repertoires', 'lessons', 'progress', 'mistakes', 'lines'], 'readwrite', (tx) => {
    tx.objectStore('repertoires').delete(id);
    tx.objectStore('progress').delete(progressRange(id));
    deleteByRepertoire(tx.objectStore('lessons'), id);
    deleteByRepertoire(tx.objectStore('mistakes'), id);
    deleteLinesByPrefix(tx.objectStore('lines'), `r${id}|`);
  });
}

export const saveProgress = (record, mistake) =>
  run(['progress', 'mistakes'], 'readwrite', (tx) => {
    tx.objectStore('progress').put(record);
    if (mistake) tx.objectStore('mistakes').add(mistake);
  });

export const getMistakes = (id) =>
  run('mistakes', 'readonly', (tx) =>
    tx.objectStore('mistakes').index('repertoireId').getAll(id));

export const getPrefs = () =>
  run('settings', 'readonly', (tx) => tx.objectStore('settings').get('prefs'));
export const savePrefs = (value) =>
  run('settings', 'readwrite', (tx) => tx.objectStore('settings').put({ key: 'prefs', value }));

const STORES = ['repertoires', 'lessons', 'progress', 'mistakes', 'settings', 'courses', 'lines'];

const isStringList = (value) => Array.isArray(value) && value.every((s) => typeof s === 'string');

export const isCourse = (c) => typeof c?.name === 'string' && ['white', 'black'].includes(c.color)
  && Array.isArray(c.chapters) && c.chapters.every((ch) => typeof ch?.title === 'string'
  && Array.isArray(ch.lessons) && ch.lessons.every((l) => typeof l?.title === 'string'
  && Array.isArray(l.lines) && l.lines.every((x) => typeof x?.start === 'string'
  && isStringList(x.moves))));

export async function exportAll() {
  const data = {};
  for (const name of STORES) {
    data[name] = await run(name, 'readonly', (tx) => tx.objectStore(name).getAll());
  }
  return { app: 'chess-trainer', version: 1, data };
}

// Проверяет резервную копию до замены данных, чтобы не загрузить битый файл.
function validateBackup(data) {
  const bad = (what) => { throw new Error(`Файл резервной копии повреждён: ${what}.`); };
  for (const name of STORES) if (!Array.isArray(data[name])) bad(`раздел «${name}»`);
  const isObj = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  for (const r of data.repertoires) {
    if (!isObj(r) || !Number.isFinite(r.id)) bad('репертуар');
  }
  for (const l of data.lessons) {
    if (!isObj(l) || typeof l.startFen !== 'string' || !isObj(l.positions)
      || !Object.values(l.positions).every(isStringList)) bad('урок');
  }
  for (const p of data.progress) {
    if (!isObj(p) || !Number.isFinite(p.repertoireId) || typeof p.fen !== 'string') bad('прогресс');
  }
  for (const m of data.mistakes) {
    if (!isObj(m) || typeof m.played !== 'string' || !isStringList(m.expected)) bad('ошибки');
  }
  for (const s of data.settings) {
    if (!isObj(s) || typeof s.key !== 'string') bad('настройки');
  }
  for (const c of data.courses) if (!isCourse(c)) bad('курс');
  for (const line of data.lines) {
    if (!isObj(line) || typeof line.key !== 'string') bad('повторения линий');
  }
}

// Заменяет все данные. Если файл испорчен, ничего не записывается.
export function importAll(backup) {
  if (backup?.app !== 'chess-trainer') {
    throw new Error('Это не файл резервной копии тренажёра.');
  }
  const data = backup.data;
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Это не файл резервной копии тренажёра.');
  }
  data.courses ??= []; data.lines ??= []; // копии, сделанные до курсов
  validateBackup(data);
  return run(STORES, 'readwrite', (tx) => {
    for (const name of STORES) {
      const store = tx.objectStore(name);
      store.clear();
      data[name].forEach((item) => store.put(item));
    }
  });
}

// дополняет курс, в котором не хватает полей
function fixCourse(course) {
  if (!course || typeof course !== 'object') return course;
  if (typeof course.name !== 'string') course.name = 'Курс';
  if (course.color !== 'black') course.color = 'white';
  course.chapters = (Array.isArray(course.chapters) ? course.chapters : [])
    .filter((ch) => ch && typeof ch === 'object');
  for (const chapter of course.chapters) {
    if (typeof chapter.title !== 'string') chapter.title = 'Глава';
    chapter.lessons = (Array.isArray(chapter.lessons) ? chapter.lessons : [])
      .filter((l) => l && typeof l === 'object');
    for (const lesson of chapter.lessons) {
      if (typeof lesson.title !== 'string') lesson.title = 'Урок';
      lesson.lines = (Array.isArray(lesson.lines) ? lesson.lines : [])
        .filter((l) => l && typeof l.start === 'string' && isStringList(l.moves));
      if (!lesson.comments || typeof lesson.comments !== 'object' || Array.isArray(lesson.comments)) {
        lesson.comments = {};
      }
      // старый формат хранил только число пройденных шагов
      if (lesson.done > 0) {
        for (const step of buildSteps(lesson.lines.length).slice(0, lesson.done)) {
          for (const i of step.fresh) lesson.lines[i][flag(step)] = true;
        }
      }
      delete lesson.done;
    }
  }
  return course;
}
export const getCourses = async () =>
  (await run('courses', 'readonly', (tx) => tx.objectStore('courses').getAll())).map(fixCourse);
export const getCourse = async (id) =>
  fixCourse(await run('courses', 'readonly', (tx) => tx.objectStore('courses').get(id)));
export const saveCourse = (course) =>
  run('courses', 'readwrite', (tx) => tx.objectStore('courses').put(course));
export const deleteCourse = (id) =>
  run(['courses', 'lines'], 'readwrite', (tx) => {
    tx.objectStore('courses').delete(id);
    deleteLinesByPrefix(tx.objectStore('lines'), `c${id}|`);
  });

export const getLineRecords = () =>
  run('lines', 'readonly', (tx) => tx.objectStore('lines').getAll());
export const saveLineRecord = (record) =>
  run('lines', 'readwrite', (tx) => tx.objectStore('lines').put(record));
export const getDays = async () =>
  (await run('settings', 'readonly', (tx) => tx.objectStore('settings').get('days')))?.value ?? {};
export const saveDays = (value) =>
  run('settings', 'readwrite', (tx) => tx.objectStore('settings').put({ key: 'days', value }));
