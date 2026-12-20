"""
Pure-Python + Psycopg compatible PostgreSQL helper for QUIZARENA.
Falls back automatically to pure-Python pg8000 when native psycopg/libpq DLLs
are blocked by Windows Application Control policies.
"""

from __future__ import annotations

import csv
import io
import ssl
from typing import Iterable, List, Optional, Sequence, Tuple
from urllib.parse import unquote, urlparse

try:
    import psycopg
except Exception:
    psycopg = None

import pg8000.native


def normalize_db_url(db_url: str) -> str:
    url = (db_url or "").strip()
    if url.startswith("postgresql:postgresql://"):
        url = url[len("postgresql:"):]
    elif url.startswith("postgres:postgres://"):
        url = url[len("postgres:"):]
    return url


def connect_pg(db_url: str, timeout: int = 30) -> pg8000.native.Connection:
    clean = normalize_db_url(db_url)
    p = urlparse(clean)
    host = (p.hostname or "").lower()
    ssl_ctx: Optional[ssl.SSLContext] = None
    if host not in ("localhost", "127.0.0.1", "::1"):
        # Equivalent to PostgreSQL sslmode=require (encrypted TLS without failing on pooler intermediate CA)
        ssl_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl.CERT_NONE

    return pg8000.native.Connection(
        user=unquote(p.username or "postgres"),
        password=unquote(p.password or ""),
        host=p.hostname,
        port=p.port or 5432,
        database=(p.path or "/postgres").lstrip("/") or "postgres",
        ssl_context=ssl_ctx,
        timeout=timeout,
    )


def exec_script(conn: pg8000.native.Connection, sql_text: str) -> None:
    """Executes multi-statement DDL/SQL scripts cleanly via simple query protocol."""
    conn.execute_simple(sql_text)


def copy_csv_rows(
    conn: pg8000.native.Connection,
    table: str,
    columns: Sequence[str],
    rows: Iterable[Tuple],
    batch_size: int = 50000,
) -> int:
    """Streams rows in fast CSV chunks via PostgreSQL COPY ... FROM STDIN."""
    col_sql = ", ".join(columns)
    copy_sql = f"COPY {table} ({col_sql}) FROM STDIN WITH (FORMAT csv, NULL '\\N')"
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    total = 0
    in_buf = 0

    def flush() -> None:
        nonlocal buf, writer, in_buf
        if in_buf == 0:
            return
        payload = io.BytesIO(buf.getvalue().encode("utf-8"))
        conn.run(copy_sql, stream=payload)
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        in_buf = 0

    for row in rows:
        formatted = []
        for val in row:
            if val is None:
                formatted.append(r"\N")
            elif isinstance(val, bool):
                formatted.append("true" if val else "false")
            else:
                formatted.append(val)
        writer.writerow(formatted)
        total += 1
        in_buf += 1
        if in_buf >= batch_size:
            flush()
            print(f"  -> {table}: copied {total:,} rows...", flush=True)

    flush()
    return total
