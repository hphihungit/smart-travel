package vn.smarttravel.admin.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.smarttravel.admin.dto.AdminDtos.AdminReviewDto;
import vn.smarttravel.admin.dto.AdminDtos.AdminStatsDto;
import vn.smarttravel.admin.dto.AdminDtos.AdminUserDto;
import vn.smarttravel.admin.dto.AdminDtos.LockRequest;
import vn.smarttravel.admin.service.AdminModerationService;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.common.web.PageResponse;

/** `/admin/{stats,reviews,users,ai/reindex}` (D17). Chỉ ADMIN — chặn ở SecurityConfig (`/api/v1/admin/**`). */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminModerationController {

    private final AdminModerationService service;

    public AdminModerationController(AdminModerationService service) {
        this.service = service;
    }

    @GetMapping("/stats")
    public AdminStatsDto stats() {
        return service.stats();
    }

    @GetMapping("/reviews")
    public PageResponse<AdminReviewDto> reviews(@RequestParam(required = false) String filter,
                                                @RequestParam(defaultValue = "0") int page, Authentication auth) {
        return service.listReviews(filter, page, userId(auth));
    }

    @PostMapping("/reviews/{id}/hide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hide(@PathVariable long id) {
        service.hide(id);
    }

    @PostMapping("/reviews/{id}/unhide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unhide(@PathVariable long id) {
        service.unhide(id);
    }

    @GetMapping("/users")
    public PageResponse<AdminUserDto> users(@RequestParam(required = false) String q,
                                            @RequestParam(defaultValue = "0") int page) {
        return service.listUsers(q, page);
    }

    @PatchMapping("/users/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void lock(@PathVariable long id, @Valid @RequestBody LockRequest req, Authentication auth) {
        service.setLocked(id, req.locked(), userId(auth));
    }

    @PostMapping("/ai/reindex")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void reindex() {
        service.reindexAll();
    }

    private static long userId(Authentication auth) {
        try {
            return Long.parseLong(auth.getName());
        } catch (RuntimeException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token không hợp lệ");
        }
    }
}
