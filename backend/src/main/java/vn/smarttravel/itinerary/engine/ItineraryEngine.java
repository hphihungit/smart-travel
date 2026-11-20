package vn.smarttravel.itinerary.engine;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;

import vn.smarttravel.itinerary.engine.EngineExceptions.BudgetTooLowException;
import vn.smarttravel.itinerary.engine.EngineExceptions.TripValidationException;
import vn.smarttravel.itinerary.engine.EngineParams.SpendTier;
import vn.smarttravel.itinerary.engine.EngineTypes.Category;
import vn.smarttravel.itinerary.engine.EngineTypes.LodgingMode;
import vn.smarttravel.itinerary.engine.EngineTypes.PriceType;
import vn.smarttravel.itinerary.engine.EngineTypes.Transport;
import vn.smarttravel.itinerary.engine.EngineTypes.WarningCode;
import vn.smarttravel.itinerary.engine.EngineTypes.Zone;
import vn.smarttravel.itinerary.engine.Preparation.FixedCosts;
import vn.smarttravel.itinerary.engine.Preparation.HotelChoice;
import vn.smarttravel.itinerary.engine.Preparation.ScoredCandidate;
import vn.smarttravel.itinerary.engine.Preparation.Warning;

/**
 * Engine lộ trình tất định (TECH 7.1), Java thuần. D8: bước 1–5 ({@link #prepare}).
 * Mọi tập hợp được duyệt theo id tăng dần và hoà điểm xếp theo id, nên cùng đầu vào → cùng kết quả.
 */
public final class ItineraryEngine {

    public static final int MIN_DAYS = 1;
    public static final int MAX_DAYS = 5;
    public static final int MAX_ADULTS = 10;
    public static final int MAX_CHILDREN = 10;
    public static final long MIN_BUDGET_VND = 500_000L;
    public static final int MAX_INTERESTS = 5;
    public static final int MAX_MUST_INCLUDE = 5;

    static final Set<Category> VISIT_CATEGORIES =
            EnumSet.of(Category.ATTRACTION, Category.ACTIVITY, Category.SHOPPING, Category.CAFE);
    static final Set<Zone> HOTEL_ZONES = EnumSet.of(Zone.TRUNG_TAM, Zone.NAM);

    /** Bù sai số dấu phẩy động khi nhân tiền với tỉ lệ (vd 1.000.000 × 0,9). */
    private static final double EPS = 1e-6;

    private final EngineParams params;

    public ItineraryEngine(EngineParams params) {
        this.params = Objects.requireNonNull(params);
    }

    /** Bước 1–5. Ném {@link TripValidationException} hoặc {@link BudgetTooLowException}. */
    public Preparation prepare(TripInput in, List<PlaceSnapshot> places) {
        Map<Long, PlaceSnapshot> byId = new TreeMap<>();
        for (PlaceSnapshot p : places) {
            byId.put(p.id(), p);
        }
        List<PlaceSnapshot> sorted = List.copyOf(byId.values());

        // Bước 1
        validate(in, byId);
        int nights = in.days() - 1;
        int rooms = ceilDiv(in.adults(), params.adultsPerRoom());
        List<Warning> warnings = new ArrayList<>();

        // Bước 2 (trần khách sạn cần bữa ăn + thuê xe của bước 3, hai khoản này không phụ thuộc khách sạn)
        long spendable = share(in.budgetVnd(), 1 - params.reserveShare());
        long otherFixed = fixedCosts(in, sorted, null).totalVnd();
        HotelChoice hotel = chooseHotel(in, sorted, byId, rooms, nights, spendable - otherFixed, warnings);

        // Bước 3
        FixedCosts fixed = fixedCosts(in, sorted, hotel);
        long budgetVisit = spendable - fixed.totalVnd();
        if (budgetVisit < 0) {
            // AUTO mà đi tới đây thì không khách sạn nào vừa trần → hotel là khách sạn rẻ nhất
            long autoHotel = in.lodgingMode() == LodgingMode.AUTO && hotel != null ? hotel.costVnd() : 0;
            throw new BudgetTooLowException(minBudget(fixed.totalVnd(), autoHotel, in.days()));
        }

        // Bước 4
        double perPersonDay = (double) budgetVisit / (in.people() * (double) in.days());
        double lambda = perPersonDay < params.lowVisitBudgetPerPersonDayVnd()
                ? params.lambdaLowBudget() : params.lambda();
        List<ScoredCandidate> candidates = scoreCandidates(in, sorted, budgetVisit, lambda);

        // Bước 5
        List<Zone> dayZones = assignZones(in, candidates);

        return new Preparation(rooms, nights, hotel, fixed, budgetVisit, lambda, candidates, dayZones, warnings);
    }

    // ---------------------------------------------------------------- bước 1

    void validate(TripInput in, Map<Long, PlaceSnapshot> byId) {
        require(in.startDate() != null, "startDate", "Chọn ngày bắt đầu");
        require(in.days() >= MIN_DAYS && in.days() <= MAX_DAYS, "days", "Số ngày từ 1 đến 5");
        require(in.adults() >= 1 && in.adults() <= MAX_ADULTS, "adults", "Số người lớn từ 1 đến 10");
        require(in.children() >= 0 && in.children() <= MAX_CHILDREN, "children", "Số trẻ em từ 0 đến 10");
        require(in.budgetVnd() >= MIN_BUDGET_VND, "budgetVnd", "Ngân sách tối thiểu 500.000 đ");
        require(in.spendLevel() != null, "spendLevel", "Chọn mức chi tiêu");
        require(in.pace() != null, "pace", "Chọn nhịp độ");
        require(in.transport() != null, "transport", "Chọn phương tiện");
        require(in.lodgingMode() != null, "lodging.mode", "Chọn cách lưu trú");

        int interests = new LinkedHashSet<>(in.interests()).size();
        require(interests >= 1 && interests <= MAX_INTERESTS, "interests", "Chọn từ 1 đến 5 sở thích");

        Set<Long> must = new HashSet<>(in.mustInclude());
        require(must.size() == in.mustInclude().size(), "mustInclude", "Địa điểm bắt buộc bị trùng");
        require(must.size() <= MAX_MUST_INCLUDE, "mustInclude", "Tối đa 5 địa điểm bắt buộc");
        for (Long id : must) {
            PlaceSnapshot p = byId.get(id);
            require(p != null && VISIT_CATEGORIES.contains(p.category()), "mustInclude",
                    "Địa điểm bắt buộc không hợp lệ");
            require(!in.exclude().contains(id), "exclude", "Một địa điểm vừa bắt buộc vừa bị loại trừ");
        }

        if (in.lodgingMode() == LodgingMode.PLACE) {
            require(in.lodgingPlaceId() != null, "lodging.placeId", "Chọn khách sạn");
            PlaceSnapshot h = byId.get(in.lodgingPlaceId());
            require(h != null && h.category() == Category.HOTEL, "lodging.placeId", "Khách sạn không hợp lệ");
            require(h.maxPrice(PriceType.ROOM_PER_NIGHT).isPresent(), "lodging.placeId",
                    "Khách sạn này chưa có giá phòng");
        }
    }

    private static void require(boolean ok, String field, String message) {
        if (!ok) {
            throw new TripValidationException(field, message);
        }
    }

    // ---------------------------------------------------------------- bước 2

    /**
     * @param leftAfterOtherFixedVnd ngân sách chi được trừ bữa ăn và thuê xe. Trần khách sạn AUTO =
     *        min(40% ngân sách, phần này − tham quan tối thiểu 200.000đ/ngày), nên khách sạn vừa trần
     *        không bao giờ gây {@code BUDGET_TOO_LOW}, và {@code minBudgetVnd} tính từ khách sạn rẻ nhất là đủ.
     */
    HotelChoice chooseHotel(TripInput in, List<PlaceSnapshot> sorted, Map<Long, PlaceSnapshot> byId,
                            int rooms, int nights, long leftAfterOtherFixedVnd, List<Warning> warnings) {
        if (nights == 0 || in.lodgingMode() == LodgingMode.NONE) {
            return null;
        }
        if (in.lodgingMode() == LodgingMode.PLACE) {
            return hotelChoice(byId.get(in.lodgingPlaceId()), rooms, nights);
        }

        List<HotelChoice> options = sorted.stream()
                .filter(p -> p.category() == Category.HOTEL && HOTEL_ZONES.contains(p.zone()))
                .filter(p -> p.maxPrice(PriceType.ROOM_PER_NIGHT).isPresent())
                .map(p -> hotelChoice(p, rooms, nights))
                .toList();
        long cap = Math.max(0, Math.min(share(in.budgetVnd(), params.hotelBudgetShare()),
                leftAfterOtherFixedVnd - params.minVisitBudgetPerDayVnd() * in.days()));
        if (options.isEmpty()) {
            warnings.add(new Warning(WarningCode.NO_HOTEL_IN_BUDGET, Map.of("capVnd", cap)));
            return null;
        }

        double m = systemMeanRating(sorted);
        Comparator<HotelChoice> best = Comparator
                .comparingDouble((HotelChoice h) -> hotelScore(h, m)).reversed()
                .thenComparingLong(h -> h.place().id());
        SpendTier tier = params.spendTiers().get(in.spendLevel());

        // Ưu tiên đúng hạng theo mức chi tiêu; hạng đó không vừa ngân sách thì xét mọi hạng.
        List<HotelChoice> fitting = options.stream().filter(h -> h.costVnd() <= cap).toList();
        var inTier = fitting.stream()
                .filter(h -> inRange(h.place().priceLevel(), tier.hotelMinLevel(), tier.hotelMaxLevel()))
                .min(best);
        if (inTier.isPresent()) {
            return inTier.get();
        }
        var anyTier = fitting.stream().min(best);
        if (anyTier.isPresent()) {
            return anyTier.get();
        }

        HotelChoice cheapest = options.stream()
                .min(Comparator.comparingLong(HotelChoice::costVnd).thenComparingLong(h -> h.place().id()))
                .orElseThrow();
        warnings.add(new Warning(WarningCode.NO_HOTEL_IN_BUDGET,
                Map.of("capVnd", cap, "hotelCostVnd", cheapest.costVnd())));
        return cheapest;
    }

    private static HotelChoice hotelChoice(PlaceSnapshot p, int rooms, int nights) {
        long perNight = p.maxPrice(PriceType.ROOM_PER_NIGHT).orElseThrow();
        return new HotelChoice(p, perNight, perNight * rooms * nights);
    }

    /** bayesRating / ln(giá một đêm): ưu tiên khách sạn tốt so với giá. */
    private double hotelScore(HotelChoice h, double systemMean) {
        return bayes(h.place(), systemMean) / Math.log(Math.max(h.pricePerNightVnd(), 2));
    }

    // ---------------------------------------------------------------- bước 3

    FixedCosts fixedCosts(TripInput in, List<PlaceSnapshot> sorted, HotelChoice hotel) {
        long lodging = hotel == null ? 0 : hotel.costVnd();
        long mealPrice = medianMealPrice(sorted, params.spendTiers().get(in.spendLevel()));
        long meals = (long) params.mealsPerDay() * in.days() * in.people() * mealPrice;
        long vehicle = in.transport() == Transport.MOTORBIKE
                ? (long) ceilDiv(in.adults(), params.adultsPerMotorbike()) * in.days()
                        * params.motorbikeRentalPerDayVnd()
                : 0;
        return new FixedCosts(lodging, meals, vehicle, mealPrice);
    }

    /**
     * Trung vị giá một bữa / người (MEAL_PER_PERSON.max) của các quán FOOD đúng hạng mức chi tiêu.
     * Không có quán đúng hạng thì xét mọi quán FOOD; không có quán nào có giá thì dùng {@code fallbackMealVnd}.
     */
    long medianMealPrice(List<PlaceSnapshot> sorted, SpendTier tier) {
        List<PlaceSnapshot> food = sorted.stream()
                .filter(p -> p.category() == Category.FOOD && p.maxPrice(PriceType.MEAL_PER_PERSON).isPresent())
                .toList();
        List<PlaceSnapshot> inTier = food.stream()
                .filter(p -> inRange(p.priceLevel(), tier.foodMinLevel(), tier.foodMaxLevel()))
                .toList();
        List<Long> prices = (inTier.isEmpty() ? food : inTier).stream()
                .map(p -> p.maxPrice(PriceType.MEAL_PER_PERSON).getAsLong())
                .sorted()
                .toList();
        if (prices.isEmpty()) {
            return params.fallbackMealVnd();
        }
        int n = prices.size();
        if (n % 2 == 1) {
            return prices.get(n / 2);
        }
        long sum = prices.get(n / 2 - 1) + prices.get(n / 2);
        return (sum + 1) / 2; // làm tròn lên
    }

    /**
     * Ngân sách nhỏ nhất (làm tròn lên nghìn đồng) để chi được ≥ cố định + 200.000 × ngày, và với AUTO thì
     * khách sạn rẻ nhất còn ≤ 40% ngân sách: {@code max(ceil((cố định + 200.000 × ngày) / 0,9), ceil(khách sạn / 0,4))}.
     * Ở mức này khách sạn rẻ nhất vừa trần AUTO nên không có {@code NO_HOTEL_IN_BUDGET}.
     *
     * @param autoHotelVnd chi phí khách sạn rẻ nhất khi AUTO; 0 khi PLACE/NONE/1 ngày
     */
    long minBudget(long fixedTotal, long autoHotelVnd, int days) {
        long needed = fixedTotal + params.minVisitBudgetPerDayVnd() * days;
        long total = Math.max(ceilRatio(needed, 1 - params.reserveShare()),
                ceilRatio(autoHotelVnd, params.hotelBudgetShare()));
        return ceilDiv(total, 1000) * 1000;
    }

    private static long ceilRatio(long amountVnd, double ratio) {
        return (long) Math.ceil(amountVnd / ratio - EPS);
    }

    // ---------------------------------------------------------------- bước 4

    List<ScoredCandidate> scoreCandidates(TripInput in, List<PlaceSnapshot> sorted, long budgetVisit, double lambda) {
        Set<Long> exclude = new HashSet<>(in.exclude());
        Set<Long> must = new HashSet<>(in.mustInclude());
        Set<String> interests = new LinkedHashSet<>(in.interests());
        List<PlaceSnapshot> pool = sorted.stream()
                .filter(p -> VISIT_CATEGORIES.contains(p.category()) && !exclude.contains(p.id()))
                .toList();

        double m = systemMeanRating(sorted);
        int maxReviews = pool.stream().mapToInt(PlaceSnapshot::reviewCount).max().orElse(0);
        double perDay = Math.max((double) budgetVisit / in.days(), 1.0);
        int visitMinutesPerDay = params.pace().get(in.pace()).visitHours() * 60;

        List<ScoredCandidate> out = new ArrayList<>(pool.size());
        for (PlaceSnapshot p : pool) {
            long matched = p.tags().stream().filter(interests::contains).count();
            double pref = (double) matched / interests.size();
            double rating = bayes(p, m) / 5.0;
            double pop = maxReviews == 0 ? 0 : Math.log1p(p.reviewCount()) / Math.log1p(maxReviews);
            double fit = p.avgVisitMinutes() <= params.fitShareOfDay() * visitMinutesPerDay ? 1.0 : params.fitPenalty();
            long cost = visitCost(p, in.adults(), in.children());
            double costNorm = cost / perDay;
            double score = params.weightPref() * pref + params.weightRating() * rating
                    + params.weightPop() * pop + params.weightFit() * fit - lambda * costNorm;
            out.add(new ScoredCandidate(p, score, cost, costNorm, must.contains(p.id())));
        }
        out.sort(Comparator.comparingDouble(ScoredCandidate::score).reversed()
                .thenComparingLong(c -> c.place().id()));
        return out;
    }

    /**
     * Chi phí cả nhóm tại một điểm: vé người lớn × người lớn + vé trẻ em (thiếu thì dùng vé người lớn) × trẻ em;
     * không có vé thì MEAL_PER_PERSON × số người (cà phê); không có cả hai thì 0. Giá SERVICE là tuỳ chọn, không tính.
     */
    static long visitCost(PlaceSnapshot p, int adults, int children) {
        var adult = p.maxPrice(PriceType.TICKET_ADULT);
        if (adult.isPresent()) {
            long child = p.maxPrice(PriceType.TICKET_CHILD).orElse(adult.getAsLong());
            return adult.getAsLong() * adults + child * children;
        }
        var drink = p.maxPrice(PriceType.MEAL_PER_PERSON);
        return drink.isPresent() ? drink.getAsLong() * (adults + children) : 0;
    }

    /** Bayesian rating: (C·m + n·avg) / (C + n), m = rating trung bình các địa điểm đã có review. */
    double bayes(PlaceSnapshot p, double systemMean) {
        double c = params.bayesC();
        return (c * systemMean + p.reviewCount() * p.avgRating()) / (c + p.reviewCount());
    }

    static double systemMeanRating(List<PlaceSnapshot> sorted) {
        return sorted.stream().filter(p -> p.reviewCount() > 0)
                .mapToDouble(PlaceSnapshot::avgRating).average().orElse(0);
    }

    // ---------------------------------------------------------------- bước 5

    List<Zone> assignZones(TripInput in, List<ScoredCandidate> candidates) {
        Map<Zone, List<ScoredCandidate>> byZone = new EnumMap<>(Zone.class);
        for (ScoredCandidate c : candidates) { // đã sắp theo điểm giảm dần
            byZone.computeIfAbsent(c.place().zone(), z -> new ArrayList<>()).add(c);
        }
        if (byZone.isEmpty()) {
            return List.of();
        }

        Map<Zone, Double> zoneScore = new EnumMap<>(Zone.class);
        Set<Zone> mustZones = EnumSet.noneOf(Zone.class);
        byZone.forEach((zone, list) -> {
            zoneScore.put(zone, list.stream().limit(params.zoneTopN()).mapToDouble(ScoredCandidate::score).sum());
            if (list.stream().anyMatch(ScoredCandidate::mustInclude)) {
                mustZones.add(zone);
            }
        });
        List<Zone> order = byZone.keySet().stream()
                .sorted(Comparator.comparing((Zone z) -> !mustZones.contains(z))
                        .thenComparing(Comparator.comparingDouble(zoneScore::get).reversed())
                        .thenComparing(Comparator.naturalOrder()))
                .toList();

        List<Zone> days = new ArrayList<>(in.days());
        Map<Zone, Integer> used = new EnumMap<>(Zone.class);
        for (int i = 0; i < in.days(); i++) {
            Zone z = i < order.size() ? order.get(i) : repeatZone(byZone, zoneScore, used);
            days.add(z);
            used.merge(z, 1, Integer::sum);
        }
        swapForClosingDays(in.startDate(), days, byZone);
        return days;
    }

    /**
     * Zone cho ngày dư (số ngày > số zone). Mỗi ngày đã gán coi như dùng {@code zoneTopN} ứng viên của zone.
     * Ưu tiên zone còn ≥ {@code zoneTopN} ứng viên chưa dùng, điểm thật cao nhất (không cộng ưu tiên điểm bắt buộc);
     * không zone nào còn đủ thì lấy zone còn nhiều ứng viên nhất.
     */
    private Zone repeatZone(Map<Zone, List<ScoredCandidate>> byZone, Map<Zone, Double> zoneScore,
                            Map<Zone, Integer> used) {
        int n = params.zoneTopN();
        Comparator<Zone> byScore = Comparator.comparingDouble((Zone z) -> zoneScore.get(z)).reversed()
                .thenComparing(Comparator.naturalOrder());
        java.util.function.ToIntFunction<Zone> remaining = z -> byZone.get(z).size() - used.getOrDefault(z, 0) * n;
        return byZone.keySet().stream()
                .filter(z -> remaining.applyAsInt(z) >= n)
                .min(byScore)
                .orElseGet(() -> byZone.keySet().stream()
                        .min(Comparator.comparingInt(remaining).reversed().thenComparing(byScore))
                        .orElseThrow());
    }

    /**
     * Ngày có thứ trùng ngày đóng cửa của phần lớn điểm trong zone thì đổi với ngày đầu tiên khác
     * mà sau khi đổi cả hai ngày đều không rơi vào tình trạng đó.
     */
    private static void swapForClosingDays(LocalDate start, List<Zone> days, Map<Zone, List<ScoredCandidate>> byZone) {
        for (int i = 0; i < days.size(); i++) {
            DayOfWeek di = start.plusDays(i).getDayOfWeek();
            if (!mostlyClosed(byZone.get(days.get(i)), di)) {
                continue;
            }
            for (int j = 0; j < days.size(); j++) {
                DayOfWeek dj = start.plusDays(j).getDayOfWeek();
                if (j != i && days.get(j) != days.get(i)
                        && !mostlyClosed(byZone.get(days.get(i)), dj)
                        && !mostlyClosed(byZone.get(days.get(j)), di)) {
                    Zone tmp = days.get(i);
                    days.set(i, days.get(j));
                    days.set(j, tmp);
                    break;
                }
            }
        }
    }

    static boolean mostlyClosed(List<ScoredCandidate> zoneCandidates, DayOfWeek day) {
        long closed = zoneCandidates.stream().filter(c -> !c.place().isOpenOn(day)).count();
        return closed * 2 > zoneCandidates.size();
    }

    // ---------------------------------------------------------------- tiện ích

    private static long share(long amountVnd, double ratio) {
        return (long) Math.floor(amountVnd * ratio + EPS);
    }

    private static int ceilDiv(int a, int b) {
        return (a + b - 1) / b;
    }

    private static long ceilDiv(long a, long b) {
        return (a + b - 1) / b;
    }

    private static boolean inRange(int v, int min, int max) {
        return v >= min && v <= max;
    }
}
