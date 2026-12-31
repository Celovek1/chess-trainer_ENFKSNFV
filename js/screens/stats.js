import * as db from '../db.js';
import { allLines, repertoireLines } from '../linestore.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function showStats(screen, isActive, repertoireId, setHeader) {
  const id = Number(repertoireId);
  const [repertoire, all] = await Promise.all([db.getRepertoire(id), allLines()]);
  if (!isActive()) return;
  if (!repertoire) return location.replace('#repertoires');
  setHeader('Статистика', `rep/${id}`);

  const lines = repertoireLines(all, id);
  const endOfDay = new Date().setHours(23, 59, 59, 999);
  const correct = lines.reduce((sum, l) => sum + (l.record?.correct ?? 0), 0);
  const wrong = lines.reduce((sum, l) => sum + (l.record?.wrong ?? 0), 0);
  const hard = lines.filter((l) => l.record?.wrong).sort((a, b) => b.record.wrong - a.record.wrong);

  screen.innerHTML = `<div class="pad">
    <p>Выучено линий: <b>${lines.filter((l) => l.record?.step > 0).length} из ${lines.length}</b></p>
    <p>К повторению сегодня: <b>${lines.filter((l) => l.record && l.record.due <= endOfDay).length}</b></p>
    <p>Точность: <b>${correct + wrong ? `${Math.round((100 * correct) / (correct + wrong))}%` : 'нет ответов'}</b></p>
    <h2>Трудные линии</h2>
    ${hard.slice(0, 5).map((l) => `<div class="panel item"><b>${esc(l.title)}</b><small>ошибок: ${l.record.wrong}</small></div>`).join('')
      || '<p>Ошибок пока нет.</p>'}</div>`;
}
