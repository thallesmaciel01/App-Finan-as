import { api } from '../api.js';
import { icone } from '../icones.js';
import { esc } from '../util.js';
import { tabela } from '../componentes/tabela.js';
import { formulario } from '../componentes/formulario.js';
import { confirmar } from '../componentes/modal.js';
import { avisar } from '../componentes/toast.js';

function abrirForm(ctx, c = null, tipo = 'despesa') {
  formulario({
    titulo: c ? 'Editar categoria' : 'Nova categoria',
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'segmentado', meia: true,
        opcoes: [{ valor: 'receita', rotulo: 'Receita' }, { valor: 'despesa', rotulo: 'Despesa' }] },
      { nome: 'cor', rotulo: 'Cor', tipo: 'cor', meia: true },
      { nome: 'ativa', rotulo: 'Situação', tipo: 'segmentado', visivel: () => Boolean(c),
        opcoes: [{ valor: '1', rotulo: 'Ativa' }, { valor: '0', rotulo: 'Inativa' }],
        dica: 'Categorias inativas não aparecem nos formulários, mas continuam no histórico.' },
    ],
    valores: c ? { ...c, ativa: String(c.ativa) } : { tipo, cor: '#8b9089' },
    aoEnviar: async (d) => {
      await api('categorias', 'salvar', { ...d, id: c?.id, ativa: d.ativa !== '0' });
      avisar(c ? 'Categoria atualizada.' : 'Categoria criada.');
      ctx.recarregar();
    },
  });
}

export default {
  titulo: () => `Categorias <span class="chip-titulo">${icone('categorias')}</span>`,
  subtitulo: () => 'Organize receitas e despesas. As cores são usadas nos gráficos e relatórios.',
  acao: { rotulo: 'Nova categoria', executar: (ctx) => abrirForm(ctx) },

  async render(el, ctx) {
    const lista = await api('categorias', 'listar');
    el.innerHTML = `<div class="grade g-2">
      <div class="card"><div class="card-titulo"><div class="chip-icone pos">${icone('receitas')}</div><h2>Receitas</h2></div><div data-t="receita"></div></div>
      <div class="card"><div class="card-titulo"><div class="chip-icone neg">${icone('despesas')}</div><h2>Despesas</h2></div><div data-t="despesa"></div></div></div>`;
    for (const tipo of ['receita', 'despesa']) {
      el.querySelector(`[data-t="${tipo}"]`).appendChild(tabela({
        linhas: lista.filter((c) => c.tipo === tipo),
        textoBusca: (c) => c.nome,
        ordem: { coluna: 0, asc: true },
        colunas: [
          { titulo: 'Nome', valor: (c) => c.nome, render: (c) => `<span class="ponto-cor" style="background:${esc(c.cor)}"></span><span class="forte">${esc(c.nome)}</span>` },
          { titulo: 'Situação', valor: (c) => c.ativa, render: (c) => (c.ativa ? '<span class="badge pos">Ativa</span>' : '<span class="badge">Inativa</span>') },
          { titulo: '', classe: 'dir', ordenavel: false, render: (c) => `<div class="acoes">
            <button class="btn-icone" title="Editar" data-editar="${c.id}">${icone('editar')}</button>
            <button class="btn-icone neg" title="Excluir" data-excluir="${c.id}">${icone('excluir')}</button></div>` },
        ],
      }));
    }
    el.addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-editar]');
      if (ed) return abrirForm(ctx, lista.find((c) => c.id === Number(ed.dataset.editar)));
      const ex = e.target.closest('[data-excluir]');
      if (!ex) return null;
      const c = lista.find((x) => x.id === Number(ex.dataset.excluir));
      if (!(await confirmar('Excluir categoria', `Excluir <strong>${esc(c.nome)}</strong>?`))) return null;
      try {
        await api('categorias', 'excluir', c.id);
        avisar('Categoria excluída.');
        ctx.recarregar();
      } catch (err) {
        avisar(err.message, 'erro');
      }
      return null;
    });
  },
};
