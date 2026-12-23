from datetime import datetime, timezone
from math import asin, cos, radians, sin, sqrt

from app.models.donation import Donation, StorageCondition


STORAGE_RISK_MULTIPLIER = {
    StorageCondition.FROZEN: 0.55,
    StorageCondition.CHILLED: 0.72,
    StorageCondition.HOT_INSULATED: 0.85,
    StorageCondition.AMBIENT: 1.18,
}

CATEGORY_NUTRITION_MAP = {
    "cooked-meals": {
        "calories_per_meal": "420–620 kcal",
        "macro_tags": ["Complex carbs", "Balanced meal"],
        "best_for": "Shelters, community kitchens & families",
    },
    "bakery": {
        "calories_per_meal": "280–420 kcal",
        "macro_tags": ["Quick energy", "Carbohydrates"],
        "best_for": "Morning distribution & snack packs",
    },
    "packaged-dry": {
        "calories_per_meal": "350–500 kcal",
        "macro_tags": ["Shelf-stable", "Ration staple"],
        "best_for": "Household ration kits & long storage",
    },
    "produce": {
        "calories_per_meal": "120–240 kcal",
        "macro_tags": ["Vitamins", "Dietary fiber"],
        "best_for": "Fresh kitchen prep & nutrition boost",
    },
    "beverages-dairy": {
        "calories_per_meal": "160–280 kcal",
        "macro_tags": ["Hydration", "Calcium / Protein"],
        "best_for": "Children, elderly & rapid chilled pickup",
    },
}


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_freshness_metrics(donation: Donation, now: datetime | None = None) -> dict:
    """
    Deterministic live freshness & risk window calculation.
    Combines elapsed time since preparation, pickup deadline, and storage condition.
    Does NOT replace physical inspection or FSSAI human declaration.
    """
    now_utc = _to_utc(now) or datetime.now(timezone.utc)
    prep = _to_utc(donation.prepared_at)
    deadline = _to_utc(donation.pickup_deadline)

    if not prep or not deadline or deadline <= prep:
        return {
            "score": 50,
            "level": "monitor",
            "minutes_left": None,
            "storage_condition": donation.storage_condition.value if donation.storage_condition else "ambient",
            "recommended_action": "Verify preparation time and pickup deadline manually.",
            "disclaimer": "Risk estimate only — human FSSAI inspection is mandatory before serving.",
        }

    total_seconds = (deadline - prep).total_seconds()
    remaining_seconds = (deadline - now_utc).total_seconds()
    minutes_left = int(round(remaining_seconds / 60))

    if remaining_seconds <= 0:
        return {
            "score": 0,
            "level": "expired",
            "minutes_left": 0,
            "storage_condition": donation.storage_condition.value,
            "recommended_action": "Past pickup deadline — do not distribute.",
            "disclaimer": "Risk estimate only — human FSSAI inspection is mandatory before serving.",
        }

    elapsed_ratio = max(0.0, min(1.0, (now_utc - prep).total_seconds() / total_seconds))
    multiplier = STORAGE_RISK_MULTIPLIER.get(donation.storage_condition, 1.0)
    raw_score = 100.0 * (1.0 - min(1.0, elapsed_ratio * multiplier))
    score = int(round(max(5.0, min(100.0, raw_score))))

    if minutes_left <= 45 or score < 35:
        level = "urgent"
        action = "Dispatch nearest available volunteer immediately."
    elif minutes_left <= 120 or score < 65:
        level = "monitor"
        action = "Confirm volunteer pickup soon to preserve safe window."
    else:
        level = "fresh"
        action = "Within safe pickup window — proceed with standard dispatch."

    return {
        "score": score,
        "level": level,
        "minutes_left": minutes_left,
        "storage_condition": donation.storage_condition.value,
        "recommended_action": action,
        "disclaimer": "Risk estimate only — human FSSAI inspection is mandatory before serving.",
    }


def estimate_nutrition_profile(category_slug: str, is_vegetarian: bool, quantity_meals: int) -> dict:
    base = CATEGORY_NUTRITION_MAP.get(category_slug, CATEGORY_NUTRITION_MAP["cooked-meals"])
    tags = list(base["macro_tags"])
    tags.append("Vegetarian" if is_vegetarian else "Contains non-veg")
    return {
        "calories_per_meal": base["calories_per_meal"],
        "estimated_total_meals": quantity_meals,
        "macro_tags": tags,
        "best_for": base["best_for"],
        "note": "Approximate category estimate; verify exact ingredients and allergens with donor.",
    }


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = radians(lat2 - lat1)
    dlng = radians(lng2 - lng1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return round(2 * r * asin(sqrt(a)), 2)


def compute_eta_risk(distance_km: float | None, minutes_left: int | None) -> dict:
    if distance_km is None:
        return {
            "distance_km": None,
            "estimated_eta_minutes": None,
            "delay_risk": "unknown",
            "margin_minutes": None,
        }
    # Urban Bhubaneswar baseline (~22 km/h average with traffic/loading buffer)
    road_km = distance_km * 1.28
    eta_minutes = max(6, int(round((road_km / 22.0) * 60 + 5)))
    if minutes_left is None:
        return {
            "distance_km": distance_km,
            "estimated_eta_minutes": eta_minutes,
            "delay_risk": "unknown",
            "margin_minutes": None,
        }
    margin = minutes_left - eta_minutes
    if margin <= 10:
        risk = "high"
    elif margin <= 35:
        risk = "medium"
    else:
        risk = "low"
    return {
        "distance_km": distance_km,
        "estimated_eta_minutes": eta_minutes,
        "delay_risk": risk,
        "margin_minutes": margin,
    }
