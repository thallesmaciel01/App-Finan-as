(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/db/conexao.js
  var require_conexao = __commonJS({
    "src/db/conexao.js"(exports, module) {
      var NOME_IDB = "financas";
      var LOJA = "banco";
      var CHAVE = "financas.sqlite";
      var SQL = null;
      var db = null;
      var emTransacao = false;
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
      var fila = Promise.resolve();
      function gravarIDB(bytes) {
        fila = fila.then(() => idb()).then((base) => new Promise((ok, falha) => {
          const t = base.transaction(LOJA, "readwrite");
          t.objectStore(LOJA).put(bytes, CHAVE);
          t.oncomplete = ok;
          t.onerror = () => falha(t.error);
        })).catch((e) => console.error("Falha ao gravar o banco", e));
        return fila;
      }
      async function abrir(bytes = void 0) {
        if (!SQL) SQL = await initSqlJs({ locateFile: (f) => `vendor/${f}` });
        const dados = bytes === void 0 ? await lerIDB() : bytes;
        db = dados ? new SQL.Database(new Uint8Array(dados)) : new SQL.Database();
        db.run("PRAGMA foreign_keys = ON");
      }
      function salvar() {
        const bytes = db.export();
        db.run("PRAGMA foreign_keys = ON");
        return gravarIDB(bytes);
      }
      var limpar = (p) => p.map((v) => v === void 0 ? null : typeof v === "boolean" ? Number(v) : v);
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
        return { id: db.exec("SELECT last_insert_rowid()")[0].values[0][0], alteradas: db.getRowsModified() };
      }
      function transacao(fn) {
        if (emTransacao) return fn();
        db.run("BEGIN");
        emTransacao = true;
        let r;
        try {
          r = fn();
          db.run("COMMIT");
        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        } finally {
          emTransacao = false;
        }
        salvar();
        return r;
      }
      function exportarBytes() {
        const bytes = db.export();
        db.run("PRAGMA foreign_keys = ON");
        return bytes;
      }
      module.exports = { abrir, salvar, todos, um, executar, transacao, exportarBytes, caminho: () => "este aparelho" };
    }
  });

  // src/db/migracoes.js
  var require_migracoes = __commonJS({
    "src/db/migracoes.js"(exports, module) {
      var { todos, executar, transacao } = require_conexao();
      var CATEGORIAS_PADRAO = {
        receita: [
          ["Sal\xE1rio", "#1f9d55"],
          ["Horas extras", "#2bb673"],
          ["Comiss\xF5es", "#3fae8f"],
          ["Rendimentos", "#0f8b8d"],
          ["Trabalhos extras", "#5aa469"],
          ["Reembolsos", "#7fb069"],
          ["Outras receitas", "#8b9089"]
        ],
        despesa: [
          ["Moradia", "#6c5ce7"],
          ["Contas de consumo", "#0984e3"],
          ["Alimenta\xE7\xE3o", "#e17055"],
          ["Transporte", "#fdcb6e"],
          ["Sa\xFAde", "#e84393"],
          ["Educa\xE7\xE3o", "#00b894"],
          ["Lazer", "#a29bfe"],
          ["Assinaturas", "#74b9ff"],
          ["Compras", "#fab1a0"],
          ["Financiamentos", "#d63031"],
          ["Academia", "#55efc4"],
          ["Outras despesas", "#8b9089"]
        ]
      };
      var MIGRACOES = [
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
          executar("CREATE INDEX ix_lanc_comp ON lancamentos (competencia, tipo)");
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
          executar("CREATE INDEX ix_parc_fatura ON parcelas (fatura_id)");
          executar(`CREATE TABLE pagamentos_fatura (
      id INTEGER PRIMARY KEY,
      fatura_id INTEGER NOT NULL REFERENCES faturas(id) ON DELETE CASCADE,
      valor INTEGER NOT NULL CHECK (valor > 0),
      data TEXT NOT NULL,
      observacoes TEXT,
      exemplo INTEGER NOT NULL DEFAULT 0)`);
          executar("CREATE TABLE configuracoes (chave TEXT PRIMARY KEY, valor TEXT)");
          for (const [tipo, lista] of Object.entries(CATEGORIAS_PADRAO)) {
            for (const [nome, cor] of lista) {
              executar("INSERT INTO categorias (nome, tipo, cor) VALUES (?, ?, ?)", [nome, tipo, cor]);
            }
          }
        },
        // 2: despesas compartilhadas — percentual do valor que é do usuário (100 = não compartilhada).
        () => {
          for (const t of ["recorrencias", "lancamentos", "compras_cartao"]) {
            executar(`ALTER TABLE ${t} ADD COLUMN minha_parte INTEGER NOT NULL DEFAULT 100 CHECK (minha_parte BETWEEN 1 AND 100)`);
          }
        },
        // 3: compartilhamento saiu do cartão (só despesas fixas). Compras voltam a contar inteiras; a coluna fica sem uso.
        () => executar("UPDATE compras_cartao SET minha_parte = 100"),
        // 4: forma de pagamento das despesas (crédito ou débito). Receitas ficam sem valor; despesas antigas viram débito.
        () => {
          for (const t of ["recorrencias", "lancamentos"]) {
            executar(`ALTER TABLE ${t} ADD COLUMN forma_pagamento TEXT CHECK (forma_pagamento IN ('credito', 'debito'))`);
            executar(`UPDATE ${t} SET forma_pagamento = 'debito' WHERE tipo = 'despesa'`);
          }
        }
      ];
      function migrar2() {
        const versao = todos("PRAGMA user_version")[0].user_version;
        for (let v = versao; v < MIGRACOES.length; v++) {
          transacao(() => {
            MIGRACOES[v]();
            executar(`PRAGMA user_version = ${v + 1}`);
          });
        }
      }
      module.exports = { migrar: migrar2 };
    }
  });

  // src/db/repositorios/categorias.js
  var require_categorias = __commonJS({
    "src/db/repositorios/categorias.js"(exports, module) {
      var { todos, um, executar } = require_conexao();
      module.exports = {
        listar: () => todos("SELECT * FROM categorias ORDER BY tipo, nome"),
        obter: (id) => um("SELECT * FROM categorias WHERE id = ?", [id]),
        inserir: (c) => executar(
          "INSERT INTO categorias (nome, tipo, cor, ativa) VALUES (?, ?, ?, ?)",
          [c.nome, c.tipo, c.cor, c.ativa ?? 1]
        ).id,
        atualizar: (c) => executar(
          "UPDATE categorias SET nome = ?, tipo = ?, cor = ?, ativa = ? WHERE id = ?",
          [c.nome, c.tipo, c.cor, c.ativa, c.id]
        ),
        excluir: (id) => executar("DELETE FROM categorias WHERE id = ?", [id]),
        emUso: (id) => um(`SELECT (SELECT COUNT(*) FROM lancamentos WHERE categoria_id = ?)
                          + (SELECT COUNT(*) FROM recorrencias WHERE categoria_id = ?)
                          + (SELECT COUNT(*) FROM compras_cartao WHERE categoria_id = ?) AS n`, [id, id, id]).n > 0
      };
    }
  });

  // src/core/datas.js
  var require_datas = __commonJS({
    "src/core/datas.js"(exports, module) {
      var p2 = (n) => String(n).padStart(2, "0");
      function partes(iso) {
        const [a, m, d] = iso.split("-").map(Number);
        return { a, m, d };
      }
      var montar = (a, m, d) => `${a}-${p2(m)}-${p2(d)}`;
      var diasNoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
      function valida(iso) {
        if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
        const { a, m, d } = partes(iso);
        return m >= 1 && m <= 12 && d >= 1 && d <= diasNoMes(a, m);
      }
      var dataNoMes = (a, m, dia) => montar(a, m, Math.min(dia, diasNoMes(a, m)));
      function somarMeses(a, m, delta) {
        const t = a * 12 + (m - 1) + delta;
        return { a: Math.floor(t / 12), m: t % 12 + 1 };
      }
      function somarMesesData(iso, delta, diaAncora) {
        const { a, m, d } = partes(iso);
        const r = somarMeses(a, m, delta);
        return dataNoMes(r.a, r.m, diaAncora ?? d);
      }
      function somarDias(iso, n) {
        const { a, m, d } = partes(iso);
        const dt = new Date(Date.UTC(a, m - 1, d + n));
        return montar(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      }
      var competencia = (iso) => iso.slice(0, 7);
      function somarCompetencia(comp, delta) {
        const [a, m] = comp.split("-").map(Number);
        const r = somarMeses(a, m, delta);
        return `${r.a}-${p2(r.m)}`;
      }
      function fimDaCompetencia(comp) {
        const [a, m] = comp.split("-").map(Number);
        return montar(a, m, diasNoMes(a, m));
      }
      var inicioDaCompetencia = (comp) => `${comp}-01`;
      function hojeISO(agora = /* @__PURE__ */ new Date()) {
        return montar(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());
      }
      var formatarBR = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
      module.exports = {
        partes,
        montar,
        diasNoMes,
        valida,
        dataNoMes,
        somarMeses,
        somarMesesData,
        somarDias,
        competencia,
        somarCompetencia,
        fimDaCompetencia,
        inicioDaCompetencia,
        hojeISO,
        formatarBR
      };
    }
  });

  // src/servicos/validacao.js
  var require_validacao = __commonJS({
    "src/servicos/validacao.js"(exports, module) {
      var datas2 = require_datas();
      var ErroNegocio2 = class extends Error {
      };
      function exigir(condicao, mensagem) {
        if (!condicao) throw new ErroNegocio2(mensagem);
      }
      var texto = (v, campo) => {
        const s = String(v ?? "").trim();
        exigir(s, `Informe ${campo}.`);
        return s;
      };
      var opcional = (v) => String(v ?? "").trim() || null;
      var centavosPositivo = (v, campo) => {
        exigir(Number.isInteger(v) && v > 0, `Informe ${campo} maior que zero.`);
        return v;
      };
      var data = (v, campo) => {
        exigir(datas2.valida(v), `Informe uma data v\xE1lida para ${campo}.`);
        return v;
      };
      var dataOpcional = (v, campo) => v ? data(v, campo) : null;
      var inteiro = (v, min, max, campo) => {
        const n = Number(v);
        exigir(Number.isInteger(n) && n >= min && n <= max, `${campo} deve estar entre ${min} e ${max}.`);
        return n;
      };
      var minhaParte = (d) => d.compartilhado ? inteiro(d.minha_parte ?? 50, 1, 99, "Sua parte (%)") : 100;
      var formaPagamento = (v) => {
        const f = v || "debito";
        exigir(["credito", "debito"].includes(f), "Forma de pagamento inv\xE1lida.");
        return f;
      };
      module.exports = { ErroNegocio: ErroNegocio2, exigir, texto, opcional, centavosPositivo, data, dataOpcional, inteiro, minhaParte, formaPagamento };
    }
  });

  // src/servicos/categorias.js
  var require_categorias2 = __commonJS({
    "src/servicos/categorias.js"(exports, module) {
      var repo = require_categorias();
      var { transacao } = require_conexao();
      var v = require_validacao();
      function salvar(c) {
        const dados = {
          id: c.id,
          nome: v.texto(c.nome, "o nome da categoria"),
          tipo: c.tipo,
          cor: /^#[0-9a-f]{6}$/i.test(c.cor || "") ? c.cor : "#8b9089",
          ativa: c.ativa === false || c.ativa === 0 ? 0 : 1
        };
        v.exigir(["receita", "despesa"].includes(dados.tipo), "Escolha se a categoria \xE9 de receita ou de despesa.");
        const duplicada = repo.listar().find((x) => x.nome.toLowerCase() === dados.nome.toLowerCase() && x.tipo === dados.tipo && x.id !== dados.id);
        v.exigir(!duplicada, "J\xE1 existe uma categoria com esse nome.");
        return transacao(() => {
          if (dados.id) {
            v.exigir(repo.obter(dados.id), "Categoria n\xE3o encontrada.");
            repo.atualizar(dados);
            return dados.id;
          }
          return repo.inserir(dados);
        });
      }
      function excluir(id) {
        v.exigir(!repo.emUso(id), "Esta categoria j\xE1 foi usada em lan\xE7amentos. Desative-a em vez de excluir, para preservar o hist\xF3rico.");
        transacao(() => repo.excluir(id));
      }
      module.exports = { listar: repo.listar, salvar, excluir };
    }
  });

  // src/db/repositorios/configuracoes.js
  var require_configuracoes = __commonJS({
    "src/db/repositorios/configuracoes.js"(exports, module) {
      var { todos, executar } = require_conexao();
      var PADRAO = {
        tema: "sistema",
        saldo_inicial: "0",
        data_saldo_inicial: "",
        horizonte_meses: "12",
        dias_alerta: "5"
      };
      module.exports = {
        PADRAO,
        obterTodas: () => {
          const cfg = { ...PADRAO };
          for (const { chave, valor } of todos("SELECT chave, valor FROM configuracoes")) cfg[chave] = valor;
          return cfg;
        },
        definir: (chave, valor) => executar(
          "INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor",
          [chave, String(valor)]
        )
      };
    }
  });

  // src/servicos/configuracoes.js
  var require_configuracoes2 = __commonJS({
    "src/servicos/configuracoes.js"(exports, module) {
      var repo = require_configuracoes();
      var { transacao } = require_conexao();
      var v = require_validacao();
      function obter() {
        const c = repo.obterTodas();
        return {
          tema: c.tema,
          saldo_inicial: Number(c.saldo_inicial) || 0,
          data_saldo_inicial: c.data_saldo_inicial || "",
          horizonte_meses: Number(c.horizonte_meses) || 12,
          dias_alerta: Number(c.dias_alerta) || 0
        };
      }
      function salvar(parcial) {
        const novo = {};
        if ("tema" in parcial) {
          v.exigir(["claro", "escuro", "sistema"].includes(parcial.tema), "Tema inv\xE1lido.");
          novo.tema = parcial.tema;
        }
        if ("saldo_inicial" in parcial) {
          v.exigir(Number.isInteger(parcial.saldo_inicial), "Saldo inicial inv\xE1lido.");
          novo.saldo_inicial = parcial.saldo_inicial;
        }
        if ("data_saldo_inicial" in parcial) novo.data_saldo_inicial = v.dataOpcional(parcial.data_saldo_inicial, "o saldo inicial") || "";
        if ("horizonte_meses" in parcial) novo.horizonte_meses = v.inteiro(parcial.horizonte_meses, 1, 60, "O horizonte de gera\xE7\xE3o");
        if ("dias_alerta" in parcial) novo.dias_alerta = v.inteiro(parcial.dias_alerta, 0, 60, "Os dias de alerta");
        transacao(() => Object.entries(novo).forEach(([k, val]) => repo.definir(k, val)));
        return obter();
      }
      module.exports = { obter, salvar };
    }
  });

  // src/db/repositorios/recorrencias.js
  var require_recorrencias = __commonJS({
    "src/db/repositorios/recorrencias.js"(exports, module) {
      var { todos, um, executar } = require_conexao();
      var CAMPOS = [
        "tipo",
        "descricao",
        "categoria_id",
        "valor",
        "periodicidade",
        "intervalo_dias",
        "data_inicio",
        "data_fim",
        "gerado_ate",
        "origem",
        "observacoes",
        "exemplo",
        "minha_parte",
        "forma_pagamento"
      ];
      module.exports = {
        listar: (tipo) => todos(`SELECT r.*, c.nome AS categoria, c.cor AS categoria_cor FROM recorrencias r
                           JOIN categorias c ON c.id = r.categoria_id WHERE r.tipo = ? ORDER BY r.descricao`, [tipo]),
        todas: () => todos("SELECT * FROM recorrencias"),
        obter: (id) => um("SELECT * FROM recorrencias WHERE id = ?", [id]),
        inserir: (r) => executar(
          `INSERT INTO recorrencias (${CAMPOS.join(", ")}) VALUES (${CAMPOS.map(() => "?").join(", ")})`,
          CAMPOS.map((c) => r[c] ?? ({ exemplo: 0, minha_parte: 100 }[c] ?? null))
        ).id,
        atualizar: (id, campos) => {
          const chaves = Object.keys(campos);
          executar(
            `UPDATE recorrencias SET ${chaves.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
            [...chaves.map((c) => campos[c]), id]
          );
        },
        excluir: (id) => executar("DELETE FROM recorrencias WHERE id = ?", [id])
      };
    }
  });

  // src/db/repositorios/lancamentos.js
  var require_lancamentos = __commonJS({
    "src/db/repositorios/lancamentos.js"(exports, module) {
      var { todos, um, executar } = require_conexao();
      var CAMPOS = [
        "recorrencia_id",
        "tipo",
        "descricao",
        "categoria_id",
        "valor",
        "data_prevista",
        "data_efetiva",
        "status",
        "competencia",
        "origem",
        "observacoes",
        "alterado_manualmente",
        "exemplo",
        "minha_parte",
        "forma_pagamento"
      ];
      var SELECT = `SELECT l.*, c.nome AS categoria, c.cor AS categoria_cor, r.periodicidade,
                       r.intervalo_dias, r.data_fim AS regra_data_fim
                FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
                LEFT JOIN recorrencias r ON r.id = l.recorrencia_id`;
      module.exports = {
        doMes: (tipo, comp) => todos(`${SELECT} WHERE l.tipo = ? AND l.competencia = ? ORDER BY l.data_prevista, l.id`, [tipo, comp]),
        todos: () => todos(`${SELECT} ORDER BY l.data_prevista, l.id`),
        obter: (id) => um("SELECT * FROM lancamentos WHERE id = ?", [id]),
        inserir: (l) => executar(
          `INSERT INTO lancamentos (${CAMPOS.join(", ")}) VALUES (${CAMPOS.map(() => "?").join(", ")})`,
          CAMPOS.map((c) => l[c] ?? ({ status: "pendente", alterado_manualmente: 0, exemplo: 0, minha_parte: 100 }[c] ?? null))
        ).id,
        atualizar: (id, campos) => {
          const chaves = Object.keys(campos);
          executar(
            `UPDATE lancamentos SET ${chaves.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
            [...chaves.map((c) => campos[c]), id]
          );
        },
        excluir: (id) => executar("DELETE FROM lancamentos WHERE id = ?", [id]),
        // Remove ocorrências pendentes da regra a partir de uma data (as já pagas/recebidas ficam).
        excluirPendentesDesde: (recorrenciaId, data) => executar(
          "DELETE FROM lancamentos WHERE recorrencia_id = ? AND data_prevista >= ? AND status = 'pendente'",
          [recorrenciaId, data]
        ),
        contarDaRegra: (recorrenciaId) => um("SELECT COUNT(*) AS n FROM lancamentos WHERE recorrencia_id = ?", [recorrenciaId]).n
      };
    }
  });

  // src/core/recorrencia.js
  var require_recorrencia = __commonJS({
    "src/core/recorrencia.js"(exports, module) {
      var { partes, somarMesesData, somarDias } = require_datas();
      var PERIODICIDADES = {
        unica: "\xDAnica",
        semanal: "Semanal",
        mensal: "Mensal",
        anual: "Anual",
        personalizada: "Personalizada"
      };
      function ocorrencia(regra, k) {
        const inicio = regra.data_inicio;
        switch (regra.periodicidade) {
          case "unica":
            return k === 0 ? inicio : null;
          case "semanal":
            return somarDias(inicio, 7 * k);
          case "mensal":
            return somarMesesData(inicio, k, partes(inicio).d);
          case "anual":
            return somarMesesData(inicio, 12 * k, partes(inicio).d);
          case "personalizada":
            return somarDias(inicio, Math.max(1, regra.intervalo_dias || 1) * k);
          default:
            throw new Error(`Periodicidade inv\xE1lida: ${regra.periodicidade}`);
        }
      }
      function datasAGerar(regra, limite, geradoAte = null) {
        const fim = regra.data_fim && regra.data_fim < limite ? regra.data_fim : limite;
        const datas2 = [];
        for (let k = 0; k < 5e3; k++) {
          const d = ocorrencia(regra, k);
          if (d === null || d > fim) break;
          if (!geradoAte || d > geradoAte) datas2.push(d);
        }
        return datas2;
      }
      module.exports = { PERIODICIDADES, ocorrencia, datasAGerar };
    }
  });

  // src/core/dinheiro.js
  var require_dinheiro = __commonJS({
    "src/core/dinheiro.js"(exports, module) {
      function formatarReal(centavos) {
        const neg = centavos < 0;
        const [int, dec] = (Math.abs(centavos) / 100).toFixed(2).split(".");
        return `${neg ? "-" : ""}R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec}`;
      }
      function paraCentavos(entrada) {
        if (typeof entrada === "number") return Number.isFinite(entrada) ? Math.round(entrada * 100) : null;
        let s = String(entrada ?? "").replace(/R\$|\s/g, "").trim();
        if (!s) return null;
        if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
        if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
        return Math.round(parseFloat(s) * 100);
      }
      var somar = (lista, f = (x) => x) => lista.reduce((s, x) => s + f(x), 0);
      var parteMinha = (valor, minhaParte = 100) => Math.round(valor * minhaParte / 100);
      module.exports = { formatarReal, paraCentavos, somar, parteMinha };
    }
  });

  // src/servicos/lancamentos.js
  var require_lancamentos2 = __commonJS({
    "src/servicos/lancamentos.js"(exports, module) {
      var regras = require_recorrencias();
      var lancs = require_lancamentos();
      var categorias2 = require_categorias();
      var config2 = require_configuracoes2();
      var { transacao } = require_conexao();
      var { datasAGerar } = require_recorrencia();
      var datas2 = require_datas();
      var { somar, parteMinha } = require_dinheiro();
      var v = require_validacao();
      var QUITADO = { receita: "recebido", despesa: "pago" };
      function limiteGeracao(hoje) {
        return datas2.fimDaCompetencia(datas2.somarCompetencia(datas2.competencia(hoje), config2.obter().horizonte_meses));
      }
      function gerarRegra(regra, hoje, statusAteHoje = null) {
        const limite = limiteGeracao(hoje);
        for (const d of datasAGerar(regra, limite, regra.gerado_ate)) {
          const quitado = statusAteHoje && d <= hoje;
          lancs.inserir({
            recorrencia_id: regra.id,
            tipo: regra.tipo,
            descricao: regra.descricao,
            categoria_id: regra.categoria_id,
            valor: regra.valor,
            data_prevista: d,
            competencia: datas2.competencia(d),
            origem: regra.origem,
            observacoes: regra.observacoes,
            exemplo: regra.exemplo,
            minha_parte: regra.minha_parte,
            forma_pagamento: regra.forma_pagamento,
            status: quitado ? QUITADO[regra.tipo] : "pendente",
            data_efetiva: quitado ? d : null
          });
        }
        const fim = regra.data_fim && regra.data_fim < limite ? regra.data_fim : limite;
        if (!regra.gerado_ate || fim > regra.gerado_ate) regras.atualizar(regra.id, { gerado_ate: fim });
      }
      function gerarOcorrencias(hoje = datas2.hojeISO()) {
        transacao(() => regras.todas().forEach((r) => gerarRegra(r, hoje)));
      }
      function validarDados(tipo, d) {
        v.exigir(["receita", "despesa"].includes(tipo), "Tipo inv\xE1lido.");
        const cat = categorias2.obter(Number(d.categoria_id));
        v.exigir(cat && cat.tipo === tipo, "Escolha uma categoria v\xE1lida.");
        const periodicidade = d.periodicidade || "unica";
        v.exigir(["unica", "semanal", "mensal", "anual", "personalizada"].includes(periodicidade), "Periodicidade inv\xE1lida.");
        const r = {
          tipo,
          descricao: v.texto(d.descricao, "a descri\xE7\xE3o"),
          categoria_id: cat.id,
          valor: v.centavosPositivo(d.valor, "um valor"),
          periodicidade,
          intervalo_dias: periodicidade === "personalizada" ? v.inteiro(d.intervalo_dias, 1, 3650, "O intervalo em dias") : null,
          data_inicio: v.data(d.data_inicio, tipo === "receita" ? "o recebimento" : "o vencimento"),
          data_fim: periodicidade === "unica" ? null : v.dataOpcional(d.data_fim, "o t\xE9rmino"),
          origem: v.opcional(d.origem),
          observacoes: v.opcional(d.observacoes),
          exemplo: d.exemplo ? 1 : 0,
          minha_parte: tipo === "despesa" ? v.minhaParte(d) : 100,
          forma_pagamento: tipo === "despesa" ? v.formaPagamento(d.forma_pagamento) : null
        };
        v.exigir(!r.data_fim || r.data_fim >= r.data_inicio, "A data de t\xE9rmino deve ser igual ou posterior \xE0 data inicial.");
        return r;
      }
      function criar(tipo, d, hoje = datas2.hojeISO()) {
        const r = validarDados(tipo, d);
        return transacao(() => {
          const id = regras.inserir(r);
          gerarRegra(regras.obter(id), hoje, d.status && d.status !== "pendente");
          return id;
        });
      }
      function anotar(l, hoje) {
        const status = l.status !== "pendente" ? l.status : l.data_prevista < hoje ? "atrasado" : "pendente";
        return { ...l, status_exibicao: status };
      }
      function listarMes(tipo, mes, hoje = datas2.hojeISO()) {
        const itens = lancs.doMes(tipo, mes).map((l) => ({ ...anotar(l, hoje), valor_meu: parteMinha(l.valor, l.minha_parte) }));
        const alerta = datas2.somarDias(hoje, config2.obter().dias_alerta);
        itens.forEach((l) => {
          l.vence_logo = l.status_exibicao === "pendente" && l.data_prevista <= alerta;
        });
        return {
          itens,
          resumo: {
            total: somar(itens, (l) => l.valor_meu),
            quitado: somar(itens.filter((l) => l.status !== "pendente"), (l) => l.valor_meu),
            pendente: somar(itens.filter((l) => l.status_exibicao === "pendente"), (l) => l.valor_meu),
            atrasado: somar(itens.filter((l) => l.status_exibicao === "atrasado"), (l) => l.valor_meu),
            compartilhado: somar(itens, (l) => l.valor - l.valor_meu)
          }
        };
      }
      function listarRegras(tipo, hoje = datas2.hojeISO()) {
        return regras.listar(tipo).map((r) => ({ ...r, ativa: !r.data_fim || r.data_fim >= hoje }));
      }
      function editar(id, d, escopo = "esta", hoje = datas2.hojeISO()) {
        const atual = lancs.obter(id);
        v.exigir(atual, "Lan\xE7amento n\xE3o encontrado.");
        const regraAtual = atual.recorrencia_id ? regras.obter(atual.recorrencia_id) : null;
        const r = validarDados(atual.tipo, {
          ...d,
          data_inicio: d.data_prevista,
          periodicidade: d.periodicidade ?? regraAtual?.periodicidade,
          intervalo_dias: d.intervalo_dias ?? regraAtual?.intervalo_dias
        });
        const quitado = d.status && d.status !== "pendente";
        const campos = {
          descricao: r.descricao,
          categoria_id: r.categoria_id,
          valor: r.valor,
          data_prevista: r.data_inicio,
          competencia: datas2.competencia(r.data_inicio),
          origem: r.origem,
          observacoes: r.observacoes,
          minha_parte: r.minha_parte,
          forma_pagamento: r.forma_pagamento,
          status: quitado ? QUITADO[atual.tipo] : "pendente",
          data_efetiva: quitado ? d.data_efetiva || atual.data_efetiva || hoje : null,
          alterado_manualmente: 1
        };
        transacao(() => {
          if (escopo !== "futuras" || !regraAtual) {
            lancs.atualizar(id, campos);
            return;
          }
          encerrarRegraEm(regraAtual, atual.data_prevista, id);
          const novaId = regras.inserir({ ...r, exemplo: regraAtual.exemplo, gerado_ate: r.data_inicio });
          lancs.atualizar(id, { ...campos, recorrencia_id: novaId, alterado_manualmente: 0 });
          gerarRegra(regras.obter(novaId), hoje);
          excluirRegraSeVazia(regraAtual.id);
        });
      }
      function encerrarRegraEm(regra, data, manterId = null) {
        regras.atualizar(regra.id, { data_fim: datas2.somarDias(data, -1) });
        for (const l of lancs.todos()) {
          if (l.recorrencia_id === regra.id && l.data_prevista >= data && l.status === "pendente" && l.id !== manterId) {
            lancs.excluir(l.id);
          }
        }
      }
      function excluirRegraSeVazia(regraId) {
        if (lancs.contarDaRegra(regraId) === 0) regras.excluir(regraId);
      }
      function excluir(id, escopo = "esta") {
        const l = lancs.obter(id);
        v.exigir(l, "Lan\xE7amento n\xE3o encontrado.");
        transacao(() => {
          lancs.excluir(id);
          const regra = l.recorrencia_id ? regras.obter(l.recorrencia_id) : null;
          if (!regra) return;
          if (escopo === "futuras") encerrarRegraEm(regra, l.data_prevista);
          if (escopo === "futuras" || regra.periodicidade === "unica") excluirRegraSeVazia(regra.id);
        });
      }
      function definirStatus(id, quitar, dataEfetiva, hoje = datas2.hojeISO()) {
        const l = lancs.obter(id);
        v.exigir(l, "Lan\xE7amento n\xE3o encontrado.");
        if (quitar) v.data(dataEfetiva || hoje, l.tipo === "receita" ? "o recebimento" : "o pagamento");
        transacao(() => lancs.atualizar(id, quitar ? { status: QUITADO[l.tipo], data_efetiva: dataEfetiva || hoje } : { status: "pendente", data_efetiva: null }));
      }
      function encerrarRegra(regraId, dataFim) {
        const regra = regras.obter(regraId);
        v.exigir(regra, "Recorr\xEAncia n\xE3o encontrada.");
        v.data(dataFim, "o t\xE9rmino");
        v.exigir(dataFim >= regra.data_inicio, "O t\xE9rmino deve ser igual ou posterior ao in\xEDcio da recorr\xEAncia.");
        transacao(() => {
          encerrarRegraEm(regra, datas2.somarDias(dataFim, 1));
          excluirRegraSeVazia(regra.id);
        });
      }
      module.exports = { gerarOcorrencias, criar, listarMes, listarRegras, editar, excluir, definirStatus, encerrarRegra };
    }
  });

  // src/core/indicadores.js
  var require_indicadores = __commonJS({
    "src/core/indicadores.js"(exports, module) {
      var { somar } = require_dinheiro();
      var { fimDaCompetencia, inicioDaCompetencia, somarCompetencia, somarDias } = require_datas();
      var quitado = (l) => l.status !== "pendente";
      var sinal = (l) => l.tipo === "receita" ? 1 : -1;
      function saldoCaixa(d, ate) {
        const inicio = d.dataSaldoInicial || "0000-00-00";
        const dentro = (data) => data && data >= inicio && data <= ate;
        return d.saldoInicial + somar(d.lancamentos.filter((l) => quitado(l) && dentro(l.data_efetiva)), (l) => sinal(l) * l.valor);
      }
      function saldoProjetado(d, ate) {
        if (ate < d.hoje) return saldoCaixa(d, ate);
        return saldoCaixa(d, ate) + somar(d.lancamentos.filter((l) => !quitado(l) && l.data_prevista <= ate), (l) => sinal(l) * l.valor);
      }
      function totaisDoMes(d, mes) {
        const lm = d.lancamentos.filter((l) => l.competencia === mes);
        const rec = lm.filter((l) => l.tipo === "receita");
        const desp = lm.filter((l) => l.tipo === "despesa");
        return {
          receitas: somar(rec, (l) => l.valor),
          receitasRecebidas: somar(rec.filter(quitado), (l) => l.valor),
          receitasPrevistas: somar(rec.filter((l) => !quitado(l)), (l) => l.valor),
          fixas: somar(desp, (l) => l.valor),
          fixasPagas: somar(desp.filter(quitado), (l) => l.valor),
          fixasPendentes: somar(desp.filter((l) => !quitado(l)), (l) => l.valor),
          fixasAtrasadas: somar(desp.filter((l) => !quitado(l) && l.data_prevista < d.hoje), (l) => l.valor)
        };
      }
      function painel2(d, mes) {
        const fim = fimDaCompetencia(mes);
        const ini = inicioDaCompetencia(mes);
        const t = totaisDoMes(d, mes);
        const indicadores = {
          ...t,
          despesasMes: t.fixas,
          despesasPagas: somar(d.lancamentos.filter((l) => l.tipo === "despesa" && quitado(l) && l.data_efetiva >= ini && l.data_efetiva <= fim), (l) => l.valor),
          // Saldos do dashboard consideram só o mês: não acumulam saldo inicial nem meses anteriores.
          saldoDisponivel: t.receitasRecebidas - t.fixasPagas,
          saldoProjetado: t.receitas - t.fixas,
          comprometimento: t.receitas > 0 ? t.fixas / t.receitas : null,
          despesasFuturas: somar(d.lancamentos.filter((l) => l.tipo === "despesa" && !quitado(l) && l.data_prevista > fim), (l) => l.valor)
        };
        const janela = Array.from({ length: 12 }, (_, i) => somarCompetencia(mes, i - 6));
        const receitasDespesas = janela.map((m) => {
          const x = totaisDoMes(d, m);
          return { mes: m, receitas: x.receitas, despesas: x.fixas };
        });
        const porCat = /* @__PURE__ */ new Map();
        d.lancamentos.filter((l) => l.tipo === "despesa" && l.competencia === mes).forEach((l) => {
          const c = porCat.get(l.categoria) || { categoria: l.categoria, cor: l.categoria_cor, valor: 0 };
          c.valor += l.valor;
          porCat.set(l.categoria, c);
        });
        const categorias2 = [...porCat.values()].sort((a, b) => b.valor - a.valor);
        const evolucaoSaldo = Array.from({ length: 12 }, (_, i) => {
          const m = somarCompetencia(mes, i - 11);
          const x = totaisDoMes(d, m);
          return { mes: m, saldo: x.receitas - x.fixas, projetado: fimDaCompetencia(m) >= d.hoje };
        });
        const projecao = Array.from({ length: 6 }, (_, i) => {
          const m = somarCompetencia(mes, i + 1);
          const x = totaisDoMes(d, m);
          return { mes: m, receitas: x.receitas, despesas: x.fixas, saldo: x.receitas - x.fixas };
        });
        return {
          mes,
          indicadores,
          alertas: alertas(d),
          graficos: { receitasDespesas, categorias: categorias2, evolucaoSaldo, projecao, credito: creditoAPagar(d, mes) }
        };
      }
      function creditoAPagar(d, mes) {
        const pend = d.lancamentos.filter((l) => l.tipo === "despesa" && l.forma_pagamento === "credito" && !quitado(l));
        const meses = [mes];
        const ultimo = pend.reduce((u, l) => l.competencia > u ? l.competencia : u, somarCompetencia(mes, 5));
        while (meses[meses.length - 1] < ultimo) meses.push(somarCompetencia(meses[meses.length - 1], 1));
        return {
          total: somar(pend, (l) => l.valor),
          anteriores: somar(pend.filter((l) => l.competencia < mes), (l) => l.valor),
          atrasado: somar(pend.filter((l) => l.data_prevista < d.hoje), (l) => l.valor),
          meses: meses.map((m) => ({ mes: m, valor: somar(pend.filter((l) => l.competencia === m), (l) => l.valor) }))
        };
      }
      function alertas(d) {
        const limite = somarDias(d.hoje, d.diasAlerta);
        return d.lancamentos.filter((l) => !quitado(l) && l.data_prevista <= limite).map((l) => ({ tipo: l.tipo, descricao: l.descricao, valor: l.valor, data: l.data_prevista, atrasado: l.data_prevista < d.hoje })).sort((a, b) => a.data.localeCompare(b.data));
      }
      module.exports = { saldoCaixa, saldoProjetado, totaisDoMes, painel: painel2, alertas, creditoAPagar };
    }
  });

  // src/core/relatorios.js
  var require_relatorios = __commonJS({
    "src/core/relatorios.js"(exports, module) {
      var { saldoCaixa, totaisDoMes } = require_indicadores();
      var { somarDias, somarCompetencia } = require_datas();
      function extrato(d, inicio, fim) {
        const movs = [];
        for (const l of d.lancamentos) {
          if (l.status !== "pendente" && l.data_efetiva >= inicio && l.data_efetiva <= fim) {
            movs.push({
              data: l.data_efetiva,
              descricao: l.descricao,
              categoria: l.categoria,
              tipo: l.tipo === "receita" ? "Receita" : "Despesa",
              valor: l.tipo === "receita" ? l.valor : -l.valor
            });
          }
        }
        movs.sort((a, b) => a.data.localeCompare(b.data));
        const saldoAnterior = saldoCaixa(d, somarDias(inicio, -1));
        let saldo = saldoAnterior;
        for (const m of movs) m.saldo = saldo += m.valor;
        return { saldoAnterior, saldoFinal: saldo, movimentos: movs };
      }
      var competencias = (de, ate) => {
        const lista = [];
        for (let m = de; m <= ate; m = somarCompetencia(m, 1)) lista.push(m);
        return lista;
      };
      function porCategoria(d, de, ate) {
        const mapa = /* @__PURE__ */ new Map();
        for (const l of d.lancamentos) {
          if (l.tipo !== "despesa" || l.competencia < de || l.competencia > ate) continue;
          const x = mapa.get(l.categoria) || { categoria: l.categoria, cor: l.categoria_cor, total: 0 };
          x.total += l.valor;
          mapa.set(l.categoria, x);
        }
        return [...mapa.values()].sort((a, b) => b.total - a.total);
      }
      function resumoMensal(d, de, ate) {
        return competencias(de, ate).map((m) => {
          const t = totaisDoMes(d, m);
          return { mes: m, receitas: t.receitas, fixas: t.fixas, resultado: t.receitas - t.fixas };
        });
      }
      module.exports = { extrato, porCategoria, resumoMensal };
    }
  });

  // src/servicos/painel.js
  var require_painel = __commonJS({
    "src/servicos/painel.js"(exports, module) {
      var lancs = require_lancamentos();
      var config2 = require_configuracoes2();
      var indicadores = require_indicadores();
      var relatorios = require_relatorios();
      var datas2 = require_datas();
      var { parteMinha } = require_dinheiro();
      var v = require_validacao();
      function dadosBrutos(hoje = datas2.hojeISO()) {
        const cfg = config2.obter();
        return {
          hoje,
          saldoInicial: cfg.saldo_inicial,
          dataSaldoInicial: cfg.data_saldo_inicial,
          diasAlerta: cfg.dias_alerta,
          // Despesas fixas compartilhadas contam só a parte do usuário (é o que sai da conta dele).
          lancamentos: lancs.todos().map((l) => ({ ...l, valor_total: l.valor, valor: parteMinha(l.valor, l.minha_parte) }))
        };
      }
      var competenciaValida = (c) => /^\d{4}-(0[1-9]|1[0-2])$/.test(c || "");
      function dashboard(mes, hoje = datas2.hojeISO()) {
        v.exigir(competenciaValida(mes), "M\xEAs inv\xE1lido.");
        return indicadores.painel(dadosBrutos(hoje), mes);
      }
      function relatorio(tipo, de, ate, hoje = datas2.hojeISO()) {
        const d = dadosBrutos(hoje);
        if (tipo === "extrato") {
          v.data(de, "o in\xEDcio");
          v.data(ate, "o fim");
          v.exigir(de <= ate, "O in\xEDcio deve ser anterior ao fim.");
          return relatorios.extrato(d, de, ate);
        }
        v.exigir(competenciaValida(de) && competenciaValida(ate) && de <= ate, "Per\xEDodo inv\xE1lido.");
        if (tipo === "categorias") return relatorios.porCategoria(d, de, ate);
        if (tipo === "mensal") return relatorios.resumoMensal(d, de, ate);
        throw new v.ErroNegocio("Relat\xF3rio desconhecido.");
      }
      module.exports = { dashboard, relatorio };
    }
  });

  // src/servicos/sistema.js
  var require_sistema = __commonJS({
    "src/servicos/sistema.js"(exports, module) {
      var conexao2 = require_conexao();
      var { migrar: migrar2 } = require_migracoes();
      var categorias2 = require_categorias();
      var lancamentos2 = require_lancamentos2();
      var datas2 = require_datas();
      var v = require_validacao();
      function info() {
        return { caminho_banco: conexao2.caminho() };
      }
      var exportarBytes = () => conexao2.exportarBytes();
      async function restaurarBytes(bytes) {
        const cabecalho = String.fromCharCode(...bytes.subarray(0, 15));
        v.exigir(cabecalho === "SQLite format 3", "O arquivo escolhido n\xE3o \xE9 um backup v\xE1lido.");
        const anterior = conexao2.exportarBytes();
        try {
          await conexao2.abrir(bytes);
          migrar2();
        } catch (e) {
          await conexao2.abrir(anterior);
          throw new v.ErroNegocio("N\xE3o foi poss\xEDvel abrir este backup.");
        }
        await conexao2.salvar();
      }
      function temExemplos() {
        return conexao2.um("SELECT COUNT(*) AS n FROM lancamentos WHERE exemplo = 1").n > 0;
      }
      function carregarExemplos(hoje = datas2.hojeISO()) {
        v.exigir(!temExemplos(), "Os dados de exemplo j\xE1 est\xE3o carregados.");
        const cat = (nome, tipo) => categorias2.listar().find((c) => c.nome === nome && c.tipo === tipo).id;
        const mesAtual = datas2.competencia(hoje);
        const dia = (deltaMes, d) => {
          const [a, m] = datas2.somarCompetencia(mesAtual, deltaMes).split("-").map(Number);
          return datas2.dataNoMes(a, m, d);
        };
        conexao2.transacao(() => {
          const rec = (descricao, categoria, valor, periodicidade, inicio, extra = {}) => lancamentos2.criar("receita", {
            descricao,
            categoria_id: cat(categoria, "receita"),
            valor,
            periodicidade,
            data_inicio: inicio,
            status: "recebido",
            exemplo: 1,
            ...extra
          }, hoje);
          const desp = (descricao, categoria, valor, inicio, extra = {}) => lancamentos2.criar("despesa", {
            descricao,
            categoria_id: cat(categoria, "despesa"),
            valor,
            periodicidade: "mensal",
            data_inicio: inicio,
            status: "pago",
            exemplo: 1,
            ...extra
          }, hoje);
          const dividida = { compartilhado: true, minha_parte: 50 };
          rec("Sal\xE1rio", "Sal\xE1rio", 52e4, "mensal", dia(-5, 5), { origem: "Empresa" });
          rec("Reembolso de viagem", "Reembolsos", 38e3, "unica", dia(-1, 20));
          desp("Aluguel", "Moradia", 3e5, dia(-5, 10), dividida);
          desp("Condom\xEDnio", "Moradia", 84e3, dia(-5, 10), dividida);
          desp("Energia el\xE9trica", "Contas de consumo", 18500, dia(-5, 15));
          desp("Internet", "Contas de consumo", 11990, dia(-5, 20));
          desp("Academia", "Academia", 9990, dia(-5, 7));
          desp("Streaming", "Assinaturas", 5590, dia(-5, 8), { forma_pagamento: "credito" });
        });
      }
      function removerExemplos() {
        conexao2.transacao(() => {
          for (const t of ["pagamentos_fatura", "compras_cartao", "lancamentos", "recorrencias", "cartoes"]) {
            conexao2.executar(`DELETE FROM ${t} WHERE exemplo = 1`);
          }
        });
      }
      module.exports = { info, exportarBytes, restaurarBytes, temExemplos, carregarExemplos, removerExemplos };
    }
  });

  // src/navegador.js
  var conexao = require_conexao();
  var { migrar } = require_migracoes();
  var categorias = require_categorias2();
  var config = require_configuracoes2();
  var lancamentos = require_lancamentos2();
  var painel = require_painel();
  var sistema = require_sistema();
  var { ErroNegocio } = require_validacao();
  var datas = require_datas();
  async function entregar(nome, dados, tipo) {
    const arquivo = new File([dados], nome, { type: tipo });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo] });
        return "Arquivos";
      } catch (e) {
        if (e.name === "AbortError") return null;
      }
    }
    const url = URL.createObjectURL(arquivo);
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5e3);
    return "Downloads";
  }
  function escolherArquivo() {
    return new Promise((ok) => {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: ".sqlite,.db,application/octet-stream,application/x-sqlite3" });
      input.style.display = "none";
      input.addEventListener("change", () => {
        ok(input.files[0] || null);
        input.remove();
      });
      input.addEventListener("cancel", () => {
        ok(null);
        input.remove();
      });
      document.body.appendChild(input);
      input.click();
    });
  }
  var api = {
    categorias: { listar: categorias.listar, salvar: categorias.salvar, excluir: categorias.excluir },
    config: {
      obter: config.obter,
      salvar: (parcial) => {
        const r = config.salvar(parcial);
        if ("horizonte_meses" in parcial) lancamentos.gerarOcorrencias();
        return r;
      }
    },
    lancamentos: {
      listarMes: (tipo, mes) => lancamentos.listarMes(tipo, mes),
      listarRegras: (tipo) => lancamentos.listarRegras(tipo),
      criar: (tipo, dados) => lancamentos.criar(tipo, dados),
      editar: (id, dados, escopo) => lancamentos.editar(id, dados, escopo),
      excluir: (id, escopo) => lancamentos.excluir(id, escopo),
      definirStatus: (id, quitar, data) => lancamentos.definirStatus(id, quitar, data),
      encerrarRegra: (id, dataFim) => lancamentos.encerrarRegra(id, dataFim)
    },
    painel: {
      dashboard: (mes) => painel.dashboard(mes),
      relatorio: (tipo, de, ate) => painel.relatorio(tipo, de, ate)
    },
    sistema: {
      info: sistema.info,
      temExemplos: sistema.temExemplos,
      carregarExemplos: () => sistema.carregarExemplos(),
      removerExemplos: sistema.removerExemplos,
      exportarBackup: () => entregar(`financas-backup-${datas.hojeISO()}.sqlite`, sistema.exportarBytes(), "application/octet-stream"),
      restaurarBackup: async () => {
        const arquivo = await escolherArquivo();
        if (!arquivo) return false;
        await sistema.restaurarBytes(new Uint8Array(await arquivo.arrayBuffer()));
        lancamentos.gerarOcorrencias();
        return true;
      },
      salvarCSV: (nome, conteudo) => entregar(nome, "\uFEFF" + conteudo, "text/csv")
    }
  };
  var pronto = (async () => {
    await conexao.abrir();
    migrar();
    lancamentos.gerarOcorrencias();
    await conexao.salvar();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {
    });
  })();
  window.api = {
    chamar: async (modulo, acao, ...args) => {
      try {
        await pronto;
      } catch (e) {
        console.error(e);
        return { ok: false, erro: `N\xE3o foi poss\xEDvel abrir o banco de dados: ${e.message}` };
      }
      const fn = Object.hasOwn(api, modulo) && Object.hasOwn(api[modulo], acao) ? api[modulo][acao] : null;
      if (!fn) return { ok: false, erro: "Opera\xE7\xE3o desconhecida." };
      try {
        return { ok: true, dados: await fn(...args) };
      } catch (e) {
        if (!(e instanceof ErroNegocio)) console.error(e);
        return { ok: false, erro: e instanceof ErroNegocio ? e.message : `Erro inesperado: ${e.message}` };
      }
    }
  };
})();
