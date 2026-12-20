"""Recommendation logic for Guangzhou: everyday dishes first, a real place second."""
from __future__ import annotations

import re
import secrets
from collections import defaultdict

from db import parse_list

MEALS = ("breakfast", "lunch", "tea", "dinner", "late", "any")
PARTIES = ("any", "solo", "couple", "friends", "family", "date", "business")
MOODS = ("all", "local", "cantonese", "spicy", "warm", "world", "light")
DIETS = ("noSpicy", "noSeafood", "veg")
BUDGET_LABELS = {1: "¥30 内", 2: "¥60 内", 3: "¥100 内", 4: "¥200 内", 5: "¥200 以上", 9: "不限"}
BUDGET_CAPS = {1: 30, 2: 60, 3: 100, 4: 200}
MEAL_LABELS = {"breakfast": "早餐 / 早茶", "lunch": "午餐", "tea": "下午茶", "dinner": "晚餐", "late": "夜宵", "any": "这一顿"}
PARTY_LABELS = {"any": "不挑场合", "solo": "一个人", "couple": "两个人", "friends": "朋友聚餐", "family": "家人", "date": "约会", "business": "商务"}
MOOD_LABELS = {"all": "都能吃", "local": "老广日常", "cantonese": "老广日常", "spicy": "辣一点", "warm": "暖胃热乎", "world": "异国风味", "light": "轻食咖啡"}
DIET_LABELS = {"noSpicy": "不吃辣", "noSeafood": "不吃海鲜", "veg": "素食"}
WORLD_GROUPS = {"japanese", "korean", "thai_viet", "southeast_asian", "south_asian", "middle_east", "african", "european", "american"}
CANTONESE_GROUPS = {"cantonese", "chaoshan", "hakka"}
SPICY_GROUPS = {"sichuan", "hunan", "yunnan"}
DESSERT_RE = re.compile(r"双皮奶|姜撞奶|伦教糕|炒鲜奶|反沙芋头|仙人粄|冰粉|糍粑|糖油粑粑|鲜花饼|糖葫芦|和果子|炸香蕉|炸大蕉|拉西|奶茶|咖啡|库纳法|巴克拉瓦|米布丁|冰淇淋|提拉米苏|蛋挞|焦糖布丁|舒芙蕾|泡芙|丹麦酥|公主蛋糕|苹果派|蛋糕|布丁|奶昔|慕斯|班戟|铜锣烧|鲷鱼烧|汤圆|芋圆|糖水|甜汤|可丽饼|椰枣甜品|拿铁|芒果糯米饭")


def _int(value, default=None):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def clean_request(payload):
    payload = payload if isinstance(payload, dict) else {}
    area = str(payload.get("area") or "").strip()[:80]
    meal = payload.get("meal") if payload.get("meal") in MEALS else "any"
    party = payload.get("party") if payload.get("party") in PARTIES else "any"
    mood = payload.get("mood") if payload.get("mood") in MOODS else "all"
    budget = _int(payload.get("budget"), 9)
    if budget not in BUDGET_LABELS:
        budget = 9
    people = _int(payload.get("people"), 1) or 1
    people = max(1, min(20, people))
    diets = [d for d in (payload.get("diets") or []) if d in DIETS]
    excludes = []
    for v in payload.get("exclude") or []:
        iv = _int(v)
        if iv is not None and 0 <= iv < 100000 and iv not in excludes:
            excludes.append(iv)
    return {"area": area, "meal": meal, "party": party, "mood": mood, "budget": budget,
            "people": people, "diets": sorted(set(diets)), "excludes": excludes[:40]}


def _load_groups(conn):
    return [dict(r) for r in conn.execute("SELECT key,label,emoji,intro,sort FROM groups ORDER BY sort, key")]


def _load_areas(conn):
    area_groups = defaultdict(list)
    for row in conn.execute("SELECT area_slug, group_key FROM area_groups"):
        area_groups[row["area_slug"]].append(row["group_key"])
    areas = []
    for row in conn.execute("SELECT * FROM areas ORDER BY sort, name"):
        item = dict(row)
        item["groups"] = area_groups.get(item["slug"], [])
        item["good_for"] = parse_list(item.get("good_for"))
        item["sources"] = parse_list(item.get("sources"))
        areas.append(item)
    return areas, area_groups


def _load_venues(conn, areas_by_slug):
    venues = []
    for row in conn.execute("SELECT * FROM venues WHERE is_active = 1 ORDER BY name"):
        item = dict(row)
        for key in ("meals", "good_for", "must_try"):
            item[key] = parse_list(item.get(key))
        ar = areas_by_slug.get(item["area_slug"])
        item["area_name"] = ar["name"] if ar else item["area_slug"]
        if ar and not item.get("district"):
            item["district"] = ar.get("district")
        venues.append(item)
    return venues


def _load_daily(conn):
    labels = {r["key"]: dict(r) for r in conn.execute("SELECT key,label,emoji FROM groups")}
    dishes = []
    for row in conn.execute("SELECT * FROM dishes WHERE daily_score > 0 ORDER BY id"):
        d = dict(row)
        d["meals"] = parse_list(d.get("meals"))
        d["flags"] = parse_list(d.get("flags"))
        g = labels.get(d["group_key"], {})
        d["group_label"] = g.get("label", d["group_key"])
        d["group_emoji"] = g.get("emoji", "🍽️")
        dishes.append(d)
    return dishes


def _mood_ok(dish, mood):
    if mood in ("all", "any"):
        return True
    flags = dish.get("flags", [])
    group = dish.get("group_key")
    if mood in ("local", "cantonese"):
        return group in CANTONESE_GROUPS
    if mood == "spicy":
        return "spicy" in flags or group in SPICY_GROUPS
    if mood == "warm":
        return "warm" in flags
    if mood == "world":
        return group in WORLD_GROUPS
    if mood == "light":
        return group == "light" or "light" in flags
    return True


def _diet_ok(dish, diets):
    flags = dish.get("flags", [])
    if "noSpicy" in diets and "spicy" in flags:
        return False
    if "noSeafood" in diets and "seafood" in flags:
        return False
    if "veg" in diets and "veg" not in flags:
        return False
    return True


def _weighted_pick(items, weight_fn):
    if not items:
        return None
    weights = [max(0.01, float(weight_fn(item))) for item in items]
    total = sum(weights)
    target = secrets.randbelow(max(1, int(total * 1000))) / 1000.0
    running = 0.0
    for item, weight in zip(items, weights):
        running += weight
        if target < running:
            return item
    return items[-1]


def _venue_price_mid(v):
    """Typical per-person cost: midpoint of the researched price band when available."""
    lo = v.get("price_min")
    hi = v.get("price_max")
    if lo is None and hi is None:
        return None
    if lo is None:
        return float(hi)
    if hi is None:
        return float(lo)
    return (float(lo) + float(hi)) / 2.0


def _group_has_venue(group, area_slug, cap, venues):
    """Whether this group has a listed venue in the area and within the per-person cap."""
    for v in venues:
        if v.get("group_key") != group:
            continue
        if area_slug and v.get("area_slug") != area_slug:
            continue
        if cap is not None:
            mid = _venue_price_mid(v)
            if mid is None or mid > cap:
                continue
        return True
    return False


def _scene_allowed(req):
    party = req.get("party", "any")
    people = int(req.get("people") or 1)
    if party == "solo" and people > 1:
        party = "any"
    if party == "couple":
        return {"date", "couple"}
    if party == "date":
        return {"date"}
    if party in ("friends", "family", "business"):
        return {party}
    return set()


def _group_has_fit(group, area_slug, allowed, venues, cap=None):
    for v in venues:
        if v.get("group_key") != group:
            continue
        if area_slug and v.get("area_slug") != area_slug:
            continue
        if cap is not None:
            mid = _venue_price_mid(v)
            if mid is None or mid > cap:
                continue
        if set(v.get("good_for", [])) & allowed:
            return True
    return False


def _people_party_text(req):
    party = req.get("party", "any")
    people = int(req.get("people") or 1)
    if party == "solo":
        return "一个人"
    if party == "couple" and people == 2:
        return "两个人"
    if party == "any":
        return "一个人" if people == 1 else "%d 人" % people
    return "%d 人，%s" % (people, PARTY_LABELS.get(party, party))


def _venue_for(dish, req, area, area_groups, venues, cap=None):
    """Pick a real listed venue for a dish group if one fits. If none, return None.

    cap is a maximum typical per-person cost (yuan) or None. When it is set, a venue
    without a known price is not counted as fitting, so a ¥30 answer never points at
    an unknown ¥200 seat. Other preferences are soft and only narrow when matches exist.
    """
    candidates = [v for v in venues if v.get("group_key") == dish.get("group_key")]
    if not candidates:
        return None
    wanted_area = area["slug"] if area else None
    if wanted_area:
        in_area = [v for v in candidates if v.get("area_slug") == wanted_area]
        if in_area:
            candidates = in_area
        else:
            return None
    if cap is not None:
        fits = [v for v in candidates if _venue_price_mid(v) is not None and _venue_price_mid(v) <= cap]
        if not fits:
            return None
        candidates = fits
    # If the user did not pick an area, prefer a venue in an area tagged for this group.
    if not wanted_area:
        tagged = [v for v in candidates if v.get("group_key") in area_groups.get(v.get("area_slug"), [])]
        if tagged:
            candidates = tagged
    if req["meal"] != "any":
        with_meal = [v for v in candidates if req["meal"] in v.get("meals", [])]
        if with_meal:
            candidates = with_meal

    party = req.get("party", "any")
    people = int(req.get("people") or 1)
    if party == "solo" and people > 1:
        party = "any"
    allowed = set()
    if party == "couple":
        allowed = {"date", "couple"}
    elif party == "date":
        allowed = {"date"}
    elif party in ("friends", "family", "business"):
        allowed = {party}
    if allowed:
        with_party = [v for v in candidates if set(v.get("good_for", [])) & allowed]
        if with_party:
            candidates = with_party
    # 人数也是场景的一部分：多人优先能坐下来的店，一个人优先一人食友好的店。
    if people >= 5 and party in ("any", "friends", "family", "business"):
        group_friendly = [v for v in candidates if set(v.get("good_for", [])) & {"friends", "family", "business"}]
        if group_friendly:
            candidates = group_friendly
    elif people == 1 and party in ("any", "solo"):
        solo_friendly = [v for v in candidates if "solo" in v.get("good_for", [])]
        if solo_friendly:
            candidates = solo_friendly
    if not candidates:
        return None

    def score(v):
        s = 1.0
        if wanted_area and v.get("area_slug") == wanted_area:
            s += 2.0
        if v.get("confidence") == "high":
            s += 1.0
        elif v.get("confidence") == "medium":
            s += 0.3
        if cap is not None:
            mid = _venue_price_mid(v)
            if mid is not None:
                s += max(0.0, (cap - mid) / max(cap, 1)) * 0.6
        return s

    return _weighted_pick(candidates, score)


def _serialize_dish(d):
    return {k: d.get(k) for k in ("id", "name", "region", "icon", "group_key", "group_label", "group_emoji",
                                   "price_tier", "meals", "flags", "intro", "daily_score")}


def _serialize_venue(v):
    if not v:
        return None
    return {k: v.get(k) for k in ("slug", "name", "group_key", "cuisine_label", "area_slug", "area_name",
                                   "district", "address", "metro", "price_min", "price_max", "meals",
                                   "good_for", "must_try", "source_url", "confidence", "note")}


def _serialize_area(area, area_groups, venues):
    if not area:
        return None
    out = {k: area.get(k) for k in ("slug", "name", "district", "metro", "lat", "lng", "price_level", "intro", "good_for", "sources")}
    out["groups"] = area_groups.get(area["slug"], area.get("groups", []))
    out["venue_count"] = sum(1 for v in venues if v.get("area_slug") == area["slug"])
    return out


def pick(conn, raw_payload):
    """Return one recommendation plus two alternatives, all grounded in a listed area/venue."""
    req = clean_request(raw_payload)
    groups = _load_groups(conn)
    areas, area_groups = _load_areas(conn)
    areas_by_slug = {a["slug"]: a for a in areas}
    venues = _load_venues(conn, areas_by_slug)
    daily = _load_daily(conn)
    group_label = {g["key"]: g["label"] for g in groups}
    requested_area = areas_by_slug.get(req["area"]) if req["area"] else None

    # Try with all preferences first; relax in a fixed, explainable order if nothing fits.
    stage_specs = [
        ("exact", True, True, True, True),
        ("budget", True, False, True, True),
        ("meal", True, True, False, True),
        ("meal_budget", True, False, False, True),
        ("mood", True, True, True, False),
        ("mood_budget", True, False, True, False),
        ("mood_meal", True, True, False, False),
        ("mood_meal_budget", True, False, False, False),
        ("area", False, True, True, True),
        ("area_budget", False, False, True, True),
        ("area_meal", False, True, False, True),
        ("area_meal_budget", False, False, False, True),
        ("area_mood", False, True, True, False),
        ("area_mood_budget", False, False, True, False),
        ("area_mood_meal", False, True, False, False),
        ("area_mood_meal_budget", False, False, False, False),
    ]

    chosen_stage = None
    chosen_candidates = []
    scene_allowed = _scene_allowed(req)
    scene_required = bool(scene_allowed) and any(set(v.get("good_for", [])) & scene_allowed for v in venues)
    group_people_allowed = {"friends", "family", "business"} if req["people"] >= 5 and req["party"] in ("any", "friends", "family", "business") else set()
    group_people_required = bool(group_people_allowed) and any(set(v.get("good_for", [])) & group_people_allowed for v in venues)
    for name, use_area, use_budget, use_meal, use_mood in stage_specs:
        stage_cap = BUDGET_CAPS.get(req["budget"]) if use_budget else None
        stage_area_slug = requested_area["slug"] if (use_area and requested_area) else None
        cands = []
        for d in daily:
            if not _diet_ok(d, req["diets"]):
                continue
            if use_area and requested_area and d["group_key"] not in area_groups.get(requested_area["slug"], []):
                continue
            if use_budget and req["budget"] != 9 and int(d.get("price_tier") or 2) > req["budget"]:
                continue
            if use_meal and req["meal"] != "any" and req["meal"] not in (d.get("meals") or []):
                continue
            if use_mood and not _mood_ok(d, req["mood"]):
                continue
            # With an area or a per-person budget, only keep dishes that have a real
            # listed venue in that area / under that price cap.
            if (use_area and requested_area) or stage_cap is not None:
                if not _group_has_venue(d["group_key"], stage_area_slug, stage_cap, venues):
                    continue
            # When the city has a matching scene/group-friendly venue, do not send a
            # date request to a friends-only shop or a party of 6 to a solo counter.
            if scene_required and not _group_has_fit(d["group_key"], stage_area_slug, scene_allowed, venues, stage_cap):
                continue
            if group_people_required and not _group_has_fit(d["group_key"], stage_area_slug, group_people_allowed, venues, stage_cap):
                continue
            cands.append(d)
        if cands:
            chosen_stage = (name, use_area, use_budget, use_meal, use_mood)
            chosen_candidates = cands
            break

    if not chosen_stage:
        return {"ok": False, "error": "no_match", "message": "这个组合暂时没有合适的广州日常菜，换个条件再试试。"}

    stage_name, use_area, use_budget, use_meal, use_mood = chosen_stage
    relaxed = []
    if requested_area and not use_area:
        relaxed.append("片区")
    if req["budget"] != 9 and not use_budget:
        relaxed.append("预算")
    if req["meal"] != "any" and not use_meal:
        relaxed.append("时段")
    if req["mood"] != "all" and not use_mood:
        relaxed.append("口味方向")

    stage_cap = BUDGET_CAPS.get(req["budget"]) if use_budget else None
    out_area = requested_area if use_area else None

    # Prefer dishes that can name a real venue under the retained conditions.
    if out_area or stage_cap is not None:
        venue_supported = [d for d in chosen_candidates if _venue_for(d, req, out_area, area_groups, venues, stage_cap)]
        if venue_supported:
            chosen_candidates = venue_supported

    if req["meal"] in ("lunch", "dinner", "late"):
        non_dessert = [d for d in chosen_candidates if not DESSERT_RE.search(d["name"])]
        if non_dessert:
            chosen_candidates = non_dessert

    # Build a weighted pool, then pick up to 3 distinct dishes.
    def is_fresh(d):
        return d["id"] not in req["excludes"]

    fresh = [d for d in chosen_candidates if is_fresh(d)]
    pool = fresh or chosen_candidates
    chosen = []
    seen_ids = set()
    working = list(pool)

    def weight_for(d):
        w = max(1, int(d.get("daily_score") or 1))
        if requested_area and d["group_key"] in area_groups.get(requested_area["slug"], []):
            w *= 1.35
        v = _venue_for(d, req, out_area, area_groups, venues, stage_cap)
        if v:
            w *= 1.5
        if req["mood"] in ("local", "cantonese") and d["group_key"] in CANTONESE_GROUPS:
            w *= 1.2
        if req["budget"] != 9 and not use_budget:
            # 预算已经放宽时，仍优先把更便宜的选择排到前面。
            w *= max(0.35, 1.0 - (int(d.get("price_tier") or 2) - 1) * 0.18)
        if req["meal"] in ("lunch", "dinner", "late") and DESSERT_RE.search(d["name"]):
            # 正餐先推正菜，甜点/饮品只在没有更合适的选择时出现。
            w *= 0.35
        return w

    while len(chosen) < 3 and working:
        d = _weighted_pick(working, weight_for)
        chosen.append(d)
        seen_ids.add(d["id"])
        working = [x for x in working if x["id"] not in seen_ids]
    # If excluding previous choices left few candidates, use other matching dishes only for alternatives.
    if len(chosen) < 3:
        for d in chosen_candidates:
            if d["id"] not in seen_ids:
                chosen.append(d)
                seen_ids.add(d["id"])
                if len(chosen) >= 3:
                    break

    main = chosen[0]
    items = []
    for index, d in enumerate(chosen):
        v = _venue_for(d, req, out_area, area_groups, venues, stage_cap)
        # If area was relaxed and we have no venue, the venue chooser may recommend another area via venue.
        area_out = areas_by_slug.get(v["area_slug"]) if v else (requested_area if use_area else None)
        if not area_out and not requested_area:
            candidates = [a for a in areas if d["group_key"] in area_groups.get(a["slug"], [])]
            area_out = candidates[0] if candidates else None
        items.append({"dish": _serialize_dish(d), "venue": _serialize_venue(v),
                      "area": _serialize_area(area_out, area_groups, venues)})

    main_item = items[0]
    main_venue = main_item.get("venue")
    if scene_allowed and main_venue and not (set(main_venue.get("good_for", [])) & scene_allowed) and "场景" not in relaxed:
        relaxed.append("场景")
    if group_people_required and main_venue and not (set(main_venue.get("good_for", [])) & group_people_allowed) and "人数" not in relaxed:
        relaxed.append("人数")
    area_name = main_item["area"]["name"] if main_item["area"] else None
    pieces = []
    if req["area"] and requested_area and use_area:
        pieces.append("在%s附近" % requested_area["name"])
    if req["meal"] != "any":
        pieces.append(MEAL_LABELS.get(req["meal"], "这一顿") if use_meal else "时段先不设限")
    pieces.append(_people_party_text(req))
    if req["mood"] != "all":
        pieces.append(("想吃%s" % MOOD_LABELS.get(req["mood"], req["mood"])) if use_mood else "口味方向先不设限")
    if req["budget"] != 9:
        pieces.append(("人均控制在 %s" % BUDGET_LABELS.get(req["budget"], str(req["budget"]))) if use_budget else "预算先不设限")
    if req["diets"]:
        pieces.append("避开%s" % "、".join(DIET_LABELS.get(x, x) for x in req["diets"]))
    lead = "，".join(pieces) if pieces else "今天不知道吃什么"
    venue = main_item["venue"]
    if venue:
        where = (area_name + "的") if area_name else ""
        tail = "先从「%s」开始；同菜系门店可先去%s%s，具体菜品与营业以门店为准。" % (main["name"], where, venue["name"])
    elif area_name:
        tail = "先从「%s」开始，到%s一带找一家%s（具体门店以地图为准）。" % (main["name"], area_name, group_label.get(main["group_key"], "同类"))
    else:
        tail = "先从「%s」开始，这是一道在广州日常吃得到的%s。" % (main["name"], group_label.get(main["group_key"], "风味"))
    why = lead + "。" + tail

    result = {
        "ok": True,
        "request": {"area": req["area"], "meal": req["meal"], "party": req["party"], "people": req["people"],
                    "mood": req["mood"], "budget": req["budget"], "diets": req["diets"]},
        "dish": main_item["dish"],
        "venue": main_item["venue"],
        "area": main_item["area"],
        "why": why,
        "relaxed": relaxed,
        "alternatives": items[1:],
        "request_id": secrets.token_hex(4),
    }
    return result
