import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import ImportadorCatalogo from "./ImportadorCatalogo";

export default async function ImportarCatalogoPage() {
  const senhaAdmin = process.env.ADMIN_PASSWORD;
  const databaseUrl = process.env.DATABASE_URL;
  if (!senhaAdmin || !databaseUrl) redirect("/admin");

  const cookieStore = await cookies();
  const tokenSalvo = cookieStore.get("rockaholic-admin")?.value;
  const tokenEsperado = crypto
    .createHash("sha256")
    .update(`${senhaAdmin}-rockaholic-admin`)
    .digest("hex");
  if (!tokenSalvo || tokenSalvo !== tokenEsperado) redirect("/admin");

  const sql = neon(databaseUrl);
  const produtos = await sql`SELECT nome, slug FROM produtos ORDER BY id DESC`;

  return (
    <main className="min-h-screen bg-black px-6 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin/produtos" className="text-xs font-black uppercase tracking-[0.15em] text-neutral-400 hover:text-white">
          ← Voltar para produtos
        </Link>
        <p className="mt-10 text-xs font-black uppercase tracking-[0.3em] text-red-600">Rock-a-Holic Store</p>
        <h1 className="mt-3 text-4xl font-black uppercase">Importar catálogo</h1>
        <p className="mt-3 max-w-3xl text-neutral-400">
          Selecione a pasta do catálogo. Organize as imagens em subpastas por banda; o nome do arquivo vira a referência do produto. Revise tudo antes de importar.
        </p>
        <ImportadorCatalogo produtosExistentes={produtos.map((p) => ({ nome: p.nome, slug: p.slug }))} />
      </div>
    </main>
  );
}
