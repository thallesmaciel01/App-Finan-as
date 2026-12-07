// Indicadores do dashboard. Funções puras: recebem os dados brutos e devolvem números.
//
// dados = {
//   hoje, saldoInicial, dataSaldoInicial, diasAlerta,
//   lancamentos: [{tipo, valor, status, data_prevista, data_efetiva, competencia, categoria, categoria_cor, descricao}],
// }
// `valor` é a parte do usuário (despesas compartilhadas); `valor_total` é o valor cheio.
const { somar } = require('./dinheiro');
const { fimDaCompetencia, inicioDaCompetencia, somarCompetencia, somarDias } = require('./datas');

const quitado = (l) => l.status !== 'pendente';
const sinal = (l) => (l.tipo === 'receita' ? 1 : -1);

// Saldo de caixa no fim do dia `ate`: saldo inicial + entradas − saídas efetivas.
function saldoCaixa(d, ate) {
  const inicio = d.dataSaldoInicial || '0000-00-00';
  const dentro = (data) => data && data >= inicio && data <= ate;
  return d.saldoInicial
    + somar(d.lancamentos.filter((l) => quitado(l) && dentro(l.data_efetiva)), (l) => sinal(l) * l.valor);
}

// Saldo esperado no fim do dia `ate`: realizado + pendências previstas até lá.
function saldoProjetado(d, ate) {
  if (ate < d.hoje) return saldoCaixa(d, ate);
  return saldoCaixa(d, ate)
    + somar(d.lancamentos.filter((l) => !quitado(l) && l.data_prevista <= ate), (l) => sinal(l) * l.valor);
}

function totaisDoMes(d, mes) {
  const lm = d.lancamentos.filter((l) => l.competencia === mes);
  const rec = lm.filter((l) => l.tipo === 'receita');
  const desp = lm.filter((l) => l.tipo === 'despesa');
  return {
    receitas: somar(rec, (l) => l.valor),
    receitasRecebidas: somar(rec.filter(quitado), (l) => l.valor),
    receitasPrevistas: somar(rec.filter((l) => !quitado(l)), (l) => l.valor),
    fixas: somar(desp, (l) => l.valor),
    fixasPagas: somar(desp.filter(quitado), (l) => l.valor),
    fixasPendentes: somar(desp.filter((l) => !quitado(l)), (l) => l.valor),
    fixasAtrasadas: somar(desp.filter((l) => !quitado(l) && l.data_prevista < d.hoje), (l) => l.valor),
  };
}

function painel(d, mes) {
  const fim = fimDaCompetencia(mes);
  const ini = inicioDaCompetencia(mes);
  const t = totaisDoMes(d, mes);

  const indicadores = {
    ...t,
    despesasMes: t.fixas,
    despesasPagas: somar(d.lancamentos.filter((l) => l.tipo === 'despesa' && quitado(l)
      && l.data_efetiva >= ini && l.data_efetiva <= fim), (l) => l.valor),
    // Saldos do dashboard consideram só o mês: não acumulam saldo inicial nem meses anteriores.
    saldoDisponivel: t.receitasRecebidas - t.fixasPagas,
    saldoProjetado: t.receitas - t.fixas,
    comprometimento: t.receitas > 0 ? t.fixas / t.receitas : null,
    despesasFuturas: somar(d.lancamentos.filter((l) => l.tipo === 'despesa' && !quitado(l) && l.data_prevista > fim), (l) => l.valor),
  };

  // Receitas x despesas: 6 meses antes até 5 depois.
  const janela = Array.from({ length: 12 }, (_, i) => somarCompetencia(mes, i - 6));
  const receitasDespesas = janela.map((m) => {
    const x = totaisDoMes(d, m);
    return { mes: m, receitas: x.receitas, despesas: x.fixas };
  });

  const porCat = new Map();
  d.lancamentos.filter((l) => l.tipo === 'despesa' && l.competencia === mes).forEach((l) => {
    const c = porCat.get(l.categoria) || { categoria: l.categoria, cor: l.categoria_cor, valor: 0 };
    c.valor += l.valor;
    porCat.set(l.categoria, c);
  });
  const categorias = [...porCat.values()].sort((a, b) => b.valor - a.valor);

  const evolucaoSaldo = Array.from({ length: 12 }, (_, i) => {
    const m = somarCompetencia(mes, i - 11);
    const x = totaisDoMes(d, m);
    return { mes: m, saldo: x.receitas - x.fixas, projetado: fimDaCompetencia(m) >= d.hoje };
  });

  const projecao = Array.from({ length: 6 }, (_, i) => {
    const m = somarCompetencia(mes, i + 1);
    const x = totaisDoMes(d, m);
    return { mes: m, receitas: x.receitas, despesas: x.fixas, saldo: x.receitas - x.fixas };
  });

  return {
    mes, indicadores, alertas: alertas(d),
    graficos: { receitasDespesas, categorias, evolucaoSaldo, projecao, credito: creditoAPagar(d, mes) },
  };
}

// Despesas no cartão de crédito ainda não pagas: meses anteriores (em aberto) + um mês por barra,
// do mês selecionado até a última pendência (no mínimo 6 meses).
function creditoAPagar(d, mes) {
  const pend = d.lancamentos.filter((l) => l.tipo === 'despesa' && l.forma_pagamento === 'credito' && !quitado(l));
  const meses = [mes];
  const ultimo = pend.reduce((u, l) => (l.competencia > u ? l.competencia : u), somarCompetencia(mes, 5));
  while (meses[meses.length - 1] < ultimo) meses.push(somarCompetencia(meses[meses.length - 1], 1));
  return {
    total: somar(pend, (l) => l.valor),
    anteriores: somar(pend.filter((l) => l.competencia < mes), (l) => l.valor),
    atrasado: somar(pend.filter((l) => l.data_prevista < d.hoje), (l) => l.valor),
    meses: meses.map((m) => ({ mes: m, valor: somar(pend.filter((l) => l.competencia === m), (l) => l.valor) })),
  };
}

// Pendências atrasadas ou que vencem nos próximos `diasAlerta` dias.
function alertas(d) {
  const limite = somarDias(d.hoje, d.diasAlerta);
  return d.lancamentos
    .filter((l) => !quitado(l) && l.data_prevista <= limite)
    .map((l) => ({ tipo: l.tipo, descricao: l.descricao, valor: l.valor, data: l.data_prevista, atrasado: l.data_prevista < d.hoje }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

module.exports = { saldoCaixa, saldoProjetado, totaisDoMes, painel, alertas, creditoAPagar };
