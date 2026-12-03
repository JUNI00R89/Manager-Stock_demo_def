"""PostgreSQL detrás de la misma interfaz que el código usa con sqlite3.

El backend escribe SQL de SQLite (parámetros con ?, BEGIN IMMEDIATE, CURRENT_TIMESTAMP en texto,
LIKE sin distinguir mayúsculas). Este módulo lo traduce al vuelo y devuelve filas que se leen
igual que sqlite3.Row (por nombre y por posición). Las funciones de fecha de SQLite que usan
las consultas (datetime, date, julianday) existen en PostgreSQL como ms_datetime, ms_date y ms_julianday
(database/postgres/schema.sql).
"""
from __future__ import annotations

import re
import sqlite3
from decimal import Decimal
from functools import lru_cache

import psycopg
from psycopg import ClientCursor
from psycopg.pq import TransactionStatus

# Literales, identificadores entre comillas y comentarios se copian sin traducir.
_TOKENS = re.compile(r"('(?:[^']|'')*'|\"(?:[^\"]|\"\")*\"|--[^\n]*)")
_LIKE = re.compile(r"\bLIKE\b", re.IGNORECASE)
_NOW = re.compile(r"\bCURRENT_TIMESTAMP\b", re.IGNORECASE)
# date('texto') en PostgreSQL sería la conversión al tipo date; las versiones de SQLite se llaman ms_*.
_DATE_FUNCS = re.compile(r"\b(datetime|date|julianday)\s*\(", re.IGNORECASE)
_BEGIN_LOCK = re.compile(r"^\s*BEGIN\s+(IMMEDIATE|EXCLUSIVE)\b", re.IGNORECASE)
_PRAGMA = re.compile(r"^\s*PRAGMA\b", re.IGNORECASE)
_OR_IGNORE = re.compile(r"^(\s*)INSERT\s+OR\s+IGNORE\s+INTO", re.IGNORECASE)
# shortcut: un solo escritor a la vez, igual que SQLite hoy; usar una llave por negocio si la carga lo pide.
_WRITE_LOCK = "SELECT pg_advisory_xact_lock(7316)"


@lru_cache(maxsize=4096)
def translate(sql: str) -> str:
    parts = _TOKENS.split(sql)
    for i, part in enumerate(parts):
        part = part.replace("%", "%%")
        if i % 2 == 0:  # código SQL fuera de literales
            part = _NOW.sub("ms_now()", _LIKE.sub("ILIKE", part.replace("?", "%s")))
            part = _DATE_FUNCS.sub(lambda m: f"ms_{m.group(1).lower()}(", part)
        parts[i] = part
    sql = "".join(parts)
    if _OR_IGNORE.match(sql):  # usado por los scripts de datos de prueba
        sql = _OR_IGNORE.sub(r"\1INSERT INTO", sql, count=1).rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    return sql


def ddl(sql: str) -> str:
    """Tipos de SQLite en CREATE/ALTER TABLE: enteros de 64 bits, REAL como double y AUTOINCREMENT como BIGSERIAL."""
    sql = re.sub(r"\bINTEGER\s+PRIMARY\s+KEY(\s+AUTOINCREMENT)?", "BIGSERIAL PRIMARY KEY", sql, flags=re.IGNORECASE)
    sql = re.sub(r"\bINTEGER\b", "BIGINT", sql, flags=re.IGNORECASE)
    return re.sub(r"\bREAL\b", "DOUBLE PRECISION", sql, flags=re.IGNORECASE)


def _value(value):
    if isinstance(value, Decimal):  # SUM/AVG de enteros llegan como numeric; SQLite da int o float
        return int(value) if value == value.to_integral_value() else float(value)
    return value


def _param(value):
    return int(value) if isinstance(value, bool) else value  # las columnas "booleanas" son INTEGER 0/1


class Row:
    """Como sqlite3.Row: acceso por posición o por nombre (sin distinguir mayúsculas), keys() y dict(row)."""

    __slots__ = ("_values", "_names", "_index")

    def __init__(self, values: tuple, names: tuple[str, ...], index: dict[str, int]):
        self._values, self._names, self._index = values, names, index

    def __getitem__(self, key):
        if isinstance(key, (int, slice)):
            return self._values[key]
        return self._values[self._index[key.lower()]]

    def keys(self) -> list[str]:
        return list(self._names)

    def __iter__(self):
        return iter(self._values)

    def __len__(self) -> int:
        return len(self._values)

    def __eq__(self, other) -> bool:
        return isinstance(other, Row) and (self._values, self._names) == (other._values, other._names)

    def __repr__(self) -> str:
        return f"Row({dict(zip(self._names, self._values))!r})"


def _row_factory(cursor):
    names = tuple(d.name for d in cursor.description or ())
    index = {name.lower(): i for i, name in reversed(list(enumerate(names)))}
    return lambda values: Row(tuple(_value(v) for v in values), names, index)


class Cursor(ClientCursor):
    """Como en sqlite3, leer el resultado de un INSERT/UPDATE sin RETURNING da vacío en vez de error."""

    def fetchone(self):
        return super().fetchone() if self.description else None

    def fetchall(self):
        return super().fetchall() if self.description else []

    def __iter__(self):
        return super().__iter__() if self.description else iter(())


def _raise(exc: psycopg.Error):
    if isinstance(exc, psycopg.IntegrityError):
        raise sqlite3.IntegrityError(str(exc)) from exc
    raise sqlite3.OperationalError(str(exc)) from exc


class Connection:
    """Lo que el backend usa de sqlite3.Connection: execute, executemany, executescript, commit, rollback, close."""

    def __init__(self, url: str):
        try:
            self._conn = psycopg.connect(url, autocommit=True, cursor_factory=Cursor, options="-c TimeZone=UTC")
        except psycopg.Error as exc:
            _raise(exc)

    def execute(self, sql: str, params=()):
        if _PRAGMA.match(sql):  # foreign_keys, journal_mode...: PostgreSQL ya se comporta así
            return self._conn.cursor()
        lock = _BEGIN_LOCK.match(sql)
        if lock:
            sql = "BEGIN"
        cursor = self._conn.cursor(row_factory=_row_factory)
        try:
            cursor.execute(translate(sql), tuple(_param(p) for p in params))
            if lock:
                cursor.execute(_WRITE_LOCK)
        except psycopg.Error as exc:
            _raise(exc)
        return cursor

    def executemany(self, sql: str, seq) -> None:
        for params in seq:
            self.execute(sql, params)

    def executescript(self, script: str) -> None:
        try:
            self._conn.execute(translate(script), ())
        except psycopg.Error as exc:
            _raise(exc)

    def _end(self, command: str) -> None:
        if self._conn.info.transaction_status != TransactionStatus.IDLE:
            self._conn.execute(command)

    def commit(self) -> None:
        self._end("COMMIT")

    def rollback(self) -> None:
        self._end("ROLLBACK")

    @property
    def in_transaction(self) -> bool:
        return self._conn.info.transaction_status != TransactionStatus.IDLE

    def close(self) -> None:
        self._conn.close()
