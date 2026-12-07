"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { nomeProdutoApresentacao } from "@/lib/nome-produto";

export type ProdutoColecao = {
  id: number;
  nome: string;
  imagem_url: string | null;
  descricao: string | null;
  categoria: string | null;
};

type ColecaoComProdutos = {
  titulo: string;
  slug: string;
  descricao: string;
  produtos: ProdutoColecao[];
};

function CartaoColecao({ colecao }: { colecao: ColecaoComProdutos }) {
  const [produtoAtual, setProdutoAtual] = useState(0);

  useEffect(() => {
    if (colecao.produtos.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setProdutoAtual((atual) => (atual + 1) % colecao.produtos.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [colecao.produtos.length]);

  return (
    <Link
      href={`/colecoes/${colecao.slug}`}
      className="group overflow-hidden border border-white/10 bg-black transition hover:border-red-600"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#f2f2f2]">
        {colecao.produtos.length > 0 ? colecao.produtos.map((produto, indice) => (
          <div
            key={produto.id}
            aria-hidden={indice !== produtoAtual}
            className={`absolute inset-0 transition-opacity duration-1000 ${indice === produtoAtual ? "z-10 opacity-100" : "z-0 opacity-0"}`}
          >
            <Image
              src={produto.imagem_url || "/logo/logo-principal.png"}
              alt={indice === produtoAtual ? nomeProdutoApresentacao(produto.nome, produto.descricao) : ""}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-contain p-3 sm:p-5"
            />
          </div>
        )) : (
          <div className="flex h-full items-center justify-center bg-neutral-900 text-xs font-bold uppercase tracking-widest text-neutral-500">Novidades em breve</div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-10">
          <span className="max-w-[75%] truncate text-xs font-bold text-white">
            {colecao.produtos[produtoAtual] ? nomeProdutoApresentacao(colecao.produtos[produtoAtual].nome, colecao.produtos[produtoAtual].descricao) : colecao.titulo}
          </span>
          {colecao.produtos.length > 1 && (
            <span className="flex gap-1" aria-hidden="true">
              {colecao.produtos.map((produto, indice) => (
                <span key={produto.id} className={`h-1.5 w-1.5 rounded-full ${indice === produtoAtual ? "bg-red-500" : "bg-white/60"}`} />
              ))}
            </span>
          )}
        </div>
      </div>
      <div className="p-5 sm:p-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-neutral-500">Rock-a-Holic</p>
        <h3 className="mt-2 text-xl font-black uppercase transition group-hover:text-red-500 sm:text-2xl">{colecao.titulo}</h3>
        <p className="mt-2 text-sm text-neutral-400">{colecao.descricao}</p>
      </div>
    </Link>
  );
}

export default function ColecoesDestaque({ colecoes }: { colecoes: ColecaoComProdutos[] }) {
  return (
    <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {colecoes.map((colecao) => <CartaoColecao key={colecao.slug} colecao={colecao} />)}
    </div>
  );
}
