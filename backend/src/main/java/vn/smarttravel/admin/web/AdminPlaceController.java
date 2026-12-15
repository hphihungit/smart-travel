package vn.smarttravel.admin.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlace;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceForm;
import vn.smarttravel.admin.dto.AdminPlaceDtos.AdminPlaceRow;
import vn.smarttravel.admin.service.AdminPlaceService;
import vn.smarttravel.common.web.PageResponse;

/** Admin địa điểm (docs/API.md 🛡). Quyền ADMIN kiểm ở SecurityConfig (`/api/v1/admin/**`). */
@RestController
@RequestMapping("/api/v1/admin/places")
public class AdminPlaceController {

    private final AdminPlaceService service;

    public AdminPlaceController(AdminPlaceService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<AdminPlaceRow> list(@RequestParam(required = false) String q,
                                            @RequestParam(required = false) String status,
                                            @RequestParam(defaultValue = "0") int page) {
        return service.list(q, status, page);
    }

    @GetMapping("/{id}")
    public AdminPlace get(@PathVariable long id) {
        return service.get(id);
    }

    @PostMapping
    public ResponseEntity<AdminPlace> create(@RequestBody AdminPlaceForm form) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(form));
    }

    @PutMapping("/{id}")
    public AdminPlace update(@PathVariable long id, @RequestBody AdminPlaceForm form) {
        return service.update(id, form);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
