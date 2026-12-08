-- Run once before deploying the new server code. Idempotent and non-destructive.
BEGIN;
CREATE TABLE IF NOT EXISTS reservation_extras (
  reservation_id INTEGER PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  room_total NUMERIC(12,2) NOT NULL CHECK (room_total >= 0),
  extras_total NUMERIC(12,2) NOT NULL CHECK (extras_total >= 0),
  CONSTRAINT extras_items_array CHECK (jsonb_typeof(items) = 'array')
);
COMMENT ON TABLE reservation_extras IS 'Booking-time price snapshot for optional hotel services; old reservations have no row.';
COMMIT;
