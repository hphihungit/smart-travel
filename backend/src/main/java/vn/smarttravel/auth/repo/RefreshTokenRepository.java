package vn.smarttravel.auth.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public class RefreshTokenRepository {

    private final JdbcClient jdbc;

    public RefreshTokenRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(long userId, String tokenHash, Instant expiresAt) {
        jdbc.sql("INSERT INTO refresh_token (user_id, token_hash, expires_at) VALUES (:u, :h, :e)")
            .param("u", userId).param("h", tokenHash).param("e", java.sql.Timestamp.from(expiresAt)).update();
    }

    /**
     * Thu hồi token còn hiệu lực một cách nguyên tử; trả về user_id nếu thu hồi được.
     * Hai request đồng thời với cùng một token thì chỉ một request thắng.
     */
    public Optional<Long> revokeActive(String tokenHash) {
        return jdbc.sql("""
                UPDATE refresh_token SET revoked_at = now()
                WHERE token_hash = :h AND revoked_at IS NULL AND expires_at > now()
                RETURNING user_id""")
            .param("h", tokenHash).query(Long.class).optional();
    }

    /** Dùng lại token đã thu hồi (nghi bị đánh cắp): thu hồi mọi token của user đó. */
    public void revokeAllIfReused(String tokenHash) {
        jdbc.sql("""
                UPDATE refresh_token SET revoked_at = now()
                WHERE revoked_at IS NULL AND user_id = (
                    SELECT user_id FROM refresh_token WHERE token_hash = :h AND revoked_at IS NOT NULL)""")
            .param("h", tokenHash).update();
    }
}
