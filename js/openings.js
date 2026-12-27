// Названия дебютов (список lichess chess-openings) и популярные ходы из базы lichess.
let index; // "e4 c5" -> { name, next: Map(ход -> название) }

export async function loadOpenings() {
  if (index) return index;
  const texts = await Promise.all([...'abcde'].map(async (letter) => {
    const res = await fetch(new URL(`../vendor/openings-${letter}.tsv`, import.meta.url));
    if (!res.ok) throw new Error('Нет списка дебютов. Перезапустите start.py с интернетом.');
    return res.text();
  }));
  index = new Map();
  const node = (key) => index.get(key) ?? index.set(key, { name: '', next: new Map() }).get(key);
  for (const row of texts.join('\n').split('\n')) {
    const [, name, pgn] = row.trim().split('\t');
    if (!pgn || pgn === 'pgn') continue;
    const moves = pgn.split(/\s+/).filter((t) => !/^\d+\.+$/.test(t));
    moves.forEach((san, i) => {
      const { next } = node(moves.slice(0, i).join(' '));
      if (!next.has(san) || i === moves.length - 1) next.set(san, name);
    });
    node(moves.join(' ')).name = name;
  }
  return index;
}

export const getToken = () => localStorage.getItem('lichessToken') ?? '';
export const setToken = (t) => localStorage.setItem('lichessToken', t.trim());

// [{ san, share }] или пустой список, если нет токена
export async function popularMoves(fen) {
  if (!getToken()) return [];
  const url = 'https://explorer.lichess.ovh/lichess?speeds=blitz,rapid,classical'
    + `&ratings=1600,1800,2000&moves=6&fen=${encodeURIComponent(fen)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error(`lichess ответил ${res.status}`);
  const data = await res.json();
  const games = (m) => m.white + m.draws + m.black;
  const total = games(data) || 1;
  return data.moves.map((m) => ({ san: m.san, share: Math.round((100 * games(m)) / total) }));
}
