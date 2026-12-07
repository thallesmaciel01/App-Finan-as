// Backup, restauração e dados de exemplo (claramente marcados, nunca misturados aos reais).
const conexao = require('../db/conexao');
const { migrar } = require('../db/migracoes');
const categorias = require('../db/repositorios/categorias');
const lancamentos = require('./lancamentos');
const datas = require('../core/datas');
const v = require('./validacao');

function info() {
  return { caminho_banco: conexao.caminho() };
}

const exportarBytes = () => conexao.exportarBytes();

async function restaurarBytes(bytes) {
  const cabecalho = String.fromCharCode(...bytes.subarray(0, 15));
  v.exigir(cabecalho === 'SQLite format 3', 'O arquivo escolhido não é um backup válido.');
  const anterior = conexao.exportarBytes();
  try {
    await conexao.abrir(bytes);
    migrar();
  } catch (e) {
    await conexao.abrir(anterior);
    throw new v.ErroNegocio('Não foi possível abrir este backup.');
  }
  await conexao.salvar();
}

function temExemplos() {
  return conexao.um('SELECT COUNT(*) AS n FROM lancamentos WHERE exemplo = 1').n > 0;
}

function carregarExemplos(hoje = datas.hojeISO()) {
  v.exigir(!temExemplos(), 'Os dados de exemplo já estão carregados.');
  const cat = (nome, tipo) => categorias.listar().find((c) => c.nome === nome && c.tipo === tipo).id;
  const mesAtual = datas.competencia(hoje);
  const dia = (deltaMes, d) => {
    const [a, m] = datas.somarCompetencia(mesAtual, deltaMes).split('-').map(Number);
    return datas.dataNoMes(a, m, d);
  };
  conexao.transacao(() => {
    const rec = (descricao, categoria, valor, periodicidade, inicio, extra = {}) => lancamentos.criar('receita', {
      descricao, categoria_id: cat(categoria, 'receita'), valor, periodicidade,
      data_inicio: inicio, status: 'recebido', exemplo: 1, ...extra,
    }, hoje);
    const desp = (descricao, categoria, valor, inicio, extra = {}) => lancamentos.criar('despesa', {
      descricao, categoria_id: cat(categoria, 'despesa'), valor, periodicidade: 'mensal',
      data_inicio: inicio, status: 'pago', exemplo: 1, ...extra,
    }, hoje);
    const dividida = { compartilhado: true, minha_parte: 50 };
    rec('Salário', 'Salário', 520000, 'mensal', dia(-5, 5), { origem: 'Empresa' });
    rec('Reembolso de viagem', 'Reembolsos', 38000, 'unica', dia(-1, 20));
    desp('Aluguel', 'Moradia', 300000, dia(-5, 10), dividida);
    desp('Condomínio', 'Moradia', 84000, dia(-5, 10), dividida);
    desp('Energia elétrica', 'Contas de consumo', 18500, dia(-5, 15));
    desp('Internet', 'Contas de consumo', 11990, dia(-5, 20));
    desp('Academia', 'Academia', 9990, dia(-5, 7));
    desp('Streaming', 'Assinaturas', 5590, dia(-5, 8), { forma_pagamento: 'credito' });
  });
}

function removerExemplos() {
  conexao.transacao(() => {
    for (const t of ['pagamentos_fatura', 'compras_cartao', 'lancamentos', 'recorrencias', 'cartoes']) {
      conexao.executar(`DELETE FROM ${t} WHERE exemplo = 1`);
    }
  });
}

module.exports = { info, exportarBytes, restaurarBytes, temExemplos, carregarExemplos, removerExemplos };
