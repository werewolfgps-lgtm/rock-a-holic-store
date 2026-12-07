import Image from "next/image";
import HeroCarousel from "@/components/HeroCarousel";
import CartButton from "@/components/CartButton";
import FeaturedProductsCarousel from "@/components/FeaturedProductsCarousel";
import Link from "next/link";
import { neon } from "@neondatabase/serverless";
import { colecoes } from "@/lib/colecoes";
import ColecoesDestaque, { type ProdutoColecao } from "@/components/ColecoesDestaque";
import RockaholicClubSignup from "@/components/RockaholicClubSignup";

type Produto = {
  id: number;
  nome: string;
  categoria: string | null;
  preco: number;
  imagem_url: string | null;
  slug: string;
  descricao: string | null;
};

function nomeDaPasta(produto: ProdutoColecao) {
  return produto.descricao?.split(" — ")[0]?.trim() || produto.nome;
}

export default async function Home() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL não configurada.");
  }

  const sql = neon(databaseUrl);

  const produtos = (await sql`
    SELECT
      id,
      nome,
      categoria,
      preco,
      imagem_url,
      slug,
      descricao
    FROM produtos
    WHERE ativo = TRUE AND destaque = TRUE
    ORDER BY ordem_destaque ASC NULLS LAST, id DESC
    LIMIT 9
  `) as Produto[];

  const produtosDasColecoes = (await sql`
    SELECT id, nome, imagem_url, descricao, categoria
    FROM produtos
    WHERE ativo = TRUE
      AND imagem_url IS NOT NULL
      AND categoria IS NOT NULL
    ORDER BY nome ASC
  `) as ProdutoColecao[];

  const colecoesComProdutos = colecoes.map((colecao) => {
    const porPasta = new Map<string, ProdutoColecao[]>();
    for (const produto of produtosDasColecoes.filter((item) => item.categoria === colecao.titulo)) {
      const pasta = nomeDaPasta(produto);
      porPasta.set(pasta, [...(porPasta.get(pasta) || []), produto]);
    }

    const grupos = [...porPasta.values()];
    const imagens: ProdutoColecao[] = [];
    for (let rodada = 0; imagens.length < 6; rodada += 1) {
      let adicionouProduto = false;
      for (const grupo of grupos) {
        if (grupo[rodada]) {
          imagens.push(grupo[rodada]);
          adicionouProduto = true;
          if (imagens.length === 6) break;
        }
      }
      if (!adicionouProduto) break;
    }

    return { ...colecao, produtos: imagens };
  });

  return (
    <main className="min-h-screen bg-black text-white">
      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-black/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
<div className="flex items-center">
  <Image
    src="/logo/logo-principal.png"
    alt="Rock-a-Holic Store"
    width={210}
    height={180}
    priority
    className="h-auto w-[175px] sm:w-[200px]"
  />
</div>

         <nav className="hidden items-center gap-10 text-xs font-bold uppercase tracking-[0.15em] md:flex">
            <a className="transition hover:text-red-500" href="#">
              Início
            </a>
            <a className="transition hover:text-red-500" href="/loja">
              Loja
            </a>
            <a className="transition hover:text-red-500" href="#colecoes">
              Coleções
            </a>
            <a className="transition hover:text-red-500" href="#sobre">
              Sobre
            </a>
          </nav>
          <CartButton />
        </div>
      </header>

      {/* HERO */}
<HeroCarousel />

      {/* FRASE DA MARCA */}
      <section className="border-y border-white/10 bg-neutral-950">
        <div className="mx-auto max-w-7xl px-6 py-12 text-center">
          <p className="text-xl font-black uppercase tracking-wide sm:text-3xl">
            É atitude. <span className="text-red-600">É liberdade.</span> É
            identidade.
          </p>
        </div>
      </section>

      {/* PRODUTOS */}
      <section id="loja" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mb-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
              Destaques
            </p>
            <h2 className="mt-3 text-4xl font-black uppercase">
              DESTAQUES DA ROCK-A-HOLIC
            </h2>
          </div>
          <Link
            href="/loja"
            className="text-sm font-bold uppercase tracking-widest text-neutral-400 hover:text-white"
          >
            Ver toda a loja →
          </Link>
        </div>

        <FeaturedProductsCarousel produtos={produtos} />
      </section>

      {/* COLEÇÕES */}
      <section id="colecoes" className="bg-neutral-950">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            Escolha seu estilo
          </p>

          <h2 className="mt-3 text-4xl font-black uppercase">
            Nossas coleções
          </h2>

          <ColecoesDestaque colecoes={colecoesComProdutos} />
        </div>
      </section>

      {/* SOBRE */}
      <section className="mx-auto max-w-7xl px-6 pt-16 pb-28">
        <div id="sobre" className="grid scroll-mt-56 gap-12 md:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
              Sobre a marca
            </p>

            <h2 className="mt-4 text-4xl font-black uppercase sm:text-5xl">
              Somos
              <span className="block text-red-600">Rock-a-Holic.</span>
            </h2>
          </div>

          <div className="space-y-5 text-lg leading-8 text-neutral-400">
            <p>
              Para quem não apenas escuta rock. Para quem vive rock.
            </p>

            <p>
              A Rock-a-Holic Store nasceu para transformar essa paixão em
              identidade, criando camisetas que carregam música, atitude e
              personalidade.
            </p>

            <p className="font-bold text-white">
              Vista o som. Vista sua história.
            </p>
          </div>
        </div>
      </section>

      {/* NEWSLETTER */}
      <section className="border-y border-white/10 bg-red-700">
        <div className="mx-auto max-w-7xl px-6 py-16 text-center">
          <h2 className="text-3xl font-black uppercase sm:text-4xl">
            Entre para o Rock-a-Holic Club
          </h2>

          <p className="mx-auto mt-4 max-w-2xl text-red-100">
            Inscreva-se e, a cada 10 compras pagas feitas depois do cadastro, receba
            por e-mail um cupom de R$ 69,90 para usar na loja.*
          </p>

          <p className="mx-auto mt-2 max-w-2xl text-xs leading-5 text-red-200 sm:text-sm">
            *Use o mesmo e-mail da inscrição ao comprar. O frete e a diferença de
            preço de modelos como oversized ou moletom são pagos à parte.
          </p>

          <RockaholicClubSignup />
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-black">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-16 md:grid-cols-3">
          <div>
            <p className="text-xl font-black tracking-widest">
              ROCK-A-HOLIC
            </p>
            <p className="mt-4 text-sm text-neutral-500">
              É atitude. É liberdade. É identidade.
            </p>
          </div>

          <div>
            <p className="font-bold uppercase">Navegue</p>
            <div className="mt-4 space-y-2 text-sm text-neutral-500">
              <Link href="/loja" className="block transition hover:text-white">Loja</Link>
              <Link href="/#colecoes" className="block transition hover:text-white">Coleções</Link>
              <a href="#sobre" className="block transition hover:text-white">Sobre nós</a>
              <a href="https://wa.link/ffph6q" target="_blank" rel="noopener noreferrer" className="block transition hover:text-white">Contato</a>
            </div>
          </div>

          <div>
            <p className="font-bold uppercase">Siga a Rock-a-Holic</p>
            <div className="mt-4 space-y-2 text-sm text-neutral-500">
              <a href="https://www.instagram.com/rockaholic.store" target="_blank" rel="noopener noreferrer" className="block transition hover:text-white">Instagram</a>
              <a href="https://www.tiktok.com/@rockaholic.store" target="_blank" rel="noopener noreferrer" className="block transition hover:text-white">TikTok</a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 px-6 py-7 text-center text-xs text-neutral-600">
          © 2026 Rock-a-Holic Store. Todos os direitos reservados.
        </div>
      </footer>
    </main>
  );
}
