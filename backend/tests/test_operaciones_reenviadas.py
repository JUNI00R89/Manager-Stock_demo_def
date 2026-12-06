"""Una operación hecha sin conexión y reenviada al volver internet no se aplica dos veces.

El equipo manda el encabezado Idempotency-Key. Si la primera vez llegó (y solo se perdió
la respuesta), el reenvío devuelve la respuesta guardada en lugar de repetir la operación.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-reenvios-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402

RETAIL = {"type": "retail", "name": "Tienda Reenvíos", "currency": "COP", "taxRate": 0,
          "features": {"inventory": True, "pos": True}}


def owner(client: TestClient, email: str) -> dict:
    token = client.post("/api/auth/register", json={"name": "Dueña", "email": email, "password": "PruebaSegura123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.put("/api/business/config", headers=headers, json=RETAIL).status_code == 200
    return headers


def run() -> None:
    with TestClient(app) as client:
        h = owner(client, "reenvios@test.local")
        key = {"Idempotency-Key": "cliente-sin-red-0001"}

        # 1. Crear el mismo cliente dos veces con la misma clave deja un solo cliente.
        first = client.post("/api/customers", headers={**h, **key}, json={"name": "Ana Sin Red"})
        again = client.post("/api/customers", headers={**h, **key}, json={"name": "Ana Sin Red"})
        assert first.status_code in (200, 201), first.text
        assert again.status_code == first.status_code and again.json()["id"] == first.json()["id"], again.text
        assert again.headers.get("X-Idempotent-Replay") == "true"
        names = [c["name"] for c in client.get("/api/customers", headers=h).json()]
        assert names.count("Ana Sin Red") == 1, names

        # 2. Una entrada de mercancía reenviada suma el stock una sola vez.
        product = client.post("/api/products", headers=h, json={"name": "Arroz", "sku": "AR1", "category": "Otros", "price": 4500, "cost": 3000, "stock": 0, "minStock": 0})
        assert product.status_code == 201, product.text
        entry = {"items": [{"productId": product.json()["id"], "quantity": 5, "unitCost": 3000}]}
        entry_key = {"Idempotency-Key": "entrada-sin-red-0001"}
        for _ in range(3):
            sent = client.post("/api/inventory/entries", headers={**h, **entry_key}, json=entry)
            assert sent.status_code == 201, sent.text
        stock = next(p["stock"] for p in client.get("/api/products", headers=h).json() if p["id"] == product.json()["id"])
        assert stock == 5, stock

        # 3. Una clave ya usada no sirve para otra acción.
        other = client.post("/api/inventory/exits", headers={**h, **entry_key}, json={"items": [{"productId": product.json()["id"], "quantity": 1}]})
        assert other.status_code == 409, other.text

        # 4. Un rechazo no se guarda: corregido, el reenvío con la misma clave sí se aplica.
        bad_key = {"Idempotency-Key": "cliente-sin-red-0002"}
        assert client.post("/api/customers", headers={**h, **bad_key}, json={"name": ""}).status_code == 422
        fixed = client.post("/api/customers", headers={**h, **bad_key}, json={"name": "Luis Sin Red"})
        assert fixed.status_code in (200, 201) and fixed.headers.get("X-Idempotent-Replay") is None, fixed.text

        # 5. La misma clave en otro negocio es otra operación (no ve la respuesta ajena).
        h2 = owner(client, "otro-negocio@test.local")
        mine = client.post("/api/customers", headers={**h2, **key}, json={"name": "Cliente Propio"})
        assert mine.status_code in (200, 201) and mine.json()["name"] == "Cliente Propio", mine.text

        # 6. Sin encabezado todo funciona como siempre.
        assert client.post("/api/customers", headers=h, json={"name": "Sin Clave"}).status_code in (200, 201)

        # 7. El navegador puede enviar la clave: la verificación previa (CORS) la permite.
        preflight = client.options("/api/customers", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
                                                              "Access-Control-Request-Headers": "authorization,content-type,idempotency-key"})
        assert preflight.status_code == 200 and "idempotency-key" in preflight.headers.get("access-control-allow-headers", "").lower(), preflight.headers

    print("OK: las operaciones reenviadas se aplican una sola vez.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
