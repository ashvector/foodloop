import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Map as MapIcon,
  MapPin,
  PackageCheck,
  PlusCircle,
  Search,
  ShieldAlert,
  Sparkles,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { DashboardLayout } from "../components/DashboardLayout";
import { DonationWizard } from "../components/DonationWizard";
import { RescueAgentPanel } from "../components/RescueAgentPanel";
import { ReportsPanel } from "../components/ReportsPanel";
import { AuditLogPanel } from "../components/AuditLogPanel";
import { RescueMap } from "../components/RescueMap";
import { WastePredictPanel } from "../components/WastePredictPanel";
import { StatusBadge } from "../components/StatusBadge";
import type {
  AdminMetrics,
  Donation,
  FoodCategory,
  Organisation,
  SmartMatchResponse,
} from "../types";

export const DonorDashboard: React.FC = () => {
  const [donations, setDonations] = useState<Donation[]>([]);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [showWizard, setShowWizard] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [matchTarget, setMatchTarget] = useState<Donation | null>(null);
  const [matchData, setMatchData] = useState<SmartMatchResponse | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);

  const loadData = async () => {
    const [dRes, cRes] = await Promise.all([
      apiRequest<{ donations: Donation[] }>("/donations"),
      apiRequest<{ categories: FoodCategory[] }>("/categories"),
    ]);
    setDonations(dRes.donations);
    setCategories(cRes.categories);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const viewMatches = async (donation: Donation) => {
    setMatchTarget(donation);
    setMatchLoading(true);
    setMatchData(null);
    try {
      const res = await apiRequest<SmartMatchResponse>(`/donations/${donation.id}/matches`);
      setMatchData(res);
    } catch (err: any) {
      setMessage(err.message);
    } finally {
      setMatchLoading(false);
    }
  };

  const totalMeals = donations.reduce((acc, d) => acc + d.quantity_meals, 0);

  return (
    <DashboardLayout
      title="Donor Dashboard"
      subtitle="Create FSSAI-aligned donations and review SmartMatch NGO recommendations."
    >
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <StatCard label="Listings created" value={String(donations.length)} />
        <StatCard label="Total meals listed" value={String(totalMeals)} />
        <StatCard
          label="Active & available"
          value={String(donations.filter((d) => d.status === "available").length)}
        />
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <h2 className="font-semibold text-forest-900">Your donations</h2>
        <div className="flex gap-2">
          <button
            onClick={() => setShowMap((s) => !s)}
            className="inline-flex items-center gap-1.5 text-sm bg-white border border-cream-200 hover:bg-cream-100 text-forest-900 px-3.5 py-2 rounded-lg font-medium"
          >
            <MapIcon className="w-4 h-4 text-emerald-600" />
            {showMap ? "Hide map" : "Rescue map"}
          </button>
          <button
            onClick={() => setShowWizard((s) => !s)}
            className="inline-flex items-center gap-1.5 text-sm bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium"
          >
            <PlusCircle className="w-4 h-4" />
            New donation
          </button>
        </div>
      </div>

      {showMap && (
        <div className="mb-6">
          <RescueMap role="donor" />
        </div>
      )}

      {message && (
        <div className="mb-4 text-sm px-4 py-2.5 rounded-lg bg-forest-50 border border-forest-100 text-forest-900">
          {message}
        </div>
      )}

      {showWizard && categories.length > 0 && (
        <DonationWizard
          categories={categories}
          onCancel={() => setShowWizard(false)}
          onCreated={async () => {
            setShowWizard(false);
            setMessage("Donation saved successfully.");
            await loadData();
          }}
        />
      )}

      <div className="bg-white border border-cream-200 rounded-xl overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cream-50 text-stone-600 text-xs uppercase">
              <tr>
                <th className="px-5 py-3">Listing</th>
                <th className="px-5 py-3">Meals</th>
                <th className="px-5 py-3">Locality</th>
                <th className="px-5 py-3">Storage</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Matching</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {donations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-stone-500">
                    No donations found yet.
                  </td>
                </tr>
              )}
              {donations.map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-forest-900">{d.title}</div>
                    {d.allergens && d.allergens.length > 0 && (
                      <div className="text-xs text-stone-500 mt-0.5">
                        Allergens: {d.allergens.join(", ")}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 tabular-nums">{d.quantity_meals}</td>
                  <td className="px-5 py-3.5 text-stone-600">{d.locality}</td>
                  <td className="px-5 py-3.5 capitalize text-stone-600">
                    {d.storage_condition.replace(/_/g, " ")}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={d.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {d.status === "available" ? (
                      <button
                        onClick={() => void viewMatches(d)}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-forest-50 text-forest-800 border border-forest-100 hover:bg-forest-100"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        SmartMatch
                      </button>
                    ) : (
                      <span className="text-xs text-stone-400">
                        {d.accepted_ngo_name || "—"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {matchTarget && (
        <div className="bg-white border border-forest-600/30 rounded-2xl p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <p className="text-xs font-medium text-emerald-700 uppercase tracking-wide">
                SmartMatch Recommendations
              </p>
              <h3 className="font-semibold text-forest-900 mt-0.5">{matchTarget.title}</h3>
            </div>
            <button
              onClick={() => setMatchTarget(null)}
              className="p-1 rounded-lg hover:bg-cream-100 text-stone-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {matchLoading && <p className="text-sm text-stone-600">Computing eligible matches...</p>}

          {!matchLoading && matchData && !matchData.eligible && (
            <div className="text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg p-3">
              Not eligible for matching: {matchData.ineligible_reason}
            </div>
          )}

          {!matchLoading && matchData && matchData.eligible && (
            <div className="space-y-3">
              {matchData.matches.map((m) => (
                <div
                  key={m.ngo_profile_id}
                  className={`rounded-xl p-4 border ${
                    m.eligibility_passed
                      ? "bg-cream-50/70 border-cream-200"
                      : "bg-stone-50 border-stone-200 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-forest-900">
                      {m.ngo_name}{" "}
                      <span className="text-xs font-normal text-stone-500">• {m.locality}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {m.distance_km !== null && (
                        <span className="text-xs px-2 py-0.5 rounded bg-white border border-cream-200 tabular-nums">
                          {m.distance_km} km
                        </span>
                      )}
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full tabular-nums ${
                          m.eligibility_passed
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {m.eligibility_passed ? `Score ${m.final_score}` : "Ineligible"}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-stone-600 mt-1.5">{m.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};

export const NGODashboard: React.FC = () => {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const [items, setItems] = useState<Donation[]>([]);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [search, setSearch] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = async () => {
    const params = new URLSearchParams();
    if (tab === "mine") {
      params.set("status", "mine");
    } else {
      if (search.trim()) params.set("search", search.trim());
      if (categorySlug) params.set("category", categorySlug);
      if (vegOnly) params.set("vegetarian", "true");
    }
    const qs = params.toString();

    const [dRes, cRes] = await Promise.all([
      apiRequest<{ donations: Donation[] }>(`/donations${qs ? `?${qs}` : ""}`),
      apiRequest<{ categories: FoodCategory[] }>("/categories"),
    ]);
    setItems(dRes.donations);
    setCategories(cRes.categories);
  };

  useEffect(() => {
    void load();
  }, [tab, categorySlug, vegOnly]);

  const acceptDonation = async (id: number) => {
    setError(null);
    setInfo(null);
    try {
      const res = await apiRequest<{ donation: Donation }>(`/donations/${id}/accept`, {
        method: "POST",
      });
      setInfo(
        `Accepted '${res.donation.title}'. Pickup address: ${res.donation.pickup_address || res.donation.locality}`
      );
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const declineDonation = async (id: number) => {
    setError(null);
    setInfo(null);
    try {
      await apiRequest(`/donations/${id}/decline`, {
        method: "POST",
        body: JSON.stringify({ reason: "Outside current shift capacity" }),
      });
      setInfo("Donation declined and logged.");
    } catch (err: any) {
      setError(err.message);
    }
  };

  const confirmReceipt = async (d: Donation) => {
    setError(null);
    setInfo(null);
    try {
      await apiRequest(`/donations/${d.id}/confirm-receipt`, {
        method: "POST",
        body: JSON.stringify({
          meals_received: d.quantity_meals,
          meals_distributed: d.quantity_meals,
          condition_notes: "Received and verified by NGO coordinator.",
        }),
      });
      setInfo(`Receipt confirmed! '${d.title}' marked completed.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout
      title="NGO Dashboard"
      subtitle="Discover eligible surplus nearby, manage accepted collections, and confirm receipt."
    >
      <div className="mb-6">
        <RescueMap role="ngo" />
      </div>
      <div className="flex gap-2 mb-5">
        <button
          onClick={() => setTab("discover")}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition ${
            tab === "discover"
              ? "bg-forest-800 text-white border-forest-800"
              : "bg-white text-stone-700 border-cream-200 hover:bg-cream-100"
          }`}
        >
          Available nearby
        </button>
        <button
          onClick={() => setTab("mine")}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition ${
            tab === "mine"
              ? "bg-forest-800 text-white border-forest-800"
              : "bg-white text-stone-700 border-cream-200 hover:bg-cream-100"
          }`}
        >
          My accepted collections
        </button>
      </div>

      {tab === "discover" && (
        <div className="bg-white border border-cream-200 rounded-xl p-4 mb-5 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void load()}
              placeholder="Search listings (e.g., rice, bread)..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-stone-300"
            />
          </div>
          <select
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="text-sm rounded-lg border border-stone-300 px-3 py-2"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-sm text-stone-700 px-2">
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
            />
            Veg only
          </label>
          <button
            onClick={() => void load()}
            className="text-sm px-3.5 py-2 rounded-lg bg-forest-800 text-white hover:bg-forest-700 font-medium"
          >
            Apply
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}
      {info && (
        <div className="mb-4 text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-2.5">
          {info}
        </div>
      )}

      <div className="space-y-3">
        {items.length === 0 && (
          <div className="bg-white border border-cream-200 rounded-xl p-8 text-center text-sm text-stone-600">
            {tab === "discover"
              ? "No available donations match these filters right now."
              : "You have not accepted any donations yet."}
          </div>
        )}
        {items.map((d) => (
          <div
            key={d.id}
            className="bg-white border border-cream-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-forest-900">{d.title}</h3>
                <StatusBadge status={d.status} />
                {d.is_vegetarian && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Veg
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-stone-600 mt-2">
                <span className="tabular-nums font-medium">{d.quantity_meals} meals</span>
                <span className="capitalize">{d.storage_condition.replace(/_/g, " ")}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {d.pickup_address || `${d.locality}, ${d.city}`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Deadline:{" "}
                  {new Date(d.pickup_deadline).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {d.allergens && d.allergens.length > 0 && (
                <p className="text-xs text-amber-800 mt-1.5">
                  Allergens: {d.allergens.join(", ")}
                </p>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              {tab === "discover" && (
                <>
                  <button
                    onClick={() => void declineDonation(d.id)}
                    className="inline-flex items-center gap-1 border border-cream-200 hover:bg-red-50 hover:text-red-700 text-stone-600 text-sm font-medium px-3 py-2 rounded-lg"
                  >
                    <XCircle className="w-4 h-4" />
                    Decline
                  </button>
                  <button
                    onClick={() => void acceptDonation(d.id)}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2 rounded-lg"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Accept
                  </button>
                </>
              )}
              {tab === "mine" && d.status === "delivered" && (
                <button
                  onClick={() => void confirmReceipt(d)}
                  className="inline-flex items-center gap-1.5 bg-forest-800 hover:bg-forest-700 text-white text-sm font-medium px-4 py-2 rounded-lg"
                >
                  <PackageCheck className="w-4 h-4" />
                  Confirm receipt
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
};

interface VolunteerTask extends Donation {
  ngo_locality?: string | null;
  ngo_address?: string | null;
}

export const VolunteerDashboard: React.FC = () => {
  const [openTasks, setOpenTasks] = useState<VolunteerTask[]>([]);
  const [myTasks, setMyTasks] = useState<VolunteerTask[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<{ open_tasks: VolunteerTask[]; my_tasks: VolunteerTask[] }>(
      "/volunteers/tasks"
    );
    setOpenTasks(res.open_tasks);
    setMyTasks(res.my_tasks);
  };

  useEffect(() => {
    void load();
  }, []);

  const runAction = async (id: number, action: "claim" | "pickup" | "deliver") => {
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/volunteers/tasks/${id}/${action}`, { method: "POST" });
      setMessage(`Task updated (${action}) successfully.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout
      title="Volunteer Dashboard"
      subtitle="Claim accepted donations, view pickup and delivery routes, and confirm handovers."
    >
      <div className="mb-6">
        <RescueMap role="volunteer" />
      </div>

      {error && (
        <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-2.5">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div>
          <h2 className="font-semibold text-forest-900 mb-3 flex items-center gap-2">
            <Truck className="w-4 h-4 text-emerald-600" />
            Open pickup requests ({openTasks.length})
          </h2>
          <div className="space-y-3">
            {openTasks.length === 0 && (
              <div className="bg-white border border-cream-200 rounded-xl p-6 text-center text-sm text-stone-500">
                No unassigned pickups right now.
              </div>
            )}
            {openTasks.map((t) => (
              <div key={t.id} className="bg-white border border-cream-200 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-forest-900 text-sm">{t.title}</h3>
                    <p className="text-xs text-stone-600 mt-1">
                      {t.quantity_meals} meals • Pickup locality: <strong>{t.locality}</strong> →
                      Drop-off: <strong>{t.ngo_locality || "NGO"}</strong>
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">
                      Full street addresses reveal after claiming.
                    </p>
                  </div>
                  <button
                    onClick={() => void runAction(t.id, "claim")}
                    className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    Claim task
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-semibold text-forest-900 mb-3">
            My assignments ({myTasks.length})
          </h2>
          <div className="space-y-3">
            {myTasks.length === 0 && (
              <div className="bg-white border border-cream-200 rounded-xl p-6 text-center text-sm text-stone-500">
                Claim an open task to see pickup & delivery addresses.
              </div>
            )}
            {myTasks.map((t) => (
              <div key={t.id} className="bg-white border border-cream-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-forest-900 text-sm">{t.title}</h3>
                  <StatusBadge status={t.status} />
                </div>
                <div className="text-xs text-stone-600 space-y-1">
                  <p>
                    <strong>Pickup:</strong> {t.pickup_address || t.locality}
                  </p>
                  <p>
                    <strong>Deliver to:</strong> {t.accepted_ngo_name} —{" "}
                    {t.ngo_address || t.ngo_locality}
                  </p>
                </div>
                <div className="pt-1 flex gap-2">
                  {t.status === "collection_assigned" && (
                    <button
                      onClick={() => void runAction(t.id, "pickup")}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg bg-forest-800 text-white hover:bg-forest-700"
                    >
                      Mark picked up
                    </button>
                  )}
                  {t.status === "picked_up" && (
                    <button
                      onClick={() => void runAction(t.id, "deliver")}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Confirm delivery
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export const AdminDashboard: React.FC = () => {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [orgs, setOrgs] = useState<Organisation[]>([]);

  const load = async () => {
    const [mRes, oRes] = await Promise.all([
      apiRequest<{ metrics: AdminMetrics }>("/admin/overview"),
      apiRequest<{ organisations: Organisation[] }>("/admin/organisations"),
    ]);
    setMetrics(mRes.metrics);
    setOrgs(oRes.organisations);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateVerification = async (orgId: number, verification_status: string) => {
    await apiRequest(`/admin/organisations/${orgId}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ verification_status, notes: "Updated via Admin Dashboard" }),
    });
    await load();
  };

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Monitor organisations, verification queues, and platform compliance."
    >
      <div className="mb-6">
        <RescueMap role="admin" />
      </div>
      <RescueAgentPanel />
      <WastePredictPanel allowExport={true} />
      {metrics && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Total users" value={String(metrics.total_users)} />
          <StatCard label="Pending verifications" value={String(metrics.pending_verifications)} />
          <StatCard label="Active donations" value={String(metrics.active_donations)} />
          <StatCard label="Completed donations" value={String(metrics.completed_donations)} />
        </div>
      )}

      <div className="bg-white border border-cream-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cream-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-forest-800" />
          <h2 className="font-semibold text-forest-900">Organisation Verification Queue</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cream-50 text-stone-600 text-xs uppercase">
              <tr>
                <th className="px-5 py-3">Organisation</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Locality</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {orgs.map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3.5 font-medium text-forest-900">{o.name}</td>
                  <td className="px-5 py-3.5 capitalize text-stone-600">{o.org_type}</td>
                  <td className="px-5 py-3.5 text-stone-600">{o.locality}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={o.verification_status} />
                  </td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    {o.verification_status !== "verified" && (
                      <button
                        onClick={() => updateVerification(o.id, "verified")}
                        className="text-xs px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        Verify
                      </button>
                    )}
                    {o.verification_status === "pending" && (
                      <button
                        onClick={() => updateVerification(o.id, "rejected")}
                        className="text-xs px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ReportsPanel />
      <AuditLogPanel />
    </DashboardLayout>
  );
};

const StatCard: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-white border border-cream-200 rounded-xl p-5">
    <p className="text-xs font-medium text-stone-500">{label}</p>
    <p className="text-2xl font-semibold text-forest-900 tabular-nums mt-1">{value}</p>
  </div>
);
