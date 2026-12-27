// Цепочка шагов урока: изучить 2 линии → закрепить → следующие.
// Отметки «изучена» и «закреплена» хранятся в самих линиях, поэтому не сбиваются
// при удалении, перестановке и добавлении линий.
export function buildSteps(count) {
  const steps = [];
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  for (let i = 0; i < count; i += 2) {
    const fresh = range(i, Math.min(i + 2, count));
    const label = fresh.map((n) => n + 1).join('–');
    steps.push({ type: 'learn', title: `Изучить линии ${label}`, fresh, lines: fresh });
    // к новым линиям добавляем до двух предыдущих
    steps.push({ type: 'practice', title: `Закрепить ${label}`, fresh,
      lines: range(Math.max(0, i - 2), i + fresh.length) });
  }
  return steps;
}

export const flag = (step) => (step.type === 'learn' ? 'learned' : 'practiced');
export const stepDone = (lesson, step) => step.fresh.every((i) => lesson.lines[i][flag(step)]);
