// Gera as datas de ocorrência de uma regra recorrente.
const { partes, somarMesesData, somarDias } = require('./datas');

const PERIODICIDADES = {
  unica: 'Única', semanal: 'Semanal', mensal: 'Mensal', anual: 'Anual', personalizada: 'Personalizada',
};

// k-ésima ocorrência (k = 0 é a data de início), sempre calculada a partir do início
// para não "escorregar" o dia (ex.: dia 31).
function ocorrencia(regra, k) {
  const inicio = regra.data_inicio;
  switch (regra.periodicidade) {
    case 'unica': return k === 0 ? inicio : null;
    case 'semanal': return somarDias(inicio, 7 * k);
    case 'mensal': return somarMesesData(inicio, k, partes(inicio).d);
    case 'anual': return somarMesesData(inicio, 12 * k, partes(inicio).d);
    case 'personalizada': return somarDias(inicio, Math.max(1, regra.intervalo_dias || 1) * k);
    default: throw new Error(`Periodicidade inválida: ${regra.periodicidade}`);
  }
}

// Datas a gerar: depois de `geradoAte` (exclusive) e até `limite` / data_fim (inclusive).
function datasAGerar(regra, limite, geradoAte = null) {
  const fim = regra.data_fim && regra.data_fim < limite ? regra.data_fim : limite;
  const datas = [];
  for (let k = 0; k < 5000; k++) {
    const d = ocorrencia(regra, k);
    if (d === null || d > fim) break;
    if (!geradoAte || d > geradoAte) datas.push(d);
  }
  return datas;
}

module.exports = { PERIODICIDADES, ocorrencia, datasAGerar };
