import { esc, elemento } from '../util.js';

// Abre um modal. `montar(corpo, fechar)` preenche o conteúdo; `aoFechar` roda ao fechar.
export function abrirModal({ titulo, largo = false, montar, aoFechar }) {
  const overlay = elemento(`<div class="overlay"><div class="modal ${largo ? 'largo' : ''}" role="dialog" aria-modal="true">
    <h2>${esc(titulo)}</h2><div class="corpo"></div></div></div>`);
  const anterior = document.activeElement;
  const aoTeclar = (e) => { if (e.key === 'Escape') fechar(); };
  function fechar() {
    overlay.remove();
    document.removeEventListener('keydown', aoTeclar);
    anterior?.focus?.();
    aoFechar?.();
  }
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) fechar(); });
  document.addEventListener('keydown', aoTeclar);
  document.body.appendChild(overlay);
  montar(overlay.querySelector('.corpo'), fechar);
  return fechar;
}

// Pergunta com opções. Resolve com o `valor` escolhido ou null se cancelar.
export function escolher({ titulo, mensagem, opcoes }) {
  return new Promise((resolve) => {
    let escolhido = null;
    abrirModal({
      titulo,
      aoFechar: () => resolve(escolhido),
      montar: (corpo, fechar) => {
        corpo.innerHTML = `<p class="mensagem">${mensagem}</p><div class="modal-acoes">
          <button class="btn fantasma">Cancelar</button>
          ${opcoes.map((o, i) => `<button class="btn ${o.estilo || ''}" data-i="${i}">${esc(o.rotulo)}</button>`).join('')}
        </div>`;
        corpo.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.i !== undefined) escolhido = opcoes[Number(b.dataset.i)].valor;
          fechar();
        });
        corpo.querySelector('.modal-acoes button:last-child').focus();
      },
    });
  });
}

export const confirmar = (titulo, mensagem, rotulo = 'Excluir', estilo = 'perigo') =>
  escolher({ titulo, mensagem, opcoes: [{ valor: true, rotulo, estilo }] }).then(Boolean);
