import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Eye, EyeOff, HeartHandshake, LocateFixed, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { apiRequest } from "../api/client";
import { FoodLoopLogo } from "../components/FoodLoopLogo";
import { useAuth } from "../context/AuthContext";
import type { UserRole } from "../types";

const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === "true";

interface SidebarContent {
  eyebrow: string;
  title: string;
  description: string;
  highlights: [string, string];
}

const DEFAULT_SIDEBAR: SidebarContent = {
  eyebrow: "Bhubaneswar Pilot",
  title: "Every meal deserves a destination.",
  description:
    "Role-based coordination for food donors, verified NGOs, volunteers, and city administrators—built with FSSAI safety accountability and human-reviewed AI.",
  highlights: [
    "Exact pickup addresses hidden until acceptance or claim.",
    "SmartMatch, VoiceLoop & FoodVision with offline fallback.",
  ],
};

const ROLE_SIDEBAR: Record<Exclude<UserRole, "admin">, SidebarContent & { formSubtitle: string; orgPlaceholder: string }> = {
  donor: {
    eyebrow: "For Food Donors",
    title: "Turn surplus food into verified rescues.",
    description:
      "Built for restaurants, hotels, bakeries, and caterers in Bhubaneswar. Post extra meals in minutes with preparation timestamps, allergen tags, and FSSAI-aligned tracking.",
    highlights: [
      "3-step Donation Wizard with optional VoiceLoop & FoodVision drafts.",
      "Your exact pickup address stays hidden until an NGO accepts.",
    ],
    formSubtitle: "Register your restaurant, hotel, bakery, or catering kitchen.",
    orgPlaceholder: "e.g. Kalinga Spice Kitchen",
  },
  ngo: {
    eyebrow: "For Verified NGOs",
    title: "Receive fresh surplus matched to your capacity.",
    description:
      "Designed for charitable trusts, shelters, and community kitchens. Claim safe, eligible donations nearby based on your storage setup, dietary needs, and shift limits.",
    highlights: [
      "SmartMatch filters donations by distance, storage, and meal capacity.",
      "Full pickup address revealed post-acceptance with receipt confirmation.",
    ],
    formSubtitle: "Register your trust, shelter, or community kitchen for verification.",
    orgPlaceholder: "e.g. Annadanam Charitable Trust",
  },
  volunteer: {
    eyebrow: "For Collection Volunteers",
    title: "Move meals from kitchens to communities.",
    description:
      "Coordinate accepted pickups across Bhubaneswar using live route previews and guided handover steps—from claiming a task to confirming delivery.",
    highlights: [
      "OpenStreetMap RescueMap with locality-only previews before claiming.",
      "Step-by-step handover logging that notifies both donor and NGO.",
    ],
    formSubtitle: "Join the Bhubaneswar pickup and delivery volunteer network.",
    orgPlaceholder: "",
  },
};

const AuthShell: React.FC<{ children: React.ReactNode; sidebar?: SidebarContent }> = ({
  children,
  sidebar = DEFAULT_SIDEBAR,
}) => (
  <div className="min-h-screen bg-cream-50 bg-dot-grid grid lg:grid-cols-12">
    <div className="hidden lg:flex lg:col-span-5 bg-forest-900 bg-dot-grid-dark text-cream-50 p-10 flex-col justify-between border-r border-forest-800">
      <Link to="/" className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-lg bg-forest-800 border border-forest-700 flex items-center justify-center">
          <FoodLoopLogo className="w-6 h-6" />
        </div>
        <span className="font-semibold text-xl tracking-tight">FoodLoop</span>
      </Link>

      <div>
        <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
          {sidebar.eyebrow}
        </span>
        <h2 className="text-3xl font-semibold tracking-tight leading-tight mt-2">
          {sidebar.title}
        </h2>
        <p className="text-sm text-cream-100/80 mt-4 leading-relaxed">
          {sidebar.description}
        </p>

        <div className="mt-8 space-y-3 text-xs text-cream-100/90">
          <div className="flex items-center gap-2.5 bg-forest-800/70 border border-forest-700 rounded-xl px-3.5 py-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{sidebar.highlights[0]}</span>
          </div>
          <div className="flex items-center gap-2.5 bg-forest-800/70 border border-forest-700 rounded-xl px-3.5 py-2.5">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{sidebar.highlights[1]}</span>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-emerald-200/70">
        {SHOW_DEMO_ACCOUNTS
          ? "Demo seed accounts are clearly marked synthetic records."
          : "FoodLoop Bhubaneswar Pilot — verified redistribution network."}
      </p>
    </div>

    <div className="lg:col-span-7 flex flex-col justify-center items-center px-4 py-12">
      <Link to="/" className="lg:hidden flex items-center gap-2 mb-6">
        <div className="w-9 h-9 rounded-lg bg-forest-900 flex items-center justify-center">
          <FoodLoopLogo className="w-6 h-6" />
        </div>
        <span className="font-semibold text-xl text-forest-900">FoodLoop</span>
      </Link>
      {children}
    </div>
  </div>
);

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void apiRequest("/profiles/location", {
              method: "POST",
              body: JSON.stringify({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              }),
            }).catch(() => {});
          },
          () => {},
          { timeout: 6000 }
        );
      }
      navigate(`/dashboard/${user.role}`);
    } catch (err: any) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword("DemoPassword123!");
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md bento-card p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-forest-900 tracking-tight">
          Sign in to FoodLoop
        </h1>
        <p className="text-sm text-stone-600 mt-1">
          Access your donor, NGO, volunteer, or admin workspace.
        </p>

        {error && (
          <div className="mt-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              placeholder="you@organisation.org"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                placeholder="Enter password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-forest-900"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-forest-900 hover:bg-forest-800 text-white font-medium text-sm py-2.5 rounded-lg transition disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        {SHOW_DEMO_ACCOUNTS && (
          <div className="mt-6 pt-5 border-t border-stone-200/80">
            <p className="text-xs font-medium text-stone-500 mb-2.5">
              Local demo accounts (password: <code className="text-forest-900">DemoPassword123!</code>)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Donor", "donor@foodloop.demo"],
                ["NGO (Kharavel)", "ngo@foodloop.demo"],
                ["NGO (Patia)", "ngo2@foodloop.demo"],
                ["Volunteer", "volunteer@foodloop.demo"],
                ["Admin", "admin@foodloop.demo"],
              ].map(([label, demoEmail]) => (
                <button
                  key={demoEmail}
                  type="button"
                  onClick={() => quickFill(demoEmail)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-forest-50 hover:border-emerald-300 text-forest-900 font-medium transition"
                >
                  Fill {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="text-sm text-stone-600 mt-6 text-center">
          New to FoodLoop?{" "}
          <Link to="/register" className="text-emerald-700 font-medium hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Exclude<UserRole, "admin">>("donor");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [locality, setLocality] = useState("Saheed Nagar");
  const [showPassword, setShowPassword] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Detecting location optional");
  const [error, setError] = useState<string | null>(null);

  const detectLocation = () => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("Geolocation not supported by this browser.");
      return;
    }
    setGpsStatus("Detecting live GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus(`Live GPS locked (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      () => {
        setGpsStatus("Location permission denied — using locality text.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await register({
        role,
        full_name: fullName,
        email,
        password,
        organisation_name: role === "volunteer" ? undefined : orgName,
        locality,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      });
      navigate(`/dashboard/${user.role}`);
    } catch (err: any) {
      setError(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const roles: Array<{ id: Exclude<UserRole, "admin">; label: string; icon: any }> = [
    { id: "donor", label: "Donor", icon: Building2 },
    { id: "ngo", label: "NGO", icon: HeartHandshake },
    { id: "volunteer", label: "Volunteer", icon: Truck },
  ];

  const activeRoleCopy = ROLE_SIDEBAR[role];

  return (
    <AuthShell sidebar={activeRoleCopy}>
      <div className="w-full max-w-md bento-card p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-forest-900 tracking-tight">
          Create your FoodLoop account
        </h1>
        <p className="text-sm text-stone-600 mt-1">{activeRoleCopy.formSubtitle}</p>

        {error && (
          <div className="mt-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-medium border flex flex-col items-center gap-1 transition ${
                  role === r.id
                    ? "bg-forest-900 text-white border-forest-900 shadow-sm"
                    : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-forest-50"
                }`}
              >
                <r.icon className="w-4 h-4" />
                {r.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Full name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {role !== "volunteer" && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                {role === "donor" ? "Business / Kitchen name" : "NGO / Organisation name"}
              </label>
              <input
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder={activeRoleCopy.orgPlaceholder}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-stone-700">
                Locality (Bhubaneswar)
              </label>
              <button
                type="button"
                onClick={detectLocation}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Use live GPS
              </button>
            </div>
            <input
              required
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-[11px] text-stone-500 mt-1">{gpsStatus}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                placeholder="At least 8 characters with letters & numbers"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-forest-900"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm py-2.5 rounded-lg transition disabled:opacity-60"
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="text-sm text-stone-600 mt-6 text-center">
          Already have an account?{" "}
          <Link to="/login" className="text-emerald-700 font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
};
