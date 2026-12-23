export type UserRole = "donor" | "ngo" | "volunteer" | "admin";

export type VerificationStatus =
  | "pending"
  | "under_review"
  | "verified"
  | "rejected"
  | "suspended";

export type DonationStatus =
  | "draft"
  | "pending_review"
  | "available"
  | "reserved"
  | "accepted"
  | "collection_assigned"
  | "picked_up"
  | "delivered"
  | "completed"
  | "expired"
  | "cancelled"
  | "rejected";

export interface Organisation {
  id: number;
  name: string;
  org_type: string;
  locality: string;
  city: string;
  state: string;
  verification_status: VerificationStatus;
  address_line?: string;
  fssai_license_number?: string | null;
  registration_number?: string | null;
  is_demo: boolean;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  is_active: boolean;
  is_demo: boolean;
  profile?: Record<string, any> | null;
}

export interface FoodCategory {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  default_shelf_life_hours: number;
  requires_temperature_control: boolean;
}

export interface DonationImage {
  id: number;
  file_path: string;
  original_filename?: string | null;
  mime_type?: string | null;
}

export interface Donation {
  id: number;
  title: string;
  description?: string | null;
  category: FoodCategory | null;
  quantity_meals: number;
  estimated_weight_kg?: number | null;
  is_vegetarian: boolean;
  allergens: string[];
  storage_condition: string;
  packaging_notes?: string | null;
  prepared_at: string;
  pickup_deadline: string;
  donor_safety_declaration: boolean;
  ai_assisted_entry: boolean;
  ai_fields_reviewed_by_human: boolean;
  locality: string;
  city: string;
  pickup_address?: string;
  status: DonationStatus;
  donor_organisation?: string | null;
  accepted_ngo_name?: string | null;
  images?: DonationImage[];
  is_demo: boolean;
  created_at: string;
}

export interface SmartMatchItem {
  ngo_profile_id: number;
  ngo_name: string;
  locality: string;
  city: string;
  available_capacity: number;
  operating_hours?: string | null;
  distance_km: number | null;
  deterministic_score: number;
  final_score: number;
  eligibility_passed: boolean;
  explanation: string;
  is_demo: boolean;
}

export interface SmartMatchResponse {
  eligible: boolean;
  ineligible_reason: string | null;
  hours_until_deadline?: number;
  matches: SmartMatchItem[];
}

export interface AdminMetrics {
  total_users: number;
  total_donors: number;
  total_ngos: number;
  total_volunteers: number;
  pending_verifications: number;
  active_donations: number;
  completed_donations: number;
  open_reports: number;
}
