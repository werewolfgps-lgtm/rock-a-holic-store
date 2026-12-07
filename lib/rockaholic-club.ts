import { neon } from "@neondatabase/serverless";

export const CLUB_REWARD_CENTS = 6990;
export const CLUB_PURCHASES_PER_REWARD = 10;

type ClubReward = {
  id: number;
  codigo: string;
  desconto_centavos: number;
};

function getSql() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL não configurada.");
  return neon(databaseUrl);
}

export function normalizarEmailClub(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

export function normalizarCodigoCupom(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

export async function inscreverNoClub(emailInput: unknown) {
  const sql = getSql();
  const email = normalizarEmailClub(emailInput);
  const rows = await sql`
    INSERT INTO rockaholic_club_membros (email)
    VALUES (${email})
    ON CONFLICT (email) DO NOTHING
    RETURNING id
  `;
  return { novo: rows.length > 0 };
}

export async function buscarCupomDisponivel(emailInput: unknown, codigoInput: unknown) {
  const sql = getSql();
  const email = normalizarEmailClub(emailInput);
  const codigo = normalizarCodigoCupom(codigoInput);
  const rows = (await sql`
    SELECT r.id, r.codigo, r.desconto_centavos
    FROM rockaholic_club_cupons r
    JOIN rockaholic_club_membros m ON m.id = r.membro_id
    WHERE m.email = ${email}
      AND r.codigo = ${codigo}
      AND r.usado_em IS NULL
      AND r.reserva_chave IS NULL
    LIMIT 1
  `) as ClubReward[];
  return rows[0] ?? null;
}

export async function reservarCupomClub(emailInput: unknown, codigoInput: unknown, reservaChave: string) {
  const sql = getSql();
  const email = normalizarEmailClub(emailInput);
  const codigo = normalizarCodigoCupom(codigoInput);
  const rows = (await sql`
    UPDATE rockaholic_club_cupons r
    SET reserva_chave = ${reservaChave}, reservado_em = NOW()
    FROM rockaholic_club_membros m
    WHERE r.membro_id = m.id
      AND m.email = ${email}
      AND r.codigo = ${codigo}
      AND r.usado_em IS NULL
      AND r.reserva_chave IS NULL
    RETURNING r.id, r.codigo, r.desconto_centavos
  `) as ClubReward[];
  return rows[0] ?? null;
}

export async function vincularCupomAoPedido(reservaChave: string, pedidoMercadoPago: string) {
  const sql = getSql();
  const rows = await sql`
    UPDATE rockaholic_club_cupons
    SET pedido_mercado_pago_id = ${pedidoMercadoPago}
    WHERE reserva_chave = ${reservaChave}
      AND usado_em IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}

export async function soltarReservaCupom(reservaChave: string) {
  const sql = getSql();
  await sql`
    UPDATE rockaholic_club_cupons
    SET reserva_chave = NULL, pedido_mercado_pago_id = NULL, reservado_em = NULL
    WHERE reserva_chave = ${reservaChave}
      AND usado_em IS NULL
  `;
}

export async function buscarReservaCupom(emailInput: unknown, codigoInput: unknown, reservaChave: string, pedidoMercadoPago: string) {
  const sql = getSql();
  const email = normalizarEmailClub(emailInput);
  const codigo = normalizarCodigoCupom(codigoInput);
  const rows = (await sql`
    SELECT r.id, r.codigo, r.desconto_centavos
    FROM rockaholic_club_cupons r
    JOIN rockaholic_club_membros m ON m.id = r.membro_id
    WHERE m.email = ${email}
      AND r.codigo = ${codigo}
      AND r.reserva_chave = ${reservaChave}
      AND (r.pedido_mercado_pago_id IS NULL OR r.pedido_mercado_pago_id = ${pedidoMercadoPago})
      AND r.usado_em IS NULL
    LIMIT 1
  `) as ClubReward[];
  return rows[0] ?? null;
}

export async function usarCupomEmPedidoGratis(emailInput: unknown, codigoInput: unknown, pedidoId: string) {
  const sql = getSql();
  const email = normalizarEmailClub(emailInput);
  const codigo = normalizarCodigoCupom(codigoInput);
  const rows = await sql`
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
  return rows.length > 0;
}
