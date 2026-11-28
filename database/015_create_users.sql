-- NOVA STAY - 15. gelistirme: kullanici hesaplari
-- Bu betik mevcut oda/rezervasyon tablolarini silmez.

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'user',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'))
);

-- E-posta adresi buyuk/kucuk harf farki olmadan benzersiz olsun.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_lower
ON users (LOWER(email));
