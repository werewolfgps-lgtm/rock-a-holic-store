import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { encontrarColecao } from "@/lib/colecoes";
import { nomeProdutoApresentacao } from "@/lib/nome-produto";

type Produto = {
  id: number;
  nome: string;
  slug: string;
  imagem_url: string | null;
  categoria: string | null;
  descricao: string | null;
};

export default async function ColecaoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const colecao = encontrarColecao(slug);
  if (!colecao) notFound();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL não configurada.");
  const sql = neon(databaseUrl);
  const produtos = await sql`
    SELECT id, nome, slug, imagem_url, categoria, descricao
    FROM produtos
    WHERE ativo = TRUE AND categoria = ${colecao.titulo}
    ORDER BY id DESC
  ` as Produto[];

  return (
    <main className="min-h-screen bg-black px-6 py-12 text-white">
      <div className="mx-auto max-w-7xl">
        <Link href="/#colecoes" className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 transition hover:text-red-500">← Voltar para coleções</Link>
        <p className="mt-10 text-xs font-black uppercase tracking-[0.3em] text-red-600">Coleção Rock-a-Holic</p>
        <h1 className="mt-3 text-4xl font-black uppercase sm:text-5xl">{colecao.titulo}</h1>
        <p className="mt-4 max-w-2xl text-neutral-400">{colecao.descricao}</p>

        {produtos.length === 0 ? (
          <p className="mt-10 border border-white/10 bg-neutral-950 p-8 text-center text-neutral-400">Ainda não há produtos nesta coleção. Atribua esta categoria aos produtos no painel administrativo.</p>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {produtos.map((produto) => <Link key={produto.id} href={`/produto/${produto.slug}`} className="group">
              <div className="relative aspect-[4/5] overflow-hidden bg-[#f2f2f2] p-3">
                <Image src={produto.imagem_url || "/logo/logo-principal.png"} alt={nomeProdutoApresentacao(produto.nome, produto.descricao)} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-contain p-1 transition duration-500 group-hover:scale-[1.02]" />
              </div>
              <p className="mt-4 text-xs font-bold uppercase tracking-widest text-red-500">{colecao.titulo}</p>
              <h2 className="mt-2 text-lg font-bold">{nomeProdutoApresentacao(produto.nome, produto.descricao)}</h2>
              <p className="mt-2 text-sm text-neutral-400">A partir de R$ 69,90</p>
            </Link>)}
          </div>
        )}
      </div>
    </main>
  );
}
