// Маленькое меню действий по значку шестерёнки. items: [[подпись, функция, опасное?]]
export const gear = (attrs) => `<button class="gear" aria-label="Действия" ${attrs}>
  <svg class="i" aria-hidden="true"><use href="#i-gear"/></svg></button>`;

export function openMenu(items) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `<div class="sheet">${items.map(([text, , danger], i) =>
    `<button class="btn ${danger ? 'danger' : ''}" data-i="${i}">${text}</button>`).join('')}
    <button class="btn">Отмена</button></div>`;
  modal.onclick = (e) => {
    const i = e.target.dataset.i;
    if (e.target === modal || e.target.closest('button')) modal.remove();
    if (i !== undefined) items[i][1]();
  };
  document.getElementById('screen').append(modal);
}
