import { NextRequest, NextResponse } from "next/server";
import { inscreverNoClub, normalizarEmailClub } from "@/lib/rockaholic-club";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizarEmailClub(body.email);

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      body.consentimento !== true
    ) {
      return NextResponse.json(
        { erro: "Informe um e-mail válido e aceite entrar para o Rock-a-Holic Club." },
        { status: 400 }
      );
    }

    const resultado = await inscreverNoClub(email);
    return NextResponse.json({
      sucesso: true,
      jaInscrito: !resultado.novo,
      mensagem: resultado.novo
        ? "Inscrição feita! A partir de agora, suas compras pagas contam para a recompensa."
        : "Este e-mail já participa do clube. A contagem continua desde a primeira inscrição.",
    });
  } catch (error) {
    console.error("Erro ao inscrever no Rock-a-Holic Club:", error);
    return NextResponse.json(
      { erro: "Não foi possível concluir a inscrição agora." },
      { status: 500 }
    );
  }
}
