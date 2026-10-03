CREATE UNIQUE INDEX applications_one_open_entity_proposal
ON applications(entity_id, proposal_id)
WHERE proposal_id IS NOT NULL AND status IN ('draft','submitted','revision_requested');

DROP INDEX applications_one_open_proposal;
