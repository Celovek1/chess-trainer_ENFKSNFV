import * as db from '../db.js';
import { buildLines } from '../variations.js';
import { Chess } from '../../vendor/chess.js';
import { key, buildGraph } from './common.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function showStats(screen, isActive, repertoireId, setHeader) {
  const [repertoire, lessons, records, mistakes] = await Promise.all([
    db.getRepertoire(repertoireId), db.getLessons(repertoireId),
    db.getProgress(repertoireId), db.getMistakes(repertoireId)]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setHeader('Статистика', `rep/${repertoireId}`);

  const progress = new Map(records.map((r) => [r.fen, r]));
  const all = new Set();
  const paths = {}; // позиция -> ходы, которые к ней ведут
  const rows = lessons.map((lesson) => {
    const mine = Object.keys(lesson.positions)
      .filter((fen) => fen.split(' ')[1] === repertoire.color[0]);
    let correct = 0, wrong = 0;
    for (const fen of mine) {
      all.add(fen);
      correct += progress.get(fen)?.correct ?? 0;
      wrong += progress.get(fen)?.wrong ?? 0;
    }
    const lines = buildLines(buildGraph(lesson.positions), key(new Chess(lesson.startFen)));
    for (const line of lines) {
      line.forEach(({ fen }, i) => {
        paths[fen] ??= line.slice(0, i).map((s) => s.move.san).join(' ');
      });
    }
    const accuracy = correct + wrong
      ? `${Math.round((100 * correct) / (correct + wrong))}%` : 'нет ответов';
    return `<div class="drow"><b>${esc(lesson.title)}</b><small>точность: ${accuracy}</small></div>`;
  });

  const mine = [...all].map((fen) => progress.get(fen)).filter(Boolean);
  const endOfDay = new Date().setHours(23, 59, 59, 999);
  const top = new Map();
  for (const m of mistakes.filter((m) => all.has(m.fen))) {
    const id = `${m.fen} ${m.played}`;
    top.set(id, { ...m, count: (top.get(id)?.count ?? 0) + 1 });
  }

  const topMistakes = [...top.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  screen.innerHTML = `<div class="pad">
    <div class="stat-pair">
      <div class="stat"><b>${mine.filter((r) => r.step > 0).length}<small>из ${all.size}</small></b>
        <span>выучено позиций</span></div>
      <div class="stat"><b>${mine.filter((r) => r.due <= endOfDay).length}</b>
        <span>к повторению сегодня</span></div>
    </div>
    <h2>Точность по урокам</h2>
    <div class="rows">${rows.join('')}</div>
    <h2>Частые ошибки</h2>
    ${topMistakes.length ? `<div class="rows">${topMistakes.map((m) =>
      `<div class="drow"><b>${esc(m.played)} вместо ${esc(m.expected.join(' / '))} (×${m.count})</b>
       <small>${esc(m.lesson)}: ${esc(paths[m.fen] || 'начальная позиция')}</small></div>`).join('')}</div>`
      : '<p class="empty">Ошибок пока нет.</p>'}</div>`;
}
