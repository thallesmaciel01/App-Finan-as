const { todos, um, executar } = require('../conexao');

const CAMPOS = ['tipo', 'descricao', 'categoria_id', 'valor', 'periodicidade', 'intervalo_dias',
  'data_inicio', 'data_fim', 'gerado_ate', 'origem', 'observacoes', 'exemplo', 'minha_parte', 'forma_pagamento'];

module.exports = {
  listar: (tipo) => todos(`SELECT r.*, c.nome AS categoria, c.cor AS categoria_cor FROM recorrencias r
                           JOIN categorias c ON c.id = r.categoria_id WHERE r.tipo = ? ORDER BY r.descricao`, [tipo]),
  todas: () => todos('SELECT * FROM recorrencias'),
  obter: (id) => um('SELECT * FROM recorrencias WHERE id = ?', [id]),
  inserir: (r) => executar(`INSERT INTO recorrencias (${CAMPOS.join(', ')}) VALUES (${CAMPOS.map(() => '?').join(', ')})`,
    CAMPOS.map((c) => r[c] ?? ({ exemplo: 0, minha_parte: 100 }[c] ?? null))).id,
  atualizar: (id, campos) => {
    const chaves = Object.keys(campos);
    executar(`UPDATE recorrencias SET ${chaves.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...chaves.map((c) => campos[c]), id]);
  },
  excluir: (id) => executar('DELETE FROM recorrencias WHERE id = ?', [id]),
};
