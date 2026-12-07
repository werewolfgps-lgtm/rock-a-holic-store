CREATE TABLE IF NOT EXISTS rockaholic_club_membros (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  cadastrado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consentimento_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rockaholic_club_cupons (
  id BIGSERIAL PRIMARY KEY,
  membro_id BIGINT NOT NULL REFERENCES rockaholic_club_membros(id) ON DELETE CASCADE,
  marco_compras INTEGER NOT NULL CHECK (marco_compras > 0 AND marco_compras % 10 = 0),
  codigo TEXT NOT NULL UNIQUE,
  desconto_centavos INTEGER NOT NULL DEFAULT 6990 CHECK (desconto_centavos > 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email_tentativa_em TIMESTAMPTZ,
  email_enviado_em TIMESTAMPTZ,
  reserva_chave TEXT UNIQUE,
  pedido_mercado_pago_id TEXT UNIQUE,
  reservado_em TIMESTAMPTZ,
  usado_em TIMESTAMPTZ,
  pedido_usado_id TEXT UNIQUE,
  UNIQUE (membro_id, marco_compras)
);

ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS cupom_clube TEXT,
  ADD COLUMN IF NOT EXISTS desconto_clube_centavos INTEGER NOT NULL DEFAULT 0;
