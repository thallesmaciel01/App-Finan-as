// Formulário em modal, gerado a partir de uma lista de campos.
//
// campo = { nome, rotulo, tipo: texto|moeda|data|numero|select|textarea|cor|segmentado,
//           opcoes: [{valor, rotulo}], meia, obrigatorio, dica (texto ou fn(dados)), visivel: fn(dados) }
import { esc, lerMoeda, moedaParaCampo } from '../util.js';
import { abrirModal } from './modal.js';

function htmlCampo(c, valor) {
  const id = `f-${c.nome}`;
  const attrs = `id="${id}" name="${c.nome}" ${c.obrigatorio ? 'required' : ''}`;
  let controle;
  switch (c.tipo) {
    case 'select':
      controle = `<select ${attrs}>${c.opcoes.map((o) =>
        `<option value="${esc(o.valor)}" ${String(o.valor) === String(valor ?? '') ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('')}</select>`;
      break;
    case 'segmentado':
      controle = `<div class="segmentado" data-seg="${c.nome}">${c.opcoes.map((o) =>
        `<button type="button" data-v="${esc(o.valor)}" class="${String(o.valor) === String(valor) ? 'ativo' : ''}">${esc(o.rotulo)}</button>`).join('')}</div>
        <input type="hidden" ${attrs} value="${esc(valor ?? '')}">`;
      break;
    case 'textarea':
      controle = `<textarea ${attrs}>${esc(valor ?? '')}</textarea>`;
      break;
    case 'moeda':
      controle = `<input ${attrs} inputmode="decimal" placeholder="0,00" value="${esc(moedaParaCampo(valor))}">`;
      break;
    case 'data':
      controle = `<input type="date" ${attrs} value="${esc(valor ?? '')}">`;
      break;
    case 'numero':
      controle = `<input type="number" ${attrs} min="${c.min ?? 0}" max="${c.max ?? ''}" step="1" value="${esc(valor ?? '')}">`;
      break;
    case 'cor':
      controle = `<input type="color" ${attrs} value="${esc(valor || '#8b9089')}">`;
      break;
    default:
      controle = `<input type="text" ${attrs} value="${esc(valor ?? '')}" autocomplete="off">`;
  }
  return `<div class="campo ${c.meia ? 'meia' : ''}" data-campo="${c.nome}">
    <label for="${id}">${esc(c.rotulo)}</label>${controle}<span class="dica"></span></div>`;
}

export function formulario({ titulo, campos, valores = {}, rotuloEnviar = 'Salvar', largo, aoEnviar }) {
  abrirModal({
    titulo,
    largo,
    montar: (corpo, fechar) => {
      corpo.innerHTML = `<form class="form" novalidate>
        ${campos.map((c) => htmlCampo(c, valores[c.nome])).join('')}
        <div class="form-erro oculto"></div>
        <div class="modal-acoes" style="grid-column: span 2">
          <button type="button" class="btn fantasma" data-cancelar>Cancelar</button>
          <button type="submit" class="btn primario">${esc(rotuloEnviar)}</button>
        </div></form>`;
      const form = corpo.querySelector('form');
      const erro = form.querySelector('.form-erro');

      const ler = () => {
        const d = {};
        for (const c of campos) {
          const v = form.elements[c.nome]?.value ?? '';
          if (c.tipo === 'moeda') d[c.nome] = lerMoeda(v);
          else if (c.tipo === 'numero') d[c.nome] = v === '' ? null : Number(v);
          else d[c.nome] = v === '' ? null : v;
        }
        return d;
      };
      const atualizar = () => {
        const d = ler();
        for (const c of campos) {
          const bloco = form.querySelector(`[data-campo="${c.nome}"]`);
          bloco.classList.toggle('oculto', c.visivel ? !c.visivel(d) : false);
          const dica = typeof c.dica === 'function' ? c.dica(d) : c.dica;
          bloco.querySelector('.dica').textContent = dica || '';
        }
      };

      form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-seg] button');
        if (b) {
          const seg = b.parentElement;
          seg.querySelectorAll('button').forEach((x) => x.classList.toggle('ativo', x === b));
          form.elements[seg.dataset.seg].value = b.dataset.v;
          atualizar();
        }
        if (e.target.closest('[data-cancelar]')) fechar();
      });
      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = ler();
        form.querySelectorAll('.campo.erro').forEach((x) => x.classList.remove('erro'));
        const faltando = campos.filter((c) => c.obrigatorio && (!c.visivel || c.visivel(d)) && (d[c.nome] == null || d[c.nome] === ''));
        if (faltando.length) {
          faltando.forEach((c) => form.querySelector(`[data-campo="${c.nome}"]`).classList.add('erro'));
          erro.textContent = `Preencha: ${faltando.map((c) => c.rotulo).join(', ')}.`;
          erro.classList.remove('oculto');
          return;
        }
        for (const c of campos) if (c.visivel && !c.visivel(d)) d[c.nome] = null;
        const botao = form.querySelector('[type=submit]');
        botao.disabled = true;
        try {
          await aoEnviar(d);
          fechar();
        } catch (err) {
          if (err?.silencioso) return; // ex.: usuário cancelou uma confirmação; o formulário continua aberto
          erro.textContent = err.message;
          erro.classList.remove('oculto');
        } finally {
          botao.disabled = false;
        }
      });
      atualizar();
      form.querySelector('input:not([type=hidden]), select, textarea')?.focus();
    },
  });
}
