import { neon } from "@neondatabase/serverless";
import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminNav from "../AdminNav";
import GerenciarDestaques from "./GerenciarDestaques";

type ProdutoDestaque = {
  id: number;
  nome: string;
  slug: string;
  imagem_url: string | null;
  preco: number;
  destaque: boolean;
  ordem_destaque: number | null;
};

export default async function AdminDestaquesPage() {
  const senhaAdmin = process.env.ADMIN_PASSWORD;
  const databaseUrl = process.env.DATABASE_URL;
  if (!senhaAdmin || !databaseUrl) redirect("/admin");

  const cookieStore = await cookies();
  const tokenSalvo = cookieStore.get("rockaholic-admin")?.value;
  const tokenEsperado = crypto.createHash("sha256")
    .update(`${senhaAdmin}-rockaholic-admin`)
    .digest("hex");
  if (!tokenSalvo || tokenSalvo !== tokenEsperado) redirect("/admin");

  const sql = neon(databaseUrl);
  const produtos = await sql`
    SELECT id, nome, slug, imagem_url, preco, destaque, ordem_destaque
    FROM produtos
    WHERE ativo = TRUE
    ORDER BY destaque DESC, ordem_destaque ASC NULLS LAST, id DESC
  ` as ProdutoDestaque[];

  return (
    <main className="min-h-screen bg-black px-6 py-12 text-white">
      <AdminNav />
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-black uppercase tracking-[0.3em] text-red-600">Rock-a-Holic Store</p>
        <h1 className="mt-3 text-4xl font-black uppercase">Destaques da página inicial</h1>
        <p className="mt-3 max-w-3xl text-neutral-400">
          Escolha até nove produtos ativos e organize a ordem em que aparecem no carrossel da loja.
        </p>
        <GerenciarDestaques produtos={produtos} />
      </div>
    </main>
  );
}
