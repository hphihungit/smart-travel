package vn.smarttravel.admin.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.smarttravel.admin.dto.AdminDtos.AdminUserDto;

import java.util.List;

/** User và số liệu cho khu quản trị. */
@Repository
public class AdminUserRepository {

    /**
     * Tìm theo email hoặc tên (bỏ dấu, không phân biệt hoa thường). Dùng `strpos` thay LIKE để `%`/`_` trong q
     * chỉ là chữ thường. q rỗng → khớp tất cả.
     */
    private static final String MATCH = """
        (:q = '' OR strpos(lower(u.email), lower(:q)) > 0
                 OR strpos(lower(f_unaccent(u.display_name)), lower(f_unaccent(:q))) > 0)""";

    private final JdbcClient jdbc;

    public AdminUserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<AdminUserDto> page(String q, int limit, long offset) {
        return jdbc.sql("SELECT u.id, u.email, u.display_name, u.role, u.locked, u.created_at FROM app_user u WHERE "
                + MATCH + " ORDER BY u.created_at DESC, u.id DESC LIMIT :limit OFFSET :offset")
            .param("q", q).param("limit", limit).param("offset", offset)
            .query((rs, i) -> new AdminUserDto(rs.getLong("id"), rs.getString("email"), rs.getString("display_name"),
                rs.getString("role"), rs.getBoolean("locked"), rs.getTimestamp("created_at").toInstant()))
            .list();
    }

    public long count(String q) {
        return jdbc.sql("SELECT count(*) FROM app_user u WHERE " + MATCH).param("q", q).query(Long.class).single();
    }

    /** false nếu không có user này. */
    public boolean setLocked(long id, boolean locked) {
        return jdbc.sql("UPDATE app_user SET locked = :l WHERE id = :id").param("id", id).param("l", locked)
            .update() == 1;
    }

    /** Thu hồi mọi refresh token còn hiệu lực của user (khoá tài khoản → các thiết bị không refresh được nữa). */
    public void revokeRefreshTokens(long userId) {
        jdbc.sql("UPDATE refresh_token SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL")
            .param("u", userId).update();
    }

    public record Counts(long places, long users, long reviews, long itineraries, long chats7d) {}

    /** Đếm cho dashboard. `chats7d` = số câu hỏi (tin USER) trong 7 ngày gần nhất. */
    public Counts counts() {
        return jdbc.sql("""
                SELECT (SELECT count(*) FROM place)         AS places,
                       (SELECT count(*) FROM app_user)      AS users,
                       (SELECT count(*) FROM review)        AS reviews,
                       (SELECT count(*) FROM itinerary)     AS itineraries,
                       (SELECT count(*) FROM chat_message
                         WHERE role = 'USER' AND created_at >= now() - interval '7 days') AS chats7d""")
            .query((rs, i) -> new Counts(rs.getLong("places"), rs.getLong("users"), rs.getLong("reviews"),
                rs.getLong("itineraries"), rs.getLong("chats7d")))
            .single();
    }
}
