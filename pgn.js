// Разбор PGN с вариациями (в том числе целой студии Lichess).

// Шаг 1: текст -> главы, в каждой дерево ходов.
export function parsePgn(text) {
  const token = /\[\s*(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]|\{[^}]*\}|;[^\n]*|\(|\)|\$\d+|\d+\.+|1-0|0-1|1\/2-1\/2|\*|[^\s(){};[\]]+/g;
  const games = [];
  let game, node, stack, hasMoves;
  const start = () => {
    game = { headers: {}, root: { children: [] } };
    node = game.root;
    stack = [];
    hasMoves = false;
    games.push(game);
  };

  for (const [t, tag, value] of text.replace(/^\uFEFF/, '').matchAll(token)) {
    if (tag) {
      if (!game || hasMoves) start(); // заголовок после ходов = новая глава
      game.headers[tag] = value.replace(/\\(.)/g, '$1');
      continue;
    }
    if (t[0] === '{' && game && node !== game.root) {
      for (const [, list] of t.matchAll(/\[%c[as]l\s+([^\]]*)\]/g)) {
        (node.shapes ??= []).push(...list.split(',').map((s) => s.trim())
          .filter((s) => /^[GRYB]([a-h][1-8]){1,2}$/.test(s)));
      }
      const text = t.slice(1, -1).replace(/\[%[^\]]*\]/g, '').trim();
      if (text) node.comment = text;
    }
    if (/^(\{|;|\$|\d+\.)/.test(t)) continue; // комментарии, значки, номера
    if (!game) start();
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) { hasMoves = true; continue; }
    if (t === '(') {
      stack.push(node);
      node = node.parent ?? node; // вариант заменяет последний ход
    } else if (t === ')') {
      node = stack.pop() ?? node;
    } else {
      const san = t.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      if (!san) continue;
      let child = node.children.find((c) => c.san === san);
      if (!child) {
        child = { san, parent: node, children: [] };
        node.children.push(child);
      }
      node = child;
      hasMoves = true;
    }
  }
  return games;
}

// Шаг 2: главы -> уроки. Для каждой позиции запоминаем все ходы из неё.
export function buildLessons(text, Chess) {
  const lessons = [];
  const warnings = [];
  parsePgn(text).forEach(({ headers, root }, i) => {
    const title = headers.ChapterName
      || headers.Event?.split(': ').slice(1).join(': ')
      || headers.Event || `Урок ${i + 1}`;
    if (!root.children.length) return;
    if (headers.Variant && !/^(standard|from position)$/i.test(headers.Variant)) {
      warnings.push(`«${title}»: вариант шахмат ${headers.Variant} не поддерживается`);
      return;
    }
    let game;
    try {
      game = new Chess(headers.FEN); // без FEN это начальная позиция
    } catch {
      warnings.push(`«${title}»: неверная начальная позиция`);
      return;
    }
    const startFen = game.fen();
    const positions = {};
    const comments = {};
    const arrows = {};
    const walk = (node) => {
      const fen = game.fen().split(' ').slice(0, 4).join(' '); // без счётчиков
      for (const child of node.children) {
        let move;
        try { move = game.move(child.san); } catch { move = null; }
        if (!move) {
          warnings.push(`«${title}»: невозможный ход ${child.san}, ветка пропущена`);
          continue;
        }
        positions[fen] ??= [];
        if (!positions[fen].includes(move.san)) positions[fen].push(move.san);
        if (child.comment) comments[game.fen().split(' ').slice(0, 4).join(' ')] = child.comment;
        if (child.shapes) arrows[game.fen().split(' ').slice(0, 4).join(' ')] = child.shapes;
        walk(child);
        game.undo();
      }
    };
    walk(root);
    if (Object.keys(positions).length) lessons.push({ title, startFen, positions, comments, arrows });
  });
  return { lessons, warnings };
}
