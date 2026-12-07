const repo = require('../db/repositorios/configuracoes');
const { transacao } = require('../db/conexao');
const v = require('./validacao');

function obter() {
  const c = repo.obterTodas();
  return {
    tema: c.tema,
    saldo_inicial: Number(c.saldo_inicial) || 0,
    data_saldo_inicial: c.data_saldo_inicial || '',
    horizonte_meses: Number(c.horizonte_meses) || 12,
    dias_alerta: Number(c.dias_alerta) || 0,
  };
}

function salvar(parcial) {
  const novo = {};
  if ('tema' in parcial) {
    v.exigir(['claro', 'escuro', 'sistema'].includes(parcial.tema), 'Tema inválido.');
    novo.tema = parcial.tema;
  }
  if ('saldo_inicial' in parcial) {
    v.exigir(Number.isInteger(parcial.saldo_inicial), 'Saldo inicial inválido.');
    novo.saldo_inicial = parcial.saldo_inicial;
  }
  if ('data_saldo_inicial' in parcial) novo.data_saldo_inicial = v.dataOpcional(parcial.data_saldo_inicial, 'o saldo inicial') || '';
  if ('horizonte_meses' in parcial) novo.horizonte_meses = v.inteiro(parcial.horizonte_meses, 1, 60, 'O horizonte de geração');
  if ('dias_alerta' in parcial) novo.dias_alerta = v.inteiro(parcial.dias_alerta, 0, 60, 'Os dias de alerta');
  transacao(() => Object.entries(novo).forEach(([k, val]) => repo.definir(k, val)));
  return obter();
}

module.exports = { obter, salvar };
