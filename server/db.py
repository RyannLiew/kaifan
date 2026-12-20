"""Shared helpers for the Kaifan Guangzhou API."""
from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SERVER_DIR = Path(__file__).resolve().parent
SCHEMA_FILE = SERVER_DIR / "schema.sql"
DEFAULT_DB = SERVER_DIR / "kaifan.db"
CATALOG_FILE = ROOT / "catalog.js"
SEED_FILE = ROOT / "data" / "guangzhou.json"
CITY_TZ = timezone(timedelta(hours=8))  # Guangzhou: UTC+8 all year


def db_path() -> Path:
    return Path(os.environ.get("KAIFAN_DB", str(DEFAULT_DB)))


def data_file() -> Path:
    return Path(os.environ.get("KAIFAN_DATA_FILE", str(SEED_FILE)))


def connect(path: Path | str | None = None) -> sqlite3.Connection:
    target = Path(path) if path is not None else db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def json_loads(value: Any, default: Any = None) -> Any:
    if value is None or value == "":
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def json_dump(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def now_city() -> datetime:
    return datetime.now(CITY_TZ)


def now_iso() -> str:
    return now_city().isoformat(timespec="seconds")


def today_city() -> str:
    return now_city().date().isoformat()


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


def parse_list(value: Any) -> list[Any]:
    parsed = json_loads(value, [])
    return parsed if isinstance(parsed, list) else []


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_FILE.read_text(encoding="utf-8"))
    # Small forward-only migrations for databases created by earlier releases.
    for table, column, ddl in (
        ("history", "rating", "rating INTEGER"),
        ("history", "rated_at", "rated_at TEXT"),
    ):
        cols = {row[1] for row in conn.execute("PRAGMA table_info(%s)" % table)}
        if column not in cols:
            conn.execute("ALTER TABLE %s ADD COLUMN %s" % (table, ddl))
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.commit()


def load_catalog() -> list[dict[str, Any]]:
    """Read the existing catalog.js (JS assignment around a JSON array) without a JS runtime."""
    text = CATALOG_FILE.read_text(encoding="utf-8")
    marker = "window.KAIFAN_CATALOG"
    start = text.index("[", text.index(marker))
    end = text.rindex("]") + 1
    import re
    cleaned = re.sub(r",\s*([\]}])", r"\1", text[start:end])
    regions = json.loads(cleaned)
    if not isinstance(regions, list):
        raise ValueError("catalog.js did not contain a list")
    return regions


def load_seed() -> dict[str, Any]:
    seed = json.loads(data_file().read_text(encoding="utf-8"))
    if not isinstance(seed, dict):
        raise ValueError("guangzhou.json must be an object")
    return seed
