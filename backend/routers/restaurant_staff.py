"""Personal del restaurante (meseros, cocina) con PIN, y ajustes del restaurante y del menú.

Antes vivían en el navegador de cada equipo; aquí se comparten entre el PC y los celulares.
"""
from __future__ import annotations

import json
import re
import sqlite3
import uuid
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field, field_validator

from backend.core.context import current_business_id, current_identity
from backend.core.db import audit, connection, timestamp_iso
from backend.core.rate_limit import failed_pins_by_staff, too_many_attempts
from backend.core.security import hash_pin, verify_password

router = APIRouter()

PIN_PATTERN = re.compile(r"^\d{4,8}$")
MAX_PREFS_BYTES = 64 * 1024


def _check_pin(value: str | None) -> str | None:
    if value not in (None, "") and not PIN_PATTERN.match(value):
        raise ValueError("El PIN debe tener de 4 a 8 números.")
    return value


class StaffPayload(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: Literal["mesero", "cocina", "admin"]
    active: bool = True
    pin: str | None = None

    _pin = field_validator("pin")(_check_pin)


class StaffUpdatePayload(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    role: Literal["mesero", "cocina", "admin"] | None = None
    active: bool | None = None
    pin: str | None = None  # "" quita el PIN; ausente lo conserva

    _pin = field_validator("pin")(_check_pin)


class PinPayload(BaseModel):
    pin: str = Field(default="", max_length=16)


class PrefsPayload(BaseModel):
    value: dict[str, Any]


def staff_out(row: sqlite3.Row) -> dict:
    return {"id": row["id"], "name": row["name"], "role": row["role"], "active": bool(row["active"]),
            "hasPin": bool(row["pin_hash"]), "createdAt": timestamp_iso(row["created_at"])}


def require_team_manager() -> None:
    identity = current_identity()
    if identity["role"] not in {"owner", "business_admin"} or identity.get("custom_role_id"):
        raise HTTPException(403, "Solo el propietario o un administrador gestionan el equipo del restaurante.")


def fetch_staff(conn: sqlite3.Connection, staff_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM restaurant_staff WHERE id=? AND business_id=?", (staff_id, current_business_id())).fetchone()
    if not row:
        raise HTTPException(404, "Persona no encontrada en el equipo del restaurante.")
    return row


@router.get("/api/restaurant/staff")
def list_staff():
    with connection() as conn:
        rows = conn.execute("SELECT * FROM restaurant_staff WHERE business_id=? ORDER BY created_at, id", (current_business_id(),)).fetchall()
        return [staff_out(row) for row in rows]


@router.post("/api/restaurant/staff", status_code=201)
def create_staff(payload: StaffPayload):
    require_team_manager()
    staff_id = f"STF-{uuid.uuid4().hex[:12].upper()}"
    pin_hash = hash_pin(payload.pin) if payload.pin else None
    with connection() as conn:
        conn.execute("INSERT INTO restaurant_staff (id,business_id,name,role,active,pin_hash) VALUES (?,?,?,?,?,?)",
                     (staff_id, current_business_id(), payload.name.strip(), payload.role, 1 if payload.active else 0, pin_hash))
        audit(conn, "create", "restaurant_staff", staff_id, {"name": payload.name.strip(), "role": payload.role})
        return staff_out(fetch_staff(conn, staff_id))


@router.patch("/api/restaurant/staff/{staff_id}")
def update_staff(staff_id: str, payload: StaffUpdatePayload):
    require_team_manager()
    pin_hash = hash_pin(payload.pin) if payload.pin else None
    with connection() as conn:
        row = fetch_staff(conn, staff_id)
        conn.execute(
            "UPDATE restaurant_staff SET name=?,role=?,active=?,pin_hash=? WHERE id=?",
            (payload.name.strip() if payload.name is not None else row["name"],
             payload.role or row["role"],
             row["active"] if payload.active is None else (1 if payload.active else 0),
             row["pin_hash"] if payload.pin is None else pin_hash,
             staff_id),
        )
        if payload.pin is not None:
            failed_pins_by_staff.reset(f"{current_business_id()}:{staff_id}")
        audit(conn, "update", "restaurant_staff", staff_id, payload.model_dump(exclude_none=True, exclude={"pin"}))
        return staff_out(fetch_staff(conn, staff_id))


@router.delete("/api/restaurant/staff/{staff_id}", status_code=204)
def delete_staff(staff_id: str):
    require_team_manager()
    with connection() as conn:
        fetch_staff(conn, staff_id)
        conn.execute("DELETE FROM restaurant_staff WHERE id=?", (staff_id,))
        audit(conn, "delete", "restaurant_staff", staff_id)
    return Response(status_code=204)


@router.post("/api/restaurant/staff/{staff_id}/verify-pin", status_code=204)
def verify_staff_pin(staff_id: str, payload: PinPayload):
    with connection() as conn:
        row = fetch_staff(conn, staff_id)
    if not row["pin_hash"]:
        return Response(status_code=204)
    key = f"{current_business_id()}:{staff_id}"
    retry_after = failed_pins_by_staff.acquire(key)
    if retry_after:
        raise too_many_attempts(retry_after, "Demasiados PIN incorrectos para esta persona.")
    if not verify_password(payload.pin, row["pin_hash"]):
        raise HTTPException(403, "PIN incorrecto.")
    failed_pins_by_staff.release(key)  # un PIN correcto no gasta intentos
    return Response(status_code=204)


@router.get("/api/restaurant/prefs")
def get_prefs():
    with connection() as conn:
        rows = conn.execute("SELECT key,value_json FROM restaurant_prefs WHERE business_id=?", (current_business_id(),)).fetchall()
    prefs: dict[str, Any] = {"settings": None, "catalog": None}
    for row in rows:
        prefs[row["key"]] = json.loads(row["value_json"])
    return prefs


@router.put("/api/restaurant/prefs/{key}")
def save_prefs(key: str, payload: PrefsPayload):
    if key not in {"settings", "catalog"}:
        raise HTTPException(404, "Ajuste no encontrado.")
    value_json = json.dumps(payload.value, ensure_ascii=False)
    if len(value_json.encode("utf-8")) > MAX_PREFS_BYTES:
        raise HTTPException(422, "Los ajustes son demasiado grandes.")
    with connection() as conn:
        conn.execute(
            """INSERT INTO restaurant_prefs (business_id,key,value_json,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
               ON CONFLICT(business_id,key) DO UPDATE SET value_json=excluded.value_json, updated_at=CURRENT_TIMESTAMP""",
            (current_business_id(), key, value_json),
        )
    return {"value": payload.value}
