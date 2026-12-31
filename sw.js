// Service worker: сохраняет файлы приложения, чтобы оно работало без интернета.
const CACHE = 'chess-trainer';
const FILES = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "assets/boards/green.png",
 "assets/boards/grey.jpg",
 "assets/boards/marble.jpg",
 "assets/pieces/fresca/bB.svg",
 "assets/pieces/fresca/bK.svg",
 "assets/pieces/fresca/bN.svg",
 "assets/pieces/fresca/bP.svg",
 "assets/pieces/fresca/bQ.svg",
 "assets/pieces/fresca/bR.svg",
 "assets/pieces/fresca/wB.svg",
 "assets/pieces/fresca/wK.svg",
 "assets/pieces/fresca/wN.svg",
 "assets/pieces/fresca/wP.svg",
 "assets/pieces/fresca/wQ.svg",
 "assets/pieces/fresca/wR.svg",
 "assets/pieces/maestro/bB.svg",
 "assets/pieces/maestro/bK.svg",
 "assets/pieces/maestro/bN.svg",
 "assets/pieces/maestro/bP.svg",
 "assets/pieces/maestro/bQ.svg",
 "assets/pieces/maestro/bR.svg",
 "assets/pieces/maestro/wB.svg",
 "assets/pieces/maestro/wK.svg",
 "assets/pieces/maestro/wN.svg",
 "assets/pieces/maestro/wP.svg",
 "assets/pieces/maestro/wQ.svg",
 "assets/pieces/maestro/wR.svg",
 "assets/pieces/pixel/bB.svg",
 "assets/pieces/pixel/bK.svg",
 "assets/pieces/pixel/bN.svg",
 "assets/pieces/pixel/bP.svg",
 "assets/pieces/pixel/bQ.svg",
 "assets/pieces/pixel/bR.svg",
 "assets/pieces/pixel/wB.svg",
 "assets/pieces/pixel/wK.svg",
 "assets/pieces/pixel/wN.svg",
 "assets/pieces/pixel/wP.svg",
 "assets/pieces/pixel/wQ.svg",
 "assets/pieces/pixel/wR.svg",
 "assets/pieces/riohacha/bB.svg",
 "assets/pieces/riohacha/bK.svg",
 "assets/pieces/riohacha/bN.svg",
 "assets/pieces/riohacha/bP.svg",
 "assets/pieces/riohacha/bQ.svg",
 "assets/pieces/riohacha/bR.svg",
 "assets/pieces/riohacha/wB.svg",
 "assets/pieces/riohacha/wK.svg",
 "assets/pieces/riohacha/wN.svg",
 "assets/pieces/riohacha/wP.svg",
 "assets/pieces/riohacha/wQ.svg",
 "assets/pieces/riohacha/wR.svg",
 "css/pieces.css",
 "css/style.css",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "js/app.js",
 "js/dialog.js",
 "js/fromcourse.js",
 "js/material.js",
 "js/arrows.js",
 "js/coursefile.js",
 "js/db.js",
 "js/linestore.js",
 "js/menu.js",
 "js/pgnexport.js",
 "js/openings.js",
 "js/pgn.js",
 "js/prefs.js",
 "js/promotion.js",
 "js/screens/builder.js",
 "js/screens/common.js",
 "js/screens/courses.js",
 "js/screens/home.js",
 "js/screens/linereview.js",
 "js/screens/player.js",
 "js/screens/repertoires.js",
 "js/screens/review.js",
 "js/screens/settings.js",
 "js/screens/stats.js",
 "js/screens/training.js",
 "js/sound.js",
 "js/srs.js",
 "js/steps.js",
 "js/summary.js",
 "js/names.js",
 "js/engine.js",
 "js/screens/bot.js",
 "js/screens/analysis.js",
 "vendor/stockfish-19-lite-single.js",
 "vendor/stockfish-19-lite-single.wasm",
 "js/calendar.js",
 "js/screens/games.js",
 "js/screens/editor.js",
 "js/screens/comments.js",
 "js/variations.js",
 "vendor/chess.js",
 "vendor/chessground.base.css",
 "vendor/chessground.brown.css",
 "vendor/chessground.cburnett.css",
 "vendor/chessground.js",
 "vendor/openings-a.tsv",
 "vendor/openings-b.tsv",
 "vendor/openings-c.tsv",
 "vendor/openings-d.tsv",
 "vendor/openings-e.tsv"
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    Promise.allSettled(FILES.map((file) => cache.add(file)))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

// Есть интернет: берём свежий файл и запоминаем. Нет: отдаём сохранённый.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
