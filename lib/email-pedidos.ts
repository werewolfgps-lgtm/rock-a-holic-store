import { createTransport } from "nodemailer";

type EnviarEmailArgs = {
  para: string;
  assunto: string;
  texto: string;
  html: string;
  chaveIdempotencia: string;
};

export async function enviarEmailPedido({
  para,
  assunto,
  texto,
  html,
  chaveIdempotencia,
}: EnviarEmailArgs) {
  const usuario = process.env.GMAIL_USER;
  const senhaAplicativo = process.env.GMAIL_APP_PASSWORD?.replaceAll(" ", "");
  const responderPara = process.env.ORDER_EMAIL_REPLY_TO || usuario;

  if (!usuario || !senhaAplicativo) {
    throw new Error("Envio pelo Gmail não configurado.");
  }

  const transporter = createTransport({
    service: "gmail",
    auth: {
      user: usuario,
      pass: senhaAplicativo,
    },
  });

  try {
    await transporter.sendMail({
      from: `Rock-a-Holic Store <${usuario}>`,
      to: para,
      ...(responderPara ? { replyTo: responderPara } : {}),
      subject: assunto,
      text: texto,
      html,
      headers: {
        "X-Order-Idempotency-Key": chaveIdempotencia,
      },
    });
  } catch (error) {
    console.error("Falha ao enviar e-mail do pedido pelo Gmail:", error);
    throw new Error("Não foi possível enviar o e-mail do pedido.");
  } finally {
    transporter.close();
  }
}

export function escaparHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function formatarMoeda(value: unknown) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
