import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    if (!accessToken) {
      return NextResponse.json({ erro: "Access Token do Mercado Pago não configurado." }, { status: 500 });
    }

    const body = await request.json();
    const valor = Number(body.valor);
    const tipoPagamento = String(body.tipoPagamento || "");
    const parcelas = Number(body.parcelas);

    if (!Number.isFinite(valor) || valor <= 0) {
      return NextResponse.json({ erro: "Valor inválido para pagamento." }, { status: 400 });
    }
    if (!body.token || !body.paymentMethodId || !body.email || !Number.isInteger(parcelas) || parcelas < 1) {
      return NextResponse.json({ erro: "Dados do cartão incompletos." }, { status: 400 });
    }
    if (!["credit_card", "debit_card"].includes(tipoPagamento)) {
      return NextResponse.json({ erro: "Tipo de cartão inválido." }, { status: 400 });
    }

    const nomePartes = String(body.nome || "Cliente").trim().split(/\s+/);
    const [primeiroNome, ...sobrenomePartes] = nomePartes;
    const idempotencyKey = crypto.randomUUID();
    const paymentMethod: Record<string, string | number> = {
      id: String(body.paymentMethodId),
      type: tipoPagamento,
      token: String(body.token),
      installments: parcelas,
    };

    if (body.issuerId && Number.isFinite(Number(body.issuerId))) {
      paymentMethod.issuer_id = Number(body.issuerId);
    }

    const resposta = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        type: "online",
        processing_mode: "automatic",
        total_amount: valor.toFixed(2),
        external_reference: `rockaholic-cartao-${idempotencyKey}`,
        payer: {
          email: String(body.email),
          first_name: primeiroNome,
          ...(sobrenomePartes.length ? { last_name: sobrenomePartes.join(" ") } : {}),
          ...(body.identificacao?.type && body.identificacao?.number
            ? { identification: { type: String(body.identificacao.type), number: String(body.identificacao.number) } }
            : {}),
        },
        transactions: {
          payments: [
            {
              amount: valor.toFixed(2),
              payment_method: paymentMethod,
            },
          ],
        },
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok) {
      console.error("Erro Mercado Pago ao criar pagamento com cartão:", {
        status: resposta.status,
        cause: dados?.cause,
        message: dados?.message,
      });
      return NextResponse.json(
        { erro: "O Mercado Pago não aprovou o pagamento. Confira os dados ou tente outro cartão." },
        { status: resposta.status }
      );
    }

    return NextResponse.json({
      sucesso: true,
      orderId: dados.id,
      status: dados.status,
    });
  } catch (error) {
    console.error("Erro interno ao criar pagamento com cartão:", error);
    return NextResponse.json({ erro: "Não foi possível processar o cartão agora." }, { status: 500 });
  }
}
