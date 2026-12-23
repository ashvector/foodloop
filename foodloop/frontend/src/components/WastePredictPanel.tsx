import React, { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, Download } from "lucide-react";
import { apiRequest } from "../api/client";

interface WastePredictResponse {
  data_quality: {
    total_records: number;
    live_records: number;
    demo_records: number;
    min_live_required: number;
    forecast_status: string;
    contains_demo_data: boolean;
    warning: string;
  };
  summary: {
    total_meals_listed: number;
    total_meals_completed: number;
    completion_rate_pct: number;
    status_breakdown: Record<string, number>;
  };
  frequently_wasted_categories: Array<{
    category: string;
    donations: number;
    total_meals: number;
  }>;
  recurring_locations: Array<{
    locality: string;
    donations: number;
    total_meals: number;
  }>;
  peak_surplus_hours: Array<{
    hour_ist: number;
    label: string;
    donations: number;
  }>;
  forecast: {
    method: string;
    estimated_meals_per_donation: number;
    projected_next_7_days_meals: number;
  } | null;
}

export const WastePredictPanel: React.FC<{ allowExport?: boolean }> = ({ allowExport = false }) => {
  const [data, setData] = useState<WastePredictResponse | null>(null);

  useEffect(() => {
    void apiRequest<WastePredictResponse>("/analytics/wastepredict").then(setData);
  }, []);

  const handleExport = async (format: "csv" | "json") => {
    const token = localStorage.getItem("foodloop_access_token");
    const base = import.meta.env.VITE_API_BASE_URL || "/api/v1";
    const res = await fetch(`${base}/analytics/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `foodloop-impact-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return null;

  const maxMeals = Math.max(
    1,
    ...data.frequently_wasted_categories.map((c) => c.total_meals)
  );

  return (
    <div className="bg-white border border-cream-200 rounded-2xl p-5 mb-6 shadow-sm">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-emerald-600" />
          <h2 className="font-semibold text-forest-900">WastePredict Analytics</h2>
        </div>
        {allowExport && (
          <div className="flex gap-2">
            <button
              onClick={() => void handleExport("csv")}
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-cream-200 hover:bg-cream-50 text-forest-900"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={() => void handleExport("json")}
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-cream-200 hover:bg-cream-50 text-forest-900"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 mb-5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <div>
          <p className="font-semibold">
            Data quality: {data.data_quality.live_records} live / {data.data_quality.demo_records}{" "}
            demo records
          </p>
          <p className="mt-0.5 leading-relaxed">{data.data_quality.warning}</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">
            Frequently Listed Categories (Meals)
          </h3>
          <div className="space-y-2.5">
            {data.frequently_wasted_categories.map((c) => (
              <div key={c.category} className="text-xs">
                <div className="flex justify-between mb-1">
                  <span className="font-medium text-forest-900">{c.category}</span>
                  <span className="tabular-nums text-stone-600">
                    {c.total_meals} meals ({c.donations})
                  </span>
                </div>
                <div className="h-2 bg-cream-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${(c.total_meals / maxMeals) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">
            Recurring Surplus Localities
          </h3>
          <div className="space-y-2">
            {data.recurring_locations.map((loc) => (
              <div
                key={loc.locality}
                className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-cream-50 border border-cream-200"
              >
                <span className="font-medium text-forest-900">{loc.locality}</span>
                <span className="tabular-nums text-stone-600">
                  {loc.donations} listing(s) • {loc.total_meals} meals
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
