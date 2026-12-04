"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ProdutoDestaque = {
  id: number;
  nome: string;
  slug: string;
  imagem_url: string | null;
  preco: number;
  destaque: boolean;
  ordem_destaque: number | null;
};

export default function GerenciarDestaques({ produtos }: { produtos: ProdutoDestaque[] }) {
  const router = useRouter();
  const [selecionados, setSelecionados] = useState<number[]>(() => produtos
    .filter((produto) => produto.destaque)
    .sort((a, b) => (a.ordem_destaque ?? 999) - (b.ordem_destaque ?? 999))
    .map((produto) => produto.id));
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const produtosPorId = new Map(produtos.map((produto) => [produto.id, produto]));
  const produtosSelecionados = selecionados.map((id) => produtosPorId.get(id)).filter((produto): produto is ProdutoDestaque => Boolean(produto));
  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return produtos;
    return produtos.filter((produto) => `${produto.nome} ${produto.slug}`.toLocaleLowerCase("pt-BR").includes(termo));
  }, [busca, produtos]);

  function alternarDestaque(id: number) {
    setErro("");
    setSalvo(false);
    if (!selecionados.includes(id) && selecionados.length >= 9) {
      setErro("O carrossel aceita até nove produtos.");
      return;
    }
    setSelecionados((atuais) => atuais.includes(id)
      ? atuais.filter((item) => item !== id)
      : [...atuais, id]);
  }

  function mover(id: number, direcao: -1 | 1) {
    setSalvo(false);
    setSelecionados((atuais) => {
      const indice = atuais.indexOf(id);
      const novoIndice = indice + direcao;
      if (indice < 0 || novoIndice < 0 || novoIndice >= atuais.length) return atuais;
      const novaOrdem = [...atuais];
      [novaOrdem[indice], novaOrdem[novoIndice]] = [novaOrdem[novoIndice], novaOrdem[indice]];
      return novaOrdem;
    });
  }

  async function salvar() {
    setSalvando(true);
    setErro("");
    setSalvo(false);
    try {
      const resposta = await fetch("/api/admin/destaques", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selecionados }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok) throw new Error(resultado.erro || "Não foi possível salvar os destaques.");
      setSalvo(true);
      router.refresh();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível salvar os destaques.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
      <section className="border border-white/10 bg-neutral-950 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-black uppercase">Selecionados</h2>
          <span className="text-sm font-bold text-neutral-400">{selecionados.length} / 9</span>
        </div>
        <p className="mt-2 text-xs text-neutral-500">Use as setas para definir a ordem no carrossel.</p>
        {produtosSelecionados.length === 0 ? <p className="mt-6 text-sm text-neutral-500">Nenhum produto selecionado ainda.</p> :
          <ol className="mt-5 space-y-3">
            {produtosSelecionados.map((produto, index) => <li key={produto.id} className="flex items-center gap-3 border border-white/10 bg-black p-3">
              <span className="w-5 text-sm font-black text-red-500">{index + 1}</span>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden bg-neutral-900">
                {produto.imagem_url ? <img src={produto.imagem_url} alt={produto.nome} className="h-full w-full object-contain" /> : <span className="text-[9px] text-neutral-500">Sem imagem</span>}
              </div>
              <span className="min-w-0 flex-1 text-sm font-bold">{produto.nome}</span>
              <div className="flex gap-1">
                <button type="button" aria-label={`Mover ${produto.nome} para cima`} onClick={() => mover(produto.id, -1)} disabled={index === 0} className="h-9 w-9 border border-white/15 text-white hover:border-red-600 disabled:opacity-30">↑</button>
                <button type="button" aria-label={`Mover ${produto.nome} para baixo`} onClick={() => mover(produto.id, 1)} disabled={index === produtosSelecionados.length - 1} className="h-9 w-9 border border-white/15 text-white hover:border-red-600 disabled:opacity-30">↓</button>
                <button type="button" aria-label={`Remover ${produto.nome} dos destaques`} onClick={() => alternarDestaque(produto.id)} className="h-9 w-9 border border-white/15 text-neutral-400 hover:border-red-600 hover:text-red-400">×</button>
              </div>
            </li>)}
          </ol>}
        <button type="button" onClick={salvar} disabled={salvando} className="mt-6 w-full bg-red-700 px-5 py-4 text-xs font-black uppercase tracking-[0.15em] transition hover:bg-red-800 disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar destaques"}
        </button>
        {salvo && <p role="status" className="mt-3 text-sm font-bold text-green-400">Destaques salvos na página inicial.</p>}
        {erro && <p role="alert" className="mt-3 text-sm font-bold text-red-400">{erro}</p>}
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black uppercase">Produtos ativos</h2>
          <input value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar produto..." aria-label="Buscar produto" className="border border-white/15 bg-neutral-950 px-4 py-3 text-sm outline-none focus:border-red-700" />
        </div>
        <div className="mt-4 max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {produtosFiltrados.map((produto) => {
            const marcado = selecionados.includes(produto.id);
            return <label key={produto.id} className={`flex cursor-pointer items-center gap-3 border p-3 transition ${marcado ? "border-red-700 bg-red-950/20" : "border-white/10 bg-neutral-950 hover:border-white/30"}`}>
              <input type="checkbox" checked={marcado} onChange={() => alternarDestaque(produto.id)} />
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden bg-black">
                {produto.imagem_url ? <img src={produto.imagem_url} alt={produto.nome} className="h-full w-full object-contain" /> : <span className="text-[9px] text-neutral-500">Sem imagem</span>}
              </div>
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{produto.nome}</span><span className="mt-1 block text-xs text-neutral-500">{produto.slug}</span></span>
              <span className="text-xs text-neutral-400">{Number(produto.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
            </label>;
          })}
          {produtosFiltrados.length === 0 && <p className="border border-white/10 bg-neutral-950 p-5 text-sm text-neutral-500">Nenhum produto encontrado.</p>}
        </div>
      </section>
    </div>
  );
}
