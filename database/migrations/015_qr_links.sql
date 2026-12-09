-- QR impresos (afiches): el QR lleva siempre a /qr/<code>, que nunca cambia; el SUPERADMIN
-- elige desde la plataforma a dónde manda cada uno, sin volver a imprimir.
CREATE TABLE IF NOT EXISTS qr_links (
  code TEXT PRIMARY KEY,
  destination TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO qr_links (code, destination, updated_at) SELECT 'afiche', '/', '2026-12-07 00:00:00' WHERE NOT EXISTS (SELECT 1 FROM qr_links WHERE code = 'afiche');
