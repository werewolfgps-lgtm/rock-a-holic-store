
"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { nomeProdutoApresentacao } from "@/lib/nome-produto";

export type ProdutoLoja = {
  id: number;
  nome: string;
  slug: string;
  preco: number;
  imagem_url: string | null;
  descricao: string | null;
  categoria: string | null;
};

const aliasesDeBusca: Record<string, string[]> = {
  CBJR: ["Charlie Brown Jr."],
};

function normalizarBuscaBanda(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function nomeDaBanda(produto: ProdutoLoja) {
  const descricao = produto.descricao?.trim() || "";
  if (descricao.includes(" — ")) return descricao.split(" — ")[0].trim();

  return produto.nome
    .replace(/^(?:camisetas?|camisas?)\s+/i, "")
    .replace(/\s+\d+$/, "")
    .trim();
}

export default function CatalogoLoja({ produtos }: { produtos: ProdutoLoja[] }) {
  const [bandaSelecionada, setBandaSelecionada] = useState("Todas");
  const [buscaBanda, setBuscaBanda] = useState("");

  const bandas = useMemo(() => {
    return Array.from(new Set(produtos.map(nomeDaBanda)))
      .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
  }, [produtos]);

  const bandasVisiveis = bandas.filter((banda) =>
    [banda, ...(aliasesDeBusca[banda] || [])].some((termo) =>
      normalizarBuscaBanda(termo).includes(normalizarBuscaBanda(buscaBanda))
    )
  );

  const produtosVisiveis = produtos
    .filter((produto) => bandaSelecionada === "Todas" || nomeDaBanda(produto) === bandaSelecionada)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));

  return (
    <main className="min-h-screen bg-black px-5 py-10 text-white sm:px-8 sm:py-14">
      <div className="mx-auto max-w-7xl">
        <Link href="/#loja" className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 transition hover:text-red-500">
          ← Voltar para a página inicial
        </Link>

        <div className="mt-9 border-b border-white/10 pb-7">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-red-600">Rock-a-Holic Store</p>
          <h1 className="mt-3 text-4xl font-black uppercase sm:text-5xl">Toda a loja</h1>
          <p className="mt-3 text-neutral-400">{produtosVisiveis.length} produto(s), em ordem alfabética.</p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="self-start border border-white/10 bg-neutral-950 p-5 lg:sticky lg:top-6">
            <h2 className="text-sm font-black uppercase tracking-widest">Filtrar</h2>

            <label className="mt-4 block">
              <span className="sr-only">Buscar banda ou pasta</span>
              <input
                type="search"
                value={buscaBanda}
                onChange={(event) => setBuscaBanda(event.target.value)}
                placeholder="Buscar banda..."
                className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-red-700"
              />
            </label>

            <div className="mt-4 max-h-[55vh] space-y-1 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setBandaSelecionada("Todas")}
                className={`flex w-full items-center justify-between gap-2 whitespace-nowrap px-3 py-2 text-left text-sm transition ${
                  bandaSelecionada === "Todas"
                    ? "bg-red-800 font-bold text-white"
                    : "text-neutral-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className="min-w-0 truncate">Todas as bandas</span>
                <span className="shrink-0">({produtos.length})</span>
              </button>

              {bandasVisiveis.map((banda) => {
                const quantidade = produtos.filter(
                  (produto) => nomeDaBanda(produto) === banda
                ).length;

                return (
                  <button
                    key={banda}
                    type="button"
                    onClick={() => setBandaSelecionada(banda)}
                    className={`flex w-full items-center justify-between gap-2 whitespace-nowrap px-3 py-2 text-left text-sm transition ${
                      bandaSelecionada === banda
                        ? "bg-red-800 font-bold text-white"
                        : "text-neutral-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className="min-w-0 truncate">{banda}</span>
                    <span className="shrink-0">({quantidade})</span>
                  </button>
                );
              })}

              {bandasVisiveis.length === 0 && (
                <p className="px-3 py-2 text-sm text-neutral-500">
                  Nenhuma banda encontrada.
                </p>
              )}
            </div>
          </aside>

          {produtosVisiveis.length === 0 ? (
            <p className="border border-white/10 bg-neutral-950 p-8 text-center text-neutral-400">
              Não há produtos nesta seleção.
            </p>
          ) : (
            <section
              aria-label="Produtos da loja"
              className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4"
            >
              {produtosVisiveis.map((produto) => (
                <Link
                  key={produto.id}
                  href={`/produto/${produto.slug}`}
                  className="group min-w-0"
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-[#f2f2f2] p-2 sm:p-3">
                    <Image
                      src={produto.imagem_url || "/logo/logo-principal.png"}
                      alt={nomeProdutoApresentacao(produto.nome, produto.descricao)}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
                      className="object-contain p-1 transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>

                  <p className="mt-3 truncate text-[10px] font-bold uppercase tracking-widest text-red-500 sm:text-xs">
                    {nomeDaBanda(produto)}
                  </p>

                  <h2 className="mt-1 line-clamp-2 min-h-10 text-sm font-bold sm:text-base">
                    {nomeProdutoApresentacao(produto.nome, produto.descricao)}
                  </h2>

                  <p className="mt-2 text-sm text-neutral-300">
                    R$ {Number(produto.preco).toFixed(2).replace(".", ",")}
                  </p>
                </Link>
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
