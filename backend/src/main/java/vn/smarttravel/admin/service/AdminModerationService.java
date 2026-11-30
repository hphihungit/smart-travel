package vn.smarttravel.admin.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.smarttravel.admin.dto.AdminDtos.AdminReviewDto;
import vn.smarttravel.admin.dto.AdminDtos.AdminStatsDto;
import vn.smarttravel.admin.dto.AdminDtos.AdminUserDto;
import vn.smarttravel.admin.dto.AdminDtos.AiStats;
import vn.smarttravel.admin.repo.AdminReviewRepository;
import vn.smarttravel.admin.repo.AdminReviewRepository.Filter;
import vn.smarttravel.admin.repo.AdminUserRepository;
import vn.smarttravel.ai.rag.RagIndexer;
import vn.smarttravel.ai.rag.RagRepository;
import vn.smarttravel.ai.service.AiStatus;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.common.web.PageResponse;
import vn.smarttravel.review.repo.ReviewRepository;
import vn.smarttravel.review.repo.ReviewRepository.ReviewRef;
import vn.smarttravel.review.service.ReviewsChangedEvent;

import java.util.Locale;
import java.util.regex.Pattern;

/** Admin D17 (PRD US7.2–7.4): duyệt review, khoá user, dashboard, reindex. Tham số ở docs/PARAMS.md. */
@Service
public class AdminModerationService {

    public static final int PAGE_SIZE = 20;
    public static final int MAX_Q = 100;
    private static final Pattern CONTROL = Pattern.compile("\\p{Cc}");

    private final AdminReviewRepository adminReviews;
    private final ReviewRepository reviews;
    private final AdminUserRepository users;
    private final RagRepository rag;
    private final RagIndexer indexer;
    private final AiStatus ai;
    private final ApplicationEventPublisher events;

    public AdminModerationService(AdminReviewRepository adminReviews, ReviewRepository reviews,
                                  AdminUserRepository users, RagRepository rag, RagIndexer indexer, AiStatus ai,
                                  ApplicationEventPublisher events) {
        this.adminReviews = adminReviews;
        this.reviews = reviews;
        this.users = users;
        this.rag = rag;
        this.indexer = indexer;
        this.ai = ai;
        this.events = events;
    }

    // ---------- review ----------

    @Transactional(readOnly = true)
    public PageResponse<AdminReviewDto> listReviews(String filter, int page, long me) {
        Filter f = parseFilter(filter);
        checkPage(page);
        return new PageResponse<>(adminReviews.page(f, me, PAGE_SIZE, (long) page * PAGE_SIZE), page, PAGE_SIZE,
            adminReviews.count(f));
    }

    /**
     * Ẩn review và đánh dấu admin đã xử lý (rời hàng "bị báo cáo"). Review đã tự ẩn (đủ báo cáo) thì chỉ đặt mốc
     * xử lý — rating/RAG không đổi; ẩn lại review admin đã ẩn → không đổi gì.
     */
    @Transactional
    public void hide(long reviewId) {
        ReviewRef r = lockReview(reviewId);
        adminReviews.hide(r.id());
        if (!"HIDDEN".equals(r.status())) changed(r.placeId());
    }

    /**
     * Hiện lại: admin đã xem xét nên `report_count` về 0 — review rời hàng "bị báo cáo", được đưa lại vào RAG
     * (RAG chỉ lấy review chưa bị báo cáo) và cần đủ ngưỡng báo cáo MỚI mới tự ẩn lại. Dòng review_report giữ
     * nguyên nên người đã báo cáo không báo cáo lại được.
     */
    @Transactional
    public void unhide(long reviewId) {
        ReviewRef r = lockReview(reviewId);
        adminReviews.unhide(r.id());
        changed(r.placeId());
    }

    /** Thứ tự khoá place → review giống ReviewService (tránh deadlock với ghi review song song). */
    private ReviewRef lockReview(long reviewId) {
        ReviewRef first = reviews.ref(reviewId).orElseThrow(AdminModerationService::reviewNotFound);
        reviews.lockPlace(first.placeId(), false);
        return reviews.ref(reviewId).orElseThrow(AdminModerationService::reviewNotFound);
    }

    private void changed(long placeId) {
        reviews.recomputeRating(placeId);
        events.publishEvent(new ReviewsChangedEvent(placeId));
    }

    // ---------- user ----------

    @Transactional(readOnly = true)
    public PageResponse<AdminUserDto> listUsers(String q, int page) {
        String query = q == null ? "" : q.strip();
        if (query.length() > MAX_Q) throw ApiException.invalidField("q", "Tối đa " + MAX_Q + " ký tự");
        if (CONTROL.matcher(query).find()) throw ApiException.invalidField("q", "Chứa ký tự không hợp lệ");
        checkPage(page);
        return new PageResponse<>(users.page(query, PAGE_SIZE, (long) page * PAGE_SIZE), page, PAGE_SIZE,
            users.count(query));
    }

    /**
     * Khoá/mở khoá. Khoá thì thu hồi mọi refresh token: thiết bị đang đăng nhập không lấy được access token mới
     * (access token đang có vẫn dùng được tới hết hạn, ≤ 15 phút). Không tự khoá mình (tránh mất quyền quản trị).
     */
    @Transactional
    public void setLocked(long userId, boolean locked, long me) {
        if (locked && userId == me) {
            throw new ApiException(HttpStatus.CONFLICT, "CANNOT_LOCK_SELF", "Không thể tự khoá tài khoản của mình");
        }
        if (!users.setLocked(userId, locked)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy người dùng");
        }
        if (locked) users.revokeRefreshTokens(userId);
    }

    // ---------- dashboard ----------

    @Transactional(readOnly = true)
    public AdminStatsDto stats() {
        AdminUserRepository.Counts c = users.counts();
        RagRepository.Counts r = rag.counts();
        return new AdminStatsDto(c.places(), c.users(), c.reviews(), c.itineraries(), c.chats7d(),
            new AiStats(ai.online(), r.chunks(), r.pending()));
    }

    /** Xếp hàng đồng bộ + embed toàn bộ (nền, một luồng với mọi việc index khác). */
    public void reindexAll() {
        indexer.submitReindexAll();
    }

    // ---------- tham số ----------

    static Filter parseFilter(String filter) {
        if (filter == null || filter.isBlank()) return Filter.ALL;
        return switch (filter.toLowerCase(Locale.ROOT)) {
            case "reported" -> Filter.REPORTED;
            case "hidden" -> Filter.HIDDEN;
            default -> throw ApiException.invalidField("filter", "Chỉ nhận reported, hidden");
        };
    }

    private static void checkPage(int page) {
        if (page < 0) throw ApiException.invalidField("page", "Phải ≥ 0");
    }

    private static ApiException reviewNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy review");
    }
}
