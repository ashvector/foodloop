import json
import re
from datetime import datetime, timedelta, timezone
from app.services.ai.gemini_client import get_gemini_model

VOICELOOP_REVIEW_NOTICE = (
    "Voice-to-listing suggestions are automatically extracted drafts. "
    "The donor must verify quantity, allergens, storage conditions, and safety deadline before publishing."
)


def parse_voice_transcript(transcript: str) -> dict:
    """
    Convert a natural-language speech transcript into structured donation form fields.
    Uses Gemini when configured; falls back to deterministic regex/keyword extraction.
    """
    cleaned = (transcript or "").strip()
    model = get_gemini_model()

    if model is not None and cleaned:
        prompt = (
            "Extract structured surplus food donation fields from this transcript. "
            "Return strict JSON with keys: title (string), quantity_meals (integer or null), "
            "category_slug (one of: cooked-meals, bakery, packaged-dry, produce, beverages-dairy), "
            "is_vegetarian (boolean), storage_condition (ambient, chilled, hot_insulated, frozen), "
            "pickup_deadline_hint (string or null).\n"
            f"Transcript: {cleaned}"
        )
        try:
            response = model.generate_content(prompt)
            text = (response.text or "").strip()
            if text.startswith("```"):
                text = text.strip("`").replace("json", "", 1).strip()
            parsed = json.loads(text)
            return {
                "mode": "gemini",
                "transcript": cleaned,
                "extracted": {
                    "title": parsed.get("title") or cleaned[:80],
                    "quantity_meals": parsed.get("quantity_meals"),
                    "category_slug": parsed.get("category_slug") or "cooked-meals",
                    "is_vegetarian": bool(parsed.get("is_vegetarian", True)),
                    "storage_condition": parsed.get("storage_condition") or "ambient",
                    "pickup_deadline_hint": parsed.get("pickup_deadline_hint"),
                    "suggested_deadline_iso": _deadline_from_hint(
                        parsed.get("pickup_deadline_hint")
                    ),
                },
                "requires_human_review": True,
                "review_notice": VOICELOOP_REVIEW_NOTICE,
            }
        except Exception:
            pass

    return _rule_based_parse(cleaned)


def _deadline_from_hint(hint: str | None) -> str | None:
    if not hint:
        return None
    m = re.search(r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)", hint.lower())
    if not m:
        return None
    hour = int(m.group(1))
    minute = int(m.group(2) or 0)
    meridiem = m.group(3)
    if meridiem == "pm" and hour != 12:
        hour += 12
    elif meridiem == "am" and hour == 12:
        hour = 0

    # Interpret in IST (UTC+05:30) for Bhubaneswar pilot
    ist = timezone(timedelta(hours=5, minutes=30))
    now_ist = datetime.now(ist)
    candidate = now_ist.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if candidate <= now_ist:
        candidate += timedelta(days=1)
    return candidate.astimezone(timezone.utc).isoformat()


def _rule_based_parse(text: str) -> dict:
    lower = text.lower()

    qty_match = re.search(r"\b(\d{1,4})\b", text)
    quantity_meals = int(qty_match.group(1)) if qty_match else None

    is_veg = not any(w in lower for w in ("non-veg", "non veg", "chicken", "fish", "mutton", "egg"))

    if any(w in lower for w in ("bread", "bun", "cake", "pastry", "bakery", "loaf")):
        cat = "bakery"
        storage = "ambient"
    elif any(w in lower for w in ("milk", "curd", "dairy", "juice", "paneer")):
        cat = "beverages-dairy"
        storage = "chilled"
    elif any(w in lower for w in ("fruit", "vegetable", "produce", "apple", "banana")):
        cat = "produce"
        storage = "ambient"
    elif any(w in lower for w in ("biscuit", "dry", "grain", "flour", "ration")):
        cat = "packaged-dry"
        storage = "ambient"
    else:
        cat = "cooked-meals"
        storage = "hot_insulated"

    time_match = re.search(
        r"(?:before|by|until|till)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))", lower
    )
    deadline_hint = time_match.group(1) if time_match else None

    title_prefix = f"{quantity_meals} " if quantity_meals else ""
    veg_label = "Vegetarian " if is_veg else ""
    title_map = {
        "cooked-meals": "Meal Packets",
        "bakery": "Bakery Items",
        "beverages-dairy": "Dairy / Beverage Items",
        "produce": "Fresh Produce Units",
        "packaged-dry": "Packaged Dry Goods",
    }
    suggested_title = f"{title_prefix}{veg_label}{title_map[cat]}".strip()

    return {
        "mode": "offline_fallback",
        "transcript": text,
        "extracted": {
            "title": suggested_title,
            "quantity_meals": quantity_meals,
            "category_slug": cat,
            "is_vegetarian": is_veg,
            "storage_condition": storage,
            "pickup_deadline_hint": deadline_hint,
            "suggested_deadline_iso": _deadline_from_hint(deadline_hint),
        },
        "requires_human_review": True,
        "review_notice": VOICELOOP_REVIEW_NOTICE,
    }
