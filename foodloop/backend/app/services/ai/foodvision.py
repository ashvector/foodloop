import json
from app.services.ai.gemini_client import get_gemini_model

FOODVISION_SAFETY_DISCLAIMER = (
    "Image analysis cannot determine whether food is safe to consume, free from bacteria/toxins, "
    "or temperature compliant. It flags visual cues only—a human donor must inspect and confirm every field."
)


def analyze_food_image(image_bytes: bytes, mime_type: str, filename_hint: str = "") -> dict:
    """
    Analyze an uploaded food photo to suggest listing fields, packaging checks, and nutrition hints.
    Uses Gemini multimodal when configured; otherwise returns a safe offline fallback.
    """
    model = get_gemini_model()
    if model is not None:
        prompt = (
            "You assist donors in drafting surplus food listings for FoodLoop. "
            "Never claim or certify food is safe to eat. Return strict JSON with keys: "
            "suggested_title (string), likely_category_slug (one of: cooked-meals, bakery, "
            "packaged-dry, produce, beverages-dairy), packaging_notes (string), "
            "visible_items (array of strings), matches_food_context (boolean), "
            "visual_red_flags (array of strings listing only visible issues like leaks, open lids, spills, or discoloration), "
            "nutrition_hint (string describing rough meal type/balance)."
        )
        try:
            response = model.generate_content(
                [prompt, {"mime_type": mime_type, "data": image_bytes}]
            )
            text = (response.text or "").strip()
            if text.startswith("```"):
                text = text.strip("`").replace("json", "", 1).strip()
            parsed = json.loads(text)
            return {
                "mode": "gemini",
                "suggested_title": parsed.get("suggested_title") or "Surplus Food Listing",
                "likely_category_slug": parsed.get("likely_category_slug") or "cooked-meals",
                "packaging_notes": parsed.get("packaging_notes") or "",
                "visible_items": parsed.get("visible_items") or [],
                "matches_food_context": bool(parsed.get("matches_food_context", True)),
                "visual_red_flags": parsed.get("visual_red_flags") or [],
                "nutrition_hint": parsed.get("nutrition_hint") or "Verify ingredients and balance manually.",
                "requires_human_review": True,
                "safety_disclaimer": FOODVISION_SAFETY_DISCLAIMER,
            }
        except Exception:
            pass

    # Graceful offline fallback (never blocks the donor workflow)
    hint = filename_hint.lower()
    if any(k in hint for k in ("bread", "cake", "bun", "bakery", "loaf")):
        cat = "bakery"
        title = "Bakery Surplus Items (Review & Edit)"
        nutrition = "Carbohydrate-rich baked goods; best paired with fresh distribution."
    elif any(k in hint for k in ("fruit", "veg", "produce", "apple", "tomato")):
        cat = "produce"
        title = "Fresh Produce Surplus (Review & Edit)"
        nutrition = "Rich in vitamins & fiber; ideal for community kitchen preparation."
    elif any(k in hint for k in ("milk", "dairy", "juice", "drink")):
        cat = "beverages-dairy"
        title = "Dairy / Beverage Surplus (Review & Edit)"
        nutrition = "Hydration & calcium/protein source; prioritize chilled handling."
    elif any(k in hint for k in ("pack", "dry", "grain", "biscuit")):
        cat = "packaged-dry"
        title = "Packaged Dry Goods (Review & Edit)"
        nutrition = "Shelf-stable ration staple suitable for household kits."
    else:
        cat = "cooked-meals"
        title = "Prepared Meal Surplus (Review & Edit)"
        nutrition = "Balanced cooked meal estimate — verify allergens and portion size."

    return {
        "mode": "offline_fallback",
        "suggested_title": title,
        "likely_category_slug": cat,
        "packaging_notes": "Gemini API key not configured — verify container seal and label manually.",
        "visible_items": [],
        "matches_food_context": True,
        "visual_red_flags": [],
        "nutrition_hint": nutrition,
        "requires_human_review": True,
        "safety_disclaimer": FOODVISION_SAFETY_DISCLAIMER,
    }
