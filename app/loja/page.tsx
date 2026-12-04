import { neon } from "@neondatabase/serverless";
import CatalogoLoja, { type ProdutoLoja } from "@/components/CatalogoLoja";

export default async function LojaPage() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL não configurada.");

  const sql = neon(databaseUrl);
  const produtos = (await sql`
    SELECT id, nome, slug, preco, imagem_url, descricao, categoria
    FROM produtos
    WHERE ativo = TRUE
  `) as ProdutoLoja[];

  return <CatalogoLoja produtos={produtos} />;
}
