// Конструктор репертуара: ходы на доске сразу попадают в урок «Мои ветки».
import * as db from '../db.js';
import { loadOpenings, popularMoves } from '../openings.js';
import { Chess } from '../../vendor/chess.js';
import { analyse, drawBar, BAR } from '../engine.js';
import { key, createTrainBoard } from './common.js';

export async function showBuilder(screen, isActive, id, setHeader) {
  const [repertoire, lessons, openings] = await Promise.all([db.getRepertoire(id), db.getLessons(id),
    loadOpenings().catch((e) => { alert(e.message); return new Map(); })]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setHeader('Конструктор', `rep/${id}`);
  let mine = lessons.find((l) => l.builder);
  if (!mine) {
    mine = { title: 'Мои ветки', builder: true, startFen: new Chess().fen(), positions: {} };
    lessons.push(mine);
  }

  screen.innerHTML = `<p class="status line"></p>${BAR}<div class="board"></div>
    <p class="status main"></p><p class="moves"></p><div class="pad">
    <div class="options"></div>
    <div class="pair"><button class="btn back">Назад</button><button class="btn start">Сначала</button></div>
    <button class="btn danger remove">Убрать последний ход из «Моих веток»</button></div>`;
  const [nameText, question, movesText, options, remove] =
    ['.line', '.main', '.moves', '.options', '.remove'].map((s) => screen.querySelector(s));
  const game = new Chess();
  const board = createTrainBoard(screen, repertoire.color, (m) => play(m.san));
  const myTurn = () => (game.turn() === 'w' ? 'white' : 'black') === repertoire.color;
  const save = () => db.saveRepertoire(repertoire, lessons)
    .catch(() => alert('Не удалось сохранить.'));

  // добавляет весь путь от начала, чтобы ветка была связной
  function addPath() {
    const replay = new Chess();
    for (const san of game.history()) {
      const list = (mine.positions[key(replay)] ??= []);
      if (!list.includes(san)) list.push(san);
      replay.move(san);
    }
    save();
  }

  function play(san) {
    const own = myTurn();
    game.move(san);
    if (own) addPath(); // ход соперника сохраняется вместе с вашим ответом
    render();
  }

  async function render(silent = false) {
    const history = game.history();
    const fen = game.fen();
    const bar = screen.querySelector('.evalbar');
    bar.querySelector('i').style.width = '50%';
    bar.querySelector('b').textContent = '';
    board.show(game, 'any', { silent });
    const names = history.map((_, i) => openings.get(history.slice(0, history.length - i).join(' '))?.name);
    nameText.textContent = names.find(Boolean) ?? (history.length ? '' : 'Начальная позиция');
    movesText.textContent = history.join(' ');
    const last = history.at(-1);
    question.textContent = !myTurn() ? 'Какой ход соперника разобрать?'
      : last ? `Как вы ответите на ${last}?` : 'Ваш первый ход?';
    const prev = game.history({ verbose: true }).at(-1);
    remove.hidden = !prev || !mine.positions[key(new Chess(prev.before))]?.includes(prev.san);

    const saved = new Set(lessons.flatMap((l) => l.positions[key(game)] ?? []));
    const known = openings.get(history.join(' '))?.next ?? new Map();
    let best = '', popularNow = [], noteNow = '';
    const draw = (popular, note = '') => {
      popularNow = popular;
      noteNow = note;
      const share = new Map(popular.map((m) => [m.san, m.share]));
      const sans = [...new Set([...(best ? [best] : []), ...saved, ...share.keys(), ...known.keys()])].slice(0, 8);
      options.innerHTML = note + sans.map((san) => `<button class="btn option" data-san="${san}">
        <b>${san === best ? '★ ' : ''}${saved.has(san) ? '✓ ' : ''}${san}${share.has(san) ? ` · ${share.get(san)}%` : ''}</b>
        <small>${known.get(san) ?? ''}</small></button>`).join('');
    };
    draw([]);
    if (game.isGameOver()) {
      if (game.isCheckmate()) drawBar(bar, game.turn() === 'w' ? -10000 : 10000);
      else bar.querySelector('b').textContent = 'ничья';
    } else {
      analyse(fen).then(({ best: uci, cp }) => {
        if (!isActive() || game.fen() !== fen) return;
        best = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
        drawBar(bar, cp);
        board.show(game, 'any', { silent: true, shapes: [`B${uci}`] });
        draw(popularNow, noteNow);
      }).catch((error) => {
        if (isActive() && game.fen() === fen) bar.querySelector('b').textContent = 'нет Stockfish';
        console.warn(error);
      });
    }
    try {
      const popular = await popularMoves(fen);
      if (popular.length && isActive() && game.fen() === fen) draw(popular);
    } catch (error) {
      if (game.fen() === fen) draw([], `<p class="error">Статистика недоступна: ${error.message}</p>`);
    }
  }

  options.onclick = (e) => {
    const san = e.target.closest('[data-san]')?.dataset.san;
    if (san) play(san);
  };
  screen.querySelector('.back').onclick = () => { game.undo(); render(true); };
  screen.querySelector('.start').onclick = () => { game.reset(); render(true); };
  remove.onclick = () => {
    const { before, san } = game.undo();
    const fen = key(new Chess(before));
    mine.positions[fen] = mine.positions[fen].filter((s) => s !== san);
    if (!mine.positions[fen].length) delete mine.positions[fen];
    save();
    render(true);
  };
  render(true);
  return () => board.destroy();
}
