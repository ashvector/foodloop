import React from "react";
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

const WAVE_HEIGHTS = [30, 58, 88, 46, 96, 64, 42, 78, 52, 92, 60, 34, 70, 44, 28];

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-cream-50 text-stone-900 bg-dot-grid">
      <PublicNav />

      {/* Hero + Asymmetric 2x2 Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-stone-200 text-forest-900 text-xs font-medium shadow-sm mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              FOODLOOP COMMAND CENTER
            </div>
            <h1 className="text-4xl sm:text-5xl font-semibold text-forest-900 tracking-[-0.03em] leading-[1.08]">
              Every meal deserves a destination.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-stone-600 leading-relaxed">
              FoodLoop coordinates restaurants, hotels, bakeries, verified NGOs, and volunteers in
              real time—combining deterministic <strong className="font-medium text-forest-900">SmartMatch</strong>{" "}
              routing with FSSAI-aligned safety tracking.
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
                FSSAI-aligned tracking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                Privacy-gated addresses
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Human-reviewed AI
              </span>
            </div>
          </motion.div>

          {/* 2x2 Bento Grid Showcase */}
          <motion.div
            id="bento-preview"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-7 grid sm:grid-cols-2 gap-4"
          >
            {/* Card 1: SmartMatch Engine */}
            <Link to="/smartmatch" className="bento-card p-5 flex flex-col justify-between hover:border-emerald-300 transition">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                    SmartMatch Engine
                  </span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-forest-50 text-forest-800 border border-forest-100">
                    100-pt rubric
                  </span>
                </div>
                <p className="text-sm font-semibold text-forest-900 mt-3">
                  Transparent NGO ranking
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Every eligible match is scored deterministically—no black-box AI guesses.
                </p>
                <div className="mt-4 space-y-2 text-[11px]">
                  {[
                    ["Distance fit", "40 pts", "w-full"],
                    ["Capacity right-sizing", "25 pts", "w-[62%]"],
                    ["Category & storage", "20 pts", "w-1/2"],
                    ["Deadline urgency", "15 pts", "w-[38%]"],
                  ].map(([label, pts, width]) => (
                    <div key={label}>
                      <div className="flex justify-between text-stone-600 mb-1">
                        <span>{label}</span>
                        <span className="font-semibold text-forest-900 tabular-nums">{pts}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                        <div className={`h-full ${width} bg-emerald-600 rounded-full`} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Link>

            {/* Card 2: Bhubaneswar Dispatch Map */}
            <div className="bento-card p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                  Dispatch Map • Bhubaneswar
                </span>
                <span className="text-[10px] text-stone-400">Locality view</span>
              </div>
              <div className="relative flex-1 min-h-[155px] rounded-xl overflow-hidden border border-stone-200/80 bg-[#eef3ef]">
                <svg viewBox="0 0 280 160" className="w-full h-full">
                  <path
                    d="M0 40 L280 40 M0 85 L280 85 M0 130 L280 130 M60 0 L60 160 M140 0 L140 160 M220 0 L220 160"
                    stroke="#d9e3dc"
                    strokeWidth="1"
                  />
                  <path
                    d="M36 116 Q 95 96, 140 76 T 242 36"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeDasharray="5 4"
                  />
                  <path
                    d="M140 76 Q 182 104, 224 110"
                    fill="none"
                    stroke="#143d2f"
                    strokeWidth="2"
                    strokeOpacity="0.45"
                  />
                  <circle cx="36" cy="116" r="5.5" fill="#143d2f" />
                  <circle cx="140" cy="76" r="6.5" fill="#10b981" />
                  <circle cx="140" cy="76" r="12" fill="#10b981" opacity="0.2" />
                  <circle cx="242" cy="36" r="5.5" fill="#143d2f" />
                  <text x="155" y="70" fontSize="9.5" fill="#0f2f24" fontWeight="600">
                    Saheed Nagar
                  </text>
                  <text x="190" y="24" fontSize="9.5" fill="#0f2f24" fontWeight="600">
                    Patia Hub
                  </text>
                  <text x="20" y="102" fontSize="9.5" fill="#44403c" fontWeight="500">
                    Kharavel Nagar
                  </text>
                </svg>
                <div className="absolute bottom-2 left-2 right-2 bg-white/95 backdrop-blur rounded-lg px-2.5 py-1.5 border border-stone-200/80 flex items-center justify-between text-[10px]">
                  <span className="font-medium text-forest-900">
                    Addresses hidden pre-accept
                  </span>
                  <span className="text-emerald-700 font-semibold">OpenStreetMap</span>
                </div>
              </div>
            </div>

            {/* Card 3: VoiceLoop Intake */}
            <div className="bento-card p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                  <Mic className="w-3.5 h-3.5 text-emerald-600" />
                  VoiceLoop Intake
                </span>
                <span className="text-[10px] font-medium text-stone-500">Review required</span>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200/70 px-3 py-3 flex items-center gap-3">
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
              <p className="text-xs font-medium text-forest-900 mt-3">
                Fast surplus drafting by voice or text
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Drafts category, quantity &amp; deadline → donor confirms
              </p>
            </div>

            {/* Card 4: FSSAI Safety Window */}
            <Link to="/safety" className="bento-card p-5 hover:border-emerald-300 transition">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-stone-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-forest-800" />
                  FSSAI Safety Window
                </span>
                <span className="text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                  Enforced
                </span>
              </div>
              <div className="flex items-center gap-2 text-lg font-semibold text-forest-900 tracking-tight">
                <Clock className="w-4.5 h-4.5 text-emerald-600" />
                Mandatory lifecycle checks
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium">
                <span className="px-2 py-1 rounded-md bg-stone-100 text-stone-700">Prep timestamp</span>
                <span className="px-2 py-1 rounded-md bg-stone-100 text-stone-700">Storage rules</span>
                <span className="px-2 py-1 rounded-md bg-forest-50 text-forest-800 border border-forest-100">Hard deadline</span>
              </div>
              <p className="text-xs font-medium text-forest-900 mt-3">
                Human declaration mandatory
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                AI never certifies food safety or overrides expiry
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
              desc: "3-step wizard with VoiceLoop, FoodVision assist, allergens, and SmartMatch scores.",
            },
            {
              icon: HeartHandshake,
              title: "Verified NGOs",
              desc: "Filter eligible surplus nearby, manage meal capacity, and confirm receipt.",
            },
            {
              icon: Truck,
              title: "Volunteers",
              desc: "Claim accepted pickups, follow OpenStreetMap pins, and log clean handovers.",
            },
            {
              icon: ShieldCheck,
              title: "Administrators",
              desc: "Verify partners, monitor RescueAgent alerts, resolve disputes, and view audits.",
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
            <strong className="text-forest-900">FoodLoop</strong> — Built for pilot redistribution
            in Bhubaneswar, Odisha, India.
          </p>
          <p>
            Demo records are explicitly labelled; AI features require human confirmation.
          </p>
        </div>
      </section>
    </div>
  );
};
