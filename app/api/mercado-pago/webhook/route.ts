import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { enviarEmailPedido, escaparHtml, formatarMoeda } from "@/lib/email-pedidos";
import { CLUB_PURCHASES_PER_REWARD, CLUB_REWARD_CENTS, normalizarEmailClub } from "@/lib/rockaholic-club";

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
        frete_empresa, frete_preco, subtotal, total, itens, cupom_clube, desconto_clube_centavos, email_confirmacao_enviado_em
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

    if (order.status === "processed") {
      await sql`
        UPDATE rockaholic_club_cupons
        SET usado_em = COALESCE(usado_em, NOW()), pedido_usado_id = COALESCE(pedido_usado_id, ${dataId})
        WHERE pedido_mercado_pago_id = ${dataId}
          AND usado_em IS NULL
      `;
    } else if (["failed", "rejected", "cancelled", "expired"].includes(String(order.status))) {
      await sql`
        UPDATE rockaholic_club_cupons
        SET reserva_chave = NULL, pedido_mercado_pago_id = NULL, reservado_em = NULL
        WHERE pedido_mercado_pago_id = ${dataId}
          AND usado_em IS NULL
      `;
    }

    if (order.status === "processed") {
      const emailClub = normalizarEmailClub(pedido.email_cliente);
      const membros = (await sql`
        SELECT id
        FROM rockaholic_club_membros
        WHERE email = ${emailClub}
        LIMIT 1
      `) as { id: number }[];

      if (membros[0]) {
        const contagem = (await sql`
          SELECT COUNT(*)::int AS compras
          FROM pedidos p
          JOIN rockaholic_club_membros m ON m.email = LOWER(TRIM(p.email_cliente))
          WHERE m.id = ${membros[0].id}
            AND p.created_at > m.cadastrado_em
            AND p.status_pagamento = 'processed'
            AND p.total > 0
        `) as { compras: number }[];

        const maximoMarcos = Math.floor(Number(contagem[0]?.compras || 0) / CLUB_PURCHASES_PER_REWARD) * CLUB_PURCHASES_PER_REWARD;

        for (let marco = CLUB_PURCHASES_PER_REWARD; marco <= maximoMarcos; marco += CLUB_PURCHASES_PER_REWARD) {
          const codigo = "RAH-" + crypto.randomBytes(6).toString("hex").toUpperCase();

          await sql`
            INSERT INTO rockaholic_club_cupons (membro_id, marco_compras, codigo, desconto_centavos)
            VALUES (${membros[0].id}, ${marco}, ${codigo}, ${CLUB_REWARD_CENTS})
            ON CONFLICT (membro_id, marco_compras) DO NOTHING
          `;

          const recompensas = (await sql`
            UPDATE rockaholic_club_cupons
            SET email_tentativa_em = NOW()
            WHERE membro_id = ${membros[0].id}
              AND marco_compras = ${marco}
              AND email_enviado_em IS NULL
              AND (email_tentativa_em IS NULL OR email_tentativa_em < NOW() - INTERVAL '5 minutes')
            RETURNING id, codigo
          `) as { id: number; codigo: string }[];

          if (recompensas[0]) {
            const cupomGerado = recompensas[0].codigo;
            try {
              await enviarEmailPedido({
                para: pedido.email_cliente,
                assunto: "Você ganhou um cupom Rock-a-Holic Club!",
                chaveIdempotencia: "clube-" + membros[0].id + "-" + marco,
                texto:
                  "Parabéns! Você completou " + marco + " compras pagas desde sua inscrição no Rock-a-Holic Club.\n\nUse o cupom " + cupomGerado + " no checkout para receber R$ 69,90 de desconto nos produtos. O frete e qualquer diferença de preço, como em modelos oversized ou moletom, são pagos à parte.\n\nO cupom é de uso único e deve ser usado com o mesmo e-mail da inscrição.",
                html:
                  "<div style=\"font-family:Arial,sans-serif;color:#171717;line-height:1.6\"><h1>Parabéns! Você ganhou uma camiseta.</h1><p>Você completou " + marco + " compras pagas desde sua inscrição no Rock-a-Holic Club.</p><p>Digite este cupom no checkout para receber <strong>R$ 69,90 de desconto nos produtos</strong>:</p><p style=\"font-size:24px;font-weight:bold;letter-spacing:2px\">" + escaparHtml(cupomGerado) + "</p><p>O frete e qualquer diferença de preço, como em modelos oversized ou moletom, são pagos à parte. O cupom é de uso único e deve ser usado com o mesmo e-mail da inscrição.</p><p>Rock-a-Holic Store</p></div>",
              });

              await sql`
                UPDATE rockaholic_club_cupons
                SET email_enviado_em = NOW()
                WHERE id = ${recompensas[0].id}
              `;
            } catch (emailClubError) {
              await sql`
                UPDATE rockaholic_club_cupons
                SET email_tentativa_em = NULL
                WHERE id = ${recompensas[0].id}
              `;
              throw emailClubError;
            }
          }
        }
      }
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
