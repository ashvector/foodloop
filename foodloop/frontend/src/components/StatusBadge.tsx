import React from "react";
import type { DonationStatus, VerificationStatus } from "../types";

const STYLES: Record<string, string> = {
  available: "bg-emerald-50 text-emerald-800 border-emerald-200",
  accepted: "bg-teal-50 text-teal-800 border-teal-200",
  collection_assigned: "bg-sky-50 text-sky-800 border-sky-200",
  picked_up: "bg-indigo-50 text-indigo-800 border-indigo-200",
  delivered: "bg-emerald-100 text-emerald-900 border-emerald-300",
  completed: "bg-forest-100 text-forest-900 border-forest-600/20",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  pending_review: "bg-amber-50 text-amber-800 border-amber-200",
  reserved: "bg-amber-50 text-amber-800 border-amber-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  under_review: "bg-sky-50 text-sky-800 border-sky-200",
  verified: "bg-emerald-50 text-emerald-800 border-emerald-200",
  expired: "bg-red-50 text-red-800 border-red-200",
  cancelled: "bg-stone-100 text-stone-600 border-stone-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
  suspended: "bg-red-50 text-red-800 border-red-200",
};

export const StatusBadge: React.FC<{ status: DonationStatus | VerificationStatus | string }> = ({
  status,
}) => {
  const style = STYLES[status] || "bg-stone-100 text-stone-700 border-stone-200";
  const label = status.replace(/_/g, " ");
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${style}`}
    >
      {label}
    </span>
  );
};
