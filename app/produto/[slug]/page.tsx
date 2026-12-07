import ProductDetails from "@/components/ProductDetails";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { nomeProdutoApresentacao } from "@/lib/nome-produto";

type Produto = {
  id: number;
  nome: string;
  categoria: string | null;
  preco: number;
  imagem_url: string | null;
  imagens: string[] | null;
  slug: string;
  descricao: string | null;
  tamanhos: string[];
};

const produtos = [
  {
    nome: "Charlie Brown Jr.",
    categoria: "Bandas",
    preco: "R$ 69,90",
    imagem: "/produtos/cbjr.png",
    slug: "charlie-brown-jr",
    descricao:
      "Camiseta inspirada em uma das bandas mais marcantes do rock nacional.",
  },
  {
    nome: "Raimundos",
    categoria: "Rock Nacional",
    preco: "R$ 69,90",
    imagem: "/produtos/raimundos.png",
    slug: "raimundos",
    descricao:
      "Uma estampa com atitude para quem carrega o rock nacional no peito.",
  },
  {
    nome: "Guns N' Roses",
    categoria: "Rock Internacional",
    preco: "R$ 69,90",
    imagem: "/produtos/gnr.png",
    slug: "guns-n-roses",
    descricao:
      "Camiseta para fãs de um dos maiores nomes do hard rock mundial.",
  },
  {
    nome: "Kiss",
    categoria: "Rock Internacional",
    preco: "R$ 69,90",
    imagem: "/produtos/kiss.png",
    slug: "kiss",
    descricao:
      "Uma peça inspirada na estética e na atitude inconfundível do Kiss.",
  },
];

type ProductPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function ProductPage({
  params,
}: ProductPageProps) {
const { slug } = await params;

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL não configurada.");
}

const sql = neon(databaseUrl);

const resultado = await sql`
  SELECT
    id,
    nome,
    categoria,
    preco,
    imagem_url,
    imagens,
    slug,
    descricao,
    tamanhos
  FROM produtos
  WHERE slug = ${slug}
    AND ativo = TRUE
  LIMIT 1
`;

if (resultado.length === 0) {
  notFound();
}

const produto = resultado[0] as Produto;
const nomeApresentacao = nomeProdutoApresentacao(produto.nome, produto.descricao);
const imagensGaleria = [produto.imagem_url, ...(Array.isArray(produto.imagens) ? produto.imagens : [])]
  .filter((imagem): imagem is string => Boolean(imagem));

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Link
          href="/"
          className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 transition hover:text-red-500"
        >
          ← Voltar para a loja
        </Link>

        <div className="mt-10 grid gap-12 lg:grid-cols-2">
          {/* IMAGEM */}
          <div className={`grid gap-4 ${imagensGaleria.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {(imagensGaleria.length ? imagensGaleria : ["/logo/logo-principal.png"]).map((imagem, index) => (
              <div key={`${imagem}-${index}`} className="relative aspect-square overflow-hidden bg-[#f2f2f2]">
                <Image
                  src={imagem}
                  alt={`${nomeApresentacao} — ${index === 0 ? "costas" : index === 1 ? "frente" : `foto ${index + 1}`}`}
                  fill
                  priority={index === 0}
                  className="object-contain p-4"
                />
                {imagensGaleria.length > 1 && <span className="absolute bottom-3 left-3 bg-black/80 px-3 py-2 text-[10px] font-black uppercase tracking-[0.15em] text-white">
                  {index === 0 ? "Costas" : index === 1 ? "Frente" : `Foto ${index + 1}`}
                </span>}
              </div>
            ))}
          </div>

          {/* INFORMAÇÕES */}
          <div className="flex flex-col justify-center">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-red-600">
              {produto.categoria}
            </p>

            <h1 className="mt-4 text-4xl font-black uppercase sm:text-5xl">
              {nomeApresentacao}
            </h1>

            <p className="mt-6 text-lg font-bold text-[#e7cfaa]">
              A partir de R$ 69,90 · escolha o modelo da peça
            </p>

            <p className="mt-7 max-w-xl leading-8 text-neutral-400">
              {produto.descricao}
            </p>

            {/* TAMANHOS */}
            <ProductDetails
               nome={nomeApresentacao}
             imagem={
            produto.imagem_url ||
             "/logo/logo-principal.png"
              }
             slug={produto.slug}
             />

            {/* DETALHES */}
            <div className="mt-10 border-t border-white/10 pt-7">
              <div className="space-y-3 text-sm text-neutral-400">
                <p>• Camiseta masculina ou feminina, oversized ou moletom</p>
                <p>• Estampa em alta definição</p>
                <p>• Tamanhos disponíveis variam conforme o modelo</p>
                <p>• Produto Rock-a-Holic Store</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
