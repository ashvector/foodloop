import React from "react";

interface FoodLoopLogoProps {
  className?: string;
  /** Outer ribbon color — defaults to white for dark forest-green badges */
  ribbonColor?: string;
  /** Inner looping fold color */
  accentColor?: string;
}

/**
 * Ribbon Heart Loop brand mark for FoodLoop.
 * A continuous smooth ribbon folding into a heart shape—representing shared meals and zero waste.
 */
export const FoodLoopLogo: React.FC<FoodLoopLogoProps> = ({
  className = "w-5 h-5",
  ribbonColor = "#ffffff",
  accentColor = "#10b981",
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Inner emerald looping fold passing behind the white heart outer stroke */}
    <path
      d="M7.6 15.6C9.6 19.2 13.4 17.6 16 15.1C18.6 12.6 22.1 9.8 25.1 12.6"
      stroke={accentColor}
      strokeWidth="3.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Crisp continuous white ribbon forming the heart outline */}
    <path
      d="M16 14.3C14.1 11.4 10.6 9.3 7.5 11.2C4.6 13 4.8 17.1 7.6 20.1L14.3 26.2C15.27 27.08 16.73 27.08 17.7 26.2L24.4 20.1C27.2 17.1 27.4 13 24.5 11.2C21.4 9.3 17.9 11.4 16 14.3Z"
      stroke={ribbonColor}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
