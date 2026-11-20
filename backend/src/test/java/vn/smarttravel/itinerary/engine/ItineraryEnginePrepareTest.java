package vn.smarttravel.itinerary.engine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.smarttravel.itinerary.engine.EngineFixture.MONDAY;
import static vn.smarttravel.itinerary.engine.EngineFixture.TUESDAY;
import static vn.smarttravel.itinerary.engine.EngineFixture.request;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.Set;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import vn.smarttravel.itinerary.engine.EngineExceptions.BudgetTooLowException;
import vn.smarttravel.itinerary.engine.EngineExceptions.TripValidationException;
import vn.smarttravel.itinerary.engine.EngineTypes.Category;
import vn.smarttravel.itinerary.engine.EngineTypes.LodgingMode;
import vn.smarttravel.itinerary.engine.EngineTypes.PriceType;
import vn.smarttravel.itinerary.engine.EngineTypes.SpendLevel;
import vn.smarttravel.itinerary.engine.EngineTypes.Transport;
import vn.smarttravel.itinerary.engine.EngineTypes.WarningCode;
import vn.smarttravel.itinerary.engine.EngineTypes.Zone;
import vn.smarttravel.itinerary.engine.PlaceSnapshot.Price;
import vn.smarttravel.itinerary.engine.Preparation.ScoredCandidate;

class ItineraryEnginePrepareTest {

    private final ItineraryEngine engine = new ItineraryEngine(EngineParams.defaults());
    private final List<PlaceSnapshot> places = EngineFixture.places();

    private Preparation prepare(EngineFixture.Builder b) {
        return engine.prepare(b.build(), places);
    }

    @Nested
    class Costs {

        @Test
        void fixedCostsAndVisitBudgetForStandardTrip() {
            Preparation p = prepare(request());

            assertThat(p.nights()).isEqualTo(2);
            assertThat(p.rooms()).isEqualTo(1);
            assertThat(p.hotel().place().id()).isEqualTo(23);
            assertThat(p.fixed().lodgingVnd()).isEqualTo(1_600_000);       // 800k × 1 phòng × 2 đêm
            assertThat(p.fixed().mealPerPersonVnd()).isEqualTo(90_000);    // trung vị 40k,60k,120k,150k
            assertThat(p.fixed().mealsVnd()).isEqualTo(1_080_000);         // 2 bữa × 3 ngày × 2 người × 90k
            assertThat(p.fixed().vehicleRentalVnd()).isEqualTo(450_000);   // 1 xe × 3 ngày × 150k
            assertThat(p.fixed().totalVnd()).isEqualTo(3_130_000);
            assertThat(p.budgetVisitVnd()).isEqualTo(9_000_000 - 3_130_000);
            assertThat(p.lambda()).isEqualTo(0.2);
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void mealPriceFollowsSpendLevel() {
            assertThat(prepare(request().spend(SpendLevel.SAVING)).fixed().mealPerPersonVnd()).isEqualTo(50_000);
            assertThat(prepare(request().spend(SpendLevel.PREMIUM).budget(30_000_000)).fixed().mealPerPersonVnd())
                    .isEqualTo(150_000);
        }

        @Test
        void mealPriceFallsBackWhenNoFoodHasPrice() {
            List<PlaceSnapshot> noFood = places.stream().filter(p -> p.category() != Category.FOOD).toList();
            Preparation p = engine.prepare(request().build(), noFood);
            assertThat(p.fixed().mealPerPersonVnd()).isEqualTo(EngineParams.defaults().fallbackMealVnd());
        }

        @Test
        void vehicleRentalOnlyForMotorbikeAndOneBikePerTwoAdults() {
            assertThat(prepare(request().transport(Transport.CAR)).fixed().vehicleRentalVnd()).isZero();
            assertThat(prepare(request().transport(Transport.WALK_GRAB)).fixed().vehicleRentalVnd()).isZero();
            assertThat(prepare(request().adults(3).children(2).budget(20_000_000)).fixed().vehicleRentalVnd())
                    .isEqualTo(2 * 3 * 150_000);
        }

        @Test
        void budgetTooLowReportsMinimumThatActuallyWorks() {
            assertThatThrownBy(() -> prepare(request().budget(2_000_000)))
                    .isInstanceOfSatisfying(BudgetTooLowException.class,
                            // cố định 2.330.000 / 0,9 = 2.588.889 + 200.000 × 3 → làm tròn lên nghìn
                            e -> assertThat(e.minBudgetVnd()).isEqualTo(3_189_000));

            Preparation atMin = prepare(request().budget(3_189_000));
            assertThat(atMin.budgetVisitVnd()).isGreaterThanOrEqualTo(0);
            assertThat(atMin.lambda()).as("ngân sách tham quan < 300k/người/ngày").isEqualTo(0.5);
        }

        @Test
        void visitCostUsesChildTicketOrAdultTicketOrDrinkPrice() {
            Preparation p = prepare(request().adults(2).children(1).budget(20_000_000));
            assertThat(cost(p, 2)).isEqualTo(2 * 60_000 + 30_000);   // có vé trẻ em
            assertThat(cost(p, 9)).isEqualTo(3 * 120_000);           // thiếu vé trẻ em → vé người lớn
            assertThat(cost(p, 6)).isEqualTo(3 * 60_000);            // cà phê: giá / người
            assertThat(cost(p, 1)).isZero();                         // miễn phí
        }

        private long cost(Preparation p, long id) {
            return p.candidates().stream().filter(c -> c.place().id() == id).findFirst().orElseThrow().costVnd();
        }
    }

    @Nested
    class Hotel {

        @Test
        void oneDayTripNeedsNoHotelEvenWhenOneIsChosen() {
            Preparation p = prepare(request().days(1).lodging(LodgingMode.PLACE, 25L));
            assertThat(p.nights()).isZero();
            assertThat(p.hotel()).isNull();
            assertThat(p.fixed().lodgingVnd()).isZero();
        }

        @Test
        void lodgingNoneHasNoHotel() {
            Preparation p = prepare(request().lodging(LodgingMode.NONE, null));
            assertThat(p.hotel()).isNull();
            assertThat(p.fixed().lodgingVnd()).isZero();
        }

        @Test
        void chosenHotelUsesMaxPriceAndRoomsForAdults() {
            Preparation p = prepare(request().adults(3).children(2).budget(20_000_000).lodging(LodgingMode.PLACE, 23L));
            assertThat(p.rooms()).isEqualTo(2);
            assertThat(p.hotel().place().id()).isEqualTo(23);
            assertThat(p.fixed().lodgingVnd()).isEqualTo(800_000L * 2 * 2);
        }

        @Test
        void autoPicksBestRatingPerPriceInTierAndOnlyInCentralOrSouthZones() {
            // PREMIUM: hạng 3–4. Khách sạn 26 (BA_NA) điểm cao nhất nhưng không thuộc TRUNG_TAM/NAM.
            Preparation p = prepare(request().spend(SpendLevel.PREMIUM).budget(30_000_000));
            assertThat(p.hotel().place().id()).isEqualTo(25);

            Preparation saving = prepare(request().spend(SpendLevel.SAVING).budget(20_000_000));
            assertThat(saving.hotel().place().priceLevel()).isBetween(1, 2);
            assertThat(saving.hotel().place().id()).isEqualTo(23);
        }

        @Test
        void autoFallsBackToOtherTierWithinBudgetWithoutWarning() {
            // trần 40% = 1,2 triệu; hạng 3–4 không vừa → xét mọi hạng
            Preparation p = prepare(request().spend(SpendLevel.PREMIUM).days(2).transport(Transport.CAR)
                    .budget(3_000_000));
            assertThat(p.hotel().place().id()).isEqualTo(23);
            assertThat(p.hotel().costVnd()).isLessThanOrEqualTo(1_200_000);
            assertThat(p.warnings()).isEmpty();
        }

        @Test
        void autoWarnsAndTakesCheapestWhenNothingFitsCap() {
            // trần = 360.000 < 400.000 (khách sạn rẻ nhất, 1 đêm)
            Preparation p = prepare(request().days(2).adults(1).transport(Transport.CAR).budget(900_000));
            assertThat(p.hotel().place().id()).isEqualTo(22);
            assertThat(p.warnings()).singleElement().satisfies(w -> {
                assertThat(w.code()).isEqualTo(WarningCode.NO_HOTEL_IN_BUDGET);
                assertThat(w.params()).containsEntry("capVnd", 360_000L).containsEntry("hotelCostVnd", 400_000L);
            });
        }

        @Test
        void autoWithoutAnyPricedHotelWarnsAndHasNoLodging() {
            List<PlaceSnapshot> noHotel = places.stream().filter(p -> p.category() != Category.HOTEL).toList();
            Preparation p = engine.prepare(request().build(), noHotel);
            assertThat(p.hotel()).isNull();
            assertThat(p.fixed().lodgingVnd()).isZero();
            assertThat(p.warnings()).extracting(Preparation.Warning::code).containsExactly(WarningCode.NO_HOTEL_IN_BUDGET);
        }

        @Test
        void chosenPlaceMustBeHotelWithRoomPrice() {
            assertThatThrownBy(() -> prepare(request().lodging(LodgingMode.PLACE, 1L)))
                    .isInstanceOfSatisfying(TripValidationException.class,
                            e -> assertThat(e.field()).isEqualTo("lodging.placeId"));
            assertThatThrownBy(() -> prepare(request().lodging(LodgingMode.PLACE, null)))
                    .isInstanceOf(TripValidationException.class);
        }
    }

    @Nested
    class Candidates {

        @Test
        void onlyVisitCategoriesAndNotExcluded() {
            Preparation p = prepare(request().exclude(7L, 9L));
            assertThat(p.candidates()).extracting(c -> c.place().category())
                    .doesNotContain(Category.FOOD, Category.HOTEL);
            assertThat(p.candidates()).extracting(c -> c.place().id()).doesNotContain(7L, 9L).hasSize(14);
        }

        @Test
        void sortedByScoreThenIdAndMustIncludeFlagged() {
            Preparation p = prepare(request().must(15L));
            List<ScoredCandidate> c = p.candidates();
            for (int i = 1; i < c.size(); i++) {
                ScoredCandidate a = c.get(i - 1);
                ScoredCandidate b = c.get(i);
                assertThat(a.score() > b.score() || (a.score() == b.score() && a.place().id() < b.place().id()))
                        .as("thứ tự tại %d", i).isTrue();
            }
            assertThat(c).filteredOn(ScoredCandidate::mustInclude).extracting(x -> x.place().id()).containsExactly(15L);
        }

        @Test
        void interestsRaiseScore() {
            double withHistory = score(prepare(request().interests("lich-su")), 2);
            double withBeach = score(prepare(request().interests("bien")), 2);
            assertThat(withHistory).isGreaterThan(withBeach);
        }

        @Test
        void inputOrderDoesNotChangeResult() {
            Preparation a = prepare(request().must(15L));
            List<PlaceSnapshot> shuffled = new ArrayList<>(places);
            Collections.shuffle(shuffled, new Random(42));
            Preparation b = engine.prepare(request().must(15L).build(), shuffled);
            assertThat(b).isEqualTo(a);
            assertThat(prepare(request().must(15L))).isEqualTo(a);
        }

        private double score(Preparation p, long id) {
            return p.candidates().stream().filter(c -> c.place().id() == id).findFirst().orElseThrow().score();
        }
    }

    @Nested
    class Zones {

        @Test
        void zoneWithStrongerTopFourBeatsZoneWithOneStar() {
            List<PlaceSnapshot> list = List.of(
                    place(1, Zone.NAM, 5.0, 1000, Set.of("bien")),
                    place(2, Zone.TRUNG_TAM, 4.0, 10, Set.of("bien")),
                    place(3, Zone.TRUNG_TAM, 4.0, 10, Set.of("bien")),
                    place(4, Zone.TRUNG_TAM, 4.0, 10, Set.of("bien")),
                    place(5, Zone.TRUNG_TAM, 4.0, 10, Set.of("bien")));
            Preparation p = engine.prepare(request().interests("bien").days(2).lodging(LodgingMode.NONE, null).build(), list);
            assertThat(p.dayZones()).containsExactly(Zone.TRUNG_TAM, Zone.NAM);
        }

        @Test
        void zonesOrderedByTopFourScoreSum() {
            Preparation p = prepare(request().days(5).budget(30_000_000));
            assertThat(p.dayZones()).hasSize(5).doesNotHaveDuplicates();
            List<Double> sums = p.dayZones().stream().map(z -> p.candidates().stream()
                    .filter(c -> c.place().zone() == z).limit(4).mapToDouble(ScoredCandidate::score).sum()).toList();
            for (int i = 1; i < sums.size(); i++) {
                assertThat(sums.get(i - 1)).isGreaterThanOrEqualTo(sums.get(i));
            }
        }

        @Test
        void mustIncludeZoneComesFirst() {
            Preparation p = prepare(request().start(TUESDAY).must(15L));
            assertThat(p.dayZones().getFirst()).isEqualTo(Zone.MY_SON);
        }

        @Test
        void dayFallingOnZoneClosingDayIsSwapped() {
            // MY_SON (bắt buộc) đóng cửa Thứ Hai → đổi với ngày Thứ Ba
            Preparation p = prepare(request().start(MONDAY).days(2).must(15L));
            assertThat(p.dayZones().get(0)).isNotEqualTo(Zone.MY_SON);
            assertThat(p.dayZones().get(1)).isEqualTo(Zone.MY_SON);
        }

        @Test
        void moreDaysThanZonesRepeatsTopZone() {
            Preparation p = prepare(request().days(4).exclude(13L, 14L, 15L, 16L));
            assertThat(p.dayZones()).hasSize(4);
            Zone top = p.dayZones().get(0);
            assertThat(p.dayZones().get(1)).isNotEqualTo(top);
            assertThat(p.dayZones().subList(2, 4)).containsOnly(top);
        }
    }

    @Nested
    class Validation {

        @Test
        void rejectsOutOfRangeInput() {
            assertField(request().days(6), "days");
            assertField(request().days(0), "days");
            assertField(request().adults(0), "adults");
            assertField(request().children(11), "children");
            assertField(request().budget(499_999), "budgetVnd");
            assertField(request().interests(), "interests");
            assertField(request().interests("a", "b", "c", "d", "e", "f"), "interests");
            assertField(request().must(1L, 2L, 3L, 4L, 5L, 6L), "mustInclude");
        }

        @Test
        void rejectsInvalidMustInclude() {
            assertField(request().must(17L), "mustInclude");     // quán ăn
            assertField(request().must(999L), "mustInclude");    // không tồn tại
            assertField(request().must(1L, 1L), "mustInclude");  // trùng
            assertField(request().must(1L).exclude(1L), "exclude");
        }

        private void assertField(EngineFixture.Builder b, String field) {
            assertThatThrownBy(() -> prepare(b))
                    .isInstanceOfSatisfying(TripValidationException.class, e -> assertThat(e.field()).isEqualTo(field));
        }
    }

    private static PlaceSnapshot place(long id, Zone zone, double rating, int reviews, Set<String> tags) {
        return new PlaceSnapshot(id, "p" + id, "p" + id, Category.ATTRACTION, zone, 16.0, 108.2, 60, 1,
                rating, reviews, false, tags, List.of(new Price(PriceType.TICKET_ADULT, 0, 0)), List.of());
    }
}
