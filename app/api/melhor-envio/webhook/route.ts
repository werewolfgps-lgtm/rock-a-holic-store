import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { enviarEmailPedido, escaparHtml } from "@/lib/email-pedidos";

const nomesStatus: Record<string, string> = {
  created: "Etiqueta criada",
  pending: "Etiqueta aguardando pagamento",
  released: "Etiqueta paga; envio liberado",
  generated: "Etiqueta gerada",
  received: "Encomenda recebida no ponto de postagem",
  posted: "Encomenda postada",
  delivered: "Encomenda entregue",
  cancelled: "Etiqueta cancelada",
  undelivered: "Não foi possível entregar a encomenda",
  paused: "Entrega pausada; pode ser necessária uma ação do destinatário",
  suspended: "Envio suspenso",
};

export async function POST(request: NextRequest) {
  try {
    const secret = process.env.MELHOR_ENVIO_CLIENT_SECRET;
    const databaseUrl = process.env.DATABASE_URL;
    const assinaturaRecebida = request.headers.get("x-me-signature");

    if (!secret || !databaseUrl || !assinaturaRecebida) {
      return NextResponse.json({ erro: "Configuração ou assinatura ausente." }, { status: 401 });
    }

    const rawBody = await request.text();
    const assinaturaEsperada = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("base64");
    const recebida = Buffer.from(assinaturaRecebida);
    const esperada = Buffer.from(assinaturaEsperada);
    if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) {
      return NextResponse.json({ erro: "Webhook não autenticado." }, { status: 401 });
    }

    const body = JSON.parse(rawBody);
    const evento = String(body?.event || "");
    const data = body?.data;
    const status = String(data?.status || evento.replace(/^order\./, ""));
    const shipmentId = String(data?.id || "");
    if (!evento.startsWith("order.") || !shipmentId) {
      return NextResponse.json({ erro: "Evento de envio inválido." }, { status: 400 });
    }

    const tagPedido = Array.isArray(data?.tags)
      ? data.tags.find((tag: { tag?: string }) => /^pedido:\d+$/.test(String(tag?.tag || "")))
      : null;
    const pedidoIdDaTag = tagPedido ? Number(String(tagPedido.tag).split(":")[1]) : null;
    const campoDataStatus: Record<string, string> = {
      created: "created_at",
      released: "paid_at",
      generated: "generated_at",
      received: "received_at",
      posted: "posted_at",
      delivered: "delivered_at",
      cancelled: "canceled_at",
      undelivered: "undelivered_at",
      paused: "paused_at",
      suspended: "suspended_at",
    };
    const eventDateValue = data?.[campoDataStatus[status]] || data?.updated_at || data?.event_at;
    const eventDate = eventDateValue && !Number.isNaN(Date.parse(eventDateValue))
      ? new Date(eventDateValue)
      : new Date();
    const sql = neon(databaseUrl);
    const pedidos = pedidoIdDaTag
      ? await sql`
          UPDATE pedidos
          SET melhor_envio_order_id = ${shipmentId},
              melhor_envio_status = ${status},
              melhor_envio_tracking = ${data?.tracking || null},
              melhor_envio_tracking_url = ${data?.tracking_url || null},
              melhor_envio_atualizado_em = ${eventDate},
              updated_at = NOW()
          WHERE id = ${pedidoIdDaTag}
            AND (melhor_envio_atualizado_em IS NULL OR melhor_envio_atualizado_em <= ${eventDate})
          RETURNING id, nome_cliente, email_cliente, melhor_envio_evento_notificado
        `
      : await sql`
          UPDATE pedidos
          SET melhor_envio_status = ${status},
              melhor_envio_tracking = ${data?.tracking || null},
              melhor_envio_tracking_url = ${data?.tracking_url || null},
              melhor_envio_atualizado_em = ${eventDate},
              updated_at = NOW()
          WHERE melhor_envio_order_id = ${shipmentId}
            AND (melhor_envio_atualizado_em IS NULL OR melhor_envio_atualizado_em <= ${eventDate})
          RETURNING id, nome_cliente, email_cliente, melhor_envio_evento_notificado
        `;

    if (pedidos.length === 0) {
      const existing = await sql`
        SELECT id FROM pedidos
        WHERE melhor_envio_order_id = ${shipmentId}
          OR id = ${pedidoIdDaTag || -1}
        LIMIT 1
      `;
      if (existing.length > 0) {
        return NextResponse.json({ recebido: true, ignorado: "evento antigo" });
      }
      console.warn("Webhook do Melhor Envio sem pedido correspondente:", shipmentId);
      return NextResponse.json({ erro: "Pedido não localizado." }, { status: 503 });
    }

    const pedido = pedidos[0];
    const eventRef = crypto.createHash("sha256").update(rawBody).digest("hex");
    if (pedido.melhor_envio_evento_notificado === eventRef) {
      return NextResponse.json({ recebido: true, duplicado: true });
    }

    if (["created", "pending"].includes(status)) {
      await sql`
        UPDATE pedidos
        SET melhor_envio_evento_notificado = ${eventRef}
        WHERE id = ${pedido.id}
      `;
      return NextResponse.json({ recebido: true, status, notificado: false });
    }

    const nomeStatus = nomesStatus[status] || `Status do envio: ${status}`;
    const tracking = data?.tracking ? String(data.tracking) : "";
    const trackingUrl = data?.tracking_url ? String(data.tracking_url) : "";
    await enviarEmailPedido({
      para: pedido.email_cliente,
      assunto: `${nomeStatus} — Pedido #${pedido.id}`,
      chaveIdempotencia: `pedido-${pedido.id}-me-${eventRef}`,
      texto: `Olá, ${pedido.nome_cliente}!\n\nAtualização do transporte do pedido #${pedido.id}: ${nomeStatus}.${tracking ? `\nCódigo de rastreio: ${tracking}` : ""}${trackingUrl ? `\nAcompanhe: ${trackingUrl}` : ""}\n\nRock-a-Holic Store`,
      html: `<div style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><h1>${escaparHtml(nomeStatus)}</h1><p>Olá, ${escaparHtml(pedido.nome_cliente)}! Houve uma atualização no transporte do pedido <strong>#${pedido.id}</strong>.</p>${tracking ? `<p><strong>Código de rastreio:</strong> ${escaparHtml(tracking)}</p>` : ""}${trackingUrl ? `<p><a href="${escaparHtml(trackingUrl)}">Acompanhar transporte</a></p>` : ""}<p>Rock-a-Holic Store</p></div>`,
    });

    await sql`
      UPDATE pedidos
      SET melhor_envio_evento_notificado = ${eventRef},
          email_status_notificado = ${`melhor-envio:${status}`}
      WHERE id = ${pedido.id}
    `;

    return NextResponse.json({ recebido: true, pedidoId: pedido.id, status });
  } catch (error) {
    console.error("Erro ao processar webhook do Melhor Envio:", error);
    return NextResponse.json({ erro: "Erro ao processar atualização de envio." }, { status: 500 });
  }
}
