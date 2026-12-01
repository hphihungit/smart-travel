ALTER TABLE app_user
    ADD COLUMN plan VARCHAR(16) NOT NULL DEFAULT 'FREE' CHECK (plan IN ('FREE', 'PLUS', 'PREMIUM')),
    ADD COLUMN plan_expires_at TIMESTAMPTZ;

CREATE TABLE payment_order (
    id BIGSERIAL PRIMARY KEY,
    order_ref VARCHAR(64) NOT NULL UNIQUE,
    user_id BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    plan VARCHAR(16) NOT NULL CHECK (plan IN ('PLUS', 'PREMIUM')),
    provider VARCHAR(16) NOT NULL CHECK (provider IN ('VNPAY', 'MOMO')),
    amount_vnd BIGINT NOT NULL CHECK (amount_vnd > 0),
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),
    provider_transaction_id VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ
);
CREATE INDEX idx_payment_order_user ON payment_order(user_id, created_at DESC);
