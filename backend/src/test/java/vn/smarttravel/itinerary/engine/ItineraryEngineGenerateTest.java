package vn.smarttravel.itinerary.engine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.smarttravel.itinerary.engine.EngineFixture.MONDAY;
import static vn.smarttravel.itinerary.engine.EngineFixture.request;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.stream.Stream;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import vn.smarttravel.itinerary.engine.EngineExceptions.TripValidationException;
import vn.smarttravel.itinerary.engine.EngineParams.RouteParams;
import vn.smarttravel.itinerary.engine.EngineTypes.Category;
import vn.smarttravel.itinerary.engine.EngineTypes.ItemType;
import vn.smarttravel.itinerary.engine.EngineTypes.LodgingMode;
import vn.smarttravel.itinerary.engine.EngineTypes.Pace;
import vn.smarttravel.itinerary.engine.EngineTypes.Prearranged;
import vn.smarttravel.itinerary.engine.EngineTypes.PriceType;
import vn.smarttravel.itinerary.engine.EngineTypes.Slot;
import vn.smarttravel.itinerary.engine.EngineTypes.SpendLevel;
import vn.smarttravel.itinerary.engine.EngineTypes.Transport;
import vn.smarttravel.itinerary.engine.EngineTypes.WarningCode;
import vn.smarttravel.itinerary.engine.EngineTypes.Zone;
import vn.smarttravel.itinerary.engine.PlaceSnapshot.Price;
import vn.smarttravel.itinerary.engine.Plan.DayInput;
import vn.smarttravel.itinerary.engine.Plan.Item;
import vn.smarttravel.itinerary.engine.Plan.ItemInput;
import vn.smarttravel.itinerary.engine.Preparation.ScoredCandidate;
import vn.smarttravel.itinerary.engine.Routing.Point;

/** Bước 6–10 và recompute (TECH 7.1, mục 8: ≥ 12 case). */
class ItineraryEngineGenerateTest {

    private static final EngineParams PARAMS = EngineParams.defaults();
    private static final RouteParams RP = PARAMS.route();

    private final ItineraryEngine engine = new ItineraryEngine(PARAMS);
    private final List<PlaceSnapshot> places = EngineFixture.places();
    /** Điểm tham quan 0đ thật của fixture (không vé, không giá đồ uống, không giá dịch vụ). */
    private static final Set<Long> FREE_IDS = Set.of(1L, 3L, 5L, 7L, 12L);

    private Plan generate(EngineFixture.Builder b) {
        return engine.generate(b.build(), places);
    }

    private static List<Item> items(Plan p, ItemType type) {
        return p.days().stream().flatMap(d -> d.items().stream()).filter(i -> i.type() == type).toList();
    }

    private static List<Long> visitIds(Plan.Day d) {
        return d.items().stream().filter(i -> i.type() == ItemType.VISIT).map(i -> i.place().id()).toList();
    }

    private static boolean hasWarning(Plan p, WarningCode code) {
        return p.warnings().stream().anyMatch(w -> w.code() == code);
    }

    private static int min(LocalTime t) {
        return DayTimer.minuteOf(t);
    }

    @Nested
    class Generate {

        @Test
        void enoughBudgetGivesEveryDayVisitsLunchAndDinner() {
            Plan p = generate(request());

            assertThat(p.hotel().place().id()).isEqualTo(23);
            assertThat(p.days()).hasSize(3);
            assertThat(p.days()).extracting(Plan.Day::dayIndex).containsExactly(1, 2, 3);
            assertThat(p.days()).extracting(Plan.Day::date)
                    .containsExactly(EngineFixture.TUESDAY, EngineFixture.TUESDAY.plusDays(1), EngineFixture.TUESDAY.plusDays(2));
            for (Plan.Day d : p.days()) {
                assertThat(d.zone()).isNotNull();
                assertThat(visitIds(d)).as("ngày %d", d.dayIndex()).isNotEmpty();
                List<Item> meals = d.items().stream().filter(i -> i.type() == ItemType.MEAL).toList();
                assertThat(meals).hasSize(2);
                assertThat(meals.get(1).slot()).isEqualTo(Slot.EVENING);
                assertThat(d.returnTravelMinutes()).isPositive();
            }
            assertThat(p.warnings()).isEmpty();
            assertThat(p.unscheduled()).isEmpty();
        }

        @Test
        void budgetBelowFixedCostsBuysNoTicketsFromTheTransportReserve() {
            // Trước đây 422. Chi được (≤ 900.000) không đủ bữa ăn + thuê xe → không còn đồng nào cho vé, kể cả phần
            // dự phòng di chuyển; chỉ xếp điểm 0đ, không khách sạn, tổng vượt → OVER_BUDGET
            for (long budget : new long[] {0, 500_000, 1_000_000}) {
                Plan p = generate(request().budget(budget));
                assertThat(p.hotel()).isNull();
                assertThat(p.totals().ticketsVnd()).as("%d", budget).isZero();
                assertThat(items(p, ItemType.VISIT)).as("%d", budget).isNotEmpty();
                assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).isEqualTo(p.totals().grandVnd() > budget);
                assertThat(hasWarning(p, WarningCode.NO_HOTEL_IN_BUDGET)).isTrue();
            }
        }

        @Test
        void totalsAddUpAndStayWithinBudget() {
            Plan p = generate(request());

            long tickets = items(p, ItemType.VISIT).stream().mapToLong(Item::estCostVnd).sum();
            long meals = items(p, ItemType.MEAL).stream().mapToLong(Item::estCostVnd).sum();
            assertThat(p.totals().ticketsVnd()).isEqualTo(tickets);
            assertThat(p.totals().mealsVnd()).isEqualTo(meals);
            assertThat(p.totals().lodgingVnd()).isEqualTo(1_600_000);
            assertThat(p.totals().transportVnd()).as("thuê xe 450k + xăng").isGreaterThan(450_000);
            assertThat(p.totals().otherVnd()).isZero();
            assertThat(p.totals().grandVnd()).isLessThanOrEqualTo(10_000_000);
            // Ngân sách tham quan của chuyến không bị vượt (chia đều theo ngày, phần dư dồn sang ngày sau)
            assertThat(tickets).isLessThanOrEqualTo(engine.prepare(request().build(), places).budgetVisitVnd());
            assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).isFalse();
        }

        @Test
        void oneDayTripHasNoHotelAndStartsAtFirstStop() {
            Plan p = generate(request().days(1).lodging(LodgingMode.AUTO, null));

            assertThat(p.hotel()).isNull();
            assertThat(p.totals().lodgingVnd()).isZero();
            Plan.Day d = p.days().getFirst();
            assertThat(d.returnTravelMinutes()).isZero();
            assertThat(d.items().getFirst().travelMinutes()).isZero();
            assertThat(d.items().getFirst().start()).isEqualTo(LocalTime.of(8, 0));
        }

        @Test
        void packedPaceVisitsMoreThanRelaxed() {
            int relaxed = items(generate(request().pace(Pace.RELAXED)), ItemType.VISIT).size();
            int packed = items(generate(request().pace(Pace.PACKED)), ItemType.VISIT).size();
            assertThat(packed).isGreaterThan(relaxed);
        }

        @Test
        void deterministicAndIndependentOfInputOrder() {
            EngineFixture.Builder b = request().days(5).budget(25_000_000).must(13L, 2L);
            Plan first = engine.generate(b.build(), places);
            List<PlaceSnapshot> shuffled = new ArrayList<>(places);
            Collections.shuffle(shuffled, new Random(7));
            assertThat(engine.generate(b.build(), places)).isEqualTo(first);
            assertThat(engine.generate(b.build(), shuffled)).isEqualTo(first);
        }

        @Test
        void longVisitIsTrimmedToClosingTimeAndLunchIsEatenInside() {
            // Khu núi 480' mở 08–17h; từ khách sạn mất ~1 giờ nên chỉ còn < 480' → rút tới 17:00 (≥ 75%)
            Plan p = generate(request().days(2).must(13L));
            Plan.Day d = p.days().stream().filter(x -> visitIds(x).contains(13L)).findFirst().orElseThrow();
            Item visit = d.items().stream().filter(i -> i.type() == ItemType.VISIT && i.place().id() == 13).findFirst()
                    .orElseThrow();
            assertThat(visit.end()).isEqualTo(LocalTime.of(17, 0));
            assertThat(visit.durationMinutes()).isLessThan(480).isGreaterThanOrEqualTo(360);
            Item lunch = d.items().get(d.items().indexOf(visit) + 1);
            assertThat(lunch.type()).isEqualTo(ItemType.MEAL);
            assertThat(lunch.place().id()).isEqualTo(13);
            assertThat(lunch.travelMinutes()).isZero();
            assertThat(lunch.start()).isEqualTo(LocalTime.of(11, 30));
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void remoteZoneKeepsItsVisitAndEatsOnSiteWhenNoRestaurantIsReachableInTime() {
            // Thánh địa (MY_SON) cách khách sạn ~1,5 giờ: tham quan 09:3x–12:3x, quán gần nhất tới nơi sau 13:30
            // → bữa trưa không gắn quán (ăn tại chỗ) thay vì bỏ điểm tham quan.
            // Chỉ giữ Thánh địa làm điểm tham quan (không mượn điểm zone khác trước nó)
            List<PlaceSnapshot> onlySanctuary = places.stream().filter(p -> p.id() == 15
                    || p.category() == Category.FOOD || p.category() == Category.HOTEL).toList();
            Plan p = engine.generate(request().days(2).must(15L).build(), onlySanctuary);
            Plan.Day d = p.days().getFirst();

            assertThat(d.zone()).isEqualTo(Zone.MY_SON);
            assertThat(visitIds(d)).contains(15L);
            Item lunch = d.items().stream().filter(i -> i.type() == ItemType.MEAL).findFirst().orElseThrow();
            assertThat(lunch.type()).isEqualTo(ItemType.MEAL);
            assertThat(lunch.place()).isNull();
            assertThat(lunch.travelMinutes()).isZero();
            assertThat(lunch.estCostVnd()).isEqualTo(90_000L * 2);
            assertThat(p.unscheduled()).isEmpty();
        }

        @Test
        void sameZoneOnSeveralDaysNeverRepeatsAPlace() {
            // Chỉ còn zone TRUNG_TAM → 4 ngày đều ở TRUNG_TAM, các ngày sau phải dùng điểm khác
            List<PlaceSnapshot> central = places.stream().filter(p -> p.zone() == Zone.TRUNG_TAM).toList();
            Plan p = engine.generate(request().days(4).budget(20_000_000).pace(Pace.PACKED).build(), central);

            assertThat(p.days()).extracting(Plan.Day::zone).containsOnly(Zone.TRUNG_TAM);
            List<Long> visits = items(p, ItemType.VISIT).stream().map(i -> i.place().id()).toList();
            assertThat(visits).doesNotHaveDuplicates();
            // 7 điểm cho 4 ngày: chia đều (trước: ngày đầu lấy gần hết, ngày cuối trống)
            assertThat(hasWarning(p, WarningCode.DAY_UNDERFILLED)).isFalse();
            assertThat(p.days()).allSatisfy(d -> assertThat(visitIds(d)).hasSizeBetween(1, 2));
        }

        @Test
        void fullDayPlaceLongerThanThePaceIsTheDaysOnlyVisit() {
            // Khu núi 480' dài hơn nhịp vừa (7h): trước đây ngày của zone đó 0 điểm
            List<PlaceSnapshot> mountainOnly = places.stream().filter(p -> p.id() == 13
                    || p.category() == Category.FOOD || p.category() == Category.HOTEL).toList();
            for (Pace pace : List.of(Pace.RELAXED, Pace.NORMAL)) {
                Plan p = engine.generate(request().days(1).pace(pace).budget(20_000_000).build(), mountainOnly);
                assertThat(visitIds(p.days().getFirst())).as("%s", pace).containsExactly(13L);
                assertThat(hasWarning(p, WarningCode.DAY_UNDERFILLED)).as("%s", pace).isFalse();
            }
        }

        @Test
        void borrowedAndLeftoverPlacesDoNotPushTightTripsOverBudget() {
            // Chuyến eo hẹp: điểm mượn zone khác (ô tô 64') từng bỏ qua tiền chặng → 165.000 thành 638.000 + OVER_BUDGET
            Plan p = generate(request().start(MONDAY.plusDays(6)).days(1).pace(Pace.PACKED).transport(Transport.CAR)
                    .budget(300_000).prearranged(Prearranged.MEALS));
            assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).isFalse();
            assertThat(p.totals().grandVnd()).isLessThanOrEqualTo(300_000);
            // Lượt lấp cuối cùng zone: vé điểm bắt buộc đã vượt hạn mức ngày → không thêm điểm 0đ (tiền chặng từng
            // đẩy 120.000 lên 315.000 + OVER_BUDGET)
            Plan withMust = generate(request().start(MONDAY.plusDays(6)).days(1).pace(Pace.PACKED)
                    .transport(Transport.CAR).budget(300_000).prearranged(Prearranged.MEALS).must(15L, 2L));
            assertThat(hasWarning(withMust, WarningCode.OVER_BUDGET)).isFalse();
        }

        @Test
        void laterMustIncludeTicketsAreReservedBeforeSpreading() {
            // Ngày đầu dày hơn từng tiêu mất tiền vé khu núi (1,8 triệu) của ngày 4 → 6.100.000 > 6.000.000
            Plan p = generate(request().start(MONDAY.plusDays(4)).days(4).transport(Transport.MOTORBIKE)
                    .budget(6_000_000).prearranged(Prearranged.TRANSPORT).must(13L));
            assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).isFalse();
            assertThat(p.totals().grandVnd()).isLessThanOrEqualTo(6_000_000);
            // Đảo (1,4 triệu) ở ngày cuối của chuyến 5 ngày: không giữ trước → 5.321.000 > 5.000.000
            Plan island = generate(request().start(MONDAY.plusDays(3)).days(5).transport(Transport.MOTORBIKE)
                    .budget(5_000_000).must(16L));
            assertThat(hasWarning(island, WarningCode.OVER_BUDGET)).isFalse();
            // Giữ cả tiền chặng ô tô tới điểm bắt buộc: chỉ giữ tiền vé → 6.148.000 > 6.000.000
            Plan byCar = generate(request().start(MONDAY.plusDays(3)).days(5).pace(Pace.RELAXED).transport(Transport.CAR)
                    .budget(6_000_000).prearranged(Prearranged.MEALS).must(16L, 9L, 4L));
            assertThat(hasWarning(byCar, WarningCode.OVER_BUDGET)).isFalse();
            // Không có khách sạn (AUTO không vừa): chặng tính từ tâm zone trung tâm (trước: 4.620.000 > 4.500.000)
            Plan noHotel = generate(request().start(MONDAY.plusDays(3)).days(5).transport(Transport.CAR)
                    .budget(4_500_000).must(16L, 9L, 4L));
            assertThat(noHotel.hotel()).isNull();
            assertThat(hasWarning(noHotel, WarningCode.OVER_BUDGET)).isFalse();
        }

        @Test
        void reservingForLaterMustIncludesDoesNotEmptyEarlierDays() {
            // Tiền giữ cho khu núi (1,8 triệu) > ngân sách biến đổi → phần chia âm từng chặn cả điểm 0đ (đi lại đã lo)
            // → ngày 2 trống (3,0,3,1; main 1,4,3,1)
            Plan p = generate(request().start(MONDAY.plusDays(4)).days(4).transport(Transport.MOTORBIKE)
                    .budget(6_000_000).prearranged(Prearranged.TRANSPORT).must(13L));
            assertThat(p.days()).allSatisfy(d -> assertThat(visitIds(d)).as("ngày %d", d.dayIndex()).isNotEmpty());
        }

        @Test
        void farZoneDayKeepsItsSingleLongVisit() {
            // Thánh địa (MY_SON, ~1,5 giờ mỗi chiều) với nhịp thư thả: một điểm là đủ ngày, không đổi sang zone trung
            // tâm chỉ để đủ 2 điểm (trước: mất Thánh địa)
            for (int days = 4; days <= 5; days++) {
                Plan p = generate(request().start(MONDAY.plusDays(1)).days(days).pace(Pace.RELAXED)
                        .transport(Transport.MOTORBIKE).budget(20_000_000));
                assertThat(items(p, ItemType.VISIT)).as("%d ngày", days).anyMatch(i -> i.place().id() == 15);
            }
        }

        @Test
        void daysWithSeveralVisitsStayWithinThePace() {
            // Sắp lại thứ tự (bước 7) có thể dài hơn ước tính lúc chọn khi mượn điểm xa → bỏ bớt cho vừa giờ nhịp độ
            for (Pace pace : Pace.values()) {
                EngineParams.PaceParams pp = EngineParams.defaults().pace().get(pace);
                for (Transport t : Transport.values()) {
                    for (int dow = 0; dow < 7; dow++) {
                        for (int days = 1; days <= 5; days++) {
                            Plan p = generate(request().start(MONDAY.plusDays(dow)).days(days).pace(pace).transport(t)
                                    .budget(16_000_000).prearranged(Prearranged.MEALS, Prearranged.TRANSPORT,
                                            Prearranged.LODGING));
                            for (Plan.Day d : p.days()) {
                                List<Item> visits = d.items().stream().filter(i -> i.type() == ItemType.VISIT).toList();
                                if (visits.size() > 1) {
                                    int busy = visits.stream().mapToInt(i -> i.durationMinutes() + i.travelMinutes()
                                            + pp.bufferMinutes()).sum();
                                    assertThat(busy).as("%s %s %d %d ngày, ngày %d", pace, t, dow, days, d.dayIndex())
                                            .isLessThanOrEqualTo(pp.visitHours() * 60);
                                }
                            }
                        }
                    }
                }
            }
        }

        @Test
        void spreadingNeverEmptiesALaterDay() {
            // 7 điểm 0đ cho 5 ngày: sàn 2 điểm/ngày từng ra 2,2,2,0,1 (cách cũ 3,1,1,1,1 — ngày nào cũng có điểm)
            Plan p = generate(request().start(MONDAY).days(5).pace(Pace.RELAXED).budget(300_000)
                    .prearranged(Prearranged.MEALS, Prearranged.TRANSPORT));
            assertThat(p.days()).allSatisfy(d -> assertThat(visitIds(d)).as("ngày %d", d.dayIndex()).isNotEmpty());
            assertThat(hasWarning(p, WarningCode.DAY_UNDERFILLED)).isFalse();
        }

        @Test
        void placesHeldBackBySpreadingAreFilledIntoDaysWithRoom() {
            // Giới hạn chia đều tính cả ngày Thánh địa (không nhận thêm điểm) → ngày 1 bị chặn, điểm rơi khỏi lộ trình
            // (4,1 → 3,1); lượt lấp cuối chèn lại vào ngày còn giờ
            Plan p = generate(request().start(MONDAY).days(2).budget(0).must(15L, 2L));
            assertThat(items(p, ItemType.VISIT)).hasSizeGreaterThanOrEqualTo(5);
        }

        @Test
        void dayIsNamedAfterAZoneItActuallyVisits() {
            // Ngày toàn điểm mượn không mang tên zone không đến (vd ngày "Cù Lao Chàm" chỉ có điểm trung tâm)
            for (Pace pace : Pace.values()) {
                for (Transport t : Transport.values()) {
                    for (long budget : List.of(0L, 300_000L, 3_000_000L, 20_000_000L)) {
                        for (int days = 1; days <= 5; days++) {
                            Plan p = generate(request().start(MONDAY).days(days).pace(pace).transport(t).budget(budget));
                            for (Plan.Day d : p.days()) {
                                if (!visitIds(d).isEmpty()) {
                                    assertThat(d.items()).as("%s %s %d %d ngày, ngày %d", pace, t, budget, days,
                                                    d.dayIndex())
                                            .anySatisfy(i -> assertThat(i.type() == ItemType.VISIT
                                                    && i.place().zone() == d.zone()).isTrue());
                                }
                            }
                        }
                    }
                }
            }
        }

        private static final Set<Zone> FAR_ZONES = EnumSet.of(Zone.BA_NA, Zone.MY_SON, Zone.CU_LAO_CHAM);

        @Test
        void visitsAreSpreadOverDaysWithAtLeastTwoADay() {
            // Mỗi ngày ≥ 2 điểm, trừ ngày có điểm cả ngày (≥ 240') hoặc khi đã hết điểm chưa đi
            Set<Long> spreadable = new HashSet<>(places.stream()
                    .filter(p -> p.category() != Category.FOOD && p.category() != Category.HOTEL
                            && p.avgVisitMinutes() < RP.mealInsideMinVisitMinutes())
                    .map(PlaceSnapshot::id).toList());
            for (Pace pace : Pace.values()) {
                for (Transport t : Transport.values()) {
                    for (int days = 1; days <= 5; days++) {
                        Plan p = generate(request().days(days).budget(20_000_000).pace(pace).transport(t));
                        String ca = "%s %s %d ngày".formatted(pace, t, days);
                        Set<Long> visited = new HashSet<>(items(p, ItemType.VISIT).stream()
                                .map(i -> i.place().id()).toList());
                        boolean exhausted = visited.containsAll(spreadable);
                        for (Plan.Day d : p.days()) {
                            // Điểm cả ngày, hoặc một điểm ở vùng xa (đường đi + tham quan gần hết giờ nhịp độ)
                            boolean fullDay = visitIds(d).stream().anyMatch(id -> !spreadable.contains(id))
                                    || visitIds(d).size() == 1 && FAR_ZONES.contains(d.zone());
                            if (!fullDay && !exhausted) {
                                assertThat(visitIds(d)).as(ca + " ngày " + d.dayIndex()).hasSizeGreaterThanOrEqualTo(2);
                            }
                            assertThat(visitIds(d)).as(ca + " ngày " + d.dayIndex()).isNotEmpty();
                        }
                    }
                }
            }
        }

        @Test
        void afternoonOnlyPlaceStillGetsLunchInTheLunchWindow() {
            // Chỉ có công viên (mở 15–22h): trước đây bước chèn bữa tưởng điểm xong trước 13:30 (không tính chờ mở
            // cửa) và bữa trưa rơi sang khung tối → cả ngày không có bữa trưa, không cảnh báo
            List<PlaceSnapshot> parkOnly = places.stream().filter(p -> p.id() == 4
                    || p.category() == Category.FOOD || p.category() == Category.HOTEL).toList();
            Plan p = engine.generate(request().days(1).interests("gia-dinh").build(), parkOnly);
            List<Item> items = p.days().getFirst().items();

            assertThat(items).extracting(Item::type).containsExactly(ItemType.MEAL, ItemType.VISIT, ItemType.MEAL);
            assertThat(min(items.get(0).start())).isBetween(RP.lunch().fromMinute(), RP.lunch().toMinute());
            assertThat(items.get(1).start()).isEqualTo(LocalTime.of(15, 0));
            assertThat(min(items.get(2).start())).isBetween(RP.dinner().fromMinute(), RP.dinner().toMinute());
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void lunchGoesBeforeAVisitThatWouldPushItPastTheWindow() {
            // Điểm bắt buộc mở 10–17h, 205': chạy 10:00–13:25, cộng đệm 15' = 13:40 > 13:30. Trước đây chỉ so giờ
            // kết thúc của điểm (13:25 ≤ 13:30) nên bữa trưa bị dời ra sau → trễ khung → bỏ luôn điểm bắt buộc.
            for (int days = 1; days <= 2; days++) {
                List<PlaceSnapshot> withLong = new ArrayList<>(places);
                withLong.add(new PlaceSnapshot(99, "dai-gia", "dai-gia", Category.ATTRACTION, Zone.TRUNG_TAM, 16.062,
                        108.226, 205, 1, 4.5, 10, false, Set.of("lich-su"), List.of(),
                        List.of(1, 2, 3, 4, 5, 6, 7).stream()
                                .map(d -> new PlaceSnapshot.Hours(d, LocalTime.of(10, 0), LocalTime.of(17, 0))).toList()));
                Plan p = engine.generate(request().days(days).must(99L).build(), withLong);
                Plan.Day d = p.days().stream().filter(x -> visitIds(x).contains(99L)).findFirst().orElseThrow();

                assertThat(p.unscheduled()).as("%d ngày", days).isEmpty();
                Item lunch = d.items().stream().filter(i -> i.type() == ItemType.MEAL).findFirst().orElseThrow();
                assertThat(min(lunch.start())).isBetween(RP.lunch().fromMinute(), RP.lunch().toMinute());
                assertThat(p.warnings()).extracting(Preparation.Warning::code)
                        .doesNotContain(WarningCode.MUST_INCLUDE_DROPPED, WarningCode.DAY_UNDERFILLED);
            }
        }

        @Test
        void lunchAtARealRestaurantBeforeTheVisitBeatsEatingOnSiteAfterIt() {
            // Núi 08:00–10:00, rồi điểm 99 mở 12:00, cách mọi quán > 30': ăn SAU điểm 99 (12:45 + đệm) thì không quán
            // nào tới kịp trước 13:30 → trước đây vẫn coi là "vừa" và ra bữa không quán (ăn tại chỗ, xong 14:00) dù ăn
            // TRƯỚC ở quán thật rồi đi điểm 99 xong sớm hơn.
            List<PlaceSnapshot> data = new ArrayList<>(places.stream().filter(p -> p.id() == 8
                    || p.category() == Category.FOOD || p.category() == Category.HOTEL).toList());
            data.add(new PlaceSnapshot(99, "xa-gia", "xa-gia", Category.ATTRACTION, Zone.NAM, 16.145, 108.31, 45, 1,
                    4.5, 10, false, Set.of("thien-nhien"), List.of(),
                    List.of(1, 2, 3, 4, 5, 6, 7).stream()
                            .map(d -> new PlaceSnapshot.Hours(d, LocalTime.of(12, 0), LocalTime.of(17, 0))).toList()));
            Plan p = engine.generate(request().days(1).must(99L).build(), data);
            List<Item> items = p.days().getFirst().items();

            assertThat(visitIds(p.days().getFirst())).containsExactlyInAnyOrder(8L, 99L);
            Item lunch = items.stream().filter(i -> i.type() == ItemType.MEAL).findFirst().orElseThrow();
            assertThat(lunch.place()).as("bữa trưa có quán thật").isNotNull();
            assertThat(min(lunch.start())).isBetween(RP.lunch().fromMinute(), RP.lunch().toMinute());
            assertThat(items.indexOf(lunch)).as("ăn trước điểm 99").isLessThan(
                    items.indexOf(items.stream().filter(i -> i.place() != null && i.place().id() == 99).findFirst()
                            .orElseThrow()));
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void firstMealWithoutHotelIsChosenNearTheNextVisit() {
            // Không khách sạn, bữa trưa là mục đầu ngày (công viên mở 15h). Trước đây chưa có vị trí → mọi quán "0 km"
            // → lấy id nhỏ nhất (quán rẻ ở Hội An, id 0) rồi đi ~55' về công viên.
            List<PlaceSnapshot> parkOnly = new ArrayList<>(places.stream().filter(p -> p.id() == 4
                    || p.category() == Category.FOOD || p.category() == Category.HOTEL).toList());
            parkOnly.add(new PlaceSnapshot(0, "quan-xa", "quan-xa", Category.FOOD, Zone.NAM, 15.878, 108.329, 45, 1,
                    4.0, 5, false, Set.of("am-thuc"), List.of(new Price(PriceType.MEAL_PER_PERSON, 40_000, 40_000)),
                    List.of(1, 2, 3, 4, 5, 6, 7).stream()
                            .map(d -> new PlaceSnapshot.Hours(d, LocalTime.of(6, 0), LocalTime.of(21, 0))).toList()));
            Plan p = engine.generate(request().days(1).interests("gia-dinh").build(), parkOnly);
            List<Item> items = p.days().getFirst().items();

            assertThat(items.get(0).type()).isEqualTo(ItemType.MEAL);
            assertThat(items.get(0).place().id()).isNotEqualTo(0L);
            assertThat(items.get(1).place().id()).isEqualTo(4L);
            assertThat(items.get(1).travelMinutes()).isLessThanOrEqualTo(RP.mealMaxTravelMinutes());
        }

        @Test
        void expensiveMustIncludeDoesNotEmptyTheFollowingDays() {
            // Bắt buộc khu núi (vé 1,8 triệu cho 2 người) ở ngày 1; trước đây ngân sách ngày 2–3 = phần chia đều − vé
            // đã tiêu → âm → 0 điểm tham quan dù còn tiền. Giờ chia phần CÒN LẠI cho số ngày còn lại.
            Plan p = generate(request().budget(6_000_000).must(13L));

            assertThat(visitIds(p.days().getFirst())).contains(13L);
            assertThat(p.days().subList(1, 3)).allSatisfy(d -> assertThat(visitIds(d)).isNotEmpty());
            assertThat(hasWarning(p, WarningCode.DAY_UNDERFILLED)).isFalse();
            assertThat(p.totals().grandVnd()).isLessThanOrEqualTo(6_000_000);

            // 5 triệu: riêng điểm bắt buộc (vé + đường đi ~1,9 triệu) đã vượt ngân sách tham quan + dự phòng đi lại
            // (1,37 triệu) → các ngày sau không còn tiền chặng, nhưng tổng vẫn không vượt ngân sách
            Plan tight = generate(request().budget(5_000_000).must(13L));
            assertThat(visitIds(tight.days().getFirst())).contains(13L);
            assertThat(tight.totals().grandVnd()).isLessThanOrEqualTo(5_000_000);
        }

        @Test
        void restaurantsNearbyArePreferredOverBetterTierFarAway() {
            // Ngày ở TRUNG_TAM: có quán trong 20' thì không chọn quán ở NAM (~1 giờ) chỉ vì đúng hạng/chưa dùng
            Plan p = generate(request().budget(6_000_000).must(13L));
            List<Plan.Day> central = p.days().stream().filter(d -> d.zone() == Zone.TRUNG_TAM).toList();
            assertThat(central).isNotEmpty();
            for (Plan.Day d : central) {
                assertThat(d.items()).filteredOn(i -> i.type() == ItemType.MEAL && i.place() != null)
                        .allSatisfy(i -> assertThat(i.travelMinutes()).as(i.place().slug())
                                .isLessThanOrEqualTo(RP.mealMaxTravelMinutes()));
            }
        }

        @Test
        void dayWithoutCandidatesStillHasMealsAndIsFlagged() {
            List<PlaceSnapshot> noVisits = places.stream()
                    .filter(p -> p.category() == Category.FOOD || p.category() == Category.HOTEL).toList();
            Plan p = engine.generate(request().days(2).build(), noVisits);

            assertThat(p.days()).allSatisfy(d -> {
                assertThat(d.zone()).isNull();
                assertThat(d.items()).extracting(Item::type).containsExactly(ItemType.MEAL, ItemType.MEAL);
            });
            assertThat(p.warnings()).filteredOn(w -> w.code() == WarningCode.DAY_UNDERFILLED).hasSize(2);
        }

        @Test
        void fiveDayPackedTripGeneratesUnder500Ms() {
            EngineFixture.Builder b = request().days(5).budget(30_000_000).pace(Pace.PACKED).must(13L, 16L, 9L);
            for (int i = 0; i < 5; i++) {
                generate(b); // khởi động JIT
            }
            long worst = 0;
            for (int i = 0; i < 10; i++) {
                long t0 = System.nanoTime();
                generate(b);
                worst = Math.max(worst, System.nanoTime() - t0);
            }
            assertThat(worst / 1_000_000).as("ms, lần chậm nhất").isLessThan(500);
        }
    }

    @Nested
    class Invariants {

        /** Quét nhiều chuyến: thứ bắt đầu × số ngày × nhịp độ × phương tiện × mức chi tiêu. */
        private static Stream<EngineFixture.Builder> trips() {
            List<EngineFixture.Builder> out = new ArrayList<>();
            for (int dow = 0; dow < 7; dow++) {
                for (int days = 1; days <= 5; days++) {
                    for (Pace pace : Pace.values()) {
                        for (Transport t : Transport.values()) {
                            for (SpendLevel s : SpendLevel.values()) {
                                out.add(request().start(MONDAY.plusDays(dow)).days(days).pace(pace).transport(t)
                                        .spend(s).budget(4_000_000L * days).interests("thien-nhien", "van-hoa", "bien"));
                            }
                        }
                    }
                }
            }
            return out.stream();
        }

        @Test
        void everyItemRespectsOpeningHoursMealWindowsAndDayEnd() {
            trips().forEach(b -> {
                Plan p = generate(b);
                for (Plan.Day d : p.days()) {
                    String ca = "%s ngày %d".formatted(b.build(), d.dayIndex());
                    int lunch = 0;
                    int dinner = 0;
                    for (Item it : d.items()) {
                        if (it.place() != null && it.type() != ItemType.FREE) {
                            assertThat(it.place().isOpenOn(d.date().getDayOfWeek())).as(ca).isTrue();
                            assertThat(DayTimer.fits(it.place(), d.date().getDayOfWeek(), min(it.start()), min(it.end())))
                                    .as("ngoài giờ mở cửa: %s %s", it.place().slug(), ca).isTrue();
                        }
                        if (it.type() == ItemType.MEAL) {
                            var w = it.slot() == Slot.EVENING ? RP.dinner() : RP.lunch();
                            assertThat(min(it.start())).as(ca).isBetween(w.fromMinute(), w.toMinute());
                            if (it.slot() == Slot.EVENING) {
                                dinner++;
                            } else {
                                lunch++;
                            }
                        }
                        assertThat(min(it.end())).as("quá 21:00: " + ca).isLessThanOrEqualTo(RP.dayEndMinute());
                    }
                    assertThat(lunch).as(ca).isEqualTo(1);
                    assertThat(dinner).as(ca).isEqualTo(1);
                }
                assertThat(p.warnings()).extracting(Preparation.Warning::code)
                        .doesNotContain(WarningCode.OUTSIDE_OPENING_HOURS, WarningCode.DAY_OVERFILLED);
            });
        }

        @Test
        void noPlaceIsVisitedTwiceAndOverBudgetIsAlwaysFlagged() {
            trips().forEach(b -> {
                Plan p = generate(b);
                List<Long> visits = items(p, ItemType.VISIT).stream().map(i -> i.place().id()).toList();
                assertThat(new HashSet<>(visits)).as("trùng điểm: %s", b.build()).hasSameSizeAs(visits);
                assertThat(p.totals().grandVnd()).as("vượt ngân sách: %s", b.build())
                        .isLessThanOrEqualTo(b.build().budgetVnd());
                assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).isFalse();
                assertThat(p.totals().grandVnd()).isEqualTo(p.totals().lodgingVnd() + p.totals().mealsVnd()
                        + p.totals().ticketsVnd() + p.totals().transportVnd() + p.totals().otherVnd());
            });
        }

        @Test
        void lowBudgetsAlwaysPlanAndOverBudgetIsFlaggedExactly() {
            // Không còn mức tối thiểu: ngân sách nào cũng lập được; vượt thì có OVER_BUDGET, không vượt thì không.
            int over = 0;
            for (long budget : new long[] {0, 500_000, 2_000_000}) {
                for (Transport t : Transport.values()) {
                    for (SpendLevel s : SpendLevel.values()) {
                        for (int days = 1; days <= 3; days++) {
                            for (int adults = 1; adults <= 10; adults += 3) {
                                Plan p = generate(request().transport(t).spend(s).days(days).adults(adults)
                                        .children(1).budget(budget));
                                String ca = "%d %s %s %d ngày %d NL".formatted(budget, t, s, days, adults);
                                boolean isOver = p.totals().grandVnd() > budget;
                                assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).as(ca).isEqualTo(isOver);
                                assertThat(p.budgetVnd()).as(ca).isEqualTo(budget);
                                over += isOver ? 1 : 0;
                            }
                        }
                    }
                }
            }
            assertThat(over).as("quét phải có ca vượt").isGreaterThan(50);
        }

        @Test
        void zeroBudgetWithEverythingArrangedPlansFreeVisitsOnly() {
            for (Transport t : Transport.values()) {
                for (int days = 1; days <= 5; days++) {
                    Plan p = generate(request().transport(t).days(days).budget(0).lodging(LodgingMode.NONE, null)
                            .prearranged(Prearranged.MEALS, Prearranged.TRANSPORT));
                    String ca = "%s %d ngày".formatted(t, days);
                    assertThat(p.totals().grandVnd()).as(ca).isZero();
                    assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).as(ca).isFalse();
                    assertThat(items(p, ItemType.VISIT)).as(ca).isNotEmpty();
                    // Chỉ điểm 0đ; không có ngày trống khi còn điểm 0đ chưa dùng (trước: ngày Mỹ Sơn/Bà Nà chỉ có bữa ăn)
                    Set<Long> visited = new HashSet<>(items(p, ItemType.VISIT).stream().map(i -> i.place().id()).toList());
                    assertThat(FREE_IDS).as(ca).containsAll(visited);
                    if (p.days().stream().anyMatch(d -> d.items().stream().noneMatch(i -> i.type() == ItemType.VISIT))) {
                        assertThat(visited).as("ngày trống khi còn điểm 0đ chưa dùng: " + ca).isEqualTo(FREE_IDS);
                    }
                    // Bữa ăn đã lo sẵn: không có mục bữa ăn
                    assertThat(items(p, ItemType.MEAL)).as(ca).isEmpty();
                    // Chặng đi lại vẫn tính phút (ngày ≥ 2 điểm; không khách sạn thì ngày 1 điểm không có chặng)
                    if (p.days().stream().anyMatch(d -> visitIds(d).size() >= 2)) {
                        assertThat(p.days()).as(ca).anySatisfy(d -> assertThat(d.items())
                                .anySatisfy(i -> assertThat(i.travelMinutes()).isPositive()));
                    }
                }
            }
        }

        @Test
        void zeroBudgetSkipsPlacesThatOnlyHaveServicePrices() {
            // Điểm chỉ có giá dịch vụ (vd tour Cù Lao Chàm) có visitCost = 0 nhưng không đi được khi không có tiền
            List<PlaceSnapshot> withTour = new ArrayList<>(places);
            withTour.add(new PlaceSnapshot(98, "tour-dao", "Tour đảo", Category.ACTIVITY, Zone.TRUNG_TAM,
                    16.07, 108.23, 120, 1, 5.0, 500, false, Set.of("lich-su", "thien-nhien"),
                    List.of(new Price(PriceType.SERVICE, 500_000, 800_000)), List.of()));
            for (int days = 1; days <= 3; days++) {
                Plan p = engine.generate(request().days(days).budget(0).lodging(LodgingMode.NONE, null)
                        .prearranged(Prearranged.MEALS, Prearranged.TRANSPORT).build(), withTour);
                assertThat(items(p, ItemType.VISIT)).as("%d ngày", days).isNotEmpty()
                        .noneMatch(i -> i.place().id() == 98);
            }
            // Có ngân sách thì vẫn là ứng viên bình thường
            assertThat(engine.generate(request().budget(20_000_000).build(), withTour).days().stream()
                    .flatMap(d -> d.items().stream()).anyMatch(i -> i.place() != null && i.place().id() == 98)).isTrue();
        }

        @Test
        void smallBudgetsStillVisitSomethingEveryDay() {
            // Ngân sách nhỏ khác 0: zone và điểm lọc theo phần tiền một ngày — trước: chia ngày cho zone chỉ có điểm
            // trả phí/tour (ngày trống) và xếp tour dịch vụ dù không đủ tiền
            List<PlaceSnapshot> withTour = new ArrayList<>(places);
            withTour.add(new PlaceSnapshot(98, "tour-dao", "Tour đảo", Category.ACTIVITY, Zone.TRUNG_TAM,
                    16.07, 108.23, 120, 1, 5.0, 500, false, Set.of("lich-su", "thien-nhien"),
                    List.of(new Price(PriceType.SERVICE, 500_000, 800_000)), List.of()));
            for (long budget : new long[] {1_000, 10_000, 50_000, 55_556}) {
                for (Transport t : Transport.values()) {
                    for (int days = 1; days <= 3; days++) {
                        Plan p = engine.generate(request().transport(t).days(days).budget(budget)
                                .lodging(LodgingMode.NONE, null)
                                .prearranged(Prearranged.MEALS, Prearranged.TRANSPORT, Prearranged.LODGING).build(), withTour);
                        String ca = "%d %s %d ngày".formatted(budget, t, days);
                        assertNoEmptyDayWhileFreePlacesLeft(p, ca);
                        assertThat(items(p, ItemType.VISIT)).as(ca).noneMatch(i -> i.place().id() == 98);
                        assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).as(ca).isFalse();
                    }
                }
            }
        }

        /** Ngày đầu luôn có điểm; ngày không có điểm chỉ khi đã dùng hết điểm 0đ của fixture. */
        private static void assertNoEmptyDayWhileFreePlacesLeft(Plan p, String ca) {
            assertThat(p.days().getFirst().items()).as(ca).anyMatch(i -> i.type() == ItemType.VISIT);
            Set<Long> visited = new HashSet<>(items(p, ItemType.VISIT).stream().map(i -> i.place().id()).toList());
            if (p.days().stream().anyMatch(d -> d.items().stream().noneMatch(i -> i.type() == ItemType.VISIT))) {
                assertThat(visited).as("ngày trống khi còn điểm 0đ chưa dùng: " + ca).containsAll(FREE_IDS);
            }
        }

        @Test
        void tightTripsVisitEveryDayButEnoughBudgetStaysWithinIt() {
            // Chuyến eo hẹp (ngân sách biến đổi < 200.000đ/ngày): ngân sách ngày chỉ giới hạn vé, ngày nào cũng có điểm
            // (review 4: trước đây điểm bắt buộc đắt làm ngày sau trống). Ngân sách bình thường mà điểm bắt buộc tiêu
            // hết tiền thì vẫn giữ trong ngân sách — review 5: chế độ eo hẹp theo TỪNG NGÀY làm 10 triệu, Grab 4 người,
            // bắt buộc Cù Lao Chàm từ 9,8 triệu (trong ngân sách) thành 12,1 triệu.
            record Case(long must, Transport transport, int adults, long enough) {}
            // Review 6: kẹp ngân sách ngày âm về 0 ở chuyến bình thường làm Grab 3 ngày, 2 NL, bắt buộc 13, 3 triệu từ
            // 2.954.000đ (trong ngân sách) thành 3.066.000đ
            Plan grab = generate(request().days(3).adults(2).transport(Transport.WALK_GRAB).budget(3_000_000)
                    .lodging(LodgingMode.NONE, null).must(13L));
            assertThat(grab.totals().grandVnd()).isLessThanOrEqualTo(3_000_000);
            for (Case c : List.of(new Case(13, Transport.MOTORBIKE, 2, 3_500_000),
                    new Case(16, Transport.WALK_GRAB, 4, 6_000_000), new Case(13, Transport.CAR, 4, 6_500_000))) {
                for (boolean lodging : new boolean[] {false, true}) {
                    for (long budget = 0; budget <= 16_000_000; budget += 250_000) {
                        EngineFixture.Builder b = request().days(3).adults(c.adults()).transport(c.transport())
                                .budget(budget).lodging(LodgingMode.NONE, null).must(c.must());
                        if (lodging) {
                            b.prearranged(Prearranged.LODGING);
                        }
                        Plan p = generate(b);
                        String ca = "%s, LODGING=%s, %d đ".formatted(c, lodging, budget);
                        Preparation prep = engine.prepare(b.build(), places);
                        boolean tight = prep.budgetVisitVnd() == 0
                                || prep.variableBudgetVnd() / 3 < PARAMS.minVisitBudgetPerDayVnd();
                        if (tight) {
                            assertThat(p.days()).as(ca).allSatisfy(d -> assertThat(d.items())
                                    .anyMatch(i -> i.type() == ItemType.VISIT));
                        }
                        if (budget >= c.enough()) {
                            assertThat(p.totals().grandVnd()).as(ca).isLessThanOrEqualTo(budget);
                        }
                        assertThat(hasWarning(p, WarningCode.OVER_BUDGET)).as(ca).isEqualTo(p.totals().grandVnd() > budget);
                    }
                }
            }
        }

        @Test
        void zeroBudgetWithNothingArrangedStillVisitsEveryDay() {
            // Không còn tiền tham quan → trần ngày bỏ (tiền chặng/bữa đã vượt), chỉ xếp điểm 0đ, ngày nào cũng có điểm
            for (Transport t : List.of(Transport.WALK_GRAB, Transport.CAR)) {
                for (int days = 1; days <= 3; days++) {
                    Plan p = generate(request().transport(t).days(days).budget(0));
                    String ca = "%s %d ngày".formatted(t, days);
                    assertNoEmptyDayWhileFreePlacesLeft(p, ca);
                    assertThat(p.totals().ticketsVnd()).as(ca).isZero();
                }
            }
        }

        @Test
        void everyMustIncludeIsScheduledOrReported() {
            List<Long> visitable = places.stream()
                    .filter(p -> ItineraryEngine.VISIT_CATEGORIES.contains(p.category())).map(PlaceSnapshot::id).toList();
            for (int days = 1; days <= 3; days++) {
                for (int dow = 0; dow < 7; dow++) {
                    for (int i = 0; i < visitable.size(); i++) {
                        Long a = visitable.get(i);
                        Long b = visitable.get((i + 5) % visitable.size());
                        Plan p = generate(request().start(MONDAY.plusDays(dow)).days(days).budget(15_000_000).must(a, b));
                        Set<Long> scheduled = new HashSet<>(items(p, ItemType.VISIT).stream().map(x -> x.place().id()).toList());
                        for (Long must : List.of(a, b)) {
                            boolean reported = p.unscheduled().stream().anyMatch(u -> u.placeId() == must)
                                    && p.warnings().stream().anyMatch(w -> must.equals(w.params().get("placeId")));
                            assertThat(scheduled.contains(must) || reported)
                                    .as("điểm %d, %d ngày từ %s", must, days, MONDAY.plusDays(dow)).isTrue();
                            assertThat(scheduled.contains(must) && reported).isFalse();
                        }
                    }
                }
            }
        }
    }

    @Nested
    class MustInclude {

        @Test
        void closedOnTheOnlyDayOfItsZoneIsReportedAsPlaceClosed() {
            // Thánh địa (MY_SON) nghỉ Thứ Hai; chuyến 1 ngày Thứ Hai → zone MY_SON nhưng điểm đóng cửa
            Plan p = generate(request().start(MONDAY).days(1).must(15L));

            // Ngày của zone MY_SON đi điểm mượn → tên ngày theo zone thật sự đến, không phải MY_SON
            Plan.Day d = p.days().getFirst();
            assertThat(visitIds(d)).isNotEmpty().doesNotContain(15L);
            assertThat(d.zone()).isNotEqualTo(Zone.MY_SON);
            assertThat(p.unscheduled()).containsExactly(new Plan.Unscheduled(15, "CLOSED"));
            assertThat(p.warnings()).extracting(Preparation.Warning::code).contains(WarningCode.PLACE_CLOSED);
        }

        @Test
        void zoneWithoutAnyDayIsReportedAsDropped() {
            Plan p = generate(request().days(1).must(13L, 16L));

            assertThat(p.unscheduled()).hasSize(1);
            Plan.Unscheduled u = p.unscheduled().getFirst();
            assertThat(u.reason()).isEqualTo("NO_DAY_FOR_ZONE");
            assertThat(p.warnings()).anySatisfy(w -> {
                assertThat(w.code()).isEqualTo(WarningCode.MUST_INCLUDE_DROPPED);
                assertThat(w.params()).containsEntry("placeId", u.placeId());
            });
        }
    }

    @Nested
    class Route {

        private final Routing routing = new Routing(RP, Transport.MOTORBIKE, 2, 2, 2);

        @Test
        void twoOptIsNeverLongerThanNearestNeighbor() {
            Random rnd = new Random(42);
            int strictlyShorter = 0;
            for (int trial = 0; trial < 300; trial++) {
                Point start = new Point(16.0 + rnd.nextDouble() * 0.2, 108.1 + rnd.nextDouble() * 0.2);
                List<Point> pts = new ArrayList<>();
                for (int i = 0; i < 2 + rnd.nextInt(8); i++) {
                    pts.add(new Point(16.0 + rnd.nextDouble() * 0.2, 108.1 + rnd.nextDouble() * 0.2));
                }
                List<Integer> nn = routing.nearestNeighbor(start, pts);
                List<Integer> opt = routing.twoOpt(start, pts, nn);
                assertThat(new HashSet<>(opt)).hasSameSizeAs(pts);
                double nnKm = routing.cycleKm(start, pts, nn);
                double optKm = routing.cycleKm(start, pts, opt);
                assertThat(optKm).isLessThanOrEqualTo(nnKm + 1e-9);
                if (optKm < nnKm - 1e-6) {
                    strictlyShorter++;
                }
            }
            assertThat(strictlyShorter).as("2-opt có cải thiện thật ở một số ca").isPositive();
        }

        @Test
        void legCostFollowsTransportTable() {
            Point a = new Point(16.0, 108.2);
            Point near = new Point(16.005, 108.2);   // ~0,56 km × 1,3
            Point far = new Point(16.05, 108.2);     // ~5,56 km × 1,3 ≈ 7,23 km
            double farKm = routing.roadKm(a, far);
            assertThat(farKm).isBetween(7.2, 7.3);

            // Xe máy: 30 km/h, 2.000đ/km/xe (làm tròn lên nghìn), 3 người lớn → 2 xe
            Routing bike = new Routing(RP, Transport.MOTORBIKE, 3, 3, 2);
            assertThat(bike.leg(a, far)).isEqualTo(new Routing.Leg((int) Math.ceil(farKm / 30 * 60), 15_000 * 2));
            // Ô tô: 14.000đ/km, tối thiểu 30.000đ/chặng, 5 người → 2 xe
            Routing car = new Routing(RP, Transport.CAR, 3, 5, 2);
            assertThat(car.leg(a, far).costVnd()).isEqualTo(102_000 * 2);
            assertThat(car.leg(a, near).costVnd()).isEqualTo(30_000 * 2);
            // Đi bộ ≤ 1,2 km miễn phí 4,5 km/h; xa hơn Grab bike 6.000đ/km (tối thiểu 15.000đ) mỗi người
            Routing walk = new Routing(RP, Transport.WALK_GRAB, 2, 3, 2);
            double nearKm = walk.roadKm(a, near);
            assertThat(walk.leg(a, near)).isEqualTo(new Routing.Leg((int) Math.ceil(nearKm / 4.5 * 60), 0));
            assertThat(walk.leg(a, far).costVnd()).isEqualTo(44_000 * 3);
            assertThat(walk.leg(a, a)).isEqualTo(Routing.Leg.NONE);
        }
    }

    @Nested
    class Recompute {

        private List<DayInput> asInput(Plan p) {
            return p.days().stream().map(d -> new DayInput(d.dayIndex(), d.items().stream()
                    .map(i -> new ItemInput(i.type(), i.slot(), i.place() == null ? null : i.place().id(), null, false,
                            i.durationMinutes(), i.title(), i.userCostVnd(), i.costPerPerson()))
                    .toList())).toList();
        }

        @Test
        void recomputeWarnsAgainWhenHotelIsMissingButNotWhenLodgingIsArranged() {
            EngineFixture.Builder b = request().days(3).budget(3_000_000).lodging(LodgingMode.NONE, null);
            Plan generated = generate(b);
            assertThat(hasWarning(generated, WarningCode.NO_HOTEL_IN_BUDGET)).isTrue();
            assertThat(hasWarning(engine.recompute(b.build(), null, asInput(generated), places, true),
                    WarningCode.NO_HOTEL_IN_BUDGET)).isTrue();
            assertThat(hasWarning(engine.recompute(b.build(), null, asInput(generated), places, false),
                    WarningCode.NO_HOTEL_IN_BUDGET)).isFalse();
            EngineFixture.Builder arranged = request().days(3).budget(3_000_000).lodging(LodgingMode.NONE, null)
                    .prearranged(Prearranged.LODGING);
            Plan noWarn = generate(arranged);
            assertThat(hasWarning(noWarn, WarningCode.NO_HOTEL_IN_BUDGET)).isFalse();
            assertThat(hasWarning(engine.recompute(arranged.build(), null, asInput(noWarn), places, true),
                    WarningCode.NO_HOTEL_IN_BUDGET)).isFalse();
            // 1 ngày không cần chỗ ở
            Plan oneDay = generate(request().days(1).budget(3_000_000).lodging(LodgingMode.NONE, null));
            assertThat(hasWarning(engine.recompute(request().days(1).budget(3_000_000).lodging(LodgingMode.NONE, null)
                    .build(), null, asInput(oneDay), places, true), WarningCode.NO_HOTEL_IN_BUDGET)).isFalse();
        }

        @Test
        void recomputingGeneratedPlanReproducesTimesAndTotals() {
            EngineFixture.Builder b = request().days(4).budget(20_000_000).must(13L);
            Plan generated = generate(b);
            Plan again = engine.recompute(b.build(), generated.hotel().place().id(), asInput(generated), places);

            assertThat(again.days()).hasSameSizeAs(generated.days());
            for (int i = 0; i < generated.days().size(); i++) {
                assertThat(again.days().get(i).items()).isEqualTo(generated.days().get(i).items());
                assertThat(again.days().get(i).returnTravelMinutes())
                        .isEqualTo(generated.days().get(i).returnTravelMinutes());
            }
            assertThat(again.totals()).isEqualTo(generated.totals());
            assertThat(again.warnings()).isEmpty();
        }

        @Test
        void keepsTheUserOrderEvenWhenItIsWorse() {
            EngineFixture.Builder b = request();
            Plan generated = generate(b);
            List<DayInput> in = new ArrayList<>(asInput(generated));
            DayInput day2 = in.get(1);
            List<ItemInput> reversed = new ArrayList<>(day2.items());
            Collections.reverse(reversed);
            in.set(1, new DayInput(2, reversed));

            Plan p = engine.recompute(b.build(), 23L, in, places);
            List<Long> expected = reversed.stream().map(ItemInput::placeId).toList();
            assertThat(p.days().get(1).items()).extracting(i -> i.place() == null ? null : i.place().id())
                    .containsExactlyElementsOf(expected);
            List<Item> items = p.days().get(1).items();
            for (int k = 1; k < items.size(); k++) {
                assertThat(items.get(k).start()).isAfterOrEqualTo(items.get(k - 1).end());
            }
        }

        @Test
        void lockedTimesFreeItemsAndWarnings() {
            EngineFixture.Builder b = request().days(1).start(MONDAY).budget(1_000_000).lodging(LodgingMode.NONE, null);
            List<ItemInput> items = List.of(
                    // Bảo tàng (08–17h) nghỉ Thứ Hai
                    new ItemInput(ItemType.VISIT, Slot.MORNING, 2L, null, false, null, null, null, false),
                    // Khoá 08:00 nhưng cầu cách bảo tàng ~0,5 km, bảo tàng xong lúc 09:30 → chồng giờ
                    new ItemInput(ItemType.VISIT, Slot.MORNING, 1L, LocalTime.of(8, 0), true, 30, null, null, false),
                    // Công viên mở 15–22h, khoá 10:30 → ngoài giờ
                    new ItemInput(ItemType.VISIT, Slot.MORNING, 4L, LocalTime.of(10, 30), true, 60, null, null, false),
                    new ItemInput(ItemType.FREE, Slot.AFTERNOON, null, null, false, 120, "Đi spa", 500_000L, true),
                    new ItemInput(ItemType.MEAL, Slot.EVENING, 17L, null, false, null, null, null, false));
            Plan p = engine.recompute(b.build(), null, List.of(new DayInput(1, items)), places);

            assertThat(p.days().getFirst().items()).extracting(Item::type).containsExactly(
                    ItemType.VISIT, ItemType.VISIT, ItemType.VISIT, ItemType.FREE, ItemType.MEAL);
            List<Item> out = p.days().getFirst().items();
            assertThat(out.get(1).start()).isEqualTo(LocalTime.of(8, 0));
            assertThat(out.get(1).startLocked()).isTrue();
            assertThat(out.get(2).start()).isEqualTo(LocalTime.of(10, 30));
            assertThat(out.get(4).start()).as("bữa tối không trước 18:00").isEqualTo(LocalTime.of(18, 0));
            assertThat(out.get(4).durationMinutes()).isEqualTo(75);
            assertThat(p.warnings()).extracting(Preparation.Warning::code).containsExactlyInAnyOrder(
                    WarningCode.PLACE_CLOSED, WarningCode.TIME_OVERLAP, WarningCode.OUTSIDE_OPENING_HOURS,
                    WarningCode.OVER_BUDGET);
            assertThat(p.totals().otherVnd()).isEqualTo(500_000L * 2);
            assertThat(p.totals().ticketsVnd()).isEqualTo(60_000L * 2 + 200_000L * 2);
            assertThat(p.totals().mealsVnd()).isEqualTo(40_000L * 2);
            assertThat(p.totals().transportVnd()).as("thuê 1 xe máy 1 ngày + xăng")
                    .isGreaterThan(150_000).isLessThan(200_000);
            assertThat(p.hotel()).isNull();
        }

        @Test
        void unlockedItemsDoNotStartBeforeTheirSlotAndUnlockedFreeTimeMoves() {
            // API.md: chỉ mục startLocked mới giữ giờ; FREE không khoá có start 15:00 vẫn được xếp lại.
            // Buổi người dùng chọn là giờ sớm nhất: chiều ≥ 12:00, tối ≥ 18:00.
            EngineFixture.Builder b = request().days(1).lodging(LodgingMode.NONE, null);
            List<ItemInput> items = List.of(
                    new ItemInput(ItemType.FREE, Slot.AFTERNOON, null, LocalTime.of(15, 0), false, 60, "Đi spa", null,
                            false),
                    new ItemInput(ItemType.VISIT, Slot.EVENING, 1L, null, false, null, null, null, false));
            Plan p = engine.recompute(b.build(), null, List.of(new DayInput(1, items)), places);

            List<Item> out = p.days().getFirst().items();
            assertThat(out.get(0).start()).isEqualTo(LocalTime.of(12, 0));
            assertThat(out.get(0).slot()).isEqualTo(Slot.AFTERNOON);
            assertThat(out.get(0).startLocked()).isFalse();
            assertThat(out.get(1).start()).isEqualTo(LocalTime.of(18, 0));
            assertThat(out.get(1).slot()).isEqualTo(Slot.EVENING);
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void unlockedVisitWaitsForOpeningTime() {
            // Công viên mở 15:00; xếp đầu ngày, không khoá giờ → chờ tới 15:00, không cảnh báo
            EngineFixture.Builder b = request().days(1).lodging(LodgingMode.NONE, null);
            List<ItemInput> items = List.of(
                    new ItemInput(ItemType.VISIT, Slot.AFTERNOON, 4L, null, false, null, null, null, false));
            Plan p = engine.recompute(b.build(), null, List.of(new DayInput(1, items)), places);

            Item park = p.days().getFirst().items().getFirst();
            assertThat(park.start()).isEqualTo(LocalTime.of(15, 0));
            assertThat(park.end()).isEqualTo(LocalTime.of(18, 0));
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void rejectsUnknownPlacesAndMismatchedDays() {
            TripInput in = request().days(2).build();
            DayInput ok = new DayInput(1, List.of());
            assertThatThrownBy(() -> engine.recompute(in, null, List.of(ok), places))
                    .isInstanceOfSatisfying(TripValidationException.class, e -> assertThat(e.field()).isEqualTo("days"));
            DayInput unknown = new DayInput(2, List.of(
                    new ItemInput(ItemType.VISIT, Slot.MORNING, 999L, null, false, null, null, null, false)));
            assertThatThrownBy(() -> engine.recompute(in, null, List.of(ok, unknown), places))
                    .isInstanceOfSatisfying(TripValidationException.class,
                            e -> assertThat(e.field()).isEqualTo("days.items.placeId"));
            DayInput freeNoTitle = new DayInput(2, List.of(
                    new ItemInput(ItemType.FREE, Slot.MORNING, null, null, false, null, " ", null, false)));
            assertThatThrownBy(() -> engine.recompute(in, null, List.of(ok, freeNoTitle), places))
                    .isInstanceOfSatisfying(TripValidationException.class,
                            e -> assertThat(e.field()).isEqualTo("days.items.title"));
            assertThatThrownBy(() -> engine.recompute(in, 2L, List.of(ok, new DayInput(2, List.of())), places))
                    .isInstanceOfSatisfying(TripValidationException.class,
                            e -> assertThat(e.field()).isEqualTo("lodging.placeId"));
        }
    }

    /** Hai mục tồn từ review D8 (BACKLOG "Để sau"). */
    @Nested
    class D8Leftovers {

        @Test
        void hotelsWithoutReviewsTieOnScoreSoCheaperWins() {
            // Không địa điểm nào có review → mọi khách sạn điểm 0. Nhà nghỉ (id 22) đổi thành hạng 2 giá 900k > 800k.
            List<PlaceSnapshot> noReviews = places.stream().map(p -> {
                List<Price> prices = p.id() == 22 ? List.of(new Price(PriceType.ROOM_PER_NIGHT, 900_000, 900_000)) : p.prices();
                int level = p.id() == 22 ? 2 : p.priceLevel();
                return new PlaceSnapshot(p.id(), p.slug(), p.name(), p.category(), p.zone(), p.lat(), p.lng(),
                        p.avgVisitMinutes(), level, 0, 0, p.indoor(), p.tags(), prices, p.hours());
            }).toList();
            Preparation prep = engine.prepare(request().build(), noReviews);
            assertThat(prep.hotel().place().id()).as("trước đây hoà điểm → id nhỏ nhất (22)").isEqualTo(23);
        }

        @Test
        void extraDayGoesToZoneWithBestRemainingCandidates() {
            // TRUNG_TAM: 4 × 1,0 rồi 4 × 0,6; NAM: 8 × 0,9. Ngày 1 TRUNG_TAM (4,0), ngày 2 NAM (3,6).
            // Ngày 3: phần còn lại TRUNG_TAM 4 × 0,6 = 2,4 < NAM 4 × 0,9 = 3,6 → NAM (trước đây so 4,0 với 3,6 → TRUNG_TAM).
            List<ScoredCandidate> cands = new ArrayList<>();
            long id = 1;
            for (double s : new double[] {1, 1, 1, 1, 0.6, 0.6, 0.6, 0.6}) {
                cands.add(candidate(id++, Zone.TRUNG_TAM, s));
            }
            for (int i = 0; i < 8; i++) {
                cands.add(candidate(id++, Zone.NAM, 0.9));
            }
            cands.sort(java.util.Comparator.comparingDouble(ScoredCandidate::score).reversed()
                    .thenComparingLong(c -> c.place().id()));
            assertThat(engine.assignZones(request().days(3).build(), cands))
                    .containsExactly(Zone.TRUNG_TAM, Zone.NAM, Zone.NAM);
        }

        private ScoredCandidate candidate(long id, Zone zone, double score) {
            PlaceSnapshot p = new PlaceSnapshot(id, "p" + id, "p" + id, Category.ATTRACTION, zone, 16, 108.2, 60, 1,
                    0, 0, false, Set.of(), List.of(), List.of());
            return new ScoredCandidate(p, score, 0, 0, false);
        }
    }
}
