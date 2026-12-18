BEGIN;

CREATE TABLE IF NOT EXISTS reservation_claim_codes (
    id BIGSERIAL PRIMARY KEY,

    reservation_id INTEGER NOT NULL
        REFERENCES reservations(id) ON DELETE CASCADE,

    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    code_hash CHAR(64) NOT NULL,

    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts BETWEEN 0 AND 5),

    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT reservation_claim_codes_unique
        UNIQUE (reservation_id, user_id),

    CONSTRAINT reservation_claim_codes_expiry_check
        CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_reservation_claim_expiry
ON reservation_claim_codes(expires_at);

COMMIT;