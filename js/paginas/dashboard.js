// Dashboard: indicadores e gráficos do mês selecionado. Todos os números vêm prontos do processo principal.
import { api } from '../api.js';
import { icone } from '../icones.js';
import { esc, moeda, mesNome, mesCurto, dataBR, pct } from '../util.js';
import { grafico, opcoesMoeda, opcoesRosca, cores } from '../componentes/graficos.js';

function kpi(rotulo, valor, { classe = '', iconeNome, chip = '', detalhe = '' }) {
  return `<div class="card kpi"><div class="linha"><div class="chip-icone ${chip}">${icone(iconeNome)}</div><span class="rotulo">${rotulo}</span></div>
    <div class="valor num ${classe}">${moeda(valor)}</div><div class="detalhe">${detalhe}</div></div>`;
}

const vazio = (texto) => `<div class="vazio-grafico">${texto}</div>`;

export default {
  usaMes: true,
  titulo: (mes) => `Visão <span class="chip-titulo">${icone('carteira')}</span> geral de <span class="chip-titulo lima">${icone('estrela')}</span> ${mesNome(mes)}`,
  subtitulo: () => 'Receitas e despesas fixas em um só lugar.',

  async render(el, ctx) {
    const { indicadores: i, graficos: g, alertas } = await api('painel', 'dashboard', ctx.mes);
    const comp = i.comprometimento;
    const cheios = comp == null ? 0 : Math.min(10, Math.round(comp * 10));
    const atrasados = alertas.filter((a) => a.atrasado);
    const cred = g.credito;
    // Barras: meses anteriores em aberto (se houver) e um mês por barra a partir do selecionado.
    const barrasCred = [
      ...(cred.anteriores ? [{ rotulo: 'Anteriores', valor: cred.anteriores, antigo: true }] : []),
      ...cred.meses.map((x) => ({ rotulo: mesCurto(x.mes), valor: x.valor })),
    ];

    el.innerHTML = `
      ${atrasados.length ? `<div class="faixa-alerta neg">${icone('alerta', 'width="20" height="20"')}
        ${atrasados.length} pendência(s) em atraso somando ${moeda(atrasados.reduce((s, a) => s + a.valor, 0))}. Veja "Próximos vencimentos".</div>` : ''}

      <div class="grade g-3">
        <div class="card escuro kpi grande">
          <div class="linha"><div class="chip-icone">${icone('carteira')}</div><span class="rotulo">Saldo do mês</span></div>
          <div class="valor num ${i.saldoDisponivel >= 0 ? 'pos' : 'neg'}" style="margin-top:14px">${moeda(i.saldoDisponivel)}</div>
          <div class="detalhe">Recebido − pago neste mês</div>
        </div>
        <div class="card lima kpi grande">
          <div class="linha"><div class="chip-icone">${icone('linha')}</div><span class="rotulo">Saldo previsto do mês</span></div>
          <div class="valor num" style="margin-top:14px">${moeda(i.saldoProjetado)}</div>
          <div class="detalhe">Todas as receitas − todas as despesas do mês, incluindo pendentes</div>
        </div>
        <div class="card kpi grande">
          <div class="linha entre"><div class="linha"><div class="chip-icone ${comp > 0.8 ? 'neg' : comp > 0.6 ? 'warn' : 'pos'}">${icone('pizza')}</div>
            <span class="rotulo">Comprometimento da renda</span></div></div>
          <div class="valor num ${comp > 0.8 ? 'neg' : comp > 0.6 ? 'warn' : ''}" style="margin-top:14px">${pct(comp)}</div>
          <div class="segmentos">${Array.from({ length: 10 }, (_, k) => `<i class="${k < cheios ? `cheio ${comp > 1 ? 'alerta' : ''}` : ''}"></i>`).join('')}</div>
          <div class="detalhe">${comp == null ? 'Sem receitas no mês' : `${moeda(i.despesasMes)} de despesas sobre ${moeda(i.receitas)} de receitas`}</div>
        </div>
      </div>

      <div class="grade g-4">
        ${kpi('Receitas do mês', i.receitas, { classe: 'pos', chip: 'pos', iconeNome: 'receitas',
          detalhe: `${moeda(i.receitasRecebidas)} recebidas · ${moeda(i.receitasPrevistas)} previstas` })}
        ${kpi('Despesas fixas', i.fixas, { classe: 'neg', chip: 'neg', iconeNome: 'despesas',
          detalhe: `${moeda(i.fixasPagas)} pagas · ${moeda(i.fixasPendentes)} pendentes` })}
        ${kpi('Despesas pagas', i.despesasPagas, { iconeNome: 'check', detalhe: 'Contas pagas no mês' })}
        ${kpi('Despesas futuras', i.despesasFuturas, { iconeNome: 'relogio', detalhe: 'Pendentes após este mês' })}
      </div>

      <div class="grade g-2-1">
        <div class="card"><div class="card-titulo entre"><div class="linha"><div class="chip-icone">${icone('relatorios')}</div><h2>Receitas x Despesas por mês</h2></div>
          <div class="legenda"><span><i style="background:var(--pos)"></i>Receitas</span><span><i style="background:var(--neg)"></i>Despesas</span></div></div>
          <div class="grafico"><canvas id="g-rxd"></canvas></div></div>
        <div class="card"><div class="card-titulo"><div class="chip-icone">${icone('pizza')}</div><h2>Despesas por categoria</h2></div>
          <div class="grafico" style="height:180px">${g.categorias.length ? '<canvas id="g-cat"></canvas>' : vazio('Sem despesas neste mês')}</div>
          <div class="lista-itens" style="margin-top:12px">${g.categorias.slice(0, 5).map((c) => `<div class="linha pequeno">
            <span class="ponto-cor" style="background:${esc(c.cor)}"></span><span class="cresce">${esc(c.categoria)}</span>
            <span class="mudo">${pct(c.valor / i.despesasMes)}</span><span class="num forte">${moeda(c.valor)}</span></div>`).join('')}</div></div>
      </div>

      <div class="grade g-2">
        <div class="card"><div class="card-titulo entre"><div class="linha"><div class="chip-icone">${icone('linha')}</div><h2>Saldo mês a mês</h2></div>
          <div class="legenda"><span><i style="background:var(--ink)"></i>Realizado</span><span><i style="background:var(--muted)"></i>Projetado</span></div></div>
          <div class="grafico"><canvas id="g-saldo"></canvas></div></div>
        <div class="card"><div class="card-titulo entre"><div class="linha"><div class="chip-icone">${icone('estrela')}</div><h2>Projeção dos próximos meses</h2></div>
          <div class="legenda"><span><i style="background:var(--pos)"></i>Receitas</span><span><i style="background:var(--neg)"></i>Despesas</span><span><i style="background:var(--ink)"></i>Saldo (eixo à direita)</span></div></div>
          <div class="grafico"><canvas id="g-proj"></canvas></div></div>
      </div>

      <div class="grade g-2">
        <div class="card"><div class="card-titulo entre"><div class="linha"><div class="chip-icone warn">${icone('despesas')}</div><h2>Crédito a pagar</h2></div>
          <span class="num forte neg">${moeda(cred.total)}</span></div>
          <div class="pequeno mudo" style="margin:-6px 0 10px">Despesas no cartão de crédito ainda não pagas${cred.atrasado
            ? ` · <span class="neg">${moeda(cred.atrasado)} em atraso</span>` : ''}</div>
          <div class="grafico">${cred.total ? '<canvas id="g-cred"></canvas>' : vazio('Nenhuma despesa no crédito em aberto')}</div></div>
        <div class="card"><div class="card-titulo"><div class="chip-icone warn">${icone('relogio')}</div><h2>Próximos vencimentos</h2></div>
          <div class="lista-itens">${alertas.length ? alertas.slice(0, 7).map((a) => `<div class="item">
            <div class="chip-icone ${a.atrasado ? 'neg' : 'warn'}">${icone(a.tipo === 'receita' ? 'receitas' : 'despesas')}</div>
            <div class="cresce"><div class="forte">${esc(a.descricao)}</div><div class="pequeno mudo">${a.tipo === 'receita' ? 'A receber' : 'A pagar'} em ${dataBR(a.data)}</div></div>
            ${a.atrasado ? '<span class="badge neg">Atrasado</span>' : '<span class="badge warn">Em breve</span>'}
            <span class="num forte ${a.tipo === 'receita' ? 'pos' : 'neg'}" style="min-width:110px;text-align:right">${moeda(a.valor)}</span></div>`).join('')
            : '<p class="mudo" style="padding:20px 0">Nenhuma pendência para os próximos dias.</p>'}</div></div>
      </div>`;

    // Gráficos são criados depois que a tela está no DOM.
    return () => {
      const c = cores();
      const raio = { borderRadius: 999, borderSkipped: false, maxBarThickness: 16 };
      grafico(el.querySelector('#g-rxd'), {
        type: 'bar',
        data: {
          labels: g.receitasDespesas.map((x) => mesCurto(x.mes)),
          datasets: [
            { label: 'Receitas', data: g.receitasDespesas.map((x) => x.receitas), backgroundColor: c.pos, ...raio },
            { label: 'Despesas', data: g.receitasDespesas.map((x) => x.despesas), backgroundColor: c.neg, ...raio },
          ],
        },
        options: opcoesMoeda(),
      });
      if (g.categorias.length) {
        grafico(el.querySelector('#g-cat'), {
          type: 'doughnut',
          data: { labels: g.categorias.map((x) => x.categoria),
            datasets: [{ data: g.categorias.map((x) => x.valor), backgroundColor: g.categorias.map((x) => x.cor), borderColor: c.card, borderWidth: 3 }] },
          options: opcoesRosca(),
        });
      }
      if (cred.total) {
        grafico(el.querySelector('#g-cred'), {
          type: 'bar',
          data: {
            labels: barrasCred.map((x) => x.rotulo),
            datasets: [{ label: 'A pagar no crédito', data: barrasCred.map((x) => x.valor),
              backgroundColor: barrasCred.map((x) => (x.antigo ? c.neg : c.warn)), ...raio, maxBarThickness: 28 }],
          },
          options: opcoesMoeda(),
        });
      }
      const ev = g.evolucaoSaldo;
      grafico(el.querySelector('#g-saldo'), {
        type: 'line',
        data: {
          labels: ev.map((x) => mesCurto(x.mes)),
          datasets: [{
            label: 'Saldo', data: ev.map((x) => x.saldo), borderColor: c.ink, backgroundColor: `${c.accent}55`, fill: true, tension: 0.35,
            pointRadius: 4, pointBackgroundColor: ev.map((x) => (x.projetado ? c.card : c.ink)), pointBorderColor: c.ink,
            segment: { borderDash: (s) => (ev[s.p1DataIndex].projetado ? [6, 5] : undefined) },
          }],
        },
        options: opcoesMoeda(),
      });
      grafico(el.querySelector('#g-proj'), {
        data: {
          labels: g.projecao.map((x) => mesCurto(x.mes)),
          datasets: [
            { type: 'line', label: 'Saldo projetado', data: g.projecao.map((x) => x.saldo), borderColor: c.ink, backgroundColor: c.ink,
              tension: 0.35, pointRadius: 4, order: 0, yAxisID: 'saldo' },
            { type: 'bar', label: 'Receitas previstas', data: g.projecao.map((x) => x.receitas), backgroundColor: c.pos, ...raio, order: 1 },
            { type: 'bar', label: 'Despesas previstas', data: g.projecao.map((x) => x.despesas), backgroundColor: c.neg, ...raio, order: 1 },
          ],
        },
        options: (() => {
          // Saldo num eixo próprio (à direita) para não achatar as barras do mês.
          const o = opcoesMoeda();
          o.scales.saldo = { ...o.scales.y, position: 'right', grid: { display: false } };
          return o;
        })(),
      });
    };
  },
};
