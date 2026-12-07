"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { nomeProdutoApresentacao } from "@/lib/nome-produto";

type ProdutoDestaque = {
  id: number;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  imagem_url: string | null;
  slug: string;
};

export default function FeaturedProductsCarousel({ produtos }: { produtos: ProdutoDestaque[] }) {
  const [pagina, setPagina] = useState(0);
  const [itensPorPagina, setItensPorPagina] = useState(3);

  useEffect(() => {
    function ajustarItensVisiveis() {
      setItensPorPagina(window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1);
    }
    ajustarItensVisiveis();
    window.addEventListener("resize", ajustarItensVisiveis);
    return () => window.removeEventListener("resize", ajustarItensVisiveis);
  }, []);

  const grupos = useMemo(() => {
    const resultado: ProdutoDestaque[][] = [];
    for (let indice = 0; indice < produtos.length; indice += itensPorPagina) {
      resultado.push(produtos.slice(indice, indice + itensPorPagina));
    }
    return resultado;
  }, [produtos, itensPorPagina]);
  const totalPaginas = grupos.length;

  useEffect(() => {
    if (totalPaginas <= 1) return;
    const timer = setInterval(() => setPagina((atual) => (atual + 1) % totalPaginas), 6000);
    return () => clearInterval(timer);
  }, [totalPaginas]);

  useEffect(() => {
    if (pagina >= totalPaginas) setPagina(0);
  }, [pagina, totalPaginas]);

  function mover(direcao: -1 | 1) {
    setPagina((atual) => (atual + direcao + totalPaginas) % totalPaginas);
  }

  if (produtos.length === 0) {
    return <p className="border border-white/10 bg-neutral-950 p-8 text-center text-neutral-400">Os produtos em destaque serão escolhidos em breve.</p>;
  }

  return (
    <div aria-roledescription="carrossel" aria-label="Produtos em destaque">
      <div className="mb-5 flex justify-end gap-2">
        <button type="button" aria-label="Grupo anterior de produtos" onClick={() => mover(-1)} disabled={totalPaginas <= 1}
          className="h-11 w-11 border border-white/20 text-2xl text-white transition hover:border-red-600 hover:bg-red-700 disabled:opacity-30">‹</button>
        <button type="button" aria-label="Próximo grupo de produtos" onClick={() => mover(1)} disabled={totalPaginas <= 1}
          className="h-11 w-11 border border-white/20 text-2xl text-white transition hover:border-red-600 hover:bg-red-700 disabled:opacity-30">›</button>
      </div>

      <div className="overflow-hidden">
        <div className="flex transition-transform duration-700 ease-in-out" style={{ transform: `translateX(-${pagina * 100}%)` }}>
          {grupos.map((grupo, indiceGrupo) => (
            <div key={indiceGrupo} aria-label={`Grupo ${indiceGrupo + 1} de ${totalPaginas}`} className={`grid w-full shrink-0 gap-6 ${itensPorPagina === 3 ? "grid-cols-3" : itensPorPagina === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
              {grupo.map((produto) => (
                <article key={produto.id} className="group min-w-0">
                  <Link href={`/produto/${produto.slug}`} className="block">
                    <div className="relative aspect-[4/5] overflow-hidden bg-[#f2f2f2] p-2 sm:p-3">
                      <Image src={produto.imagem_url || "/logo/logo-principal.png"} alt={nomeProdutoApresentacao(produto.nome, produto.descricao)} fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-contain p-1 transition duration-500 group-hover:scale-[1.02]" />
                    </div>
                    <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-red-500 sm:mt-5 sm:text-xs">{produto.categoria || "Rock-a-Holic"}</p>
                    <h3 className="mt-2 truncate text-sm font-bold sm:text-xl">{nomeProdutoApresentacao(produto.nome, produto.descricao)}</h3>
                    <p className="mt-2 text-xs font-semibold text-neutral-400 sm:text-sm">A partir de R$ 69,90</p>
                    <span className="mt-4 inline-flex w-full items-center justify-center border border-white/20 px-2 py-3 text-[9px] font-black uppercase tracking-[0.1em] transition group-hover:border-red-700 group-hover:bg-red-700 sm:mt-5 sm:px-5 sm:text-xs sm:tracking-[0.15em]">Ver produto</span>
                  </Link>
                </article>
              ))}
            </div>
          ))}
        </div>
      </div>

      {totalPaginas > 1 && <div className="mt-6 flex justify-center gap-3">
        {grupos.map((_, indice) => <button key={indice} type="button" onClick={() => setPagina(indice)} aria-label={`Ir para grupo ${indice + 1}`}
          aria-current={pagina === indice ? "true" : undefined}
          className={`h-[3px] transition-all duration-300 ${pagina === indice ? "w-12 bg-red-700" : "w-7 bg-white/30 hover:bg-white/60"}`} />)}
      </div>}
    </div>
  );
}
