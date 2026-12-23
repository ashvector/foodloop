import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

interface ThemeToggleProps {
  /** Use true inside dark header bars so the icon always contrasts cleanly */
  onDarkSurface?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ onDarkSurface = false }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`p-2 rounded-lg border transition ${
        onDarkSurface
          ? "bg-forest-800 hover:bg-forest-700 border-forest-700 text-amber-200"
          : "bg-white hover:bg-stone-50 border-stone-200 text-forest-900"
      }`}
    >
      {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
