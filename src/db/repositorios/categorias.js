const { todos, um, executar } = require('../conexao');

module.exports = {
  listar: () => todos('SELECT * FROM categorias ORDER BY tipo, nome'),
  obter: (id) => um('SELECT * FROM categorias WHERE id = ?', [id]),
  inserir: (c) => executar('INSERT INTO categorias (nome, tipo, cor, ativa) VALUES (?, ?, ?, ?)',
    [c.nome, c.tipo, c.cor, c.ativa ?? 1]).id,
  atualizar: (c) => executar('UPDATE categorias SET nome = ?, tipo = ?, cor = ?, ativa = ? WHERE id = ?',
    [c.nome, c.tipo, c.cor, c.ativa, c.id]),
  excluir: (id) => executar('DELETE FROM categorias WHERE id = ?', [id]),
  emUso: (id) => um(`SELECT (SELECT COUNT(*) FROM lancamentos WHERE categoria_id = ?)
                          + (SELECT COUNT(*) FROM recorrencias WHERE categoria_id = ?)
                          + (SELECT COUNT(*) FROM compras_cartao WHERE categoria_id = ?) AS n`, [id, id, id]).n > 0,
};
