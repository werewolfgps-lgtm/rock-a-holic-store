import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { validarItensCarrinho } from "@/lib/validar-itens-carrinho";
import { normalizarCpf, validarCpf } from "@/lib/cpf";
import {
  buscarReservaCupom,
  normalizarCodigoCupom,
  normalizarEmailClub,
  vincularCupomAoPedido,
} from "@/lib/rockaholic-club";

export async function POST(request: NextRequest) {
  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      return NextResponse.json({ erro: "Banco de dados não configurado." }, { status: 500 });
    }

    const sql = neon(databaseUrl);
    const body = await request.json();
    const {
      mercadoPagoOrderId,
      cliente,
      frete,
      subtotal,
      itens,
      cupomCodigo,
      reservaCupomId,
    } = body;
    const email = normalizarEmailClub(cliente?.email);
    const codigo = normalizarCodigoCupom(cupomCodigo);

    if (
      !mercadoPagoOrderId ||
      !cliente?.nome ||
      !email ||
      !validarCpf(cliente?.cpf) ||
      !cliente?.cep ||
      !cliente?.endereco ||
      !cliente?.numero ||
      !cliente?.bairro ||
      !cliente?.cidade ||
      !cliente?.estado ||
      !Array.isArray(itens) ||
      itens.length === 0
    ) {
      return NextResponse.json({ erro: "Dados do pedido incompletos." }, { status: 400 });
    }

    let subtotalCentavos = Math.round(Number(subtotal) * 100);
    const freteCentavos = Math.round(Number(frete?.preco || 0) * 100);
    if (
      !Number.isFinite(subtotalCentavos) ||
      !Number.isFinite(freteCentavos) ||
      subtotalCentavos < 0 ||
      freteCentavos < 0
    ) {
      return NextResponse.json({ erro: "Valores do pedido inválidos." }, { status: 400 });
    }

    let descontoCentavos = 0;
    let itensPedido = itens;
    if (codigo) {
      const carrinho = await validarItensCarrinho(sql, itens);
      if (carrinho.erro) return NextResponse.json({ erro: carrinho.erro }, { status: 400 });
      if (carrinho.subtotalCentavos !== subtotalCentavos) {
        return NextResponse.json({ erro: "O total dos produtos mudou. Atualize o carrinho e tente novamente." }, { status: 409 });
      }
      subtotalCentavos = carrinho.subtotalCentavos;
      itensPedido = carrinho.itens || [];
      if (!reservaCupomId) {
        return NextResponse.json({ erro: "A reserva do cupom não foi encontrada." }, { status: 409 });
      }
      const cupom = await buscarReservaCupom(email, codigo, String(reservaCupomId), String(mercadoPagoOrderId));
      if (!cupom) {
        return NextResponse.json({ erro: "O cupom não está reservado para este pedido e e-mail." }, { status: 409 });
      }
      descontoCentavos = Math.min(Number(cupom.desconto_centavos), subtotalCentavos);
      const vinculado = await vincularCupomAoPedido(String(reservaCupomId), String(mercadoPagoOrderId));
      if (!vinculado) {
        return NextResponse.json({ erro: "Não foi possível vincular o cupom ao pedido." }, { status: 409 });
      }
    }

    const totalCentavos = subtotalCentavos - descontoCentavos + freteCentavos;

    const resultado = await sql`
      INSERT INTO pedidos (
        mercado_pago_order_id, status_pagamento, nome_cliente, email_cliente,
        telefone_cliente, documento_cliente, cep, endereco, numero, complemento,
        bairro, cidade, estado, frete_empresa, frete_id, frete_nome, frete_preco,
        frete_prazo, subtotal, total, itens, cupom_clube,
        desconto_clube_centavos, updated_at
      )
      VALUES (
        ${String(mercadoPagoOrderId)}, ${"pending"}, ${String(cliente.nome).trim()}, ${email},
        ${cliente.telefone || null}, ${normalizarCpf(cliente.cpf)},
        ${cliente.cep}, ${cliente.endereco}, ${cliente.numero},
        ${cliente.complemento || null}, ${cliente.bairro}, ${cliente.cidade},
        ${cliente.estado}, ${frete?.empresa || null},
        ${frete?.id ? String(frete.id) : null}, ${frete?.nome || null},
        ${freteCentavos / 100}, ${frete?.prazo ?? null},
        ${subtotalCentavos / 100}, ${totalCentavos / 100},
        ${JSON.stringify(itensPedido)}::jsonb, ${codigo || null}, ${descontoCentavos}, NOW()
      )
      ON CONFLICT (mercado_pago_order_id)
      DO UPDATE SET updated_at = NOW()
      RETURNING id, mercado_pago_order_id, status_pagamento, cupom_clube, desconto_clube_centavos;
    `;

    return NextResponse.json({ sucesso: true, pedido: resultado[0] });
  } catch (error) {
    console.error("Erro ao salvar pedido:", error);
    return NextResponse.json(
      { erro: "Não foi possível salvar o pedido." },
      { status: 500 }
    );
  }
}
