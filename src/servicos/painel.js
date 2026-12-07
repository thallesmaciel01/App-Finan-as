// Monta os dados brutos para os cálculos de dashboard e relatórios.
const lancs = require('../db/repositorios/lancamentos');
const config = require('./configuracoes');
const indicadores = require('../core/indicadores');
const relatorios = require('../core/relatorios');
const datas = require('../core/datas');
const { parteMinha } = require('../core/dinheiro');
const v = require('./validacao');

function dadosBrutos(hoje = datas.hojeISO()) {
  const cfg = config.obter();
  return {
    hoje,
    saldoInicial: cfg.saldo_inicial,
    dataSaldoInicial: cfg.data_saldo_inicial,
    diasAlerta: cfg.dias_alerta,
    // Despesas fixas compartilhadas contam só a parte do usuário (é o que sai da conta dele).
    lancamentos: lancs.todos().map((l) => ({ ...l, valor_total: l.valor, valor: parteMinha(l.valor, l.minha_parte) })),
  };
}

const competenciaValida = (c) => /^\d{4}-(0[1-9]|1[0-2])$/.test(c || '');

function dashboard(mes, hoje = datas.hojeISO()) {
  v.exigir(competenciaValida(mes), 'Mês inválido.');
  return indicadores.painel(dadosBrutos(hoje), mes);
}

function relatorio(tipo, de, ate, hoje = datas.hojeISO()) {
  const d = dadosBrutos(hoje);
  if (tipo === 'extrato') {
    v.data(de, 'o início');
    v.data(ate, 'o fim');
    v.exigir(de <= ate, 'O início deve ser anterior ao fim.');
    return relatorios.extrato(d, de, ate);
  }
  v.exigir(competenciaValida(de) && competenciaValida(ate) && de <= ate, 'Período inválido.');
  if (tipo === 'categorias') return relatorios.porCategoria(d, de, ate);
  if (tipo === 'mensal') return relatorios.resumoMensal(d, de, ate);
  throw new v.ErroNegocio('Relatório desconhecido.');
}

module.exports = { dashboard, relatorio };
