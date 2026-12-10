
export type VerificationStatus = "pending" | "verified" | "rejected";

export type Technician = {
  id: string;
  role?: string;
  account_role?: string;
  operational_role?: string;
  service_type?: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  region: string;
  district: string;
  state: string;
  locality?: string; // Added locality field
  serviceAreaRange: number;
  experience: number;
  specialties: string[];
  pricing: Record<string, number>;
  verification_status: VerificationStatus;
  proprietor_name?: string;
  alternate_phone?: string;
  whatsapp_number?: string;
  google_maps_link?: string;
  aadhaar_number?: string;
  pan_number?: string;
  business_type?: string;
  gst_number?: string;
  trade_license_number?: string;
  working_hours?: any;
  service_costs?: any;
  payment_details?: any;
  /** Where ResQNow sends the technician's withdrawals. */
  upi_id?: string;
  /** A fleet owner whose drivers do the jobs: they take several at once and follow them on the board. */
  fleet_dispatch?: boolean;
  app_readiness?: any;
  vehicle_types?: any;
  resume_url?: string;
  documents?: any;
  rating?: number;
  jobs_completed?: number;
  total_earnings?: number;
  latitude?: number | null;
  longitude?: number | null;
  is_active?: boolean;
  is_available?: boolean;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_logout_at?: string | null;
  last_seen_at?: string | null;
  settings?: {
    appearance?: {
      theme?: "light" | "dark" | "system";
    };
    notifications?: {
      email_notifications?: boolean;
      push_notifications?: boolean;
    };
  };
};

export type TechnicianWithPassword = Technician & {
  password: string;
};

export interface TechnicianAuthContextType {
  technician: Technician | null;
  isAuthenticated: boolean;
  token: string | null;
  isLoading: boolean;
  login: (phone: string, password: string, options?: { signal?: AbortSignal }) => Promise<any>;
  adoptLogin: (token: string, technician: Technician) => void;
  register: (data: any) => Promise<any>;
  approveTechnician: (technicianId: string) => Promise<boolean>;
  rejectTechnician: (technicianId: string) => Promise<boolean>;
  refreshTechnician: (options?: { signal?: AbortSignal }) => Promise<Technician | null>;
  isOnline: boolean;
  setIsOnline: (online: boolean) => void;
  logout: () => void;
}
