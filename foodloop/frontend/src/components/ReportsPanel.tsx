import React, { useEffect, useState } from "react";
import { MessageSquareWarning } from "lucide-react";
import { apiRequest } from "../api/client";
import { StatusBadge } from "./StatusBadge";

interface ReportItem {
  id: number;
  entry_type: string;
  subject: string;
  details: string;
  status: string;
  resolution_notes?: string | null;
  created_at: string;
}

export const ReportsPanel: React.FC = () => {
  const [reports, setReports] = useState<ReportItem[]>([]);

  const load = async () => {
    const res = await apiRequest<{ reports: ReportItem[] }>("/reports");
    setReports(res.reports);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateStatus = async (id: number, status: "investigating" | "resolved" | "dismissed") => {
    await apiRequest(`/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, resolution_notes: `Marked ${status} by admin.` }),
    });
    await load();
  };

  return (
    <div className="bg-white border border-cream-200 rounded-xl overflow-hidden mt-6">
      <div className="px-5 py-4 border-b border-cream-200 flex items-center gap-2">
        <MessageSquareWarning className="w-4 h-4 text-forest-800" />
        <h2 className="font-semibold text-forest-900">Reports & Disputes Queue</h2>
      </div>
      <div className="divide-y divide-cream-200">
        {reports.length === 0 && (
          <p className="p-6 text-center text-sm text-stone-500">No open reports or disputes.</p>
        )}
        {reports.map((r) => (
          <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-forest-900">{r.subject}</span>
                <StatusBadge status={r.status} />
                <span className="text-[11px] uppercase text-stone-500">{r.entry_type}</span>
              </div>
              <p className="text-xs text-stone-600 mt-1">{r.details}</p>
            </div>
            {r.status !== "resolved" && r.status !== "dismissed" && (
              <div className="flex gap-2 shrink-0">
                {r.status === "open" && (
                  <button
                    onClick={() => void updateStatus(r.id, "investigating")}
                    className="text-xs px-2.5 py-1 rounded border border-sky-200 text-sky-800 hover:bg-sky-50"
                  >
                    Investigate
                  </button>
                )}
                <button
                  onClick={() => void updateStatus(r.id, "resolved")}
                  className="text-xs px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Resolve
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
