"""Pantalla de mesero por usuario y rol Mesero que el sistema crea en los negocios de comidas."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-waiter-screen-test-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from backend.core.db import connection  # noqa: E402
from backend.main import app  # noqa: E402

FOOD = {"type": "restaurant", "name": "Comidas Mesero", "currency": "COP", "taxRate": 0,
        "features": {"inventory": True, "pos": True, "tables": True},
        "foodConfig": {"activeModules": ["menu", "caja", "pedidos", "inventario"]}}
RETAIL = {"type": "retail", "name": "Tienda Mesero", "currency": "COP", "taxRate": 0,
          "features": {"inventory": True, "pos": True}}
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
        food = owner_for(client, "comidas-mesero@test.local", FOOD)

        # Tarea 1: la pantalla se guarda por usuario y viaja en el login y en /me.
        shared = client.post("/api/users", headers=food, json={"name": "Celular salón", "email": "salon@test.local", "password": PASSWORD, "screen": "waiter_shared"})
        assert shared.status_code == 201 and shared.json()["screen"] == "waiter_shared", shared.text
        session = login(client, "salon@test.local")
        assert session["user"]["screen"] == "waiter_shared", session["user"]
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {session['access_token']}"})
        assert me.json()["screen"] == "waiter_shared", me.text
        plain = client.post("/api/users", headers=food, json={"name": "Caja", "email": "caja@test.local", "password": PASSWORD})
        assert plain.json()["screen"] == "full", plain.text
        patched = client.patch(f"/api/users/{plain.json()['id']}", headers=food, json={"screen": "waiter"})
        assert patched.status_code == 200 and patched.json()["screen"] == "waiter", patched.text
        assert any(u["screen"] == "waiter" for u in client.get("/api/users", headers=food).json())
        bad = client.post("/api/users", headers=food, json={"name": "Otro", "email": "otro@test.local", "password": PASSWORD, "screen": "otra"})
        assert bad.status_code == 422, bad.text

        retail = owner_for(client, "tienda-mesero@test.local", RETAIL)
        refused = client.post("/api/users", headers=retail, json={"name": "Vendedor", "email": "vendedor@test.local", "password": PASSWORD, "screen": "waiter"})
        assert refused.status_code == 422 and "comidas" in refused.json()["detail"], refused.text

        # Tarea 2: rol Mesero que viene con el sistema.
        roles = client.get("/api/custom-roles", headers=food).json()
        waiters = [r for r in roles if r.get("preset") == "waiter"]
        assert len(waiters) == 1 and waiters[0]["name"] == "Mesero", roles
        assert "orders.manage" in waiters[0]["permissions"] and "sales.create" not in waiters[0]["permissions"], waiters
        again = client.get("/api/custom-roles", headers=food).json()
        assert len([r for r in again if r.get("preset") == "waiter"]) == 1, "no se duplica"
        assert not [r for r in client.get("/api/custom-roles", headers=retail).json() if r.get("preset")]

        waiter_role = waiters[0]["id"]
        refused = client.delete(f"/api/custom-roles/{waiter_role}", headers=food)
        assert refused.status_code == 409, refused.text
        assert any(r["id"] == waiter_role for r in client.get("/api/custom-roles", headers=food).json())
        edited = client.put(f"/api/custom-roles/{waiter_role}", headers=food, json={"name": "Mesero", "permissions": ["orders.manage", "sales.create"]})
        assert edited.status_code == 200 and edited.json()["preset"] == "waiter", edited.text
        restored = client.put(f"/api/custom-roles/{waiter_role}", headers=food, json={"name": "Mesero", "permissions": ["orders.manage"]})
        assert restored.status_code == 200, restored.text

        created = client.post("/api/users", headers=food, json={"name": "Ana", "email": "ana@test.local", "password": PASSWORD, "customRoleId": waiter_role, "screen": "waiter"})
        assert created.status_code == 201, created.text
        ana = {"Authorization": f"Bearer {login(client, 'ana@test.local')['access_token']}"}
        assert client.get("/api/orders", headers=ana).status_code == 200
        # Para tomar pedidos hay que ver el menú y sus opciones (antes respondía 403 y el mesero veía el menú vacío).
        assert client.get("/api/products", headers=ana).status_code == 200
        assert client.get("/api/product-options", headers=ana).status_code == 200
        assert client.get("/api/tables", headers=ana).status_code == 200
        assert client.post("/api/sales", headers=ana, json={"items": [], "paymentMethod": "cash"}).status_code == 403

        # Un rol propio llamado «Mesero» creado antes de la primera consulta queda marcado, sin duplicarse.
        other = owner_for(client, "comidas-propio@test.local", FOOD)
        own = client.post("/api/custom-roles", headers=other, json={"name": "mesero", "permissions": ["orders.view"]})
        assert own.status_code == 201, own.text
        listed = client.get("/api/custom-roles", headers=other).json()
        assert [r["id"] for r in listed if r.get("preset") == "waiter"] == [own.json()["id"]], listed
    print("OK: pantalla de mesero por usuario y rol Mesero")


if __name__ == "__main__":
    run()
