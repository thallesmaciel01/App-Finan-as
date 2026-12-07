// Chamada às regras de negócio (processo principal). Lança Error com a mensagem para o usuário.
export async function api(modulo, acao, ...args) {
  const r = await window.api.chamar(modulo, acao, ...args);
  if (!r.ok) throw new Error(r.erro);
  return r.dados;
}
