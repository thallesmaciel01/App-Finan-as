// Conexão SQLite (sql.js) no navegador. O banco vive em memória e é gravado no IndexedDB
// a cada transação — mesmo formato de arquivo do app de computador (backups são compatíveis).
/* global initSqlJs */
const NOME_IDB = 'financas';
const LOJA = 'banco';
const CHAVE = 'financas.sqlite';

let SQL = null;
let db = null;
let emTransacao = false;

function idb() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(NOME_IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}
async function lerIDB() {
  const base = await idb();
  return new Promise((ok, falha) => {
    const r = base.transaction(LOJA).objectStore(LOJA).get(CHAVE);
    r.onsuccess = () => ok(r.result || null);
    r.onerror = () => falha(r.error);
  });
}
let fila = Promise.resolve();
function gravarIDB(bytes) {
  // Gravações em ordem; a última sempre vence.
  fila = fila.then(() => idb()).then((base) => new Promise((ok, falha) => {
    const t = base.transaction(LOJA, 'readwrite');
    t.objectStore(LOJA).put(bytes, CHAVE);
    t.oncomplete = ok;
    t.onerror = () => falha(t.error);
  })).catch((e) => console.error('Falha ao gravar o banco', e));
  return fila;
}

async function abrir(bytes = undefined) {
  if (!SQL) SQL = await initSqlJs({ locateFile: (f) => `vendor/${f}` });
  const dados = bytes === undefined ? await lerIDB() : bytes;
  db = dados ? new SQL.Database(new Uint8Array(dados)) : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
}

function salvar() {
  const bytes = db.export();
  db.run('PRAGMA foreign_keys = ON'); // export() reabre o banco e zera os PRAGMAs
  return gravarIDB(bytes);
}

const limpar = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));

function todos(sql, params = []) {
  const st = db.prepare(sql);
  try {
    st.bind(limpar(params));
    const linhas = [];
    while (st.step()) linhas.push(st.getAsObject());
    return linhas;
  } finally {
    st.free();
  }
}

function um(sql, params = []) {
  return todos(sql, params)[0] || null;
}

function executar(sql, params = []) {
  db.run(sql, limpar(params));
  return { id: db.exec('SELECT last_insert_rowid()')[0].values[0][0], alteradas: db.getRowsModified() };
}

// Executa fn atomicamente e persiste. Transações aninhadas reaproveitam a externa.
function transacao(fn) {
  if (emTransacao) return fn();
  db.run('BEGIN');
  emTransacao = true;
  let r;
  try {
    r = fn();
    db.run('COMMIT');
  } catch (e) {
    db.run('ROLLBACK');
    throw e;
  } finally {
    emTransacao = false;
  }
  salvar();
  return r;
}

function exportarBytes() {
  const bytes = db.export();
  db.run('PRAGMA foreign_keys = ON');
  return bytes;
}

module.exports = { abrir, salvar, todos, um, executar, transacao, exportarBytes, caminho: () => 'este aparelho' };
