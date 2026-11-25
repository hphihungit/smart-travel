package vn.smarttravel.itinerary.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.ItinerarySummary;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/** Bảng {@code itinerary}: TripPlan lưu nguyên khối dạng jsonb (docs/TECH.md). */
@Repository
public class SavedItineraryRepository {

    /** Một dòng đầy đủ; {@code planJson} là TripPlan đã tính lại khi lưu. */
    public record Row(long id, long userId, String title, String mode, int version, String shareToken,
                      java.time.Instant createdAt, java.time.Instant updatedAt, String planJson) {}

    private final JdbcClient jdbc;

    public SavedItineraryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public long countByUser(long userId) {
        return jdbc.sql("SELECT count(*) FROM itinerary WHERE user_id = :u").param("u", userId)
            .query(Long.class).single();
    }

    /**
     * Khoá dòng user trong transaction để hai lần lưu song song không cùng lọt qua giới hạn số lộ trình.
     * Trả false khi user không còn (token còn hạn của tài khoản đã xoá).
     */
    public boolean lockUser(long userId) {
        return jdbc.sql("SELECT id FROM app_user WHERE id = :u FOR UPDATE").param("u", userId).query(Long.class)
            .optional().isPresent();
    }

    public long insert(long userId, String title, String mode, LocalDate startDate, int days, long budgetVnd,
                       String planJson) {
        return jdbc.sql("""
                INSERT INTO itinerary (user_id, title, mode, start_date, days, budget_vnd, plan)
                VALUES (:u, :title, :mode, :start, :days, :budget, CAST(:plan AS jsonb))
                RETURNING id""")
            .param("u", userId).param("title", title).param("mode", mode).param("start", startDate)
            .param("days", days).param("budget", budgetVnd).param("plan", planJson)
            .query(Long.class).single();
    }

    public Optional<Row> findById(long id) {
        return jdbc.sql("""
                SELECT id, user_id, title, mode, version, share_token, created_at, updated_at, plan::text AS plan
                  FROM itinerary WHERE id = :id""")
            .param("id", id)
            .query((rs, i) -> new Row(rs.getLong("id"), rs.getLong("user_id"), rs.getString("title"),
                rs.getString("mode"), rs.getInt("version"), rs.getString("share_token"),
                rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(),
                rs.getString("plan")))
            .optional();
    }

    /** Mới sửa trước. Ảnh bìa = ảnh của điểm tham quan đầu tiên có ảnh, không có thì ảnh khách sạn. */
    public List<ItinerarySummary> listByUser(long userId) {
        return jdbc.sql("""
                SELECT id, title, mode, start_date, days, updated_at, share_token IS NOT NULL AS shared,
                       COALESCE((plan #>> '{totals,grand}')::bigint, 0) AS grand,
                       COALESCE(
                         jsonb_path_query_first(plan,
                           '$.days[*].items[*] ? (@.type == "VISIT" && @.place.imageUrl != null).place.imageUrl') #>> '{}',
                         plan #>> '{hotel,imageUrl}') AS cover
                  FROM itinerary WHERE user_id = :u
                 ORDER BY updated_at DESC, id DESC""")
            .param("u", userId)
            .query((rs, i) -> new ItinerarySummary(rs.getLong("id"), rs.getString("title"), rs.getString("mode"),
                rs.getObject("start_date", LocalDate.class), rs.getInt("days"), rs.getLong("grand"),
                rs.getString("cover"), rs.getBoolean("shared"), rs.getTimestamp("updated_at").toInstant()))
            .list();
    }
}
