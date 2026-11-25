package vn.smarttravel.itinerary.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;

/** Lộ trình đã lưu (docs/API.md: POST/GET /itineraries). */
public final class SavedItineraryDtos {

    private SavedItineraryDtos() {}

    /** Độ dài tên lộ trình (khớp PATCH đổi tên ở D12). */
    public static final int MAX_TITLE = 100;

    /**
     * Body của POST /itineraries. {@code plan} có cùng dạng body recompute ({@code request} + {@code days} với
     * {@code placeId}): server tự tính lại rồi mới lưu, nên giờ, tiền, cảnh báo đã lưu luôn do engine Java tính.
     */
    public record SaveRequest(
        @NotBlank(message = "Nhập tên lộ trình") @Size(max = MAX_TITLE, message = "Tên lộ trình tối đa 100 ký tự")
        String title,
        @NotNull(message = "Thiếu lộ trình") @Valid RecomputeRequest plan) {}

    /** Itinerary = TripPlan + thông tin lưu (API.md: {@code Itinerary extends TripPlan}). */
    public record ItineraryDto(
        long id,
        String title,
        String mode,
        int version,
        String shareToken,
        Instant createdAt,
        Instant updatedAt,
        String narrative,
        @JsonUnwrapped TripPlanDto plan) {}

    /** Một dòng của GET /itineraries; {@code grand} và ảnh bìa lấy từ plan đã lưu. */
    public record ItinerarySummary(
        long id,
        String title,
        String mode,
        LocalDate startDate,
        int days,
        long grand,
        String coverImageUrl,
        boolean shared,
        Instant updatedAt) {}
}
