// Tabela com busca, filtros e ordenação por coluna.
//
// coluna = { titulo, render: (linha) => html, valor: (linha) => valor p/ ordenar, classe, ordenavel = true }
// filtro = { rotulo, opcoes: [{valor, rotulo}], teste: (linha, valor) => bool }
import { esc, elemento } from '../util.js';

export function tabela({ colunas, linhas, busca = true, textoBusca, filtros = [], vazio = 'Nenhum registro encontrado.',
  ordem = null, rodape = null }) {
  const raiz = elemento('<div></div>');
  const estado = { termo: '', filtros: filtros.map(() => ''), ordem: ordem ?? { coluna: -1, asc: true } };

  if (busca || filtros.length) {
    const barra = elemento(`<div class="tabela-barra">
      ${busca ? '<input class="campo-busca" type="search" placeholder="Buscar…">' : ''}
      ${filtros.map((f, i) => `<select data-f="${i}" aria-label="${esc(f.rotulo)}">
        <option value="">${esc(f.rotulo)}: todos</option>
        ${f.opcoes.map((o) => `<option value="${esc(o.valor)}">${esc(o.rotulo)}</option>`).join('')}</select>`).join('')}
    </div>`);
    barra.addEventListener('input', (e) => {
      if (e.target.matches('.campo-busca')) estado.termo = e.target.value.toLowerCase();
      if (e.target.dataset.f !== undefined) estado.filtros[e.target.dataset.f] = e.target.value;
      desenhar();
    });
    raiz.appendChild(barra);
  }
  const caixa = elemento('<div class="tabela-scroll"></div>');
  raiz.appendChild(caixa);

  function visiveis() {
    let r = linhas.filter((l) => (!estado.termo || (textoBusca ? textoBusca(l) : JSON.stringify(l)).toLowerCase().includes(estado.termo))
      && filtros.every((f, i) => !estado.filtros[i] || f.teste(l, estado.filtros[i])));
    const c = colunas[estado.ordem.coluna];
    if (c?.valor) {
      r = [...r].sort((a, b) => {
        const va = c.valor(a);
        const vb = c.valor(b);
        const cmp = typeof va === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), 'pt-BR');
        return estado.ordem.asc ? cmp : -cmp;
      });
    }
    return r;
  }

  function desenhar() {
    const r = visiveis();
    caixa.innerHTML = `<table class="tabela"><thead><tr>${colunas.map((c, i) => {
      const ord = c.valor && c.ordenavel !== false;
      const seta = estado.ordem.coluna === i ? `<span class="seta">${estado.ordem.asc ? '↑' : '↓'}</span>` : '';
      return `<th class="${c.classe || ''} ${ord ? 'ordenavel' : ''}" data-i="${i}">${esc(c.titulo)}${seta}</th>`;
    }).join('')}</tr></thead>
    <tbody>${r.length ? r.map((l) => `<tr>${colunas.map((c) => `<td class="${c.classe || ''}" data-rotulo="${esc(c.titulo)}">${c.render(l)}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${colunas.length}" class="tabela-vazia">${esc(vazio)}</td></tr>`}</tbody>
    ${rodape && r.length ? `<tfoot><tr>${rodape(r)}</tr></tfoot>` : ''}</table>`;
  }

  caixa.addEventListener('click', (e) => {
    const th = e.target.closest('th.ordenavel');
    if (!th) return;
    const i = Number(th.dataset.i);
    estado.ordem = { coluna: i, asc: estado.ordem.coluna === i ? !estado.ordem.asc : true };
    desenhar();
  });

  desenhar();
  return raiz;
}
