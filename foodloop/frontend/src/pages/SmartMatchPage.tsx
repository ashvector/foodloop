import React, { useState } from "react";
import { CheckCircle2, MapPin, Scale, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { PublicNav } from "../components/PublicNav";

export const SmartMatchPage: React.FC = () => {
  const [distanceKm, setDistanceKm] = useState(2.2);
  const [serviceRadius, setServiceRadius] = useState(12);
  const [meals, setMeals] = useState(30);
  const [capacity, setCapacity] = useState(60);
  const [hoursLeft, setHoursLeft] = useState(2.5);

  const withinRadius = distanceKm <= serviceRadius;
  const enoughCapacity = capacity >= meals;
  const eligible = withinRadius && enoughCapacity;

  const distScore = eligible
    ? Math.max(0, 40 * (1 - distanceKm / Math.max(1, serviceRadius)))
    : 0;
  const capScore = eligible ? 25 * (0.6 + 0.4 * Math.min(1, meals / Math.max(1, capacity))) : 0;
  const compatScore = eligible ? 20 : 0;
  const urgencyScore = eligible
    ? hoursLeft <= 3 && distanceKm <= 5
      ? 15
      : hoursLeft <= 3
        ? 8
        : 10
    : 0;

  const totalScore = Math.min(100, distScore + capScore + compatScore + urgencyScore);

  return (
    <div className="min-h-screen bg-cream-50 bg-dot-grid text-stone-900">
      <PublicNav />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="max-w-2xl mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-forest-900 mb-4">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            Deterministic matching first
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold text-forest-900 tracking-tight">
            How SmartMatch scores every NGO
          </h1>
          <p className="text-stone-600 mt-3 leading-relaxed">
            Before any ranking happens, FoodLoop enforces hard safety and eligibility rules. Test
            the exact scoring formula used in <code>services/matching.py</code> below.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Controls */}
          <div className="lg:col-span-6 bento-card p-6 space-y-5">
            <h2 className="font-semibold text-forest-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600" />
              Interactive Score Simulator
            </h2>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-stone-700 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> Haversine distance
                </span>
                <span className="tabular-nums font-semibold text-forest-900">
                  {distanceKm.toFixed(1)} km (radius {serviceRadius} km)
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.1}
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-stone-700">NGO service radius limit</span>
                <span className="tabular-nums font-semibold text-forest-900">
                  {serviceRadius} km
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={20}
                step={1}
                value={serviceRadius}
                onChange={(e) => setServiceRadius(Number(e.target.value))}
                className="w-full accent-forest-800"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-stone-700">Donation meals</span>
                  <span className="tabular-nums font-semibold text-forest-900">{meals}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={120}
                  step={5}
                  value={meals}
                  onChange={(e) => setMeals(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-stone-700">NGO available cap</span>
                  <span className="tabular-nums font-semibold text-forest-900">{capacity}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={150}
                  step={5}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full accent-forest-800"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-stone-700 inline-flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" /> Time until pickup deadline
                </span>
                <span className="tabular-nums font-semibold text-forest-900">
                  {hoursLeft.toFixed(1)} hours
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={hoursLeft}
                onChange={(e) => setHoursLeft(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
            </div>
          </div>

          {/* Live Breakdown */}
          <div className="lg:col-span-6 bento-card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Computed SmartMatch Output
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-semibold text-forest-900 tabular-nums">
                    {eligible ? totalScore.toFixed(1) : "0.0"}
                  </span>
                  <span className="text-sm text-stone-500">/ 100</span>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  eligible ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-800"
                }`}
              >
                {eligible ? "Eligible Match" : "Ineligible"}
              </span>
            </div>

            {!eligible && (
              <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl p-3">
                {!withinRadius && "Outside NGO service radius. "}
                {!enoughCapacity && "Insufficient available meal capacity."}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <ScoreRow label="Distance fit (max 40)" value={distScore} max={40} />
              <ScoreRow label="Capacity right-sizing (max 25)" value={capScore} max={25} />
              <ScoreRow label="Category & storage match (max 20)" value={compatScore} max={20} />
              <ScoreRow label="Deadline urgency bonus (max 15)" value={urgencyScore} max={15} />
            </div>

            <div className="mt-6 pt-5 border-t border-stone-200/80">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Hard eligibility gates (always checked first)
              </h3>
              <ul className="grid sm:grid-cols-2 gap-2 text-xs text-stone-700">
                {[
                  "NGO verified by Admin",
                  "Accepting donations flag ON",
                  "Donor FSSAI declaration signed",
                  "Pickup deadline in the future",
                  "Supported food category",
                  "Compatible storage capability",
                ].map((rule) => (
                  <li key={rule} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    {rule}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

const ScoreRow: React.FC<{ label: string; value: number; max: number }> = ({
  label,
  value,
  max,
}) => (
  <div>
    <div className="flex justify-between mb-1">
      <span className="text-stone-600">{label}</span>
      <span className="font-semibold text-forest-900 tabular-nums">
        {value.toFixed(1)} / {max}
      </span>
    </div>
    <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
      <div
        className="h-full bg-emerald-600 rounded-full transition-all duration-200"
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
  </div>
);
