// Gráficos (Chart.js) com as cores do tema atual.
import { moeda, moedaCurta } from '../util.js';

const instancias = new Set();

export function cores() {
  const s = getComputedStyle(document.documentElement);
  const v = (n) => s.getPropertyValue(n).trim();
  return { ink: v('--ink'), muted: v('--muted'), line: v('--line'), pos: v('--pos'), neg: v('--neg'),
    warn: v('--warn'), accent: v('--accent'), card: v('--card'), card2: v('--card-2') };
}

export function grafico(canvas, config) {
  const c = cores();
  const Chart = window.Chart;
  Chart.defaults.font.family = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
  Chart.defaults.color = c.muted;
  Chart.defaults.borderColor = c.line;
  const g = new Chart(canvas, config);
  instancias.add(g);
  return g;
}

export function destruirGraficos() {
  instancias.forEach((g) => g.destroy());
  instancias.clear();
}

// Opções comuns: eixos em R$ abreviado e tooltip em R$ completo.
export function opcoesMoeda({ legenda = false, horizontal = false } = {}) {
  const c = cores();
  const eixoValor = { grid: { color: c.line }, border: { display: false }, ticks: { callback: (v) => moedaCurta(v) } };
  const eixoCat = { grid: { display: false }, border: { display: false } };
  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: horizontal ? 'y' : 'x',
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: legenda, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 16 } },
      tooltip: {
        backgroundColor: c.ink, titleColor: c.card, bodyColor: c.card, padding: 12, cornerRadius: 12, usePointStyle: true,
        callbacks: { label: (ctx) => ` ${ctx.dataset.label ? ctx.dataset.label + ': ' : ''}${moeda(horizontal ? ctx.parsed.x : ctx.parsed.y)}` },
      },
    },
    scales: horizontal ? { x: eixoValor, y: eixoCat } : { x: eixoCat, y: eixoValor },
  };
}

export function opcoesRosca() {
  const c = cores();
  return {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: c.ink, titleColor: c.card, bodyColor: c.card, padding: 12, cornerRadius: 12,
        callbacks: { label: (ctx) => ` ${ctx.label}: ${moeda(ctx.parsed)}` } },
    },
  };
}
