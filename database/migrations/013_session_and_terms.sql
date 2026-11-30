-- Sesión "mantener iniciada" (30 días renovables) y aceptación de términos y política de datos (Ley 1581 de 2012).
ALTER TABLE auth_sessions ADD COLUMN persistent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE auth_users ADD COLUMN terms_version TEXT;
