// Звуки создаются прямо в браузере, файлы не нужны.
import { prefs } from './prefs.js';
let audio;

function tone(freq, start, length, type = 'triangle', volume = 0.25) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const t = audio.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + length);
}

const sounds = {
  move: () => tone(220, 0, 0.08),
  capture: () => { tone(160, 0, 0.1, 'square', 0.15); tone(320, 0.02, 0.06); },
  check: () => { tone(660, 0, 0.1); tone(880, 0.09, 0.15); },
  error: () => { tone(150, 0, 0.18, 'sawtooth', 0.15); tone(110, 0.15, 0.25, 'sawtooth', 0.15); },
};

export function play(name) {
  if (!prefs.sound) return;
  audio ??= new AudioContext();
  audio.resume(); // браузер разрешает звук только после первого касания
  sounds[name]();
}

export const playMove = (san) =>
  play(/[+#]/.test(san) ? 'check' : san.includes('x') ? 'capture' : 'move');
