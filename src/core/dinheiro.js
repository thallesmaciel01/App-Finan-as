// Valores monetários sempre em centavos (inteiros).

function formatarReal(centavos) {
  const neg = centavos < 0;
  const [int, dec] = (Math.abs(centavos) / 100).toFixed(2).split('.');
  return `${neg ? '-' : ''}R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}

// Aceita "1.234,56", "1234,56", "1234.56", "R$ 10" ou número. Retorna centavos ou null.
function paraCentavos(entrada) {
  if (typeof entrada === 'number') return Number.isFinite(entrada) ? Math.round(entrada * 100) : null;
  let s = String(entrada ?? '').replace(/R\$|\s/g, '').trim();
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

const somar = (lista, f = (x) => x) => lista.reduce((s, x) => s + f(x), 0);

// Parte do usuário numa despesa compartilhada (minhaParte em %, 100 = não compartilhada).
const parteMinha = (valor, minhaParte = 100) => Math.round((valor * minhaParte) / 100);

module.exports = { formatarReal, paraCentavos, somar, parteMinha };
