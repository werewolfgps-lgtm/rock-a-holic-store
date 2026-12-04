ALTER TABLE produtos
  ADD COLUMN IF NOT EXISTS destaque BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ordem_destaque INTEGER;

CREATE INDEX IF NOT EXISTS produtos_destaque_ordem_idx
  ON produtos (ordem_destaque)
  WHERE destaque = TRUE;
