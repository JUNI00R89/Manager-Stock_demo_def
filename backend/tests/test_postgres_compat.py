"""Traducción de SQL de SQLite a PostgreSQL y funciones equivalentes.

La traducción se prueba siempre; las funciones, solo cuando MANAGER_STOCK_DATABASE_URL apunta a PostgreSQL
(python scripts/run_backend_tests.py --postgres ...).
"""
import os
import sqlite3
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
TEMP = tempfile.TemporaryDirectory()
os.environ.setdefault("MANAGER_STOCK_DB", str(Path(TEMP.name) / "compat.db"))

from backend.core.pg import translate  # noqa: E402


def check_translate() -> None:
    assert translate("SELECT * FROM t WHERE a=? AND b LIKE ?") == "SELECT * FROM t WHERE a=%s AND b ILIKE %s"
    # Literales, identificadores entre comillas y comentarios no se tocan (salvo escapar %).
    assert translate("SELECT '¿?' , \"x?\" -- ¿qué?\n FROM t WHERE c=?") == "SELECT '¿?' , \"x?\" -- ¿qué?\n FROM t WHERE c=%s"
    assert translate("SELECT 'it''s ?' WHERE n LIKE '50%'") == "SELECT 'it''s ?' WHERE n ILIKE '50%%'"
    assert translate("UPDATE t SET updated_at=CURRENT_TIMESTAMP") == "UPDATE t SET updated_at=ms_now()"
    assert translate("INSERT OR IGNORE INTO t (a) VALUES (?)") == "INSERT INTO t (a) VALUES (%s) ON CONFLICT DO NOTHING"
    assert translate("SELECT date(created_at,'-5 hours'), datetime('now', ?), update_date(x)") == "SELECT ms_date(created_at,'-5 hours'), ms_datetime('now', %s), update_date(x)"


def check_postgres() -> None:
    from backend.main import prepare_database
    from backend.core.db import connection, table_exists, table_has_column

    prepare_database()
    with connection() as conn:
        assert table_exists(conn, "sales") and not table_exists(conn, "nada")
        assert table_has_column(conn, "sales", "cash_session_id") and not table_has_column(conn, "sales", "nada")
        now = conn.execute("SELECT CURRENT_TIMESTAMP AS ts, datetime('now','-30 days') AS before").fetchone()
        assert len(now["ts"]) == 19 and now["TS"] == now[0] and now["before"] < now["ts"], "texto UTC como SQLite; filas por nombre sin mayúsculas"
        # 22:30 en Colombia ya es el día siguiente en UTC, igual que date() en SQLite.
        assert conn.execute("SELECT date('2026-12-03T22:30:00-05:00')").fetchone()[0] == "2026-12-04"
        assert conn.execute("SELECT date('2026-12-04T02:00:00+00:00','-5 hours')").fetchone()[0] == "2026-12-03"
        assert conn.execute("SELECT julianday('2026-12-03')").fetchone()[0] == 2461377.5
        assert conn.execute("SELECT ROUND(2.345 * 1.0, 2), MAX(0, -3.5), SUM(1) FROM (SELECT 1) x").fetchone()[:] == (2.35, 0.0, 1)
        conn.execute("CREATE TEMP TABLE names (id BIGSERIAL PRIMARY KEY, name TEXT UNIQUE)")
        assert conn.execute("INSERT INTO names (name) VALUES (?) RETURNING id", ("beta",)).fetchall()[0][0] == 1
        conn.execute("INSERT INTO names (name) VALUES ('Alfa'), ('gamma')")
        assert [r["name"] for r in conn.execute("SELECT name FROM names ORDER BY name COLLATE NOCASE")] == ["Alfa", "beta", "gamma"]
        assert conn.execute("SELECT count(*) FROM names WHERE name LIKE ?", ("ALFA",)).fetchone()[0] == 1
        assert conn.execute("INSERT INTO names (name) VALUES ('x') ON CONFLICT DO NOTHING").fetchone() is None
        try:
            conn.execute("INSERT INTO names (name) VALUES ('beta')")
            raise AssertionError("debía fallar por nombre repetido")
        except sqlite3.IntegrityError:
            pass
        assert conn.execute("SELECT ?", (True,)).fetchone()[0] == 1, "los booleanos se guardan como 0/1"

    # BEGIN IMMEDIATE deja un solo escritor a la vez, como en SQLite.
    order: list[str] = []

    def writer(name: str, hold: float) -> None:
        with connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            order.append(name + ":inicio")
            time.sleep(hold)
            order.append(name + ":fin")
            conn.commit()

    first = threading.Thread(target=writer, args=("a", 0.5))
    first.start()
    time.sleep(0.1)
    writer("b", 0)
    first.join()
    assert order == ["a:inicio", "a:fin", "b:inicio", "b:fin"], order


def run() -> None:
    check_translate()
    if os.getenv("MANAGER_STOCK_DATABASE_URL"):
        check_postgres()
        print("OK: traducción de SQL, funciones de fecha, orden sin mayúsculas, errores de integridad y un escritor a la vez en PostgreSQL.")
    else:
        print("OK: traducción de SQL (las funciones se prueban con --postgres).")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
