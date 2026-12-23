import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Home, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { NotificationBell } from "./NotificationBell";
import { FoodLoopLogo } from "./FoodLoopLogo";
import { ThemeToggle } from "./ThemeToggle";

export const DashboardLayout: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-cream-50 bg-dot-grid flex flex-col">
      <header className="sticky top-0 z-30 bg-forest-900/95 backdrop-blur-md text-cream-50 border-b border-forest-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-forest-800 border border-forest-700 flex items-center justify-center shadow-sm">
                <FoodLoopLogo className="w-5 h-5" />
              </div>
              <span className="font-semibold tracking-tight text-lg">FoodLoop</span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-forest-800 text-emerald-200 border border-forest-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Bhubaneswar Hub
              </span>
            </Link>

            <Link
              to="/"
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-forest-800/80 hover:bg-forest-700 border border-forest-700 text-emerald-100 transition"
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle onDarkSurface />
            <NotificationBell />
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium leading-tight">{user?.full_name}</p>
              <p className="text-xs text-emerald-300 capitalize">{user?.role} workspace</p>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-forest-800 hover:bg-forest-700 border border-forest-700 text-cream-50 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {user?.is_demo && (
        <div className="bg-amber-50/90 border-b border-amber-200 text-amber-900 text-xs py-2 px-4">
          <div className="max-w-7xl mx-auto flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              <strong>Demo environment:</strong> Seeded organisations, donations, and counts are
              clearly marked synthetic records for development in Bhubaneswar, Odisha.
            </span>
          </div>
        </div>
      )}

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex-1">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-forest-900 tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-stone-600 mt-1">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  );
};
