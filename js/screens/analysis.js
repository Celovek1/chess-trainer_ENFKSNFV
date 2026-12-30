// Разбор сыгранной партии движком.
import { Chess } from '../../vendor/chess.js';
import { analyse, drawBar, BAR } from '../engine.js';
import { TAKEN, drawTaken } from '../material.js';
import { openBotSetup } from './bot.js';
import { createTrainBoard } from './common.js';

export async function showAnalysis(screen, isActive) {
  const data = JSON.parse(sessionStorage.getItem('game') ?? 'null');
  if (!data?.moves.length) return location.replace('#');
  screen.innerHTML = `${BAR}<div class="game">${TAKEN('top')}<div class="board"></div>${TAKEN('bottom')}</div><p class="status main">Анализирую…</p>
    <div class="pad"><div class="pair"><button class="btn prev">◀</button><button class="btn next">▶</button></div>
    <p class="summary"></p><div class="list sheet-moves"></div><button class="btn again">Новая партия</button></div>`;
  const $ = (s) => screen.querySelector(s);
  const board = createTrainBoard(screen, data.color, () => {});
  const game = new Chess(data.start);
  data.moves.forEach((san) => game.move(san));
  const moves = game.history({ verbose: true });
  const fens = [data.start, ...moves.map((m) => m.after)];
  const evals = [], marks = [];
  let at = 0;

  function show() {
    const position = new Chess(data.start);
    data.moves.slice(0, at).forEach((san) => position.move(san));
    const now = evals[at];
    board.show(position, false, { shapes: now?.best ? [`B${now.best}`] : [],
      badge: at ? { square: moves[at - 1].to, mark: marks[at - 1] } : undefined });
    drawTaken(screen, position, data.color);
    for (const b of screen.querySelectorAll('.mv')) b.toggleAttribute('aria-current', Number(b.dataset.i) === at);
    if (now) drawBar($('.evalbar'), now.cp);
    $('.main').textContent = at ? `${data.moves[at - 1]} ${{ '?!': '— неточность', '?': '— ошибка', '??': '— зевок' }[marks[at - 1]] ?? ''}` : 'Начало партии';
  }
  const go = (n) => { at = Math.max(0, Math.min(n, moves.length)); show(); };
  $('.prev').onclick = () => go(at - 1);
  $('.next').onclick = () => go(at + 1);
  $('.list').onclick = (e) => { if (e.target.dataset.i) go(Number(e.target.dataset.i)); };
  $('.again').onclick = openBotSetup;
  show();

  (async () => {
    for (let i = 0; i < fens.length; i++) {
      const position = new Chess(fens[i]);
      evals[i] = position.isGameOver()
        ? { cp: position.isCheckmate() ? (position.turn() === 'w' ? -10000 : 10000) : 0 }
        : await analyse(fens[i]);
      if (!isActive()) return;
      if (i) {
        const sign = moves[i - 1].color === 'w' ? 1 : -1;
        const clamp = (cp) => Math.max(-1000, Math.min(1000, cp));
        const loss = sign * (clamp(evals[i - 1].cp) - clamp(evals[i].cp));
        marks[i - 1] = loss >= 300 ? '??' : loss >= 150 ? '?' : loss >= 70 ? '?!' : '';
      }
      $('.main').textContent = `Анализирую: ${i + 1} из ${fens.length}`;
    }
    const kinds = { '?!': 'soft', '?': 'bad', '??': 'worst' };
    $('.list').innerHTML = moves.map((m, i) => {
      const [, turn, , , , number] = m.before.split(' ');
      const lead = turn === 'w' ? `<span>${number}.</span>` : i ? '' : `<span>${number}.</span><span></span>`;
      return `${lead}<button class="mv ${kinds[marks[i]] ?? ''}" data-i="${i + 1}">${m.san}${marks[i]}</button>`;
    }).join('');
    const own = marks.filter((_, i) => moves[i].color === data.color[0]);
    const count = (mark) => own.filter((m) => m === mark).length;
    $('.summary').textContent = `Ваши ошибки: зевков ${count('??')}, ошибок ${count('?')}, неточностей ${count('?!')}. Синяя стрелка — лучший ход.`;
    show();
  })().catch((error) => { $('.main').textContent = error.message; });
  return () => board.destroy();
}
