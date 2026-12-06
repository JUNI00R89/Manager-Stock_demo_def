"""Ventas del POS hechas sin conexión: se aceptan al volver internet, con su hora real, sin duplicarse,
y el stock que quede negativo se marca para revisión. Con caja abierta y sin fiado."""
from __future__ import annotations

import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-offline-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402
from backend.core.db import connection  # noqa: E402

PASSWORD = "PruebaSegura123!"
RETAIL = {"type": "retail", "name": "Tienda Sin Red", "currency": "COP", "taxRate": 0,
          "features": {"inventory": True, "pos": True, "reservations": False, "tables": False, "rooms": False,
                       "warehouse": False, "services": False, "delivery": False}}


def iso(delta: timedelta) -> str:
    return (datetime.now(timezone.utc) + delta).isoformat(timespec="seconds")


def run() -> None:
    with TestClient(app) as client:
        owner_token = client.post("/api/auth/register", json={"name": "Dueña Sin Red", "email": "sinred@test.local", "password": PASSWORD}).json()["access_token"]
        owner = {"Authorization": f"Bearer {owner_token}"}
        assert client.put("/api/business/config", headers=owner, json=RETAIL).status_code == 200
        business_id = client.get("/api/auth/me", headers=owner).json()["businessId"]
        with connection() as conn:
            conn.execute("INSERT INTO business_subscriptions (business_id,plan_id,status) VALUES (?,'enterprise','active') ON CONFLICT(business_id) DO UPDATE SET plan_id=excluded.plan_id, status=excluded.status", (business_id,))
        assert client.post("/api/users", headers=owner, json={"name": "Caja", "email": "caja@sinred.local", "password": PASSWORD, "role": "cashier"}).status_code == 201
        cashier = {"Authorization": "Bearer " + client.post("/api/auth/login", json={"email": "caja@sinred.local", "password": PASSWORD}).json()["access_token"]}

        client.post("/api/product-categories", headers=owner, json={"name": "Mercancía"})
        product = client.post("/api/products", headers=owner, json={"name": "Pan", "sku": "PAN1", "category": "Mercancía", "price": 1000, "cost": 400, "stock": 1, "minStock": 0})
        assert product.status_code == 201, product.text
        product = product.json()
        session = client.post("/api/cash/sessions", headers=cashier, json={"openingAmount": 0}).json()["id"]
        def stock() -> float:
            return next(p for p in client.get("/api/products", headers=owner).json() if p["id"] == product["id"])["stock"]

        items = [{"productId": product["id"], "quantity": 3}]

        def sale(key: str, **extra):
            body = {"idempotencyKey": key, "items": items, "cashSessionId": session, "paymentMethod": "cash", **extra}
            return client.post("/api/sales", headers=cashier, json=body)

        # Con internet, el cajero no puede vender más de lo que hay.
        assert sale("con-red-0001").status_code == 409

        # Si el primer intento sí llegó antes de cortarse la red, el reenvío desde la cola es la misma venta.
        reached = sale("cortada-0001", items=[{"productId": product["id"], "quantity": 1}])
        assert reached.status_code == 201, reached.text
        resent = sale("cortada-0001", items=[{"productId": product["id"], "quantity": 1}], offlineCreatedAt=iso(timedelta(minutes=-1)))
        assert resent.status_code in (200, 201) and resent.json()["id"] == reached.json()["id"], resent.text

        # Sin internet la venta ya ocurrió: se acepta, guarda la hora en que se hizo y marca el stock negativo.
        made_at = iso(timedelta(hours=-2))
        first = sale("sin-red-0001", offlineCreatedAt=made_at)
        assert first.status_code == 201, first.text
        created = datetime.fromisoformat(first.json()["date"])
        assert abs((created - datetime.fromisoformat(made_at)).total_seconds()) < 2, (first.json()["date"], made_at)
        assert stock() == -3
        with connection() as conn:
            flags = conn.execute("SELECT details FROM audit_log WHERE action='offline_sale' AND entity_id=?", (first.json()["id"],)).fetchall()
        assert len(flags) == 1 and "negativeStock" in flags[0][0] and "Pan" in flags[0][0], flags

        # Reenviarla (se cortó la red a mitad del envío) devuelve la misma venta y no descuenta otra vez.
        again = sale("sin-red-0001", offlineCreatedAt=made_at)
        assert again.status_code in (200, 201) and again.json()["id"] == first.json()["id"], again.text
        assert stock() == -3

        # Pago digital con referencia también se puede.
        nequi = sale("sin-red-0002", offlineCreatedAt=iso(timedelta(minutes=-5)), paymentMethod="digital", paymentProvider="nequi", paymentReference="NQ-1")
        assert nequi.status_code == 201, nequi.text

        # Tarjeta y pago mixto (efectivo + tarjeta) también: el cobro ya ocurrió en el momento.
        card = sale("sin-red-0003", offlineCreatedAt=iso(timedelta(minutes=-1)), paymentMethod="card")
        assert card.status_code == 201, card.text
        mixed = sale("sin-red-0004", offlineCreatedAt=iso(timedelta(minutes=-1)), paymentMethod="split",
                     payments=[{"method": "cash", "amount": 1000}, {"method": "card", "amount": 2000}])
        assert mixed.status_code == 201, mixed.text

        # El fiado espera a tener internet (el cupo se revisa en el servidor), también dentro de un pago mixto.
        assert sale("sin-red-0009", offlineCreatedAt=iso(timedelta(minutes=-1)), paymentMethod="credit").status_code == 422
        assert sale("sin-red-0010", offlineCreatedAt=iso(timedelta(minutes=-1)), paymentMethod="split",
                    payments=[{"method": "cash", "amount": 1000}, {"method": "credit", "amount": 2000}]).status_code == 422

        # Permiso por empleado: un rol personalizado que vende necesita además «Vender sin conexión».
        def employee(email: str, permissions: list[str]) -> dict:
            role = client.post("/api/custom-roles", headers=owner, json={"name": email, "permissions": permissions}).json()
            client.post("/api/users", headers=owner, json={"name": email, "email": email, "password": PASSWORD, "role": "cashier", "customRoleId": role["id"]}).raise_for_status()
            return {"Authorization": "Bearer " + client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).json()["access_token"]}
        selling = ["sales.view", "sales.create", "catalog.view", "cash.view", "cash.manage"]
        for email, extra, expected in (("sin-permiso@sinred.local", [], 403), ("con-permiso@sinred.local", ["sales.offline"], 201)):
            staff = employee(email, selling + extra)
            till = client.post("/api/cash/sessions", headers=staff, json={"openingAmount": 0}).json()["id"]
            made = client.post("/api/sales", headers=staff, json={"idempotencyKey": "rol-" + email, "items": items, "cashSessionId": till,
                                                                  "paymentMethod": "cash", "offlineCreatedAt": iso(timedelta(minutes=-1))})
            assert made.status_code == expected, (email, made.text)

        # Sin caja abierta tampoco; ni fechas futuras o muy viejas.
        no_till = client.post("/api/sales", headers=owner, json={"idempotencyKey": "sin-red-0005", "items": items, "paymentMethod": "cash", "offlineCreatedAt": iso(timedelta(minutes=-1))})
        assert no_till.status_code == 422, no_till.text
        assert sale("sin-red-0006", offlineCreatedAt=iso(timedelta(hours=1))).status_code == 422
        assert sale("sin-red-0007", offlineCreatedAt=iso(timedelta(days=-8))).status_code == 422
        assert sale("sin-red-0008", offlineCreatedAt="ayer").status_code == 422

    print("OK: ventas sin conexión aceptadas con su hora, sin duplicarse, stock negativo marcado; tarjeta y mixto sí; fiado, sin permiso y sin caja no.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
