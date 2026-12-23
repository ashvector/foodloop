import React from "react";
import { ArrowRight, CheckCircle2, Lock, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { PublicNav } from "../components/PublicNav";

const LIFECYCLE_STEPS = [
  "Draft",
  "Pending review",
  "Available",
  "Reserved",
  "Accepted",
  "Collection assigned",
  "Picked up",
  "Delivered",
  "Completed",
];

const TERMINAL_EXITS = ["Expired", "Cancelled", "Rejected"];

export const SafetyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-cream-50 bg-dot-grid text-stone-900">
      <PublicNav />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="max-w-2xl mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-forest-900 mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            FSSAI-aligned accountability
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold text-forest-900 tracking-tight">
            Safety, Privacy &amp; AI Governance
          </h1>
          <p className="text-stone-600 mt-3 leading-relaxed">
            FoodLoop is built so technology assists coordination without ever replacing human
            responsibility for food handling, hygiene, or verification.
          </p>
        </div>

        {/* Donation Lifecycle Flow */}
        <div className="bento-card p-6 mb-6">
          <h2 className="font-semibold text-forest-900 text-sm mb-4">
            State-guarded donation lifecycle
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {LIFECYCLE_STEPS.map((step, i) => (
              <React.Fragment key={step}>
                <span className="text-xs font-medium px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-100 text-forest-900">
                  {step}
                </span>
                {i < LIFECYCLE_STEPS.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                )}
              </React.Fragment>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-stone-200/80 flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span className="font-medium text-stone-700 mr-1">Protected exit states:</span>
            {TERMINAL_EXITS.map((s) => (
              <span
                key={s}
                className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 font-medium"
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          <div className="bento-card p-6">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <ShieldAlert className="w-4.5 h-4.5" />
            </div>
            <h3 className="font-semibold text-forest-900 text-sm">Mandatory Safety Fields</h3>
            <ul className="mt-3 space-y-2 text-xs text-stone-600">
              {[
                "Preparation timestamp & future pickup deadline",
                "Food category & storage condition",
                "Allergen declarations & packaging notes",
                "Explicit donor responsibility checkbox before publishing",
                "Expired or rejected items blocked from matching",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bento-card p-6">
            <div className="w-9 h-9 rounded-lg bg-forest-50 text-forest-800 flex items-center justify-center mb-3">
              <Lock className="w-4.5 h-4.5" />
            </div>
            <h3 className="font-semibold text-forest-900 text-sm">Privacy &amp; Security</h3>
            <ul className="mt-3 space-y-2 text-xs text-stone-600">
              {[
                "Exact pickup addresses hidden until accepted or claimed",
                "JWT authentication with strict role-based decorators",
                "Rate limiting, MIME/extension upload checks & UUID filenames",
                "HTTP security headers (nosniff, DENY, Referrer-Policy)",
                "Immutable audit logs for every status & verification change",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bento-card p-6">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center mb-3">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <h3 className="font-semibold text-forest-900 text-sm">Human-in-the-Loop AI</h3>
            <ul className="mt-3 space-y-2 text-xs text-stone-600">
              {[
                "FoodVision never certifies whether food is safe to eat",
                "VoiceLoop drafts require donor confirmation before publishing",
                "RescueAgent only proposes actions; humans must approve",
                "WastePredict blocks forecasts until ≥10 live records exist",
                "All Gemini calls run strictly server-side with offline fallback",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
};
