ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS email_confirmacao_enviado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_status_notificado TEXT,
  ADD COLUMN IF NOT EXISTS documento_cliente TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_order_id TEXT,
  ADD COLUMN IF NOT EXISTS frete_id TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_status TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_tracking TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_evento_notificado TEXT,
  ADD COLUMN IF NOT EXISTS melhor_envio_atualizado_em TIMESTAMPTZ;
