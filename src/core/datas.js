// Datas em ISO 'AAAA-MM-DD' (strings, sem fuso) e competências em 'AAAA-MM'.

const p2 = (n) => String(n).padStart(2, '0');

function partes(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return { a, m, d };
}

const montar = (a, m, d) => `${a}-${p2(m)}-${p2(d)}`;
const diasNoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();

function valida(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const { a, m, d } = partes(iso);
  return m >= 1 && m <= 12 && d >= 1 && d <= diasNoMes(a, m);
}

// Dia limitado ao fim do mês (ex.: dia 31 em fevereiro → 28/29).
const dataNoMes = (a, m, dia) => montar(a, m, Math.min(dia, diasNoMes(a, m)));

function somarMeses(a, m, delta) {
  const t = a * 12 + (m - 1) + delta;
  return { a: Math.floor(t / 12), m: (t % 12) + 1 };
}

// Soma meses mantendo o dia âncora (31/01 + 1 mês → 28/02; + 2 meses → 31/03).
function somarMesesData(iso, delta, diaAncora) {
  const { a, m, d } = partes(iso);
  const r = somarMeses(a, m, delta);
  return dataNoMes(r.a, r.m, diaAncora ?? d);
}

function somarDias(iso, n) {
  const { a, m, d } = partes(iso);
  const dt = new Date(Date.UTC(a, m - 1, d + n));
  return montar(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

const competencia = (iso) => iso.slice(0, 7);

function somarCompetencia(comp, delta) {
  const [a, m] = comp.split('-').map(Number);
  const r = somarMeses(a, m, delta);
  return `${r.a}-${p2(r.m)}`;
}

function fimDaCompetencia(comp) {
  const [a, m] = comp.split('-').map(Number);
  return montar(a, m, diasNoMes(a, m));
}

const inicioDaCompetencia = (comp) => `${comp}-01`;

function hojeISO(agora = new Date()) {
  return montar(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());
}

const formatarBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

module.exports = {
  partes, montar, diasNoMes, valida, dataNoMes, somarMeses, somarMesesData, somarDias,
  competencia, somarCompetencia, fimDaCompetencia, inicioDaCompetencia, hojeISO, formatarBR,
};
