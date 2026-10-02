CREATE UNIQUE INDEX applications_one_open_proposal
ON applications(owner_user_id, proposal_id)
WHERE proposal_id IS NOT NULL AND status IN ('draft','submitted','revision_requested');
