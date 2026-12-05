"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function EtiquetaPedido({
  pedidoId,
  statusPagamento,
  freteId,
  statusEtiqueta,
  etiquetaId,
}: {
  pedidoId: number;
  statusPagamento: string;
  freteId: string | null;
  statusEtiqueta: string | null;
  etiquetaId: string | null;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [tipoDocumento, setTipoDocumento] = useState<"nfe" | "dce">("nfe");
  const [chaveDocumento, setChaveDocumento] = useState("");
  const [confirmouCompra, setConfirmouCompra] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [urlImpressao, setUrlImpressao] = useState("");

  const podeGerar = statusPagamento === "processed" && Boolean(freteId) && freteId !== "retirada-local";
  const jaGerada = ["generated", "received", "posted", "delivered"].includes(statusEtiqueta || "");

  async function comprarEtiqueta() {
    if (!jaGerada && (!confirmouCompra || !chaveDocumento.trim())) {
      setErro("Informe a chave do documento e confirme a compra da etiqueta.");
      return;
    }
    try {
      setProcessando(true);
      setErro("");
      setAviso("");
      setUrlImpressao("");
      const response = await fetch(`/api/admin/pedidos/${pedidoId}/etiqueta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jaGerada ? { action: "print" } : { tipoDocumento, chaveDocumento }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.erro || "Não foi possível gerar a etiqueta.");
      if (result.printUrl) setUrlImpressao(result.printUrl);
      if (result.aviso) setAviso(result.aviso);
      else setAviso(`Etiqueta ${result.status === "generated" ? "gerada" : "processada"} no Melhor Envio.`);
      router.refresh();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível gerar a etiqueta.");
    } finally {
      setProcessando(false);
    }
  }

  if (!podeGerar) return null;

  return (
    <section className="mt-6 border border-white/10 bg-neutral-950 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-black uppercase">Etiqueta e rastreio</h2>
          <p className="mt-2 text-sm text-neutral-500">
            {etiquetaId
              ? `Etiqueta Melhor Envio: ${etiquetaId} · Status: ${statusEtiqueta || "em processamento"}`
              : "A etiqueta será comprada com o saldo da conta Melhor Envio."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAberto((value) => !value)}
          className="border border-red-700 px-5 py-3 text-xs font-black uppercase tracking-[0.12em] text-red-500 transition hover:bg-red-700 hover:text-white"
        >
          {aberto ? "Fechar" : jaGerada ? "Imprimir etiqueta" : etiquetaId ? "Continuar etiqueta" : "Gerar etiqueta"}
        </button>
      </div>

      {aberto && (
        <div className="mt-6 space-y-4 border-t border-white/10 pt-5">
          {!jaGerada && <label className="block text-xs font-bold uppercase tracking-[0.12em] text-neutral-400">
            Documento do envio
            <select
              value={tipoDocumento}
              onChange={(event) => setTipoDocumento(event.target.value as "nfe" | "dce")}
              className="mt-2 w-full border border-white/10 bg-black px-4 py-3 text-sm text-white outline-none focus:border-red-700"
            >
              <option value="nfe">Nota Fiscal (NF-e)</option>
              <option value="dce">Declaração de Conteúdo eletrônica (DC-e)</option>
            </select>
          </label>}

          {!jaGerada && <label className="block text-xs font-bold uppercase tracking-[0.12em] text-neutral-400">
            Chave do documento
            <input
              type="text"
              value={chaveDocumento}
              onChange={(event) => setChaveDocumento(event.target.value)}
              autoComplete="off"
              className="mt-2 w-full border border-white/10 bg-black px-4 py-3 text-sm text-white outline-none focus:border-red-700"
              placeholder="Cole a chave da NF-e ou DC-e"
            />
          </label>}

          {!jaGerada && <label className="flex gap-3 text-sm text-neutral-300">
            <input
              type="checkbox"
              checked={confirmouCompra}
              onChange={(event) => setConfirmouCompra(event.target.checked)}
              className="mt-1 accent-red-700"
            />
            Confirmo a compra da etiqueta, que poderá debitar o saldo da conta Melhor Envio.
          </label>}

          <button
            type="button"
            disabled={processando || (!jaGerada && (!confirmouCompra || !chaveDocumento.trim()))}
            onClick={comprarEtiqueta}
            className="bg-red-700 px-5 py-3 text-xs font-black uppercase tracking-[0.12em] transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processando ? "Processando etiqueta..." : jaGerada ? "Obter link de impressão" : "Confirmar e gerar etiqueta"}
          </button>

          {urlImpressao && (
            <a href={urlImpressao} target="_blank" rel="noreferrer" className="block text-sm text-red-500 underline">
              Abrir etiqueta para impressão
            </a>
          )}
          {aviso && <p className="text-sm text-green-500">{aviso}</p>}
          {erro && <p className="text-sm text-red-500">{erro}</p>}
        </div>
      )}
    </section>
  );
}
