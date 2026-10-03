export type DashboardData = {
  total_idr: number;
  proposals: number;
  applications: number;
  pending: number;
  donors: number;
  followUps: Array<{ stage: number; count: number }>;
  progress: Array<{ key: string; label: string; count: number }>;
  lists: {
    donors: Array<{ id: string; name: string; amount_idr: number }>;
    proposals: Array<{ id: string; name: string }>;
    pending: Array<{ id: string; name: string }>;
    followUps: Array<{ stage: number; id: string; name: string }>;
    progress: Record<string, Array<{ id: string; name: string }>>;
  };
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  active?: number;
  pic_phone?: string;
  position?: string;
  entity_id?: string | null;
  organization_name?: string;
};

export type Entity = { id: string; name: string; type?: string; address?: string | null; pic_phone?: string | null; target_year?: number | null };

export type Proposal = {
  id: string;
  name: string;
  description: string;
  status: "active" | "closed" | "scheduled";
  effective_status: "active" | "closed" | "scheduled";
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
  thumbnail_url: string | null;
  background_url: string | null;
};

export type ProposalInput = {
  name: string;
  description: string;
  status: Proposal["status"];
  starts_on: string | null;
  ends_on: string | null;
};

export type Application = {
  id: string;
  entity_id: string;
  created_at?: string;
  entity_name: string;
  owner_name?: string;
  proposal_id: string | null;
  proposal_name: string | null;
  status: string;
  revision_no: number;
  proposal_received_at: string | null;
  realized_amount_idr: number | null;
  current_follow_stage?: number | null;
  current_follow_status?: "pending" | "approved" | "rejected" | null;
  realization_request_status?: "pending" | "approved" | "rejected" | null;
  owner_user_id: string;
  events?: Array<{ id: string; kind: string; note: string; created_at: string }>;
  attachments?: Array<{ id: string; purpose: string; revision_no: number }>;
  followUps?: Array<{ id: string; stage: number; note: string; occurred_at: string; due_on: string | null; status: "pending" | "approved" | "rejected"; review_note: string | null }>;
  realizations?: Array<{ id: string; amount_idr: number; occurred_at: string }>;
  realizationRequest?: { kind: "money" | "service" | "goods"; description: string; amount_idr: number | null; occurred_at: string; status: "pending" | "approved" | "rejected"; review_note: string | null } | null;
};
