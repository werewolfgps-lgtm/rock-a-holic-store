"use client";

import { useState } from "react";

type Modelo = "Masculina" | "Feminina" | "Oversized" | "Moletom";
type ProductDetailsProps = {
  nome: string;
  imagem: string;
  slug: string;
};

const modelos: { nome: Modelo; preco: number }[] = [
  { nome: "Masculina", preco: 69.9 },
  { nome: "Feminina", preco: 69.9 },
  { nome: "Oversized", preco: 79.9 },
  { nome: "Moletom", preco: 129.9 },
];
const tamanhosPorModelo: Record<Modelo, string[]> = {
  Masculina: ["P", "M", "G", "GG", "G1", "G2", "G3", "G4"],
  Feminina: ["P", "M", "G", "GG", "G1", "G2"],
  Oversized: ["P", "M", "G", "GG", "G1", "G2", "G3", "G4"],
  Moletom: ["P", "M", "G", "GG", "G1", "G2", "G3", "G4"],
};

function formatarPreco(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ProductDetails({ nome, imagem, slug }: ProductDetailsProps) {
  const [modelo, setModelo] = useState<Modelo | "">("");
  const [tamanho, setTamanho] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const modeloSelecionado = modelos.find((item) => item.nome === modelo);
  const tamanhos = modelo ? tamanhosPorModelo[modelo] : [];

  function adicionarAoCarrinho() {
    if (!modeloSelecionado || !tamanho) return;

    const carrinhoAtual = JSON.parse(localStorage.getItem("rockaholic-carrinho") || "[]");
    const preco = formatarPreco(modeloSelecionado.preco);
    const itemExistenteIndex = carrinhoAtual.findIndex((item: {
      nome: string; modelo?: string; tamanho: string;
    }) => item.nome === nome && item.modelo === modelo && item.tamanho === tamanho);

    const carrinhoAtualizado = itemExistenteIndex >= 0
      ? carrinhoAtual.map((item: { quantidade: number }, index: number) =>
          index === itemExistenteIndex ? { ...item, quantidade: item.quantidade + quantidade } : item)
      : [...carrinhoAtual, { nome, modelo, preco, tamanho, quantidade, imagem, slug }];

    localStorage.setItem("rockaholic-carrinho", JSON.stringify(carrinhoAtualizado));
    window.dispatchEvent(new Event("rockaholic-carrinho-atualizado"));
    window.dispatchEvent(new Event("rockaholic-abrir-carrinho"));
  }

  return (
    <>
      <div className="mt-10">
        <p className="text-xs font-black uppercase tracking-[0.2em]">1. Escolha o modelo da peça</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {modelos.map((item) => (
            <button key={item.nome} type="button" onClick={() => { setModelo(item.nome); setTamanho(""); }}
              className={`border px-4 py-4 text-left transition ${modelo === item.nome ? "border-red-600 bg-red-700" : "border-white/20 hover:border-red-600"}`}>
              <span className="block text-sm font-black uppercase">{item.nome}</span>
              <span className="mt-1 block text-sm text-[#e7cfaa]">{formatarPreco(item.preco)}</span>
            </button>
          ))}
        </div>
      </div>

      {modelo && <div className="mt-8">
        <p className="text-xs font-black uppercase tracking-[0.2em]">2. Escolha o tamanho — {modelo}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {tamanhos.map((item) => (
            <button key={item} type="button" onClick={() => setTamanho(item)}
              className={`h-12 min-w-12 border px-3 text-sm font-black transition ${tamanho === item ? "border-red-600 bg-red-700" : "border-white/20 hover:border-red-600"}`}>
              {item}
            </button>
          ))}
        </div>
      </div>}

      <div className="mt-8">
        <p className="text-xs font-black uppercase tracking-[0.2em]">3. Quantidade</p>
        <div className="mt-4 flex w-fit items-center border border-white/20">
          <button type="button" onClick={() => setQuantidade((valor) => Math.max(1, valor - 1))} className="h-12 w-12 text-xl hover:bg-white/10">−</button>
          <span className="flex h-12 w-14 items-center justify-center border-x border-white/20 font-bold">{quantidade}</span>
          <button type="button" onClick={() => setQuantidade((valor) => valor + 1)} className="h-12 w-12 text-xl hover:bg-white/10">+</button>
        </div>
      </div>

      <button type="button" onClick={adicionarAoCarrinho} disabled={!modelo || !tamanho}
        className="mt-10 w-full bg-red-700 px-8 py-5 text-sm font-black uppercase tracking-[0.2em] transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
        {modeloSelecionado ? `Adicionar ao carrinho — ${formatarPreco(modeloSelecionado.preco)}` : "Escolha um modelo"}
      </button>
    </>
  );
}
