function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escaparRegex(texto: string) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function nomeProdutoApresentacao(nome: string, descricao?: string | null) {
  const pasta = descricao?.split(" — ")[0]?.trim();
  let resultado = nome.trim();

  if (pasta && normalizar(resultado).startsWith(`${normalizar(pasta)} `)) {
    const prefixo = new RegExp(`^${escaparRegex(pasta)}\\s+`, "i");
    const restante = resultado.replace(prefixo, "");
    const bandaRepetida = new RegExp(`^${escaparRegex(pasta)}\\s+`, "i");
    const semBandaRepetida = restante.replace(bandaRepetida, "");
    const semCodigoRepetido = semBandaRepetida.replace(/^(?:[A-Z0-9]{2,8}|GYM)\s+(?=\d{1,3}\b)/i, "");
    resultado = `${resultado.match(prefixo)?.[0]?.trim() || pasta} ${semCodigoRepetido}`;
  } else {
    const palavras = resultado.split(/\s+/);
    if (palavras.length > 1 && normalizar(palavras[0]) === normalizar(palavras[1])) {
      resultado = [palavras[0], ...palavras.slice(2)].join(" ");
    } else {
      resultado = resultado.replace(/\b(?:[A-Z0-9]{2,8}|GYM)\s+(?=\d{1,3}\b)/i, "");
    }
  }
  return resultado.trim() || nome;
}
