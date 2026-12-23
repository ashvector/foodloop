import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  Clock,
  HeartHandshake,
  MapPin,
  Mic,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import { PublicNav } from "../components/PublicNav";
import { apiRequest } from "../api/client";

const WAVE_HEIGHTS = [30, 58, 88, 46, 96, 64, 42, 78, 52, 92, 60, 34, 70, 44, 28];

interface PublicPulse {
  smartmatch: {
    verified_ngos: number;
    active_donations: number;
    completed_rescues: number;
    meals_rescued: number;
  };
  dispatch: {
    active_couriers_count: number;
    active_localities: string[];
    status: "live" | "standby";
  };
  voiceloop: {
    ai_configured: boolean;
    mode: "gemini" | "offline_fallback";
  };
  safety: {
    urgent_expiring_soon: number;
    expired_blocked: number;
    active_monitored: number;
  };
  updated_at: string;
}

export const LandingPage: React.FC = () => {
  const [pulse, setPulse] = useState<PublicPulse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPulse = async () => {
      try {
        const data = await apiRequest<PublicPulse>("/public/pulse");
        if (active) {
          setPulse(data);
          setLoadFailed(false);
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    };
    void loadPulse();
    const timer = window.setInterval(() => void loadPulse(), 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const updatedLabel = pulse
    ? new Date(pulse.updated_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="min-h-screen bg-cream-50 text-stone-900 bg-dot-grid">
      <PublicNav />

      {/* Hero + Live 2x2 Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-stone-200 text-forest-900 text-xs font-medium shadow-sm mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              FOODLOOP LIVE • BHUBANESWAR
            </div>
            <h1 className="text-4xl sm:text-5xl font-semibold text-forest-900 tracking-[-0.03em] leading-[1.08]">
              Every meal deserves a destination.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-stone-600 leading-relaxed">
              FoodLoop connects kitchens with extra food to nearby verified NGOs and volunteers—so
              fresh meals reach people fast instead of going to waste.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm px-5 py-2.5 rounded-lg shadow-sm transition"
              >
                Create an account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/workspaces"
                className="inline-flex items-center gap-2 bg-white hover:bg-stone-50 border border-stone-200 text-forest-900 font-medium text-sm px-5 py-2.5 rounded-lg shadow-sm transition"
              >
                Explore workspaces
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-stone-200/80 flex flex-wrap gap-x-5 gap-y-2 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Food-safety timers
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                Live GPS tracking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Gemini AI assisted
              </span>
            </div>
          </motion.div>

          {/* 2x2 LIVE Bento Grid */}
          <motion.div
            id="bento-preview"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-7 grid sm:grid-cols-2 gap-4"
          >
            {/* Card 1: SmartMatch Live */}
            <Link
              to="/smartmatch"
              className="bento-card p-5 flex flex-col justify-between hover:border-emerald-300 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                    SmartMatch Engine
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {pulse ? "Live" : loadFailed ? "Offline" : "Loading"}
                  </span>
                </div>
                <p className="text-sm font-semibold text-forest-900 mt-3">
                  Picks the best nearby NGO
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Ranks verified partners by distance, meal capacity, storage, and deadline.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-stone-50 border border-stone-200/70 p-2.5">
                    <p className="text-[10px] text-stone-500">Verified NGOs</p>
                    <p className="text-xl font-semibold text-forest-900 tabular-nums mt-0.5">
                      {pulse ? pulse.smartmatch.verified_ngos : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-stone-50 border border-stone-200/70 p-2.5">
                    <p className="text-[10px] text-stone-500">Active donations</p>
                    <p className="text-xl font-semibold text-forest-900 tabular-nums mt-0.5">
                      {pulse ? pulse.smartmatch.active_donations : "—"}
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-stone-500 mt-3">
                {pulse
                  ? `${pulse.smartmatch.meals_rescued} meals delivered across ${pulse.smartmatch.completed_rescues} rescues`
                  : "Connecting to live database..."}
              </p>
            </Link>

            {/* Card 2: Live Dispatch Map */}
            <div className="bento-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                    Dispatch Map • Bhubaneswar
                  </span>
                  <span className="text-[10px] font-medium text-emerald-700">
                    {pulse?.dispatch.status === "live" ? "Active trips" : "Standby"}
                  </span>
                </div>
                <p className="text-sm font-semibold text-forest-900 mt-3">
                  Privacy-safe live tracking
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Exact street addresses stay hidden until an NGO accepts and a volunteer claims.
                </p>
                <div className="mt-4 flex items-center gap-2 text-2xl font-semibold text-forest-900 tabular-nums">
                  <Truck className="w-5 h-5 text-emerald-600" />
                  {pulse ? pulse.dispatch.active_couriers_count : "—"}
                  <span className="text-xs font-medium text-stone-500">on the road now</span>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {pulse && pulse.dispatch.active_localities.length > 0 ? (
                  pulse.dispatch.active_localities.map((loc) => (
                    <span
                      key={loc}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-forest-50 text-forest-800 border border-forest-100"
                    >
                      {loc}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-stone-500">
                    No active pickups right now — log in to start one.
                  </span>
                )}
              </div>
            </div>

            {/* Card 3: VoiceLoop AI */}
            <div className="bento-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                    <Mic className="w-3.5 h-3.5 text-emerald-600" />
                    VoiceLoop AI
                  </span>
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                      pulse?.voiceloop.ai_configured
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {pulse
                      ? pulse.voiceloop.ai_configured
                        ? "Gemini Connected"
                        : "Fallback mode"
                      : "Checking..."}
                  </span>
                </div>
                <div className="mt-3 rounded-xl bg-stone-50 border border-stone-200/70 px-3 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Mic className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1 flex-1 h-7">
                    {WAVE_HEIGHTS.map((h, i) => (
                      <motion.span
                        key={i}
                        animate={{ height: [`${h * 0.55}%`, `${h}%`, `${h * 0.55}%`] }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          delay: i * 0.08,
                        }}
                        className="flex-1 rounded-full bg-emerald-600/80"
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3">
                <p className="text-xs font-medium text-forest-900">
                  Post extra food from a quick note
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  AI fills in the form; the donor checks and confirms before publishing.
                </p>
              </div>
            </div>

            {/* Card 4: Safety Window Live */}
            <Link
              to="/safety"
              className="bento-card p-5 flex flex-col justify-between hover:border-emerald-300 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-forest-800" />
                    Safety Window
                  </span>
                  <span className="text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                    Enforced
                  </span>
                </div>
                <p className="text-sm font-semibold text-forest-900 mt-3">
                  Automatic expiry protection
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Every donation tracks cooking time, storage, and hard pickup deadline.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-stone-50 border border-stone-200/70 p-2.5">
                    <p className="text-[10px] text-stone-500 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-600" /> Urgent now
                    </p>
                    <p className="text-xl font-semibold text-forest-900 tabular-nums mt-0.5">
                      {pulse ? pulse.safety.urgent_expiring_soon : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-stone-50 border border-stone-200/70 p-2.5">
                    <p className="text-[10px] text-stone-500">Expired blocked</p>
                    <p className="text-xl font-semibold text-forest-900 tabular-nums mt-0.5">
                      {pulse ? pulse.safety.expired_blocked : "—"}
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-stone-500 mt-3">
                {updatedLabel
                  ? `Auto-refreshes every 15s • Updated ${updatedLabel}`
                  : "Human inspection stays mandatory"}
              </p>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Role Cards Row */}
      <section id="roles" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Building2,
              title: "Food Donors",
              desc: "Post surplus in minutes with VoiceLoop, photo checks, and SmartMatch NGO ranking.",
            },
            {
              icon: HeartHandshake,
              title: "Verified NGOs",
              desc: "Claim nearby meals matched to your storage and capacity, then confirm receipt.",
            },
            {
              icon: Truck,
              title: "Volunteers",
              desc: "Follow live OSRM road routes, share GPS during transit, and log clean handovers.",
            },
            {
              icon: ShieldCheck,
              title: "Administrators",
              desc: "Verify partners, monitor urgent alerts, resolve disputes, and review audit logs.",
            },
          ].map((item) => (
            <Link
              key={item.title}
              to="/workspaces"
              className="bento-card p-5 block hover:border-emerald-300 transition"
            >
              <div className="w-9 h-9 rounded-lg bg-forest-50 border border-forest-100 text-forest-800 flex items-center justify-center mb-3">
                <item.icon className="w-4.5 h-4.5" />
              </div>
              <h3 className="font-semibold text-forest-900 text-sm">{item.title}</h3>
              <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">{item.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Compact Safety Footer Band */}
      <section id="safety" className="border-t border-stone-200/80 bg-white/70 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <p>
            <strong className="text-forest-900">FoodLoop</strong> — Built for surplus food rescue
            in Bhubaneswar, Odisha, India.
          </p>
          <p>
            Live counts reflect real database records; AI features require human confirmation.
          </p>
        </div>
      </section>
    </div>
  );
};
