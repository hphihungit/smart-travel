CREATE TABLE user_favorite_place (
    user_id    BIGINT NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    place_id   BIGINT NOT NULL REFERENCES place (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, place_id)
);
CREATE INDEX idx_user_favorite_place_recent ON user_favorite_place (user_id, created_at DESC);
