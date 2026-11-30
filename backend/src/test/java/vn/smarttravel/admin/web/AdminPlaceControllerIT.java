package vn.smarttravel.admin.web;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;
import vn.smarttravel.FixedClockTestConfiguration;
import vn.smarttravel.TestcontainersConfiguration;
import vn.smarttravel.ai.rag.RagIndexer;
import vn.smarttravel.auth.repo.UserRepository;
import vn.smarttravel.auth.service.TokenService;
import vn.smarttravel.place.seed.SeedService;
import vn.smarttravel.place.service.StatsService;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Admin địa điểm (D16, PRD US7.1). Clock cố định 2026-11-16. */
@Import({TestcontainersConfiguration.class, FixedClockTestConfiguration.class})
@SpringBootTest
@AutoConfigureMockMvc
class AdminPlaceControllerIT {

    private static final String BASE = "/api/v1/admin/places";

    @Autowired MockMvc mvc;
    @Autowired SeedService seed;
    @Autowired JdbcClient jdbc;
    @Autowired UserRepository users;
    @Autowired TokenService tokens;
    @Autowired RagIndexer indexer;
    @Autowired StatsService stats;
    @Autowired ObjectMapper mapper;

    String admin;

    @BeforeEach
    void load() throws Exception {
        seed.load();
        stats.invalidate();
        admin = user("ADMIN");
    }

    @AfterEach
    void cleanUp() throws Exception {
        indexer.awaitIdle();
        jdbc.sql("DELETE FROM rag_chunk").update();
        jdbc.sql("DELETE FROM place").update();
        jdbc.sql("DELETE FROM area").update();
        jdbc.sql("DELETE FROM tag").update();
        jdbc.sql("DELETE FROM app_user WHERE email LIKE 'ad-%'").update();
    }

    // ---------- quyền ----------

    @Test
    void requiresAdmin() throws Exception {
        String userToken = user("USER");
        long id = placeId("ba-na-hills");
        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(auth(get(BASE), userToken)).andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(auth(get(BASE + "/" + id), userToken)).andExpect(status().isForbidden());
        mvc.perform(json(post(BASE), userToken, form("moi-1", "PUBLISHED"))).andExpect(status().isForbidden());
        mvc.perform(json(put(BASE + "/" + id), userToken, form("ba-na-hills", "DRAFT"))).andExpect(status().isForbidden());
        mvc.perform(auth(delete(BASE + "/" + id), userToken)).andExpect(status().isForbidden());
        assertThat(count("place WHERE slug = 'moi-1'")).isZero();
        assertThat(jdbc.sql("SELECT status FROM place WHERE id = :id").param("id", id).query(String.class).single())
            .isEqualTo("PUBLISHED");
    }

    // ---------- danh sách ----------

    @Test
    void listsAllStatusesWithSearchAndFilter() throws Exception {
        create(form("quan-nhap", "DRAFT")).andExpect(status().isCreated());
        int total = (int) count("place");

        mvc.perform(auth(get(BASE), admin))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(total))
            .andExpect(jsonPath("$.size").value(20))
            // mới sửa lên đầu
            .andExpect(jsonPath("$.items[0].slug").value("quan-nhap"))
            .andExpect(jsonPath("$.items[0].status").value("DRAFT"))
            .andExpect(jsonPath("$.items[0].area.slug").value("hai-chau"));

        mvc.perform(auth(get(BASE).param("status", "DRAFT"), admin))
            .andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.items[0].slug").value("quan-nhap"));
        mvc.perform(auth(get(BASE).param("status", "PUBLISHED"), admin))
            .andExpect(jsonPath("$.total").value(total - 1));

        // không dấu + không phân biệt hoa thường; khớp cả slug
        mvc.perform(auth(get(BASE).param("q", "BA NA"), admin))
            .andExpect(jsonPath("$.items[*].slug", hasItem("ba-na-hills")));
        mvc.perform(auth(get(BASE).param("q", "Bà Nà"), admin))
            .andExpect(jsonPath("$.items[*].slug", hasItem("ba-na-hills")));
        mvc.perform(auth(get(BASE).param("q", "na-hills"), admin))
            .andExpect(jsonPath("$.items[*].slug", hasItem("ba-na-hills")));
        // % và _ là chữ thường, không phải ký tự đại diện
        mvc.perform(auth(get(BASE).param("q", "%"), admin)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(auth(get(BASE).param("q", "_"), admin)).andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void listRejectsBadParams() throws Exception {
        mvc.perform(auth(get(BASE).param("status", "HIDDEN"), admin)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("status"));
        mvc.perform(auth(get(BASE).param("page", "-1"), admin)).andExpect(status().isBadRequest());
        mvc.perform(auth(get(BASE).param("q", "a".repeat(101)), admin)).andExpect(status().isBadRequest());
        mvc.perform(auth(get(BASE).param("q", "ba\u0000na"), admin)).andExpect(status().isBadRequest());
    }

    // ---------- tạo / sửa / xoá ----------

    @Test
    void createDraftThenPublish() throws Exception {
        Map<String, Object> f = form("quan-moi", "DRAFT");
        String body = create(f)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.slug").value("quan-moi"))
            .andExpect(jsonPath("$.name").value("Quán Mới Đà Nẵng"))
            .andExpect(jsonPath("$.areaSlug").value("hai-chau"))
            .andExpect(jsonPath("$.status").value("DRAFT"))
            .andExpect(jsonPath("$.tagSlugs", containsInAnyOrder("am-thuc", "gia-dinh")))
            .andExpect(jsonPath("$.prices", hasSize(2)))
            .andExpect(jsonPath("$.prices[0].label").value("Bún chả cá"))
            .andExpect(jsonPath("$.prices[0].surveyedAt").value("2026-11-10"))
            .andExpect(jsonPath("$.openingHours", hasSize(7)))
            .andExpect(jsonPath("$.openingHours[6].dow").value(7))
            .andExpect(jsonPath("$.openingHours[6].open").value("06:30"))
            .andExpect(jsonPath("$.openingHours[6].close").value("01:00"))
            .andExpect(jsonPath("$.highlights", hasSize(1)))
            .andExpect(jsonPath("$.avgRating").value(0.0))
            .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        // DRAFT: không hiện công khai, không có chunk RAG
        mvc.perform(get("/api/v1/places/quan-moi")).andExpect(status().isNotFound());
        indexer.awaitIdle();
        assertThat(count("rag_chunk WHERE place_id = " + id)).isZero();
        long publicBefore = publicPlaces();

        f.put("status", "PUBLISHED");
        mvc.perform(json(put(BASE + "/" + id), admin, f)).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("PUBLISHED"));
        mvc.perform(get("/api/v1/places/quan-moi")).andExpect(status().isOk())
            .andExpect(jsonPath("$.prices", hasSize(2)))
            .andExpect(jsonPath("$.priceFrom").value(35000))
            .andExpect(jsonPath("$.tags", hasItems("am-thuc", "gia-dinh")));
        // sau commit: reindex nền tạo chunk + embed (ai-fake); số liệu trang chủ tính lại
        indexer.awaitIdle();
        assertThat(count("rag_chunk WHERE place_id = " + id + " AND source_key LIKE 'PLACE:%' AND embedding IS NOT NULL"))
            .isEqualTo(1);
        assertThat(publicPlaces()).isEqualTo(publicBefore + 1);

        // về DRAFT → chunk bị xoá, trang công khai 404
        f.put("status", "DRAFT");
        mvc.perform(json(put(BASE + "/" + id), admin, f)).andExpect(status().isOk());
        indexer.awaitIdle();
        assertThat(count("rag_chunk WHERE place_id = " + id)).isZero();
        mvc.perform(get("/api/v1/places/quan-moi")).andExpect(status().isNotFound());
        assertThat(publicPlaces()).isEqualTo(publicBefore);
    }

    @Test
    void updateReplacesChildrenAndReindexesContent() throws Exception {
        long id = placeId("ba-na-hills");
        indexer.reindexAll();
        String before = chunk(id);

        String current = mvc.perform(auth(get(BASE + "/" + id), admin)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        Map<String, Object> f = mapper.readValue(current, Map.class);
        f.put("description", "Mô tả mới do admin viết.");
        f.put("prices", List.of(price("TICKET_ADULT", "Vé cáp treo", 950000, 950000)));
        f.put("openingHours", List.of(hours(1, "08:00", "17:00")));
        f.put("tagSlugs", List.of("thien-nhien"));
        mvc.perform(json(put(BASE + "/" + id), admin, f)).andExpect(status().isOk())
            .andExpect(jsonPath("$.prices", hasSize(1)))
            .andExpect(jsonPath("$.openingHours", hasSize(1)))
            .andExpect(jsonPath("$.tagSlugs", containsInAnyOrder("thien-nhien")));
        assertThat(count("place_price WHERE place_id = " + id)).isEqualTo(1);
        assertThat(count("opening_hours WHERE place_id = " + id)).isEqualTo(1);

        indexer.awaitIdle();
        String after = chunk(id);
        assertThat(after).isNotEqualTo(before).contains("Mô tả mới do admin viết.").contains("950.000");
        assertThat(count("rag_chunk WHERE place_id = " + id + " AND embedding IS NULL")).isZero();
        // giữ nguyên số liệu review (do review tính)
        mvc.perform(auth(get(BASE + "/" + id), admin)).andExpect(jsonPath("$.reviewCount").value(0));
    }

    @Test
    void rejectsInvalidFormWithFieldErrors() throws Exception {
        Map<String, Object> f = form("Sai Slug", "PUBLISHED");
        f.put("name", "  ");
        f.put("category", "BAR");
        f.put("areaSlug", "khong-co");
        f.put("lat", 108.2);
        f.put("avgVisitMinutes", 0);
        f.put("priceLevel", 5);
        f.put("imageUrl", "javascript:alert(1)");
        f.put("tagSlugs", List.of("am-thuc", "am-thuc", "khong-co"));
        f.put("prices", List.of(price("TICKET_ADULT", "Vé", 200, 100),
            Map.of("type", "X", "label", "", "minVnd", -1, "maxVnd", 2_000_000_000L, "surveyedAt", "2026-11-17")));
        f.put("openingHours", List.of(hours(1, "08:00", "08:00"), hours(1, "8:00", "25:00"), hours(9, "08:00", "17:00")));
        f.put("status", "HIDDEN");
        String body = create(f).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
            .andReturn().getResponse().getContentAsString();
        List<String> fields = JsonPath.read(body, "$.errors[*].field");
        assertThat(fields).contains("slug", "name", "category", "areaSlug", "lat", "avgVisitMinutes", "priceLevel",
            "imageUrl", "tagSlugs", "status", "prices[0].maxVnd", "prices[1].type", "prices[1].label",
            "prices[1].minVnd", "prices[1].maxVnd", "prices[1].surveyedAt", "openingHours[0].close",
            "openingHours[1].dow", "openingHours[1].open", "openingHours[1].close", "openingHours[2].dow");
        assertThat(count("place WHERE slug = 'sai-slug'")).isZero();

        // slug dành riêng, NaN, thiếu body
        Map<String, Object> g = form("autocomplete", "DRAFT");
        create(g).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("slug"));
        mvc.perform(auth(post(BASE), admin).contentType(MediaType.APPLICATION_JSON).content("{\"lat\": \"abc\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(auth(post(BASE), admin).contentType(MediaType.APPLICATION_JSON).content("null"))
            .andExpect(status().isBadRequest());

        // số vượt int: vẫn là lỗi theo trường (trước: lỗi đọc JSON chung, không có errors[] → form chỉ báo "Chưa lưu được")
        Map<String, Object> big = form("so-lon", "DRAFT");
        big.put("avgVisitMinutes", 99_999_999_999L);
        big.put("priceLevel", 99_999_999_999L);
        big.put("openingHours", List.of(Map.of("dow", 99_999_999_999L, "open", "08:00", "close", "17:00")));
        String bigBody = create(big).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
            .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<String>>read(bigBody, "$.errors[*].field"))
            .contains("avgVisitMinutes", "priceLevel", "openingHours[0].dow");
    }

    @Test
    void slugMustBeUnique() throws Exception {
        create(form("ba-na-hills", "DRAFT")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("slug"))
            .andExpect(jsonPath("$.errors[0].message").value("Slug đã được dùng cho địa điểm khác"));
        long id = id(create(form("quan-a", "DRAFT")));
        // sửa giữ nguyên slug của chính nó: được; đổi sang slug của địa điểm khác: không
        mvc.perform(json(put(BASE + "/" + id), admin, form("quan-a", "DRAFT"))).andExpect(status().isOk());
        mvc.perform(json(put(BASE + "/" + id), admin, form("ba-na-hills", "DRAFT"))).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("slug"));
        // đổi slug → trang công khai theo slug mới
        mvc.perform(json(put(BASE + "/" + id), admin, form("quan-b", "PUBLISHED"))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/places/quan-b")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/places/quan-a")).andExpect(status().isNotFound());
    }

    @Test
    void notFoundAndDelete() throws Exception {
        mvc.perform(auth(get(BASE + "/999999"), admin)).andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(json(put(BASE + "/999999"), admin, form("khong-co", "DRAFT"))).andExpect(status().isNotFound());
        mvc.perform(auth(delete(BASE + "/999999"), admin)).andExpect(status().isNotFound());
        mvc.perform(auth(get(BASE + "/abc"), admin)).andExpect(status().isBadRequest());

        long id = placeId("ba-na-hills");
        indexer.reindexAll();
        assertThat(count("rag_chunk WHERE place_id = " + id)).isPositive();
        long publicBefore = publicPlaces();
        mvc.perform(auth(delete(BASE + "/" + id), admin)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/places/ba-na-hills")).andExpect(status().isNotFound());
        mvc.perform(auth(get(BASE + "/" + id), admin)).andExpect(status().isNotFound());
        indexer.awaitIdle();
        assertThat(count("rag_chunk WHERE place_id = " + id)).isZero();
        assertThat(publicPlaces()).isEqualTo(publicBefore - 1);
    }

    // ---------- tiện ích ----------

    private Map<String, Object> form(String slug, String status) {
        Map<String, Object> f = new HashMap<>();
        f.put("slug", slug);
        f.put("name", "  Quán Mới Đà Nẵng ");
        f.put("category", "FOOD");
        f.put("areaSlug", "hai-chau");
        f.put("address", "12 Bạch Đằng");
        f.put("lat", 16.07);
        f.put("lng", 108.22);
        f.put("description", "Quán bún chả cá.\r\nMở sớm.");
        f.put("avgVisitMinutes", 45);
        f.put("priceLevel", 1);
        f.put("imageUrl", null);
        f.put("indoor", true);
        f.put("images", List.of());
        f.put("highlights", List.of("Bún chả cá ngon", "  "));
        f.put("tips", List.of());
        f.put("status", status);
        f.put("tagSlugs", List.of("am-thuc", "gia-dinh"));
        f.put("prices", List.of(price("MEAL_PER_PERSON", "Bún chả cá", 35000, 50000),
            price("SERVICE", "Gửi xe", 5000, 5000)));
        List<Map<String, Object>> h = new ArrayList<>();
        for (int d = 7; d >= 1; d--) h.add(hours(d, "06:30", d == 7 ? "01:00" : "21:00"));
        f.put("openingHours", h);
        return f;
    }

    private static Map<String, Object> price(String type, String label, long min, long max) {
        return Map.of("type", type, "label", label, "minVnd", min, "maxVnd", max, "surveyedAt", "2026-11-10");
    }

    private static Map<String, Object> hours(int dow, String open, String close) {
        return Map.of("dow", dow, "open", open, "close", close);
    }

    private ResultActions create(Map<String, Object> f) throws Exception {
        return mvc.perform(json(post(BASE), admin, f));
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String token, Object body) {
        return auth(b, token).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(body));
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder b, String token) {
        return b.header("Authorization", "Bearer " + token);
    }

    private static long id(ResultActions r) throws Exception {
        return ((Number) JsonPath.read(r.andReturn().getResponse().getContentAsString(), "$.id")).longValue();
    }

    private String user(String role) {
        var u = users.insert("ad-" + UUID.randomUUID() + "@example.com", "x", "Admin thử", role);
        return tokens.issueAccessToken(u);
    }

    private long placeId(String slug) {
        return jdbc.sql("SELECT id FROM place WHERE slug = :s").param("s", slug).query(Long.class).single();
    }

    private long count(String fromWhere) {
        return jdbc.sql("SELECT count(*) FROM " + fromWhere).query(Long.class).single();
    }

    private String chunk(long placeId) {
        return jdbc.sql("SELECT content FROM rag_chunk WHERE source_key = :k").param("k", "PLACE:" + placeId + ":1")
            .query(String.class).single();
    }

    private long publicPlaces() throws Exception {
        String body = mvc.perform(get("/api/v1/stats/public")).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.places")).longValue();
    }
}
