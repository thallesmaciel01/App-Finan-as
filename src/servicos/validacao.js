const datas = require('../core/datas');

// Erro de regra de negócio: a mensagem é mostrada ao usuário como está.
class ErroNegocio extends Error {}

function exigir(condicao, mensagem) {
  if (!condicao) throw new ErroNegocio(mensagem);
}

const texto = (v, campo) => {
  const s = String(v ?? '').trim();
  exigir(s, `Informe ${campo}.`);
  return s;
};
const opcional = (v) => (String(v ?? '').trim() || null);
const centavosPositivo = (v, campo) => {
  exigir(Number.isInteger(v) && v > 0, `Informe ${campo} maior que zero.`);
  return v;
};
const data = (v, campo) => {
  exigir(datas.valida(v), `Informe uma data válida para ${campo}.`);
  return v;
};
const dataOpcional = (v, campo) => (v ? data(v, campo) : null);
const inteiro = (v, min, max, campo) => {
  const n = Number(v);
  exigir(Number.isInteger(n) && n >= min && n <= max, `${campo} deve estar entre ${min} e ${max}.`);
  return n;
};

// Despesa compartilhada: percentual que é do usuário (1–99). Não compartilhada = 100.
const minhaParte = (d) => (d.compartilhado ? inteiro(d.minha_parte ?? 50, 1, 99, 'Sua parte (%)') : 100);

// Forma de pagamento da despesa: 'credito' ou 'debito' (padrão: débito).
const formaPagamento = (v) => {
  const f = v || 'debito';
  exigir(['credito', 'debito'].includes(f), 'Forma de pagamento inválida.');
  return f;
};

module.exports = { ErroNegocio, exigir, texto, opcional, centavosPositivo, data, dataOpcional, inteiro, minhaParte, formaPagamento };
