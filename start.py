# Один раз скачивает библиотеки в папку vendor и запускает локальный сервер.
import http.server, functools, pathlib, urllib.request, webbrowser

ROOT = pathlib.Path(__file__).parent
CDN = 'https://cdn.jsdelivr.net/npm/'
CG = 'chessground@9.2.1'
FILES = {
    'chess.js': 'chess.js@1.4.0/+esm',
    'chessground.js': CG + '/+esm',
    'chessground.base.css': CG + '/assets/chessground.base.css',
    'chessground.brown.css': CG + '/assets/chessground.brown.css',
    'chessground.cburnett.css': CG + '/assets/chessground.cburnett.css',
}
for letter in 'abcde':  # названия дебютов
    FILES[f'openings-{letter}.tsv'] = (
        f'https://raw.githubusercontent.com/lichess-org/chess-openings/master/{letter}.tsv')

(ROOT / 'vendor').mkdir(exist_ok=True)
for name, url in FILES.items():
    path = ROOT / 'vendor' / name
    if not path.exists():
        print('Скачиваю', name)
        req = urllib.request.Request(url if url.startswith('https') else CDN + url, headers={'User-Agent': 'chess-trainer'})
        path.write_bytes(urllib.request.urlopen(req, timeout=60).read())

class Handler(http.server.SimpleHTTPRequestHandler):
    # запрещаем браузеру кэшировать файлы, чтобы обновления были видны сразу
    def send_head(self):
        del self.headers['If-Modified-Since']
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        if self.path.split('?')[0] in ('/', '/index.html'):
            self.send_header('Clear-Site-Data', '"cache"')  # только кэш, не данные
        super().end_headers()

    # без этого Windows иногда отдаёт .js с неверным типом
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript'}

server = http.server.ThreadingHTTPServer(
    ('127.0.0.1', 8000), functools.partial(Handler, directory=str(ROOT)))
print('Откройте http://localhost:8000  (остановить: Ctrl+C)')
webbrowser.open('http://localhost:8000')
server.serve_forever()
