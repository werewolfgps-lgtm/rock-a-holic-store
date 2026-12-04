import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const senhaAdmin = process.env.ADMIN_PASSWORD;
    const databaseUrl = process.env.DATABASE_URL;

    if (!senhaAdmin) {
      return NextResponse.json({ erro: "Senha administrativa não configurada." }, { status: 500 });
    }
    if (!databaseUrl) {
      return NextResponse.json({ erro: "Banco de dados não configurado." }, { status: 500 });
    }

    const tokenSalvo = request.cookies.get("rockaholic-admin")?.value;
    const tokenEsperado = crypto.createHash("sha256")
      .update(`${senhaAdmin}-rockaholic-admin`)
      .digest("hex");
    if (!tokenSalvo || tokenSalvo !== tokenEsperado) {
      return NextResponse.json({ erro: "Acesso não autorizado." }, { status: 401 });
    }

    const body = await request.json();
    if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 500) {
      return NextResponse.json({ erro: "Selecione de 1 a 500 produtos." }, { status: 400 });
    }

    const ids: number[] = [...new Set<number>(body.ids.map((id: unknown) => Number(id)))];
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      return NextResponse.json({ erro: "A seleção contém um ID inválido." }, { status: 400 });
    }

    const sql = neon(databaseUrl);
    const excluidos = await sql`
      DELETE FROM produtos
      WHERE id = ANY(${ids}::int[])
      RETURNING id
    `;

    return NextResponse.json({ sucesso: true, excluidos: excluidos.length });
  } catch (error) {
    console.error("Erro ao excluir produtos em massa:", error);
    return NextResponse.json({ erro: "Não foi possível excluir os produtos selecionados." }, { status: 500 });
  }
}
