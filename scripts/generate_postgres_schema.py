"""Genera database/postgres/schema.sql a partir del esquema final de SQLite.

SQLite sigue siendo la fuente del esquema (database/schema.sql + migraciones). Este script crea
una base SQLite vacía, la migra y escribe el equivalente en PostgreSQL: tablas, índices, los datos
iniciales y las migraciones ya aplicadas. Vuelve a correrlo tras añadir una migración:

    python scripts/generate_postgres_schema.py          # escribe el archivo
    python scripts/generate_postgres_schema.py --check  # falla si el archivo quedó desactualizado
"""
from __future__ import annotations

import os
import re
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "database" / "postgres" / "schema.sql"

# Funciones de SQLite que usan las consultas, con el mismo resultado (texto en UTC). backend/core/pg.py
# cambia date( por ms_date( etc.: date('texto') en PostgreSQL sería la conversión al tipo date.
COMPAT = """-- Generado por scripts/generate_postgres_schema.py. No lo edites a mano.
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
"""

# Tablas cuyo rowid implícito de SQLite usa el código (número de pedido, orden de inserción).
ROWID_TABLES = {"orders", "order_item_options", "sale_item_options", "subscription_payments"}


def fresh_sqlite() -> sqlite3.Connection:
    folder = tempfile.mkdtemp(prefix="ms-pg-schema-")
    os.environ["MANAGER_STOCK_DB"] = str(Path(folder) / "schema.db")
    os.environ.pop("MANAGER_STOCK_DATABASE_URL", None)
    os.environ.pop("MANAGER_STOCK_SUPERADMIN_EMAIL", None)
    sys.path.insert(0, str(ROOT))
    from backend.main import prepare_database

    prepare_database()
    conn = sqlite3.connect(os.environ["MANAGER_STOCK_DB"])
    conn.row_factory = sqlite3.Row
    return conn


def table_ddl(name: str, sql: str) -> str:
    from backend.core.pg import ddl

    sql = ddl(sql)
    sql = re.sub(r"\bCURRENT_TIMESTAMP\b", "ms_now()", sql, flags=re.IGNORECASE)
    sql = re.sub(r"^CREATE TABLE (IF NOT EXISTS )?", "CREATE TABLE ", sql.strip(), flags=re.IGNORECASE)
    if name in ROWID_TABLES:
        sql = sql.replace("(", "(\n  rowid BIGSERIAL NOT NULL,", 1)
    return sql + ";"


def ordered_tables(conn: sqlite3.Connection) -> list[tuple[str, str]]:
    """PostgreSQL exige crear primero las tablas referenciadas."""
    rows = conn.execute("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
    sql_by_name = {r["name"]: r["sql"] for r in rows}
    deps = {
        name: {r["table"] for r in conn.execute(f'PRAGMA foreign_key_list("{name}")')} - {name}
        for name in sql_by_name
    }
    done: list[str] = []
    while len(done) < len(sql_by_name):
        ready = [n for n in sorted(sql_by_name) if n not in done and deps[n] <= set(done)]
        if not ready:
            raise RuntimeError(f"Referencias circulares entre tablas: {sorted(set(sql_by_name) - set(done))}")
        done.extend(ready)
    return [(n, sql_by_name[n]) for n in done]


def literal(value) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return repr(value)
    return "'" + str(value).replace("'", "''") + "'"


def build() -> str:
    with closing(fresh_sqlite()) as conn:
        out = [COMPAT]
        tables = ordered_tables(conn)
        for name, sql in tables:
            out.append(table_ddl(name, sql))
        for row in conn.execute("SELECT sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL ORDER BY tbl_name, name"):
            out.append(re.sub(r"^CREATE (UNIQUE )?INDEX (IF NOT EXISTS )?", r"CREATE \1INDEX ", row["sql"].strip(), flags=re.IGNORECASE) + ";")
        for name, _ in tables:
            # applied_at cambia en cada ejecución; en PostgreSQL toma la hora de creación de la base.
            columns = [r["name"] for r in conn.execute(f'PRAGMA table_info("{name}")') if (name, r["name"]) != ("schema_migrations", "applied_at")]
            for row in conn.execute(f'SELECT {", ".join(columns)} FROM "{name}" ORDER BY rowid'):
                out.append(f'INSERT INTO "{name}" ({", ".join(columns)}) VALUES ({", ".join(literal(v) for v in row)});')
        for name, sql in tables:
            if "BIGSERIAL PRIMARY KEY" in table_ddl(name, sql) and conn.execute(f'SELECT 1 FROM "{name}" LIMIT 1').fetchone():
                out.append(f"SELECT setval(pg_get_serial_sequence('{name}', 'id'), (SELECT MAX(id) FROM \"{name}\"));")
        return "\n\n".join(out) + "\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        if not TARGET.exists() or TARGET.read_text(encoding="utf-8") != text:
            sys.exit("database/postgres/schema.sql está desactualizado: corre python scripts/generate_postgres_schema.py")
        print("database/postgres/schema.sql al día")
    else:
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        TARGET.write_text(text, encoding="utf-8", newline="\n")
        print(f"Escrito {TARGET.relative_to(ROOT)}")
