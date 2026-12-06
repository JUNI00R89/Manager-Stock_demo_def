-- Respuestas ya dadas a operaciones con encabezado Idempotency-Key. Una operación hecha sin
-- conexión se reenvía al volver internet; si ya había llegado, el servidor responde lo mismo
-- en vez de repetirla (p. ej. no cuenta dos veces una entrada de mercancía).
CREATE TABLE IF NOT EXISTS request_replays (
  business_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (business_id, idempotency_key)
);
