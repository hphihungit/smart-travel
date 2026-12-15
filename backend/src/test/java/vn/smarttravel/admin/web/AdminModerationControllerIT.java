package vn.smarttravel.admin.web;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.smarttravel.FixedClockTestConfiguration;
import vn.smarttravel.TestcontainersConfiguration;
import vn.smarttravel.ai.rag.RagIndexer;
import vn.smarttravel.auth.repo.UserRepository;
import vn.smarttravel.auth.repo.UserRepository.UserRow;
import vn.smarttravel.auth.service.TokenService;
import vn.smarttravel.place.seed.SeedService;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Admin D17: review (lọc, ẩn/hiện), user (tìm, khoá), dashboard, reindex. */
@Import({TestcontainersConfiguration.class, FixedClockTestConfiguration.class})
@SpringBootTest
@AutoConfigureMockMvc
class AdminModerationControllerIT {

    private static final String GOOD = "Cảnh đẹp, đáng để ghé thăm";
    private static final String PASSWORD = "Matkhau-123";
    private static final String ORIGIN = "http://localhost:5173";
    private static final AtomicInteger IP = new AtomicInteger(1);

    @Autowired MockMvc mvc;
    @Autowired SeedService seed;
    @Autowired JdbcClient jdbc;
    @Autowired UserRepository users;
    @Autowired TokenService tokens;
    @Autowired PasswordEncoder encoder;
    @Autowired RagIndexer indexer;

    long baNa;
    UserRow adminRow;
    String admin;

    @BeforeEach
    void load() {
        seed.load();
        baNa = jdbc.sql("SELECT id FROM place WHERE slug = 'ba-na-hills'").query(Long.class).single();
        adminRow = users.insert("adm-" + UUID.randomUUID() + "@example.com", "x", "Quản trị", "ADMIN");
        admin = tokens.issueAccessToken(adminRow);
    }

    @AfterEach
    void cleanUp() throws Exception {
        indexer.awaitIdle();
        jdbc.sql("DELETE FROM chat_session WHERE title = 'adm-test'").update();
        jdbc.sql("DELETE FROM place").update();
        jdbc.sql("DELETE FROM area").update();
        jdbc.sql("DELETE FROM tag").update();
        jdbc.sql("DELETE FROM rag_chunk").update();
        jdbc.sql("DELETE FROM app_user WHERE email LIKE 'adm-%'").update();
    }

    // ---------- quyền ----------

    @Test
    void onlyAdminCanUseAdminEndpoints() throws Exception {
        String user = tokens.issueAccessToken(newUser("Thường"));
        List<MockHttpServletRequestBuilder> calls = List.of(get("/api/v1/admin/stats"),
            get("/api/v1/admin/reviews"), post("/api/v1/admin/reviews/1/hide"), post("/api/v1/admin/reviews/1/unhide"),
            get("/api/v1/admin/users"), patch("/api/v1/admin/users/1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"locked\":true}"), post("/api/v1/admin/ai/reindex"));
        for (MockHttpServletRequestBuilder c : calls) {
            mvc.perform(c).andExpect(status().isUnauthorized());
            mvc.perform(bearer(c, user)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    // ---------- review ----------

    @Test
    void listFiltersReportedAndHidden() throws Exception {
        long hidden = review(newUser("An"), 1);
        report(hidden, 3);
        long reported = review(newUser("Bình"), 2);
        report(reported, 1);
        long clean = review(newUser("Chi"), 5);

        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(2))
            .andExpect(jsonPath("$.size").value(20))
            .andExpect(jsonPath("$.items[*].id").value(contains((int) hidden, (int) reported)))
            .andExpect(jsonPath("$.items[0].status").value("HIDDEN"))
            .andExpect(jsonPath("$.items[0].reportCount").value(3))
            .andExpect(jsonPath("$.items[0].place.slug").value("ba-na-hills"))
            .andExpect(jsonPath("$.items[0].place.name").isString())
            .andExpect(jsonPath("$.items[0].author.displayName").value("An"))
            .andExpect(jsonPath("$.items[0].content").value(GOOD))
            .andExpect(jsonPath("$.items[1].status").value("VISIBLE"));
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=HIDDEN"), admin))
            .andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.items[0].id").value(hidden));
        mvc.perform(bearer(get("/api/v1/admin/reviews"), admin))
            .andExpect(jsonPath("$.total").value(3))
            .andExpect(jsonPath("$.items[*].id").value(contains((int) clean, (int) reported, (int) hidden)));
    }

    @Test
    void invalidParamsAre400() throws Exception {
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=all"), admin)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
            .andExpect(jsonPath("$.errors[0].field").value("filter"));
        mvc.perform(bearer(get("/api/v1/admin/reviews?page=-1"), admin)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("page"));
        mvc.perform(bearer(get("/api/v1/admin/users?q=" + "a".repeat(101)), admin)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("q"));
        mvc.perform(bearer(get("/api/v1/admin/users").param("q", "a" + (char) 1 + "b"), admin)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("q"));
    }

    @Test
    void hideRemovesFromPublicRatingAndRag() throws Exception {
        long a = review(newUser("An"), 5);
        review(newUser("Bình"), 1);
        assertRating("3.00", 2);
        indexer.awaitIdle();
        assertThat(reviewsChunk()).contains("(5/5)");

        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/hide"), admin)).andExpect(status().isNoContent());
        assertThat(reviewStatus(a)).isEqualTo("HIDDEN");
        assertRating("1.00", 1);
        mvc.perform(get("/api/v1/places/" + baNa + "/reviews"))
            .andExpect(jsonPath("$.items[*].id").value(not(hasItem((int) a))));
        indexer.awaitIdle();
        assertThat(reviewsChunk()).doesNotContain("(5/5)");

        // Ẩn lần nữa: không đổi gì
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/hide"), admin)).andExpect(status().isNoContent());
        assertRating("1.00", 1);
    }

    @Test
    void unhideRestoresAndClearsReportQueue() throws Exception {
        long a = review(newUser("An"), 5);
        List<String> reporters = report(a, 3);
        assertThat(reviewStatus(a)).isEqualTo("HIDDEN");
        assertRating("0.00", 0);

        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/unhide"), admin)).andExpect(status().isNoContent());
        assertThat(reviewStatus(a)).isEqualTo("VISIBLE");
        assertThat(jdbc.sql("SELECT report_count FROM review WHERE id = :id").param("id", a).query(Integer.class)
            .single()).isZero();
        assertRating("5.00", 1);
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin))
            .andExpect(jsonPath("$.total").value(0));
        // RAG lấy lại review (chỉ review chưa bị báo cáo mới vào chunk)
        indexer.awaitIdle();
        assertThat(reviewsChunk()).contains("(5/5)");

        // Người đã báo cáo không báo cáo lại; một báo cáo mới không làm ẩn ngay
        mvc.perform(bearer(post("/api/v1/reviews/" + a + "/report"), reporters.getFirst())
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_REPORTED"));
        report(a, 1);
        assertThat(reviewStatus(a)).isEqualTo("VISIBLE");
    }

    @Test
    void keepingAutoHiddenOrHidingReportedLeavesTheQueue() throws Exception {
        long auto = review(newUser("An"), 1);
        report(auto, 3);
        long reported = review(newUser("Bình"), 2);
        report(reported, 1);
        long other = review(newUser("Chi"), 4);
        report(other, 1);
        assertRating("3.00", 2);
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin))
            .andExpect(jsonPath("$.total").value(3))
            .andExpect(jsonPath("$.items[0].moderated").value(false));

        // "Giữ ẩn" review đã tự ẩn: chỉ đánh dấu đã xử lý, rating không đổi
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + auto + "/hide"), admin)).andExpect(status().isNoContent());
        assertThat(reviewStatus(auto)).isEqualTo("HIDDEN");
        assertRating("3.00", 2);
        // Ẩn review đang hiện có báo cáo: cũng rời hàng chờ
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + reported + "/hide"), admin)).andExpect(status().isNoContent());
        assertRating("4.00", 1);

        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin))
            .andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.items[*].id").value(contains((int) other)));
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=hidden"), admin))
            .andExpect(jsonPath("$.total").value(2))
            .andExpect(jsonPath("$.items[*].moderated").value(contains(true, true)));
    }

    @Test
    void unhideOnVisibleReviewDismissesReports() throws Exception {
        long a = review(newUser("An"), 5);
        review(newUser("Bình"), 3);
        report(a, 2);
        assertThat(reviewStatus(a)).isEqualTo("VISIBLE");
        indexer.awaitIdle();
        assertThat(reviewsChunk()).as("review bị báo cáo không vào RAG").doesNotContain("(5/5)");

        // "Bỏ qua báo cáo": giữ hiện, rời hàng chờ, rating không đổi, quay lại RAG
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/unhide"), admin)).andExpect(status().isNoContent());
        assertThat(reviewStatus(a)).isEqualTo("VISIBLE");
        assertRating("4.00", 2);
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin)).andExpect(jsonPath("$.total").value(0));
        indexer.awaitIdle();
        assertThat(reviewsChunk()).contains("(5/5)");
    }

    @Test
    void newReportsAfterUnhideReenterTheQueue() throws Exception {
        long a = review(newUser("An"), 5);
        report(a, 1);
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/hide"), admin)).andExpect(status().isNoContent());
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(bearer(post("/api/v1/admin/reviews/" + a + "/unhide"), admin)).andExpect(status().isNoContent());
        report(a, 1);
        mvc.perform(bearer(get("/api/v1/admin/reviews?filter=reported"), admin))
            .andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.items[0].id").value(a))
            .andExpect(jsonPath("$.items[0].moderated").value(false))
            .andExpect(jsonPath("$.items[0].reportCount").value(1));
    }

    @Test
    void hideUnknownReviewIs404() throws Exception {
        mvc.perform(bearer(post("/api/v1/admin/reviews/999999999/hide"), admin)).andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(bearer(post("/api/v1/admin/reviews/999999999/unhide"), admin)).andExpect(status().isNotFound());
    }

    // ---------- user ----------

    @Test
    void searchUsersByEmailOrUnaccentedName() throws Exception {
        UserRow u = newUser("Nguyễn Thị Đào");
        newUser("Trần Văn Bảo");
        mvc.perform(bearer(get("/api/v1/admin/users").param("q", "THI DAO"), admin))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.items[0].id").value(u.id()))
            .andExpect(jsonPath("$.items[0].email").value(u.email()))
            .andExpect(jsonPath("$.items[0].role").value("USER"))
            .andExpect(jsonPath("$.items[0].locked").value(false))
            .andExpect(jsonPath("$.items[0].createdAt").isString())
            .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist());
        mvc.perform(bearer(get("/api/v1/admin/users").param("q", u.email().substring(0, 20).toUpperCase()), admin))
            .andExpect(jsonPath("$.items[*].id").value(contains((int) u.id())));
        // % và _ là chữ thường, không phải ký tự đại diện
        mvc.perform(bearer(get("/api/v1/admin/users").param("q", "adm-%"), admin))
            .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void lockBlocksLoginAndRevokesRefreshThenUnlock() throws Exception {
        UserRow u = newUser("Khoá");
        String ip = "10.17.0." + IP.getAndIncrement();
        MvcResult first = login(u.email(), ip);
        assertThat(first.getResponse().getStatus()).isEqualTo(200);
        String rt = first.getResponse().getCookie("rt").getValue();

        lock(u.id(), true).andExpect(status().isNoContent());
        assertThat(jdbc.sql("SELECT count(*) FROM refresh_token WHERE user_id = :u AND revoked_at IS NULL")
            .param("u", u.id()).query(Long.class).single()).isZero();
        mvc.perform(post("/api/v1/auth/refresh").header("Origin", ORIGIN).cookie(new Cookie("rt", rt)))
            .andExpect(status().is4xxClientError());
        assertThat(login(u.email(), ip).getResponse().getContentAsString()).contains("ACCOUNT_LOCKED");
        mvc.perform(bearer(get("/api/v1/admin/users").param("q", u.email()), admin))
            .andExpect(jsonPath("$.items[0].locked").value(true));

        lock(u.id(), false).andExpect(status().isNoContent());
        assertThat(login(u.email(), ip).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void lockErrors() throws Exception {
        lock(adminRow.id(), true).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("CANNOT_LOCK_SELF"));
        lock(adminRow.id(), false).andExpect(status().isNoContent());
        lock(999999999L, true).andExpect(status().isNotFound());
        mvc.perform(bearer(patch("/api/v1/admin/users/" + adminRow.id()), admin)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("locked"));
    }

    // ---------- dashboard ----------

    @Test
    void statsCountsAndChatsInLastSevenDays() throws Exception {
        review(newUser("An"), 4);
        UUID s = UUID.randomUUID();
        jdbc.sql("INSERT INTO chat_session (id, title) VALUES (:id, 'adm-test')").param("id", s).update();
        long before = chats7d();
        jdbc.sql("""
                INSERT INTO chat_message (session_id, role, content, created_at) VALUES
                  (:s, 'USER', 'mới', now()), (:s, 'ASSISTANT', 'trả lời', now()),
                  (:s, 'USER', 'cũ', now() - interval '8 days')""").param("s", s).update();
        // Review vừa tạo → index nền đang ghi/embed rag_chunk: chờ xong để số chunk không đổi giữa hai lần đếm
        indexer.awaitIdle();

        String body = mvc.perform(bearer(get("/api/v1/admin/stats"), admin)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        assertThat(((Number) JsonPath.read(body, "$.chats7d")).longValue()).isEqualTo(before + 1);
        assertThat(((Number) JsonPath.read(body, "$.places")).longValue()).isEqualTo(count("place"));
        assertThat(((Number) JsonPath.read(body, "$.users")).longValue()).isEqualTo(count("app_user"));
        assertThat(((Number) JsonPath.read(body, "$.reviews")).longValue()).isEqualTo(count("review"));
        assertThat(((Number) JsonPath.read(body, "$.itineraries")).longValue()).isEqualTo(count("itinerary"));
        assertThat((Boolean) JsonPath.read(body, "$.ai.online")).isTrue();
        assertThat(((Number) JsonPath.read(body, "$.ai.chunks")).longValue()).isEqualTo(count("rag_chunk"));
        assertThat(((Number) JsonPath.read(body, "$.ai.pending")).longValue())
            .isEqualTo(jdbc.sql("SELECT count(*) FROM rag_chunk WHERE embedding IS NULL").query(Long.class).single());
    }

    @Test
    void reindexIsAcceptedAndBuildsChunks() throws Exception {
        indexer.awaitIdle();
        jdbc.sql("DELETE FROM rag_chunk").update();
        mvc.perform(bearer(post("/api/v1/admin/ai/reindex"), admin)).andExpect(status().isAccepted());
        indexer.awaitIdle();
        assertThat(jdbc.sql("SELECT count(*) FROM rag_chunk WHERE source_type = 'PLACE' AND embedding IS NOT NULL")
            .query(Long.class).single()).isPositive();
    }

    // ---------- helpers ----------

    private static MockHttpServletRequestBuilder bearer(MockHttpServletRequestBuilder b, String token) {
        return b.header("Authorization", "Bearer " + token);
    }

    private UserRow newUser(String name) {
        return users.insert("adm-" + UUID.randomUUID() + "@example.com", encoder.encode(PASSWORD), name, "USER");
    }

    private long review(UserRow author, int rating) throws Exception {
        String body = mvc.perform(bearer(post("/api/v1/places/" + baNa + "/reviews"), tokens.issueAccessToken(author))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"rating\":" + rating + ",\"content\":\"" + GOOD + "\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    /** n người dùng mới báo cáo review; trả về token của họ. */
    private List<String> report(long reviewId, int n) throws Exception {
        List<String> out = new java.util.ArrayList<>();
        for (int i = 0; i < n; i++) {
            String t = tokens.issueAccessToken(newUser("Báo cáo " + i));
            mvc.perform(bearer(post("/api/v1/reviews/" + reviewId + "/report"), t)
                    .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().is2xxSuccessful());
            out.add(t);
        }
        return out;
    }

    private ResultActions lock(long id, boolean locked) throws Exception {
        return mvc.perform(bearer(patch("/api/v1/admin/users/" + id), admin)
            .contentType(MediaType.APPLICATION_JSON).content("{\"locked\":" + locked + "}"));
    }

    private MvcResult login(String email, String ip) throws Exception {
        return mvc.perform(post("/api/v1/auth/login").with(r -> {
                r.setRemoteAddr(ip);
                return r;
            }).contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}")).andReturn();
    }

    private String reviewStatus(long reviewId) {
        return jdbc.sql("SELECT status FROM review WHERE id = :id").param("id", reviewId).query(String.class).single();
    }

    private void assertRating(String avg, int count) {
        var row = jdbc.sql("SELECT avg_rating::text AS a, review_count AS c FROM place WHERE id = :id")
            .param("id", baNa).query((rs, i) -> List.of(rs.getString("a"), rs.getInt("c"))).single();
        assertThat(row).containsExactly(avg, count);
    }

    private String reviewsChunk() {
        return jdbc.sql("SELECT content FROM rag_chunk WHERE source_key = :k").param("k", "REVIEWS:" + baNa)
            .query(String.class).optional().orElse("");
    }

    private long count(String table) {
        return jdbc.sql("SELECT count(*) FROM " + table).query(Long.class).single();
    }

    private long chats7d() {
        return jdbc.sql("SELECT count(*) FROM chat_message WHERE role = 'USER' AND created_at >= now() - interval '7 days'")
            .query(Long.class).single();
    }
}
