// Съеденные фигуры и перевес в пешках.
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

// side: 'w' | 'b' — чьи трофеи показывать
export function takenStrip(position, side) {
  const taken = position.history({ verbose: true })
    .filter((m) => m.color === side && m.captured).map((m) => m.captured)
    .sort((a, b) => VALUE[a] - VALUE[b]);
  const balance = position.board().flat().filter(Boolean)
    .reduce((sum, p) => sum + (p.color === side ? 1 : -1) * VALUE[p.type], 0);
  const color = side === 'w' ? 'black' : 'white';
  return taken.map((t) => `<piece class="${NAME[t]} ${color}"></piece>`).join('')
    + (balance > 0 ? `<b>+${balance}</b>` : '');
}

export const TAKEN = (place) => `<div class="cg-wrap taken ${place}" role="img"></div>`;

export function drawTaken(screen, position, myColor) {
  const mine = myColor[0], theirs = mine === 'w' ? 'b' : 'w';
  for (const [place, side, who] of [['top', theirs, 'соперником'], ['bottom', mine, 'вами']]) {
    const strip = screen.querySelector(`.taken.${place}`);
    strip.innerHTML = takenStrip(position, side);
    const count = strip.querySelectorAll('piece').length;
    strip.setAttribute('aria-label', `Взято ${who}: ${count}. ${strip.querySelector('b')?.textContent ?? ''}`);
  }
}
