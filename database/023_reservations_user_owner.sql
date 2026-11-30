-- NOVA STAY - 23. gelistirme
-- Yeni uye rezervasyonlarini hesabina baglar; eski misafir rezervasyonlarini KORUR.
-- E-posta eslesmesiyle eski rezervasyonlara otomatik sahip atamaz.

ALTER TABLE reservations
ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS reservations_user_history_idx
ON reservations (user_id, created_at DESC, id DESC);
