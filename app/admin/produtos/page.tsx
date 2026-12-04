import { neon } from "@neondatabase/serverless";
import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "../LogoutButton";
import AdminNav from "../AdminNav";
import ProdutosCatalogoTable from "./ProdutosCatalogoTable";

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
  created_at: string;
};

export default async function AdminProdutosPage() {
  const senhaAdmin = process.env.ADMIN_PASSWORD;

  if (!senhaAdmin) {
    redirect("/admin");
  }

  const cookieStore = await cookies();
  const tokenSalvo =
    cookieStore.get("rockaholic-admin")?.value;

  const tokenEsperado = crypto
    .createHash("sha256")
    .update(`${senhaAdmin}-rockaholic-admin`)
    .digest("hex");

  if (!tokenSalvo || tokenSalvo !== tokenEsperado) {
    redirect("/admin");
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    return (
      <main className="min-h-screen bg-black p-8 text-white">
        Banco de dados não configurado.
              </main>
    );
  }

  const sql = neon(databaseUrl);

  const produtos = (await sql`
    SELECT
      id,
      nome,
      slug,
      preco,
      descricao,
      categoria,
      imagem_url,
      imagens,
      modelagem,
      ativo,
      tamanhos,
      created_at
    FROM produtos
    ORDER BY id DESC
  `) as Produto[];

  return (
    <main className="min-h-screen bg-black px-6 py-12 text-white">
      <AdminNav />
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-red-600">
              Rock-a-Holic Store
            </p>

            <h1 className="mt-3 text-4xl font-black uppercase">
              Produtos
            </h1>

            <p className="mt-3 text-neutral-500">
              {produtos.length} produto(s) cadastrado(s)
            </p>
          </div>

          <div className="flex gap-3">
            <Link
              href="/admin/destaques"
              className="border border-white/20 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] transition hover:border-red-700 hover:text-white"
            >
              Escolher destaques
            </Link>
            <Link
              href="/admin/produtos/importar"
              className="border border-white/20 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] transition hover:border-red-700 hover:text-white"
            >
              Importar catálogo
            </Link>
            
            <Link
              href="/admin/produtos/novo"
              className="bg-red-700 px-5 py-3 text-xs font-black uppercase tracking-[0.1em] transition hover:bg-red-800"
            >
              + Novo produto
            </Link>

            <LogoutButton />
          </div>
        </div>

        <ProdutosCatalogoTable produtos={produtos} />
      </div>
    </main>
  );
}
