const { todos, um, executar } = require('../conexao');

const CAMPOS = ['recorrencia_id', 'tipo', 'descricao', 'categoria_id', 'valor', 'data_prevista', 'data_efetiva',
  'status', 'competencia', 'origem', 'observacoes', 'alterado_manualmente', 'exemplo', 'minha_parte', 'forma_pagamento'];

const SELECT = `SELECT l.*, c.nome AS categoria, c.cor AS categoria_cor, r.periodicidade,
                       r.intervalo_dias, r.data_fim AS regra_data_fim
                FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
                LEFT JOIN recorrencias r ON r.id = l.recorrencia_id`;

module.exports = {
  doMes: (tipo, comp) => todos(`${SELECT} WHERE l.tipo = ? AND l.competencia = ? ORDER BY l.data_prevista, l.id`, [tipo, comp]),
  todos: () => todos(`${SELECT} ORDER BY l.data_prevista, l.id`),
  obter: (id) => um('SELECT * FROM lancamentos WHERE id = ?', [id]),
  inserir: (l) => executar(`INSERT INTO lancamentos (${CAMPOS.join(', ')}) VALUES (${CAMPOS.map(() => '?').join(', ')})`,
    CAMPOS.map((c) => l[c] ?? ({ status: 'pendente', alterado_manualmente: 0, exemplo: 0, minha_parte: 100 }[c] ?? null))).id,
  atualizar: (id, campos) => {
    const chaves = Object.keys(campos);
    executar(`UPDATE lancamentos SET ${chaves.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...chaves.map((c) => campos[c]), id]);
  },
  excluir: (id) => executar('DELETE FROM lancamentos WHERE id = ?', [id]),
  // Remove ocorrências pendentes da regra a partir de uma data (as já pagas/recebidas ficam).
  excluirPendentesDesde: (recorrenciaId, data) => executar(
    "DELETE FROM lancamentos WHERE recorrencia_id = ? AND data_prevista >= ? AND status = 'pendente'", [recorrenciaId, data]),
  contarDaRegra: (recorrenciaId) => um('SELECT COUNT(*) AS n FROM lancamentos WHERE recorrencia_id = ?', [recorrenciaId]).n,
};
