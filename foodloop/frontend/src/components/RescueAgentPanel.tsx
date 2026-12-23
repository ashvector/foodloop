import React, { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { apiRequest } from "../api/client";

interface ProposedAction {
  action_type: string;
  donation_id: number;
  label: string;
  recommendation: string;
  requires_human_approval: boolean;
}

interface RescueSummary {
  mode: string;
  summary: string;
  approaching_deadlines: Array<{
    donation_id: number;
    title: string;
    locality: string;
    minutes_until_deadline: number;
    suggested_ngos: string[];
  }>;
  unassigned_accepted: Array<{
    donation_id: number;
    title: string;
    locality: string;
    accepted_ngo_name: string | null;
  }>;
  pending_verifications: number;
  proposed_actions: ProposedAction[];
  human_approval_notice: string;
}

export const RescueAgentPanel: React.FC = () => {
  const [data, setData] = useState<RescueSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<RescueSummary>("/ai/rescue-agent/summary");
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="bg-white border border-forest-600/25 rounded-2xl p-5 mb-6 shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-forest-50 border border-forest-100 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <h2 className="font-semibold text-forest-900 text-sm">
              RescueAgent Coordination Briefing
            </h2>
            <p className="text-[11px] text-stone-500">
              Mode: {data?.mode === "gemini" ? "Gemini AI" : "Offline rule-based fallback"}
            </p>
          </div>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-cream-200 hover:bg-cream-50 text-stone-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {data && (
        <>
          <p className="text-sm text-stone-700 leading-relaxed mb-4">{data.summary}</p>

          {data.proposed_actions.length > 0 ? (
            <div className="space-y-2 mb-3">
              {data.proposed_actions.map((a, idx) => (
                <div
                  key={`${a.donation_id}-${idx}`}
                  className="rounded-xl p-3 border border-amber-200 bg-amber-50/60 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs flex-1">
                    <div className="font-semibold text-forest-900 flex items-center gap-2 flex-wrap">
                      <span>{a.label}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-white border border-amber-200 text-amber-800">
                        <UserCheck className="w-3 h-3" />
                        Requires human approval
                      </span>
                    </div>
                    <p className="text-stone-600 mt-0.5">{a.recommendation}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-3">
              No urgent pickup risks detected right now.
            </p>
          )}

          <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-forest-700 shrink-0" />
            {data.human_approval_notice}
          </p>
        </>
      )}
    </div>
  );
};
