BEGIN;

CREATE TABLE IF NOT EXISTS reservation_checkins (
  reservation_id integer PRIMARY KEY
    REFERENCES reservations(id) ON DELETE CASCADE,
  arrival_time time NOT NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'checked_in', 'checked_out')),
  requested_at timestamptz NOT NULL DEFAULT NOW(),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  CONSTRAINT checkin50_time_order CHECK (
    (status = 'requested' AND checked_in_at IS NULL AND checked_out_at IS NULL)
    OR (status = 'checked_in' AND checked_in_at IS NOT NULL AND checked_out_at IS NULL)
    OR (status = 'checked_out' AND checked_in_at IS NOT NULL AND checked_out_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS reservation_checkins_status_idx
ON reservation_checkins(status);

COMMIT;