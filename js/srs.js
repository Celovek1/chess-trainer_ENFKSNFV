// Интервальные повторения.
const INTERVALS = [1, 3, 7, 16, 35]; // дни

const inDays = (days) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0); // позиция «созревает» с начала дня
  d.setDate(d.getDate() + days);
  return d.getTime();
};

// Возвращает новую запись о позиции после ответа.
export function review(record, isCorrect) {
  const r = { step: 0, due: 0, correct: 0, wrong: 0, ...record, lastReview: Date.now() };
  if (!isCorrect) {
    r.wrong++;
    r.step = 0;
    r.due = Date.now();
    return r;
  }
  r.correct++;
  if (r.due <= Date.now()) { // раньше срока ступень не растёт
    r.step = Math.min(r.step + 1, INTERVALS.length);
    r.due = inDays(INTERVALS[r.step - 1]);
  }
  return r;
}
