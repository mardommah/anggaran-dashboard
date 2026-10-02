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
};

export type Entity = { id: string; name: string };

export type Application = {
  id: string;
  entity_name: string;
  status: string;
  revision_no: number;
  proposal_received_at: string | null;
  owner_user_id: string;
  events?: Array<{ id: string; kind: string; note: string; created_at: string }>;
  attachments?: Array<{ id: string; purpose: string; revision_no: number }>;
  followUps?: Array<{ id: string; stage: number; note: string; occurred_at: string }>;
  realizations?: Array<{ id: string; amount_idr: number; occurred_at: string }>;
};
