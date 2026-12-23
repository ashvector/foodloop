import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Clock, LocateFixed, Navigation, Radio, ShieldCheck, Truck } from "lucide-react";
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
    subtitle: "Shows road-routed pickup → NGO path and broadcasts your live GPS.",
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
  const watchIdRef = useRef<number | null>(null);
  const lastPingRef = useRef<number>(0);

  const [data, setData] = useState<MapPayload | null>(null);
  const [sharingGps, setSharingGps] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [roadRouteInfo, setRoadRouteInfo] = useState<{ km: number; mins: number } | null>(null);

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

    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [role, meta.tileUrl]);

  // Draw pins, active couriers, and OSRM road route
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

      if (c.dropoff_lat != null && c.dropoff_lng != null) {
        L.polyline(
          [
            [c.lat, c.lng],
            [c.dropoff_lat, c.dropoff_lng],
          ],
          { color: meta.routeColor, weight: 3, dashArray: "6 6", opacity: 0.85 }
        ).addTo(layer);
      }
    });

    // Fetch real road route via free OSRM for first active courier or donation with NGO drop-off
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

    if (start && end) {
      const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
      fetch(url)
        .then((r) => r.json())
        .then((json) => {
          const route = json?.routes?.[0];
          if (route?.geometry?.coordinates && layerRef.current) {
            const coords: [number, number][] = route.geometry.coordinates.map(
              ([lng, lat]: [number, number]) => [lat, lng]
            );
            L.polyline(coords, { color: meta.routeColor, weight: 4, opacity: 0.9 }).addTo(
              layerRef.current
            );
            setRoadRouteInfo({
              km: Math.round((route.distance / 1000) * 10) / 10,
              mins: Math.max(1, Math.round(route.duration / 60)),
            });
          }
        })
        .catch(() => {
          setRoadRouteInfo(null);
        });
    } else {
      setRoadRouteInfo(null);
    }
  }, [data, role, meta.routeColor]);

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

  return (
    <div className="bento-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-forest-900">{meta.title}</h3>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${meta.accent}`}>
              {role} view
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">{meta.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {roadRouteInfo && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-forest-50 text-forest-900 border border-forest-100">
              <Navigation className="w-3 h-3 text-emerald-600" />
              OSRM route: {roadRouteInfo.km} km (~{roadRouteInfo.mins} min)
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
            {sharingGps ? <Radio className="w-3.5 h-3.5 animate-pulse" /> : <LocateFixed className="w-3.5 h-3.5" />}
            {sharingGps ? "Live GPS On" : role === "volunteer" ? "Share Live GPS" : "Detect My GPS"}
          </button>
        </div>
      </div>

      {gpsMessage && <p className="text-[11px] text-emerald-700 mb-2">{gpsMessage}</p>}

      <div
        ref={containerRef}
        className="w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-stone-200"
      />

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
                  {c.volunteer_name} • {c.eta.estimated_eta_minutes != null ? `ETA ~${c.eta.estimated_eta_minutes}m` : "Calculating ETA"}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${freshnessBadgeClass(c.freshness.level)}`}>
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
