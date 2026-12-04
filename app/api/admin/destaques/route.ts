import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import crypto from "crypto";

export async function PUT(request: NextRequest) {
  try {
    const senhaAdmin = process.env.ADMIN_PASSWORD;
    const databaseUrl = process.env.DATABASE_URL;
    if (!senhaAdmin || !databaseUrl) {
      return NextResponse.json({ erro: "Configuração administrativa indisponível." }, { status: 500 });
    }

    const tokenSalvo = request.cookies.get("rockaholic-admin")?.value;
    const tokenEsperado = crypto.createHash("sha256")
      .update(`${senhaAdmin}-rockaholic-admin`)
      .digest("hex");
    if (!tokenSalvo || tokenSalvo !== tokenEsperado) {
      return NextResponse.json({ erro: "Acesso não autorizado." }, { status: 401 });
    }

    const body = await request.json();
    if (!Array.isArray(body.ids) || body.ids.length > 9) {
      return NextResponse.json({ erro: "Selecione no máximo nove produtos." }, { status: 400 });
    }
    const ids = body.ids.map(Number);
    if (ids.some((id: number) => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
      return NextResponse.json({ erro: "A lista contém um produto inválido ou repetido." }, { status: 400 });
    }

    const sql = neon(databaseUrl);
    if (ids.length > 0) {
      const ativos = await sql`
        SELECT id FROM produtos
        WHERE id = ANY(${ids}::int[]) AND ativo = TRUE
      `;
      if (ativos.length !== ids.length) {
        return NextResponse.json({ erro: "Um ou mais produtos não existem ou estão inativos." }, { status: 400 });
      }
    }

    await sql`
      UPDATE produtos
      SET
        destaque = id = ANY(${ids}::int[]),
        ordem_destaque = CASE
          WHEN id = ANY(${ids}::int[]) THEN array_position(${ids}::int[], id) - 1
          ELSE NULL
        END
      WHERE destaque = TRUE OR id = ANY(${ids}::int[])
    `;

    return NextResponse.json({ sucesso: true, quantidade: ids.length });
  } catch (error) {
    console.error("Erro ao salvar produtos em destaque:", error);
    return NextResponse.json({ erro: "Não foi possível salvar os destaques." }, { status: 500 });
  }
}
