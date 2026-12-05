import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { getMelhorEnvioToken } from "@/app/api/melhor-envio/token";
import { melhorEnvioApiBaseUrl } from "@/lib/melhor-envio";

type ApiRecord = Record<string, any>;

async function chamarMelhorEnvio(token: string, path: string, body?: unknown) {
  const response = await fetch(`${melhorEnvioApiBaseUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "Rock-a-Holic Store (edsonrodrigues400@hotmail.com)",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const raw = await response.text();
  let data: any;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { message: raw };
  }
  return { response, data };
}

function asArray(value: any): ApiRecord[] {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.addresses)) return value.addresses;
  return [];
}

function toNumber(value: string) {
  return Number(value.replace("R$", "").replaceAll(".", "").replace(",", ".").trim()) || 0;
}

function cleanDocument(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const adminPassword = process.env.ADMIN_PASSWORD;
    const databaseUrl = process.env.DATABASE_URL;
    const savedToken = request.cookies.get("rockaholic-admin")?.value;
    const expectedToken = adminPassword
      ? crypto.createHash("sha256").update(`${adminPassword}-rockaholic-admin`).digest("hex")
      : "";

    if (!adminPassword || !savedToken || savedToken !== expectedToken) {
      return NextResponse.json({ erro: "Acesso não autorizado." }, { status: 401 });
    }
    if (!databaseUrl) {
      return NextResponse.json({ erro: "Banco de dados não configurado." }, { status: 500 });
    }

    const { id } = await context.params;
    const pedidoId = Number(id);
    if (!Number.isInteger(pedidoId)) {
      return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
    }

    const body = await request.json();
    const action = body?.action === "print" ? "print" : "generate";
    const tipoDocumento = body?.tipoDocumento === "dce" ? "dce" : body?.tipoDocumento === "nfe" ? "nfe" : null;
    const chaveDocumento = String(body?.chaveDocumento || "").trim();

    const sql = neon(databaseUrl);
    const rows = await sql`
      SELECT id, status_pagamento, email_cliente, nome_cliente, telefone_cliente,
        documento_cliente, cep, endereco, numero, complemento, bairro, cidade,
        estado, frete_id, frete_nome, itens, subtotal, melhor_envio_order_id,
        melhor_envio_status
      FROM pedidos WHERE id = ${pedidoId} LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ erro: "Pedido não encontrado." }, { status: 404 });
    }
    const pedido = rows[0];
    if (pedido.status_pagamento !== "processed") {
      return NextResponse.json({ erro: "A etiqueta só pode ser gerada após a aprovação do pagamento." }, { status: 409 });
    }
    if (!pedido.frete_id || pedido.frete_id === "retirada-local" || pedido.frete_nome === "Retirada no local") {
      return NextResponse.json({ erro: "Este pedido não tem uma transportadora selecionada." }, { status: 409 });
    }
    const documentoCliente = cleanDocument(pedido.documento_cliente);
    if (!/^\d{11}$/.test(documentoCliente)) {
      return NextResponse.json({ erro: "Este pedido não tem um CPF válido salvo para o destinatário." }, { status: 400 });
    }

    const token = await getMelhorEnvioToken();
    let shipmentId = pedido.melhor_envio_order_id as string | null;
    let shipmentStatus = pedido.melhor_envio_status as string | null;
    if (action === "print") {
      if (!shipmentId) {
        return NextResponse.json({ erro: "Este pedido ainda não tem uma etiqueta." }, { status: 409 });
      }
      const print = await chamarMelhorEnvio(token, "/api/v2/me/shipment/print", { orders: [shipmentId] });
      const printUrl = print.data?.url || print.data?.data?.url || print.data?.[0]?.url || null;
      if (!print.response.ok || !printUrl) {
        return NextResponse.json({ erro: "Não foi possível obter o link de impressão da etiqueta." }, { status: 502 });
      }
      return NextResponse.json({ sucesso: true, shipmentId, status: shipmentStatus, printUrl });
    }

    if (!shipmentId && (!tipoDocumento || !chaveDocumento)) {
      return NextResponse.json({ erro: "Informe se o envio usa Nota Fiscal ou DC-e e a respectiva chave." }, { status: 400 });
    }

    const [perfilResult, enderecosResult] = await Promise.all([
      chamarMelhorEnvio(token, "/api/v2/me"),
      chamarMelhorEnvio(token, "/api/v2/me/addresses"),
    ]);
    if (!perfilResult.response.ok || !enderecosResult.response.ok) {
      return NextResponse.json({
        erro: "Não consegui ler o cadastro de remetente do Melhor Envio. Reconecte a conta da loja com a permissão de dados pessoais ou confira o endereço cadastrado.",
      }, { status: 502 });
    }

    const profile = (perfilResult.data?.data || perfilResult.data) as ApiRecord;
    const addresses = asArray(enderecosResult.data);
    const address = addresses.find((entry) => entry.default || entry.is_default || entry.is_default_address) || addresses[0];
    if (!profile || !address) {
      return NextResponse.json({ erro: "Não encontrei endereço padrão completo no cadastro do Melhor Envio." }, { status: 422 });
    }

    const senderDocument = cleanDocument(profile.document || profile.cpf || profile.company_document || profile.cnpj);
    const company = senderDocument.length === 14;
    const from: ApiRecord = {
      name: profile.name || profile.company_name || profile.social_name,
      email: profile.email,
      phone: cleanDocument(profile.phone || profile.mobile || profile.phones?.[0]?.phone),
      ...(company
        ? {
            company_document: senderDocument,
            ...(profile.state_register ? { state_register: profile.state_register } : {}),
            ...(profile.economic_activity_code ? { economic_activity_code: profile.economic_activity_code } : {}),
          }
        : { document: senderDocument }),
      address: address.address || address.street,
      complement: address.complement || "",
      number: address.number,
      district: address.district || address.neighborhood,
      city: address.city,
      postal_code: cleanDocument(address.postal_code || address.cep),
      state_abbr: address.state_abbr || address.state,
    };
    if (!from.name || !from.email || !from.phone || !senderDocument || !from.address || !from.number || !from.district || !from.city || !from.postal_code || !from.state_abbr) {
      return NextResponse.json({ erro: "O perfil do Melhor Envio precisa ter nome, documento, telefone e endereço padrão completos." }, { status: 422 });
    }

    const itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    const quantidade = itens.reduce((total: number, item: ApiRecord) => total + (Number(item.quantidade) || 0), 0);
    const valorProdutos = itens.reduce((total: number, item: ApiRecord) => total + toNumber(String(item.preco || "")) * (Number(item.quantidade) || 0), 0);
    const options: ApiRecord = {
      platform: "Rock-a-Holic Store",
      reminder: `Pedido #${pedido.id}`,
      insurance_value: valorProdutos,
      receipt: false,
      own_hand: false,
      reverse: false,
      tags: [{
        tag: `pedido:${pedido.id}`,
        url: `${new URL(request.url).origin}/admin/pedidos/${pedido.id}`,
      }],
    };
    if (tipoDocumento === "nfe") {
      options.invoice = { key: chaveDocumento };
    } else {
      options.dce = { key: chaveDocumento };
      if (company) from.state_register = from.state_register || "ISENTO";
    }

    if (!shipmentId) {
      const cart = await chamarMelhorEnvio(token, "/api/v2/me/cart", {
        service: Number(pedido.frete_id),
        from,
        to: {
          name: pedido.nome_cliente,
          email: pedido.email_cliente,
          phone: cleanDocument(pedido.telefone_cliente),
          document: documentoCliente,
          state_register: "ISENTO",
          address: pedido.endereco,
          complement: pedido.complemento || "",
          number: pedido.numero,
          district: pedido.bairro,
          city: pedido.cidade,
          postal_code: cleanDocument(pedido.cep),
          country_id: "BR",
          state_abbr: pedido.estado,
        },
        products: itens.map((item: ApiRecord) => ({
          name: `${item.nome}${item.modelo ? ` - ${item.modelo}` : ""} - ${item.tamanho}`,
          quantity: String(item.quantidade),
          unitary_value: String(toNumber(String(item.preco || ""))),
        })),
        volumes: [{ height: 4 + Math.max(0, quantidade - 1) * 2, width: 20, length: 30, weight: 0.3 * quantidade }],
        options,
      });
      if (!cart.response.ok) {
        console.error("Melhor Envio recusou o envio ao carrinho:", cart.response.status, cart.data);
        return NextResponse.json({ erro: "O Melhor Envio não aceitou os dados do envio. Confira os dados do remetente e do documento fiscal.", detalhes: cart.data?.errors || cart.data?.message }, { status: 422 });
      }
      shipmentId = String(cart.data?.id || cart.data?.data?.id || cart.data?.order?.id || "");
      if (!shipmentId) {
        return NextResponse.json({ erro: "O Melhor Envio não retornou o identificador da etiqueta." }, { status: 502 });
      }
      shipmentStatus = "created";
      await sql`
        UPDATE pedidos SET melhor_envio_order_id = ${shipmentId}, melhor_envio_status = ${shipmentStatus}, updated_at = NOW()
        WHERE id = ${pedido.id}
      `;
    }

    if (!["released", "generated", "received", "posted", "delivered"].includes(String(shipmentStatus))) {
      const checkout = await chamarMelhorEnvio(token, "/api/v2/me/shipment/checkout", { orders: [shipmentId] });
      if (!checkout.response.ok) {
        console.error("Falha ao comprar frete no Melhor Envio:", checkout.response.status, checkout.data);
        return NextResponse.json({ erro: "Não foi possível comprar a etiqueta. Confira o saldo e o limite da conta do Melhor Envio.", etiquetaCriada: true }, { status: 502 });
      }
      shipmentStatus = "released";
      await sql`
        UPDATE pedidos SET melhor_envio_status = ${shipmentStatus}, updated_at = NOW()
        WHERE id = ${pedido.id}
      `;
    }

    if (!["generated", "received", "posted", "delivered"].includes(String(shipmentStatus))) {
      const generated = await chamarMelhorEnvio(token, "/api/v2/me/shipment/generate", { orders: [shipmentId] });
      if (!generated.response.ok) {
        console.error("Falha ao gerar etiqueta no Melhor Envio:", generated.response.status, generated.data);
        return NextResponse.json({ erro: "A etiqueta foi paga, mas o Melhor Envio ainda não concluiu a geração. Tente novamente em instantes.", etiquetaPaga: true }, { status: 502 });
      }
      shipmentStatus = "generated";
      await sql`
        UPDATE pedidos SET melhor_envio_status = ${shipmentStatus}, updated_at = NOW()
        WHERE id = ${pedido.id}
      `;
    }

    await new Promise((resolve) => setTimeout(resolve, 1500));
    const print = await chamarMelhorEnvio(token, "/api/v2/me/shipment/print", { orders: [shipmentId] });
    const printUrl = print.data?.url || print.data?.data?.url || print.data?.[0]?.url || null;

    return NextResponse.json({
      sucesso: true,
      shipmentId,
      status: shipmentStatus,
      printUrl,
      aviso: print.response.ok ? undefined : "Etiqueta gerada. O link de impressão pode ser solicitado novamente no painel do Melhor Envio.",
    });
  } catch (error) {
    console.error("Erro ao gerar etiqueta do pedido:", error);
    return NextResponse.json({ erro: error instanceof Error ? error.message : "Não foi possível gerar a etiqueta." }, { status: 500 });
  }
}
