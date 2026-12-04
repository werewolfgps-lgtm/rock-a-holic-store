import { NextRequest, NextResponse } from "next/server";
import { getMelhorEnvioToken } from "../token";
import { melhorEnvioApiBaseUrl } from "@/lib/melhor-envio";

export async function POST(request: NextRequest) {
  try {
    const { cepDestino, quantidade = 1 } = await request.json();

    if (!cepDestino) {
      return NextResponse.json(
        { erro: "CEP de destino não informado." },
        { status: 400 }
      );
    }

    const cepLimpo = String(cepDestino).replace(/\D/g, "");

    if (cepLimpo.length !== 8) {
      return NextResponse.json(
        { erro: "CEP de destino inválido." },
        { status: 400 }
      );
    }

    const quantidadeItens = Math.max(1, Number(quantidade) || 1);

    const pesoTotal = 0.3 * quantidadeItens;

    // embalagem-base de 30 x 20 cm
    // aumenta a altura conforme entram mais camisetas
    const alturaPacote = 4 + (quantidadeItens - 1) * 2;

    const token = await getMelhorEnvioToken();

    const resposta = await fetch(
      `${melhorEnvioApiBaseUrl}/api/v2/me/shipment/calculate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "Rock-a-Holic Store (edsonrodrigues400@hotmail.com)",
        },
        body: JSON.stringify({
          from: {
            postal_code: "88160648",
          },
          to: {
            postal_code: cepLimpo,
          },
          package: {
            height: alturaPacote,
            width: 20,
            length: 30,
            weight: pesoTotal,
          },
        }),
      }
    );

    const dados = await resposta.json();

    if (!resposta.ok) {
      console.error("Erro ao calcular frete no Melhor Envio:", dados);

      return NextResponse.json(
        {
          erro: "Não foi possível calcular o frete.",
        },
        { status: resposta.status }
      );
    }

    return NextResponse.json({
      sucesso: true,
      fretes: dados,
    });
  } catch (error) {
    console.error("Erro interno no cálculo de frete:", error);

    const mensagem = error instanceof Error ? error.message : "";
    const precisaReautorizar =
      mensagem.includes("renovar o token") ||
      mensagem.includes("Nenhum token do Melhor Envio encontrado");

    if (precisaReautorizar) {
      const redirectUri = process.env.MELHOR_ENVIO_REDIRECT_URI;
      const urlAutorizacao = redirectUri
        ? new URL("/api/melhor-envio/authorize", new URL(redirectUri).origin).toString()
        : null;

      return NextResponse.json(
        {
          erro: "A conexão com o Melhor Envio expirou. Reconecte sua conta para calcular o frete.",
          urlAutorizacao,
        },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        erro: "Erro interno ao calcular o frete.",
      },
      { status: 500 }
    );
  }
}
