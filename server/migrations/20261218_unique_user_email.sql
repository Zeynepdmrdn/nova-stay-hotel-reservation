-- NOVA STAY: enforce one account per normalized email.
-- Existing duplicates must be resolved before running this migration.
-- Safe to run again if the index already exists.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_normalized
ON users (LOWER(TRIM(email)));
