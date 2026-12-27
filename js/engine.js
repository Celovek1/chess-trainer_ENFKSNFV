// Stockfish работает в отдельном потоке (Web Worker), общение по протоколу UCI.
const FILE = new URL('../vendor/stockfish-19-lite-single.js', import.meta.url);
let worker, listener, chain = Promise.resolve();

function start() {
  if (worker) return;
  worker = new Worker(FILE);
  worker.onmessage = (e) => listener?.(String(e.data));
  worker.onerror = () => { listener?.('error'); worker = null; };
  worker.postMessage('uci');
}

// Возвращает { best: 'e2e4', cp } — cp с точки зрения белых (мат ≈ ±10000).
export function analyse(fen, { depth = 12, skill = 20 } = {}) {
  const job = chain.then(() => new Promise((resolve, reject) => {
    start();
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
    let cp = 0;
    listener = (line) => {
      if (line === 'error') {
        return reject(new Error('Не найден Stockfish: положите два его файла в папку vendor.'));
      }
      const score = line.match(/ score (cp|mate) (-?\d+)/);
      if (score) {
        const n = Number(score[2]);
        cp = sign * (score[1] === 'cp' ? n : (n > 0 ? 10000 - n : -10000 - n));
      }
      if (line.startsWith('bestmove')) resolve({ best: line.split(' ')[1], cp });
    };
    worker.postMessage(`setoption name Skill Level value ${skill}`);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  }));
  chain = job.catch(() => {});
  return job;
}

export const evalText = (cp) => (Math.abs(cp) > 9000 ? (cp > 0 ? 'мат белых' : 'мат чёрных')
  : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);

export function drawBar(bar, cp) {
  bar.firstElementChild.style.width = `${50 + 50 * Math.tanh(cp / 400)}%`;
  bar.lastElementChild.textContent = evalText(cp);
}
export const BAR = '<div class="evalbar"><i style="width:50%"></i><b></b></div>';
