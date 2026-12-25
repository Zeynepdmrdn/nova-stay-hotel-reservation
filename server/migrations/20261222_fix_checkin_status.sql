-- NOVA STAY release: digital check-in status alignment.
-- Current routes: requested -> approved -> checked_in -> checked_out.
-- No data deletion. Run against a BACKED UP nova_stay database.
-- Does not create the table and will abort for unknown check-in states or constraints.
BEGIN;
DO $$
DECLARE
  unexpected text;
BEGIN
  IF to_regclass('public.reservation_checkins') IS NULL THEN
    RAISE EXCEPTION 'reservation_checkins tablosu bulunamadi';
  END IF;
  SELECT string_agg(DISTINCT status, ', ') INTO unexpected
  FROM public.reservation_checkins
  WHERE status NOT IN ('requested','approved','checked_in','checked_out');
  IF unexpected IS NOT NULL THEN
    RAISE EXCEPTION 'Bilinmeyen check-in durumlari: %', unexpected;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.reservation_checkins
    WHERE (status IN ('requested','approved') AND (checked_in_at IS NOT NULL OR checked_out_at IS NOT NULL))
       OR (status = 'checked_in' AND (checked_in_at IS NULL OR checked_out_at IS NOT NULL))
       OR (status = 'checked_out' AND (checked_in_at IS NULL OR checked_out_at IS NULL))
  ) THEN
    RAISE EXCEPTION 'Check-in zaman damgalari tutarsiz. Otomatik duzeltme yapilmadi.';
  END IF;
  -- If a custom status CHECK exists, fail instead of silently weakening it.
  SELECT conname INTO unexpected
  FROM pg_constraint
  WHERE conrelid = 'public.reservation_checkins'::regclass
    AND contype = 'c'
    AND conname NOT IN ('reservation_checkins_status_check','checkin50_time_order')
    AND pg_get_constraintdef(oid) ILIKE '%status%'
  LIMIT 1;
  IF unexpected IS NOT NULL THEN
    RAISE EXCEPTION 'Bilinmeyen durum constrainti: %', unexpected;
  END IF;
END $$;
ALTER TABLE public.reservation_checkins
  DROP CONSTRAINT IF EXISTS reservation_checkins_status_check;
ALTER TABLE public.reservation_checkins
  DROP CONSTRAINT IF EXISTS checkin50_time_order;
ALTER TABLE public.reservation_checkins
  ADD CONSTRAINT reservation_checkins_status_check
  CHECK (status IN ('requested','approved','checked_in','checked_out'));
ALTER TABLE public.reservation_checkins
  ADD CONSTRAINT checkin50_time_order
  CHECK (
    (status IN ('requested','approved') AND checked_in_at IS NULL AND checked_out_at IS NULL)
    OR (status = 'checked_in' AND checked_in_at IS NOT NULL AND checked_out_at IS NULL)
    OR (status = 'checked_out' AND checked_in_at IS NOT NULL AND checked_out_at IS NOT NULL)
  );
COMMIT;
