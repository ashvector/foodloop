import React, { useId } from "react";

interface FoodLoopLogoProps {
  className?: string;
}

/**
 * Minimal Gradient Infinity Loop brand mark for FoodLoop.
 * Left loop blends cleanly from crisp white into emerald green (#10B981).
 */
export const FoodLoopLogo: React.FC<FoodLoopLogoProps> = ({ className = "w-5 h-5" }) => {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 40 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="12" x2="36" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="42%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      <path
        d="M20 12C22.4 8.2 25.4 5.5 29 5.5C32.59 5.5 35.5 8.41 35.5 12C35.5 15.59 32.59 18.5 29 18.5C25.4 18.5 22.4 15.8 20 12C17.6 8.2 14.6 5.5 11 5.5C7.41 5.5 4.5 8.41 4.5 12C4.5 15.59 7.41 18.5 11 18.5C14.6 18.5 17.6 15.8 20 12Z"
        stroke={`url(#${gradId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
