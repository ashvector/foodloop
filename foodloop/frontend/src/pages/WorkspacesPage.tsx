import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  HeartHandshake,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { PublicNav } from "../components/PublicNav";

const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === "true";

const WORKSPACES = [
  {
    id: "donor",
    label: "Food Donors",
    icon: Building2,
    audience: "Restaurants, hotels, bakeries, and catering kitchens",
    summary:
      "Turn surplus meals into verified, traceable donations in minutes without risking unrecorded handovers.",
    demoEmail: "donor@foodloop.demo",
    features: [
      "3-step FSSAI-aligned Donation Wizard with preparation timestamps and pickup deadlines",
      "Optional VoiceLoop quick-fill and FoodVision photo drafting with mandatory human review",
      "Allergen tagging, storage condition selection, and optional food photo uploads",
      "Live SmartMatch NGO recommendations with distance and eligibility explanations",
      "Exact street address stays private until an NGO accepts the donation",
    ],
  },
  {
    id: "ngo",
    label: "Verified NGOs",
    icon: HeartHandshake,
    audience: "Charitable trusts, shelters, and community kitchens",
    summary:
      "Discover eligible surplus food nearby that matches your storage capability and remaining meal capacity.",
    demoEmail: "ngo@foodloop.demo",
    features: [
      "Discovery filters by food category, vegetarian status, and search keywords",
      "Automatic capacity protection preventing over-acceptance beyond shift limits",
      "One-click Accept or Decline with full audit trail logging",
      "Dedicated 'My accepted collections' tab revealing exact pickup address post-acceptance",
      "Final receipt and distribution confirmation closing the loop cleanly",
    ],
  },
  {
    id: "volunteer",
    label: "Volunteers",
    icon: Truck,
    audience: "Independent riders and partner fleet coordinators",
    summary:
      "Claim accepted collections around Bhubaneswar and update pickup and drop-off status step by step.",
    demoEmail: "volunteer@foodloop.demo",
    features: [
      "Interactive OpenStreetMap / Leaflet RescueMap centered on Bhubaneswar",
      "Open pickup board showing locality-only route previews before claiming",
      "Full pickup and NGO delivery addresses revealed only after task assignment",
      "Guided handover progression: Claim → Mark picked up → Confirm delivery",
      "Real-time notification triggers to both donor and receiving NGO",
    ],
  },
  {
    id: "admin",
    label: "Administrators",
    icon: ShieldCheck,
    audience: "Pilot operators and municipal / safety reviewers",
    summary:
      "Maintain trust across the network with partner verification, operational risk alerts, and immutable logs.",
    demoEmail: "admin@foodloop.demo",
    features: [
      "Organisation Verification Queue to approve or reject pending NGOs and donors",
      "RescueAgent operational briefing flagging urgent (<2h) and unassigned donations",
      "WastePredict analytics with strict data-sufficiency and demo-record warnings",
      "Reports & Disputes queue with Investigate / Resolve status workflows",
      "RBAC-protected Audit Log viewer and CSV/JSON impact report exports",
    ],
  },
];

export const WorkspacesPage: React.FC = () => {
  const [selectedId, setSelectedId] = useState("donor");
  const current = WORKSPACES.find((w) => w.id === selectedId) || WORKSPACES[0];

  return (
    <div className="min-h-screen bg-cream-50 bg-dot-grid text-stone-900">
      <PublicNav />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="max-w-2xl mb-10">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-forest-900 mb-4">
            Role-based access control
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold text-forest-900 tracking-tight">
            Four purpose-built workspaces
          </h1>
          <p className="text-stone-600 mt-3 leading-relaxed">
            Every participant in the redistribution loop sees only the tools, actions, and
            addresses relevant to their role.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          {WORKSPACES.map((w) => {
            const active = w.id === selectedId;
            return (
              <button
                key={w.id}
                onClick={() => setSelectedId(w.id)}
                className={`text-left p-4 rounded-2xl border transition ${
                  active
                    ? "bg-forest-900 text-white border-forest-900 shadow-sm"
                    : "bento-card text-forest-900 hover:border-emerald-400"
                }`}
              >
                <w.icon
                  className={`w-5 h-5 mb-2.5 ${active ? "text-emerald-400" : "text-forest-800"}`}
                />
                <p className="font-semibold text-sm">{w.label}</p>
                <p
                  className={`text-[11px] mt-1 line-clamp-2 ${
                    active ? "text-emerald-100/80" : "text-stone-500"
                  }`}
                >
                  {w.audience}
                </p>
              </button>
            );
          })}
        </div>

        <div className="bento-card p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5">
            <div className="w-11 h-11 rounded-xl bg-forest-50 border border-forest-100 text-forest-900 flex items-center justify-center mb-4">
              <current.icon className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-semibold text-forest-900">{current.label}</h2>
            <p className="text-xs font-medium text-emerald-700 mt-1">{current.audience}</p>
            <p className="text-sm text-stone-600 mt-4 leading-relaxed">{current.summary}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
              >
                {SHOW_DEMO_ACCOUNTS ? "Open demo workspace" : "Sign in to workspace"}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 bg-white hover:bg-stone-50 border border-stone-200 text-forest-900 text-sm font-medium px-4 py-2 rounded-lg transition"
              >
                Register
              </Link>
            </div>
            {SHOW_DEMO_ACCOUNTS && (
              <p className="text-[11px] text-stone-500 mt-4">
                Demo login: <code className="text-forest-900">{current.demoEmail}</code> (password:{" "}
                <code>DemoPassword123!</code>)
              </p>
            )}
          </div>

          <div className="lg:col-span-7 bg-stone-50 border border-stone-200/80 rounded-xl p-5 sm:p-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-4">
              Included capabilities
            </h3>
            <ul className="space-y-3">
              {current.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
};
