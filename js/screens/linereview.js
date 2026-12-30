import { askText } from '../dialog.js';
// Тренировка целых линий: по сроку («due») или трудных («hard»).
import { allLines, dueLines, hardLines, recordLine, practiceLines, courseLines, setComment } from '../linestore.js';
import { showSummary } from '../summary.js';
import { play } from '../sound.js';
import { Chess } from '../../vendor/chess.js';
import { createTrainBoard, sameMove, movesByPosition, key } from './common.js';

export async function showLineReview(screen, isActive, mode, count, courseId, setHeader) {
  const all = await allLines();
  if (!isActive()) return;
  const back = { n: 'practice', g: 'games', c: `course/${courseId}` }[mode] ?? '';
  setHeader(mode === 'hard' ? 'Трудные линии' : 'Повторение линий', back);
  let queue = mode === 'n' ? practiceLines(all, Number(count))
    : mode === 'c' ? courseLines(all, courseId, Number(count))
    : mode === 'g' ? all.filter((l) => l.key.startsWith(`c${courseId}|`)
      && movesByPosition([l]).has(sessionStorage.getItem('fen')))
    : (mode === 'hard' ? hardLines : dueLines)(all);
  if (!queue.length) {
    screen.innerHTML = '<p class="pad">Сейчас таких линий нет.</p>';
    return;
  }
  screen.innerHTML = `<p class="status line"></p><div class="board"></div>
    <p class="status main" aria-live="polite"></p><p class="status comment"></p>
    <div class="pad"><button class="btn note" hidden>Комментарий</button><button class="btn hint">Подсказка</button><button class="btn primary next" hidden></button><a class="btn" href="#${back}">Выйти</a></div>`;
  const [lineText, status, hintButton, next] =
    ['.line', '.main', '.hint', '.next'].map((s) => screen.querySelector(s));
  const source = (line) => line.key.split('|')[0];
  const others = new Map([...new Set(queue.map(source))]
    .map((s) => [s, movesByPosition(all.filter((l) => source(l) === s))]));
  let retry = false, bad = [];
  let index = 0, board, game, move, ply, level, clean, saved, timer;

  function startLine() {
    const line = queue[index];
    board?.destroy();
    board = createTrainBoard(screen, line.color, onMove); // цвет у линий разный
    game = new Chess(line.start);
    ply = 0;
    clean = true;
    saved = false;
    next.hidden = true;
    lineText.textContent = `${index + 1} из ${queue.length} · ${line.title}`;
    turn();
  }

  const [comment, note] = ['.comment', '.note'].map((s) => screen.querySelector(s));
  // позиция, комментарий к которой сейчас уместен
  let shown;
  const explain = (fen) => {
    shown = fen;
    comment.textContent = queue[index].comments?.[fen] ?? '';
    note.hidden = !queue[index].comments;
  };
  note.onclick = async () => {
    const text = await askText('Комментарий к ходу', queue[index].comments[shown] ?? '', true);
    if (text === null) return;
    await setComment(queue[index], shown, text.trim());
    explain(shown);
  };

  function turn() {
    const line = queue[index];
    comment.textContent = '';
    note.hidden = true;
    hintButton.hidden = true;
    if (ply === line.moves.length) return endLine();
    const { from, to, promotion, san } = new Chess(game.fen()).move(line.moves[ply]);
    move = { from, to, promotion, san };
    const mine = (game.turn() === 'w' ? 'white' : 'black') === line.color;
    level = 0;
    hintButton.hidden = !mine;
    status.textContent = mine ? 'Ваш ход' : 'Ходит соперник…';
    board.show(game, mine);
    if (!mine) timer = setTimeout(advance, 600);
  }

  function advance() {
    game.move(move.san);
    ply++;
    turn();
  }

  function showHint(prefix = '') {
    clean = false;
    level = Math.min(level + 1, 2);
    const probe = new Chess(game.fen());
    probe.move(move.san);
    explain(key(probe));
    board.show(game, true, { moves: [move], level });
    status.textContent = prefix + (level === 1 ? 'Ходит подсвеченная фигура.' : `Нужен ход ${move.san}.`);
  }

  function onMove(played) {
    if (sameMove(played, move)) return advance();
    if (others.get(source(queue[index])).get(key(game))?.has(played.san)) {
      board.show(game, true, { moves: [move], level: 2 });
      status.textContent = `Это ход из другой линии. Здесь нужен ${move.san}.`;
      return;
    }
    play('error');
    showHint('Ошибка. ');
  }

  async function endLine() {
    explain(key(game));
    board.show(game, false, { shapes: queue[index].shapes });
    const last = index === queue.length - 1;
    status.textContent = clean ? 'Линия пройдена без ошибок!' : 'Пройдена с ошибками.';
    saved = true;
    if (!clean) bad.push(queue[index]);
    if (!retry) await recordLine(queue[index].key, clean);
    next.textContent = last ? 'Результат' : 'Следующая линия';
    next.hidden = false;
    next.onclick = () => {
      if (!last) { index++; return startLine(); }
      showSummary(screen, queue.length, bad.length, () => {
        queue = bad;
        bad = [];
        index = 0;
        retry = true;
        startLine();
      }, 'Готово', () => { location.hash = back; });
    };
  }

  hintButton.onclick = () => showHint();
  startLine();
  return () => {
    // вышли посреди линии после ошибки: ошибку запоминаем, в цель не считаем
    if (!clean && !saved && !retry) recordLine(queue[index].key, false, false);
    clearTimeout(timer);
    board.destroy();
  };
}
