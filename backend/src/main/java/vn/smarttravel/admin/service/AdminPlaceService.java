package vn.smarttravel.admin.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlace;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceRow;
import vn.smarttravel.admin.dto.AdminPlaceDtos.ValidPlace;
import vn.smarttravel.admin.repo.AdminPlaceRepository;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.common.error.FieldIssue;
import vn.smarttravel.common.web.PageResponse;
import vn.smarttravel.place.domain.PlaceRules;
import vn.smarttravel.place.service.PlaceChangedEvent;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.regex.Pattern;

/**
 * CRUD địa điểm cho admin (PRD US7.1). Mỗi lần ghi phát {@link PlaceChangedEvent}: sau commit `RagIndexer` index lại
 * địa điểm đó (nền, một luồng) và số liệu trang chủ được tính lại.
 */
@Service
public class AdminPlaceService {

    public static final int PAGE_SIZE = 20;
    static final int MAX_Q = 100, MAX_PAGE = 10_000;
    private static final Pattern CONTROL = Pattern.compile("\\p{Cc}");

    private final AdminPlaceRepository repo;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public AdminPlaceService(AdminPlaceRepository repo, ApplicationEventPublisher events, Clock clock) {
        this.repo = repo;
        this.events = events;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminPlaceRow> list(String rawQ, String status, int page) {
        String q = rawQ == null ? null : rawQ.strip();
        if (q != null && q.isEmpty()) q = null;
        if (q != null && (q.length() > MAX_Q || CONTROL.matcher(q).find())) {
            throw ApiException.invalidField("q", "Từ khoá tối đa " + MAX_Q + " ký tự, không chứa ký tự điều khiển");
        }
        if (status != null && !status.isEmpty() && !PlaceRules.STATUSES.contains(status)) {
            throw ApiException.invalidField("status", "Trạng thái là DRAFT hoặc PUBLISHED");
        }
        if (page < 0 || page > MAX_PAGE) throw ApiException.invalidField("page", "Trang không hợp lệ");
        var rows = repo.list(q, status == null || status.isEmpty() ? null : status, page, PAGE_SIZE);
        return new PageResponse<>(rows.items(), page, PAGE_SIZE, rows.total());
    }

    @Transactional(readOnly = true)
    public AdminPlace get(long id) {
        return repo.findById(id).orElseThrow(AdminPlaceService::notFound);
    }

    @Transactional
    public AdminPlace create(AdminPlaceForm form) {
        ValidPlace p = validate(form, null);
        long id;
        try {
            id = repo.insert(p);
        } catch (DuplicateKeyException e) {
            throw slugTaken(); // hai request cùng slug song song
        }
        events.publishEvent(new PlaceChangedEvent(id));
        return repo.findById(id).orElseThrow();
    }

    @Transactional
    public AdminPlace update(long id, AdminPlaceForm form) {
        ValidPlace p = validate(form, id);
        boolean found;
        try {
            found = repo.update(id, p);
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        if (!found) throw notFound();
        events.publishEvent(new PlaceChangedEvent(id));
        return repo.findById(id).orElseThrow();
    }

    @Transactional
    public void delete(long id) {
        if (!repo.delete(id)) throw notFound();
        events.publishEvent(new PlaceChangedEvent(id));
    }

    private ValidPlace validate(AdminPlaceForm form, Long id) {
        var r = AdminPlaceValidator.validate(form, repo.areaSlugs(), repo.tagSlugs(), LocalDate.now(clock));
        if (!r.errors().isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Dữ liệu không hợp lệ", r.errors());
        }
        if (repo.slugTaken(r.place().slug(), id)) throw slugTaken();
        return r.place();
    }

    private static ApiException slugTaken() {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Dữ liệu không hợp lệ",
            List.of(new FieldIssue("slug", "Slug đã được dùng cho địa điểm khác")));
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy địa điểm");
    }
}
