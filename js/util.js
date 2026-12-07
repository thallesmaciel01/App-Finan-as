// Formatação e utilidades de interface (sem regras financeiras).

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
  'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function moeda(centavos) {
  const neg = centavos < 0;
  const [int, dec] = (Math.abs(centavos) / 100).toFixed(2).split('.');
  return `${neg ? '-' : ''}R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}

export function moedaCurta(centavos) {
  const v = Math.abs(centavos) / 100;
  const s = v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : v.toFixed(0);
  return `${centavos < 0 ? '-' : ''}${s.replace('.', ',').replace(',0', '')}`;
}

// Texto digitado → centavos (null se vazio ou inválido).
export function lerMoeda(texto) {
  let s = String(texto ?? '').replace(/R\$|\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}

export const moedaParaCampo = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

export const dataBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function somarComp(comp, delta) {
  const [a, m] = comp.split('-').map(Number);
  const t = a * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export const mesNome = (comp) => `${MESES[Number(comp.slice(5)) - 1]} ${comp.slice(0, 4)}`;
export const mesCurto = (comp) => `${MESES[Number(comp.slice(5)) - 1].slice(0, 3)}/${comp.slice(2, 4)}`;

export const pct = (v, casas = 0) => (v == null ? '—' : `${(v * 100).toFixed(casas).replace('.', ',')}%`);

export function elemento(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const badgeExemplo = (linha) => (linha.exemplo ? ' <span class="badge exemplo">EXEMPLO</span>' : '');

export const PERIODICIDADES = { unica: 'Única', semanal: 'Semanal', mensal: 'Mensal', anual: 'Anual', personalizada: 'Personalizada' };

export function rotuloPeriodicidade(l) {
  if (!l.periodicidade) return 'Única';
  return l.periodicidade === 'personalizada' ? `A cada ${l.intervalo_dias} dias` : PERIODICIDADES[l.periodicidade];
}
