// Shell da aplicação: menu lateral, cabeçalho, filtro de mês/ano, tema e roteamento.
import { api } from './api.js';
import { icone } from './icones.js';
import { MESES, esc, hojeISO, somarComp } from './util.js';
import { destruirGraficos } from './componentes/graficos.js';
import { avisar } from './componentes/toast.js';
import dashboard from './paginas/dashboard.js';
import { receitas, despesas } from './paginas/lancamentos.js';
import categorias from './paginas/categorias.js';
import relatorios from './paginas/relatorios.js';
import configuracoes from './paginas/configuracoes.js';

const PAGINAS = {
  dashboard: { rotulo: 'Dashboard', curto: 'Início', icone: 'dashboard', pagina: dashboard },
  receitas: { rotulo: 'Receitas', curto: 'Receitas', icone: 'receitas', pagina: receitas },
  despesas: { rotulo: 'Despesas Fixas', curto: 'Despesas', icone: 'despesas', pagina: despesas },
  categorias: { rotulo: 'Categorias', curto: 'Categorias', icone: 'categorias', pagina: categorias },
  relatorios: { rotulo: 'Relatórios', curto: 'Relatórios', icone: 'relatorios', pagina: relatorios },
  configuracoes: { rotulo: 'Configurações', curto: 'Ajustes', icone: 'configuracoes', pagina: configuracoes },
};

const estado = { mes: hojeISO().slice(0, 7), tema: 'sistema' };
const midiaEscura = window.matchMedia('(prefers-color-scheme: dark)');

export function aplicarTema(tema) {
  estado.tema = tema;
  const escuro = tema === 'escuro' || (tema === 'sistema' && midiaEscura.matches);
  document.documentElement.dataset.theme = escuro ? 'escuro' : 'claro';
}
midiaEscura.addEventListener('change', () => { aplicarTema(estado.tema); renderizar(); });

function rotaAtual() {
  const [nome, query] = location.hash.replace(/^#\/?/, '').split('?');
  return { nome: PAGINAS[nome] ? nome : 'dashboard', params: Object.fromEntries(new URLSearchParams(query || '')) };
}

export function irPara(nome, params = {}) {
  const q = new URLSearchParams(params).toString();
  location.hash = `#/${nome}${q ? '?' + q : ''}`;
}

function montarMenu() {
  const { nome } = rotaAtual();
  document.getElementById('menu').innerHTML = `
    <div class="marca"><div class="marca-logo">R$</div><span>Finanças Pessoais</span></div>
    ${Object.entries(PAGINAS).map(([k, p]) => `<a class="nav-item ${k === nome ? 'ativo' : ''}" href="#/${k}" title="${esc(p.rotulo)}">
      ${icone(p.icone)}<span>${esc(p.rotulo)}</span><span class="curto">${esc(p.curto)}</span></a>`).join('')}
    <div class="espaco"></div>
    <a class="nav-item" href="#" data-tema title="Alternar tema">${icone(document.documentElement.dataset.theme === 'escuro' ? 'sol' : 'lua')}
      <span>${document.documentElement.dataset.theme === 'escuro' ? 'Tema claro' : 'Tema escuro'}</span></a>`;
}

function seletorMes() {
  const [a, m] = estado.mes.split('-').map(Number);
  const anoAtual = new Date().getFullYear();
  const anos = [];
  for (let x = Math.min(a, anoAtual) - 5; x <= Math.max(a, anoAtual) + 5; x++) anos.push(x);
  return `<div class="seletor-mes">
    <button class="btn-icone" data-mes="-1" title="Mês anterior" style="width:42px;height:42px;background:var(--chip)">${icone('esquerda')}</button>
    <select data-sel="mes" aria-label="Mês">${MESES.map((n, i) => `<option value="${i + 1}" ${i + 1 === m ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <select data-sel="ano" aria-label="Ano">${anos.map((x) => `<option ${x === a ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <button class="btn-icone" data-mes="1" title="Próximo mês" style="width:42px;height:42px;background:var(--chip)">${icone('direita')}</button>
  </div>`;
}

const ctx = {
  get mes() { return estado.mes; },
  definirMes(mes) { estado.mes = mes; renderizar(); },
  irPara,
  recarregar: () => renderizar(),
};

let geracao = 0;
let ultimaRota = null;
async function renderizar() {
  const minha = ++geracao;
  const { nome, params } = rotaAtual();
  const principal = document.querySelector('.principal');
  const mesma = location.hash === ultimaRota; // recarga da mesma tela mantém a posição
  const rolagem = mesma ? principal.scrollTop : 0;
  const rolagemJanela = mesma ? window.scrollY : 0; // no celular quem rola é a página
  ultimaRota = location.hash;
  const { pagina } = PAGINAS[nome];
  destruirGraficos();
  montarMenu();
  document.getElementById('titulo').innerHTML = pagina.titulo(estado.mes);
  document.getElementById('subtitulo').textContent = pagina.subtitulo ? pagina.subtitulo(estado.mes) : '';
  const acoes = document.getElementById('acoes-cabecalho');
  acoes.innerHTML = `${pagina.usaMes ? seletorMes() : ''}${pagina.acao ? `<button class="btn primario" data-acao-principal style="height:42px">
    ${icone('mais')} ${esc(pagina.acao.rotulo)}</button>` : ''}`;
  const conteudo = document.getElementById('conteudo');
  const novo = document.createElement('section');
  novo.className = 'conteudo';
  novo.id = 'conteudo';
  let depois = null; // a página pode devolver uma função para rodar já no DOM (ex.: gráficos)
  try {
    depois = await pagina.render(novo, { ...ctx, params });
  } catch (e) {
    console.error(e);
    novo.innerHTML = `<div class="card"><p class="neg forte">Não foi possível carregar esta tela.</p><p class="mudo">${esc(e.message)}</p></div>`;
  }
  if (minha !== geracao) return; // outra navegação começou enquanto esta carregava
  conteudo.replaceWith(novo);
  principal.scrollTop = rolagem;
  window.scrollTo(0, rolagemJanela);
  if (typeof depois === 'function') depois();
}

document.getElementById('acoes-cabecalho').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mes]');
  if (b) ctx.definirMes(somarComp(estado.mes, Number(b.dataset.mes)));
  if (e.target.closest('[data-acao-principal]')) {
    const { pagina } = PAGINAS[rotaAtual().nome];
    pagina.acao.executar({ ...ctx, params: rotaAtual().params });
  }
});
document.getElementById('acoes-cabecalho').addEventListener('change', (e) => {
  if (!e.target.dataset.sel) return;
  const raiz = e.currentTarget;
  const m = raiz.querySelector('[data-sel=mes]').value.padStart(2, '0');
  ctx.definirMes(`${raiz.querySelector('[data-sel=ano]').value}-${m}`);
});
document.getElementById('menu').addEventListener('click', async (e) => {
  if (!e.target.closest('[data-tema]')) return;
  e.preventDefault();
  const novo = document.documentElement.dataset.theme === 'escuro' ? 'claro' : 'escuro';
  aplicarTema(novo);
  renderizar();
  try { await api('config', 'salvar', { tema: novo }); } catch (err) { avisar(err.message, 'erro'); }
});
window.addEventListener('hashchange', renderizar);

(async () => {
  try {
    aplicarTema((await api('config', 'obter')).tema);
  } catch {
    aplicarTema('sistema');
  }
  renderizar();
})();
