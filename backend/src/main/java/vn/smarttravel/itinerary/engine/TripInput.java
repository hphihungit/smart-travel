package vn.smarttravel.itinerary.engine;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import vn.smarttravel.itinerary.engine.EngineTypes.LodgingMode;
import vn.smarttravel.itinerary.engine.EngineTypes.Pace;
import vn.smarttravel.itinerary.engine.EngineTypes.Prearranged;
import vn.smarttravel.itinerary.engine.EngineTypes.SpendLevel;
import vn.smarttravel.itinerary.engine.EngineTypes.Transport;

/**
 * Đầu vào của engine (chế độ AI), ánh xạ từ {@code TripRequest} ở tầng web (D10).
 * {@code budgetVnd} null = chưa đặt ngân sách (chỉ recompute); 0 là ngân sách 0đ.
 */
public record TripInput(
        LocalDate startDate,
        int days,
        int adults,
        int children,
        Long budgetVnd,
        SpendLevel spendLevel,
        List<String> interests,
        Pace pace,
        Transport transport,
        LodgingMode lodgingMode,
        Long lodgingPlaceId,
        List<Long> mustInclude,
        List<Long> exclude,
        Set<Prearranged> prearranged) {

    public TripInput {
        interests = interests == null ? List.of() : List.copyOf(interests);
        mustInclude = mustInclude == null ? List.of() : List.copyOf(mustInclude);
        exclude = exclude == null ? List.of() : List.copyOf(exclude);
        prearranged = prearranged == null ? Set.of() : Set.copyOf(prearranged);
    }

    public boolean mealsArranged() {
        return prearranged.contains(Prearranged.MEALS);
    }

    public boolean transportArranged() {
        return prearranged.contains(Prearranged.TRANSPORT);
    }

    public boolean lodgingArranged() {
        return prearranged.contains(Prearranged.LODGING);
    }

    public int people() {
        return adults + children;
    }
}
