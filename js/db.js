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
  return run(['repertoires', 'lessons', 'progress', 'mistakes'], 'readwrite', (tx) => {
    tx.objectStore('repertoires').delete(id);
    tx.objectStore('progress').delete(progressRange(id));
    deleteByRepertoire(tx.objectStore('lessons'), id);
    deleteByRepertoire(tx.objectStore('mistakes'), id);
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

export async function exportAll() {
  const data = {};
  for (const name of STORES) {
    data[name] = await run(name, 'readonly', (tx) => tx.objectStore(name).getAll());
  }
  return { app: 'chess-trainer', version: 1, data };
}

// Заменяет все данные. Если файл испорчен, транзакция отменится целиком.
export function importAll(backup) {
  if (backup?.data) { backup.data.courses ??= []; backup.data.lines ??= []; } // копии, сделанные до курсов
  if (backup?.app !== 'chess-trainer' || !STORES.every((n) => Array.isArray(backup.data?.[n]))) {
    throw new Error('Это не файл резервной копии тренажёра.');
  }
  return run(STORES, 'readwrite', (tx) => {
    for (const name of STORES) {
      const store = tx.objectStore(name);
      store.clear();
      backup.data[name].forEach((item) => store.put(item));
    }
  });
}

// дополняет курс, в котором не хватает полей
function fixCourse(course) {
  if (!course) return course;
  course.chapters ??= [];
  for (const chapter of course.chapters) {
    chapter.lessons ??= [];
    for (const lesson of chapter.lessons) {
      lesson.lines = (lesson.lines ?? []).filter((l) => l.moves && l.start);
      lesson.comments ??= {};
      lesson.done ??= 0;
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
  run('courses', 'readwrite', (tx) => tx.objectStore('courses').delete(id));

export const getLineRecords = () =>
  run('lines', 'readonly', (tx) => tx.objectStore('lines').getAll());
export const saveLineRecord = (record) =>
  run('lines', 'readwrite', (tx) => tx.objectStore('lines').put(record));
export const getDays = async () =>
  (await run('settings', 'readonly', (tx) => tx.objectStore('settings').get('days')))?.value ?? {};
export const saveDays = (value) =>
  run('settings', 'readwrite', (tx) => tx.objectStore('settings').put({ key: 'days', value }));
