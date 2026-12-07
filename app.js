"use strict";

/* ============ Dados ============ */
const CHAVE = "financas.dados.v1";
const CORES = ["#ef4444","#f97316","#f59e0b","#84cc16","#10b981","#06b6d4","#3b82f6","#6366f1","#a855f7","#ec4899","#64748b","#14b8a6"];

const PADRAO = () => ({
  versao: 1,
  categorias: [
    ["Moradia","despesa"],["Mercado","despesa"],["Alimentação","despesa"],["Transporte","despesa"],
    ["Saúde","despesa"],["Educação","despesa"],["Lazer","despesa"],["Assinaturas","despesa"],
    ["Compras","despesa"],["Outros gastos","despesa"],
    ["Salário","receita"],["Extra","receita"],["Investimentos","receita"],["Outras receitas","receita"]
  ].map(([nome, tipo], i) => ({ id: "c" + (i + 1), nome, tipo, cor: CORES[i % CORES.length] })),
  lancamentos: [],
  orcamentos: {}
});

let dados = carregar();
function carregar() {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE));
    if (d && Array.isArray(d.categorias) && Array.isArray(d.lancamentos)) {
      d.orcamentos = d.orcamentos || {};
      return d;
    }
  } catch (e) { /* ignora */ }
  return PADRAO();
}
function salvar() {
  localStorage.setItem(CHAVE, JSON.stringify(dados));
}
// Pede ao navegador para não apagar os dados por falta de espaço.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const categoria = (id) => dados.categorias.find((c) => c.id === id) || { nome: "Sem categoria", cor: "#94a3b8", tipo: "despesa" };

/* ============ Formatação ============ */
const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const moeda = (centavos) => fmt.format(centavos / 100);
const moedaCurta = (centavos) => {
  const v = Math.abs(centavos / 100);
  if (v >= 1000) return (centavos < 0 ? "-" : "") + (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "k";
  return Math.round(centavos / 100).toString();
};
function lerValor(txt) {
  let s = String(txt).replace(/[^\d.,-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) : NaN;
}
const valorParaCampo = (c) => (c / 100).toFixed(2).replace(".", ",");
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const chaveMes = (ano, mes) => `${ano}-${String(mes + 1).padStart(2, "0")}`;
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nomeMes = (ano, mes, curto) =>
  new Date(ano, mes, 1).toLocaleDateString("pt-BR", curto ? { month: "short" } : { month: "long", year: "numeric" }).replace(".", "");
function somarMeses(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimo));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ============ Estado da tela ============ */
const $ = (s) => document.querySelector(s);
const agora = new Date();
let ano = agora.getFullYear(), mes = agora.getMonth();
let telaAtual = "resumo";

function lancamentosDoMes(a = ano, m = mes) {
  const k = chaveMes(a, m);
  return dados.lancamentos.filter((l) => l.data.startsWith(k));
}
function totais(lista) {
  let rec = 0, desp = 0;
  for (const l of lista) l.tipo === "receita" ? (rec += l.valor) : (desp += l.valor);
  return { rec, desp, saldo: rec - desp };
}

/* ============ Render ============ */
function render() {
  $("#mesTitulo").textContent = maiuscula(nomeMes(ano, mes));
  if (telaAtual === "resumo") renderResumo();
  if (telaAtual === "lancamentos") renderLista();
  if (telaAtual === "orcamentos") renderOrcamentos();
  if (telaAtual === "ajustes") renderCategorias();
}

function renderResumo() {
  const lista = lancamentosDoMes();
  const t = totais(lista);
  $("#saldoMes").textContent = moeda(t.saldo);
  $("#saldoMes").className = t.saldo < 0 ? "neg" : "";
  $("#totalReceitas").textContent = moeda(t.rec);
  $("#totalDespesas").textContent = moeda(t.desp);
  // saldo acumulado até o fim do mês exibido
  const fim = chaveMes(ano, mes) + "-31";
  const acumulado = totais(dados.lancamentos.filter((l) => l.data <= fim)).saldo;
  $("#saldoGeral").textContent = moeda(acumulado);
  $("#saldoGeral").className = acumulado < 0 ? "neg" : "";

  renderPizza(lista);
  renderBarras();
  renderBarrasOrcamento(lista, "#resumoOrcamentos", true);
}

function gastosPorCategoria(lista) {
  const mapa = {};
  for (const l of lista) if (l.tipo === "despesa") mapa[l.categoriaId] = (mapa[l.categoriaId] || 0) + l.valor;
  return mapa;
}

function renderPizza(lista) {
  const mapa = gastosPorCategoria(lista);
  const itens = Object.entries(mapa).map(([id, v]) => ({ cat: categoria(id), v })).sort((a, b) => b.v - a.v);
  const total = itens.reduce((s, i) => s + i.v, 0);
  const el = $("#graficoPizza");
  if (!total) { el.innerHTML = '<p class="vazio">Nenhuma despesa neste mês.</p>'; return; }
  const R = 50, C = 2 * Math.PI * R;
  let off = 0, arcos = "";
  for (const i of itens) {
    const frac = i.v / total;
    arcos += `<circle r="${R}" cx="65" cy="65" fill="none" stroke="${i.cat.cor}" stroke-width="26"
      stroke-dasharray="${frac * C} ${C}" stroke-dashoffset="${-off * C}" transform="rotate(-90 65 65)"/>`;
    off += frac;
  }
  el.innerHTML = `<svg viewBox="0 0 130 130" width="130" height="130" role="img" aria-label="Despesas por categoria">${arcos}</svg>
    <ul class="legenda">${itens.map((i) => `<li><span class="cor" style="background:${i.cat.cor}"></span>
      <span class="nome">${esc(i.cat.nome)}</span><span class="pct">${Math.round((i.v / total) * 100)}%</span></li>`).join("")}</ul>`;
}

function renderBarras() {
  const meses = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(ano, mes - i, 1);
    const t = totais(lancamentosDoMes(d.getFullYear(), d.getMonth()));
    meses.push({ rotulo: nomeMes(d.getFullYear(), d.getMonth(), true), ...t });
  }
  const max = Math.max(1, ...meses.map((m) => Math.max(m.rec, m.desp)));
  const W = 320, H = 158, base = 120, alt = 100, larg = W / 6;
  let svg = `<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--borda)"/>`;
  meses.forEach((m, i) => {
    const x = i * larg + larg / 2;
    const hr = (m.rec / max) * alt, hd = (m.desp / max) * alt;
    svg += `<rect x="${x - 15}" y="${base - hr}" width="13" height="${hr}" rx="3" fill="var(--pos)"/>
      <rect x="${x + 2}" y="${base - hd}" width="13" height="${hd}" rx="3" fill="var(--neg)"/>
      <text x="${x}" y="${base + 16}" text-anchor="middle">${m.rotulo}</text>
      <text x="${x}" y="${base + 30}" text-anchor="middle" style="fill:${m.saldo < 0 ? "var(--neg)" : "var(--suave)"}">${moedaCurta(m.saldo)}</text>`;
  });
  $("#graficoBarras").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas dos últimos 6 meses">${svg}</svg>
    <div class="legenda-barras"><span><i style="background:var(--pos)"></i>Receitas</span><span><i style="background:var(--neg)"></i>Despesas</span><span>Número = saldo</span></div>`;
}

function renderBarrasOrcamento(lista, alvo, resumo) {
  const gastos = gastosPorCategoria(lista);
  const ids = Object.keys(dados.orcamentos).filter((id) => dados.orcamentos[id] > 0 && dados.categorias.some((c) => c.id === id));
  const el = $(alvo);
  if (!ids.length) {
    el.innerHTML = `<p class="vazio">Nenhum orçamento definido.${resumo ? " Crie na aba Orçamentos." : ""}</p>`;
    return;
  }
  el.innerHTML = ids.map((id) => {
    const lim = dados.orcamentos[id], g = gastos[id] || 0, p = g / lim;
    const cls = p > 1 ? "estourou" : p >= 0.8 ? "alerta" : "";
    const resto = lim - g;
    return `<div class="orc"><div class="orc-topo"><span>${esc(categoria(id).nome)}</span>
      <span>${moeda(g)} de ${moeda(lim)}</span></div>
      <div class="barra"><div class="${cls}" style="width:${Math.min(100, p * 100)}%"></div></div>
      <small class="${resto < 0 ? "neg" : "rotulo"}">${resto < 0 ? "Passou " + moeda(-resto) : "Restam " + moeda(resto)}</small></div>`;
  }).join("");
}

function renderLista() {
  const busca = $("#busca").value.trim().toLowerCase();
  const tipo = $("#filtroTipo").value;
  const lista = lancamentosDoMes()
    .filter((l) => (!tipo || l.tipo === tipo) &&
      (!busca || (l.descricao || "").toLowerCase().includes(busca) || categoria(l.categoriaId).nome.toLowerCase().includes(busca)))
    .sort((a, b) => b.data.localeCompare(a.data) || b.criado - a.criado);
  const el = $("#listaLancamentos");
  if (!lista.length) { el.innerHTML = '<p class="vazio">Nenhum lançamento. Toque em + para adicionar.</p>'; return; }
  const porDia = {};
  for (const l of lista) (porDia[l.data] = porDia[l.data] || []).push(l);
  el.innerHTML = Object.entries(porDia).map(([dia, itens]) => {
    const [a, m, d] = dia.split("-").map(Number);
    const titulo = new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    return `<div class="dia">${maiuscula(titulo)}</div><div class="grupo">${itens.map((l) => {
      const c = categoria(l.categoriaId);
      return `<button class="item" data-id="${l.id}">
        <span class="icone" style="background:${c.cor}">${esc(c.nome[0] || "?")}</span>
        <span class="info"><b>${esc(l.descricao || c.nome)}</b><small>${esc(c.nome)}</small></span>
        <span class="valor ${l.tipo === "receita" ? "pos" : "neg"}">${l.tipo === "receita" ? "+" : "−"} ${moeda(l.valor)}</span></button>`;
    }).join("")}</div>`;
  }).join("");
}

function renderOrcamentos() {
  const despesas = dados.categorias.filter((c) => c.tipo === "despesa");
  $("#listaOrcamentos").innerHTML = despesas.map((c) => `<div class="orc-linha">
      <span>${esc(c.nome)}</span>
      <input inputmode="decimal" placeholder="Sem limite" data-cat="${c.id}" value="${dados.orcamentos[c.id] ? valorParaCampo(dados.orcamentos[c.id]) : ""}">
    </div>`).join("");
}

function renderCategorias() {
  const usados = new Set(dados.lancamentos.map((l) => l.categoriaId));
  $("#listaCategorias").innerHTML = ["despesa", "receita"].map((t) =>
    dados.categorias.filter((c) => c.tipo === t).map((c) => `<div class="cat-linha">
      <span class="cor" style="width:12px;height:12px;border-radius:6px;background:${c.cor}"></span>
      <span class="nome">${esc(c.nome)} <small>${t === "despesa" ? "despesa" : "receita"}</small></span>
      <button data-del="${c.id}" ${usados.has(c.id) ? 'data-usada="1"' : ""}>Remover</button></div>`).join("")
  ).join("");
}

/* ============ Navegação ============ */
document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => {
  telaAtual = b.dataset.tela;
  document.querySelectorAll(".abas button").forEach((x) => x.classList.toggle("ativa", x === b));
  document.querySelectorAll(".tela").forEach((t) => t.classList.toggle("ativa", t.id === "tela-" + telaAtual));
  window.scrollTo(0, 0);
  render();
}));
$("#mesAnterior").addEventListener("click", () => { mes--; if (mes < 0) { mes = 11; ano--; } render(); });
$("#mesProximo").addEventListener("click", () => { mes++; if (mes > 11) { mes = 0; ano++; } render(); });
$("#busca").addEventListener("input", renderLista);
$("#filtroTipo").addEventListener("change", renderLista);

/* ============ Modal de lançamento ============ */
const modal = $("#modal");
let editando = null;

function preencherCategorias(tipo, selecionada) {
  const cats = dados.categorias.filter((c) => c.tipo === tipo);
  $("#campoCategoria").innerHTML = cats.map((c) => `<option value="${c.id}" ${c.id === selecionada ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
}
function abrirModal(l) {
  editando = l || null;
  const tipo = l ? l.tipo : "despesa";
  $("#modalTitulo").textContent = l ? "Editar lançamento" : "Novo lançamento";
  (tipo === "receita" ? $("#tipoReceita") : $("#tipoDespesa")).checked = true;
  $("#campoValor").value = l ? valorParaCampo(l.valor) : "";
  $("#campoDescricao").value = l ? l.descricao : "";
  // Novo lançamento: usa hoje se estiver no mês atual, senão o dia 1 do mês exibido
  const k = chaveMes(ano, mes);
  $("#campoData").value = l ? l.data : (hojeISO().startsWith(k) ? hojeISO() : k + "-01");
  preencherCategorias(tipo, l && l.categoriaId);
  $("#campoRepetir").checked = false;
  $("#campoRepetir").parentElement.hidden = !!l;
  $("#btnExcluir").hidden = !l;
  modal.showModal();
  if (!l) setTimeout(() => $("#campoValor").focus(), 50);
}
document.querySelectorAll('input[name="tipo"]').forEach((r) =>
  r.addEventListener("change", () => preencherCategorias(r.value)));
$("#btnNovo").addEventListener("click", () => abrirModal());
$("#btnCancelar").addEventListener("click", () => modal.close());
$("#listaLancamentos").addEventListener("click", (e) => {
  const b = e.target.closest(".item");
  if (b) abrirModal(dados.lancamentos.find((l) => l.id === b.dataset.id));
});
$("#formLancamento").addEventListener("submit", (e) => {
  e.preventDefault();
  const valor = lerValor($("#campoValor").value);
  if (!(valor > 0)) { aviso("Digite um valor maior que zero."); $("#campoValor").focus(); return; }
  const base = {
    tipo: document.querySelector('input[name="tipo"]:checked').value,
    valor,
    descricao: $("#campoDescricao").value.trim(),
    categoriaId: $("#campoCategoria").value,
    data: $("#campoData").value || hojeISO()
  };
  if (editando) {
    Object.assign(editando, base);
    aviso("Lançamento atualizado.");
  } else {
    const n = $("#campoRepetir").checked ? Math.min(36, Math.max(1, parseInt($("#campoRepeticoes").value) || 1)) : 0;
    const grupo = n ? novoId() : undefined;
    for (let i = 0; i <= n; i++)
      dados.lancamentos.push({ ...base, id: novoId(), criado: Date.now() + i, data: somarMeses(base.data, i), grupo });
    aviso(n ? `Lançado por ${n + 1} meses.` : "Lançamento salvo.");
  }
  salvar(); modal.close(); render();
});
$("#btnExcluir").addEventListener("click", () => {
  if (!editando) return;
  let ids = [editando.id];
  if (editando.grupo) {
    const futuros = dados.lancamentos.filter((l) => l.grupo === editando.grupo && l.data > editando.data);
    if (futuros.length && confirm(`Excluir também as ${futuros.length} repetições seguintes?`)) ids = ids.concat(futuros.map((l) => l.id));
    else if (!confirm("Excluir este lançamento?")) return;
  } else if (!confirm("Excluir este lançamento?")) return;
  dados.lancamentos = dados.lancamentos.filter((l) => !ids.includes(l.id));
  salvar(); modal.close(); render(); aviso("Excluído.");
});

/* ============ Orçamentos ============ */
$("#listaOrcamentos").addEventListener("change", (e) => {
  const inp = e.target.closest("input[data-cat]");
  if (!inp) return;
  const v = lerValor(inp.value);
  if (inp.value.trim() === "" || !(v > 0)) { delete dados.orcamentos[inp.dataset.cat]; inp.value = ""; }
  else { dados.orcamentos[inp.dataset.cat] = v; inp.value = valorParaCampo(v); }
  salvar(); aviso("Orçamento salvo.");
});

/* ============ Categorias ============ */
$("#formCategoria").addEventListener("submit", (e) => {
  e.preventDefault();
  const nome = $("#novaCategoriaNome").value.trim();
  if (!nome) return;
  const tipo = $("#novaCategoriaTipo").value;
  if (dados.categorias.some((c) => c.tipo === tipo && c.nome.toLowerCase() === nome.toLowerCase())) { aviso("Essa categoria já existe."); return; }
  dados.categorias.push({ id: novoId(), nome, tipo, cor: CORES[dados.categorias.length % CORES.length] });
  $("#novaCategoriaNome").value = "";
  salvar(); renderCategorias(); aviso("Categoria criada.");
});
$("#listaCategorias").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-del]");
  if (!b) return;
  if (b.dataset.usada) { aviso("Essa categoria tem lançamentos e não pode ser removida."); return; }
  if (!confirm("Remover esta categoria?")) return;
  dados.categorias = dados.categorias.filter((c) => c.id !== b.dataset.del);
  delete dados.orcamentos[b.dataset.del];
  salvar(); renderCategorias();
});

/* ============ Backup ============ */
async function entregarArquivo(nome, conteudo, tipo) {
  const arquivo = new File([conteudo], nome, { type: tipo });
  // No iPhone, a folha de compartilhar permite "Salvar em Arquivos" ou enviar.
  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: nome }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(arquivo);
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$("#btnExportar").addEventListener("click", () =>
  entregarArquivo(`financas-backup-${hojeISO()}.json`, JSON.stringify(dados, null, 2), "application/json"));
$("#btnCsv").addEventListener("click", () => {
  const linhas = [["Data", "Tipo", "Categoria", "Descrição", "Valor"]];
  [...dados.lancamentos].sort((a, b) => a.data.localeCompare(b.data)).forEach((l) =>
    linhas.push([l.data.split("-").reverse().join("/"), l.tipo, categoria(l.categoriaId).nome, l.descricao || "",
      (l.tipo === "despesa" ? "-" : "") + valorParaCampo(l.valor)]));
  const csv = "﻿" + linhas.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  entregarArquivo(`financas-${hojeISO()}.csv`, csv, "text/csv");
});
$("#inputImportar").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.categorias) || !Array.isArray(d.lancamentos)) throw new Error("formato");
    if (!confirm(`Importar ${d.lancamentos.length} lançamentos? Os dados atuais serão substituídos.`)) return;
    d.orcamentos = d.orcamentos || {};
    dados = d; salvar(); render(); aviso("Backup importado.");
  } catch (err) {
    aviso("Arquivo inválido. Use um backup exportado por este app.");
  }
});
$("#btnApagarTudo").addEventListener("click", () => {
  if (!confirm("Apagar TODOS os lançamentos, categorias e orçamentos? Isso não pode ser desfeito.")) return;
  if (!confirm("Tem certeza? Recomendo exportar um backup antes.")) return;
  dados = PADRAO(); salvar(); render(); aviso("Dados apagados.");
});

/* ============ Aviso ============ */
let timerAviso;
function aviso(msg) {
  const el = $("#aviso");
  el.textContent = msg; el.classList.add("mostrar");
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => el.classList.remove("mostrar"), 2200);
}

/* ============ Início ============ */
render();
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
