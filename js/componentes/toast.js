import { esc } from '../util.js';

export function avisar(mensagem, tipo = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.innerHTML = esc(mensagem);
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.remove(), tipo === 'erro' ? 6000 : 3500);
}
