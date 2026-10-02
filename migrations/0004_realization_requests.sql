CREATE TABLE realization_requests (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL UNIQUE REFERENCES applications(id),
  kind TEXT NOT NULL CHECK(kind IN ('money','service','goods')),
  description TEXT NOT NULL,
  amount_idr INTEGER CHECK(amount_idr IS NULL OR amount_idr >= 0),
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  review_note TEXT,
  reviewed_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
