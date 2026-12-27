// Окно выбора фигуры. Возвращает 'q', 'r', 'b', 'n' или null (отмена).
export function askPromotion(container, color) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal';
    const pieces = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
    modal.innerHTML = '<div class="cg-wrap promo">' + Object.entries(pieces).map(([k, name]) =>
      `<button data-piece="${k}" aria-label="${name}"><piece class="${name} ${color}"></piece></button>`
    ).join('') + '</div>';
    modal.onclick = (e) => {
      const piece = e.target.closest('button')?.dataset.piece ?? null;
      modal.remove();
      resolve(piece);
    };
    container.append(modal);
  });
}

export const isPromotion = (game, from, to) =>
  game.moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.promotion);
