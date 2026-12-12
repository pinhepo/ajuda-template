/** Copia para a área de transferência; cai no método antigo quando o navegador não deixa. Só no navegador. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // navegador sem permissão de área de transferência: cai no método antigo
  }
  const caixa = document.createElement("textarea");
  caixa.value = texto;
  caixa.setAttribute("readonly", "");
  caixa.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(caixa);
  caixa.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  caixa.remove();
  return ok;
}
