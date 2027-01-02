-- Migration number: 0002 	 2027-01-02T16:00:19.987Z
ALTER TABLE repositories ADD COLUMN deletion_origin TEXT
  CHECK (deletion_origin IN ('ready', 'failed'));

ALTER TABLE repositories ADD COLUMN deletion_mutation_id TEXT;

ALTER TABLE repositories ADD COLUMN deletion_submitted_at INTEGER;