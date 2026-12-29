// Итог занятия: круговая диаграмма и повтор линий с ошибками.
export function showSummary(screen, total, bad, onRetry, doneText, onDone) {
  const parts = [...screen.children];
  parts.forEach((el) => { el.hidden = true; });
  const good = total - bad;
  const box = document.createElement('div');
  box.className = 'pad summary';
  box.innerHTML = `<h2>Результат</h2>
    <div class="pie" style="--good:${total ? (100 * good) / total : 0}%"><b>${good} из ${total}</b></div>
    <div class="legend-row">
      <p class="legend good">Идеально: ${good}</p><p class="legend bad">С ошибками: ${bad}</p>
    </div>
    ${bad ? '<button class="btn primary big retry">Перепройти ошибочные</button>' : ''}
    <button class="btn big done">${doneText}</button>`;
  screen.append(box);
  box.querySelector('.done').onclick = onDone;
  if (bad) box.querySelector('.retry').onclick = () => {
    box.remove();
    parts.forEach((el) => { el.hidden = false; });
    onRetry();
  };
}
