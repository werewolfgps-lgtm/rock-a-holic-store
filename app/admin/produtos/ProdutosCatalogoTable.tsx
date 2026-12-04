"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ProdutoActions from "./ProdutoActions";
import { colecoes } from "@/lib/colecoes";

type Produto = {
  id: number;
  nome: string;
  slug: string;
  preco: number;
  descricao: string | null;
  categoria: string | null;
  imagem_url: string | null;
  imagens: string[] | null;
  modelagem: string | null;
  ativo: boolean;
  tamanhos: string[];
};
type Rascunho = {
  nome: string;
  slug: string;
  preco: string;
  descricao: string;
  categoria: string;
  ativo: boolean;
  fotoPrincipal: File | null;
  fotosAdicionais: File[];
};

export default function ProdutosCatalogoTable({ produtos }: { produtos: Produto[] }) {
  const router = useRouter();
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [modalEdicaoAberto, setModalEdicaoAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState("");
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [erroEdicao, setErroEdicao] = useState("");
  const [progressoEdicao, setProgressoEdicao] = useState("");
  const [rascunhos, setRascunhos] = useState<Record<number, Rascunho>>({});
  const [categoriaParaTodos, setCategoriaParaTodos] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [busca, setBusca] = useState("");
  const produtosVisiveis = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return produtos;
    return produtos.filter((produto) => `${produto.nome} ${produto.slug} ${produto.categoria || ""}`.toLocaleLowerCase("pt-BR").includes(termo));
  }, [busca, produtos]);
  const todosVisiveisSelecionados = produtosVisiveis.length > 0 && produtosVisiveis.every((produto) => selecionados.includes(produto.id));
  const produtosSelecionados = produtos.filter((produto) => selecionados.includes(produto.id));

  function alternarProduto(id: number) {
    setMensagem("");
    setSelecionados((atuais) => atuais.includes(id)
      ? atuais.filter((selecionado) => selecionado !== id)
      : [...atuais, id]);
  }

  function alternarTodos() {
    setMensagem("");
    if (todosVisiveisSelecionados) {
      setSelecionados((atuais) => atuais.filter((id) => !produtosVisiveis.some((produto) => produto.id === id)));
    } else {
      setSelecionados((atuais) => Array.from(new Set([...atuais, ...produtosVisiveis.map((produto) => produto.id)])));
    }
  }

  function abrirEdicaoEmMassa() {
    const iniciais: Record<number, Rascunho> = {};
    for (const produto of produtosSelecionados) {
      iniciais[produto.id] = {
        nome: produto.nome,
        slug: produto.slug,
        preco: String(produto.preco),
        descricao: produto.descricao || "",
        categoria: produto.categoria || "",
        ativo: produto.ativo,
        fotoPrincipal: null,
        fotosAdicionais: [],
      };
    }
    setRascunhos(iniciais);
    setCategoriaParaTodos("");
    setErroEdicao("");
    setProgressoEdicao("");
    setModalEdicaoAberto(true);
  }

  function atualizarRascunho(id: number, alteracao: Partial<Rascunho>) {
    setRascunhos((atuais) => ({ ...atuais, [id]: { ...atuais[id], ...alteracao } }));
  }

  async function salvarEdicoesEmMassa() {
    setSalvandoEdicao(true);
    setErroEdicao("");
    let atualizados = 0;
    const falhas: string[] = [];
    const idsComFalha: number[] = [];

    for (let index = 0; index < produtosSelecionados.length; index++) {
      const produto = produtosSelecionados[index];
      const rascunho = rascunhos[produto.id];
      setProgressoEdicao(`Salvando ${index + 1} de ${produtosSelecionados.length}: ${rascunho.nome}`);
      try {
        let imagemUrl = produto.imagem_url;
        if (rascunho.fotoPrincipal) {
          imagemUrl = await enviarImagem(rascunho.fotoPrincipal);
        }

        const imagens = Array.isArray(produto.imagens) ? [...produto.imagens] : [];
        for (const foto of rascunho.fotosAdicionais) {
          imagens.push(await enviarImagem(foto));
        }

        const resposta = await fetch(`/api/admin/produtos/${produto.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...rascunho,
            imagemUrl,
            imagens,
            modelagem: produto.modelagem,
            tamanhos: produto.tamanhos,
          }),
        });
        const resultado = await resposta.json();
        if (!resposta.ok) throw new Error(resultado.erro || "Falha ao atualizar.");
        atualizados++;
      } catch (error) {
        falhas.push(`${produto.nome}: ${error instanceof Error ? error.message : "erro desconhecido"}`);
        idsComFalha.push(produto.id);
      }
    }

    setSalvandoEdicao(false);
    setProgressoEdicao("");
    setErroEdicao(falhas.length
      ? `${atualizados} produto(s) atualizado(s). Falhas: ${falhas.join("; ")}`
      : "");
    setMensagem(falhas.length ? "" : `${atualizados} produto(s) atualizado(s).`);
    setSelecionados(idsComFalha);
    setModalEdicaoAberto(falhas.length > 0);
    router.refresh();
  }

  async function enviarImagem(arquivo: File) {
    const formData = new FormData();
    formData.append("arquivo", arquivo);
    const resposta = await fetch("/api/admin/produtos/upload", { method: "POST", body: formData });
    const resultado = await resposta.json();
    if (!resposta.ok || !resultado.url) {
      throw new Error(resultado.erro || `Falha ao enviar ${arquivo.name}.`);
    }
    return resultado.url as string;
  }

  async function excluirSelecionados() {
    if (produtosSelecionados.length === 0) return;
    setExcluindo(true);
    setErro("");
    try {
      const resposta = await fetch("/api/admin/produtos/excluir-em-massa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: produtosSelecionados.map((produto) => produto.id) }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok) throw new Error(resultado.erro || "Não foi possível excluir os produtos.");
      setMensagem(`${resultado.excluidos} produto(s) excluído(s).`);
      setSelecionados([]);
      setModalAberto(false);
      router.refresh();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível excluir os produtos.");
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-64 flex-1 flex-wrap items-center gap-4">
          <p aria-live="polite" className="text-sm text-neutral-400">
            {mensagem || (selecionados.length ? `${selecionados.length} produto(s) selecionado(s)` : "Selecione produtos para editar ou excluir em massa.")}
          </p>
          <input value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar nome, pasta ou coleção..." aria-label="Buscar produtos" className="min-w-60 flex-1 border border-white/15 bg-neutral-950 px-4 py-3 text-sm outline-none focus:border-red-700" />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={abrirEdicaoEmMassa} disabled={selecionados.length === 0}
            className="border border-white/25 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] text-neutral-200 transition hover:border-white/50 disabled:cursor-not-allowed disabled:opacity-40">
            Editar selecionados ({selecionados.length})
          </button>
          <button type="button" onClick={() => { setErro(""); setModalAberto(true); }} disabled={selecionados.length === 0}
            className="border border-red-700 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] text-red-400 transition hover:bg-red-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
            Excluir selecionados ({selecionados.length})
          </button>
        </div>
      </div>

      {erro && !modalAberto && <p role="alert" className="mt-3 text-sm font-bold text-red-400">{erro}</p>}

      <div className="mt-3 overflow-x-auto border border-white/10">
        <table className="w-full min-w-[1060px] text-left text-sm">
          <thead className="bg-neutral-950 text-xs uppercase tracking-[0.1em] text-neutral-500">
            <tr>
              <th className="px-5 py-4">
                <input type="checkbox" aria-label="Selecionar todos os produtos visíveis" checked={todosVisiveisSelecionados} onChange={alternarTodos} />
              </th>
              <th className="px-5 py-4">ID</th>
              <th className="px-5 py-4">Produto</th>
              <th className="px-5 py-4">Coleção</th>
              <th className="px-5 py-4">Preço</th>
              <th className="px-5 py-4">Tamanhos</th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {produtos.length === 0 ? (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-neutral-500">Nenhum produto cadastrado ainda.</td></tr>
            ) : produtosVisiveis.length === 0 ? (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-neutral-500">Nenhum produto encontrado.</td></tr>
            ) : produtosVisiveis.map((produto) => (
              <tr key={produto.id} className="border-t border-white/10 bg-black">
                <td className="px-5 py-5">
                  <input type="checkbox" aria-label={`Selecionar ${produto.nome}`} checked={selecionados.includes(produto.id)} onChange={() => alternarProduto(produto.id)} />
                </td>
                <td className="px-5 py-5 font-black">#{produto.id}</td>
                <td className="px-5 py-5">
                  <div className="flex items-center gap-4">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-white/10 bg-neutral-950">
                      {produto.imagem_url ? <img src={produto.imagem_url} alt={produto.nome} className="h-full w-full object-contain" /> : <span className="px-2 text-center text-[10px] font-bold uppercase text-neutral-600">Sem imagem</span>}
                    </div>
                    <div><p className="font-black text-white">{produto.nome}</p><p className="mt-1 text-xs text-neutral-500">{produto.slug}</p></div>
                  </div>
                </td>
                <td className="px-5 py-5 text-xs font-bold uppercase text-neutral-400">{produto.categoria || "Sem coleção"}</td>
                <td className="px-5 py-5 font-bold text-[#e7cfaa]">{Number(produto.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                <td className="px-5 py-5 text-neutral-300">{produto.tamanhos?.join(", ")}</td>
                <td className="px-5 py-5"><span className={`text-xs font-black uppercase ${produto.ativo ? "text-green-500" : "text-neutral-600"}`}>{produto.ativo ? "Ativo" : "Inativo"}</span></td>
                <td className="px-5 py-5"><ProdutoActions id={produto.id} nome={produto.nome} imagemUrl={produto.imagem_url} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalAberto && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4">
        <section role="dialog" aria-modal="true" aria-labelledby="excluir-selecionados-titulo" className="w-full max-w-xl border border-white/15 bg-neutral-950 p-6 shadow-2xl">
          <h2 id="excluir-selecionados-titulo" className="text-xl font-black uppercase">Excluir {produtosSelecionados.length} produto(s)?</h2>
          <p className="mt-2 text-sm text-neutral-400">Confirme os produtos que serão removidos do catálogo:</p>
          <ul className="mt-5 max-h-72 space-y-2 overflow-y-auto">
            {produtosSelecionados.map((produto) => <li key={produto.id} className="flex items-center gap-3 border border-white/10 bg-black p-2">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden bg-neutral-900">
                {produto.imagem_url ? <img src={produto.imagem_url} alt={produto.nome} className="h-full w-full object-contain" /> : <span className="text-[9px] text-neutral-500">Sem imagem</span>}
              </div>
              <span className="text-sm font-bold">{produto.nome}</span>
            </li>)}
          </ul>
          <p className="mt-4 text-sm text-neutral-400">Esta ação não pode ser desfeita.</p>
          {erro && <p role="alert" className="mt-4 text-sm font-bold text-red-400">{erro}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setModalAberto(false)} disabled={excluindo} className="border border-white/20 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] text-neutral-300 hover:border-white/50 disabled:opacity-50">Cancelar</button>
            <button type="button" onClick={excluirSelecionados} disabled={excluindo} className="bg-red-700 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] hover:bg-red-800 disabled:opacity-50">{excluindo ? "Excluindo..." : "Sim, excluir selecionados"}</button>
          </div>
        </section>
      </div>}

      {modalEdicaoAberto && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4">
        <section role="dialog" aria-modal="true" aria-labelledby="editar-selecionados-titulo" className="w-full max-w-5xl border border-white/15 bg-neutral-950 p-6 shadow-2xl">
          <h2 id="editar-selecionados-titulo" className="text-xl font-black uppercase">Editar {produtosSelecionados.length} produto(s)</h2>
          <p className="mt-2 text-sm text-neutral-400">Edite cada produto e salve todas as alterações de uma vez.</p>
          <div className="mt-5 flex flex-wrap items-end gap-3 border border-white/10 bg-black p-4">
            <label className="min-w-56 flex-1 text-xs font-bold uppercase text-neutral-400">Aplicar coleção a todos os selecionados
              <select value={categoriaParaTodos} onChange={(event) => setCategoriaParaTodos(event.target.value)} className="mt-2 w-full border border-white/10 bg-neutral-950 px-3 py-3 text-sm font-normal normal-case text-white">
                <option value="">Escolha uma coleção</option>
                <option value="__sem_colecao__">Sem coleção</option>
                {colecoes.map((colecao) => <option key={colecao.slug} value={colecao.titulo}>{colecao.titulo}</option>)}
              </select>
            </label>
            <button type="button" disabled={!categoriaParaTodos} onClick={() => {
              setRascunhos((atuais) => {
                const novos = { ...atuais };
                for (const produto of produtosSelecionados) novos[produto.id] = { ...novos[produto.id], categoria: categoriaParaTodos === "__sem_colecao__" ? "" : categoriaParaTodos };
                return novos;
              });
            }} className="border border-white/20 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] hover:border-red-700 disabled:opacity-40">Aplicar a todos</button>
          </div>
          <div className="mt-5 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            {produtosSelecionados.map((produto) => {
              const rascunho = rascunhos[produto.id];
              if (!rascunho) return null;
              return <article key={produto.id} className="border border-white/10 bg-black p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden bg-neutral-900">
                    {produto.imagem_url ? <img src={produto.imagem_url} alt={produto.nome} className="h-full w-full object-contain" /> : <span className="text-[9px] text-neutral-500">Sem imagem</span>}
                  </div>
                  <p className="text-xs font-black uppercase text-neutral-400">#{produto.id} · {produto.nome}</p>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="text-xs font-bold uppercase text-neutral-400">Nome
                    <input value={rascunho.nome} onChange={(event) => atualizarRascunho(produto.id, { nome: event.target.value })} className="mt-2 w-full border border-white/10 bg-neutral-950 px-3 py-2 text-sm font-normal normal-case text-white" />
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400">Slug
                    <input value={rascunho.slug} onChange={(event) => atualizarRascunho(produto.id, { slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") })} className="mt-2 w-full border border-white/10 bg-neutral-950 px-3 py-2 text-sm font-normal normal-case text-white" />
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400">Preço
                    <input type="number" min="0.01" step="0.01" value={rascunho.preco} onChange={(event) => atualizarRascunho(produto.id, { preco: event.target.value })} className="mt-2 w-full border border-white/10 bg-neutral-950 px-3 py-2 text-sm font-normal normal-case text-white" />
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400">Coleção
                    <select value={rascunho.categoria} onChange={(event) => atualizarRascunho(produto.id, { categoria: event.target.value })} className="mt-2 w-full border border-white/10 bg-neutral-950 px-3 py-2 text-sm font-normal normal-case text-white">
                      <option value="">Sem coleção</option>
                      {colecoes.map((colecao) => <option key={colecao.slug} value={colecao.titulo}>{colecao.titulo}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 self-end pb-3 text-xs font-bold uppercase text-neutral-300">
                    <input type="checkbox" checked={rascunho.ativo} onChange={(event) => atualizarRascunho(produto.id, { ativo: event.target.checked })} /> Produto ativo na loja
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400 md:col-span-2">Descrição
                    <textarea value={rascunho.descricao} onChange={(event) => atualizarRascunho(produto.id, { descricao: event.target.value })} className="mt-2 min-h-20 w-full border border-white/10 bg-neutral-950 px-3 py-2 text-sm font-normal normal-case text-white" />
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400">Substituir foto principal
                    <input type="file" accept="image/*" onChange={(event) => atualizarRascunho(produto.id, { fotoPrincipal: event.target.files?.[0] || null })} className="mt-2 block w-full border border-white/10 bg-neutral-950 px-3 py-2 text-xs font-normal normal-case text-neutral-300" />
                    {rascunho.fotoPrincipal && <span className="mt-1 block truncate text-[11px] normal-case text-neutral-500">Nova foto: {rascunho.fotoPrincipal.name}</span>}
                  </label>
                  <label className="text-xs font-bold uppercase text-neutral-400">Anexar fotos adicionais / frente
                    <input type="file" accept="image/*" multiple onChange={(event) => {
                      const novasFotos = Array.from(event.target.files || []);
                      if (novasFotos.length) atualizarRascunho(produto.id, { fotosAdicionais: [...rascunho.fotosAdicionais, ...novasFotos] });
                      event.target.value = "";
                    }} className="mt-2 block w-full border border-white/10 bg-neutral-950 px-3 py-2 text-xs font-normal normal-case text-neutral-300" />
                    {rascunho.fotosAdicionais.length > 0 && <span className="mt-1 block text-[11px] normal-case text-neutral-500">{rascunho.fotosAdicionais.length} foto(s) nova(s) para anexar</span>}
                  </label>
                </div>
              </article>;
            })}
          </div>
          {erroEdicao && <p role="alert" className="mt-4 text-sm font-bold text-red-400">{erroEdicao}</p>}
          {progressoEdicao && <p aria-live="polite" className="mt-4 text-sm text-neutral-300">{progressoEdicao}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setModalEdicaoAberto(false)} disabled={salvandoEdicao} className="border border-white/20 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] text-neutral-300 hover:border-white/50 disabled:opacity-50">Cancelar</button>
            <button type="button" onClick={salvarEdicoesEmMassa} disabled={salvandoEdicao} className="bg-red-700 px-4 py-3 text-xs font-black uppercase tracking-[0.1em] hover:bg-red-800 disabled:opacity-50">{salvandoEdicao ? "Salvando..." : "Salvar alterações"}</button>
          </div>
        </section>
      </div>}
    </>
  );
}
