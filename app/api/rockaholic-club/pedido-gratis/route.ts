import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { enviarEmailPedido, escaparHtml, formatarMoeda } from "@/lib/email-pedidos";
import { normalizarEmailClub, normalizarCodigoCupom } from "@/lib/rockaholic-club";
import { normalizarCpf, validarCpf } from "@/lib/cpf";
import { validarItensCarrinho } from "@/lib/validar-itens-carrinho";

export async function POST(request: NextRequest) {
  let codigo = "";
  let pedidoId = "";
  let cupomConsumido = false;
  let sql: ReturnType<typeof neon> | null = null;

  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      return NextResponse.json({ erro: "Banco de dados não configurado." }, { status: 500 });
    }
    sql = neon(databaseUrl);
    const body = await request.json();
    const email = normalizarEmailClub(body.cliente?.email);
    codigo = normalizarCodigoCupom(body.cupomCodigo);
    const carrinho = await validarItensCarrinho(sql, body.itens);
    if (carrinho.erro) return NextResponse.json({ erro: carrinho.erro }, { status: 400 });
    const subtotalCentavos = carrinho.subtotalCentavos;
    const freteCentavos = Math.round(Number(body.frete?.preco || 0) * 100);
    const itens = carrinho.itens || [];

    if (
      !email.includes("@") ||
      !codigo ||
      !body.cliente?.nome ||
      !body.cliente?.telefone ||
      !validarCpf(body.cliente?.cpf) ||
      !body.cliente?.cep ||
      !body.cliente?.endereco ||
      !body.cliente?.numero ||
      !body.cliente?.bairro ||
      !body.cliente?.cidade ||
      !body.cliente?.estado ||
      !Number.isFinite(subtotalCentavos) ||
      !Number.isFinite(freteCentavos) ||
      subtotalCentavos < 0 ||
      freteCentavos < 0
    ) {
      return NextResponse.json({ erro: "Dados do pedido gratuito incompletos." }, { status: 400 });
    }
    if (Math.round(Number(body.subtotal) * 100) !== subtotalCentavos) {
      return NextResponse.json({ erro: "O total dos produtos mudou. Atualize o carrinho e tente novamente." }, { status: 409 });
    }
    if (freteCentavos !== 0 || (body.frete?.id && body.frete?.empresa)) {
      return NextResponse.json({ erro: "O pedido gratuito do clube só pode ser resgatado com retirada no local. Frete e diferenças são pagos à parte." }, { status: 400 });
    }

    const cupom = (await sql`
      SELECT r.desconto_centavos
      FROM rockaholic_club_cupons r
      JOIN rockaholic_club_membros m ON m.id = r.membro_id
      WHERE m.email = ${email}
        AND r.codigo = ${codigo}
        AND r.usado_em IS NULL
        AND r.reserva_chave IS NULL
        AND r.pedido_mercado_pago_id IS NULL
      LIMIT 1
    `) as { desconto_centavos: number }[];

    if (!cupom[0]) {
      return NextResponse.json(
        { erro: "Cupom inválido, indisponível ou já utilizado." },
        { status: 409 }
      );
    }

    const descontoCentavos = Math.min(Number(cupom[0].desconto_centavos), subtotalCentavos);
    const totalCentavos = subtotalCentavos - descontoCentavos + freteCentavos;
    if (totalCentavos !== 0) {
      return NextResponse.json(
        { erro: "Este cupom não cobre todo o valor do pedido. Escolha um envio pago ou pague a diferença no checkout." },
        { status: 400 }
      );
    }

    pedidoId = "club-free-" + crypto.randomUUID();
    const usado = await sql`
      UPDATE rockaholic_club_cupons r
      SET usado_em = NOW(), pedido_usado_id = ${pedidoId}
      FROM rockaholic_club_membros m
      WHERE r.membro_id = m.id
        AND m.email = ${email}
        AND r.codigo = ${codigo}
        AND r.usado_em IS NULL
        AND r.reserva_chave IS NULL
        AND r.pedido_mercado_pago_id IS NULL
      RETURNING r.id
    `;

    if (usado.length === 0) {
      return NextResponse.json({ erro: "Este cupom já foi usado ou está em outro pagamento." }, { status: 409 });
    }
    cupomConsumido = true;

    const pedidos = await sql`
      INSERT INTO pedidos (
        mercado_pago_order_id, status_pagamento, nome_cliente, email_cliente,
        telefone_cliente, documento_cliente, cep, endereco, numero, complemento,
        bairro, cidade, estado, frete_empresa, frete_id, frete_nome, frete_preco,
        frete_prazo, subtotal, total, itens, cupom_clube,
        desconto_clube_centavos, updated_at
      )
      VALUES (
        ${pedidoId}, 'processed', ${String(body.cliente.nome).trim()}, ${email},
        ${body.cliente.telefone || null}, ${normalizarCpf(body.cliente.cpf)},
        ${body.cliente.cep}, ${body.cliente.endereco}, ${body.cliente.numero},
        ${body.cliente.complemento || null}, ${body.cliente.bairro},
        ${body.cliente.cidade}, ${body.cliente.estado},
        ${body.frete?.empresa || null}, ${body.frete?.id ? String(body.frete.id) : null},
        ${body.frete?.nome || "Retirada no local"}, 0, ${body.frete?.prazo ?? 0},
        ${subtotalCentavos / 100}, 0, ${JSON.stringify(itens)}::jsonb,
        ${codigo}, ${descontoCentavos}, NOW()
      )
      RETURNING id
    `;

    const resumoTexto = itens
      .map((item: any) => "- " + String(item.nome || "Produto") + " / " + String(item.modelo || "") + " / " + String(item.tamanho || "") + " x " + String(item.quantidade || 1))
      .join("\n");
    const resumoHtml = itens
      .map((item: any) => "<li>" + escaparHtml(item.nome) + " — " + escaparHtml(item.modelo || "") + " — " + escaparHtml(item.tamanho || "") + " × " + escaparHtml(item.quantidade || 1) + "</li>")
      .join("");

    try {
      await enviarEmailPedido({
        para: email,
        assunto: "Recompensa Rock-a-Holic Club resgatada",
        chaveIdempotencia: "clube-recompensa-" + pedidoId,
        texto: "Olá, " + body.cliente.nome + "!\n\nSeu pedido da recompensa foi registrado sem cobrança de produtos. Cupom: " + codigo + " (R$ 69,90).\n\n" + resumoTexto + "\n\n" + (body.frete?.nome || "Retirada no local") + ".\n\nRock-a-Holic Store",
        html: "<div style=\"font-family:Arial,sans-serif;color:#171717;line-height:1.6\"><h1>Recompensa resgatada</h1><p>Olá, " + escaparHtml(body.cliente.nome) + "! Seu pedido da recompensa foi registrado.</p><p>Cupom aplicado: <strong>" + escaparHtml(codigo) + "</strong> — " + formatarMoeda(descontoCentavos / 100) + "</p><ul>" + resumoHtml + "</ul><p>" + escaparHtml(body.frete?.nome || "Retirada no local") + "</p><p>Rock-a-Holic Store</p></div>",
      });
    } catch (emailError) {
      console.error("Pedido gratuito do clube registrado, mas o e-mail falhou:", emailError);
    }

    return NextResponse.json({ sucesso: true, pedidoId: pedidos[0]?.id });
  } catch (error) {
    if (cupomConsumido && sql && pedidoId) {
      try {
        await sql`
          UPDATE rockaholic_club_cupons
          SET usado_em = NULL, pedido_usado_id = NULL
          WHERE codigo = ${codigo}
            AND pedido_usado_id = ${pedidoId}
            AND NOT EXISTS (SELECT 1 FROM pedidos WHERE mercado_pago_order_id = ${pedidoId})
        `;
      } catch (rollbackError) {
        console.error("Falha ao liberar cupom após erro no pedido gratuito:", rollbackError);
      }
    }
    console.error("Erro ao registrar pedido gratuito do clube:", error);
    return NextResponse.json({ erro: "Não foi possível registrar o resgate agora." }, { status: 500 });
  }
}
