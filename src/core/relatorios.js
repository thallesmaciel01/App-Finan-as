// Relatórios. Mesma entrada de dados de core/indicadores.js.
const { saldoCaixa, totaisDoMes } = require('./indicadores');
const { somarDias, somarCompetencia } = require('./datas');

// Extrato de caixa: movimentações efetivas no período, com saldo acumulado.
function extrato(d, inicio, fim) {
  const movs = [];
  for (const l of d.lancamentos) {
    if (l.status !== 'pendente' && l.data_efetiva >= inicio && l.data_efetiva <= fim) {
      movs.push({ data: l.data_efetiva, descricao: l.descricao, categoria: l.categoria,
        tipo: l.tipo === 'receita' ? 'Receita' : 'Despesa', valor: l.tipo === 'receita' ? l.valor : -l.valor });
    }
  }
  movs.sort((a, b) => a.data.localeCompare(b.data));
  const saldoAnterior = saldoCaixa(d, somarDias(inicio, -1));
  let saldo = saldoAnterior;
  for (const m of movs) m.saldo = saldo += m.valor;
  return { saldoAnterior, saldoFinal: saldo, movimentos: movs };
}

const competencias = (de, ate) => {
  const lista = [];
  for (let m = de; m <= ate; m = somarCompetencia(m, 1)) lista.push(m);
  return lista;
};

// Despesas por categoria no intervalo de competências.
function porCategoria(d, de, ate) {
  const mapa = new Map();
  for (const l of d.lancamentos) {
    if (l.tipo !== 'despesa' || l.competencia < de || l.competencia > ate) continue;
    const x = mapa.get(l.categoria) || { categoria: l.categoria, cor: l.categoria_cor, total: 0 };
    x.total += l.valor;
    mapa.set(l.categoria, x);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

function resumoMensal(d, de, ate) {
  return competencias(de, ate).map((m) => {
    const t = totaisDoMes(d, m);
    return { mes: m, receitas: t.receitas, fixas: t.fixas, resultado: t.receitas - t.fixas };
  });
}

module.exports = { extrato, porCategoria, resumoMensal };
