// Стрелки, нарисованные пользователем, живут, пока не сменится позиция.
import { prefs, BRUSHES, ARROWS } from './prefs.js';

// brush «green» — это обычная стрелка правой кнопкой мыши: даём ей выбранный цвет
export const brushes = () => ({
  ...Object.fromEntries(Object.entries(BRUSHES).map(([n, b]) => [`h-${n}`, b])),
  red: BRUSHES.red, blue: BRUSHES.blue, yellow: BRUSHES.yellow,
  green: BRUSHES[prefs.arrow] ?? BRUSHES.green,
});

export function userArrows(element) {
  let ground, fen, saved = [], leftClick = false;
  let lastKey, lastTime = 0, lastTouch = 0;
  function tap(x, y) {
    leftClick = true;
    const key = ground?.getKeyAtDomPos([x, y]);
    const empty = key && !ground.state.pieces.has(key);
    if (empty && key === lastKey && Date.now() - lastTime < 400) {
      setTimeout(() => { saved = []; ground.setShapes([]); });
    }
    lastKey = empty ? key : null;
    lastTime = Date.now();
  }
  element.addEventListener('mousedown', (e) => {
    leftClick = e.button === 0;
    if (leftClick && Date.now() - lastTouch > 600) tap(e.clientX, e.clientY);
  }, true);
  element.addEventListener('touchstart', (e) => {
    lastTouch = Date.now();
    tap(e.touches[0].clientX, e.touches[0].clientY);
  }, { capture: true, passive: true });
  return {
    drawable: {
      brushes: brushes(),
      eraseOnClick: false,
      onChange: (shapes) => {
        // обычное нажатие пытается стереть стрелки: возвращаем их
        if (!shapes.length && leftClick) queueMicrotask(() => ground.setShapes([...saved]));
        else saved = [...shapes];
      },
    },
    // вызывать после каждого ground.set
    sync(g, newFen) {
      ground = g;
      if (newFen !== fen) saved = [];
      fen = newFen;
      ground.setShapes([...saved]);
    },
  };
}
