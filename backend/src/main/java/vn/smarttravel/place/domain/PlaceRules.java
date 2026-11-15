package vn.smarttravel.place.domain;

import java.util.Set;

/** Quy tắc dữ liệu địa điểm dùng chung cho seed và (sau này) form admin. */
public final class PlaceRules {

    private PlaceRules() {}

    /** Trùng đoạn đường dẫn cố định dưới /api/v1/places/ nên không dùng làm slug địa điểm. */
    public static final Set<String> RESERVED_SLUGS = Set.of("autocomplete");
}
