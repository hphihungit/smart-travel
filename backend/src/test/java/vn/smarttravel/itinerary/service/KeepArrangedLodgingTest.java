package vn.smarttravel.itinerary.service;

import org.junit.jupiter.api.Test;
import vn.smarttravel.itinerary.dto.RecomputeRequest;
import vn.smarttravel.itinerary.dto.TripRequest;
import vn.smarttravel.itinerary.engine.EngineTypes.LodgingMode;
import vn.smarttravel.itinerary.engine.EngineTypes.Pace;
import vn.smarttravel.itinerary.engine.EngineTypes.Prearranged;
import vn.smarttravel.itinerary.engine.EngineTypes.SpendLevel;
import vn.smarttravel.itinerary.engine.EngineTypes.Transport;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.smarttravel.itinerary.service.SavedItineraryService.keepArrangedLodging;

/** PUT giữ "đã lo chỗ ở" của bản đã lưu khi bản nháp cũ gửi NONE thiếu LODGING. */
class KeepArrangedLodgingTest {

    private static TripRequest req(LodgingMode mode, List<Prearranged> prearranged) {
        return new TripRequest(TripRequest.Mode.AI, LocalDate.of(2026, 12, 20), 3, 2, 0, null, 5_000_000L,
            SpendLevel.STANDARD, List.of("bien"), Pace.NORMAL, Transport.MOTORBIKE,
            new TripRequest.Lodging(mode, mode == LodgingMode.PLACE ? 15L : null), List.of(), List.of(), null,
            prearranged);
    }

    private static List<Prearranged> kept(TripRequest saved, TripRequest sent) {
        return keepArrangedLodging(saved, new RecomputeRequest(sent, List.of())).request().prearranged();
    }

    @Test
    void addsLodgingWithoutDuplicatesSoTheNextPutStaysValid() {
        TripRequest saved = req(LodgingMode.NONE, List.of(Prearranged.LODGING));
        assertThat(kept(saved, req(LodgingMode.NONE, null))).containsExactly(Prearranged.LODGING);
        assertThat(kept(saved, req(LodgingMode.NONE, List.of(Prearranged.MEALS))))
            .containsExactly(Prearranged.MEALS, Prearranged.LODGING);
        // Trùng phần tử (qua được @Size(max = 3)): trước đây thành 4 phần tử → lần PUT sau 400
        assertThat(kept(saved, req(LodgingMode.NONE,
            Arrays.asList(Prearranged.MEALS, Prearranged.MEALS, Prearranged.TRANSPORT))))
            .containsExactly(Prearranged.MEALS, Prearranged.TRANSPORT, Prearranged.LODGING);
    }

    @Test
    void leavesRequestAloneWhenNothingToKeep() {
        TripRequest sentNone = req(LodgingMode.NONE, List.of(Prearranged.MEALS));
        // Bản đã lưu không có LODGING (thật sự thiếu chỗ ở) → vẫn cảnh báo
        assertThat(kept(req(LodgingMode.NONE, null), sentNone)).containsExactly(Prearranged.MEALS);
        assertThat(kept(req(LodgingMode.NONE, List.of(Prearranged.MEALS)), sentNone))
            .containsExactly(Prearranged.MEALS);
        // Gửi PLACE / đã có LODGING → không đổi
        TripRequest saved = req(LodgingMode.NONE, List.of(Prearranged.LODGING));
        assertThat(kept(saved, req(LodgingMode.PLACE, null))).isNull();
        assertThat(kept(saved, req(LodgingMode.NONE, List.of(Prearranged.LODGING)))).containsExactly(Prearranged.LODGING);
    }
}
