-- Persist accepted signed-in chat questions so hourly usage survives backend restarts.
CREATE TABLE chat_quota_event (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_quota_event_user_created ON chat_quota_event (user_id, created_at);

-- Carry over recent questions already saved in chat history when this migration runs.
INSERT INTO chat_quota_event (user_id, created_at)
SELECT s.user_id, m.created_at
FROM chat_message m
JOIN chat_session s ON s.id = m.session_id
WHERE s.user_id IS NOT NULL
  AND m.role = 'USER'
  AND m.created_at > now() - interval '1 hour';
