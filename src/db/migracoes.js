// Migrações versionadas via PRAGMA user_version.
const { todos, executar, transacao } = require('./conexao');

const CATEGORIAS_PADRAO = {
  receita: [['Salário', '#1f9d55'], ['Horas extras', '#2bb673'], ['Comissões', '#3fae8f'],
    ['Rendimentos', '#0f8b8d'], ['Trabalhos extras', '#5aa469'], ['Reembolsos', '#7fb069'],
    ['Outras receitas', '#8b9089']],
  despesa: [['Moradia', '#6c5ce7'], ['Contas de consumo', '#0984e3'], ['Alimentação', '#e17055'],
    ['Transporte', '#fdcb6e'], ['Saúde', '#e84393'], ['Educação', '#00b894'], ['Lazer', '#a29bfe'],
    ['Assinaturas', '#74b9ff'], ['Compras', '#fab1a0'], ['Financiamentos', '#d63031'],
    ['Academia', '#55efc4'], ['Outras despesas', '#8b9089']],
};

const MIGRACOES = [
  () => {
    executar(`CREATE TABLE categorias (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
      cor TEXT NOT NULL DEFAULT '#8b9089',
      ativa INTEGER NOT NULL DEFAULT 1,
      UNIQUE (nome, tipo))`);
    executar(`CREATE TABLE recorrencias (
      id INTEGER PRIMARY KEY,
      tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
      descricao TEXT NOT NULL,
      categoria_id INTEGER NOT NULL REFERENCES categorias(id),
      valor INTEGER NOT NULL CHECK (valor > 0),
      periodicidade TEXT NOT NULL CHECK (periodicidade IN ('unica', 'semanal', 'mensal', 'anual', 'personalizada')),
      intervalo_dias INTEGER,
      data_inicio TEXT NOT NULL,
      data_fim TEXT,
      gerado_ate TEXT,
      origem TEXT,
      observacoes TEXT,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
    executar(`CREATE TABLE lancamentos (
      id INTEGER PRIMARY KEY,
      recorrencia_id INTEGER REFERENCES recorrencias(id) ON DELETE SET NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
      descricao TEXT NOT NULL,
      categoria_id INTEGER NOT NULL REFERENCES categorias(id),
      valor INTEGER NOT NULL CHECK (valor > 0),
      data_prevista TEXT NOT NULL,
      data_efetiva TEXT,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'recebido')),
      competencia TEXT NOT NULL,
      origem TEXT,
      observacoes TEXT,
      alterado_manualmente INTEGER NOT NULL DEFAULT 0,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
    executar('CREATE INDEX ix_lanc_comp ON lancamentos (competencia, tipo)');
    executar(`CREATE TABLE cartoes (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      instituicao TEXT,
      limite INTEGER NOT NULL CHECK (limite >= 0),
      dia_fechamento INTEGER NOT NULL CHECK (dia_fechamento BETWEEN 1 AND 31),
      dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
      melhor_dia_compra INTEGER CHECK (melhor_dia_compra BETWEEN 1 AND 31),
      cor TEXT NOT NULL DEFAULT '#1b1b1b',
      ativo INTEGER NOT NULL DEFAULT 1,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
    executar(`CREATE TABLE faturas (
      id INTEGER PRIMARY KEY,
      cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
      competencia TEXT NOT NULL,
      data_fechamento TEXT NOT NULL,
      data_vencimento TEXT NOT NULL,
      UNIQUE (cartao_id, competencia))`);
    executar(`CREATE TABLE compras_cartao (
      id INTEGER PRIMARY KEY,
      cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
      descricao TEXT NOT NULL,
      categoria_id INTEGER NOT NULL REFERENCES categorias(id),
      valor_total INTEGER NOT NULL CHECK (valor_total > 0),
      data_compra TEXT NOT NULL,
      qtd_parcelas INTEGER NOT NULL CHECK (qtd_parcelas >= 1),
      observacoes TEXT,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
    executar(`CREATE TABLE parcelas (
      id INTEGER PRIMARY KEY,
      compra_id INTEGER NOT NULL REFERENCES compras_cartao(id) ON DELETE CASCADE,
      numero INTEGER NOT NULL,
      valor INTEGER NOT NULL CHECK (valor > 0),
      valor_original INTEGER,
      fatura_id INTEGER NOT NULL REFERENCES faturas(id),
      antecipada_em TEXT)`);
    executar('CREATE INDEX ix_parc_fatura ON parcelas (fatura_id)');
    executar(`CREATE TABLE pagamentos_fatura (
      id INTEGER PRIMARY KEY,
      fatura_id INTEGER NOT NULL REFERENCES faturas(id) ON DELETE CASCADE,
      valor INTEGER NOT NULL CHECK (valor > 0),
      data TEXT NOT NULL,
      observacoes TEXT,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
    executar('CREATE TABLE configuracoes (chave TEXT PRIMARY KEY, valor TEXT)');
    for (const [tipo, lista] of Object.entries(CATEGORIAS_PADRAO)) {
      for (const [nome, cor] of lista) {
        executar('INSERT INTO categorias (nome, tipo, cor) VALUES (?, ?, ?)', [nome, tipo, cor]);
      }
    }
  },
  // 2: despesas compartilhadas — percentual do valor que é do usuário (100 = não compartilhada).
  () => {
    for (const t of ['recorrencias', 'lancamentos', 'compras_cartao']) {
      executar(`ALTER TABLE ${t} ADD COLUMN minha_parte INTEGER NOT NULL DEFAULT 100 CHECK (minha_parte BETWEEN 1 AND 100)`);
    }
  },
  // 3: compartilhamento saiu do cartão (só despesas fixas). Compras voltam a contar inteiras; a coluna fica sem uso.
  () => executar('UPDATE compras_cartao SET minha_parte = 100'),
  // 4: forma de pagamento das despesas (crédito ou débito). Receitas ficam sem valor; despesas antigas viram débito.
  () => {
    for (const t of ['recorrencias', 'lancamentos']) {
      executar(`ALTER TABLE ${t} ADD COLUMN forma_pagamento TEXT CHECK (forma_pagamento IN ('credito', 'debito'))`);
      executar(`UPDATE ${t} SET forma_pagamento = 'debito' WHERE tipo = 'despesa'`);
    }
  },
];

function migrar() {
  const versao = todos('PRAGMA user_version')[0].user_version;
  for (let v = versao; v < MIGRACOES.length; v++) {
    transacao(() => {
      MIGRACOES[v]();
      executar(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

module.exports = { migrar };
