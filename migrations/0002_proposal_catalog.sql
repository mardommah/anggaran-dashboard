CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('active','closed','scheduled')),
  starts_on TEXT,
  ends_on TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(status != 'scheduled' OR (starts_on IS NOT NULL AND ends_on IS NOT NULL AND starts_on <= ends_on))
);
ALTER TABLE applications ADD COLUMN proposal_id TEXT REFERENCES proposals(id);
CREATE INDEX applications_proposal ON applications(proposal_id);
