import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import crypto from "crypto";
import { enviarEmailPedido, escaparHtml } from "@/lib/email-pedidos";

const statusPermitidos = [
  "novo",
  "preparando",
  "enviado",
  "entregue",
];

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const senhaAdmin = process.env.ADMIN_PASSWORD;
    const databaseUrl = process.env.DATABASE_URL;

    if (!senhaAdmin) {
      return NextResponse.json(
        { erro: "Senha administrativa não configurada." },
        { status: 500 }
      );
    }

    const tokenSalvo = request.cookies.get("rockaholic-admin")?.value;
    const tokenEsperado = crypto
      .createHash("sha256")
      .update(`${senhaAdmin}-rockaholic-admin`)
      .digest("hex");
    if (!tokenSalvo || tokenSalvo !== tokenEsperado) {
      return NextResponse.json({ erro: "Acesso não autorizado." }, { status: 401 });
    }

    if (!databaseUrl) {
      return NextResponse.json(
        { erro: "Banco de dados não configurado." },
        { status: 500 }
      );
    }

    const { id } = await context.params;
    const pedidoId = Number(id);

    if (!Number.isInteger(pedidoId)) {
      return NextResponse.json(
        { erro: "Pedido inválido." },
        { status: 400 }
      );
    }

    const { status } = await request.json();

    if (!statusPermitidos.includes(status)) {
      return NextResponse.json(
        { erro: "Status inválido." },
        { status: 400 }
      );
    }

    const sql = neon(databaseUrl);

    const resultado = await sql`
      UPDATE pedidos
      SET
        status_pedido = ${status},
        updated_at = NOW()
      WHERE id = ${pedidoId}
        AND status_pedido IS DISTINCT FROM ${status}
      RETURNING id, status_pedido, nome_cliente, email_cliente,
        email_status_notificado
    `;

    if (resultado.length === 0) {
      const existe = await sql`
        SELECT id, status_pedido, nome_cliente, email_cliente, email_status_notificado
        FROM pedidos WHERE id = ${pedidoId} LIMIT 1
      `;
      if (existe.length === 0) {
        return NextResponse.json(
          { erro: "Pedido não encontrado." },
          { status: 404 }
        );
      }
      const pedidoAtual = existe[0];
      if (pedidoAtual.email_status_notificado !== status) {
        const rotulos: Record<string, string> = {
          novo: "Pedido recebido",
          preparando: "Seu pedido está sendo preparado",
          enviado: "Seu pedido foi enviado",
          entregue: "Seu pedido foi entregue",
        };
        await enviarEmailPedido({
          para: pedidoAtual.email_cliente,
          assunto: `${rotulos[status]} — Pedido #${pedidoAtual.id}`,
          chaveIdempotencia: `pedido-${pedidoAtual.id}-status-${status}`,
          texto: `Olá, ${pedidoAtual.nome_cliente}!\n\n${rotulos[status]} (pedido #${pedidoAtual.id}).\n\nRock-a-Holic Store`,
          html: `<div style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><h1>${escaparHtml(rotulos[status])}</h1><p>Olá, ${escaparHtml(pedidoAtual.nome_cliente)}! O status do pedido <strong>#${pedidoAtual.id}</strong> foi atualizado.</p><p>Rock-a-Holic Store</p></div>`,
        });
        await sql`
          UPDATE pedidos SET email_status_notificado = ${status}
          WHERE id = ${pedidoAtual.id}
        `;
      }
      return NextResponse.json({ sucesso: true, semAlteracao: true });
    }

    const pedido = resultado[0];
    const rotulos: Record<string, string> = {
      novo: "Pedido recebido",
      preparando: "Seu pedido está sendo preparado",
      enviado: "Seu pedido foi enviado",
      entregue: "Seu pedido foi entregue",
    };

    if (pedido.email_status_notificado !== status) {
      await enviarEmailPedido({
        para: pedido.email_cliente,
        assunto: `${rotulos[status]} — Pedido #${pedido.id}`,
        chaveIdempotencia: `pedido-${pedido.id}-status-${status}`,
        texto: `Olá, ${pedido.nome_cliente}!\n\n${rotulos[status]} (pedido #${pedido.id}).\n\nRock-a-Holic Store`,
        html: `<div style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><h1>${escaparHtml(rotulos[status])}</h1><p>Olá, ${escaparHtml(pedido.nome_cliente)}! O status do pedido <strong>#${pedido.id}</strong> foi atualizado.</p><p>Rock-a-Holic Store</p></div>`,
      });

      await sql`
        UPDATE pedidos
        SET email_status_notificado = ${status}
        WHERE id = ${pedido.id}
      `;
    }

    return NextResponse.json({
      sucesso: true,
      pedido: resultado[0],
    });
  } catch (error) {
    console.error("Erro ao atualizar status do pedido:", error);

    return NextResponse.json(
      { erro: "Não foi possível atualizar o status." },
      { status: 500 }
    );
  }
}
