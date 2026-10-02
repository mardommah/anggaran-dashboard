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
