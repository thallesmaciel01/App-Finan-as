const { todos, executar } = require('../conexao');

const PADRAO = {
  tema: 'sistema',
  saldo_inicial: '0',
  data_saldo_inicial: '',
  horizonte_meses: '12',
  dias_alerta: '5',
};

module.exports = {
  PADRAO,
  obterTodas: () => {
    const cfg = { ...PADRAO };
    for (const { chave, valor } of todos('SELECT chave, valor FROM configuracoes')) cfg[chave] = valor;
    return cfg;
  },
  definir: (chave, valor) => executar(
    'INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor',
    [chave, String(valor)]),
};
