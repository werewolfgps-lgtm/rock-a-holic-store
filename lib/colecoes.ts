export const colecoes = [
  {
    titulo: "Animes e Games",
    slug: "animes-e-games",
    descricao: "Estampas inspiradas no universo dos animes e dos games.",
  },
  {
    titulo: "Rock Classics",
    slug: "rock-classics",
    descricao: "Camisetas com estampas de bandas e clássicos do rock.",
  },
  {
    titulo: "Autorais",
    slug: "autorais",
    descricao: "Criações próprias da Academia e da Rock-a-Holic.",
  },
  {
    titulo: "Camisetas de turnês",
    slug: "camisetas-de-turnes",
    descricao: "Estampas inspiradas em turnês e shows.",
  },
] as const;

export type ColecaoTitulo = (typeof colecoes)[number]["titulo"];

export function encontrarColecao(slug: string) {
  return colecoes.find((colecao) => colecao.slug === slug);
}
