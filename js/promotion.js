// Окно выбора фигуры. Возвращает 'q', 'r', 'b', 'n' или null (отмена).
import { openDialog } from './dialog.js';

export async function askPromotion(container, color) {
  const pieces = { q: ['queen', 'Ферзь'], r: ['rook', 'Ладья'], b: ['bishop', 'Слон'], n: ['knight', 'Конь'] };
  const { result } = openDialog('Превращение пешки', '<div class="cg-wrap promo">' + Object.entries(pieces)
    .map(([k, [name, label]]) =>
      `<button value="${k}" aria-label="${label}"><piece class="${name} ${color}"></piece></button>`).join('') + '</div>');
  return (await result) || null;
}

export const isPromotion = (game, from, to) =>
  game.moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.promotion);
