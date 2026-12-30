import * as db from '../db.js';
import { askConfirm } from '../dialog.js';
import { prefs, setPrefs, loadPrefs, BOARDS, PIECES, BOARD_DEFAULTS, ARROWS } from '../prefs.js';
import { userArrows, brushes } from '../arrows.js';
import { getToken, setToken } from '../openings.js';
import { play } from '../sound.js';
import { Chessground } from '../../vendor/chessground.js';

const tabs = (active) => `<nav class="tabs">
  <a href="#settings" class="${active === 'main' ? 'on' : ''}">Общие</a>
  <a href="#settings/board" class="${active === 'board' ? 'on' : ''}">Доска</a></nav>`;

export function showSettings(screen, tab) {
  return tab === 'board' ? showBoardTab(screen) : showMain(screen);
}

function showMain(screen) {
  const toggle = (name, text) => `<label class="btn toggle">${text}
    <input type="checkbox" name="${name}" ${prefs[name] ? 'checked' : ''}></label>`;
  screen.innerHTML = `${tabs('main')}<div class="pad">
    ${toggle('sound', 'Звук')}${toggle('coords', 'Координаты на доске')}
    <label>Дневная цель, линий<select name="goal">${[5, 10, 20, 30].map((n) =>
      `<option ${prefs.goal === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Токен lichess (для статистики ходов)
      <input type="password" name="token" autocomplete="off"></label>
    <h2>Данные</h2>
    <button class="btn" data-export>Экспорт в файл</button>
    <label class="btn">Импорт из файла<input type="file" accept=".json" hidden></label></div>`;
  screen.querySelector('[name=token]').value = getToken();
  screen.querySelectorAll('[type=checkbox]').forEach((box) => {
    box.onchange = () => { setPrefs({ [box.name]: box.checked }); play('move'); };
  });
  screen.querySelector('[name=goal]').onchange = (e) => setPrefs({ goal: Number(e.target.value) });
  screen.querySelector('[name=token]').onchange = (e) => setToken(e.target.value);
  screen.querySelector('[data-export]').onclick = async () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(await db.exportAll())]));
    link.download = `chess-trainer-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  screen.querySelector('[type=file]').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // чтобы можно было выбрать тот же файл ещё раз
    if (!await askConfirm('Заменить данные?', 'Все текущие данные будут заменены данными из файла.', 'Заменить')) return;
    try {
      await db.importAll(JSON.parse(await file.text()));
      await loadPrefs();
      alert('Данные загружены.');
      location.hash = 'repertoires';
    } catch (error) {
      alert('Не удалось загрузить: ' + error.message);
    }
  };
}

function showBoardTab(screen) {
  const select = (name, text, options) => `<label>${text}<select name="${name}">
    ${Object.entries(options).map(([key, title]) =>
      `<option value="${key}" ${prefs[name] === key ? 'selected' : ''}>${title}</option>`).join('')}
    </select></label>`;
  const slider = (name, text, min, max) => `<label>${text}
    <input type="range" name="${name}" min="${min}" max="${max}" value="${prefs[name]}"></label>`;
  screen.innerHTML = `${tabs('board')}<div class="board preview"></div><div class="pad">
    ${select('pieces', 'Фигуры', PIECES)}
    ${select('board', 'Доска', Object.fromEntries(Object.entries(BOARDS).map(([k, v]) => [k, v[0]])))}
    ${select('arrow', 'Цвет стрелок', Object.fromEntries(Object.entries(ARROWS).map(([k, v]) => [k, v[0]])))}
    ${slider('brightness', 'Яркость', 50, 150)}
    ${slider('contrast', 'Контрастность', 50, 150)}
    ${slider('hue', 'Оттенок', 0, 360)}
    <button class="btn">Сбросить ползунки</button></div>`;
  const arrows = userArrows(screen.querySelector('.board'));
  const ground = Chessground(screen.querySelector('.board'), {
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R',
    lastMove: ['g8', 'f6'],
    coordinates: true,
    drawable: arrows.drawable,
  });
  const arrow = () => {
    ground.set({ drawable: { brushes: brushes() } });
    ground.setAutoShapes([{ orig: 'c2', dest: 'c3', brush: `h-${prefs.arrow}` }]);
  };
  arrows.sync(ground, 'preview');
  arrow();
  screen.querySelectorAll('select, [type=range]').forEach((input) => {
    input.oninput = () => setPrefs(
      { [input.name]: input.type === 'range' ? Number(input.value) : input.value }) || arrow();
  });
  screen.querySelector('button').onclick = () => {
    setPrefs(BOARD_DEFAULTS);
    for (const [name, value] of Object.entries(BOARD_DEFAULTS)) {
      screen.querySelector(`[name=${name}]`).value = value;
    }
  };
  return () => ground.destroy();
}
