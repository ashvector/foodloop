import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin } from "lucide-react";
import { apiRequest } from "../api/client";

interface MapPinItem {
  id: number;
  name?: string;
  title?: string;
  locality: string;
  lat: number;
  lng: number;
  quantity_meals?: number;
  available_capacity?: number;
  status?: string;
  is_demo?: boolean;
}

interface MapResponse {
  center: { lat: number; lng: number };
  ngos: MapPinItem[];
  donations: MapPinItem[];
}

export const RescueMap: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [counts, setCounts] = useState({ ngos: 0, donations: 0 });

  useEffect(() => {
    let mounted = true;
    void apiRequest<MapResponse>("/map/locations").then((data) => {
      if (!mounted || !containerRef.current) return;
      setCounts({ ngos: data.ngos.length, donations: data.donations.length });

      if (mapRef.current) {
        mapRef.current.remove();
      }
      const map = L.map(containerRef.current).setView(
        [data.center.lat, data.center.lng],
        12
      );
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      data.ngos.forEach((n) => {
        L.circleMarker([n.lat, n.lng], {
          radius: 9,
          fillColor: "#143D2F",
          color: "#ffffff",
          weight: 2,
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<strong>${n.name}</strong><br/>Verified NGO • ${n.locality}<br/>Available capacity: ${n.available_capacity} meals`
          )
          .addTo(map);
      });

      data.donations.forEach((d) => {
        L.circleMarker([d.lat, d.lng], {
          radius: 8,
          fillColor: "#10B981",
          color: "#ffffff",
          weight: 2,
          fillOpacity: 0.95,
        })
          .bindPopup(
            `<strong>${d.title}</strong><br/>${d.quantity_meals} meals • ${d.locality}<br/>Status: ${d.status}`
          )
          .addTo(map);
      });
    });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div className="bg-white border border-cream-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-cream-200 flex items-center justify-between flex-wrap gap-2 bg-cream-50">
        <div className="flex items-center gap-2 text-sm font-semibold text-forest-900">
          <MapPin className="w-4 h-4 text-emerald-600" />
          Bhubaneswar Live Rescue Map
        </div>
        <div className="flex items-center gap-4 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Donations ({counts.donations})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-forest-800" />
            Verified NGOs ({counts.ngos})
          </span>
        </div>
      </div>
      <div ref={containerRef} className="w-full h-80 z-0" />
      <div className="px-4 py-2 text-[11px] text-stone-500 bg-cream-50 border-t border-cream-200">
        Privacy note: public pins show locality-level coordinates. Exact pickup street addresses are
        revealed only after NGO acceptance or volunteer assignment.
      </div>
    </div>
  );
};
