ALTER TABLE app_user
    ADD COLUMN preview_plan VARCHAR(16) CHECK (preview_plan IN ('PLUS', 'PREMIUM')),
    ADD COLUMN preview_plan_expires_at TIMESTAMPTZ;
