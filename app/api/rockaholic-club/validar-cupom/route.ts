import { NextRequest, NextResponse } from "next/server";
import {
  buscarCupomDisponivel,
  normalizarEmailClub,
  normalizarCodigoCupom,
} from "@/lib/rockaholic-club";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizarEmailClub(body.email);
    const codigo = normalizarCodigoCupom(body.codigo);

    if (!email.includes("@") || !codigo) {
      return NextResponse.json(
        { erro: "Informe o e-mail do clube e o código do cupom." },
        { status: 400 }
      );
    }

    const cupom = await buscarCupomDisponivel(email, codigo);
    if (!cupom) {
      return NextResponse.json(
        { erro: "Cupom inválido, já utilizado ou vinculado a outro e-mail." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      codigo: cupom.codigo,
      descontoCentavos: cupom.desconto_centavos,
    });
  } catch (error) {
    console.error("Erro ao validar cupom Rock-a-Holic Club:", error);
    return NextResponse.json(
      { erro: "Não foi possível validar o cupom agora." },
      { status: 500 }
    );
  }
}
