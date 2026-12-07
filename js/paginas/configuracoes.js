import { api } from '../api.js';
import { icone } from '../icones.js';
import { esc, moeda, dataBR, moedaParaCampo, lerMoeda } from '../util.js';
import { confirmar } from '../componentes/modal.js';
import { avisar } from '../componentes/toast.js';
import { aplicarTema } from '../app.js';

export default {
  titulo: () => `Configurações <span class="chip-titulo">${icone('configuracoes')}</span>`,
  subtitulo: () => 'Aparência, saldo inicial, geração de lançamentos, dados de exemplo e backup.',

  async render(el, ctx) {
    const [cfg, exemplos, info] = await Promise.all([api('config', 'obter'), api('sistema', 'temExemplos'), api('sistema', 'info')]);
    el.innerHTML = `
      <div class="grade g-2">
        <div class="card secao-config">
          <div class="card-titulo"><div class="chip-icone">${icone('sol')}</div><h2>Aparência</h2></div>
          <div class="pilulas">${[['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Igual ao sistema']].map(([v, r]) =>
            `<button class="pilula ${cfg.tema === v ? 'ativa' : ''}" data-tema="${v}">${r}</button>`).join('')}</div>
        </div>

        <div class="card secao-config">
          <div class="card-titulo"><div class="chip-icone pos">${icone('banco')}</div><h2>Saldo inicial da conta</h2></div>
          <p>Informe quanto havia na conta no início da data escolhida. O saldo disponível parte deste valor e soma
            só as movimentações a partir dessa data.</p>
          <form class="form" data-saldo>
            <div class="campo meia"><label>Saldo (R$)</label><input name="saldo" inputmode="decimal" value="${esc(moedaParaCampo(cfg.saldo_inicial))}"></div>
            <div class="campo meia"><label>A partir de</label><input type="date" name="data" value="${esc(cfg.data_saldo_inicial)}"></div>
            <div class="campo"><button class="btn primario">Salvar saldo inicial</button></div>
          </form>
          <p class="pequeno">Atual: <strong>${moeda(cfg.saldo_inicial)}</strong>${cfg.data_saldo_inicial ? ` em ${dataBR(cfg.data_saldo_inicial)}` : ' (sem data: considera todo o histórico)'}</p>
        </div>

        <div class="card secao-config">
          <div class="card-titulo"><div class="chip-icone warn">${icone('relogio')}</div><h2>Lançamentos e alertas</h2></div>
          <form class="form" data-geracao>
            <div class="campo meia"><label>Gerar recorrências para os próximos (meses)</label><input type="number" min="1" max="60" name="horizonte" value="${cfg.horizonte_meses}"></div>
            <div class="campo meia"><label>Avisar vencimentos com antecedência de (dias)</label><input type="number" min="0" max="60" name="alerta" value="${cfg.dias_alerta}"></div>
            <div class="campo"><button class="btn primario">Salvar</button></div>
          </form>
        </div>

        <div class="card secao-config">
          <div class="card-titulo"><div class="chip-icone">${icone('estrela')}</div><h2>Dados de exemplo</h2></div>
          <p>Para conhecer o aplicativo, carregue movimentações fictícias. Elas aparecem com a etiqueta
            <span class="badge exemplo">EXEMPLO</span> e podem ser removidas a qualquer momento sem afetar seus dados reais.</p>
          <div class="linha">${exemplos
            ? `<button class="btn perigo" data-exemplos="remover">${icone('excluir')} Remover dados de exemplo</button>`
            : `<button class="btn lima" data-exemplos="carregar">${icone('mais')} Carregar dados de exemplo</button>`}</div>
        </div>

        <div class="card secao-config" style="grid-column: span 2">
          <div class="card-titulo"><div class="chip-icone">${icone('baixar')}</div><h2>Backup</h2></div>
          <p>Seus dados ficam somente neste aparelho. Faça cópias de segurança periodicamente e guarde no app Arquivos ou no iCloud Drive.
            O arquivo de backup é o mesmo do app de computador: dá para restaurar um no outro.</p>
          <div class="linha">
            <button class="btn primario" data-backup="exportar">${icone('baixar')} Exportar backup</button>
            <button class="btn" data-backup="restaurar">${icone('enviar')} Restaurar backup</button>
          </div>
        </div>
      </div>`;

    el.addEventListener('click', async (e) => {
      try {
        const t = e.target.closest('[data-tema]');
        if (t) {
          await api('config', 'salvar', { tema: t.dataset.tema });
          aplicarTema(t.dataset.tema);
          return ctx.recarregar();
        }
        const ex = e.target.closest('[data-exemplos]');
        if (ex?.dataset.exemplos === 'carregar') {
          await api('sistema', 'carregarExemplos');
          avisar('Dados de exemplo carregados.');
          return ctx.recarregar();
        }
        if (ex?.dataset.exemplos === 'remover') {
          if (!(await confirmar('Remover dados de exemplo', 'Remover todos os registros marcados como EXEMPLO? Seus dados reais não serão afetados.', 'Remover'))) return null;
          await api('sistema', 'removerExemplos');
          avisar('Dados de exemplo removidos.');
          return ctx.recarregar();
        }
        const bk = e.target.closest('[data-backup]');
        if (bk?.dataset.backup === 'exportar') {
          const destino = await api('sistema', 'exportarBackup');
          if (destino) avisar('Backup exportado.');
        }
        if (bk?.dataset.backup === 'restaurar') {
          if (!(await confirmar('Restaurar backup', 'Os dados atuais serão substituídos pelos do arquivo escolhido. Recomendo exportar um backup antes. Continuar?', 'Escolher arquivo', 'primario'))) return null;
          if (await api('sistema', 'restaurarBackup')) {
            avisar('Backup restaurado.');
            location.reload();
          }
        }
      } catch (err) {
        avisar(err.message, 'erro');
      }
      return null;
    });

    el.querySelector('[data-saldo]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const saldo = lerMoeda(f.saldo.value) ?? 0;
      try {
        await api('config', 'salvar', { saldo_inicial: saldo, data_saldo_inicial: f.data.value });
        avisar('Saldo inicial salvo.');
        ctx.recarregar();
      } catch (err) {
        avisar(err.message, 'erro');
      }
    });
    el.querySelector('[data-geracao]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      try {
        await api('config', 'salvar', { horizonte_meses: Number(f.horizonte.value), dias_alerta: Number(f.alerta.value) });
        avisar('Configurações salvas.');
        ctx.recarregar();
      } catch (err) {
        avisar(err.message, 'erro');
      }
    });
  },
};
