package vn.smarttravel.itinerary.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.ItineraryDto;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.ItinerarySummary;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.SaveRequest;
import vn.smarttravel.itinerary.dto.TripPlanDto;
import vn.smarttravel.itinerary.dto.TripRequest;
import vn.smarttravel.itinerary.repo.SavedItineraryRepository;

import java.util.List;

/**
 * Lưu / đọc lộ trình của người dùng. Khi lưu, lộ trình client gửi được tính lại bằng recompute (bước 8 + 10 của engine)
 * rồi mới ghi, nên con số đã lưu không lấy từ client. Lộ trình của người khác trả 404 (không lộ id nào tồn tại).
 */
@Service
public class SavedItineraryService {

    /** Số lộ trình tối đa mỗi người (docs/PARAMS.md); vượt → 409 LIST_FULL. */
    public static final int MAX_PER_USER = 50;

    private final SavedItineraryRepository repo;
    private final ItineraryService itineraries;
    private final JsonMapper json;

    public SavedItineraryService(SavedItineraryRepository repo, ItineraryService itineraries, JsonMapper json) {
        this.repo = repo;
        this.itineraries = itineraries;
        this.json = json;
    }

    @Transactional
    public ItineraryDto create(long userId, SaveRequest body) {
        String title = body.title().strip();
        if (title.isEmpty()) throw ApiException.invalidField("title", "Nhập tên lộ trình");
        if (title.chars().anyMatch(c -> Character.isISOControl(c))) {
            throw ApiException.invalidField("title", "Tên lộ trình không hợp lệ");
        }
        TripPlanDto plan = itineraries.recompute(body.plan());
        if (!repo.lockUser(userId)) {
            // Token còn hạn nhưng tài khoản đã bị xoá: báo 401 thay vì để insert lỗi khoá ngoại (500)
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Tài khoản không còn tồn tại");
        }
        if (repo.countByUser(userId) >= MAX_PER_USER) {
            throw new ApiException(HttpStatus.CONFLICT, "LIST_FULL",
                "Bạn đã lưu tối đa " + MAX_PER_USER + " lộ trình. Xoá bớt để lưu thêm.");
        }
        TripRequest req = plan.request();
        long id = repo.insert(userId, title, req.mode().name(), req.startDate(), req.days(),
            req.budgetVnd() == null ? 0 : req.budgetVnd(), json.writeValueAsString(plan));
        return get(userId, id);
    }

    @Transactional(readOnly = true)
    public List<ItinerarySummary> list(long userId) {
        return repo.listByUser(userId);
    }

    @Transactional(readOnly = true)
    public ItineraryDto get(long userId, long id) {
        SavedItineraryRepository.Row row = repo.findById(id)
            .filter(r -> r.userId() == userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy lộ trình"));
        // Bỏ FAIL_ON_NULL_FOR_PRIMITIVES (mặc định bật ở Jackson 3): dòng lưu trước khi DTO thêm trường số
        // (vd PlaceCard.lat/lng) vẫn đọc được, trường thiếu nhận giá trị mặc định thay vì trả 500
        TripPlanDto plan = json.readerFor(TripPlanDto.class)
            .without(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .readValue(row.planJson());
        return new ItineraryDto(row.id(), row.title(), row.mode(), row.version(), row.shareToken(), row.createdAt(),
            row.updatedAt(), null, plan);
    }
}
