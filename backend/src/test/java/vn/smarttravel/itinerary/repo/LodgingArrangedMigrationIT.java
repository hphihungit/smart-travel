package vn.smarttravel.itinerary.repo;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import vn.smarttravel.FixedClockTestConfiguration;
import vn.smarttravel.TestcontainersConfiguration;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V14: lộ trình AI nhiều ngày đã lưu với lodging NONE (trước bản này = người dùng chọn "Không cần chỗ ở") được ghi
 * thêm {@code prearranged LODGING} để không hiện cảnh báo "chưa gồm lưu trú" khi sửa. Flyway đã chạy V14 lúc khởi động
 * (bảng rỗng), nên test chạy lại đúng câu lệnh của file trên dữ liệu kiểu cũ.
 */
@Import({TestcontainersConfiguration.class, FixedClockTestConfiguration.class})
@SpringBootTest
class LodgingArrangedMigrationIT {

    @Autowired JdbcClient jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.sql("DELETE FROM app_user WHERE email = 'it-v14@example.com'").update(); // cascade itinerary
    }

    @Test
    void addsLodgingOnlyToMultiDayAiPlansWithNone() throws Exception {
        long user = jdbc.sql("INSERT INTO app_user (email, password_hash, display_name) VALUES"
                + " ('it-v14@example.com', 'x', 'V14') RETURNING id").query(Long.class).single();
        Map<String, Long> ids = new LinkedHashMap<>();
        ids.put("none", insert(user, "AI", 3, "{\"request\":{\"lodging\":{\"mode\":\"NONE\"}}}"));
        ids.put("meals", insert(user, "AI", 3,
                "{\"request\":{\"lodging\":{\"mode\":\"NONE\"},\"prearranged\":[\"MEALS\"]}}"));
        ids.put("nullList", insert(user, "AI", 3,
                "{\"request\":{\"lodging\":{\"mode\":\"NONE\"},\"prearranged\":null},\"days\":[1]}"));
        ids.put("already", insert(user, "AI", 3,
                "{\"request\":{\"lodging\":{\"mode\":\"NONE\"},\"prearranged\":[\"LODGING\"]}}"));
        ids.put("oneDay", insert(user, "AI", 1, "{\"request\":{\"lodging\":{\"mode\":\"NONE\"}}}"));
        ids.put("manual", insert(user, "MANUAL", 3, "{\"request\":{\"lodging\":{\"mode\":\"NONE\"}}}"));
        ids.put("place", insert(user, "AI", 3, "{\"request\":{\"lodging\":{\"mode\":\"PLACE\",\"placeId\":15}}}"));

        String sql = new ClassPathResource("db/migration/V14__itinerary_lodging_arranged.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(jdbc.sql(sql).update()).isEqualTo(3);

        assertThat(prearranged(ids.get("none"))).isEqualTo("[\"LODGING\"]");
        assertThat(prearranged(ids.get("meals"))).isEqualTo("[\"MEALS\", \"LODGING\"]");
        assertThat(prearranged(ids.get("nullList"))).isEqualTo("[\"LODGING\"]");
        assertThat(jdbc.sql("SELECT plan->>'days' FROM itinerary WHERE id = :id").param("id", ids.get("nullList"))
                .query(String.class).single()).isEqualTo("[1]");
        assertThat(prearranged(ids.get("already"))).isEqualTo("[\"LODGING\"]");
        for (String untouched : new String[] {"oneDay", "manual", "place"}) {
            assertThat(prearranged(ids.get(untouched))).as(untouched).isNull();
        }
        // Chạy lại không đổi gì
        assertThat(jdbc.sql(sql).update()).isZero();
    }

    private long insert(long user, String mode, int days, String plan) {
        return jdbc.sql("INSERT INTO itinerary (user_id, title, mode, start_date, days, budget_vnd, plan)"
                        + " VALUES (:u, 't', :m, DATE '2026-12-01', :d, 0, CAST(:p AS jsonb)) RETURNING id")
                .param("u", user).param("m", mode).param("d", days).param("p", plan).query(Long.class).single();
    }

    private String prearranged(long id) {
        return jdbc.sql("SELECT plan->'request'->>'prearranged' FROM itinerary WHERE id = :id").param("id", id)
                .query(String.class).optional().orElse(null);
    }
}
