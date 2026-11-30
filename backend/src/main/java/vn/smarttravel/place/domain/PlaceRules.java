package vn.smarttravel.place.domain;

import java.util.Set;
import java.util.regex.Pattern;

/** Quy tắc dữ liệu địa điểm dùng chung cho seed và form admin. */
public final class PlaceRules {

    private PlaceRules() {}

    /** Trùng đoạn đường dẫn cố định dưới /api/v1/places/ nên không dùng làm slug địa điểm. */
    public static final Set<String> RESERVED_SLUGS = Set.of("autocomplete");

    /** Slug: chữ thường không dấu, số, nối bằng '-'. */
    public static final Pattern SLUG = Pattern.compile("^[a-z0-9]+(-[a-z0-9]+)*$");
    public static final Set<String> CATEGORIES = Set.of("ATTRACTION", "FOOD", "CAFE", "HOTEL", "ACTIVITY", "SHOPPING");
    public static final Set<String> PRICE_TYPES =
        Set.of("TICKET_ADULT", "TICKET_CHILD", "MEAL_PER_PERSON", "ROOM_PER_NIGHT", "SERVICE");
    public static final Set<String> STATUSES = Set.of("DRAFT", "PUBLISHED");

    /** Khung toạ độ cho phép (docs/PARAMS.md): bắt lỗi đảo lat/lng hay gõ sai dấu thập phân. */
    public static final double MIN_LAT = 15.40, MAX_LAT = 16.25, MIN_LNG = 107.80, MAX_LNG = 108.80;

    /** Giới hạn cho highlights/tips (mỗi danh sách) và độ dài mỗi dòng; số ảnh phụ tối đa. */
    public static final int MAX_LIST_ITEMS = 6, MAX_ITEM_LENGTH = 200, MAX_IMAGES = 10;

    public static boolean inBounds(double lat, double lng) {
        return lat >= MIN_LAT && lat <= MAX_LAT && lng >= MIN_LNG && lng <= MAX_LNG;
    }

    /** Ảnh của site: /images/..., chỉ chữ thường, số, '/', '_', '.', '-' và không có "..". */
    private static final Pattern LOCAL_IMAGE = Pattern.compile("^/images/(?!.*\\.\\.)[a-z0-9/_.-]+$");
    /** Ảnh ngoài: https có host, không có khoảng trắng hay '\' (trình duyệt đổi '\' thành '/'). */
    private static final Pattern REMOTE_IMAGE = Pattern.compile("^https://[A-Za-z0-9.-]+(:\\d+)?/[^\\s\\\\]*$");

    /**
     * URL ảnh an toàn để đưa vào &lt;img src&gt;: chặn "javascript:", http, "//host" và "/\host" (cả hai đều được
     * trình duyệt hiểu là URL tới host khác). Dùng cho seed và form admin.
     */
    public static boolean isSafeImageUrl(String url) {
        return url != null && url.length() <= 500
            && (LOCAL_IMAGE.matcher(url).matches() || REMOTE_IMAGE.matcher(url).matches());
    }
}
