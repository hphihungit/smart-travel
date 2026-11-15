package vn.smarttravel.place.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDate;
import java.util.List;

/** DTO công khai của địa điểm (docs/API.md: PlaceCard, PlaceDetail). */
public final class PlaceDtos {

    private PlaceDtos() {}

    public record AreaRef(String slug, String name) {}

    /**
     * `indoor` luôn false và `favorite`/`wishlisted` luôn null cho tới khi có migration V4 (D5) và
     * bảng yêu thích (D18). `distanceKm` chỉ có trong danh sách `nearby`.
     */
    public record PlaceCard(
        long id, String slug, String name, String category, AreaRef area, String imageUrl,
        double avgRating, int reviewCount, Long priceFrom, List<String> tags,
        boolean indoor, Boolean favorite, Boolean wishlisted,
        @JsonInclude(JsonInclude.Include.NON_NULL) Double distanceKm) {}

    public record PriceDto(String type, String label, long minVnd, long maxVnd, LocalDate surveyedAt) {}

    public record PlaceDetail(
        long id, String slug, String name, String category, AreaRef area, String imageUrl,
        double avgRating, int reviewCount, Long priceFrom, List<String> tags,
        boolean indoor, Boolean favorite, Boolean wishlisted,
        String address, double lat, double lng, String description, int avgVisitMinutes,
        List<String> images, List<String> highlights, List<String> tips,
        List<PriceDto> prices, List<OpeningHoursDto> openingHours, boolean openNow,
        List<PlaceCard> nearby, List<PlaceCard> similar) {}

    public record AutocompleteItem(long id, String slug, String name, AreaRef area) {}
}
