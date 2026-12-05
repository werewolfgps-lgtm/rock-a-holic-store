import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { enviarEmailPedido, escaparHtml, formatarMoeda } from "@/lib/email-pedidos";

export async function POST(request: NextRequest) {
  try {
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    const databaseUrl = process.env.DATABASE_URL;

    if (!secret) {
      return NextResponse.json(
        { erro: "Webhook secret não configurado." },
        { status: 500 }
      );
    }
    if (!accessToken || !databaseUrl) {
      return NextResponse.json(
        { erro: "Configuração do Mercado Pago ou do banco incompleta." },
        { status: 500 }
      );
    }

    const xSignature = request.headers.get("x-signature");
    const xRequestId = request.headers.get("x-request-id");

    const dataId =
      request.nextUrl.searchParams.get("data.id");

    if (!xSignature || !xRequestId || !dataId) {
      return NextResponse.json(
        { erro: "Assinatura do webhook incompleta." },
        { status: 401 }
      );
    }

    const partes = Object.fromEntries(
      xSignature.split(",").map((parte) => {
        const [chave, valor] = parte.split("=");
        return [chave.trim(), valor.trim()];
      })
    );

    const ts = partes.ts;
    const v1 = partes.v1;

    if (!ts || !v1) {
      return NextResponse.json(
        { erro: "Assinatura inválida." },
        { status: 401 }
      );
    }

    const manifesto =
      `id:${dataId};` +
      `request-id:${xRequestId};` +
      `ts:${ts};`;

    const assinaturaCalculada = crypto
      .createHmac("sha256", secret)
      .update(manifesto)
      .digest("hex");

    const assinaturaRecebida = Buffer.from(v1);
    const assinaturaEsperada = Buffer.from(assinaturaCalculada);
    const assinaturaValida =
      assinaturaRecebida.length === assinaturaEsperada.length &&
      crypto.timingSafeEqual(assinaturaEsperada, assinaturaRecebida);

    if (!assinaturaValida) {
      return NextResponse.json(
        { erro: "Webhook não autenticado." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const respostaOrder = await fetch(
      `https://api.mercadopago.com/v1/orders/${encodeURIComponent(dataId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );
    const order = await respostaOrder.json();

    if (!respostaOrder.ok || !order.status) {
      console.error("Não foi possível consultar order do webhook:", {
        status: respostaOrder.status,
        dataId,
      });
      return NextResponse.json(
        { erro: "Não foi possível consultar o pedido no Mercado Pago." },
        { status: 502 }
      );
    }

    const sql = neon(databaseUrl);
    const pedidosAtualizados = await sql`
      UPDATE pedidos
      SET status_pagamento = ${String(order.status)}, updated_at = NOW()
      WHERE mercado_pago_order_id = ${dataId}
      RETURNING id, status_pagamento, nome_cliente, email_cliente, frete_nome,
        frete_empresa, frete_preco, total, itens, email_confirmacao_enviado_em
    `;

    if (pedidosAtualizados.length === 0) {
      console.warn("Webhook recebido antes de o pedido ser salvo:", dataId);
      return NextResponse.json(
        { erro: "Pedido ainda não registrado." },
        { status: 503 }
      );
    }

    const pedido = pedidosAtualizados[0];
    if (
      order.status === "processed" &&
      !pedido.email_confirmacao_enviado_em
    ) {
      const itens = Array.isArray(pedido.itens) ? pedido.itens : [];
      const resumoTexto = itens
        .map((item: any) => `- ${item.nome} / ${item.modelo || ""} / ${item.tamanho} x ${item.quantidade}`)
        .join("\n");
      const resumoHtml = itens
        .map((item: any) => `<li>${escaparHtml(item.nome)} ${item.modelo ? `— ${escaparHtml(item.modelo)}` : ""} — ${escaparHtml(item.tamanho)} × ${escaparHtml(item.quantidade)}</li>`)
        .join("");
      const envio = pedido.frete_nome
        ? `${pedido.frete_empresa ? `${pedido.frete_empresa} — ` : ""}${pedido.frete_nome}`
        : "Retirada no local";

      await enviarEmailPedido({
        para: pedido.email_cliente,
        assunto: `Pedido confirmado #${pedido.id} — Rock-a-Holic Store`,
        chaveIdempotencia: `pedido-${pedido.id}-pagamento-aprovado`,
        texto: `Olá, ${pedido.nome_cliente}!\n\nSeu pagamento foi aprovado e recebemos seu pedido #${pedido.id}.\n\n${resumoTexto}\n\nEntrega: ${envio}\nTotal: ${formatarMoeda(pedido.total)}\n\nEnviaremos novas mensagens quando o pedido avançar.`,
        html: `<div style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><h1>Pedido confirmado</h1><p>Olá, ${escaparHtml(pedido.nome_cliente)}! Seu pagamento foi aprovado e recebemos o pedido <strong>#${pedido.id}</strong>.</p><h2>Itens</h2><ul>${resumoHtml}</ul><p><strong>Entrega:</strong> ${escaparHtml(envio)}</p><p><strong>Total:</strong> ${formatarMoeda(pedido.total)}</p><p>Enviaremos novas mensagens quando o pedido avançar.</p><p>Rock-a-Holic Store</p></div>`,
      });

      await sql`
        UPDATE pedidos
        SET email_confirmacao_enviado_em = NOW()
        WHERE id = ${pedido.id}
          AND email_confirmacao_enviado_em IS NULL
      `;
    }

    console.log("WEBHOOK MERCADO PAGO VALIDADO:", {
      dataId,
      type: body?.type,
      action: body?.action,
      status: order.status,
    });

    return NextResponse.json({
      recebido: true,
      validado: true,
      dataId,
      status: order.status,
    });
  } catch (error) {
    console.error(
      "Erro ao validar webhook do Mercado Pago:",
      error
    );

    return NextResponse.json(
      { erro: "Erro ao processar webhook." },
      { status: 500 }
    );
  }
}
