const repo = require('../db/repositorios/categorias');
const { transacao } = require('../db/conexao');
const v = require('./validacao');

function salvar(c) {
  const dados = {
    id: c.id,
    nome: v.texto(c.nome, 'o nome da categoria'),
    tipo: c.tipo,
    cor: /^#[0-9a-f]{6}$/i.test(c.cor || '') ? c.cor : '#8b9089',
    ativa: c.ativa === false || c.ativa === 0 ? 0 : 1,
  };
  v.exigir(['receita', 'despesa'].includes(dados.tipo), 'Escolha se a categoria é de receita ou de despesa.');
  const duplicada = repo.listar().find((x) => x.nome.toLowerCase() === dados.nome.toLowerCase()
    && x.tipo === dados.tipo && x.id !== dados.id);
  v.exigir(!duplicada, 'Já existe uma categoria com esse nome.');
  return transacao(() => {
    if (dados.id) {
      v.exigir(repo.obter(dados.id), 'Categoria não encontrada.');
      repo.atualizar(dados);
      return dados.id;
    }
    return repo.inserir(dados);
  });
}

function excluir(id) {
  v.exigir(!repo.emUso(id), 'Esta categoria já foi usada em lançamentos. Desative-a em vez de excluir, para preservar o histórico.');
  transacao(() => repo.excluir(id));
}

module.exports = { listar: repo.listar, salvar, excluir };
