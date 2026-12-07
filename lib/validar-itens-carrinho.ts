import { neon } from "@neondatabase/serverless";

const precosPorModelo: Record<string, number> = {
  Masculina: 6990,
  Feminina: 6990,
  Oversized: 7990,
  Moletom: 12990,
};

const tamanhosPorModelo: Record<string, Set<string>> = {
  Masculina: new Set(["P", "M", "G", "GG", "G1", "G2", "G3", "G4"]),
  Feminina: new Set(["P", "M", "G", "GG", "G1", "G2"]),
  Oversized: new Set(["P", "M", "G", "GG", "G1", "G2", "G3", "G4"]),
  Moletom: new Set(["P", "M", "G", "GG", "G1", "G2", "G3", "G4"]),
};

type ItemEntrada = {
  slug?: unknown;
  modelo?: unknown;
  tamanho?: unknown;
  quantidade?: unknown;
};

export async function validarItensCarrinho(
  sql: ReturnType<typeof neon>,
  itensEntrada: unknown
): Promise<{
  itens?: Record<string, unknown>[];
  subtotalCentavos: number;
  erro?: string;
}> {
  if (!Array.isArray(itensEntrada) || itensEntrada.length === 0 || itensEntrada.length > 100) {
    return { subtotalCentavos: 0, erro: "O carrinho está vazio ou inválido." };
  }

  const itens: Record<string, unknown>[] = [];
  let subtotalCentavos = 0;

  for (const entrada of itensEntrada as ItemEntrada[]) {
    const slug = typeof entrada.slug === "string" ? entrada.slug.trim() : "";
    const modelo = typeof entrada.modelo === "string" ? entrada.modelo : "";
    const tamanho = typeof entrada.tamanho === "string" ? entrada.tamanho : "";
    const quantidade = Number(entrada.quantidade);
    const precoUnitarioCentavos = precosPorModelo[modelo];

    if (
      !slug ||
      !precoUnitarioCentavos ||
      !tamanhosPorModelo[modelo]?.has(tamanho) ||
      !Number.isInteger(quantidade) ||
      quantidade < 1 ||
      quantidade > 20
    ) {
      return { subtotalCentavos: 0, erro: "Um dos produtos, modelos, tamanhos ou quantidades do carrinho é inválido." };
    }

    const produto = (await sql`
      SELECT nome, slug, imagem_url
      FROM produtos
      WHERE slug = ${slug} AND ativo = TRUE
      LIMIT 1
    `) as { nome: string; slug: string; imagem_url: string | null }[];

    if (!produto[0]) {
      return { subtotalCentavos: 0, erro: "Um dos produtos do carrinho não está mais disponível." };
    }

    subtotalCentavos += precoUnitarioCentavos * quantidade;
    itens.push({
      nome: produto[0].nome,
      slug: produto[0].slug,
      imagem: produto[0].imagem_url,
      modelo,
      tamanho,
      quantidade,
      preco: (precoUnitarioCentavos / 100).toFixed(2),
    });
  }

  return { itens, subtotalCentavos };
}
