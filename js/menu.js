// Меню действий по значку ⚙. items: [[подпись, функция, опасное?]]
import { openDialog, esc } from './dialog.js';

export const gear = (attrs, label = 'Действия') =>
  `<button class="gear" aria-label="${esc(label)}" ${attrs}>⚙︎</button>`;

export async function openMenu(items, title = 'Действия') {
  const { result } = openDialog(title, `${items.map(([text, , danger], i) =>
    `<button class="btn ${danger ? 'danger' : ''}" value="${i}">${text}</button>`).join('')}
    <button class="btn" value="">Отмена</button>`, 'bottom');
  const i = await result;
  if (i !== '') items[i][1]();
}
