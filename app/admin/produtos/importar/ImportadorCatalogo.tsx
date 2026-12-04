"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { colecoes } from "@/lib/colecoes";

type ProdutoImportado = {
  key: string;
  nome: string;
  slug: string;
  banda: string;
  referencia: string;
  categoria: string;
  files: File[];
  incluir: boolean;
};
type Existente = { nome: string; slug: string };

const tamanhosMasculinos = ["P", "M", "G", "GG", "G1", "G2", "G3", "G4"];

function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function obterBandaEReferencia(file: File) {
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const partes = path.split("/").filter(Boolean);
  const banda = partes.length > 1 ? partes[partes.length - 2] : "Rock";
  const referencia = file.name.replace(/\.[^.]+$/, "").trim();
  return { banda, referencia };
}

function obterCategoria(file: File) {
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const pastas = path.split("/").slice(1, -1).map(slugify);
  if (pastas.some((pasta) => pasta === "academia" || pasta === "rock-a-holic")) return "Autorais";
  if (pastas.some((pasta) => pasta === "turnes" || pasta.includes("turnes"))) return "Camisetas de turnês";
  if (pastas.some((pasta) => ["anime", "animes", "game", "games"].includes(pasta) || pasta === "animes-e-games")) return "Animes e Games";
  return "Rock Classics";
}

export default function ImportadorCatalogo({ produtosExistentes }: { produtosExistentes: Existente[] }) {
  const router = useRouter();
  const [produtos, setProdutos] = useState<ProdutoImportado[]>([]);
  const [erro, setErro] = useState("");
  const [progresso, setProgresso] = useState("");
  const [importando, setImportando] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string[]>>({});
  const [imagensDtfIgnoradas, setImagensDtfIgnoradas] = useState(0);
  const previewsRef = useRef<string[]>([]);

  useEffect(() => () => {
    previewsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function criarPreview(file: File) {
    const url = URL.createObjectURL(file);
    previewsRef.current.push(url);
    return url;
  }

  function selecionarPasta(event: ChangeEvent<HTMLInputElement>) {
    const imagensSelecionadas = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"));
    const files = imagensSelecionadas.filter((file) => {
      const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const pastas = path.split("/").slice(0, -1);
      return !pastas.some((pasta) => pasta.trim().toLocaleUpperCase("pt-BR") === "DTF");
    });
    const dtfIgnoradas = imagensSelecionadas.length - files.length;
    setImagensDtfIgnoradas(dtfIgnoradas);
    previewsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewsRef.current = [];
    const agrupados = new Map<string, ProdutoImportado>();
    const novasPreviews: Record<string, string[]> = {};
    for (const file of files) {
      const { banda, referencia } = obterBandaEReferencia(file);
      const categoria = obterCategoria(file);
      const slug = slugify(`${banda}-${referencia}`);
      if (!slug) continue;
      const atual = agrupados.get(slug);
      if (atual) {
        atual.files.push(file);
        novasPreviews[slug].push(criarPreview(file));
      } else {
        agrupados.set(slug, {
          key: slug, nome: `${banda} ${referencia}`, slug, banda, referencia, categoria, files: [file],
          incluir: true,
        });
        novasPreviews[slug] = [criarPreview(file)];
      }
    }
    setPreviews(novasPreviews);
    setProdutos(Array.from(agrupados.values()));
    setErro(files.length || dtfIgnoradas > 0 ? "" : "Não encontrei imagens na pasta selecionada.");
    setProgresso("");
    event.target.value = "";
  }

  const diagnosticos = useMemo(() => produtos.map((produto) => {
    const slugDuplicado = produtosExistentes.some((p) => p.slug.toLowerCase() === produto.slug.toLowerCase());
    const nomeBandaExistente = produtosExistentes.filter((p) => slugify(p.nome).includes(slugify(produto.banda)) || slugify(p.slug).includes(slugify(produto.banda)));
    const conflito = slugDuplicado ? "Já existe um produto com este slug." : "";
    const possiveis = nomeBandaExistente.filter((p) => p.slug.toLowerCase() !== produto.slug.toLowerCase());
    return { conflito, possiveis };
  }), [produtos, produtosExistentes]);

  function atualizar(key: string, patch: Partial<ProdutoImportado>) {
    setProdutos((atuais) => atuais.map((p) => p.key === key ? { ...p, ...patch } : p));
  }

  async function importar() {
    const paraImportar = produtos.filter((p, i) => p.incluir && !diagnosticos[i].conflito);
    if (!paraImportar.length) { setErro("Marque ao menos um produto sem conflito de slug."); return; }
    const invalido = paraImportar.find((p) => !p.nome.trim() || !p.slug.trim());
    if (invalido) { setErro(`Revise nome, slug e tamanhos de ${invalido.nome}.`); return; }
    setImportando(true); setErro("");
    let concluidos = 0;
    const falhas: string[] = [];
    for (const produto of paraImportar) {
      setProgresso(`Importando ${concluidos + 1} de ${paraImportar.length}: ${produto.nome}`);
      try {
        const urls: string[] = [];
        for (const file of produto.files) {
          const form = new FormData(); form.append("arquivo", file);
          const upload = await fetch("/api/admin/produtos/upload", { method: "POST", body: form });
          const uploaded = await upload.json();
          if (!upload.ok) throw new Error(uploaded.erro || "Falha no envio da imagem.");
          urls.push(uploaded.url);
        }
        const resposta = await fetch("/api/admin/produtos", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nome: produto.nome, slug: produto.slug, categoria: produto.categoria, preco: 69.9,
            descricao: `${produto.banda} — ${produto.referencia}`, imagemUrl: urls[0], imagens: urls.slice(1),
            modelagem: "masculina", tamanhos: tamanhosMasculinos, ativo: true }),
        });
        const resultado = await resposta.json();
        if (!resposta.ok) throw new Error(resultado.erro || "Falha ao cadastrar produto.");
        concluidos++;
      } catch (e) {
        falhas.push(`${produto.nome}: ${e instanceof Error ? e.message : "erro desconhecido"}`);
      }
    }
    setImportando(false);
    setProgresso(`Importados ${concluidos} de ${paraImportar.length}.`);
    if (falhas.length) setErro(`Falhas: ${falhas.join("; ")}`);
    else { router.refresh(); }
  }

  return (
    <section className="mt-8">
      <label className="block border border-dashed border-white/20 bg-neutral-950 p-6">
        <span className="text-xs font-black uppercase tracking-[0.15em] text-neutral-300">Pasta do catálogo</span>
        <input type="file" accept="image/*" multiple onChange={selecionarPasta}
          {...{ webkitdirectory: "true", directory: "true" }}
          className="mt-4 block w-full text-sm text-neutral-400" />
        <span className="mt-3 block text-xs text-neutral-500">Estrutura esperada: pasta principal / banda / arquivos de imagem (ex.: MET01.jpg).</span>
      </label>

      {produtos.length > 0 && <>
        {imagensDtfIgnoradas > 0 && <p className="mt-5 text-sm text-amber-300">{imagensDtfIgnoradas} imagem(ns) ignorada(s) dentro de pasta(s) DTF.</p>}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">{produtos.length} produto(s) reconhecido(s) em {produtos.reduce((n, p) => n + p.files.length, 0)} imagem(ns)</p>
          <button type="button" onClick={importar} disabled={importando || !produtos.some((p, i) => p.incluir && !diagnosticos[i].conflito)}
            className="bg-red-700 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] hover:bg-red-800 disabled:opacity-50">
            {importando ? "Importando..." : "Importar selecionados"}
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {produtos.map((produto, index) => {
            const diagnostico = diagnosticos[index];
            return <article key={produto.key} className="border border-white/10 bg-neutral-950 p-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="flex gap-2 overflow-x-auto">{(previews[produto.key] || []).slice(0, 4).map((preview, i) => <img key={`${produto.key}-${i}`} src={preview} alt={produto.files[i]?.name || produto.nome} className="h-20 w-20 object-contain bg-black" />)}</div>
                <div className="min-w-48 flex-1">
                  <label className="flex items-center gap-2 text-xs font-bold uppercase"><input type="checkbox" checked={produto.incluir} onChange={(e) => atualizar(produto.key, { incluir: e.target.checked })} /> Incluir</label>
          <p className="mt-2 text-xs text-neutral-500">{produto.files.length} imagem(ns) · {produto.banda} / {produto.referencia}</p>
          <p className="mt-2 text-xs text-neutral-400">O cliente escolhe o modelo da peça, o tamanho e o preço na página deste produto.</p>
                  <label className="mt-3 block text-xs font-bold uppercase tracking-[0.1em] text-neutral-300">
                    Adicionar foto da frente (opcional)
                    <input type="file" accept="image/*" className="mt-2 block w-full text-xs normal-case text-neutral-500"
                      onChange={(event) => {
                        const arquivo = event.target.files?.[0];
                        if (arquivo) {
                          atualizar(produto.key, { files: [...produto.files, arquivo] });
                          const preview = criarPreview(arquivo);
                          setPreviews((atuais) => ({ ...atuais, [produto.key]: [...(atuais[produto.key] || []), preview] }));
                        }
                        event.target.value = "";
                      }} />
                  </label>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input aria-label="Nome do produto" value={produto.nome} onChange={(e) => atualizar(produto.key, { nome: e.target.value })} className="border border-white/10 bg-black px-3 py-2" />
                    <input aria-label="Slug" value={produto.slug} onChange={(e) => atualizar(produto.key, { slug: slugify(e.target.value) })} className="border border-white/10 bg-black px-3 py-2" />
                  </div>
                  <label className="mt-3 block text-xs font-bold uppercase text-neutral-400">Coleção
                    <select value={produto.categoria} onChange={(event) => atualizar(produto.key, { categoria: event.target.value })} className="mt-2 w-full border border-white/10 bg-black px-3 py-2 text-sm font-normal normal-case text-white">
                      {colecoes.map((colecao) => <option key={colecao.slug} value={colecao.titulo}>{colecao.titulo}</option>)}
                    </select>
                  </label>
                  {diagnostico.conflito && <p className="mt-3 text-sm font-bold text-red-400">Conflito: {diagnostico.conflito} Este item não poderá ser importado até alterar o slug.</p>}
                  {!diagnostico.conflito && diagnostico.possiveis.length > 0 && <p className="mt-3 text-sm text-amber-300">Confira: já há produto(s) desta banda no catálogo: {diagnostico.possiveis.map((p) => p.nome).join(", ")}</p>}
                </div>
              </div>
            </article>;
          })}
        </div>
      </>}
      {produtos.length === 0 && imagensDtfIgnoradas > 0 && <p className="mt-5 text-sm text-amber-300">As {imagensDtfIgnoradas} imagens selecionadas estão dentro de pastas DTF e foram ignoradas.</p>}
      {progresso && <p aria-live="polite" className="mt-5 text-sm text-neutral-300">{progresso}</p>}
      {erro && <p role="alert" className="mt-4 text-sm font-bold text-red-400">{erro}</p>}
    </section>
  );
}
