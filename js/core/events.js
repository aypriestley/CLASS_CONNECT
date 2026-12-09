// Delegated form/change handlers so views can re-render freely without re-binding listeners.
const forms = {};
const changes = {};
export const registerForms = (o) => Object.assign(forms, o);
const inputs = {};
export const registerInputs = (o) => Object.assign(inputs, o);
export const registerChanges = (o) => Object.assign(changes, o);

document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  forms[f.dataset.form]?.(f, e);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) changes[el.dataset.change]?.(el, e);
});
document.addEventListener('input', (e) => {
  const username = e.target.closest('input[name="username"]');
  if (username) {
    const clean = username.value.replace(/[^A-Za-z0-9_.]/g, '').slice(0, 20);
    if (username.value !== clean) { const pos = username.selectionStart; username.value = clean; username.setSelectionRange(Math.min(pos, clean.length), Math.min(pos, clean.length)); }
  }
  const el = e.target.closest('[data-input]');
  if (el) inputs[el.dataset.input]?.(el, e);
});
