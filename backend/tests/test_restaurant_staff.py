"""Personal del restaurante con PIN cifrado y ajustes del restaurante y del menú guardados en el servidor."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-restaurant-staff-test-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from backend.core.db import connection  # noqa: E402
from backend.core.rate_limit import reset_all  # noqa: E402
from backend.main import app  # noqa: E402

FOOD = {"type": "restaurant", "name": "Comidas Personal", "currency": "COP", "taxRate": 0,
        "features": {"inventory": True, "pos": True, "tables": True},
        "foodConfig": {"activeModules": ["menu", "caja", "pedidos", "inventario"]}}
PASSWORD = "EmpleadoSeguro123!"


def owner_for(client: TestClient, email: str, config: dict) -> dict:
    owner = client.post("/api/auth/register", json={"name": "Dueño", "email": email, "password": "PruebaSegura123!"}).json()
    headers = {"Authorization": f"Bearer {owner['access_token']}"}
    assert client.put("/api/business/config", headers=headers, json=config).status_code == 200
    with connection() as conn:
        conn.execute("INSERT INTO business_subscriptions (business_id,plan_id,status) VALUES (?,'enterprise','active') "
                     "ON CONFLICT(business_id) DO UPDATE SET plan_id='enterprise',status='active'", (owner["user"]["businessId"],))
    return headers


def login(client: TestClient, email: str) -> dict:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()


def run() -> None:
    with TestClient(app) as client:
        owner = owner_for(client, "staff-comidas@test.local", FOOD)
        waiter_role = next(r["id"] for r in client.get("/api/custom-roles", headers=owner).json() if r.get("preset") == "waiter")
        assert client.post("/api/users", headers=owner, json={"name": "Caja", "email": "caja-staff@test.local", "password": PASSWORD}).status_code == 201
        assert client.post("/api/users", headers=owner, json={"name": "Mesera", "email": "mesera-staff@test.local", "password": PASSWORD, "customRoleId": waiter_role}).status_code == 201
        cashier = {"Authorization": f"Bearer {login(client, 'caja-staff@test.local')['access_token']}"}
        waiter = {"Authorization": f"Bearer {login(client, 'mesera-staff@test.local')['access_token']}"}

        # Personal: el PIN se guarda cifrado y nunca sale del servidor.
        ana = client.post("/api/restaurant/staff", headers=owner, json={"name": "Ana", "role": "mesero", "pin": "1234"})
        assert ana.status_code == 201, ana.text
        ana = ana.json()
        assert ana["hasPin"] is True and "pin" not in ana and "pin_hash" not in ana, ana
        luis = client.post("/api/restaurant/staff", headers=owner, json={"name": "Luis", "role": "mesero"}).json()
        assert luis["hasPin"] is False
        with connection() as conn:
            stored = conn.execute("SELECT pin_hash FROM restaurant_staff WHERE id=?", (ana["id"],)).fetchone()[0]
        assert stored and stored != "1234"
        for headers in (cashier, waiter):
            listed = client.get("/api/restaurant/staff", headers=headers)
            assert listed.status_code == 200 and {p["name"] for p in listed.json()} == {"Ana", "Luis"}, listed.text
            assert client.post("/api/restaurant/staff", headers=headers, json={"name": "X", "role": "mesero"}).status_code == 403

        verify = lambda person, pin, headers=waiter: client.post(f"/api/restaurant/staff/{person}/verify-pin", headers=headers, json={"pin": pin}).status_code  # noqa: E731
        assert verify(ana["id"], "1234") == 204
        assert verify(ana["id"], "9999") == 403
        assert verify(luis["id"], "5555") == 204
        assert verify(ana["id"], "1234", cashier) == 204
        for bad in ("12", "abcd", "123456789"):
            assert client.post("/api/restaurant/staff", headers=owner, json={"name": "Malo", "role": "mesero", "pin": bad}).status_code == 422

        cleared = client.patch(f"/api/restaurant/staff/{ana['id']}", headers=owner, json={"pin": ""})
        assert cleared.status_code == 200 and cleared.json()["hasPin"] is False, cleared.text
        renamed = client.patch(f"/api/restaurant/staff/{ana['id']}", headers=owner, json={"name": "Ana María"}).json()
        assert renamed["name"] == "Ana María" and renamed["role"] == "mesero" and renamed["active"] is True, renamed

        # Cinco PIN malos bloquean a esa persona aunque el sexto sea correcto.
        reset_all()
        assert client.patch(f"/api/restaurant/staff/{ana['id']}", headers=owner, json={"pin": "1234"}).json()["hasPin"] is True
        assert [verify(ana["id"], "0000") for _ in range(5)] == [403] * 5
        assert verify(ana["id"], "1234") == 429
        reset_all()

        other = owner_for(client, "staff-otro@test.local", FOOD)
        assert client.patch(f"/api/restaurant/staff/{ana['id']}", headers=other, json={"name": "Robada"}).status_code == 404
        assert client.get("/api/restaurant/staff", headers=other).json() == []
        assert client.delete(f"/api/restaurant/staff/{luis['id']}", headers=owner).status_code == 204
        assert [p["name"] for p in client.get("/api/restaurant/staff", headers=owner).json()] == ["Ana María"]

        # Ajustes del restaurante y del menú.
        assert client.get("/api/restaurant/prefs", headers=owner).json() == {"settings": None, "catalog": None}
        saved = client.put("/api/restaurant/prefs/settings", headers=owner, json={"value": {"tableNames": {"t1": "Terraza 1"}}})
        assert saved.status_code == 200 and saved.json() == {"value": {"tableNames": {"t1": "Terraza 1"}}}, saved.text
        assert client.get("/api/restaurant/prefs", headers=cashier).json()["settings"] == {"tableNames": {"t1": "Terraza 1"}}
        assert client.put("/api/restaurant/prefs/catalog", headers=owner, json={"value": {"p1": {"active": False}}}).status_code == 200
        assert client.put("/api/restaurant/prefs/settings", headers=cashier, json={"value": {}}).status_code == 403
        assert client.put("/api/restaurant/prefs/catalog", headers=waiter, json={"value": {}}).status_code == 403
        assert client.put("/api/restaurant/prefs/settings", headers=owner, json={"value": [1, 2]}).status_code == 422
        assert client.put("/api/restaurant/prefs/settings", headers=owner, json={"value": {"x": "a" * 70_000}}).status_code == 422
        assert client.put("/api/restaurant/prefs/otra", headers=owner, json={"value": {}}).status_code == 404
        assert client.get("/api/restaurant/prefs", headers=other).json() == {"settings": None, "catalog": None}

        # Sin el módulo de pedidos no hay personal del restaurante.
        no_orders = {**FOOD, "foodConfig": {"activeModules": ["menu", "caja"]}}
        assert client.put("/api/business/config", headers=other, json=no_orders).status_code == 200
        assert client.get("/api/restaurant/staff", headers=other).status_code == 403
    print("OK: personal del restaurante con PIN y ajustes compartidos")


if __name__ == "__main__":
    run()
