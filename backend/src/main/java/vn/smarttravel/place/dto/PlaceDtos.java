package vn.smarttravel.place.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** DTO công khai của địa điểm (docs/API.md: PlaceCard, PlaceDetail). */
public final class PlaceDtos {

    private PlaceDtos() {}

    public record AreaRef(String slug, String name) {}

    /**
     * `favorite`/`wishlisted` luôn null cho tới khi có bảng yêu thích (D18). `distanceKm` chỉ có trong danh sách `nearby`.
     */
    public record PlaceCard(
        long id, String slug, String name, String category, AreaRef area, String imageUrl,
        double avgRating, int reviewCount, Long priceFrom, List<String> tags, int avgVisitMinutes,
        boolean indoor, Boolean favorite, Boolean wishlisted, double lat, double lng,
        @JsonInclude(JsonInclude.Include.NON_NULL) Double distanceKm) {}

    public record PriceDto(String type, String label, long minVnd, long maxVnd, LocalDate surveyedAt) {}

    public record PlaceDetail(
        long id, String slug, String name, String category, AreaRef area, String imageUrl,
        double avgRating, int reviewCount, Long priceFrom, List<String> tags, int avgVisitMinutes,
        boolean indoor, Boolean favorite, Boolean wishlisted,
        String address, double lat, double lng, String description,
        List<String> images, Map<String, ImageCredit> imageCredits, List<String> highlights, List<String> tips,
        List<PriceDto> prices, List<OpeningHoursDto> openingHours, boolean openNow,
        List<PlaceCard> nearby, List<PlaceCard> similar) {}

    /**
     * Ghi công một ảnh của gallery, khoá theo URL ảnh trong `images`. Ảnh chỉ có `image_credit` dạng chữ (cũ / admin)
     * thì chỉ có `author`.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ImageCredit(String author, String license, String licenseUrl, String source) {}

    public record AutocompleteItem(long id, String slug, String name, AreaRef area) {}
}
