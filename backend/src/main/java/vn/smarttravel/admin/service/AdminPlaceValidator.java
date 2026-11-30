package vn.smarttravel.admin.service;

import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.HoursForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.PriceForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.ValidPlace;
import vn.smarttravel.common.error.FieldIssue;
import vn.smarttravel.place.domain.PlaceRules;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Kiểm tra form admin địa điểm (docs/PARAMS.md "Admin địa điểm"). Hàm thuần: danh sách khu vực/tag hợp lệ và "hôm nay"
 * do service truyền vào. Gom mọi lỗi theo trường để form hiện một lần.
 */
public final class AdminPlaceValidator {

    public static final int MAX_SLUG = 120, MAX_NAME = 200, MAX_ADDRESS = 300, MAX_DESCRIPTION = 5000,
        MAX_CREDIT = 200, MAX_LABEL = 100, MAX_PRICES = 20, MAX_TAGS = 20, MAX_VISIT_MINUTES = 720;
    public static final long MAX_VND = 1_000_000_000L;
    static final LocalDate MIN_SURVEYED = LocalDate.of(2000, 1, 1);

    /** Ký tự điều khiển (trừ xuống dòng/tab ở mô tả) và ký tự đảo chiều/BOM làm lệch hiển thị. */
    private static final Pattern BAD_CHARS = Pattern.compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069\\uFEFF\\u2028\\u2029]");
    private static final Pattern BAD_CHARS_MULTILINE =
        Pattern.compile("[\\p{Cc}&&[^\\n\\t]]|[\\u202A-\\u202E\\u2066-\\u2069\\uFEFF\\u2028\\u2029]");

    public record Result(ValidPlace place, List<FieldIssue> errors) {}

    private AdminPlaceValidator() {}

    public static Result validate(AdminPlaceForm f, Set<String> areaSlugs, Set<String> tagSlugs, LocalDate today) {
        List<FieldIssue> e = new ArrayList<>();
        if (f == null) {
            e.add(new FieldIssue("body", "Thiếu dữ liệu"));
            return new Result(null, e);
        }

        String slug = trim(f.slug());
        if (slug == null) e.add(issue("slug", "Nhập slug"));
        else if (slug.length() > MAX_SLUG || !PlaceRules.SLUG.matcher(slug).matches()) {
            e.add(issue("slug", "Slug chỉ gồm chữ thường không dấu, số và dấu '-' (tối đa " + MAX_SLUG + " ký tự)"));
        } else if (PlaceRules.RESERVED_SLUGS.contains(slug)) e.add(issue("slug", "Slug này được dành riêng"));

        String name = line(e, "name", f.name(), MAX_NAME);
        if (name == null && !hasIssue(e, "name")) e.add(issue("name", "Nhập tên địa điểm"));

        String category = f.category();
        if (category == null || !PlaceRules.CATEGORIES.contains(category)) e.add(issue("category", "Chọn loại hình"));

        String area = trim(f.areaSlug());
        if (area == null || !areaSlugs.contains(area)) e.add(issue("areaSlug", "Chọn khu vực"));

        String address = line(e, "address", f.address(), MAX_ADDRESS);

        double lat = f.lat() == null ? Double.NaN : f.lat();
        double lng = f.lng() == null ? Double.NaN : f.lng();
        if (!PlaceRules.inBounds(lat, lng)) {
            e.add(issue("lat", "Toạ độ phải nằm trong khung Đà Nẵng (lat " + PlaceRules.MIN_LAT + "–" + PlaceRules.MAX_LAT
                + ", lng " + PlaceRules.MIN_LNG + "–" + PlaceRules.MAX_LNG + ")"));
        }

        String description = f.description() == null ? null : f.description().replace("\r\n", "\n").strip();
        if (description != null && description.isEmpty()) description = null;
        if (description != null) {
            if (description.length() > MAX_DESCRIPTION) e.add(issue("description", "Mô tả tối đa " + MAX_DESCRIPTION + " ký tự"));
            else if (BAD_CHARS_MULTILINE.matcher(description).find()) e.add(issue("description", "Mô tả chứa ký tự không hợp lệ"));
        }

        long visitRaw = f.avgVisitMinutes() == null ? 0 : f.avgVisitMinutes();
        int visit = (int) Math.max(0, Math.min(visitRaw, MAX_VISIT_MINUTES + 1));
        if (visitRaw < 1 || visitRaw > MAX_VISIT_MINUTES) {
            e.add(issue("avgVisitMinutes", "Thời lượng tham quan từ 1 đến " + MAX_VISIT_MINUTES + " phút"));
        }
        long levelRaw = f.priceLevel() == null ? 0 : f.priceLevel();
        int level = (int) Math.max(0, Math.min(levelRaw, 5));
        if (levelRaw < 1 || levelRaw > 4) e.add(issue("priceLevel", "Mức giá từ 1 đến 4"));

        String imageUrl = trim(f.imageUrl());
        if (imageUrl != null && !PlaceRules.isSafeImageUrl(imageUrl)) {
            e.add(issue("imageUrl", "Ảnh phải là /images/... hoặc https://..."));
        }
        String credit = line(e, "imageCredit", f.imageCredit(), MAX_CREDIT);

        List<String> images = new ArrayList<>();
        for (String s : orEmpty(f.images())) {
            String u = trim(s);
            if (u == null) continue;
            if (!PlaceRules.isSafeImageUrl(u)) e.add(issue("images", "Ảnh phụ không hợp lệ: " + u));
            images.add(u);
        }
        if (images.size() > PlaceRules.MAX_IMAGES) e.add(issue("images", "Tối đa " + PlaceRules.MAX_IMAGES + " ảnh phụ"));

        List<String> highlights = textList(e, "highlights", f.highlights());
        List<String> tips = textList(e, "tips", f.tips());

        String status = f.status() == null ? "DRAFT" : f.status();
        if (!PlaceRules.STATUSES.contains(status)) e.add(issue("status", "Trạng thái không hợp lệ"));

        List<String> tags = new ArrayList<>();
        for (String t : orEmpty(f.tagSlugs())) {
            if (t == null || !tagSlugs.contains(t)) e.add(issue("tagSlugs", "Tag không tồn tại: " + t));
            else if (tags.contains(t)) e.add(issue("tagSlugs", "Tag bị trùng: " + t));
            else tags.add(t);
        }
        if (tags.size() > MAX_TAGS) e.add(issue("tagSlugs", "Tối đa " + MAX_TAGS + " tag"));

        List<PriceForm> prices = prices(e, orEmpty(f.prices()), today);
        List<HoursForm> hours = hours(e, orEmpty(f.openingHours()));

        if (!e.isEmpty()) return new Result(null, e);
        return new Result(new ValidPlace(slug, name, category, area, address, lat, lng, description, visit, level,
            imageUrl, credit, Boolean.TRUE.equals(f.indoor()), images, highlights, tips, status, tags, prices, hours), e);
    }

    private static List<PriceForm> prices(List<FieldIssue> e, List<PriceForm> in, LocalDate today) {
        if (in.size() > MAX_PRICES) e.add(issue("prices", "Tối đa " + MAX_PRICES + " dòng giá"));
        List<PriceForm> out = new ArrayList<>();
        for (int i = 0; i < in.size(); i++) {
            PriceForm p = in.get(i);
            String w = "prices[" + i + "]";
            if (p == null) {
                e.add(issue(w, "Dòng giá rỗng"));
                continue;
            }
            if (p.type() == null || !PlaceRules.PRICE_TYPES.contains(p.type())) e.add(issue(w + ".type", "Chọn loại giá"));
            String label = line(e, w + ".label", p.label(), MAX_LABEL);
            if (label == null && !hasIssue(e, w + ".label")) e.add(issue(w + ".label", "Nhập nhãn giá"));
            Long min = p.minVnd(), max = p.maxVnd();
            if (min == null || min < 0 || min > MAX_VND) e.add(issue(w + ".minVnd", "Giá thấp nhất từ 0 đến 1 tỷ đ"));
            if (max == null || max < 0 || max > MAX_VND) e.add(issue(w + ".maxVnd", "Giá cao nhất từ 0 đến 1 tỷ đ"));
            else if (min != null && min > max) e.add(issue(w + ".maxVnd", "Giá cao nhất phải ≥ giá thấp nhất"));
            LocalDate surveyed = null;
            try {
                surveyed = p.surveyedAt() == null ? null : LocalDate.parse(p.surveyedAt());
            } catch (DateTimeParseException ex) {
                // báo ở dưới
            }
            if (surveyed == null || surveyed.isBefore(MIN_SURVEYED) || surveyed.isAfter(today)) {
                e.add(issue(w + ".surveyedAt", "Ngày khảo sát dạng YYYY-MM-DD, không sau hôm nay"));
            }
            out.add(new PriceForm(p.type(), label, min, max, surveyed == null ? null : surveyed.toString()));
        }
        return out;
    }

    private static List<HoursForm> hours(List<FieldIssue> e, List<HoursForm> in) {
        Set<Long> seen = new HashSet<>();
        List<HoursForm> out = new ArrayList<>();
        for (int i = 0; i < in.size(); i++) {
            HoursForm h = in.get(i);
            String w = "openingHours[" + i + "]";
            if (h == null) {
                e.add(issue(w, "Dòng giờ rỗng"));
                continue;
            }
            if (h.dow() == null || h.dow() < 1 || h.dow() > 7) e.add(issue(w + ".dow", "Thứ từ 1 (thứ Hai) đến 7 (Chủ nhật)"));
            else if (!seen.add(h.dow())) e.add(issue(w + ".dow", "Thứ bị trùng"));
            LocalTime open = time(h.open()), close = time(h.close());
            if (open == null) e.add(issue(w + ".open", "Giờ mở dạng HH:mm"));
            if (close == null) e.add(issue(w + ".close", "Giờ đóng dạng HH:mm"));
            // close < open = mở qua đêm; open == close không rõ nghĩa nên cấm (như seed).
            if (open != null && open.equals(close)) e.add(issue(w + ".close", "Giờ đóng phải khác giờ mở"));
            out.add(new HoursForm(h.dow(), open == null ? null : open.toString(), close == null ? null : close.toString()));
        }
        out.sort(Comparator.comparing(HoursForm::dow, Comparator.nullsLast(Comparator.naturalOrder())));
        return out;
    }

    /** `HH:mm` đúng 5 ký tự (không nhận giây). */
    private static LocalTime time(String s) {
        if (s == null || s.length() != 5) return null;
        try {
            return LocalTime.parse(s);
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static List<String> textList(List<FieldIssue> e, String field, List<String> in) {
        List<String> out = new ArrayList<>();
        for (String s : orEmpty(in)) {
            String t = trim(s);
            if (t == null) continue;
            if (t.length() > PlaceRules.MAX_ITEM_LENGTH) {
                e.add(issue(field, "Mỗi dòng tối đa " + PlaceRules.MAX_ITEM_LENGTH + " ký tự"));
            } else if (BAD_CHARS.matcher(t).find()) {
                e.add(issue(field, "Có ký tự không hợp lệ"));
            }
            out.add(t);
        }
        if (out.size() > PlaceRules.MAX_LIST_ITEMS) e.add(issue(field, "Tối đa " + PlaceRules.MAX_LIST_ITEMS + " dòng"));
        return out;
    }

    /** Chuỗi một dòng: bỏ khoảng trắng hai đầu, rỗng → null, kiểm độ dài + ký tự lạ. */
    private static String line(List<FieldIssue> e, String field, String raw, int max) {
        String s = trim(raw);
        if (s == null) return null;
        if (s.length() > max) e.add(issue(field, "Tối đa " + max + " ký tự"));
        else if (BAD_CHARS.matcher(s).find()) e.add(issue(field, "Có ký tự không hợp lệ"));
        return s;
    }

    private static String trim(String s) {
        if (s == null) return null;
        String t = s.strip();
        return t.isEmpty() ? null : t;
    }

    private static <T> List<T> orEmpty(List<T> l) {
        return l == null ? List.of() : l;
    }

    private static boolean hasIssue(List<FieldIssue> e, String field) {
        return e.stream().anyMatch(i -> i.field().equals(field));
    }

    private static FieldIssue issue(String field, String message) {
        return new FieldIssue(field, message);
    }
}
