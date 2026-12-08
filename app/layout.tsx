
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import "./globals.css";

import CartButton from "@/components/CartButton";
import MiniCarrinho from "@/components/MiniCarrinho";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Rock-a-Holic Store",
  description: "É Atitude, É liberdade, É identidade.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-50 border-b border-white/10 bg-black/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
            <Link
              href="/"
              aria-label="Voltar para a página inicial"
              className="flex items-center"
            >
              <Image
                src="/logo/logo-principal.png"
                alt="Rock-a-Holic Store"
                width={210}
                height={180}
                priority
                className="h-auto w-[175px] sm:w-[200px]"
              />
            </Link>

            <nav className="hidden items-center gap-10 text-xs font-bold uppercase tracking-[0.15em] text-white md:flex">
              <Link className="transition hover:text-red-500" href="/loja">
                Loja
              </Link>
              <Link className="transition hover:text-red-500" href="/#colecoes">
                Coleções
              </Link>
              <Link className="transition hover:text-red-500" href="/#sobre">
                Sobre
              </Link>
            </nav>

            <CartButton />
          </div>
        </header>

        {children}

        <MiniCarrinho />
      </body>
    </html>
  );
}
