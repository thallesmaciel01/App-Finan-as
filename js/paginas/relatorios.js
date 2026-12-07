// Relatórios com filtros de período e exportação CSV.
import { api } from '../api.js';
import { icone } from '../icones.js';
import { esc, moeda, dataBR, mesNome, mesCurto, somarComp, pct } from '../util.js';
import { tabela } from '../componentes/tabela.js';
import { grafico, opcoesMoeda, cores } from '../componentes/graficos.js';
import { avisar } from '../componentes/toast.js';

const TIPOS = {
  extrato: 'Extrato de caixa',
  categorias: 'Despesas por categoria',
  mensal: 'Resumo mensal',
};

const csvValor = (c) => (c / 100).toFixed(2).replace('.', ',');
const csvTexto = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const csv = (cabecalho, linhas) => [cabecalho, ...linhas].map((l) => l.join(';')).join('\r\n');

export default {
  usaMes: true,
  titulo: () => `Relatórios <span class="chip-titulo">${icone('relatorios')}</span>`,
  subtitulo: () => 'Escolha o relatório e o período. O período padrão acompanha o mês selecionado.',

  async render(el, ctx) {
    const tipo = TIPOS[ctx.params.tipo] ? ctx.params.tipo : 'extrato';
    const deMes = ctx.params.de || (tipo === 'extrato' ? ctx.mes : somarComp(ctx.mes, -5));
    const ateMes = ctx.params.ate || ctx.mes;
    const ultimoDia = (m) => `${m}-${String(new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate()).padStart(2, '0')}`;
    const de = tipo === 'extrato' ? (ctx.params.de || `${ctx.mes}-01`) : deMes;
    const ate = tipo === 'extrato' ? (ctx.params.ate || ultimoDia(ctx.mes)) : ateMes;
    const dados = await api('painel', 'relatorio', tipo, de, ate);

    const tipoCampo = tipo === 'extrato' ? 'date' : 'month';
    el.innerHTML = `
      <div class="card">
        <div class="linha entre envolve" style="gap:14px">
          <div class="pilulas">${Object.entries(TIPOS).map(([k, r]) => `<button class="pilula ${k === tipo ? 'ativa' : ''}" data-tipo="${k}">${r}</button>`).join('')}</div>
          <form class="linha" data-periodo>
            <div class="campo" style="grid-column:auto"><input type="${tipoCampo}" name="de" value="${de}" required aria-label="Início"></div>
            <span class="mudo">até</span>
            <div class="campo" style="grid-column:auto"><input type="${tipoCampo}" name="ate" value="${ate}" required aria-label="Fim"></div>
            <button class="btn primario">Gerar</button>
            <button class="btn" type="button" data-csv>${icone('baixar')} Exportar CSV</button>
          </form>
        </div>
      </div>
      <div data-corpo class="conteudo" style="padding:0"></div>`;
    const corpo = el.querySelector('[data-corpo]');
    let exportar;
    let depois = null;

    if (tipo === 'extrato') {
      corpo.innerHTML = `<div class="grade g-3">
        <div class="card kpi"><span class="rotulo">Saldo anterior (${dataBR(de)})</span><div class="valor num">${moeda(dados.saldoAnterior)}</div></div>
        <div class="card kpi"><span class="rotulo">Movimentação no período</span><div class="valor num ${dados.saldoFinal - dados.saldoAnterior >= 0 ? 'pos' : 'neg'}">${moeda(dados.saldoFinal - dados.saldoAnterior)}</div></div>
        <div class="card escuro kpi"><span class="rotulo">Saldo final (${dataBR(ate)})</span><div class="valor num ${dados.saldoFinal >= 0 ? 'pos' : 'neg'}">${moeda(dados.saldoFinal)}</div></div>
      </div><div class="card" data-t></div>`;
      corpo.querySelector('[data-t]').appendChild(tabela({
        linhas: dados.movimentos,
        vazio: 'Nenhuma movimentação efetiva no período.',
        textoBusca: (m) => `${m.descricao} ${m.categoria} ${m.tipo}`,
        filtros: [{ rotulo: 'Tipo', opcoes: ['Receita', 'Despesa'].map((x) => ({ valor: x, rotulo: x })), teste: (m, v) => m.tipo === v }],
        colunas: [
          { titulo: 'Data', valor: (m) => m.data, render: (m) => dataBR(m.data) },
          { titulo: 'Descrição', valor: (m) => m.descricao, render: (m) => `<span class="forte">${esc(m.descricao)}</span>` },
          { titulo: 'Categoria', valor: (m) => m.categoria, render: (m) => esc(m.categoria) },
          { titulo: 'Tipo', valor: (m) => m.tipo, render: (m) => `<span class="badge ${m.valor >= 0 ? 'pos' : 'neg'}">${esc(m.tipo)}</span>` },
          { titulo: 'Valor', classe: 'dir', valor: (m) => m.valor, render: (m) => `<span class="num forte ${m.valor >= 0 ? 'pos' : 'neg'}">${moeda(m.valor)}</span>` },
          { titulo: 'Saldo', classe: 'dir', valor: (m) => m.saldo, render: (m) => `<span class="num">${moeda(m.saldo)}</span>` },
        ],
      }));
      exportar = () => csv(['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Saldo'],
        dados.movimentos.map((m) => [dataBR(m.data), csvTexto(m.descricao), csvTexto(m.categoria), csvTexto(m.tipo), csvValor(m.valor), csvValor(m.saldo)]));
    } else if (tipo === 'categorias') {
      const total = dados.reduce((s, x) => s + x.total, 0);
      corpo.innerHTML = `<div class="grade g-2-1"><div class="card" data-t></div>
        <div class="card"><div class="card-titulo"><h2>Participação</h2></div><div class="grafico alto"><canvas id="r-cat"></canvas></div></div></div>`;
      corpo.querySelector('[data-t]').appendChild(tabela({
        linhas: dados,
        vazio: 'Nenhuma despesa no período.',
        textoBusca: (x) => x.categoria,
        ordem: { coluna: 1, asc: false },
        colunas: [
          { titulo: 'Categoria', valor: (x) => x.categoria, render: (x) => `<span class="ponto-cor" style="background:${esc(x.cor)}"></span><span class="forte">${esc(x.categoria)}</span>` },
          { titulo: 'Total', classe: 'dir', valor: (x) => x.total, render: (x) => `<span class="num forte neg">${moeda(x.total)}</span>` },
          { titulo: '%', classe: 'dir', valor: (x) => x.total, render: (x) => pct(x.total / total, 1) },
        ],
        rodape: (l) => `<td>Total</td><td class="dir num neg">${moeda(l.reduce((s, x) => s + x.total, 0))}</td><td></td>`,
      }));
      depois = () => grafico(el.querySelector('#r-cat'), {
        type: 'bar',
        data: { labels: dados.map((x) => x.categoria), datasets: [{ label: 'Total', data: dados.map((x) => x.total), backgroundColor: dados.map((x) => x.cor), borderRadius: 999, borderSkipped: false, maxBarThickness: 18 }] },
        options: opcoesMoeda({ horizontal: true }),
      });
      exportar = () => csv(['Categoria', 'Total'], dados.map((x) => [csvTexto(x.categoria), csvValor(x.total)]));
    } else {
      corpo.innerHTML = `<div class="card"><div class="grafico"><canvas id="r-mes"></canvas></div></div><div class="card" data-t></div>`;
      corpo.querySelector('[data-t]').appendChild(tabela({
        busca: false,
        linhas: dados,
        colunas: [
          { titulo: 'Mês', valor: (x) => x.mes, render: (x) => `<span class="forte">${mesNome(x.mes)}</span>` },
          { titulo: 'Receitas', classe: 'dir', valor: (x) => x.receitas, render: (x) => `<span class="num pos">${moeda(x.receitas)}</span>` },
          { titulo: 'Despesas fixas', classe: 'dir', valor: (x) => x.fixas, render: (x) => `<span class="num neg">${moeda(x.fixas)}</span>` },
          { titulo: 'Resultado', classe: 'dir', valor: (x) => x.resultado, render: (x) => `<span class="num forte ${x.resultado >= 0 ? 'pos' : 'neg'}">${moeda(x.resultado)}</span>` },
        ],
        rodape: (l) => {
          const s = (k) => l.reduce((a, x) => a + x[k], 0);
          return `<td>Total</td><td class="dir num pos">${moeda(s('receitas'))}</td><td class="dir num neg">${moeda(s('fixas'))}</td>
            <td class="dir num ${s('resultado') >= 0 ? 'pos' : 'neg'}">${moeda(s('resultado'))}</td>`;
        },
      }));
      depois = () => {
        const c = cores();
        const raio = { borderRadius: 999, borderSkipped: false, maxBarThickness: 16 };
        grafico(el.querySelector('#r-mes'), {
          type: 'bar',
          data: { labels: dados.map((x) => mesCurto(x.mes)), datasets: [
            { label: 'Receitas', data: dados.map((x) => x.receitas), backgroundColor: c.pos, ...raio },
            { label: 'Despesas fixas', data: dados.map((x) => x.fixas), backgroundColor: c.neg, ...raio },
          ] },
          options: opcoesMoeda({ legenda: true }),
        });
      };
      exportar = () => csv(['Mês', 'Receitas', 'Despesas fixas', 'Resultado'],
        dados.map((x) => [mesNome(x.mes), csvValor(x.receitas), csvValor(x.fixas), csvValor(x.resultado)]));
    }

    el.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-tipo]');
      if (t) return ctx.irPara('relatorios', { tipo: t.dataset.tipo });
      if (e.target.closest('[data-csv]')) {
        try {
          const destino = await api('sistema', 'salvarCSV', `${TIPOS[tipo].toLowerCase().replace(/ /g, '-')}.csv`, exportar());
          if (destino) avisar(`Relatório salvo em ${destino}`);
        } catch (err) {
          avisar(err.message, 'erro');
        }
      }
      return null;
    });
    el.querySelector('[data-periodo]').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target.elements;
      ctx.irPara('relatorios', { tipo, de: f.de.value, ate: f.ate.value });
    });
    return depois;
  },
};
