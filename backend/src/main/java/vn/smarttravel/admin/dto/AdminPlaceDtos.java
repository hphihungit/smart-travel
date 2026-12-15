package vn.smarttravel.admin.dto;

import vn.smarttravel.place.dto.PlaceDtos.AreaRef;

import java.time.Instant;
import java.util.List;

/** DTO admin địa điểm (docs/API.md "Admin"). */
public final class AdminPlaceDtos {

    private AdminPlaceDtos() {}

    /** Dòng trong bảng admin (mọi trạng thái). */
    public record AdminPlaceRow(long id, String slug, String name, String category, AreaRef area,
                                double avgRating, int reviewCount, String status, Instant updatedAt) {}

    /** Một dòng giá; `surveyedAt` dạng `YYYY-MM-DD`. */
    public record PriceForm(String type, String label, Long minVnd, Long maxVnd, String surveyedAt) {}

    /** Giờ mở cửa một thứ (`dow` 1 = thứ Hai … 7 = Chủ nhật), `HH:mm`; thiếu thứ nào = đóng cửa thứ đó. */
    public record HoursForm(Long dow, String open, String close) {}

    /**
     * Body POST/PUT. Kiểu "lỏng" (chuỗi, số đóng hộp) để mọi lỗi trả về theo từng trường ({@code errors[]}) thay vì
     * lỗi đọc JSON chung; số nguyên nhận dạng `Long` (cả `HoursForm.dow`) để số vượt int vẫn báo lỗi theo trường.
     * Danh sách null = rỗng.
     */
    public record AdminPlaceForm(
        String slug, String name, String category, String areaSlug, String address,
        Double lat, Double lng, String description, Long avgVisitMinutes, Long priceLevel,
        String imageUrl, String imageCredit, Boolean indoor,
        List<String> images, List<String> highlights, List<String> tips,
        String status, List<String> tagSlugs, List<PriceForm> prices, List<HoursForm> openingHours) {}

    /** Dữ liệu đã kiểm tra, sẵn sàng ghi DB. */
    public record ValidPlace(
        String slug, String name, String category, String areaSlug, String address,
        double lat, double lng, String description, int avgVisitMinutes, int priceLevel,
        String imageUrl, String imageCredit, boolean indoor,
        List<String> images, List<String> highlights, List<String> tips,
        String status, List<String> tagSlugs, List<PriceForm> prices, List<HoursForm> openingHours) {}

    /** GET/POST/PUT trả về: form + các trường chỉ đọc. */
    public record AdminPlace(
        long id, String slug, String name, String category, String areaSlug, String address,
        double lat, double lng, String description, int avgVisitMinutes, int priceLevel,
        String imageUrl, String imageCredit, boolean indoor,
        List<String> images, List<String> highlights, List<String> tips,
        String status, List<String> tagSlugs, List<PriceForm> prices, List<HoursForm> openingHours,
        double avgRating, int reviewCount, Instant updatedAt) {}
}
