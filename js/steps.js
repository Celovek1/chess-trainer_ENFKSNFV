// Цепочка шагов урока: изучить 2 линии → закрепить → следующие → тест.
export function buildSteps(count) {
  const steps = [];
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  for (let i = 0; i < count; i += 2) {
    const fresh = range(i, Math.min(i + 2, count));
    const label = fresh.map((n) => n + 1).join('–');
    steps.push({ type: 'learn', title: `Изучить линии ${label}`, lines: fresh });
    // к новым линиям добавляем до двух предыдущих
    steps.push({ type: 'practice', title: `Закрепить ${label}`, lines: range(Math.max(0, i - 2), i + fresh.length) });
  }
  if (count) steps.push({ type: 'test', title: 'Тест урока', lines: range(0, count) });
  return steps;
}
