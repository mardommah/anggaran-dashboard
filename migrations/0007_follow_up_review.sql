ALTER TABLE follow_ups ADD COLUMN due_on TEXT;
ALTER TABLE follow_ups ADD COLUMN status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('pending','approved','rejected'));
ALTER TABLE follow_ups ADD COLUMN review_note TEXT;
ALTER TABLE follow_ups ADD COLUMN reviewed_by TEXT REFERENCES users(id);
