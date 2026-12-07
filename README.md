# Finanças Pessoais (iPhone)

Versão mobile (PWA) do app de computador Finanças Pessoais: dashboard, receitas, despesas fixas
(recorrências, crédito/débito, despesas compartilhadas), categorias, relatórios e configurações.

- Abra https://thallesmaciel01.github.io/App-Finan-as/ no Safari › Compartilhar › Adicionar à Tela de Início.
- Funciona offline. Os dados ficam no aparelho (SQLite via sql.js, gravado no IndexedDB).
- O backup (`.sqlite`) é o mesmo formato do app de computador: dá para restaurar um no outro.

## Estrutura

- `src/`: regras de negócio do app de computador. `src/db/conexao.js`, `src/servicos/sistema.js` e
  `src/navegador.js` são as versões para navegador. Depois de mudar algo aqui, rode `npm run build`
  (gera `js/backend.js`).
- `js/`, `css/`: interface do app de computador, com `css/mobile.css` para o iPhone.
- `sw.js`: cache offline. Aumente a versão de `CACHE` a cada publicação.
