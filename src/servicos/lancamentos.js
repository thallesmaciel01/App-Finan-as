// Receitas e despesas fixas: regras recorrentes + ocorrências (lançamentos).
const regras = require('../db/repositorios/recorrencias');
const lancs = require('../db/repositorios/lancamentos');
const categorias = require('../db/repositorios/categorias');
const config = require('./configuracoes');
const { transacao } = require('../db/conexao');
const { datasAGerar } = require('../core/recorrencia');
const datas = require('../core/datas');
const { somar, parteMinha } = require('../core/dinheiro');
const v = require('./validacao');

const QUITADO = { receita: 'recebido', despesa: 'pago' };

function limiteGeracao(hoje) {
  return datas.fimDaCompetencia(datas.somarCompetencia(datas.competencia(hoje), config.obter().horizonte_meses));
}

// Cria as ocorrências que faltam até o horizonte. Idempotente: usa gerado_ate de cada regra.
function gerarRegra(regra, hoje, statusAteHoje = null) {
  const limite = limiteGeracao(hoje);
  for (const d of datasAGerar(regra, limite, regra.gerado_ate)) {
    const quitado = statusAteHoje && d <= hoje;
    lancs.inserir({
      recorrencia_id: regra.id, tipo: regra.tipo, descricao: regra.descricao, categoria_id: regra.categoria_id,
      valor: regra.valor, data_prevista: d, competencia: datas.competencia(d), origem: regra.origem,
      observacoes: regra.observacoes, exemplo: regra.exemplo, minha_parte: regra.minha_parte, forma_pagamento: regra.forma_pagamento,
      status: quitado ? QUITADO[regra.tipo] : 'pendente', data_efetiva: quitado ? d : null,
    });
  }
  const fim = regra.data_fim && regra.data_fim < limite ? regra.data_fim : limite;
  if (!regra.gerado_ate || fim > regra.gerado_ate) regras.atualizar(regra.id, { gerado_ate: fim });
}

function gerarOcorrencias(hoje = datas.hojeISO()) {
  transacao(() => regras.todas().forEach((r) => gerarRegra(r, hoje)));
}

function validarDados(tipo, d) {
  v.exigir(['receita', 'despesa'].includes(tipo), 'Tipo inválido.');
  const cat = categorias.obter(Number(d.categoria_id));
  v.exigir(cat && cat.tipo === tipo, 'Escolha uma categoria válida.');
  const periodicidade = d.periodicidade || 'unica';
  v.exigir(['unica', 'semanal', 'mensal', 'anual', 'personalizada'].includes(periodicidade), 'Periodicidade inválida.');
  const r = {
    tipo,
    descricao: v.texto(d.descricao, 'a descrição'),
    categoria_id: cat.id,
    valor: v.centavosPositivo(d.valor, 'um valor'),
    periodicidade,
    intervalo_dias: periodicidade === 'personalizada' ? v.inteiro(d.intervalo_dias, 1, 3650, 'O intervalo em dias') : null,
    data_inicio: v.data(d.data_inicio, tipo === 'receita' ? 'o recebimento' : 'o vencimento'),
    data_fim: periodicidade === 'unica' ? null : v.dataOpcional(d.data_fim, 'o término'),
    origem: v.opcional(d.origem),
    observacoes: v.opcional(d.observacoes),
    exemplo: d.exemplo ? 1 : 0,
    minha_parte: tipo === 'despesa' ? v.minhaParte(d) : 100,
    forma_pagamento: tipo === 'despesa' ? v.formaPagamento(d.forma_pagamento) : null,
  };
  v.exigir(!r.data_fim || r.data_fim >= r.data_inicio, 'A data de término deve ser igual ou posterior à data inicial.');
  return r;
}

// status: 'pendente' ou quitado. Para regras recorrentes, vale para as ocorrências até hoje.
function criar(tipo, d, hoje = datas.hojeISO()) {
  const r = validarDados(tipo, d);
  return transacao(() => {
    const id = regras.inserir(r);
    gerarRegra(regras.obter(id), hoje, d.status && d.status !== 'pendente');
    return id;
  });
}

function anotar(l, hoje) {
  const status = l.status !== 'pendente' ? l.status
    : l.data_prevista < hoje ? 'atrasado' : 'pendente';
  return { ...l, status_exibicao: status };
}

// Os totais usam a parte do usuário (valor_meu); `valor` é o valor total da conta.
function listarMes(tipo, mes, hoje = datas.hojeISO()) {
  const itens = lancs.doMes(tipo, mes).map((l) => ({ ...anotar(l, hoje), valor_meu: parteMinha(l.valor, l.minha_parte) }));
  const alerta = datas.somarDias(hoje, config.obter().dias_alerta);
  itens.forEach((l) => { l.vence_logo = l.status_exibicao === 'pendente' && l.data_prevista <= alerta; });
  return {
    itens,
    resumo: {
      total: somar(itens, (l) => l.valor_meu),
      quitado: somar(itens.filter((l) => l.status !== 'pendente'), (l) => l.valor_meu),
      pendente: somar(itens.filter((l) => l.status_exibicao === 'pendente'), (l) => l.valor_meu),
      atrasado: somar(itens.filter((l) => l.status_exibicao === 'atrasado'), (l) => l.valor_meu),
      compartilhado: somar(itens, (l) => l.valor - l.valor_meu),
    },
  };
}

function listarRegras(tipo, hoje = datas.hojeISO()) {
  return regras.listar(tipo).map((r) => ({ ...r, ativa: !r.data_fim || r.data_fim >= hoje }));
}

// escopo 'esta': altera só a ocorrência. 'futuras': a ocorrência passa a seguir uma nova regra
// a partir dela, e a regra antiga é encerrada na véspera (as já quitadas não mudam).
function editar(id, d, escopo = 'esta', hoje = datas.hojeISO()) {
  const atual = lancs.obter(id);
  v.exigir(atual, 'Lançamento não encontrado.');
  const regraAtual = atual.recorrencia_id ? regras.obter(atual.recorrencia_id) : null;
  const r = validarDados(atual.tipo, {
    ...d, data_inicio: d.data_prevista,
    periodicidade: d.periodicidade ?? regraAtual?.periodicidade, intervalo_dias: d.intervalo_dias ?? regraAtual?.intervalo_dias,
  });
  const quitado = d.status && d.status !== 'pendente';
  const campos = {
    descricao: r.descricao, categoria_id: r.categoria_id, valor: r.valor, data_prevista: r.data_inicio,
    competencia: datas.competencia(r.data_inicio), origem: r.origem, observacoes: r.observacoes, minha_parte: r.minha_parte,
    forma_pagamento: r.forma_pagamento,
    status: quitado ? QUITADO[atual.tipo] : 'pendente',
    data_efetiva: quitado ? (d.data_efetiva || atual.data_efetiva || hoje) : null,
    alterado_manualmente: 1,
  };
  transacao(() => {
    if (escopo !== 'futuras' || !regraAtual) {
      lancs.atualizar(id, campos);
      return;
    }
    encerrarRegraEm(regraAtual, atual.data_prevista, id);
    const novaId = regras.inserir({ ...r, exemplo: regraAtual.exemplo, gerado_ate: r.data_inicio });
    lancs.atualizar(id, { ...campos, recorrencia_id: novaId, alterado_manualmente: 0 });
    gerarRegra(regras.obter(novaId), hoje);
    excluirRegraSeVazia(regraAtual.id);
  });
}

// Encerra a regra na véspera de `data` e remove as pendentes a partir dela (exceto `manterId`).
function encerrarRegraEm(regra, data, manterId = null) {
  regras.atualizar(regra.id, { data_fim: datas.somarDias(data, -1) });
  for (const l of lancs.todos()) {
    if (l.recorrencia_id === regra.id && l.data_prevista >= data && l.status === 'pendente' && l.id !== manterId) {
      lancs.excluir(l.id);
    }
  }
}

function excluirRegraSeVazia(regraId) {
  if (lancs.contarDaRegra(regraId) === 0) regras.excluir(regraId);
}

function excluir(id, escopo = 'esta') {
  const l = lancs.obter(id);
  v.exigir(l, 'Lançamento não encontrado.');
  transacao(() => {
    lancs.excluir(id);
    const regra = l.recorrencia_id ? regras.obter(l.recorrencia_id) : null;
    if (!regra) return;
    if (escopo === 'futuras') encerrarRegraEm(regra, l.data_prevista);
    if (escopo === 'futuras' || regra.periodicidade === 'unica') excluirRegraSeVazia(regra.id);
  });
}

function definirStatus(id, quitar, dataEfetiva, hoje = datas.hojeISO()) {
  const l = lancs.obter(id);
  v.exigir(l, 'Lançamento não encontrado.');
  if (quitar) v.data(dataEfetiva || hoje, l.tipo === 'receita' ? 'o recebimento' : 'o pagamento');
  transacao(() => lancs.atualizar(id, quitar
    ? { status: QUITADO[l.tipo], data_efetiva: dataEfetiva || hoje }
    : { status: 'pendente', data_efetiva: null }));
}

function encerrarRegra(regraId, dataFim) {
  const regra = regras.obter(regraId);
  v.exigir(regra, 'Recorrência não encontrada.');
  v.data(dataFim, 'o término');
  v.exigir(dataFim >= regra.data_inicio, 'O término deve ser igual ou posterior ao início da recorrência.');
  transacao(() => {
    encerrarRegraEm(regra, datas.somarDias(dataFim, 1));
    excluirRegraSeVazia(regra.id);
  });
}

module.exports = { gerarOcorrencias, criar, listarMes, listarRegras, editar, excluir, definirStatus, encerrarRegra };
