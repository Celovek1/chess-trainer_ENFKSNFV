// Stockfish работает в отдельном потоке (Web Worker), общение по протоколу UCI.
const FILE = new URL('../vendor/stockfish-19-lite-single.js', import.meta.url);
let worker, listener, chain = Promise.resolve();

function start() {
  if (worker) return;
  const current = new Worker(FILE);
  current.onmessage = (e) => { if (worker === current) listener?.(String(e.data)); };
  current.onerror = () => {
    if (worker !== current) return;
    worker = null;
    current.terminate();
    listener?.('error');
  };
  worker = current;
  current.postMessage('uci');
}

function stop() {
  if (worker) {
    const current = worker;
    worker = null;
    current.terminate();
  }
  listener = null;
}

// Возвращает { best: 'e2e4', cp } — cp с точки зрения белых (мат ≈ ±10000).
export function analyse(fen, { depth = 12, skill = 20, timeout = 20000 } = {}) {
  const job = chain.then(() => new Promise((resolve, reject) => {
    start();
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
    const current = worker;
    let cp = 0, done = false, timer;
    const finish = (callback, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (listener === onLine) listener = null;
      callback(value);
    };
    const onLine = (line) => {
      if (done) return;
      if (line === 'error') {
        stop();
        return finish(reject, new Error('Не найден Stockfish: положите два его файла в папку vendor.'));
      }
      const score = line.match(/ score (cp|mate) (-?\d+)/);
      if (score) {
        const n = Number(score[2]);
        cp = sign * (score[1] === 'cp' ? n : (n > 0 ? 10000 - n : -10000 - n));
      }
      if (line.startsWith('bestmove')) finish(resolve, { best: line.split(' ')[1], cp });
    };
    listener = onLine;
    timer = setTimeout(() => {
      if (done) return;
      stop();
      finish(reject, new Error('Stockfish не ответил вовремя.'));
    }, timeout);
    try {
      current.postMessage(`setoption name Skill Level value ${skill}`);
      current.postMessage(`position fen ${fen}`);
      current.postMessage(`go depth ${depth}`);
    } catch (error) {
      stop();
      finish(reject, error);
    }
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
