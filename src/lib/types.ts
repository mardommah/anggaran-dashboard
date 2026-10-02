export type DashboardData = {
  total_idr: number;
  proposals: number;
  pending: number;
  donors: number;
  followUps: Array<{ stage: number; count: number }>;
  lists: {
    donors: Array<{ id: string; name: string; amount_idr: number }>;
    proposals: Array<{ id: string; name: string }>;
    pending: Array<{ id: string; name: string }>;
    followUps: Array<{ stage: number; id: string; name: string }>;
  };
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  active?: number;
};

export type Entity = { id: string; name: string; type?: string; target_year?: number | null };

export type Proposal = {
  id: string;
  name: string;
  description: string;
  status: "active" | "closed" | "scheduled";
  effective_status: "active" | "closed" | "scheduled";
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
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
  entity_name: string;
  proposal_id: string | null;
  proposal_name: string | null;
  status: string;
  revision_no: number;
  proposal_received_at: string | null;
  realized_amount_idr: number | null;
  owner_user_id: string;
  events?: Array<{ id: string; kind: string; note: string; created_at: string }>;
  attachments?: Array<{ id: string; purpose: string; revision_no: number }>;
  followUps?: Array<{ id: string; stage: number; note: string; occurred_at: string }>;
  realizations?: Array<{ id: string; amount_idr: number; occurred_at: string }>;
};
