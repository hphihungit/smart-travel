package vn.smarttravel.admin.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.smarttravel.admin.dto.AdminDtos.AdminReviewDto;
import vn.smarttravel.admin.dto.AdminDtos.PlaceRef;
import vn.smarttravel.review.dto.ReviewDtos.Author;

import java.util.List;

/** Truy vấn review cho admin (mọi trạng thái). Ghi trạng thái dùng `ReviewRepository` (khoá + tính lại rating). */
@Repository
public class AdminReviewRepository {

    public enum Filter {
        /** Mọi review, mới nhất trước. */
        ALL("TRUE", "r.created_at DESC, r.id DESC"),
        /**
         * Hàng chờ duyệt: có báo cáo và admin chưa quyết định (`moderated_at` NULL — "Ẩn" của admin đặt mốc này,
         * "Hiện lại" xoá số báo cáo), kể cả review đã tự ẩn; nhiều báo cáo trước.
         */
        REPORTED("r.report_count > 0 AND r.moderated_at IS NULL", "r.report_count DESC, r.created_at DESC, r.id DESC"),
        HIDDEN("r.status = 'HIDDEN'", "r.created_at DESC, r.id DESC");

        final String where;
        final String orderBy;

        Filter(String where, String orderBy) {
            this.where = where;
            this.orderBy = orderBy;
        }
    }

    private final JdbcClient jdbc;

    public AdminReviewRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<AdminReviewDto> page(Filter f, long me, int limit, long offset) {
        return jdbc.sql("""
                SELECT r.id, r.rating, r.content, r.created_at, r.updated_at, r.status, r.report_count,
                       r.moderated_at IS NOT NULL AS moderated,
                       u.id AS author_id, u.display_name, r.user_id = :me AS mine,
                       p.id AS place_id, p.slug, p.name
                  FROM review r JOIN app_user u ON u.id = r.user_id JOIN place p ON p.id = r.place_id
                 WHERE\s""" + f.where + " ORDER BY " + f.orderBy + " LIMIT :limit OFFSET :offset")
            .param("me", me).param("limit", limit).param("offset", offset)
            .query((rs, i) -> new AdminReviewDto(rs.getLong("id"), rs.getInt("rating"), rs.getString("content"),
                new Author(rs.getLong("author_id"), rs.getString("display_name")),
                rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(),
                rs.getBoolean("mine"), rs.getString("status"), rs.getInt("report_count"), rs.getBoolean("moderated"),
                new PlaceRef(rs.getLong("place_id"), rs.getString("slug"), rs.getString("name"))))
            .list();
    }

    public long count(Filter f) {
        return jdbc.sql("SELECT count(*) FROM review r WHERE " + f.where).query(Long.class).single();
    }

    /** Admin quyết định ẩn: HIDDEN + mốc đã xử lý (giữ `moderated_at` cũ nếu đã có). */
    public void hide(long id) {
        jdbc.sql("UPDATE review SET status = 'HIDDEN', moderated_at = COALESCE(moderated_at, now()) WHERE id = :id")
            .param("id", id).update();
    }

    /** Admin hiện lại: VISIBLE, `report_count` về 0 (giữ dòng review_report), xoá mốc đã xử lý. */
    public void unhide(long id) {
        jdbc.sql("UPDATE review SET status = 'VISIBLE', report_count = 0, moderated_at = NULL WHERE id = :id")
            .param("id", id).update();
    }
}
