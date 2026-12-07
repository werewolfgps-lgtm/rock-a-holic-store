import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { validarItensCarrinho } from "@/lib/validar-itens-carrinho";
import {
  normalizarEmailClub,
  normalizarCodigoCupom,
  reservarCupomClub,
  soltarReservaCupom,
  vincularCupomAoPedido,
} from "@/lib/rockaholic-club";

export async function POST(request: NextRequest) {
  let reservaChave: string | null = null;

  try {
    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    if (!accessToken) {
      return NextResponse.json(
        { erro: "Access Token do Mercado Pago não configurado." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const email = normalizarEmailClub(body.email);
    const nome = String(body.nome || "").trim();
    const codigoCupom = normalizarCodigoCupom(body.cupomCodigo);
    let valor = Number(body.valor);
    let descontoCentavos = 0;

    if (!email.includes("@") || !nome) {
      return NextResponse.json(
        { erro: "Informe o nome e o e-mail do comprador." },
        { status: 400 }
      );
    }

    if (codigoCupom) {
      const databaseUrl = process.env.DATABASE_URL;
      if (!databaseUrl) return NextResponse.json({ erro: "Banco de dados não configurado." }, { status: 500 });
      const carrinho = await validarItensCarrinho(neon(databaseUrl), body.itens);
      if (carrinho.erro) return NextResponse.json({ erro: carrinho.erro }, { status: 400 });
      const subtotalCentavos = carrinho.subtotalCentavos;
      const freteCentavos = Math.round(Number(body.valorFrete) * 100);

      if (
        !Number.isFinite(subtotalCentavos) ||
        !Number.isFinite(freteCentavos) ||
        subtotalCentavos < 0 ||
        freteCentavos < 0
      ) {
        return NextResponse.json({ erro: "Valores do pedido inválidos." }, { status: 400 });
      }

      if (Math.round(Number(body.subtotal) * 100) !== subtotalCentavos) {
        return NextResponse.json({ erro: "O total dos produtos mudou. Atualize o carrinho e tente novamente." }, { status: 409 });
      }
      reservaChave = crypto.randomUUID();
      const reserva = await reservarCupomClub(email, codigoCupom, reservaChave);
      if (!reserva) {
        reservaChave = null;
        return NextResponse.json(
          { erro: "O cupom não está disponível para este e-mail ou já foi utilizado." },
          { status: 409 }
        );
      }

      descontoCentavos = Math.min(reserva.desconto_centavos, subtotalCentavos);
      const totalCentavos = subtotalCentavos - descontoCentavos + freteCentavos;
      if (totalCentavos <= 0) {
        await soltarReservaCupom(reservaChave);
        reservaChave = null;
        return NextResponse.json(
          { erro: "Este pedido não precisa de pagamento. Finalize pelo botão de pedido gratuito." },
          { status: 400 }
        );
      }
      valor = totalCentavos / 100;
    }

    if (!Number.isFinite(valor) || valor <= 0) {
      if (reservaChave) await soltarReservaCupom(reservaChave);
      reservaChave = null;
      return NextResponse.json(
        { erro: "Valor inválido para pagamento." },
        { status: 400 }
      );
    }

    const [primeiroNome, ...sobrenomePartes] = nome.split(/\s+/);
    const idempotencyKey = reservaChave || crypto.randomUUID();

    const resposta = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        type: "online",
        external_reference: reservaChave
          ? "rockaholic-club-" + reservaChave
          : "rockaholic-" + Date.now(),
        total_amount: valor.toFixed(2),
        processing_mode: "automatic",
        payer: {
          email,
          first_name: primeiroNome,
          ...(sobrenomePartes.length ? { last_name: sobrenomePartes.join(" ") } : {}),
        },
        transactions: {
          payments: [
            {
              amount: valor.toFixed(2),
              payment_method: { id: "pix", type: "bank_transfer" },
            },
          ],
        },
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok) {
      if (reservaChave) await soltarReservaCupom(reservaChave);
      reservaChave = null;
      console.error("Erro Mercado Pago:", dados);
      return NextResponse.json(
        { erro: "Não foi possível criar o pagamento Pix.", detalhes: dados },
        { status: resposta.status }
      );
    }

    if (reservaChave) {
      try {
        const vinculado = await vincularCupomAoPedido(reservaChave, String(dados.id));
        if (!vinculado) console.error("O cupom ficou reservado e será vinculado ao salvar o pedido:", dados.id);
      } catch (linkError) {
        console.error("O pagamento foi criado; o cupom será vinculado ao salvar o pedido:", linkError);
      }
    }

    const pagamento = dados.transactions?.payments?.[0];
    return NextResponse.json({
      sucesso: true,
      orderId: dados.id,
      status: dados.status,
      qrCode: pagamento?.payment_method?.qr_code || null,
      ticketUrl: pagamento?.payment_method?.ticket_url || null,
      reservaCupomId: reservaChave,
      descontoCupomCentavos: descontoCentavos,
    });
  } catch (error) {
    if (reservaChave) {
      try {
        await soltarReservaCupom(reservaChave);
      } catch (releaseError) {
        console.error("Falha ao liberar reserva de cupom Pix:", releaseError);
      }
    }
    console.error("Erro interno Mercado Pago:", error);
    return NextResponse.json(
      { erro: "Erro interno ao criar pagamento Pix." },
      { status: 500 }
    );
  }
}
