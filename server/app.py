#!/usr/bin/env python3
"""Kaifan Guangzhou API - Python standard library only, SQLite backed.

Run:  KAIFAN_DB=/var/lib/kaifan/kaifan.db python3 app.py
Nginx proxies /api/ to 127.0.0.1:8090. No third-party packages are required.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import time
import traceback
import urllib.request
from datetime import datetime, timedelta
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

import recommend
from db import connect, json_dump, json_loads, now_city, now_iso, parse_list

HOST = os.environ.get("KAIFAN_HOST", "127.0.0.1")
PORT = int(os.environ.get("KAIFAN_PORT", "8090"))
API_VERSION = "2.0"
COOKIE_NAME = "kaifan_session"
SESSION_DAYS = 30
MAX_BODY = 64 * 1024
PBKDF2_ITERATIONS = 210_000
WEATHER_TTL = 1800
WEATHER_URL = (
    "https://api.open-meteo.com/v1/forecast?latitude=23.1291&longitude=113.2644"
    "&current=temperature_2m,apparent_temperature,is_day,precipitation,weather_code"
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    "&timezone=Asia%2FShanghai&forecast_days=1"
)


# --------------------------------------------------------------------------- helpers


def _ip_hash(value: str) -> str:
    return hashlib.sha256(("kaifan-rate:" + (value or "unknown")).encode("utf-8")).hexdigest()[:32]


def _hash_password(password: str, salt_hex: str | None = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS, dklen=32)
    return "pbkdf2_sha256$%d$%s$%s" % (PBKDF2_ITERATIONS, salt.hex(), digest.hex())


def _verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt_hex, digest_hex = stored.split("$")
        if scheme != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations), dklen=32)
        return hmac.compare_digest(candidate.hex(), digest_hex)
    except Exception:
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _parse_dt(value: str) -> datetime:
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=now_city().tzinfo)
    return dt


def _validate_username(value) -> str | None:
    name = str(value or "").strip()
    if not (2 <= len(name) <= 24):
        return None
    for ch in name:
        if ord(ch) < 32 or ord(ch) == 127 or ch.isspace() or ch in "/\\<>\"'&":
            return None
    return name


def _validate_password(value) -> bool:
    return isinstance(value, str) and 8 <= len(value) <= 72


def _validate_favorite(conn: sqlite3.Connection, kind: str, ref: str) -> str | None:
    if kind == "dish":
        try:
            iv = int(ref)
        except (TypeError, ValueError):
            return None
        if conn.execute("SELECT 1 FROM dishes WHERE id = ?", (iv,)).fetchone():
            return str(iv)
        return None
    if kind == "venue":
        return ref if conn.execute("SELECT 1 FROM venues WHERE slug = ?", (ref,)).fetchone() else None
    if kind == "area":
        return ref if conn.execute("SELECT 1 FROM areas WHERE slug = ?", (ref,)).fetchone() else None
    return None


def _rate_hit(conn: sqlite3.Connection, bucket: str, ip_hash: str, limit: int, window_seconds: int) -> tuple[bool, int]:
    """Returns (allowed, retry_after_seconds). Fixed-window style sliding count."""
    now = now_city()
    cutoff = (now - timedelta(seconds=window_seconds)).isoformat(timespec="seconds")
    rows = conn.execute(
        "SELECT created_at FROM rate_events WHERE bucket = ? AND ip_hash = ? AND created_at >= ? ORDER BY created_at",
        (bucket, ip_hash, cutoff),
    ).fetchall()
    if len(rows) >= limit:
        oldest = _parse_dt(rows[0]["created_at"])
        retry = max(1, int(window_seconds - (now - oldest).total_seconds()))
        return False, retry
    conn.execute("INSERT INTO rate_events(bucket, ip_hash, created_at) VALUES(?,?,?)", (bucket, ip_hash, now.isoformat(timespec="seconds")))
    # opportunistic cleanup - keep the rate table bounded
    if secrets.randbelow(100) == 0:
        old = (now - timedelta(days=2)).isoformat(timespec="seconds")
        conn.execute("DELETE FROM rate_events WHERE created_at < ?", (old,))
    conn.commit()
    return True, 0


def _merge_favorites(conn: sqlite3.Connection, user_id: int, favorites) -> None:
    if not isinstance(favorites, list):
        return
    for item in favorites[:300]:
        if not isinstance(item, dict):
            continue
        kind = str(item.get("kind") or "")
        ref = _validate_favorite(conn, kind, str(item.get("ref") or ""))
        if ref is not None:
            conn.execute("INSERT OR IGNORE INTO favorites(user_id,kind,ref,created_at) VALUES(?,?,?,?)",
                         (user_id, kind, ref, now_iso()))
    conn.commit()


def _favorites_list(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    rows = conn.execute("SELECT kind, ref, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC, kind, ref", (user_id,)).fetchall()
    return [dict(r) for r in rows]


def _history_list(conn: sqlite3.Connection, user_id: int, limit: int = 20) -> list[dict]:
    rows = conn.execute(
        "SELECT id, dish_id, dish_name, venue_slug, area_slug, source, rating, rated_at, created_at FROM history WHERE user_id = ? ORDER BY id DESC LIMIT ?",
        (user_id, max(1, min(limit, 100))),
    ).fetchall()
    return [dict(r) for r in rows]


def _history_one(conn: sqlite3.Connection, history_id: int, user_id: int):
    row = conn.execute(
        "SELECT id, dish_id, dish_name, venue_slug, area_slug, source, rating, rated_at, created_at FROM history WHERE id = ? AND user_id = ?",
        (history_id, user_id),
    ).fetchone()
    return dict(row) if row else None


def _preferences_get(conn: sqlite3.Connection, user_id: int):
    row = conn.execute("SELECT * FROM preferences WHERE user_id = ?", (user_id,)).fetchone()
    if not row:
        return None
    return {
        "area": row["default_area"] or "",
        "meal": row["default_meal"] or "dinner",
        "party": row["default_party"] or "any",
        "people": int(row["default_people"] or 1),
        "mood": row["default_mood"] or "all",
        "budget": int(row["default_budget"] or 9),
        "diets": parse_list(row["default_diets"]),
        "updated_at": row["updated_at"],
    }


def _session_user(conn: sqlite3.Connection, token: str | None):
    if not token:
        return None
    row = conn.execute(
        "SELECT s.token_hash, s.expires_at, u.id, u.username, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
        (_token_hash(token),),
    ).fetchone()
    if not row:
        return None
    if _parse_dt(row["expires_at"]) <= now_city():
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (row["token_hash"],))
        conn.commit()
        return None
    conn.execute("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?", (now_iso(), row["token_hash"]))
    conn.commit()
    return {"id": row["id"], "username": row["username"], "created_at": row["created_at"]}


def _new_session(conn: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(36)
    now = now_city()
    expires = now + timedelta(days=SESSION_DAYS)
    conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now.isoformat(timespec="seconds"),))
    conn.execute(
        "INSERT INTO sessions(token_hash,user_id,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?)",
        (_token_hash(token), user_id, now.isoformat(timespec="seconds"), expires.isoformat(timespec="seconds"), now.isoformat(timespec="seconds")),
    )
    conn.commit()
    return token


def _auth_payload(conn: sqlite3.Connection, user: dict, token: str | None = None) -> dict:
    payload = {
        "ok": True,
        "user": user,
        "favorites": _favorites_list(conn, user["id"]),
        "history": _history_list(conn, user["id"]),
        "preferences": _preferences_get(conn, user["id"]),
    }
    return payload


# --------------------------------------------------------------------------- weather + context


WEATHER_CODES = {
    0: ("晴", "☀️"), 1: ("大致晴朗", "🌤️"), 2: ("多云", "⛅"), 3: ("阴", "☁️"),
    45: ("有雾", "🌫️"), 48: ("雾凇", "🌫️"), 51: ("小毛毛雨", "🌦️"), 53: ("毛毛雨", "🌦️"),
    55: ("较强毛毛雨", "🌧️"), 56: ("冻毛毛雨", "🌧️"), 57: ("冻毛毛雨", "🌧️"),
    61: ("小雨", "🌧️"), 63: ("中雨", "🌧️"), 65: ("大雨", "🌧️"), 66: ("冻雨", "🌧️"), 67: ("冻雨", "🌧️"),
    71: ("小雪", "🌨️"), 73: ("中雪", "🌨️"), 75: ("大雪", "❄️"), 77: ("雪粒", "🌨️"),
    80: ("阵雨", "🌦️"), 81: ("较强阵雨", "🌧️"), 82: ("强阵雨", "⛈️"),
    85: ("阵雪", "🌨️"), 86: ("强阵雪", "🌨️"), 95: ("雷阵雨", "⛈️"), 96: ("雷阵雨伴冰雹", "⛈️"), 99: ("强雷阵雨伴冰雹", "⛈️"),
}


def _weather_desc(code) -> tuple[str, str]:
    try:
        return WEATHER_CODES.get(int(code), ("天气多变", "🌡️"))
    except (TypeError, ValueError):
        return ("天气多变", "🌡️")


def _fetch_weather(conn: sqlite3.Connection):
    now = now_city()
    cached = conn.execute("SELECT value, updated_at FROM meta WHERE key='weather'").fetchone()
    if cached:
        try:
            data = json.loads(cached["value"])
            if data.get("fetched_at", 0) > time.time() - WEATHER_TTL:
                return data
        except Exception:
            pass
    if os.environ.get("KAIFAN_WEATHER", "on").lower() in ("0", "off", "false"):
        return None
    try:
        req = urllib.request.Request(WEATHER_URL, headers={"User-Agent": "KaifanGuangzhou/2.0 (+https://ryannliew.github.io/kaifan/)"})
        with urllib.request.urlopen(req, timeout=6) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        cur = raw.get("current") or {}
        daily = raw.get("daily") or {}
        code = cur.get("weather_code")
        label, icon = _weather_desc(code)
        high = (daily.get("temperature_2m_max") or [None])[0]
        low = (daily.get("temperature_2m_min") or [None])[0]
        rain = (daily.get("precipitation_probability_max") or [None])[0]
        payload = {
            "temperature": cur.get("temperature_2m"),
            "apparent": cur.get("apparent_temperature"),
            "is_day": cur.get("is_day"),
            "precipitation": cur.get("precipitation"),
            "weather_code": code,
            "label": label,
            "icon": icon,
            "high": high,
            "low": low,
            "rain_probability": rain,
            "updated_at": now_iso(),
            "fetched_at": time.time(),
            "source": "Open-Meteo",
        }
        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('weather',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            (json_dump(payload), now_iso()),
        )
        conn.commit()
        return payload
    except Exception:
        if cached:
            try:
                return json.loads(cached["value"])
            except Exception:
                pass
        return None


def _guess_meal(hour: int) -> str:
    if 5 <= hour < 11:
        return "breakfast"
    if 11 <= hour < 14:
        return "lunch"
    if 14 <= hour < 17:
        return "tea"
    if 17 <= hour < 21:
        return "dinner"
    return "late"


def _meta_json(conn: sqlite3.Connection, key: str, default):
    row = conn.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
    if not row:
        return default
    return json_loads(row["value"], default)


def bootstrap(conn: sqlite3.Connection) -> dict:
    now = now_city()
    today = now.date().isoformat()
    groups = recommend._load_groups(conn)
    group_map = {g["key"]: g for g in groups}
    areas, area_groups = recommend._load_areas(conn)
    areas_by_slug = {a["slug"]: a for a in areas}
    venues = recommend._load_venues(conn, areas_by_slug)
    daily = recommend._load_daily(conn)
    region_groups = {r["region"]: r["group_key"] for r in conn.execute("SELECT DISTINCT region, group_key FROM dishes")}
    events = []
    for row in conn.execute(
        "SELECT title, venue, start_date, end_date, time_note, description, source_url FROM events WHERE active=1 AND start_date<=? AND end_date>=? ORDER BY start_date, id",
        (today, today),
    ):
        events.append(dict(row))

    counts = {t: conn.execute("SELECT COUNT(*) FROM " + t).fetchone()[0] for t in ("dishes", "areas", "venues", "groups", "decision_events")}
    for area in areas:
        area["group_labels"] = [group_map[k]["label"] for k in area["groups"] if k in group_map]
        area["venue_count"] = sum(1 for v in venues if v["area_slug"] == area["slug"])
    for venue in venues:
        gg = group_map.get(venue["group_key"], {})
        venue["group_label"] = gg.get("label", venue["group_key"])
        venue["group_emoji"] = gg.get("emoji", "🍽️")
    daily_payload = [recommend._serialize_dish(d) for d in daily]
    generated_at = conn.execute("SELECT updated_at FROM meta WHERE key='generated_at'").fetchone()
    cities = _meta_json(conn, "city", {})
    payload = {
        "ok": True,
        "api": True,
        "version": API_VERSION,
        "city": cities,
        "now": now.isoformat(timespec="seconds"),
        "today": today,
        "hour": now.hour,
        "weekday": now.isoweekday(),
        "suggested_meal": _guess_meal(now.hour),
        "weather": _fetch_weather(conn),
        "events": events,
        "groups": groups,
        "areas": areas,
        "venues": venues,
        "daily_dishes": daily_payload,
        "region_groups": region_groups,
        "worlds": _meta_json(conn, "worlds", []),
        "sources": _meta_json(conn, "sources", []),
        "generated_at": generated_at["updated_at"] if generated_at else None,
        "stats": {
            "dishes": counts["dishes"], "areas": counts["areas"], "venues": counts["venues"],
            "groups": counts["groups"], "districts": len({a["district"] for a in areas if a.get("district")}),
            "decisions": counts["decision_events"],
        },
    }
    return payload


# --------------------------------------------------------------------------- HTTP


class ApiHandler(BaseHTTPRequestHandler):
    server_version = "KaifanAPI/" + API_VERSION
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stderr.write("[api] %s %s\n" % (self.address_string(), fmt % args))

    # ---------- response helpers
    def _headers(self, status: int, length: int, content_type: str, extra: list[tuple[str, str]] | None = None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if extra:
            for k, v in extra:
                self.send_header(k, v)

    def send_json(self, status: int, payload, extra: list[tuple[str, str]] | None = None):
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self._headers(status, len(body), "application/json; charset=utf-8", extra)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_error_json(self, status: int, code: str, message: str, extra=None):
        self.send_json(status, {"ok": False, "error": {"code": code, "message": message}}, extra)

    def _cookie_token(self) -> str | None:
        raw = self.headers.get("Cookie") or ""
        cookie = SimpleCookie()
        try:
            cookie.load(raw)
        except Exception:
            return None
        m = cookie.get(COOKIE_NAME)
        return m.value if m else None

    def _cookie_header(self, token: str, delete: bool = False) -> str:
        parts = [COOKIE_NAME + "=" + ("" if delete else token), "Path=/", "HttpOnly", "SameSite=Lax"]
        parts.append("Max-Age=0" if delete else "Max-Age=%d" % (SESSION_DAYS * 86400))
        if self.headers.get("X-Forwarded-Proto", "").lower() == "https":
            parts.append("Secure")
        return "; ".join(parts)

    def _client_ip(self) -> str:
        return (self.headers.get("X-Real-IP") or self.client_address[0] or "unknown").strip()

    def _json_body(self):
        raw = getattr(self, "_body_bytes", b"")
        if len(raw) > MAX_BODY:
            raise ValueError("too_large")
        if len(raw) <= 0:
            return {}
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            raise ValueError("content_type")
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            raise ValueError("invalid_json")
        if not isinstance(data, dict):
            raise ValueError("invalid_json")
        return data

    def _is_same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True  # same-origin fetch may omit Origin in some browsers
        host = self.headers.get("Host") or ""
        try:
            from urllib.parse import urlsplit
            return urlsplit(origin).netloc == host
        except Exception:
            return False

    # ---------- routing
    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "GET, POST, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _handle(self, method: str):
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        query = parse_qs(parsed.query)
        if not path.startswith("/api/"):
            self.send_error_json(404, "not_found", "API endpoint not found.")
            return
        self._body_bytes = b""
        if method == "POST":
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                length = 0
            if length > MAX_BODY:
                self.close_connection = True
                self.send_error_json(413, "too_large", "请求内容过大。", [("Connection", "close")])
                return
            if length > 0:
                self._body_bytes = self.rfile.read(length)
        if method == "POST" and not self._is_same_origin():
            self.send_error_json(403, "bad_origin", "Cross-origin request rejected.")
            return
        conn = None
        try:
            conn = connect()
            self._route(method, path, query, conn)
        except ValueError as exc:
            code = str(exc)
            if code == "too_large":
                self.send_error_json(413, "too_large", "请求内容过大。")
            elif code == "content_type":
                self.send_error_json(415, "content_type", "请求必须是 application/json。")
            else:
                self.send_error_json(400, "bad_request", "请求格式不正确。")
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            traceback.print_exc()
            try:
                self.send_error_json(500, "server_error", "服务器开了个小差，请稍后再试。")
            except Exception:
                pass
        finally:
            if conn is not None:
                conn.close()

    def _route(self, method: str, path: str, query, conn: sqlite3.Connection):
        if method == "GET" and path == "/api/health":
            conn.execute("SELECT 1").fetchone()
            self.send_json(200, {"ok": True, "service": "kaifan-api", "version": API_VERSION, "db": "ok", "time": now_iso()})
            return
        if method == "GET" and path == "/api/bootstrap":
            self.send_json(200, bootstrap(conn))
            return
        if method == "GET" and path == "/api/context":
            data = bootstrap(conn)
            self.send_json(200, {k: data[k] for k in ("ok", "city", "now", "today", "hour", "weekday", "suggested_meal", "weather", "events", "stats", "generated_at")})
            return
        if method == "GET" and path == "/api/me":
            token = self._cookie_token()
            user = _session_user(conn, token)
            if not user:
                self.send_json(200, {"ok": True, "user": None, "favorites": [], "history": []})
                return
            self.send_json(200, _auth_payload(conn, user))
            return
        if method == "POST" and path == "/api/auth/register":
            body = self._json_body()
            allowed, retry = _rate_hit(conn, "register", _ip_hash(self._client_ip()), 15, 3600)
            if not allowed:
                self.send_error_json(429, "rate_limited", "操作太频繁，请稍后再试。", [("Retry-After", str(retry))])
                return
            username = _validate_username(body.get("username"))
            password = body.get("password")
            if not username:
                self.send_error_json(422, "invalid_username", "用户名需要 2–24 个字符，不能包含空格或特殊符号。")
                return
            if not _validate_password(password):
                self.send_error_json(422, "invalid_password", "密码至少 8 位，最多 72 位。")
                return
            try:
                cur = conn.execute("INSERT INTO users(username,password_hash,created_at) VALUES(?,?,?)",
                                   (username, _hash_password(password), now_iso()))
                user_id = cur.lastrowid
                conn.commit()
            except sqlite3.IntegrityError:
                self.send_error_json(409, "username_taken", "这个用户名已经被使用了，换一个或直接登录。")
                return
            _merge_favorites(conn, user_id, body.get("favorites"))
            token = _new_session(conn, user_id)
            user = {"id": user_id, "username": username, "created_at": now_iso()}
            self.send_json(201, _auth_payload(conn, user), [("Set-Cookie", self._cookie_header(token))])
            return
        if method == "POST" and path == "/api/auth/login":
            body = self._json_body()
            allowed, retry = _rate_hit(conn, "login", _ip_hash(self._client_ip()), 30, 900)
            if not allowed:
                self.send_error_json(429, "rate_limited", "尝试太频繁，请 15 分钟后再试。", [("Retry-After", str(retry))])
                return
            username = str(body.get("username") or "").strip()
            password = body.get("password")
            row = conn.execute("SELECT id, username, password_hash, created_at FROM users WHERE username = ? COLLATE NOCASE", (username,)).fetchone()
            if not row or not _verify_password(password if isinstance(password, str) else "", row["password_hash"]):
                self.send_error_json(401, "invalid_credentials", "用户名或密码不对，再检查一下。")
                return
            _merge_favorites(conn, row["id"], body.get("favorites"))
            token = _new_session(conn, row["id"])
            user = {"id": row["id"], "username": row["username"], "created_at": row["created_at"]}
            self.send_json(200, _auth_payload(conn, user), [("Set-Cookie", self._cookie_header(token))])
            return
        if method == "POST" and path == "/api/auth/logout":
            token = self._cookie_token()
            if token:
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
                conn.commit()
            self.send_json(200, {"ok": True}, [("Set-Cookie", self._cookie_header("", delete=True))])
            return
        if method == "POST" and path == "/api/favorites":
            user = _session_user(conn, self._cookie_token())
            if not user:
                self.send_error_json(401, "login_required", "登录后才能同步收藏。")
                return
            body = self._json_body()
            kind = str(body.get("kind") or "")
            ref = _validate_favorite(conn, kind, str(body.get("ref") or ""))
            action = body.get("action")
            if ref is None:
                self.send_error_json(422, "invalid_favorite", "找不到要收藏的内容。")
                return
            if action == "add":
                conn.execute("INSERT OR IGNORE INTO favorites(user_id,kind,ref,created_at) VALUES(?,?,?,?)",
                             (user["id"], kind, ref, now_iso()))
            elif action == "remove":
                conn.execute("DELETE FROM favorites WHERE user_id=? AND kind=? AND ref=?", (user["id"], kind, ref))
            else:
                self.send_error_json(422, "invalid_action", "action 需要是 add 或 remove。")
                return
            conn.commit()
            self.send_json(200, {"ok": True, "favorites": _favorites_list(conn, user["id"])})
            return
        if method == "POST" and path == "/api/history":
            user = _session_user(conn, self._cookie_token())
            if not user:
                self.send_error_json(401, "login_required", "登录后才能记录历史。")
                return
            body = self._json_body()
            try:
                dish_id = int(body.get("dish_id"))
            except (TypeError, ValueError):
                dish_id = None
            dish_name = str(body.get("dish_name") or "")[:120]
            venue_slug = str(body.get("venue_slug") or "")[:120] or None
            area_slug = str(body.get("area_slug") or "")[:120] or None
            source = str(body.get("source") or "")[:40] or "unknown"
            if not dish_name:
                self.send_error_json(422, "invalid_history", "缺少菜品信息。")
                return
            cur = conn.execute("INSERT INTO history(user_id,dish_id,dish_name,venue_slug,area_slug,source,created_at) VALUES(?,?,?,?,?,?,?)",
                               (user["id"], dish_id, dish_name, venue_slug, area_slug, source, now_iso()))
            conn.execute("DELETE FROM history WHERE user_id=? AND id NOT IN (SELECT id FROM history WHERE user_id=? ORDER BY id DESC LIMIT 200)", (user["id"], user["id"]))
            conn.commit()
            self.send_json(201, {"ok": True, "id": cur.lastrowid, "record": _history_one(conn, cur.lastrowid, user["id"])})
            return
        if method == "GET" and path == "/api/history":
            user = _session_user(conn, self._cookie_token())
            if not user:
                self.send_json(200, {"ok": True, "user": None, "history": []})
                return
            self.send_json(200, {"ok": True, "user": user, "history": _history_list(conn, user["id"], 50)})
            return
        if method == "POST" and path == "/api/history/rate":
            user = _session_user(conn, self._cookie_token())
            if not user:
                self.send_error_json(401, "login_required", "登录后才能给饭历打分。")
                return
            body = self._json_body()
            try:
                hid = int(body.get("id"))
            except (TypeError, ValueError):
                hid = None
            if hid is None or hid <= 0:
                self.send_error_json(422, "invalid_history", "缺少饭历记录 id。")
                return
            if _history_one(conn, hid, user["id"]) is None:
                self.send_error_json(404, "history_not_found", "找不到这条吃饭记录。")
                return
            rating = body.get("rating")
            if rating is not None:
                try:
                    rating = int(rating)
                except (TypeError, ValueError):
                    rating = 99
                if rating not in (-1, 0, 1):
                    self.send_error_json(422, "invalid_rating", "rating 只能是 -1、0、1 或 null。")
                    return
            conn.execute("UPDATE history SET rating=?, rated_at=? WHERE id=? AND user_id=?",
                         (rating, now_iso() if rating is not None else None, hid, user["id"]))
            conn.commit()
            self.send_json(200, {"ok": True, "id": hid, "rating": rating})
            return
        if method == "POST" and path == "/api/preferences":
            user = _session_user(conn, self._cookie_token())
            if not user:
                self.send_error_json(401, "login_required", "登录后才能保存口味档案。")
                return
            body = self._json_body()
            req = recommend.clean_request(body)
            if req["area"] and not conn.execute("SELECT 1 FROM areas WHERE slug = ?", (req["area"],)).fetchone():
                self.send_error_json(422, "invalid_area", "找不到这个片区。")
                return
            conn.execute(
                """INSERT INTO preferences(user_id,default_area,default_meal,default_party,default_people,
                                           default_mood,default_budget,default_diets,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(user_id) DO UPDATE SET
                     default_area=excluded.default_area, default_meal=excluded.default_meal,
                     default_party=excluded.default_party, default_people=excluded.default_people,
                     default_mood=excluded.default_mood, default_budget=excluded.default_budget,
                     default_diets=excluded.default_diets, updated_at=excluded.updated_at""",
                (user["id"], req["area"], req["meal"], req["party"], req["people"], req["mood"],
                 req["budget"], json_dump(req["diets"]), now_iso()),
            )
            conn.commit()
            self.send_json(200, {"ok": True, "preferences": _preferences_get(conn, user["id"])})
            return
        if method == "POST" and path == "/api/reports":
            body = self._json_body()
            allowed, retry = _rate_hit(conn, "report", _ip_hash(self._client_ip()), 10, 3600)
            if not allowed:
                self.send_error_json(429, "rate_limited", "反馈提交太频繁，请稍后再试。", [("Retry-After", str(retry))])
                return
            target_type = str(body.get("target_type") or "site")
            if target_type not in ("venue", "area", "dish", "site", "other"):
                target_type = "other"
            target_ref = str(body.get("target_ref") or "")[:120]
            message = str(body.get("message") or "").strip()
            contact = str(body.get("contact") or "").strip()[:120] or None
            if len(message) < 4 or len(message) > 1000:
                self.send_error_json(422, "invalid_message", "请把情况写清楚一点（4–1000 字）。")
                return
            user = _session_user(conn, self._cookie_token())
            cur = conn.execute("INSERT INTO reports(target_type,target_ref,message,contact,user_id,ip_hash,created_at) VALUES(?,?,?,?,?,?,?)",
                               (target_type, target_ref, message, contact, user["id"] if user else None, _ip_hash(self._client_ip()), now_iso()))
            conn.commit()
            self.send_json(201, {"ok": True, "id": cur.lastrowid, "message": "收到了，我们会核对这条信息。谢谢你帮开饭变得更准。"})
            return
        if method == "POST" and path == "/api/decisions/pick":
            body = self._json_body()
            allowed, retry = _rate_hit(conn, "pick", _ip_hash(self._client_ip()), 300, 3600)
            if not allowed:
                self.send_error_json(429, "rate_limited", "今天选得太多啦，歇一会儿再让开饭帮你选。", [("Retry-After", str(retry))])
                return
            result = recommend.pick(conn, body)
            if not result.get("ok"):
                self.send_json(422, result)
                return
            req = result.get("request") or {}
            d = result.get("dish") or {}
            a = result.get("area") or {}
            conn.execute("INSERT INTO decision_events(dish_id,area_slug,group_key,meal,mood,budget,party,created_at) VALUES(?,?,?,?,?,?,?,?)",
                         (d.get("id"), a.get("slug"), d.get("group_key"), req.get("meal"), req.get("mood"), req.get("budget"), req.get("party"), now_iso()))
            conn.commit()
            result["stats"] = {"decisions": conn.execute("SELECT COUNT(*) FROM decision_events").fetchone()[0]}
            self.send_json(200, result)
            return
        # Unknown API route
        self.send_error_json(404, "not_found", "API endpoint not found.")


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    if len(sys.argv) > 1 and sys.argv[1] in ("--version", "-v"):
        print("Kaifan Guangzhou API " + API_VERSION)
        return
    httpd = Server((HOST, PORT), ApiHandler)
    print("Kaifan Guangzhou API listening on http://%s:%d (db=%s)" % (HOST, PORT, os.environ.get("KAIFAN_DB", "server/kaifan.db")), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
