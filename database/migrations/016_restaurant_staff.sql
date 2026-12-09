-- Pantalla de mesero para celular: qué ve cada usuario, rol Mesero que trae el sistema,
-- personal del restaurante con PIN cifrado y ajustes del restaurante y del menú en el servidor.
ALTER TABLE auth_users ADD COLUMN app_screen TEXT NOT NULL DEFAULT 'full' CHECK(app_screen IN ('full','waiter','waiter_shared'));
ALTER TABLE custom_roles ADD COLUMN preset TEXT;

CREATE TABLE IF NOT EXISTS restaurant_staff (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('mesero','cocina','admin')),
  active INTEGER NOT NULL DEFAULT 1,
  pin_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_restaurant_staff_business ON restaurant_staff(business_id);

CREATE TABLE IF NOT EXISTS restaurant_prefs (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK(key IN ('settings','catalog')),
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (business_id, key)
);
