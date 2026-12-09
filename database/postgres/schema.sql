-- Generado por scripts/generate_postgres_schema.py. No lo edites a mano.
CREATE COLLATION IF NOT EXISTS nocase (provider = icu, locale = 'und-u-ks-level2', deterministic = false);
CREATE OR REPLACE FUNCTION ms_now() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') $$;
CREATE OR REPLACE FUNCTION ms_ts(value text, modifier text DEFAULT NULL) RETURNS timestamp LANGUAGE sql STABLE
  AS $$ SELECT (CASE WHEN lower(value) = 'now' THEN now() ELSE value::timestamptz END + COALESCE(modifier, '0')::interval) AT TIME ZONE 'UTC' $$;
CREATE OR REPLACE FUNCTION ms_datetime(value text, modifier text DEFAULT NULL) RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT to_char(ms_ts(value, modifier), 'YYYY-MM-DD HH24:MI:SS') $$;
CREATE OR REPLACE FUNCTION ms_date(value text, modifier text DEFAULT NULL) RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT to_char(ms_ts(value, modifier), 'YYYY-MM-DD') $$;
CREATE OR REPLACE FUNCTION ms_julianday(value text) RETURNS double precision LANGUAGE sql STABLE
  AS $$ SELECT extract(epoch FROM ms_ts(value)) / 86400.0 + 2440587.5 $$;
CREATE OR REPLACE FUNCTION round(value double precision, digits integer) RETURNS double precision LANGUAGE sql IMMUTABLE
  AS $$ SELECT round(value::numeric, digits)::double precision $$;
CREATE OR REPLACE FUNCTION max(a double precision, b double precision) RETURNS double precision LANGUAGE sql IMMUTABLE
  AS $$ SELECT GREATEST(a, b) $$;


CREATE TABLE businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT 'food',
  currency TEXT NOT NULL DEFAULT 'COP',
  tax_rate DOUBLE PRECISION NOT NULL DEFAULT 0.19,
  settings_json TEXT NOT NULL DEFAULT '{}',
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  suspension_reason TEXT NOT NULL DEFAULT '',
  suspension_description TEXT NOT NULL DEFAULT '',
  suspended_at TEXT,
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE qr_links (
  code TEXT PRIMARY KEY,
  destination TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE request_replays (
  business_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code BIGINT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  PRIMARY KEY (business_id, idempotency_key)
);

CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT ms_now());

CREATE TABLE audit_log (
  id BIGSERIAL PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE auth_users (
  id TEXT PRIMARY KEY,
  business_id TEXT REFERENCES businesses(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('superadmin','owner','business_admin','cashier')),
  custom_role_id TEXT,
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now()
, hidden_nav TEXT NOT NULL DEFAULT '[]', terms_accepted_at TEXT, terms_version TEXT, app_screen TEXT NOT NULL DEFAULT 'full' CHECK(app_screen IN ('full','waiter','waiter_shared')));

CREATE TABLE billing_profiles (
  business_id TEXT PRIMARY KEY REFERENCES businesses(id),
  profile_json TEXT NOT NULL DEFAULT '{}',
  revision BIGINT NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE business_subscriptions (
                business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
                plan_id TEXT NOT NULL DEFAULT 'free',
                status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','pending_payment','expired','cancelled')),
                pending_plan_id TEXT,
                started_at TEXT NOT NULL DEFAULT ms_now(),
                expires_at TEXT,
                updated_at TEXT NOT NULL DEFAULT ms_now()
            );

CREATE TABLE business_type_transitions (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  old_type TEXT NOT NULL,
  new_type TEXT NOT NULL,
  old_settings_json TEXT NOT NULL,
  cleanup_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','restored','expired','preserved')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  cleaned_at TEXT
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'CC',
  document_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  municipality_code TEXT NOT NULL DEFAULT '',
  person_type TEXT NOT NULL DEFAULT 'natural',
  tax_responsibilities TEXT NOT NULL DEFAULT '',
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  revision BIGINT NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
, credit_limit DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(credit_limit >= 0));

CREATE TABLE hotel_rooms (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  room_number TEXT NOT NULL,
  room_type TEXT NOT NULL DEFAULT 'double',
  floor BIGINT NOT NULL DEFAULT 1 CHECK(floor >= 0),
  capacity BIGINT NOT NULL DEFAULT 2 CHECK(capacity > 0),
  price_per_night DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(price_per_night >= 0),
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available','occupied','reserved','maintenance','cleaning')),
  amenities_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT ms_now(),
  cleaning_status TEXT NOT NULL DEFAULT 'inspeccionada',
  cleaning_assignee TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id, room_number)
);

CREATE TABLE product_categories (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE product_option_groups (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  min_select BIGINT NOT NULL DEFAULT 0 CHECK(min_select >= 0),
  max_select BIGINT NOT NULL DEFAULT 1 CHECK(max_select >= 1 AND max_select >= min_select),
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE restaurant_prefs (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK(key IN ('settings','catalog')),
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  PRIMARY KEY (business_id, key)
);

CREATE TABLE restaurant_staff (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('mesero','cocina','admin')),
  active BIGINT NOT NULL DEFAULT 1,
  pin_hash TEXT,
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE restaurant_tables (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  number BIGINT NOT NULL,
  zone TEXT NOT NULL DEFAULT '',
  capacity BIGINT NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE service_catalog (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_minutes BIGINT NOT NULL DEFAULT 30 CHECK(duration_minutes > 0),
  price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(price >= 0),
  category TEXT NOT NULL DEFAULT 'Servicios principales',
  color TEXT NOT NULL DEFAULT '#315F68',
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,name)
);

CREATE TABLE service_professionals (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#315F68',
  availability_json TEXT NOT NULL DEFAULT '[]',
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now(), buffer_minutes BIGINT NOT NULL DEFAULT 0, days_off_json TEXT NOT NULL DEFAULT '[]', schedule_revision BIGINT NOT NULL DEFAULT 1,
  UNIQUE(business_id,name)
);

CREATE TABLE subscription_payments (
  rowid BIGSERIAL NOT NULL,
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
                plan_id TEXT NOT NULL,
                amount_cop BIGINT NOT NULL,
                payment_reference TEXT NOT NULL UNIQUE,
                period_start TEXT NOT NULL,
                period_end TEXT NOT NULL,
                recorded_by TEXT,
                created_at TEXT NOT NULL DEFAULT ms_now()
            );

CREATE TABLE suppliers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  active BIGINT NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE warehouse_locations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  zone TEXT NOT NULL DEFAULT '',
  aisle TEXT NOT NULL DEFAULT '',
  rack TEXT NOT NULL DEFAULT '',
  level BIGINT NOT NULL DEFAULT 1 CHECK(level >= 0),
  capacity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(capacity >= 0),
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id, code)
);

CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ms_now()
, persistent BIGINT NOT NULL DEFAULT 0);

CREATE TABLE billing_drafts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  source_type TEXT NOT NULL CHECK(source_type IN ('sale','hotel')),
  source_id TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  snapshot_json TEXT NOT NULL,
  snapshot_hash TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES auth_users(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,source_type,source_id)
);

CREATE TABLE cash_sessions (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  opened_by TEXT NOT NULL,
  opened_by_user_id TEXT REFERENCES auth_users(id),
  opening_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  closing_amount DOUBLE PRECISION,
  expected_amount DOUBLE PRECISION,
  difference DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
  opened_at TEXT NOT NULL DEFAULT ms_now(),
  closed_at TEXT
);

CREATE TABLE custom_roles (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  permissions_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL REFERENCES auth_users(id),
  created_at TEXT NOT NULL DEFAULT ms_now(), preset TEXT,
  UNIQUE(business_id, name)
);

CREATE TABLE customer_operations (
  business_id TEXT NOT NULL REFERENCES businesses(id),
  source_type TEXT NOT NULL CHECK(source_type IN ('sale','hotel','appointment')),
  source_id TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  customer_snapshot TEXT NOT NULL,
  PRIMARY KEY(business_id,source_type,source_id)
);

CREATE TABLE hotel_reservations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  room_id TEXT NOT NULL REFERENCES hotel_rooms(id),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL DEFAULT '',
  guest_phone TEXT NOT NULL DEFAULT '',
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','checkin','checkout','cancelled')),
  advance DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(advance >= 0),
  total_charges DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(total_charges >= 0),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  CHECK(check_out > check_in)
);

CREATE TABLE inventory_operations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  operation_type TEXT NOT NULL CHECK(operation_type IN ('purchase','customer_return','donation','consumption','waste','adjustment','transfer','count','production','opening','other')),
  supplier_id TEXT REFERENCES suppliers(id),
  reference TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  reason_code TEXT NOT NULL DEFAULT '',
  invoice_ref TEXT NOT NULL DEFAULT '',
  attachment_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE inventory_transfers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  origin_location_id TEXT REFERENCES warehouse_locations(id),
  destination_location_id TEXT REFERENCES warehouse_locations(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','in_transit','received','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ms_now(),
  sent_at TEXT,
  received_at TEXT
);

CREATE TABLE physical_counts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'closed' CHECK(status IN ('open','closed','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ms_now(),
  closed_at TEXT
, idempotency_key TEXT, request_hash TEXT, approved_by TEXT REFERENCES auth_users(id));

CREATE TABLE platform_audit (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES auth_users(id),
  action TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  price DOUBLE PRECISION NOT NULL CHECK(price >= 0),
  cost DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(cost >= 0),
  stock DOUBLE PRECISION NOT NULL DEFAULT 0,
  min_stock DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(min_stock >= 0),
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  product_type TEXT NOT NULL DEFAULT 'sale_item' CHECK(product_type IN ('sale_item','ingredient','supplies')),
  unit TEXT NOT NULL DEFAULT 'unidad',
  supplier_id TEXT REFERENCES suppliers(id),
  barcode TEXT NOT NULL DEFAULT '',
  track_lots BIGINT NOT NULL DEFAULT 0 CHECK(track_lots IN (0,1)),
  default_location_id TEXT REFERENCES warehouse_locations(id),
  active BIGINT NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id, sku)
);

CREATE TABLE purchase_orders (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','partial','received','cancelled')),
  expected_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_by_name TEXT NOT NULL DEFAULT '',
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE support_cases (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_review','awaiting_business','resolved','closed')),
  created_by TEXT REFERENCES auth_users(id),
  updated_by TEXT REFERENCES auth_users(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE customer_credit_payments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  amount DOUBLE PRECISION NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL CHECK(method IN ('cash','card','digital','transfer')),
  provider TEXT,
  reference TEXT NOT NULL DEFAULT '',
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES auth_users(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,idempotency_key)
);

CREATE TABLE hotel_account_closures (
  reservation_id TEXT PRIMARY KEY REFERENCES hotel_reservations(id),
  business_id TEXT NOT NULL REFERENCES businesses(id),
  receipt_id TEXT NOT NULL UNIQUE,
  closed_at TEXT NOT NULL,
  receipt_json TEXT NOT NULL
);

CREATE TABLE hotel_charges (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  reservation_id TEXT NOT NULL REFERENCES hotel_reservations(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  unit_price DOUBLE PRECISION NOT NULL CHECK(unit_price >= 0),
  total DOUBLE PRECISION NOT NULL CHECK(total >= 0),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  cancelled_at TEXT,
  UNIQUE(business_id, reservation_id, idempotency_key)
);

CREATE TABLE hotel_payments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  reservation_id TEXT NOT NULL REFERENCES hotel_reservations(id),
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  amount DOUBLE PRECISION NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL CHECK(method IN ('cash','card','transfer','digital')),
  reference TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,reservation_id,idempotency_key)
);

CREATE TABLE product_lots (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_code TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  expiry_date TEXT,
  unit_cost DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(unit_cost >= 0),
  location_id TEXT REFERENCES warehouse_locations(id),
  received_at TEXT NOT NULL DEFAULT ms_now(),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id, product_id, lot_code)
);

CREATE TABLE product_option_links (
  business_id TEXT NOT NULL REFERENCES businesses(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  group_id TEXT NOT NULL REFERENCES product_option_groups(id),
  position BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY(product_id, group_id)
);

CREATE TABLE product_options (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  group_id TEXT NOT NULL REFERENCES product_option_groups(id),
  name TEXT NOT NULL,
  price_delta DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(price_delta >= 0),
  ingredient_id TEXT REFERENCES products(id),
  ingredient_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(ingredient_quantity >= 0),
  position BIGINT NOT NULL DEFAULT 0,
  active BIGINT NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);

CREATE TABLE product_substitutions (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  substitute_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  priority BIGINT NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(business_id, product_id, substitute_id)
);

CREATE TABLE purchase_order_items (
  id BIGSERIAL PRIMARY KEY,
  purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity_ordered DOUBLE PRECISION NOT NULL CHECK(quantity_ordered > 0),
  quantity_received DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(quantity_received >= 0),
  unit_cost DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(unit_cost >= 0),
  unit TEXT NOT NULL DEFAULT ''
);

CREATE TABLE recipes (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  yield_quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
  instructions TEXT NOT NULL DEFAULT '',
  UNIQUE(product_id)
);

CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  idempotency_key TEXT NOT NULL,
  customer TEXT NOT NULL DEFAULT 'Cliente general',
  payment_method TEXT NOT NULL DEFAULT 'cash',
  currency TEXT NOT NULL DEFAULT 'COP',
  subtotal DOUBLE PRECISION NOT NULL CHECK(subtotal >= 0),
  line_discount DOUBLE PRECISION NOT NULL DEFAULT 0,
  global_discount DOUBLE PRECISION NOT NULL DEFAULT 0,
  tax_rate DOUBLE PRECISION NOT NULL DEFAULT 0.19,
  tax DOUBLE PRECISION NOT NULL DEFAULT 0,
  total DOUBLE PRECISION NOT NULL CHECK(total >= 0),
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed','pending','cancelled')),
  created_by TEXT,
  cash_session_id TEXT REFERENCES cash_sessions(id),
  created_at TEXT NOT NULL DEFAULT ms_now(), request_hash TEXT,
  UNIQUE(business_id, idempotency_key)
);

CREATE TABLE supplier_price_history (
  id BIGSERIAL PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_id TEXT REFERENCES suppliers(id),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  unit_cost DOUBLE PRECISION NOT NULL CHECK(unit_cost >= 0),
  source TEXT NOT NULL DEFAULT '',
  reference_type TEXT NOT NULL DEFAULT '',
  reference_id TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE supplier_products (
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  PRIMARY KEY(supplier_id, product_id)
);

CREATE TABLE support_messages (
  id BIGSERIAL PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES support_cases(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES auth_users(id),
  sender_role TEXT NOT NULL,
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 4000),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  read_at TEXT
);

CREATE TABLE hotel_refunds (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  reservation_id TEXT NOT NULL REFERENCES hotel_reservations(id),
  payment_id TEXT NOT NULL REFERENCES hotel_payments(id),
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  amount DOUBLE PRECISION NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL CHECK(method IN ('cash','card','transfer','digital')),
  reason TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,reservation_id,idempotency_key)
);

CREATE TABLE inventory_transfer_items (
  id BIGSERIAL PRIMARY KEY,
  transfer_id TEXT NOT NULL REFERENCES inventory_transfers(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  lot_id TEXT REFERENCES product_lots(id),
  lot_code TEXT NOT NULL DEFAULT '',
  expiry_date TEXT,
  unit_cost DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  rowid BIGSERIAL NOT NULL,
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  channel TEXT NOT NULL DEFAULT 'counter' CHECK(channel IN ('counter','takeaway','delivery','table')),
  customer TEXT NOT NULL DEFAULT 'Cliente general',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','preparing','ready','delivered','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  total DOUBLE PRECISION NOT NULL DEFAULT 0,
  table_number BIGINT,
  waiter TEXT NOT NULL DEFAULT '',
  restaurant_metadata TEXT NOT NULL DEFAULT '{}',
  stock_consumed BIGINT NOT NULL DEFAULT 0 CHECK(stock_consumed IN (0,1)),
  sale_id TEXT REFERENCES sales(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE recipe_items (
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  ingredient_id TEXT NOT NULL REFERENCES products(id),
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  unit TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(recipe_id, ingredient_id)
);

CREATE TABLE sale_items (
  id BIGSERIAL PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  product_id TEXT REFERENCES products(id), -- NULL en líneas de servicio (citas cobradas)
  product_name TEXT NOT NULL,
  sku_snapshot TEXT NOT NULL DEFAULT '',
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  unit_price DOUBLE PRECISION NOT NULL CHECK(unit_price >= 0),
  unit_cost_snapshot DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(unit_cost_snapshot >= 0),
  discount_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  line_total DOUBLE PRECISION NOT NULL CHECK(line_total >= 0)
);

CREATE TABLE "sale_payments" (
  id BIGSERIAL PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  method TEXT NOT NULL CHECK(method IN ('cash','card','digital','transfer','credit')),
  amount DOUBLE PRECISION NOT NULL CHECK(amount >= 0),
  provider TEXT,
  reference TEXT NOT NULL DEFAULT ''
);

CREATE TABLE sale_returns (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  sale_id TEXT NOT NULL REFERENCES sales(id),
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  reason TEXT NOT NULL,
  total DOUBLE PRECISION NOT NULL CHECK(total >= 0),
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES auth_users(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  UNIQUE(business_id,idempotency_key)
);

CREATE TABLE service_appointments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL REFERENCES service_catalog(id),
  professional_id TEXT NOT NULL REFERENCES service_professionals(id),
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL DEFAULT '',
  client_phone TEXT NOT NULL DEFAULT '',
  service_name_snapshot TEXT NOT NULL,
  professional_name_snapshot TEXT NOT NULL,
  duration_minutes BIGINT NOT NULL CHECK(duration_minutes > 0),
  price_snapshot DOUBLE PRECISION NOT NULL CHECK(price_snapshot >= 0),
  appointment_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','confirmed','attended','cancelled','no_show')),
  notes TEXT NOT NULL DEFAULT '',
  sale_id TEXT REFERENCES sales(id),
  created_at TEXT NOT NULL DEFAULT ms_now(),
  updated_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE inventory_movements (
  id BIGSERIAL PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  sale_id TEXT REFERENCES sales(id),
  order_id TEXT REFERENCES orders(id),
  operation_id TEXT REFERENCES inventory_operations(id),
  lot_id TEXT REFERENCES product_lots(id),
  location_id TEXT REFERENCES warehouse_locations(id),
  movement_type TEXT NOT NULL CHECK(movement_type IN ('opening','purchase','customer_return','donation','sale','sale_cancelled','recipe_consumption','consumption','adjustment','transfer_in','transfer_out','waste','count_adjustment','production')),
  quantity_delta DOUBLE PRECISION NOT NULL,
  stock_before DOUBLE PRECISION NOT NULL,
  stock_after DOUBLE PRECISION NOT NULL,
  unit_cost DOUBLE PRECISION NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_by_name TEXT NOT NULL DEFAULT '',
  reference_type TEXT NOT NULL DEFAULT '',
  reference_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ms_now()
);

CREATE TABLE inventory_transfer_allocations (
  id BIGSERIAL PRIMARY KEY,
  transfer_item_id BIGINT NOT NULL REFERENCES inventory_transfer_items(id) ON DELETE CASCADE,
  lot_code TEXT NOT NULL DEFAULT '',
  expiry_date TEXT,
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  unit_cost DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  unit_price DOUBLE PRECISION NOT NULL CHECK(unit_price >= 0),
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE sale_item_options (
  rowid BIGSERIAL NOT NULL,
  sale_item_id BIGINT NOT NULL REFERENCES sale_items(id),
  option_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  option_name TEXT NOT NULL,
  price_delta DOUBLE PRECISION NOT NULL,
  ingredient_id TEXT,
  ingredient_quantity DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE sale_return_items (
  id BIGSERIAL PRIMARY KEY,
  return_id TEXT NOT NULL REFERENCES sale_returns(id),
  sale_item_id BIGINT NOT NULL REFERENCES sale_items(id),
  quantity DOUBLE PRECISION NOT NULL CHECK(quantity > 0),
  restock BIGINT NOT NULL CHECK(restock IN (0,1)),
  amount DOUBLE PRECISION NOT NULL CHECK(amount >= 0),
  UNIQUE(return_id,sale_item_id)
);

CREATE TABLE "sale_return_payments" (
  return_id TEXT NOT NULL REFERENCES sale_returns(id),
  method TEXT NOT NULL CHECK(method IN ('cash','card','digital','transfer','credit')),
  amount DOUBLE PRECISION NOT NULL CHECK(amount > 0),
  PRIMARY KEY(return_id,method)
);

CREATE TABLE service_return_amounts (
  return_id TEXT PRIMARY KEY REFERENCES sale_returns(id),
  amount DOUBLE PRECISION NOT NULL CHECK(amount > 0)
);

CREATE TABLE service_sale_lines (
  sale_id TEXT PRIMARY KEY REFERENCES sales(id),
  appointment_id TEXT NOT NULL UNIQUE REFERENCES service_appointments(id),
  service_id TEXT NOT NULL REFERENCES service_catalog(id),
  service_name TEXT NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL CHECK(unit_price >= 0),
  line_total DOUBLE PRECISION NOT NULL CHECK(line_total >= 0)
);

CREATE TABLE order_item_options (
  rowid BIGSERIAL NOT NULL,
  order_item_id BIGINT NOT NULL REFERENCES order_items(id),
  option_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  option_name TEXT NOT NULL,
  price_delta DOUBLE PRECISION NOT NULL,
  ingredient_id TEXT,
  ingredient_quantity DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE physical_count_items (
  id BIGSERIAL PRIMARY KEY,
  count_id TEXT NOT NULL REFERENCES physical_counts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  system_quantity DOUBLE PRECISION NOT NULL,
  counted_quantity DOUBLE PRECISION NOT NULL,
  difference DOUBLE PRECISION NOT NULL,
  adjustment_movement_id BIGINT REFERENCES inventory_movements(id),
  created_at TEXT NOT NULL DEFAULT ms_now()
, observed_movement_id BIGINT NOT NULL DEFAULT 0);

CREATE INDEX idx_auth_sessions_user ON auth_sessions(user_id);

CREATE INDEX idx_auth_users_business ON auth_users(business_id,role,active);

CREATE INDEX idx_business_transitions_pending ON business_type_transitions(status, expires_at);

CREATE INDEX idx_cash_sessions_user_status ON cash_sessions(business_id,opened_by_user_id,status,opened_at DESC);

CREATE INDEX idx_credit_payments_cash ON customer_credit_payments(cash_session_id);

CREATE INDEX idx_credit_payments_customer ON customer_credit_payments(business_id,customer_id);

CREATE UNIQUE INDEX idx_customer_document ON customers(business_id,document_type,document_number) WHERE document_number <> '';

CREATE INDEX idx_customer_search ON customers(business_id,active,name);

CREATE INDEX idx_hotel_charges_reservation ON hotel_charges(business_id,reservation_id);

CREATE INDEX idx_hotel_payments_cash ON hotel_payments(cash_session_id,method);

CREATE INDEX idx_hotel_payments_period ON hotel_payments(business_id,created_at);

CREATE INDEX idx_hotel_refunds_cash ON hotel_refunds(cash_session_id,method);

CREATE INDEX idx_hotel_refunds_payment ON hotel_refunds(payment_id);

CREATE INDEX idx_hotel_refunds_period ON hotel_refunds(business_id,created_at);

CREATE INDEX idx_hotel_reservations_business_dates ON hotel_reservations(business_id,check_in,check_out,status);

CREATE INDEX idx_hotel_rooms_business_status ON hotel_rooms(business_id,status,room_number);

CREATE INDEX idx_inventory_movements_business_date ON inventory_movements(business_id, created_at DESC);

CREATE INDEX idx_inventory_movements_product_date ON inventory_movements(product_id, created_at DESC);

CREATE INDEX idx_inventory_movements_reference ON inventory_movements(business_id, reference_type, reference_id);

CREATE INDEX idx_inventory_movements_sale ON inventory_movements(sale_id);

CREATE INDEX idx_inventory_movements_type ON inventory_movements(business_id, movement_type, created_at DESC);

CREATE INDEX idx_inventory_operations_business ON inventory_operations(business_id,created_at DESC);

CREATE INDEX idx_inventory_transfer_allocations_item ON inventory_transfer_allocations(transfer_item_id);

CREATE INDEX idx_inventory_transfer_items_transfer ON inventory_transfer_items(transfer_id);

CREATE INDEX idx_inventory_transfers_business ON inventory_transfers(business_id,status,created_at DESC);

CREATE INDEX idx_order_item_options_item ON order_item_options(order_item_id);

CREATE INDEX idx_orders_business_status ON orders(business_id, status);

CREATE INDEX idx_orders_table ON orders(business_id, table_number);

CREATE INDEX idx_physical_count_items_count ON physical_count_items(count_id);

CREATE UNIQUE INDEX idx_count_request ON physical_counts(business_id,idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE INDEX idx_physical_counts_business ON physical_counts(business_id,created_at DESC);

CREATE UNIQUE INDEX idx_product_categories_name_ci ON product_categories(business_id, lower(trim(name)));

CREATE INDEX idx_product_lots_expiry ON product_lots(business_id,expiry_date);

CREATE INDEX idx_product_lots_fefo ON product_lots(business_id,product_id,expiry_date,received_at);

CREATE INDEX idx_product_lots_location ON product_lots(business_id,location_id);

CREATE INDEX idx_option_groups_business ON product_option_groups(business_id, active);

CREATE INDEX idx_option_links_group ON product_option_links(group_id);

CREATE INDEX idx_options_group ON product_options(group_id, active, position);

CREATE INDEX idx_products_barcode ON products(business_id,barcode);

CREATE INDEX idx_products_business_active ON products(business_id, active);

CREATE INDEX idx_products_supplier ON products(business_id,supplier_id);

CREATE INDEX idx_purchase_order_items_order ON purchase_order_items(purchase_order_id);

CREATE INDEX idx_purchase_orders_business ON purchase_orders(business_id,status,created_at DESC);

CREATE INDEX idx_restaurant_staff_business ON restaurant_staff(business_id);

CREATE UNIQUE INDEX idx_restaurant_tables_number ON restaurant_tables(business_id, number);

CREATE INDEX idx_sale_item_options_item ON sale_item_options(sale_item_id);

CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);

CREATE INDEX idx_sale_payments_sale ON sale_payments(sale_id);

CREATE INDEX idx_sale_returns_business_sale ON sale_returns(business_id,sale_id);

CREATE INDEX idx_sale_returns_cash ON sale_returns(cash_session_id);

CREATE INDEX idx_sales_business_date ON sales(business_id, created_at DESC);

CREATE INDEX idx_service_appointments_business_date ON service_appointments(business_id,appointment_date,start_time,status);

CREATE INDEX idx_service_appointments_professional_slot ON service_appointments(business_id,professional_id,appointment_date,start_time,end_time,status);

CREATE INDEX idx_service_catalog_business_active ON service_catalog(business_id,active,name);

CREATE INDEX idx_service_professionals_business_active ON service_professionals(business_id,active,name);

CREATE INDEX idx_subscription_payments_business ON subscription_payments(business_id,created_at DESC);

CREATE INDEX idx_supplier_price_history_product ON supplier_price_history(business_id,product_id,created_at DESC);

CREATE INDEX idx_support_cases_business_status ON support_cases(business_id,status,updated_at DESC);

CREATE INDEX idx_support_messages_case ON support_messages(case_id,id);

CREATE INDEX idx_warehouse_locations_business ON warehouse_locations(business_id,active,zone,code);

INSERT INTO "qr_links" (code, destination, updated_by, updated_at) VALUES ('afiche', '/', NULL, '2026-12-07 00:00:00');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('001_customers_billing.sql', 'a4b68ace4a93755c905f903989910002b7c525dcae75fc7d29476d62a0a60205');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('002_sale_returns.sql', '60dee7e3509ac5baee84c1c57b7965eb8c05c81637913ca3dd9f9e494e33256d');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('003_service_checkout.sql', 'a0df9df924653ac81530bcea876a33b0264de244d28eb933b1a0cfcf89f4fbc2');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('004_professional_schedule.sql', 'cb82f3461002308af84930f7f6fda366ceca20255f3b17517706ca3d90a8713b');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('005_count_reviews.sql', '94676bd1b13d31b3a1159ff3207c40a80718d149d1fcb6165ce328f2e30f8376');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('006_service_returns.sql', 'e93c9018ae08644151915bc2630ffb02207c037dea8f1f7cdd14c3e7e3b35261');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('007_sale_request_hash.sql', 'c0fb852e637e73c5ae7c0bcef70a2282bf092c48040d61c793524e5832da2ec8');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('008_digital_payment_provider.sql', 'bce8a2cfa93ef1985fe73e955a403a0369229124e6c02f35eb86bfd296eef93b');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('009_customer_credit.sql', 'a43a9b1a0cfb9ef528fe36966283b1fdb37383db9b774a3173096fcdce9cf1dd');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('010_user_nav_preferences.sql', '3901e83f86e6e68acc1a054282f303a9e8e4db6c9c4c0c1ef9ee37738768cb4e');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('011_product_options.sql', '54f84e9ce7e5099a5c7aabe7120072b3bb2f38246999d9d4762fe0720402a387');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('012_drop_legacy_users.sql', 'd5904ff43a85a5123cbed4641dcedd8427d514ad5e138e949712c415e87517ac');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('013_session_and_terms.sql', 'd8cf2fc74894b491ef5e7f874670446a75c32f63937a5678b330ce1c7c2e223c');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('014_request_replays.sql', '1a3cc2f29c722d3463d487868231c4317aba0672b975a430bd7332a208425a54');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('015_qr_links.sql', 'eac13d6dcb8c409edb01de2f3c7aa470773dad9a4cd30fdabe898851ad07188c');

INSERT INTO "schema_migrations" (version, checksum) VALUES ('016_restaurant_staff.sql', '3a27607df367a382bf38edc6237aa82fdae181781d76bb4547b1d57fec471ab3');
