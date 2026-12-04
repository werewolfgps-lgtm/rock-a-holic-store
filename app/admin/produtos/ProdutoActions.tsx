"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

type ProdutoActionsProps = {
  id: number;
  nome: string;
  imagemUrl: string | null;
};

export default function ProdutoActions({ id, nome, imagemUrl }: ProdutoActionsProps) {
  const router = useRouter();
  const [modalAberto, setModalAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState("");

  async function excluir() {
    setExcluindo(true);
    setErro("");
    try {
      const resposta = await fetch(`/api/admin/produtos/${id}`, { method: "DELETE" });
      const resultado = await resposta.json();
      if (!resposta.ok) throw new Error(resultado.erro || "Não foi possível excluir o produto.");
      setModalAberto(false);
      router.refresh();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível excluir o produto.");
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-4">
        <Link href={`/admin/produtos/${id}`} className="text-xs font-black uppercase tracking-[0.1em] text-red-500 transition hover:text-red-400">
          Editar
        </Link>
        <button type="button" onClick={() => { setErro(""); setModalAberto(true); }}
          className="text-xs font-black uppercase tracking-[0.1em] text-neutral-400 transition hover:text-red-500">
          Excluir
        </button>
      </div>

      {modalAberto && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby={`excluir-produto-${id}`} className="w-full max-w-md border border-white/15 bg-neutral-950 p-6 shadow-2xl">
          <h2 id={`excluir-produto-${id}`} className="text-xl font-black uppercase">Excluir produto?</h2>
          <div className="mt-5 flex items-center gap-4 border border-white/10 bg-black p-3">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden bg-neutral-900">
              {imagemUrl ? <img src={imagemUrl} alt={nome} className="h-full w-full object-contain" /> : <span className="text-center text-[10px] font-bold uppercase text-neutral-500">Sem imagem</span>}
            </div>
            <p className="font-bold text-white">{nome}</p>
          </div>
          <p className="mt-5 text-sm leading-6 text-neutral-400">Tem certeza de que deseja excluir este produto do catálogo? Esta ação não pode ser desfeita.</p>
          {erro && <p role="alert" className="mt-4 text-sm font-bold text-red-400">{erro}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setModalAberto(false)} disabled={excluindo}
              className="border border-white/20 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] text-neutral-300 hover:border-white/50 disabled:opacity-50">
              Cancelar
            </button>
            <button type="button" onClick={excluir} disabled={excluindo}
              className="bg-red-700 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] hover:bg-red-800 disabled:opacity-50">
              {excluindo ? "Excluindo..." : "Sim, excluir"}
            </button>
          </div>
        </section>
      </div>}
    </>
  );
}
