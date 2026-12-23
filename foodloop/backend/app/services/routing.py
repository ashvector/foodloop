import json
import os
import urllib.request
from typing import Any

from app.services.ai.gemini_client import get_gemini_model
from app.services.freshness import haversine_km


def _fetch_json(url: str, method: str = "GET", body: dict | None = None, headers: dict | None = None, timeout: float = 5.0) -> dict | None:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req_headers = {"User-Agent": "FoodLoop-API/1.0"}
    if headers:
        req_headers.update(headers)
    if data is not None:
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def _google_routes(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float, api_key: str) -> list[dict[str, Any]]:
    url = "https://routes.googleapis.com/directions/v2:computeRoutes"
    payload = {
        "origin": {"location": {"latLng": {"latitude": origin_lat, "longitude": origin_lng}}},
        "destination": {"location": {"latLng": {"latitude": dest_lat, "longitude": dest_lng}}},
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
        "computeAlternativeRoutes": True,
    }
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.staticDuration,routes.description",
    }
    res = _fetch_json(url, method="POST", body=payload, headers=headers)
    raw_routes = (res or {}).get("routes") or []
    routes: list[dict[str, Any]] = []
    for idx, r in enumerate(raw_routes[:3]):
        dist_km = round(float(r.get("distanceMeters", 0)) / 1000.0, 2)
        dur_s = float(str(r.get("duration", "0s")).rstrip("s") or 0)
        static_s = float(str(r.get("staticDuration", f"{dur_s}s")).rstrip("s") or dur_s)
        routes.append(
            {
                "id": f"google-{idx}",
                "label": r.get("description") or f"Route {idx + 1}",
                "distance_km": dist_km,
                "duration_minutes": max(1, int(round(dur_s / 60.0))),
                "traffic_delay_minutes": max(0, int(round((dur_s - static_s) / 60.0))),
                "has_live_traffic": True,
                "geometry": [[origin_lat, origin_lng], [dest_lat, dest_lng]],
            }
        )
    return routes


def _tomtom_routes(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float, api_key: str) -> list[dict[str, Any]]:
    url = (
        f"https://api.tomtom.com/routing/1/calculateRoute/"
        f"{origin_lat},{origin_lng}:{dest_lat},{dest_lng}/json"
        f"?key={api_key}&traffic=true&maxAlternatives=2&routeType=fastest"
    )
    res = _fetch_json(url)
    raw_routes = (res or {}).get("routes") or []
    routes: list[dict[str, Any]] = []
    for idx, r in enumerate(raw_routes[:3]):
        summary = r.get("summary") or {}
        dist_km = round(float(summary.get("lengthInMeters", 0)) / 1000.0, 2)
        dur_s = float(summary.get("travelTimeInSeconds", 0))
        delay_s = float(summary.get("trafficDelayInSeconds", 0))
        pts = ((r.get("legs") or [{}])[0]).get("points") or []
        geom = [[p["latitude"], p["longitude"]] for p in pts[:200]] if pts else [[origin_lat, origin_lng], [dest_lat, dest_lng]]
        routes.append(
            {
                "id": f"tomtom-{idx}",
                "label": f"TomTom Route {idx + 1}",
                "distance_km": dist_km,
                "duration_minutes": max(1, int(round(dur_s / 60.0))),
                "traffic_delay_minutes": max(0, int(round(delay_s / 60.0))),
                "has_live_traffic": True,
                "geometry": geom,
            }
        )
    return routes


def _osrm_routes(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float) -> list[dict[str, Any]]:
    url = (
        f"https://router.project-osrm.org/route/v1/driving/"
        f"{origin_lng},{origin_lat};{dest_lng},{dest_lat}"
        f"?alternatives=true&overview=full&geometries=geojson"
    )
    res = _fetch_json(url)
    raw_routes = (res or {}).get("routes") or []
    routes: list[dict[str, Any]] = []
    for idx, r in enumerate(raw_routes[:3]):
        dist_km = round(float(r.get("distance", 0)) / 1000.0, 2)
        dur_s = float(r.get("duration", 0))
        coords = (r.get("geometry") or {}).get("coordinates") or []
        geom = [[lat, lng] for lng, lat in coords[:250]] if coords else [[origin_lat, origin_lng], [dest_lat, dest_lng]]
        routes.append(
            {
                "id": f"osrm-{idx}",
                "label": f"Road Route {idx + 1}",
                "distance_km": dist_km,
                "duration_minutes": max(1, int(round(dur_s / 60.0))),
                "traffic_delay_minutes": 0,
                "has_live_traffic": False,
                "geometry": geom,
            }
        )
    return routes


def _haversine_fallback(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float) -> list[dict[str, Any]]:
    straight_km = haversine_km(origin_lat, origin_lng, dest_lat, dest_lng)
    road_km = round(straight_km * 1.28, 2)
    eta_mins = max(5, int(round((road_km / 22.0) * 60 + 4)))
    return [
        {
            "id": "fallback-0",
            "label": "Estimated Direct Route",
            "distance_km": road_km,
            "duration_minutes": eta_mins,
            "traffic_delay_minutes": 0,
            "has_live_traffic": False,
            "geometry": [[origin_lat, origin_lng], [dest_lat, dest_lng]],
        }
    ]


def compute_smart_routes(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    minutes_left: int | None = None,
    freshness_level: str | None = None,
    donation_title: str = "Active Food Rescue",
) -> dict[str, Any]:
    """
    Fetch best alternative routes using:
      1) TomTom Live Traffic API (if TOMTOM_API_KEY set)
      2) Google Maps Routes API (if GOOGLE_MAPS_API_KEY set)
      3) Free OSRM alternative road routes fallback
      4) Offline Haversine estimate fallback
    Then apply Gemini AI (or deterministic rule fallback) to recommend the fastest safe route.
    """
    tomtom_key = (os.getenv("TOMTOM_API_KEY") or "").strip()
    google_key = (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()

    provider = "offline_estimate"
    has_live_traffic = False
    routes: list[dict[str, Any]] = []

    if tomtom_key:
        routes = _tomtom_routes(origin_lat, origin_lng, dest_lat, dest_lng, tomtom_key)
        if routes:
            provider = "tomtom_live_traffic"
            has_live_traffic = True

    if not routes and google_key:
        routes = _google_routes(origin_lat, origin_lng, dest_lat, dest_lng, google_key)
        if routes:
            provider = "google_live_traffic"
            has_live_traffic = True

    if not routes:
        routes = _osrm_routes(origin_lat, origin_lng, dest_lat, dest_lng)
        if routes:
            provider = "osrm_alternatives"

    if not routes:
        routes = _haversine_fallback(origin_lat, origin_lng, dest_lat, dest_lng)

    routes.sort(key=lambda r: (r["duration_minutes"], r["distance_km"]))
    best = routes[0]
    safe_margin = (minutes_left - best["duration_minutes"]) if minutes_left is not None else None

    if safe_margin is None:
        delay_risk = "unknown"
        suggest_alternate_ngo = False
    elif safe_margin <= 10:
        delay_risk = "high"
        suggest_alternate_ngo = True
    elif safe_margin <= 30:
        delay_risk = "medium"
        suggest_alternate_ngo = False
    else:
        delay_risk = "low"
        suggest_alternate_ngo = False

    rec_mode = "deterministic"
    traffic_note = (
        f" (+{best['traffic_delay_minutes']} min live traffic delay)"
        if has_live_traffic and best["traffic_delay_minutes"] > 0
        else (" (clear live traffic)" if has_live_traffic else " (baseline road estimate — add TOMTOM_API_KEY or GOOGLE_MAPS_API_KEY on Render for live jam detection)")
    )
    summary = (
        f"Take {best['label']} ({best['duration_minutes']} min, {best['distance_km']} km){traffic_note}."
    )
    if safe_margin is not None:
        if suggest_alternate_ngo:
            summary += f" WARNING: only {safe_margin} min freshness margin left—consider dispatching a closer volunteer or switching to a nearer verified NGO."
        else:
            summary += f" Safe freshness margin: ~{safe_margin} min before deadline."

    model = get_gemini_model()
    if model is not None:
        prompt = (
            "You are FoodLoop's dispatch advisor. Given candidate routes and remaining food freshness time, "
            "write ONE concise plain-English sentence (max 38 words) recommending the fastest route and warning "
            "if traffic threatens the pickup deadline. Do not claim food is certified safe.\n"
            f"Donation: {donation_title}\n"
            f"Provider: {provider}\n"
            f"Minutes left before deadline: {minutes_left}\n"
            f"Freshness level: {freshness_level}\n"
            f"Routes (sorted fastest first): {json.dumps([{k: v for k, v in r.items() if k != 'geometry'} for r in routes])}"
        )
        try:
            resp = model.generate_content(prompt)
            text = (resp.text or "").strip()
            if text:
                summary = text
                rec_mode = "gemini"
        except Exception:
            pass

    return {
        "provider": provider,
        "has_live_traffic": has_live_traffic,
        "routes": routes,
        "recommended_route_id": best["id"],
        "recommendation": {
            "mode": rec_mode,
            "summary": summary,
            "delay_risk": delay_risk,
            "safe_margin_minutes": safe_margin,
            "suggest_alternate_ngo": suggest_alternate_ngo,
        },
    }
