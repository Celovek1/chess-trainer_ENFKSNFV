// Свои окна вместо prompt/confirm. <dialog> сам держит фокус внутри и закрывается по Escape.
export const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function openDialog(title, body, kind = '') {
  const box = document.createElement('dialog');
  box.className = kind;
  box.setAttribute('aria-label', title);
  box.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}</form>`;
  document.body.append(box);
  const leave = () => box.close();
  window.addEventListener('hashchange', leave);
  const result = new Promise((resolve) => box.addEventListener('close', () => {
    window.removeEventListener('hashchange', leave);
    box.remove();
    resolve(box.returnValue);
  }));
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.showModal();
  return { box, result };
}

const buttons = (ok, kind) => `<div class="pair"><button class="btn" value="">Отмена</button>
  <button class="btn ${kind}" value="ok">${ok}</button></div>`;

// строка или null, если отменили
export async function askText(title, value = '', multiline = false) {
  const field = multiline ? '<textarea name="text" rows="4"></textarea>' : '<input name="text" autocomplete="off">';
  // «Сохранить» стоит первой в DOM, чтобы Enter сохранял, а не отменял
  const { box, result } = openDialog(title, `${field}<div class="pair reverse">
    <button class="btn primary" value="ok">Сохранить</button><button class="btn" value="">Отмена</button></div>`);
  const input = box.querySelector('[name=text]');
  input.setAttribute('aria-label', title);
  input.value = value;
  input.focus();
  return (await result) === 'ok' ? input.value : null;
}

export async function askConfirm(title, text, ok = 'Удалить') {
  return (await openDialog(title, `<p>${esc(text)}</p>${buttons(ok, 'destroy')}`).result) === 'ok';
}
