import React from "react";

interface FoodLoopLogoProps {
  className?: string;
  /** Pin color — defaults to white for dark forest-green badges */
  pinColor?: string;
  /** Accent dot color on top of the cloche */
  accentColor?: string;
}

/**
 * Cloche Map Pin brand mark for FoodLoop.
 * Merges a location pin (SmartMatch dispatch & routing) with a serving cloche (food rescue).
 */
export const FoodLoopLogo: React.FC<FoodLoopLogoProps> = ({
  className = "w-5 h-5",
  pinColor = "#ffffff",
  accentColor = "#10b981",
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Map pin outer ring */}
    <path
      d="M16 2.5C9.925 2.5 5 7.425 5 13.5C5 20.6 14.35 28.6 15.32 29.41C15.71 29.74 16.29 29.74 16.68 29.41C17.65 28.6 27 20.6 27 13.5C27 7.425 22.075 2.5 16 2.5Z"
      stroke={pinColor}
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    {/* Emerald cloche knob accent */}
    <circle cx="16" cy="9.4" r="1.45" fill={accentColor} />
    {/* Serving cloche dome */}
    <path
      d="M10.4 16.3C10.4 13.21 12.91 10.95 16 10.95C19.09 10.95 21.6 13.21 21.6 16.3H10.4Z"
      fill={pinColor}
    />
    {/* Subtle shine cut on dome */}
    <path
      d="M12.5 14.8C12.75 13.7 13.55 12.9 14.65 12.65"
      stroke="#143d2f"
      strokeWidth="1"
      strokeLinecap="round"
    />
    {/* Serving tray base */}
    <rect x="9.2" y="17.2" width="13.6" height="1.65" rx="0.825" fill={pinColor} />
  </svg>
);
