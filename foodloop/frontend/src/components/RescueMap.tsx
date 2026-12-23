import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  AlertTriangle,
  Clock,
  LocateFixed,
  Navigation,
  Radio,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import { apiRequest } from "../api/client";
import type { UserRole } from "../types";

interface FreshnessInfo {
  score: number;
  level: "fresh" | "monitor" | "urgent" | "expired";
  minutes_left: number | null;
  recommended_action: string;
}

interface EtaInfo {
  distance_km: number | null;
  estimated_eta_minutes: number | null;
  delay_risk: "low" | "medium" | "high" | "unknown";
  margin_minutes: number | null;
}

interface MapPin {
  id: number;
  name?: string;
  title?: string;
  locality: string;
  lat: number;
  lng: number;
  available_capacity?: number;
  quantity_meals?: number;
  status?: string;
  type: "ngo" | "donation";
  is_demo?: boolean;
  freshness?: FreshnessInfo;
  ngo_lat?: number | null;
  ngo_lng?: number | null;
  ngo_name?: string | null;
}

interface ActiveCourier {
  donation_id: number;
  donation_title: string;
  status: string;
  volunteer_name: string;
  vehicle_type: string;
  lat: number;
  lng: number;
  updated_at: string | null;
  freshness: FreshnessInfo;
  eta: EtaInfo;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
}

interface MapPayload {
  role: UserRole;
  center: { lat: number; lng: number };
  my_location?: { lat: number; lng: number; label: string } | null;
  ngos: MapPin[];
  donations: MapPin[];
  active_couriers: ActiveCourier[];
}

interface SmartRouteOption {
  id: string;
  label: string;
  distance_km: number;
  duration_minutes: number;
  traffic_delay_minutes: number;
  has_live_traffic: boolean;
  geometry: [number, number][];
}

interface SmartRoutePayload {
  provider:
    | "tomtom_live_traffic"
    | "google_live_traffic"
    | "osrm_alternatives"
    | "offline_estimate";
  has_live_traffic: boolean;
  routes: SmartRouteOption[];
  recommended_route_id: string;
  recommendation: {
    mode: "gemini" | "deterministic";
    summary: string;
    delay_risk: "low" | "medium" | "high" | "unknown";
    safe_margin_minutes: number | null;
    suggest_alternate_ngo: boolean;
  };
}

const ROLE_META: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    accent: string;
    tileUrl: string;
    routeColor: string;
  }
> = {
  donor: {
    title: "Donor Pickup & Dispatch Radar",
    subtitle: "Tracks your active surplus, approaching volunteer, and drop-off route.",
    accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
    tileUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    routeColor: "#059669",
  },
  ngo: {
    title: "Incoming Rescue & Freshness Map",
    subtitle: "Highlights incoming deliveries, live freshness decay %, and ETA margin.",
    accent: "text-teal-700 bg-teal-50 border-teal-200",
    tileUrl: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    routeColor: "#0d9488",
  },
  volunteer: {
    title: "Volunteer Live Route Console",
    subtitle: "AI-ranked fastest pickup → NGO route with live traffic & GPS broadcasting.",
    accent: "text-amber-800 bg-amber-50 border-amber-200",
    tileUrl: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    routeColor: "#d97706",
  },
  admin: {
    title: "Bhubaneswar Command Overview",
    subtitle: "City-wide live view across verified NGOs, active donations, and couriers.",
    accent: "text-forest-900 bg-forest-50 border-forest-200",
    tileUrl: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    routeColor: "#143d2f",
  },
};

const PROVIDER_META: Record<
  SmartRoutePayload["provider"],
  { label: string; badgeClass: string }
> = {
  tomtom_live_traffic: {
    label: "TomTom Live Traffic",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  google_live_traffic: {
    label: "Google Maps Live Traffic",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  osrm_alternatives: {
    label: "OSRM Road Fallback",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  offline_estimate: {
    label: "Offline Estimate",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
};

function freshnessBadgeClass(level?: string) {
  if (level === "fresh") return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (level === "monitor") return "bg-amber-100 text-amber-800 border-amber-200";
  if (level === "urgent") return "bg-orange-100 text-orange-800 border-orange-200";
  return "bg-red-100 text-red-800 border-red-200";
}

export const RescueMap: React.FC<{ role?: UserRole }> = ({ role = "donor" }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPingRef = useRef<number>(0);

  const [data, setData] = useState<MapPayload | null>(null);
  const [sharingGps, setSharingGps] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [smartRoute, setSmartRoute] = useState<SmartRoutePayload | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  const meta = ROLE_META[role] || ROLE_META.donor;

  const fetchLocations = async () => {
    try {
      const res = await apiRequest<MapPayload>("/map/locations");
      setData(res);
    } catch {
      // ignore transient poll errors
    }
  };

  useEffect(() => {
    void fetchLocations();
    const timer = window.setInterval(() => void fetchLocations(), 12000);
    return () => window.clearInterval(timer);
  }, []);

  // Init Leaflet map once per role
  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current).setView([20.2961, 85.8245], 12);
    L.tileLayer(meta.tileUrl, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    const routeLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    layerRef.current = layer;
    routeLayerRef.current = routeLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      routeLayerRef.current = null;
    };
  }, [role, meta.tileUrl]);

  // Draw pins, active couriers, and fetch Smart Route from backend
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !data) return;

    layer.clearLayers();

    if (data.my_location) {
      L.circleMarker([data.my_location.lat, data.my_location.lng], {
        radius: 8,
        color: "#0f2f24",
        weight: 3,
        fillColor: "#34d399",
        fillOpacity: 0.95,
      })
        .bindPopup(`<strong>You:</strong> ${data.my_location.label}`)
        .addTo(layer);
    }

    data.ngos.forEach((n) => {
      L.circleMarker([n.lat, n.lng], {
        radius: role === "ngo" ? 10 : 8,
        color: "#143d2f",
        weight: 2,
        fillColor: role === "ngo" ? "#0d9488" : "#10b981",
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${n.name}</strong><br/>${n.locality}<br/>Available capacity: ${n.available_capacity ?? 0} meals`
        )
        .addTo(layer);
    });

    data.donations.forEach((d) => {
      const level = d.freshness?.level;
      const color =
        level === "urgent" || level === "expired"
          ? "#dc2626"
          : level === "monitor"
            ? "#d97706"
            : "#059669";
      L.circleMarker([d.lat, d.lng], {
        radius: role === "donor" ? 9 : 7,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>${d.title}</strong><br/>${d.locality} • ${d.quantity_meals ?? 0} meals<br/>Freshness: <strong>${d.freshness?.score ?? "-"}% (${level ?? "n/a"})</strong>${
            d.freshness?.minutes_left != null ? ` • ${d.freshness.minutes_left} min left` : ""
          }`
        )
        .addTo(layer);
    });

    data.active_couriers.forEach((c) => {
      L.circleMarker([c.lat, c.lng], {
        radius: 11,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      })
        .bindPopup(
          `<strong>Live Food Transit: ${c.donation_title}</strong><br/>Courier: ${c.volunteer_name} (${c.vehicle_type})<br/>Freshness: <strong>${c.freshness.score}%</strong>${
            c.eta.estimated_eta_minutes != null
              ? ` • ETA ~${c.eta.estimated_eta_minutes} min (${c.eta.delay_risk} delay risk)`
              : ""
          }`
        )
        .addTo(layer);
    });

    // Determine primary route target (first active courier with dropoff, or first donation with NGO dropoff)
    const routeTarget = data.active_couriers.find(
      (c) => c.dropoff_lat != null && c.dropoff_lng != null
    );
    const fallbackPin = data.donations.find((d) => d.ngo_lat != null && d.ngo_lng != null);

    const start = routeTarget
      ? { lat: routeTarget.lat, lng: routeTarget.lng }
      : fallbackPin
        ? { lat: fallbackPin.lat, lng: fallbackPin.lng }
        : null;
    const end = routeTarget
      ? { lat: routeTarget.dropoff_lat!, lng: routeTarget.dropoff_lng! }
      : fallbackPin
        ? { lat: fallbackPin.ngo_lat!, lng: fallbackPin.ngo_lng! }
        : null;
    const donationId = routeTarget?.donation_id ?? fallbackPin?.id ?? undefined;

    if (start && end) {
      let cancelled = false;
      apiRequest<SmartRoutePayload>("/routing/smart-route", {
        method: "POST",
        body: JSON.stringify({
          origin_lat: start.lat,
          origin_lng: start.lng,
          dest_lat: end.lat,
          dest_lng: end.lng,
          donation_id: donationId,
        }),
      })
        .then((res) => {
          if (cancelled) return;
          setSmartRoute(res);
          setSelectedRouteId((prev) =>
            prev && res.routes.some((r) => r.id === prev) ? prev : res.recommended_route_id
          );
        })
        .catch(() => {
          if (!cancelled) {
            setSmartRoute(null);
            setSelectedRouteId(null);
          }
        });
      return () => {
        cancelled = true;
      };
    } else {
      setSmartRoute(null);
      setSelectedRouteId(null);
    }
  }, [data, role]);

  // Draw smart route polylines whenever smartRoute or selectedRouteId changes
  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    if (!routeLayer) return;
    routeLayer.clearLayers();
    if (!smartRoute || smartRoute.routes.length === 0) return;

    const activeId = selectedRouteId ?? smartRoute.recommended_route_id;

    // Draw non-selected alternative routes first as subtle dashed lines
    smartRoute.routes
      .filter((r) => r.id !== activeId)
      .forEach((r) => {
        if (r.geometry.length < 2) return;
        L.polyline(r.geometry, {
          color: "#64748b",
          weight: 3,
          dashArray: "6 8",
          opacity: 0.65,
        })
          .bindTooltip(`${r.label}: ${r.duration_minutes} min (${r.distance_km} km)`)
          .addTo(routeLayer);
      });

    // Draw active / recommended route on top as bold highlighted line
    const primary = smartRoute.routes.find((r) => r.id === activeId) ?? smartRoute.routes[0];
    if (primary && primary.geometry.length >= 2) {
      L.polyline(primary.geometry, {
        color: meta.routeColor,
        weight: 5,
        opacity: 0.95,
      })
        .bindTooltip(
          `${primary.id === smartRoute.recommended_route_id ? "AI Best: " : ""}${primary.label} • ${primary.duration_minutes} min (${primary.distance_km} km)`
        )
        .addTo(routeLayer);
    }
  }, [smartRoute, selectedRouteId, meta.routeColor]);

  // Cleanup GPS watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleLiveGps = () => {
    if (!("geolocation" in navigator)) {
      setGpsMessage("Geolocation is not supported in this browser.");
      return;
    }

    if (sharingGps && watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setSharingGps(false);
      setGpsMessage("Live GPS sharing paused.");
      return;
    }

    setSharingGps(true);
    setGpsMessage("Broadcasting live GPS location...");

    const pushCoords = (lat: number, lng: number) => {
      const now = Date.now();
      if (now - lastPingRef.current < 8000) return;
      lastPingRef.current = now;
      const endpoint = role === "volunteer" ? "/volunteers/location" : "/profiles/location";
      void apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({ latitude: lat, longitude: lng }),
      })
        .then(() => {
          setGpsMessage(`Live GPS active (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
          void fetchLocations();
        })
        .catch(() => setGpsMessage("Could not save GPS ping — check connection."));
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => pushCoords(pos.coords.latitude, pos.coords.longitude),
      () => {
        setGpsMessage("Location permission denied.");
        setSharingGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  };

  const activeRoute =
    smartRoute?.routes.find((r) => r.id === (selectedRouteId ?? smartRoute.recommended_route_id)) ??
    smartRoute?.routes[0];
  const isHighRisk =
    smartRoute?.recommendation.delay_risk === "high" ||
    smartRoute?.recommendation.suggest_alternate_ngo === true;
  const providerMeta = smartRoute ? PROVIDER_META[smartRoute.provider] : null;

  return (
    <div className="bento-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-forest-900">{meta.title}</h3>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${meta.accent}`}
            >
              {role} view
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">{meta.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeRoute && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-forest-50 text-forest-900 border border-forest-100">
              <Navigation className="w-3 h-3 text-emerald-600" />
              {activeRoute.distance_km} km (~{activeRoute.duration_minutes} min)
            </span>
          )}
          <button
            type="button"
            onClick={toggleLiveGps}
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
              sharingGps
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white hover:bg-stone-50 text-forest-900 border-stone-200"
            }`}
          >
            {sharingGps ? (
              <Radio className="w-3.5 h-3.5 animate-pulse" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            {sharingGps ? "Live GPS On" : role === "volunteer" ? "Share Live GPS" : "Detect My GPS"}
          </button>
        </div>
      </div>

      {gpsMessage && <p className="text-[11px] text-emerald-700 mb-2">{gpsMessage}</p>}

      <div
        ref={containerRef}
        className="w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-stone-200"
      />

      {/* AI Smart Route & Traffic Card */}
      {smartRoute && smartRoute.routes.length > 0 && (
        <div
          className={`mt-3 rounded-xl border p-3.5 transition ${
            isHighRisk
              ? "bg-amber-50/90 border-amber-300 text-amber-950"
              : role === "volunteer"
                ? "bg-emerald-50/70 border-emerald-200 text-forest-900"
                : "bg-stone-50 border-stone-200 text-forest-900"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {isHighRisk ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>AI Smart Route &amp; Traffic</span>
              {smartRoute.recommendation.mode === "gemini" && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-600/10 text-emerald-800 border border-emerald-600/20">
                  Gemini
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {providerMeta && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${providerMeta.badgeClass}`}
                >
                  {providerMeta.label}
                </span>
              )}
              {smartRoute.recommendation.safe_margin_minutes != null && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    isHighRisk
                      ? "bg-red-100 text-red-800 border-red-200"
                      : "bg-emerald-100 text-emerald-800 border-emerald-200"
                  }`}
                >
                  ~{smartRoute.recommendation.safe_margin_minutes} min margin
                </span>
              )}
            </div>
          </div>

          <p className="text-xs leading-relaxed mb-2.5">{smartRoute.recommendation.summary}</p>

          <div className="flex flex-wrap gap-2">
            {smartRoute.routes.map((route) => {
              const isRec = route.id === smartRoute.recommended_route_id;
              const isSelected = route.id === (selectedRouteId ?? smartRoute.recommended_route_id);
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => setSelectedRouteId(route.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition ${
                    isSelected
                      ? "bg-forest-900 text-white border-forest-900 shadow-sm"
                      : "bg-white text-forest-900 border-stone-200 hover:bg-stone-100"
                  }`}
                >
                  <Navigation className="w-3 h-3 shrink-0" />
                  <span>{route.label}</span>
                  <span className={isSelected ? "text-emerald-200" : "text-stone-500"}>
                    {route.duration_minutes}m · {route.distance_km} km
                  </span>
                  {route.has_live_traffic && route.traffic_delay_minutes > 0 && (
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? "bg-amber-400/20 text-amber-200"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      +{route.traffic_delay_minutes}m traffic
                    </span>
                  )}
                  {isRec && (
                    <span
                      className={`text-[9px] uppercase tracking-wide font-bold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? "bg-emerald-500/30 text-emerald-100"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      Fastest
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {data && data.active_couriers.length > 0 && (
        <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
          {data.active_couriers.map((c) => (
            <div
              key={c.donation_id}
              className="rounded-xl bg-stone-50 border border-stone-200/80 p-3 flex items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-semibold text-forest-900 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-blue-600" />
                  {c.donation_title}
                </p>
                <p className="text-stone-500 mt-0.5">
                  {c.volunteer_name} •{" "}
                  {c.eta.estimated_eta_minutes != null
                    ? `ETA ~${c.eta.estimated_eta_minutes}m`
                    : "Calculating ETA"}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${freshnessBadgeClass(c.freshness.level)}`}
                >
                  <Clock className="w-3 h-3" />
                  {c.freshness.score}%
                </span>
                <p className="text-[10px] text-stone-500 mt-1 capitalize">
                  {c.eta.delay_risk !== "unknown" ? `${c.eta.delay_risk} delay risk` : "live"}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Fresh donation / NGO
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Monitor window
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Urgent
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Live courier
          </span>
        </div>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Auto-refreshes every 12s
        </span>
      </div>
    </div>
  );
};
