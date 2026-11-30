-- NOVA STAY 26: Prevent overlapping active reservations at database level.
-- Run after database/023_reservations_user_owner.sql.
-- Existing reservations are NOT removed. If overlapping rows already exist,
-- the transaction fails safely; inspect and resolve them before retrying.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reservations_no_active_overlap'
      AND conrelid = 'reservations'::regclass
  ) THEN
    ALTER TABLE reservations
      ADD CONSTRAINT reservations_no_active_overlap
      EXCLUDE USING gist (
        room_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
      ) WHERE (status IN ('pending', 'confirmed'));
  END IF;
END $$;
COMMIT;
