// Receitas e Despesas Fixas: mesma tela, parametrizada pelo tipo.
import { api } from '../api.js';
import { icone } from '../icones.js';
import { esc, moeda, dataBR, mesNome, hojeISO, badgeExemplo, rotuloPeriodicidade, PERIODICIDADES } from '../util.js';
import { tabela } from '../componentes/tabela.js';
import { formulario } from '../componentes/formulario.js';
import { escolher, confirmar } from '../componentes/modal.js';
import { avisar } from '../componentes/toast.js';

const TEXTOS = {
  receita: {
    nome: 'Receitas', singular: 'receita', nova: 'Nova receita', data: 'Recebimento', quitado: 'Recebido',
    quitar: 'Marcar como recebida', quitadoMes: 'Recebido', icone: 'receitas', cor: 'pos', chip: 'Entradas',
  },
  despesa: {
    nome: 'Despesas Fixas', singular: 'despesa', nova: 'Nova despesa', data: 'Vencimento', quitado: 'Pago',
    quitar: 'Marcar como paga', quitadoMes: 'Pago', icone: 'despesas', cor: 'neg', chip: 'Compromissos',
  },
};

const SILENCIOSO = { silencioso: true };

const FORMAS = { debito: 'Débito', credito: 'Crédito' };
const badgeForma = (l) => (l.tipo === 'despesa' && l.forma_pagamento
  ? ` <span class="badge ${l.forma_pagamento === 'credito' ? 'warn' : ''}">${FORMAS[l.forma_pagamento]}</span>` : '');

// Campos "Compartilhado" e "Sua parte (%)" das despesas fixas.
function camposCompartilhado(disponivel, campoValor) {
  return [
    { nome: 'compartilhado', rotulo: 'Compartilhado', tipo: 'segmentado', meia: true, visivel: () => disponivel,
      opcoes: [{ valor: 'nao', rotulo: 'Não' }, { valor: 'sim', rotulo: 'Sim' }],
      dica: (d) => (d.compartilhado === 'sim' ? '' : 'Não: a despesa conta inteira para você.') },
    { nome: 'minha_parte', rotulo: 'Sua parte (%)', tipo: 'numero', min: 1, max: 99, meia: true, obrigatorio: true,
      visivel: (d) => disponivel && d.compartilhado === 'sim',
      dica: (d) => (d[campoValor] && d.minha_parte ? `Conta para você: ${moeda(Math.round((d[campoValor] * d.minha_parte) / 100))}` : '') },
  ];
}

const valoresCompartilhado = (minhaParte = 100) =>
  ({ compartilhado: minhaParte < 100 ? 'sim' : 'nao', minha_parte: minhaParte < 100 ? minhaParte : 50 });

const badgeCompartilhado = (minhaParte) =>
  (minhaParte < 100 ? ` <span class="badge" title="Despesa compartilhada: sua parte é ${minhaParte}%">Compartilhado · ${minhaParte}%</span>` : '');

// Valor da parte do usuário, com o total da conta embaixo quando compartilhada.
const valorComParte = (meu, total, classe) => `<span class="num forte ${classe}">${moeda(meu)}</span>${meu !== total
  ? `<div class="pequeno mudo num">de ${moeda(total)}</div>` : ''}`;

function badgeStatus(l, t) {
  if (l.status_exibicao === 'atrasado') return `<span class="badge neg">${icone('alerta', 'width="12" height="12"')} Atrasado</span>`;
  if (l.status !== 'pendente') return `<span class="badge pos">${icone('check', 'width="12" height="12"')} ${t.quitado}</span>`;
  if (l.vence_logo) return `<span class="badge warn">${icone('relogio', 'width="12" height="12"')} Vence em breve</span>`;
  return '<span class="badge warn">Pendente</span>';
}

function camposFormulario(tipo, t, categorias, { editando = false, recorrente = false, categoriaAtual } = {}) {
  const opcoesCat = categorias.filter((c) => c.tipo === tipo && (c.ativa || c.id === categoriaAtual))
    .map((c) => ({ valor: c.id, rotulo: c.nome }));
  const quitado = tipo === 'receita' ? 'recebido' : 'pago';
  const periodicidade = !editando || recorrente;
  return [
    { nome: 'descricao', rotulo: 'Descrição', obrigatorio: true },
    { nome: 'categoria_id', rotulo: 'Categoria', tipo: 'select', opcoes: opcoesCat, meia: true, obrigatorio: true },
    { nome: 'valor', rotulo: tipo === 'despesa' ? 'Valor total da conta (R$)' : 'Valor (R$)', tipo: 'moeda', meia: true, obrigatorio: true },
    ...camposCompartilhado(tipo === 'despesa', 'valor'),
    { nome: 'forma_pagamento', rotulo: 'Forma de pagamento', tipo: 'segmentado', meia: true, visivel: () => tipo === 'despesa',
      opcoes: Object.entries(FORMAS).map(([valor, rotulo]) => ({ valor, rotulo })) },
    { nome: 'data', rotulo: editando ? `Data de ${t.data.toLowerCase()}` : `${t.data} (1ª ocorrência)`, tipo: 'data', meia: true, obrigatorio: true },
    { nome: 'periodicidade', rotulo: 'Periodicidade', tipo: 'select', meia: true, visivel: () => periodicidade,
      opcoes: Object.entries(PERIODICIDADES).map(([valor, rotulo]) => ({ valor, rotulo })),
      dica: editando ? 'Mudanças na periodicidade valem para "esta e as próximas".' : '' },
    { nome: 'intervalo_dias', rotulo: 'Repetir a cada (dias)', tipo: 'numero', min: 1, meia: true, obrigatorio: true,
      visivel: (d) => periodicidade && d.periodicidade === 'personalizada' },
    { nome: 'data_fim', rotulo: 'Data de término (opcional)', tipo: 'data', meia: true,
      visivel: (d) => periodicidade && d.periodicidade !== 'unica' },
    { nome: 'origem', rotulo: 'Origem da receita', meia: true, visivel: () => tipo === 'receita' },
    { nome: 'status', rotulo: 'Status', tipo: 'segmentado', meia: true,
      opcoes: [{ valor: 'pendente', rotulo: 'Pendente' }, { valor: quitado, rotulo: t.quitado }],
      dica: (d) => (!editando && d.periodicidade !== 'unica' && d.status !== 'pendente'
        ? 'Nas recorrências, vale para as ocorrências até hoje; as futuras ficam pendentes.' : '') },
    { nome: 'data_efetiva', rotulo: `Data em que foi ${tipo === 'receita' ? 'recebida' : 'paga'}`, tipo: 'data', meia: true,
      visivel: (d) => editando && d.status !== 'pendente' },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea' },
  ];
}

function abrirNovo(tipo, ctx) {
  const t = TEXTOS[tipo];
  api('categorias', 'listar').then((categorias) => formulario({
    titulo: t.nova,
    campos: camposFormulario(tipo, t, categorias),
    valores: { periodicidade: tipo === 'despesa' ? 'mensal' : 'unica', status: 'pendente', data: hojeISO(), forma_pagamento: 'debito', ...valoresCompartilhado() },
    aoEnviar: async (d) => {
      await api('lancamentos', 'criar', tipo, { ...d, data_inicio: d.data, compartilhado: d.compartilhado === 'sim' });
      avisar(`${t.singular[0].toUpperCase() + t.singular.slice(1)} cadastrada.`);
      ctx.recarregar();
    },
  }));
}

async function perguntarEscopo(acao, l) {
  if (!l.recorrencia_id || l.periodicidade === 'unica') return 'esta';
  const escopo = await escolher({
    titulo: `${acao} lançamento recorrente`,
    mensagem: `<strong>${esc(l.descricao)}</strong> faz parte de uma recorrência (${esc(rotuloPeriodicidade(l))}). `
      + 'O que deve ser alterado? Lançamentos já quitados nunca são modificados.',
    opcoes: [{ valor: 'esta', rotulo: 'Só esta' }, { valor: 'futuras', rotulo: 'Esta e as próximas', estilo: 'primario' }],
  });
  return escopo;
}

function abrirEdicao(l, categorias, ctx) {
  const t = TEXTOS[l.tipo];
  const recorrente = Boolean(l.recorrencia_id && l.periodicidade && l.periodicidade !== 'unica');
  formulario({
    titulo: `Editar ${t.singular}`,
    campos: camposFormulario(l.tipo, t, categorias, { editando: true, recorrente, categoriaAtual: l.categoria_id }),
    valores: { ...l, data: l.data_prevista, data_fim: l.regra_data_fim, forma_pagamento: l.forma_pagamento || 'debito',
      ...valoresCompartilhado(l.minha_parte) },
    aoEnviar: async (d) => {
      const escopo = await perguntarEscopo('Editar', l);
      if (!escopo) throw SILENCIOSO;
      await api('lancamentos', 'editar', l.id, { ...d, data_prevista: d.data, compartilhado: d.compartilhado === 'sim' }, escopo);
      avisar('Alterações salvas.');
      ctx.recarregar();
    },
  });
}

function abrirQuitar(l, ctx) {
  const t = TEXTOS[l.tipo];
  formulario({
    titulo: t.quitar,
    campos: [{ nome: 'data', rotulo: `Data em que foi ${l.tipo === 'receita' ? 'recebida' : 'paga'}`, tipo: 'data', obrigatorio: true,
      dica: `${l.descricao} — ${moeda(l.valor_meu)}${l.valor_meu !== l.valor ? ' (sua parte)' : ''}` }],
    valores: { data: hojeISO() },
    rotuloEnviar: 'Confirmar',
    aoEnviar: async (d) => {
      await api('lancamentos', 'definirStatus', l.id, true, d.data);
      avisar(`${l.descricao}: ${t.quitado.toLowerCase()}.`);
      ctx.recarregar();
    },
  });
}

function kpi(rotulo, valor, classe, iconeNome, detalhe = '') {
  return `<div class="card kpi"><div class="linha"><div class="chip-icone ${classe}">${icone(iconeNome)}</div>
    <span class="rotulo">${rotulo}</span></div><div class="valor num ${classe}">${moeda(valor)}</div>
    <div class="detalhe">${detalhe}</div></div>`;
}

function criarPagina(tipo) {
  const t = TEXTOS[tipo];
  return {
    usaMes: true,
    titulo: (mes) => `${t.nome} <span class="chip-titulo ${tipo === 'receita' ? 'lima' : ''}">${icone(t.icone)}</span> ${mesNome(mes)}`,
    subtitulo: () => (tipo === 'receita'
      ? 'Salários, rendimentos, reembolsos e demais entradas — recorrentes ou eventuais.'
      : 'Aluguel, contas, assinaturas e demais compromissos, no débito ou no crédito.'),
    acao: { rotulo: t.nova, executar: (ctx) => abrirNovo(tipo, ctx) },

    async render(el, ctx) {
      const aba = ctx.params.aba === 'recorrencias' ? 'recorrencias' : 'mes';
      const [dados, regras, categorias] = await Promise.all([
        api('lancamentos', 'listarMes', tipo, ctx.mes), api('lancamentos', 'listarRegras', tipo), api('categorias', 'listar'),
      ]);
      const r = dados.resumo;
      el.innerHTML = `
        <div class="grade g-3" style="grid-template-columns: repeat(4, minmax(0, 1fr))">
          ${kpi(`Total do mês`, r.total, '', 'carteira', `${dados.itens.length} lançamento(s)${r.compartilhado
            ? ` · sua parte; ${moeda(r.compartilhado)} é do cônjuge` : ''}`)}
          ${kpi(t.quitadoMes, r.quitado, 'pos', 'check')}
          ${kpi('Pendente', r.pendente, 'warn', 'relogio')}
          ${kpi('Atrasado', r.atrasado, 'neg', 'alerta')}
        </div>
        <div class="card">
          <div class="card-titulo entre">
            <div class="pilulas">
              <button class="pilula ${aba === 'mes' ? 'ativa' : ''}" data-aba="mes">Lançamentos do mês</button>
              <button class="pilula ${aba === 'recorrencias' ? 'ativa' : ''}" data-aba="recorrencias">Recorrências (${regras.length})</button>
            </div>
          </div>
          <div data-tabela></div>
        </div>`;

      const itensPorId = new Map(dados.itens.map((l) => [l.id, l]));
      const regrasPorId = new Map(regras.map((x) => [x.id, x]));
      const caixa = el.querySelector('[data-tabela]');

      if (aba === 'mes') {
        caixa.appendChild(tabela({
          linhas: dados.itens,
          vazio: `Nenhuma ${t.singular} em ${mesNome(ctx.mes)}. Use "${t.nova}" para cadastrar.`,
          textoBusca: (l) => `${l.descricao} ${l.categoria} ${l.origem || ''} ${l.observacoes || ''}`,
          filtros: [
            { rotulo: 'Status', opcoes: [{ valor: 'quitado', rotulo: t.quitado }, { valor: 'pendente', rotulo: 'Pendente' }, { valor: 'atrasado', rotulo: 'Atrasado' }],
              teste: (l, v) => (v === 'quitado' ? l.status !== 'pendente' : l.status_exibicao === v) },
            { rotulo: 'Categoria', opcoes: [...new Set(dados.itens.map((l) => l.categoria))].map((c) => ({ valor: c, rotulo: c })),
              teste: (l, v) => l.categoria === v },
            ...(tipo === 'despesa' ? [{ rotulo: 'Pagamento', opcoes: Object.entries(FORMAS).map(([valor, rotulo]) => ({ valor, rotulo })),
              teste: (l, v) => (l.forma_pagamento || 'debito') === v }] : []),
          ],
          ordem: { coluna: 0, asc: true },
          colunas: [
            { titulo: t.data, valor: (l) => l.data_prevista, render: (l) => `<span class="num">${dataBR(l.data_prevista)}</span>` },
            { titulo: 'Descrição', valor: (l) => l.descricao, render: (l) => `<div class="forte">${esc(l.descricao)}${badgeExemplo(l)}${badgeForma(l)}${badgeCompartilhado(l.minha_parte)}</div>
              <div class="pequeno mudo">${esc(rotuloPeriodicidade(l))}${l.origem ? ' · ' + esc(l.origem) : ''}${l.observacoes ? ' · ' + esc(l.observacoes) : ''}</div>` },
            { titulo: 'Categoria', valor: (l) => l.categoria, render: (l) => `<span class="ponto-cor" style="background:${esc(l.categoria_cor)}"></span>${esc(l.categoria)}` },
            { titulo: 'Status', valor: (l) => l.status_exibicao, render: (l) => `${badgeStatus(l, t)}${l.data_efetiva ? `<div class="pequeno mudo" style="margin-top:4px">em ${dataBR(l.data_efetiva)}</div>` : ''}` },
            { titulo: tipo === 'despesa' ? 'Sua parte' : 'Valor', classe: 'dir', valor: (l) => l.valor_meu, render: (l) => valorComParte(l.valor_meu, l.valor, t.cor) },
            { titulo: '', classe: 'dir', ordenavel: false, render: (l) => `<div class="acoes">
              ${l.status === 'pendente'
                ? `<button class="btn-icone pos" title="${t.quitar}" data-acao="quitar" data-id="${l.id}">${icone('check')}</button>`
                : `<button class="btn-icone" title="Voltar para pendente" data-acao="desfazer" data-id="${l.id}">${icone('desfazer')}</button>`}
              <button class="btn-icone" title="Editar" data-acao="editar" data-id="${l.id}">${icone('editar')}</button>
              <button class="btn-icone neg" title="Excluir" data-acao="excluir" data-id="${l.id}">${icone('excluir')}</button></div>` },
          ],
          rodape: (linhas) => `<td colspan="4">Total (${linhas.length})</td>
            <td class="dir num ${t.cor}">${moeda(linhas.reduce((s, l) => s + l.valor_meu, 0))}</td><td></td>`,
        }));
      } else {
        caixa.appendChild(tabela({
          linhas: regras,
          vazio: 'Nenhuma recorrência cadastrada.',
          textoBusca: (x) => `${x.descricao} ${x.categoria}`,
          filtros: [{ rotulo: 'Situação', opcoes: [{ valor: 'ativa', rotulo: 'Ativas' }, { valor: 'encerrada', rotulo: 'Encerradas' }],
            teste: (x, v) => (v === 'ativa') === x.ativa }],
          ordem: { coluna: 0, asc: true },
          colunas: [
            { titulo: 'Descrição', valor: (x) => x.descricao, render: (x) => `<span class="forte">${esc(x.descricao)}</span>${badgeExemplo(x)}${badgeForma(x)}${badgeCompartilhado(x.minha_parte)}` },
            { titulo: 'Categoria', valor: (x) => x.categoria, render: (x) => `<span class="ponto-cor" style="background:${esc(x.categoria_cor)}"></span>${esc(x.categoria)}` },
            { titulo: 'Periodicidade', valor: (x) => x.periodicidade, render: (x) => esc(rotuloPeriodicidade(x)) },
            { titulo: 'Início', valor: (x) => x.data_inicio, render: (x) => dataBR(x.data_inicio) },
            { titulo: 'Término', valor: (x) => x.data_fim || '9999', render: (x) => (x.data_fim ? dataBR(x.data_fim) : '<span class="mudo">Sem término</span>') },
            { titulo: 'Situação', valor: (x) => (x.ativa ? 0 : 1), render: (x) => (x.ativa ? '<span class="badge pos">Ativa</span>' : '<span class="badge">Encerrada</span>') },
            { titulo: 'Valor', classe: 'dir', valor: (x) => x.valor, render: (x) => `<span class="num forte ${t.cor}">${moeda(x.valor)}</span>` },
            { titulo: '', classe: 'dir', ordenavel: false, render: (x) => (x.ativa && x.periodicidade !== 'unica'
              ? `<button class="btn pequeno" data-acao="encerrar" data-id="${x.id}">Encerrar</button>` : '') },
          ],
        }));
      }

      el.addEventListener('click', async (e) => {
        const abaBtn = e.target.closest('[data-aba]');
        if (abaBtn) return ctx.irPara(tipo === 'receita' ? 'receitas' : 'despesas', abaBtn.dataset.aba === 'mes' ? {} : { aba: 'recorrencias' });
        const b = e.target.closest('[data-acao]');
        if (!b) return;
        const id = Number(b.dataset.id);
        const l = itensPorId.get(id);
        try {
          switch (b.dataset.acao) {
            case 'quitar': return abrirQuitar(l, ctx);
            case 'desfazer':
              await api('lancamentos', 'definirStatus', id, false);
              avisar(`${l.descricao} voltou para pendente.`);
              return ctx.recarregar();
            case 'editar': return abrirEdicao(l, categorias, ctx);
            case 'excluir': {
              const recorrente = l.recorrencia_id && l.periodicidade && l.periodicidade !== 'unica';
              const escopo = recorrente ? await perguntarEscopo('Excluir', l)
                : (await confirmar(`Excluir ${t.singular}`, `Excluir <strong>${esc(l.descricao)}</strong> (${moeda(l.valor)})?`)) && 'esta';
              if (!escopo) return;
              await api('lancamentos', 'excluir', id, escopo);
              avisar('Lançamento excluído.');
              return ctx.recarregar();
            }
            case 'encerrar': {
              const regra = regrasPorId.get(id);
              return formulario({
                titulo: 'Encerrar recorrência',
                campos: [{ nome: 'data_fim', rotulo: 'Última data da recorrência', tipo: 'data', obrigatorio: true,
                  dica: 'As ocorrências pendentes depois desta data serão removidas. As já quitadas são mantidas.' }],
                valores: { data_fim: hojeISO() },
                rotuloEnviar: 'Encerrar',
                aoEnviar: async (d) => {
                  await api('lancamentos', 'encerrarRegra', regra.id, d.data_fim);
                  avisar('Recorrência encerrada.');
                  ctx.recarregar();
                },
              });
            }
            default: return null;
          }
        } catch (err) {
          avisar(err.message, 'erro');
        }
      });
    },
  };
}

export const receitas = criarPagina('receita');
export const despesas = criarPagina('despesa');
