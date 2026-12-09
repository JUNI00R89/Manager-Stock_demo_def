"""QR impresos con destino editable: /qr/<code> en la web pregunta aquí a dónde ir."""
from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException

from backend.core.context import current_identity
from backend.core.db import connection, timestamp_iso
from backend.schemas import QrLinkPayload


router = APIRouter()


def _out(row) -> dict:
    return {"code": row["code"], "destination": row["destination"], "updatedAt": timestamp_iso(row["updated_at"])}


@router.get("/api/public/qr/{code}")
def public_qr_destination(code: str):
    with connection() as conn:
        row = conn.execute("SELECT destination FROM qr_links WHERE code=?", (code,)).fetchone()
    if not row:
        raise HTTPException(404, "Este QR no existe.")
    return {"destination": row["destination"]}


@router.get("/api/platform/qr-links")
def platform_qr_links():
    with connection() as conn:
        return [_out(r) for r in conn.execute("SELECT code,destination,updated_at FROM qr_links ORDER BY code").fetchall()]


@router.put("/api/platform/qr-links/{code}")
def platform_update_qr_link(code: str, payload: QrLinkPayload):
    identity = current_identity()
    with connection() as conn:
        previous = conn.execute("SELECT destination FROM qr_links WHERE code=?", (code,)).fetchone()
        if not previous:
            raise HTTPException(404, "Este QR no existe.")
        conn.execute("UPDATE qr_links SET destination=?, updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE code=?", (payload.destination, identity["id"], code))
        conn.execute("INSERT INTO platform_audit (actor_id,action,entity_id,details) VALUES (?,?,?,?)",
                     (identity["id"], "qr_link_updated", code, json.dumps({"from": previous["destination"], "to": payload.destination}, ensure_ascii=False)))
        return _out(conn.execute("SELECT code,destination,updated_at FROM qr_links WHERE code=?", (code,)).fetchone())
