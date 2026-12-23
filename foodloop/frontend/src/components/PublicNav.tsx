import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard } from "lucide-react";
import { FoodLoopLogo } from "./FoodLoopLogo";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "../context/AuthContext";

const NAV_LINKS = [
  { to: "/workspaces", label: "Workspaces" },
  { to: "/smartmatch", label: "SmartMatch" },
  { to: "/safety", label: "Safety & FSSAI" },
];

export const PublicNav: React.FC = () => {
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-cream-50/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-forest-900 flex items-center justify-center shadow-sm">
              <FoodLoopLogo className="w-5 h-5" />
            </div>
            <span className="font-semibold text-lg tracking-tight text-forest-900">
              FoodLoop
            </span>
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-600">
              v1.0
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5 text-sm">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-1.5 rounded-lg font-medium transition ${
                    active
                      ? "bg-forest-900 text-white"
                      : "text-stone-600 hover:text-forest-900 hover:bg-white/80"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-white border border-stone-200 text-stone-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Bhubaneswar Pilot
          </span>
          <ThemeToggle />
          {user ? (
            <Link
              to={`/dashboard/${user.role}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg shadow-sm transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              My Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="text-sm font-medium text-forest-900 hover:bg-white px-3 py-1.5 rounded-lg border border-transparent hover:border-stone-200 transition"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg shadow-sm transition"
              >
                Join FoodLoop
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
