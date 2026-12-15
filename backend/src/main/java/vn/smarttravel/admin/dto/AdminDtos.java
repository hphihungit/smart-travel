package vn.smarttravel.admin.dto;

import jakarta.validation.constraints.NotNull;
import vn.smarttravel.review.dto.ReviewDtos.Author;

import java.time.Instant;

/** DTO khu quản trị D17 (review, user, dashboard) theo docs/API.md. */
public final class AdminDtos {

    private AdminDtos() {}

    /**
     * Review & {status, reportCount, moderated, place}. `mine` = review của chính admin đang xem; `moderated` = admin
     * đã quyết định ẩn (review tự ẩn chưa duyệt → false).
     */
    public record AdminReviewDto(long id, int rating, String content, Author author, Instant createdAt,
                                 Instant updatedAt, boolean mine, String status, int reportCount, boolean moderated,
                                 PlaceRef place) {}

    public record PlaceRef(long id, String slug, String name) {}

    public record AdminUserDto(long id, String email, String displayName, String role, boolean locked,
                               Instant createdAt) {}

    public record LockRequest(@NotNull(message = "Thiếu locked") Boolean locked) {}

    public record AdminStatsDto(long places, long users, long reviews, long itineraries, long chats7d, AiStats ai) {}

    public record AiStats(boolean online, long chunks, long pending) {}
}
