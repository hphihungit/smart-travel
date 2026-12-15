package vn.smarttravel.admin.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlace;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceRow;
import vn.smarttravel.admin.dto.AdminPlaceDtos.HoursForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.PriceForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.ValidPlace;
import vn.smarttravel.place.dto.PlaceDtos.AreaRef;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Đọc/ghi địa điểm cho admin (mọi trạng thái). Mọi giá trị người dùng đi qua tham số có tên. */
@Repository
public class AdminPlaceRepository {

    private final JdbcClient jdbc;

    public AdminPlaceRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record PageRows(List<AdminPlaceRow> items, long total) {}

    /** `q` khớp tên hoặc slug (không dấu, không phân biệt hoa thường; `%`/`_` hiểu theo nghĩa đen). */
    public PageRows list(String q, String status, int page, int size) {
        StringBuilder where = new StringBuilder(" WHERE true");
        Map<String, Object> params = new HashMap<>();
        if (q != null) {
            // Escape \ % _ sau khi bỏ dấu (như autocomplete) để ký tự đại diện trong q chỉ là chữ thường.
            String pattern = "('%' || replace(replace(replace(f_unaccent(:q), '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%')";
            where.append(" AND (f_unaccent(p.name) ILIKE " + pattern + " OR p.slug ILIKE " + pattern + ")");
            params.put("q", q);
        }
        if (status != null) {
            where.append(" AND p.status = :status");
            params.put("status", status);
        }
        params.put("limit", size);
        params.put("offset", (long) page * size);
        long[] total = {0};
        List<AdminPlaceRow> items = jdbc.sql("""
                SELECT p.id, p.slug, p.name, p.category, a.slug AS area_slug, a.name AS area_name, p.avg_rating,
                       p.review_count, p.status, p.updated_at, count(*) OVER () AS total
                FROM place p JOIN area a ON a.id = p.area_id""" + where
                + " ORDER BY p.updated_at DESC, p.id DESC LIMIT :limit OFFSET :offset")
            .params(params)
            .query((rs, i) -> {
                total[0] = rs.getLong("total");
                return new AdminPlaceRow(rs.getLong("id"), rs.getString("slug"), rs.getString("name"),
                    rs.getString("category"), new AreaRef(rs.getString("area_slug"), rs.getString("area_name")),
                    rs.getDouble("avg_rating"), rs.getInt("review_count"), rs.getString("status"),
                    rs.getTimestamp("updated_at").toInstant());
            }).list();
        if (items.isEmpty() && page > 0) {
            total[0] = jdbc.sql("SELECT count(*) FROM place p" + where).params(params).query(Long.class).single();
        }
        return new PageRows(items, total[0]);
    }

    public Optional<AdminPlace> findById(long id) {
        Optional<AdminPlace> base = jdbc.sql("""
                SELECT p.*, a.slug AS area_slug,
                       ARRAY(SELECT t.slug FROM place_tag pt JOIN tag t ON t.id = pt.tag_id
                             WHERE pt.place_id = p.id ORDER BY t.slug) AS tag_slugs
                FROM place p JOIN area a ON a.id = p.area_id WHERE p.id = :id""")
            .param("id", id)
            .query((rs, i) -> new AdminPlace(rs.getLong("id"), rs.getString("slug"), rs.getString("name"),
                rs.getString("category"), rs.getString("area_slug"), rs.getString("address"),
                rs.getDouble("lat"), rs.getDouble("lng"), rs.getString("description"),
                rs.getInt("avg_visit_minutes"), rs.getInt("price_level"), rs.getString("image_url"),
                rs.getString("image_credit"), rs.getBoolean("indoor"), strings(rs, "images"),
                strings(rs, "highlights"), strings(rs, "tips"), rs.getString("status"), strings(rs, "tag_slugs"),
                List.of(), List.of(), rs.getDouble("avg_rating"), rs.getInt("review_count"),
                rs.getTimestamp("updated_at").toInstant()))
            .optional();
        return base.map(p -> new AdminPlace(p.id(), p.slug(), p.name(), p.category(), p.areaSlug(), p.address(),
            p.lat(), p.lng(), p.description(), p.avgVisitMinutes(), p.priceLevel(), p.imageUrl(), p.imageCredit(),
            p.indoor(), p.images(), p.highlights(), p.tips(), p.status(), p.tagSlugs(), prices(id), hours(id),
            p.avgRating(), p.reviewCount(), p.updatedAt()));
    }

    private List<PriceForm> prices(long id) {
        return jdbc.sql("""
                SELECT price_type, label, min_vnd, max_vnd, surveyed_at FROM place_price
                WHERE place_id = :id ORDER BY id""")
            .param("id", id)
            .query((rs, i) -> new PriceForm(rs.getString("price_type"), rs.getString("label"),
                rs.getLong("min_vnd"), rs.getLong("max_vnd"), rs.getObject("surveyed_at", LocalDate.class).toString()))
            .list();
    }

    private List<HoursForm> hours(long id) {
        return jdbc.sql("SELECT dow, open_time, close_time FROM opening_hours WHERE place_id = :id ORDER BY dow")
            .param("id", id)
            .query((rs, i) -> new HoursForm(rs.getLong("dow"), hhmm(rs.getObject("open_time", LocalTime.class)),
                hhmm(rs.getObject("close_time", LocalTime.class))))
            .list();
    }

    public Set<String> areaSlugs() {
        return new HashSet<>(jdbc.sql("SELECT slug FROM area").query(String.class).list());
    }

    public Set<String> tagSlugs() {
        return new HashSet<>(jdbc.sql("SELECT slug FROM tag").query(String.class).list());
    }

    /** Có địa điểm khác (id khác `exceptId`) đang dùng slug này không. */
    public boolean slugTaken(String slug, Long exceptId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM place WHERE slug = :slug AND id <> :id)")
            .param("slug", slug).param("id", exceptId == null ? -1L : exceptId)
            .query(Boolean.class).single();
    }

    public long insert(ValidPlace p) {
        long id = jdbc.sql("""
                INSERT INTO place (slug, name, category, area_id, address, lat, lng, description, avg_visit_minutes,
                                   price_level, image_url, image_credit, status, indoor, images, highlights, tips)
                VALUES (:slug, :name, :category, (SELECT id FROM area WHERE slug = :area), :address, :lat, :lng,
                        :description, :visit, :level, :imageUrl, :imageCredit, :status, :indoor, :images,
                        :highlights, :tips)
                RETURNING id""")
            .params(columns(p))
            .query(Long.class).single();
        replaceChildren(id, p);
        return id;
    }

    /** @return false nếu không có địa điểm `id`. */
    public boolean update(long id, ValidPlace p) {
        Map<String, Object> params = columns(p);
        params.put("id", id);
        int n = jdbc.sql("""
                UPDATE place SET slug = :slug, name = :name, category = :category,
                    area_id = (SELECT id FROM area WHERE slug = :area), address = :address, lat = :lat, lng = :lng,
                    description = :description, avg_visit_minutes = :visit, price_level = :level,
                    image_url = :imageUrl, image_credit = :imageCredit, status = :status, indoor = :indoor,
                    images = :images, highlights = :highlights, tips = :tips, updated_at = now()
                WHERE id = :id""")
            .params(params)
            .update();
        if (n == 0) return false;
        replaceChildren(id, p);
        return true;
    }

    /**
     * Xoá địa điểm (review, giá, giờ, tag, chunk RAG xoá theo cascade). Xoá chunk trước: `RagIndexer` ghi chunk
     * (khoá dòng chunk rồi khoá chia sẻ dòng place qua khoá ngoại) — xoá place trước thì hai bên khoá ngược thứ tự.
     *
     * @return false nếu không có địa điểm `id`.
     */
    public boolean delete(long id) {
        jdbc.sql("DELETE FROM rag_chunk WHERE place_id = :id").param("id", id).update();
        return jdbc.sql("DELETE FROM place WHERE id = :id").param("id", id).update() > 0;
    }

    private void replaceChildren(long id, ValidPlace p) {
        jdbc.sql("DELETE FROM place_tag WHERE place_id = :id").param("id", id).update();
        if (!p.tagSlugs().isEmpty()) {
            jdbc.sql("INSERT INTO place_tag (place_id, tag_id) SELECT :id, id FROM tag WHERE slug IN (:tags)")
                .param("id", id).param("tags", p.tagSlugs()).update();
        }
        jdbc.sql("DELETE FROM place_price WHERE place_id = :id").param("id", id).update();
        for (PriceForm pr : p.prices()) {
            jdbc.sql("""
                    INSERT INTO place_price (place_id, price_type, label, min_vnd, max_vnd, surveyed_at)
                    VALUES (:id, :type, :label, :min, :max, :surveyed)""")
                .param("id", id).param("type", pr.type()).param("label", pr.label())
                .param("min", pr.minVnd()).param("max", pr.maxVnd())
                .param("surveyed", LocalDate.parse(pr.surveyedAt()))
                .update();
        }
        jdbc.sql("DELETE FROM opening_hours WHERE place_id = :id").param("id", id).update();
        for (HoursForm h : p.openingHours()) {
            jdbc.sql("INSERT INTO opening_hours (place_id, dow, open_time, close_time) VALUES (:id, :dow, :open, :close)")
                .param("id", id).param("dow", h.dow())
                .param("open", LocalTime.parse(h.open())).param("close", LocalTime.parse(h.close()))
                .update();
        }
    }

    private static Map<String, Object> columns(ValidPlace p) {
        Map<String, Object> m = new HashMap<>();
        m.put("slug", p.slug());
        m.put("name", p.name());
        m.put("category", p.category());
        m.put("area", p.areaSlug());
        m.put("lat", p.lat());
        m.put("lng", p.lng());
        m.put("visit", p.avgVisitMinutes());
        m.put("level", p.priceLevel());
        m.put("status", p.status());
        m.put("indoor", p.indoor());
        m.put("images", p.images().toArray(String[]::new));
        m.put("highlights", p.highlights().toArray(String[]::new));
        m.put("tips", p.tips().toArray(String[]::new));
        // null cần kiểu SQL rõ ràng
        m.put("address", new org.springframework.jdbc.core.SqlParameterValue(Types.VARCHAR, p.address()));
        m.put("description", new org.springframework.jdbc.core.SqlParameterValue(Types.VARCHAR, p.description()));
        m.put("imageUrl", new org.springframework.jdbc.core.SqlParameterValue(Types.VARCHAR, p.imageUrl()));
        m.put("imageCredit", new org.springframework.jdbc.core.SqlParameterValue(Types.VARCHAR, p.imageCredit()));
        return m;
    }

    private static List<String> strings(ResultSet rs, String col) throws SQLException {
        Array a = rs.getArray(col);
        return a == null ? List.of() : Arrays.asList((String[]) a.getArray());
    }

    private static String hhmm(LocalTime t) {
        return t == null ? null : String.format("%02d:%02d", t.getHour(), t.getMinute());
    }
}
