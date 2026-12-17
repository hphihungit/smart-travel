package vn.smarttravel.itinerary.engine;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import vn.smarttravel.itinerary.engine.DayTimer.DayResult;
import vn.smarttravel.itinerary.engine.DayTimer.Draft;
import vn.smarttravel.itinerary.engine.DayTimer.Timed;
import vn.smarttravel.itinerary.engine.EngineParams.MealWindow;
import vn.smarttravel.itinerary.engine.EngineParams.RouteParams;
import vn.smarttravel.itinerary.engine.EngineParams.SpendTier;
import vn.smarttravel.itinerary.engine.EngineTypes.Category;
import vn.smarttravel.itinerary.engine.EngineTypes.ItemType;
import vn.smarttravel.itinerary.engine.EngineTypes.WarningCode;
import vn.smarttravel.itinerary.engine.EngineTypes.Zone;
import vn.smarttravel.itinerary.engine.Plan.Unscheduled;
import vn.smarttravel.itinerary.engine.Preparation.ScoredCandidate;
import vn.smarttravel.itinerary.engine.Preparation.Warning;
import vn.smarttravel.itinerary.engine.Routing.Point;

/**
 * Bước 6–10 của engine (TECH 7.1) cho một chuyến, chạy sau {@link ItineraryEngine#prepare}. Dùng một lần.
 * Mọi vòng duyệt đi theo thứ tự đã sắp (điểm giảm dần, hoà theo id) nên kết quả tất định.
 */
final class TripPlanner {

    private static final double EPS = 1e-9;
    /** Số điểm tối thiểu mỗi ngày khi chia đều (ngày chỉ có điểm cả ngày được 1 điểm). */
    private static final int MIN_VISITS_PER_DAY = 2;
    /** Một điểm (kể cả đường đi khứ hồi) chiếm từ tỉ lệ này của giờ nhịp độ trở lên thì đủ cho ngày. */
    private static final double DAY_FILLING_SHARE = 0.75;

    private enum Meal { LUNCH, DINNER }

    private record DayBuild(List<ScoredCandidate> visits, DayResult result) {
    }

    private final EngineParams params;
    private final RouteParams rp;
    private final TripInput in;
    private final Preparation prep;
    private final List<PlaceSnapshot> foods;
    private final SpendTier tier;
    private final Routing routing;
    private final DayTimer timer;
    private final Point hotel;
    private final int buffer;
    private final int paceMinutes;

    private final Set<Long> usedVisits = new HashSet<>();
    private final Set<Long> usedFoods = new HashSet<>();
    private final List<Warning> warnings = new ArrayList<>();
    private final List<Unscheduled> unscheduled = new ArrayList<>();

    TripPlanner(EngineParams params, TripInput in, Preparation prep, List<PlaceSnapshot> sortedPlaces) {
        this.params = params;
        this.rp = params.route();
        this.in = in;
        this.prep = prep;
        this.foods = sortedPlaces.stream().filter(p -> p.category() == Category.FOOD).toList();
        this.tier = params.spendTiers().get(in.spendLevel());
        this.routing = new Routing(rp, in.transport(), in.adults(), in.people(), params.adultsPerMotorbike(),
                in.transportArranged());
        this.buffer = params.pace().get(in.pace()).bufferMinutes();
        this.paceMinutes = params.pace().get(in.pace()).visitHours() * 60;
        this.timer = new DayTimer(rp, routing, buffer, prep.fixed().mealPerPersonVnd(), in.adults(), in.children(),
                in.mealsArranged());
        this.hotel = prep.hotel() == null ? null : Point.of(prep.hotel().place());
    }

    Plan generate() {
        warnings.addAll(prep.warnings());
        Map<Integer, List<ScoredCandidate>> mustByDay = assignMustInclude();

        List<DayState> states = new ArrayList<>(in.days());
        // Ngân sách biến đổi (đủ ngân sách: tham quan + dự phòng di chuyển); mỗi ngày tiêu vé + tiền chặng + phần bữa ăn đắt hơn ước tính.
        long variableBudget = prep.variableBudgetVnd();
        long spent = 0;
        boolean tightTrip = prep.budgetVisitVnd() == 0
                || variableBudget / in.days() < params.minVisitBudgetPerDayVnd();
        for (int i = 0; i < in.days(); i++) {
            LocalDate date = in.startDate().plusDays(i);
            Zone zone = i < prep.dayZones().size() ? prep.dayZones().get(i) : null;
            // Phần còn lại chia đều cho các ngày còn lại (ngày trước tiêu ít thì ngày sau được nhiều hơn và ngược lại).
            // Phần còn lại chia cho số ngày còn lại (âm khi ngày trước tiêu quá, vd điểm bắt buộc đắt: giữ âm như cũ —
            // kẹp về 0 cho phần bữa rẻ hơn ước tính bù tiền chặng, lộ trình vượt ngân sách dù có cách giữ). Chuyến eo hẹp (không còn tiền tham quan, hoặc ngân sách
            // biến đổi < mức tham quan tối thiểu mỗi ngày): ngân sách ngày chỉ giới hạn tiền VÉ, tiền chặng/bữa không chặn
            // điểm (đi lại là bắt buộc, vượt → OVER_BUDGET ở bước 10) — không thì tiền chặng chặn cả điểm 0đ. Xét theo
            // CẢ CHUYẾN: ngân sách bình thường mà điểm bắt buộc tiêu hết tiền thì giữ trong ngân sách (ít điểm hơn).
            // Giữ trước tiền vé + chặng khứ hồi (từ khách sạn, không có → tâm zone trung tâm) của điểm bắt buộc các ngày
            // sau (ngày đầu dày hơn không tiêu mất phần của chúng)
            long reserved = 0;
            for (int j = i + 1; j < in.days(); j++) {
                for (ScoredCandidate m : mustByDay.getOrDefault(j, List.of())) {
                    reserved += m.costVnd() + 2 * routing.leg(home(), Point.of(m.place())).costVnd();
                }
            }
            long share = prep.budgetVisitVnd() == 0 ? 0 : (variableBudget - spent - reserved) / (in.days() - i);
            // Eo hẹp giới hạn tiền vé: âm vẫn nhận điểm 0đ. Đi lại đã lo (chặng 0đ) mà âm chỉ vì phần giữ trước (chưa tiêu
            // quá) cũng kẹp về 0 — không thì chặn cả điểm thật sự 0đ và ngày đó trống
            boolean onlyReserved = in.transportArranged() && variableBudget - spent >= 0;
            long dayBudget = tightTrip || onlyReserved ? Math.max(0, share) : share;
            boolean ticketsOnly = tightTrip;
            long mealEstimate = prep.fixed().mealsVnd() * (i + 1) / in.days() - prep.fixed().mealsVnd() * i / in.days();
            DayOfWeek dow = date.getDayOfWeek();
            List<ScoredCandidate> mustToday = mustByDay.getOrDefault(i, List.of());
            int cap = dayCap(i, dayBudget, mustByDay);
            DayPick pick = pick(i, zone, mustToday, dow, dayBudget, ticketsOnly, cap);
            if (mustToday.isEmpty() && !pick.enough()) {
                // Zone của ngày không đủ điểm trong giờ nhịp độ (vd vùng xa với nhịp thư thả) → zone còn dư điểm
                for (Zone alt : borrowableZones(i, zone)) {
                    DayPick altPick = pick(i, alt, mustToday, dow, dayBudget, ticketsOnly, cap);
                    if (altPick.chosen().size() > pick.chosen().size()) {
                        pick = altPick;
                    }
                }
                zone = pick.zone();
            }
            List<ScoredCandidate> ordered = order(pick.chosen());                                        // bước 7
            List<ScoredCandidate> fillPool = new ArrayList<>(pick.pool());
            if (!ticketsOnly) { // eo hẹp: bước 9 chỉ tính tiền vé → không chèn điểm zone khác (chặng xa không bắt buộc)
                fillPool.addAll(pick.borrow());
            }
            DayBuild built = repairAndFill(date, ordered, fillPool, dayBudget, mealEstimate, ticketsOnly,
                    cap);                                                                                 // bước 8–9
            spent += daySpend(built.result(), mealEstimate);
            for (ScoredCandidate v : built.visits()) {
                usedVisits.add(v.place().id());
            }
            markFoods(built.result(), true);
            states.add(new DayState(date, zone, mealEstimate, dayBudget, built));
        }
        fillLeftover(states, variableBudget, tightTrip);

        List<Plan.Day> days = new ArrayList<>(in.days());
        long meals = 0;
        long tickets = 0;
        long transport = prep.fixed().vehicleRentalVnd();
        long other = 0;
        for (int i = 0; i < states.size(); i++) {
            DayState st = states.get(i);
            DayResult r = st.built().result();
            for (Timed t : r.items()) {
                switch (t.draft().type()) {
                    case MEAL -> meals += t.costVnd();
                    case VISIT -> tickets += t.costVnd();
                    case FREE, HOTEL -> other += t.costVnd();
                }
            }
            transport += r.legCostVnd();
            reportRemaining(i + 1, r);
            if (st.built().visits().isEmpty()) {
                warnings.add(new Warning(WarningCode.DAY_UNDERFILLED, Map.of("dayIndex", i + 1)));
            }
            days.add(new Plan.Day(i + 1, st.date(), labelZone(st.zone(), st.built().visits()),
                    r.items().stream().map(Timed::toItem).toList(), r.returnLeg().minutes()));
        }

        // Bước 10
        long lodging = prep.hotel() == null ? 0 : prep.hotel().costVnd();
        Plan.Totals totals = new Plan.Totals(lodging, meals, tickets, transport, other);
        ItineraryEngine.addOverBudget(totals, in.budgetVnd(), warnings);
        return new Plan(prep.hotel(), days, totals, in.budgetVnd(), warnings, unscheduled);
    }

    /** {@code dayBudget}: ngân sách ngày của bước 6–9 (chuyến eo hẹp: chỉ giới hạn tiền vé). */
    private record DayState(LocalDate date, Zone zone, long mealEstimate, long dayBudget, DayBuild built) {
    }

    /** Ghi (hoặc bỏ) các quán của ngày vào danh sách quán đã dùng (bước 8 ưu tiên quán chưa dùng ngày khác). */
    private void markFoods(DayResult r, boolean used) {
        for (Timed t : r.items()) {
            PlaceSnapshot p = t.draft().place();
            if (t.draft().type() == ItemType.MEAL && p != null && p.category() == Category.FOOD) {
                if (used) {
                    usedFoods.add(p.id());
                } else {
                    usedFoods.remove(p.id());
                }
            }
        }
    }

    /**
     * Lượt lấp cuối (bỏ giới hạn số điểm chia đều): giới hạn ở ngày trước có thể chặn điểm mà ngày sau không nhận
     * được (vượt giờ nhịp độ, đóng cửa) → điểm chưa đi (mọi zone, mở cửa ngày đó) được chèn vào ngày còn giờ, theo thứ
     * tự ngày, nếu không tạo vi phạm và phần tiêu thêm (vé + chặng + bữa) không vượt phần ngân sách biến đổi còn lại
     * của cả chuyến. Chuyến eo hẹp: điểm cùng zone của ngày xét như bước 6–9 (chỉ tính tiền vé), điểm zone khác phải
     * trả được cả chặng. Lượt cùng zone dùng đúng hạn mức tiền vé của ngày ở bước 6–9.
     */
    private void fillLeftover(List<DayState> states, long variableBudget, boolean tightTrip) {
        for (int i = 0; i < states.size(); i++) {
            if (tightTrip) { // eo hẹp: điểm cùng zone như bước 6–9 (chỉ tính tiền vé), zone khác phải trả được cả chặng
                fillDay(states, i, variableBudget, true);
            }
            fillDay(states, i, variableBudget, false);
        }
    }

    private void fillDay(List<DayState> states, int i, long variableBudget, boolean sameZoneTicketsOnly) {
        DayState st = states.get(i);
        long totalSpent = states.stream().mapToLong(x -> daySpend(x.built().result(), x.mealEstimate())).sum();
        long budgetFor = prep.budgetVisitVnd() == 0 ? 0 : Math.max(0, variableBudget - totalSpent);
        long spendEstimate = sameZoneTicketsOnly ? Long.MIN_VALUE : st.mealEstimate();
        // Cùng zone (eo hẹp): đúng hạn mức tiền vé của bước 6–9 (gồm vé điểm bắt buộc), chỉ bỏ giới hạn số điểm
        long dayBudget = sameZoneTicketsOnly ? st.dayBudget() : spend(st.built().result(), spendEstimate) + budgetFor;
        DayOfWeek dow = st.date().getDayOfWeek();
        List<ScoredCandidate> pool = prep.candidates().stream()
                .filter(c -> !c.mustInclude() && (!sameZoneTicketsOnly || c.place().zone() == st.zone()))
                .filter(c -> ItineraryEngine.affordable(c, budgetFor))
                .filter(c -> !usedVisits.contains(c.place().id()) && c.place().isOpenOn(dow))
                .toList();
        if (pool.isEmpty()) {
            return;
        }
        markFoods(st.built().result(), false);
        DayBuild filled = fill(st.date(), st.built().visits(), st.built().result(), pool, dayBudget,
                spendEstimate, Integer.MAX_VALUE, new HashSet<>());
        markFoods(filled.result(), true);
        for (ScoredCandidate v : filled.visits()) {
            usedVisits.add(v.place().id());
        }
        states.set(i, new DayState(st.date(), st.zone(), st.mealEstimate(), st.dayBudget(), filled));
    }

    /**
     * Zone hiện ở tên ngày: zone đã gán nếu có điểm thuộc zone đó, không thì zone có nhiều điểm nhất trong ngày (hoà →
     * zone của điểm đi trước) — ngày toàn điểm mượn không mang tên nơi không đến.
     */
    private static Zone labelZone(Zone zone, List<ScoredCandidate> visits) {
        if (visits.isEmpty() || visits.stream().anyMatch(v -> v.place().zone() == zone)) {
            return zone;
        }
        Map<Zone, Long> count = new HashMap<>();
        visits.forEach(v -> count.merge(v.place().zone(), 1L, Long::sum));
        long most = count.values().stream().mapToLong(Long::longValue).max().orElseThrow();
        return visits.stream().map(v -> v.place().zone()).filter(z -> count.get(z) == most).findFirst().orElseThrow();
    }

    // ---------------------------------------------------------------- điểm bắt buộc

    /** Điểm bắt buộc vào ngày đầu tiên có đúng zone và điểm đó mở cửa; không có thì cảnh báo + {@code unscheduled}. */
    private Map<Integer, List<ScoredCandidate>> assignMustInclude() {
        Map<Integer, List<ScoredCandidate>> out = new HashMap<>();
        for (ScoredCandidate c : prep.candidates()) {
            if (!c.mustInclude()) {
                continue;
            }
            long id = c.place().id();
            boolean zoneScheduled = false;
            int day = -1;
            for (int i = 0; i < prep.dayZones().size() && day < 0; i++) {
                if (prep.dayZones().get(i) == c.place().zone()) {
                    zoneScheduled = true;
                    if (c.place().isOpenOn(in.startDate().plusDays(i).getDayOfWeek())) {
                        day = i;
                    }
                }
            }
            if (day >= 0) {
                out.computeIfAbsent(day, d -> new ArrayList<>()).add(c);
            } else if (zoneScheduled) {
                warnings.add(new Warning(WarningCode.PLACE_CLOSED, Map.of("placeId", id)));
                unscheduled.add(new Unscheduled(id, "CLOSED"));
            } else {
                dropMust(id, "NO_DAY_FOR_ZONE");
            }
        }
        return out;
    }

    private void dropMust(long placeId, String reason) {
        warnings.add(new Warning(WarningCode.MUST_INCLUDE_DROPPED, Map.of("placeId", placeId, "reason", reason)));
        unscheduled.add(new Unscheduled(placeId, reason));
    }

    // ---------------------------------------------------------------- bước 6

    /** Ứng viên và lựa chọn bước 6 của một ngày theo một zone. */
    private record DayPick(Zone zone, List<ScoredCandidate> pool, List<ScoredCandidate> borrow,
                           List<ScoredCandidate> chosen, boolean enough) {
    }

    /**
     * Bước 6 cho ngày {@code i} với zone {@code zone}: ứng viên cùng zone (chưa đi, mở cửa, trả được), ứng viên mượn
     * từ zone khác ({@link #borrowableZones}), rồi {@link #select}. {@code enough}: đủ {@code MIN_VISITS_PER_DAY}
     * điểm, hoặc là một điểm cả ngày.
     */
    private DayPick pick(int i, Zone zone, List<ScoredCandidate> must, DayOfWeek dow, long dayBudget,
                         boolean ticketsOnly, int cap) {
        if (zone == null) {
            List<ScoredCandidate> chosen = select(must, List.of(), List.of(), dayBudget, ticketsOnly, cap);
            return new DayPick(null, List.of(), List.of(), chosen, true);
        }
        List<ScoredCandidate> open = prep.candidates().stream()
                .filter(c -> !c.mustInclude())
                .filter(c -> ItineraryEngine.affordable(c, dayBudget))
                .filter(c -> !usedVisits.contains(c.place().id()) && c.place().isOpenOn(dow))
                .toList();
        Set<Zone> borrowable = borrowableZones(i, zone);
        List<ScoredCandidate> pool = open.stream().filter(c -> c.place().zone() == zone).toList();
        List<ScoredCandidate> borrow = open.stream()
                .filter(c -> c.place().zone() != zone && borrowable.contains(c.place().zone())).toList();
        List<ScoredCandidate> chosen = select(must, pool, borrow, dayBudget, ticketsOnly, cap);
        boolean enough = chosen.size() >= Math.min(MIN_VISITS_PER_DAY, cap)
                || chosen.size() == 1 && fillsDay(chosen.getFirst());
        return new DayPick(zone, pool, borrow, chosen, enough);
    }

    /**
     * Điểm bắt buộc vào trước; sau đó tham lam theo {@code S/(1+CostNorm)} × 0,8^(số điểm cùng loại đã chọn), lấy
     * ứng viên cùng zone trước rồi mới tới ứng viên mượn ({@code borrow}), tới khi đủ {@code cap} điểm.
     * Bỏ qua ứng viên làm vượt số giờ của nhịp độ (tham quan + đệm + di chuyển ước tính theo thứ tự chọn)
     * hoặc làm vượt ngân sách của ngày (vé + tiền chặng ước tính; điểm 0đ vẫn tốn tiền chặng), rồi xét tiếp
     * ứng viên sau. Ngày chưa có điểm nào mà không ứng viên cùng zone nào vừa giờ nhịp độ (điểm cả ngày, vd Bà Nà
     * 480' với nhịp vừa) thì lấy ứng viên cùng zone tốt nhất vừa ngân sách làm điểm duy nhất.
     */
    private List<ScoredCandidate> select(List<ScoredCandidate> must, List<ScoredCandidate> pool,
                                         List<ScoredCandidate> borrow, long dayBudget, boolean ticketsOnly, int cap) {
        List<ScoredCandidate> chosen = new ArrayList<>(must);
        int minutes = 0;
        long cost = 0;
        Point last = hotel;
        for (ScoredCandidate c : must) {
            Routing.Leg leg = routing.leg(last, Point.of(c.place()));
            minutes += leg.minutes() + c.place().avgVisitMinutes() + buffer;
            cost += c.costVnd() + (ticketsOnly ? 0 : leg.costVnd());
            last = Point.of(c.place());
        }
        Set<Long> taken = new HashSet<>();
        for (List<ScoredCandidate> source : List.of(pool, borrow)) {
            while (chosen.size() < cap) {
                ScoredCandidate best = null;
                double bestKey = 0;
                int bestAdd = 0;
                long bestCost = 0;
                // Điểm đầu tiên của ngày được vượt giờ nhịp độ khi không ứng viên cùng zone nào vừa (điểm cả ngày)
                boolean lone = chosen.isEmpty() && source == pool && pool.stream().noneMatch(c ->
                        routing.leg(hotel, Point.of(c.place())).minutes() + c.place().avgVisitMinutes() + buffer
                                <= paceMinutes);
                for (ScoredCandidate c : source) {
                    if (taken.contains(c.place().id())) {
                        continue;
                    }
                    Routing.Leg leg = routing.leg(last, Point.of(c.place()));
                    int add = leg.minutes() + c.place().avgVisitMinutes() + buffer;
                    // Eo hẹp chỉ bỏ qua tiền chặng tới điểm cùng zone (đi lại bắt buộc); điểm mượn zone khác phải trả được cả chặng
                    long addCost = c.costVnd() + (ticketsOnly && source == pool ? 0 : leg.costVnd());
                    if ((!lone && minutes + add > paceMinutes) || cost + addCost > dayBudget) {
                        continue;
                    }
                    double key = adjustedScore(c, chosen);
                    if (best == null || key > bestKey + EPS) { // pool đã sắp theo id khi hoà điểm gốc
                        best = c;
                        bestKey = key;
                        bestAdd = add;
                        bestCost = addCost;
                    }
                }
                if (best == null) {
                    break;
                }
                chosen.add(best);
                taken.add(best.place().id());
                minutes += bestAdd;
                cost += bestCost;
                last = Point.of(best.place());
            }
        }
        return chosen;
    }

    /**
     * Số điểm tối đa của ngày {@code i} để chia đều phần còn lại: ceil(ứng viên chưa đi / số ngày còn lại), ít nhất 1
     * (không đặt sàn 2: ít điểm hơn 2 × số ngày thì sàn 2 làm ngày cuối trống). Không tính điểm cả ngày
     * (≥ {@code mealInsideMinVisitMinutes}) và các ngày mà zone chỉ còn điểm cả ngày. Dữ liệu nhiều thì không chặn (giờ
     * nhịp độ chặn trước); ít thì ngày đầu không lấy hết. Điểm bị chặn mà ngày sau không nhận được thì
     * {@link #fillLeftover} chèn lại.
     */
    private int dayCap(int i, long dayBudget, Map<Integer, List<ScoredCandidate>> mustByDay) {
        long remaining = prep.candidates().stream()
                .filter(c -> !c.mustInclude() && !fullDay(c) && !usedVisits.contains(c.place().id()))
                .filter(c -> ItineraryEngine.affordable(c, dayBudget))
                .count();
        for (int j = i; j < in.days(); j++) {
            remaining += mustByDay.getOrDefault(j, List.of()).size();
        }
        int days = 0;
        for (int j = i; j < in.days(); j++) {
            Zone z = j < prep.dayZones().size() ? prep.dayZones().get(j) : null;
            boolean spreadable = prep.candidates().stream().anyMatch(c -> c.place().zone() == z && !fullDay(c)
                    && !usedVisits.contains(c.place().id()));
            if (spreadable || j == i) {
                days++;
            }
        }
        return (int) Math.max(1, (remaining + days - 1) / days);
    }

    /**
     * Zone được mượn điểm cho ngày {@code i}: khác zone của ngày, và hoặc không còn ngày nào sau đi zone đó, hoặc
     * zone đó còn nhiều hơn {@code MIN_VISITS_PER_DAY} × số ngày sau của nó điểm chưa đi (không lấy mất của ngày sau).
     */
    private Set<Zone> borrowableZones(int i, Zone zone) {
        Set<Zone> out = java.util.EnumSet.noneOf(Zone.class);
        for (Zone z : Zone.values()) {
            if (z == zone) {
                continue;
            }
            long later = prep.dayZones().stream().skip(i + 1L).filter(d -> d == z).count();
            long unused = prep.candidates().stream()
                    .filter(c -> c.place().zone() == z && !c.mustInclude() && !usedVisits.contains(c.place().id()))
                    .count();
            if (later == 0 || unused > MIN_VISITS_PER_DAY * later) {
                out.add(z);
            }
        }
        return out;
    }

    /**
     * Một điểm đủ cho cả ngày: điểm cả ngày, hoặc đường đi khứ hồi từ khách sạn (không có → tâm các ứng viên zone
     * TRUNG_TAM) + tham quan + đệm ≥ {@code DAY_FILLING_SHARE} giờ nhịp độ (vd Mỹ Sơn với nhịp thư thả) — ngày đó không
     * đổi sang zone khác chỉ để đủ 2 điểm.
     */
    private boolean fillsDay(ScoredCandidate c) {
        int minutes = 2 * routing.leg(home(), Point.of(c.place())).minutes() + c.place().avgVisitMinutes() + buffer;
        return fullDay(c) || minutes >= DAY_FILLING_SHARE * paceMinutes;
    }

    private Point home() {
        if (hotel != null) {
            return hotel;
        }
        List<Point> central = prep.candidates().stream().filter(c -> c.place().zone() == Zone.TRUNG_TAM)
                .map(c -> Point.of(c.place())).toList();
        List<Point> pts = central.isEmpty()
                ? prep.candidates().stream().map(c -> Point.of(c.place())).toList() : central;
        return pts.isEmpty() ? null : centroid(pts);
    }

    /** Điểm chiếm gần cả ngày (vd Bà Nà, Cù Lao Chàm): không tính vào việc chia đều số điểm. */
    private boolean fullDay(ScoredCandidate c) {
        return c.place().avgVisitMinutes() >= rp.mealInsideMinVisitMinutes();
    }

    private double adjustedScore(ScoredCandidate c, List<ScoredCandidate> chosen) {
        double base = c.score() / (1 + c.costNorm());
        long same = chosen.stream().filter(x -> x.place().category() == c.place().category()).count();
        double penalty = Math.pow(rp.sameCategoryPenalty(), same);
        return base >= 0 ? base * penalty : base / penalty;
    }

    // ---------------------------------------------------------------- bước 7

    /** Nearest-neighbor từ khách sạn (không có thì từ tâm các điểm đã chọn), rồi 2-opt trên chu trình. */
    private List<ScoredCandidate> order(List<ScoredCandidate> chosen) {
        if (chosen.size() < 2) {
            return chosen;
        }
        List<Point> pts = chosen.stream().map(c -> Point.of(c.place())).toList();
        Point start = hotel != null ? hotel : centroid(pts);
        List<Integer> idx = routing.twoOpt(start, pts, routing.nearestNeighbor(start, pts));
        return idx.stream().map(chosen::get).toList();
    }

    private static Point centroid(List<Point> pts) {
        return new Point(pts.stream().mapToDouble(Point::lat).average().orElseThrow(),
                pts.stream().mapToDouble(Point::lng).average().orElseThrow());
    }

    // ---------------------------------------------------------------- bước 8 (chèn bữa ăn)

    /**
     * Xếp bữa ăn quanh các điểm theo thứ tự cho trước. Trước mỗi điểm, nếu đã tới khung bữa, hoặc ăn ngay SAU điểm đó
     * (mô phỏng thật: chờ mở cửa, phút đệm, đường tới quán) sẽ trễ khung bữa / làm ngày kết thúc sau giờ cuối ngày, thì
     * ăn trước; riêng điểm dài (≥ {@code mealInsideMinVisitMinutes}, vd khu du lịch cả ngày) phủ được bữa thì ăn ngay
     * trong điểm đó.
     * Hết điểm mà chưa ăn thì thêm bữa còn thiếu ở cuối ngày.
     */
    private DayResult buildDay(LocalDate date, List<ScoredCandidate> visits) {
        if (in.mealsArranged()) { // bữa ăn đã lo sẵn: không xếp bữa, không chừa giờ
            return timer.run(date, hotel, visits.stream().map(v -> visitDraft(v.place())).toList());
        }
        List<Draft> drafts = new ArrayList<>();
        Set<Long> dayFoods = new HashSet<>();
        Set<Meal> done = new HashSet<>();
        for (ScoredCandidate v : visits) {
            Draft visit = visitDraft(v.place());
            boolean added = false;
            for (Meal meal : Meal.values()) {
                if (added || done.contains(meal)) {
                    continue;
                }
                MealWindow w = window(meal);
                DayResult r = timer.run(date, hotel, drafts);
                int t = r.cursorMinute();
                List<Draft> tmp = new ArrayList<>(drafts);
                tmp.add(visit);
                DayResult rv = timer.run(date, hotel, tmp);
                Timed tv = rv.items().getLast();
                if (t < w.fromMinute() && preferMealAfter(meal, date, drafts, r, rv, visit, dayFoods)) {
                    continue;
                }
                if (t < w.fromMinute() && visit.durationMinutes() >= rp.mealInsideMinVisitMinutes()) {
                    int s = Math.max(tv.start(), w.fromMinute());
                    if (!tv.violation() && s <= w.toMinute() && s + w.durationMinutes() <= tv.end()) {
                        drafts.add(visit);
                        drafts.add(mealDraft(meal, v.place()));
                        added = true;
                        done.add(meal);
                        continue;
                    }
                }
                drafts.add(foodMeal(meal, date, r, dayFoods, Point.of(v.place())));
                done.add(meal);
            }
            if (!added) {
                drafts.add(visit);
            }
        }
        for (Meal meal : Meal.values()) {
            if (!done.contains(meal)) {
                drafts.add(foodMeal(meal, date, timer.run(date, hotel, drafts), dayFoods, null));
            }
        }
        return timer.run(date, hotel, drafts);
    }

    /**
     * Có nên để bữa SAU lượt tham quan {@code visit} (chưa tới khung bữa) không. Mô phỏng thật (chờ mở cửa, phút đệm,
     * đường tới quán), không chỉ so giờ kết thúc của điểm:
     * <ul>
     *   <li>ăn sau mà trễ khung bữa hoặc ngày kết thúc sau giờ cuối ngày → không (ăn trước);</li>
     *   <li>ăn sau ở quán thật → có;</li>
     *   <li>ăn sau chỉ được "ăn tại chỗ" (không quán nào tới kịp) → trừ khi ăn TRƯỚC ở quán thật xếp được (bữa và
     *       điểm không vi phạm, ngày không kết thúc sau giờ cuối ngày) VÀ không làm cụm bữa + điểm xong muộn hơn.</li>
     * </ul>
     * Mọi lần chọn quán ở đây dùng bản sao {@code dayFoods}.
     */
    private boolean preferMealAfter(Meal meal, LocalDate date, List<Draft> drafts, DayResult beforeVisit,
                                    DayResult afterVisit, Draft visit, Set<Long> dayFoods) {
        List<Draft> after = new ArrayList<>(afterVisit.items().stream().map(Timed::draft).toList());
        Draft mealAfter = foodMeal(meal, date, afterVisit, new HashSet<>(dayFoods), null);
        after.add(mealAfter);
        DayResult ra = timer.run(date, hotel, after);
        if (ra.items().getLast().violation() || ra.endMinute() > rp.dayEndMinute()) {
            return false;
        }
        if (mealAfter.place() != null) {
            return true;
        }
        Draft mealBefore = foodMeal(meal, date, beforeVisit, new HashSet<>(dayFoods), Point.of(visit.place()));
        if (mealBefore.place() == null) {
            return true;
        }
        List<Draft> before = new ArrayList<>(drafts);
        before.add(mealBefore);
        before.add(visit);
        DayResult rb = timer.run(date, hotel, before);
        List<Timed> items = rb.items();
        boolean beforeClean = !items.get(items.size() - 2).violation() && !items.getLast().violation()
                && rb.endMinute() <= rp.dayEndMinute();
        // Ăn trước chỉ đáng khi không làm cả cụm bữa + điểm xong muộn hơn (vd không ngồi chờ cả buổi sáng để ăn trưa
        // rồi mới đi điểm xa).
        return !(beforeClean && rb.endMinute() <= ra.endMinute());
    }

    private MealWindow window(Meal meal) {
        return meal == Meal.LUNCH ? rp.lunch() : rp.dinner();
    }

    /** Buổi suy từ giờ bắt đầu; khung bữa gắn theo loại bữa (không suy từ giờ đến). */
    private Draft mealDraft(Meal meal, PlaceSnapshot place) {
        MealWindow w = window(meal);
        return new Draft(ItemType.MEAL, null, place, null, null, w.durationMinutes(), null, false, w);
    }

    private static Draft visitDraft(PlaceSnapshot p) {
        return new Draft(ItemType.VISIT, null, p, null, null, p.avgVisitMinutes(), null, false, null);
    }

    /**
     * Quán FOOD gần vị trí hiện tại nhất, mở cửa trọn bữa và bắt đầu được trong khung bữa. Các tầng "vừa túi"
     * (giá bữa ≤ trung vị đã tính vào chi phí cố định, và: đúng hạng chưa dùng trong chuyến → hạng rẻ hơn chưa dùng
     * → đúng hạng/rẻ hơn đã dùng ở ngày khác) xét trước,
     * trong {@code mealMaxTravelMinutes} phút (không có vị trí → mọi quán); không có thì quán đúng hạng/rẻ hơn nhưng giá
     * trên trung vị trong tầm đó (RẺ NHẤT trước); vẫn không có thì lặp lại hai bước trên không giới hạn quãng đường;
     * cuối cùng mới tới quán vượt hạng (chưa dùng hôm nay → bất kỳ, rẻ nhất trước).
     * Không quán nào tới kịp → bữa không gắn địa điểm (ăn tại chỗ, giá = trung vị giá bữa).
     * Chưa có vị trí (không khách sạn, bữa là mục đầu ngày) thì đo khoảng cách từ {@code next} (điểm tham quan kế tiếp)
     * để không chọn quán ở xa chỉ vì id nhỏ; giờ đến quán vẫn tính như timer (chặng 0).
     */
    private Draft foodMeal(Meal meal, LocalDate date, DayResult r, Set<Long> dayFoods, Point next) {
        MealWindow w = window(meal);
        Point from = r.cursor() != null ? r.cursor() : hotel;
        Point rankFrom = from != null ? from : next;
        DayOfWeek dow = date.getDayOfWeek();
        List<PlaceSnapshot> withinBudget = foods.stream().filter(this::mealWithinEstimate).toList();
        List<List<PlaceSnapshot>> affordable = List.of(
                withinBudget.stream().filter(f -> inTier(f) && !usedFoods.contains(f.id()) && !dayFoods.contains(f.id()))
                        .toList(),
                withinBudget.stream().filter(f -> f.priceLevel() < tier.foodMinLevel()
                        && !usedFoods.contains(f.id()) && !dayFoods.contains(f.id())).toList(),
                withinBudget.stream().filter(f -> f.priceLevel() <= tier.foodMaxLevel() && !dayFoods.contains(f.id()))
                        .toList());
        List<List<PlaceSnapshot>> tierAny = List.of(
                foods.stream().filter(f -> f.priceLevel() <= tier.foodMaxLevel() && !dayFoods.contains(f.id())).toList());
        List<List<PlaceSnapshot>> pricier = List.of(
                foods.stream().filter(f -> !dayFoods.contains(f.id())).toList(),
                foods);
        record Attempt(List<List<PlaceSnapshot>> tiers, int maxTravel, boolean cheapestFirst) {
        }
        int cap = rp.mealMaxTravelMinutes();
        for (Attempt attempt : List.of(new Attempt(affordable, cap, false), new Attempt(tierAny, cap, true),
                new Attempt(affordable, Integer.MAX_VALUE, false), new Attempt(tierAny, Integer.MAX_VALUE, true),
                new Attempt(pricier, Integer.MAX_VALUE, true))) {
            int maxTravel = attempt.maxTravel();
            for (List<PlaceSnapshot> list : attempt.tiers()) {
                PlaceSnapshot best = null;
                double bestKm = 0;
                long bestPrice = 0;
                for (PlaceSnapshot f : list) {
                    Point fp = Point.of(f);
                    if (routing.leg(rankFrom, fp).minutes() > maxTravel) {
                        continue;
                    }
                    int arrive = Math.max(r.cursorMinute() + routing.leg(from, fp).minutes(), w.fromMinute());
                    int start = DayTimer.earliestOpen(f, dow, arrive, w.durationMinutes());
                    if (start < 0 || start > w.toMinute()) {
                        continue;
                    }
                    double km = rankFrom == null ? 0 : routing.roadKm(rankFrom, fp);
                    long price = mealPrice(f);
                    boolean better = best == null
                            || (attempt.cheapestFirst() && price != bestPrice ? price < bestPrice : km < bestKm - EPS);
                    if (better) {
                        best = f;
                        bestKm = km;
                        bestPrice = price;
                    }
                }
                if (best != null) {
                    dayFoods.add(best.id());
                    return mealDraft(meal, best);
                }
            }
        }
        return mealDraft(meal, null);
    }

    /** Giá một bữa / người (thiếu giá → coi bằng trung vị) không vượt trung vị đã tính vào chi phí cố định. */
    private boolean mealWithinEstimate(PlaceSnapshot f) {
        return mealPrice(f) <= prep.fixed().mealPerPersonVnd();
    }

    private long mealPrice(PlaceSnapshot f) {
        return f.maxPrice(EngineTypes.PriceType.MEAL_PER_PERSON).orElse(prep.fixed().mealPerPersonVnd());
    }

    private boolean inTier(PlaceSnapshot f) {
        return f.priceLevel() >= tier.foodMinLevel() && f.priceLevel() <= tier.foodMaxLevel();
    }

    // ---------------------------------------------------------------- bước 9

    /**
     * Sửa lỗi: vi phạm = ngoài giờ / đóng cửa / bữa trễ khung / kết thúc sau 21:00, cộng 1 nếu tiêu quá ngân sách ngày
     * mà còn điểm không bắt buộc để bỏ. Tối đa {@code maxRepairRounds} vòng đổi chỗ 2 điểm kề nhau (chọn cách đổi
     * giảm vi phạm nhiều nhất); không đổi được (hoặc hết vòng) thì bỏ điểm: vi phạm giờ → điểm có S thấp nhất (bắt buộc
     * bỏ sau cùng), chỉ vượt ngân sách → điểm không bắt buộc có S thấp nhất; lặp tới khi hết vi phạm.
     * Sau đó còn hơn {@code fillFreeMinutes} phút trống và chưa đủ {@code cap} điểm thì chèn ứng viên tốt nhất vào vị trí rẻ nhất nếu không tạo
     * vi phạm, không vượt giờ nhịp độ và không làm tiêu quá ngân sách ngày.
     */
    private DayBuild repairAndFill(LocalDate date, List<ScoredCandidate> ordered, List<ScoredCandidate> pool,
                                   long dayBudget, long mealEstimate, boolean ticketsOnly, int cap) {
        // Ngày eo hẹp chỉ đếm tiền vé vào ngân sách ngày (xem generate)
        long spendEstimate = ticketsOnly ? Long.MIN_VALUE : mealEstimate;
        List<ScoredCandidate> visits = new ArrayList<>(ordered);
        DayResult r = buildDay(date, visits);
        int rounds = 0;
        Set<Long> rejected = new HashSet<>();
        while (badness(r, visits, dayBudget, spendEstimate) > 0 && !visits.isEmpty()) {
            if (rounds < rp.maxRepairRounds()) {
                rounds++;
                List<ScoredCandidate> bestOrder = null;
                DayResult bestResult = null;
                int best = badness(r, visits, dayBudget, spendEstimate);
                for (int i = 0; i + 1 < visits.size(); i++) {
                    List<ScoredCandidate> swapped = new ArrayList<>(visits);
                    swapped.set(i, visits.get(i + 1));
                    swapped.set(i + 1, visits.get(i));
                    DayResult r2 = buildDay(date, swapped);
                    int b2 = badness(r2, swapped, dayBudget, spendEstimate);
                    if (b2 < best) {
                        bestOrder = swapped;
                        bestResult = r2;
                        best = b2;
                    }
                }
                if (bestOrder != null) {
                    visits = bestOrder;
                    r = bestResult;
                    continue;
                }
            }
            boolean timing = r.violations(rp.dayEndMinute()) > 0;
            ScoredCandidate drop = visits.stream()
                    .filter(c -> timing || !c.mustInclude())
                    .min(Comparator.comparing(ScoredCandidate::mustInclude)
                            .thenComparingDouble(ScoredCandidate::score)
                            .thenComparing(Comparator.comparingLong((ScoredCandidate c) -> c.place().id()).reversed()))
                    .orElseThrow();
            visits.remove(drop);
            rejected.add(drop.place().id());
            if (drop.mustInclude()) {
                dropMust(drop.place().id(), "NO_TIME");
            }
            r = buildDay(date, visits);
        }

        // Thứ tự sau bước 7 có thể dài hơn ước tính lúc chọn (điểm mượn xa) → bỏ điểm không bắt buộc S thấp nhất
        // tới khi vừa giờ nhịp độ (giữ điểm duy nhất của ngày, vd điểm cả ngày)
        while (visits.size() > 1 && r.visitBusyMinutes(buffer) > paceMinutes) {
            ScoredCandidate drop = visits.stream()
                    .filter(c -> !c.mustInclude())
                    .min(Comparator.comparingDouble(ScoredCandidate::score)
                            .thenComparing(Comparator.comparingLong((ScoredCandidate c) -> c.place().id()).reversed()))
                    .orElse(null);
            if (drop == null) {
                break;
            }
            visits.remove(drop);
            rejected.add(drop.place().id());
            r = buildDay(date, visits);
        }
        return fill(date, visits, r, pool, dayBudget, spendEstimate, cap, rejected);
    }

    /**
     * Còn hơn {@code fillFreeMinutes} phút trống (giờ nhịp độ) và chưa đủ {@code cap} điểm thì chèn ứng viên đầu tiên
     * của {@code pool} (đã sắp theo điểm) vào vị trí rẻ nhất nếu không tạo vi phạm, không vượt giờ nhịp độ và không làm
     * tiêu quá ngân sách ngày.
     */
    private DayBuild fill(LocalDate date, List<ScoredCandidate> start, DayResult startResult, List<ScoredCandidate> pool,
                          long dayBudget, long spendEstimate, int cap, Set<Long> rejected) {
        List<ScoredCandidate> visits = new ArrayList<>(start);
        DayResult r = startResult;
        boolean inserted = true;
        while (inserted && visits.size() < cap && paceMinutes - r.visitBusyMinutes(buffer) > rp.fillFreeMinutes()) {
            inserted = false;
            long spent = spend(r, spendEstimate);
            for (ScoredCandidate c : pool) {
                long id = c.place().id();
                if (rejected.contains(id) || visits.contains(c) || spent + c.costVnd() > dayBudget) {
                    continue;
                }
                List<ScoredCandidate> cand = new ArrayList<>(visits);
                cand.add(cheapestPosition(visits, c), c);
                DayResult r2 = buildDay(date, cand);
                rejected.add(id);
                if (r2.violations(rp.dayEndMinute()) == 0 && r2.visitBusyMinutes(buffer) <= paceMinutes
                        && spend(r2, spendEstimate) <= dayBudget) {
                    visits = cand;
                    r = r2;
                    inserted = true;
                    break;
                }
            }
        }
        return new DayBuild(List.copyOf(visits), r);
    }

    /** Số vi phạm giờ, cộng 1 nếu tiêu quá ngân sách ngày mà còn điểm không bắt buộc để bỏ. */
    private int badness(DayResult r, List<ScoredCandidate> visits, long dayBudget, long mealEstimate) {
        int v = r.violations(rp.dayEndMinute());
        boolean droppable = visits.stream().anyMatch(c -> !c.mustInclude());
        return droppable && spend(r, mealEstimate) > dayBudget ? v + 1 : v;
    }

    /** {@link #daySpend}; {@code mealEstimate == Long.MIN_VALUE} (ngày eo hẹp) → chỉ tiền vé. */
    private static long spend(DayResult r, long mealEstimate) {
        if (mealEstimate != Long.MIN_VALUE) {
            return daySpend(r, mealEstimate);
        }
        long tickets = 0;
        for (Timed t : r.items()) {
            if (t.draft().type() == ItemType.VISIT) {
                tickets += t.costVnd();
            }
        }
        return tickets;
    }

    /** Tiền ngày tiêu từ ngân sách biến đổi: vé + mọi chặng + (tiền bữa thật − ước tính bữa của ngày). */
    private static long daySpend(DayResult r, long mealEstimate) {
        long tickets = 0;
        long meals = 0;
        for (Timed t : r.items()) {
            if (t.draft().type() == ItemType.VISIT) {
                tickets += t.costVnd();
            } else if (t.draft().type() == ItemType.MEAL) {
                meals += t.costVnd();
            }
        }
        return tickets + r.legCostVnd() + meals - mealEstimate;
    }

    /** Vị trí chèn làm tăng quãng đường ít nhất (đầu/cuối nối với khách sạn nếu có); hoà thì vị trí sớm nhất. */
    private int cheapestPosition(List<ScoredCandidate> visits, ScoredCandidate c) {
        Point p = Point.of(c.place());
        int bestPos = 0;
        double bestAdd = Double.MAX_VALUE;
        for (int k = 0; k <= visits.size(); k++) {
            Point prev = k == 0 ? hotel : Point.of(visits.get(k - 1).place());
            Point next = k == visits.size() ? hotel : Point.of(visits.get(k).place());
            double add = km(prev, p) + km(p, next) - km(prev, next);
            if (add < bestAdd - EPS) {
                bestAdd = add;
                bestPos = k;
            }
        }
        return bestPos;
    }

    private double km(Point a, Point b) {
        return a == null || b == null ? 0 : routing.roadKm(a, b);
    }

    /** Vi phạm còn lại sau bước 9 (thường không còn) thành cảnh báo. */
    private void reportRemaining(int dayIndex, DayResult r) {
        ItineraryEngine.reportTimingWarnings(dayIndex, r, rp.dayEndMinute(), warnings);
    }
}
