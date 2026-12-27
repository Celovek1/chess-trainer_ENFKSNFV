// Стрелки, нарисованные пользователем, живут, пока не сменится позиция.
import { prefs, BRUSHES } from './prefs.js';

// brush «green» — это обычная стрелка правой кнопкой мыши: даём ей выбранный цвет
export const brushes = () => ({
  ...Object.fromEntries(Object.entries(BRUSHES).map(([n, b]) => [`h-${n}`, b])),
  red: BRUSHES.red, blue: BRUSHES.blue, yellow: BRUSHES.yellow,
  green: BRUSHES[prefs.arrow] ?? BRUSHES.green,
});

// Как правая кнопка мыши: такая же стрелка убирается, другого цвета — заменяет.
function toggleShape(shapes, shape) {
  const same = (s) => s.orig === shape.orig && s.dest === shape.dest;
  const previous = shapes.find(same);
  const rest = shapes.filter((s) => !same(s));
  return !previous || previous.brush !== shape.brush ? [...rest, shape] : rest;
}

const byId = (list, id) => [...list].find((t) => t.identifier === id);

export function userArrows(element) {
  let ground, fen, saved = [], leftClick = false;
  let lastKey, lastTime = 0, lastTouch = 0;
  // На сенсорном экране палец на пустом поле включает рисование,
  // второй палец рисует стрелку от любого поля, в том числе занятого фигурой.
  let hold, drawing;
  const blocked = new Set(); // лишние пальцы, события которых не пускаем на доску

  const keyAt = (touch) => ground?.getKeyAtDomPos([touch.clientX, touch.clientY]);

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

  function showPreview() {
    if (!ground) return;
    const shapes = drawing?.dest
      ? toggleShape(saved, { orig: drawing.orig, dest: drawing.dest, brush: 'green' })
      : [...saved];
    ground.setShapes(shapes);
  }

  function updateDraw(touch) {
    const dest = keyAt(touch);
    drawing.dest = dest && dest !== drawing.orig ? dest : undefined;
    showPreview();
  }

  function endDraw(commit) {
    if (!drawing) return;
    const shape = commit && drawing.dest && {
      orig: drawing.orig, dest: drawing.dest, brush: 'green',
    };
    const next = shape ? toggleShape(saved, shape) : saved;
    drawing = null;
    saved = next;
    showPreview();
  }

  function block(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  element.addEventListener('mousedown', (e) => {
    leftClick = e.button === 0;
    if (leftClick && Date.now() - lastTouch > 600) tap(e.clientX, e.clientY);
  }, true);

  element.addEventListener('touchstart', (e) => {
    lastTouch = Date.now();
    if (drawing) { // лишний палец во время рисования не должен трогать доску
      for (const t of e.changedTouches) blocked.add(t.identifier);
      block(e);
      return;
    }
    if (hold) {
      if (!byId(e.touches, hold.id)) hold = null;
      else {
        const second = [...e.changedTouches].find((t) => t.identifier !== hold.id);
        if (second) {
          for (const t of e.changedTouches) {
            if (t.identifier !== second.identifier) blocked.add(t.identifier);
          }
          lastKey = null; // это не второе нажатие для очистки стрелок
          const orig = keyAt(second);
          if (orig) {
            drawing = { id: second.identifier, orig, dest: undefined };
            block(e);
            updateDraw(second);
          } else {
            blocked.add(second.identifier);
            block(e);
          }
          return;
        }
        if (e.changedTouches.length) {
          for (const t of e.changedTouches) blocked.add(t.identifier);
          block(e);
        }
        return;
      }
    }
    if (blocked.size) {
      for (const t of e.changedTouches) blocked.add(t.identifier);
      block(e);
      return;
    }
    if (e.touches.length !== 1) return;
    const touch = e.changedTouches[0] ?? e.touches[0];
    tap(touch.clientX, touch.clientY);
    const key = keyAt(touch);
    const empty = key && !ground?.state.pieces.has(key);
    // Держать можно только пустое поле; выбранной фигуре и перетаскиванию не мешаем.
    if (empty && !ground.state.selected && !ground.state.draggable?.current) {
      hold = { id: touch.identifier, key };
      e.preventDefault(); // страница не должна прокручиваться, пока ждём второй палец
    }
  }, { capture: true, passive: false });

  element.addEventListener('touchmove', (e) => {
    if (drawing) {
      block(e);
      const touch = byId(e.changedTouches, drawing.id) ?? byId(e.touches, drawing.id);
      if (touch) updateDraw(touch);
      return;
    }
    if (blocked.size && [...e.changedTouches].some((t) => blocked.has(t.identifier))) {
      block(e);
      return;
    }
    if (hold) {
      const touch = byId(e.changedTouches, hold.id);
      if (!touch) return;
      e.preventDefault();
      if (keyAt(touch) !== hold.key) { // палец ушёл с исходного поля
        hold = null;
        lastKey = null;
      }
    }
  }, { capture: true, passive: false });

  element.addEventListener('touchend', (e) => {
    lastTouch = Date.now();
    let stop = false;
    for (const t of e.changedTouches) if (blocked.delete(t.identifier)) stop = true;
    if (drawing) {
      if (byId(e.changedTouches, drawing.id)) {
        endDraw(true);
        block(e);
        stop = false;
      }
      if (hold && byId(e.changedTouches, hold.id)) {
        if (drawing) { // палец-основание подняли раньше второго — стрелку не сохраняем
          const drawId = drawing.id;
          endDraw(false);
          if (byId(e.touches, drawId)) blocked.add(drawId);
          e.preventDefault();
          stop = true;
        }
        hold = null;
      }
      if (stop) e.stopPropagation();
      return;
    }
    if (hold && byId(e.changedTouches, hold.id)) hold = null;
    if (stop) e.stopPropagation();
  }, { capture: true, passive: false });

  element.addEventListener('touchcancel', (e) => {
    lastTouch = Date.now();
    const wasActive = !!(drawing || hold || blocked.size);
    if (drawing) endDraw(false);
    for (const t of e.touches) blocked.add(t.identifier); // оставшиеся пальцы глушим до поднятия
    for (const t of e.changedTouches) blocked.delete(t.identifier);
    hold = null;
    if (wasActive) e.stopPropagation();
  }, { capture: true, passive: false });

  return {
    drawable: {
      brushes: brushes(),
      eraseOnClick: false,
      onChange: (shapes) => {
        // обычное нажатие пытается стереть стрелки: возвращаем их
        if (!shapes.length && leftClick) queueMicrotask(showPreview);
        else saved = [...shapes];
      },
    },
    // вызывать после каждого ground.set
    sync(g, newFen) {
      ground = g;
      if (newFen !== fen) {
        saved = [];
        hold = drawing = null;
        blocked.clear();
      }
      fen = newFen;
      ground.setShapes([...saved]);
    },
  };
}
