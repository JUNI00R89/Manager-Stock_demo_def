"""Un negocio no puede ver ni tocar datos de otro, aunque cambie los ids de la solicitud.

Recorre todas las rutas de la API (desde OpenAPI) como propietario de un negocio
"atacante" usando ids de los 5 negocios de demostración (tienda, comidas, hotel,
servicios y bodega). Antes de atacar a cada uno, el atacante copia su tipo y sus
módulos y tiene el plan más alto: así el servidor no lo frena por "módulo no
activo" sino, si lo hace, por ser de otro negocio.

Exige que:
- ninguna ruta con id ajeno (en la URL o en el cuerpo) responda con éxito ni con error 500;
- los listados no incluyan registros ajenos;
- los datos de las víctimas queden idénticos.
"""
# solo-sqlite: rellena tablas leyendo el esquema de SQLite.
from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-aislamiento-")
DB = Path(TEMP.name) / "manager_stock_test.db"
os.environ["MANAGER_STOCK_DB"] = str(DB)
sys.path.insert(0, str(ROOT))

_seed_env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
for script in ("seed_demo_data.py", "seed_hotel_demo_data.py"):
    subprocess.run([sys.executable, str(ROOT / "scripts" / script), "--allow-demo-data"], cwd=ROOT, env=_seed_env,
                   check=True, capture_output=True)

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402

PASSWORD = "PruebaSegura123!"
VICTIMS = ["DEMO-RETAIL-001", "DEMO-FOOD-001", "DEMO-HOTEL-001", "DEMO-SERVICES-001", "DEMO-WAREHOUSE-001"]
SAFE = {403, 404}  # rechazos válidos ante un id ajeno

# Parámetro de la URL o campo del cuerpo -> tabla de la que sale el id ajeno.
ID_TABLES = {
    "product": "products", "substitute": "products", "barcode": "products", "customer": "customers",
    "cashsession": "cash_sessions", "session": "cash_sessions", "table": "restaurant_tables", "room": "hotel_rooms",
    "reservation": "hotel_reservations", "charge": "hotel_charges", "professional": "service_professionals",
    "service": "service_catalog", "appointment": "service_appointments", "order": "orders", "supplier": "suppliers",
    "location": "warehouse_locations", "lot": "product_lots", "category": "product_categories",
    "group": "product_option_groups", "option": "product_options", "recipe": "recipes", "role": "custom_roles",
    "user": "auth_users", "sale": "sales", "count": "physical_counts", "transfer": "inventory_transfers",
    "purchaseorder": "purchase_orders", "transition": "business_type_transitions", "case": "support_cases",
    "business": "businesses", "idempotencykey": "sales", "return": "sale_returns", "movement": "inventory_movements",
    "staff": "restaurant_staff",
}
# Parámetros de la URL que no son ids de un negocio: se prueban con un valor fijo
# (el QR del afiche es de toda la plataforma).
FIXED_PARAMS = {"key": "settings", "code": "afiche"}
COLUMN_FOR = {"barcode": "barcode", "idempotencykey": "idempotency_key", "business": "id"}


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def business_tables(conn) -> list[str]:
    names = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    return [t for t in names if any(c[1] == "business_id" for c in conn.execute(f"PRAGMA table_info({t})"))]


def fill_value(conn, table: str, col, fks: dict, business: str, n: int):
    name, ctype = col[1], (col[2] or "").upper()
    if name == "business_id":
        return business
    if name in fks:
        ref_table, ref_col = fks[name]
        if ref_table == "businesses":
            return business
        cols = [c[1] for c in conn.execute(f"PRAGMA table_info({ref_table})")]
        where = " WHERE business_id=?" if "business_id" in cols else ""
        row = conn.execute(f"SELECT {ref_col or 'id'} FROM {ref_table}{where} LIMIT 1", (business,) if where else ()).fetchone()
        return row[0] if row else None
    if "INT" in ctype or "REAL" in ctype or "NUM" in ctype:
        return 1
    if name.endswith("_at") or name.endswith("date") or name in {"check_in", "check_out", "starts_at", "ends_at"}:
        # A futuro: una fecha vencida haría que tareas de mantenimiento la procesen.
        return (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    return f"victima-{business}-{table}-{n}"


def seed_missing_rows(conn) -> None:
    """Deja al menos una fila de cada tabla con business_id en cada negocio víctima."""
    tables = business_tables(conn)
    for _ in range(4):  # varias pasadas: algunas tablas dependen de otras
        for business in VICTIMS:
            for table in tables:
                if conn.execute(f"SELECT 1 FROM {table} WHERE business_id=? LIMIT 1", (business,)).fetchone():
                    continue
                cols = list(conn.execute(f"PRAGMA table_info({table})"))
                fks = {fk[3]: (fk[2], fk[4]) for fk in conn.execute(f"PRAGMA foreign_key_list({table})")}
                values = {}
                for col in cols:
                    notnull, default, pk = col[3], col[4], col[5]
                    if pk and "INT" in (col[2] or "").upper():
                        continue
                    if col[1] == "id" or col[1] == "business_id" or (notnull and default is None) or col[1] in fks:
                        values[col[1]] = fill_value(conn, table, col, fks, business, len(values))
                try:
                    conn.execute(f"INSERT INTO {table} ({','.join(values)}) VALUES ({','.join('?' * len(values))})",
                                 tuple(values.values()))
                except sqlite3.DatabaseError:
                    pass  # restricción CHECK u otra tabla aún vacía: se reintenta en la siguiente pasada
    conn.execute("UPDATE products SET barcode='VICT' || substr(id, 1, 20) WHERE barcode IS NULL OR barcode=''")
    conn.commit()


def victim_ids(conn, business: str) -> dict[str, list]:
    ids: dict[str, list] = {}
    for key, table in ID_TABLES.items():
        column = COLUMN_FOR.get(key, "id")
        where = "id=?" if table == "businesses" else "business_id=?"
        try:
            rows = conn.execute(f"SELECT {column} FROM {table} WHERE {where} AND {column} IS NOT NULL AND {column}<>'' ORDER BY {column}",
                                (business,)).fetchall()
        except sqlite3.DatabaseError:
            rows = []
        ids[key] = [r[0] for r in rows]
    return ids


def snapshot(conn, business: str) -> dict:
    data = {}
    for table in business_tables(conn):
        rows = conn.execute(f"SELECT * FROM {table} WHERE business_id=?", (business,)).fetchall()
        data[table] = sorted(json.dumps(dict(r), sort_keys=True, default=str) for r in rows)
    data["businesses"] = [json.dumps(dict(r), sort_keys=True, default=str) for r in conn.execute("SELECT * FROM businesses WHERE id=?", (business,))]
    return data


def id_key(name: str, path: str = "") -> str | None:
    key = re.sub(r"[^a-z]", "", name.lower())
    if key in ("idempotencykey", "barcode"):
        return key
    if not (key.endswith("id") or key.endswith("ids")):
        return None
    key = key[:-3] if key.endswith("ids") else key[:-2]
    if key == "order" and "purchase-orders" in path:
        key = "purchaseorder"
    if key.endswith("location"):
        key = "location"
    return key if key in ID_TABLES else None


class Body:
    def __init__(self, spec: dict, ids: dict, only: str | None = None):
        self.schemas = spec.get("components", {}).get("schemas", {})
        self.ids = ids
        self.only = only  # único campo de id opcional que se llena en el nivel superior
        self.used_ids = False

    def list_with_ids(self, schema: dict) -> bool:
        """Listas opcionales de renglones con ids (p. ej. los productos de una venta)."""
        schema = self.resolve(schema)
        options = [self.resolve(s) for s in schema.get("anyOf", [schema])]
        for option in options:
            if option.get("type") == "array":
                items = self.resolve(option.get("items", {}))
                if any(id_key(k) for k in items.get("properties", {})):
                    return True
        return False

    def optional_id_fields(self, schema: dict) -> list[str]:
        schema = self.resolve(schema)
        required = set(schema.get("required", []))
        return [k for k in schema.get("properties", {}) if k not in required and id_key(k)]

    def resolve(self, schema: dict) -> dict:
        while "$ref" in schema:
            schema = self.schemas[schema["$ref"].split("/")[-1]]
        return schema

    def make(self, schema: dict, name: str = "", depth: int = 0):
        schema = self.resolve(schema)
        for combo in ("anyOf", "oneOf", "allOf"):
            if combo in schema:
                options = [self.resolve(s) for s in schema[combo] if self.resolve(s).get("type") != "null"]
                return self.make(options[0], name, depth) if options else None
        key = id_key(name)
        typ = schema.get("type")
        if key and typ in ("string", "integer", "array", None):
            values = self.ids.get(key) or []
            if values:
                self.used_ids = True
                value = values[-1] if key == "substitute" else values[0]
                return [value] if typ == "array" else value
        if "enum" in schema:
            return schema["enum"][0]
        if "default" in schema and schema["default"] is not None and depth > 0:
            return schema["default"]
        if typ == "object" or "properties" in schema:
            props = schema.get("properties", {})
            required = set(schema.get("required", []))
            return {k: self.make(v, k, depth + 1) for k, v in props.items()
                    if k in required or (id_key(k) and (depth > 0 or k == self.only)) or self.list_with_ids(v)}
        if typ == "array":
            count = max(1, schema.get("minItems", 1))
            return [self.make(schema.get("items", {}), name, depth + 1) for _ in range(count)]
        if typ == "integer" or typ == "number":
            low = schema.get("minimum", schema.get("exclusiveMinimum", 0) + 1)
            return max(1, low)
        if typ == "boolean":
            return False
        if "dataurl" in name.lower():
            return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        fmt = schema.get("format")
        if fmt == "date-time":
            return datetime.now(timezone.utc).isoformat()
        if fmt == "date":
            return (date.today() + timedelta(days=1)).isoformat()
        # Texto que pase las validaciones de formato: fecha, hora o texto libre según el campo.
        day = date.today() + timedelta(days=3 if re.search(r"out|end|until|hasta", name, re.I) else 2)
        is_date = re.search(r"date|check|fecha", name, re.I)
        is_time = re.search(r"time|hora|end|start", name, re.I) and not is_date
        candidates = ([day.isoformat()] if is_date else []) + (["11:00" if re.search(r"end", name, re.I) else "10:00"] if is_time else [])
        candidates += ["prueba aislamiento", "PRUEBA1", "3001234567", day.isoformat(), "10:00", "11:00:00"]
        pattern = schema.get("pattern")
        for text in candidates:
            if not pattern or re.search(pattern, text):
                return text[: schema.get("maxLength", len(text))] or "x"
        return "x"


def operations(spec: dict):
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            yield path, method, op


def run() -> None:
    with TestClient(app) as client:
        token = client.post("/api/auth/register", json={"name": "Atacante", "email": "atacante@aislamiento.local", "password": PASSWORD}).json()["access_token"]
        attacker = {"Authorization": "Bearer " + token}
        me = client.get("/api/auth/me", headers=attacker).json()
        attacker_business = me["businessId"]
        spec = app.openapi()

        conn = db()
        conn.execute("INSERT INTO business_subscriptions (business_id,plan_id,status) VALUES (?,'enterprise','active') ON CONFLICT(business_id) DO UPDATE SET plan_id='enterprise',status='active'", (attacker_business,))
        seed_missing_rows(conn)
        empty = {b: [t for t in business_tables(conn) if not conn.execute(f"SELECT 1 FROM {t} WHERE business_id=?", (b,)).fetchone()] for b in VICTIMS}

        problems: list[str] = []
        inconclusive: dict[str, set] = {}
        tested = 0
        for victim in VICTIMS:
            row = conn.execute("SELECT business_type,settings_json FROM businesses WHERE id=?", (victim,)).fetchone()
            conn.execute("UPDATE businesses SET business_type=?,settings_json=? WHERE id=?", (row[0], row[1], attacker_business))
            conn.commit()
            # Caja abierta del atacante: así una venta con ids ajenos llega a buscarlos.
            client.post("/api/cash/sessions", headers=attacker, json=Body(spec, {}).make(spec["components"]["schemas"]["CashSessionOpenPayload"]))
            ids = victim_ids(conn, victim)
            before = snapshot(conn, victim)
            secret_ids = {str(v) for k, vs in ids.items() if k not in ("business",) for v in vs if isinstance(v, str) and len(v) >= 8}

            for path, method, op in operations(spec):
                if not path.startswith("/api/") or path.startswith("/api/auth/"):
                    continue
                params = re.findall(r"{(\w+)}", path)
                url = path
                missing = False
                for param in params:
                    if param in FIXED_PARAMS:
                        url = url.replace("{" + param + "}", FIXED_PARAMS[param])
                        continue
                    key = id_key(param, path)
                    if key is None:
                        problems.append(f"{path}: agrega '{param}' a ID_TABLES para que la prueba cubra esta ruta")
                        missing = True
                        break
                    values = ids.get(key, [])
                    if not values:
                        missing = True
                        break
                    url = url.replace("{" + param + "}", str(values[-1] if param == "substitute_id" and len(values) > 1 else values[0]))
                if missing:
                    inconclusive.setdefault(f"{method.upper()} {path}", set()).add(f"sin id ajeno en {victim}")
                    continue
                content = op.get("requestBody", {}).get("content", {})
                body_schema = content.get("application/json", {}).get("schema")
                query_ids = [p["name"] for p in op.get("parameters", []) if p.get("in") == "query" and id_key(p["name"])]
                variants = [None] + (Body(spec, ids).optional_id_fields(body_schema) if body_schema else []) + [f"?{q}" for q in query_ids]
                for only in variants:
                    builder = Body(spec, ids, only)
                    body = builder.make(body_schema) if body_schema else None
                    query = {}
                    for p in op.get("parameters", []):
                        if p.get("in") == "query" and (p.get("required") or only == f"?{p['name']}"):
                            query[p["name"]] = builder.make(p.get("schema", {}), p["name"])
                    if method == "get":
                        if path.startswith("/api/platform"):
                            continue
                        response = client.get(url, headers=attacker, params=query)
                        tested += 1
                        leaked = [i for i in secret_ids if i in response.text] if response.status_code < 300 else []
                        if leaked or response.status_code >= 500:
                            problems.append(f"GET {url} {query} con datos de {victim} -> {response.status_code}, muestra {leaked[:3]}")
                        continue
                    if not [p for p in params if p not in FIXED_PARAMS] and not builder.used_ids:
                        continue  # crear algo propio sin ids ajenos no prueba nada aquí
                    if "multipart/form-data" in content:
                        response = client.request(method.upper(), url, headers=attacker, params=query, files={"file": ("x.png", b"\x89PNG\r\n", "image/png")})
                    else:
                        response = client.request(method.upper(), url, headers=attacker, params=query, json=body)
                    tested += 1
                    if response.status_code in SAFE:
                        continue
                    if response.status_code < 300 or response.status_code >= 500:
                        problems.append(f"{method.upper()} {url} [{only or 'base'}] con datos de {victim} -> {response.status_code}: {response.text[:160]}")
                    else:
                        inconclusive.setdefault(f"{method.upper()} {path}", set()).add(f"[{only or 'base'}] {response.status_code} {response.text[:110]}")

            conn.close()
            conn = db()
            after = snapshot(conn, victim)
            changed = [t for t in before if before[t] != after.get(t)]
            if changed:
                problems.append(f"Cambiaron datos de {victim} en: {changed}")

        conn.close()
        print(f"Solicitudes probadas: {tested}")
        print("Tablas sin fila de prueba:", {b: t for b, t in empty.items() if t})
        if inconclusive and os.getenv("AISLAMIENTO_DETALLE"):
            print("\nRechazadas con otro código 4xx (sin cambios en los datos) o sin id ajeno disponible:")
            for k, v in sorted(inconclusive.items()):
                print(" ", k, "|", " ;; ".join(sorted(v))[:300])
        assert not problems, "Fugas entre negocios:\n" + "\n".join(problems)

    print("OK: ningún negocio puede ver ni modificar datos de otro cambiando los ids.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
