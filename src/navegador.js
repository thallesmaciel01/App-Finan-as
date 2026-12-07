// Ponto de entrada da versão web/iPhone: abre o banco e expõe window.api.chamar,
// a mesma ponte que o preload.js do app de computador oferece à interface.
const conexao = require('./db/conexao');
const { migrar } = require('./db/migracoes');
const categorias = require('./servicos/categorias');
const config = require('./servicos/configuracoes');
const lancamentos = require('./servicos/lancamentos');
const painel = require('./servicos/painel');
const sistema = require('./servicos/sistema');
const { ErroNegocio } = require('./servicos/validacao');
const datas = require('./core/datas');

// Entrega um arquivo: no iPhone abre a folha de compartilhar ("Salvar em Arquivos"); senão, baixa.
async function entregar(nome, dados, tipo) {
  const arquivo = new File([dados], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      return 'Arquivos';
    } catch (e) {
      if (e.name === 'AbortError') return null;
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'Downloads';
}

function escolherArquivo() {
  return new Promise((ok) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.sqlite,.db,application/octet-stream,application/x-sqlite3' });
    input.style.display = 'none';
    input.addEventListener('change', () => { ok(input.files[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { ok(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

const api = {
  categorias: { listar: categorias.listar, salvar: categorias.salvar, excluir: categorias.excluir },
  config: {
    obter: config.obter,
    salvar: (parcial) => {
      const r = config.salvar(parcial);
      if ('horizonte_meses' in parcial) lancamentos.gerarOcorrencias();
      return r;
    },
  },
  lancamentos: {
    listarMes: (tipo, mes) => lancamentos.listarMes(tipo, mes),
    listarRegras: (tipo) => lancamentos.listarRegras(tipo),
    criar: (tipo, dados) => lancamentos.criar(tipo, dados),
    editar: (id, dados, escopo) => lancamentos.editar(id, dados, escopo),
    excluir: (id, escopo) => lancamentos.excluir(id, escopo),
    definirStatus: (id, quitar, data) => lancamentos.definirStatus(id, quitar, data),
    encerrarRegra: (id, dataFim) => lancamentos.encerrarRegra(id, dataFim),
  },
  painel: {
    dashboard: (mes) => painel.dashboard(mes),
    relatorio: (tipo, de, ate) => painel.relatorio(tipo, de, ate),
  },
  sistema: {
    info: sistema.info,
    temExemplos: sistema.temExemplos,
    carregarExemplos: () => sistema.carregarExemplos(),
    removerExemplos: sistema.removerExemplos,
    exportarBackup: () => entregar(`financas-backup-${datas.hojeISO()}.sqlite`, sistema.exportarBytes(), 'application/octet-stream'),
    restaurarBackup: async () => {
      const arquivo = await escolherArquivo();
      if (!arquivo) return false;
      await sistema.restaurarBytes(new Uint8Array(await arquivo.arrayBuffer()));
      lancamentos.gerarOcorrencias();
      return true;
    },
    salvarCSV: (nome, conteudo) => entregar(nome, '﻿' + conteudo, 'text/csv'),
  },
};

const pronto = (async () => {
  await conexao.abrir();
  migrar();
  lancamentos.gerarOcorrencias();
  await conexao.salvar();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();

window.api = {
  chamar: async (modulo, acao, ...args) => {
    try {
      await pronto;
    } catch (e) {
      console.error(e);
      return { ok: false, erro: `Não foi possível abrir o banco de dados: ${e.message}` };
    }
    const fn = Object.hasOwn(api, modulo) && Object.hasOwn(api[modulo], acao) ? api[modulo][acao] : null;
    if (!fn) return { ok: false, erro: 'Operação desconhecida.' };
    try {
      return { ok: true, dados: await fn(...args) };
    } catch (e) {
      if (!(e instanceof ErroNegocio)) console.error(e);
      return { ok: false, erro: e instanceof ErroNegocio ? e.message : `Erro inesperado: ${e.message}` };
    }
  },
};
