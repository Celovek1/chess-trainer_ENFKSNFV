// Настройки приложения: хранятся в IndexedDB и применяются ко всей странице.
import * as db from './db.js';

export const BOARDS = { green: ['Зелёная', 'green.png'], grey: ['Серая', 'grey.jpg'], marble: ['Мрамор', 'marble.jpg'] };
export const PIECES = { cburnett: 'Обычные', maestro: 'Maestro', fresca: 'Fresca', riohacha: 'Riohacha', pixel: 'Pixel' };
export const BOARD_DEFAULTS = { brightness: 100, contrast: 100, hue: 0 };
export const ARROWS = { green: ['Зелёный', '#15781b'], blue: ['Синий', '#003088'],
  red: ['Красный', '#882020'], yellow: ['Жёлтый', '#e68f00'] };
// тонкие стрелки, как в мобильном lichess
export const BRUSHES = Object.fromEntries(Object.entries(ARROWS).map(([name, [, color]]) =>
  [name, { key: `a-${name}`, color, opacity: 0.8, lineWidth: 10 }]));
const DEFAULTS = { goal: 10, arrow: 'green', sound: true, coords: true, board: 'green', pieces: 'cburnett', ...BOARD_DEFAULTS };
export const prefs = { ...DEFAULTS };

export function applyPrefs() {
  const root = document.documentElement;
  root.style.setProperty('--arrow', (ARROWS[prefs.arrow] ?? ARROWS.green)[1]);
  root.dataset.pieces = prefs.pieces;
  root.classList.toggle('no-coords', !prefs.coords);
  const file = (BOARDS[prefs.board] ?? BOARDS.green)[1];
  root.style.setProperty('--board', `url("${new URL(`../assets/boards/${file}`, import.meta.url)}")`);
  root.style.setProperty('--board-filter',
    `brightness(${prefs.brightness}%) contrast(${prefs.contrast}%) hue-rotate(${prefs.hue}deg)`);
}

export async function loadPrefs() {
  Object.assign(prefs, DEFAULTS, (await db.getPrefs())?.value);
  applyPrefs();
}

export function setPrefs(changes) {
  Object.assign(prefs, changes);
  applyPrefs();
  db.savePrefs({ ...prefs });
}
