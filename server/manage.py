#!/usr/bin/env python3
"""Initialise / update the Kaifan Guangzhou SQLite database.

Usage:
  KAIFAN_DB=/var/lib/kaifan/kaifan.db python3 manage.py init
  python3 manage.py stats
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from db import (CATALOG_FILE, SEED_FILE, connect, init_schema, json_dump, json_loads,
                load_catalog, load_seed, now_iso, parse_list)


def _as_list(value):
    return value if isinstance(value, list) else []


def _clean_url_list(values):
    out = []
    for item in _as_list(values):
        if isinstance(item, str) and item.strip():
            out.append(item.strip())
        elif isinstance(item, dict) and item.get("url"):
            out.append(str(item["url"]).strip())
    return out


def seed_database(conn, seed=None, catalog=None) -> dict:
    seed = seed or load_seed()
    catalog = catalog or load_catalog()
    generated_at = str(seed.get("generated_at") or now_iso())
    groups = _as_list(seed.get("groups"))
    region_groups = seed.get("region_groups") or {}
    areas = _as_list(seed.get("areas"))
    venues = _as_list(seed.get("venues"))
    events = _as_list(seed.get("events"))
    daily = _as_list(seed.get("daily_dishes"))

    group_keys = {g["key"] for g in groups}
    errors = []
    for area in areas:
        for g in _as_list(area.get("groups")):
            if g not in group_keys:
                errors.append("unknown area group %r in %s" % (g, area.get("slug")))
    for venue in venues:
        if venue.get("group_key") not in group_keys:
            errors.append("unknown venue group %r in %s" % (venue.get("group_key"), venue.get("name")))
    missing_regions = []
    for region in catalog:
        g = region_groups.get(region["region"])
        if g not in group_keys:
            missing_regions.append(region["region"])
    if missing_regions:
        errors.append("regions missing a valid group: " + ", ".join(missing_regions))
    if errors:
        raise ValueError("; ".join(errors[:20]))

    catalog_dishes = []
    # 先收原 552 道（id 不变），再收每道风味的 more 扩充（id 552+）。
    for field in ("dishes", "more"):
        for region in catalog:
            for name in region.get(field, []):
                catalog_dishes.append({
                    "id": len(catalog_dishes),
                    "name": name,
                    "region": region["region"],
                    "icon": region.get("icon", "🍽️"),
                    "kind": region.get("kind", ""),
                    "area": region.get("area", ""),
                })
    catalog_by_name = {d["name"]: d for d in catalog_dishes}
    daily_by_name = {}
    for item in daily:
        if isinstance(item, str):
            item = {"name": item}
        if item.get("name") not in catalog_by_name:
            raise ValueError("daily dish not found in catalog: %r" % item.get("name"))
        daily_by_name[item["name"]] = item

    with conn:
        conn.execute("DELETE FROM venues")
        conn.execute("DELETE FROM area_groups")
        conn.execute("DELETE FROM areas")
        conn.execute("DELETE FROM groups")
        conn.execute("DELETE FROM events")
        conn.execute("DELETE FROM dishes")

        for idx, g in enumerate(groups):
            conn.execute(
                "INSERT INTO groups(key,label,emoji,intro,sort) VALUES(?,?,?,?,?)",
                (g["key"], g.get("label", g["key"]), g.get("emoji"), g.get("intro"), idx),
            )

        for idx, a in enumerate(areas):
            conn.execute(
                """INSERT INTO areas(slug,name,district,metro,lat,lng,price_level,intro,good_for,sources,sort)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    a["slug"], a["name"], a.get("district"), a.get("metro"),
                    a.get("lat"), a.get("lng"), int(a.get("price_level") or 2),
                    a.get("intro"), json_dump(_as_list(a.get("good_for"))),
                    json_dump(_clean_url_list(a.get("sources"))), idx,
                ),
            )
            for g in _as_list(a.get("groups")):
                conn.execute("INSERT OR IGNORE INTO area_groups(area_slug,group_key) VALUES(?,?)", (a["slug"], g))

        area_slugs = {a["slug"] for a in areas}
        for v in venues:
            area_slug = v.get("area_slug")
            if area_slug not in area_slugs:
                raise ValueError("venue %r references unknown area %r" % (v.get("name"), area_slug))
            conn.execute(
                """INSERT INTO venues(slug,name,group_key,cuisine_label,area_slug,district,address,metro,
                                      price_min,price_max,meals,good_for,must_try,source_url,confidence,note,is_active,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    v["slug"], v["name"], v["group_key"], v.get("cuisine_label"), area_slug,
                    v.get("district"), v.get("address"), v.get("metro"),
                    v.get("price_min"), v.get("price_max"), json_dump(_as_list(v.get("meals"))),
                    json_dump(_as_list(v.get("good_for"))), json_dump(_as_list(v.get("must_try"))),
                    v.get("source_url"), v.get("confidence") or "medium", v.get("note"),
                    1 if v.get("is_active", True) else 0, generated_at,
                ),
            )

        for e in events:
            conn.execute(
                """INSERT INTO events(title,venue,start_date,end_date,time_note,description,source_url,active)
                   VALUES(?,?,?,?,?,?,?,?)""",
                (
                    e.get("title"), e.get("venue"), e.get("start_date"), e.get("end_date"),
                    e.get("time_note"), e.get("description"), e.get("source_url"),
                    1 if e.get("active", True) else 0,
                ),
            )

        daily_count = 0
        for d in catalog_dishes:
            meta = daily_by_name.get(d["name"], {})
            score = int(meta.get("score") or meta.get("daily_score") or 0)
            if score:
                daily_count += 1
            conn.execute(
                """INSERT INTO dishes(id,name,region,icon,kind,area,group_key,daily_score,price_tier,meals,flags,intro)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    d["id"], d["name"], d["region"], d["icon"], d["kind"], d["area"],
                    region_groups[d["region"]], score, int(meta.get("price_tier") or meta.get("price") or 2),
                    json_dump(_as_list(meta.get("meals"))), json_dump(_as_list(meta.get("flags"))),
                    meta.get("intro"),
                ),
            )

        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('city',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            (json_dump(seed.get("city") or {}), generated_at),
        )
        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('worlds',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            (json_dump(seed.get("worlds") or []), generated_at),
        )
        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('sources',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            (json_dump(seed.get("sources") or []), generated_at),
        )
        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('generated_at',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            (generated_at, generated_at),
        )
        conn.execute(
            "INSERT INTO meta(key,value,updated_at) VALUES('schema_version',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
            ("4", now_iso()),
        )
    return {
        "groups": len(groups), "areas": len(areas), "venues": len(venues),
        "dishes": len(catalog_dishes), "daily": daily_count, "events": len(events),
    }


def main():
    args = sys.argv[1:]
    command = args[0] if args else "init"
    conn = connect()
    if command == "init":
        init_schema(conn)
        result = seed_database(conn)
        print(json.dumps({"ok": True, "seeded": result}, ensure_ascii=False))
    elif command == "stats":
        for table in ("groups", "areas", "venues", "dishes", "events", "users", "favorites", "history", "preferences", "reports", "decision_events"):
            n = conn.execute("SELECT COUNT(*) FROM " + table).fetchone()[0]
            print("%-16s %d" % (table, n))
        print("--- latest reports ---")
        for row in conn.execute("SELECT id, target_type, target_ref, substr(message,1,120) AS message, created_at FROM reports ORDER BY id DESC LIMIT 10"):
            print(dict(row))
    else:
        print("usage: manage.py [init|stats]", file=sys.stderr)
        sys.exit(2)
    conn.close()


if __name__ == "__main__":
    main()
